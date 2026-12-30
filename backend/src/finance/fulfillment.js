import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../shared/errors.js';
import { databaseIdSchema as id } from '../shared/validation.js';
import { lockCurrentActor } from '../auth/transaction.js';
import { digest, json } from '../services/models.js';
import { iso } from '../calendar/models.js';
import { key } from '../bookings/schemas.js';
import { activeDispute, assertNoDispute, createCancellationObligation, fulfillmentLedger, obligationOf, openBookingDispute, projectCancellation,
  resolveBookingDispute, resolveUnallocatedReceipt } from './fulfillment-money.js';
import { fulfillmentPolicyOf, fulfillmentPolicyTerms } from './fulfillment-policy.js';
import { paymentPolicyOf, projectProviderPayment } from './payments.js';
import { normalizeImage } from '../content/storage.js';
import { abandonAdjustments } from './adjustments.js';

const short=z.string().trim().min(5).max(2000);
const empty=z.strictObject({});
const hour=3600_000;
const minute=60000;
const eventInput=z.strictObject({note:short,itemId:id.optional(),idempotencyKey:key});
const itemResult=z.discriminatedUnion('outcome',[
  z.strictObject({id,outcome:z.literal('SERVED')}),
  z.strictObject({id,outcome:z.enum(['PARTIALLY_SERVED','NOT_SERVED']),reason:z.enum(['WEATHER','PROVIDER_FAILURE','CUSTOMER_LEFT','OTHER']),
    detail:z.strictObject({reason:short,served:z.string().trim().max(2000),unserved:short})}),
]);
export const fulfillmentCommands={
  'issue-code':empty,'check-in':z.strictObject({code:z.string().regex(/^\d{8}$/)}),
  'arrival-exception':eventInput,'late':eventInput,'evidence':eventInput,'no-show':eventInput,'confirm':empty,
  'outcomes':z.strictObject({items:z.array(itemResult).min(1).max(20)}),
  'admin-review':z.strictObject({decision:z.enum(['VERIFY_ARRIVAL','CONFIRM_SERVICE','ACCEPT_NO_SHOW','DECLINE_NO_SHOW']),reason:short}),
  'dispute':z.strictObject({kind:z.enum(['SERVICE','NO_SHOW','CANCELLATION','PAYMENT','OTHER']),
    subject:z.string().trim().min(5).max(200),description:short,requestedResolution:z.string().trim().min(5).max(1000),itemId:id.optional(),idempotencyKey:key}),
  'dispute-reply':z.strictObject({complaintId:id,note:short,idempotencyKey:key}),
  'unallocated-refund':z.strictObject({receiptId:id,reason:short}),
  'dispute-resolve':z.strictObject({complaintId:id,decision:z.enum(['RESTORE','FULL_REFUND','PARTIAL_REFUND']),responsibility:z.enum(['HOUSEHOLD','PLATFORM']).optional(),
    reason:short,refundVnd:z.number().int().min(1).max(999999999999999).optional()})
    .refine(data=>(data.decision==='PARTIAL_REFUND')===(data.refundVnd!=null)),
};
export const fulfillmentPolicyInput=z.strictObject({effectiveAt:z.iso.datetime({offset:true}),terms:fulfillmentPolicyTerms});
const full=items=>items.length>0&&items.every(item=>item.outcome==='SERVED');
const outcomesComplete=items=>items.length>0&&items.every(item=>item.outcome!=='UNRESOLVED');
const unresolvedNoShow=record=>Boolean(record.no_show_at&&!record.no_show_resolved_at);
export function fulfillmentStage(row,record,{disputed,handled,outstandingVnd,settled=false}){
  if(disputed)return 'DISPUTED';
  if(row.status==='COMPLETED')return settled?'COMPLETED':'AWAITING_SETTLEMENT';
  if(row.status!=='CONFIRMED')return row.status;
  if(unresolvedNoShow(record))return 'NO_SHOW_REVIEW';
  if(record.review_opened_at)return 'NEEDS_REVIEW';
  if(record.customer_confirmed_at||record.household_confirmed_at)return 'WAITING_CONFIRMATION';
  if(record.checked_in_at)return handled?'OUTCOMES_RECORDED':'IN_SERVICE';
  return outstandingVnd?'WAITING_PAYMENT':'READY_FOR_ARRIVAL';
}
const allowed={
  'issue-code':'customer','check-in':'owner','arrival-exception':'owner','late':'customer',
  'outcomes':'owner','no-show':'owner','admin-review':'admin','dispute-resolve':'admin','unallocated-refund':'admin',
};

