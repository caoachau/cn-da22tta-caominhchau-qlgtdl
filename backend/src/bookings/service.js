import { AppError } from '../shared/errors.js';
import { lockCurrentActor, readCurrentActor } from '../auth/transaction.js';
import { databaseIdSchema } from '../shared/validation.js';
import { digest, json } from '../services/models.js';
import { iso } from '../calendar/models.js';
import { createAvailabilityService } from './availability-service.js';
import { bookingOf, itemOf, entryOf, reviewOf, ledgerSummary, cancellationOf } from './models.js';
import { holdWindow } from './hold-policy.js';
import { cancellationMethods } from './cancellation-service.js';
import { writeQuotedItems } from './reservation-writer.js';
import { demoPaymentPolicyOf, bookingDemoPayment, demoPaymentStage, openDemoAdvance, applyDemoTransfer } from './demo-payment.js';
import { bookingFinanceMethods, syncDemoReceipts } from '../finance/booking-finance.js';
import { financePolicyOf } from '../finance/policy.js';
import { bookingProviderAttempt, createCharge, openProviderAdvance, paymentPolicyOf, projectProviderPayment, receiveProviderTransfer } from '../finance/payments.js';
import { fulfillmentMethods, fulfillmentStage, fulfillmentView } from '../finance/fulfillment.js';
import { outboundMethods } from '../finance/outbound-orders.js';
import { financeReportingMethods } from '../finance/reporting.js';
import { bookingFinanceDocument } from '../finance/documents.js';
import { bookingFinancialState } from '../finance/booking-state.js';
import { finishVoucher, quoteVoucher, reserveVoucher, voucherMethods } from '../finance/vouchers.js';
import { fulfillmentPolicyOf, snapshotFulfillmentPolicy } from '../finance/fulfillment-policy.js';
import { assertNoDispute, createCancellationObligation } from '../finance/fulfillment-money.js';
import * as schemas from './schemas.js';

const parse=(schema,value)=>{const result=schema.safeParse(value);if(!result.success)throw new AppError('INVALID_REQUEST');return result.data;};
const query=(schema,input)=>{try{return schemas.query(schema,input);}catch{throw new AppError('INVALID_REQUEST');}};
const match=(a,b)=>{if(a!==b)throw new AppError('STALE_VERSION');};
const page=(items,total,input)=>({items,total,page:input.page,pageSize:input.pageSize});
const activeOwner=u=>u&&u.role==='HOUSEHOLD'&&u.status==='ACTIVE'&&!u.disabled_at;
const projectedReview=(row,privileged=false)=>{
  if(!row)return null;
  const result=reviewOf(row);
  if(!privileged&&(row.moderation_status!=='APPROVED'||row.hidden_at||row.reply_status!=='APPROVED'))result.reply=null;
  return result;
};

