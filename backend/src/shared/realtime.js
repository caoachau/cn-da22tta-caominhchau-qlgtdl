import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../auth/middleware.js';
import { AppError } from './errors.js';
import { sendSuccess } from './http.js';
import { validate } from './validation.js';

const transactionChanges = new WeakMap();
export const beginChanges = connection => transactionChanges.set(connection, []);
export function finishChanges(connection) {
  const changes = transactionChanges.get(connection);
  transactionChanges.delete(connection);
  return changes ?? [];
}
export function markChange(connection, audience, ...topics) {
  transactionChanges.get(connection)?.push({ audience, topics });
}
export const userAudience = id => `user:${id}`;

export function createChangeFeed({ waitMs = 18_000, maxWaiting = 512, maxPerViewer = 24 } = {}) {
  const generation = randomBytes(16).toString('hex');
  const audiences = new Map();
  const waiting = new Set();
  let closed = false;
  const identity = user => user ? userAudience(user.id) : 'anonymous';
  const visible = user => ['public', ...(user ? [identity(user), ...(user.role === 'ADMIN' ? ['admin'] : [])] : [])];
  function snapshot(user) {
    const versions = {};
    for (const audience of visible(user)) {
      for (const [topic, version] of Object.entries(audiences.get(audience)?.versions ?? {})) {
        versions[topic] = versions[topic] ? `${versions[topic]}.${version}` : version;
      }
    }
    const cursor = createHash('sha256').update(generation).update(JSON.stringify(Object.entries(versions).sort())).digest('hex');
    return { generation, cursor, versions };
  }
  return {
    publish(changes) {
      if (closed || !changes.length) return;
      const affected = new Set();
      for (const {audience, topics} of changes) {
        if (!topics.length) continue;
        const entry = audiences.get(audience) ?? {versions: {}};
        entry.updated = Date.now();
        for (const topic of topics) entry.versions[topic] = randomBytes(12).toString('hex');
        audiences.set(audience, entry);
        affected.add(audience);
      }
      for (const subscriber of waiting) {
        if (subscriber.audiences.some(key => affected.has(key))) subscriber.respond();
      }
      if (audiences.size > 4096) {
        // An evicted viewer receives a different cursor and refreshes its data.
        const oldest = [...audiences].filter(([key]) => key !== 'public' && key !== 'admin')
          .sort(([,a], [,b]) => a.updated - b.updated);
        for (const [key] of oldest.slice(0, audiences.size - 4096)) audiences.delete(key);
      }
    },
    wait(user, ip, cursor, response) {
      const read = () => sendSuccess(response, snapshot(user));
      if (closed || cursor !== snapshot(user).cursor) return read();
      const key = user ? identity(user) : `anonymous:${ip}`;
      if (waiting.size >= maxWaiting || [...waiting].filter(item => item.key === key).length >= maxPerViewer) {
        throw new AppError('RATE_LIMITED');
      }
      const subscriber = {key, audiences: visible(user), respond: () => {
        clear();
        if (!response.destroyed) {
          try { read(); } catch { response.destroy(); }
        }
      }};
      const timer = setTimeout(subscriber.respond, waitMs);
      timer.unref();
      const clear = () => {
        clearTimeout(timer);
        waiting.delete(subscriber);
        response.off('close', clear);
      };
      waiting.add(subscriber);
      response.once('close', clear);
    },
    close() {
      closed = true;
      for (const subscriber of waiting) subscriber.respond();
    },
  };
}

export function changesRouter(feed, authService) {
  const router = Router();
  const auth = authenticate(authService);
  router.get('/changes', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.headers.authorization !== undefined) return auth(req, res, next);
    next();
  }, validate({query: z.strictObject({cursor: z.string().regex(/^[a-f0-9]{64}$/).optional()})}), (req, res) =>
    feed.wait(res.locals.auth?.user, req.ip, res.locals.validated.query.cursor, res));
  return router;
}

export function publishMutation(feed, request, actor, data) {
  if (!actor || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) ||
      data?.changed === false || data?.replayed === true) return;
  const path = request.originalUrl.split('?')[0].replace(/^\/api\/v1/, '').replace(/\/$/, '');
  if (path.endsWith('/quote') || path.startsWith('/public/')) return;
  const changes = [];
  const emit = (audience, ...topics) => changes.push({audience, topics});
  const own = userAudience(actor.id);
  if (path === '/households' || path === '/households/me' ||
      /^\/admin\/(?:household-applications|place-submissions|room-submissions|service-submissions|product-submissions|categories|users)(?:\/|$)/.test(path) ||
      /^\/households\/me\/(?:places|rooms|services|products|profile|submissions|restore|images)(?:\/|$)/.test(path)) {
    emit(own, 'profiles');
    if (!path.includes('/images')) emit('admin', 'profiles');
    if (/^\/admin\/(?:categories|users)(?:\/|$)|\/(?:review|status|restore|pricing)$/.test(path) ||
        /^\/households\/me\/(?:services|rooms|places|products)\/\d+\/submissions$/.test(path) ||
        /^\/households\/me\/services\/\d+\/offers(?:\/\d+)?$/.test(path) ||
        (request.method === 'DELETE' && !path.includes('/images'))) emit('public', 'catalog', 'availability');
    if (path.startsWith('/admin/users/') && data?.user?.id) emit(userAudience(data.user.id), 'profiles', 'identity');
  }
  if (path === '/auth/me') emit(own, 'identity');
  if (/^\/households\/me\/calendar\//.test(path)) {
    emit(own, 'availability');
    emit('public', 'availability');
  }
  if (/^\/(?:households\/me\/)?bookings(?:\/|$)|^\/booking-proposals\//.test(path)) {
    emit(own, 'bookings', 'exchanges');
    emit('admin', 'bookings');
    if (path === '/bookings' || path === '/households/me/bookings/offline' ||
        path.startsWith('/booking-proposals/') ||
        /\/(?:confirm|reject|cancel|complete)$/.test(path) ||
        /\/cancellation-requests(?:\/|$)/.test(path)) emit('public', 'availability');
  }
  if (/^\/(?:households\/me\/)?schedule-requests(?:\/|$)|^\/(?:admin\/)?complaints(?:\/|$)/.test(path)) {
    emit(own, 'exchanges');
    if (path.endsWith('/read-state') || path.endsWith('/reply')) emit(own, 'notifications');
    if (path.includes('complaints')) emit('admin', 'exchanges');
    if (path.endsWith('/proposals') || path.endsWith('/withdraw')) emit('public', 'availability');
  }
  if (/^\/(?:admin|households\/me)\/reviews\//.test(path)) {
    emit(own, 'bookings');
    emit('admin', 'bookings');
    if (path.startsWith('/admin/')) emit('public', 'reviews');
  }
  if (path.startsWith('/notifications/')) emit(own, 'notifications');
  feed.publish(changes);
}
