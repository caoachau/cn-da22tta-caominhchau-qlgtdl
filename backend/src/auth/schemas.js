import { z } from 'zod';
import { databaseIdSchema, paginationSchema } from '../shared/validation.js';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const phone = z.string().trim().min(8).max(32).regex(/^\+?[0-9 ()-]+$/);
export const registerSchema = z.strictObject({
  email, password: z.string().min(15).max(128), displayName: z.string().trim().min(1).max(150),
  phone: phone.optional(),
});
export const profileSchema = z.strictObject({displayName: registerSchema.shape.displayName, phone: phone.nullable()});
export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword: registerSchema.shape.password,
}).refine(value => value.currentPassword !== value.newPassword);
export const loginSchema = z.strictObject({ email, password: z.string().min(1).max(128) });
export const refreshSchema = z.strictObject({ refreshToken: z.string().regex(/^[\w-]{43}$/) });
export const accountStatusSchema = z.strictObject({
  status: z.enum(['ACTIVE', 'BLOCKED']), reason: z.string().trim().min(1).max(2000),
});
export const accountStatusParamsSchema = z.strictObject({ userId: databaseIdSchema });
export const accountDeleteSchema = accountStatusSchema.pick({reason:true});
export const accountListSchema = paginationSchema.extend({
  q: z.string().trim().min(1).max(254).optional(),
  userId: databaseIdSchema.optional(),
  role: z.enum(['CUSTOMER','HOUSEHOLD','ADMIN']).optional(),
  status: z.enum(['ACTIVE','BLOCKED','DELETED']).optional(),
});
export const accountListInputSchema = accountListSchema.extend({
  page:z.number().int().min(1).max(100000).default(1),
  pageSize:z.number().int().min(1).max(100).default(20),
});
