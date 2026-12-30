import { randomBytes, randomUUID } from 'node:crypto';
import { AppError } from '../shared/errors.js';
import { digest, json } from '../services/models.js';
import { iso } from '../calendar/models.js';
import { postProviderReceipt,rematchProviderReceipt } from './ledger.js';
import { fulfillmentPolicyOf } from './fulfillment-policy.js';
import { activeAdjustment, activateAdjustment } from './adjustments.js';
import { finishVoucher,bookingVoucher } from './vouchers.js';

export const paymentPolicyOf = row => json(row?.terms_snapshot)?.contract?.providerPaymentPolicy;
const received = rows => rows.reduce((total,row)=>total+Number(row.received_vnd),0);
const applied = rows => rows.reduce((total,row)=>total+Number(row.applied_vnd),0);
const openStates = ['PENDING','CONFIRMED'];

export async function createProviderAttempt(tx,claim,{key,requestedVnd,mode='STANDARD'}){
  const prior=(await tx.providerIntents(claim.id)).find(row=>row.request_key===key);
  if(prior){
    if(prior.intent_mode!==mode)throw new AppError('IDEMPOTENCY_CONFLICT');
    return prior;
  }
  const id=await tx.createProviderIntent({claim_id:claim.id,source:claim.source,
    reference_code:`NEP${randomBytes(12).toString('hex').toUpperCase()}`,request_key:key,
    requested_vnd:requestedVnd,intent_mode:mode,expires_at:claim.expires_at});
  return tx.providerIntentById(id,claim.source);
}

export async function createCharge(tx,fields,{mode='STANDARD',attemptKey='initial'}={}){
  const prior=await tx.claimByKey(fields.source,fields.business_key);
  if(prior)return prior;
  const id=await tx.createPaymentClaim(fields);
  const claim=await tx.paymentClaim(id,fields.source);
  await createProviderAttempt(tx,claim,{key:attemptKey,requestedVnd:Number(claim.amount_vnd),mode});
  return claim;
}
async function bookingClaims(tx,row){
  const claims=await tx.bookingClaims(row.id,paymentPolicyOf(row).source);
  const result=[];
  for(const claim of claims){
    const adjustment=claim.purpose==='BOOKING_ADJUSTMENT'?await tx.adjustment(claim.id):null;
    result.push({claim,intents:await tx.providerIntents(claim.id),receipts:await tx.claimReceipts(claim.id),adjustment});
  }
  return result;
}
const activePurpose = row => row.status==='PENDING'?'BOOKING_ADVANCE':row.status==='CONFIRMED'?'BOOKING_BALANCE':null;
function eligible(row,claim,at,cancellation){
  return !cancellation&&claim.purpose===activePurpose(row)&&+at<+claim.expires_at&&
    (row.status!=='PENDING'||+at<+row.hold_expires_at);
}

export async function projectProviderPayment(tx,row,at,provider,cancellation){
  const policy=paymentPolicyOf(row);
  if(!policy)return null;
  const records=await bookingClaims(tx,row);
  const transfers=records.flatMap(record=>record.receipts);
  const totalVnd=Number(row.total_vnd),rawApplied=applied(records.filter(record=>!record.adjustment||record.adjustment.status==='APPLIED').flatMap(record=>record.receipts));
  const appliedVnd=Math.min(totalVnd,rawApplied),unappliedVnd=received(transfers)-applied(transfers);
  const liveChange=records.find(record=>record.adjustment?.status==='WAITING_PAYMENT');
  const activeChange=liveChange?await activeAdjustment(tx,row,liveChange.claim,at,cancellation):null;
  const intents=records.flatMap(({claim,intents,receipts,adjustment})=>intents.map(intent=>({
    id:String(intent.id),purpose:claim.purpose,referenceCode:intent.reference_code,
    requiredVnd:Number(intent.intent_mode==='FULL'?row.total_vnd:claim.amount_vnd),
    paidVnd:applied(receipts),expiresAt:iso(intent.expires_at),
    canApply:(policy.source!=='PLATFORM_VERIFIED'||String(intents.at(-1)?.id)===String(intent.id))&&
      (adjustment?String(activeChange?.claim_id)===String(claim.id):eligible(row,claim,at,cancellation)&&appliedVnd<totalVnd)&&+at<+intent.expires_at,
    mode:intent.intent_mode,
  })));
  return {mode:policy.source,totalVnd,appliedVnd,unappliedVnd,
    outstandingVnd:openStates.includes(row.status)?totalVnd-appliedVnd:0,
    needsReview:unappliedVnd>0||(!openStates.includes(row.status)&&row.status!=='COMPLETED'&&appliedVnd>0),
    instructions:provider?.source===policy.source&&(policy.source!=='PLATFORM_VERIFIED'||
      (provider.sync?.status==='HEALTHY'&&provider.accountId===policy.bankAccountId))?provider.instructions:null,
    ...(provider?.source===policy.source&&provider.sync?{sync:{...provider.sync}}:{}),
    ...(activeChange?{adjustment:{dueVnd:Number(liveChange.claim.amount_vnd)-applied(liveChange.receipts),
      totalVnd:Number(liveChange.claim.amount_vnd),paidVnd:applied(liveChange.receipts),expiresAt:iso(liveChange.claim.expires_at)}}:{}),
    intents,
    transactions:transfers.map(transfer=>({id:String(transfer.id),intentId:String(transfer.intent_id),
      receivedVnd:Number(transfer.received_vnd),appliedVnd:Number(transfer.applied_vnd),receivedAt:iso(transfer.provider_at)})),
  };
}

