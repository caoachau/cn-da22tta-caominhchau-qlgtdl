import { AppError } from '../shared/errors.js';
import { lockCurrentActor } from '../auth/transaction.js';
import { json, timestamp, digest } from '../services/models.js';
import { amount, multiply } from '../bookings/models.js';
import { servicePrice } from '../bookings/pricing.js';
import { databaseIdSchema } from '../shared/validation.js';
import { estimateInput, target, confirmInformation } from './schemas.js';

const parse = (schema, input) => { const r = schema.safeParse(input); if (!r.success) throw new AppError('INVALID_REQUEST'); return r.data; };
const householdOf = row => {
  const d = json(row.details) ?? {};
  return { id: String(row.id), code: row.code, title: row.title, body: row.body, revisionId: String(row.revision_id),
    details: { address: d.address ?? null, locality: d.locality ?? null, contactPhone: d.contact_phone ?? null, zaloContact: d.zalo_contact ?? null,
      aliases: Array.isArray(d.aliases) ? d.aliases.filter(x => typeof x === 'string') : [], introductionSections: d.introduction_sections ?? [] },
    ...(row.avatar_key ? {avatarUrl:`/media/${row.avatar_key}`} : {}),
    ...(row.booking_count != null ? {bookingCount:Number(row.booking_count)} : {}),
    ...(row.average_rating != null ? {averageRating:Number(row.average_rating),reviewCount:Number(row.review_count)} : {}),
    contentUpdatedAt: timestamp(row.created_at), publishedAt: timestamp(row.reviewed_at), canonicalPath: `/kham-pha/ho/${row.id}` };
};
export function createCustomerService({ repository, serviceService, roomService, catalogService, now = () => new Date() }) {
  async function household(id) {
    parse(databaseIdSchema, id);
    return repository.read(async tx => {
      const result = await tx.households({ page: 1, pageSize: 1 }, id);
      if (!result.rows.length) throw new AppError('NOT_FOUND');
      return householdOf(result.rows[0]);
    });
  }
  async function publicTarget(type, id) {
    if (type === 'HOUSEHOLD') return household(id);
    return type === 'ROOM' ? (await roomService.publicDetail(id)).room : (await serviceService.publicDetail(id)).service;
  }
  async function information(type, id) {
    const item = await publicTarget(type, id), token = digest({ type, item });
    const last = await repository.read(tx => tx.confirmation(type, id));
    const matches = last && json(last.after_data)?.token === token;
    return { item, information: { token, confirmedAt: matches ? timestamp(last.created_at) : null,
      previousConfirmationAt: last ? timestamp(last.created_at) : null, source: 'HOUSEHOLD', checkedAt: now().toISOString() } };
  }
  return {
    async households(input) {
      if (!Number.isInteger(input.page) || input.page < 1 || input.page > 100000 || !Number.isInteger(input.pageSize) || input.pageSize < 1 || input.pageSize > 100 || (input.q !== undefined && (typeof input.q !== 'string' || !input.q.trim() || input.q.length > 100))) throw new AppError('INVALID_REQUEST');
      return repository.read(async tx => { const { rows, total } = await tx.households(input); return { items: rows.map(householdOf), total, page: input.page, pageSize: input.pageSize }; });
    },
    async household(id) {
      const h = await household(id), paging = { page: 1, pageSize: 20, householdId: id };
      const [services, rooms, places] = await Promise.all([serviceService.publicList(paging), roomService.publicList(paging), catalogService.publicPlaces(paging)]);
      // Recheck publication after gathering independently paginated children.
      const current = await household(id);
      if (current.revisionId !== h.revisionId) throw new AppError('STALE_VERSION');
      return { household: current, services, rooms, places };
    },
    async information(input) { input = parse(target, input); return information(input.type, input.id); },
    async confirm(auth, input, body, requestId) {
      input = parse(target, input); body = parse(confirmInformation, body);
      const current = await publicTarget(input.type, input.id), householdId = input.type === 'HOUSEHOLD' ? input.id : current.householdId;
      return repository.transaction(async tx => {
        const { actor } = await lockCurrentActor(tx, auth, ['HOUSEHOLD']);
        const h = await tx.household(householdId, true);
        if (!h || String(h.owner_user_id) !== String(actor.id)) throw new AppError('FORBIDDEN');
        const live = await publicTarget(input.type, input.id), token = digest({ type: input.type, item: live });
        if (token !== body.expectedToken) throw new AppError('STALE_VERSION');
        await tx.confirm(householdId, actor, input.type, input.id, token, requestId);
        return { confirmed: true };
      });
    },
    async estimate(input) {
      input = parse(estimateInput, input);
      const lines = [], cache = new Map();
      for (const requested of input.items) {
        const key = `${requested.kind}:${requested.id}`;
        try {
          if (!cache.has(key)) cache.set(key, await publicTarget(requested.kind, requested.id));
          const item = cache.get(key); let price;
          if (requested.kind === 'ROOM') {
            if (requested.participants > item.maxGuests) throw new AppError('INVALID_REQUEST');
            price = { baseAmountVnd: multiply(item.nightlyPriceVnd, requested.nights), addonsAmountVnd: 0, quantity: requested.nights, unitPriceVnd: item.nightlyPriceVnd, addons: [] };
          } else {
            const offer = item.offers.find(o => o.id === requested.offerId);
            if (!offer) throw new AppError('NOT_FOUND');
            price = servicePrice(offer, { ...requested, minutes: requested.minutes ?? item.defaultDurationMinutes });
          }
          const totalVnd = amount(BigInt(price.baseAmountVnd) + BigInt(price.addonsAmountVnd));
          lines.push({ ...requested, status: 'PRICED', householdId: item.householdId, householdName: item.householdName, title: item.title,
            ...price, totalVnd, assumptions: { ...requested, ...(requested.kind === 'SERVICE' ? { minutes: requested.minutes ?? item.defaultDurationMinutes } : {}) } });
        } catch (error) {
          if (!['NOT_FOUND', 'INVALID_REQUEST'].includes(error.code)) throw error;
          lines.push({ ...requested, status: error.code === 'NOT_FOUND' ? 'UNAVAILABLE' : 'INVALID_SELECTION', totalVnd: null });
        }
      }
      const known = lines.filter(l => l.status === 'PRICED');
      const subtotalVnd = amount(known.reduce((sum, l) => sum + BigInt(l.totalVnd), 0n));
      const totalKnownVnd = amount(BigInt(subtotalVnd) + BigInt(input.extraCostVnd));
      const groups = [...new Set(known.map(l => l.householdId))].map(householdId => ({ householdId,
        subtotalVnd: amount(known.filter(l => l.householdId === householdId).reduce((sum, l) => sum + BigInt(l.totalVnd), 0n)) }));
      return { estimate: { items: lines, groups, subtotalVnd, extraCostVnd: input.extraCostVnd, totalKnownVnd, unpricedCount: lines.length-known.length,
        groupSize: input.groupSize ?? null, calculatedAt: now().toISOString(), reservesCapacity: false, requiresQuote: true } };
    },
  };
}
