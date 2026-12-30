import { ownedListingSchema } from '../shared/owned-listing.js';
import express, { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../auth/middleware.js';
import { validate, databaseIdSchema, paginationSchema } from '../shared/validation.js';
import { sendSuccess } from '../shared/http.js';
import { AppError } from '../shared/errors.js';
import { archiveSchema, imageReferenceSchema, imageOrderSchema, uploadQuerySchema, batchUploadQuerySchema, imageListSchema } from './schemas.js';
import { MAX_UPLOAD_BYTES, MAX_BATCH_BYTES } from './images.js';
import { revisionReferenceSchema, reviewSchema } from '../households/schemas.js';
import { productInventoryUpdate, productProfile, productReviewQuery, productSave, productStatus, publicProductQuery } from './products.js';
import { moderationTypes } from './moderation.js';

export const contentPaths = [
  ['households', '/households/me'], ['places', '/households/me/places/:resourceId'],
  ['rooms', '/households/me/rooms/:resourceId'], ['services', '/households/me/services/:resourceId'],
  ['products', '/households/me/products/:resourceId'],
];
export function createContentRouter(service, authService) {
  const router = Router(), auth = authenticate(authService);
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const products = service.products;
  const moderationKind=z.enum(Object.keys(moderationTypes));
  router.get('/admin/content-moderation/:kind',auth,validate({params:z.strictObject({kind:moderationKind}),query:paginationSchema.extend({householdId:databaseIdSchema.optional(),q:z.string().trim().min(1).max(100).optional()})}),async(_req,res)=>{
    const {params,query}=res.locals.validated;sendSuccess(res,await service.moderationList(res.locals.auth,params.kind,query));
  });
  router.post('/admin/content-moderation/:kind/:resourceId',auth,validate({params:z.strictObject({kind:moderationKind,resourceId:databaseIdSchema}),body:z.strictObject({expectedToken:z.string().regex(/^[a-f0-9]{64}$/),hidden:z.boolean(),reason:z.string().trim().min(1).max(2000)})}),async(_req,res)=>{
    const {params,body}=res.locals.validated;sendSuccess(res,await service.moderate(res.locals.auth,params.kind,params.resourceId,body,res.locals.requestId));
  });
  const id = z.strictObject({resourceId: databaseIdSchema});
  const revision = z.strictObject({revisionId: databaseIdSchema});
  const productRoutes = [
    ['get', '/public/products', {query: publicProductQuery}, (a, v) => products.publicList(v.query), true],
    ['get', '/public/products/:resourceId', {params: id}, (a, v) => products.publicDetail(v.params.resourceId), true],
    ['get', '/households/me/products', {query: ownedListingSchema}, (a, v) => products.list(a, v.query)],
    ['post', '/households/me/products', {body: productProfile}, (a, v, req) => products.create(a, v.body, req), false, 201],
    ['get', '/households/me/products/:resourceId', {params: id}, (a, v) => products.detail(a, v.params.resourceId)],
    ['get', '/households/me/products/:resourceId/revisions', {params: id, query: paginationSchema}, (a, v) => products.history(a, v.params.resourceId, v.query)],
    ['put', '/households/me/products/:resourceId/profile', {params: id, body: productSave}, (a, v, req) => products.save(a, v.params.resourceId, v.body, req)],
    ['post', '/households/me/products/:resourceId/submissions', {params: id, body: revisionReferenceSchema}, (a, v, req) => products.submit(a, v.params.resourceId, v.body, req)],
    ['put', '/households/me/products/:resourceId/inventory', {params:id,body:productInventoryUpdate},
      (a,v,req)=>products.inventory(a,v.params.resourceId,v.body,req)],
    ['patch', '/households/me/products/:resourceId/status', {params: id, body: productStatus}, (a, v, req) => products.status(a, v.params.resourceId, v.body, req)],
    ['get', '/admin/product-submissions', {query: productReviewQuery}, (a, v) => products.submissions(a, v.query)],
    ['get', '/admin/product-submissions/:revisionId', {params: revision}, (a, v) => products.review(a, v.params.revisionId)],
    ['post', '/admin/product-submissions/:revisionId/review', {params: revision, body: reviewSchema}, (a, v, req) => products.review(a, v.params.revisionId, v.body, req)],
  ];
  for (const [method, path, schemas, use, isPublic = false, status = 200] of productRoutes) {
    router[method](path, ...(isPublic ? [] : [auth]), validate(schemas), async (_req, res) => {
      sendSuccess(res, await use(res.locals.auth, res.locals.validated, res.locals.requestId), {status});
    });
  }
  router.get('/admin/revisions/:revisionId/images', auth, validate({ params: z.strictObject({ revisionId: databaseIdSchema }) }), async (_req, res) => {
    sendSuccess(res, await service.adminImages(res.locals.auth, res.locals.validated.params.revisionId));
  });
  for (const [kind, base] of contentPaths) {
    const params = z.strictObject(kind === 'households' ? {} : { resourceId: databaseIdSchema });
    if (kind !== 'households') {
      router.get(`${base}/booking-commitments`, auth, validate({ params }), async (_req, res) => {
        sendSuccess(res, await service.commitments(res.locals.auth, kind, res.locals.validated.params.resourceId));
      });
      router.post(`${base}/discard`, auth, validate({ params, body: archiveSchema }), async (_req, res) => {
        const { params: p, body } = res.locals.validated;
        sendSuccess(res, await service.discard(res.locals.auth, kind, p.resourceId, body, res.locals.requestId));
      });
    }
    router.get(`${base}/images`, auth, validate({ params, query: imageListSchema }), async (_req, res) => {
      const { params: p, query } = res.locals.validated;
      sendSuccess(res, await service.list(res.locals.auth, kind, p.resourceId, query.revisionId));
    });
    router.post(`${base}/images`, auth, validate({ params, query: uploadQuerySchema }),
      (req, _res, next) => { if (!req.is(['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'])) throw new AppError('UNSUPPORTED_MEDIA_TYPE'); next(); },
      express.raw({ type: () => true, limit: MAX_UPLOAD_BYTES, inflate: false }), async (req, res) => {
        const { params: p, query } = res.locals.validated;
        sendSuccess(res, await service.upload(res.locals.auth, kind, p.resourceId, query, req.body, res.locals.requestId), { status: 201 });
      });
    router.post(`${base}/images/batch`, auth, validate({ params, query: batchUploadQuerySchema }),
      (req, _res, next) => { if (!req.is('application/octet-stream')) throw new AppError('UNSUPPORTED_MEDIA_TYPE'); next(); },
      express.raw({ type: () => true, limit: MAX_BATCH_BYTES, inflate: false }), async (req, res) => {
        const { params: p, query } = res.locals.validated;
        sendSuccess(res, await service.uploadBatch(res.locals.auth, kind, p.resourceId, query, req.body, res.locals.requestId), { status: 201 });
      });
    router.put(`${base}/images/order`, auth, validate({ params, body: imageOrderSchema }), async (_req, res) => {
      const { params: p, body } = res.locals.validated;
      sendSuccess(res, await service.order(res.locals.auth, kind, p.resourceId, body, res.locals.requestId));
    });
    router.delete(`${base}/images/:imageId`, auth, validate({ params: params.extend({ imageId: databaseIdSchema }), body: imageReferenceSchema }), async (_req, res) => {
      const { params: p, body } = res.locals.validated;
      sendSuccess(res, await service.remove(res.locals.auth, kind, p.resourceId, p.imageId, body, res.locals.requestId));
    });
    for (const [method, suffix, archived] of [['delete', '', true], ['post', '/restore', false]]) {
      router[method](`${base}${suffix}`, auth, validate({ params, body: archiveSchema }), async (_req, res) => {
        const { params: p, body } = res.locals.validated;
        sendSuccess(res, await service.archive(res.locals.auth, kind, p.resourceId, body, archived, res.locals.requestId));
      });
    }
    router.get(`/public/${kind}/:resourceId/images`, validate({ params: z.strictObject({ resourceId: databaseIdSchema }) }), async (_req, res) => {
      sendSuccess(res, await service.publicImages(kind, res.locals.validated.params.resourceId));
    });
  }
  router.get('/media/:key', async (req, res, next) => {
    if (req.headers.authorization) return auth(req, res, next);
    next();
  }, async (req, res) => {
    const bytes = await service.file(req.params.key, res.locals.auth);
    res.set({ 'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'Cache-Control': 'private, no-store' });
    res.send(bytes);
  });
  return router;
}
