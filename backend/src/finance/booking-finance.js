import { AppError } from '../shared/errors.js';
import { lockCurrentActor } from '../auth/transaction.js';
import { demoPaymentPolicyOf } from '../bookings/demo-payment.js';
import { financeLedgerOf, postDemoReceipt, releaseObligation, reserveObligation } from './ledger.js';
import { appendFinancePolicy, financePolicyOf } from './policy.js';
import { paymentPolicyOf } from './payments.js';

export async function syncDemoReceipts(tx,booking){
  const book=await tx.bookForBooking(booking.id,'DEMO',true);
  const posted=new Set(book?(await tx.journal(book.id,true)).map(row=>row.event_key):[]);
  for(const receipt of await tx.demoTransactions(booking.id)){
    const prefix=`DEMO_TRANSFER:${receipt.id}`;
    if(posted.has(`${prefix}:RECEIVED`)&&(!Number(receipt.applied_vnd)||posted.has(`${prefix}:APPLIED`)))continue;
    await postDemoReceipt(tx,booking,receipt);
  }
}

export function bookingFinanceMethods({enabled,repository,bookingContext,audit,policySource='DEMO'}){
  function requireEnabled(){
    if(!enabled)throw new AppError('NOT_FOUND');
  }

  async function withDemoBook(auth,bookingId,work){
    requireEnabled();
    return repository.transaction(async tx=>{
      const state=await bookingContext(tx,auth,bookingId);
      if(state.actor.role!=='ADMIN')throw new AppError('FORBIDDEN');
      if(!demoPaymentPolicyOf(state.row))throw new AppError('NOT_FOUND');
      return work(tx,state,await tx.bookForBooking(bookingId,'DEMO',true));
    });
  }

  return {
    async financeLedger(auth,bookingId){
      requireEnabled();
      return repository.transaction(async tx=>{
        const state=await bookingContext(tx,auth,bookingId);
        const admin=state.actor.role==='ADMIN';
        if(!admin&&!state.owner)throw new AppError('FORBIDDEN');
        const source=paymentPolicyOf(state.row)?.source??(demoPaymentPolicyOf(state.row)?'DEMO':null);
        if(!source)return {source:'HOUSEHOLD_MANUAL',ledger:null};
        const book=await tx.bookForBooking(bookingId,source,true);
        const ledger=book?await financeLedgerOf(tx,book):null;
        if(ledger&&!admin){delete ledger.postings;delete ledger.reservations;}
        return {source,ledger};
      });
    },
    syncDemoFinance:(auth,bookingId,requestId)=>withDemoBook(auth,bookingId,async(tx,state,book)=>{
      const before=book?(await tx.journal(book.id,true)).length:0;
      await syncDemoReceipts(tx,state.row);
      const current=book??await tx.bookForBooking(bookingId,'DEMO',true);
      const ledger=current?await financeLedgerOf(tx,current):null;
      if(ledger&&ledger.postings.length>before){
        await audit(tx,state,'DEMO_FINANCE_SYNCED',requestId,{postings:before},{postings:ledger.postings.length});
      }
      return {source:'DEMO',ledger};
    }),
    reserveFinance:(auth,bookingId,input,requestId)=>withDemoBook(auth,bookingId,async(tx,state,book)=>{
      if(!book)throw new AppError('NOT_FOUND');
      const result=await reserveObligation(tx,book.id,input,state.actor.id);
      if(!result.replayed)await audit(tx,state,'DEMO_FUNDS_RESERVED',requestId,null,result.reservation);
      return result;
    }),
    releaseFinance:(auth,bookingId,reservationId,requestId)=>withDemoBook(auth,bookingId,async(tx,state,book)=>{
      if(!book)throw new AppError('NOT_FOUND');
      const result=await releaseObligation(tx,book.id,reservationId,state.actor.id);
      if(!result.replayed)await audit(tx,state,'DEMO_FUNDS_RELEASED',requestId,null,result.reservation);
      return result;
    }),
    async financePolicies(auth){
      requireEnabled();
      return repository.transaction(async tx=>{
        await lockCurrentActor(tx,auth,['ADMIN']);
        return {items:(await tx.financePolicies(policySource)).map(financePolicyOf)};
      });
    },
    async createFinancePolicy(auth,input){
      requireEnabled();
      return repository.transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,['ADMIN']);
        const {effectiveAt,...terms}=input;
        const when=new Date(effectiveAt);
        if(+when<=+(await tx.databaseNow()).now_at)throw new AppError('INVALID_REQUEST');
        return appendFinancePolicy(tx,policySource,terms,when,actor.id);
      });
    },
  };
}
