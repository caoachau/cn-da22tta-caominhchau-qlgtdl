import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../auth/middleware.js';
import { validate, databaseIdSchema } from '../shared/validation.js';
import { sendSuccess } from '../shared/http.js';
import * as s from './schemas.js';
import { createAuthLimiter } from '../auth/router.js';

export function createCustomerRouter(service, authService) {
  const router = Router();
  const cache = (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };
  router.get('/public/households', cache, validate({ query: s.householdList }), async (_req, res) => sendSuccess(res, await service.households(res.locals.validated.query)));
  router.get('/public/households/:id', cache, validate({ params: z.strictObject({ id: databaseIdSchema }) }), async (_req, res) => sendSuccess(res, await service.household(res.locals.validated.params.id)));
  router.get('/public/information/:type/:id', cache, validate({ params: s.target }), async (_req, res) => sendSuccess(res, await service.information(res.locals.validated.params)));
  router.post('/public/estimates', cache, createAuthLimiter({windowMs:60000,maxIp:60}), validate({ body: s.estimateInput }), async (_req, res) => sendSuccess(res, await service.estimate(res.locals.validated.body)));
  if (authService) router.post('/households/me/information/:type/:id/confirm', cache, authenticate(authService), requireRoles('HOUSEHOLD'),
    validate({ params: s.target, body: s.confirmInformation }), async (_req, res) => sendSuccess(res, await service.confirm(res.locals.auth, res.locals.validated.params, res.locals.validated.body, res.locals.requestId)));
  return router;
}
