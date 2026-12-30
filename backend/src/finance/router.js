import { Router } from 'express';
import { createAuthLimiter } from '../auth/router.js';
import { z } from 'zod';
import { authenticate, requireRoles } from '../auth/middleware.js';
import { databaseIdSchema as id, validate } from '../shared/validation.js';
import { sendSuccess } from '../shared/http.js';
import { demoTransfer } from '../bookings/schemas.js';
import { cooperationTermsInput, cooperationAcceptInput, payoutInput, payoutVerifyInput, payoutSupplementInput, feeInput, cooperationOperationInput } from './cooperation.js';
import { settlementInput, orderInput, queueInput, orderCommands, refundRecipientInput, refundVerification, householdOutboundFilters, payoutScheduleInput } from './outbound-orders.js';
import { reserveFinanceInput, debtConsentInput, debtConsentAction, debtOffsetInput } from './debt.js';
import { financeSource, platformExpenseFilters, platformExpenseInput, platformExpenseOperation, reportCsv, reportFilters } from './reporting.js';
import { bookingFinanceCsv } from './documents.js';
import { householdVoucherInput, platformVoucherInput } from './vouchers.js';

export function createFinanceRouter(service,authService,cooperation){
  const router=Router();
  const auth=authenticate(authService),host=requireRoles('HOUSEHOLD'),admin=requireRoles('ADMIN');
  const $=asyncHandler=>async(_req,res)=>{
    res.set('Cache-Control','no-store');
    sendSuccess(res,await asyncHandler(res.locals.auth,res.locals.validated??{},res.locals.requestId));
  };
  const bid=z.strictObject({bookingId:id}),hid=z.strictObject({householdId:id});
  const attempt=z.strictObject({mode:z.enum(['STANDARD','FULL']),idempotencyKey:z.string().min(16).max(100).regex(/^[a-zA-Z0-9_-]+$/)});
  router.post('/payments/sepay/sandbox/webhook',async(req,res)=>{
    res.set('Cache-Control','no-store');
    await service.sePayWebhook(req.get('authorization'),req.body);
    res.status(201).json({success:true});
  });
  router.post('/payments/sepay/webhook',createAuthLimiter({windowMs:60000,maxIp:600}),async(req,res)=>{
    res.set('Cache-Control','no-store');
    await service.sePayProductionWebhook(req.get('authorization'),req.body);
    res.status(201).json({success:true});
  });
  router.post('/bookings/:bookingId/payment-attempts',auth,requireRoles('CUSTOMER','HOUSEHOLD'),validate({params:bid,body:attempt}),
    $((actor,{params,body},requestId)=>service.paymentAttempt(actor,params.bookingId,body,requestId)));
  router.get('/admin/finance/receipts',auth,admin,validate({query:z.strictObject({before:id.optional(),needsReview:z.enum(['true','false']).optional()})}),
    $((actor,{query})=>service.paymentReceipts(actor,query)));
  const receiptParams=z.strictObject({receiptId:id});
  router.get('/admin/finance/receipts/:receiptId/notes',auth,admin,validate({params:receiptParams,query:z.strictObject({before:id.optional()})}),
    $((actor,{params,query})=>service.paymentReceiptNotes(actor,params.receiptId,query)));
  router.post('/admin/finance/receipts/:receiptId/notes',auth,admin,validate({params:receiptParams,
    body:z.strictObject({note:z.string().trim().min(5).max(2000),idempotencyKey:z.uuid()})}),
    $((actor,{params,body},requestId)=>service.recordReceiptNote(actor,params.receiptId,body,requestId)));
  router.post('/admin/finance/reconcile',auth,admin,validate({body:z.strictObject({transactionId:z.uuid()})}),
    $((actor,{body})=>service.reconcilePayment(actor,body.transactionId)));
  router.get('/admin/finance/report',auth,admin,validate({query:reportFilters}),$((actor,{query})=>service.financeReport(actor,query)));
  router.get('/admin/finance/report.csv',auth,admin,validate({query:reportFilters}),async(_req,res)=>{
    const report=await service.financeReport(res.locals.auth,res.locals.validated.query);
    res.set({'Cache-Control':'no-store','Content-Disposition':'attachment; filename="nep-finance.csv"'}).type('text/csv').send(reportCsv(report));
  });
  const expenses='/admin/finance/platform-expenses',expenseId=z.strictObject({id});
  router.get(expenses,auth,admin,validate({query:platformExpenseFilters}),$((actor,{query})=>service.financeExpenses(actor,query)));
  router.post(expenses,auth,admin,validate({body:platformExpenseInput}),$((actor,{body})=>service.writeFinanceExpense(actor,body)));
  router.get(`${expenses}/:id`,auth,admin,validate({params:expenseId,query:z.strictObject({source:financeSource.optional()})}),
    $((actor,{params,query})=>service.financeExpenseDetails(actor,params.id,query.source)));
  router.post(`${expenses}/:id/events`,auth,admin,validate({params:expenseId,body:platformExpenseOperation}),
    $((actor,{params,body})=>service.writeFinanceExpense(actor,body,params.id)));
  router.get('/admin/finance/fulfillment-policies',auth,admin,$(actor=>service.financeFulfillmentPolicies(actor)));
  for(const [prefix,role,platform,schema] of [['/admin',admin,true,platformVoucherInput],['/households/me',host,false,householdVoucherInput]]){
    router.get(`${prefix}/finance/vouchers`,auth,role,$(actor=>service.vouchers(actor,platform)));
    router.post(`${prefix}/finance/vouchers`,auth,role,validate({body:schema}),$((actor,{body})=>service.createVoucher(actor,body,platform)));
  }
  for(const [prefix,role,audience] of [['/bookings',requireRoles('CUSTOMER','HOUSEHOLD'),'customer'],
    ['/households/me/bookings',host,'household'],['/admin/bookings',admin,'admin']]){
    const path=`${prefix}/:bookingId/finance-statement`;
    router.get(path,auth,role,validate({params:bid}),$((actor,{params})=>service.financeBookingDocument(actor,params.bookingId,audience)));
    router.get(`${path}.csv`,auth,role,validate({params:bid}),async(_req,res)=>{
      const document=await service.financeBookingDocument(res.locals.auth,res.locals.validated.params.bookingId,audience);
      res.set({'Cache-Control':'no-store','Content-Disposition':`attachment; filename="nep-${document.reference}.csv"`})
        .type('text/csv').send(bookingFinanceCsv(document));
    });
  }
  router.get('/admin/finance/settlements',auth,admin,validate({query:z.strictObject({before:id.optional()})}),
    $((actor,{query})=>service.outboundQueue(actor,query,true)));
  router.get('/admin/finance/payout-overview',auth,admin,validate({query:z.strictObject({period:z.literal('LATEST').optional()})}),
    $((actor,{query})=>service.payoutOverview(actor,query)));
  router.put('/admin/finance/payout-schedule',auth,admin,validate({body:payoutScheduleInput}),
    $((actor,{body},requestId)=>service.savePayoutSchedule(actor,body,requestId)));
  router.get('/households/me/finance/outbound',auth,host,validate({query:householdOutboundFilters}),$((actor,{query})=>service.outboundHousehold(actor,query)));
  router.get('/admin/finance/outbound-balances/:kind',auth,admin,validate({params:z.strictObject({kind:z.enum(['payout','refund','debt'])}),
    query:z.strictObject({before:id.optional(),householdId:id.optional()})}),$((actor,{query,params})=>service.outboundBalances(actor,query,params.kind)));
  router.post('/admin/bookings/:bookingId/settlement',auth,admin,validate({params:bid,body:settlementInput}),
    $((actor,{params,body},ref)=>service.outboundSettle(actor,params.bookingId,body,ref)));
  router.put('/bookings/:bookingId/refund-recipient',auth,requireRoles('CUSTOMER','HOUSEHOLD'),validate({params:bid,body:refundRecipientInput}),
    $((actor,{params,body},ref)=>service.outboundRecipient(actor,params.bookingId,body,false,ref)));
  router.get('/admin/bookings/:bookingId/refund-recipient',auth,admin,validate({params:bid}),
    $((actor,{params})=>service.outboundRecipientDetails(actor,params.bookingId)));
  router.post('/admin/bookings/:bookingId/refund-recipient/verify',auth,admin,validate({params:bid,body:refundVerification}),
    $((actor,{params,body},ref)=>service.outboundRecipient(actor,params.bookingId,body,true,ref)));
  const oid=z.strictObject({orderId:id}),orders='/admin/finance/outbound-orders';
  router.get(orders,auth,admin,validate({query:queueInput}),$((actor,{query})=>service.outboundQueue(actor,query)));
  router.post(orders,auth,admin,validate({body:orderInput}),$((actor,{body})=>service.outboundCreate(actor,body)));
  router.get(`${orders}/:orderId`,auth,admin,validate({params:oid}),$((actor,{params})=>service.outboundAdmin(actor,params)));
  for(const [action,schema] of Object.entries(orderCommands)){
    router.post(`${orders}/:orderId/${action}`,auth,admin,validate({params:oid,body:schema}),
      $((actor,{params,body})=>service.outboundAdmin(actor,{...params,action,body})));
  }
  const debt='/admin/bookings/:bookingId/debt';
  router.post('/households/me/bookings/:bookingId/debt/payment-claim',auth,host,validate({params:bid,body:z.strictObject({})}),
    $((actor,{params})=>service.debtClaim(actor,params.bookingId)));
  router.post('/households/me/bookings/:bookingId/debt/offset-consent',auth,host,validate({params:bid,body:debtConsentInput}),
    $((actor,{params,body},ref)=>service.consentDebtOffset(actor,params.bookingId,body,ref)));
  router.get('/households/me/bookings/:bookingId/debt/offset-consent',auth,host,validate({params:bid}),
    $((actor,{params})=>service.debtOffsetConsents(actor,params.bookingId)));
  router.post('/households/me/bookings/:bookingId/debt/offset-consent/action',auth,host,validate({params:bid,body:debtConsentAction}),
    $((actor,{params,body},ref)=>service.changeDebtOffsetConsent(actor,params.bookingId,body,ref)));
  router.post(`${debt}/offset`,auth,admin,validate({params:bid,body:debtOffsetInput}),
    $((actor,{params,body},ref)=>service.applyDebtOffset(actor,params.bookingId,body,ref)));
  router.post(`${debt}/fund-refund`,auth,admin,validate({params:bid,body:reserveFinanceInput}),
    $((actor,{params,body},ref)=>service.fundDebtRefund(actor,params.bookingId,body,ref)));
  router.post('/admin/finance/demo-debt-repayments/:intentId',auth,admin,validate({params:z.strictObject({intentId:id}),body:demoTransfer}),
    $((actor,{params,body})=>service.simulateDebtReceipt(actor,params.intentId,body)));
  if(!cooperation)return router;
  const mine='/households/me/cooperation',owned='/admin/cooperation/:householdId';
  router.get(mine,auth,host,$(actor=>cooperation.get(actor)));
  router.post(`${mine}/agreement`,auth,host,validate({body:cooperationAcceptInput}),$((actor,{body},ref)=>cooperation.accept(actor,body,ref)));
  router.put(`${mine}/payout-account`,auth,host,validate({body:payoutInput}),$((actor,{body},ref)=>cooperation.saveAccount(actor,body,ref)));
  router.post(`${mine}/invoices`,auth,host,validate({body:feeInput}),$((actor,{body},ref)=>cooperation.invoice(actor,body,ref)));
  router.get('/admin/cooperation/revenue',auth,admin,$(actor=>cooperation.revenue(actor)));
  router.get('/admin/cooperation/payout-verifications',auth,admin,validate({query:z.strictObject({before:id.optional()})}),
    $((actor,{query})=>cooperation.payoutVerificationQueue(actor,query.before)));
  router.get('/admin/cooperation',auth,admin,validate({query:z.strictObject({before:id.optional(),q:z.string().trim().min(1).max(120).optional(),
    status:z.enum(['ACTIVE','EXPIRING','EXPIRED','NOT_ACTIVATED','PAUSED','SUSPENDED','TERMINATED']).optional(),renewBefore:z.iso.date().optional()})}),
    $((actor,{query})=>cooperation.list(actor,query)));
  router.post('/admin/cooperation/revenue/recognize',auth,admin,$(actor=>cooperation.recognize(actor)));
  router.post('/admin/cooperation/terms',auth,admin,validate({body:cooperationTermsInput}),$((actor,{body})=>cooperation.addTerms(actor,body)));
  router.get(owned,auth,admin,validate({params:hid}),$((actor,{params})=>cooperation.get(actor,params.householdId)));
  router.post(`${owned}/verify-payout`,auth,admin,validate({params:hid,body:payoutVerifyInput}),
    $((actor,{params,body},ref)=>cooperation.verifyAccount(actor,params.householdId,body,ref)));
  router.patch(`${owned}/operation`,auth,admin,validate({params:hid,body:cooperationOperationInput}),
    $((actor,{params,body},ref)=>cooperation.changeOperation(actor,params.householdId,body,ref)));
  router.post(`${owned}/payout-supplement`,auth,admin,validate({params:hid,body:payoutSupplementInput}),
    $((actor,{params,body},ref)=>cooperation.requestPayoutSupplement(actor,params.householdId,body,ref)));
  router.post('/admin/finance/demo-fees/:intentId',auth,admin,validate({params:z.strictObject({intentId:id}),body:demoTransfer}),
    $((actor,{params,body})=>service.simulateFee(actor,params.intentId,body)));
  return router;
}
