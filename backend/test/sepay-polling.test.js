import assert from 'node:assert/strict';
import test from 'node:test';
import {createSePayPollingProvider,createSePayPoller,sePayPollingConfig} from '../src/finance/sepay-polling.js';
import {vietQrFixture} from './support/vietqr-fixture.js';
import sharp from 'sharp';
import jsQR from 'jsqr';
import {verifyVietQrImage} from '../src/finance/vietqr.js';

const accountId='e7eb21d0-4589-45b2-90be-4cc205362986';
const env={NEP_PAYMENT_MODE:'SEPAY_SANDBOX',SEPAY_SYNC_MODE:'POLLING',SEPAY_API_TOKEN:'a'.repeat(64),
  SEPAY_BANK_ACCOUNT_ID:accountId};
const account={id:accountId,account_number:'00000000001',bank_short_name:'TEST',active:1};
const credit=(n,extra={})=>({id:`4637648e-bcbf-425b-bb43-${String(n).padStart(12,'0')}`,
  bank_account_id:accountId,account_number:account.account_number, transfer_type:'in',
  amount_in:150000,amount_out:0,transaction_date:'2026-12-20 12:00:00',
  code:'NEP'+'AB'.repeat(12),reference_number:'MOCK',...extra});
const ok=data=>new Response(JSON.stringify({status:'success',...data}),{status:200});
const page=(number,data,more)=>ok({data,meta:{pagination:{current_page:number,has_more:more}}});

function fixture(handler,{pending=true}={}){
  const config=sePayPollingConfig(env);
  let now=Date.parse('2026-12-20T08:00:00Z');
  const calls=[],rows=new Map(),quarantine=[],reports=[];
  const state={cursor_id:null,last_success_at:null,last_overlap_at:null,next_request_at:null};
  const store={state:async()=>({...state}),reserveRequest:async date=>{state.next_request_at=date;},
    pending:async()=>pending,quarantine:async(...args)=>quarantine.push(args),
    checkpoint:async(cursor,{overlap,reset})=>{
      if(overlap)state.last_overlap_at=new Date(now);
      else{
        state.cursor_id=reset?(cursor??null):(cursor??state.cursor_id);
        state.last_success_at=new Date(now);
      }
    }};
  const provider=createSePayPollingProvider(config,{now:()=>now,fetchBank:async(url,options)=>{
    assert.equal(url.origin,'https://userapi-sandbox.sepay.vn');
    assert.equal(options.redirect,'error');
    calls.push({url,now});
    return url.pathname.includes('bank-accounts')?ok({data:account}):handler(url,calls);
  }});
  const createWorker=()=>createSePayPoller({config,provider,store,now:()=>now,sleep:async ms=>{now+=ms;},
    ingest:async value=>{rows.set(value.providerId,value);},report:code=>reports.push(code),random:()=>0});
  return {worker:createWorker(),createWorker,calls,rows,quarantine,reports,state,provider,advance:ms=>{now+=ms;}};
}

test('poll settings reject account numbers and cap calls at one request per second',()=>{
  assert.throws(()=>sePayPollingConfig({...env,SEPAY_BANK_ACCOUNT_ID:'00000000001'}),/INVALID_SEPAY_BANK_ACCOUNT_ID/);
  assert.throws(()=>sePayPollingConfig({...env,SEPAY_MAX_RPS:'3'}),/INVALID_SEPAY_MAX_RPS/);
  assert.throws(()=>sePayPollingConfig({...env,SEPAY_API_TOKEN:''}),/INVALID_SEPAY_API_TOKEN/);
});

test('201 rows, page 2 failure and restart keep cursor behind durable rows',async()=>{
  let failure=true;
  const f=fixture(url=>{
    const n=Number(url.searchParams.get('page'));
    assert.equal(url.searchParams.get('bank_account_id'),accountId);
    assert.equal(url.searchParams.get('transaction_date_sort'),'asc');
    assert.equal(url.searchParams.get('per_page'),'100');
    if(n===2&&failure){failure=false;return new Response('',{status:500});}
    const size=n===3?1:100;
    return page(n,Array.from({length:size},(_,i)=>credit((n-1)*100+i+1)),n<3);
  });
  const delay=await f.worker.tick();
  assert.equal(f.rows.size,100);
  assert.equal(f.state.cursor_id,null);
  f.advance(delay);
  assert.equal(await f.createWorker().tick(),10000);
  assert.equal(f.rows.size,201);
  assert.equal(f.state.cursor_id,credit(201).id);
  for(let i=1;i<f.calls.length;i++)assert.ok(f.calls[i].now-f.calls[i-1].now>=1000);
});

