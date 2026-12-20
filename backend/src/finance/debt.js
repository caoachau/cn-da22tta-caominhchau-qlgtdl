import { z } from 'zod';
import { AppError } from '../shared/errors.js';
import { databaseIdSchema as id } from '../shared/validation.js';
import { iso } from '../calendar/models.js';
import { assertNoDispute } from './fulfillment-money.js';
import { financeLedgerOf, fundDemoRefund, recoverDemoDebt, replenishDemoReserve } from './ledger.js';
import { createCharge, receiveProviderTransfer } from './payments.js';
import { demoBookingBook,platformRefundBalance } from './settlement.js';
import { json } from '../services/models.js';

const amountVnd=z.number().int().min(1).max(999999999999999);
const reason=z.string().trim().min(5).max(2000);
const idempotencyKey=z.string().min(16).max(60).regex(/^[A-Za-z0-9_-]+$/);
export const reserveFinanceInput=z.strictObject({amountVnd,reason,idempotencyKey,responsibility:z.enum(['HOUSEHOLD','PLATFORM']).optional()});
export const debtConsentInput=z.strictObject({earningBookingId:id,amountVnd,reason});
export const debtOffsetInput=z.strictObject({earningBookingId:id});
export const debtConsentAction=z.strictObject({earningBookingId:id.optional(),action:z.enum(['DECLINE','REVOKE','REPORT']),reason})
  .refine(input=>input.action==='REPORT'||Boolean(input.earningBookingId));
const consentAction={DECLINE:'MOCK_OFFSET_DECLINED',REVOKE:'MOCK_OFFSET_REVOKED',REPORT:'MOCK_OFFSET_REPORTED'};
const claimDays=7*86400_000;

function outstandingAdvance(movements){
  return movements.reduce((sum,entry)=>sum+(entry.kind==='RESERVE'&&!entry.reference_code.startsWith('PLATFORM:')?Number(entry.amount_vnd):-Number(entry.replenished_vnd)),0);
}

async function applyDebtRecovery(tx,target,source,context,input){
  const {amount,reference,kind,reason,fromAccount}=input;
  const actorId=context.actor.id;
  const movements=await tx.debtMovements(target.id);
  const replenish=Math.min(amount,outstandingAdvance(movements));
  if(replenish>0){
    const platform=await tx.demoCapitalBook();
    await replenishDemoReserve(tx,source,platform,{fromAccount,amountVnd:replenish,reference:`${reference}:RESERVE`,actorId});
  }
  if(amount>replenish)await fundDemoRefund(tx,source,target,{fromAccount,amountVnd:amount-replenish,reference:`${reference}:REFUND`,actorId});
  await recoverDemoDebt(tx,target,{amountVnd:amount,eventKey:`${reference}:DEBT`,reference,reason:'Đã thu hồi công nợ mô phỏng',actorId});
  await tx.addDebtMovement({book_id:target.id,reference_code:reference,kind,amount_vnd:amount,replenished_vnd:replenish,reason,actor_id:actorId});
}

