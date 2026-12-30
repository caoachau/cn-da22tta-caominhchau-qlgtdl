import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { demoPaymentPolicyOf } from '../bookings/demo-payment.js';
import { createCharge, paymentPolicyOf, projectProviderPayment } from '../finance/payments.js';
import { abandonAdjustments } from '../finance/adjustments.js';
import { fulfillmentPolicyOf, guaranteedAmount } from '../finance/fulfillment-policy.js';
import { assertNoDispute, recordAdjustmentRefund } from '../finance/fulfillment-money.js';
import { databaseIdSchema as id } from '../shared/validation.js';
import { AppError } from '../shared/errors.js';
import { hostItems, key, token } from '../bookings/schemas.js';
import { createAvailabilityService } from '../bookings/availability-service.js';
import { holdWindow } from '../bookings/hold-policy.js';
import { writeQuotedItems, commitPrivateSlots } from '../bookings/reservation-writer.js';
import { bookingVoucher,distributeVoucher } from '../finance/vouchers.js';
import { amount, bookingOf, itemOf, ledgerSummary } from '../bookings/models.js';
import { digest, json, timestamp } from '../services/models.js';

export const proposalQuoteInput=z.strictObject({expectedRequestToken:token,items:hostItems,sourceItemIds:z.array(id.nullable()).min(1).max(20).optional(),terms:z.string().trim().min(1).max(4000)});
export const proposalSendInput=proposalQuoteInput.extend({expectedQuoteToken:token,idempotencyKey:key});
export const proposalDecision=z.strictObject({expectedToken:token,idempotencyKey:key});
export const changeRequestInput=z.strictObject({expectedToken:token,idempotencyKey:key,message:z.string().trim().min(1).max(4000),
  scope:z.literal('IN_SERVICE_SUPPLEMENT').optional()});
const minute=60000;
const isSupplement=request=>json(request.preferences)?.scope==='IN_SERVICE_SUPPLEMENT';
const parse=(schema,value)=>{const r=schema.safeParse(value);if(!r.success)throw new AppError('INVALID_REQUEST');return r.data;};

async function release(tx,p,status,at) {
    await tx.execute('UPDATE booking_proposals SET status=? WHERE id=?',[status,p.id]);
    const sets=await tx.rows("SELECT id FROM reservation_sets WHERE proposal_id=? AND status IN ('DRAFT','HELD') FOR UPDATE",[p.id]);
    for(const set of sets){await tx.execute("UPDATE reservation_sets SET status='RELEASED',released_at=?,release_reason=? WHERE id=?",[at,`Phương án ${status}`,set.id]);await tx.execute('UPDATE booking_items SET released_at=? WHERE reservation_set_id=?',[at,set.id]);}
  }
export async function expireRequestProposals(tx,state) {
    const active=await tx.rows("SELECT * FROM booking_proposals WHERE request_id=? AND status='SENT' ORDER BY id FOR UPDATE",[state.row.id]);
    for(const p of active)if(+p.expires_at<=+state.at){
      await release(tx,p,'EXPIRED',state.at);
      await tx.execute("UPDATE schedule_requests SET status='EXPIRED',closed_at=?,closed_reason='Hết hạn phản hồi phương án' WHERE id=?",[state.at,state.row.id]);
      state.row.status='EXPIRED';
      const household=state.household??await tx.first('SELECT owner_user_id FROM households WHERE id=?',[state.row.household_id]);
      for(const [userId,audience] of [[household.owner_user_id,'host'],[state.row.customer_user_id,'customer']]) {
        await tx.execute('INSERT INTO notifications (user_id,event_key,event_type,title,body,navigation) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE event_key=event_key',
          [userId,`request:${state.row.id}:EXPIRED`,'CUSTOMER_REQUEST','Phương án đã hết hạn','Chỗ giữ cho phương án đã được giải phóng. Booking cũ (nếu có) vẫn giữ nguyên.',JSON.stringify({screen:'request',requestId:String(state.row.id),audience})]);
        tx.changeUser(userId, 'exchanges', 'notifications');
      }
      tx.changeAvailability();
    }
  }