export async function openProviderAdvance(tx,row,at,{full=false,attemptKey='initial'}={}){
  const policy=paymentPolicyOf(row);
  const amount=full?Number(row.total_vnd):Number((BigInt(row.total_vnd)*BigInt(policy.advancePercent)+99n)/100n);
  const expiresAt=new Date(Math.min(+row.hold_expires_at,+at+policy.paymentMinutes*60000));
  const claim=await createCharge(tx,{source:policy.source,booking_id:row.id,household_id:row.household_id,
    business_key:`ADVANCE:${row.id}`,purpose:'BOOKING_ADVANCE',amount_vnd:amount,expires_at:expiresAt,policy_id:policy.id},
    {mode:full?'FULL':'STANDARD',attemptKey});
  await tx.shortenPaymentHold(row,expiresAt);
  return claim;
}

export async function bookingProviderAttempt(tx,row,input,at,cancellation){
  const records=await bookingClaims(tx,row);
  const key=input.idempotencyKey.toLowerCase();
  const existing=records.flatMap(record=>record.intents).find(intent=>intent.request_key===key);
  if(existing){
    if(existing.intent_mode!==input.mode)throw new AppError('IDEMPOTENCY_CONFLICT');
    return existing;
  }
  if(json(row.terms_snapshot)?.contract?.instantPaymentMode)throw new AppError('INVALID_STATE');
  const current=records.find(({claim})=>eligible(row,claim,at,cancellation));
  if(!current)throw new AppError('INVALID_STATE');
  const paid=applied(records.flatMap(record=>record.receipts));
  const remainder=Number(row.total_vnd)-paid;
  const mode=input.mode;
  if(remainder<=0||(mode==='FULL'&&row.status!=='PENDING'))throw new AppError('INVALID_STATE');
  return createProviderAttempt(tx,current.claim,{key,mode,requestedVnd:mode==='FULL'?remainder:
    Math.min(remainder,Math.max(0,Number(current.claim.amount_vnd)-applied(current.receipts)))});
}

