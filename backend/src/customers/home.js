import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../auth/middleware.js';
import { lockCurrentActor, readCurrentActor } from '../auth/transaction.js';
import { createAuthQueries } from '../auth/repository.js';
import { AppError } from '../shared/errors.js';
import { sendSuccess } from '../shared/http.js';
import { markChange } from '../shared/realtime.js';
import { databaseIdSchema, paginationSchema, validate } from '../shared/validation.js';

const root = '/admin/home-banners';
const targets = ['all', 'rooms', 'services', 'meals', 'products', 'households', 'places'];
const banner = z.strictObject({
  title: z.string().trim().min(3).max(100),
  body: z.string().trim().max(220),
  imageUrl: z.url({protocol: /^https$/}).max(2048).refine(value => {
    const url = new URL(value);
    return !url.username && !url.password;
  }),
  target: z.enum(targets),
  order: z.number().int().min(0).max(9999),
  active: z.boolean(),
  startsAt: z.iso.datetime({offset: true}).nullable(),
  endsAt: z.iso.datetime({offset: true}).nullable(),
}).refine(value => !value.startsAt || !value.endsAt || Date.parse(value.startsAt) < Date.parse(value.endsAt));
const update = banner.safeExtend({expectedVersion: z.number().int().positive()});
const params = z.strictObject({id: databaseIdSchema});
const fields = value => [
  value.title, value.body, value.imageUrl, value.target, value.order, value.active,
  value.startsAt ? new Date(value.startsAt) : null, value.endsAt ? new Date(value.endsAt) : null,
];
const publicBanner = row => ({id: String(row.id), title: row.title, body: row.body, imageUrl: row.image_url, target: row.target});
const adminBanner = row => ({
  ...publicBanner(row), order: row.display_order, active: Boolean(row.is_active),
  startsAt: row.starts_at?.toISOString() ?? null, endsAt: row.ends_at?.toISOString() ?? null, version: row.version,
});

export function createCustomerHomeRouter(database, authService) {
  const router = Router();
  const auth = authenticate(authService);
  const admin = requireRoles('ADMIN');
  const execute = async (connection, sql, values = []) =>
    (await connection.execute({sql, timeout: 10000}, values))[0];

  router.get('/public/home-banners', async (_req, res) => {
    const rows = await database.withConnection(connection => execute(connection,
      `SELECT id,title,body,image_url,target FROM customer_home_banners
       WHERE is_active AND (starts_at IS NULL OR starts_at<=UTC_TIMESTAMP(6))
         AND (ends_at IS NULL OR ends_at>UTC_TIMESTAMP(6))
       ORDER BY display_order,id LIMIT 6`));
    res.set('Cache-Control', 'no-store');
    sendSuccess(res, {items: rows.map(publicBanner)});
  });
  router.get(root, auth, admin, validate({query: paginationSchema}), async (_req, res) => {
    const {page, pageSize} = res.locals.validated.query;
    const result = await database.withConnection(async connection => {
      await readCurrentActor(createAuthQueries(connection), res.locals.auth, ['ADMIN']);
      const [count] = await execute(connection, 'SELECT COUNT(*) total FROM customer_home_banners');
      const rows = await execute(connection,
        'SELECT * FROM customer_home_banners ORDER BY display_order,id LIMIT ? OFFSET ?', [pageSize, (page - 1) * pageSize]);
      return {items: rows.map(adminBanner), total: Number(count.total), page, pageSize};
    });
    res.set('Cache-Control', 'no-store');
    sendSuccess(res, result);
  });
  const save = editing => async (_req, res) => {
    const {params, body} = res.locals.validated;
    const result = await database.transaction(async connection => {
      await lockCurrentActor(createAuthQueries(connection), res.locals.auth, ['ADMIN']);
      let id = params?.id;
      if (editing) {
        const [current] = await execute(connection, 'SELECT version FROM customer_home_banners WHERE id=? FOR UPDATE', [id]);
        if (!current) throw new AppError('NOT_FOUND');
        if (current.version !== body.expectedVersion) throw new AppError('STALE_VERSION');
        await execute(connection,
          `UPDATE customer_home_banners SET title=?,body=?,image_url=?,target=?,display_order=?,is_active=?,
            starts_at=?,ends_at=?,version=version+1 WHERE id=?`, [...fields(body), id]);
      } else {
        await execute(connection,
          `INSERT INTO customer_home_banners (title,body,image_url,target,display_order,is_active,starts_at,ends_at)
            VALUES (?,?,?,?,?,?,?,?)`, fields(body));
        [{id}] = await execute(connection, 'SELECT CAST(LAST_INSERT_ID() AS CHAR) id');
      }
      const [row] = await execute(connection, 'SELECT * FROM customer_home_banners WHERE id=?', [id]);
      markChange(connection, 'public', 'home');
      return {banner: adminBanner(row)};
    });
    sendSuccess(res, result, {status: editing ? 200 : 201});
  };
  router.post(root, auth, admin, validate({body: banner}), save(false));
  router.put(root+'/:id', auth, admin, validate({params, body: update}), save(true));
  return router;
}
