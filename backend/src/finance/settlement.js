import { AppError } from '../shared/errors.js';
import { digest, json } from '../services/models.js';
import { iso } from '../calendar/models.js';
import { fulfillmentPolicyOf } from './fulfillment-policy.js';
import { assertNoDispute } from './fulfillment-money.js';
import { allocateDemoVoucher, financeLedgerOf, fundDemoRefund, recordObligation, recordDemoDebt } from './ledger.js';
import { paymentPolicyOf } from './payments.js';
import { bookingVoucher, finishVoucher } from './vouchers.js';

export const terminalSettlementStates=['COMPLETED','CANCELLED','NO_SHOW','EXPIRED','REJECTED'];
export const feeFor=(vnd,bps)=>Number((BigInt(vnd)*BigInt(bps)+5000n)/10000n);

// Distribute a reduced amount by the booked weights, using stable item order
// for the final whole đồng. A zero-weight result has a zero service value.
export function allocateService(items,available){
  let weight=items.reduce((sum,item)=>sum+item.awardedVnd,0);
  let remaining=Math.min(weight,available);
  return items.map(item=>{
    const serviceVnd=weight?Number(BigInt(remaining)*BigInt(item.awardedVnd)/BigInt(weight)):0;
    remaining-=serviceVnd;
    weight-=item.awardedVnd;
    return {...item,serviceVnd};
  });
}

export function settlementOf(row){
  return {id:String(row.id),bookingId:String(row.booking_id),version:row.version,serviceVnd:Number(row.service_vnd),
    feeBps:row.fee_bps,feeVnd:Number(row.fee_vnd),compensationVnd:Number(row.compensation_vnd),
    householdVnd:Number(row.service_vnd)-Number(row.fee_vnd)+Number(row.compensation_vnd),
    refundVnd:Number(row.refund_vnd),debtVnd:Number(row.debt_vnd),reason:row.reason,evidence:json(row.evidence),
    at:iso(row.created_at),actorId:String(row.created_by)};
}

export async function demoBookingBook(tx,row){
  return settlementBookingBook(tx,row,'DEMO');
}

export async function settlementBookingBook(tx,row,source){
  if(!['DEMO','PLATFORM_VERIFIED'].includes(source)||paymentPolicyOf(row)?.source!==source||(row.order_kind!=='PRODUCT'&&!fulfillmentPolicyOf(row)))throw new AppError('NOT_FOUND');
  const book=await tx.bookForBooking(row.id,source,true);
  if(!book)throw new AppError('NOT_FOUND');
  return book;
}

async function post(tx,book,actorId,scope,from,to,amountVnd){
  if(!amountVnd)return;
  await recordObligation(tx,book.id,{from,to,amountVnd,eventKey:`${scope}:${to}`,reference:scope,
    reason:'Phân bổ theo quyết toán mô phỏng đã chốt',actorId});
}

