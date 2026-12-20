import { Router } from 'express';
import { z } from 'zod';
import { createAuthQueries } from '../auth/repository.js';
import { lockCurrentActor, readCurrentActor } from '../auth/transaction.js';
import { authenticate, requireRoles } from '../auth/middleware.js';
import { AppError } from '../shared/errors.js';
import { sendSuccess } from '../shared/http.js';
import { databaseIdSchema as id, paginationSchema, validate } from '../shared/validation.js';
import { markChange, userAudience } from '../shared/realtime.js';
import { createCalendarQueries } from '../calendar/repository.js';
import { iso, peakQuantity } from '../calendar/models.js';

const instant = z.iso.datetime({ offset: true });
const dateRange = {from:instant,to:instant};
const validRange = input => Date.parse(input.from) < Date.parse(input.to) &&
  Date.parse(input.to) - Date.parse(input.from) <= 93 * 86400000;
const agendaQuery = z.strictObject({...dateRange,roomId:id.optional(),serviceId:id.optional(),resourceId:id.optional()})
  .refine(validRange).refine(input=>[input.roomId,input.serviceId,input.resourceId].filter(Boolean).length <= 1);
const localMidnight = date => (Date.parse(date) + 7 * 3600000) % 86400000 === 0;
const reportQuery = z.strictObject({...dateRange,mode:z.enum(['DIRECT','PLATFORM','COMBINED']).optional()}).refine(validRange)
  .refine(input=>localMidnight(input.from)&&localMidnight(input.to));
const expensesQuery = paginationSchema.extend({from:z.iso.date(),to:z.iso.date()})
  .refine(input=>input.from<=input.to && Date.parse(input.to)-Date.parse(input.from)<93*86400000);
const expenseInput = z.strictObject({
  key:z.string().regex(/^[a-f0-9]{32}$/),
  description:z.string().trim().min(1).max(200),
  amountVnd:z.number().int().min(1).max(999999999999999),
  occurredOn:z.iso.date(),
});
const badgeInput = z.strictObject({chatBadge:z.boolean(),notificationBadge:z.boolean()});
const root = '/households/me/workspace';
const roles = ['HOUSEHOLD'];
const dateString = value => value instanceof Date ? iso(value).slice(0,10) : String(value).slice(0,10);
const localDay = value => new Date(Date.parse(value)+7*3600000).toISOString().slice(0,10);
const asId = value => value == null ? null : String(value);
const number = value => Number(value ?? 0);
const expenseOf = row => ({
  id:String(row.id), description:row.description, amountVnd:number(row.amount_vnd),
  occurredOn:dateString(row.occurred_on), voidedAt:iso(row.voided_at),
});

function queries(connection) {
  const execute=(sql,values=[])=>connection.execute({sql,timeout:10000},values);
  const rows=async(sql,values)=>(await execute(sql,values))[0];
  return {...createAuthQueries(connection),execute,rows,
    first:async(sql,values)=>(await rows(sql,values))[0]??null,
    calendar:createCalendarQueries(connection),
    changed:(actor,...topics)=>markChange(connection,userAudience(actor.id),...topics),
  };
}

async function allCalendar(load, householdId, filters) {
  const items = [];
  for (let page = 1; page <= 5; page++) {
    const result = await load(householdId,{...filters,page,pageSize:100});
    items.push(...result.rows);
    if (items.length >= result.total) return {items,truncated:false};
  }
  return {items,truncated:true};
}