export async function fulfillmentView(tx,row,at,{owner=false,customer=false,admin=false,includeEvents=true,settled}={}){
  const policy=fulfillmentPolicyOf(row);
  if(!policy)return null;
  const record=await tx.fulfillment(row.id);
  if(!record)return null;
  const disputes=await tx.bookingDisputes(row.id,admin);
  const inDispute=disputes.some(activeDispute);
  const paid=await projectProviderPayment(tx,row,at,null,false);
  const confirmed=row.status==='CONFIRMED';
  const items=await tx.bookingItems(row.current_reservation_set_id);
  const action=[];
  const cancellable=(await tx.cancellations(row.id)).some(request=>request.status==='OPEN');
  const eligible=confirmed&&!cancellable&&!inDispute&&!unresolvedNoShow(record);
  const atArrival=eligible&&!record.checked_in_at&&paid.outstandingVnd===0&&
    +at>=+row.first_starts_at-30*minute&&+at<=+row.last_ends_at;
  if(atArrival&&customer)action.push('issue-code');
  if(atArrival&&owner)action.push('check-in','arrival-exception');
  if(eligible&&customer&&!record.checked_in_at)action.push('late');
  if(eligible&&owner&&record.checked_in_at&&!record.household_confirmed_at)action.push('outcomes');
  if(eligible&&owner&&!record.checked_in_at&&paid.outstandingVnd===0&&+at>=+row.first_starts_at+policy.waitMinutes*minute)action.push('no-show');
  if(eligible&&+at>=+row.last_ends_at&&record.checked_in_at&&paid.outstandingVnd===0&&outcomesComplete(items)&&
    ((owner&&!record.household_confirmed_at)||(customer&&!record.customer_confirmed_at))&&!await tx.openChange(row.id))action.push('confirm');
  if((owner||customer)&&!inDispute&&row.status!=='PENDING')action.push('dispute');
  if((owner||customer)&&confirmed)action.push('evidence');
  if(admin&&confirmed&&record.review_opened_at&&!inDispute)action.push('admin-review');
  const first=record.customer_confirmed_at??record.household_confirmed_at;
  const isSettled=settled??(row.status==='COMPLETED'&&(await tx.settlements(row.id)).length>0);
  const stage=fulfillmentStage(row,record,{disputed:inDispute,handled:outcomesComplete(items),outstandingVnd:paid.outstandingVnd,settled:isSettled});
  const events=includeEvents?(await tx.fulfillmentEvents(row.id)).map(entry=>({
    id:String(entry.id),type:entry.event_type,itemId:entry.item_id?String(entry.item_id):null,
    at:iso(entry.occurred_at),note:entry.note,
    ...(admin&&entry.event_type==='IMAGE_EVIDENCE'?{submittedBy:
      String(entry.actor_id)===String(row.customer_user_id)?'CUSTOMER':'HOUSEHOLD'}:{}),
    details:entry.event_type==='IMAGE_EVIDENCE'?{image:true}:json(entry.details),
  })):[];
  const obligations=await tx.obligationDecisions(row.id);
  let unallocatedRefunds;
  if(admin&&includeEvents){
    const resolvedKeys=new Set(obligations.map(entry=>entry.decision_key));
    const pending=paid.transactions.filter(receipt=>receipt.receivedVnd>receipt.appliedVnd&&!resolvedKeys.has(`unallocated:${receipt.id}`));
    const availableVnd=pending.length&&!inDispute?(await fulfillmentLedger(tx,row)).accounts.UNALLOCATED??0:0;
    unallocatedRefunds=pending.map(receipt=>({receiptId:receipt.id,receivedAt:receipt.receivedAt,
      amountVnd:receipt.receivedVnd-receipt.appliedVnd})).filter(receipt=>receipt.amountVnd<=availableVnd);
  }
  return {stage,actions:action,arrivalAt:iso(record.checked_in_at),arrivalMethod:record.arrival_method,
    customerConfirmedAt:iso(record.customer_confirmed_at),householdConfirmedAt:iso(record.household_confirmed_at),
    responseDue:confirmed&&first?iso(new Date(+first+policy.confirmHours*hour)):null,
    completionMethod:record.completion_method,reviewReason:record.review_reason,noShowReplyDue:iso(record.no_show_reply_due),
    handledItems:items.filter(item=>item.outcome!=='UNRESOLVED').length,itemCount:items.length,events,
    cancellationPreview:await projectCancellation(tx,row,at),
    decisions:obligations.map(obligationOf),
    ...(unallocatedRefunds?{unallocatedRefunds}:{}),
    disputes:disputes.map(d=>({id:String(d.complaint_id),itemId:d.item_id?String(d.item_id):null,kind:d.issue_type,
      subject:d.subject,description:d.description,requestedResolution:d.requested_resolution,status:d.status,
      response:d.response_text,decision:d.decision,resolutionNote:d.resolution_note,
      canReply:!admin&&activeDispute(d)&&!d.response_text&&
        (customer?String(d.reported_by)!==String(row.customer_user_id):owner&&String(d.reported_by)===String(row.customer_user_id)),
      openedAt:iso(d.created_at),firstResponseTarget:iso(new Date(+d.created_at+48*hour)),
      ...(admin?{reporterName:d.reporter_name,handlerName:d.handler_name,
        reporterRole:String(d.reported_by)===String(row.customer_user_id)?'CUSTOMER':'HOUSEHOLD',
        refundPolicyRequired:Boolean(isSettled&&paymentPolicyOf(row)?.source==='PLATFORM_VERIFIED'),
        lockedVnd:Object.values(json(d.locked_funds)).reduce((sum,n)=>sum+n,0)}:{})})),
  };
}

