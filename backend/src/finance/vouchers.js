import { z } from 'zod';
import { AppError } from '../shared/errors.js';
import { databaseIdSchema as id } from '../shared/validation.js';
import { lockCurrentActor } from '../auth/transaction.js';
import { digest, json } from '../services/models.js';
import { iso } from '../calendar/models.js';
import { holdDemoVoucher, closeDemoVoucher } from './ledger.js';

export const voucherCode=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{2,31}$/);
const positiveVnd=z.number().int().min(1).max(999999999999999);
const terms={code:voucherCode,kind:z.enum(['FIXED','PERCENT']),value:positiveVnd,maxDiscountVnd:positiveVnd,
  minimumVnd:positiveVnd,budgetVnd:positiveVnd,useLimit:z.number().int().min(1).max(100000),
  startsAt:z.iso.datetime({offset:true}),endsAt:z.iso.datetime({offset:true})};
const valid=input=>(input.kind!=='PERCENT'||input.value<=100)&&Date.parse(input.endsAt)>Date.parse(input.startsAt);
export const householdVoucherInput=z.strictObject(terms).refine(valid);
export const platformVoucherInput=z.strictObject({...terms,householdId:id}).refine(valid);
export const bookingVoucher=row=>json(row?.terms_snapshot)?.contract?.voucher??null;

export function distributeVoucher(quote,voucher){
  const gross=quote.totalVnd,discount=Math.min(voucher.reservedDiscountVnd,Math.max(0,gross-1));
  let remaining=discount,weight=gross;
  const items=quote.items.map(item=>{
    const amount=weight?Number(BigInt(remaining)*BigInt(item.totalVnd)/BigInt(weight)):0;
    remaining-=amount;weight-=item.totalVnd;
    return {...item,snapshot:{...item.snapshot,voucher:{discountVnd:amount,customerVnd:item.totalVnd-amount}}};
  });
  const snap={...voucher,grossVnd:gross,discountVnd:discount,customerVnd:gross-discount};
  const {token,...rest}=quote;
  const result={...rest,items,totalVnd:snap.customerVnd,voucher:snap};
  return {...result,token:digest({quoteToken:token,voucher:snap})};
}

export async function quoteVoucher(tx,state,quote,code,enabled,{householdOnly=false}={}){
  if(!code)return quote;
  if(!enabled)throw new AppError('VOUCHER_UNAVAILABLE');
  const program=await tx.voucherProgram(state.household.id,code);
  if(householdOnly&&program?.sponsor!=='HOUSEHOLD')throw new AppError('VOUCHER_UNAVAILABLE');
  if(!program||+program.starts_at>+state.at||+program.ends_at<=+state.at||quote.totalVnd<Number(program.minimum_vnd))throw new AppError('VOUCHER_UNAVAILABLE');
  const desired=program.kind==='PERCENT'?Number(BigInt(quote.totalVnd)*BigInt(program.value_vnd)/100n):Number(program.value_vnd);
  const discount=Math.min(desired,Number(program.max_discount_vnd),quote.totalVnd-1);
  const uses=await tx.voucherRedemptions(program.id);
  const used=uses.reduce((sum,use)=>sum+BigInt(use.state==='HELD'?use.reserved_vnd:use.spent_vnd),0n);
  if(discount<1||uses.length>=program.use_limit||used+BigInt(discount)>BigInt(program.budget_vnd))throw new AppError('VOUCHER_UNAVAILABLE');
  if(program.sponsor==='PLATFORM'){
    const platform=await tx.voucherCapital();
    if(!platform)throw new AppError('VOUCHER_UNAVAILABLE');
    const postings=await tx.journal(platform.id,true);
    const available=postings.reduce((sum,entry)=>sum+(entry.to_account==='PLATFORM_FUNDS'?BigInt(entry.amount_vnd):
      entry.from_account==='PLATFORM_FUNDS'?-BigInt(entry.amount_vnd):0n),0n);
    if(available<BigInt(discount))throw new AppError('VOUCHER_UNAVAILABLE');
  }
  return distributeVoucher(quote,{programId:String(program.id),code:program.code,sponsor:program.sponsor,reservedDiscountVnd:discount});
}

