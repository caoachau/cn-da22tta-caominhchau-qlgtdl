import { z } from 'zod';
import { AppError } from '../shared/errors.js';
import { lockCurrentActor, readCurrentActor } from '../auth/transaction.js';
import { databaseIdSchema as id } from '../shared/validation.js';
import { digest, json } from '../services/models.js';
import { iso } from '../calendar/models.js';
import { statuses } from '../bookings/schemas.js';

export const platformExpenseKinds=['INFRASTRUCTURE','SERVERS','STORAGE','MARKETING','PROMOTION','SUPPORT','PAYMENT','OTHER'];
export const financeSource=z.enum(['DEMO','SEPAY_SANDBOX','PLATFORM_VERIFIED']);
const range={from:z.iso.date(),to:z.iso.date(),source:financeSource.optional()};
const boundedRange=({from,to})=>{
  const days=(Date.parse(to)-Date.parse(from))/86400000;
  return days>=0&&days<366;
};
export const reportFilters=z.strictObject({...range,householdId:id.optional(),locality:z.string().trim().min(1).max(120).optional(),
  itemType:z.enum(['ROOM','SERVICE','PRODUCT']).optional(),status:z.enum(statuses).optional()}).refine(boundedRange);
export const platformExpenseFilters=z.strictObject({...range,before:id.optional()}).refine(boundedRange);
export const platformExpenseInput=z.strictObject({source:financeSource.optional(),category:z.enum(platformExpenseKinds),
  amountVnd:z.number().int().min(1).max(999999999999999),incurredAt:z.iso.datetime({offset:true}),
  description:z.string().trim().min(5).max(300),evidence:z.string().trim().min(5).max(2000),
  idempotencyKey:z.string().regex(/^[A-Za-z0-9_-]{16,100}$/)});
export const platformExpenseOperation=z.strictObject({kind:z.enum(['PAID','VOID']),reason:z.string().trim().min(5).max(2000)});
export const moneyFields=['bookingVnd','serviceVnd','customerPaidVnd','refundSentVnd','payoutSentVnd','periodicPaidVnd',
  'periodicRevenueVnd','transactionRevenueVnd','revenueReductionVnd','netRevenueVnd','expenseVnd','expensePaidVnd','profitVnd','debtRecoveredVnd',
  'bankInVnd','unmatchedBankInVnd'];
const bigint=value=>BigInt(value??0);
const money=()=>Object.fromEntries(moneyFields.map(name=>[name,0n]));
const plain=row=>Object.fromEntries(Object.entries(row).map(([name,value])=>[name,typeof value==='bigint'?String(value):value]));

export function vietnamWindow({from,to},at){
  const start=new Date(`${from}T00:00:00+07:00`);
  const next=new Date(+new Date(`${to}T00:00:00+07:00`)+86400000);
  return {from:start,until:new Date(Math.min(+at+1,+next)),at};
}