async function agenda(tx,householdId,input) {
  const {from,to,roomId,serviceId,resourceId} = input;
  const window = {startsAt:from,endsAt:to};
  const through = new Date(to), start = new Date(from);
  const filters = ['i.household_id=?','i.starts_at<?','i.ends_at>=?',"b.status IN ('CONFIRMED','COMPLETED','INTERRUPTED','NO_SHOW','PENDING')",
    "(b.status<>'PENDING' OR b.hold_expires_at>UTC_TIMESTAMP(6))"];
  const values = [householdId,through,start];
  if (roomId) { filters.push('i.room_id=?'); values.push(roomId); }
  if (serviceId) { filters.push('i.service_id=?'); values.push(serviceId); }
  if (resourceId) {
    filters.push('EXISTS (SELECT 1 FROM item_resource_usages u JOIN slot_resource_assignments a ON a.id=u.assignment_id AND a.household_id=u.household_id WHERE u.item_id=i.id AND u.household_id=i.household_id AND a.resource_id=?)');
    values.push(resourceId);
  }
  const bookings = await tx.rows("SELECT i.id,i.starts_at,i.ends_at,i.kind,i.participant_count,i.outcome, JSON_UNQUOTE(JSON_EXTRACT(i.snapshot,'$.title')) title,b.id booking_id,b.contact_name,b.status FROM booking_items i JOIN bookings b ON b.current_reservation_set_id=i.reservation_set_id AND b.household_id=i.household_id WHERE "+
    filters.join(' AND ')+' ORDER BY i.starts_at,i.id LIMIT 501',values);
  const events=[];
  const inRange = value => +value >= +start && +value < +through;
  const add = (kind,row,at,end) => events.push({
    kind,id:String(row.id),bookingId:String(row.booking_id),title:row.title,
    status:row.status,outcome:row.outcome,contact:row.contact_name,participants:row.participant_count,
    startsAt:iso(at),endsAt:iso(end),
  });
  for (const item of bookings.slice(0,500)) {
    if (item.kind === 'ROOM') {
      if (inRange(item.starts_at)) add('CHECK_IN',item,item.starts_at,null);
      if (inRange(item.ends_at)) add('CHECK_OUT',item,item.ends_at,null);
      if (+item.starts_at<+start && +item.ends_at>+start && item.status==='CONFIRMED') add('STAY',item,item.starts_at,item.ends_at);
    } else add('ACTIVITY',item,item.starts_at,item.ends_at);
  }
  const slotPage = roomId ? {items:[],truncated:false} : await allCalendar(
    tx.calendar.listSlots.bind(tx.calendar),householdId,{from,to,serviceId},
  );
  const slotIds=slotPage.items.map(slot=>String(slot.id));
  const placeholders=slotIds.map(()=>'?').join(',');
  const assignmentRows = slotIds.length ? await tx.rows(
    'SELECT a.slot_id,a.resource_id,a.quantity,a.preparation_minutes,a.cleanup_minutes,r.name,r.total_quantity FROM slot_resource_assignments a JOIN resources r ON r.id=a.resource_id AND r.household_id=a.household_id WHERE a.household_id=? AND a.released_at IS NULL AND a.slot_id IN ('+placeholders+')',
    [householdId,...slotIds]) : [];
  const allocations = new Map(), resources = new Map();
  for (const a of assignmentRows) {
    const slotId=String(a.slot_id), resourceId=String(a.resource_id);
    if (!allocations.has(slotId)) allocations.set(slotId,[]);
    allocations.get(slotId).push({id:resourceId,name:a.name,quantity:a.quantity});
    resources.set(resourceId,a);
  }
  const occupancy = slotIds.length ? await tx.calendar.slotOccupancy(slotIds,householdId) : [];
  const bookedBySlot = new Map(occupancy.map(row=>[String(row.slot_id),row]));
  const warnings=[];
  for (const slot of slotPage.items) {
    const id=String(slot.id), matching=allocations.get(id)??[];
    if (resourceId && !matching.some(a=>a.id===resourceId)) continue;
    const used=bookedBySlot.get(id), count=number(used?.people);
    const remaining=Number(used?.exclusive) ? 0 : Math.max(0,slot.person_capacity-count);
    if (slot.sales_status==='OPEN' && +slot.ends_at>Date.now() && (remaining===0 || slot.readiness_status!=='CONFIRMED')) {
      warnings.push({kind:'SLOT',id,title:slot.service_name,
        message:remaining===0?'Đã hết sức chứa của khung giờ.':'Cần kiểm tra lại tình trạng sẵn sàng.'});
    }
    events.push({kind:'SLOT',id,title:slot.service_name,place:slot.place_name,status:slot.sales_status,
      startsAt:iso(slot.starts_at),endsAt:iso(slot.ends_at),capacity:slot.person_capacity,remaining,allocated:matching});
  }
  const blockPage = serviceId ? {items:[],truncated:false} : await allCalendar(
    tx.calendar.listBlocks.bind(tx.calendar),householdId,{from,to,roomId,resourceId},
  );
  for (const block of blockPage.items) {
    if (block.resource_id && !resources.has(String(block.resource_id))) {
      resources.set(String(block.resource_id),{name:block.target_name,total_quantity:block.resource_total});
    }
    events.push({kind:'BLOCK',id:String(block.id),title:block.target_name,place:block.place_name,
      startsAt:iso(block.starts_at),endsAt:iso(block.ends_at),reason:block.reason,quantity:block.quantity,
      roomId:asId(block.room_id),resourceId:asId(block.resource_id)});
  }
  if (resourceId && !resources.has(resourceId)) {
    const resource=await tx.first('SELECT id,name,total_quantity FROM resources WHERE id=? AND household_id=?',[resourceId,householdId]);
    if (resource) resources.set(resourceId,resource);
  }
  const resourceUsage=[];
  const usageIds=resourceId?[resourceId]:[...resources.keys()];
  if (usageIds.length) {
    const intervals=await tx.calendar.resourceUsageWindow(householdId,usageIds,window);
    for (const id of usageIds) {
      const r=resources.get(id);
      if (!r) continue;
      const used=peakQuantity(intervals.filter(interval=>interval.resourceId===id),window);
      resourceUsage.push({id,name:r.name,used,total:r.total_quantity});
      if (used>=r.total_quantity) warnings.push({kind:'RESOURCE',id,title:r.name,
        message:used>r.total_quantity?'Mức sử dụng vượt số lượng hiện có.':'Có thời điểm đã dùng hết số lượng hiện có.'});
    }
  }
  events.sort((a,b)=>a.startsAt.localeCompare(b.startsAt)||a.kind.localeCompare(b.kind));
  return {events,warnings,resourceUsage,truncated:bookings.length>500||slotPage.truncated||blockPage.truncated};
}

