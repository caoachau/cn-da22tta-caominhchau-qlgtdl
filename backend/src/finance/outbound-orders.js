import { createHmac, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../shared/errors.js';
import { databaseIdSchema as id } from '../shared/validation.js';
import { lockCurrentActor,readCurrentActor } from '../auth/transaction.js';
import { isActiveAccount, isBlockedAccount } from '../auth/policies.js';
import { digest, json } from '../services/models.js';
import { iso } from '../calendar/models.js';
import { accountCipher, payoutInput } from './cooperation.js';
import { assertNoDispute, releaseOrderFunding } from './fulfillment-money.js';
import { financeLedgerOf, reserveObligation, spendObligation } from './ledger.js';
import { settlementBookingBook, platformRefundBalance, settleBooking, settlementOf, terminalSettlementStates } from './settlement.js';
import { debtMethods } from './debt.js';
import { fulfillmentPolicyOf } from './fulfillment-policy.js';

export const outboundStatus=['READY','EXECUTING','RECONCILING','BLOCKED','UNKNOWN','MISMATCH','FAILED','CANCELLED','COMPLETED'];
export const outboundKind=['REFUND','PAYOUT'];
export const outboundReason=z.string().trim().min(5).max(2000);
const key=z.string().min(16).max(100).regex(/^[A-Za-z0-9_-]+$/);
const vnd=z.number().int().min(0).max(999999999999999);
export const refundRecipientInput=payoutInput;
export const refundVerification=z.strictObject({version:z.number().int().positive(),last4:z.string().regex(/^\d{4}$/),reason:outboundReason});
export const settlementInput=z.strictObject({idempotencyKey:key,reason:outboundReason,
  itemAwards:z.array(z.strictObject({itemId:id,amountVnd:vnd,reason:outboundReason})).max(20).default([])});
export const orderInput=z.strictObject({kind:z.enum(outboundKind),bookingIds:z.array(id).min(1).max(20),idempotencyKey:key,
  expectedLines:z.array(z.strictObject({bookingId:id,settlementId:id,amountVnd:vnd.positive()})).min(1).max(20).optional(),
  expectedAmountVnd:vnd.positive().optional(),recipientVersion:z.number().int().positive().optional()});
export const payoutScheduleInput=z.strictObject({enabled:z.boolean(),weekday:z.number().int().min(1).max(7),
  time:z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)});
export const queueInput=z.strictObject({before:id.optional(),status:z.enum(outboundStatus).optional(),kind:z.enum(outboundKind).optional(),
  q:z.string().trim().min(1).max(120).optional(),from:z.iso.date().optional(),to:z.iso.date().optional(),
  householdId:id.optional(),code:z.string().regex(/^NC-[A-F0-9]{24}$/).optional(),exceptions:z.literal('true').optional(),overdue:z.literal('true').optional()});
export const householdOutboundFilters=z.strictObject({before:id.optional(),from:z.iso.date().optional(),to:z.iso.date().optional(),
  status:z.enum(outboundStatus).optional(),pageSize:z.coerce.number().int().min(1).max(50).default(25)})
  .refine(({from,to})=>!from&&!to||Boolean(from&&to&&to>=from&&(Date.parse(to)-Date.parse(from))<=366*86400000));
export const orderCommands={start:z.strictObject({}),cancel:z.strictObject({reason:outboundReason}),
  unknown:z.strictObject({reason:outboundReason}),reconcile:z.strictObject({}),
  verify:z.strictObject({finding:z.enum(['NOTE','NO_TRANSFER']),reason:outboundReason}),
  record:z.union([z.strictObject({reference:z.string().regex(/^[A-Za-z0-9_-]{8,80}$/),outcome:z.enum(['MATCH','FAIL','SHORT','EXCESS','WRONG_RECIPIENT'])}),z.strictObject({transactionId:z.uuid(),confirmedRecipient:z.literal(true)})])};
const abilities={start:'execute',record:'execute',cancel:'create',unknown:'reconcile',reconcile:'reconcile',verify:'reconcile'};
const beforeAll='18446744073709551615';
const executionWindow=15*60000;
const protectedStates=new Set(['EXECUTING','RECONCILING','UNKNOWN','MISMATCH']);
const sqlIdOrder=(a,b)=>BigInt(a)<BigInt(b)?-1:BigInt(a)>BigInt(b)?1:0;
const vietnamOffset=7*3600000;
const weekMs=7*86400000;

function scheduledCutoffs(schedule,at) {
  if(!schedule)return {enabled:false,weekday:null,time:null,latestAt:null,nextAt:null};
  const {enabled,weekday,time}=json(schedule.after_data);
  if(!enabled)return {enabled,weekday,time,latestAt:null,nextAt:null};
  const local=new Date(+at+vietnamOffset),today=local.getUTCDay()||7;
  const [hour,minute]=time.split(':').map(Number);
  local.setUTCHours(hour,minute,0,0);
  local.setUTCDate(local.getUTCDate()-((today-weekday+7)%7));
  let cutoff=+local-vietnamOffset;
  if(cutoff>+at)cutoff-=weekMs;
  return {enabled,weekday,time,latestAt:cutoff>=+schedule.created_at?new Date(cutoff).toISOString():null,
    nextAt:new Date(cutoff+weekMs).toISOString()};
}

