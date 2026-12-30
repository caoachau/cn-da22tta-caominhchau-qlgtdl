import { z } from 'zod';
import { databaseIdSchema as id, paginationSchema, vndAmountSchema } from '../shared/validation.js';

const count = max => z.number().int().min(1).max(max);
export const householdList = paginationSchema.extend({
  q: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(['BOOKED', 'TOP_RATED']).optional(),
});
const addons = z.array(z.strictObject({ key: z.string().min(1).max(64), quantity: count(100000) })).max(32).default([]);
export const estimateInput = z.strictObject({
  items: z.array(z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('ROOM'), id, participants: count(10000), nights: count(366) }),
    z.strictObject({ kind: z.literal('SERVICE'), id, offerId: id, participants: count(10000), units: count(10000).default(1), minutes: count(527040).optional(), addons }),
  ])).min(1).max(20),
  extraCostVnd: vndAmountSchema.default(0), groupSize: count(10000).optional(),
});
export const target = z.strictObject({ type: z.enum(['HOUSEHOLD', 'ROOM', 'SERVICE']), id });
export const confirmInformation = z.strictObject({ expectedToken: z.string().regex(/^[a-f0-9]{64}$/) });