async function report(tx,householdId,{from,to,mode}) {
  const start=new Date(from),end=new Date(to);
  const direct=mode?`AND COALESCE(JSON_CONTAINS_PATH(b.terms_snapshot,'one','$.contract.providerPaymentPolicy','$.contract.demoPaymentPolicy'),0)=0`:'';
  const moneySource=`FROM financial_entries f JOIN bookings b ON b.id=f.booking_id WHERE f.household_id=? ${direct}`;
  const booking=await tx.first(`SELECT COUNT(*) booking_count,COALESCE(SUM(total_vnd),0) booked_value FROM bookings b WHERE household_id=? AND created_at>=? AND created_at<? ${direct}`,[householdId,start,end]);
  const served=await tx.first(`SELECT COUNT(*) served_count,COALESCE(SUM(total_vnd),0) served_value FROM bookings b WHERE household_id=? AND status='COMPLETED' AND closed_at>=? AND closed_at<? ${direct}`,[householdId,start,end]);
  const cash=await tx.first(`SELECT COALESCE(SUM(CASE WHEN entry_type='RECEIPT' THEN signed_amount END),0) received,COALESCE(SUM(CASE WHEN entry_type='RECEIPT' AND receipt_purpose='DEPOSIT' THEN signed_amount END),0) deposits,COALESCE(SUM(CASE WHEN entry_type='REFUND' THEN signed_amount END),0) refunds FROM (SELECT f.entry_type,f.receipt_purpose,f.amount_vnd*IF(f.reverses_entry_id IS NULL,1,-1) signed_amount ${moneySource} AND f.occurred_at>=? AND f.occurred_at<?) f`,[householdId,start,end]);
  const due=await tx.first(`SELECT SUM(GREATEST(0,agreed-refunded)) due FROM (SELECT SUM(IF(f.entry_type IN ('REFUND_AGREEMENT','REFUND_ADJUSTMENT'),f.amount_vnd*IF(f.reverses_entry_id IS NULL,1,-1),0)) agreed,SUM(IF(f.entry_type='REFUND',f.amount_vnd*IF(f.reverses_entry_id IS NULL,1,-1),0)) refunded ${moneySource} GROUP BY f.booking_id) f`,[householdId]);
  const expense=await tx.first('SELECT SUM(amount_vnd) total FROM household_expenses WHERE household_id=? AND occurred_on>=? AND occurred_on<? AND voided_at IS NULL',[householdId,localDay(from),localDay(to)]);
  const receivedVnd=number(cash.received),refundedVnd=number(cash.refunds),expensesVnd=number(expense.total);
  const ledger={
    bookingCount:number(booking.booking_count),bookingValueVnd:number(booking.booked_value),
    completedCount:number(served.served_count),completedValueVnd:number(served.served_value),
    receivedVnd,refundedVnd,depositsVnd:number(cash.deposits),refundDueVnd:number(due.due),
    expensesVnd,netCashVnd:receivedVnd-refundedVnd-expensesVnd,
  };
  if(!mode)return ledger;
  const {as_of:asOf}=await tx.first('SELECT UTC_TIMESTAMP(6) as_of');
  if(mode==='DIRECT')return {...ledger,mode,from,to,asOf:iso(asOf)};
  const recognized=await tx.first(`SELECT SUM(x.service_delta) service,SUM(x.fee_delta) fee,SUM(x.compensation_delta) compensation FROM (
    SELECT s.created_at,
      s.service_vnd-COALESCE(LAG(s.service_vnd) OVER w,0) service_delta,
      s.fee_vnd-COALESCE(LAG(s.fee_vnd) OVER w,0) fee_delta,
      s.compensation_vnd-COALESCE(LAG(s.compensation_vnd) OVER w,0) compensation_delta
    FROM finance_settlements s JOIN finance_books k ON k.id=s.book_id
    JOIN bookings b ON b.id=s.booking_id
    WHERE b.household_id=? AND k.source='DEMO' AND s.created_at<?
    WINDOW w AS (PARTITION BY s.booking_id ORDER BY s.version)
  ) x WHERE x.created_at>=?`,[householdId,end,start]);
  const money=await tx.first(`SELECT
    SUM(IF(j.to_account='PAYOUT_SENT' AND j.created_at>=? AND j.created_at<?,j.amount_vnd,0)) paid,
    SUM(IF(j.to_account='HOUSEHOLD_DUE',j.amount_vnd,IF(j.from_account='HOUSEHOLD_DUE',-j.amount_vnd,0))) payable,
    SUM(IF(j.to_account='DEBT',j.amount_vnd,IF(j.from_account='DEBT',-j.amount_vnd,0))) debt,
    SUM(IF(j.from_account='HOUSEHOLD_DUE' AND j.to_account='TREASURY_OUT' AND j.source_reference LIKE 'DEBTOFFSET:%'
      AND j.created_at>=? AND j.created_at<?,j.amount_vnd,0)) offsets
    FROM finance_journal j JOIN finance_books k ON k.id=j.book_id JOIN bookings b ON b.id=k.booking_id
    WHERE k.source='DEMO' AND b.household_id=? AND j.created_at<=?`,[start,end,start,end,householdId,asOf]);
  const fees=await tx.first(`SELECT (SELECT SUM(m.amount_vnd) FROM cooperation_fee_months m JOIN payment_claims c ON c.id=m.claim_id
      WHERE m.household_id=? AND c.source='DEMO' AND m.recognized_at>=? AND m.recognized_at<?) recognized,
    (SELECT SUM(r.applied_vnd) FROM payment_receipts r JOIN payment_intents i ON i.id=r.intent_id
      JOIN payment_claims c ON c.id=i.claim_id WHERE c.household_id=? AND c.source='DEMO' AND c.purpose='HOUSEHOLD_FEE'
      AND r.provider_at>=? AND r.provider_at<?) cash,
    (SELECT SUM(m.amount_vnd) FROM finance_debt_movements m JOIN finance_books k ON k.id=m.book_id
      JOIN bookings b ON b.id=k.booking_id WHERE b.household_id=? AND k.source='DEMO' AND m.kind='REPAYMENT'
      AND m.created_at>=? AND m.created_at<?) debtCash`,[householdId,start,end,householdId,start,end,householdId,start,end]);
  const platform={source:'DEMO',serviceRevenueVnd:number(recognized.service),feeVnd:number(recognized.fee),
    compensationVnd:number(recognized.compensation),periodicExpenseVnd:number(fees.recognized),periodicPaidVnd:number(fees.cash),
    payoutReceivedVnd:number(money.paid),payoutDueVnd:number(money.payable),debtVnd:number(money.debt),
    offsetVnd:number(money.offsets),debtPaidVnd:number(fees.debtCash)};
  platform.netCashVnd=platform.payoutReceivedVnd-platform.periodicPaidVnd-platform.debtPaidVnd;
  return {mode,from,to,asOf:iso(asOf),platform,...(mode==='COMBINED'?{direct:ledger,
    netCashVnd:ledger.netCashVnd+platform.netCashVnd}:{})};
}