export function summarizeFinance(facts){
  const periods=new Map(),categories=new Map(),balances={};
  function daily(day){
    if(!periods.has(day))periods.set(day,{day,...money(),bookingCount:0,cancelledCount:0,disputedCount:0});
    return periods.get(day);
  }
  for(const row of facts.bookingRows){
    Object.assign(daily(row.day),{bookingVnd:bigint(row.booking_vnd),bookingCount:Number(row.booking_count),
      cancelledCount:Number(row.cancelled_count),disputedCount:Number(row.disputed_count)});
  }
  for(const row of facts.ledger){
    const target=daily(row.day),amount=bigint(row.amount_vnd);
    if(row.from_account==='FUNDING_INPUT')target.customerPaidVnd+=amount;
    if(row.to_account==='REFUND_SENT')target.refundSentVnd+=amount;
    if(row.to_account==='PAYOUT_SENT')target.payoutSentVnd+=amount;
    if(row.to_account==='PLATFORM_FEE')target.transactionRevenueVnd+=amount;
    if(row.from_account==='PLATFORM_FEE')target.revenueReductionVnd+=amount;
    if(row.from_account==='DEBT'&&row.to_account==='DEBT_CONTROL')target.debtRecoveredVnd+=amount;
  }
  for(const row of facts.service)daily(row.day).serviceVnd=bigint(row.service_vnd);
  for(const row of facts.bankIn??[]){
    const period=daily(row.day);
    period.bankInVnd=bigint(row.received);
    period.unmatchedBankInVnd=bigint(row.unmatched);
  }
  for(const row of facts.charges)daily(row.day).periodicRevenueVnd=bigint(row.recognized_vnd);
  for(const row of facts.paidFees)daily(row.day).periodicPaidVnd=bigint(row.paid_vnd);
  for(const row of facts.expenseFacts){
    const amount=bigint(row.amount_vnd),target=daily(row.day),current=categories.get(row.category)??{category:row.category,recognizedVnd:0n,paidVnd:0n};
    if(row.kind==='PAID'){target.expensePaidVnd+=amount;current.paidVnd+=amount;}
    else{
      const delta=row.kind==='VOID'?-amount:amount;
      target.expenseVnd+=delta;current.recognizedVnd+=delta;
    }
    categories.set(row.category,current);
  }
  const totals={...money(),bookingCount:0,cancelledCount:0,disputedCount:0};
  for(const target of periods.values()){
    target.netRevenueVnd=target.periodicRevenueVnd+target.transactionRevenueVnd-target.revenueReductionVnd;
    target.profitVnd=target.netRevenueVnd-target.expenseVnd;
    for(const name of Object.keys(totals))totals[name]+=target[name];
  }
  for(const {scope_kind,from_account,to_account,amount_vnd} of facts.balances){
    const amount=bigint(amount_vnd);
    const account=name=>name==='PENDING_SERVICE'?scope_kind==='CLOSED'?'PENDING_SETTLEMENT':'PENDING_SERVICE':name;
    for(const [name,delta] of [[from_account,-amount],[to_account,amount]])balances[account(name)]=(balances[account(name)]??0n)+delta;
  }
  const stockNames=['UNALLOCATED','PENDING_SERVICE','PENDING_SETTLEMENT','REFUND_DUE','HOUSEHOLD_DUE','DISPUTED',
    'REFUND_RESERVED','PAYOUT_RESERVED','DEBT','PLATFORM_FUNDS','PROMOTION_RESERVED'];
  const cash=facts.cashWindow;
  const reconciliation=cash?plain({
    openingVnd:bigint(cash.opening),inboundVnd:totals.bankInVnd,outboundVnd:bigint(cash.outbound),
    closingVnd:bigint(cash.closing),
    differenceVnd:bigint(cash.closing)-(bigint(cash.opening)+totals.bankInVnd-totals.refundSentVnd-totals.payoutSentVnd),
  }):null;
  return {reconciliation,period:plain(totals),series:[...periods.values()].sort((a,b)=>a.day.localeCompare(b.day)).map(plain),
    balances:plain(Object.fromEntries(stockNames.map(name=>[name,balances[name]??0n]))),
    expenses:[...categories.values()].map(plain),bookingKinds:facts.bookingKinds.map(row=>({kind:row.kind,amountVnd:String(row.amount_vnd)})),
    actions:facts.orderTasks.map(row=>({kind:row.kind,status:row.status,count:Number(row.total),overdue:Number(row.overdue)})),
    disputes:Number(facts.exceptions?.disputes??0),fulfillmentReviews:Number(facts.exceptions?.reviews??0),includesPlatformExpenses:!facts.scoped};
}

const expenseOf=(row,events=[])=>({id:String(row.id),source:row.source,category:row.category,amountVnd:String(row.amount_vnd),
  incurredAt:iso(row.incurred_at),createdAt:iso(row.created_at),description:row.description,evidence:row.evidence,actorId:String(row.actor_id),
  paidAt:iso(row.paid_at??events.find(event=>event.kind==='PAID')?.occurred_at),
  voidedAt:iso(row.voided_at??events.find(event=>event.kind==='VOID')?.occurred_at),
  events:events.map(event=>({kind:event.kind,reason:event.reason,actorId:String(event.actor_id),at:iso(event.occurred_at)}))});

