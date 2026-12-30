import { Router } from 'express';
import { recordedViaZalo } from '../bookings/models.js';
import { z } from 'zod';
import { createAuthQueries } from '../auth/repository.js';
import { lockCurrentActor, readCurrentActor } from '../auth/transaction.js';
import { authenticate, requireRoles } from '../auth/middleware.js';
import { AppError } from '../shared/errors.js';
import { sendSuccess } from '../shared/http.js';
import { databaseIdSchema as id, paginationSchema, validate } from '../shared/validation.js';
import { markChange, userAudience } from '../shared/realtime.js';
import { slotBookability } from '../calendar/service.js';
import { createCalendarQueries } from '../calendar/repository.js';
import { iso, peakQuantity } from '../calendar/models.js';

const instant = z.iso.datetime({ offset: true });
const dateRange = {from:instant,to:instant};
const validRange = input => Date.parse(input.from) < Date.parse(input.to) &&
  Date.parse(input.to) - Date.parse(input.from) <= 93 * 86400000;
const agendaQuery = z.strictObject({...dateRange,roomId:id.optional(),serviceId:id.optional(),resourceId:id.optional(),
  includeBookability:z.enum(['true','false']).optional()})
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
  const bookings = await tx.rows(`SELECT i.id,i.starts_at,i.ends_at,i.kind,i.participant_count,i.outcome,
      JSON_UNQUOTE(JSON_EXTRACT(i.snapshot,'$.title')) title,
      COALESCE(JSON_UNQUOTE(JSON_EXTRACT(i.snapshot,'$.slotVisibility')),s.visibility) slot_visibility,
      b.id booking_id,b.contact_name,b.status,b.source,b.offline_channel,
      JSON_UNQUOTE(JSON_EXTRACT(b.terms_snapshot,'$.contract.customerRequest')) customer_note
    FROM booking_items i JOIN bookings b ON b.current_reservation_set_id=i.reservation_set_id AND b.household_id=i.household_id
    LEFT JOIN service_slots s ON s.id=i.slot_id AND s.household_id=i.household_id WHERE `+
    filters.join(' AND ')+' ORDER BY i.starts_at,i.id LIMIT 501',values);
  // Return pending proposal holds separately, never as confirmed arrivals.
  const holds=roomId||resourceId?await tx.rows(`SELECT DISTINCT p.id,i.starts_at,i.ends_at,rs.expires_at,
      JSON_UNQUOTE(JSON_EXTRACT(i.snapshot,'$.title')) title
    FROM booking_items i JOIN reservation_sets rs ON rs.id=i.reservation_set_id AND rs.household_id=i.household_id
    JOIN booking_proposals p ON p.id=rs.proposal_id AND p.household_id=rs.household_id
    WHERE i.household_id=? AND i.starts_at<? AND i.ends_at>? AND i.released_at IS NULL
      AND rs.status='HELD' AND rs.expires_at>UTC_TIMESTAMP(6) AND rs.released_at IS NULL AND p.status='SENT'
      AND ${roomId?'i.room_id=?':filters.at(-1)} ORDER BY i.starts_at,p.id LIMIT 501`,values):[];
  const events=[];
  const inRange = value => +value >= +start && +value < +through;
  const add = (kind,row,at,end) => events.push({
    kind,id:String(row.id),bookingId:String(row.booking_id),title:row.title,
    status:row.status,outcome:row.outcome,contact:row.contact_name,participants:row.participant_count,
    source:row.source,
    ...(row.offline_channel?{offlineChannel:row.offline_channel}:{}),
    ...(recordedViaZalo(row.source,row.offline_channel,row.customer_note)?{viaZalo:true}:{}),
    ...(['PUBLIC','PRIVATE'].includes(row.slot_visibility)?{visibility:row.slot_visibility}:{}),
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
  const byPublicSlot=new Map();
  if(slotIds.length)for(const row of await tx.calendar.privateOccupancy(slotIds,householdId)){
    const id=String(row.public_id);
    if(!byPublicSlot.has(id))byPublicSlot.set(id,[]);
    byPublicSlot.get(id).push({quantity:row.participant_count,startsAt:row.starts_at,endsAt:row.ends_at,exclusive:Boolean(row.is_exclusive)});
  }
  const bookedBySlot = new Map(occupancy.map(row=>[String(row.slot_id),row]));
  const warnings=[];
  for (const slot of slotPage.items) {
    const id=String(slot.id), matching=allocations.get(id)??[];
    if (resourceId && !matching.some(a=>a.id===resourceId)) continue;
    const used=bookedBySlot.get(id), count=number(used?.people);
    const shared=byPublicSlot.get(id)??[];
    const peak=peakQuantity(shared,{startsAt:slot.starts_at,endsAt:slot.ends_at});
    const exclusive=Boolean(Number(used?.exclusive)||shared.some(i=>i.exclusive));
    const remaining=exclusive?0:Math.max(0,slot.person_capacity-count-peak);
    if (slot.sales_status==='OPEN' && +slot.ends_at>Date.now() && (remaining===0 || slot.readiness_status!=='CONFIRMED')) {
      warnings.push({kind:'SLOT',id,title:slot.service_name,
        message:exclusive?'Đã được đặt riêng.':remaining===0?'Đã hết sức chứa của khung giờ.':'Cần kiểm tra lại tình trạng sẵn sàng.'});
    }
    events.push({kind:'SLOT',id,serviceId:String(slot.service_id),visibility:slot.visibility,title:slot.service_name,place:slot.place_name,status:slot.sales_status,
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
  return {events,warnings,resourceUsage,proposalHolds:holds.slice(0,500).map(h=>({id:String(h.id),title:h.title,startsAt:iso(h.starts_at),endsAt:iso(h.ends_at),expiresAt:iso(h.expires_at)})),truncated:holds.length>500||bookings.length>500||slotPage.truncated||blockPage.truncated};
}

async function report(tx,householdId,{from,to,mode},financeSource) {
  const start=new Date(from),end=new Date(to);
  const direct=mode?`AND COALESCE(JSON_CONTAINS_PATH(b.terms_snapshot,'one','$.contract.providerPaymentPolicy','$.contract.demoPaymentPolicy'),0)=0`:'';
  const moneySource=`FROM financial_entries f JOIN bookings b ON b.id=f.booking_id WHERE f.household_id=? ${direct}`;
  const booking=await tx.first(`SELECT COUNT(*) booking_count,COALESCE(SUM(total_vnd),0) booked_value FROM bookings b WHERE household_id=? AND created_at>=? AND created_at<? ${direct}`,[householdId,start,end]);
  const served=await tx.first(`SELECT COUNT(*) served_count,COALESCE(SUM(total_vnd),0) served_value FROM bookings b WHERE household_id=? AND status='COMPLETED' AND closed_at>=? AND closed_at<? ${direct}`,[householdId,start,end]);
  const cash=await tx.first(`SELECT COALESCE(SUM(CASE WHEN entry_type='RECEIPT' THEN signed_amount END),0) received,COALESCE(SUM(CASE WHEN entry_type='RECEIPT' AND receipt_purpose='DEPOSIT' THEN signed_amount END),0) deposits,COALESCE(SUM(CASE WHEN entry_type='REFUND' THEN signed_amount END),0) refunds,
    SUM(IF(entry_type='RECEIPT' AND payment_method='CASH',signed_amount,0)) cash,
    SUM(IF(entry_type='RECEIPT' AND payment_method='BANK_TRANSFER',signed_amount,0)) transfer
    FROM (SELECT f.entry_type,f.receipt_purpose,f.payment_method,f.amount_vnd*IF(f.reverses_entry_id IS NULL,1,-1) signed_amount ${moneySource} AND f.occurred_at>=? AND f.occurred_at<?) f`,[householdId,start,end]);
  const due=await tx.first(`SELECT SUM(GREATEST(0,agreed-refunded)) due FROM (SELECT SUM(IF(f.entry_type IN ('REFUND_AGREEMENT','REFUND_ADJUSTMENT'),f.amount_vnd*IF(f.reverses_entry_id IS NULL,1,-1),0)) agreed,SUM(IF(f.entry_type='REFUND',f.amount_vnd*IF(f.reverses_entry_id IS NULL,1,-1),0)) refunded ${moneySource} GROUP BY f.booking_id) f`,[householdId]);
  const expense=await tx.first('SELECT SUM(amount_vnd) total FROM household_expenses WHERE household_id=? AND occurred_on>=? AND occurred_on<? AND voided_at IS NULL',[householdId,localDay(from),localDay(to)]);
  const receivedVnd=number(cash.received),refundedVnd=number(cash.refunds),expensesVnd=number(expense.total);
  const ledger={
    bookingCount:number(booking.booking_count),bookingValueVnd:number(booking.booked_value),
    completedCount:number(served.served_count),completedValueVnd:number(served.served_value),
    receivedVnd,refundedVnd,cashReceivedVnd:number(cash.cash),transferReceivedVnd:number(cash.transfer),
    depositsVnd:number(cash.deposits),refundDueVnd:number(due.due),
    expensesVnd,netCashVnd:receivedVnd-refundedVnd-expensesVnd,
  };
  if(!mode)return ledger;
  const {as_of:asOf}=await tx.first('SELECT UTC_TIMESTAMP(6) as_of');
  const counts=await tx.first(`SELECT COUNT(IF(source='OFFLINE',1,NULL)) offline,
    COUNT(IF(source IN ('ONLINE','CUSTOM_PROPOSAL'),1,NULL)) online, SUM(total_vnd) booked_value
    FROM bookings WHERE household_id=? AND created_at>=? AND created_at<?`,[householdId,start,end]);
  const ordersBySource={online:number(counts.online),offline:number(counts.offline)};
  if(mode==='DIRECT')return {...ledger,mode,from,to,ordersBySource,asOf:iso(asOf)};
  const recognized=await tx.first(`SELECT SUM(x.service_delta) service,SUM(x.fee_delta) fee,SUM(x.compensation_delta) compensation FROM (
    SELECT s.created_at,
      s.service_vnd-COALESCE(LAG(s.service_vnd) OVER w,0) service_delta,
      s.fee_vnd-COALESCE(LAG(s.fee_vnd) OVER w,0) fee_delta,
      s.compensation_vnd-COALESCE(LAG(s.compensation_vnd) OVER w,0) compensation_delta
    FROM finance_settlements s JOIN finance_books k ON k.id=s.book_id
    JOIN bookings b ON b.id=s.booking_id
    WHERE b.household_id=? AND k.source=? AND s.created_at<?
    WINDOW w AS (PARTITION BY s.booking_id ORDER BY s.version)
  ) x WHERE x.created_at>=?`,[householdId,financeSource,end,start]);
  const money=await tx.first(`SELECT
    SUM(IF(j.to_account='PAYOUT_SENT' AND j.created_at>=? AND j.created_at<?,j.amount_vnd,0)) paid,
    SUM(IF(j.from_account='FUNDING_INPUT' AND j.created_at>=? AND j.created_at<?,j.amount_vnd,0)) customer_paid,
    SUM(IF(j.to_account='REFUND_SENT' AND j.created_at>=? AND j.created_at<?,j.amount_vnd,0)) customer_refunded,
    SUM(IF(j.to_account='HOUSEHOLD_DUE',j.amount_vnd,IF(j.from_account='HOUSEHOLD_DUE',-j.amount_vnd,0))) payable,
    SUM(IF(j.to_account='DEBT',j.amount_vnd,IF(j.from_account='DEBT',-j.amount_vnd,0))) debt,
    SUM(IF(j.from_account='HOUSEHOLD_DUE' AND j.to_account='TREASURY_OUT' AND j.source_reference LIKE 'DEBTOFFSET:%'
      AND j.created_at>=? AND j.created_at<?,j.amount_vnd,0)) offsets
    FROM finance_journal j JOIN finance_books k ON k.id=j.book_id JOIN bookings b ON b.id=k.booking_id
    WHERE k.source=? AND b.household_id=? AND j.created_at<=?`,[start,end,start,end,start,end,start,end,financeSource,householdId,asOf]);
  const fees=await tx.first(`SELECT (SELECT SUM(m.amount_vnd) FROM cooperation_fee_months m JOIN payment_claims c ON c.id=m.claim_id
      WHERE m.household_id=? AND c.source=? AND m.recognized_at>=? AND m.recognized_at<?) recognized,
    (SELECT SUM(r.applied_vnd) FROM payment_receipts r JOIN payment_intents i ON i.id=r.intent_id
      JOIN payment_claims c ON c.id=i.claim_id WHERE c.household_id=? AND c.source=? AND c.purpose='HOUSEHOLD_FEE'
      AND r.provider_at>=? AND r.provider_at<?) cash,
    (SELECT SUM(m.amount_vnd) FROM finance_debt_movements m JOIN finance_books k ON k.id=m.book_id
      JOIN bookings b ON b.id=k.booking_id WHERE b.household_id=? AND k.source=? AND m.kind='REPAYMENT'
      AND m.created_at>=? AND m.created_at<?) debtCash`,[householdId,financeSource,start,end,householdId,financeSource,start,end,householdId,financeSource,start,end]);
  const platform={source:financeSource,serviceRevenueVnd:number(recognized.service),feeVnd:number(recognized.fee),
    compensationVnd:number(recognized.compensation),periodicExpenseVnd:number(fees.recognized),periodicPaidVnd:number(fees.cash),
    payoutReceivedVnd:number(money.paid),customerPaidVnd:number(money.customer_paid),customerRefundedVnd:number(money.customer_refunded),
    payoutDueVnd:number(money.payable),debtVnd:number(money.debt),
    offsetVnd:number(money.offsets),debtPaidVnd:number(fees.debtCash)};
  platform.netCashVnd=platform.payoutReceivedVnd-platform.periodicPaidVnd-platform.debtPaidVnd;
  const completed=mode==='COMBINED'?await tx.first(`SELECT SUM(b.total_vnd) total
    FROM bookings b WHERE b.household_id=? AND b.status='COMPLETED' AND b.closed_at>=? AND b.closed_at<? ${direct}`,
    [householdId,start,end]):null;
  return {mode,from,to,ordersBySource,asOf:iso(asOf),platform,...(mode==='COMBINED'?{direct:ledger,
    bookingValueVnd:number(counts.booked_value),completedValueVnd:number(completed.total)+platform.serviceRevenueVnd,
    netCashVnd:ledger.netCashVnd+platform.netCashVnd}:{})};
}

async function receivables(tx,householdId,{page,pageSize}) {
  const scope=`WITH outstanding AS (
    SELECT b.id,b.contact_name,b.contact_phone,b.booking_code,b.status,b.first_starts_at,b.current_reservation_set_id,b.customer_user_id,
      b.total_vnd-COALESCE(SUM(f.amount_vnd*IF(f.reverses_entry_id IS NULL,1,-1)),0) due
    FROM bookings b LEFT JOIN financial_entries f ON f.booking_id=b.id AND f.household_id=b.household_id AND f.entry_type='RECEIPT'
    WHERE b.household_id=? AND b.status IN ('CONFIRMED','COMPLETED')
      AND COALESCE(JSON_CONTAINS_PATH(b.terms_snapshot,'one','$.contract.providerPaymentPolicy','$.contract.demoPaymentPolicy'),0)=0
    GROUP BY b.id HAVING due>0
  )`;
  const values=[householdId];
  const summary=await tx.first(scope+' SELECT COUNT(*) total,COALESCE(SUM(due),0) due FROM outstanding',values);
  const rows=await tx.rows(scope+` SELECT o.*, (
    SELECT JSON_UNQUOTE(JSON_EXTRACT(i.snapshot,'$.title')) FROM booking_items i
    WHERE i.reservation_set_id=o.current_reservation_set_id ORDER BY i.id LIMIT 1
  ) title FROM outstanding o ORDER BY o.first_starts_at,o.id LIMIT ? OFFSET ?`,[...values,pageSize,(page-1)*pageSize]);
  return {total:number(summary.total),balanceDueVnd:number(summary.due),page,pageSize,items:rows.map(row=>({
    bookingId:String(row.id),bookingCode:row.booking_code,customerName:row.contact_name,phone:row.contact_phone,
    title:row.title,status:row.status,startsAt:iso(row.first_starts_at),balanceDueVnd:number(row.due),canChat:Boolean(row.customer_user_id),
  }))};
}

async function projectAgendaBookability(result, query, calendarService) {
  if (!calendarService || query.includeBookability!=='true') return result;
  const groups = new Map();
  const now = Date.now();
  for(const event of result.events) {
    if(event.kind!=='SLOT'||event.visibility!=='PUBLIC'||event.status!=='OPEN'||Date.parse(event.startsAt)<=now)continue;
    const group=groups.get(event.serviceId)??new Map();
    group.set(event.id,event);
    groups.set(event.serviceId,group);
    event.bookability='UNLISTED';
  }
  const entries=[...groups];
  for(let offset=0;offset<entries.length;offset+=4) {
    await Promise.all(entries.slice(offset,offset+4).map(async ([serviceId,group])=>{
      try {
        for(let page=1;group.size&&page<=5;page++){
          const slots=await calendarService.publicSlots(serviceId,{from:query.from,to:query.to,page,pageSize:100,participants:1,units:1},{includePayment:false});
          for(const slot of slots.items){
            const event=group.get(slot.id);
            if(!event)continue;
            event.remaining=slot.remainingCapacity;
            event.bookability=slotBookability(slot);
            group.delete(slot.id);
          }
          if(page*100>=slots.total)break;
        }
      } catch(error) {
        if(error.code!=='NOT_FOUND')throw error;
      }
    }));
  }
  return result;
}

export function createHouseholdWorkspaceRouter(database,authService,calendarService,financeSource=process.env.NODE_ENV==='test'?'DEMO':null) {
  const router=Router();
  router.use(root,authenticate(authService),requireRoles(...roles));
  const handler = (work,{write=false,status=200,project}={}) => async (_req,res)=>{
    const result=await database.transaction(async connection=>{
      const tx=queries(connection);
      const actor=write?(await lockCurrentActor(tx,res.locals.auth,roles)).actor:await readCurrentActor(tx,res.locals.auth,roles);
      const household=await tx.first('SELECT id FROM households WHERE owner_user_id=?'+(write?' FOR UPDATE':''),[actor.id]);
      if (!household) throw new AppError('FORBIDDEN');
      return work(tx,actor,household.id,res.locals.validated??{});
    });
    sendSuccess(res,project?await project(result,res.locals.validated.query):result,{status});
  };
  router.get(root+'/agenda',validate({query:agendaQuery}),handler((tx,_actor,household,{query})=>agenda(tx,household,query),
    {project:(result,query)=>projectAgendaBookability(result,query,calendarService)}));
  router.get(root+'/report',validate({query:reportQuery}),handler((tx,_actor,household,{query})=>report(tx,household,query,financeSource)));
  router.get(root+'/receivables',validate({query:paginationSchema}),handler((tx,_actor,household,{query})=>receivables(tx,household,query)));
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
