import { z } from 'zod';
import { iso } from '../calendar/models.js';
import { AppError } from '../shared/errors.js';

const vnd = z.number().int().min(0).max(999_999_999_999_999);
export const financeTerms = z.strictObject({
  advancePercent: z.number().int().min(1).max(100),
  paymentMinutes: z.number().int().min(1).max(1440),
  monthlyFeeVnd: vnd,
  transactionFeeBps: z.number().int().min(0).max(10000),
  agreementMonths: z.number().int().min(1).max(120),
});
export const financePolicyInput = financeTerms.extend({effectiveAt:z.iso.datetime({offset:true})});
export const financeReservationInput = z.strictObject({
  kind:z.enum(['REFUND','PAYOUT']),
  amountVnd:vnd.min(1),
  idempotencyKey:z.string().min(8).max(100).regex(/^[a-zA-Z0-9_-]+$/),
});

export function financePolicyOf(row){
  return {id:String(row.id),source:row.source,effectiveAt:iso(row.effective_at),
    advancePercent:Number(row.advance_percent),paymentMinutes:Number(row.payment_minutes),
    monthlyFeeVnd:Number(row.monthly_fee_vnd),transactionFeeBps:Number(row.transaction_fee_bps),
    agreementMonths:Number(row.agreement_months)};
}

export async function appendFinancePolicy(tx,source,terms,effectiveAt,actorId=null){
  const parsed=financeTerms.safeParse(terms);
  if(!parsed.success||!Number.isFinite(+effectiveAt)||effectiveAt.getUTCFullYear()>9999)throw new AppError('INVALID_REQUEST');
  const value=parsed.data;
  let id;
  try {
    id=await tx.createFinancePolicy({source,effective_at:effectiveAt,advance_percent:value.advancePercent,
      payment_minutes:value.paymentMinutes,monthly_fee_vnd:value.monthlyFeeVnd,transaction_fee_bps:value.transactionFeeBps,
      agreement_months:value.agreementMonths,created_by:actorId});
  } catch(error){
    if(error.code==='ER_DUP_ENTRY')throw new AppError('FINANCIAL_CONFLICT');
    throw error;
  }
  return financePolicyOf(await tx.financePolicy(id));
}

export const appendDemoPolicy=(tx,terms,effectiveAt,actorId=null)=>appendFinancePolicy(tx,'DEMO',terms,effectiveAt,actorId);
