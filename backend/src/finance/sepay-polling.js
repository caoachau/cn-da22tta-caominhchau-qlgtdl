import { createHash, timingSafeEqual } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import QRCode from 'qrcode';
import { bankDate, paymentCode } from './payment-providers.js';
import { AppError } from '../shared/errors.js';
import { createVietQrImage,normalizeVietQrImage } from './vietqr.js';

const uuid = z.string().regex(/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i);
const vnd = z.number().int().min(0).max(999_999_999_999_999);
const bankVnd=z.preprocess(value=>typeof value==='string'&&/^\d{1,15}$/.test(value)?Number(value):value,vnd);
const rowSchema = z.object({
  id: uuid, bank_account_id: uuid, account_number: z.string().regex(/^\d{5,32}$/),
  transfer_type: z.enum(['in', 'out']), amount_in: bankVnd, amount_out: bankVnd,
  transaction_date: z.string(), reference_number: z.string().max(120).nullish(),
  code: z.string().max(120).nullish(), transaction_content: z.string().max(4000).nullish(),
});
const accountSchema = z.object({
  id: uuid, account_number: z.string().regex(/^\d{5,32}$/),
  bank_short_name: z.string().max(100), active: z.union([z.literal(1), z.literal(true), z.literal('1')]),
  account_holder_name: z.string().max(150).optional(),
  bank_bin:z.string().regex(/^\d{6}$/).optional(),
  va_only:z.boolean().optional(),
});
const webhookSchema=z.object({
  id:z.union([z.number().int().positive().max(Number.MAX_SAFE_INTEGER),z.string().min(1).max(90)]),
  gateway:z.string().min(1).max(100),accountNumber:z.string().regex(/^\d{5,32}$/),
  transferType:z.enum(['in','out']),transferAmount:bankVnd.refine(value=>value>0),transactionDate:z.string(),
  referenceCode:z.string().max(120).nullish(),code:z.string().max(120).nullish(),content:z.string().max(4000).nullish(),
});
const pageSchema = z.object({
  data: z.array(z.unknown()).max(100),
  meta: z.object({ pagination: z.object({
    current_page: z.number().int().positive(), has_more: z.boolean(),
  }) }),
});
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const localDate = ms => new Date(ms + 7 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
const DAY = 86_400_000;
const MAX_PAGES = 100;
const hasBankPrefix = content => /\bSEVQR\s+/i.test(content ?? '');
function bankPaymentCode(code,content) {
  const identified = paymentCode(code,content);
  const match = /\bSEVQR\s+(NEP[A-F0-9]{24})\b/i.exec(content ?? '');
  return match && match[1].toUpperCase() === identified ? identified : null;
}

export function sePayPollingConfig(env) {
  if (!env.NEP_PAYMENT_MODE) return null;
  const production=env.NEP_PAYMENT_MODE==='SEPAY_PRODUCTION';
  if ((!production&&env.NEP_PAYMENT_MODE !== 'SEPAY_SANDBOX') || env.SEPAY_SYNC_MODE !== 'POLLING') {
    throw new Error('INVALID_SEPAY_MODE');
  }
  if (!/^[A-Za-z0-9]{64}$/.test(env.SEPAY_API_TOKEN ?? '')) throw new Error('INVALID_SEPAY_API_TOKEN');
  if (!uuid.safeParse(env.SEPAY_BANK_ACCOUNT_ID).success) throw new Error('INVALID_SEPAY_BANK_ACCOUNT_ID');
  function seconds(key, fallback, min, max) {
    const value = Number(env[key] ?? fallback);
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(`INVALID_${key}`);
    return value * 1000;
  }
  const pollMs = seconds('SEPAY_POLL_SECONDS', 10, 5, 60);
  const idleMs = seconds('SEPAY_IDLE_SECONDS', 120, 60, 900);
  if (Number(env.SEPAY_MAX_RPS ?? 1) !== 1) throw new Error('INVALID_SEPAY_MAX_RPS');
  const config={accountId:env.SEPAY_BANK_ACCOUNT_ID.toLowerCase(),token:env.SEPAY_API_TOKEN,pollMs,idleMs,production};
  if(production){
    if(!/^\d{5,32}$/.test(env.SEPAY_EXPECTED_ACCOUNT_NUMBER??''))throw new Error('INVALID_SEPAY_ACCOUNT_NUMBER');
    if(!env.SEPAY_EXPECTED_ACCOUNT_HOLDER?.trim())throw new Error('INVALID_SEPAY_ACCOUNT_HOLDER');
    if(env.SEPAY_WEBHOOK_KEY&&!/^[A-Za-z0-9_-]{32,128}$/.test(env.SEPAY_WEBHOOK_KEY))throw new Error('INVALID_SEPAY_WEBHOOK_KEY');
    Object.assign(config,{expectedAccountNumber:env.SEPAY_EXPECTED_ACCOUNT_NUMBER,expectedHolder:env.SEPAY_EXPECTED_ACCOUNT_HOLDER.trim(),webhookKey:env.SEPAY_WEBHOOK_KEY||null});
  }
  return config;
}

export function createSePayPollingProvider(config, { fetchBank = fetch, fetchQr = fetch, now = Date.now } = {}) {
  let account;
  const production=config.production===true;
  const source=production?'PLATFORM_VERIFIED':'SEPAY_SANDBOX';
  const qrCache=new Map();
  const sync = {status:'STARTING',lastSuccessAt:null};
  return {
    source,
    webhookEnabled:production&&Boolean(config.webhookKey),
    syncMode: 'POLLING',
    accountId: config.accountId,
    sync,
    get instructions() {
      if (!account) return null;
      return {mode: production?'PRODUCTION':'SANDBOX', bank: account.bank_short_name, accountNumber: production?account.account_number:null,
        accountLast4: account.account_number.slice(-4), qrUrl: null,
        ...(production?{holder:account.account_holder_name??null,contentPrefix:'SEVQR '}: {})};
    },
    async sandboxQr(reference, amount) {
      // Non-payment payload. It deliberately has no account, bank BIN or EMV tags.
      if (production||!account || !/^NEP[A-F0-9]{24}$/.test(reference) || !vnd.safeParse(amount).success || amount===0) return null;
      const dataUrl=await QRCode.toDataURL(`NEP TEST MODE\nMa: ${reference}\nSo tien: ${amount} VND`,
        {errorCorrectionLevel:'M',width:256,margin:3});
      return dataUrl.slice('data:image/png;base64,'.length);
    },
    async paymentQr(reference,amount){
      if(!production||!account||!/^NEP[A-F0-9]{24}$/.test(reference)||!vnd.safeParse(amount).success||amount===0)return null;
      const key=`${reference}:${amount}`;
      if(qrCache.has(key))return qrCache.get(key);
      const request=(async()=>{
        const url=new URL('https://vietqr.app/img');
        const content=`SEVQR ${reference}`;
        const parameters={bankBin:account.bank_bin,accountNumber:account.account_number,amount,content};
        url.search=new URLSearchParams({acc:account.account_number,bank:account.bank_bin,amount:String(amount),des:content,template:'qronly'});
        try{
          const response=await fetchQr(url,{redirect:'error',signal:AbortSignal.timeout(3000)});
          if(!response.ok||!response.body)throw new Error('SEPAY_QR_UNAVAILABLE');
          const chunks=[];let size=0;
          for await(const chunk of response.body){
            size+=chunk.length;
            if(size>128*1024)throw new Error('SEPAY_QR_UNAVAILABLE');
            chunks.push(chunk);
          }
          const bytes=Buffer.concat(chunks);
          if(bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw new Error('SEPAY_QR_UNAVAILABLE');
          const normalized=await normalizeVietQrImage(bytes,parameters);
          return normalized.toString('base64');
        }catch{
          // Generate the same real VietQR transfer locally if the image service fails.
          return (await createVietQrImage(parameters)).toString('base64');
        }
      })();
      if(qrCache.size>=128)qrCache.delete(qrCache.keys().next().value);
      qrCache.set(key,request);
      try{return await request;}catch(error){qrCache.delete(key);throw error;}
    },
    async request(path, query = {}, signal) {
      const origin=production?'https://userapi.sepay.vn':'https://userapi-sandbox.sepay.vn';
      const url = new URL(`${origin}/v2/${path}`);
      for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
      let response;
      try {
        const timeout=AbortSignal.timeout(5000);
        response = await fetchBank(url, { headers: { Authorization: `Bearer ${config.token}` },
          redirect: 'error', signal: signal?AbortSignal.any([signal,timeout]):timeout });
      } catch {
        throw new Error('SEPAY_NETWORK');
      }
      if (!response.ok) {
        const error = new Error(`SEPAY_HTTP_${response.status}`);
        const header = response.headers.get('retry-after');
        const delay = /^\d+$/.test(header ?? '') ? Number(header) * 1000 : Date.parse(header ?? '') - now();
        if (Number.isSafeInteger(delay) && delay >= 0) error.retryMs = delay;
        error.status = response.status;
        throw error;
      }
      let payload;
      try { payload = await response.json(); } catch { throw new Error('SEPAY_INVALID_RESPONSE'); }
      if (payload?.status !== 'success') throw new Error('SEPAY_INVALID_RESPONSE');
      return payload;
    },
    async verifyOutbound(transactionId) {
      if(!production||!uuid.safeParse(transactionId).success)throw new AppError('INVALID_REQUEST');
      const payload=await this.request('transactions/'+transactionId);
      const parsed=rowSchema.safeParse(payload.data);
      if(!parsed.success)throw new AppError('INVALID_REQUEST');
      const row=parsed.data;
      if(!account||row.id.toLowerCase()!==transactionId.toLowerCase()||
        row.bank_account_id.toLowerCase()!==config.accountId||row.account_number!==account.account_number||
        row.transfer_type!=='out'||row.amount_in!==0||row.amount_out<=0)throw new AppError('FINANCIAL_CONFLICT');
      return {transactionId:row.id.toLowerCase(),accountId:config.accountId,amountVnd:row.amount_out,
        at:bankDate(row.transaction_date),reference:row.reference_number??null,content:row.transaction_content??'',
        evidenceHash:digest(row)};
    },
    verify(payload) {
      const result = accountSchema.safeParse(payload.data);
      if (!result.success || result.data.id.toLowerCase() !== config.accountId ||
          (production&&(!result.data.bank_bin||result.data.bank_short_name.toLowerCase()!=='vietinbank'||
          result.data.account_number!==config.expectedAccountNumber||result.data.va_only===true||
          result.data.account_holder_name?.trim().replace(/\s+/g,' ').toUpperCase()!==config.expectedHolder.trim().replace(/\s+/g,' ').toUpperCase()))) {
        throw new Error('SEPAY_ACCOUNT_MISMATCH');
      }
      account = result.data;
    },
    webhookHint(authorization,body){
      if(!production||!config.webhookKey)throw new AppError('NOT_FOUND');
      const hash=value=>createHash('sha256').update(value).digest();
      if(!timingSafeEqual(hash(authorization??''),hash(`Apikey ${config.webhookKey}`)))throw new AppError('UNAUTHENTICATED');
      const parsed=webhookSchema.safeParse(body);
      if(!parsed.success)throw new AppError('INVALID_REQUEST');
      const event=parsed.data;
      if(event.gateway.toLowerCase()!=='vietinbank'||event.accountNumber!==config.expectedAccountNumber)throw new AppError('FORBIDDEN');
      if(event.transferType==='out')return null;
      const at=bankDate(event.transactionDate);
      const code=bankPaymentCode(event.code,event.content);
      const prefix=hasBankPrefix(event.content);
      if(!prefix&&!code&&!/\bNEP[A-F0-9]{24}\b/i.test(`${event.code??''} ${event.content??''}`))return null;
      const bankReference=event.referenceCode||null;
      return {account_id:config.accountId,webhook_id:String(event.id),bank_reference:bankReference,amount_vnd:event.transferAmount,
        provider_at:at,payment_code:prefix?code:null,event_hash:digest({reference:bankReference,amount:event.transferAmount,at:at.toISOString(),code:prefix?code:null})};
    },
    normalize(value) {
      const result = rowSchema.safeParse(value);
      if (!result.success) throw new Error('SEPAY_INVALID_TRANSACTION');
      const row = result.data;
      if (!account || row.bank_account_id.toLowerCase() !== config.accountId ||
        row.account_number !== account.account_number) throw new Error('SEPAY_ACCOUNT_MISMATCH');
      if (row.transfer_type === 'out' && row.amount_in === 0) return null;
      if (row.transfer_type !== 'in' || row.amount_in === 0 || row.amount_out !== 0) {
        throw new Error('SEPAY_INVALID_DIRECTION');
      }
      const code=production?bankPaymentCode(row.code,row.transaction_content):paymentCode(row.code,row.transaction_content);
      const validPrefix=hasBankPrefix(row.transaction_content);
      // SEVQR is needed by VietinBank. A transfer with no Nếp code and no bank prefix
      // is unrelated. Prefixed transfers without a unique code go to review.
      if(production&&!validPrefix&&!code&&!/\bNEP[A-F0-9]{24}\b/i.test(`${row.code??''} ${row.transaction_content??''}`))return null;
      return {source, provider: 'SEPAY', providerId: row.id.toLowerCase(),
        code:production&&!validPrefix?null:code, amountVnd: row.amount_in,
        at: bankDate(row.transaction_date), bankReference: row.reference_number ?? null, actorId: null,
        ...(production?{accountId:config.accountId}:{})};
    },
  };
}

// The database session owns the account lock. Cursor writes are fenced by
// IS_USED_LOCK, and receipts remain idempotent if the session dies mid-page.
export function createSePayPollStore(connection, accountId, source='SEPAY_SANDBOX') {
  const lock = source==='PLATFORM_VERIFIED'?'nep:sepay:production:v2':'nep:sepay:sandbox:v2';
  const run = (sql, values = []) => connection.execute(sql, values);
  return {
    async acquire() {
      const [[row]] = await run('SELECT GET_LOCK(?,0) AS acquired', [lock]);
      if (Number(row.acquired) !== 1) return false;
      await run('INSERT IGNORE INTO sepay_poll_state(account_id) VALUES (?)', [accountId]);
      return true;
    },
    async release() { await run('SELECT RELEASE_LOCK(?)', [lock]); },
    async state() {
      const [[row]] = await run('SELECT * FROM sepay_poll_state WHERE account_id=? AND IS_USED_LOCK(?)=CONNECTION_ID()', [accountId, lock]);
      if (!row) throw new Error('SEPAY_LOCK_LOST');
      return row;
    },
    async reserveRequest(next) {
      const [result] = await run('UPDATE sepay_poll_state SET next_request_at=? WHERE account_id=? AND IS_USED_LOCK(?)=CONNECTION_ID()',
        [next, accountId, lock]);
      if (!result.affectedRows) throw new Error('SEPAY_LOCK_LOST');
    },
    async pending() {
      const [[row]] = await run(`SELECT EXISTS(SELECT 1 FROM payment_claims c
        LEFT JOIN bookings b ON b.id=c.booking_id WHERE c.source=?
        AND c.expires_at>UTC_TIMESTAMP(6)
        AND (b.id IS NULL OR (b.status='PENDING' AND c.purpose='BOOKING_ADVANCE')
          OR (b.status='CONFIRMED' AND c.purpose IN ('BOOKING_BALANCE','BOOKING_ADJUSTMENT')))
        AND c.amount_vnd>COALESCE((SELECT SUM(r.applied_vnd) FROM payment_intents i
          JOIN payment_receipts r ON r.intent_id=i.id WHERE i.claim_id=c.id),0)) AS pending`,[source]);
      return Number(row.pending) === 1;
    },
    async dueWebhooks(){
      if(source!=='PLATFORM_VERIFIED')return [];
      const [rows]=await run(`SELECT * FROM sepay_webhook_inbox WHERE account_id=? AND status='PENDING'
        AND next_attempt_at<=UTC_TIMESTAMP(6) AND IS_USED_LOCK(?)=CONNECTION_ID()
        ORDER BY next_attempt_at,created_at LIMIT 5`,[accountId,lock]);
      return rows;
    },
    async finishWebhook(hint,status,transactionId,reason){
      const [result]=await run(`UPDATE sepay_webhook_inbox SET status=?,attempts=attempts+1,processed_at=UTC_TIMESTAMP(6),
        verified_transaction_id=?,last_error=? WHERE account_id=? AND webhook_id=? AND status='PENDING'
        AND IS_USED_LOCK(?)=CONNECTION_ID()`,[status,transactionId,reason,accountId,hint.webhook_id,lock]);
      if(!result.affectedRows)throw new Error('SEPAY_LOCK_LOST');
    },
    async retryWebhook(hint){
      if(Number(hint.attempts)>=9)return this.finishWebhook(hint,'REVIEW',null,'SEPAY_REFERENCE_NOT_FOUND');
      const [result]=await run(`UPDATE sepay_webhook_inbox SET attempts=attempts+1,
        next_attempt_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 60 SECOND),last_error='SEPAY_REFERENCE_NOT_FOUND'
        WHERE account_id=? AND webhook_id=? AND status='PENDING' AND IS_USED_LOCK(?)=CONNECTION_ID()`,[accountId,hint.webhook_id,lock]);
      if(!result.affectedRows)throw new Error('SEPAY_LOCK_LOST');
    },
    async quarantine(id, fingerprint, reason) {
      await run(`INSERT IGNORE INTO sepay_poll_exceptions(account_id, fingerprint, transaction_id, reason)
        SELECT ?,?,?,? WHERE IS_USED_LOCK(?)=CONNECTION_ID()`, [accountId, fingerprint, id, reason, lock]);
      await this.state();
    },
    async checkpoint(cursor, {overlap = false, reset = false} = {}) {
      const [result] = await run(overlap
        ? 'UPDATE sepay_poll_state SET last_overlap_at=UTC_TIMESTAMP(6) WHERE account_id=? AND IS_USED_LOCK(?)=CONNECTION_ID()'
        : 'UPDATE sepay_poll_state SET cursor_id=IF(?, ?, COALESCE(?,cursor_id)),last_success_at=UTC_TIMESTAMP(6) WHERE account_id=? AND IS_USED_LOCK(?)=CONNECTION_ID()',
      overlap ? [accountId, lock] : [reset, cursor??null, cursor??null, accountId, lock]);
      if (!result.affectedRows) throw new Error('SEPAY_LOCK_LOST');
    },
  };
}

export function createSePayPoller({config, provider, store, ingest, now = Date.now,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), random = Math.random,
  report = () => {}, signal}) {
  let verified = false, running = false, disabled = false, failures = 0;
  async function request(path, query) {
    signal?.throwIfAborted();
    const state = await store.state();
    const wait = +state.next_request_at - now();
    if (wait > 0) {
      if (wait > 1000) throw Object.assign(new Error('SEPAY_COOLDOWN'), {delay: wait});
      await sleep(wait);
    }
    signal?.throwIfAborted();
    // Reserve before the outbound call, including when a process restarts.
    await store.reserveRequest(new Date(now() + 1000));
    return provider.request(path, query, signal);
  }
  async function scan(state, overlap, useCursor = true) {
    const scanAt = now();
    const start = overlap ? scanAt - DAY : !useCursor ? scanAt - 7 * DAY
      : Math.max(scanAt - 7 * DAY, +(state.last_success_at ?? 0) - DAY);
    const query = {bank_account_id: config.accountId, transaction_date_sort: 'asc', per_page: '100',
      transaction_date_to: localDate(scanAt),
      ...(state.cursor_id && !overlap && useCursor ? {since_id: state.cursor_id} : {transaction_date_from: localDate(start)})};
    let cursor;
    let hasRows = false;
    for (let page = 1; page <= MAX_PAGES; page++) {
      const result = pageSchema.safeParse(await request('transactions', {...query, page}));
      if (!result.success || result.data.meta.pagination.current_page !== page ||
          (result.data.meta.pagination.has_more && !result.data.data.length)) throw new Error('SEPAY_INVALID_PAGE');
      hasRows ||= result.data.data.length > 0;
      for (const value of result.data.data) {
        signal?.throwIfAborted();
        const idResult = uuid.safeParse(value?.id);
        const id = idResult.success ? idResult.data.toLowerCase() : null;
        if (id) cursor = id;
        try {
          const event = provider.normalize(value);
          if (event) await ingest(event);
        } catch (error) {
          const reason = error.code ?? error.message;
          if (!['SEPAY_INVALID_TRANSACTION','SEPAY_ACCOUNT_MISMATCH','SEPAY_INVALID_DIRECTION',
            'INVALID_REQUEST','IDEMPOTENCY_CONFLICT'].includes(reason)) throw error;
          await store.quarantine(id, digest(value), reason);
          report('SEPAY_TRANSACTION_QUARANTINED');
        }
      }
      if (!result.data.meta.pagination.has_more) {
        await store.checkpoint(cursor, {overlap, reset:!useCursor});
        return hasRows;
      }
    }
    throw new Error('SEPAY_PAGE_LIMIT');
  }
  async function cursorExists(cursorId) {
    try {
      const {data} = await request(`transactions/${cursorId}`);
      if (!uuid.safeParse(data?.id).success || data.id.toLowerCase() !== cursorId ||
          !uuid.safeParse(data.bank_account_id).success) throw new Error('SEPAY_INVALID_TRANSACTION');
      return data.bank_account_id.toLowerCase() === config.accountId;
    } catch (error) {
      if (error.status === 404) return false;
      throw error;
    }
  }
  async function processWebhooks(){
    if(!config.production||!store.dueWebhooks)return;
    for(const hint of await store.dueWebhooks()){
      signal?.throwIfAborted();
      if(!hint.bank_reference){await store.finishWebhook(hint,'REVIEW',null,'SEPAY_REFERENCE_MISSING');continue;}
      const response=pageSchema.safeParse(await request('transactions',{bank_account_id:config.accountId,
        reference_number:hint.bank_reference,transfer_type:'in',per_page:2,page:1}));
      if(!response.success||response.data.meta.pagination.current_page!==1)throw new Error('SEPAY_INVALID_PAGE');
      const rows=response.data.data;
      if(!rows.length){await store.retryWebhook(hint);continue;}
      if(rows.length!==1||response.data.meta.pagination.has_more){
        await store.finishWebhook(hint,'REVIEW',null,'SEPAY_AMBIGUOUS_REFERENCE');continue;
      }
      let event;
      try{event=provider.normalize(rows[0]);}catch(error){
        const reason=error.code??error.message;
        if(!['SEPAY_INVALID_TRANSACTION','SEPAY_ACCOUNT_MISMATCH','SEPAY_INVALID_DIRECTION','INVALID_REQUEST'].includes(reason))throw error;
        await store.finishWebhook(hint,'REVIEW',null,reason);continue;
      }
      if(!event||event.bankReference!==hint.bank_reference||event.amountVnd!==Number(hint.amount_vnd)||
        +event.at!==+hint.provider_at||event.code!==hint.payment_code){
        await store.finishWebhook(hint,'REVIEW',null,'SEPAY_WEBHOOK_MISMATCH');continue;
      }
      try{await ingest(event);}catch(error){
        const reason=error.code??error.message;
        if(!['IDEMPOTENCY_CONFLICT','INVALID_REQUEST'].includes(reason))throw error;
        await store.finishWebhook(hint,'REVIEW',event.providerId,reason);continue;
      }
      await store.finishWebhook(hint,'VERIFIED',event.providerId,null);
      report('SEPAY_WEBHOOK_VERIFIED');
    }
  }
  return {
    async tick() {
      if (running || disabled || signal?.aborted) return config.idleMs;
      running = true;
      try {
        if (!verified) {
          provider.verify(await request(`bank-accounts/${config.accountId}`));
          verified = true;
        }
        const state = await store.state();
        const reviewCursor = state.cursor_id && now() - +(state.last_overlap_at ?? 0) >= 15 * 60_000;
        let cursorMissing = false;
        let hasRows = false;
        try {
          hasRows = await scan(state, false);
        } catch (error) {
          if (!state.cursor_id || ![400,422].includes(error.status)) throw error;
          cursorMissing = true;
        }
        // SePay also returns a successful empty list for an unknown since_id.
        if (reviewCursor && !hasRows && !cursorMissing) {
          cursorMissing = !await cursorExists(state.cursor_id);
        }
        if (cursorMissing) {
          report('SEPAY_CURSOR_RECHECK');
          await scan(state, false, false);
          await store.checkpoint(undefined, {overlap:true});
        } else if (reviewCursor) {
          await scan(state, true);
        }
        await processWebhooks();
        failures = 0;
        provider.sync.status = 'HEALTHY';
        provider.sync.lastSuccessAt = new Date(now()).toISOString();
        return await store.pending() ? config.pollMs : config.idleMs;
      } catch (error) {
        if(signal?.aborted)return config.idleMs;
        if (error.delay) return error.delay;
        report(/^SEPAY_[A-Z0-9_]+$/.test(error.message ?? '') ? error.message : 'SEPAY_SYNC_FAILED');
        if ([401,403,404].includes(error.status) || error.message === 'SEPAY_ACCOUNT_MISMATCH') {
          disabled = true;
          provider.sync.status = 'CONFIGURATION_REQUIRED';
          return config.idleMs;
        }
        failures++;
        provider.sync.status = 'RETRYING';
        const delay = error.retryMs ?? Math.min(15 * 60_000, 5000 * 2 ** Math.min(failures, 8)) + Math.floor(random() * 1000);
        await store.reserveRequest(new Date(now() + Math.max(1000, delay))).catch(() => {});
        return Math.max(1000, delay);
      } finally { running = false; }
    },
  };
}

export function startSePayPollingWorker({database,config,provider,ingest,report=()=>{}}){
  const controller=new AbortController(),signal=controller.signal;
  const pause=ms=>delay(Math.min(ms,2_147_483_647),undefined,{signal});
  const task=(async()=>{
    while(!signal.aborted){
      try{
        await database.withConnection(async connection=>{
          const store=createSePayPollStore(connection,config.accountId,provider.source);
          if(!await store.acquire())return;
          try{
            const poller=createSePayPoller({config,provider,store,ingest,report,signal,sleep:pause});
            while(!signal.aborted){
              const interval=await poller.tick();
              await store.state(); // A lost session must reconnect before another bank request.
              if(interval===config.idleMs&&provider.sync.status==='HEALTHY'){
                const until=Date.now()+interval;
                do{await pause(Math.max(0,Math.min(config.pollMs,until-Date.now())));}
                while(!signal.aborted&&Date.now()<until&&!await store.pending()&&!(await store.dueWebhooks()).length);
              }else await pause(interval);
            }
          }finally{await store.release().catch(()=>{});}
        });
      }catch{
        if(!signal.aborted){provider.sync.status='RETRYING';report('SEPAY_SYNC_FAILED');}
      }
      if(!signal.aborted)await pause(config.pollMs).catch(()=>{});
    }
  })();
  return async()=>{controller.abort();await task;};
}