export function debtMethods({repository,provider,options,bookingContext,batchScope,permit,audit}){
  const requireEnabled=()=>{if(!options)throw new AppError('NOT_FOUND');};
  async function scope(tx,auth,bookingId,capability){
    const state=await bookingContext(tx,auth,bookingId);
    if(capability)permit(state.actor,capability);
    else if(!state.owner)throw new AppError('FORBIDDEN');
    const book=await demoBookingBook(tx,state.row);
    return {...state,book};
  }
  async function notify(tx,state){
    tx.changeAdmin('bookings');
    tx.changeUser(state.row.customer_user_id,'bookings');
    tx.changeUser(state.household.owner_user_id,'bookings');
  }
  async function readClaim(tx,claim){
    const [intent]=await tx.providerIntents(claim.id);
    const received=(await tx.claimReceipts(claim.id)).reduce((sum,row)=>sum+Number(row.applied_vnd),0);
    return {intentId:String(intent.id),referenceCode:intent.reference_code,amountVnd:Number(claim.amount_vnd),
      receivedVnd:received,expiresAt:iso(claim.expires_at),instructions:provider.instructions};
  }
  return {
    debtClaim(auth,bookingId){
      requireEnabled();
      return repository.transaction(async tx=>{
        const state=await scope(tx,auth,bookingId),{row,book,at}=state;
        await assertNoDispute(tx,row);
        const {accounts}=await financeLedgerOf(tx,book);
        if(!accounts.DEBT||!book.policy_id)throw new AppError('INVALID_STATE');
        const claims=await tx.debtClaims(row.id);
        const active=claims.find(claim=>+at<+claim.expires_at);
        if(active){
          const existing=await readClaim(tx,active);
          if(existing.receivedVnd<existing.amountVnd)return existing;
        }
        const claim=await createCharge(tx,{source:'DEMO',household_id:row.household_id,booking_id:null,
          business_key:`DEBT:${row.id}:${claims.length+1}`,purpose:'DEBT_REPAYMENT',
          amount_vnd:accounts.DEBT,policy_id:book.policy_id,expires_at:new Date(+at+claimDays)});
        await tx.addDebtClaim({claim_id:claim.id,booking_id:row.id});
        return readClaim(tx,claim);
      });
    },
    simulateDebtReceipt(auth,intentId,input){
      requireEnabled();
      return repository.transaction(async tx=>{
        const mapping=await tx.debtClaimForIntent(intentId);
        if(!mapping)throw new AppError('NOT_FOUND');
        const state=await scope(tx,auth,String(mapping.booking_id),'reconcile'),{row,book,at,actor,household}=state;
        const intent=await tx.providerIntentById(intentId,'DEMO');
        const event=provider.transfer({intent,...input,requestKey:input.idempotencyKey.toLowerCase(),at,actorId:actor.id});
        const result=await receiveProviderTransfer(tx,event,{intent,household,at,debt:{
          async cap(claim){
            const disputes=await tx.bookingDisputes(row.id);
            if(disputes.some(entry=>['OPEN','IN_REVIEW'].includes(entry.status)))return 0;
            const receipts=await tx.claimReceipts(claim.id);
            const received=receipts.reduce((sum,entry)=>sum+Number(entry.applied_vnd),0);
            return Math.max(0,Math.min(Number(claim.amount_vnd)-received,(await financeLedgerOf(tx,book)).accounts.DEBT));
          },
          apply:(receipt,source,amount)=>applyDebtRecovery(tx,book,source,state,{amount,reference:`DEBTRECEIPT:${receipt.id}`,
            kind:'REPAYMENT',reason:'Xác minh tiền hoàn trả mô phỏng theo mã nghĩa vụ',fromAccount:'UNALLOCATED'}),
        }});
        if(!result.replayed)await notify(tx,state);
        return result;
      });
    },
    fundDebtRefund(auth,bookingId,input,requestId){
      requireEnabled();
      return repository.transaction(async tx=>{
        const state=await scope(tx,auth,bookingId,'adjust'),{row,book,actor}=state;
        await assertNoDispute(tx,row);
        const platformLiability=input.responsibility==='PLATFORM';
        const reference=`${platformLiability?'PLATFORM':'RESERVE'}:${input.idempotencyKey}`;
        const movements=await tx.debtMovements(book.id);
        const existing=movements.find(entry=>entry.reference_code===reference);
        if(existing){
          if(Number(existing.amount_vnd)!==input.amountVnd||existing.reason!==input.reason)throw new AppError('IDEMPOTENCY_CONFLICT');
          return {amountVnd:input.amountVnd,replayed:true};
        }
        const {accounts}=await financeLedgerOf(tx,book);
        const cap=platformLiability?platformRefundBalance(await tx.obligationDecisions(row.id),movements):accounts.DEBT-outstandingAdvance(movements);
        if(input.amountVnd>cap)throw new AppError('FINANCIAL_CONFLICT');
        const platform=await tx.demoCapitalBook();
        await fundDemoRefund(tx,platform,book,{fromAccount:'PLATFORM_FUNDS',amountVnd:input.amountVnd,
          reference:`B${row.id}:${reference}`,actorId:actor.id});
        await tx.addDebtMovement({book_id:book.id,reference_code:reference,kind:'RESERVE',amount_vnd:input.amountVnd,
          replenished_vnd:0,reason:input.reason,actor_id:actor.id});
        await audit(tx,state,'MOCK_REFUND_FUNDED',requestId,null,{amountVnd:input.amountVnd},input.reason);
        await notify(tx,state);
        return {amountVnd:input.amountVnd,replayed:false};
      });
    },
    consentDebtOffset(auth,bookingId,input,requestId){
      requireEnabled();
      return repository.transaction(async tx=>{
        const state=await scope(tx,auth,bookingId),{row,book,actor,household}=state;
        if(bookingId===input.earningBookingId)throw new AppError('INVALID_REQUEST');
        const earning=await tx.booking(input.earningBookingId,household.id);
        if(!earning)throw new AppError('NOT_FOUND');
        await demoBookingBook(tx,earning);
        if(input.amountVnd>(await financeLedgerOf(tx,book)).accounts.DEBT)throw new AppError('FINANCIAL_CONFLICT');
        const previous=await tx.debtConsent(bookingId,input.earningBookingId);
        if(previous){
          const last=await tx.debtConsentEvent(previous.id);
          if(previous.used_at||!['MOCK_OFFSET_REVOKED','MOCK_OFFSET_DECLINED','MOCK_OFFSET_REPORTED'].includes(last?.action))throw new AppError('INVALID_STATE');
          await audit(tx,state,'MOCK_OFFSET_REAPPROVED',requestId,null,{amountVnd:input.amountVnd},input.reason,'DEBT_OFFSET_CONSENT',previous.id);
          await notify(tx,state);
          return {consentId:String(previous.id)};
        }
        const consentId=await tx.addDebtConsent({booking_id:row.id,earning_booking_id:earning.id,amount_vnd:input.amountVnd,
          reason:input.reason,actor_id:actor.id});
        await notify(tx,state);
        return {consentId};
      });
    },
    debtOffsetConsents(auth,bookingId){
      requireEnabled();
      return repository.transaction(async tx=>{
        const state=await scope(tx,auth,bookingId);
        const rows=await tx.debtConsents(state.row.id);
        const items=[];
        for(const row of rows){
          const latest=await tx.debtConsentEvent(row.id);
          const active=!latest||latest.action==='MOCK_OFFSET_REAPPROVED';
          items.push({id:String(row.id),earningBookingId:String(row.earning_booking_id),
            amountVnd:Number(json(latest?.after_data)?.amountVnd??row.amount_vnd),usedAt:iso(row.used_at),
            status:row.used_at?'USED':active?'ACTIVE':latest.action==='MOCK_OFFSET_REVOKED'?'REVOKED':
              latest.action==='MOCK_OFFSET_DECLINED'?'DECLINED':'REPORTED'});
        }
        return {items};
      });
    },
    changeDebtOffsetConsent(auth,bookingId,input,requestId){
      requireEnabled();
      return repository.transaction(async tx=>{
        const state=await scope(tx,auth,bookingId);
        const earning=input.earningBookingId?await tx.booking(input.earningBookingId,state.household.id):null;
        if(input.earningBookingId&&(!earning||String(earning.id)===bookingId))throw new AppError('NOT_FOUND');
        const consent=earning?await tx.debtConsent(bookingId,earning.id):null;
        if(input.action==='REVOKE'&&!consent)throw new AppError('NOT_FOUND');
        if(consent?.used_at&&input.action!=='REPORT')throw new AppError('INVALID_STATE');
        const latest=consent?await tx.debtConsentEvent(consent.id):null;
        if(latest?.action===consentAction[input.action]&&latest.reason===input.reason)return {status:input.action,replayed:true};
        if(input.action==='REVOKE'&&latest&&!['MOCK_OFFSET_REAPPROVED','MOCK_OFFSET_REPORTED'].includes(latest.action))throw new AppError('INVALID_STATE');
        await audit(tx,state,consentAction[input.action],requestId,null,{bookingId,earningBookingId:input.earningBookingId??null,
          amountVnd:consent?Number(json(latest?.after_data)?.amountVnd??consent.amount_vnd):null},input.reason,
          consent?'DEBT_OFFSET_CONSENT':'BOOKING',consent?.id??state.row.id);
        await notify(tx,state);
        return {status:input.action,replayed:false};
      });
    },
    applyDebtOffset(auth,bookingId,input,requestId){
      requireEnabled();
      return repository.transaction(async tx=>{
        const state=await batchScope(tx,auth,[bookingId,input.earningBookingId],'adjust');
        const original=state.bookings.find(row=>String(row.id)===bookingId),earning=state.bookings.find(row=>String(row.id)===input.earningBookingId);
        await assertNoDispute(tx,original);
        await assertNoDispute(tx,earning);
        const target=await demoBookingBook(tx,original),source=await demoBookingBook(tx,earning);
        const consent=await tx.debtConsent(bookingId,input.earningBookingId);
        if(!consent||String(consent.actor_id)!==String(state.household.owner_user_id)||!(await tx.settlements(earning.id)).length)throw new AppError('INVALID_STATE');
        const latest=await tx.debtConsentEvent(consent.id);
        const amount=Number(json(latest?.after_data)?.amountVnd??consent.amount_vnd);
        if(consent.used_at)return {amountVnd:amount,replayed:true};
        if(latest&&latest.action!=='MOCK_OFFSET_REAPPROVED')throw new AppError('INVALID_STATE');
        const originalMoney=await financeLedgerOf(tx,target),earnedMoney=await financeLedgerOf(tx,source);
        if(amount>originalMoney.accounts.DEBT||amount>earnedMoney.accounts.HOUSEHOLD_DUE)throw new AppError('FINANCIAL_CONFLICT');
        await applyDebtRecovery(tx,target,source,state,{amount,reference:`DEBTOFFSET:${consent.id}`,kind:'OFFSET',
          reason:consent.reason,fromAccount:'HOUSEHOLD_DUE'});
        await tx.useDebtConsent(consent.id,state.at);
        await audit(tx,{...state,row:original},'MOCK_DEBT_OFFSET',requestId,null,{consentId:String(consent.id),amountVnd:amount},consent.reason);
        await notify(tx,{...state,row:original});
        await notify(tx,{...state,row:earning});
        return {amountVnd:amount,replayed:false};
      });
    },
  };
}