export async function reserveVoucher(tx,bookingId,voucher,actorId){
  if(!voucher)return;
  if(voucher.sponsor==='PLATFORM')await holdDemoVoucher(tx,bookingId,voucher.discountVnd,actorId);
  await tx.addVoucherUse({booking_id:bookingId,voucher_id:voucher.programId,reserved_vnd:voucher.discountVnd});
}

export async function finishVoucher(tx,row,{book=null,discountVnd=0,actorId=null}={}){
  const policy=bookingVoucher(row);
  if(!policy)return;
  const use=await tx.voucherUse(row.id);
  if(!use||String(use.voucher_id)!==policy.programId)throw new AppError('FINANCIAL_CONFLICT');
  if(use.state!=='HELD')return;
  if(discountVnd<0||discountVnd>Number(use.reserved_vnd))throw new AppError('FINANCIAL_CONFLICT');
  if(policy.sponsor==='PLATFORM')await closeDemoVoucher(tx,row.id,book,Number(use.reserved_vnd),discountVnd,actorId);
  await tx.closeVoucherUse(row.id,discountVnd?'USED':'RELEASED',discountVnd);
}

export function voucherMethods({repository,enabled,outboundOptions,householdOnly=false}){
  const requireEnabled=()=>{if(!enabled)throw new AppError('NOT_FOUND');};
  async function scope(tx,auth,platform,requestedHousehold){
    const {actor}=await lockCurrentActor(tx,auth,platform?['ADMIN']:['HOUSEHOLD']);
    if(platform&&!householdOnly&&!outboundOptions.permit(actor.id,requestedHousehold?'adjust':'read'))throw new AppError('FORBIDDEN');
    if(platform&&!requestedHousehold)return {actor};
    const owned=platform?null:await tx.ownedHousehold(actor.id);
    const household=await tx.household(requestedHousehold??owned?.id??'0',true);
    if(!household||household.approval_status!=='APPROVED'||household.archived_at)throw new AppError('NOT_FOUND');
    return {actor,household};
  }
  const of=row=>({id:String(row.id),householdId:String(row.household_id),code:row.code,sponsor:row.sponsor,kind:row.kind,
    value:Number(row.value_vnd),maxDiscountVnd:Number(row.max_discount_vnd),minimumVnd:Number(row.minimum_vnd),budgetVnd:Number(row.budget_vnd),
    useLimit:row.use_limit,startsAt:iso(row.starts_at),endsAt:iso(row.ends_at)});
  return {
    vouchers(auth,platform){requireEnabled();return repository.transaction(async tx=>{
      const state=await scope(tx,auth,platform);
      return {items:(await tx.voucherPrograms(state.household?.id)).filter(row=>!householdOnly||row.sponsor==='HOUSEHOLD').map(of),householdOnly};
    });},
    createVoucher(auth,input,platform){requireEnabled();return repository.transaction(async tx=>{
      const {actor,household}=await scope(tx,auth,platform,input.householdId),{now_at:at}=await tx.databaseNow();
      if(Date.parse(input.endsAt)<=+at)throw new AppError('INVALID_REQUEST');
      if(await tx.voucherProgram(household.id,input.code))throw new AppError('FINANCIAL_CONFLICT');
      const id=await tx.addVoucherProgram({code:input.code,household_id:household.id,sponsor:platform&&!householdOnly?'PLATFORM':'HOUSEHOLD',
        kind:input.kind,value_vnd:input.value,max_discount_vnd:input.maxDiscountVnd,minimum_vnd:input.minimumVnd,budget_vnd:input.budgetVnd,
        use_limit:input.useLimit,starts_at:new Date(input.startsAt),ends_at:new Date(input.endsAt),created_by:actor.id});
      tx.changeAdmin('bookings');tx.changeUser(household.owner_user_id,'bookings');
      return of(await tx.voucherProgramById(id));
    });},
  };
}
