import { randomBytes } from 'node:crypto';
import { AppError } from '../shared/errors.js';
import { digest, json } from '../services/models.js';
import { iso } from '../calendar/models.js';

export const financeAccounts = [
  'UNALLOCATED', 'PENDING_SERVICE', 'REFUND_DUE', 'HOUSEHOLD_DUE', 'DISPUTED',
  'PLATFORM_FEE', 'DEBT', 'PLATFORM_FUNDS', 'REFUND_RESERVED', 'PAYOUT_RESERVED',
  'REFUND_SENT', 'PAYOUT_SENT', 'TREASURY_OUT',
  'PROMOTION_RESERVED','VOUCHER_CREDIT',
];

const maxVnd=999_999_999_999_999n;
const reservationAccounts={REFUND:['REFUND_DUE','REFUND_RESERVED'],PAYOUT:['HOUSEHOLD_DUE','PAYOUT_RESERVED']};
const bookingObligations=new Set(['UNALLOCATED','PENDING_SERVICE','REFUND_DUE','HOUSEHOLD_DUE','DISPUTED','PLATFORM_FEE']);

export function ledgerBalances(postings) {
  const balances=new Map();
  for(const posting of postings){
    const amount=BigInt(posting.amount_vnd);
    balances.set(posting.from_account,(balances.get(posting.from_account)??0n)-amount);
    balances.set(posting.to_account,(balances.get(posting.to_account)??0n)+amount);
  }
  return balances;
}

// A journal row is an atomic equal debit and credit. A book row is the lock
// for all allocations and reservations against that source and subject.
async function transfer(tx,book,input) {
  const {from,to,reference,reason,eventKey,actorId=null}=input;
  const amount=BigInt(input.amountVnd);
  if(amount<=0n||amount>maxVnd||from===to)throw new AppError('FINANCIAL_CONFLICT');
  const postings=await tx.journal(book.id,true);
  const prior=postings.find(entry=>entry.event_key===eventKey);
  if(prior){
    if(prior.from_account!==from||prior.to_account!==to||BigInt(prior.amount_vnd)!==amount||
      prior.source_reference!==reference||prior.reason!==reason)throw new AppError('IDEMPOTENCY_CONFLICT');
    return String(prior.id);
  }
  const balances=ledgerBalances(postings);
  const available=balances.get(from)??0n;
  const contraInput=['FUNDING_INPUT','DEBT_CONTROL','TREASURY_INPUT'].includes(from);
  if((contraInput?amount-available>maxVnd:amount>available)||amount+(balances.get(to)??0n)>maxVnd){
    throw new AppError('FINANCIAL_CONFLICT');
  }
  return tx.addPosting({book_id:book.id,event_key:eventKey,from_account:from,to_account:to,
    amount_vnd:String(amount),source_reference:reference,reason,actor_user_id:actorId});
}

export async function postDemoReceipt(tx,booking,receipt) {
  const snapshot=json(booking.terms_snapshot)?.contract?.financePolicy;
  let book=await tx.bookForBooking(booking.id,'DEMO',true);
  if(!book){
    await tx.createBook({booking_id:booking.id,source:'DEMO',subject_ref:`BOOKING:${booking.id}`,
      policy_id:snapshot?.id??null});
    book=await tx.bookForBooking(booking.id,'DEMO',true);
  }
  const reference=`DEMO_TRANSFER:${receipt.id}`;
  await transfer(tx,book,{from:'FUNDING_INPUT',to:'UNALLOCATED',amountVnd:receipt.received_vnd,
    eventKey:`${reference}:RECEIVED`,reference,reason:'Ghi nhận tiền đến mô phỏng',actorId:receipt.recorded_by});
  if(BigInt(receipt.applied_vnd)>0n){
    await transfer(tx,book,{from:'UNALLOCATED',to:'PENDING_SERVICE',amountVnd:receipt.applied_vnd,
      eventKey:`${reference}:APPLIED`,reference,reason:'Phân bổ tiền mô phỏng vào đơn',actorId:receipt.recorded_by});
  }
  return book;
}

