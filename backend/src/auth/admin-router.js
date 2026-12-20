import { Router } from 'express';
import { validate } from '../shared/validation.js';
import { sendSuccess } from '../shared/http.js';
import { authenticate, requireRoles } from './middleware.js';
import { accountDeleteSchema, accountListSchema, accountStatusSchema, accountStatusParamsSchema } from './schemas.js';

export function createAdminAccountRouter(service) {
  const router = Router();
  router.use((_request, response, next) => { response.set('Cache-Control', 'no-store'); next(); });
  router.use(authenticate(service), requireRoles('ADMIN'));
  router.get('/users', validate({query:accountListSchema}), async (_request,response) => {
    sendSuccess(response,await service.listAccounts(response.locals.auth,response.locals.validated.query));
  });
  router.delete('/users/:userId', validate({params:accountStatusParamsSchema,body:accountDeleteSchema}), async (_request,response) => {
    const {body,params} = response.locals.validated;
    sendSuccess(response,await service.deleteAccount(response.locals.auth,params.userId,body,response.locals.requestId));
  });
  router.patch('/users/:userId/status', validate({ params: accountStatusParamsSchema, body: accountStatusSchema }), async (_request, response) => {
    const { body, params } = response.locals.validated;
    sendSuccess(response, await service.setAccountStatus(response.locals.auth, params.userId, body, response.locals.requestId));
  });
  return router;
}
