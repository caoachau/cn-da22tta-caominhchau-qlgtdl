import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../shared/errors.js';
import { lockCurrentActor, readCurrentActor } from '../auth/transaction.js';
import { iso } from '../calendar/models.js';
import { financePolicyOf } from './policy.js';
import { createCharge } from './payments.js';

export const cooperationTermsInput=z.strictObject({body:z.string().trim().min(30).max(12000),effectiveAt:z.iso.datetime({offset:true})});
export const cooperationAcceptInput=z.strictObject({termsId:z.string().regex(/^[1-9]\d{0,19}$/)});
export const payoutInput=z.strictObject({bank:z.string().trim().min(2).max(60),
  accountNumber:z.string().regex(/^\d{5,32}$/),holder:z.string().trim().min(2).max(100)})
  .refine(data=>Buffer.byteLength(JSON.stringify(data))+28<=384,{message:'Thông tin tài khoản quá dài'});
export const payoutVerifyInput=z.strictObject({version:z.number().int().positive().max(4294967295),last4:z.string().regex(/^\d{4}$/)});
export const payoutSupplementInput=payoutVerifyInput.extend({reason:z.string().trim().min(5).max(1000)});
export const cooperationOperationInput=z.strictObject({operation:z.enum(['NORMAL','PAUSED','SUSPENDED','TERMINATED']),reason:z.string().trim().min(5).max(1000)});
export const feeInput=z.strictObject({months:z.union([z.literal(1),z.literal(3),z.literal(6),z.literal(12)]),
  idempotencyKey:z.string().min(16).max(64).regex(/^[a-zA-Z0-9_-]+$/)});
const vietnamOffset=7*3600_000;
const dayMs=86400_000;
export const vietnamDay = date => new Date(+date+vietnamOffset).getUTCDate();
export function addVietnamMonths(date,months,anchorDay=vietnamDay(date)){
  const local=new Date(+date+vietnamOffset);
  const result=new Date(+local);
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth()+months);
  const last=new Date(Date.UTC(result.getUTCFullYear(),result.getUTCMonth()+1,0)).getUTCDate();
  result.setUTCDate(Math.min(anchorDay,last));
  return new Date(+result-vietnamOffset);
}
const isLive = (record,at) => record&&+record.ends_at>+at;
const feeTerms = 'Bản thỏa thuận dùng thử Nếp. Hộ đồng ý phí định kỳ và phí giao dịch theo chính sách đang hiệu lực. Phí giao dịch được tính sau khi đủ điều kiện quyết toán.';
export {feeTerms as demoCooperationTerms};

export function accountCipher(key,id){
  const aad=Buffer.from(`nep-cooperation-account:${id}`);
  return {
    seal(data){
      const nonce=randomBytes(12);
      const cipher=createCipheriv('aes-256-gcm',key,nonce).setAAD(aad);
      const content=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()]);
      return Buffer.concat([nonce,cipher.getAuthTag(),content]).toString('base64url');
    },
    open(token){
      const data=Buffer.from(token,'base64url');
      const decipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12)).setAAD(aad).setAuthTag(data.subarray(12,28));
      return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString('utf8'));
    },
  };
}