export async function settleBooking(tx,state,input,{source='DEMO'}={}){
  const {row,actor}=state;
  const book=await settlementBookingBook(tx,row,source);
  const history=await tx.settlements(row.id),requestHash=digest(input);
  const existing=history.find(entry=>entry.request_key===input.idempotencyKey);
  if(existing){
    if(existing.request_hash!==requestHash)throw new AppError('IDEMPOTENCY_CONFLICT');
    return {settlement:settlementOf(existing),replayed:true};
  }
  if(history.length||!terminalSettlementStates.includes(row.status))throw new AppError('INVALID_STATE');
  await assertNoDispute(tx,row);
  const {accounts}=await financeLedgerOf(tx,book);
  const items=row.order_kind==='PRODUCT'
    ? (await tx.bookingProductItems(row.current_reservation_set_id)).map(item=>({...item,outcome:item.picked_up_at?'SERVED':'UNRESOLVED'}))
    : await tx.bookingItems(row.current_reservation_set_id);
  const decisions=await tx.obligationDecisions(row.id);
  const snapshot=json(row.terms_snapshot)?.contract?.financePolicy,feeBps=snapshot?.transactionFeeBps;
  if(!Number.isInteger(feeBps)||feeBps<0||feeBps>10000)throw new AppError('FINANCIAL_CONFLICT');
  const completed=row.status==='COMPLETED',voucher=bookingVoucher(row);
  if(source==='PLATFORM_VERIFIED'&&voucher?.sponsor==='PLATFORM')throw new AppError('FINANCIAL_CONFLICT');
  const manual=new Map(input.itemAwards.map(entry=>[entry.itemId,entry]));
  if(manual.size!==input.itemAwards.length)throw new AppError('INVALID_REQUEST');
  const weights=items.map(item=>{
    const itemId=String(item.id),bookedVnd=Number(item.total_vnd),award=manual.get(itemId);
    if(award)manual.delete(itemId);
    if(award&&(!completed||item.outcome!=='PARTIALLY_SERVED'||award.amountVnd>bookedVnd))throw new AppError('INVALID_REQUEST');
    if(completed&&(item.outcome==='UNRESOLVED'||(item.outcome==='PARTIALLY_SERVED'&&!award)))throw new AppError('INVALID_STATE');
    const grossAward=completed?(award?.amountVnd??(item.outcome==='SERVED'?bookedVnd:0)):0;
    const cash=Number(json(item.snapshot)?.voucher?.customerVnd??bookedVnd);
    const awardedVnd=bookedVnd?Number(BigInt(grossAward)*BigInt(cash)/BigInt(bookedVnd)):0;
    return {itemId,bookedVnd,outcome:item.outcome,awardedVnd,voucherAwardVnd:grossAward-awardedVnd,
      ...(award?{reason:award.reason}:{})};
  });
  if(manual.size)throw new AppError('INVALID_REQUEST');
  const cashLines=allocateService(weights,accounts.PENDING_SERVICE);
  const cashServiceVnd=cashLines.reduce((sum,item)=>sum+item.serviceVnd,0);
  const cashAwardVnd=weights.reduce((sum,item)=>sum+item.awardedVnd,0);
  const lines=cashLines.map(item=>{
    const discountVnd=cashAwardVnd?Number(BigInt(item.voucherAwardVnd)*BigInt(cashServiceVnd)/BigInt(cashAwardVnd)):0;
    const subsidyVnd=voucher?.sponsor==='PLATFORM'?discountVnd:0;
    return {...item,cashServiceVnd:item.serviceVnd,discountVnd,subsidyVnd,serviceVnd:item.serviceVnd+subsidyVnd};
  });
  const subsidyVnd=lines.reduce((sum,item)=>sum+item.subsidyVnd,0),serviceVnd=cashServiceVnd+subsidyVnd,feeVnd=feeFor(serviceVnd,feeBps);
  const extraRefund=accounts.PENDING_SERVICE-cashServiceVnd;
  if(!completed&&extraRefund)throw new AppError('FINANCIAL_CONFLICT');
  const previousRefund=decisions.reduce((sum,entry)=>sum+Number(entry.refund_vnd),0);
  const compensation=decisions.reduce((sum,entry)=>sum+Number(entry.compensation_vnd),0);
  const id=await tx.addSettlement({book_id:book.id,booking_id:row.id,reservation_set_id:row.current_reservation_set_id,version:1,
    request_key:input.idempotencyKey,request_hash:requestHash,reason:input.reason,service_vnd:serviceVnd,fee_bps:feeBps,fee_vnd:feeVnd,
    compensation_vnd:compensation,refund_vnd:previousRefund+extraRefund,created_by:actor.id,
    evidence:JSON.stringify({status:row.status,policyId:snapshot.id,bookedVnd:Number(row.total_vnd),items:lines,cashServiceVnd,subsidyVnd,
      existingObligationIds:decisions.map(entry=>String(entry.id)),newRefundVnd:extraRefund})});
  const scope=`SETTLEMENT:${id}`;
  const cashFee=Math.min(cashServiceVnd,feeVnd),voucherFee=feeVnd-cashFee;
  await finishVoucher(tx,row,{book,discountVnd:lines.reduce((sum,item)=>sum+item.discountVnd,0),actorId:actor.id});
  await post(tx,book,actor.id,scope,'PENDING_SERVICE','PLATFORM_FEE',cashFee);
  await post(tx,book,actor.id,scope,'PENDING_SERVICE','HOUSEHOLD_DUE',cashServiceVnd-cashFee);
  if(subsidyVnd){
    await allocateDemoVoucher(tx,book,'PLATFORM_FEE',voucherFee,scope,actor.id);
    await allocateDemoVoucher(tx,book,'HOUSEHOLD_DUE',subsidyVnd-voucherFee,scope,actor.id);
  }
  await post(tx,book,actor.id,scope,'PENDING_SERVICE','REFUND_DUE',extraRefund);
  if(extraRefund)await tx.addObligationDecision({booking_id:row.id,book_id:book.id,actor_id:actor.id,decision_key:`settlement:${id}`,
    cause:'SERVICE_OUTCOME',basis_at:state.at,refund_vnd:extraRefund,compensation_vnd:0,details:JSON.stringify({settlementId:id,reason:input.reason})});
  return {settlement:settlementOf((await tx.settlements(row.id)).at(-1)),replayed:false};
}