export async function postProviderReceipt(tx,book,receipt,appliedVnd,account){
  const reference=`PROVIDER_RECEIPT:${receipt.id}`;
  await transfer(tx,book,{from:'FUNDING_INPUT',to:'UNALLOCATED',amountVnd:receipt.received_vnd,
    reference,eventKey:`${reference}:RECEIVED`,reason:'Ghi nhận tiền vào từ nhà cung cấp',actorId:receipt.recorded_by});
  if(appliedVnd>0){
    await transfer(tx,book,{from:'UNALLOCATED',to:account,amountVnd:appliedVnd,
      reference,eventKey:`${reference}:APPLIED`,reason:'Phân bổ vào nghĩa vụ thanh toán',actorId:receipt.recorded_by});
  }
}

export async function rematchProviderReceipt(tx,book,receipt,appliedVnd,account){
  const previous=await tx.financeBook(receipt.book_id,true);
  if(!previous||previous.source!==book.source||previous.subject_ref!=='UNMATCHED')throw new AppError('FINANCIAL_CONFLICT');
  const reference=`PROVIDER_RECEIPT:${receipt.id}:REMATCH`;
  const reason=`Ghép lại giao dịch đã xác thực; dấu vết gốc ${receipt.event_hash}`;
  await transfer(tx,previous,{from:'UNALLOCATED',to:'TREASURY_OUT',amountVnd:receipt.received_vnd,
    reference,eventKey:`${reference}:OUT`,reason});
  await transfer(tx,book,{from:'TREASURY_INPUT',to:'PLATFORM_FUNDS',amountVnd:receipt.received_vnd,
    reference,eventKey:`${reference}:IN`,reason});
  await transfer(tx,book,{from:'PLATFORM_FUNDS',to:'UNALLOCATED',amountVnd:receipt.received_vnd,
    reference,eventKey:`${reference}:ALLOCATE`,reason});
  if(appliedVnd>0)await transfer(tx,book,{from:'UNALLOCATED',to:account,amountVnd:appliedVnd,
    reference,eventKey:`${reference}:APPLIED`,reason});
}

// Internal command for later adjudication/settlement services. There is no API
// for granting a new entitlement based on an administrator-entered amount.
export async function recordObligation(tx,bookId,input){
  const book=await tx.financeBook(bookId,true);
  if(!book)throw new AppError('NOT_FOUND');
  if(!book.booking_id||!bookingObligations.has(input.from)||!bookingObligations.has(input.to)){
    throw new AppError('INVALID_REQUEST');
  }
  return transfer(tx,book,input);
}

// Trusted inputs for the demo accounting foundation. These commands carry a
// reference to the source decision and never expose a funding or debt API.
export async function recordDemoCapital(tx,input){
  const book=await tx.demoCapitalBook();
  await transfer(tx,book,{...input,from:'FUNDING_INPUT',to:'PLATFORM_FUNDS'});
  return book;
}

export async function recordDemoDebt(tx,bookId,input){
  const book=await tx.financeBook(bookId,true);
  if(!book||book.source!=='DEMO'||!book.booking_id)throw new AppError('NOT_FOUND');
  return transfer(tx,book,{...input,from:'DEBT_CONTROL',to:'DEBT'});
}

export async function reserveObligation(tx,bookId,input,actorId) {
  const book=await tx.financeBook(bookId,true);
  if(!book)throw new AppError('NOT_FOUND');
  if(!Object.hasOwn(reservationAccounts,input.kind)||!['DEMO','PLATFORM_VERIFIED'].includes(book.source)||!book.booking_id)throw new AppError('INVALID_REQUEST');
  const accounts=reservationAccounts[input.kind];
  const requestHash=digest({kind:input.kind,amountVnd:input.amountVnd});
  const saved=await tx.financeReservationByKey(book.id,input.idempotencyKey);
  if(saved){
    if(saved.request_hash!==requestHash)throw new AppError('IDEMPOTENCY_CONFLICT');
    return {reservation:reservationOf(saved),replayed:true};
  }
  const reference=`FDR-${randomBytes(12).toString('hex').toUpperCase()}`;
  const [from,to]=accounts;
  await transfer(tx,book,{from,to,amountVnd:input.amountVnd,eventKey:`${reference}:RESERVE`,reference,
    reason:'Dành tiền cho lệnh chi',actorId});
  await tx.createFinanceReservation({book_id:book.id,kind:input.kind,reservation_code:reference,
    amount_vnd:input.amountVnd,request_key:input.idempotencyKey,request_hash:requestHash,created_by:actorId});
  return {reservation:reservationOf(await tx.financeReservationByKey(book.id,input.idempotencyKey)),replayed:false};
}