export function proposalMethods({transaction,actorContext,requestContext,requestOf,replay,notify,audit,cooperation}) {
  const availability=createAvailabilityService();
  function acquire(state) {
    const h=state.household,host=state.users.get(String(h.owner_user_id)),customer=state.users.get(String(state.row.customer_user_id));
    if(h.approval_status!=='APPROVED'||h.archived_at||h.visibility!=='VISIBLE'||host?.status!=='ACTIVE'||host?.disabled_at||host?.role!=='HOUSEHOLD'||customer?.status!=='ACTIVE'||customer?.disabled_at)throw new AppError('HOUSEHOLD_NOT_APPROVED');
  }
  async function financeAllowsChange(tx,row,at,supplement=false){
    if(!paymentPolicyOf(row))return;
    if(!fulfillmentPolicyOf(row))throw new AppError('INVALID_STATE');
    await assertNoDispute(tx,row);
    const progress=await tx.fulfillment(row.id);
    const payment=await projectProviderPayment(tx,row,at,null,false);
    if(progress?.no_show_at||payment.outstandingVnd>0)throw new AppError('INVALID_STATE');
    if(supplement){
      if(!progress?.checked_in_at||progress.customer_confirmed_at||progress.household_confirmed_at||progress.review_opened_at||
        +at>=+row.last_ends_at)throw new AppError('INVALID_STATE');
    }else if(progress?.checked_in_at)throw new AppError('INVALID_STATE');
  }
  async function baseBooking(tx,state) {
    if(state.row.request_kind!=='BOOKING_CHANGE')return null;
    const row=await tx.booking(state.row.booking_id,state.household.id);
    const supplement=isSupplement(state.row);
    if(!row||demoPaymentPolicyOf(row)||row.status!=='CONFIRMED'||(!supplement&&+row.first_starts_at<=+state.at)||
      String(row.current_reservation_set_id)!==String(state.row.base_reservation_set_id))throw new AppError('STALE_VERSION');
    if((await tx.cancellations(row.id)).some(r=>r.status==='OPEN'))throw new AppError('CANCELLATION_PENDING');
    if(!supplement&&await tx.hasServiceActivity(row.current_reservation_set_id))throw new AppError('SERVICE_ALREADY_STARTED');
    await financeAllowsChange(tx,row,state.at,supplement);
    return row;
  }
  async function quoted(tx,state,input) {
    if(!state.owner)throw new AppError('FORBIDDEN');
    acquire(state);
    if(!['PRIVATE_SCHEDULE','BOOKING_CHANGE'].includes(state.row.request_kind)||!['OPEN','ANSWERED','PROPOSED'].includes(state.row.status))throw new AppError('INVALID_STATE');
    if(requestOf(state.row).token!==input.expectedRequestToken)throw new AppError('STALE_VERSION');
    const base=await baseBooking(tx,state),active=await tx.rows("SELECT rs.id FROM reservation_sets rs JOIN booking_proposals p ON p.id=rs.proposal_id WHERE p.request_id=? AND p.status='SENT' AND rs.status='HELD' ORDER BY rs.id FOR UPDATE",[state.row.id]);
    const supplement=isSupplement(state.row);
    const excludeSetIds=[...active.map(r=>String(r.id)),...(base&&!supplement?[String(base.current_reservation_set_id)]:[])];
    if(supplement&&(!base||input.sourceItemIds||input.items.some(item=>item.kind!=='SERVICE')))throw new AppError('INVALID_REQUEST');
    if(base&&input.items.some(item=>item.serviceId))throw new AppError('INVALID_REQUEST');
    const gross=await availability.quote(tx,state.household,{householdId:String(state.household.id),items:input.items},state.at,{allowPrivate:true,inlinePrivate:!base,excludeSetIds});
    if(supplement){
      const existing=await tx.bookingItems(base.current_reservation_set_id);
      if(existing.length+gross.items.length>20||!gross.totalVnd)throw new AppError('INVALID_REQUEST');
      const end=Math.min(+new Date(state.row.first_hold_started_at??state.at)+30*minute,Date.parse(gross.firstStartsAt),+base.last_ends_at,
        state.row.initial_hold_deadline?+state.row.initial_hold_deadline:Infinity);
      if(end-+state.at<5*minute)throw new AppError('HOLD_WINDOW_TOO_SHORT');
      const baseTotalVnd=Number(base.total_vnd),additionalVnd=gross.totalVnd,totalVnd=amount(BigInt(baseTotalVnd)+BigInt(additionalVnd));
      return {base,supplement:true,quote:{...gross,baseTotalVnd,additionalVnd,totalVnd,canHold:true,holdExpiresAt:new Date(end).toISOString(),
        holdPolicyVersion:'IN_SERVICE_SUPPLEMENT_V1',holdUnavailableReason:null,serverNow:state.at.toISOString(),proposalTerms:input.terms,
        token:digest({price:gross.token,requestToken:input.expectedRequestToken,terms:input.terms,baseTotalVnd})}};
    }
    const voucher=bookingVoucher(base),quote=voucher?distributeVoucher(gross,voucher):gross;
    if(base){
      const old=await tx.bookingItems(base.current_reservation_set_id);
      const flexible=Boolean(fulfillmentPolicyOf(base)),ids=input.sourceItemIds;
      const linked=ids?.filter(Boolean)??[];
      if(!ids||ids.length!==quote.items.length||new Set(linked).size!==linked.length||
          (!flexible&&(old.length!==quote.items.length||linked.length!==old.length)))throw new AppError('INVALID_REQUEST');
      for(const [index,item]of quote.items.entries()){
        if(flexible&&!ids[index])continue;
        const previous=old.find(o=>String(o.id)===ids[index]);
        if(flexible){
          if(!previous)throw new AppError('INVALID_REQUEST');
          continue;
        }
        if(!previous||previous.kind!==item.kind||String(previous.room_id??'')!==String(item.roomId??'')||String(previous.service_id??'')!==String(item.serviceId??'')||String(previous.offer_id??'')!==String(item.offerId??'')||previous.participant_count!==item.participants||Number(previous.quantity)!==item.quantity||+previous.ends_at-+previous.starts_at!==Date.parse(item.endsAt)-Date.parse(item.startsAt))throw new AppError('INVALID_REQUEST');
        const oldAddons=json(previous.addons_snapshot).map(a=>({key:a.key,quantity:a.quantity})).sort((a,b)=>a.key.localeCompare(b.key));
        const newAddons=item.addons.map(a=>({key:a.key,quantity:a.quantity})).sort((a,b)=>a.key.localeCompare(b.key));
        if(digest(oldAddons)!==digest(newAddons))throw new AppError('INVALID_REQUEST');
        if(digest(json(previous.snapshot)?.meal??null)!==digest(item.snapshot.meal??null))throw new AppError('INVALID_REQUEST');
      }
      const unchanged=old.length===quote.items.length&&quote.items.every((item,index)=>{
        const previous=old.find(o=>String(o.id)===ids[index]);
        if(!previous)return false;
        return +previous.starts_at===Date.parse(item.startsAt)&&+previous.ends_at===Date.parse(item.endsAt)&&
          String(previous.slot_id??'')===String(item.slotId??'')&&(!flexible||(String(previous.room_id??'')===String(item.roomId??'')&&
          String(previous.offer_id??'')===String(item.offerId??'')&&previous.participant_count===item.participants&&
          Number(previous.quantity)===item.quantity&&Number(previous.total_vnd)===item.totalVnd&&
          digest(json(previous.addons_snapshot))===digest(item.addons)));
      });
      if(unchanged)throw new AppError('INVALID_REQUEST');
      // Current ledger cannot lower contract value beneath recorded gross
      // receipts. Refuse before sending; never fabricate a refund/reversal.
      if(ledgerSummary(await tx.entries(base.id),quote.totalVnd).receivedVnd>quote.totalVnd)throw new AppError('FINANCIAL_CONFLICT');
    }else if(input.sourceItemIds)throw new AppError('INVALID_REQUEST');
    const window=holdWindow(state.at,quote.firstStartsAt,{firstHeldAt:state.row.first_hold_started_at??state.at,previousDeadline:state.row.initial_hold_deadline,oldFirstUse:base?.first_starts_at});
    if(!window.canHold)throw new AppError('HOLD_WINDOW_TOO_SHORT');
    return {quote:{...quote,...window,proposalTerms:input.terms,token:digest({price:quote.token,requestToken:input.expectedRequestToken,terms:input.terms,sourceItemIds:input.sourceItemIds??null})},base};
  }
  async function proposalView(tx,p,at) {
    const set=await tx.first('SELECT * FROM reservation_sets WHERE proposal_id=?',[p.id]);
    const status=p.status==='SENT'&&+p.expires_at<=+at?'EXPIRED':p.status;
    const terms=json(p.terms_snapshot),evidence=json(set?.acceptance_evidence),baseItems=terms.inServiceSupplement?
      terms.inServiceSupplement.baseItems:set?.base_set_id?(await tx.bookingItems(set.base_set_id)).map(itemOf):[];
    const baseSet=set?.base_set_id?await tx.bookingSet(set.base_set_id):null;
    const priorTotal=terms.inServiceSupplement?.baseTotalVnd??(baseSet?Number(baseSet.total_vnd):null);
    const adjustment=status==='SENT'?await tx.adjustmentByProposal(p.id):null;
    const data={id:String(p.id),requestId:String(p.request_id),version:p.version,status,expiresAt:timestamp(p.expires_at),sentAt:timestamp(p.sent_at),acceptedAt:timestamp(p.accepted_at),
      totalVnd:Number(p.total_vnd),terms,bookingId:set?.booking_id?String(set.booking_id):null,baseSetId:set?.base_set_id?String(set.base_set_id):null,
      items:evidence?.supplementItems??(set?(await tx.bookingItems(set.id)).map(itemOf):[]),baseItems,
      ...(priorTotal===null?{}:{previousTotalVnd:priorTotal,differenceVnd:Number(p.total_vnd)-priorTotal}),
      awaitingPayment:adjustment?.status==='WAITING_PAYMENT'};
    return {...data,token:digest(data)};
  }
  return {
    async createChangeRequest(auth,bookingId,input,correlationId,{host=false}={}) {
      parse(id,bookingId);input=parse(changeRequestInput,input);
      return transaction(async tx=>{
        const target=await tx.bookingTarget(bookingId);if(!target)throw new AppError('NOT_FOUND');
        const state=await actorContext(tx,auth,String(target.household_id),{customerId:target.customer_user_id});
        if(host?!state.owner:state.owner||String(target.customer_user_id)!==String(state.actor.id))throw new AppError('FORBIDDEN');
        const action=`${host?'HOST':'CUSTOMER'}_CHANGE_${bookingId}`,previous=await replay(tx,state.actor,action,input);if(previous)return previous;
        const row=await tx.booking(bookingId,state.household.id),cancellations=await tx.cancellations(bookingId);
        const supplement=input.scope==='IN_SERVICE_SUPPLEMENT';
        if(supplement&&!host)throw new AppError('FORBIDDEN');
        if(demoPaymentPolicyOf(row)||row.status!=='CONFIRMED'||
          (!supplement&&(+row.first_starts_at<=+state.at||await tx.hasServiceActivity(row.current_reservation_set_id))))throw new AppError('INVALID_STATE');
        if(host&&(!row.customer_user_id||!paymentPolicyOf(row)||!fulfillmentPolicyOf(row)))throw new AppError('INVALID_STATE');
        if(host)acquire({...state,row});
        if(cancellations.some(r=>r.status==='OPEN'))throw new AppError('CANCELLATION_PENDING');
        await financeAllowsChange(tx,row,state.at,supplement);
        if(bookingOf(row,await tx.entries(row.id),await tx.bookingReview(row.id),cancellations).token!==input.expectedToken)throw new AppError('STALE_VERSION');
        for(const previousRequest of await tx.rows("SELECT * FROM schedule_requests WHERE booking_id=? AND request_kind='BOOKING_CHANGE' AND status='PROPOSED' ORDER BY id FOR UPDATE",[bookingId]))await expireRequestProposals(tx,{...state,row:previousRequest});
        const opened=await tx.first("SELECT * FROM schedule_requests WHERE booking_id=? AND request_kind='BOOKING_CHANGE' AND status IN ('OPEN','PROPOSED') ORDER BY id LIMIT 1 FOR UPDATE",[bookingId]);
        if(opened){
          if(!supplement||!isSupplement(opened)||opened.status!=='OPEN'||String(opened.created_by)!==state.actor.id)throw new AppError('INVALID_STATE');
          const result={request:requestOf(opened),allowedActions:['propose']};
          await tx.saveIdempotency(state.actor.id,action,input.idempotencyKey,digest(input),result,state.at,201);
          return result;
        }
        const scope=supplement?'IN_SERVICE_SUPPLEMENT':fulfillmentPolicyOf(row)?'SERVICE_ADJUSTMENT':'DATE_TIME_ONLY';
        const requestId=await tx.insert('schedule_requests',{household_id:row.household_id,customer_user_id:row.customer_user_id,created_by:state.actor.id,request_code:`RQ-${randomUUID()}`,request_kind:'BOOKING_CHANGE',booking_id:row.id,base_reservation_set_id:row.current_reservation_set_id,message:input.message,preferences:JSON.stringify({scope}),contact_snapshot:JSON.stringify({name:row.contact_name,phone:row.contact_phone,email:row.contact_email})});
        const result={request:requestOf(await tx.first('SELECT * FROM schedule_requests WHERE id=?',[requestId])),allowedActions:['withdraw']};
        await audit(tx,state,'SCHEDULE_REQUEST',requestId,'BOOKING_CHANGE_REQUESTED',correlationId,{bookingId});
        if(!host)await notify(tx,state.household.owner_user_id,`request:${requestId}:OPEN`,'Khách đề nghị đổi lịch','Lịch cũ vẫn có hiệu lực. Mở yêu cầu để chuẩn bị phương án.',{screen:'request',requestId,audience:'host'});
        else tx.changeUser(state.household.owner_user_id,'exchanges');
        await tx.saveIdempotency(state.actor.id,action,input.idempotencyKey,digest(input),result,state.at,201);return result;
      });
    },
    async quoteProposal(auth,requestId,input) {
      parse(id,requestId);input=parse(proposalQuoteInput,input);
      return transaction(async tx=>{const state=await requestContext(tx,auth,requestId);return {quote:(await quoted(tx,state,input)).quote};});
    },
    async sendProposal(auth,requestId,input,correlationId) {
      parse(id,requestId);input=parse(proposalSendInput,input);
      return transaction(async tx=>{
        const state=await requestContext(tx,auth,requestId),action=`PROPOSAL_SEND_${requestId}`;
        if(!state.owner)throw new AppError('FORBIDDEN');
        const previous=await replay(tx,state.actor,action,input);if(previous)return previous;
        const {quote,base,supplement}=await quoted(tx,state,input);
        if(fulfillmentPolicyOf(base)&&(await tx.openAdjustments(base.id)).length)throw new AppError('INVALID_STATE');
        if(quote.token!==input.expectedQuoteToken)throw new AppError('QUOTE_CHANGED');
        const versions=await tx.rows('SELECT * FROM booking_proposals WHERE request_id=? ORDER BY version FOR UPDATE',[requestId]);
        if(versions.length>=100)throw new AppError('RATE_LIMITED');
        const held=await tx.first("SELECT COUNT(*) total FROM booking_proposals p JOIN schedule_requests r ON r.id=p.request_id WHERE r.customer_user_id=? AND p.status='SENT' AND p.expires_at>UTC_TIMESTAMP(6) AND r.id<>?",[state.row.customer_user_id,requestId]);
        if(Number(held.total)+await tx.pendingCount(state.row.customer_user_id)>=5)throw new AppError('HOLD_LIMIT');
        for(const p of versions)if(p.status==='SENT')await release(tx,p,'SUPERSEDED',state.at);
        const expiresAt=new Date(quote.holdExpiresAt),version=versions.length?versions.at(-1).version+1:1;
        const previousContract=paymentPolicyOf(base)?json(base.terms_snapshot)?.contract:{};
        const contract={...previousContract,householdTitle:quote.householdTitle,timeZone:quote.timeZone,proposalTerms:input.terms,holdPolicyVersion:quote.holdPolicyVersion,
          cancellation:previousContract.cancellation??'Gửi yêu cầu hủy và chờ hộ xác nhận. Thu/hoàn ghi riêng.'};
        if(quote.voucher)contract.voucher=quote.voucher;
        if(supplement){
          contract.inServiceSupplement={baseTotalVnd:quote.baseTotalVnd,additionalVnd:quote.additionalVnd,
            baseItems:(await tx.bookingItems(base.current_reservation_set_id)).map(itemOf)};
        }else if(fulfillmentPolicyOf(base)){
          const policy=fulfillmentPolicyOf(base);
          contract.fulfillmentPolicy={...policy,guaranteeVnd:guaranteedAmount(quote.items,policy)};
        }
        const proposalId=await tx.insert('booking_proposals',{household_id:state.household.id,request_id:requestId,booking_id:base?.id??null,version,created_by:state.actor.id,status:'SENT',sent_at:state.at,expires_at:expiresAt,total_vnd:quote.totalVnd,terms_snapshot:JSON.stringify(contract)});
        const currentVersion=base?Number((await tx.first('SELECT MAX(version) version FROM reservation_sets WHERE booking_id=?',[base.id])).version)+1:1;
        const setId=await tx.createSet({household_id:state.household.id,proposal_id:proposalId,booking_id:base?.id??null,version:currentVersion,purpose:base?'RESCHEDULE':'INITIAL',base_set_id:base?.current_reservation_set_id??null,status:'HELD',hold_started_at:state.row.first_hold_started_at??state.at,expires_at:expiresAt,total_vnd:quote.totalVnd,terms_snapshot:JSON.stringify(contract),first_starts_at:new Date(quote.firstStartsAt),last_ends_at:new Date(quote.lastEndsAt)});
        await commitPrivateSlots(tx,state,quote.items);
        await writeQuotedItems(tx,state.household.id,setId,quote.items,input.sourceItemIds);
        await tx.execute("UPDATE schedule_requests SET status='PROPOSED',first_hold_started_at=COALESCE(first_hold_started_at,?),initial_hold_deadline=LEAST(COALESCE(initial_hold_deadline,?),?),closed_at=NULL,closed_by=NULL,closed_reason=NULL WHERE id=?",[state.at,expiresAt,expiresAt,requestId]);
        const result={proposal:await proposalView(tx,await tx.first('SELECT * FROM booking_proposals WHERE id=?',[proposalId]),state.at)};
        await audit(tx,state,'BOOKING_PROPOSAL',proposalId,'PROPOSAL_SENT',correlationId,{requestId,version,totalVnd:quote.totalVnd});
        await notify(tx,state.row.customer_user_id,`proposal:${proposalId}:SENT`,'Hộ đã gửi phương án','Xem lịch, giá và điều kiện; trả lời trước hạn giữ chỗ.',{screen:'request',requestId,audience:'customer'});
        if(base)tx.changeUser(state.row.customer_user_id,'bookings');
        await tx.saveIdempotency(state.actor.id,action,input.idempotencyKey,digest(input),result,state.at,201);return result;
      });
    },
    async proposals(auth,requestId) {
      parse(id,requestId);return transaction(async tx=>{const state=await requestContext(tx,auth,requestId);await expireRequestProposals(tx,state);
        const rows=await tx.rows('SELECT * FROM booking_proposals WHERE request_id=? ORDER BY version DESC LIMIT 100',[requestId]);
        const items=[];for(const p of rows)items.push(await proposalView(tx,p,state.at));return {items};});
    },
    async decideProposal(auth,proposalId,decision,input,correlationId) {
      parse(id,proposalId);input=parse(proposalDecision,input);
      const result=await transaction(async tx=>{
        const target=await tx.first('SELECT request_id FROM booking_proposals WHERE id=?',[proposalId]);if(!target)throw new AppError('NOT_FOUND');
        const state=await requestContext(tx,auth,String(target.request_id)),action=`PROPOSAL_${decision.toUpperCase()}_${proposalId}`;
        if(state.owner||String(state.row.customer_user_id)!==String(state.actor.id))throw new AppError('FORBIDDEN');
        const previous=await replay(tx,state.actor,action,input);if(previous)return previous;
        await expireRequestProposals(tx,state);
        const p=await tx.first('SELECT * FROM booking_proposals WHERE id=? FOR UPDATE',[proposalId]);
        if(p.status==='EXPIRED')return {error:'HOLD_EXPIRED'};
        if(p.status!=='SENT'||state.row.status!=='PROPOSED')throw new AppError('INVALID_STATE');
        if((await proposalView(tx,p,state.at)).token!==input.expectedToken)throw new AppError('STALE_VERSION');
        let bookingId=null;
        if(decision==='reject'){
          await release(tx,p,'REJECTED',state.at);
          if(p.booking_id){
            const row=await tx.booking(p.booking_id,state.household.id);
            if(fulfillmentPolicyOf(row))await abandonAdjustments(tx,row,state.at,{force:true});
          }
          await tx.execute("UPDATE schedule_requests SET status='DECLINED',closed_at=?,closed_reason='Khách từ chối phương án' WHERE id=?",[state.at,state.row.id]);
        }else{
          acquire(state);const base=await baseBooking(tx,state),set=await tx.first('SELECT * FROM reservation_sets WHERE proposal_id=? FOR UPDATE',[proposalId]);
          if(!set||set.status!=='HELD'||set.released_at||+set.expires_at<=+state.at)return {error:'HOLD_EXPIRED'};
          if(base){
            if(ledgerSummary(await tx.entries(base.id),Number(set.total_vnd)).receivedVnd>Number(set.total_vnd))throw new AppError('FINANCIAL_CONFLICT');
            bookingId=String(base.id);
            const policy=paymentPolicyOf(base),increase=Number(set.total_vnd)-Number(base.total_vnd);
            if(policy&&increase>0){
              const previous=await tx.adjustmentByProposal(proposalId);
              if(!previous){
                const claim=await createCharge(tx,{source:policy.source,booking_id:base.id,household_id:base.household_id,
                  business_key:`ADJUSTMENT:${proposalId}`,purpose:'BOOKING_ADJUSTMENT',amount_vnd:increase,policy_id:policy.id,expires_at:set.expires_at});
                await tx.addAdjustment({claim_id:claim.id,booking_id:base.id,proposal_id:proposalId,old_set_id:base.current_reservation_set_id,
                  new_set_id:set.id,accepted_by:state.actor.id,accepted_at:state.at});
                await audit(tx,state,'BOOKING_PROPOSAL',proposalId,'ADJUSTMENT_ACCEPTED_AWAITING_PAYMENT',correlationId,
                  {bookingId,claimId:String(claim.id),differenceVnd:increase});
                await notify(tx,state.row.customer_user_id,`proposal:${proposalId}:payment`,'Cần thanh toán chênh lệch',
                  'Mở đơn để xem khoản bổ sung. Lịch cũ vẫn được giữ đến khi phương án có hiệu lực.',
                  {screen:'booking',bookingId,audience:'customer'});
                tx.changeUser(state.household.owner_user_id,'bookings','exchanges');
                tx.changeAdmin('bookings');
              }
              const response={proposal:await proposalView(tx,p,state.at),bookingId};
              await tx.saveIdempotency(state.actor.id,action,input.idempotencyKey,digest(input),response,state.at);
              return response;
            }
            if(paymentPolicyOf(base)){
              await recordAdjustmentRefund(tx,base,{newTotalVnd:Number(set.total_vnd),proposalId,actorId:state.actor.id,at:state.at});
              await tx.changeFulfillmentSet(base.id,set.id);
            }
            await tx.execute("UPDATE reservation_sets SET status='RELEASED',released_at=?,release_reason='Khách chấp nhận phương án đổi lịch' WHERE id=?",[state.at,base.current_reservation_set_id]);
            await tx.execute('UPDATE booking_items SET released_at=? WHERE reservation_set_id=?',[state.at,base.current_reservation_set_id]);
          }else{
            await cooperation?.assertCanReceive(tx,state.household,state.at);
            const contact=json(state.row.contact_snapshot);
            bookingId=await tx.createBooking({household_id:state.household.id,booking_code:`BK-${randomUUID()}`,customer_user_id:state.row.customer_user_id,created_by:state.actor.id,source:'CUSTOM_PROPOSAL',status:'CONFIRMED',accepted_proposal_id:p.id,schedule_request_id:state.row.id,
              contact_name:contact.name,contact_phone:contact.phone,contact_email:contact.email??null,first_starts_at:set.first_starts_at,last_ends_at:set.last_ends_at,total_vnd:set.total_vnd,confirmed_at:state.at,terms_snapshot:JSON.stringify({contract:json(set.terms_snapshot)})});
          }
          await tx.execute("UPDATE reservation_sets SET booking_id=?,status='COMMITTED',accepted_at=?,acceptance_evidence=? WHERE id=?",[bookingId,state.at,JSON.stringify({actorId:String(state.actor.id),proposalId:String(p.id),version:p.version}),set.id]);
          await tx.execute('UPDATE bookings SET current_reservation_set_id=?,first_starts_at=?,last_ends_at=?,total_vnd=?,terms_snapshot=? WHERE id=?',[set.id,set.first_starts_at,set.last_ends_at,set.total_vnd,JSON.stringify({...(base?json(base.terms_snapshot):{}),contract:json(set.terms_snapshot)}),bookingId]);
          await tx.execute("UPDATE booking_proposals SET status='ACCEPTED',accepted_at=? WHERE id=?",[state.at,p.id]);
          await tx.execute("UPDATE schedule_requests SET status='ACCEPTED',closed_at=?,closed_by=? WHERE id=?",[state.at,state.actor.id,state.row.id]);
          await tx.history(state.household.id,bookingId,base?'CONFIRMED':null,'CONFIRMED',state.actor.id,state.actor.role,base?'Khách chấp nhận đổi lịch':'Khách chấp nhận phương án của hộ');
        }
        await audit(tx,state,'BOOKING_PROPOSAL',proposalId,`PROPOSAL_${decision.toUpperCase()}`,correlationId,{bookingId});
        for(const [userId,audience]of [[state.household.owner_user_id,'host'],[state.row.customer_user_id,'customer']])await notify(tx,userId,`proposal:${proposalId}:${decision}`,decision==='accept'?'Phương án đã được chấp nhận':'Khách từ chối phương án',decision==='accept'?'Booking đã xác nhận theo phương án mới. Thu/hoàn tiền ghi riêng.':'Phần giữ cho phương án đã được giải phóng.',bookingId?{screen:'booking',bookingId,audience}:{screen:'request',requestId:String(state.row.id),audience});
        const response={proposal:await proposalView(tx,await tx.first('SELECT * FROM booking_proposals WHERE id=?',[proposalId]),state.at),bookingId};
        await tx.saveIdempotency(state.actor.id,action,input.idempotencyKey,digest(input),response,state.at);return response;
      });
      if(result.error)throw new AppError(result.error);return result;
    },
    async withdrawRequest(auth,requestId,input,correlationId) {
      parse(id,requestId);input=parse(proposalDecision,input);
      return transaction(async tx=>{
        const state=await requestContext(tx,auth,requestId),action=`CUSTOMER_REQUEST_WITHDRAW_${requestId}`;
        if(state.owner||String(state.row.customer_user_id)!==String(state.actor.id))throw new AppError('FORBIDDEN');
        const previous=await replay(tx,state.actor,action,input);if(previous)return previous;
        if(state.row.request_kind==='BOOKING_CANCEL'||!['OPEN','PROPOSED','ANSWERED'].includes(state.row.status))throw new AppError('INVALID_STATE');
        if(requestOf(state.row).token!==input.expectedToken)throw new AppError('STALE_VERSION');
        for(const p of await tx.rows("SELECT * FROM booking_proposals WHERE request_id=? AND status='SENT' FOR UPDATE",[requestId]))await release(tx,p,'WITHDRAWN',state.at);
        await tx.execute("UPDATE schedule_requests SET status='WITHDRAWN',closed_at=?,closed_by=?,closed_reason='Khách rút yêu cầu' WHERE id=?",[state.at,state.actor.id,requestId]);
        const result={request:requestOf(await tx.first('SELECT * FROM schedule_requests WHERE id=?',[requestId])),allowedActions:[]};
        await audit(tx,state,'SCHEDULE_REQUEST',requestId,'CUSTOMER_REQUEST_WITHDRAW',correlationId,{status:'WITHDRAWN'});
        await notify(tx,state.household.owner_user_id,`request:${requestId}:WITHDRAWN`,'Khách đã rút yêu cầu','Lịch đã xác nhận trước đó vẫn giữ nguyên.',{screen:'request',requestId,audience:'host'});
        await tx.saveIdempotency(state.actor.id,action,input.idempotencyKey,digest(input),result,state.at);return result;
      });
    },
  };
}
