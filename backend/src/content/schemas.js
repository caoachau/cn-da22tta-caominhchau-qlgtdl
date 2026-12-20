import { z } from 'zod';
import { databaseIdSchema, idempotencyKeySchema } from '../shared/validation.js';
import { revisionReferenceSchema } from '../households/schemas.js';
import { MAX_IMAGES, MAX_BATCH_BYTES, MAX_UPLOAD_BYTES } from './images.js';

export const imageReferenceSchema = revisionReferenceSchema.extend({ expectedToken: z.string().regex(/^[a-f0-9]{64}$/) });
export const uploadQuerySchema = imageReferenceSchema.extend({
  version: z.string().regex(/^[1-9][0-9]{0,9}$/).transform(Number).pipe(revisionReferenceSchema.shape.version),
});
export const imageListSchema = z.strictObject({ revisionId: databaseIdSchema.optional() });
export const batchUploadQuerySchema = uploadQuerySchema.extend({
  sizes: z.string().regex(/^[1-9][0-9]{0,6}(,[1-9][0-9]{0,6}){0,12}$/).transform(value => value.split(',').map(Number)),
  cover: z.string().regex(/^(?:[1-9]|1[0-2])$/).transform(Number).optional(),
  avatar: z.literal('true').optional(),
  batchKey: idempotencyKeySchema.optional(),
}).refine(({sizes,cover,avatar}) => {
  const galleryCount = sizes.length - Number(Boolean(avatar));
  return sizes.every(size => size <= MAX_UPLOAD_BYTES) && sizes.reduce((sum,size) => sum + size, 0) <= MAX_BATCH_BYTES &&
    galleryCount <= MAX_IMAGES && (cover === undefined || cover <= galleryCount);
});
export const imageOrderSchema = imageReferenceSchema.extend({
  imageIds: z.array(databaseIdSchema).max(MAX_IMAGES), coverImageId: databaseIdSchema.nullable(),
}).refine(value => new Set(value.imageIds).size === value.imageIds.length &&
  (value.imageIds.length ? value.imageIds.includes(value.coverImageId) : value.coverImageId === null));
export const archiveSchema = revisionReferenceSchema.extend({ reason: z.string().trim().min(1).max(2000) });
