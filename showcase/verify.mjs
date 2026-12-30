import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dateInVietnam,digest,origin,readJson,saveJson,stateDirectory} from './runtime.mjs';
import {testDatabaseOptions} from '../backend/test/support/config.js';

const directory=stateDirectory(process.argv[2]??dateInVietnam());
const instance=await readJson(new URL('instance.json',directory));
assert.match(instance.schema,/^ctp_test_\d+_[0-9a-f]{16}$/);
const options=testDatabaseOptions({NODE_ENV:'test'});
assert.deepEqual([options.host,options.port],['127.0.0.1',33307]);
const require=createRequire(new URL('../backend/package.json',import.meta.url));
const connection=await require('mysql2/promise').createConnection({...options,database:instance.schema});
const result={schema:instance.schema,day:instance.day};
try{
  await connection.query('START TRANSACTION READ ONLY');
  const [[marker]]=await connection.query('SELECT run_token,migration_hash FROM __test_harness');
  assert.equal(digest(marker.run_token),instance.markerHash);
  assert.equal(marker.migration_hash,instance.migrationHash);
  for(const [key,sql] of Object.entries({
    orders:'SELECT source,status,COUNT(*) AS total FROM bookings GROUP BY source,status ORDER BY source,status',
    serviceSlots:'SELECT visibility,COUNT(*) AS total FROM service_slots GROUP BY visibility',
    payments:'SELECT source,disposition,COUNT(*) AS total,SUM(received_vnd) AS receivedVnd,SUM(applied_vnd) AS appliedVnd FROM payment_receipts GROUP BY source,disposition',
    outbound:'SELECT source,kind,status,COUNT(*) AS total,SUM(amount_vnd) AS amountVnd FROM finance_outbound_orders GROUP BY source,kind,status',
    directReceipts:"SELECT payment_method AS method,COUNT(*) AS total,SUM(amount_vnd) AS amountVnd FROM financial_entries WHERE entry_type='RECEIPT' GROUP BY payment_method",
    settlements:'SELECT COUNT(*) AS total FROM finance_settlements',
    checkedIn:'SELECT COUNT(*) AS total FROM booking_fulfillment f JOIN bookings b ON b.id=f.booking_id WHERE b.status=\'CONFIRMED\' AND f.checked_in_at IS NOT NULL',
    reviews:'SELECT moderation_status AS status, reply_status AS replyStatus, COUNT(*) AS total FROM reviews GROUP BY moderation_status,reply_status',
    rooms:'SELECT COUNT(*) AS total FROM rooms',
  })){
    [result[key]]=await connection.query(sql);
  }
  assert.ok(result.orders.reduce((sum,row)=>sum+Number(row.total),0)>=25);
  assert.ok(result.serviceSlots.some(row=>row.visibility==='PRIVATE'));
  assert.ok(result.payments.length>0);
  assert.ok(result.payments.every(row=>row.source==='DEMO'));
  assert.ok(result.outbound.some(row=>row.kind==='PAYOUT'&&row.status==='COMPLETED'));
  assert.ok(result.outbound.some(row=>row.kind==='REFUND'&&row.status==='COMPLETED'));
  assert.equal(result.reviews.reduce((sum,row)=>sum+Number(row.total),0),3);
  assert.ok(result.reviews.some(row=>row.replyStatus==='APPROVED'));
  assert.ok(result.directReceipts.some(row=>row.method==='CASH'));
  assert.ok(result.directReceipts.some(row=>row.method==='BANK_TRANSFER'));
}finally{
  await connection.rollback();
  await connection.end();
}

const publicData=async path=>{
  const response=await fetch(origin+'/api/v1/public/'+path);
  assert.ok(response.ok,path+' returned '+response.status);
  return (await response.json()).data;
};
const assertImage=async path=>{
  const response=await fetch(origin+'/api/v1'+path);
  assert.ok(response.ok && response.headers.get('content-type')?.startsWith('image/'),path);
  assert.ok((await response.arrayBuffer()).byteLength>0,path);
};
result.products=[];
for(const product of (await publicData('products?pageSize=100')).items){
  const {images}=await publicData('products/'+product.id+'/images');
  const cover=images.find(row=>row.isCover);
  assert.ok(cover,product.title);
  await assertImage(cover.url);
  result.products.push({title:product.title,coverUrl:cover.url});
}
assert.equal(result.products.length,12);
result.menuDishes=0;
for(const entry of (await publicData('services?pageSize=100')).items){
  const {service}=await publicData('services/'+entry.id);
  for(const dish of service.offers.flatMap(row=>row.addons??[])){
    assert.ok(dish.photoKey,dish.name);
    await assertImage('/media/'+dish.photoKey);
    result.menuDishes++;
  }
}
assert.equal(result.menuDishes,25);
result.banners=(await publicData('home-banners')).items.map(row=>({title:row.title,source:row.imageUrl}));
assert.equal(result.banners.length,2);
await saveJson(new URL('database-verification.json',directory),result);
console.log(JSON.stringify(result,null,2));