export function createHouseholdWorkspaceRouter(database,authService) {
  const router=Router();
  router.use(root,authenticate(authService),requireRoles(...roles));
  const handler = (work,{write=false,status=200}={}) => async (_req,res)=>{
    const result=await database.transaction(async connection=>{
      const tx=queries(connection);
      const actor=write?(await lockCurrentActor(tx,res.locals.auth,roles)).actor:await readCurrentActor(tx,res.locals.auth,roles);
      const household=await tx.first('SELECT id FROM households WHERE owner_user_id=?'+(write?' FOR UPDATE':''),[actor.id]);
      if (!household) throw new AppError('FORBIDDEN');
      return work(tx,actor,household.id,res.locals.validated??{});
    });
    sendSuccess(res,result,{status});
  };
  router.get(root+'/agenda',validate({query:agendaQuery}),handler((tx,_actor,household,{query})=>agenda(tx,household,query)));
  router.get(root+'/report',validate({query:reportQuery}),handler((tx,_actor,household,{query})=>report(tx,household,query)));
  router.get(root+'/expenses',validate({query:expensesQuery}),handler(async(tx,_actor,household,{query})=>{
    const values=[household,query.from,query.to];
    const where=' FROM household_expenses WHERE household_id=? AND occurred_on>=? AND occurred_on<=?';
    const count=await tx.first('SELECT COUNT(*) total'+where,values);
    const rows=await tx.rows('SELECT *'+where+' ORDER BY occurred_on DESC,id DESC LIMIT '+query.pageSize+' OFFSET '+(query.page-1)*query.pageSize,values);
    return {items:rows.map(expenseOf),total:number(count.total),page:query.page,pageSize:query.pageSize};
  }));
  router.post(root+'/expenses',validate({body:expenseInput}),handler(async(tx,actor,household,{body})=>{
    const previous=await tx.first('SELECT * FROM household_expenses WHERE household_id=? AND client_key=?',[household,body.key]);
    if (previous) {
      const record=expenseOf(previous);
      if (record.description!==body.description||record.amountVnd!==body.amountVnd||record.occurredOn!==body.occurredOn) throw new AppError('IDEMPOTENCY_CONFLICT');
      return {expense:record};
    }
    await tx.execute('INSERT INTO household_expenses (household_id,recorded_by,client_key,amount_vnd,description,occurred_on) VALUES (?,?,?,?,?,?)',
      [household,actor.id,body.key,body.amountVnd,body.description,body.occurredOn]);
    tx.changed(actor,'householdWorkspace');
    return {expense:expenseOf(await tx.first('SELECT * FROM household_expenses WHERE id=LAST_INSERT_ID()'))};
  },{write:true,status:201}));
  router.post(root+'/expenses/:expenseId/void',validate({params:z.strictObject({expenseId:id})}),handler(async(tx,actor,household,{params})=>{
    const where=' WHERE id=? AND household_id=?',values=[params.expenseId,household];
    if (!await tx.first('SELECT id FROM household_expenses'+where,values)) throw new AppError('NOT_FOUND');
    await tx.execute('UPDATE household_expenses SET voided_at=COALESCE(voided_at,UTC_TIMESTAMP(6))'+where,values);
    tx.changed(actor,'householdWorkspace');
    return {expense:expenseOf(await tx.first('SELECT * FROM household_expenses'+where,values))};
  },{write:true}));
  router.get(root+'/preferences',handler(async(tx,actor)=>{
    const row=await tx.first('SELECT chat_badge,notification_badge FROM user_notification_preferences WHERE user_id=?',[actor.id]);
    return {chatBadge:row ? Boolean(row.chat_badge) : true,notificationBadge:row ? Boolean(row.notification_badge) : true};
  }));
  router.put(root+'/preferences',validate({body:badgeInput}),handler(async(tx,actor,_household,{body})=>{
    const chat=Number(body.chatBadge),notification=Number(body.notificationBadge);
    await tx.execute('INSERT INTO user_notification_preferences (user_id,chat_badge,notification_badge) VALUES (?,?,?) ON DUPLICATE KEY UPDATE chat_badge=?,notification_badge=?',
      [actor.id,chat,notification,chat,notification]);
    tx.changed(actor,'householdPreferences');
    return body;
  },{write:true}));
  return router;
}