function workingDays(at,days){
  const offset=7*3600_000,local=new Date(+at+offset);
  while(days>0){
    local.setUTCDate(local.getUTCDate()+1);
    if(local.getUTCDay()>0&&local.getUTCDay()<6)days--;
  }
  return new Date(+local-offset);
}

const publicOrder=(row,amount=row.amount_vnd)=>({id:String(row.id),code:row.code,kind:row.kind,status:row.status,
  amountVnd:Number(amount),source:row.source,dueAt:iso(row.due_at),createdAt:iso(row.created_at),completedAt:iso(row.completed_at)});

export function outboundMethods({repository,bookingContext,cooperation,provider,options,audit,notify}){
  const enabled=Boolean(options),production=provider?.source==='PLATFORM_VERIFIED';
  const source=production?'PLATFORM_VERIFIED':'DEMO';
  const bookingBook=(tx,row)=>settlementBookingBook(tx,row,source);
  if(enabled&&(!(options.key instanceof Buffer)||options.key.length!==32||typeof options.permit!=='function'))throw new Error('Invalid outbound test configuration');
  const requireEnabled=()=>{if(!enabled)throw new AppError('NOT_FOUND');};
  const permit=(actor,ability)=>{
    if(actor.role!=='ADMIN'||!options.permit(actor.id,ability))throw new AppError('FORBIDDEN');
  };
  const cipher=(kind,id)=>accountCipher(options.key,`outbound:${kind}:${id}`);
  const hashAccount=account=>createHmac('sha256',options.key)
    .update(JSON.stringify([account.bank,account.accountNumber,account.holder])).digest('hex');
  const detailsOfAccount=account=>({bank:account.bank,accountNumber:account.accountNumber,holder:account.holder});

  async function recipient(tx,kind,householdId,bookingId){
    if(kind==='PAYOUT')return cooperation?.verifiedPayoutRecipient(tx,householdId);
    const row=await tx.refundRecipient(bookingId);
    if(!row?.verified_at)return null;
    return {version:row.version,...cipher('refund',bookingId).open(String(row.account_sealed))};
  }

  // All orders in a batch have the same household. Lock participant users in
  // ascending order, then the household, bookings, and finally the order.
  async function batchScope(tx,auth,bookingIds,ability,systemActorId=null){
    const ids=[...new Set(bookingIds)].sort(sqlIdOrder);
    if(ids.length!==bookingIds.length||!ids.length)throw new AppError('INVALID_REQUEST');
    const targets=[];
    for(const bookingId of ids)targets.push(await tx.bookingTarget(bookingId));
    if(targets.some(target=>!target))throw new AppError('NOT_FOUND');
    const {household_id:householdId,owner_user_id:ownerId}=targets[0];
    if(targets.some(target=>String(target.household_id)!==String(householdId)))throw new AppError('INVALID_REQUEST');
    const participants=[...new Set([ownerId,...targets.map(target=>target.customer_user_id)].filter(Boolean).map(String))];
    let actor;
    if(systemActorId){
      for(const id of [...new Set([...participants,systemActorId])].sort(sqlIdOrder)){
        const user=await tx.findUserById(id,true);
        if(id===systemActorId)actor=user;
      }
      if(!isActiveAccount(actor)||isBlockedAccount(actor))throw new AppError('FORBIDDEN');
    }else ({actor}=await lockCurrentActor(tx,auth,['ADMIN'],participants));
    permit(actor,ability);
    const household=await tx.household(householdId,true);
    if(!household||String(household.owner_user_id)!==String(ownerId))throw new AppError('NOT_FOUND');
    const bookings=[];
    for(const id of ids){
      const row=await tx.booking(id,householdId);
      if(!row)throw new AppError('NOT_FOUND');
      bookings.push(row);
    }
    return {actor,household,bookings,at:(await tx.databaseNow()).now_at};
  }

  async function log(tx,state,order,type,reason=null){
    await tx.addOutboundEvent({order_id:order.id,actor_id:state.actor.id,event_type:type,reason});
    tx.changeAdmin('bookings');
    for(const row of state.bookings){
      if(row.customer_user_id)tx.changeUser(row.customer_user_id,'bookings');
    }
    tx.changeUser(state.household.owner_user_id,'bookings');
    if(type!=='COMPLETED')return;
    // One event per transfer and recipient, including payouts covering multiple bookings.
    const [row]=state.bookings,refund=order.kind==='REFUND',batch=state.bookings.length>1;
    const title=refund?'Đã đối soát khoản hoàn tiền':'Đã đối soát tiền chuyển cho hộ';
    const body=(production?'Khoản chuyển đã được đối chiếu.':'Đã đối chiếu giao dịch mô phỏng trong môi trường thử nghiệm.')+
      (batch?` Xem bảng kê ${state.bookings.length} đơn.`:' Mở đơn để xem chi tiết.');
    const eventKey=`outbound:${order.id}:completed`;
    await tx.notifyBooking(state.household.owner_user_id,row,eventKey,'BOOKING_MONEY_UPDATED',title,body,'host',
      batch?{screen:'payoutHistory',audience:'host',orderId:String(order.id)}:undefined);
    if(refund&&row.customer_user_id)await tx.notifyBooking(row.customer_user_id,row,eventKey,'BOOKING_MONEY_UPDATED',title,body,'customer');
  }

  async function detail(tx,order,{showAccount=false,actor}={}){
    const events=await tx.outboundEvents(order.id),lines=await tx.outboundLines(order.id),mock=await tx.mockOutbound(order.id);
    const status=order.status;
    const actions=[
      ...(status==='READY'?['start']:[]),...(['READY','BLOCKED'].includes(status)&&!order.claimed_at?['cancel']:[]),
      ...((status==='EXECUTING'||(production&&status==='UNKNOWN'))&&String(order.claimed_by)===actor?.id?['record']:[]),...(['EXECUTING','RECONCILING'].includes(status)?['unknown']:[]),
      ...(protectedStates.has(status)?['reconcile']:[]),...(['UNKNOWN','MISMATCH','BLOCKED'].includes(status)?['verify']:[]),
    ].filter(action=>actor&&options.permit(actor.id,abilities[action]));
    const noTransferAllowed=!production&&status==='UNKNOWN'&&!mock&&actions.includes('verify');
    return {...publicOrder({...order,completed_at:events.findLast(event=>event.event_type==='COMPLETED')?.created_at}),
      householdId:String(order.household_id),recipientLast4:order.recipient_last4,
      actions,noTransferAllowed,
      ...(production?{verifiedTransfer:await tx.verifiedOutbound(order.id),transferContent:`SEVQR ${order.code}`} : {}),
      ...(showAccount?{recipient:cipher('order',order.code).open(String(order.recipient_sealed))}:{}),
      claimedBy:order.claimed_by?String(order.claimed_by):null,claimedAt:iso(order.claimed_at),
      lines:lines.map(line=>({bookingId:String(line.booking_id),amountVnd:Number(line.amount_vnd),settlementId:line.settlement_id?String(line.settlement_id):null,
        reservationCode:line.reservation_code,reservationStatus:line.spent_at?'SPENT':line.released_at?'RELEASED':'RESERVED',obligationIds:json(line.obligations)})),
      events:events.map(event=>({type:event.event_type,actorId:event.actor_id?String(event.actor_id):null,reason:event.reason,at:iso(event.created_at)})),
      mockTransfer:mock?{reference:mock.reference_code,outcome:mock.outcome,amountVnd:Number(mock.amount_vnd),
        matchesRecipient:mock.recipient_hash===order.recipient_hash,at:iso(mock.created_at)}:null};
  }

  async function executionAllowed(tx,state,order,lines){
    for(const row of state.bookings){
      await assertNoDispute(tx,row);
      const line=lines.find(entry=>String(entry.booking_id)===String(row.id));
      const book=await bookingBook(tx,row);
      const saved=await tx.financeReservation(book.id,line.reservation_id,true);
      if(!saved||saved.spent_at||saved.released_at||Number(saved.amount_vnd)!==Number(line.amount_vnd))throw new AppError('FINANCIAL_CONFLICT');
      if(order.kind==='PAYOUT'&&String((await tx.settlements(row.id)).at(-1)?.id)!==String(line.settlement_id))throw new AppError('STALE_VERSION');
    }
    const account=await recipient(tx,order.kind,state.household.id,state.bookings[0].id);
    if(!account||account.version!==order.recipient_version||hashAccount(account)!==order.recipient_hash)throw new AppError('STALE_VERSION');
  }

  let lastBatchDay=null;
  async function createOutbound(auth,input,systemActorId=null){
      requireEnabled();
      if(input.kind==='REFUND'&&input.bookingIds.length!==1)throw new AppError('INVALID_REQUEST');
      const expected=new Map(input.expectedLines?.map(line=>[line.bookingId,line]));
      if(input.expectedLines&&(input.kind!=='PAYOUT'||expected.size!==input.expectedLines.length||
        expected.size!==input.bookingIds.length||input.bookingIds.some(id=>!expected.has(id))))throw new AppError('INVALID_REQUEST');
      return repository.transaction(async tx=>{
        const state=await batchScope(tx,auth,input.bookingIds,'create',systemActorId);
        const {actor,household,bookings,at}=state,id=String(household.id);
        const requestHash=digest({kind:input.kind,bookingIds:bookings.map(row=>String(row.id)),
          ...(expected.size?{expectedLines:bookings.map(row=>expected.get(String(row.id)))}:{}),
          ...(input.expectedAmountVnd!==undefined?{expectedAmountVnd:input.expectedAmountVnd}:{}),
          ...(input.recipientVersion!==undefined?{recipientVersion:input.recipientVersion}:{})});
        const prior=await tx.outboundByKey(id,input.idempotencyKey);
        if(prior){
          if(prior.request_hash!==requestHash)throw new AppError('IDEMPOTENCY_CONFLICT');
          return {order:await detail(tx,prior,{actor}),replayed:true};
        }
        const target=await recipient(tx,input.kind,id,bookings[0].id);
        if(!target)throw new AppError('INVALID_STATE');
        if(input.recipientVersion!==undefined&&target.version!==input.recipientVersion)throw new AppError('STALE_VERSION');
        const code=`NC-${randomBytes(12).toString('hex').toUpperCase()}`,lines=[];
        let total=0;
        for(const row of bookings){
          await assertNoDispute(tx,row);
          const book=await bookingBook(tx,row);
          const latest=(await tx.settlements(row.id)).at(-1);
          const {accounts}=await financeLedgerOf(tx,book);
          const payout=input.kind==='PAYOUT',amount=payout?accounts.HOUSEHOLD_DUE:accounts.REFUND_DUE;
          if(amount<=0||(payout&&!latest))throw new AppError('FINANCIAL_CONFLICT');
          const preview=expected.get(String(row.id));
          if(preview&&(preview.settlementId!==String(latest.id)||preview.amountVnd!==amount))throw new AppError('STALE_VERSION');
          total+=amount;
          if(total>999999999999999)throw new AppError('FINANCIAL_CONFLICT');
          const allowed=await reserveObligation(tx,book.id,{kind:input.kind,amountVnd:amount,idempotencyKey:`outbound:${code}`},actor.id);
          const obligations=(await tx.obligationDecisions(row.id)).filter(decision=>Number(payout?decision.compensation_vnd:decision.refund_vnd)>0);
          lines.push({book_id:book.id,booking_id:row.id,reservation_id:allowed.reservation.id,settlement_id:latest?.id??null,
            amount_vnd:amount,obligations:JSON.stringify(obligations.map(decision=>String(decision.id)))});
        }
        if(input.expectedAmountVnd!==undefined&&total!==input.expectedAmountVnd)throw new AppError('STALE_VERSION');
        const refund=input.kind==='REFUND';
        const days=Math.min(...bookings.map(row=>refund?(fulfillmentPolicyOf(row)?.refundBusinessDays??3):(fulfillmentPolicyOf(row)?.payoutBusinessDays??2)));
        const orderId=await tx.addOutboundOrder({code,household_id:id,source,kind:input.kind,status:'READY',amount_vnd:total,
          recipient_sealed:cipher('order',code).seal(detailsOfAccount(target)),recipient_version:target.version,
          recipient_hash:hashAccount(target),recipient_last4:target.accountNumber.slice(-4),request_key:input.idempotencyKey,
          request_hash:requestHash,due_at:workingDays(at,days),created_by:actor.id});
        for(const line of lines)await tx.addOutboundLine({order_id:orderId,...line});
        const order=await tx.outboundOrder(orderId);
        await log(tx,state,order,'CREATED',systemActorId?'Tổng hợp Mock theo lịch hằng ngày':null);
        return {order:await detail(tx,order,{actor}),replayed:false};
      });
  }

  return {
    ...debtMethods({repository,provider,options:production?null:options,bookingContext,batchScope,permit,audit}),
    savePayoutSchedule(auth,input,requestId){
      requireEnabled();
      return repository.transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,['ADMIN']);
        permit(actor,'adjust');
        await tx.event({actor,entityType:'PAYOUT_SCHEDULE',entityId:actor.id,action:'PAYOUT_SCHEDULE_UPDATED',
          requestId,after:{source,...input}});
        tx.changeAdmin('bookings');
        const {now_at}=await tx.databaseNow();
        return scheduledCutoffs(await tx.payoutReviewSchedule(source),now_at);
      });
    },
    async sweepPayoutReview(){
      if(!enabled)return;
      await repository.transaction(async tx=>{
        const {now_at}=await tx.databaseNow();
        const cutoffs=scheduledCutoffs(await tx.payoutReviewSchedule(source),now_at);
        if(!cutoffs.latestAt)return;
        const eventKey=`payout-week:${source}:${cutoffs.latestAt}`;
        if(await tx.payoutReviewNotified(eventKey))return;
        const rows=await tx.payoutWorklist(source,new Date(cutoffs.latestAt));
        if(!rows.length)return;
        await tx.notifyFinanceAdmins(eventKey,'Có kỳ tổng hợp giải ngân cần xem',
          'Mở trang giải ngân để kiểm tra các khoản đủ điều kiện. Các lệnh đến hạn vẫn xử lý theo thời hạn hiện hành.',
          {screen:'payoutOverview'});
        tx.changeAdmin('notifications');
      });
    },
    async sweepOutbound(){
      if(!enabled)return;
      await repository.transaction(async tx=>{
        const {now_at}=await tx.databaseNow();
        const expired=await tx.expiredOutboundClaims(new Date(+now_at-executionWindow),source);
        for(const row of expired){
          await tx.setOutboundStatus(row.id,'UNKNOWN');
          await tx.addOutboundEvent({order_id:row.id,actor_id:null,event_type:'UNKNOWN',reason:'Hết phiên xử lý, cần đối soát'});
        }
        if(expired.length)tx.changeAdmin('bookings');
      });
    },
    async sweepDailyPayout(){
      const systemActorId=options?.schedulerActorId;
      if(!systemActorId)return;
      const plan=await repository.transaction(async tx=>{
        const {now_at:at}=await tx.databaseNow();
        const local=new Date(+at+7*3600000),day=local.toISOString().slice(0,10);
        if(local.getUTCHours()<9||lastBatchDay===day)return null;
        return {day,rows:await tx.automaticPayoutCandidates(source)};
      });
      if(!plan)return;
      const byHousehold=new Map();
      for(const row of plan.rows){
        const id=String(row.household_id);
        if(!byHousehold.has(id))byHousehold.set(id,[]);
        byHousehold.get(id).push(String(row.id));
      }
      for(const ids of byHousehold.values())for(let offset=0;offset<ids.length;offset+=20){
        const bookingIds=ids.slice(offset,offset+20);
        const idempotencyKey=`DAILY_${digest({day:plan.day,bookingIds}).slice(0,48)}`;
        try{await createOutbound(null,{kind:'PAYOUT',bookingIds,idempotencyKey},systemActorId);}
        catch(error){if(!['FINANCIAL_CONFLICT','INVALID_STATE','BOOKING_DISPUTED','NOT_FOUND'].includes(error.code))throw error;}
      }
      if(plan.rows.length<100)lastBatchDay=plan.day;
    },
    async outboundProjection(tx,state){
      if(!enabled||!state?.row)return null;
      let book;
      try{book=await bookingBook(tx,state.row);}catch(error){if(error.code==='NOT_FOUND')return null;throw error;}
      const {accounts}=await financeLedgerOf(tx,book);
      const orders=(await tx.outboundForBooking(state.row.id)).filter(order=>!state.customer||state.owner||order.kind==='REFUND');
      const settlement=(await tx.settlements(state.row.id)).at(-1),target=await tx.refundRecipient(state.row.id);
      const decisions=await tx.obligationDecisions(state.row.id);
      const refundVnd=decisions.reduce((sum,entry)=>sum+Number(entry.refund_vnd),0);
      const refundReasons=[...new Set(decisions.filter(entry=>Number(entry.refund_vnd)>0).map(entry=>entry.cause))];
      const lockedRefund=(await tx.bookingDisputes(state.row.id)).filter(entry=>['OPEN','IN_REVIEW'].includes(entry.status))
        .reduce((sum,entry)=>sum+Number(json(entry.locked_funds)?.REFUND_DUE??0),0);
      const available=accounts.REFUND_DUE+accounts.REFUND_RESERVED+accounts.REFUND_SENT+lockedRefund;
      const projections=orders.map(order=>({...publicOrder(order,order.line_vnd),transferredAt:iso(order.transferred_at)}));
      const refundStatus={refundVnd,refundReasons,refundPaidVnd:accounts.REFUND_SENT,refundUnfundedVnd:Math.max(0,refundVnd-available),
        refundRecipient:target?{version:target.version,last4:target.last4,verifiedAt:iso(target.verified_at)}:null};
      if(state.customer&&!state.owner&&state.actor.role!=='ADMIN')return {currentUnallocatedVnd:accounts.UNALLOCATED,view:{...refundStatus,orders:projections}};
      return {currentUnallocatedVnd:accounts.UNALLOCATED,view:{...refundStatus,orders:projections,settlement:settlement?settlementOf(settlement):null,
        pendingVnd:accounts.PENDING_SERVICE,disputedVnd:accounts.DISPUTED,payoutDueVnd:accounts.HOUSEHOLD_DUE,
        payoutReservedVnd:accounts.PAYOUT_RESERVED,payoutSentVnd:accounts.PAYOUT_SENT,debtVnd:accounts.DEBT,
        refundDueVnd:accounts.REFUND_DUE,platformRefundUnfundedVnd:platformRefundBalance(decisions,await tx.debtMovements(book.id))}};
    },
    outboundSettle(auth,id,input,requestId){
      requireEnabled();
      return repository.transaction(async tx=>{
        const state=await bookingContext(tx,auth,id);
        permit(state.actor,'settle');
        const result=await settleBooking(tx,state,input,{source});
        if(!result.replayed){
          await audit(tx,state,production?'BOOKING_SETTLED':'MOCK_BOOKING_SETTLED',requestId,null,
            {settlementId:result.settlement.id,source},input.reason);
          tx.changeAdmin('bookings');
          tx.changeUser(state.row.customer_user_id,'bookings');
          tx.changeUser(state.household.owner_user_id,'bookings');
        }
        return result;
      });
    },
    outboundRecipientDetails(auth,id){
      requireEnabled();
      return repository.transaction(async tx=>{
        const state=await bookingContext(tx,auth,id);
        permit(state.actor,'verify');
        await bookingBook(tx,state.row);
        const saved=await tx.refundRecipient(id);
        if(!saved)throw new AppError('NOT_FOUND');
        return {version:saved.version,last4:saved.last4,verifiedAt:iso(saved.verified_at),
          recipient:cipher('refund',id).open(String(saved.account_sealed))};
      });
    },
    outboundRecipient(auth,id,input,verify,requestId){
      requireEnabled();
      return repository.transaction(async tx=>{
        const state=await bookingContext(tx,auth,id),{row,actor,at}=state;
        await bookingBook(tx,row);
        const previous=await tx.refundRecipient(id);
        if(verify){
          permit(actor,'verify');
          if(!previous||previous.version!==input.version||previous.last4!==input.last4)throw new AppError('STALE_VERSION');
          if(!previous.verified_at){
            await tx.verifyRefundRecipient(id,actor.id,at,input.reason);
            await audit(tx,state,production?'REFUND_RECIPIENT_VERIFIED':'MOCK_REFUND_RECIPIENT_VERIFIED',requestId,null,{version:previous.version,last4:previous.last4},input.reason);
          }
        }else{
          if(!state.customer)throw new AppError('FORBIDDEN');
          if(!(await tx.obligationDecisions(row.id)).some(decision=>Number(decision.refund_vnd)>0))throw new AppError('INVALID_STATE');
          if((await tx.outboundForBooking(id)).some(order=>order.kind==='REFUND'&&protectedStates.has(order.status)))throw new AppError('INVALID_STATE');
          const hash=hashAccount(input);
          if(previous?.account_hash!==hash){
            const version=(previous?.version??0)+1,last4=input.accountNumber.slice(-4);
            await tx.saveRefundRecipient([id,version,cipher('refund',id).seal(input),hash,last4,actor.id]);
            await audit(tx,state,production?'REFUND_RECIPIENT_SUBMITTED':'MOCK_REFUND_RECIPIENT_SUBMITTED',requestId,null,{version,last4});
          }
        }
        tx.changeUser(row.customer_user_id,'bookings');
        tx.changeAdmin('bookings');
        const saved=await tx.refundRecipient(id);
        return {version:saved.version,last4:saved.last4,verifiedAt:iso(saved.verified_at)};
      });
    },
    outboundCreate:(auth,input)=>createOutbound(auth,input),
    async outboundAdmin(auth,{orderId,action,body={}}){
      requireEnabled();
      let bankTransfer=null;
      if(production&&action==='record'){
        await repository.transaction(async tx=>{
          const actor=await readCurrentActor(tx,auth,['ADMIN']);
          permit(actor,abilities.record);
        });
        if(!body.transactionId||body.confirmedRecipient!==true)throw new AppError('INVALID_REQUEST');
        bankTransfer=await provider.verifyOutbound(body.transactionId);
      }
      return repository.transaction(async tx=>{
        const lines=await tx.outboundLines(orderId);
        if(!lines.length)throw new AppError('NOT_FOUND');
        const state=await batchScope(tx,auth,lines.map(line=>String(line.booking_id)),abilities[action]??'read');
        const order=await tx.outboundOrder(orderId),{actor,at}=state;
        if(!order||order.source!==source)throw new AppError('NOT_FOUND');
        if(!action)return {order:await detail(tx,order,{actor})};
        const status=order.status;
        const finish=async(next,reason)=>{await tx.setOutboundStatus(orderId,next);await log(tx,state,order,next,reason);};
        if(action==='start'){
          if(status!=='READY')throw new AppError('INVALID_STATE');
          await executionAllowed(tx,state,order,lines);
          await tx.claimOutbound(orderId,actor.id,at);
          await log(tx,state,order,'EXECUTING');
        }
        if(action==='cancel'){
          if(!['READY','BLOCKED'].includes(status)||order.claimed_at)throw new AppError('INVALID_STATE');
          await releaseOrderFunding(tx,order,lines,actor.id);
          await finish('CANCELLED',body.reason);
        }
        if(action==='unknown'){
          if(!['EXECUTING','RECONCILING','UNKNOWN','MISMATCH'].includes(status))throw new AppError('INVALID_STATE');
          if(status!=='UNKNOWN')await finish('UNKNOWN',body.reason);
        }
        if(production&&['record','reconcile'].includes(action)){
          const saved=await tx.verifiedOutbound(orderId);
          if(saved&&(action==='record'||status==='COMPLETED')){
            if(bankTransfer&&saved.provider_tx_id!==bankTransfer.transactionId)throw new AppError('IDEMPOTENCY_CONFLICT');
            return {order:await detail(tx,order,{actor})};
          }
          if(action==='record'){
            if(!['EXECUTING','UNKNOWN'].includes(status)||String(order.claimed_by)!==actor.id)throw new AppError('INVALID_STATE');
            await executionAllowed(tx,state,order,lines);
            const marker=new RegExp('\\b'+order.code+'\\b','i');
            if(!bankTransfer||bankTransfer.amountVnd!==Number(order.amount_vnd)||!marker.test(bankTransfer.content)||
              +bankTransfer.at<+order.claimed_at-1000||+bankTransfer.at>+at+60000)throw new AppError('FINANCIAL_CONFLICT');
            if(await tx.verifiedOutboundTransaction(bankTransfer.accountId,bankTransfer.transactionId))throw new AppError('IDEMPOTENCY_CONFLICT');
            try{await tx.addVerifiedOutbound({order_id:orderId,provider_tx_id:bankTransfer.transactionId,account_id:bankTransfer.accountId,
              bank_reference:bankTransfer.reference,amount_vnd:bankTransfer.amountVnd,provider_at:bankTransfer.at,content:bankTransfer.content,
              evidence_hash:bankTransfer.evidenceHash,recipient_hash:order.recipient_hash,recipient_confirmed_by:actor.id});}
            catch(error){if(error.code==='ER_DUP_ENTRY')throw new AppError('IDEMPOTENCY_CONFLICT');throw error;}
            await finish('RECONCILING','Đã xác thực giao dịch tiền ra qua SePay. Admin xác nhận đúng người nhận.');
          }else{
            if(!protectedStates.has(status))throw new AppError('INVALID_STATE');
            if(!saved){if(status!=='UNKNOWN')await finish('UNKNOWN','Chưa có giao dịch tiền ra đã được xác minh.');}
            else{
              await executionAllowed(tx,state,order,lines);
              if(Number(saved.amount_vnd)!==Number(order.amount_vnd)||saved.recipient_hash!==order.recipient_hash)throw new AppError('FINANCIAL_CONFLICT');
              for(const line of lines)await spendObligation(tx,line.book_id,line.reservation_id,actor.id);
              await finish('COMPLETED','Đã đối soát SePay và xác nhận tài khoản nhận tiền.');
            }
          }
          return {order:await detail(tx,await tx.outboundOrder(orderId),{actor})};
        }
        if(action==='record'){
          if(String(order.claimed_by)!==actor.id)throw new AppError('FORBIDDEN');
          const amount=Number(order.amount_vnd);
          const observed=body.outcome==='FAIL'?0:body.outcome==='SHORT'?amount-1:body.outcome==='EXCESS'?amount+1:amount;
          if((body.outcome==='SHORT'&&observed===0)||observed>999999999999999)throw new AppError('INVALID_REQUEST');
          const proof={order_id:orderId,reference_code:body.reference.toUpperCase(),outcome:body.outcome==='FAIL'?'FAILED':'TRANSFERRED',amount_vnd:observed,
            recipient_hash:body.outcome==='WRONG_RECIPIENT'?`!${order.recipient_hash.slice(1)}`:order.recipient_hash,recorded_by:actor.id};
          const saved=await tx.mockOutbound(orderId);
          if(saved){
            if(saved.reference_code!==proof.reference_code||saved.outcome!==proof.outcome||Number(saved.amount_vnd)!==observed||saved.recipient_hash!==proof.recipient_hash)throw new AppError('IDEMPOTENCY_CONFLICT');
            return {order:await detail(tx,order,{actor})};
          }
          if(status!=='EXECUTING'||+at>=+order.claimed_at+executionWindow)throw new AppError('INVALID_STATE');
          await executionAllowed(tx,state,order,lines);
          if(await tx.mockOutboundByReference(proof.reference_code))throw new AppError('IDEMPOTENCY_CONFLICT');
          try{await tx.addMockOutbound(proof);}catch(error){if(error.code==='ER_DUP_ENTRY')throw new AppError('IDEMPOTENCY_CONFLICT');throw error;}
          await finish('RECONCILING');
        }
        if(action==='verify'){
          if(!['UNKNOWN','MISMATCH','BLOCKED'].includes(status))throw new AppError('INVALID_STATE');
          if(body.finding==='NOTE'){
            await log(tx,state,order,'VERIFICATION_NOTE',body.reason);
          }else{
            // In the isolated provider, the registry below is the only way a
            // transfer can occur. The locked UNKNOWN order cannot execute again.
            if(production||status!=='UNKNOWN'||await tx.mockOutbound(orderId))throw new AppError('INVALID_STATE');
            await tx.addMockOutbound({order_id:orderId,reference_code:`VOID-${order.code}`,outcome:'FAILED',
              amount_vnd:0,recipient_hash:order.recipient_hash,recorded_by:actor.id});
            await releaseOrderFunding(tx,order,lines,actor.id);
            await finish('FAILED',body.reason);
          }
        }
        if(action==='reconcile'){
          if(['COMPLETED','FAILED'].includes(status))return {order:await detail(tx,order,{actor})};
          if(!protectedStates.has(status))throw new AppError('INVALID_STATE');
          const observed=await tx.mockOutbound(orderId);
          if(!observed){
            if(status!=='UNKNOWN')await finish('UNKNOWN','Chưa tìm thấy giao dịch mô phỏng trùng lệnh');
          }else if(observed.outcome==='FAILED'){
            await releaseOrderFunding(tx,order,lines,actor.id);
            await finish('FAILED','Mô phỏng xác nhận chưa chuyển tiền');
          }else if(Number(observed.amount_vnd)!==Number(order.amount_vnd)||observed.recipient_hash!==order.recipient_hash){
            if(status!=='MISMATCH')await finish('MISMATCH','Giao dịch mô phỏng lệch số tiền hoặc tài khoản');
          }else{
            for(const line of lines)await spendObligation(tx,line.book_id,line.reservation_id,actor.id);
            await finish('COMPLETED');
          }
        }
        return {order:await detail(tx,await tx.outboundOrder(orderId),{actor,showAccount:action==='start'})};
      });
    },
    outboundQueue(auth,query,settlements=false){
      requireEnabled();
      return repository.transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,['ADMIN']);
        permit(actor,'read');
        const before=query.before??beforeAll;
        if(query.from && query.to && query.from>query.to)throw new AppError('INVALID_REQUEST');
        const rows=settlements?await tx.settlementQueue(before,source):await tx.outboundQueue({...query,before,source});
        return {source,items:rows.slice(0,50).map(row=>settlements?
          {id:String(row.id),householdId:String(row.household_id),status:row.status,totalVnd:Number(row.total_vnd),
            canBatch:Boolean(row.can_batch)&&options.permit(actor.id,'settle')}:
          {...publicOrder(row),householdId:String(row.household_id),householdName:row.household_name,recipientLast4:row.recipient_last4,
            claimedBy:row.claimed_by?String(row.claimed_by):null,basis:row.basis}),
          nextBefore:rows.length>50?String(rows[49].id):null};
      });
    },
    outboundBalances(auth,query,kind){
      requireEnabled();
      return repository.transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,['ADMIN']);
        permit(actor,'read');
        const account=kind==='payout'?'HOUSEHOLD_DUE':kind==='debt'?'DEBT':'REFUND_DUE';
        const rows=await tx.outboundBalances({...query,source,before:query.before??beforeAll,account});
        return {source,items:rows.slice(0,50).map(row=>({id:String(row.id),householdId:String(row.household_id),status:row.status,
          amountVnd:Number(row.amount_vnd),basis:row.basis,reviewedBy:row.reviewed_by?String(row.reviewed_by):null,
          ...(kind==='refund'?{recipientStatus:!row.recipient_id?'MISSING':row.recipient_verified?'VERIFIED':'PENDING'}:{}),
          dueAt:iso(row.due_at)})),nextBefore:rows.length>50?String(rows[49].id):null};
      });
    },
    payoutOverview(auth,{period}={}){
      requireEnabled();
      return repository.transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,['ADMIN']);
        permit(actor,'read');
        const {now_at}=await tx.databaseNow();
        const schedule=scheduledCutoffs(await tx.payoutReviewSchedule(source),now_at);
        const rows=period==='LATEST'&&!schedule.latestAt?[]:
          await tx.payoutWorklist(source,period==='LATEST'?new Date(schedule.latestAt):null);
        const groups=new Map();
        for(const row of rows){
          const householdId=String(row.household_id);
          if(!groups.has(householdId))groups.set(householdId,{
            householdId,name:row.household_name??`Hộ #${householdId}`,bank:row.payout_bank,last4:row.payout_last4,
            recipientVersion:row.payout_version,eligible:[],blocked:[],
          });
          const group=groups.get(householdId);
          const reason=Boolean(row.disputed)?'DISPUTED':!row.payout_verified_at?'UNVERIFIED_ACCOUNT':null;
          group[reason?'blocked':'eligible'].push({id:String(row.id),bookingCode:row.booking_code,
            settlementId:String(row.settlement_id),compensationVnd:Number(row.compensation_vnd),offsetVnd:Number(row.offset_vnd),
            amountVnd:Number(row.amount_vnd),serviceVnd:Number(row.service_vnd),feeVnd:Number(row.fee_vnd),reason});
        }
        return {source,canCreate:options.permit(actor.id,'create'),canConfigure:options.permit(actor.id,'adjust'),
          schedule,groups:[...groups.values()]};
      });
    },
    outboundHousehold(auth,query={pageSize:25}){
      requireEnabled();
      return repository.transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,['HOUSEHOLD']);
        const found=await tx.ownedHousehold(actor.id);
        if(!found)throw new AppError('NOT_FOUND');
        const home=await tx.household(found.id,true);
        if(!home||String(home.owner_user_id)!==actor.id)throw new AppError('NOT_FOUND');
        const totals=new Map();
        let pendingSettlement=0n;
        for(const row of await tx.outboundHouseholdMoney(home.id,source)){
          const amount=BigInt(row.amount_vnd);
          totals.set(row.from_account,(totals.get(row.from_account)??0n)-amount);
          totals.set(row.to_account,(totals.get(row.to_account)??0n)+amount);
          if(terminalSettlementStates.includes(row.status)){
            if(row.from_account==='PENDING_SERVICE')pendingSettlement-=amount;
            if(row.to_account==='PENDING_SERVICE')pendingSettlement+=amount;
          }
        }
        const get=account=>String(totals.get(account)??0n);
        const {now_at:at}=await tx.databaseNow();
        const from=query.from?new Date(`${query.from}T00:00:00+07:00`):null;
        const to=query.to?new Date(+new Date(`${query.to}T00:00:00+07:00`)+86400000):null;
        const rows=await tx.outboundHouseholdOrders(home.id,{before:query.before??beforeAll,from,to,status:query.status,limit:query.pageSize+1,source});
        const orders=[];
        for(const row of rows.slice(0,query.pageSize)){
          orders.push({...publicOrder(row),lines:(await tx.outboundHouseholdLines(row.id)).map(line=>({
            bookingId:String(line.booking_id),amountVnd:Number(line.amount_vnd),grossVnd:Number(line.service_vnd)+Number(line.compensation_vnd),
            feeVnd:Number(line.fee_vnd),adjustmentVnd:Number(line.adjustment_vnd),offsetVnd:Number(line.offset_vnd),
            receivedVnd:row.status==='COMPLETED'?Number(line.amount_vnd):0,
          }))});
        }
        const payout=await tx.cooperationProfile(home.id);
        const nextPayoutReviewAt=payout?.payout_verified_at&&BigInt(get('HOUSEHOLD_DUE'))>0n
          ?scheduledCutoffs(await tx.payoutReviewSchedule(source),at).nextAt:null;
        return {source,asOf:iso(at),from:query.from??null,to:query.to??null,nextBefore:rows.length>query.pageSize?orders.at(-1).id:null,
          nextPayoutReviewAt,payoutAccount:payout?.payout_cipher?{bank:payout.payout_bank,last4:payout.payout_last4,verified:Boolean(payout.payout_verified_at)}:null,
          pendingServiceVnd:String(BigInt(get('PENDING_SERVICE'))-pendingSettlement),pendingSettlementVnd:String(pendingSettlement),
          payoutDueVnd:get('HOUSEHOLD_DUE'),payoutReservedVnd:get('PAYOUT_RESERVED'),payoutSentVnd:get('PAYOUT_SENT'),
          disputedVnd:get('DISPUTED'),feeVnd:get('PLATFORM_FEE'),debtVnd:get('DEBT'),orders};
      });
    },
  };
}
