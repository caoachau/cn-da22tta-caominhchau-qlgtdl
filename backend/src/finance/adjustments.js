import { recordObligation } from './ledger.js';
import { json } from '../services/models.js';

export async function activeAdjustment(tx,row,claim,at,cancellation){
  if(!claim||cancellation||row.status!=='CONFIRMED'||+at>=+claim.expires_at)return null;
  const progress=await tx.fulfillment(row.id);
  if(!progress||progress.no_show_at)return null;
  const change=await tx.adjustment(claim.id);
  if(!change||change.status!=='WAITING_PAYMENT'||String(change.old_set_id)!==String(row.current_reservation_set_id))return null;
  const set=await tx.bookingSet(change.new_set_id);
  const supplement=json(set?.terms_snapshot)?.inServiceSupplement;
  if(supplement){
    if(!progress.checked_in_at||progress.customer_confirmed_at||progress.household_confirmed_at||progress.review_opened_at||
       +at>=+row.last_ends_at||+at>=+set.first_starts_at||Number(row.total_vnd)!==supplement.baseTotalVnd)return null;
  }else if(progress.checked_in_at||+at>=+row.first_starts_at)return null;
  return set?.status==='HELD'&&!set.released_at&&+at<+set.expires_at?change:null;
}

async function postAdjustment(tx,claim,amount,book,account,actorId){
  if(!amount)return;
  const reference=`ADJUSTMENT_PAYMENT:${claim.id}`;
  await recordObligation(tx,book.id,{from:'UNALLOCATED',to:account,amountVnd:amount,
    reference,eventKey:`${reference}:${account}`,actorId,
    reason:account==='REFUND_DUE'?'Phương án không có hiệu lực, xác định nghĩa vụ hoàn khoản bổ sung':'Đã đủ khoản bổ sung và áp dụng phương án'});
}

export async function activateAdjustment(tx,row,claim,change,book,at,actorId){
  await postAdjustment(tx,claim,Number(claim.amount_vnd),book,'PENDING_SERVICE',actorId);
  await tx.applyAdjustment(row,change,at);
  await tx.history(row.household_id,row.id,'CONFIRMED','CONFIRMED',null,'SYSTEM','Áp dụng phương án đã thanh toán đủ chênh lệch');
}

export async function abandonAdjustments(tx,row,at,{force=false}={}){
  const source=json(row.terms_snapshot).contract.providerPaymentPolicy.source;
  for(const change of await tx.openAdjustments(row.id)){
    const claim=await tx.paymentClaim(change.claim_id,source);
    if(!force&&await activeAdjustment(tx,row,claim,at,false))continue;
    const paid=(await tx.claimReceipts(claim.id)).reduce((sum,receipt)=>sum+Number(receipt.applied_vnd),0);
    const book=paid?await tx.bookForBooking(row.id,source,true):null;
    await postAdjustment(tx,claim,paid,book,'REFUND_DUE',null);
    if(paid)await tx.addObligationDecision({booking_id:row.id,book_id:book.id,decision_key:`abandoned:${claim.id}`,cause:'ADJUSTMENT',
      basis_at:at,refund_vnd:paid,compensation_vnd:0,details:JSON.stringify({claimId:String(claim.id),proposalId:String(change.proposal_id)})});
    await tx.resolveAdjustment(claim.id,'ABANDONED',at);
    if(!force)await tx.expireAdjustmentSet(change,at);
  }
}
