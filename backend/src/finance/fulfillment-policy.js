import { z } from 'zod';
import { AppError } from '../shared/errors.js';
import { json } from '../services/models.js';
import { iso } from '../calendar/models.js';

const hours=z.number().int().min(1).max(720);
const minutes=z.number().int().min(1).max(1440);
const percent=z.number().int().min(0).max(100);
const catalogIds=z.array(z.string().regex(/^[1-9]\d{0,19}$/)).max(100);
export const demoFulfillmentPolicy={
  standardGuarantee:30,specialGuarantee:50,specialServiceIds:[],
  earlyHours:72,middleHours:24,middleRate:50,lateRate:100,noShowRate:100,
  waitMinutes:30,confirmHours:72,exceptionHours:120,cancellationHours:24,
  refundBusinessDays:3,payoutBusinessDays:2,
};
export const fulfillmentPolicyTerms=z.strictObject({
  standardGuarantee:percent,specialGuarantee:percent,specialServiceIds:catalogIds,specialCategoryIds:catalogIds.optional(),
  earlyHours:hours,middleHours:hours,middleRate:percent,lateRate:percent,noShowRate:percent,
  waitMinutes:minutes,confirmHours:hours,exceptionHours:hours,cancellationHours:hours,
  refundBusinessDays:z.number().int().min(1).max(30).optional(),payoutBusinessDays:z.number().int().min(1).max(30).optional(),
}).refine(value=>value.earlyHours>value.middleHours&&value.exceptionHours>=value.confirmHours&&value.lateRate>=value.middleRate);
export const fulfillmentPolicyOf=row=>json(row?.terms_snapshot)?.contract?.fulfillmentPolicy;

export function guaranteedAmount(items,policy){
  const services=new Set(policy.specialServiceIds),categories=new Set(policy.specialCategoryIds);
  return Number(items.reduce((sum,item)=>{
    const special=item.kind==='SERVICE'&&(services.has(item.serviceId)||categories.has(item.snapshot?.profile?.categoryId));
    const rate=special?policy.specialGuarantee:policy.standardGuarantee;
    return sum+(BigInt(item.snapshot?.voucher?.customerVnd??item.totalVnd)*BigInt(rate)+50n)/100n;
  },0n));
}

export async function snapshotFulfillmentPolicy(tx,items,at){
  const row=await tx.fulfillmentPolicy(at);
  if(!row)throw new AppError('FINANCIAL_CONFLICT');
  const value=fulfillmentPolicyTerms.parse(json(row.terms));
  return {id:String(row.id),effectiveAt:iso(row.effective_at),...value,guaranteeVnd:guaranteedAmount(items,value)};
}
export function cancellationAmounts({policy,totalVnd,availableVnd,at,startsAt,cause}){
  const lead=+startsAt-+at,hour=3600_000;
  const rate=cause==='CUSTOMER'?(lead>=policy.earlyHours*hour?0:lead>=policy.middleHours*hour?policy.middleRate:policy.lateRate):
    cause==='NO_SHOW'?policy.noShowRate:0;
  const guarantee=Math.min(totalVnd,policy.guaranteeVnd);
  const compensation=Math.min(availableVnd,Number((BigInt(guarantee)*BigInt(rate)+50n)/100n));
  return {guaranteeVnd:guarantee,rate,refundVnd:availableVnd-compensation,compensationVnd:compensation};
}