export function fulfillmentMethods({enabled,secret,storage,repository,bookingContext,detail,notify,mayAdjustSettlement}){
  if(enabled&&(!Buffer.isBuffer(secret)||secret.length<32))throw new Error('A check-in secret is required');
  const hashCode=(row,code)=>createHmac('sha256',secret).update(`arrival:${row.id}:${row.current_reservation_set_id}:${row.customer_user_id}:${code}`).digest('hex');
  const requireEnabled=()=>{if(!enabled)throw new AppError('NOT_FOUND');};
  async function event(tx,state,type,{itemId=null,note=null,details=null}={}){
    return tx.addFulfillmentEvent({booking_id:state.row.id,item_id:itemId,actor_id:state.actor?.id??null,event_type:type,
      note,details:details?JSON.stringify(details):null,occurred_at:state.at});
  }
  async function changed(tx,state,suffix,title,body){
    tx.changeAdmin('bookings','exchanges');
    const settlement=suffix==='completed'&&Boolean(paymentPolicyOf(state.row));
    if(settlement||suffix.startsWith('review:')||/^dispute:\d+:(open|reply)$/.test(suffix)){
      await tx.notifyFinanceAdmins(`review:${state.row.id}:${suffix}`,title,body,
        {screen:'financeBooking',bookingId:String(state.row.id),queue:settlement?'settlement':'review'},
        settlement?'SETTLEMENT_REVIEW':'FULFILLMENT_REVIEW');
      tx.changeAdmin('notifications');
    }
    return notify(tx,state.row,`fulfillment:${state.row.id}:${suffix}`,'BOOKING_FULFILLMENT_UPDATED',title,body);
  }
  async function complete(tx,state,mode){
    const {row,at,actor}=state;
    await tx.completeFulfillment(row.id,mode);
    await tx.transition(row,'COMPLETED','Đã xác nhận kết quả phục vụ',at);
    await tx.history(row.household_id,row.id,'CONFIRMED','COMPLETED',actor?.id??null,
      state.owner?'HOUSEHOLD':state.customer?'CUSTOMER':'SYSTEM','Đã xác nhận kết quả phục vụ');
    await event(tx,state,'COMPLETED',{details:{method:mode}});
    await changed(tx,state,'completed','Đã hoàn thành chuyến đi','Kết quả phục vụ đã được xác nhận. Khoản tiền chờ quyết toán.');
  }
  async function review(tx,state,reason){
    await tx.openFulfillmentReview(state.row.id,reason,state.at);
    await event(tx,state,'NEEDS_REVIEW',{details:{reason}});
    await changed(tx,state,`review:${reason}`,'Đơn cần xác minh','Admin sẽ xem căn cứ trong tiến trình đơn.');
  }
  async function noChange(tx,row){
    if(await tx.openChange(row.id))throw new AppError('INVALID_STATE');
    await assertNoDispute(tx,row);
    if((await tx.cancellations(row.id)).some(request=>request.status==='OPEN'))throw new AppError('CANCELLATION_PENDING');
  }
  async function enhancedView(tx,state){
    const {row,at,actor,owner,customer}=state;
    return fulfillmentView(tx,row,at,{owner,customer,admin:actor?.role==='ADMIN',includeEvents:false});
  }
  async function lockSweepBooking(tx,target){
    const participants=await tx.bookingTarget(target.id);
    if(!participants)return null;
    const userIds=[...new Set([participants.owner_user_id,participants.customer_user_id].filter(Boolean).map(String))]
      .sort((a,b)=>BigInt(a)<BigInt(b)?-1:1);
    for(const id of userIds)await tx.findUserById(id,true);
    const household=await tx.household(target.household_id,true);
    if(!household||String(household.owner_user_id)!==String(participants.owner_user_id))return null;
    const row=await tx.booking(target.id,target.household_id);
    if(!row)return null;
    return {row,household,at:(await tx.databaseNow()).now_at};
  }
  async function apply(tx,state,action,input){
    const {row,at,actor}=state,policy=fulfillmentPolicyOf(row);
    if(action==='unallocated-refund'){
      await resolveUnallocatedReceipt(tx,state,input);
      tx.changeAdmin('bookings');
      tx.changeUser(row.customer_user_id,'bookings');
      tx.changeUser(state.household.owner_user_id,'bookings');
      return {};
    }
    const record=await tx.fulfillment(row.id);
    if(!record||String(record.reservation_set_id)!==String(row.current_reservation_set_id))throw new AppError('INVALID_STATE');
    const view=await enhancedView(tx,state),admin=actor.role==='ADMIN';
    if(action==='issue-code'){
      if(!view.actions.includes(action))throw new AppError('INVALID_STATE');
      if(record.code_expires_at&&+record.code_expires_at>+at)throw new AppError('RATE_LIMITED');
      let code,codeDigest;
      do{
        code=String(randomInt(0,100_000_000)).padStart(8,'0');
        codeDigest=hashCode(row,code);
      }while(record.code_digest&&timingSafeEqual(Buffer.from(record.code_digest,'hex'),Buffer.from(codeDigest,'hex')));
      const expiresAt=new Date(Math.min(+row.last_ends_at,+at+10*minute));
      if(+expiresAt<=+at)throw new AppError('INVALID_STATE');
      await tx.setFulfillmentCode(row.id,codeDigest,expiresAt);
      return {code,expiresAt:iso(expiresAt)};
    }
    if(action==='check-in'){
      if(record.checked_in_at||!record.code_digest||+record.code_expires_at<=+at||record.attempts>=5){
        throw new AppError('CHECK_IN_CODE_EXPIRED');
      }
      if(!view.actions.includes(action))throw new AppError('INVALID_STATE');
      if(!timingSafeEqual(Buffer.from(record.code_digest,'hex'),Buffer.from(hashCode(row,input.code),'hex'))){
        await tx.failedFulfillmentCode(row.id);
        return {error:'CHECK_IN_CODE_INVALID'};
      }
      await tx.checkIn(row.id,actor.id,at,'CODE');
      await tx.closeBookingChanges(row.id,at,'Khách đã đến theo lịch đang cam kết');
      await abandonAdjustments(tx,row,at,{force:true});
      await event(tx,state,'ARRIVAL_VERIFIED',{details:{method:'CODE'}});
      await changed(tx,state,'arrival','Đã xác thực khách đến','Hai bên có thể theo dõi quá trình phục vụ trong đơn.');
      return {};
    }
    if(action==='dispute-reply'||action==='dispute-resolve'){
      if(!admin&&!state.owner&&!state.customer)throw new AppError('FORBIDDEN');
      const dispute=(await tx.bookingDisputes(row.id)).find(item=>String(item.complaint_id)===input.complaintId);
      if(!dispute||!activeDispute(dispute))throw new AppError('NOT_FOUND');
      if(action==='dispute-resolve'){
        await resolveBookingDispute(tx,state,dispute,input,{canAdjustSettlement:mayAdjustSettlement?.(actor.id)===true});
        await event(tx,state,'DISPUTE_RESOLVED',{note:input.reason,details:{complaintId:input.complaintId,decision:input.decision}});
        await changed(tx,state,`dispute:${input.complaintId}:resolved`,'Phản ánh đã được xử lý','Xem căn cứ và nghĩa vụ đã xác định trong chi tiết đơn.');
      }else{
        if(admin||String(dispute.reported_by)===actor.id)throw new AppError('FORBIDDEN');
        if(dispute.response_text)throw new AppError('INVALID_STATE');
        await tx.replyDispute(input.complaintId,actor.id,input.note,at);
        await changed(tx,state,`dispute:${input.complaintId}:reply`,'Đã có phản hồi tranh chấp','Mở đơn để xem nội dung phản hồi.');
      }
      return {};
    }
    if(action==='confirm'&&(state.owner?record.household_confirmed_at:record.customer_confirmed_at))return {replayed:true};
    if(!view.actions.includes(action))throw new AppError('INVALID_STATE');
    if(action==='outcomes'){
      const items=await tx.bookingItems(row.current_reservation_set_id);
      if(new Set(input.items.map(item=>item.id)).size!==input.items.length||record.customer_confirmed_at)throw new AppError('INVALID_STATE');
      for(const result of input.items){
        const rowItem=items.find(item=>String(item.id)===result.id);
        if(!rowItem||+rowItem.starts_at>+at)throw new AppError('INVALID_STATE');
        if(result.outcome==='SERVED'&&+rowItem.ends_at>+at)throw new AppError('INVALID_STATE');
        if(result.outcome==='PARTIALLY_SERVED'&&!result.detail.served)throw new AppError('INVALID_REQUEST');
        await tx.setItemOutcome(result.id,result.outcome,result.reason??null,result.detail?JSON.stringify(result.detail):null,
          at,actor.id,at);
        await event(tx,state,'ITEM_OUTCOME',{itemId:result.id,details:{outcome:result.outcome,...(result.detail??{})}});
      }
      tx.changeUser(state.household.owner_user_id,'bookings');
      tx.changeUser(row.customer_user_id,'bookings');
      tx.changeAdmin('bookings');
      return {};
    }
    if(action==='confirm'){
      await noChange(tx,row);
      const role=state.owner?'HOUSEHOLD':'CUSTOMER';
      await tx.confirmFulfillment(row.id,role,at);
      await event(tx,state,'CONFIRMED',{details:{role}});
      if(state.owner?record.customer_confirmed_at:record.household_confirmed_at)await complete(tx,state,'BOTH');
      else await changed(tx,state,`confirm:${role}`,'Cần xác nhận kết quả phục vụ','Một bên đã xác nhận. Mở đơn để kiểm tra kết quả.');
      return {};
    }
    if(action==='dispute'){
      const item=input.itemId?(await tx.bookingItems(row.current_reservation_set_id)).find(entry=>String(entry.id)===input.itemId):null;
      if(input.itemId&&!item)throw new AppError('NOT_FOUND');
      const complaintId=await openBookingDispute(tx,row,{...input,item,actorId:actor.id});
      await event(tx,state,'DISPUTE_OPENED',{itemId:input.itemId,details:{complaintId}});
      await changed(tx,state,`dispute:${complaintId}:open`,'Đơn có phản ánh cần xử lý','Khoản liên quan được tạm giữ để xác minh.');
      return {complaintId};
    }
    if(action==='admin-review'){
      await noChange(tx,row);
      if(input.decision==='VERIFY_ARRIVAL'){
        if(record.checked_in_at||unresolvedNoShow(record)||record.review_reason!=='ARRIVAL_EXCEPTION')throw new AppError('INVALID_STATE');
        await tx.checkIn(row.id,actor.id,at,'ADMIN');
      }else if(input.decision==='CONFIRM_SERVICE'){
        if(!record.checked_in_at||unresolvedNoShow(record)||+at<+row.last_ends_at||
          !outcomesComplete(await tx.bookingItems(row.current_reservation_set_id))||
          (await projectProviderPayment(tx,row,at,null,false)).outstandingVnd>0)throw new AppError('INVALID_STATE');
        await complete(tx,state,'ADMIN');
      }else {
        if(!unresolvedNoShow(record))throw new AppError('INVALID_STATE');
        if(input.decision==='ACCEPT_NO_SHOW'){
          if(record.checked_in_at||+at<+record.no_show_reply_due)throw new AppError('INVALID_STATE');
          await createCancellationObligation(tx,row,{cause:'NO_SHOW',basis:record.no_show_at,actorId:actor.id,key:'no-show'});
          await tx.transition(row,'NO_SHOW',input.reason,at);
          await tx.history(row.household_id,row.id,'CONFIRMED','NO_SHOW',actor.id,'SYSTEM',input.reason);
        }
        await tx.resolveNoShow(row.id,at);
        await tx.completeFulfillment(row.id,null);
      }
      await event(tx,state,'ADMIN_DECISION',{note:input.reason,details:{decision:input.decision}});
      await changed(tx,state,`admin:${input.decision}:${+at}`,'Đơn đã được xác minh','Xem quyết định và quyền lợi trong chi tiết đơn.');
      return {};
    }
    if(action==='no-show'){
      await noChange(tx,row);
      const due=new Date(+at+policy.confirmHours*hour);
      await tx.reportNoShow(row.id,at,due);
      await changed(tx,state,`no-show:${+at}`,'Hộ báo khách chưa đến','Khách có thể gửi phản hồi hoặc phản ánh trong 72 giờ.');
    }
    if(action==='arrival-exception')await review(tx,state,'ARRIVAL_EXCEPTION');
    const item=input.itemId?(await tx.bookingItems(row.current_reservation_set_id)).find(entry=>String(entry.id)===input.itemId):null;
    if(input.itemId&&!item)throw new AppError('NOT_FOUND');
    await event(tx,state,action.replaceAll('-','_').toUpperCase(),{itemId:input.itemId,note:input.note});
    if(action==='late')await changed(tx,state,`late:${digest(input.idempotencyKey).slice(0,24)}`,'Khách báo đến trễ','Mở chi tiết đơn để xem thông tin khách gửi.');
    if(action==='evidence'){tx.changeAdmin('bookings');tx.changeUser(row.customer_user_id,'bookings');tx.changeUser(state.household.owner_user_id,'bookings');}
    return {};
  }

  return {
    async uploadFulfillmentImage(auth,bookingId,bytes,input,scope){
      requireEnabled();
      if(!storage)throw new AppError('NOT_FOUND');
      let saved;
      try{
        return await repository.transaction(async tx=>{
          const state=await bookingContext(tx,auth,bookingId),{row,actor}=state;
          if(!state[scope]||!fulfillmentPolicyOf(row)||row.status==='PENDING')throw new AppError('FORBIDDEN');
          const {count}=await tx.fulfillmentEvidenceCount(row.id,actor.id);
          if(Number(count)>=12)throw new AppError('RATE_LIMITED');
          const root=await tx.bookingItems(row.current_reservation_set_id);
          if(input.itemId&&!root.some(item=>String(item.id)===input.itemId))throw new AppError('NOT_FOUND');
          saved=await storage.put(await normalizeImage(bytes));
          const id=await event(tx,state,'IMAGE_EVIDENCE',{itemId:input.itemId,note:input.note,details:saved});
          tx.changeAdmin('bookings');
          tx.changeUser(row.customer_user_id,'bookings');
          tx.changeUser(state.household.owner_user_id,'bookings');
          return {id};
        });
      }catch(error){
        if(saved)await storage.remove(saved).catch(()=>{});
        throw error;
      }
    },
    async getFulfillmentImage(auth,bookingId,eventId,scope){
      requireEnabled();
      if(!storage)throw new AppError('NOT_FOUND');
      const file=await repository.transaction(async tx=>{
        const state=await bookingContext(tx,auth,bookingId);
        if(scope==='admin'?state.actor.role!=='ADMIN':!state[scope])throw new AppError('FORBIDDEN');
        if(!fulfillmentPolicyOf(state.row))throw new AppError('NOT_FOUND');
        const event=await tx.fulfillmentEvidence(bookingId,eventId);
        if(!event)throw new AppError('NOT_FOUND');
        return json(event.details);
      });
      return storage.get(file.key,file.provider);
    },
    async fulfillmentCommand(auth,bookingId,action,input,scope){
      requireEnabled();
      const schema=fulfillmentCommands[action],parsed=schema?.safeParse(input);
      if(!parsed?.success)throw new AppError('INVALID_REQUEST');
      input=parsed.data;
      const result=await repository.transaction(async tx=>{
        const state=await bookingContext(tx,auth,bookingId);
        if(!fulfillmentPolicyOf(state.row)&&!(state.row.order_kind==='PRODUCT'&&action==='unallocated-refund'&&paymentPolicyOf(state.row)))
          throw new AppError('NOT_FOUND');
        state.admin=state.actor.role==='ADMIN';
        if(!state[scope]||(allowed[action]&&allowed[action]!==scope))throw new AppError('FORBIDDEN');
        const operation=`FULFILL:${bookingId}:${action}`;
        if(input.idempotencyKey){
          const prior=await tx.idempotency(state.actor.id,operation,input.idempotencyKey);
          if(prior){
            if(prior.request_hash.toLowerCase()!==digest(input))throw new AppError('IDEMPOTENCY_CONFLICT');
            return {...json(prior.response_body),replayed:true};
          }
        }
        const applied=await apply(tx,state,action,input);
        if(applied.error||action==='issue-code')return applied;
        const response={...await detail(tx,await tx.booking(bookingId,state.row.household_id),state),...applied};
        if(input.idempotencyKey)await tx.saveIdempotency(state.actor.id,operation,input.idempotencyKey,digest(input),response,state.at);
        return response;
      });
      if(result.error)throw new AppError(result.error);
      return result;
    },
    fulfillmentQueue(auth){
      requireEnabled();
      return repository.transaction(async tx=>{
        await lockCurrentActor(tx,auth,['ADMIN']);
        return {items:(await tx.fulfillmentQueue()).map(item=>({bookingId:String(item.booking_id),householdId:String(item.household_id),
          reason:item.review_reason,openedAt:iso(item.review_opened_at),totalVnd:Number(item.total_vnd)}))};
      });
    },
    createFulfillmentPolicy(auth,input){
      requireEnabled();
      return repository.transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,['ADMIN']);
        const effectiveAt=new Date(input.effectiveAt);
        if(+effectiveAt<=+(await tx.databaseNow()).now_at)throw new AppError('INVALID_REQUEST');
        try{
          const id=await tx.addFulfillmentPolicy({effective_at:effectiveAt,terms:JSON.stringify(input.terms),created_by:actor.id});
          return {id,effectiveAt:iso(effectiveAt)};
        }catch(error){if(error.code==='ER_DUP_ENTRY')throw new AppError('FINANCIAL_CONFLICT');throw error;}
      });
    },
    async sweepFulfillment(){
      if(!enabled)return;
      const [due,cancellations,adjustments,balances]=await repository.transaction(async tx=>{
        const {now_at:at}=await tx.databaseNow();
        return [await tx.fulfillmentTargets(at),await tx.dueCancellations(at),await tx.expiredAdjustments(at),await tx.balanceTargets(at)];
      });
      for(const target of adjustments)await repository.transaction(async tx=>{
        const state=await lockSweepBooking(tx,target);
        if(!state||!fulfillmentPolicyOf(state.row))return;
        const {row,at,household}=state;
        await abandonAdjustments(tx,row,at);
        tx.changeAdmin('bookings');
        tx.changeUser(row.customer_user_id,'bookings');
        tx.changeUser(household.owner_user_id,'bookings');
      });
      for(const target of balances)await repository.transaction(async tx=>{
        const state=await lockSweepBooking(tx,target);
        if(!state||state.row.status!=='CONFIRMED'||!fulfillmentPolicyOf(state.row))return;
        const {row,at}=state,record=await tx.fulfillment(row.id);
        if(!record||record.checked_in_at||record.no_show_at||record.review_opened_at||
          (await tx.bookingDisputes(row.id)).some(activeDispute)||(await tx.cancellations(row.id)).some(request=>request.status==='OPEN'))return;
        const payment=await projectProviderPayment(tx,row,at,null,false);
        const balance=payment.intents.find(intent=>intent.purpose==='BOOKING_BALANCE');
        if(!payment.outstandingVnd||!balance)return;
        const expiresAt=Date.parse(balance.expiresAt);
        if(+at<expiresAt){
          if(expiresAt-+at>2*hour||await tx.hasFulfillmentEvent(row.id,'BALANCE_REMINDER'))return;
          await event(tx,state,'BALANCE_REMINDER');
          await changed(tx,state,'balance-reminder','Sắp đến hạn thanh toán','Mở đơn để xem khoản còn lại và thời hạn thanh toán.');
          return;
        }
        if(await tx.hasServiceActivity(row.current_reservation_set_id)){
          await review(tx,state,'BALANCE_OVERDUE');
          return;
        }
        await abandonAdjustments(tx,row,at,{force:true});
        await createCancellationObligation(tx,row,{cause:'BALANCE_EXPIRED',basis:new Date(expiresAt),key:'balance-expired'});
        await tx.closeBookingChanges(row.id,at,'Quá hạn trả phần còn lại','HOLD_EXPIRED');
        const reason='Quá hạn trả phần còn lại trước khi phục vụ';
        await tx.transition(row,'CANCELLED',reason,at);
        await tx.history(row.household_id,row.id,'CONFIRMED','CANCELLED',null,'SYSTEM',reason);
        await event(tx,state,'BALANCE_EXPIRED',{note:reason});
        await changed(tx,state,'balance-expired','Đơn đã đóng vì quá hạn thanh toán','Khoản thực thu đủ điều kiện được ghi nhận để hoàn. Mở đơn để theo dõi.');
      });
      for(const target of [...cancellations,...due]){
        await repository.transaction(async tx=>{
          const state=await lockSweepBooking(tx,target);
          if(!state||state.row.status!=='CONFIRMED')return;
          const {row,at}=state,record=await tx.fulfillment(row.id),policy=fulfillmentPolicyOf(row);
          if(!policy||!record||(await tx.bookingDisputes(row.id)).some(activeDispute))return;
          const request=(await tx.cancellations(row.id)).find(item=>item.status==='OPEN');
          if(request){
            if(+at<Math.min(+row.first_starts_at,+request.created_at+policy.cancellationHours*hour))return;
            if(record.checked_in_at||await tx.hasServiceActivity(row.current_reservation_set_id))return;
            await createCancellationObligation(tx,row,{cause:'CUSTOMER',basis:request.created_at,key:`cancel:${request.id}`});
            await tx.closeCancellation(request.id,'ACCEPTED','Hết hạn phản hồi hủy','HOUSEHOLD_CONFIRMED',null,at);
            await tx.transition(row,'CANCELLED','Hết hạn phản hồi hủy',at);
            await tx.history(row.household_id,row.id,'CONFIRMED','CANCELLED',null,'SYSTEM','Hết hạn phản hồi hủy');
            await changed(tx,state,'cancel-timeout','Đã xử lý yêu cầu hủy','Hệ thống đã giải phóng chỗ và xác định nghĩa vụ theo thời điểm khách yêu cầu.');
            return;
          }
          if(record.review_opened_at||await tx.openChange(row.id))return;
          if(unresolvedNoShow(record)){
            if(+at>=+record.no_show_reply_due)await review(tx,state,'NO_SHOW');
            return;
          }
          const elapsedEnd=+at-+row.last_ends_at;
          if(elapsedEnd<0)return;
          const first=record.customer_confirmed_at??record.household_confirmed_at;
          if(!first){
            if(elapsedEnd>=policy.exceptionHours*hour)await review(tx,state,'NO_CONFIRMATIONS');
            else if(!record.start_reminded_at){
              await tx.remindFulfillment(row.id,0,at);
              await changed(tx,state,'prompt-review','Kiểm tra kết quả chuyến đi','Mở đơn để kiểm tra và xác nhận kết quả phục vụ.');
            }
            return;
          }
          const elapsed=(+at-+first)/hour;
          if(elapsed>=policy.confirmHours){
            if(record.customer_confirmed_at&&record.arrival_method==='CODE'&&full(await tx.bookingItems(row.current_reservation_set_id))&&
              (await projectProviderPayment(tx,row,at,null,false)).outstandingVnd===0)await complete(tx,state,'CUSTOMER_TIMEOUT');
            else await review(tx,state,'MISSING_CONFIRMATION');
            return;
          }
          const marker=elapsed>=48?48:elapsed>=24?24:0;
          if(marker>record.reminded_hours){
            await tx.remindFulfillment(row.id,marker,at);
            await changed(tx,state,`reminder:${marker}`,'Nhắc xác nhận kết quả phục vụ','Một bên đã xác nhận. Mở đơn để kiểm tra kết quả.');
          }
        });
      }
    },
  };
}