export function financeReportingMethods({repository,provider,outboundOptions}){
  const enabled=Boolean(provider&&(process.env.NODE_ENV==='test'||provider.source==='PLATFORM_VERIFIED'));
  async function authorize(tx,auth,ability,lock=false){
    if(!enabled)throw new AppError('NOT_FOUND');
    const actor=lock?(await lockCurrentActor(tx,auth,['ADMIN'])).actor:await readCurrentActor(tx,auth,['ADMIN']);
    if(outboundOptions&&!outboundOptions.permit(actor.id,ability))throw new AppError('FORBIDDEN');
    return actor;
  }
  return {
    financeReport(auth,query){return repository.transaction(async tx=>{
      await authorize(tx,auth,'read');
      const {now_at:at}=await tx.databaseNow(),source=query.source??provider.source;
      return {source,from:query.from,to:query.to,asOf:iso(at),...summarizeFinance(await tx.financeReportFacts({...query,source},vietnamWindow(query,at)))};
    });},
    financeExpenses(auth,query){return repository.transaction(async tx=>{
      await authorize(tx,auth,'read');
      const {now_at:at}=await tx.databaseNow(),source=query.source??provider.source;
      const rows=await tx.financeExpenses({source,before:query.before??'18446744073709551615',...vietnamWindow(query,at)});
      return {source,items:rows.slice(0,50).map(row=>expenseOf(row)),nextBefore:rows.length>50?String(rows[49].id):null};
    });},
    financeExpenseDetails(auth,id,source){return repository.transaction(async tx=>{
      await authorize(tx,auth,'read');
      const row=await tx.financeExpense(source??provider.source,id);
      if(!row)throw new AppError('NOT_FOUND');
      return expenseOf(row,await tx.financeExpenseEvents(id));
    });},
    writeFinanceExpense(auth,input,id){return repository.transaction(async tx=>{
      const actor=await authorize(tx,auth,'adjust',true),source=input.source??provider.source;
      if(provider.source==='PLATFORM_VERIFIED')throw new AppError('NOT_FOUND');
      if(source!==provider.source)throw new AppError('FORBIDDEN');
      const {now_at:at}=await tx.databaseNow();
      if(!id){
        const prior=await tx.financeExpenseByKey(source,input.idempotencyKey),requestHash=digest({...input,source});
        if(prior){
          if(prior.request_hash!==requestHash)throw new AppError('IDEMPOTENCY_CONFLICT');
          return expenseOf(prior,await tx.financeExpenseEvents(prior.id));
        }
        const incurredAt=new Date(input.incurredAt);
        if(+incurredAt>+at)throw new AppError('INVALID_REQUEST');
        id=await tx.addFinanceExpense({source,category:input.category,amount_vnd:input.amountVnd,incurred_at:incurredAt,
          description:input.description,evidence:input.evidence,actor_id:actor.id,request_key:input.idempotencyKey,request_hash:requestHash});
      }else{
        const current=await tx.financeExpense(source,id);
        if(!current)throw new AppError('NOT_FOUND');
        const events=await tx.financeExpenseEvents(id);
        if(events.length){
          if(events[0].kind===input.kind&&events[0].reason===input.reason)return expenseOf(current,events);
          throw new AppError('INVALID_STATE');
        }
        await tx.addFinanceExpenseEvent({expense_id:id,kind:input.kind,reason:input.reason,actor_id:actor.id,occurred_at:at});
      }
      tx.changeAdmin('bookings');
      return expenseOf(await tx.financeExpense(source,id),await tx.financeExpenseEvents(id));
    });},
    financeFulfillmentPolicies(auth){return repository.transaction(async tx=>{
      await authorize(tx,auth,'read');
      const {now_at:at}=await tx.databaseNow();
      const items=(await tx.financeFulfillmentPolicyHistory()).map(row=>({id:String(row.id),effectiveAt:iso(row.effective_at),terms:json(row.terms)}));
      return {currentId:items.find(row=>Date.parse(row.effectiveAt)<=+at)?.id??null,items};
    });},
  };
}

export function csvCell(value){
  const text=String(value??'');
  const safe=typeof value==='string'&&/^[\s]*[+=@-]/.test(text)&&!/^[-]?\d+$/.test(text)?`'${text}`:text;
  return `"${safe.replaceAll('"','""')}"`;
}

export function vietnamCsvTime(value){
  return value?new Date(Date.parse(value)+7*3600_000).toISOString().replace('Z','+07:00'):'';
}

export function reportCsv(report){
  const columns=['day','bookingCount','cancelledCount','disputedCount',...moneyFields];
  return '\uFEFF'+[['source','asOf','includesPlatformExpenses',...columns],...report.series.map(row=>
    [report.source,vietnamCsvTime(report.asOf),report.includesPlatformExpenses,...columns.map(name=>row[name])])].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
