import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { databaseOptions } from '../src/config/database.js';
import { sha256 } from './nep-refresh-content.mjs';

const workspace = fileURLToPath(new URL('../../',import.meta.url));
const work = join(workspace,'.cache','data-refresh-nep27');
assert.equal(process.argv[2],'--apply-demo-orders','Explicit opt-in required to generate demo bookings');
const config = databaseOptions();
assert.deepEqual([config.host,config.port,config.database],['127.0.0.1',3307,'community-tourism-db']);
const applied = JSON.parse(await readFile(join(work,'applied.json'),'utf8'));
assert.equal(applied.schema,config.database);
assert.equal(applied.dataset,'NEP27');
const accounts = JSON.parse(await readFile(join(work,'accounts.json'),'utf8'));
const origin = 'http://127.0.0.1:5000';
const base = origin+'/api/v1';
const connection = await mysql.createConnection(config);
const key = (...values) => sha256(values.join(':')).slice(0,32);
const results = { orders:[], requests:[], threads:[] };
const marker = '[Trình diễn Nếp] ';
const tag = 'NEP27-OPS-1';

async function api(path,token,body) {
  const response = await fetch(base+path,{
    method:body ? 'POST' : 'GET', redirect:'error', signal:AbortSignal.timeout(15000),
    headers:{...(token&&{authorization:'Bearer '+token}),...(body&&{'content-type':'application/json'})},
    body:body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json();
  assert(response.ok, path.split('?')[0]+' '+response.status+' '+(payload.error?.code??'API_ERROR'));
  return payload.data;
}

async function signIn(code,role) {
  const email = code.toLowerCase()+'@nep-refresh.example.invalid';
  const account = accounts[email];
  assert.equal(account?.role,role);
  const result = await api('/auth/login',null,{email,password:account.password});
  assert.deepEqual([result.user.email,result.user.role],[email,role]);
  return { token:result.accessToken,email,name:account.name,id:String(result.user.id) };
}

async function money() {
  const tables = ['payment_receipts','payment_claims','payment_intents','finance_journal','finance_outbound_orders','finance_verified_outbound_transfers'];
  const values = {};
  for (const table of tables) {
    const [rows] = await connection.query('SELECT * FROM ??',[table]);
    values[table]=sha256(JSON.stringify(rows.map(row=>JSON.stringify(row)).sort()));
  }
  return values;
}

async function fixture(code) {
  const [[target]] = await connection.query(`SELECT s.id,s.household_id,u.email FROM services s
    JOIN households h ON h.id=s.household_id JOIN users u ON u.id=h.owner_user_id WHERE s.code=?`,[code]);
  assert(target?.email.endsWith('@nep-refresh.example.invalid'),'Order target is outside the demo catalog');
  const { service } = await api('/public/services/'+target.id);
  const offer = service.offers.find(o=>o.participationMode==='SHARED' && !o.rentalPeriod && o.maxParticipants>=o.minParticipants+2);
  assert(offer,'No safe shared offer for '+code);
  const start = new Date(Date.now()+4*3600000);
  const end = new Date(+start+7*86400000);
  const query = new URLSearchParams({from:start.toISOString().replace(/\.\d{3}Z$/,'Z'),to:end.toISOString().replace(/\.\d{3}Z$/,'Z'),
    pageSize:'100',participants:String(offer.minParticipants)});
  const { items } = await api('/public/services/'+service.id+'/slots?'+query);
  const slot = items.find(s=>s.offers.some(o=>o.offerId===offer.id&&o.available&&o.remainingCapacity>offer.minParticipants+1));
  assert(slot,'No shared capacity for demo without exhausting the day');
  const item = {kind:'SERVICE',slotId:slot.id,offerId:offer.id,participants:offer.minParticipants,
    addons:offer.mealMode==='MENU'?[{key:offer.addons[0].key,quantity:1}]:[]};
  return {target,service,item,slot};
}

async function findBooking(idempotencyKey,source,scope) {
  const { digest } = await import('../src/services/models.js');
  const request = source==='ONLINE' ? {customerId:scope,key:idempotencyKey} : {source,householdId:scope,key:idempotencyKey};
  const [[existing]]=await connection.query('SELECT id,status,total_vnd FROM bookings WHERE booking_code=?',
    ['BK-'+digest(request).slice(0,32)]);
  return existing;
}

try {
  assert((await fetch(origin+'/api/ready')).ok);
  const [existingLock] = await connection.query("SELECT GET_LOCK('nep27-demo-operations',2) ok");
  assert.equal(Number(existingLock[0].ok),1);
  const before = await money();
  const guest = await signIn('G1','CUSTOMER');
  const contact = {name:marker+guest.name,phone:'0000000000',email:guest.email};
  for (const code of ['NEP27-H01-S01','NEP27-H02-S01','NEP27-H03-S01']) {
    const [[target]] = await connection.query("SELECT id,household_id FROM services WHERE code=?",[code]);
    assert(target,'Requested demo service is missing');
    const idempotencyKey = key(tag,'online',code);
    const previous = await findBooking(idempotencyKey,'ONLINE',guest.id);
    if (previous) {results.orders.push({id:previous.id,kind:'ONLINE',status:previous.status,reused:true});continue;}
    const {item} = await fixture(code);
    const cart = {householdId:String(target.household_id),items:[item],paymentMethod:'AT_HOUSEHOLD'};
    const {quote} = await api('/bookings/quote',guest.token,cart);
    assert(quote.canHold && quote.directConfirmation && quote.paymentMethod==='AT_HOUSEHOLD' && !quote.instant,
      'Demo order must be direct with payment at the household');
    const {booking} = await api('/bookings',guest.token,{...cart,contact,idempotencyKey,expectedQuoteToken:quote.token});
    assert.equal(booking.status,'CONFIRMED');
    results.orders.push({id:booking.id,kind:'ONLINE',status:booking.status});
  }
  const host = await signIn('H01','HOUSEHOLD');
  const hostData = await api('/households/me',host.token);
  const hostId = String(hostData.household.id);
  const offlineKey = key(tag,'offline','H01');
  const previous = await findBooking(offlineKey,'OFFLINE',hostId);
  if (previous) results.orders.push({id:previous.id,kind:'OFFLINE',status:previous.status,reused:true});
  else {
    const {target,item} = await fixture('NEP27-H01-S02');
    assert.equal(String(target.household_id),hostId);
    const request = {items:[item]};
    const {quote} = await api('/households/me/bookings/offline/quote',host.token,request);
    const {booking} = await api('/households/me/bookings/offline',host.token,{
      ...request,contact:{name:marker+'Nhóm khách tham quan',phone:'0000000000'},channel:'OTHER',
      expectedQuoteToken:quote.token,idempotencyKey:offlineKey,
      agreementNote:'Đặt mẫu cho buổi diễn tập. Chưa thu tiền và không yêu cầu chuyển tiền.',
    });
    assert.equal(booking.status,'CONFIRMED');
    results.orders.push({id:booking.id,kind:'OFFLINE',status:booking.status});
  }
  const inquiry = await api('/schedule-requests',guest.token,{
    householdId:hostId,kind:'PRIVATE_SCHEDULE',contact,idempotencyKey:key(tag,'inquiry'),
    message:marker+'Gia đình có bốn người. Nhà mình có thể đón nhóm vào buổi chiều và chuẩn bị một phần không có đậu phộng không ạ?',
    preferences:{participants:4,notes:'Nhóm có trẻ nhỏ và muốn đi bộ quãng ngắn.'},
  });
  results.requests.push({id:inquiry.request?.id??inquiry.id});
  const {thread} = await api('/chat/threads',guest.token,{kind:'HOUSEHOLD',id:hostId});
  await api('/chat/threads/'+thread.id+'/messages',guest.token,{
    key:key(tag,'ask'),text:marker+'Nhóm mình sẽ đến khoảng 10 giờ. Cho mình hỏi có chỗ để hành lý trước khi nhận phòng không?',
  });
  await api('/chat/threads/'+thread.id+'/messages',host.token,{
    key:key(tag,'answer'),text:marker+'Dạ có ạ. Nhà mình có thể để hành lý ở hiên đón khách. Anh chị nhắn hộ khi tới điểm hẹn nhé.',
  });
  results.threads.push({id:thread.id});
  assert.deepEqual(await money(),before,'Unexpected change in protected financial tables; investigate before retrying');
  await writeFile(join(work,'operations.json'),JSON.stringify({status:'PASS',...results},null,2)+'\n');
  console.log(JSON.stringify(results));
} finally {
  await connection.end();
}