export async function releaseObligation(tx,bookId,reservationId,actorId) {
  const book=await tx.financeBook(bookId,true);
  if(!book)throw new AppError('NOT_FOUND');
  const row=await tx.financeReservation(book.id,reservationId,true);
  if(!row||!['DEMO','PLATFORM_VERIFIED'].includes(book.source))throw new AppError('NOT_FOUND');
  if(row.spent_at)throw new AppError('INVALID_STATE');
  if(row.released_at)return {reservation:reservationOf(row),replayed:true};
  const [to,from]=reservationAccounts[row.kind];
  await transfer(tx,book,{from,to,amountVnd:row.amount_vnd,eventKey:`${row.reservation_code}:RELEASE`,
    reference:row.reservation_code,reason:'Giải phóng khoản dành cho lệnh chi',actorId});
  await tx.releaseFinanceReservation(row.id,actorId);
  return {reservation:reservationOf(await tx.financeReservation(book.id,row.id,true)),replayed:false};
}

export async function spendObligation(tx,bookId,reservationId,actorId){
  const book=await tx.financeBook(bookId,true);
  const row=await tx.financeReservation(bookId,reservationId,true);
  if(!['DEMO','PLATFORM_VERIFIED'].includes(book?.source)||!row||row.released_at)throw new AppError('FINANCIAL_CONFLICT');
  if(row.spent_at)return;
  await transfer(tx,book,{from:reservationAccounts[row.kind][1],to:`${row.kind}_SENT`,amountVnd:row.amount_vnd,
    eventKey:`${row.reservation_code}:SPENT`,reference:row.reservation_code,reason:book.source==='DEMO'?'Đã đối chiếu chuyển tiền mô phỏng':'Đã đối soát giao dịch tiền ra qua SePay',actorId});
  await tx.spendFinanceReservation(row.id);
}

export async function fundDemoRefund(tx,from,to,{fromAccount,amountVnd,reference,actorId}){
  if(from.source!=='DEMO'||to.source!=='DEMO'||!to.booking_id||String(from.id)===String(to.id))throw new AppError('FINANCIAL_CONFLICT');
  if(fromAccount==='PLATFORM_FUNDS'&&from.subject_ref!=='PLATFORM')throw new AppError('FINANCIAL_CONFLICT');
  await transfer(tx,from,{from:fromAccount,to:'TREASURY_OUT',amountVnd,reference,eventKey:`${reference}:OUT`,
    reason:'Cấp nguồn cho nghĩa vụ hoàn mô phỏng',actorId});
  await transfer(tx,to,{from:'TREASURY_INPUT',to:'REFUND_DUE',amountVnd,reference,eventKey:`${reference}:IN`,
    reason:'Nhận nguồn cho nghĩa vụ hoàn mô phỏng',actorId});
}

export async function holdDemoVoucher(tx,bookingId,amountVnd,actorId){
  const platform=await tx.demoCapitalBook(),reference=`VOUCHER:${bookingId}`;
  await transfer(tx,platform,{from:'PLATFORM_FUNDS',to:'PROMOTION_RESERVED',amountVnd,reference,eventKey:`${reference}:HOLD`,
    reason:'Dành vốn riêng cho mã ưu đãi Mock',actorId});
}