test('a deleted since_id returning an empty list is recovered with a bounded rescan',async()=>{
  const missing=credit(1).id;
  const recovered=credit(2);
  const f=fixture(url=>{
    if(url.pathname.endsWith('/'+missing))return new Response('',{status:404});
    if(url.searchParams.get('since_id')===missing)return page(1,[],false);
    assert.equal(url.searchParams.get('since_id'),null);
    const from=Date.parse(url.searchParams.get('transaction_date_from').replace(' ','T')+'+07:00');
    const to=Date.parse(url.searchParams.get('transaction_date_to').replace(' ','T')+'+07:00');
    assert.equal(to-from,7*86400000);
    return page(1,[recovered],false);
  });
  f.state.cursor_id=missing;
  f.state.last_success_at=new Date('2026-12-20T07:55:00Z');
  await f.worker.tick();
  assert.equal(f.state.cursor_id,recovered.id);
  assert.deepEqual([...f.rows.keys()],[recovered.id]);
  assert.ok(f.reports.includes('SEPAY_CURSOR_RECHECK'));
  assert.ok(f.state.last_overlap_at);
  assert.equal(f.provider.sync.status,'HEALTHY');
});

test('an empty result for an existing cursor does not rewind the checkpoint',async()=>{
  const anchor=credit(1);
  const f=fixture(url=>{
    if(url.pathname.endsWith('/'+anchor.id))return ok({data:anchor});
    return page(1,[],false);
  });
  f.state.cursor_id=anchor.id;
  await f.worker.tick();
  assert.equal(f.state.cursor_id,anchor.id);
  assert.equal(f.reports.includes('SEPAY_CURSOR_RECHECK'),false);
  assert.equal(f.calls.filter(({url})=>url.pathname.endsWith('/'+anchor.id)).length,1);
  f.advance(10000);
  await f.worker.tick();
  assert.equal(f.calls.filter(({url})=>url.pathname.endsWith('/'+anchor.id)).length,1);
});

test('global cooldown respects Retry-After, with no call from a queued tick',async()=>{
  let limited=true;
  const f=fixture(()=>limited?(limited=false,new Response('',{status:429,headers:{'Retry-After':'29'}})):page(1,[],false));
  assert.equal(await f.worker.tick(),29000);
  assert.equal(await f.worker.tick(),29000);
  assert.equal(f.calls.length,2);
  f.advance(28999);
  await f.worker.tick();
  assert.equal(f.calls[2].now-f.calls[1].now,29000);
});

test('20 concurrent scheduler ticks share one read cycle',async()=>{
  const f=fixture(()=>page(1,[credit(1)],false));
  await Promise.all(Array.from({length:20},()=>f.worker.tick()));
  assert.equal(f.calls.length,2); // Account verification plus one transactions page.
  assert.equal(f.rows.size,1);
});

test('401 halts and wrong-account, debit and ambiguous code do not auto-match',async()=>{
  const blocked=fixture(()=>new Response('',{status:401}));
  await blocked.worker.tick();
  await blocked.worker.tick();
  assert.equal(blocked.calls.length,2);
  assert.equal(blocked.provider.sync.status,'CONFIGURATION_REQUIRED');
  const f=fixture(()=>page(1,[
    credit(1,{account_number:'00000000002'}),
    credit(2,{transfer_type:'out',amount_in:0,amount_out:150000}),
    credit(3,{transaction_content:'NEP'+'CD'.repeat(12)}),
  ],false),{pending:false});
  assert.equal(await f.worker.tick(),120000);
  assert.equal(f.quarantine.length,1,JSON.stringify(f.quarantine));
  assert.equal(f.rows.size,1);
  assert.equal(f.rows.get(credit(3).id).code,null);
  assert.equal(f.provider.instructions.accountNumber,null);
});