export async function receiveProviderTransfer(tx,event,{intent=null,row=null,household=null,at,protectedHold=false,fee=null,debt=null}){
  if(+event.at>+at+60_000)throw new AppError('INVALID_REQUEST');
  const claim=intent?await tx.paymentClaim(intent.claim_id,event.source):null;
  const stamp=randomUUID();
  const eventHash=digest({code:event.code,amountVnd:event.amountVnd,bankReference:event.bankReference,
    providerAt:event.source==='DEMO'?null:iso(event.at),...(event.source==='PLATFORM_VERIFIED'?{accountId:event.accountId}:{})});
  const receipt=await tx.captureProviderReceipt({source:event.source,provider:event.provider,provider_tx_id:event.providerId,
    intent_id:intent?.id??null,event_hash:eventHash,ingest_key:stamp,bank_reference:event.bankReference,
    payment_code:event.code,received_vnd:event.amountVnd,disposition:'RECEIVED',provider_at:event.at,recorded_by:event.actorId});
  const rematch=receipt.ingest_key!==stamp&&event.source==='PLATFORM_VERIFIED'&&intent&&
    receipt.disposition==='UNMATCHED'&&receipt.intent_id===null&&receipt.payment_code===null&&Number(receipt.applied_vnd)===0&&
    receipt.event_hash===digest({code:null,amountVnd:event.amountVnd,bankReference:event.bankReference,
      providerAt:iso(event.at),accountId:event.accountId});
  if(receipt.ingest_key!==stamp&&!rematch){
    if(receipt.event_hash!==eventHash)throw new AppError('IDEMPOTENCY_CONFLICT');
    return {receiptId:String(receipt.id),applied:Number(receipt.applied_vnd),disposition:receipt.disposition,replayed:true};
  }
  let amount=0, disposition='UNMATCHED',previousPaid=0;
  let pendingAdjustment=null;
  const booking=row&&claim&&paymentPolicyOf(row)?.source===event.source;
  const feeClaim=claim?.purpose==='HOUSEHOLD_FEE'&&fee;
  const debtClaim=claim?.purpose==='DEBT_REPAYMENT'&&event.source==='DEMO'&&debt;
  if(booking||feeClaim||debtClaim){
    const lateAtBank=+event.at>=+intent.expires_at;
    const lateAtProcessing=+at>=+intent.expires_at;
    const timelyProtectedAdvance=booking&&protectedHold&&row.status==='PENDING'&&
      event.source==='PLATFORM_VERIFIED'&&claim.purpose==='BOOKING_ADVANCE'&&!lateAtBank;
    const late=lateAtBank||(lateAtProcessing&&!timelyProtectedAdvance);
    const startedBeforeIntent=event.source!=='DEMO'&&+event.at<+intent.created_at-1000;
    const activeHousehold=household?.approval_status==='APPROVED'&&!household?.archived_at;
    if(booking){
      const cancellation=(await tx.cancellations(row.id)).some(request=>request.status==='OPEN');
      const disputed=fulfillmentPolicyOf(row)&&(await tx.bookingDisputes(row.id)).some(dispute=>['OPEN','IN_REVIEW'].includes(dispute.status));
      if(claim.purpose==='BOOKING_ADJUSTMENT'){
        if(!late&&!startedBeforeIntent&&activeHousehold&&!disputed)
          pendingAdjustment=await activeAdjustment(tx,row,claim,at,cancellation);
        if(pendingAdjustment){
          previousPaid=applied(await tx.claimReceipts(claim.id));
          amount=Math.max(0,Math.min(event.amountVnd,Number(claim.amount_vnd)-previousPaid));
        }
      }else{
        const records=await bookingClaims(tx,row);
        previousPaid=applied(records.filter(record=>!record.adjustment||record.adjustment.status==='APPLIED').flatMap(record=>record.receipts));
        if(!late&&!startedBeforeIntent&&activeHousehold&&!disputed&&eligible(row,claim,timelyProtectedAdvance?event.at:at,cancellation)){
          const limitedAdvance=row.status==='PENDING'&&(json(row.terms_snapshot)?.contract?.instantPaymentMode||
            (event.source==='PLATFORM_VERIFIED'&&intent.intent_mode!=='FULL'));
          const ceiling=limitedAdvance
            ? Number(claim.amount_vnd) : Number(row.total_vnd);
          amount=Math.max(0,Math.min(event.amountVnd,ceiling-previousPaid));
        }
      }
    }else if(debtClaim){
      if(!late)amount=Math.min(event.amountVnd,await debt.cap(claim));
    }else if(!late&&!startedBeforeIntent&&activeHousehold&&await fee.canApply(tx,claim,at)){
      previousPaid=applied(await tx.claimReceipts(claim.id));
      amount=Math.min(event.amountVnd,Number(claim.amount_vnd)-previousPaid);
    }
    disposition=amount?(amount<event.amountVnd?'EXCESS':'APPLIED'):late?'LATE':'INELIGIBLE';
  }
  const subject=booking?`BOOKING:${row.id}`:(feeClaim||debtClaim)?`HOUSEHOLD:${claim.household_id}`:'UNMATCHED';
  const book=await tx.providerFinanceBook({source:event.source,subject,bookingId:booking?row.id:null,
    householdId:(feeClaim||debtClaim)?claim.household_id:null,policyId:booking?claim.policy_id:null});
  if(rematch){
    await rematchProviderReceipt(tx,book,receipt,(pendingAdjustment||debtClaim)?0:amount,feeClaim?'PLATFORM_FEE':'PENDING_SERVICE');
    await tx.matchProviderReceipt(receipt.id,intent.id,event.code,eventHash,stamp);
  }else{
    await postProviderReceipt(tx,book,receipt,(pendingAdjustment||debtClaim)?0:amount,feeClaim?'PLATFORM_FEE':'PENDING_SERVICE');
  }
  await tx.completeProviderReceipt(receipt.id,book.id,amount,disposition);
  if(debtClaim&&amount>0)await debt.apply(receipt,book,amount);
  if(pendingAdjustment&&amount>0&&previousPaid+amount===Number(claim.amount_vnd)){
    await activateAdjustment(tx,row,claim,pendingAdjustment,book,at,event.actorId);
  }
  if(booking&&amount>0&&row.status==='PENDING'&&previousPaid+amount>=Number(claim.amount_vnd)){
    const reason=intent.intent_mode==='FULL'?'Đã xác thực thanh toán toàn bộ':'Đã xác thực đủ khoản thanh toán trước';
    await tx.transition(row,'CONFIRMED',reason,at);
    if(event.source==='PLATFORM_VERIFIED')await finishVoucher(tx,row,{discountVnd:bookingVoucher(row)?.discountVnd??0});
    await tx.history(row.household_id,row.id,'PENDING','CONFIRMED',null,'SYSTEM',reason);
    const remainder=Number(row.total_vnd)-previousPaid-amount;
    if(remainder)await createCharge(tx,{source:event.source,booking_id:row.id,household_id:row.household_id,
      purpose:'BOOKING_BALANCE',business_key:`BALANCE:${row.id}`,amount_vnd:remainder,
      policy_id:claim.policy_id,expires_at:row.first_starts_at});
  }
  if(feeClaim&&amount>0&&previousPaid+amount===Number(claim.amount_vnd))await fee.activate(tx,claim,at);
  return {receiptId:String(receipt.id),applied:amount,disposition,replayed:false};
}
