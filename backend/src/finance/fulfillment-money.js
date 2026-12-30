import { AppError } from '../shared/errors.js';
import { json } from '../services/models.js';
import { iso } from '../calendar/models.js';
import { financeLedgerOf, recordObligation, releaseObligation } from './ledger.js';
import { paymentPolicyOf } from './payments.js';
import { cancellationAmounts, fulfillmentPolicyOf } from './fulfillment-policy.js';
import { reverseSettledService, settlePlatformRefund } from './settlement.js';
import { finishVoucher } from './vouchers.js';

export const activeDispute = dispute => ['OPEN','IN_REVIEW'].includes(dispute.status);
export async function assertNoDispute(tx,row){
  if((await tx.bookingDisputes(row.id)).some(activeDispute))throw new AppError('BOOKING_DISPUTED');
}
export async function fulfillmentLedger(tx,row){
  const source=paymentPolicyOf(row)?.source;
  const book=source?await tx.bookForBooking(row.id,source,true):null;
  const accounts=book?(await financeLedgerOf(tx,book)).accounts:{};
  return {book,accounts};
}

async function move(tx,book,{from,to,amountVnd,reference,actorId,reason}){
  if(amountVnd>0)await recordObligation(tx,book.id,{from,to,amountVnd,reference,reason,
    eventKey:`${reference}:${from}:${to}`,actorId});
}

export async function createCancellationObligation(tx,row,{cause,basis,actorId=null,key}){
  const policy=fulfillmentPolicyOf(row);
  const pickup=row.order_kind==='PRODUCT'&&paymentPolicyOf(row);
  if(!policy&&!pickup)return;
  await assertNoDispute(tx,row);
  if(await tx.obligationDecision(row.id,key))return;
  await finishVoucher(tx,row,{actorId});
  const {book,accounts}=await fulfillmentLedger(tx,row);
  const availableVnd=accounts.PENDING_SERVICE??0;
  const amounts=pickup?{rate:0,guaranteeVnd:0,refundVnd:availableVnd,compensationVnd:0}:cancellationAmounts({policy,totalVnd:Number(row.total_vnd),availableVnd,at:basis,startsAt:row.first_starts_at,cause});
  const reference=`OBLIGATION:${row.id}:${key}`,from='PENDING_SERVICE';
  await move(tx,book,{from,to:'REFUND_DUE',amountVnd:amounts.refundVnd,reference,actorId,reason:'Nghĩa vụ hoàn do đơn không được phục vụ'});
  await move(tx,book,{from,to:'HOUSEHOLD_DUE',amountVnd:amounts.compensationVnd,reference,actorId,reason:'Bồi hoàn theo chính sách hủy. Phí giao dịch bằng 0'});
  await tx.addObligationDecision({booking_id:row.id,book_id:book?.id??null,actor_id:actorId,decision_key:key,cause,
    basis_at:basis,refund_vnd:amounts.refundVnd,compensation_vnd:amounts.compensationVnd,
    details:JSON.stringify({policyId:policy?.id??paymentPolicyOf(row).id,...amounts,transactionFeeVnd:0})});
}

export async function recordAdjustmentRefund(tx,row,{newTotalVnd,proposalId,actorId,at}){
  const decrease=Number(row.total_vnd)-newTotalVnd;
  if(decrease<0)throw new AppError('FINANCIAL_CONFLICT');
  if(!decrease)return;
  await assertNoDispute(tx,row);
  const {book,accounts}=await fulfillmentLedger(tx,row);
  if((accounts.PENDING_SERVICE??0)<decrease)throw new AppError('FINANCIAL_CONFLICT');
  const reference=`ADJUSTMENT:${proposalId}`;
  await move(tx,book,{from:'PENDING_SERVICE',to:'REFUND_DUE',amountVnd:decrease,reference,actorId,
    reason:'Chênh lệch giảm giá của phương án đã chấp thuận'});
  await tx.addObligationDecision({booking_id:row.id,book_id:book.id,actor_id:actorId,decision_key:`change:${proposalId}`,
    cause:'ADJUSTMENT',basis_at:at,refund_vnd:decrease,compensation_vnd:0,
    details:JSON.stringify({previousTotalVnd:Number(row.total_vnd),newTotalVnd,proposalId})});
}