export async function closeDemoVoucher(tx,bookingId,book,reservedVnd,spentVnd,actorId){
  if(spentVnd<0||spentVnd>reservedVnd||(spentVnd>0&&(!book?.booking_id||book.source!=='DEMO'||String(book.booking_id)!==String(bookingId)))){
    throw new AppError('FINANCIAL_CONFLICT');
  }
  const platform=await tx.demoCapitalBook(),reference=`VOUCHER:${bookingId}`;
  if(reservedVnd>spentVnd)await transfer(tx,platform,{from:'PROMOTION_RESERVED',to:'PLATFORM_FUNDS',amountVnd:reservedVnd-spentVnd,
    eventKey:`${reference}:RELEASE`,reference,reason:'Trả lại nguồn ưu đãi Mock không sử dụng',actorId});
  if(spentVnd>0){
    await transfer(tx,platform,{from:'PROMOTION_RESERVED',to:'TREASURY_OUT',amountVnd:spentVnd,reference,
      eventKey:`${reference}:OUT`,reason:'Tài trợ phần dịch vụ đủ căn cứ',actorId});
    await transfer(tx,book,{from:'TREASURY_INPUT',to:'VOUCHER_CREDIT',amountVnd:spentVnd,reference,
      eventKey:`${reference}:IN`,reason:'Cấp nguồn ưu đãi từ vốn riêng Mock',actorId});
  }
}

export async function allocateDemoVoucher(tx,book,from,amountVnd,reference,actorId){
  if(book.source!=='DEMO'||!book.booking_id||!['PLATFORM_FEE','HOUSEHOLD_DUE'].includes(from))throw new AppError('FINANCIAL_CONFLICT');
  if(amountVnd>0)await transfer(tx,book,{from:'VOUCHER_CREDIT',to:from,amountVnd,reference,eventKey:`${reference}:VOUCHER:${from}`,
    reason:'Quyết toán nguồn tài trợ ưu đãi Mock',actorId});
}

export async function recoverDemoDebt(tx,book,input){
  if(book.source!=='DEMO'||!book.booking_id)throw new AppError('FINANCIAL_CONFLICT');
  return transfer(tx,book,{...input,from:'DEBT',to:'DEBT_CONTROL'});
}

export async function replenishDemoReserve(tx,from,target,{fromAccount,amountVnd,reference,actorId}){
  if(from.source!=='DEMO'||target.source!=='DEMO'||target.subject_ref!=='PLATFORM'||String(from.id)===String(target.id))throw new AppError('FINANCIAL_CONFLICT');
  await transfer(tx,from,{from:fromAccount,to:'TREASURY_OUT',amountVnd,reference,eventKey:`${reference}:OUT`,
    reason:'Thu hồi nguồn dự phòng mô phỏng',actorId});
  await transfer(tx,target,{from:'TREASURY_INPUT',to:'PLATFORM_FUNDS',amountVnd,reference,eventKey:`${reference}:IN`,
    reason:'Khôi phục nguồn dự phòng đã ứng hoàn',actorId});
}

function reservationOf(row) {
  return {id:String(row.id),code:row.reservation_code,kind:row.kind,amountVnd:Number(row.amount_vnd),
    status:row.spent_at?'SPENT':row.released_at?'RELEASED':'RESERVED',createdAt:iso(row.created_at),releasedAt:iso(row.released_at)};
}

export async function financeLedgerOf(tx,book) {
  const postings=await tx.journal(book.id,true);
  const balances=ledgerBalances(postings);
  const accounts=Object.fromEntries(financeAccounts.map(account=>[account,Number(balances.get(account)??0n)]));
  const receivedVnd=Number(-(balances.get('FUNDING_INPUT')??0n));
  return {source:book.source,bookId:String(book.id),subjectReference:book.subject_ref,receivedVnd,accounts,
    ...(book.policy_id?{policyId:String(book.policy_id)}:{}),
    postings:postings.map(posting=>({id:String(posting.id),from:posting.from_account,to:posting.to_account,
      amountVnd:Number(posting.amount_vnd),reference:posting.source_reference,reason:posting.reason,
      actorId:posting.actor_user_id?String(posting.actor_user_id):null,createdAt:iso(posting.created_at)})),
    reservations:(await tx.financeReservations(book.id,true)).map(reservationOf)};
}