export function createCooperation({repository,provider,key,cutoff=null}){
  if(!provider||!(key instanceof Buffer)||key.length!==32||(cutoff&&!Number.isFinite(+cutoff))){
    throw new Error('Invalid cooperation pilot configuration');
  }
  const {source}=provider;
  let lastReminderSweep=null;

  async function scope(tx,auth,id){
    const {actor}=await lockCurrentActor(tx,auth,id?['ADMIN']:['HOUSEHOLD']);
    const owned=id?null:await tx.ownedHousehold(actor.id);
    const household=await tx.household(id??owned?.id??'0',true);
    if(!household||(!id&&String(household.owner_user_id)!==actor.id))throw new AppError('NOT_FOUND');
    const at=(await tx.databaseNow()).now_at;
    return {actor,household,at,id:String(household.id)};
  }
  async function audit(tx,state,action,requestId,after,reason=null){
    await tx.event({actor:state.actor,householdId:state.id,entityType:'HOUSEHOLD',entityId:state.id,action,requestId,
      reason,before:null,after});
    tx.changeUser(state.household.owner_user_id,'profiles');
    tx.changeAdmin('bookings');
  }
  async function notifyHousehold(tx,state,version,action,title,body){
    await tx.notifyPayoutHousehold(state.household.owner_user_id,`payout:${state.id}:${version}:${action}`,title,body);
    tx.changeUser(state.household.owner_user_id,'notifications');
  }
  async function facts(tx,id,at){
    const profile=await tx.cooperationProfile(id);
    const agreement=await tx.currentCooperationAgreement(id,source);
    const period=await tx.lastCooperationMonth(id,source);
    let status=profile?.operation_status??'NORMAL';
    if(status==='NORMAL'){
      if(!agreement||!period||!profile?.payout_verified_at)status='NOT_ACTIVATED';
      else if(!isLive(agreement,at)||!isLive(period,at))status='EXPIRED';
      else status=Math.min(+agreement.ends_at,+period.ends_at)-+at<=7*dayMs?'EXPIRING':'ACTIVE';
    }
    return {status,profile,agreement,period};
  }
  async function quoteInvoice(tx,invoice,at){
    const receipts=await tx.claimReceipts(invoice.claim_id);
    const appliedVnd=receipts.reduce((sum,row)=>sum+Number(row.applied_vnd),0);
    const [intent]=await tx.providerIntents(invoice.claim_id);
    return {claimId:String(invoice.claim_id),months:invoice.term_months,monthlyFeeVnd:Number(invoice.monthly_fee_vnd),
      amountVnd:Number(invoice.amount_vnd),appliedVnd,expiresAt:iso(invoice.expires_at),paidAt:iso(invoice.paid_at),
      status:invoice.paid_at?'PAID':+at>=+invoice.expires_at?'EXPIRED':'OPEN',referenceCode:intent.reference_code,
      intentId:String(intent.id),instructions:provider.instructions};
  }
  function revenueOf(row){
    const paidVnd=BigInt(row.paid_vnd),recognizedVnd=BigInt(row.recognized_vnd);
    return {paidVnd:String(paidVnd),recognizedVnd:String(recognizedVnd),deferredVnd:String(paidVnd-recognizedVnd)};
  }
  async function detail(tx,state,admin){
    const {id,at}=state;
    const {status,profile,agreement,period}=await facts(tx,id,at);
    const terms=await tx.currentCooperationTerms(source,at);
    const policy=await tx.activeFinancePolicy(source,at);
    const invoices=[];
    for(const invoice of await tx.cooperationInvoices(id,source))invoices.push(await quoteInvoice(tx,invoice,at));
    return {householdId:id,source,status,acceptsBookings:source==='PLATFORM_VERIFIED'
      ? state.household.approval_status==='APPROVED'&&!state.household.archived_at&&(!profile||profile.operation_status==='NORMAL')
      : ['ACTIVE','EXPIRING'].includes(status)||(!profile&&(!cutoff||+state.household.created_at<+cutoff)),
      terms:terms?{id:String(terms.id),body:terms.body,effectiveAt:iso(terms.effective_at)}:null,
      agreement:agreement?{id:String(agreement.id),termsId:String(agreement.terms_id),body:agreement.body_snapshot,
        acceptedAt:iso(agreement.accepted_at),endsAt:iso(agreement.ends_at)}:null,
      paidThrough:iso(period?.ends_at??null),policy:policy?financePolicyOf(policy):null,
      payout:profile?.payout_cipher?{bank:profile.payout_bank,last4:profile.payout_last4,version:profile.payout_version,
        holder:accountCipher(key,id).open(profile.payout_cipher).holder,
        verifiedAt:iso(profile.payout_verified_at),supplementReason:profile.payout_verified_at?null:(await tx.payoutSupplement(id))?.reason??null,
        ...(admin?{recipient:accountCipher(key,id).open(profile.payout_cipher)}:{})}:null,
      invoices,revenue:revenueOf(await tx.cooperationRevenue(source,id))};
  }
  return {
    async sweepRenewals(){
      if(lastReminderSweep && Date.now()-lastReminderSweep<3600000)return;
      let before='18446744073709551615';
      while(before){
        before=await repository.transaction(async tx=>{
          const {now_at:at}=await tx.databaseNow();
          const rows=await tx.listCooperation({source,at,before,renewBefore:new Date(+at+7*dayMs+1)});
          for(const row of rows.slice(0,50)){
            if(!['EXPIRING','EXPIRED'].includes(row.status))continue;
            const date=iso(row.renewal_at);
            const key=`renew:${source}:${row.id}:${date}:${row.status}`;
            if(await tx.payoutReviewNotified(key))continue;
            const title=row.status==='EXPIRED'?'Kỳ hợp tác đã hết hạn':'Kỳ hợp tác sắp hết hạn';
            const end=row.renewal_at.toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
            await tx.remindCooperation(row.owner_user_id,key,title,
              `Ngày hết hạn ${end}. Mở Hợp tác và gia hạn để kiểm tra thông tin.`);
            tx.changeUser(row.owner_user_id,'notifications');
          }
          return rows.length>50?String(rows[49].id):null;
        });
      }
      lastReminderSweep=Date.now();
    },
    async verifiedPayoutRecipient(tx,id){
      const profile=await tx.cooperationProfile(id);
      if(!profile?.payout_verified_at||!profile.payout_cipher)return null;
      return {version:profile.payout_version,...accountCipher(key,id).open(profile.payout_cipher)};
    },
    async assertCanReceive(tx,household,at){
      const {status,profile}=await facts(tx,household.id,at);
      if(source==='PLATFORM_VERIFIED'){
        if(profile&&profile.operation_status!=='NORMAL')throw new AppError('COOPERATION_INACTIVE');
        return;
      }
      if(!profile&&(!cutoff||+household.created_at<+cutoff))return;
      if(!['ACTIVE','EXPIRING'].includes(status))throw new AppError('COOPERATION_INACTIVE');
    },
    fee:{
      async canApply(tx,claim,at){
        const invoice=await tx.cooperationInvoice(claim.id);
        const {profile,agreement}=await facts(tx,claim.household_id,at);
        return invoice&&!invoice.paid_at&&isLive(agreement,at)&&String(invoice.agreement_id)===String(agreement.id)&&
          profile?.payout_verified_at&&profile.operation_status!=='TERMINATED';
      },
      async activate(tx,claim,at){
        const invoice=await tx.cooperationInvoice(claim.id);
        const previous=await tx.lastCooperationMonth(invoice.household_id,source);
        let start=isLive(previous,at)?previous.ends_at:at;
        const anchor=isLive(previous,at)?previous.anchor_day:vietnamDay(start);
        for(let month=1;month<=invoice.term_months;month++){
          const end=addVietnamMonths(start,1,anchor);
          await tx.createCooperationMonth({household_id:invoice.household_id,claim_id:claim.id,month_no:month,
            amount_vnd:invoice.monthly_fee_vnd,anchor_day:anchor,starts_at:start,ends_at:end});
          start=end;
        }
        await tx.payCooperationInvoice(claim.id,at);
      },
    },
    get:(auth,id)=>repository.transaction(async tx=>detail(tx,await scope(tx,auth,id),Boolean(id))).then(async data=>{
      if(source==='PLATFORM_VERIFIED'&&provider.paymentQr){
        for(const invoice of data.invoices.filter(invoice=>invoice.status==='OPEN')){
          invoice.paymentQrPng=await provider.paymentQr(invoice.referenceCode,invoice.amountVnd-invoice.appliedVnd);
        }
      }
      return data;
    }),
    list:(auth,{before,q,status,renewBefore})=>repository.transaction(async tx=>{
      await readCurrentActor(tx,auth,['ADMIN']);
      const {now_at:at}=await tx.databaseNow();
      const end=renewBefore?new Date(+new Date(`${renewBefore}T00:00:00+07:00`)+dayMs):null;
      const rows=await tx.listCooperation({source,at,before:before??'18446744073709551615',q,status,renewBefore:end});
      return {items:rows.slice(0,50).map(row=>({id:String(row.id),title:row.title,status:row.status,
        renewalAt:iso(row.renewal_at),paidThrough:iso(row.paid_through)})),
        nextBefore:rows.length>50?String(rows[49].id):null,asOf:iso(at)};
    }),
    accept:(auth,input,requestId)=>repository.transaction(async tx=>{
      const state=await scope(tx,auth),{id,at,actor,household}=state;
      if(household.approval_status!=='APPROVED'||household.archived_at)throw new AppError('INVALID_STATE');
      const {agreement,profile}=await facts(tx,id,at);
      if(profile?.operation_status==='TERMINATED')throw new AppError('INVALID_STATE');
      if(isLive(agreement,at)){
        if(String(agreement.terms_id)!==input.termsId)throw new AppError('INVALID_STATE');
        return detail(tx,state,false);
      }
      const terms=await tx.currentCooperationTerms(source,at),policy=await tx.activeFinancePolicy(source,at);
      if(!terms||!policy||String(terms.id)!==input.termsId)throw new AppError('STALE_VERSION');
      await tx.ensureCooperationProfile(id);
      const agreementId=await tx.addCooperationAgreement({household_id:id,terms_id:terms.id,policy_id:policy.id,
        accepted_by:actor.id,accepted_at:at,ends_at:addVietnamMonths(at,policy.agreement_months),body_snapshot:terms.body});
      await audit(tx,state,'COOPERATION_ACCEPTED',requestId,{agreementId,termsId:input.termsId});
      return detail(tx,state,false);
    }),
    saveAccount:(auth,input,requestId)=>repository.transaction(async tx=>{
      const state=await scope(tx,auth),{id,at}=state;
      if(source!=='PLATFORM_VERIFIED'&&!isLive(await tx.currentCooperationAgreement(id,source),at))throw new AppError('INVALID_STATE');
      await tx.ensureCooperationProfile(id);
      const current=await tx.cooperationProfile(id);
      if(current?.payout_cipher&&!(await tx.payoutSupplement(id))){
        const recipient=accountCipher(key,id).open(current.payout_cipher);
        if(['bank','holder','accountNumber'].every(field=>recipient[field]===input[field]))return detail(tx,state,false);
      }
      const last4=input.accountNumber.slice(-4);
      await tx.savePayoutAccount(id,input.bank,last4,accountCipher(key,id).seal(input));
      const saved=await tx.cooperationProfile(id);
      await audit(tx,state,'PAYOUT_ACCOUNT_SUBMITTED',requestId,{bank:input.bank,last4,version:saved.payout_version});
      await tx.notifyFinanceAdmins(`payout:${id}:${saved.payout_version}:submitted`,'Cần xác minh tài khoản nhận tiền',
        'Hộ đã gửi thông tin tài khoản nhận tiền.',{screen:'payoutVerification',householdId:id});
      tx.changeAdmin('notifications');
      return detail(tx,state,false);
    }),
    verifyAccount:(auth,id,input,requestId)=>repository.transaction(async tx=>{
      const state=await scope(tx,auth,id),profile=await tx.cooperationProfile(id);
      if(!profile?.payout_cipher||input.last4!==profile.payout_last4||input.version!==profile.payout_version)throw new AppError('STALE_VERSION');
      if(!profile.payout_verified_at){
        if(await tx.payoutSupplement(id))throw new AppError('STALE_VERSION');
        await tx.verifyPayoutAccount(id,state.actor.id,state.at);
        await audit(tx,state,'PAYOUT_ACCOUNT_VERIFIED',requestId,{version:input.version,last4:input.last4});
        await notifyHousehold(tx,state,input.version,'verified','Tài khoản nhận tiền đã xác minh','Mở tài khoản nhận tiền để xem thông tin.');
      }
      return detail(tx,state,true);
    }),
    requestPayoutSupplement:(auth,id,input,requestId)=>repository.transaction(async tx=>{
      const state=await scope(tx,auth,id),profile=await tx.cooperationProfile(id);
      if(!profile?.payout_cipher||profile.payout_verified_at||profile.payout_version!==input.version||
        profile.payout_last4!==input.last4)throw new AppError('STALE_VERSION');
      const previous=await tx.payoutSupplement(id);
      if(previous){
        if(previous.reason!==input.reason)throw new AppError('STALE_VERSION');
        return detail(tx,state,true);
      }
      await audit(tx,state,'PAYOUT_MORE_REQUIRED',requestId,{version:input.version},input.reason);
      await notifyHousehold(tx,state,input.version,'supplement','Cần bổ sung tài khoản nhận tiền',input.reason);
      return detail(tx,state,true);
    }),
    payoutVerificationQueue:(auth,before)=>repository.transaction(async tx=>{
      await readCurrentActor(tx,auth,['ADMIN']);
      const count=await tx.payoutVerificationCount();
      const rows=await tx.payoutVerificationQueue(before??'18446744073709551615');
      return {total:Number(count.total),items:rows.slice(0,50).map(row=>({householdId:String(row.id),
        name:row.title??`Hộ #${row.id}`,bank:row.payout_bank,last4:row.payout_last4})),
        nextBefore:rows.length>50?String(rows[49].id):null};
    }),
    changeOperation:(auth,id,input,requestId)=>repository.transaction(async tx=>{
      const state=await scope(tx,auth,id),profile=await tx.cooperationProfile(id);
      if(profile?.operation_status==='TERMINATED'&&input.operation!=='TERMINATED')throw new AppError('INVALID_STATE');
      await tx.ensureCooperationProfile(id);
      await tx.setCooperationOperation(id,input.operation);
      await audit(tx,state,'COOPERATION_OPERATION_CHANGED',requestId,{operation:input.operation},input.reason);
      return detail(tx,state,true);
    }),
    invoice:(auth,input,requestId)=>repository.transaction(async tx=>{
      const state=await scope(tx,auth),{id,at,household}=state;
      const businessKey=`FEE:${id}:${input.idempotencyKey.toLowerCase()}`;
      const prior=await tx.claimByKey(source,businessKey);
      const invoices=await tx.cooperationInvoices(id,source);
      if(prior){
        const existing=await tx.cooperationInvoice(prior.id);
        if(!existing||existing.term_months!==input.months)throw new AppError('IDEMPOTENCY_CONFLICT');
        return quoteInvoice(tx,{...existing,amount_vnd:prior.amount_vnd,expires_at:prior.expires_at},at);
      }
      const {agreement,profile}=await facts(tx,id,at);
      if(household.approval_status!=='APPROVED'||household.archived_at||!isLive(agreement,at)||
          !profile?.payout_verified_at||profile.operation_status==='TERMINATED')throw new AppError('INVALID_STATE');
      if(invoices.some(invoice=>!invoice.paid_at&&+invoice.expires_at>+at))throw new AppError('FINANCIAL_CONFLICT');
      const policy=await tx.activeFinancePolicy(source,at);
      const amount=BigInt(policy?.monthly_fee_vnd??0)*BigInt(input.months);
      if(amount<=0n||amount>999_999_999_999_999n)throw new AppError('FINANCIAL_CONFLICT');
      const charge=await createCharge(tx,{household_id:id,source,business_key:businessKey,purpose:'HOUSEHOLD_FEE',
        amount_vnd:String(amount),policy_id:policy.id,expires_at:new Date(Math.min(+at+dayMs,+agreement.ends_at))});
      await tx.createCooperationInvoice({claim_id:charge.id,household_id:id,agreement_id:agreement.id,term_months:input.months,
        monthly_fee_vnd:policy.monthly_fee_vnd});
      await audit(tx,state,'COOPERATION_INVOICE_CREATED',requestId,{claimId:String(charge.id),months:input.months});
      return quoteInvoice(tx,{...await tx.cooperationInvoice(charge.id),...{amount_vnd:charge.amount_vnd,expires_at:charge.expires_at}},at);
    }),
    addTerms:(auth,input)=>repository.transaction(async tx=>{
      const {actor}=await lockCurrentActor(tx,auth,['ADMIN']);
      const effective=new Date(input.effectiveAt);
      if(+effective<=+(await tx.databaseNow()).now_at)throw new AppError('INVALID_REQUEST');
      try{
        const id=await tx.addCooperationTerms({source,body:input.body,effective_at:effective,created_by:actor.id});
        return {id,effectiveAt:iso(effective)};
      }catch(error){if(error.code==='ER_DUP_ENTRY')throw new AppError('FINANCIAL_CONFLICT');throw error;}
    }),
    recognize:(auth=null)=>repository.transaction(async tx=>{
      if(auth)await lockCurrentActor(tx,auth,['ADMIN']);
      const at=(await tx.databaseNow()).now_at;
      const updated=await tx.recognizeCooperationPeriods(source,at);
      return {updated,revenue:revenueOf(await tx.cooperationRevenue(source))};
    }),
    revenue:auth=>repository.transaction(async tx=>{
      await lockCurrentActor(tx,auth,['ADMIN']);
      return revenueOf(await tx.cooperationRevenue(source));
    }),
  };
}