export async function resolveUnallocatedReceipt(tx,state,input){
  const {row,at,actor}=state;
  await assertNoDispute(tx,row);
  const {book,accounts}=await fulfillmentLedger(tx,row);
  const receipt=await tx.matchedBookingReceipt(input.receiptId,row.id,paymentPolicyOf(row).source);
  if(!receipt||!book||String(receipt.book_id)!==String(book.id))throw new AppError('NOT_FOUND');
  const key=`unallocated:${receipt.id}`;
  const prior=await tx.obligationDecision(row.id,key);
  if(prior)return obligationOf(prior);
  const refund=Number(receipt.received_vnd)-Number(receipt.applied_vnd);
  if(refund<=0||refund>(accounts.UNALLOCATED??0))throw new AppError('FINANCIAL_CONFLICT');
  await move(tx,book,{from:'UNALLOCATED',to:'REFUND_DUE',amountVnd:refund,reference:`UNALLOCATED:${receipt.id}`,actorId:actor.id,
    reason:'Tiền chưa phân bổ có căn cứ hoàn về nguồn giao dịch gốc'});
  await tx.addObligationDecision({booking_id:row.id,book_id:book.id,decision_key:key,actor_id:actor.id,cause:'UNALLOCATED',
    basis_at:at,refund_vnd:refund,compensation_vnd:0,details:JSON.stringify({receiptId:input.receiptId,reason:input.reason})});
  return obligationOf(await tx.obligationDecision(row.id,key));
}

export async function projectCancellation(tx,row,at){
  const policy=fulfillmentPolicyOf(row);
  if(!policy)return null;
  const request=(await tx.cancellations(row.id)).find(item=>item.status==='OPEN');
  if(!request&&(!['PENDING','CONFIRMED'].includes(row.status)||+at>=+row.first_starts_at))return null;
  const {accounts}=await fulfillmentLedger(tx,row);
  if(accounts.DISPUTED>0)return null;
  return cancellationAmounts({policy,totalVnd:Number(row.total_vnd),availableVnd:accounts.PENDING_SERVICE??0,
    at:request?.created_at??at,startsAt:row.first_starts_at,cause:'CUSTOMER'});
}

const lockableAccounts=['PENDING_SERVICE','HOUSEHOLD_DUE','REFUND_DUE'];

export async function releaseOrderFunding(tx,order,lines,actorId){
  for(const line of lines){
    const released=await releaseObligation(tx,line.book_id,line.reservation_id,actorId);
    if(released.replayed)continue;
    const dispute=(await tx.bookingDisputes(line.booking_id)).find(activeDispute);
    if(!dispute)continue;
    if(String(dispute.book_id)!==String(line.book_id))throw new AppError('FINANCIAL_CONFLICT');
    const from=order.kind==='PAYOUT'?'HOUSEHOLD_DUE':'REFUND_DUE',locked=json(dispute.locked_funds);
    const item=dispute.item_id?await tx.disputedItemValue(dispute.item_id):null;
    if(dispute.item_id&&!item)throw new AppError('FINANCIAL_CONFLICT');
    const inDispute=Object.values(locked).reduce((sum,amount)=>sum+amount,0);
    const limit=item?Math.max(0,Number(item.total_vnd)-inDispute):Number(line.amount_vnd);
    const amountVnd=Math.min(limit,Number(line.amount_vnd));
    if(!amountVnd)continue;
    const book=await tx.financeBook(line.book_id,true);
    await move(tx,book,{from,to:'DISPUTED',amountVnd,reference:`DISPUTE:${dispute.complaint_id}:ORDER:${order.id}`,
      reason:'Tạm giữ khoản được bỏ dành từ lệnh chi',actorId});
    await tx.updateDisputeFunds(dispute.complaint_id,{...locked,[from]:(locked[from]??0)+amountVnd});
  }
}

export async function openBookingDispute(tx,row,{actorId,item,kind,subject,description,requestedResolution}){
  await assertNoDispute(tx,row);
  const {book,accounts}=await fulfillmentLedger(tx,row);
  const complaintId=await tx.newBookingComplaint({household_id:row.household_id,booking_id:row.id,
    reported_by:actorId,subject,description});
  let limit=item?Number(item.total_vnd):Number.MAX_SAFE_INTEGER;
  const locked={};
  for(const from of lockableAccounts){
    const amountVnd=Math.min(limit,accounts[from]??0);
    if(amountVnd){
      locked[from]=amountVnd;
      limit-=amountVnd;
      await move(tx,book,{from,to:'DISPUTED',amountVnd,reference:`DISPUTE:${complaintId}`,actorId,reason:'Tạm giữ tiền theo phạm vi phản ánh'});
    }
  }
  await tx.addDispute({complaint_id:complaintId,booking_id:row.id,item_id:item?.id??null,issue_type:kind,
    requested_resolution:requestedResolution,book_id:book?.id??null,locked_funds:JSON.stringify(locked)});
  for(const order of await tx.outboundActiveForDispute(row.id)){
    const status=order.status==='READY'?'BLOCKED':['EXECUTING','RECONCILING'].includes(order.status)?'UNKNOWN':order.status;
    if(status===order.status)continue;
    await tx.setOutboundStatus(order.id,status);
    await tx.addOutboundEvent({order_id:order.id,actor_id:actorId,event_type:status,reason:`Phản ánh #${complaintId}`});
  }
  return complaintId;
}