export function createBookingService({repository,availabilityService=createAvailabilityService(),demoPaymentPolicy=null,financeLedgerEnabled=false,
  paymentProvider=null,cooperation=null,fulfillmentSecret=null,fulfillmentStorage=null,outboundOptions=null}){
  const productionPayment=paymentProvider?.source==='PLATFORM_VERIFIED'&&paymentProvider.syncMode==='POLLING';
  if((financeLedgerEnabled&&!(demoPaymentPolicy||paymentProvider))||
      (fulfillmentSecret&&!paymentProvider)||
      (outboundOptions&&(!fulfillmentSecret||!['DEMO','PLATFORM_VERIFIED'].includes(paymentProvider?.source)))||
      ((demoPaymentPolicy||financeLedgerEnabled||paymentProvider||cooperation||fulfillmentSecret||outboundOptions)&&process.env.NODE_ENV!=='test'&&
        !(productionPayment&&!demoPaymentPolicy&&fulfillmentSecret))){
    throw new Error('The demo finance ledger requires an isolated test server');
  }
  async function context(tx,auth,target,{acquire=false}={}){
    if(!target)throw new AppError('NOT_FOUND');
    const {actor,users}=await lockCurrentActor(tx,auth,acquire?['CUSTOMER','HOUSEHOLD']:['CUSTOMER','HOUSEHOLD','ADMIN'],[target.owner_user_id,target.customer_user_id].filter(Boolean).map(String));
    const household=await tx.household(target.household_id??target.id,true);
    if(!household||String(household.owner_user_id)!==String(target.owner_user_id))throw new AppError('NOT_FOUND');
    if(acquire&&(!activeOwner(users.get(String(target.owner_user_id)))||actor.id===String(target.owner_user_id)))throw new AppError('FORBIDDEN');
    return {actor,household,at:(await tx.databaseNow()).now_at};
  }
  async function bookingContext(tx,auth,bookingId){
    parse(databaseIdSchema,bookingId);const state=await context(tx,auth,await tx.bookingTarget(bookingId));
    const row=await tx.booking(bookingId,state.household.id);
    const owner=state.actor.role==='HOUSEHOLD'&&String(state.household.owner_user_id)===state.actor.id;
    const customer=String(row?.customer_user_id)===state.actor.id;
    if(!row||(!owner&&!customer&&state.actor.role!=='ADMIN'))throw new AppError('FORBIDDEN');
    return {...state,row,owner,customer};
  }
  async function offlineContext(tx,auth){
    const {actor}=await lockCurrentActor(tx,auth,['HOUSEHOLD']);
    const owned=await tx.ownedHousehold(actor.id);
    if(!owned)throw new AppError('FORBIDDEN');
    const household=await tx.household(owned.id,true);
    if(!household||String(household.owner_user_id)!==actor.id)throw new AppError('FORBIDDEN');
    return {actor,household,at:(await tx.databaseNow()).now_at};
  }
  async function audit(tx,state,action,requestId,before,after,reason=null,entityType='BOOKING',entityId=state.row?.id){
    if(typeof requestId!=='string'||!requestId||requestId.length>100)throw new AppError('INVALID_REQUEST');
    await tx.event({householdId:state.household.id,actor:state.actor,entityType,entityId,action,requestId,reason,before:before??null,after:after??null});
  }
  async function notify(tx,row,key,type,title,body){
    const target=await tx.householdTarget(row.household_id);
    await tx.notifyBooking(target.owner_user_id,row,key,type,title,body,'host');
    if(row.customer_user_id)await tx.notifyBooking(row.customer_user_id,row,key,type,title,body,'customer');
  }
  async function expire(tx,row,at){
    if(row.status!=='PENDING')return false;
    const set=await tx.bookingSet(row.current_reservation_set_id);
    if(+row.hold_expires_at>+at&&set?.status==='HELD'&&!set.released_at&&+set.expires_at>+at)return false;
    if(fulfillmentPolicyOf(row)){
      await createCancellationObligation(tx,row,{cause:'HOLD_EXPIRED',basis:at,key:'hold-expired'});
    }
    await finishVoucher(tx,row);
    await tx.transition(row,'EXPIRED','Hết thời hạn giữ chỗ',at);
    await tx.history(row.household_id,row.id,'PENDING','EXPIRED',null,'SYSTEM','Hết thời hạn giữ chỗ');
    for(const request of await tx.cancellations(row.id))if(request.status==='OPEN')await tx.closeCancellation(request.id,'CLOSED','Hết thời hạn giữ chỗ','HOLD_EXPIRED',null,at);
    await tx.closeBookingChanges(row.id,at,'Hết thời hạn giữ chỗ','HOLD_EXPIRED');
    await notify(tx,row,`booking:${row.id}:EXPIRED`,'BOOKING_EXPIRED','Booking đã hết hạn giữ chỗ','Thời hạn xác nhận hoặc thanh toán đã hết. Chỗ đã được giải phóng.');
    row.status='EXPIRED';row.closed_at=at;row.closed_reason='Hết thời hạn giữ chỗ';return true;
  }
  async function heldBookingPaymentDeadline(tx,row,household,at){
    const policy=paymentPolicyOf(row);
    if(!productionPayment||row.status!=='PENDING'||policy?.source!==paymentProvider.source||
      policy.bankAccountId!==paymentProvider.accountId||!paymentProvider.instructions||paymentProvider.sync.status!=='HEALTHY'||
      household.archived_at||household.approval_status!=='APPROVED')return null;
    const set=await tx.bookingSet(row.current_reservation_set_id);
    if(!set||set.status!=='HELD'||set.released_at||+set.expires_at<=+at)return null;
    const items=await tx.bookingItems(row.current_reservation_set_id);
    if(!items.length||items.some(item=>!['ROOM','SERVICE'].includes(item.kind)))return null;
    const deadline=Math.min(+row.hold_expires_at,+set.expires_at,+at+Math.min(15,Number(policy.paymentMinutes))*60000,+row.first_starts_at);
    return deadline>+at?new Date(deadline):null;
  }
  async function detail(tx,row,state){
    const entries=await tx.entries(row.id),review=await tx.bookingReview(row.id),cancellations=await tx.cancellations(row.id);
    const booking=bookingOf(row,entries,review,cancellations),at=(await tx.databaseNow()).now_at;
    const payment=paymentPolicyOf(row)?await projectProviderPayment(tx,row,at,paymentProvider,Boolean(booking.pendingCancellation)):
      await bookingDemoPayment(tx,row,at,{cancellation:Boolean(booking.pendingCancellation)});
    if(payment)booking.paymentStage=demoPaymentStage(row,payment.intents,payment.appliedVnd);
    if(paymentPolicyOf(row)?.source==='PLATFORM_VERIFIED'&&Number(paymentPolicyOf(row).advancePercent)===100)booking.paymentFullOnly=true;
    const owner=state?.actor.role==='HOUSEHOLD'&&String(state.household.owner_user_id)===state.actor.id;
    const customer=String(row.customer_user_id)===state?.actor.id,live=['PENDING','CONFIRMED'].includes(row.status),future=+at<+row.first_starts_at;
    const allowedActions=[];
    if(live){
      if(booking.pendingCancellation){
        if(customer&&future)allowedActions.push('withdrawCancellation');
        if(owner&&!await tx.hasServiceActivity(row.current_reservation_set_id))allowedActions.push('confirmCancellation');
      }else{
        if(future&&!await tx.hasServiceActivity(row.current_reservation_set_id)){
          if(customer)allowedActions.push('requestCancellation');
          if(customer&&payment&&!payment.intents.length&&row.status==='PENDING'&&await heldBookingPaymentDeadline(tx,row,state.household,at))allowedActions.push('payHeldRoom');
          const financialChange=Boolean(payment&&fulfillmentPolicyOf(row)&&payment.outstandingVnd===0);
          if(row.status==='CONFIRMED'&&((customer&&(!payment||financialChange))||(owner&&financialChange&&row.customer_user_id))&&
              !await tx.openChange(row.id)) allowedActions.push(owner?'proposeChange':'requestChange');
          if(owner)allowedActions.push('cancel');
          if(productionPayment&&customer&&row.status==='CONFIRMED'&&row.source!=='OFFLINE'&&!payment&&entries.length===0&&
            Number(row.total_vnd)>0&&paymentProvider.instructions&&paymentProvider.sync.status==='HEALTHY'&&
            state.household.approval_status==='APPROVED'&&!state.household.archived_at&&!await tx.openChange(row.id))allowedActions.push('enableBankTransfer');
        }
        if(owner&&row.status==='PENDING'&&+at<+row.hold_expires_at){
          if(!payment?.intents.length)allowedActions.push('reject');
          if(future&&!payment?.intents.length&&!state.household.archived_at&&state.household.approval_status==='APPROVED')allowedActions.push('confirm');
        }
        if(owner&&!fulfillmentPolicyOf(row)&&row.status==='CONFIRMED'&&+at>=+row.last_ends_at&&(!payment||payment.outstandingVnd===0))allowedActions.push('complete');
      }
    }
    const reviewDto=projectedReview(review,owner||state?.actor.role==='ADMIN');
    const showFinance=financeLedgerEnabled&&payment&&state?.actor.role==='ADMIN';
    const {financePolicy,...terms}=json(row.terms_snapshot)?.contract??{};
    if(terms.providerPaymentPolicy?.bankAccountId){
      const {bankAccountId,...publicPolicy}=terms.providerPaymentPolicy;
      terms.providerPaymentPolicy=publicPolicy;
    }
    if(financePolicy&&(owner||showFinance))terms.financePolicy=financePolicy;
    const canSimulate=state?.actor.role==='ADMIN'&&(paymentPolicyOf(row)?paymentProvider?.source==='DEMO':Boolean(demoPaymentPolicy));
    const [facts]=fulfillmentSecret&&fulfillmentPolicyOf(row)?await tx.bookingFinancialFacts([row.id]):[];
    if(facts)booking.financeStatus=bookingFinancialState(row,facts,booking.paymentStage,{customer:customer&&!owner});
    const fulfillment=fulfillmentSecret?await fulfillmentView(tx,row,at,{owner,customer,admin:state?.actor.role==='ADMIN',
      settled:facts?Boolean(Number(facts.settled)):undefined}):null;
    if(fulfillment)booking.fulfillmentStage=fulfillment.stage;
    if(booking.financeStatus){
      if(payment?.adjustment?.dueVnd>0)booking.financeStatus.payment='AWAITING_ADJUSTMENT';
      if(row.status==='CONFIRMED'&&fulfillment&&fulfillment.stage!=='DISPUTED')booking.financeStatus.service=fulfillment.stage;
    }
    if(owner&&fulfillment?.arrivalAt&&row.customer_user_id&&row.status==='CONFIRMED'&&fulfillment.stage!=='DISPUTED'&&
        !fulfillment.customerConfirmedAt&&!fulfillment.householdConfirmedAt&&!fulfillment.reviewReason&&!booking.pendingCancellation&&
        +at<+row.last_ends_at&&payment?.outstandingVnd===0&&!await tx.openChange(row.id)) allowedActions.push('proposeSupplement');
    if(fulfillment?.stage==='DISPUTED'||fulfillment?.arrivalAt){
      for(const action of ['cancel','requestCancellation','confirmCancellation','requestChange','proposeChange']){
        const index=allowedActions.indexOf(action);
        if(index>=0)allowedActions.splice(index,1);
      }
    }
    const outbound=state?.actor?await outgoing.outboundProjection(tx,{...state,row,owner,customer}):null;
    const paymentReview=payment&&outbound?{
      needsReview:payment.needsReview&&outbound.currentUnallocatedVnd>0,
      reviewUnallocatedVnd:Math.min(payment.unappliedVnd,outbound.currentUnallocatedVnd),
    }:{};
    return {booking,allowedActions,...(fulfillment?{fulfillment}:{}),...(outbound?{outbound:outbound.view}:{}),...(showFinance?{financeLedgerEnabled:true}:{}),...(payment?{payment:{...payment,...paymentReview,canSimulate}}:{}),cancellations:cancellations.map(cancellationOf),serverNow:iso(at),items:(await tx.bookingItems(row.current_reservation_set_id)).map(itemOf),entries:entries.filter(e=>!customer||owner||['RECEIPT','REFUND','REFUND_AGREEMENT','REFUND_ADJUSTMENT'].includes(e.entry_type)).map(e=>{const dto=entryOf(e);return customer&&!owner?{...dto,note:'Hộ ghi nhận giao dịch; liên hệ hộ nếu cần đối chiếu.',externalReference:null}:dto;}),review:reviewDto,
      terms,history:(await tx.histories(row.id)).map(h=>({from:h.from_status,to:h.to_status,actorType:h.actor_type,reason:h.reason,createdAt:iso(h.created_at)}))};
  }
  async function scope(tx,auth,adminOnly=false,audience='host'){
    const {actor}=await lockCurrentActor(tx,auth,adminOnly?['ADMIN']:['CUSTOMER','HOUSEHOLD','ADMIN']);
    if(actor.role==='ADMIN')return {actor,filter:{}};
    if(actor.role==='CUSTOMER'||audience==='customer')return {actor,filter:{customerId:actor.id}};
    const found=await tx.ownedHousehold(actor.id);if(!found)throw new AppError('FORBIDDEN');
    const household=await tx.household(found.id,true);return {actor,household,filter:{householdId:String(household.id)}};
  }
  async function ingest(tx,event,intent,state){
    const {household,at}=state;
    let {row}=state;
    if(row&&event.source==='PLATFORM_VERIFIED'&&paymentPolicyOf(row)?.bankAccountId!==event.accountId){
      throw new AppError('INVALID_REQUEST');
    }
    if(row&&await expire(tx,row,at))row=await tx.booking(row.id,row.household_id);
    const result=await receiveProviderTransfer(tx,event,{intent,row,household,at,fee:cooperation?.fee});
    if(!result.replayed){
      tx.changeAdmin('bookings');
      if(household&&!row)tx.changeUser(household.owner_user_id,'bookings');
    }
    if(row&&!result.replayed){
      const fresh=await tx.booking(row.id,row.household_id);
      const payment=await projectProviderPayment(tx,fresh,at,paymentProvider,false);
      const stage=demoPaymentStage(fresh,payment.intents,payment.appliedVnd);
      const message=result.applied===0?'Khoản thanh toán cần đối soát':{
        AWAITING_ADVANCE:Number(paymentPolicyOf(fresh)?.advancePercent)===100?'Chờ thanh toán đủ':'Chờ thanh toán trước',AWAITING_BALANCE:'Chờ thanh toán còn lại',PAID:'Đã thanh toán đủ',
      }[stage]??'Đã ghi nhận thanh toán';
      await notify(tx,row,`provider-receipt:${result.receiptId}`,'BOOKING_MONEY_UPDATED',message,'Mở đơn để xem khoản thanh toán và trạng thái mới nhất.');
    }
    return result;
  }
  async function ingestByCode(event,auth=null){
    return repository.transaction(async tx=>{
      const intent=event.code?await tx.providerIntentTarget(event.source,event.code):null;
      const target=intent?.booking_id?await tx.bookingTarget(intent.booking_id):
        intent?await tx.householdTarget(intent.household_id):null;
      const actors=[...new Set([target?.owner_user_id,target?.customer_user_id].filter(Boolean).map(String))]
        .sort((a,b)=>BigInt(a)<BigInt(b)?-1:1);
      if(auth)await lockCurrentActor(tx,auth,['ADMIN'],actors);
      else for(const id of actors)await tx.findUserById(id,true);
      const household=intent?await tx.household(intent.household_id,true):null;
      const row=intent?.booking_id?await tx.booking(intent.booking_id,intent.household_id):null;
      const at=(await tx.databaseNow()).now_at;
      return ingest(tx,event,intent,{row,household,at});
    });
  }
  async function onlineQuote(tx,state,input){
    let quote=await quoteVoucher(tx,state,await availabilityService.quote(tx,state.household,input,state.at),input.voucherCode,vouchersEnabled,{householdOnly:productionPayment});
    const standard={quote,window:holdWindow(state.at,quote.firstStartsAt),active:null,instant:null,provider:paymentProvider};
    if(productionPayment){
      const active=quote.totalVnd>0?await tx.activeFinancePolicy(paymentProvider.source,state.at):null;
      const fulfillment=active?await tx.fulfillmentPolicy(state.at):null;
      const bankTransferAvailable=Boolean(active&&fulfillment&&paymentProvider.instructions&&paymentProvider.sync.status==='HEALTHY');
      const paymentMethod=input.paymentMethod??(bankTransferAvailable?'BANK_TRANSFER':'AT_HOUSEHOLD');
      const bankTransfer=paymentMethod==='BANK_TRANSFER';
      quote={...quote,paymentMethod,paymentMethodOptions:['BANK_TRANSFER','AT_HOUSEHOLD'],bankTransferAvailable,
        paymentFullOnly:bankTransfer&&Number(active?.advance_percent)===100,
        token:digest({quote:quote.token,paymentMethod,policy:bankTransfer&&active?String(active.id):null,fulfillment:bankTransfer&&fulfillment?String(fulfillment.id):null})};
      standard.quote=quote;
      standard.active=bankTransfer?active:null;
      standard.provider=bankTransfer?paymentProvider:null;
      if(!bankTransfer)return standard;
      if(!bankTransferAvailable){standard.window={...standard.window,canHold:false,paymentUnavailable:true};return standard;}
    }else if(input.paymentMethod){
      throw new AppError('INVALID_REQUEST');
    }
    if(!paymentProvider||quote.totalVnd<=0||(!productionPayment&&input.items.some(item=>item.kind!=='SERVICE')))return standard;
    if(!productionPayment){
      for(const item of input.items){
        if(item.kind==='SERVICE'&&!(await tx.slotBookingPreference(item.slotId))?.instant_booking)return standard;
      }
    }
    if(!paymentProvider.instructions||paymentProvider.sync?.status==='CONFIGURATION_REQUIRED'||
        (productionPayment&&paymentProvider.sync.status!=='HEALTHY')){
      throw new AppError('DATABASE_UNAVAILABLE');
    }
    const active=standard.active??await tx.activeFinancePolicy(paymentProvider.source,state.at);
    if(!active){if(productionPayment)throw new AppError('FINANCIAL_CONFLICT');return standard;}
    const duration=Math.min(15,active.payment_minutes)*60000;
    const deadline=productionPayment?Math.min(+state.at+duration,Date.parse(quote.firstStartsAt)):+state.at+duration;
    const canHold=productionPayment?deadline>+state.at:deadline<=Date.parse(quote.firstStartsAt)-2*3600000;
    const token=digest({quote:quote.token,mode:'INSTANT',policy:String(active.id)});
    return {quote:{...quote,token},active,provider:paymentProvider,
      instant:{advanceVnd:Number((BigInt(quote.totalVnd)*BigInt(active.advance_percent)+99n)/100n),
        fullVnd:quote.totalVnd,paymentMinutes:(deadline-+state.at)/60000},
      window:{canHold,holdExpiresAt:new Date(deadline).toISOString(),holdPolicyVersion:productionPayment?'PRODUCTION_INSTANT_PAYMENT_V2':'INSTANT_PAYMENT_V1',
        holdUnavailableReason:canHold?null:'HOLD_WINDOW_TOO_SHORT',serverNow:state.at.toISOString()}};
  }
  const moneyRequest=(kind,input)=>digest({kind,input});
  function existingEntry(entries,input,requestDigest){
    const found=entries.find(e=>json(e.evidence)?.idempotencyKey===input.idempotencyKey);
    if(found&&json(found.evidence).requestDigest!==requestDigest)throw new AppError('IDEMPOTENCY_CONFLICT');
    return found;
  }
  function validateBalances(entries,total){
    const summary=ledgerSummary(entries,total);
    if(summary.receivedVnd<0||summary.refundedVnd<0||summary.refundAgreedVnd<0||summary.refundedVnd>summary.receivedVnd||summary.receivedVnd>total||summary.refundAgreedVnd>summary.receivedVnd||summary.refundedVnd>summary.refundAgreedVnd)throw new AppError('FINANCIAL_CONFLICT');
    for(const agreement of entries.filter(e=>e.entry_type==='REFUND_AGREEMENT')){
      const related=entries.filter(e=>String(e.agreement_id)===String(agreement.id));
      const allowed=Number(agreement.amount_vnd)+related.filter(e=>e.entry_type==='REFUND_ADJUSTMENT').reduce((s,e)=>s+Number(e.amount_vnd),0);
      const paid=related.filter(e=>e.entry_type==='REFUND').reduce((s,e)=>s+Number(e.amount_vnd)*(e.reverses_entry_id?-1:1),0);
      if(allowed<0||paid<0||paid>allowed)throw new AppError('FINANCIAL_CONFLICT');
    }
  }
  const outgoing=outboundMethods({repository,bookingContext,cooperation,provider:paymentProvider,options:outboundOptions,audit,notify});
  const vouchersEnabled=productionPayment||Boolean(outboundOptions&&paymentProvider?.source==='DEMO');
  return {
    paymentPollingEnabled:paymentProvider?.syncMode==='POLLING',
    ...outgoing,
    ...financeReportingMethods({repository,provider:paymentProvider,outboundOptions}),
    ...voucherMethods({repository,enabled:vouchersEnabled,outboundOptions,householdOnly:productionPayment}),
    financeBookingDocument(auth,bookingId,audience){return repository.transaction(async tx=>{
      const state=await bookingContext(tx,auth,bookingId);
      if(audience==='customer'?!state.customer:audience==='household'?!state.owner:state.actor.role!=='ADMIN')throw new AppError('FORBIDDEN');
      const data=await detail(tx,state.row,state);
      if(!data.payment)throw new AppError('NOT_FOUND');
      return bookingFinanceDocument(data,audience);
    });},
    ...cancellationMethods({repository,parse,query,bookingContext,detail,expire,audit,notify}),
    ...fulfillmentMethods({enabled:Boolean(fulfillmentSecret),secret:fulfillmentSecret,storage:fulfillmentStorage,repository,bookingContext,detail,notify,
      mayAdjustSettlement:id=>outboundOptions?.permit(id,'adjust')}),
    async quote(auth,input){input=parse(schemas.cart,input);return repository.transaction(async tx=>{
      const state=await context(tx,auth,await tx.householdTarget(input.householdId),{acquire:true});
      await cooperation?.assertCanReceive(tx,state.household,state.at);
      const {quote,window,instant}=await onlineQuote(tx,state,input);
      return {quote:{...quote,...window,...(instant?{instant}:{}),...(vouchersEnabled?{voucherEligible:true}:{})}};
    });},
    ...bookingFinanceMethods({enabled:financeLedgerEnabled,repository,bookingContext,audit,policySource:paymentProvider?.source}),
    async hold(auth,input,requestId){input=parse(schemas.hold,input);return repository.transaction(async tx=>{
      const state=await context(tx,auth,await tx.householdTarget(input.householdId),{acquire:true});
      const code=`BK-${digest({customerId:state.actor.id,key:input.idempotencyKey}).slice(0,32)}`,requestDigest=digest(input),existing=await tx.bookingByCode(code);
      if(existing){
        if(String(existing.customer_user_id)!==state.actor.id||json(existing.terms_snapshot)?.requestDigest!==requestDigest)throw new AppError('IDEMPOTENCY_CONFLICT');
        await expire(tx,existing,state.at);return {...await detail(tx,await tx.booking(existing.id,state.household.id),state),replayed:true};
      }
      await cooperation?.assertCanReceive(tx,state.household,state.at);
      if(await tx.pendingCount(state.actor.id)+await tx.proposalHoldCount(state.actor.id)>=5)throw new AppError('HOLD_LIMIT');
      const {quote,window,instant,active:instantPolicy,provider:orderProvider}=await onlineQuote(tx,state,input);
      if(quote.token!==input.expectedQuoteToken)throw new AppError('QUOTE_CHANGED');
      if(Boolean(instant)!==Boolean(input.paymentMode))throw new AppError('INVALID_REQUEST');
      if(!window.canHold)throw new AppError(window.paymentUnavailable?'DATABASE_UNAVAILABLE':'HOLD_WINDOW_TOO_SHORT');
      const expiresAt=new Date(window.holdExpiresAt);
      const contract={householdTitle:quote.householdTitle,timeZone:quote.timeZone,confirmation:'Chờ hộ xác nhận trước khi hết hạn giữ chỗ',holdPolicyVersion:window.holdPolicyVersion,hold:'Tối đa 24 giờ, hết hạn trước giờ sử dụng 2 giờ, cần ít nhất 30 phút phản hồi.',cancellation:'Khách gửi hủy trước giờ bắt đầu. Chỗ được giữ đến khi hộ xác nhận hủy; đơn chưa xác nhận vẫn hết hạn theo hạn cũ. Thu/hoàn tiền ghi riêng.'};
      if(productionPayment)contract.paymentMethod=quote.paymentMethod;
      if(quote.voucher)contract.voucher=quote.voucher;
      if(orderProvider&&quote.totalVnd>0){
        const active=instantPolicy??await tx.activeFinancePolicy(orderProvider.source,state.at);
        if(!active)throw new AppError('FINANCIAL_CONFLICT');
        contract.financePolicy=financePolicyOf(active);
        contract.providerPaymentPolicy={id:String(active.id),source:active.source,advancePercent:active.advance_percent,
          paymentMinutes:active.payment_minutes};
        if(productionPayment)contract.providerPaymentPolicy.bankAccountId=orderProvider.accountId;
        contract.confirmation='Đơn được xác nhận khi hộ đồng ý phục vụ và hệ thống xác thực đủ khoản trả trước.';
        if(fulfillmentSecret)contract.fulfillmentPolicy=await snapshotFulfillmentPolicy(tx,quote.items,state.at);
      }else if(demoPaymentPolicy&&quote.totalVnd>0){
        contract.demoPaymentPolicy=demoPaymentPolicy;
        if(financeLedgerEnabled){
          const active=await tx.activeFinancePolicy('DEMO',state.at);
          if(!active)throw new AppError('FINANCIAL_CONFLICT');
          contract.financePolicy=financePolicyOf(active);
          contract.demoPaymentPolicy={version:contract.financePolicy.id,advancePercent:active.advance_percent,
            paymentMinutes:active.payment_minutes};
        }
        contract.confirmation='Sau khi hộ đồng ý phục vụ, đơn xác nhận khi đủ khoản thanh toán trước mô phỏng.';
      }
      if(instant){
        contract.instantPaymentMode=productionPayment&&Number(instantPolicy.advance_percent)===100?'FULL':input.paymentMode;
        contract.hold=`Chỗ được giữ tối đa ${instant.paymentMinutes} phút để thanh toán.`;
        contract.confirmation='Hệ thống xác nhận chỗ sau khi đối soát đủ số tiền kỳ này.';
      }
      const bookingId=await tx.createBooking({household_id:state.household.id,booking_code:code,customer_user_id:state.actor.id,created_by:state.actor.id,source:'ONLINE',status:'PENDING',
        contact_name:input.contact.name,contact_phone:input.contact.phone,contact_email:input.contact.email,first_starts_at:new Date(quote.firstStartsAt),last_ends_at:new Date(quote.lastEndsAt),total_vnd:quote.totalVnd,
        terms_snapshot:JSON.stringify({contract,requestDigest}),hold_expires_at:expiresAt});
      const setId=await tx.createSet({household_id:state.household.id,booking_id:bookingId,status:'HELD',hold_started_at:state.at,expires_at:expiresAt,total_vnd:quote.totalVnd,
        terms_snapshot:JSON.stringify(contract),first_starts_at:new Date(quote.firstStartsAt),last_ends_at:new Date(quote.lastEndsAt)});
      await tx.setCurrent(bookingId,setId);
      await writeQuotedItems(tx,state.household.id,setId,quote.items);
      await reserveVoucher(tx,bookingId,quote.voucher,state.actor.id);
      await tx.history(state.household.id,bookingId,null,'PENDING',state.actor.id,'CUSTOMER',
        instant?'Khách đặt ngay, chờ thanh toán':'Khách gửi yêu cầu giữ chỗ');
      state.row=await tx.booking(bookingId,state.household.id);
      if(instant){
        await openProviderAdvance(tx,state.row,state.at,{full:contract.instantPaymentMode==='FULL'});
        state.row=await tx.booking(bookingId,state.household.id);
      }
      await audit(tx,state,'BOOKING_HELD',requestId,null,{status:'PENDING',totalVnd:quote.totalVnd});
      if(contract.fulfillmentPolicy)await tx.ensureFulfillment(state.row);
      if(instant){
        await notify(tx,state.row,`booking:${bookingId}:PENDING`,'BOOKING_HELD',
          'Chờ thanh toán để xác nhận chỗ','Mở đơn để theo dõi thời hạn và trạng thái thanh toán.');
      }else{
        await notify(tx,state.row,`booking:${bookingId}:PENDING`,'BOOKING_HELD',
          'Có yêu cầu đặt chỗ mới','Vui lòng xử lý trước thời hạn giữ chỗ ghi trên booking.');
      }
      return {...await detail(tx,state.row,state),replayed:false};
    });},
    async quoteOffline(auth,input){
      input=parse(schemas.offlineQuote,input);
      return repository.transaction(async tx=>{
        const state=await offlineContext(tx,auth);
        return {quote:await availabilityService.quote(tx,state.household,input,state.at)};
      });
    },
    async recordOffline(auth,input,requestId){
      input=parse(schemas.offlineBooking,input);
      return repository.transaction(async tx=>{
        const state=await offlineContext(tx,auth);
        const householdId=state.household.id;
        const code=`BK-${digest({source:'OFFLINE',householdId:String(householdId),key:input.idempotencyKey}).slice(0,32)}`;
        const requestDigest=digest(input),existing=await tx.bookingByCode(code);
        if(existing){
          if(String(existing.household_id)!==String(householdId)||existing.source!=='OFFLINE'||
            json(existing.terms_snapshot)?.requestDigest!==requestDigest)throw new AppError('IDEMPOTENCY_CONFLICT');
          return {...await detail(tx,existing,state),replayed:true};
        }
        const quote=await availabilityService.quote(tx,state.household,input,state.at);
        if(quote.token!==input.expectedQuoteToken)throw new AppError('QUOTE_CHANGED');
        const contract={
          householdTitle:quote.householdTitle,timeZone:quote.timeZone,
          customerRequest:input.agreementNote,
          confirmation:'Hộ đã ghi nhận khách đồng ý đặt chỗ trực tiếp.',
          cancellation:'Khách liên hệ hộ để hủy. Hộ ghi riêng khoản đã thu hoặc đã hoàn.',
        };
        const firstUse=new Date(quote.firstStartsAt),lastUse=new Date(quote.lastEndsAt);
        const bookingId=await tx.createBooking({
          household_id:householdId,booking_code:code,created_by:state.actor.id,source:'OFFLINE',
          offline_channel:input.channel,status:'CONFIRMED',confirmed_at:state.at,
          contact_name:input.contact.name,contact_phone:input.contact.phone,contact_email:input.contact.email,
          first_starts_at:firstUse,last_ends_at:lastUse,total_vnd:quote.totalVnd,
          terms_snapshot:JSON.stringify({contract,requestDigest}),
        });
        const setId=await tx.createSet({
          household_id:householdId,booking_id:bookingId,purpose:'INITIAL',status:'COMMITTED',accepted_at:state.at,
          acceptance_evidence:JSON.stringify({channel:input.channel,note:input.agreementNote,recordedBy:state.actor.id}),
          first_starts_at:firstUse,last_ends_at:lastUse,total_vnd:quote.totalVnd,terms_snapshot:JSON.stringify(contract),
        });
        await writeQuotedItems(tx,householdId,setId,quote.items);
        await tx.setCurrent(bookingId,setId);
        await tx.history(householdId,bookingId,null,'CONFIRMED',state.actor.id,'HOUSEHOLD','Hộ ghi nhận đơn đặt trực tiếp');
        const row=await tx.booking(bookingId,householdId);
        await audit(tx,{...state,row},'BOOKING_OFFLINE_RECORDED',requestId,null,
          {source:'OFFLINE',channel:input.channel,status:'CONFIRMED',totalVnd:quote.totalVnd});
        return {...await detail(tx,row,state),replayed:false};
      });
    },
    async get(auth,bookingId){
      const result=await repository.transaction(async tx=>{
        const state=await bookingContext(tx,auth,bookingId);
        await expire(tx,state.row,state.at);
        return {customer:state.customer,detail:await detail(tx,await tx.booking(bookingId,state.household.id),state)};
      });
      if(result.customer&&paymentProvider?.sandboxQr&&result.detail.payment?.mode==='SEPAY_SANDBOX'){
        // Generate the presentation after the financial transaction releases its locks.
        for(const intent of result.detail.payment.intents.filter(intent=>intent.canApply)){
          const qr=await paymentProvider.sandboxQr(intent.referenceCode,intent.requiredVnd-intent.paidVnd).catch(()=>null);
          if(qr)intent.sandboxQrPng=qr;
        }
      }
      if(result.customer&&productionPayment&&result.detail.payment?.mode==='PLATFORM_VERIFIED'&&result.detail.payment.instructions&&paymentProvider.sync.status==='HEALTHY'){
        for(const intent of result.detail.payment.intents.filter(intent=>intent.canApply)){
          const qr=await paymentProvider.paymentQr(intent.referenceCode,intent.requiredVnd-intent.paidVnd).catch(()=>null);
          if(qr)intent.paymentQrPng=qr;
        }
      }
      return result.detail;
    },
    async list(auth,input,{adminOnly=false,audience='customer'}={}){input=query(schemas.list,input);return repository.transaction(async tx=>{
      const actor=await readCurrentActor(tx,auth,adminOnly?['ADMIN']:audience==='host'?['HOUSEHOLD']:['HOUSEHOLD','CUSTOMER']);
      const household=audience==='host'&&!adminOnly?await tx.ownedHousehold(actor.id):null;
      if(audience==='host'&&!adminOnly&&!household)throw new AppError('FORBIDDEN');
      const filter=adminOnly?{}:household?{householdId:String(household.id)}:{customerId:actor.id};
      const result=await tx.listBookings(filter,input);
      // Expiry is evaluated at reads as well as by the worker. List filters are
      // refreshed by the worker; individual rows always carry an effective state.
      const at=(await tx.databaseNow()).now_at;
      const demoIds=result.rows.filter(demoPaymentPolicyOf).map(row=>String(row.id));
      const demoProgress=demoIds.length?await tx.demoPaymentProgress(demoIds):[];
      const providerIds=result.rows.filter(paymentPolicyOf).map(row=>String(row.id));
      const providerProgress=providerIds.length?await tx.providerBookingProgress(providerIds):[];
      const fulfillmentIds=fulfillmentSecret?result.rows.filter(fulfillmentPolicyOf).map(row=>String(row.id)):[];
      const fulfillmentPreviews=fulfillmentIds.length?await tx.fulfillmentPreviews(fulfillmentIds):[];
      const financeStates=new Map((fulfillmentIds.length?await tx.bookingFinancialFacts(fulfillmentIds):[])
        .map(row=>[String(row.booking_id),row]));
      const items=[];
      for(const row of result.rows){
        const review=await tx.bookingReview(row.id,false);
        const effective=row.status==='PENDING'&&+row.hold_expires_at<=+at?{...row,status:'EXPIRED'}:row;
        const booking=bookingOf(effective,await tx.entries(row.id,false),review,await tx.cancellations(row.id,false));
        if(demoPaymentPolicyOf(row)){
          const progress=demoProgress.filter(item=>String(item.booking_id)===booking.id);
          booking.paymentStage=demoPaymentStage(effective,progress,progress.reduce((sum,item)=>sum+Number(item.applied_vnd),0));
        }else if(paymentPolicyOf(row)){
          const {source}=paymentPolicyOf(row);
          if(source==='PLATFORM_VERIFIED'&&Number(paymentPolicyOf(row).advancePercent)===100)booking.paymentFullOnly=true;
          const progress=providerProgress.filter(item=>String(item.booking_id)===booking.id&&item.source===source);
          const appliedVnd=Math.min(Number(row.total_vnd),progress.filter(item=>!item.adjustment_status||item.adjustment_status==='APPLIED')
            .reduce((sum,item)=>sum+Number(item.paid_vnd),0));
          booking.paymentStage=demoPaymentStage(effective,progress,appliedVnd);
          const purpose={AWAITING_ADVANCE:'BOOKING_ADVANCE',AWAITING_BALANCE:'BOOKING_BALANCE'}[booking.paymentStage];
          const adjustment=effective.status==='CONFIRMED'?progress.find(item=>item.adjustment_status==='WAITING_PAYMENT'&&+item.expires_at>+at):null;
          const first=!booking.pendingCancellation?(adjustment??progress.find(item=>item.purpose===purpose&&+item.expires_at>+at)):null;
          booking.paymentOverview={mode:source,appliedVnd,dueVnd:first?Math.max(0,Number(first.amount_vnd)-Number(first.paid_vnd)):0,
            expiresAt:iso(first?.expires_at??null)};
          const fulfillment=fulfillmentPreviews.find(item=>String(item.booking_id)===booking.id);
          const facts=financeStates.get(booking.id);
          if(facts)booking.financeStatus=bookingFinancialState(effective,facts,booking.paymentStage,{customer:Boolean(filter.customerId)});
          if(fulfillment){
            booking.fulfillmentStage=fulfillmentStage(effective,fulfillment,{disputed:Number(fulfillment.disputed)===1,
              handled:Number(fulfillment.unresolved)===0,outstandingVnd:Number(row.total_vnd)-appliedVnd,settled:Boolean(Number(facts?.settled))});
            if(filter.customerId) booking.customerActionRequired=booking.fulfillmentStage==='NO_SHOW_REVIEW'||
              (booking.fulfillmentStage==='WAITING_CONFIRMATION'&&!fulfillment.customer_confirmed_at);
            if(booking.financeStatus){
              if(adjustment&&booking.paymentOverview.dueVnd>0)booking.financeStatus.payment='AWAITING_ADJUSTMENT';
              if(effective.status==='CONFIRMED'&&booking.fulfillmentStage!=='DISPUTED')booking.financeStatus.service=booking.fulfillmentStage;
            }
          }
        }
        const preview=json(row.first_item_snapshot);
        items.push({...booking,firstItemTitle:preview?.title??null,householdTitle:preview?.householdTitle??null,
          ...(filter.customerId?{hasReview:Boolean(review)}:{})});
      }
      return page(items,result.total,input);
    });},
    async transition(auth,bookingId,action,input,requestId){
      input=parse(schemas.command,input);
      const result=await repository.transaction(async tx=>{
        const state=await bookingContext(tx,auth,bookingId),{row}=state;
        if(state.actor.role==='ADMIN')throw new AppError('FORBIDDEN');
        if(action==='cancel'&&!state.owner)throw new AppError('CANCELLATION_REQUEST_REQUIRED');
        if(await expire(tx,row,state.at))return {error:'HOLD_EXPIRED'};
        const current=await detail(tx,row,state);
        const before=current.booking;match(before.token,input.expectedToken);
        if(before.pendingCancellation)throw new AppError('CANCELLATION_PENDING');
        const next={confirm:'CONFIRMED',reject:'REJECTED',cancel:'CANCELLED',complete:'COMPLETED'}[action];
        if(!next)throw new AppError('INVALID_REQUEST');
        if(action==='cancel'){
          if(!['PENDING','CONFIRMED'].includes(row.status)||+state.at>=+row.first_starts_at||!state.owner)throw new AppError('INVALID_STATE');
          if(fulfillmentPolicyOf(row)){
            if((await tx.fulfillment(row.id))?.checked_in_at)throw new AppError('SERVICE_ALREADY_STARTED');
            await assertNoDispute(tx,row);
          }
        }else if(!state.owner)throw new AppError('FORBIDDEN');
        else if(action==='confirm'){
          if(row.status!=='PENDING'||state.household.archived_at||state.household.approval_status!=='APPROVED'||+state.at>=+row.first_starts_at)throw new AppError('INVALID_STATE');
          const set=await tx.bookingSet(row.current_reservation_set_id);
          if(set?.status!=='HELD'||set.released_at||+set.expires_at<=+state.at)return {error:'HOLD_EXPIRED'};
          if(current.payment){
            if(current.payment.intents.length)return current;
            if(paymentPolicyOf(row)){
              if(paymentPolicyOf(row).source!==paymentProvider?.source)throw new AppError('INVALID_STATE');
              if(productionPayment&&(!paymentProvider.instructions||paymentProvider.sync.status!=='HEALTHY'||paymentPolicyOf(row).bankAccountId!==paymentProvider.accountId))throw new AppError('DATABASE_UNAVAILABLE');
              await openProviderAdvance(tx,row,state.at,{full:productionPayment&&Number(paymentPolicyOf(row).advancePercent)===100});
            }else{
              if(!demoPaymentPolicy)throw new AppError('INVALID_STATE');
              await openDemoAdvance(tx,row,state.at);
            }
            const after=await detail(tx,await tx.booking(row.id,row.household_id),state);
            await audit(tx,state,productionPayment?'PROVIDER_PAYMENT_REQUESTED':'DEMO_PAYMENT_REQUESTED',requestId,before,after.payment,input.reason);
            await notify(tx,row,`booking:${row.id}:PAYMENT_REQUESTED`,'BOOKING_MONEY_UPDATED',after.booking.paymentFullOnly?'Chờ thanh toán đủ':'Chờ thanh toán trước',productionPayment?'Hộ đã đồng ý phục vụ. Mở đơn để xem mã QR, số tiền và hạn thanh toán.':'Hộ đã đồng ý phục vụ. Mở đơn để xem số tiền và thời hạn thanh toán mô phỏng.');
            return after;
          }
        }else if(action==='reject'&&(row.status!=='PENDING'||current.payment?.intents.length))throw new AppError('INVALID_STATE');
        else if(action==='complete'&&(fulfillmentPolicyOf(row)||row.status!=='CONFIRMED'||+state.at<+row.last_ends_at))throw new AppError('INVALID_STATE');
        if(action==='cancel'&&await tx.hasServiceActivity(row.current_reservation_set_id))throw new AppError('SERVICE_ALREADY_STARTED');
        if(action==='cancel')await createCancellationObligation(tx,row,{cause:'HOUSEHOLD',basis:state.at,actorId:state.actor.id,key:'household-cancel'});
        if(action==='reject'||action==='cancel')await finishVoucher(tx,row,{actorId:state.actor.id});
        if(action==='complete'){
          if(current.payment?.outstandingVnd>0)throw new AppError('FINANCIAL_CONFLICT');
          await tx.markServed(row.current_reservation_set_id,state.actor.id,state.at);
        }
        await tx.transition(row,next,input.reason,state.at);
        if(productionPayment&&action==='confirm')await finishVoucher(tx,row,{discountVnd:json(row.terms_snapshot)?.contract?.voucher?.discountVnd??0,actorId:state.actor.id});
        await tx.history(row.household_id,row.id,row.status,next,state.actor.id,state.owner?'HOUSEHOLD':'CUSTOMER',input.reason);
        const after=await detail(tx,await tx.booking(row.id,row.household_id),state);await audit(tx,state,`BOOKING_${next}`,requestId,before,after.booking,input.reason);
        if(['cancel','reject'].includes(action))await tx.closeBookingChanges(row.id,state.at,input.reason,`BOOKING_${next}`);
        await notify(tx,row,`booking:${row.id}:${next}`,`BOOKING_${next}`,{CONFIRMED:'Booking đã được xác nhận',REJECTED:'Hộ dân đã từ chối booking',CANCELLED:'Hộ dân đã hủy booking',COMPLETED:'Booking đã hoàn thành'}[next],input.reason);
        return after;
      });
      if(result.error)throw new AppError(result.error);return result;
    },
    async simulatePayment(auth,bookingId,intentId,input,requestId){
      if(!demoPaymentPolicy&&paymentProvider?.source!=='DEMO')throw new AppError('NOT_FOUND');
      input=parse(schemas.demoTransfer,input);parse(databaseIdSchema,intentId);
      return repository.transaction(async tx=>{
        const state=await bookingContext(tx,auth,bookingId),{row}=state;
        if(state.actor.role!=='ADMIN')throw new AppError('FORBIDDEN');
        if(paymentPolicyOf(row)){
          if(paymentProvider?.source!=='DEMO'||paymentPolicyOf(row).source!=='DEMO')throw new AppError('NOT_FOUND');
          const intent=await tx.providerIntentById(intentId,'DEMO');
          const claim=intent?await tx.paymentClaim(intent.claim_id,'DEMO'):null;
          if(String(claim?.booking_id)!==String(row.id))throw new AppError('NOT_FOUND');
          const result=await ingest(tx,paymentProvider.transfer({intent,...input,requestKey:input.idempotencyKey.toLowerCase(),
            at:state.at,actorId:state.actor.id}),intent,state);
          return {...await detail(tx,await tx.booking(row.id,row.household_id),state),replayed:result.replayed};
        }
        await expire(tx,row,state.at);
        const result=await applyDemoTransfer(tx,state,intentId,input);
        if(financeLedgerEnabled&&!result.replayed)await syncDemoReceipts(tx,row);
        const after=await detail(tx,await tx.booking(row.id,row.household_id),state);
        if(!result.replayed){
          await audit(tx,state,'DEMO_TRANSFER_RECORDED',requestId,null,{intentId,transferId:result.receiptId,receivedVnd:input.amountVnd,appliedVnd:result.applied});
          const stage=after.booking.paymentStage;
          const title=result.applied===0?'Khoản mô phỏng cần đối soát':{
            AWAITING_ADVANCE:'Chờ thanh toán trước',AWAITING_BALANCE:'Chờ thanh toán còn lại',PAID:'Đã thanh toán đủ',
          }[stage]??'Đã ghi nhận thanh toán mô phỏng';
          await notify(tx,row,`demo-payment:${result.receiptId}`,'BOOKING_MONEY_UPDATED',title,
            'Mở đơn để xem số tiền và trạng thái mới nhất.');
        }
        return {...after,replayed:result.replayed};
      });
    },
    async paymentAttempt(auth,bookingId,input,requestId){
      if(!paymentProvider)throw new AppError('NOT_FOUND');
      return repository.transaction(async tx=>{
        const state=await bookingContext(tx,auth,bookingId);
        if(!state.customer)throw new AppError('FORBIDDEN');
        const row=state.row;
        if(productionPayment&&!paymentPolicyOf(row)&&!demoPaymentPolicyOf(row)){
          const current=await detail(tx,row,state);
          if(input.mode!=='FULL'||!current.allowedActions.includes('enableBankTransfer'))throw new AppError('INVALID_STATE');
          await assertNoDispute(tx,row);
          const active=await tx.activeFinancePolicy(paymentProvider.source,state.at);
          if(!active)throw new AppError('FINANCIAL_CONFLICT');
          const items=(await tx.bookingItems(row.current_reservation_set_id)).map(itemOf);
          const previous=json(row.terms_snapshot)??{},contract={...previous.contract,paymentMethod:'BANK_TRANSFER',financePolicy:financePolicyOf(active),
            providerPaymentPolicy:{id:String(active.id),source:active.source,advancePercent:active.advance_percent,paymentMinutes:active.payment_minutes,bankAccountId:paymentProvider.accountId},
            fulfillmentPolicy:await snapshotFulfillmentPolicy(tx,items,state.at)};
          await tx.selectBookingPayment(row,{...previous,contract});
          const fresh=await tx.booking(row.id,row.household_id);
          await tx.ensureFulfillment(fresh);
          const claim=await createCharge(tx,{source:active.source,booking_id:row.id,household_id:row.household_id,
            business_key:`BALANCE:${row.id}`,purpose:'BOOKING_BALANCE',amount_vnd:Number(row.total_vnd),policy_id:active.id,expires_at:row.first_starts_at},
            {mode:'FULL',attemptKey:input.idempotencyKey.toLowerCase()});
          const intent=(await tx.providerIntents(claim.id))[0];
          await audit(tx,state,'PROVIDER_PAYMENT_SELECTED',requestId,null,{amountVnd:Number(claim.amount_vnd)});
          await notify(tx,fresh,`booking:${row.id}:BANK_TRANSFER`,'BOOKING_MONEY_UPDATED','Đã chọn chuyển khoản','Mở đơn để theo dõi thanh toán.');
          return {intentId:String(intent.id),referenceCode:intent.reference_code,amountVnd:Number(intent.requested_vnd),expiresAt:iso(intent.expires_at),instructions:paymentProvider.instructions};
        }
        if(paymentPolicyOf(row)?.source!==paymentProvider.source)throw new AppError('FORBIDDEN');
        if(productionPayment&&(paymentProvider.sync.status!=='HEALTHY'||paymentPolicyOf(row).bankAccountId!==paymentProvider.accountId))throw new AppError('DATABASE_UNAVAILABLE');
        const cancellation=(await tx.cancellations(bookingId)).some(request=>request.status==='OPEN');
        if(productionPayment&&row.status==='PENDING'&&input.mode==='FULL'&&!cancellation&&!(await tx.bookingClaims(row.id,paymentProvider.source)).length){
          const deadline=await heldBookingPaymentDeadline(tx,row,state.household,state.at);
          if(deadline){
            await assertNoDispute(tx,row);
            const snapshot=json(row.terms_snapshot),contract={...snapshot.contract,instantPaymentMode:'FULL',holdPolicyVersion:'INSTANT_PAYMENT_V1',
              hold:'Chỗ được giữ tối đa 15 phút để thanh toán.',confirmation:'Hệ thống xác nhận chỗ sau khi đối soát đủ số tiền.'};
            await tx.selectBookingPayment(row,{...snapshot,contract});
            await tx.shortenPaymentHold(row,deadline);
            const fresh=await tx.booking(row.id,row.household_id);
            const claim=await openProviderAdvance(tx,fresh,state.at,{full:true,attemptKey:input.idempotencyKey.toLowerCase()});
            const intent=(await tx.providerIntents(claim.id))[0];
            await audit(tx,state,'PROVIDER_PAYMENT_SELECTED',requestId,null,{amountVnd:Number(claim.amount_vnd)});
            await notify(tx,fresh,`booking:${row.id}:BANK_TRANSFER`,'BOOKING_MONEY_UPDATED','Chờ thanh toán đủ','Mở đơn để xem mã VietQR và hạn thanh toán.');
            return {intentId:String(intent.id),referenceCode:intent.reference_code,amountVnd:Number(intent.requested_vnd),expiresAt:iso(intent.expires_at),instructions:paymentProvider.instructions};
          }
        }
        const intent=await bookingProviderAttempt(tx,state.row,input,state.at,cancellation);
        return {intentId:String(intent.id),referenceCode:intent.reference_code,amountVnd:Number(intent.requested_vnd),expiresAt:iso(intent.expires_at),
          instructions:paymentProvider.instructions};
      });
    },
    async sePayWebhook(authorization,body){
      if(!paymentProvider?.webhook)throw new AppError('NOT_FOUND');
      await ingestByCode(await paymentProvider.webhook(authorization,body));
    },
    async sePayProductionWebhook(authorization,body){
      if(!productionPayment||!paymentProvider.webhookEnabled)throw new AppError('NOT_FOUND');
      const hint=paymentProvider.webhookHint(authorization,body);
      if(!hint)return;
      await repository.transaction(async tx=>{
        const saved=await tx.enqueueSePayWebhook(hint);
        if(saved.event_hash!==hint.event_hash)throw new AppError('IDEMPOTENCY_CONFLICT');
        tx.changeAdmin('bookings');
      });
    },
    async ingestPolledPayment(event){
      if(paymentProvider?.syncMode!=='POLLING'||event.source!==paymentProvider.source||event.provider!=='SEPAY'){
        throw new AppError('NOT_FOUND');
      }
      return ingestByCode(event);
    },
    async reconcilePayment(auth,transactionId){
      if(!paymentProvider?.reconcile)throw new AppError('NOT_FOUND');
      await repository.transaction(tx=>readCurrentActor(tx,auth,['ADMIN']));
      return ingestByCode(await paymentProvider.reconcile(transactionId),auth);
    },
    async paymentReceipts(auth,{before,needsReview}){
      if(!paymentProvider)throw new AppError('NOT_FOUND');
      return repository.transaction(async tx=>{
        await readCurrentActor(tx,auth,['ADMIN']);
        const receipts=await tx.recentPaymentReceipts(paymentProvider.source,before??'18446744073709551615',needsReview==='true');
        const {now_at:at}=productionPayment?await tx.databaseNow():{now_at:null};
        const policyReady=productionPayment?Boolean(await tx.activeFinancePolicy(paymentProvider.source,at)):false;
        const fulfillmentReady=productionPayment?Boolean(await tx.fulfillmentPolicy(at)):false;
        const sync=paymentProvider.sync?{...paymentProvider.sync,mode:paymentProvider.syncMode,
          exceptions:(await tx.sePayPollingExceptions(paymentProvider.accountId)).map(row=>({reason:row.reason,count:Number(row.total)})),
          ...(productionPayment?{policyReady,fulfillmentReady,webhookEnabled:paymentProvider.webhookEnabled,
            webhooks:(await tx.sePayWebhookStats(paymentProvider.accountId)).map(row=>({status:row.status,count:Number(row.total)})),
            webhookReview:(await tx.sePayWebhookReview(paymentProvider.accountId)).map(row=>({webhookId:row.webhook_id,bankReference:row.bank_reference,
              amountVnd:Number(row.amount_vnd),receivedAt:iso(row.provider_at),status:row.status,reason:row.last_error,transactionId:row.verified_transaction_id}))}:{})}:null;
        return {source:paymentProvider.source,cooperationEnabled:Boolean(cooperation),voucherEnabled:vouchersEnabled,...(outboundOptions?{outboundEnabled:true}:{}),
          ...(sync?{sync}:{}),
          nextBefore:receipts.length>50?String(receipts[49].id):null,items:receipts.slice(0,50).map(row=>({id:String(row.id),provider:row.provider,transactionId:row.provider_tx_id,
          bankReference:row.bank_reference,paymentCode:row.payment_code,receivedVnd:Number(row.received_vnd),appliedVnd:Number(row.applied_vnd),
          disposition:row.disposition,receivedAt:iso(row.provider_at),subjectName:row.subject_name,purpose:row.purpose,
          bookingId:row.booking_id?String(row.booking_id):null}))};
      });
    },
    async simulateFee(auth,intentId,input){
      if(!cooperation||paymentProvider?.source!=='DEMO')throw new AppError('NOT_FOUND');
      return repository.transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,['ADMIN']);
        const intent=await tx.providerIntentById(intentId,'DEMO');
        const target=intent?await tx.providerIntentTarget('DEMO',intent.reference_code):null;
        if(target?.purpose!=='HOUSEHOLD_FEE')throw new AppError('NOT_FOUND');
        const household=await tx.household(target.household_id,true);
        const at=(await tx.databaseNow()).now_at;
        return ingest(tx,paymentProvider.transfer({intent,...input,requestKey:input.idempotencyKey.toLowerCase(),
          at,actorId:actor.id}),intent,{household,at});
      });
    },
    async addEntry(auth,bookingId,input,requestId){input=parse(schemas.entry,input);return repository.transaction(async tx=>{
      const state=await bookingContext(tx,auth,bookingId);if(!state.owner)throw new AppError('FORBIDDEN');
      if(demoPaymentPolicyOf(state.row)||paymentPolicyOf(state.row))throw new AppError('FINANCIAL_CONFLICT');
      const entries=await tx.entries(bookingId),review=await tx.bookingReview(bookingId),before=bookingOf(state.row,entries,review,await tx.cancellations(bookingId)),requestDigest=moneyRequest('entry',input);
      const existing=existingEntry(entries,input,requestDigest);if(existing)return {...await detail(tx,state.row,state),entry:entryOf(existing),replayed:true};
      match(before.token,input.expectedToken);
      if(Date.parse(input.occurredAt)>+state.at+60000||Date.parse(input.occurredAt)<+state.row.created_at-1000)throw new AppError('INVALID_REQUEST');
      if(input.type==='RECEIPT'&&!['CONFIRMED','COMPLETED'].includes(state.row.status))throw new AppError('INVALID_STATE');
      if(['PENDING','REJECTED','EXPIRED'].includes(state.row.status))throw new AppError('INVALID_STATE');
      if(['REFUND','REFUND_ADJUSTMENT'].includes(input.type)&&!entries.some(e=>String(e.id)===input.agreementId&&e.entry_type==='REFUND_AGREEMENT'))throw new AppError('FINANCIAL_CONFLICT');
      const data={household_id:state.household.id,booking_id:bookingId,entry_type:input.type,receipt_purpose:input.receiptPurpose,amount_vnd:input.amountVnd,payment_method:input.paymentMethod,
        occurred_at:new Date(input.occurredAt),recorded_by:state.actor.id,agreement_id:input.agreementId,note:input.note,external_reference:input.externalReference,
        evidence:JSON.stringify({idempotencyKey:input.idempotencyKey,requestDigest})};
      validateBalances([...entries,{...data,id:'new'}],Number(state.row.total_vnd));
      const entryId=await tx.createEntry(data);await audit(tx,state,'FINANCIAL_ENTRY_RECORDED',requestId,null,{entryId,type:input.type,amountVnd:input.amountVnd},input.note,'FINANCIAL_ENTRY',entryId);
      await notify(tx,state.row,`financial:${entryId}:RECORDED`,'BOOKING_MONEY_UPDATED','Hộ đã ghi nhận khoản tiền','Mở booking để xem khoản thu, thỏa thuận hoàn hoặc khoản đã hoàn.');
      const after=await detail(tx,state.row,state);return {...after,entry:after.entries.find(e=>e.id===entryId),replayed:false};
    });},
    async reverseEntry(auth,bookingId,entryId,input,requestId){parse(databaseIdSchema,entryId);input=parse(schemas.reversal,input);return repository.transaction(async tx=>{
      const state=await bookingContext(tx,auth,bookingId);if(!state.owner)throw new AppError('FORBIDDEN');
      if(demoPaymentPolicyOf(state.row)||paymentPolicyOf(state.row))throw new AppError('FINANCIAL_CONFLICT');
      const entries=await tx.entries(bookingId),review=await tx.bookingReview(bookingId),requestDigest=moneyRequest(`reverse-${entryId}`,input),existing=existingEntry(entries,input,requestDigest);
      if(existing)return {...await detail(tx,state.row,state),entry:entryOf(existing),replayed:true};
      match(bookingOf(state.row,entries,review,await tx.cancellations(bookingId)).token,input.expectedToken);
      const original=entries.find(e=>String(e.id)===entryId);
      if(!original||original.reverses_entry_id||!['RECEIPT','REFUND'].includes(original.entry_type)||entries.some(e=>String(e.reverses_entry_id)===entryId))throw new AppError('FINANCIAL_CONFLICT');
      if(Date.parse(input.occurredAt)>+state.at+60000||Date.parse(input.occurredAt)<+original.occurred_at)throw new AppError('INVALID_REQUEST');
      const data={household_id:state.household.id,booking_id:bookingId,entry_type:original.entry_type,receipt_purpose:original.receipt_purpose,amount_vnd:original.amount_vnd,
        payment_method:original.payment_method,occurred_at:new Date(input.occurredAt),recorded_by:state.actor.id,agreement_id:original.agreement_id,reverses_entry_id:entryId,note:input.note,
        evidence:JSON.stringify({idempotencyKey:input.idempotencyKey,requestDigest})};
      validateBalances([...entries,data],Number(state.row.total_vnd));const id=await tx.createEntry(data);
      await audit(tx,state,'FINANCIAL_ENTRY_REVERSED',requestId,{entryId},{reversalId:id},input.note,'FINANCIAL_ENTRY',id);
      await notify(tx,state.row,`financial:${id}:REVERSED`,'BOOKING_MONEY_UPDATED','Hộ đã điều chỉnh khoản tiền','Mở booking để đối chiếu chứng từ và số tiền hiện tại.');
      const after=await detail(tx,state.row,state);return {...after,entry:after.entries.find(e=>e.id===id),replayed:false};
    });},
    async ledger(auth,input,{adminOnly=false}={}){input=query(schemas.ledgerList,input);return repository.transaction(async tx=>{
      const state=await scope(tx,auth,adminOnly);if(state.actor.role==='CUSTOMER')throw new AppError('FORBIDDEN');
      if(state.filter.householdId&&input.householdId&&state.filter.householdId!==input.householdId)throw new AppError('FORBIDDEN');
      const result=await tx.listEntries(state.filter,input);return page(result.rows.map(entryOf),result.total,input);
    });},
    async review(auth,bookingId,input,requestId){input=parse(schemas.review,input);return repository.transaction(async tx=>{
      const state=await bookingContext(tx,auth,bookingId);if(!state.customer)throw new AppError('FORBIDDEN');
      if(state.row.status!=='COMPLETED')throw new AppError('INVALID_STATE');
      const existing=await tx.bookingReview(bookingId);
      if(existing){if(existing.rating!==input.rating||existing.comment!==input.comment)throw new AppError('REVIEW_ALREADY_EXISTS');return {review:projectedReview(existing),replayed:true};}
      const id=await tx.createReview({household_id:state.household.id,booking_id:bookingId,customer_user_id:state.actor.id,rating:input.rating,comment:input.comment,moderation_status:'PENDING'});
      await audit(tx,state,'REVIEW_CREATED',requestId,null,{rating:input.rating},null,'REVIEW',id);
      tx.changeUser?.(state.household.owner_user_id, 'bookings');
      return {review:projectedReview(await tx.bookingReview(bookingId)),replayed:false};
    });},
    async reviews(auth,input,{host=false}={}){input=query(schemas.reviewList,input);return repository.transaction(async tx=>{
      if(auth){
        const state=await scope(tx,auth,!host);
        if(host){if(state.actor.role!=='HOUSEHOLD'||!state.filter.householdId)throw new AppError('FORBIDDEN');
          if(input.householdId&&input.householdId!==state.filter.householdId)throw new AppError('FORBIDDEN');
          input={...input,householdId:state.filter.householdId};}
      }else if(!input.householdId)throw new AppError('INVALID_REQUEST');
      const result=await tx.listReviews(input,!auth);
      const items=result.rows.map(row=>auth?reviewOf(row):{id:String(row.id),rating:row.rating,comment:row.comment,createdAt:iso(row.created_at),
        reply:row.reply_status==='APPROVED'?{comment:row.reply_text,createdAt:iso(row.replied_at)}:null});
      return {...page(items,result.total,input),averageRating:result.averageRating};
    });},
    async replyReview(auth,reviewId,input,requestId){parse(databaseIdSchema,reviewId);input=parse(schemas.reviewReply,input);return repository.transaction(async tx=>{
      const target=await tx.reviewTarget(reviewId),state=await context(tx,auth,target);
      if(state.actor.role!=='HOUSEHOLD'||String(state.household.owner_user_id)!==state.actor.id)throw new AppError('FORBIDDEN');
      const row=await tx.bookingReview(target.booking_id),before=reviewOf(row);
      if(row.reply_status==='PENDING'&&row.reply_text===input.comment)return {review:before,replayed:true};
      match(before.token,input.expectedToken);
      if(row.moderation_status!=='APPROVED'||row.hidden_at)throw new AppError('INVALID_STATE');
      await tx.replyReview(reviewId,input.comment,state.actor.id,state.at);
      const review=reviewOf(await tx.bookingReview(target.booking_id));
      await audit(tx,state,'REVIEW_REPLY_SUBMITTED',requestId,before,review,null,'REVIEW',reviewId);
      return {review,replayed:false};
    });},
    async moderateReview(auth,reviewId,input,requestId){parse(databaseIdSchema,reviewId);input=parse(schemas.reviewModeration,input);return repository.transaction(async tx=>{
      const target=await tx.reviewTarget(reviewId),state=await context(tx,auth,target);if(state.actor.role!=='ADMIN')throw new AppError('FORBIDDEN');
      const row=await tx.bookingReview(target.booking_id),before=reviewOf(row);match(before.token,input.expectedToken);
      const part=input.target??'REVIEW',decision=input.decision??(input.hidden?'HIDDEN':'APPROVED');
      if(part==='REPLY'&&!row.reply_text)throw new AppError('INVALID_STATE');
      if(part==='REPLY'&&decision==='APPROVED'&&(row.moderation_status!=='APPROVED'||row.hidden_at))throw new AppError('INVALID_STATE');
      const current=part==='REPLY'?row.reply_status:row.moderation_status;
      if(current===decision||(decision==='HIDDEN'&&current!=='APPROVED')||(decision==='REJECTED'&&current!=='PENDING'))throw new AppError('INVALID_STATE');
      await tx.moderate(reviewId,part,decision,state.actor.id,input.reason,state.at);const review=reviewOf(await tx.bookingReview(target.booking_id));
      await audit(tx,state,part==='REPLY'?'REVIEW_REPLY_MODERATED':'REVIEW_MODERATED',requestId,before,review,input.reason,'REVIEW',reviewId);
      tx.changeUser?.(state.household.owner_user_id, 'bookings');
      tx.changeUser?.(row.customer_user_id, 'bookings');
      return {review};
    });},
    async expireHolds(){
      const targets=await repository.transaction(tx=>tx.expiryTargets());let count=0;
      for(const target of targets)count+=await repository.transaction(async tx=>{
        const ids=[...new Set([target.owner_user_id,target.customer_user_id].filter(Boolean).map(String))].sort((a,b)=>BigInt(a)<BigInt(b)?-1:1);
        for(const id of ids)await tx.findUserById(id,true);
        await tx.household(target.household_id,true);const at=(await tx.databaseNow()).now_at;
        const row=await tx.booking(target.booking_id,target.household_id);
        return row&&await expire(tx,row,at)?1:0;
      });return {expired:count};
    },
  };
}

export function startBookingExpiry(service,logger,{intervalMs=30000}={}){
  let running=null,stopped=false;
  const sweep=()=>{if(stopped||running)return;running=Promise.allSettled([
    service.expireHolds(),service.sweepFulfillment?.(),service.sweepOutbound?.(),service.sweepDailyPayout?.(),
  ]).then(results=>{
    for(const [index,result] of results.entries())if(result.status==='rejected'){
      logger.error({event:index?'fulfillment_sweep_failed':'booking_expiry_failed'},'Booking maintenance failed');
    }
  }).finally(()=>{running=null;});};
  const timer=setInterval(sweep,intervalMs);timer.unref();sweep();
  return async()=>{stopped=true;clearInterval(timer);await running;};
}