export async function reverseSettledService(tx,state,book,prior,refundVnd,{reference,reason,itemId}){
  const {row,actor}=state;
  const oldService=Number(prior.service_vnd),oldFee=Number(prior.fee_vnd);
  const evidence=json(prior.evidence),items=evidence.items??[];
  const oldCash=evidence.cashServiceVnd??oldService;
  const target=itemId?items.find(item=>item.itemId===String(itemId)):null;
  const cap=itemId?(target?.cashServiceVnd??target?.serviceVnd??0):oldCash;
  if(refundVnd<=0||refundVnd>oldCash||refundVnd>cap)throw new AppError('FINANCIAL_CONFLICT');
  const remaining=oldService-refundVnd,newFee=feeFor(remaining,prior.fee_bps),feeReduction=oldFee-newFee;
  const {accounts}=await financeLedgerOf(tx,book);
  const fromHousehold=Math.min(refundVnd-feeReduction,Math.max(0,accounts.HOUSEHOLD_DUE-Number(prior.compensation_vnd)));
  const debt=refundVnd-feeReduction-fromHousehold;
  const cashRemaining=oldCash-refundVnd;
  const adjustedItems=itemId?items.map(item=>({...item,cashServiceVnd:(item.cashServiceVnd??item.serviceVnd)-(item===target?refundVnd:0),
    serviceVnd:item.serviceVnd-(item===target?refundVnd:0)})):
    allocateService(items.map(item=>({...item,awardedVnd:item.cashServiceVnd??item.serviceVnd})),cashRemaining)
      .map(item=>({...item,cashServiceVnd:item.serviceVnd,serviceVnd:item.serviceVnd+(item.subsidyVnd??0)}));
  const id=await tx.addSettlement({book_id:book.id,booking_id:row.id,reservation_set_id:row.current_reservation_set_id,version:prior.version+1,
    request_key:reference,request_hash:digest({refundVnd,reference}),reason,service_vnd:remaining,fee_bps:prior.fee_bps,fee_vnd:newFee,
    compensation_vnd:prior.compensation_vnd,refund_vnd:Number(prior.refund_vnd)+refundVnd,debt_vnd:debt,created_by:actor.id,
    evidence:JSON.stringify({priorId:String(prior.id),reference,previousFeeVnd:oldFee,feeReductionVnd:feeReduction,
      newRefundVnd:refundVnd,initiallyFundedVnd:refundVnd-debt,cashServiceVnd:cashRemaining,subsidyVnd:evidence.subsidyVnd??0,items:adjustedItems})});
  const scope=`SETTLEMENT:${id}`;
  await post(tx,book,actor.id,`${scope}:FEE`,'PLATFORM_FEE','REFUND_DUE',feeReduction);
  await post(tx,book,actor.id,`${scope}:PAYOUT`,'HOUSEHOLD_DUE','REFUND_DUE',fromHousehold);
  if(debt)await recordDemoDebt(tx,book.id,{amountVnd:debt,eventKey:`${scope}:DEBT`,reference:scope,
    reason:'Phải thu hộ theo quyết toán điều chỉnh',actorId:actor.id});
  return {settlementId:id,refundVnd,debtVnd:debt,feeReductionVnd:feeReduction};
}

export function platformRefundBalance(decisions,movements=[]){
  const outstanding=decisions.filter(row=>row.cause==='PLATFORM_REFUND').reduce((sum,row)=>
    sum+Number(row.refund_vnd)-Number(json(row.details)?.platformFundedVnd??0),0);
  const funded=movements.filter(row=>row.kind==='RESERVE'&&row.reference_code.startsWith('PLATFORM:'))
    .reduce((sum,row)=>sum+Number(row.amount_vnd),0);
  return Math.max(0,outstanding-funded);
}

export async function settlePlatformRefund(tx,state,book,prior,refundVnd,{reference,reason,itemId}){
  const {row,actor}=state;
  const platform=await tx.demoCapitalBook();
  const {accounts}=await financeLedgerOf(tx,platform);
  const platformFundedVnd=Math.min(refundVnd,accounts.PLATFORM_FUNDS);
  const id=await tx.addSettlement({book_id:book.id,booking_id:row.id,reservation_set_id:row.current_reservation_set_id,version:prior.version+1,
    request_key:reference,request_hash:digest({refundVnd,reference,responsibility:'PLATFORM'}),reason,
    service_vnd:prior.service_vnd,fee_bps:prior.fee_bps,fee_vnd:prior.fee_vnd,compensation_vnd:prior.compensation_vnd,
    refund_vnd:Number(prior.refund_vnd)+refundVnd,debt_vnd:0,created_by:actor.id,
    evidence:JSON.stringify({priorId:String(prior.id),itemId,reference,responsibility:'PLATFORM',
      newRefundVnd:refundVnd,platformFundedVnd,cashServiceVnd:json(prior.evidence).cashServiceVnd??Number(prior.service_vnd),
      subsidyVnd:json(prior.evidence).subsidyVnd??0,items:json(prior.evidence).items??[]})});
  if(platformFundedVnd)await fundDemoRefund(tx,platform,book,{fromAccount:'PLATFORM_FUNDS',amountVnd:platformFundedVnd,
    reference:`PLATFORM:SETTLEMENT:${id}`,actorId:actor.id});
  return {settlementId:id,refundVnd,platformFundedVnd,itemId,responsibility:'PLATFORM'};
}