export async function resolveBookingDispute(tx,state,dispute,input,{canAdjustSettlement=false}={}){
  const {row,actor,at}=state;
  const {book}=await fulfillmentLedger(tx,row);
  const locked=json(dispute.locked_funds);
  if(dispute.book_id&&String(book?.id)!==String(dispute.book_id))throw new AppError('FINANCIAL_CONFLICT');
  const reference=`DISPUTE:${dispute.complaint_id}:RESOLVE`;
  const settlement=book?(await tx.settlements(row.id)).at(-1):null;
  if(book?.source==='PLATFORM_VERIFIED'&&settlement&&input.decision!=='RESTORE'){
    // A settled production order needs an approved source of funds and debt policy.
    throw new AppError('REFUND_POLICY_REQUIRED');
  }
  const previous=book?.source==='DEMO'?settlement:null;
  const platformDecision=input.responsibility==='PLATFORM'&&input.decision!=='RESTORE';
  if(platformDecision&&!previous)throw new AppError('INVALID_STATE');
  const priorPlatform=previous?(await tx.obligationDecisions(row.id)).filter(decision=>decision.cause==='PLATFORM_REFUND'):[];
  const platformPaid=priorPlatform.reduce((sum,decision)=>sum+Number(decision.refund_vnd),0);
  const platformPaidForItem=priorPlatform.filter(decision=>String(json(decision.details)?.itemId)===String(dispute.item_id))
    .reduce((sum,decision)=>sum+Number(decision.refund_vnd),0);
  const evidence=previous?json(previous.evidence):null;
  const item=evidence&&dispute.item_id?evidence.items?.find(item=>item.itemId===String(dispute.item_id)):null;
  const itemValue=dispute.item_id?(item?.cashServiceVnd??item?.serviceVnd??0):null;
  const affected=previous?Math.max(0,Math.min((evidence.cashServiceVnd??Number(previous.service_vnd))-platformPaid,itemValue==null?Infinity:itemValue-platformPaidForItem)):
    locked.PENDING_SERVICE??0;
  const refund=input.decision==='FULL_REFUND'?affected:input.decision==='PARTIAL_REFUND'?input.refundVnd:0;
  if(input.decision!=='RESTORE'&&refund<=0)throw new AppError('FINANCIAL_CONFLICT');
  if(refund>affected||(input.decision==='PARTIAL_REFUND'&&(refund<=0||refund>=affected)))throw new AppError('FINANCIAL_CONFLICT');
  if(previous&&refund){
    if(!canAdjustSettlement)throw new AppError('FORBIDDEN');
    for(const order of await tx.outboundActiveForDispute(row.id)){
      if(order.claimed_at&&(await tx.mockOutbound(order.id))?.outcome!=='FAILED')throw new AppError('INVALID_STATE');
      for(const line of await tx.outboundLines(order.id)){
        if(String(line.booking_id)===String(row.id))await releaseObligation(tx,line.book_id,line.reservation_id,actor.id);
        else await releaseOrderFunding(tx,order,[line],actor.id);
      }
      const status=order.claimed_at?'FAILED':'CANCELLED';
      await tx.setOutboundStatus(order.id,status);
      await tx.addOutboundEvent({order_id:order.id,actor_id:actor.id,event_type:status,reason:`Phân bổ lại khi xử lý phản ánh #${dispute.complaint_id}`});
    }
  }
  const restore=previous?locked:{...locked,PENDING_SERVICE:affected-refund,REFUND_DUE:(locked.REFUND_DUE??0)+refund};
  for(const [to,amountVnd] of Object.entries(restore)){
    await move(tx,book,{from:'DISPUTED',to,amountVnd,reference,actorId:actor.id,reason:'Giải quyết và phân bổ khoản tạm giữ'});
  }
  const adjustment=platformDecision?settlePlatformRefund:reverseSettledService;
  const replacement=previous&&refund?await adjustment(tx,state,book,previous,refund,{reference,reason:input.reason,itemId:dispute.item_id}):null;
  if(refund)await tx.addObligationDecision({booking_id:row.id,book_id:book.id,actor_id:actor.id,
    decision_key:`dispute:${dispute.complaint_id}`,cause:platformDecision?'PLATFORM_REFUND':'DISPUTE',basis_at:at,refund_vnd:refund,
    compensation_vnd:0,details:JSON.stringify({complaintId:String(dispute.complaint_id),decision:input.decision,...(replacement??{})})});
  await tx.decideDispute(dispute.complaint_id,actor.id,input.decision,input.reason,at);
}

export const obligationOf=entry=>({id:String(entry.id),cause:entry.cause,basisAt:iso(entry.basis_at),recordedAt:iso(entry.created_at),
  refundVnd:Number(entry.refund_vnd),compensationVnd:Number(entry.compensation_vnd)});
