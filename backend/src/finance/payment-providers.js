import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../shared/errors.js';

const accountNumber = z.string().regex(/^\d{5,32}$/);
const amount = z.number().int().min(1).max(999_999_999_999_999);
const reference = z.string().trim().min(1).max(120);
const paymentPattern = /\bNEP[A-F0-9]{24}\b/gi;
const uuid = z.uuid();
const webhookBody = z.object({
  id:z.union([z.number().int().positive().max(Number.MAX_SAFE_INTEGER),z.string().min(1).max(90)]),
  transferType:z.literal('in'),accountNumber,transferAmount:amount,referenceCode:reference,
  transactionDate:z.string(),code:z.string().max(120).nullish(),content:z.string().max(4000).optional(),
});
const bankRow = z.object({
  id:uuid,bank_account_id:uuid,account_number:accountNumber,transfer_type:z.literal('in'),
  amount_in:amount,amount_out:z.literal(0),reference_number:reference,transaction_date:z.string(),
  code:z.string().max(120).nullish(),transaction_content:z.string().max(4000).nullish(),
});
const parse = (schema, value) => {
  const result=schema.safeParse(value);
  if(!result.success)throw new AppError('INVALID_REQUEST');
  return result.data;
};
export function bankDate(value){
  if(!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value))throw new AppError('INVALID_REQUEST');
  const date=new Date(value.replace(' ','T')+'+07:00');
  if(!Number.isFinite(+date)||new Date(+date+7*3600_000).toISOString().slice(0,19).replace('T',' ')!==value){
    throw new AppError('INVALID_REQUEST');
  }
  return date;
}
export function paymentCode(code,content){
  const matches=new Set([...(code??'').matchAll(paymentPattern),...(content??'').matchAll(paymentPattern)].map(match=>match[0].toUpperCase()));
  return matches.size===1?[...matches][0]:null;
}
const hash = value => createHash('sha256').update(value).digest();

export function createMockProvider(){
  if(process.env.NODE_ENV!=='test')throw new Error('Mock provider requires the isolated test environment');
  return {
    source:'DEMO',
    instructions:{mode:'MOCK',bank:null,accountNumber:null,qrUrl:null},
    transfer({intent,amountVnd,requestKey,at,actorId}){
      return {source:'DEMO',provider:'MOCK',providerId:hash(`${intent.id}:${requestKey}`).toString('hex'),
        code:intent.reference_code,amountVnd,at,bankReference:null,actorId};
    },
  };
}

export function createSePaySandboxProvider(env,fetchBank=fetch){
  if(!env.SEPAY_SANDBOX_WEBHOOK_KEY||!env.SEPAY_SANDBOX_API_TOKEN||
     !accountNumber.safeParse(env.SEPAY_SANDBOX_ACCOUNT_NUMBER).success||
     !uuid.safeParse(env.SEPAY_SANDBOX_ACCOUNT_ID).success||!env.SEPAY_SANDBOX_BANK){
    throw new Error('Incomplete SePay Sandbox configuration');
  }
  const account=env.SEPAY_SANDBOX_ACCOUNT_NUMBER, accountId=env.SEPAY_SANDBOX_ACCOUNT_ID.toLowerCase();
  const authorizationHash=hash(`Apikey ${env.SEPAY_SANDBOX_WEBHOOK_KEY}`);
  async function bankRequest(path,query={}){
    const url=new URL(`https://userapi-sandbox.sepay.vn/v2/transactions${path}`);
    for(const [key,value] of Object.entries(query))url.searchParams.set(key,value);
    try{
      const response=await fetchBank(url,{headers:{Authorization:`Bearer ${env.SEPAY_SANDBOX_API_TOKEN}`},
        redirect:'error',signal:AbortSignal.timeout(5000)});
      if(!response.ok)throw new Error('Sandbox query failed');
      const payload=await response.json();
      if(payload.status!=='success')throw new Error('Invalid Sandbox response');
      return payload.data;
    }catch(cause){throw new AppError('DATABASE_UNAVAILABLE',{cause});}
  }
  function transfer(value){
    const row=parse(bankRow,value);
    if(row.bank_account_id.toLowerCase()!==accountId||row.account_number!==account)throw new AppError('FORBIDDEN');
    return {source:'SEPAY_SANDBOX',provider:'SEPAY',providerId:row.id.toLowerCase(),code:paymentCode(row.code,row.transaction_content),
      amountVnd:row.amount_in,at:bankDate(row.transaction_date),bankReference:row.reference_number,actorId:null};
  }
  return {
    source:'SEPAY_SANDBOX',
    instructions:{mode:'SANDBOX',bank:env.SEPAY_SANDBOX_BANK,accountNumber:account,qrUrl:null},
    async webhook(authorization,body){
      if(!timingSafeEqual(hash(authorization??''),authorizationHash))throw new AppError('UNAUTHENTICATED');
      const event=parse(webhookBody,body);
      if(event.accountNumber!==account)throw new AppError('FORBIDDEN');
      const rows=await bankRequest('',{bank_account_id:accountId,reference_number:event.referenceCode,
        transfer_type:'in',per_page:'2'});
      if(!Array.isArray(rows)||rows.length!==1)throw new AppError('FINANCIAL_CONFLICT');
      const verified=transfer(rows[0]);
      if(verified.bankReference!==event.referenceCode||verified.amountVnd!==event.transferAmount||
         +verified.at!==+bankDate(event.transactionDate)||verified.code!==paymentCode(event.code,event.content)){
        throw new AppError('FINANCIAL_CONFLICT');
      }
      return verified;
    },
    async reconcile(id){
      const verified=transfer(await bankRequest(`/${parse(uuid,id)}`));
      if(verified.providerId!==id.toLowerCase())throw new AppError('FINANCIAL_CONFLICT');
      return verified;
    },
  };
}