test('403 stops the entire worker and network failures back off without advancing the cursor',async()=>{
  const denied=fixture(()=>new Response('',{status:403}));
  await denied.worker.tick();
  await denied.worker.tick();
  assert.equal(denied.calls.length,2);
  assert.equal(denied.provider.sync.status,'CONFIGURATION_REQUIRED');
  let unavailable=true;
  const f=fixture(()=>{
    if(unavailable)throw new DOMException('Timed out','TimeoutError');
    return page(1,[credit(4)],false);
  });
  const first=await f.worker.tick();
  assert.equal(first,10000);
  assert.equal(f.state.cursor_id,null);
  assert.equal(f.provider.sync.status,'RETRYING');
  f.advance(first);
  const second=await f.worker.tick();
  assert.equal(second,20000);
  assert.equal(f.state.cursor_id,null);
  unavailable=false;
  f.advance(second);
  await f.worker.tick();
  assert.equal(f.provider.sync.status,'HEALTHY');
  assert.equal(f.state.cursor_id,credit(4).id);
});

test('VietinBank production contract isolates personal credits and creates an exact prefixed QR',async()=>{
  const config=sePayPollingConfig({...env,NEP_PAYMENT_MODE:'SEPAY_PRODUCTION',SEPAY_EXPECTED_ACCOUNT_NUMBER:account.account_number,
    SEPAY_EXPECTED_ACCOUNT_HOLDER:'TEST FIXTURE'});
  let qrCalls=0;
  const bank={...account,bank_short_name:'VietinBank',account_holder_name:'TEST FIXTURE',bank_bin:'970415'};
  const provider=createSePayPollingProvider(config,{
    fetchBank:async(url,options)=>{
      assert.equal(url.origin,'https://userapi.sepay.vn');assert.equal(options.redirect,'error');
      return ok({data:bank});
    },fetchQr:async(url,options)=>{
      qrCalls++;assert.equal(url.origin,'https://vietqr.app');assert.equal(url.searchParams.get('acc'),bank.account_number);
      assert.equal(url.searchParams.get('bank'),bank.bank_bin);assert.equal(url.searchParams.get('amount'),'150000');
      assert.equal(url.searchParams.get('des'),`SEVQR ${credit(1).code}`);assert.equal(options.headers,undefined);
      return new Response(await vietQrFixture({bankBin:bank.bank_bin,accountNumber:bank.account_number,amount:150000,content:`SEVQR ${credit(1).code}`}));
    }
  });
  provider.verify(await provider.request(`bank-accounts/${accountId}`));
  assert.equal(provider.source,'PLATFORM_VERIFIED');
  assert.equal(provider.instructions.mode,'PRODUCTION');
  assert.equal(provider.instructions.contentPrefix,'SEVQR ');
  assert.equal(provider.normalize(credit(1,{code:null,transaction_content:'personal'})),null);
  assert.equal(provider.normalize(credit(1,{transaction_content:'unprefixed'})).code,null);
  const event=provider.normalize(credit(1,{transaction_content:`SEVQR ${credit(1).code}`}));
  assert.equal(event.source,'PLATFORM_VERIFIED');assert.equal(event.code,credit(1).code);
  const wrapped=provider.normalize(credit(1,{code:null,transaction_content:`CT DEN:980T26.736555.SEVQR ${credit(1).code}.CT tu sender toi receiver`}));
  assert.equal(wrapped.code,credit(1).code);
  assert.equal(provider.normalize(credit(1,{transaction_content:`CT DEN: SEVQR OTHER ${credit(1).code}`})).code,null);
  assert.equal(await provider.sandboxQr(event.code,150000),null);
  const [qr, cached] = await Promise.all([provider.paymentQr(event.code,150000),provider.paymentQr(event.code,150000)]);
  assert.equal(qr,cached);
  assert.equal(qrCalls,1);
  const groundTruth={bankBin:bank.bank_bin,accountNumber:bank.account_number,amount:150000,content:`SEVQR ${event.code}`};
  const png=Buffer.from(qr,'base64');
  const {data,info}=await sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const decoded=jsQR(new Uint8ClampedArray(data),info.width,info.height,{inversionAttempts:'dontInvert'});
  assert.ok(decoded);
  assert.equal(info.width,(17+4*decoded.version+8)*8);
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){
    if(x>=32&&x<info.width-32&&y>=32&&y<info.height-32)continue;
    assert.equal(data.readUInt32BE((y*info.width+x)*4),0xffffffff);
  }
  await verifyVietQrImage(await sharp(png).resize(256,256).png().toBuffer(),groundTruth);
  assert.throws(()=>provider.verify({data:{...bank,account_number:'00000000002'}}),/SEPAY_ACCOUNT_MISMATCH/);
});
