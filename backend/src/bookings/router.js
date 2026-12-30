import { Router, raw } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../auth/middleware.js';
import { validate, databaseIdSchema as id } from '../shared/validation.js';
import { sendSuccess } from '../shared/http.js';
import { AppError } from '../shared/errors.js';
import { financePolicyInput, financeReservationInput } from '../finance/policy.js';
import { fulfillmentCommands, fulfillmentPolicyInput } from '../finance/fulfillment.js';
import { MAX_UPLOAD_BYTES } from '../content/images.js';
import * as s from './schemas.js';

export function createBookingRouter(service,authService){
  const router=Router();router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.get('/public/households/:householdId/reviews',validate({params:z.strictObject({householdId:id}),query:s.reviewList.omit({householdId:true})}),async(_req,res)=>
    sendSuccess(res,await service.reviews(null,{...res.locals.validated.query,householdId:res.locals.validated.params.householdId})));
  router.use(['/bookings','/households/me/bookings','/households/me/financial-entries','/households/me/reviews','/admin/bookings','/admin/finance','/admin/financial-entries','/admin/reviews','/notifications'],authenticate(authService));
  const params=z.strictObject({bookingId:id});
  const customers=requireRoles('CUSTOMER','HOUSEHOLD'),hosts=requireRoles('HOUSEHOLD'),admins=requireRoles('ADMIN');
  const details = new Map();
  function limitPaymentStatus(req,res,next){
    const link=req.path.endsWith('/receive-order');
    if(!link&&!service.paymentPollingEnabled)return next();
    const now = Date.now(), user = res.locals.auth.user.id;
    const keys = link?[[`link:${user}`,10],[`linkip:${req.ip}`,60]]:[[`user:${user}`,40],[`ip:${req.ip}`,360]];
    for(const [key,limit] of keys){
      let bucket=details.get(key);
      if(!bucket||bucket.until<=now){
        if(details.size>=10000)for(const [entry,value] of details)if(value.until<=now)details.delete(entry);
        if(!bucket&&details.size>=10000){
          res.set('Retry-After','60');
          throw new AppError('RATE_LIMITED');
        }
        bucket={count:0,until:now+60000};
        details.set(key,bucket);
      }
      if(bucket.count>=limit){
        res.set('Retry-After',String(Math.ceil((bucket.until-now)/1000)));
        throw new AppError('RATE_LIMITED');
      }
      bucket.count++;
    }
    next();
  }
  router.post('/bookings/receive-order',customers,limitPaymentStatus,validate({body:s.receiveOrder}),async(_req,res)=>
    sendSuccess(res,await service.receiveOrder(res.locals.auth,res.locals.validated.body,res.locals.requestId)));
  for(const action of ['issue','revoke']){
    router.post(`/households/me/bookings/:bookingId/link/${action}`,hosts,validate({params}),async(_req,res)=>
      sendSuccess(res,await service.manageLink(res.locals.auth,res.locals.validated.params.bookingId,action==='revoke',res.locals.requestId)));
  }
  router.post('/bookings/products/quote',customers,validate({body:s.productQuote}),async(_req,res)=>
    sendSuccess(res,await service.quoteProduct(res.locals.auth,res.locals.validated.body)));
  router.post('/bookings/products',customers,validate({body:s.productCheckout}),async(_req,res)=>
    sendSuccess(res,await service.buyProduct(res.locals.auth,res.locals.validated.body,res.locals.requestId),{status:201}));
  router.post('/bookings/quote',customers,validate({body:s.cart}),async(_req,res)=>sendSuccess(res,await service.quote(res.locals.auth,res.locals.validated.body)));
  router.post('/bookings',customers,validate({body:s.hold}),async(_req,res)=>sendSuccess(res,await service.hold(res.locals.auth,res.locals.validated.body,res.locals.requestId),{status:201}));
  router.get('/bookings',customers,validate({query:s.list}),async(_req,res)=>sendSuccess(res,await service.list(res.locals.auth,res.locals.validated.query)));
  router.post('/households/me/bookings/offline/quote',hosts,validate({body:s.offlineQuote}),async(_req,res)=>
    sendSuccess(res,await service.quoteOffline(res.locals.auth,res.locals.validated.body)));
  router.post('/households/me/bookings/offline',hosts,validate({body:s.offlineBooking}),async(_req,res)=>
    sendSuccess(res,await service.recordOffline(res.locals.auth,res.locals.validated.body,res.locals.requestId),{status:201}));
  router.get('/households/me/bookings',hosts,validate({query:s.list}),async(_req,res)=>sendSuccess(res,await service.list(res.locals.auth,res.locals.validated.query,{audience:'host'})));
  router.get('/admin/bookings',admins,validate({query:s.list}),async(_req,res)=>sendSuccess(res,await service.list(res.locals.auth,res.locals.validated.query,{adminOnly:true})));
  for(const [base,guard]of [['/bookings',customers],['/households/me/bookings',hosts],['/admin/bookings',admins]]){
    router.get(`${base}/:bookingId`,guard,validate({params}),limitPaymentStatus,async(_req,res)=>sendSuccess(res,await service.get(res.locals.auth,res.locals.validated.params.bookingId)));
  }
  const fulfillmentRoutes=[
    ['/bookings',customers,'customer',['issue-code','late','confirm','evidence','dispute','dispute-reply']],
    ['/households/me/bookings',hosts,'owner',['check-in','arrival-exception','outcomes','no-show','confirm','evidence','dispute','dispute-reply']],
    ['/admin/bookings',admins,'admin',['admin-review','dispute-resolve','unallocated-refund']],
  ];
  for(const [base,guard,scope,actions] of fulfillmentRoutes){
    for(const action of actions){
      router.post(`${base}/:bookingId/fulfillment/${action}`,guard,validate({params,body:fulfillmentCommands[action]}),async(_req,res)=>{
        const {params,body}=res.locals.validated;
        sendSuccess(res,await service.fulfillmentCommand(res.locals.auth,params.bookingId,action,body,scope));
      });
    }
    const basePath=`${base}/:bookingId/fulfillment/images`;
    if(scope!=='admin')router.post(basePath,guard,
      validate({params,query:z.strictObject({itemId:id.optional(),note:z.string().trim().min(5).max(2000).optional()})}),
      (req,_res,next)=>{
        if(!req.is(['image/jpeg','image/png','image/webp','application/octet-stream']))throw new AppError('UNSUPPORTED_MEDIA_TYPE');
        next();
      },raw({limit:MAX_UPLOAD_BYTES,type:()=>true,inflate:false}),async(req,res)=>{
        const {params,query}=res.locals.validated;
        sendSuccess(res,await service.uploadFulfillmentImage(res.locals.auth,params.bookingId,req.body,query,scope),{status:201});
      });
    router.get(`${basePath}/:imageId`,guard,validate({params:params.extend({imageId:id})}),async(_req,res)=>{
      const {bookingId,imageId}=res.locals.validated.params;
      const image=await service.getFulfillmentImage(res.locals.auth,bookingId,imageId,scope);
      res.set({'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'none'"}).send(image);
    });
  }
  router.get('/admin/finance/fulfillment-queue',admins,async(_req,res)=>
    sendSuccess(res,await service.fulfillmentQueue(res.locals.auth)));
  router.post('/admin/finance/fulfillment-policies',admins,validate({body:fulfillmentPolicyInput}),async(_req,res)=>
    sendSuccess(res,await service.createFulfillmentPolicy(res.locals.auth,res.locals.validated.body),{status:201}));
  router.post('/admin/bookings/:bookingId/demo-payments/:intentId',admins,
    validate({params:params.extend({intentId:id}),body:s.demoTransfer}),async(_req,res)=>{
      const {params,body}=res.locals.validated;
      sendSuccess(res,await service.simulatePayment(res.locals.auth,params.bookingId,params.intentId,body,res.locals.requestId));
    });
  for(const [base,guard] of [['/admin/bookings',admins],['/households/me/bookings',hosts]]){
    router.get(`${base}/:bookingId/finance-ledger`,guard,validate({params}),async(_req,res)=>
      sendSuccess(res,await service.financeLedger(res.locals.auth,res.locals.validated.params.bookingId)));
  }
  const ledger='/admin/bookings/:bookingId/finance-ledger';
  router.post(`${ledger}/sync-demo`,admins,validate({params}),async(_req,res)=>
    sendSuccess(res,await service.syncDemoFinance(res.locals.auth,res.locals.validated.params.bookingId,res.locals.requestId)));
  router.post(`${ledger}/reservations`,admins,validate({params,body:financeReservationInput}),async(_req,res)=>{
    const {params,body}=res.locals.validated;
    sendSuccess(res,await service.reserveFinance(res.locals.auth,params.bookingId,body,res.locals.requestId));
  });
  router.post(`${ledger}/reservations/:reservationId/release`,admins,validate({params:params.extend({reservationId:id})}),async(_req,res)=>{
    const {bookingId,reservationId}=res.locals.validated.params;
    sendSuccess(res,await service.releaseFinance(res.locals.auth,bookingId,reservationId,res.locals.requestId));
  });
  router.get('/admin/finance/policies',admins,async(_req,res)=>
    sendSuccess(res,await service.financePolicies(res.locals.auth)));
  router.post('/admin/finance/policies',admins,validate({body:financePolicyInput}),async(_req,res)=>
    sendSuccess(res,await service.createFinancePolicy(res.locals.auth,res.locals.validated.body),{status:201}));
  for(const action of ['confirm','reject','cancel','complete']){
    const base=action==='cancel'?'/bookings':'/households/me/bookings';
    router.post(`${base}/:bookingId/${action}`,action==='cancel'?customers:hosts,validate({params,body:s.command}),async(_req,res)=>
      sendSuccess(res,await service.transition(res.locals.auth,res.locals.validated.params.bookingId,action,res.locals.validated.body,res.locals.requestId)));
  }
  router.post('/households/me/bookings/:bookingId/cancel',hosts,validate({params,body:s.command}),async(_req,res)=>
    sendSuccess(res,await service.transition(res.locals.auth,res.locals.validated.params.bookingId,'cancel',res.locals.validated.body,res.locals.requestId)));
  router.post('/bookings/:bookingId/cancellation-requests',customers,validate({params,body:s.cancellation}),async(_req,res)=>
    sendSuccess(res,await service.cancellation(res.locals.auth,res.locals.validated.params.bookingId,'request',null,res.locals.validated.body,res.locals.requestId),{status:201}));
  for(const [base,action,guard] of [['/bookings','withdraw',customers],['/households/me/bookings','confirm',hosts]]){
    router.post(`${base}/:bookingId/cancellation-requests/:requestId/${action}`,guard,validate({params:params.extend({requestId:id}),body:s.cancellation}),async(_req,res)=>
      sendSuccess(res,await service.cancellation(res.locals.auth,res.locals.validated.params.bookingId,action,res.locals.validated.params.requestId,res.locals.validated.body,res.locals.requestId)));
  }
  router.get('/notifications',validate({query:s.notificationList}),async(_req,res)=>sendSuccess(res,await service.notifications(res.locals.auth,res.locals.validated.query)));
  router.post('/notifications/read-all',async(_req,res)=>sendSuccess(res,await service.readAllNotifications(res.locals.auth)));
  router.post('/notifications/:notificationId/read',validate({params:z.strictObject({notificationId:id})}),async(_req,res)=>sendSuccess(res,await service.readNotification(res.locals.auth,res.locals.validated.params.notificationId)));
  router.post('/bookings/:bookingId/review',customers,validate({params,body:s.review}),async(_req,res)=>sendSuccess(res,await service.review(res.locals.auth,res.locals.validated.params.bookingId,res.locals.validated.body,res.locals.requestId),{status:201}));
  router.get('/households/me/reviews',hosts,validate({query:s.reviewList}),async(_req,res)=>sendSuccess(res,await service.reviews(res.locals.auth,res.locals.validated.query,{host:true})));
  router.put('/households/me/reviews/:reviewId/reply',hosts,validate({params:z.strictObject({reviewId:id}),body:s.reviewReply}),async(_req,res)=>
    sendSuccess(res,await service.replyReview(res.locals.auth,res.locals.validated.params.reviewId,res.locals.validated.body,res.locals.requestId)));
  router.post('/households/me/bookings/:bookingId/financial-entries',hosts,validate({params,body:s.entry}),async(_req,res)=>sendSuccess(res,await service.addEntry(res.locals.auth,res.locals.validated.params.bookingId,res.locals.validated.body,res.locals.requestId),{status:201}));
  const entryImage='/:bookingId/financial-entries/:entryId/image';
  const entryImageParams=validate({params:params.extend({entryId:id})});
  router.post('/households/me/bookings'+entryImage,hosts,entryImageParams,
    raw({type:'application/octet-stream',limit:MAX_UPLOAD_BYTES,inflate:false}),async(req,res)=>{
      if(!Buffer.isBuffer(req.body)||!req.body.length)throw new AppError('INVALID_IMAGE');
      const {bookingId,entryId}=res.locals.validated.params;
      sendSuccess(res,await service.attachEntryEvidence(res.locals.auth,bookingId,entryId,req.body,res.locals.requestId),{status:201});
    });
  router.get('/bookings'+entryImage,entryImageParams,async(_req,res)=>{
    const {bookingId,entryId}=res.locals.validated.params;
    const image=await service.entryEvidence(res.locals.auth,bookingId,entryId);
    res.set('X-Content-Type-Options','nosniff').type('image/webp').send(image);
  });
  router.post('/households/me/bookings/:bookingId/financial-entries/:entryId/reverse',hosts,validate({params:params.extend({entryId:id}),body:s.reversal}),async(_req,res)=>
    sendSuccess(res,await service.reverseEntry(res.locals.auth,res.locals.validated.params.bookingId,res.locals.validated.params.entryId,res.locals.validated.body,res.locals.requestId),{status:201}));
  for(const [base,guard,adminOnly]of [['/households/me',hosts,false],['/admin',admins,true]]){
    router.get(`${base}/financial-entries`,guard,validate({query:s.ledgerList}),async(_req,res)=>sendSuccess(res,await service.ledger(res.locals.auth,res.locals.validated.query,{adminOnly})));
  }
  router.get('/admin/reviews',admins,validate({query:s.reviewList}),async(_req,res)=>sendSuccess(res,await service.reviews(res.locals.auth,res.locals.validated.query)));
  router.patch('/admin/reviews/:reviewId',admins,validate({params:z.strictObject({reviewId:id}),body:s.reviewModeration}),async(_req,res)=>
    sendSuccess(res,await service.moderateReview(res.locals.auth,res.locals.validated.params.reviewId,res.locals.validated.body,res.locals.requestId)));
  return router;
}
