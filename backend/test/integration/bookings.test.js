import assert from 'node:assert/strict';
import {before,after,test} from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import mysql from 'mysql2/promise';
import SwaggerParser from '@apidevtools/swagger-parser';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import sharp from 'sharp';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTestDatabase} from '../support/mysql.js';
import {insert} from '../support/fixtures.js';
import {testDatabaseOptions} from '../support/config.js';
import {databaseAccess} from '../../src/database.js';
import {authOptions} from '../../src/config/auth.js';
import {hashPassword} from '../../src/auth/passwords.js';
import {createAuthRepository} from '../../src/auth/repository.js';
import {createAuthService} from '../../src/auth/service.js';
import {createHouseholdRepository} from '../../src/households/repository.js';
import {createHouseholdService} from '../../src/households/service.js';
import {createCatalogRepository} from '../../src/catalog/repository.js';
import {createCatalogService} from '../../src/catalog/service.js';
import {offerConfigSchema} from '../../src/services/schemas.js';
import {createServiceRepository} from '../../src/services/repository.js';
import {createServiceService} from '../../src/services/service.js';
import {createRoomRepository} from '../../src/rooms/repository.js';
import {createRoomService} from '../../src/rooms/service.js';
import {createCalendarRepository} from '../../src/calendar/repository.js';
import {createCalendarService} from '../../src/calendar/service.js';
import {createBookingRepository} from '../../src/bookings/repository.js';
import {createBookingService} from '../../src/bookings/service.js';
import {financeLedgerOf, postProviderReceipt, recordDemoCapital, recordDemoDebt, recordObligation, reserveObligation} from '../../src/finance/ledger.js';
import {appendDemoPolicy,appendFinancePolicy} from '../../src/finance/policy.js';
import {createMockProvider,createSePaySandboxProvider} from '../../src/finance/payment-providers.js';
import {createSePayPollingProvider,createSePayPollStore} from '../../src/finance/sepay-polling.js';
import {vietQrFixture} from '../support/vietqr-fixture.js';
import {verifyVietQrImage} from '../../src/finance/vietqr.js';
import {createCooperation,demoCooperationTerms} from '../../src/finance/cooperation.js';
import {createFinanceRouter} from '../../src/finance/router.js';
import {createCustomerRequestService} from '../../src/customers/requests.js';
import {createContentRepository} from '../../src/content/repository.js';
import {createContentService} from '../../src/content/service.js';
import {createImageStorage} from '../../src/content/storage.js';
import {demoFulfillmentPolicy,cancellationAmounts,fulfillmentPolicyTerms,guaranteedAmount} from '../../src/finance/fulfillment-policy.js';
import demoFinanceTerms from '../../src/finance/demo-policy.json' with {type:'json'};
import {openApiDocument} from '../../src/openapi.js';
import {createApp} from '../../src/app.js';
import {createLogger} from '../../src/shared/logger.js';

let database,pool,access,authRepository,authService,households,catalog,services,rooms,calendar,repository,booking,server,url,contract,passwordHash,admin,customer,other,a,b,sequence=0;
const password='Long isolated booking fixture password',audit=()=>randomUUID(),actor=s=>authService.authenticate(s.accessToken);
const ref=data=>({revisionId:data.profile.revisionId,version:data.profile.version});
const ajv=addFormats(new Ajv({strict:false,allErrors:true}));
const command=detail=>({expectedToken:detail.booking.token,reason:'Ghi nhận quyết định phục vụ khách'});
const atNow=()=>new Date().toISOString().replace(/\.\d{3}Z$/,'Z');
async function account(role='CUSTOMER'){
  const u=await authRepository.transaction(tx=>tx.createUser({email:`booking-${++sequence}@example.invalid`,displayName:'Booking fixture',passwordHash,role}));
  return authService.login({email:u.email,password});
}
async function request(path,{session=customer,method='GET',body,query,origin=url}={}){
  const target=new URL(`${origin}/api/v1${path}`);for(const [key,value]of Object.entries(query??{}))target.searchParams.set(key,value);
  const response=await fetch(target,{method,headers:{...(session?{Authorization:`Bearer ${session.accessToken}`} : {}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const payload=await response.json();
  const key=`/api/v1${path.replace(/\/demo-payments\/\d+/g,'/demo-payments/{intentId}').replace(/\/reservations\/\d+/g,'/reservations/{reservationId}').replace(/\/cancellation-requests\/\d+/g,'/cancellation-requests/{requestId}').replace(/\/notifications\/\d+/g,'/notifications/{notificationId}').replace(/\/bookings\/\d+/g,'/bookings/{bookingId}').replace(/\/financial-entries\/\d+/g,'/financial-entries/{entryId}').replace(/\/reviews\/\d+/g,'/reviews/{reviewId}').replace(/\/households\/\d+/g,'/households/{householdId}')}`;
  const operation=contract.paths[key]?.[method.toLowerCase()];assert.ok(operation,`Undocumented ${method} ${key}`);
  const validator=ajv.compile((operation.responses[response.status]??operation.responses.default).content['application/json'].schema);
  assert.equal(validator(payload),true,JSON.stringify(validator.errors));assert.equal(response.headers.get('cache-control'),'no-store');
  return {status:response.status,data:payload.data,code:payload.error?.code,availability:payload.error?.availability};
}
let cuisineCategory,rentalCategory;
async function rentalFixture(){
  return rentalCategory??=(await catalog.createCategory(await actor(admin),{kind:'SERVICE',code:'EQUIPMENT_RENTAL',name:'Cho thuê thiết bị',isActive:true,reason:'Kiểm thử thuê'},audit())).category;
}
async function cuisineFixture(){
  return cuisineCategory??=(await catalog.createCategory(await actor(admin),{kind:'SERVICE',code:'CUISINE',name:'Ẩm thực',isActive:true,reason:'Kiểm thử bữa ăn'},audit())).category;
}
async function fixture(){
  const owner=await account(),auth=await actor(owner),adminAuth=await actor(admin);
  let h=await households.open(auth,{title:'Hộ du lịch booking',body:'Gia đình cung cấp lưu trú và trải nghiệm tại nhà vườn.',details:{address:'Ấp Bình Hòa, xã An Bình',locality:'Vĩnh Long',contactPhone:'0901234567'}},audit());
  await households.submit(auth,ref(h),audit());h=await households.review(adminAuth,h.profile.revisionId,{version:1,decision:'APPROVED'},audit());
  const host=await actor(owner);
  let place=await catalog.createPlace(host,{title:'Nhà vườn booking',body:'Điểm đón khách nghỉ ngơi và trải nghiệm trong vườn.',details:{address:'Ấp Bình Hòa, xã An Bình',locality:'Vĩnh Long'}},audit());
  await catalog.submitPlace(host,place.place.id,ref(place),audit());place=await catalog.reviewPlace(adminAuth,place.profile.revisionId,{version:1,decision:'APPROVED'},audit());
  const category=await catalog.createCategory(adminAuth,{kind:'SERVICE',code:`BK_${++sequence}`,name:'Trải nghiệm',isActive:true,reason:'Kiểm thử booking'},audit());
  let s=await services.create(host,{title:'Trải nghiệm booking',body:'Trải nghiệm theo khung giờ, kiểm soát sức chứa và tài nguyên.',categoryId:category.category.id,defaultPlaceId:place.place.id,defaultDurationMinutes:90},audit());
  // Historical multi-rate catalogue: seed persisted configurations directly.
  // The creation API now rejects these combinations for new activities.
  for(const [name,type,mode]of [['Khách ghép','PER_PERSON','SHARED'],['Thuê riêng','PER_GROUP','EXCLUSIVE'],['Thuê xe','PER_UNIT','SHARED'],['Theo giờ','PER_HOUR','SHARED']])await createServiceRepository(databaseAccess(pool)).transaction(tx=>tx.createOffer(s.service.id,h.household.id,offerConfigSchema.parse({name,pricingType:type,participationMode:mode,unitPriceVnd:100001,minParticipants:1,maxParticipants:10,terms:{scopeDescription:'Toàn bộ hoạt động trong khung giờ đã chọn.'},addons:[{key:'drink',name:'Nước uống',unitPriceVnd:10000,maxQuantity:10,isActive:true,resourceFree:true}],...(type==='PER_UNIT'?{unitLabel:'xe',maxUnits:10,participantsPerUnit:2}:{})})));
  s=await services.mine(host,s.service.id);await services.submit(host,s.service.id,{...ref(s),offersToken:s.offersToken},audit());s=await services.review(adminAuth,s.profile.revisionId,{version:1,decision:'APPROVED'},audit());
  const roomIds=[];
  for(let i=0;i<2;i++){
    let r=await rooms.create(host,{title:`Phòng booking ${i+1}`,body:'Phòng phục vụ theo từng đêm, có điều hòa và phòng tắm.',placeId:place.place.id,maxGuests:4,nightlyPriceVnd:400000},audit());
    await rooms.submit(host,r.room.id,{...ref(r),pricingToken:r.room.pricingToken},audit());r=await rooms.review(adminAuth,r.profile.revisionId,{version:1,decision:'APPROVED'},audit());roomIds.push(r.room.id);
  }
  return {owner,auth:host,householdId:h.household.id,serviceId:s.service.id,placeId:place.place.id,roomIds,offers:s.offers};
}
async function slot(extra={},f=a){
  const day=String(1+(sequence++%25)).padStart(2,'0');
  return (await calendar.createSlot(f.auth,{serviceId:f.serviceId,startsAt:`2035-11-${day}T07:00:00Z`,endsAt:`2035-11-${day}T08:30:00Z`,personCapacity:10,visibility:'PUBLIC',salesStatus:'OPEN',readinessStatus:'CONFIRMED',offers:f.offers.map(o=>({offerId:o.id})),...extra},audit())).slot;
}
const roomCart=(day='2035-12-01',f=a)=>({householdId:f.householdId,items:[{kind:'ROOM',roomId:f.roomIds[0],checkInDate:day,checkOutDate:new Date(Date.parse(day)+86400000).toISOString().slice(0,10),participants:2}]});
const serviceCart=(s,{participants=2,offer=0,units=1,addons=[]}={},home=a)=>({householdId:home.householdId,items:[{kind:'SERVICE',slotId:s.id,offerId:home.offers[offer].id,participants,units,addons}]});
async function held(cart,{session=customer,key=randomUUID()}={}){
  const q=await request('/bookings/quote',{session,method:'POST',body:cart});assert.equal(q.status,200,q.code);
  const body={...cart,contact:{name:'Khách kiểm thử',phone:'0901234567'},expectedQuoteToken:q.data.quote.token,idempotencyKey:key};
  const result=await request('/bookings',{session,method:'POST',body});assert.equal(result.status,201,result.code);return {...result.data,requestBody:body,quote:q.data.quote};
}
async function confirm(detail,owner=a.owner){const r=await request(`/households/me/bookings/${detail.booking.id}/confirm`,{session:owner,method:'POST',body:command(detail)});assert.equal(r.status,200,r.code);return r.data;}
async function entry(detail,extra){return request(`/households/me/bookings/${detail.booking.id}/financial-entries`,{session:a.owner,method:'POST',body:{expectedToken:detail.booking.token,idempotencyKey:randomUUID(),occurredAt:atNow(),note:'Ghi nhận thực tế có chứng từ',...extra}});}

before(async()=>{
  database=await createTestDatabase(process.env,{schema:'survey'});pool=mysql.createPool({...testDatabaseOptions(),database:database.name,connectionLimit:10});access=databaseAccess(pool);
  passwordHash=await hashPassword(password);authRepository=createAuthRepository(access);authService=createAuthService({repository:authRepository,options:authOptions({JWT_SECRET:randomBytes(32).toString('base64url')})});
  households=createHouseholdService({repository:createHouseholdRepository(access)});catalog=createCatalogService({repository:createCatalogRepository(access)});services=createServiceService({repository:createServiceRepository(access)});rooms=createRoomService({repository:createRoomRepository(access)});
  calendar=createCalendarService({repository:createCalendarRepository(access),serviceService:services,roomService:rooms});repository=createBookingRepository(access);booking=createBookingService({repository});
  contract=await SwaggerParser.dereference(structuredClone(openApiDocument),{resolve:{external:false}});
  server=createApp({logger:createLogger({env:{LOG_LEVEL:'silent'}}),authService,
    householdService:households,catalogService:catalog,serviceService:services,workspace:{database:access},bookingService:booking})
    .listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  url=`http://127.0.0.1:${server.address().port}`;
  admin=await account('ADMIN');customer=await account();other=await account();a=await fixture();b=await fixture();
});
after(async()=>{if(server)await new Promise(resolve=>server.close(resolve));await pool?.end();await database?.dispose();});

async function providerFixture(t,provider,clock,{cooperate=false,cutoff=null,fulfillment=false,fulfillmentStorage=null,requests=false,outboundOptions=null}={}){
  const timed={transaction:work=>repository.transaction(tx=>work({...tx,databaseNow:async()=>({now_at:clock.now})}))};
  await timed.transaction(async tx=>{
    if(!await tx.activeFinancePolicy(provider.source,clock.now))
      await appendFinancePolicy(tx,provider.source,demoFinanceTerms,new Date(fulfillment?'1969-12-30':'1969-12-31'));
    if(outboundOptions)await appendFinancePolicy(tx,provider.source,demoFinanceTerms,new Date(+clock.now-1000));
    if(cooperate&&!await tx.currentCooperationTerms(provider.source,clock.now)){
      await tx.addCooperationTerms({source:provider.source,effective_at:new Date(0),body:demoCooperationTerms});
    }
    if(fulfillment&&!await tx.fulfillmentPolicy(clock.now))await tx.addFulfillmentPolicy({effective_at:new Date(0),terms:JSON.stringify(demoFulfillmentPolicy)});
  });
  const cooperation=cooperate?createCooperation({repository:timed,provider,key:randomBytes(32),cutoff}):null;
  const service=createBookingService({repository:timed,paymentProvider:provider,financeLedgerEnabled:true,cooperation,
    fulfillmentSecret:fulfillment?randomBytes(32):null,fulfillmentStorage,outboundOptions});
  const timedRequests={transaction:work=>access.transaction(connection=>work(new Proxy(connection,{
    get(target,key){
      if(key==='execute')return (query,...args)=>query.sql==='SELECT UTC_TIMESTAMP(6) now_at'?
        Promise.resolve([[{now_at:clock.now}]]):target.execute(query,...args);
      const value=Reflect.get(target,key,target);
      return typeof value==='function'?value.bind(target):value;
    },
  })))};
  const listener=createApp({logger:createLogger({env:{LOG_LEVEL:'silent'}}),authService,bookingService:service,workspace:{database:access},
    customerRequestService:requests?createCustomerRequestService({database:timedRequests,serviceService:services,fulfillmentEnabled:fulfillment}):undefined,
    apiRouter:createFinanceRouter(service,authService,cooperation)}).listen(0,'127.0.0.1');
  await new Promise(resolve=>listener.once('listening',resolve));
  t.after(()=>new Promise(resolve=>listener.close(resolve)));
  const origin=`http://127.0.0.1:${listener.address().port}`;
  const call=async(path,{session=admin,method='GET',body,authorization}={})=>{
    const res=await fetch(origin+'/api/v1'+path,{method,headers:{...(authorization?{Authorization:authorization}:session?{Authorization:'Bearer '+session.accessToken}:{}),
      ...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
    return {status:res.status,payload:await res.json()};
  };
  const post=(path,body,session=admin,method='POST')=>call(path,{body,method,session});
  const place=async(day,household=a,nights=1)=>{
    const cart=roomCart(day,household),customerAuth=await actor(customer);
    cart.items[0].checkOutDate=new Date(Date.parse(day)+nights*86400000).toISOString().slice(0,10);
    const {quote}=await service.quote(customerAuth,cart);
    const held=await service.hold(customerAuth,{...cart,contact:{name:'Khách thử đối soát',phone:'0901234567'},
      expectedQuoteToken:quote.token,idempotencyKey:randomUUID()},audit());
    return service.transition(household.auth,held.booking.id,'confirm',command(held),audit());
  };
  return {post,call,place,service,origin,cooperation};
}

test('instant slot issues exactly one advance or full intent and posts through the existing ledger',async t=>{
  const {service,post}=await providerFixture(t,createMockProvider(),{now:new Date()});
  const auth=await actor(customer);
  await assert.rejects(calendar.serviceBookingPreference(b.auth,a.serviceId,true,audit()),{code:'FORBIDDEN'});
  const existing=await slot();
  await calendar.serviceBookingPreference(a.auth,a.serviceId,true,audit());
  t.after(()=>calendar.serviceBookingPreference(a.auth,a.serviceId,false,audit()));
  assert.equal((await calendar.getSlot(a.auth,existing.id)).slot.instantBooking,false);
  for(const mode of ['ADVANCE','FULL']){
    const scheduled=await slot({personCapacity:2,
      offers:[{offerId:a.offers[0].id,priceOverrideVnd:250000}]});
    assert.equal(scheduled.instantBooking,true);
    const cart=serviceCart(scheduled);
    const {quote}=await service.quote(auth,cart);
    assert.equal(quote.instant.advanceVnd,150000);
    assert.equal(quote.instant.fullVnd,500000);
    assert.equal(quote.instant.paymentMinutes,15);
    const body={...cart,contact:{name:'Khach test',phone:'0900000001'},expectedQuoteToken:quote.token,
      idempotencyKey:randomUUID(),paymentMode:mode};
    const booking=await service.hold(auth,body,audit());
    assert.equal(booking.booking.status,'PENDING');
    assert.equal(booking.payment.intents.length,1);
    assert.equal(booking.allowedActions.includes('confirm'),false);
    const intent=booking.payment.intents[0];
    const amountVnd=mode==='FULL'?500000:150000;
    assert.equal(intent.requiredVnd,amountVnd);
    assert.equal(intent.mode,mode==='FULL'?'FULL':'STANDARD');
    const replay=await service.hold(auth,body,audit());
    assert.equal(replay.booking.id,booking.booking.id);
    assert.equal(replay.payment.intents[0].referenceCode,intent.referenceCode);
    const result=await post(`/admin/bookings/${booking.booking.id}/demo-payments/${intent.id}`,
      {amountVnd,idempotencyKey:randomUUID()});
    assert.equal(result.status,200,JSON.stringify(result.payload));
    const {booking:confirmed,payment}=result.payload.data;
    assert.equal(confirmed.status,'CONFIRMED');
    assert.equal(payment.outstandingVnd,500000-amountVnd);
    assert.equal(payment.intents.filter(i=>i.canApply).length,mode==='FULL'?0:1);
  }
  const overridden=await slot({instantBooking:false});
  assert.equal(overridden.instantBooking,false);
});

test('SePay account lock excludes a second MySQL worker and preserves checkpoint on handover',async()=>{
  const one=await database.connect(), two=await database.connect();
  const accountId=randomUUID();
  const first=createSePayPollStore(one,accountId),second=createSePayPollStore(two,accountId);
  try{
    assert.equal(await first.acquire(),true);
    assert.equal(await second.acquire(),false);
    await assert.rejects(second.checkpoint(randomUUID()),/SEPAY_LOCK_LOST/);
    const cursor=randomUUID();
    await first.checkpoint(cursor);
    await first.release();
    assert.equal(await second.acquire(),true);
    assert.equal((await second.state()).cursor_id,cursor);
    assert.equal(await second.pending(),false);
  }finally{
    await database.closeConnection(one);
    await database.closeConnection(two);
  }
});

test('Sandbox v2 UUID is reconciled once and excess or late money cannot reopen a booking',async t=>{
  const clock={now:new Date()};
  const accountId=randomUUID(), accountNumber='00000000001';
  const provider=createSePayPollingProvider({accountId,token:'x'.repeat(64)});
  provider.verify({data:{id:accountId,account_number:accountNumber,bank_short_name:'TEST',active:1}});
  const {service}=await providerFixture(t,provider,clock);
  const auth=await actor(other);
  const schedule=await slot({instantBooking:true,personCapacity:2,offers:[{offerId:a.offers[0].id,priceOverrideVnd:250000}]});
  const cart=serviceCart(schedule);
  const {quote}=await service.quote(auth,cart);
  const booking=await service.hold(auth,{...cart,contact:{name:'Khach',phone:'0900000001'},
    expectedQuoteToken:quote.token,idempotencyKey:randomUUID(),paymentMode:'ADVANCE'},audit());
  const screen=await service.get(auth,booking.booking.id);
  const png=Buffer.from(screen.payment.intents[0].sandboxQrPng,'base64');
  assert.equal(png.subarray(1,4).toString(),'PNG');
  assert.equal(screen.payment.instructions.accountNumber,null);
  // MySQL timestamps the intent at insertion. Simulate a transfer after that
  // point, allowing for the provider timestamp's whole-second precision.
  const [[intentRow]]=await pool.execute('SELECT created_at FROM payment_intents WHERE id=?',
    [booking.payment.intents[0].id]);
  clock.now=new Date(+intentRow.created_at+2000);
  function event(id,code,amount){
    return provider.normalize({id,bank_account_id:accountId,account_number:accountNumber,transfer_type:'in',
      amount_in:amount,amount_out:0,transaction_date:new Date(+clock.now+7*3600_000).toISOString().slice(0,19).replace('T',' '),
      reference_number:'TEST',code});
  }
  const initial=event(randomUUID(),booking.payment.intents[0].referenceCode,100000);
  assert.equal((await service.ingestPolledPayment(initial)).applied,100000);
  assert.equal((await service.ingestPolledPayment(initial)).replayed,true);
  await assert.rejects(service.ingestPolledPayment({...initial,amountVnd:1}),{code:'IDEMPOTENCY_CONFLICT'});
  const extra=await service.ingestPolledPayment(event(randomUUID(),initial.code,80000));
  assert.equal(extra.applied,50000);
  assert.equal(extra.disposition,'EXCESS');
  const confirmed=await service.get(auth,booking.booking.id);
  assert.equal(confirmed.booking.status,'CONFIRMED');
  assert.equal(confirmed.payment.outstandingVnd,350000);
  clock.now=new Date(+clock.now+20*60000);
  const late=await service.ingestPolledPayment(event(randomUUID(),initial.code,50000));
  assert.equal(late.disposition,'LATE');
  assert.equal(late.applied,0);
});

test('production transfer and household payment options use the current booking ledger',async t=>{
  const clock={now:new Date()},accountId=randomUUID(),accountNumber='00000000001';
  const auth=await actor(other),regular=await actor(customer);
  const provider=createSePayPollingProvider({production:true,accountId,token:'x'.repeat(64),expectedAccountNumber:accountNumber,expectedHolder:'TEST FIXTURE'},
    {fetchQr:async url=>new Response(await vietQrFixture({bankBin:url.searchParams.get('bank'),accountNumber:url.searchParams.get('acc'),amount:Number(url.searchParams.get('amount')),content:url.searchParams.get('des')}))});
  provider.verify({data:{id:accountId,account_number:accountNumber,bank_short_name:'VietinBank',bank_bin:'970415',account_holder_name:'TEST FIXTURE',active:1}});
  provider.sync.status='HEALTHY';
  const {service}=await providerFixture(t,provider,clock,{fulfillment:true});
  const schedule=await slot({instantBooking:true,personCapacity:2,offers:[{offerId:a.offers[0].id,priceOverrideVnd:250000}]});
  const cart=serviceCart(schedule);
  assert.equal((await service.quote(regular,{...cart,paymentMethod:'AT_HOUSEHOLD'})).quote.instant,undefined);
  assert.equal((await service.quote(regular,cart)).quote.instant.fullVnd,500000);
  const {quote}=await service.quote(auth,cart);
  assert.equal(quote.instant.fullVnd,500000);
  const held=await service.hold(auth,{...cart,contact:{name:'Test',phone:'0900000001'},expectedQuoteToken:quote.token,
    idempotencyKey:randomUUID(),paymentMode:'FULL'},audit());
  const screen=await service.get(auth,held.booking.id);
  assert.equal(screen.payment.mode,'PLATFORM_VERIFIED');
  assert.equal(screen.payment.instructions.contentPrefix,'SEVQR ');
  assert.ok(screen.payment.intents[0].paymentQrPng);
  const [[intent]]=await pool.execute('SELECT created_at FROM payment_intents WHERE id=?',[held.payment.intents[0].id]);
  clock.now=new Date(+intent.created_at+2000);
  const event=provider.normalize({id:randomUUID(),bank_account_id:accountId,account_number:accountNumber,transfer_type:'in',
    amount_in:150000,amount_out:0,transaction_date:new Date(+clock.now+7*3600_000).toISOString().slice(0,19).replace('T',' '),
    transaction_content:`SEVQR ${held.payment.intents[0].referenceCode}`});
  assert.equal((await service.ingestPolledPayment(event)).applied,150000);
  assert.equal((await service.ingestPolledPayment(event)).replayed,true);
  const partiallyPaid=await service.get(auth,held.booking.id);
  assert.equal(partiallyPaid.booking.status,'PENDING');
  assert.equal(partiallyPaid.payment.outstandingVnd,350000);
  await service.ingestPolledPayment({...event,providerId:randomUUID(),amountVnd:350000});
  const confirmed=await service.get(auth,held.booking.id);
  assert.equal(confirmed.booking.status,'CONFIRMED');
  assert.equal(confirmed.payment.outstandingVnd,0);
  const ledger=await service.financeLedger(await actor(admin),held.booking.id);
  assert.equal(ledger.source,'PLATFORM_VERIFIED');
  assert.equal(ledger.ledger.accounts.PENDING_SERVICE,500000);
});

test('production bank transfer starts immediately for rooms, meals, experiences and mixed carts without host confirmation',async t=>{
  const clock={now:new Date()},accountId=randomUUID(),accountNumber='00000000001';
  const provider=createSePayPollingProvider({production:true,accountId,token:'x'.repeat(64),expectedAccountNumber:accountNumber,expectedHolder:'TEST FIXTURE'},{
    fetchQr:async()=>{throw new Error('Use local QR generation in the isolated test');},
  });
  provider.verify({data:{id:accountId,account_number:accountNumber,bank_short_name:'VietinBank',bank_bin:'970415',account_holder_name:'TEST FIXTURE',active:1}});
  provider.sync.status='HEALTHY';
  const {service}=await providerFixture(t,provider,clock,{fulfillment:true});
  await repository.transaction(tx=>appendFinancePolicy(tx,provider.source,{...demoFinanceTerms,advancePercent:100},new Date(+clock.now-1000)));
  const auth=await actor(customer);
  const scheduled=await slot({instantBooking:false,personCapacity:20,startsAt:'2038-03-03T07:00:00Z',endsAt:'2038-03-03T08:30:00Z'});
  const profile={categoryId:(await cuisineFixture()).id};
  let meal=await services.create(a.auth,{title:'Bữa ăn kiểm thử thanh toán',body:'Bữa ăn gia đình theo thực đơn tại điểm phục vụ.',categoryId:profile.categoryId,defaultPlaceId:a.placeId,defaultDurationMinutes:90},audit());
  const offer=(await services.createOffer(a.auth,meal.service.id,{name:'Thực đơn gia đình',mealMode:'MENU',participationMode:'SHARED',pricingType:'PER_PERSON',unitPriceVnd:0,minParticipants:1,maxParticipants:20,
    terms:{scopeDescription:'Bữa ăn theo thực đơn tại nhà vườn.'},addons:[{key:'meal',name:'Phần cơm',unitPriceVnd:100000,maxQuantity:20,isActive:true,resourceFree:true}]},audit())).offer;
  meal=await services.mine(a.auth,meal.service.id);
  await services.submit(a.auth,meal.service.id,{...ref(meal),offersToken:meal.offersToken},audit());
  const mealSlot=await slot({instantBooking:false,personCapacity:20,startsAt:'2038-03-03T10:00:00Z',endsAt:'2038-03-03T11:30:00Z'},{...a,serviceId:meal.service.id,offers:[offer]});
  const meals={kind:'SERVICE',slotId:mealSlot.id,offerId:offer.id,participants:2,addons:[{key:'meal',quantity:2}]};
  const carts=[
    roomCart('2038-03-01'),
    serviceCart(scheduled),
    {householdId:a.householdId,items:[meals]},
    {householdId:a.householdId,items:[...roomCart('2038-03-04').items,...serviceCart(scheduled).items,meals]},
  ];
  for(const items of carts){
    const cart={...items,paymentMethod:'BANK_TRANSFER'};
    const {quote}=await service.quote(auth,cart);
    assert.equal(quote.paymentFullOnly,true);
    assert.equal(quote.instant.fullVnd,quote.totalVnd);
    assert.equal(quote.instant.paymentMinutes,15);
    const input={...cart,contact:{name:'Khách kiểm thử',phone:'0900000001'},expectedQuoteToken:quote.token,idempotencyKey:randomUUID(),paymentMode:'FULL'};
    const held=await service.hold(auth,input,audit());
    assert.equal(held.booking.status,'PENDING');
    assert.equal(held.payment.intents.length,1);
    const paymentScreen=await service.get(auth,held.booking.id);
    const intent=paymentScreen.payment.intents[0];
    assert.equal(intent.requiredVnd,quote.totalVnd);
    await verifyVietQrImage(Buffer.from(intent.paymentQrPng,'base64'),{bankBin:'970415',accountNumber,amount:quote.totalVnd,content:'SEVQR '+intent.referenceCode});
    const owner=await service.get(a.auth,held.booking.id);
    assert.equal(owner.allowedActions.includes('confirm'),false);
    const replay=await service.hold(auth,input,audit());
    assert.equal(replay.payment.intents[0].id,intent.id);
    const [[stored]]=await pool.execute('SELECT created_at FROM payment_intents WHERE id=?',[intent.id]);
    clock.now=new Date(+stored.created_at+2000);
    const event=provider.normalize({id:randomUUID(),bank_account_id:accountId,account_number:accountNumber,transfer_type:'in',amount_in:quote.totalVnd,amount_out:0,
      transaction_date:new Date(+clock.now+7*3600000).toISOString().slice(0,19).replace('T',' '),transaction_content:'CT DEN:980T26.736555.SEVQR '+intent.referenceCode+'.CT tu sender toi receiver'});
    assert.equal(event.code,intent.referenceCode);
    const unmatched=await service.ingestPolledPayment({...event,code:null});
    assert.equal(unmatched.disposition,'UNMATCHED');
    assert.equal(unmatched.applied,0);
    assert.equal((await service.ingestPolledPayment(event)).applied,quote.totalVnd);
    assert.equal((await service.ingestPolledPayment(event)).replayed,true);
    const [[receipts]]=await pool.execute('SELECT COUNT(*) total,SUM(received_vnd) received FROM payment_receipts WHERE provider_tx_id=?',[event.providerId]);
    assert.equal(Number(receipts.total),1);
    assert.equal(Number(receipts.received),quote.totalVnd);
    for(const viewer of [auth,a.auth,await actor(admin)]){
      const confirmed=await service.get(viewer,held.booking.id);
      assert.equal(confirmed.booking.status,'CONFIRMED');
      assert.equal(confirmed.payment.outstandingVnd,0);
    }
  }
  const householdQuote=await service.quote(auth,{...roomCart('2038-03-06'),paymentMethod:'AT_HOUSEHOLD'});
  assert.equal(householdQuote.quote.instant,undefined);
});

test('a timely bank transfer rechecks expired holds and never restores a released reservation',async t=>{
  const clock={now:new Date()},accountId=randomUUID(),accountNumber='00000000001';
  const provider=createSePayPollingProvider({production:true,accountId,token:'x'.repeat(64),expectedAccountNumber:accountNumber,expectedHolder:'TEST FIXTURE'},{
    fetchBank:async()=>{throw Error('External calls forbidden');},fetchQr:async()=>{throw Error('Use local QR');},
  });
  provider.verify({data:{id:accountId,account_number:accountNumber,bank_short_name:'VietinBank',bank_bin:'970415',account_holder_name:'TEST FIXTURE',active:1}});
  provider.sync.status='HEALTHY';
  const {service,post,call}=await providerFixture(t,provider,clock,{fulfillment:true});
  const auth=await actor(customer);
  for(const [day,releaseFirst] of [['2040-03-01',false],['2040-03-03',true]]){
    clock.now=new Date();
    const cart={...roomCart(day),paymentMethod:'BANK_TRANSFER'}, {quote}=await service.quote(auth,cart);
    const held=await service.hold(auth,{...cart,expectedQuoteToken:quote.token,idempotencyKey:randomUUID(),
      contact:{name:'Khách đối soát',phone:'0900000001'},paymentMode:'FULL'},audit());
    const intent=held.payment.intents[0],bankAt=new Date(Date.parse(intent.expiresAt)-3000);
    clock.now=new Date(Date.parse(held.booking.holdExpiresAt)+2000);
    if(releaseFirst)assert.equal((await service.get(auth,held.booking.id)).booking.status,'EXPIRED');
    const event=provider.normalize({id:randomUUID(),bank_account_id:accountId,account_number:accountNumber,transfer_type:'in',
      amount_in:quote.totalVnd,amount_out:0,transaction_date:new Date(+bankAt+7*3600_000).toISOString().slice(0,19).replace('T',' '),
      transaction_content:'SEVQR '+intent.referenceCode});
    const receipt=await service.ingestPolledPayment(event);
    assert.equal(receipt.applied,releaseFirst?0:quote.totalVnd);
    assert.equal((await service.get(auth,held.booking.id)).booking.status,releaseFirst?'EXPIRED':'CONFIRMED');
    assert.equal((await service.ingestPolledPayment(event)).replayed,true);
    const [[notice]]=await pool.execute("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND event_key=? AND event_type='PAYMENT_REVIEW'",
      [admin.user.id,`receipt-review:${receipt.receiptId}`]);
    assert.equal(Number(notice.n),releaseFirst?1:0);
    const path=`/admin/finance/receipts/${receipt.receiptId}/notes`;
    const body={note:'Đang đối chiếu chứng từ của người chuyển',idempotencyKey:randomUUID()};
    assert.equal((await call(path,{session:customer})).status,403);
    assert.equal((await post(path,body,a.owner)).status,403);
    const saved=await post(path,body);
    assert.equal(saved.status,releaseFirst?200:409,JSON.stringify(saved.payload));
    if(releaseFirst){
      assert.equal((await post(path,body)).payload.data.replayed,true);
      assert.equal((await post(path,{...body,note:'Thay đổi căn cứ'})).status,409);
      const notes=await call(path);
      assert.equal(notes.payload.data.items.length,1);
      assert.equal(notes.payload.data.items[0].note,body.note);
      assert.equal((await service.get(auth,held.booking.id)).booking.status,'EXPIRED');
    }
  }
});

test('production household vouchers discount real QR totals, consume once and release expired holds',async t=>{
  const clock={now:new Date()},accountId=randomUUID(),accountNumber='00000000001';
  const provider=createSePayPollingProvider({production:true,accountId,token:'x'.repeat(64),expectedAccountNumber:accountNumber,expectedHolder:'TEST FIXTURE'},{
    fetchBank:async()=>{throw Error('External calls forbidden');},fetchQr:async()=>{throw Error('Use local QR');},
  });
  provider.verify({data:{id:accountId,account_number:accountNumber,bank_short_name:'VietinBank',bank_bin:'970415',account_holder_name:'TEST FIXTURE',active:1}});
  provider.sync.status='HEALTHY';
  const {service}=await providerFixture(t,provider,clock,{fulfillment:true});
  await repository.transaction(tx=>appendFinancePolicy(tx,provider.source,{...demoFinanceTerms,advancePercent:100},new Date(+clock.now-1000)));
  const auth=await actor(customer),owner=await actor(a.owner);
  const terms={kind:'PERCENT',value:20,maxDiscountVnd:50000,minimumVnd:100000,budgetVnd:50000,useLimit:1,
    startsAt:new Date(+clock.now-1000).toISOString(),endsAt:new Date(+clock.now+86400000).toISOString()};
  const code='REAL-HOST-20';
  const voucher=await service.createVoucher(owner,{...terms,code},false);
  assert.equal(voucher.sponsor,'HOUSEHOLD');
  assert.ok((await service.vouchers(owner,false)).items.some(item=>item.code===code));
  assert.ok((await service.vouchers(await actor(admin),true)).items.some(item=>item.code===code));
  await assert.rejects(service.createVoucher(auth,{...terms,code:'FORBIDDEN'},false),{code:'FORBIDDEN'});
  const cart={...roomCart('2039-02-01'),paymentMethod:'BANK_TRANSFER',voucherCode:code};
  const {quote}=await service.quote(auth,cart);
  assert.equal(quote.voucher.discountVnd,50000);
  assert.equal(quote.totalVnd,quote.voucher.grossVnd-50000);
  assert.equal(quote.instant.fullVnd,quote.totalVnd);
  const body={...cart,contact:{name:'Voucher test',phone:'0900000001'},expectedQuoteToken:quote.token,idempotencyKey:randomUUID(),paymentMode:'FULL'};
  const held=await service.hold(auth,body,audit());
  const intent=(await service.get(auth,held.booking.id)).payment.intents[0];
  await verifyVietQrImage(Buffer.from(intent.paymentQrPng,'base64'),{bankBin:'970415',accountNumber,amount:quote.totalVnd,content:'SEVQR '+intent.referenceCode});
  await assert.rejects(service.quote(auth,{...roomCart('2039-02-02'),voucherCode:code}),{code:'VOUCHER_UNAVAILABLE'});
  await assert.rejects(service.quote(auth,{...roomCart('2039-02-02',b),voucherCode:code}),{code:'VOUCHER_UNAVAILABLE'});
  assert.equal((await service.hold(auth,body,audit())).booking.id,held.booking.id);
  const [[stored]]=await pool.execute('SELECT created_at FROM payment_intents WHERE id=?',[intent.id]);
  clock.now=new Date(+stored.created_at+2000);
  const event=provider.normalize({id:randomUUID(),bank_account_id:accountId,account_number:accountNumber,transfer_type:'in',amount_in:quote.totalVnd,amount_out:0,
    transaction_date:new Date(+clock.now+7*3600000).toISOString().slice(0,19).replace('T',' '),transaction_content:'SEVQR '+intent.referenceCode});
  assert.equal((await service.ingestPolledPayment(event)).applied,quote.totalVnd);
  assert.equal((await service.ingestPolledPayment(event)).replayed,true);
  const confirmed=await service.get(auth,held.booking.id);
  assert.equal(confirmed.booking.status,'CONFIRMED');
  assert.equal(confirmed.payment.outstandingVnd,0);
  const [[used]]=await pool.execute('SELECT state,spent_vnd FROM finance_voucher_uses WHERE booking_id=?',[held.booking.id]);
  assert.equal(used.state,'USED');assert.equal(Number(used.spent_vnd),50000);
  const releasing='RELEASE-PRODUCTION';
  await service.createVoucher(owner,{...terms,code:releasing},false);
  const nextCart={...roomCart('2039-02-03'),paymentMethod:'BANK_TRANSFER',voucherCode:releasing};
  const nextQuote=(await service.quote(auth,nextCart)).quote;
  const next=await service.hold(auth,{...nextCart,contact:body.contact,expectedQuoteToken:nextQuote.token,idempotencyKey:randomUUID(),paymentMode:'FULL'},audit());
  clock.now=new Date(Date.parse(next.booking.holdExpiresAt)+1000);
  assert.equal((await service.get(auth,next.booking.id)).booking.status,'EXPIRED');
  const [[released]]=await pool.execute('SELECT state FROM finance_voucher_uses WHERE booking_id=?',[next.booking.id]);
  assert.equal(released.state,'RELEASED');
  assert.equal((await service.quote(auth,{...nextCart,items:roomCart('2039-02-04').items})).quote.voucher.discountVnd,50000);
});

test('production instant booking accepts 09:33 for 10:15 and caps payment expiry at service start',async t=>{
  const clock={now:new Date('2039-03-01T02:33:00Z')},accountId=randomUUID(),accountNumber='00000000001';
  const provider=createSePayPollingProvider({production:true,accountId,token:'x'.repeat(64),expectedAccountNumber:accountNumber,expectedHolder:'TEST FIXTURE'});
  provider.verify({data:{id:accountId,account_number:accountNumber,bank_short_name:'VietinBank',bank_bin:'970415',account_holder_name:'TEST FIXTURE',active:1}});
  provider.sync.status='HEALTHY';
  const {service}=await providerFixture(t,provider,clock,{fulfillment:true});
  const schedule=await slot({instantBooking:false,personCapacity:10,startsAt:'2039-03-01T03:15:00Z',endsAt:'2039-03-01T04:35:00Z'});
  const auth=await actor(customer),cart={...serviceCart(schedule),paymentMethod:'BANK_TRANSFER'};
  const quote=(await service.quote(auth,cart)).quote;
  assert.equal(quote.canHold,true);
  assert.equal(quote.holdExpiresAt,'2039-03-01T02:48:00.000Z');
  assert.equal(quote.holdPolicyVersion,'PRODUCTION_INSTANT_PAYMENT_V2');
  assert.equal((await service.quote(auth,{...cart,paymentMethod:'AT_HOUSEHOLD'})).quote.canHold,true);
  clock.now=new Date('2039-03-01T03:10:00Z');
  const near=(await service.quote(auth,cart)).quote;
  assert.equal(near.canHold,true);
  assert.equal(near.instant.paymentMinutes,5);
  assert.equal(near.holdExpiresAt,schedule.startsAt);
  const input={...cart,contact:{name:'Khách gần giờ',phone:'0900000001'},expectedQuoteToken:near.token,idempotencyKey:randomUUID(),paymentMode:'FULL'};
  const held=await service.hold(auth,input,audit());
  assert.equal(held.booking.holdExpiresAt,schedule.startsAt);
  const pending=await service.get(auth,held.booking.id);
  const reference=pending.payment.intents[0].referenceCode;
  const shortfall=provider.normalize({
    id:randomUUID(),bank_account_id:accountId,account_number:accountNumber,transfer_type:'in',
    amount_in:1,amount_out:0,
    transaction_date:new Date(+clock.now+7*3600000).toISOString().slice(0,19).replace('T',' '),
    transaction_content:`SEVQR ${reference}`,
  });
  assert.equal((await service.ingestPolledPayment(shortfall)).applied,1);
  assert.equal((await service.ingestPolledPayment(shortfall)).replayed,true);
  for(const viewer of [auth,a.auth,await actor(admin)]){
    const current=await service.get(viewer,held.booking.id);
    assert.equal(current.booking.status,'PENDING');
    assert.equal(current.payment.appliedVnd,1);
    assert.equal(current.payment.outstandingVnd,near.totalVnd-1);
  }
  clock.now=new Date(schedule.startsAt);
  for(const viewer of [auth,a.auth,await actor(admin)]){
    assert.equal((await service.get(viewer,held.booking.id)).booking.status,'EXPIRED');
  }
});

test('direct pay at household confirms once and records only actual receipts',async t=>{
  const clock={now:new Date('2039-03-03T03:10:00Z')},accountId=randomUUID();
  const provider=createSePayPollingProvider({production:true,accountId,token:'x'.repeat(64)});
  const {service}=await providerFixture(t,provider,clock,{fulfillment:true});
  const schedule=await slot({personCapacity:2,startsAt:'2039-03-03T03:15:00Z',endsAt:'2039-03-03T04:35:00Z'});
  const auth=await actor(customer),competing=await actor(other);
  const cart={...serviceCart(schedule),paymentMethod:'AT_HOUSEHOLD'};
  const {quote}=await service.quote(auth,cart);
  assert.equal(quote.bankTransferAvailable,false);
  assert.equal(quote.directConfirmation,true);
  assert.equal(quote.holdExpiresAt,null);
  const input={...cart,contact:{name:'Khách trả tại hộ',phone:'0900000001'},expectedQuoteToken:quote.token,idempotencyKey:randomUUID()};
  const [first, second]=await Promise.all([service.hold(auth,input,audit()),service.hold(auth,input,audit())]);
  assert.equal(first.booking.id,second.booking.id);
  assert.equal(Number(first.replayed)+Number(second.replayed),1);
  assert.equal(first.booking.status,'CONFIRMED');
  assert.equal(first.booking.summary.receivedVnd,0);
  assert.equal(first.booking.summary.balanceDueVnd,quote.totalVnd);
  assert.equal(first.payment,undefined);
  const [[set]]=await pool.execute('SELECT rs.status,rs.expires_at FROM bookings b JOIN reservation_sets rs ON rs.id=b.current_reservation_set_id WHERE b.id=?',[first.booking.id]);
  assert.deepEqual(set,{status:'COMMITTED',expires_at:null});
  const [[message]]=await pool.execute("SELECT COUNT(*) count FROM notifications WHERE event_key=? AND user_id=?",[`booking:${first.booking.id}:CONFIRMED`,a.owner.user.id]);
  assert.equal(Number(message.count),1);
  await assert.rejects(service.hold(competing,{...input,idempotencyKey:randomUUID()},audit()),{code:'AVAILABILITY_CONFLICT'});
  const host=await service.get(a.auth,first.booking.id);
  assert.ok(!host.allowedActions.includes('confirm'));
  const received=await service.addEntry(a.auth,first.booking.id,{
    type:'RECEIPT',receiptPurpose:'BALANCE',amountVnd:quote.totalVnd,paymentMethod:'CASH',
    occurredAt:clock.now.toISOString(),expectedToken:host.booking.token,idempotencyKey:randomUUID(),note:'Hộ nhận đủ tiền',
  },audit());
  assert.equal(received.booking.summary.balanceDueVnd,0);
  for(const viewer of [auth,a.auth,await actor(admin)]){
    const result=await service.get(viewer,first.booking.id);
    assert.equal(result.booking.status,'CONFIRMED');
    assert.equal(result.booking.summary.receivedVnd,quote.totalVnd);
  }
});

test('production webhook authenticates and deduplicates hints without confirming payment',async t=>{
  const accountId=randomUUID(),webhookKey='isolated-webhook-test-key-123456789';
  const provider=createSePayPollingProvider({
    production:true,accountId,token:'x'.repeat(64),expectedAccountNumber:'00000000001',webhookKey,
  });
  const {call}=await providerFixture(t,provider,{now:new Date()},{fulfillment:true});
  const endpoint='/payments/sepay/webhook';
  const event={id:432101,gateway:'VietinBank',accountNumber:'00000000001',transferType:'in',
    transferAmount:1000,transactionDate:'2035-11-20 09:00:00',referenceCode:'ISOLATED-UNVERIFIED',
    content:'SEVQR NEP0123456789ABCDEF01234567'};
  const post=(body,authorization=`Apikey ${webhookKey}`)=>call(endpoint,{method:'POST',session:null,body,authorization});
  assert.equal((await post(event,'Apikey invalid')).status,401);
  assert.equal((await post({...event,accountNumber:'00000000002'})).status,403);
  assert.equal((await post(event)).status,201);
  assert.equal((await post(event)).status,201);
  assert.equal((await post({...event,transferAmount:1001})).status,409);
  const [hints]=await pool.execute('SELECT status,verified_transaction_id FROM sepay_webhook_inbox WHERE account_id=?',[accountId]);
  assert.deepEqual(hints,[{status:'PENDING',verified_transaction_id:null}]);
  const [[receipts]]=await pool.execute('SELECT COUNT(*) total FROM payment_receipts WHERE provider_tx_id=?',[String(event.id)]);
  assert.equal(Number(receipts.total),0);
});

test('production settlement and payout require verified debit evidence and preserve source, recipient and idempotency',async t=>{
  const a=await fixture();
  const clock={now:new Date()},accountId=randomUUID(),accountNumber='00000000001',bankRows=new Map();
  const provider=createSePayPollingProvider({production:true,accountId,token:'x'.repeat(64),expectedAccountNumber:accountNumber,expectedHolder:'TEST FIXTURE'},{
    fetchBank:async url=>new Response(JSON.stringify({status:'success',data:bankRows.get(url.pathname.split('/').at(-1))}),{headers:{'Content-Type':'application/json'}}),
    fetchQr:async()=>{throw Error('Local QR');},
  });
  provider.verify({data:{id:accountId,account_number:accountNumber,bank_short_name:'VietinBank',bank_bin:'970415',account_holder_name:'TEST FIXTURE',active:1}});
  provider.sync.status='HEALTHY';
  const {service,post,call}=await providerFixture(t,provider,clock,{fulfillment:true,cooperate:true,
    outboundOptions:{key:randomBytes(32),permit:id=>String(id)===String(admin.user.id)}});
  await repository.transaction(tx=>appendFinancePolicy(tx,provider.source,{...demoFinanceTerms,advancePercent:100},new Date(+clock.now-500)));
  const auth=await actor(customer),adminActor=await actor(admin);
  const cart={...roomCart('2039-04-01',a),paymentMethod:'BANK_TRANSFER'};
  const quote=(await service.quote(auth,cart)).quote;
  const held=await service.hold(auth,{...cart,contact:{name:'Payout test',phone:'0900000001'},expectedQuoteToken:quote.token,idempotencyKey:randomUUID(),paymentMode:'FULL'},audit());
  const id=held.booking.id,intent=held.payment.intents[0];
  const [[stored]]=await pool.execute('SELECT created_at FROM payment_intents WHERE id=?',[intent.id]);
  clock.now=new Date(+stored.created_at+2000);
  const bankDate=()=>new Date(+clock.now+7*3600000).toISOString().slice(0,19).replace('T',' ');
  await service.ingestPolledPayment(provider.normalize({id:randomUUID(),bank_account_id:accountId,account_number:accountNumber,transfer_type:'in',amount_in:quote.totalVnd,amount_out:0,
    transaction_date:bankDate(),transaction_content:'SEVQR '+intent.referenceCode}));
  const settlement={idempotencyKey:randomUUID(),reason:'Đối chiếu phục vụ và thanh toán',itemAwards:[]};
  await assert.rejects(service.outboundSettle(adminActor,id,settlement,audit()),{code:'INVALID_STATE'});
  const ok=async promise=>{const r=await promise;assert.ok([200,201].includes(r.status),JSON.stringify(r.payload));return r.payload.data;};
  clock.now=new Date(held.booking.firstStartsAt);
  const code=(await ok(post('/bookings/'+id+'/fulfillment/issue-code',{},customer))).code;
  await ok(post('/households/me/bookings/'+id+'/fulfillment/check-in',{code},a.owner));
  clock.now=new Date(held.booking.lastEndsAt);
  await ok(post('/households/me/bookings/'+id+'/fulfillment/outcomes',{items:[{id:held.items[0].id,outcome:'SERVED'}]},a.owner));
  await ok(post('/households/me/bookings/'+id+'/fulfillment/confirm',{},a.owner));
  await ok(post('/bookings/'+id+'/fulfillment/confirm',{},customer));
  const settled=await service.outboundSettle(adminActor,id,settlement,audit());
  assert.equal(settled.settlement.serviceVnd,400000);
  assert.equal(settled.settlement.feeVnd,12000);
  assert.equal(settled.settlement.householdVnd,388000);
  assert.equal((await service.outboundSettle(adminActor,id,settlement,audit())).replayed,true);
  const account={bank:'VietinBank',accountNumber:'00000000002',holder:'HOUSEHOLD FIXTURE'};
  const home=await ok(post('/households/me/cooperation/payout-account',account,a.owner,'PUT'));
  const verification='/admin/cooperation/payout-verifications';
  assert.ok((await ok(call(verification))).items.some(row=>row.householdId===a.householdId));
  const revision={version:home.payout.version,last4:'0002',reason:'Đề nghị gửi lại tên chủ tài khoản'};
  const supplement=await ok(post('/admin/cooperation/'+a.householdId+'/payout-supplement',revision));
  assert.equal(supplement.payout.supplementReason,revision.reason);
  assert.ok(!(await ok(call(verification))).items.some(row=>row.householdId===a.householdId));
  const savedAgain=await ok(post('/households/me/cooperation/payout-account',account,a.owner,'PUT'));
  assert.equal(savedAgain.payout.version,home.payout.version+1);
  const blocked=await service.payoutOverview(adminActor);
  assert.equal(blocked.groups.find(group=>group.householdId===a.householdId).blocked.find(row=>row.id===id).reason,'UNVERIFIED_ACCOUNT');
  await assert.rejects(service.outboundCreate(adminActor,{kind:'PAYOUT',bookingIds:[id],idempotencyKey:randomUUID()}),{code:'INVALID_STATE'});
  await ok(post('/admin/cooperation/'+a.householdId+'/verify-payout',{version:savedAgain.payout.version,last4:'0002'}));
  const preview=await service.payoutOverview(adminActor);
  assert.equal(preview.groups.find(group=>group.householdId===a.householdId).eligible.find(row=>row.id===id).amountVnd,388000);
  const plan=await service.savePayoutSchedule(adminActor,{enabled:true,weekday:1,time:'09:00'},audit());
  assert.ok(plan.latestAt&&plan.nextAt);
  await service.sweepPayoutReview();
  await service.sweepPayoutReview();
  const [[notice]]=await pool.execute("SELECT COUNT(*) total FROM notifications WHERE user_id=? AND event_key LIKE 'payout-week:%'",[admin.user.id]);
  assert.equal(Number(notice.total),1);
  assert.equal((await service.outboundQueue(adminActor,{kind:'PAYOUT'})).items.length,0);
  const request={kind:'PAYOUT',bookingIds:[id],idempotencyKey:randomUUID(),expectedAmountVnd:388000,recipientVersion:savedAgain.payout.version};
  await assert.rejects(service.outboundCreate(adminActor,{...request,expectedAmountVnd:388001}),{code:'STALE_VERSION'});
  const order=(await service.outboundCreate(adminActor,request)).order;
  assert.equal(order.source,'PLATFORM_VERIFIED');assert.equal(order.amountVnd,388000);
  const listing=await ok(call('/admin/finance/outbound-orders?kind=PAYOUT&q=DC-'+id.padStart(6,'0')));
  assert.deepEqual(listing.items.map(item=>item.id),[order.id]);
  assert.ok(listing.items[0].householdName);
  assert.equal((await ok(call('/admin/finance/outbound-orders?q=DC-999999'))).items.length,0);
  assert.equal((await service.outboundCreate(adminActor,request)).order.id,order.id);
  await assert.rejects(service.outboundCreate(adminActor,{...request,idempotencyKey:randomUUID()}),{code:'FINANCIAL_CONFLICT'});
  const started=(await service.outboundAdmin(adminActor,{orderId:order.id,action:'start'})).order;
  assert.equal(started.recipient.accountNumber,account.accountNumber);
  await assert.rejects(service.outboundAdmin(adminActor,{orderId:order.id,action:'record',body:{reference:randomUUID(),outcome:'MATCH'}}),{code:'INVALID_REQUEST'});
  const txId=randomUUID(),row={id:txId,bank_account_id:accountId,account_number:accountNumber,transfer_type:'out',amount_in:0,amount_out:388000,
    transaction_date:bankDate(),transaction_content:'SEVQR '+order.code,reference_number:'BANK-OUT-123'};
  bankRows.set(txId,{...row,amount_out:387999});
  const body={transactionId:txId,confirmedRecipient:true};
  await assert.rejects(service.outboundAdmin(adminActor,{orderId:order.id,action:'record',body}),{code:'FINANCIAL_CONFLICT'});
  bankRows.set(txId,row);
  assert.equal((await service.outboundAdmin(adminActor,{orderId:order.id,action:'record',body})).order.status,'RECONCILING');
  assert.equal((await service.outboundAdmin(adminActor,{orderId:order.id,action:'reconcile'})).order.status,'COMPLETED');
  assert.equal((await service.outboundAdmin(adminActor,{orderId:order.id,action:'record',body})).order.status,'COMPLETED');
  const ledger=(await service.financeLedger(adminActor,id)).ledger;
  assert.equal(ledger.accounts.PAYOUT_SENT,388000);assert.equal(ledger.accounts.PLATFORM_FEE,12000);
  const host=await service.outboundHousehold(await actor(a.owner),{pageSize:25});
  assert.equal(host.source,'PLATFORM_VERIFIED');assert.equal(host.payoutSentVnd,'388000');
  assert.ok(host.orders.some(item=>item.id===order.id&&item.status==='COMPLETED'));
  const queue=await service.outboundBalances(adminActor,{},'payout');
  assert.ok(!queue.items.some(item=>item.id===id));
  await assert.rejects(service.outboundCreate(auth,{kind:'PAYOUT',bookingIds:[id],idempotencyKey:randomUUID()}),{code:'FORBIDDEN'});
  const refundCart={...roomCart('2039-05-01',a),paymentMethod:'BANK_TRANSFER'};
  const refundQuote=(await service.quote(auth,refundCart)).quote;
  const refundHeld=await service.hold(auth,{...refundCart,contact:{name:'Refund test',phone:'0900000001'},expectedQuoteToken:refundQuote.token,idempotencyKey:randomUUID(),paymentMode:'FULL'},audit());
  const refundId=refundHeld.booking.id,refundIntent=refundHeld.payment.intents[0];
  await service.ingestPolledPayment(provider.normalize({id:randomUUID(),bank_account_id:accountId,account_number:accountNumber,transfer_type:'in',amount_in:400000,amount_out:0,
    transaction_date:bankDate(),transaction_content:'SEVQR '+refundIntent.referenceCode}));
  const refundPaid=await service.get(a.auth,refundId);
  await service.transition(a.auth,refundId,'cancel',{...command(refundPaid),reason:'Hộ chủ động hủy và hoàn đủ tiền'},audit());
  const submitted=await service.outboundRecipient(auth,refundId,account,false,audit());
  const refundQueue=()=>ok(call('/admin/finance/outbound-balances/refund'));
  assert.equal((await refundQueue()).items.find(row=>row.id===refundId).recipientStatus,'PENDING');
  await service.outboundRecipient(adminActor,refundId,{version:submitted.version,last4:'0002',reason:'Đối chiếu thông tin người nhận hoàn'},true,audit());
  assert.equal((await refundQueue()).items.find(row=>row.id===refundId).recipientStatus,'VERIFIED');
  const refundOrder=(await service.outboundCreate(adminActor,{kind:'REFUND',bookingIds:[refundId],idempotencyKey:randomUUID()})).order;
  assert.equal(refundOrder.amountVnd,400000);
  await service.outboundAdmin(adminActor,{orderId:refundOrder.id,action:'start'});
  const refundTx=randomUUID();
  bankRows.set(refundTx,{...row,id:refundTx,amount_out:400000,transaction_date:bankDate(),transaction_content:'SEVQR '+refundOrder.code});
  await service.outboundAdmin(adminActor,{orderId:refundOrder.id,action:'record',body:{transactionId:refundTx,confirmedRecipient:true}});
  assert.equal((await service.outboundAdmin(adminActor,{orderId:refundOrder.id,action:'reconcile'})).order.status,'COMPLETED');
  assert.equal((await service.financeLedger(adminActor,refundId)).ledger.accounts.REFUND_SENT,400000);
});

test('adjustment preserves old rooms until full supplement and archives unpaid proposals without losing deposits',async t=>{
  const clock={now:new Date()};
  const {post,call,place,service}=await providerFixture(t,createMockProvider(),clock,{fulfillment:true,requests:true});
  const data=async promise=>{const result=await promise;assert.ok([200,201].includes(result.status),JSON.stringify(result.payload));return result.payload.data;};
  const adminActor=await actor(admin);
  async function pay(id,intent,amount,key=randomUUID()){
    return service.simulatePayment(adminActor,id,intent,{amountVnd:amount,idempotencyKey:key},audit());
  }
  const original=await place('2037-01-05');
  const id=original.booking.id,advance=original.payment.intents[0];
  const paid=await pay(id,advance.id,400000);
  const updatePrice=price=>pool.execute('UPDATE rooms SET nightly_price_vnd=? WHERE id=?',[price,a.roomIds[0]]);
  t.after(()=>updatePrice(400000));
  async function propose(current,date,accept=true,host=false){
    const requestPath=`${host?'/households/me':''}/bookings/${id}/change-requests`;
    const creation={expectedToken:current.booking.token,message:'Đổi lịch qua ngày đã thỏa thuận với hộ',idempotencyKey:randomUUID()};
    if(host)assert.equal((await post(requestPath,creation,b.owner)).status,403);
    const requested=await data(post(requestPath,creation,host?a.owner:customer));
    if(host)assert.equal((await data(post(requestPath,creation,a.owner))).request.id,requested.request.id);
    const path=`/households/me/schedule-requests/${requested.request.id}/proposals`;
    const input={expectedRequestToken:requested.request.token,items:roomCart(date).items,sourceItemIds:current.items.map(item=>item.id),
      terms:'Lịch thay đổi theo yêu cầu, giữ nguyên thứ tự phòng.'};
    const quote=await data(post(path+'/quote',input,a.owner));
    const sent=await data(post(path,{...input,expectedQuoteToken:quote.quote.token,idempotencyKey:randomUUID()},a.owner));
    const detail=await service.get(await actor(customer),id);
    assert.deepEqual(detail.activeProposal,{id:sent.proposal.id,requestId:requested.request.id});
    assert.equal((await service.get(adminActor,id)).activeProposal,undefined);
    return data(post(`/booking-proposals/${sent.proposal.id}/${accept?'accept':'reject'}`,
      {expectedToken:sent.proposal.token,idempotencyKey:randomUUID()},customer));
  }
  const current=()=>service.get(adminActor,id);
  await updatePrice(500000);
  const accepted=await propose(paid,'2037-01-06',true,true);
  assert.equal(accepted.proposal.status,'SENT');
  const awaiting=await current();
  assert.equal(awaiting.booking.firstStartsAt,paid.booking.firstStartsAt);
  assert.equal(awaiting.payment.adjustment.dueVnd,100000);
  const intent=awaiting.payment.intents.find(item=>item.canApply&&item.purpose==='BOOKING_ADJUSTMENT');
  assert.equal((await pay(id,advance.id,10000)).payment.unappliedVnd,10000);
  assert.equal((await pay(id,intent.id,40000)).payment.adjustment.dueVnd,60000);
  const [first,second]=await Promise.all([pay(id,intent.id,60000,'adjustment-repeat-key'),pay(id,intent.id,60000,'adjustment-repeat-key')]);
  assert.deepEqual([first.replayed,second.replayed].sort(),[false,true]);
  const improved=await current();
  assert.notEqual(improved.booking.firstStartsAt,paid.booking.firstStartsAt);
  assert.equal(improved.booking.totalVnd,500000);
  assert.equal(improved.fulfillment.stage,'READY_FOR_ARRIVAL');
  await updatePrice(450000);
  await propose(improved,'2037-01-07');
  const lower=await current();
  assert.equal(lower.booking.totalVnd,450000);
  assert.equal(lower.fulfillment.decisions[0].refundVnd,50000);
  await updatePrice(550000);
  await propose(lower,'2037-01-08',false);
  assert.equal((await current()).booking.firstStartsAt,lower.booking.firstStartsAt);
  await propose(lower,'2037-01-09');
  const open=await current(),topUp=open.payment.intents.find(item=>item.canApply&&item.purpose==='BOOKING_ADJUSTMENT');
  await pay(id,topUp.id,10000);
  clock.now=new Date(Date.parse(topUp.expiresAt)+1000);
  await service.sweepFulfillment();
  const after=await current();
  assert.equal(after.booking.firstStartsAt,lower.booking.firstStartsAt);
  assert.equal(after.fulfillment.decisions.at(-1).refundVnd,10000);
  await pay(id,topUp.id,90000);
  assert.equal((await current()).booking.totalVnd,450000);
  assert.equal((await service.financeLedger(adminActor,id)).ledger.accounts.REFUND_DUE,60000);
  assert.equal((await call('/admin/finance/fulfillment-queue')).status,200);
  t.diagnostic(`FINANCE_EVIDENCE ${JSON.stringify({adjustment:{originalVnd:paid.booking.totalVnd,waitingVnd:awaiting.payment.adjustment.dueVnd,
    raisedVnd:improved.booking.totalVnd,loweredVnd:lower.booking.totalVnd,refundDecreaseVnd:50000,refundAfterExpiryVnd:10000,
    oldCommitmentPreserved:after.booking.firstStartsAt===lower.booking.firstStartsAt}})}`);
});

test('private fulfillment images use storage validation and require booking ownership',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'nep-evidence-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const clock={now:new Date()};
  const storage=createImageStorage({NODE_ENV:'test',MEDIA_STORAGE_DIR:directory});
  const {place,origin,service}=await providerFixture(t,createMockProvider(),clock,{fulfillment:true,fulfillmentStorage:storage});
  const created=await place('2037-02-01');
  await service.simulatePayment(await actor(admin),created.booking.id,created.payment.intents[0].id,
    {amountVnd:400000,idempotencyKey:randomUUID()},audit());
  const base=`${origin}/api/v1/bookings/${created.booking.id}/fulfillment/images`;
  const request=async(session,url,init)=>fetch(url,{...init,headers:{...init?.headers,Authorization:`Bearer ${session.accessToken}`}});
  const png=await sharp({create:{width:20,height:20,channels:3,background:'white'}}).png().toBuffer();
  const upload={method:'POST',headers:{'Content-Type':'application/octet-stream'}};
  assert.equal((await request(other,base,{...upload,body:png})).status,403);
  assert.equal((await request(customer,base,{...upload,body:Buffer.from('not-an-image')})).status,422);
  const saved=await request(customer,base+'?itemId='+created.items[0].id,{...upload,body:png});
  assert.equal(saved.status,201);
  const url=base+'/'+(await saved.json()).data.id;
  const image=await request(customer,url);
  assert.equal(image.headers.get('content-type'),'image/webp');
  assert.equal(image.headers.get('cache-control'),'private, no-store');
  assert.equal((await request(other,url)).status,403);
  const booking=await service.get(await actor(customer),created.booking.id);
  assert.deepEqual(booking.fulfillment.events[0].details,{image:true});
});

test('direct payments of 50k and 300k leave 50k due, with private per-entry evidence',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'nep-direct-evidence-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const clock={now:new Date()};
  const storage=createImageStorage({NODE_ENV:'test',MEDIA_STORAGE_DIR:directory});
  const {call,origin,service}=await providerFixture(t,createMockProvider(),clock,{fulfillment:true,fulfillmentStorage:storage});
  const cart={items:roomCart('2040-04-01').items};
  const quote=(await service.quoteOffline(a.auth,cart)).quote;
  assert.equal(quote.totalVnd,400000);
  let detail=await service.recordOffline(a.auth,{...cart,contact:{name:'Minh Anh',phone:'0000000000'},
    agreementNote:'Hộ đã thống nhất thanh toán sau với khách.',paymentMethod:'BANK_TRANSFER',
    expectedQuoteToken:quote.token,idempotencyKey:randomUUID()},audit());
  const id=detail.booking.id;
  const post=(amountVnd,paymentMethod,externalReference=null)=>service.addEntry(a.auth,id,{
    expectedToken:detail.booking.token,idempotencyKey:randomUUID(),type:'RECEIPT',receiptPurpose:'BALANCE',amountVnd,
    paymentMethod,externalReference,occurredAt:clock.now.toISOString(),note:'Đã nhận khoản thanh toán trực tiếp.'},audit());
  clock.now=new Date(Date.now()+1000);
  detail=await post(50000,'BANK_TRANSFER','BANK-50000');
  await assert.rejects(post(50000,'BANK_TRANSFER','bank-50000'),{code:'IDEMPOTENCY_CONFLICT'});
  const txId=detail.entry.id;
  const image='/api/v1/bookings/'+id+'/financial-entries/'+txId+'/image';
  const bytes=await sharp({create:{width:20,height:20,channels:3,background:'white'}}).png().toBuffer();
  const proof=await fetch(origin+image.replace('/api/v1/bookings','/api/v1/households/me/bookings'),{
    method:'POST',headers:{authorization:'Bearer '+a.owner.accessToken,'content-type':'application/octet-stream'},body:bytes,
  });
  assert.equal(proof.status,201);
  const read=session=>fetch(origin+image,{headers:{authorization:'Bearer '+session.accessToken}});
  assert.equal((await read(other)).status,403);
  const authorized=await read(admin);
  assert.equal(authorized.status,200);
  assert.match(authorized.headers.get('content-type'),/^image\/webp/);
  detail=await service.get(a.auth,id);
  assert.equal(detail.entries.find(row=>row.id===txId).hasEvidence,true);
  detail=await post(300000,'CASH');
  assert.equal(detail.booking.summary.balanceDueVnd,50000);
  clock.now=new Date(detail.booking.lastEndsAt);
  detail=await service.transition(a.auth,id,'complete',command(detail),audit());
  const report=await call('/households/me/workspace/receivables',{session:a.owner});
  assert.equal(report.status,200);
  assert.equal(report.payload.data.items.find(row=>row.bookingId===id).balanceDueVnd,50000);
  detail=await post(50000,'CASH');
  assert.equal(detail.booking.summary.balanceDueVnd,0);
});

test('fulfillment check-in, completion exceptions and dispute funds share a booking transaction',async t=>{
  const clock={now:new Date('2034-01-15T00:00:00Z')};
  const {post,place,service}=await providerFixture(t,createMockProvider(),clock,{fulfillment:true});
  const adminActor=await actor(admin),customerActor=await actor(customer);
  const hour=3600_000;
  const make=async day=>{
    const pending=await place(day);
    const paid=await service.simulatePayment(adminActor,pending.booking.id,pending.payment.intents[0].id,
      {amountVnd:400000,idempotencyKey:randomUUID()},audit());
    assert.equal(paid.booking.status,'CONFIRMED');
    return paid;
  };
  const hostPath=id=>`/households/me/bookings/${id}/fulfillment`;
  const guestPath=id=>`/bookings/${id}/fulfillment`;
  const adminPath=id=>`/admin/bookings/${id}/fulfillment`;
  const guest=(id,action,body={})=>post(guestPath(id)+'/'+action,body,customer);
  const host=(id,action,body={})=>post(hostPath(id)+'/'+action,body,a.owner);
  const get=id=>service.get(adminActor,id);
  const come=async booking=>{
    const id=booking.booking.id;
    clock.now=new Date(booking.booking.firstStartsAt);
    const code=await guest(id,'issue-code');
    assert.equal(code.status,200,JSON.stringify(code.payload));
    assert.match(code.payload.data.code,/^\d{8}$/);
    const unauthorized=await post(hostPath(id)+'/check-in',{code:code.payload.data.code},b.owner);
    assert.equal(unauthorized.status,403);
    const incorrect=code.payload.data.code==='00000000'?'11111111':'00000000';
    assert.equal((await host(id,'check-in',{code:incorrect})).payload.error.code,'CHECK_IN_CODE_INVALID');
    const use=await host(id,'check-in',{code:code.payload.data.code});
    assert.equal(use.status,200,JSON.stringify(use.payload));
    assert.equal((await host(id,'check-in',{code:code.payload.data.code})).payload.error.code,'CHECK_IN_CODE_EXPIRED');
    const after=await get(id);
    assert.equal(after.fulfillment.stage,'IN_SERVICE');
    assert.equal(after.items[0].outcome,'UNRESOLVED');
    assert.equal(JSON.stringify(after).includes(code.payload.data.code),false);
    return id;
  };
  const finish=async booking=>{
    const {id,lastEndsAt}=booking.booking;
    clock.now=new Date(lastEndsAt);
    assert.ok((await get(id)).allowedActions.every(action=>action!=='complete'));
    await assert.rejects(service.transition(a.auth,id,'complete',command(await get(id)),audit()),{code:'INVALID_STATE'});
    const outcome=await host(id,'outcomes',{items:[{id:booking.items[0].id,outcome:'SERVED'}]});
    assert.equal(outcome.status,200,JSON.stringify(outcome.payload));
  };
  const both=await make('2036-11-01'),bothId=await come(both);
  await finish(both);
  assert.equal((await host(bothId,'confirm')).payload.data.fulfillment.stage,'WAITING_CONFIRMATION');
  const confirmed=await guest(bothId,'confirm');
  assert.equal(confirmed.payload.data.fulfillment.completionMethod,'BOTH');
  assert.equal(confirmed.payload.data.booking.status,'COMPLETED');
  assert.equal((await guest(bothId,'confirm')).payload.data.replayed,true);
  assert.equal((await service.financeLedger(adminActor,bothId)).ledger.accounts.HOUSEHOLD_DUE,0);

  const onlyHost=await make('2036-11-03'),onlyHostId=await come(onlyHost);
  await finish(onlyHost);
  await host(onlyHostId,'confirm');
  clock.now=new Date(+clock.now+49*hour);
  await service.sweepFulfillment();
  await service.sweepFulfillment();
  clock.now=new Date(+clock.now+24*hour);
  await service.sweepFulfillment();
  assert.equal((await get(onlyHostId)).fulfillment.reviewReason,'MISSING_CONFIRMATION');
  assert.equal((await get(onlyHostId)).booking.status,'CONFIRMED');

  const onlyCustomer=await make('2036-11-10'),onlyCustomerId=await come(onlyCustomer);
  await finish(onlyCustomer);
  await guest(onlyCustomerId,'confirm');
  clock.now=new Date(+clock.now+73*hour);
  await service.sweepFulfillment();
  assert.equal((await get(onlyCustomerId)).fulfillment.completionMethod,'CUSTOMER_TIMEOUT');

  const noShow=await make('2036-11-15'),noShowId=noShow.booking.id;
  clock.now=new Date(Date.parse(noShow.booking.firstStartsAt)+hour);
  const report=await host(noShowId,'no-show',{note:'Hộ đã chờ đủ thời gian và gọi điện cho khách',idempotencyKey:randomUUID()});
  assert.equal(report.payload.data.fulfillment.stage,'NO_SHOW_REVIEW');
  clock.now=new Date(+clock.now+73*hour);
  await service.sweepFulfillment();
  assert.equal((await get(noShowId)).booking.status,'CONFIRMED');
  const decision=await post(adminPath(noShowId)+'/admin-review',{decision:'ACCEPT_NO_SHOW',reason:'Đã đối chiếu cuộc gọi và nhật ký đón khách'});
  assert.equal(decision.status,200,JSON.stringify(decision.payload));
  assert.equal(decision.payload.data.booking.status,'NO_SHOW');
  assert.equal(decision.payload.data.fulfillment.decisions[0].compensationVnd,120000);

  const dispute=await make('2036-11-21'),disputeId=dispute.booking.id;
  const input={kind:'SERVICE',subject:'Khách yêu cầu xác minh',description:'Điều kiện thực tế chưa đúng thông tin đã chốt',
    requestedResolution:'Đề nghị xem xét hoàn một phần',idempotencyKey:randomUUID()};
  const opened=await guest(disputeId,'dispute',input);
  assert.equal(opened.status,200,JSON.stringify(opened.payload));
  const complaintId=opened.payload.data.complaintId;
  assert.equal((await guest(disputeId,'dispute',input)).payload.data.replayed,true);
  assert.equal((await service.financeLedger(adminActor,disputeId)).ledger.accounts.DISPUTED,400000);
  assert.equal((await service.financeLedger(adminActor,bothId)).ledger.accounts.DISPUTED,0);
  assert.equal((await host(disputeId,'dispute-reply',{complaintId,note:'Hộ cung cấp thông tin đối chiếu',idempotencyKey:randomUUID()})).status,200);
  const [adminNotices]=await pool.execute("SELECT navigation FROM notifications WHERE user_id=? AND event_key LIKE ?",
    [admin.user.id,`review:${disputeId}:dispute:${complaintId}:%`]);
  assert.equal(adminNotices.length,2);
  assert.equal((await get(disputeId)).fulfillment.disputes[0].reporterRole,'CUSTOMER');
  assert.equal((await service.get(customerActor,disputeId)).fulfillment.disputes[0].reporterName,undefined);
  const refuse=await post(adminPath(disputeId)+'/dispute-resolve',{complaintId,decision:'PARTIAL_REFUND',refundVnd:400001,reason:'Có căn cứ xác định khoản hoàn'});
  assert.equal(refuse.payload.error.code,'FINANCIAL_CONFLICT');
  const resolved=await post(adminPath(disputeId)+'/dispute-resolve',{complaintId,decision:'PARTIAL_REFUND',refundVnd:90000,reason:'Có căn cứ xác định khoản hoàn'});
  assert.equal(resolved.status,200,JSON.stringify(resolved.payload));
  const amounts=(await service.financeLedger(adminActor,disputeId)).ledger.accounts;
  assert.ok((await get(disputeId)).fulfillment.disputes[0].handlerName);
  assert.deepEqual([amounts.DISPUTED,amounts.REFUND_DUE,amounts.PENDING_SERVICE],[0,90000,310000]);

  await service.simulatePayment(adminActor,disputeId,dispute.payment.intents[0].id,
    {amountVnd:20000,idempotencyKey:randomUUID()},audit());
  const [receipt]=(await get(disputeId)).fulfillment.unallocatedRefunds;
  assert.equal(receipt.amountVnd,20000);
  assert.equal((await service.get(customerActor,disputeId)).fulfillment.unallocatedRefunds,undefined);
  const refund={receiptId:receipt.receiptId,reason:'Đã đối chiếu giao dịch đến sau với cùng đơn'};
  assert.equal((await post(adminPath(bothId)+'/unallocated-refund',refund)).status,404);
  assert.equal((await post(adminPath(disputeId)+'/unallocated-refund',refund)).status,200);
  assert.equal((await post(adminPath(disputeId)+'/unallocated-refund',refund)).status,200);
  assert.deepEqual((await get(disputeId)).fulfillment.unallocatedRefunds,[]);
  const afterRefund=(await service.financeLedger(adminActor,disputeId)).ledger.accounts;
  assert.deepEqual([afterRefund.UNALLOCATED,afterRefund.REFUND_DUE],[0,110000]);

  const cancelled=await make('2036-11-25'),cancelId=cancelled.booking.id;
  clock.now=new Date(Date.parse(cancelled.booking.firstStartsAt)-48*hour);
  const request=await service.cancellation(customerActor,cancelId,'request',null,
    {...command(await get(cancelId)),idempotencyKey:randomUUID()},audit());
  assert.equal(request.fulfillment.cancellationPreview.compensationVnd,60000);
  clock.now=new Date(+clock.now+30*hour);
  const result=await service.cancellation(a.auth,cancelId,'confirm',request.booking.pendingCancellation.id,
    {...command(await get(cancelId)),idempotencyKey:randomUUID()},audit());
  assert.equal(result.fulfillment.decisions[0].refundVnd,340000);
  assert.equal(result.fulfillment.decisions[0].compensationVnd,60000);
  t.diagnostic(`FINANCE_EVIDENCE ${JSON.stringify({
    both:{stage:confirmed.payload.data.fulfillment.stage,method:'BOTH',verified:true},
    silence:{hostOnly:(await get(onlyHostId)).fulfillment.stage,customerOnly:(await get(onlyCustomerId)).fulfillment.completionMethod},
    noShow:{status:decision.payload.data.booking.status,...decision.payload.data.fulfillment.decisions[0]},
    dispute:{initialVnd:400000,closedDisputedVnd:amounts.DISPUTED,refundVnd:amounts.REFUND_DUE,serviceVnd:amounts.PENDING_SERVICE},
    cancellation:result.fulfillment.decisions[0],
  })}`);
});

test('cancellation examples round integer VND and respect exact 24 and 72 hour boundaries',()=>{
  const startsAt=new Date('2030-01-04T07:00:00Z'),policy={...demoFulfillmentPolicy,guaranteeVnd:600000};
  const award=(hours,availableVnd)=>cancellationAmounts({policy,totalVnd:2000000,availableVnd,
    at:new Date(+startsAt-hours*3600_000),startsAt,cause:'CUSTOMER'});
  assert.equal(award(72,600000).refundVnd,600000);
  assert.equal(award(71,2000000).refundVnd,1700000);
  assert.equal(award(24,2000000).compensationVnd,300000);
  assert.equal(award(23,2000000).refundVnd,1400000);
  assert.equal(award(23,500000).compensationVnd,500000);
  const items=[{kind:'ROOM',totalVnd:100000},
    {kind:'SERVICE',serviceId:'3',totalVnd:100001,snapshot:{profile:{categoryId:'7'}}},
    {kind:'SERVICE',serviceId:'4',totalVnd:100000,snapshot:{profile:{categoryId:'8'}}}];
  assert.equal(guaranteedAmount(items,fulfillmentPolicyTerms.parse(demoFulfillmentPolicy)),90000);
  const special=fulfillmentPolicyTerms.parse({...demoFulfillmentPolicy,specialCategoryIds:['7'],specialServiceIds:['4']});
  assert.equal(guaranteedAmount(items,special),130001);
});

test('check-in rejects foreign and expired codes, partial service is explicit, and silence goes to review',async t=>{
  const clock={now:new Date('2034-02-01T00:00:00Z')};
  const {post,place,service}=await providerFixture(t,createMockProvider(),clock,{fulfillment:true});
  const adminActor=await actor(admin);
  const paid=async(day,household=a)=>{
    const detail=await place(day,household);
    return service.simulatePayment(adminActor,detail.booking.id,detail.payment.intents[0].id,
      {amountVnd:400000,idempotencyKey:randomUUID()},audit());
  };
  const first=await paid('2037-03-01'),second=await paid('2037-03-01',b);
  const firstId=first.booking.id,secondId=second.booking.id;
  const guest=(id,action,body={})=>post(`/bookings/${id}/fulfillment/${action}`,body,customer);
  const host=(id,action,body={},session=a.owner)=>post(`/households/me/bookings/${id}/fulfillment/${action}`,body,session);
  clock.now=new Date(first.booking.firstStartsAt);
  const one=(await guest(firstId,'issue-code')).payload.data.code;
  const two=(await guest(secondId,'issue-code')).payload.data.code;
  if(one!==two)assert.equal((await host(secondId,'check-in',{code:one},b.owner)).payload.error.code,'CHECK_IN_CODE_INVALID');
  const invalid=two==='11111111'?'22222222':'11111111';
  for(let i=one===two?0:1;i<5;i++){
    assert.equal((await host(secondId,'check-in',{code:invalid},b.owner)).payload.error.code,'CHECK_IN_CODE_INVALID');
  }
  assert.equal((await host(secondId,'check-in',{code:two},b.owner)).payload.error.code,'CHECK_IN_CODE_EXPIRED');
  assert.equal((await host(firstId,'check-in',{code:one})).status,200);
  clock.now=new Date(+clock.now+11*60000);
  assert.equal((await host(secondId,'check-in',{code:two},b.owner)).payload.error.code,'CHECK_IN_CODE_EXPIRED');
  const recorded=await host(firstId,'outcomes',{items:[{id:first.items[0].id,outcome:'PARTIALLY_SERVED',reason:'WEATHER',
    detail:{reason:'Điều kiện thời tiết thay đổi',served:'Đã cung cấp phần lưu trú',unserved:'Dịch vụ kèm theo chưa thực hiện'}}]});
  assert.equal(recorded.status,200,JSON.stringify(recorded.payload));
  assert.equal(recorded.payload.data.items[0].outcome,'PARTIALLY_SERVED');
  clock.now=new Date(Date.parse(second.booking.lastEndsAt)+121*3600_000);
  await service.sweepFulfillment();
  const remaining=await service.get(adminActor,secondId);
  assert.equal(remaining.booking.status,'CONFIRMED');
  assert.equal(remaining.fulfillment.reviewReason,'NO_CONFIRMATIONS');
});

test('Sandbox webhook uses a canonical provider transaction ID shared with reconciliation and preserves cash isolation',async t=>{
  const clock={now:new Date('2032-01-15T00:00:00Z')},bankAccount=randomUUID();
  const fixtureAccount='0000000002',bank=new Map(),credential='fixture-webhook-key';
  let unavailable=false;
  const provider=createSePaySandboxProvider({SEPAY_SANDBOX_ACCOUNT_ID:bankAccount,SEPAY_SANDBOX_ACCOUNT_NUMBER:fixtureAccount,
    SEPAY_SANDBOX_WEBHOOK_KEY:credential,SEPAY_SANDBOX_API_TOKEN:'fixture-sandbox-token',SEPAY_SANDBOX_BANK:'Ngân hàng thử'},
  async(url,options)=>{
    assert.equal(url.origin,'https://userapi-sandbox.sepay.vn');
    assert.equal(options.headers.Authorization,'Bearer fixture-sandbox-token');
    if(unavailable)return Response.json({status:'error'},{status:503});
    const data=url.pathname.endsWith('/transactions')?[...bank.values()].filter(row=>row.reference_number===url.searchParams.get('reference_number')):
      bank.get(url.pathname.split('/').at(-1));
    return Response.json({status:'success',data});
  });
  const {post,call,place,service}=await providerFixture(t,provider,clock);
  const add=(code,amount,at=clock.now)=>{
    const id=randomUUID(),reference=randomUUID();
    const date=new Date(+at+7*3600_000).toISOString().slice(0,19).replace('T',' ');
    bank.set(id,{id,bank_account_id:bankAccount,account_number:fixtureAccount,transfer_type:'in',amount_in:amount,amount_out:0,
      reference_number:reference,transaction_date:date,code,transaction_content:code});
    return {id,body:{id:bank.size,accountNumber:fixtureAccount,transferType:'in',transferAmount:amount,
      referenceCode:reference,transactionDate:date,code,content:code}};
  };
  const webhook=(event,authorization=`Apikey ${credential}`)=>call('/payments/sepay/sandbox/webhook',
    {session:null,method:'POST',body:event,authorization});
  const get=id=>actor(admin).then(actor=>service.get(actor,id));
  const first=await place('2036-09-01');
  const id=first.booking.id,code=first.payment.intents[0].referenceCode;
  assert.equal(first.payment.mode,'SEPAY_SANDBOX');
  assert.equal(first.payment.instructions.qrUrl,null);
  assert.equal(first.allowedActions.includes('reject'),false);
  assert.equal((await service.get(a.auth,id)).allowedActions.includes('reject'),false);
  await assert.rejects(service.transition(a.auth,id,'reject',command(first),audit()),{code:'INVALID_STATE'});
  const part=add(code,50000);
  assert.equal((await webhook(part.body,'Apikey invalid')).status,401);
  assert.equal((await webhook({...part.body,accountNumber:'0000000009'})).status,403);
  assert.equal((await webhook({...part.body,transferType:'out'})).payload.error.code,'INVALID_REQUEST');
  assert.equal((await webhook({...part.body,transferAmount:49999})).status,409);
  unavailable=true;
  assert.equal((await webhook(part.body)).status,503);
  assert.equal((await get(id)).payment.appliedVnd,0);
  unavailable=false;
  const duplicate=await Promise.all([webhook(part.body),webhook(part.body)]);
  assert.deepEqual(duplicate.map(r=>r.status),[201,201]);
  assert.equal((await get(id)).payment.appliedVnd,50000);
  assert.equal((await get(id)).payment.transactions.length,1);
  assert.equal((await post('/admin/finance/reconcile',{transactionId:part.id})).payload.data.replayed,true);
  const another=add(code,70000);
  assert.equal((await post('/admin/finance/reconcile',{transactionId:another.id},customer)).status,403);
  assert.equal((await post('/admin/finance/reconcile',{transactionId:another.id})).payload.data.applied,70000);
  const confirmed=await get(id);
  assert.equal(confirmed.booking.status,'CONFIRMED');
  const balance=confirmed.payment.intents.find(intent=>intent.purpose==='BOOKING_BALANCE');
  assert.equal((await webhook(add(balance.referenceCode,300000).body)).status,201);
  const paid=await get(id);
  assert.equal(paid.payment.appliedVnd,400000);
  assert.equal(paid.payment.unappliedVnd,20000);
  assert.deepEqual(paid.entries,[]);
  const ledger=await service.financeLedger(await actor(admin),id);
  assert.equal(ledger.source,'SEPAY_SANDBOX');
  assert.equal(ledger.ledger.accounts.PENDING_SERVICE,400000);
  assert.equal(ledger.ledger.accounts.UNALLOCATED,20000);
  const wrong=add('OUTSIDE-BOOKINGS',5000);
  assert.equal((await webhook(wrong.body)).status,201);
  assert.equal((await post('/admin/finance/reconcile',{transactionId:wrong.id})).payload.data.disposition,'UNMATCHED');
  const full=await place('2036-09-02');
  const attemptKey=randomUUID(),attemptPath=`/bookings/${full.booking.id}/payment-attempts`;
  assert.equal((await post(attemptPath,{mode:'FULL',idempotencyKey:attemptKey},other)).status,403);
  const fullAttempt=(await post(attemptPath,{mode:'FULL',idempotencyKey:attemptKey},customer)).payload.data;
  assert.equal(fullAttempt.amountVnd,400000);
  assert.notEqual(fullAttempt.referenceCode,full.payment.intents[0].referenceCode);
  const advanceAtSameTime=add(full.payment.intents[0].referenceCode,50000);
  const fullAtSameTime=add(fullAttempt.referenceCode,400000);
  const simultaneous=await Promise.all([webhook(advanceAtSameTime.body),webhook(fullAtSameTime.body)]);
  assert.deepEqual(simultaneous.map(row=>row.status),[201,201]);
  assert.equal((await get(full.booking.id)).booking.paymentStage,'PAID');
  assert.equal((await get(full.booking.id)).payment.appliedVnd,400000);
  const cancel=await place('2036-09-03');
  await service.transition(a.auth,cancel.booking.id,'cancel',command(cancel),audit());
  assert.equal((await webhook(add(cancel.payment.intents[0].referenceCode,120000).body)).status,201);
  assert.equal((await get(cancel.booking.id)).booking.status,'CANCELLED');
  assert.equal((await get(cancel.booking.id)).payment.appliedVnd,0);
  const expiry=await place('2036-09-04');
  const receivedBeforeExpiry=add(expiry.payment.intents[0].referenceCode,120000,clock.now);
  clock.now=new Date(+clock.now+31*60000);
  assert.equal((await webhook(receivedBeforeExpiry.body)).status,201);
  assert.equal((await get(expiry.booking.id)).booking.status,'EXPIRED');
  assert.equal((await get(expiry.booking.id)).payment.outstandingVnd,0);
  const queue=(await call('/admin/finance/receipts')).payload.data.items;
  assert.equal(queue.filter(row=>row.transactionId===part.id).length,1);
  assert.ok(queue.some(row=>row.disposition==='LATE'));
  assert.ok(queue.some(row=>row.disposition==='UNMATCHED'));
  assert.ok(queue.some(row=>row.disposition==='INELIGIBLE'));
  const review=(await call('/admin/finance/receipts?needsReview=true')).payload.data.items;
  assert.ok(review.length>0&&review.every(row=>row.disposition!=='APPLIED'));
  const list=(await call('/bookings',{session:customer})).payload.data.items;
  assert.equal(list.find(item=>item.id===id).paymentOverview.appliedVnd,400000);
  const policy=(await call('/admin/finance/policies')).payload.data.items[0];
  assert.equal((await post('/admin/finance/policies/'+policy.id,{monthlyFeeVnd:1},admin,'PATCH')).status,404);
  await repository.transaction(async tx=>{
    const fixtureReceipt={id:'1',received_vnd:10000,recorded_by:null};
    const verified=await tx.providerFinanceBook({source:'PLATFORM_VERIFIED',subject:`BOOKING:${id}`,bookingId:id});
    const mock=await tx.providerFinanceBook({source:'DEMO',subject:`BOOKING:${id}`,bookingId:id});
    await postProviderReceipt(tx,verified,fixtureReceipt,10000,'PENDING_SERVICE');
    await postProviderReceipt(tx,mock,{...fixtureReceipt,received_vnd:20000},20000,'PENDING_SERVICE');
    await assert.rejects(reserveObligation(tx,verified.id,{kind:'PAYOUT',amountVnd:1,idempotencyKey:'not-a-funded-order'},admin.user.id),
      {code:'FINANCIAL_CONFLICT'});
  });
  assert.equal((await service.financeLedger(await actor(admin),id)).ledger.receivedVnd,420000);
  const [totals]=await pool.execute(`SELECT b.source,
    SUM(IF(j.from_account='FUNDING_INPUT',j.amount_vnd,0)) received,
    SUM(IF(j.to_account='PENDING_SERVICE',j.amount_vnd,0)) allocated
    FROM finance_books b JOIN finance_journal j ON j.book_id=b.id WHERE b.booking_id=? GROUP BY b.source ORDER BY b.source`,[id]);
  assert.deepEqual(totals.map(row=>[row.source,row.received,row.allocated]),
    [['DEMO','20000','20000'],['PLATFORM_VERIFIED','10000','10000'],['SEPAY_SANDBOX','420000','400000']]);
});

test('Mock fee activation supports one month, early and late renewal, monthly revenue and existing booking rights',async t=>{
  const clock={now:new Date('2032-01-31T05:00:00Z')};
  const {post,call,place,service,cooperation}=await providerFixture(t,createMockProvider(),clock,{cooperate:true,cutoff:new Date(0)});
  const mine='/households/me/cooperation',adminPath=`/admin/cooperation/${a.householdId}`;
  assert.equal((await call(mine,{session:customer})).status,403);
  await assert.rejects(place('2036-10-01'),{code:'COOPERATION_INACTIVE'});
  const initial=(await call(mine,{session:a.owner})).payload.data;
  assert.equal(initial.status,'NOT_ACTIVATED');
  assert.equal(initial.acceptsBookings,false);
  await post(mine+'/agreement',{termsId:initial.terms.id},a.owner);
  const account=(await post(mine+'/payout-account',{bank:'Sandbox',holder:'Hộ thử',accountNumber:'0000000002'},a.owner,'PUT')).payload.data;
  assert.equal(account.payout.recipient,undefined);
  assert.equal((await post(adminPath+'/verify-payout',{version:8,last4:'0002'})).status,409);
  assert.equal((await post(adminPath+'/verify-payout',{version:account.payout.version,last4:'0002'})).status,200);
  const invoice=(months)=>post(mine+'/invoices',{months,idempotencyKey:randomUUID()},a.owner);
  const simulate=(intentId,amountVnd,key=randomUUID())=>post('/admin/finance/demo-fees/'+intentId,{amountVnd,idempotencyKey:key});
  const current=()=>call(mine,{session:a.owner}).then(response=>response.payload.data);
  const one=(await invoice(1)).payload.data;
  assert.equal(one.amountVnd,100000);
  await simulate(one.intentId,50000);
  assert.equal((await current()).status,'NOT_ACTIVATED');
  const key=randomUUID();
  const replay=await Promise.all([simulate(one.intentId,50000,key),simulate(one.intentId,50000,key)]);
  assert.deepEqual(replay.map(r=>r.payload.data.replayed).sort(),[false,true]);
  assert.equal((await current()).paidThrough,'2032-02-29T05:00:00.000Z');
  const booked=await place('2036-10-03');
  const paid=await post(`/admin/bookings/${booked.booking.id}/demo-payments/${booked.payment.intents[0].id}`,
    {amountVnd:400000,idempotencyKey:randomUUID()});
  assert.equal(paid.payload.data.booking.paymentStage,'PAID');
  clock.now=new Date('2032-02-10T05:00:00Z');
  const renewal=(await invoice(12)).payload.data;
  assert.equal(renewal.amountVnd,1200000);
  const extra=await simulate(renewal.intentId,1300000);
  assert.equal(extra.payload.data.disposition,'EXCESS');
  assert.equal((await current()).paidThrough,'2033-02-28T05:00:00.000Z');
  clock.now=new Date('2032-02-29T06:00:00Z');
  const recognize=()=>post('/admin/cooperation/revenue/recognize',{});
  assert.deepEqual((await recognize()).payload.data,{updated:1,revenue:{paidVnd:'1300000',recognizedVnd:'100000',deferredVnd:'1200000'}});
  assert.equal((await recognize()).payload.data.updated,0);
  clock.now=new Date('2033-03-02T03:00:00Z');
  assert.equal((await current()).status,'EXPIRED');
  await cooperation.sweepRenewals();
  await cooperation.sweepRenewals();
  const [reminders]=await pool.execute("SELECT navigation FROM notifications WHERE user_id=? AND event_type='COOPERATION_RENEWAL'",[a.owner.user.id]);
  assert.equal(reminders.length,1);
  assert.equal(reminders[0].navigation.screen,'cooperation');
  await assert.rejects(place('2036-10-04'),{code:'COOPERATION_INACTIVE'});
  assert.equal((await service.get(a.auth,booked.booking.id)).booking.status,'CONFIRMED');
  await post(mine+'/agreement',{termsId:initial.terms.id},a.owner);
  const late=(await invoice(3)).payload.data;
  assert.equal((await simulate(late.intentId,300000)).payload.data.applied,300000);
  assert.equal((await current()).paidThrough,'2033-06-02T03:00:00.000Z');
  const simultaneous=await Promise.all([invoice(6),invoice(6)]);
  assert.deepEqual(simultaneous.map(result=>result.status).sort(),[200,409]);
  const six=simultaneous.find(result=>result.status===200).payload.data;
  assert.equal(six.amountVnd,600000);
  const replaced=(await post(mine+'/payout-account',{bank:'Sandbox',holder:'Hộ thử',accountNumber:'0000000003'},a.owner,'PUT')).payload.data;
  assert.equal(replaced.payout.verifiedAt,null);
  assert.equal(replaced.acceptsBookings,false);
  assert.equal((await post(adminPath+'/verify-payout',{version:account.payout.version,last4:'0002'})).status,409);
  assert.equal((await post(adminPath+'/verify-payout',{version:replaced.payout.version,last4:'0003'})).status,200);
  assert.equal((await simulate(six.intentId,600000)).payload.data.applied,600000);
  assert.equal((await current()).paidThrough,'2033-12-02T03:00:00.000Z');
  clock.now=new Date('2036-10-05T09:00:00Z');
  assert.equal((await current()).status,'EXPIRED');
  const old=(await service.get(a.auth,booked.booking.id));
  assert.equal((await service.transition(a.auth,booked.booking.id,'complete',command(old),audit())).booking.status,'COMPLETED');
});

test('finance ledger preserves legacy receipts, versions policy and reserves funds atomically',async t=>{
  let now=new Date();
  const clock=extra=>({transaction:work=>repository.transaction(tx=>work({
    ...tx,databaseNow:async()=>({now_at:now}),...extra,
  }))});
  const baseline=await repository.transaction(tx=>appendDemoPolicy(tx,demoFinanceTerms,new Date(0)));
  const demoPaymentPolicy={version:1,advancePercent:30,paymentMinutes:30};
  const demo=createBookingService({repository:clock(),demoPaymentPolicy,financeLedgerEnabled:true});
  const legacy=createBookingService({repository:clock(),demoPaymentPolicy});
  const listener=createApp({logger:createLogger({env:{LOG_LEVEL:'silent'}}),authService,bookingService:demo}).listen(0,'127.0.0.1');
  await new Promise(resolve=>listener.once('listening',resolve));
  t.after(()=>new Promise(resolve=>listener.close(resolve)));
  const origin=`http://127.0.0.1:${listener.address().port}`;
  const get=(path,session=admin)=>request(path,{origin,session});
  const post=(path,body,session=admin)=>request(path,{origin,session,body,method:'POST'});
  const adminId=admin.user.id;
  const adminAuth=await actor(admin),customerAuth=await actor(customer);
  const create=async(service,day,f=a)=>{
    const cart=roomCart(day,f);
    const {quote}=await service.quote(customerAuth,cart);
    const body={...cart,contact:{name:'Khách demo',phone:'0901234567',email:null},expectedQuoteToken:quote.token,idempotencyKey:randomUUID()};
    const detail=await service.hold(customerAuth,body,audit());
    return {body,detail};
  };
  const advance=async(service,detail,f=a)=>{
    const id=detail.booking.id;
    const {payment:{intents:[intent]}}=await service.transition(f.auth,id,'confirm',command(detail),audit());
    return intent;
  };
  const path=id=>`/admin/bookings/${id}/finance-ledger`;
  const transfer=(service,id,intent,amount)=>service.simulatePayment(adminAuth,id,intent.id,{amountVnd:amount,idempotencyKey:randomUUID()},audit());

  const {detail:old}=await create(legacy,'2036-08-13');
  const oldIntent=await advance(legacy,old);
  await transfer(legacy,old.booking.id,oldIntent,120000);
  assert.equal((await get(path(old.booking.id))).data.ledger,null);
  const synced=(await post(`${path(old.booking.id)}/sync-demo`)).data.ledger;
  assert.equal(synced.receivedVnd,120000);
  assert.equal(synced.accounts.PENDING_SERVICE,120000);
  assert.equal(synced.policyId,undefined);
  assert.deepEqual((await post(`${path(old.booking.id)}/sync-demo`)).data.ledger,synced);

  const {detail:original,body}=await create(demo,'2036-08-14');
  const id=original.booking.id;
  const adminDetail=id=>get(`/admin/bookings/${id}`);
  assert.equal(original.terms.financePolicy,undefined);
  assert.equal((await adminDetail(id)).data.terms.financePolicy.id,baseline.id);
  const effectiveAt=new Date(+now+60000).toISOString();
  const policies='/admin/finance/policies';
  const policyInput={...demoFinanceTerms,advancePercent:50,transactionFeeBps:400,effectiveAt};
  assert.equal((await post(policies,policyInput,a.owner)).status,403);
  assert.equal((await get(policies,null)).status,401);
  assert.equal((await post(policies,{...policyInput,effectiveAt:now.toISOString()})).code,'INVALID_REQUEST');
  const created=await post(policies,policyInput);
  assert.equal(created.status,201,created.code);
  const next=created.data;
  assert.equal((await post(policies,policyInput)).code,'FINANCIAL_CONFLICT');
  assert.equal((await get(policies)).data.items[0].id,next.id);
  now=new Date(+now+60001);
  const {detail:later}=await create(demo,'2036-08-15',b);
  assert.equal((await adminDetail(later.booking.id)).data.terms.financePolicy.id,next.id);
  const replay=await demo.hold(customerAuth,body,audit());
  assert.equal(replay.replayed,true);
  assert.equal((await adminDetail(replay.booking.id)).data.terms.financePolicy.id,baseline.id);
  const originalIntent=await advance(demo,original);
  assert.equal(originalIntent.requiredVnd,120000);
  const laterIntent=await advance(demo,later,b);
  assert.equal(laterIntent.requiredVnd,200000);
  const broken=createBookingService({repository:clock({addPosting:async()=>{throw new Error('Injected journal failure');}}),
    demoPaymentPolicy,financeLedgerEnabled:true});
  await assert.rejects(transfer(broken,id,originalIntent,420000),/Injected journal failure/);
  const afterRollback=(await get(`/admin/bookings/${id}`)).data;
  assert.equal(afterRollback.booking.status,'PENDING');
  assert.deepEqual(afterRollback.payment.transactions,[]);
  assert.equal((await get(path(id))).data.ledger,null);
  await transfer(demo,id,originalIntent,420000);
  const ledger=(await get(path(id))).data.ledger;
  assert.equal(ledger.policyId,baseline.id);
  assert.equal(ledger.receivedVnd,420000);
  assert.equal(ledger.accounts.PENDING_SERVICE,400000);
  assert.equal(ledger.accounts.UNALLOCATED,20000);
  assert.equal(ledger.postings.length,2);
  assert.equal((await get(path(id),customer)).status,403);
  assert.equal((await request(path(id),{session:admin})).status,404);
  const hostPath=`/households/me/bookings/${id}/finance-ledger`;
  assert.equal((await get(hostPath,b.owner)).status,403);
  const hostLedger=(await get(hostPath,a.owner)).data.ledger;
  assert.equal(hostLedger.receivedVnd,420000);
  assert.equal(hostLedger.postings,undefined);
  assert.equal(hostLedger.reservations,undefined);
  const manual=await held(roomCart('2036-08-16'));
  const manualConfirmed=await confirm(manual);
  assert.equal((await entry(manualConfirmed,{type:'RECEIPT',amountVnd:100000,paymentMethod:'CASH',receiptPurpose:'DEPOSIT'})).status,201);
  assert.deepEqual((await get(path(manual.booking.id))).data,{source:'HOUSEHOLD_MANUAL',ledger:null});
  assert.equal((await post(`${path(manual.booking.id)}/sync-demo`)).status,404);

  const reservations=`${path(id)}/reservations`;
  const reserve={kind:'REFUND',idempotencyKey:randomUUID(),amountVnd:150000};
  assert.equal((await post(reservations,reserve,customer)).status,403);
  assert.equal((await post(reservations,reserve)).code,'FINANCIAL_CONFLICT');
  const allocate=(to,amountVnd)=>repository.transaction(tx=>recordObligation(tx,ledger.bookId,{
    from:'PENDING_SERVICE',to,amountVnd,reference:'DEMO-TEST-DECISION',eventKey:to,reason:'Quyết định thử nghiệm',actorId:adminId,
  }));
  const allocations=await Promise.allSettled([allocate('REFUND_DUE',200000),allocate('HOUSEHOLD_DUE',300000)]);
  assert.equal(allocations.filter(result=>result.status==='fulfilled').length,1);
  assert.equal(allocations.find(result=>result.status==='rejected').reason.code,'FINANCIAL_CONFLICT');
  let current=(await get(path(id))).data.ledger;
  const kind=current.accounts.REFUND_DUE?'REFUND':'PAYOUT';
  const due=kind==='REFUND'?'REFUND_DUE':'HOUSEHOLD_DUE';
  const reserved=kind==='REFUND'?'REFUND_RESERVED':'PAYOUT_RESERVED';
  const input={...reserve,kind};
  const races=await Promise.allSettled([
    repository.transaction(tx=>reserveObligation(tx,ledger.bookId,input,adminId)),
    repository.transaction(tx=>reserveObligation(tx,ledger.bookId,{...input,idempotencyKey:randomUUID(),amountVnd:200000},adminId)),
  ]);
  assert.equal(races.filter(result=>result.status==='fulfilled').length,1);
  assert.equal(races.find(result=>result.status==='rejected').reason.code,'FINANCIAL_CONFLICT');
  current=(await get(path(id))).data.ledger;
  assert.equal(current.reservations.length,1);
  const reservation=current.reservations[0];
  assert.equal(current.accounts[reserved],reservation.amountVnd);
  assert.equal(current.accounts[due]+current.accounts[reserved],kind==='REFUND'?200000:300000);
  const missing=current.accounts[due];
  if(missing){
    const remainder={...input,amountVnd:missing,idempotencyKey:randomUUID()};
    const repeated=await Promise.all([post(reservations,remainder),post(reservations,remainder)]);
    assert.deepEqual(repeated.map(r=>r.data.replayed).sort(),[false,true]);
    assert.equal((await post(reservations,{...remainder,amountVnd:missing+1})).code,'IDEMPOTENCY_CONFLICT');
  }
  const release=`${reservations}/${reservation.id}/release`;
  assert.equal((await post(release)).data.reservation.status,'RELEASED');
  assert.equal((await post(release)).data.replayed,true);
  current=(await get(path(id))).data.ledger;
  assert.equal(current.accounts[due],reservation.amountVnd);
  assert.equal(Object.values(current.accounts).reduce((sum,amount)=>sum+amount,0),current.receivedVnd);
  assert.equal((await post(`${path(old.booking.id)}/reservations/${reservation.id}/release`)).status,404);
  const accountingInput={amountVnd:48500,reference:'DEMO-FINANCE-EVIDENCE',eventKey:randomUUID(),
    reason:'Kiểm thử bút toán',actorId:adminId};
  await repository.transaction(tx=>recordDemoDebt(tx,ledger.bookId,accountingInput));
  const withDebt=(await get(path(id))).data.ledger;
  assert.deepEqual({...withDebt.accounts,DEBT:0},current.accounts);
  assert.equal(withDebt.receivedVnd,current.receivedVnd);
  assert.equal(withDebt.accounts.DEBT,48500);
  const platform=await repository.transaction(async tx=>financeLedgerOf(tx,await recordDemoCapital(tx,accountingInput)));
  assert.equal(platform.accounts.PLATFORM_FUNDS,48500);
  assert.equal(platform.subjectReference,'PLATFORM');
  assert.equal(withDebt.accounts.PLATFORM_FUNDS,0);
  await assert.rejects(repository.transaction(tx=>reserveObligation(tx,platform.bookId,reserve,adminId)),{code:'INVALID_REQUEST'});
});

test('isolated mock payments confirm only after sufficient funds and preserve duplicate, late and excess receipts', async () => {
  let now = new Date();
  const demo = createBookingService({
    repository:{transaction:work=>repository.transaction(tx=>work({...tx,databaseNow:async()=>({now_at:now})}))},
    demoPaymentPolicy:{version:1,advancePercent:30,paymentMinutes:30},
  });
  const app = createApp({logger:createLogger({env:{LOG_LEVEL:'silent'}}),authService,bookingService:demo});
  const listener = app.listen(0,'127.0.0.1');
  await new Promise(resolve=>listener.once('listening',resolve));
  const origin = `http://127.0.0.1:${listener.address().port}`;
  const get = (path,session=customer) => request(path,{origin,session});
  const post = (path,body,session=customer) => request(path,{origin,session,method:'POST',body});
  const create = async day => {
    const cart = roomCart(day);
    const {data:{quote}} = await post('/bookings/quote',cart);
    const held = await post('/bookings',{...cart,contact:{name:'Khách demo',phone:'0901234567'},expectedQuoteToken:quote.token,idempotencyKey:randomUUID()});
    assert.equal(held.status,201);
    const id = held.data.booking.id;
    const approved = await post(`/households/me/bookings/${id}/confirm`,command(held.data),a.owner);
    assert.equal(approved.status,200);
    assert.equal(approved.data.booking.status,'PENDING');
    assert.equal(approved.data.booking.paymentStage,'AWAITING_ADVANCE');
    const customerList=await get('/bookings');
    assert.equal(customerList.data.items.find(row=>row.id===id).paymentStage,'AWAITING_ADVANCE');
    assert.ok(Date.parse(approved.data.booking.holdExpiresAt)<=+now+1800000);
    assert.equal(approved.data.payment.intents[0].requiredVnd,120000);
    return {id,advance:`/admin/bookings/${id}/demo-payments/${approved.data.payment.intents[0].id}`};
  };
  try {
    const {id,advance}=await create('2035-12-26');
    const first={amountVnd:50000,idempotencyKey:randomUUID()};
    assert.equal((await post(advance,first)).status,403);
    assert.equal((await get(`/bookings/${id}`,other)).status,403);
    const repeats=await Promise.all([post(advance,first,admin),post(advance,first,admin)]);
    assert.deepEqual(repeats.map(r=>[r.status,r.code]),[[200,undefined],[200,undefined]]);
    assert.deepEqual(repeats.map(r=>r.data.replayed).sort(),[false,true]);
    assert.equal(repeats[0].data.payment.transactions.length,1);
    assert.equal(repeats[0].data.booking.status,'PENDING');
    assert.equal((await post(advance,{...first,amountVnd:60000},admin)).code,'IDEMPOTENCY_CONFLICT');
    const next=await post(advance,{amountVnd:70000,idempotencyKey:randomUUID()},admin);
    assert.equal(next.data.booking.status,'CONFIRMED');
    assert.equal(next.data.booking.paymentStage,'AWAITING_BALANCE');
    assert.equal((await get('/households/me/bookings',a.owner)).data.items.find(row=>row.id===id).paymentStage,'AWAITING_BALANCE');
    assert.equal(next.data.payment.appliedVnd,120000);
    const balance=next.data.payment.intents.find(intent=>intent.purpose==='BOOKING_BALANCE');
    const final=await post(`/admin/bookings/${id}/demo-payments/${balance.id}`,{amountVnd:300000,idempotencyKey:randomUUID()},admin);
    assert.equal(final.data.payment.appliedVnd,400000);
    assert.equal(final.data.booking.paymentStage,'PAID');
    assert.equal(final.data.payment.unappliedVnd,20000);
    assert.deepEqual(final.data.entries,[]);
    assert.equal((await get(`/bookings/${id}`)).data.payment.outstandingVnd,0);
    assert.equal((await get(`/households/me/bookings/${id}`,a.owner)).data.payment.appliedVnd,400000);
    assert.equal((await request(advance,{session:admin,method:'POST',body:first})).status,404);

    const timedOut=await create('2035-12-27');
    now=new Date(+now+1800001);
    const late=await post(timedOut.advance,{amountVnd:120000,idempotencyKey:randomUUID()},admin);
    assert.equal(late.data.booking.status,'EXPIRED');
    assert.equal(late.data.booking.paymentStage,'CLOSED');
    assert.equal(late.data.payment.outstandingVnd,0);
    assert.equal(late.data.payment.appliedVnd,0);
    assert.equal(late.data.payment.unappliedVnd,120000);

    const cancelled=await create('2035-12-28');
    const current=await get(`/bookings/${cancelled.id}`);
    const closed=await post(`/households/me/bookings/${cancelled.id}/cancel`,command(current.data),a.owner);
    assert.equal(closed.data.booking.status,'CANCELLED');
    assert.equal(closed.data.payment.outstandingVnd,0);
    const afterCancel=await post(cancelled.advance,{amountVnd:400000,idempotencyKey:randomUUID()},admin);
    assert.equal(afterCancel.data.booking.status,'CANCELLED');
    assert.equal(afterCancel.data.payment.unappliedVnd,400000);
  } finally {
    await new Promise(resolve=>listener.close(resolve));
  }
});

test('mounting booking routes preserves anonymous authentication and unrelated public routes',async()=>{
  const response=await request('/auth/login',{session:null,method:'POST',body:{email:customer.user.email,password}});assert.equal(response.status,200,response.code);
  const missing=await fetch(`${url}/api/v1/unrelated-public-route`);assert.equal(missing.status,404);
});
test('approved dining offers price dishes and keep dietary notes on the booked item',async()=>{
  const adminAuth=await actor(admin);
  const profile={categoryId:(await cuisineFixture()).id};
  const draft=await services.create(a.auth,{title:'Bữa cơm nhà vườn',body:'Bữa cơm theo thực đơn của hộ, phục vụ tại nhà vườn.',
    categoryId:profile.categoryId,defaultPlaceId:a.placeId,defaultDurationMinutes:90},audit());
  const id=draft.service.id;
  const base={participationMode:'SHARED',pricingType:'PER_PERSON',minParticipants:1,maxParticipants:10,
    terms:{scopeDescription:'Bữa cơm phục vụ tại nhà vườn.'}};
  const menu=(await services.createOffer(a.auth,id,{...base,name:'Chọn theo thực đơn',mealMode:'MENU',unitPriceVnd:0,
    addons:[{key:'rice',name:'Cơm sen',unitPriceVnd:60000,maxQuantity:8,isActive:true,resourceFree:true}]},audit())).offer;
  const host=(await services.createOffer(a.auth,id,{...base,name:'Hộ lên món',mealMode:'HOST_CHOICE',unitPriceVnd:100000},audit())).offer;
  const ready=await services.mine(a.auth,id);
  await services.submit(a.auth,id,{...ref(ready),offersToken:ready.offersToken},audit());
  await services.review(adminAuth,ready.profile.revisionId,{version:ready.profile.version,decision:'APPROVED'},audit());
  const meals=await services.publicList({page:1,pageSize:20,meals:'true'});
  assert.ok(meals.items.some(item=>item.id===id));
  assert.ok(!meals.items.some(item=>item.id===a.serviceId));
  const scheduled=await slot({startsAt:'2036-04-09T06:30:00Z',endsAt:'2036-04-09T08:00:00Z'},
    {...a,serviceId:id,offers:[menu,host]});
  const item={kind:'SERVICE',slotId:scheduled.id,offerId:menu.id,participants:3,dietaryNotes:'1 người dị ứng tôm'};
  const cart={householdId:a.householdId,items:[item]};
  assert.equal((await request('/bookings/quote',{method:'POST',session:customer,body:cart})).code,'MEAL_SELECTION_INVALID');
  const placed=await held({...cart,items:[{...item,addons:[{key:'rice',quantity:3}]}]});
  assert.equal(placed.quote.totalVnd,180000);
  assert.deepEqual(placed.items[0].snapshot.meal,{mode:'MENU',dietaryNotes:item.dietaryNotes});
  const hostQuote=await request('/bookings/quote',{method:'POST',session:customer,body:{...cart,items:[{...item,offerId:host.id}]}});
  assert.equal(hostQuote.data.quote.totalVnd,300000);
  assert.equal(hostQuote.data.quote.items[0].snapshot.meal.mode,'HOST_CHOICE');
  // The household can add a dish to a published menu on an already open slot.
  const {id:menuId,token:menuToken,structureToken:menuStructure,quantityRule,createdAt,...configuration}=menu;
  const newDish={key:'test-dish',name:'Món mới',unitPriceVnd:1000,maxQuantity:100,isActive:true,resourceFree:true};
  const updated=await services.updateOffer(a.auth,id,menuId,{expectedToken:menuToken,reason:'Cập nhật thực đơn',configuration:{...configuration,addons:[...configuration.addons,newDish]}},audit());
  assert.ok(updated.offer.addons.some(dish=>dish.key===newDish.key));
  const publicMenu=(await services.publicDetail(id)).service.offers.find(offer=>offer.id===menuId);
  assert.deepEqual(publicMenu.addons.find(dish=>dish.key===newDish.key),newDish);
  assert.ok((await services.publicList({page:1,pageSize:20,meals:'true'})).items.some(service=>service.id===id));
  const publicSlots=await calendar.publicSlots(id,{from:'2036-04-09T00:00:00Z',to:'2036-04-10T00:00:00Z',page:1,pageSize:20});
  assert.ok(publicSlots.items.some(entry=>(entry.slot??entry).id===scheduled.id));
  const newQuote=await request('/bookings/quote',{method:'POST',session:customer,body:{...cart,items:[{...item,addons:[{key:newDish.key,quantity:3}]}]}});
  assert.equal(newQuote.data.quote.totalVnd,3000);
  const original=await booking.get(await actor(customer),placed.booking.id);
  assert.equal(original.booking.totalVnd,180000);
  assert.equal(original.items[0].snapshot.offer.addons.some(dish=>dish.key===newDish.key),false);
  await assert.rejects(services.updateOffer(a.auth,id,menuId,{expectedToken:updated.offer.token,reason:'Thay cách tham gia',configuration:{...configuration,addons:[...configuration.addons,newDish],participationMode:'EXCLUSIVE'}},audit()),{code:'OFFER_CONFIGURATION_LOCKED'});
  await request(`/households/me/bookings/${placed.booking.id}/reject`,{method:'POST',session:a.owner,body:command(placed)});
});
test('owner records an agreed direct booking without a guest account or money movement', async () => {
  const sail = await slot({
    startsAt:'2036-05-10T07:00:00Z', endsAt:'2036-05-10T08:30:00Z', personCapacity:4,
  });
  const cart = roomCart('2036-05-09');
  cart.items.push(...serviceCart(sail, {participants:3}).items);
  const quotePath = '/households/me/bookings/offline/quote';
  const createPath = '/households/me/bookings/offline';
  const quote = session => request(quotePath, {session,method:'POST',body:{items:cart.items}});
  assert.equal((await quote(customer)).status,403);
  assert.equal((await quote(admin)).status,403);
  assert.equal((await quote(b.owner)).code,'AVAILABILITY_CONFLICT');
  const preview = await quote(a.owner);
  assert.equal(preview.status,200,preview.code);
  assert.equal(preview.data.quote.totalVnd,700003);
  assert.equal(preview.data.quote.holdExpiresAt,undefined);
  assert.equal((await request('/bookings/quote',{method:'POST',body:cart})).status,200);

  const body = {
    items:cart.items,contact:{name:'Khách trả lời qua điện thoại',phone:'0901234567',email:customer.user.email},
    channel:'PHONE',agreementNote:'Khách đã đồng ý ngày nhận phòng, số người và giá.',
    expectedQuoteToken:preview.data.quote.token,idempotencyKey:randomUUID(),
  };
  const create = (data=body,session=a.owner) => request(createPath, {session,method:'POST',body:data});
  assert.equal((await create(body,customer)).status,403);
  assert.equal((await create({...body,receivedVnd:100000})).code,'VALIDATION_ERROR');
  assert.equal((await create({...body,expectedQuoteToken:'0'.repeat(64)})).code,'QUOTE_CHANGED');
  const result = await create();
  assert.equal(result.status,201,result.code);
  const detail = result.data;
  assert.equal(detail.booking.source,'OFFLINE');
  assert.equal(detail.booking.offlineChannel,'PHONE');
  assert.equal(detail.booking.status,'CONFIRMED');
  assert.equal(detail.booking.customerId,null);
  assert.equal(detail.booking.holdExpiresAt,null);
  assert.equal(detail.booking.totalVnd,700003);
  await assert.rejects(
    pool.execute("UPDATE bookings SET status='PENDING',confirmed_at=NULL,hold_expires_at=UTC_TIMESTAMP()+INTERVAL 15 MINUTE WHERE id=?",[detail.booking.id]),
    e=>e.code==='ER_CHECK_CONSTRAINT_VIOLATED' && e.message.includes('ck_bookings_8')
  );
  assert.equal(detail.items.length,2);
  assert.equal(detail.entries.length,0);
  assert.deepEqual(detail.allowedActions,['cancel']);
  assert.equal(detail.history[0].actorType,'HOUSEHOLD');

  const [[set]] = await pool.execute(
    'SELECT rs.status,rs.acceptance_evidence FROM reservation_sets rs JOIN bookings b ON b.current_reservation_set_id=rs.id WHERE b.id=?',
    [detail.booking.id],
  );
  assert.equal(set.status,'COMMITTED');
  assert.equal(set.acceptance_evidence.note,body.agreementNote);
  const replay = await create();
  assert.equal(replay.status,201,replay.code);
  assert.equal(replay.data.booking.id,detail.booking.id);
  assert.equal(replay.data.replayed,true);
  assert.equal((await create({...body,agreementNote:'Một thỏa thuận khác'})).code,'IDEMPOTENCY_CONFLICT');
  const list = query => request('/households/me/bookings',{session:a.owner,query});
  assert.equal((await list({source:'OFFLINE',sort:'START_TIME'})).data.items[0].id,detail.booking.id);
  assert.equal((await request('/bookings',{query:{source:'OFFLINE'}})).data.total,0);
  assert.equal((await request(`/bookings/${detail.booking.id}`)).status,403);

  assert.equal((await request('/bookings/quote',{method:'POST',body:roomCart('2036-05-09')})).code,'AVAILABILITY_CONFLICT');
  const remaining = await request('/bookings/quote',{method:'POST',body:serviceCart(sail,{participants:2})});
  assert.deepEqual(remaining.availability,{itemIndex:0,remainingCapacity:1,reason:'GROUP_SIZE'});
  const cancelled = await request(`/households/me/bookings/${detail.booking.id}/cancel`,{
    session:a.owner,method:'POST',body:command(detail),
  });
  assert.equal(cancelled.status,200,cancelled.code);
  assert.equal((await request('/bookings/quote',{method:'POST',body:cart})).status,200);
});

test('online holds and direct commitments contend for one room in the same transaction scope', async () => {
  const guest = await account();
  const cart = roomCart('2036-06-12');
  const onlineQuote = await request('/bookings/quote',{session:guest,method:'POST',body:cart});
  const offlineQuote = await request('/households/me/bookings/offline/quote',{
    session:a.owner,method:'POST',body:{items:cart.items},
  });
  assert.equal(onlineQuote.status,200,onlineQuote.code);
  assert.equal(offlineQuote.status,200,offlineQuote.code);
  const common = {items:cart.items,contact:{name:'Khách kiểm thử',phone:'0901234567'}};
  const results = await Promise.all([
    request('/bookings',{session:guest,method:'POST',body:{
      ...common,householdId:a.householdId,idempotencyKey:randomUUID(),expectedQuoteToken:onlineQuote.data.quote.token,
    }}),
    request('/households/me/bookings/offline',{session:a.owner,method:'POST',body:{
      ...common,channel:'WALK_IN',agreementNote:'Khách đồng ý đặt phòng tại quầy.',
      idempotencyKey:randomUUID(),expectedQuoteToken:offlineQuote.data.quote.token,
    }}),
  ]);
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
  assert.equal(results.find(r=>r.status===409).code,'AVAILABILITY_CONFLICT');
});

test('owner queue can order closest live expiry and earliest start independently', async () => {
  const guest = await account();
  const late = await held(roomCart('2036-07-24'),{session:guest});
  const early = await held(roomCart('2036-07-22'),{session:guest});
  const query = {status:'PENDING',from:'2036-07-21T00:00:00Z',to:'2036-07-26T00:00:00Z',pageSize:1};
  const queue = sort => request('/households/me/bookings',{session:a.owner,query:{...query,sort}});
  assert.equal((await queue('HOLD_EXPIRY')).data.items[0].id,late.booking.id);
  assert.equal((await queue('START_TIME')).data.items[0].id,early.booking.id);
  assert.equal((await queue('UNKNOWN')).code,'VALIDATION_ERROR');
});

test('cart quotes do not reserve a slot and report the affected line after another guest books', async () => {
  const available = await slot({
    startsAt: '2036-04-15T07:00:00Z', endsAt: '2036-04-15T08:30:00Z', personCapacity: 4,
  });
  const cart = roomCart('2036-04-16');
  const competitor = await account();
  cart.items.push(...serviceCart(available, { participants: 4 }).items);
  const quoteForCart = () => request('/bookings/quote', { method: 'POST', body: cart });
  assert.equal((await quoteForCart()).status, 200);
  await held(serviceCart(available, { participants: 2 }), { session: competitor });
  const partial = await quoteForCart();
  assert.equal(partial.status, 409);
  assert.deepEqual(partial.availability, { itemIndex: 1, remainingCapacity: 2, reason:'GROUP_SIZE' });
  await held(serviceCart(available, { participants: 2 }), { session: competitor });
  const full = await quoteForCart();
  assert.equal(full.code, 'AVAILABILITY_CONFLICT');
  assert.deepEqual(full.availability, { itemIndex: 1, remainingCapacity: 0, reason:'FULL' });
  assert.equal((await request('/bookings/quote', { method: 'POST', body: roomCart('2036-04-16', b) })).status, 200);
});
test('atomic mixed basket snapshots two rooms, two slots, addons and server computed VND',async()=>{
  let second=await services.create(a.auth,{title:'Dịch vụ thứ hai tính giờ',body:'Hoạt động riêng của cùng hộ, đặt chung trong một booking.',categoryId:(await rentalFixture()).id,defaultPlaceId:a.placeId,defaultDurationMinutes:90},audit());
  await services.createOffer(a.auth,second.service.id,{name:'Theo giờ',pricingType:'PER_HOUR',participationMode:'SHARED',unitPriceVnd:100001,minParticipants:1,maxParticipants:10,terms:{scopeDescription:'Hoạt động riêng trọn khung giờ đã chọn.'}},audit());
  second=await services.mine(a.auth,second.service.id);await services.submit(a.auth,second.service.id,{...ref(second),offersToken:second.offersToken},audit());await services.review(await actor(admin),second.profile.revisionId,{version:1,decision:'APPROVED'},audit());
  const s1=await slot(),s2=await slot({}, {...a,serviceId:second.service.id,offers:second.offers}),cart=roomCart();
  cart.items.push({...cart.items[0],roomId:a.roomIds[1]},...serviceCart(s1,{addons:[{key:'drink',quantity:2}]}).items,{kind:'SERVICE',slotId:s2.id,offerId:second.offers[0].id,participants:2});
  const detail=await held(cart);assert.equal(detail.items.length,4);assert.equal(detail.booking.totalVnd,800000+200002+20000+150002);
  assert.equal(new Set(detail.items.filter(i=>i.kind==='SERVICE').map(i=>i.serviceId)).size,2);
  assert.equal(detail.items[0].startsAt,'2035-12-01T07:00:00.000Z');assert.equal(detail.items[0].endsAt,'2035-12-02T05:00:00.000Z');
  assert.ok(detail.items.every(i=>i.snapshot.title));assert.equal(detail.booking.status,'PENDING');
  const replay=await request('/bookings',{method:'POST',body:detail.requestBody});assert.equal(replay.data.booking.id,detail.booking.id);assert.equal(replay.data.replayed,true);
  assert.equal((await request('/bookings',{method:'POST',body:{...detail.requestBody,contact:{name:'Changed',phone:'0901234567'}}})).code,'IDEMPOTENCY_CONFLICT');
  await confirm(detail);
});
test('two customers racing for the last room produce one hold and no partial basket',async()=>{
  const cart=roomCart('2035-12-03'),s=await slot();cart.items.push(...serviceCart(s).items);
  const q=await booking.quote(await actor(customer),cart),base={...cart,contact:{name:'Khách',phone:'0901234567'},expectedQuoteToken:q.quote.token};
  const results=await Promise.all([customer,other].map(session=>request('/bookings',{session,method:'POST',body:{...base,idempotencyKey:randomUUID()}})));
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);assert.equal(results.find(r=>r.status===409).code,'AVAILABILITY_CONFLICT');
  const winner=results.find(r=>r.status===201).data;assert.equal(winner.items.length,2);await confirm(winner);
});
test('service capacity, exclusive bookings and per-unit resource quotas are enforced',async()=>{
  const resource=(await calendar.createResource(a.auth,{code:`VEH_${++sequence}`,name:'Xe đạp đôi',resourceType:'POOL',totalQuantity:2,maxPeoplePerUnit:2},audit())).resource;
  const s=await slot({personCapacity:10,assignments:[{resourceId:resource.id,quantity:2,allocationMode:'PER_BOOKING_QUOTA',rules:a.offers.map(o=>({offerId:o.id,usageBasis:o.pricingType==='PER_UNIT'?'PER_UNIT':'FIXED',unitsRequired:1,maxPeoplePerUnit:2}))}]});
  let d=await held(serviceCart(s,{offer:2,participants:4,units:2}));await confirm(d);
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:serviceCart(s,{offer:2,participants:1})})).code,'AVAILABILITY_CONFLICT');
  const s2=await slot({personCapacity:2});d=await held(serviceCart(s2,{participants:2,offer:1}));await confirm(d);
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:serviceCart(s2,{participants:1})})).code,'AVAILABILITY_CONFLICT');
});
test('expired holds stop consuming capacity before worker runs; confirmation persists expiry',async()=>{
  const d=await held(roomCart('2035-12-05'));
  await pool.execute('UPDATE bookings SET hold_expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?',[d.booking.id]);
  await pool.execute("UPDATE reservation_sets SET hold_started_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 MINUTE),expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE booking_id=?",[d.booking.id]);
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:roomCart('2035-12-05')})).status,200);
  const r=await request(`/households/me/bookings/${d.booking.id}/confirm`,{session:a.owner,method:'POST',body:command(d)});assert.equal(r.code,'HOLD_EXPIRED');
  const [[row]]=await pool.execute('SELECT status FROM bookings WHERE id=?',[d.booking.id]);assert.equal(row.status,'EXPIRED');
});
test('expiry worker releases held items and records one system transition on repeated sweeps',async()=>{
  const d=await held(roomCart('2035-12-06'));
  await pool.execute('UPDATE bookings SET hold_expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?',[d.booking.id]);
  assert.equal((await booking.expireHolds()).expired,1);assert.equal((await booking.expireHolds()).expired,0);
  const result=(await request(`/bookings/${d.booking.id}`)).data;assert.equal(result.booking.status,'EXPIRED');assert.equal(result.history.filter(h=>h.to==='EXPIRED').length,1);
});
test('price changes require a new quote but never rewrite held snapshots',async()=>{
  const cart=roomCart('2035-12-07'),q=await booking.quote(await actor(customer),cart);
  await pool.execute('UPDATE rooms SET nightly_price_vnd=450000 WHERE id=?',[a.roomIds[0]]);
  const bad=await request('/bookings',{method:'POST',body:{...cart,contact:{name:'Khách',phone:'0901234567'},expectedQuoteToken:q.quote.token,idempotencyKey:randomUUID()}});assert.equal(bad.code,'QUOTE_CHANGED');
  const d=await held(cart);await pool.execute('UPDATE rooms SET nightly_price_vnd=400000 WHERE id=?',[a.roomIds[0]]);
  assert.equal((await confirm(d)).items[0].unitPriceVnd,450000);
});
test('rejection and owner cancellation release the basket; legacy customer cancellation is blocked',async()=>{
  let d=await held(roomCart('2035-12-08'));
  let r=await request(`/households/me/bookings/${d.booking.id}/reject`,{session:a.owner,method:'POST',body:command(d)});assert.equal(r.data.booking.status,'REJECTED');
  d=await confirm(await held(roomCart('2035-12-08')));
  assert.equal((await request(`/bookings/${d.booking.id}/cancel`,{method:'POST',body:command(d)})).code,'CANCELLATION_REQUEST_REQUIRED');
  r=await request(`/households/me/bookings/${d.booking.id}/cancel`,{session:a.owner,method:'POST',body:command(d)});assert.equal(r.data.booking.status,'CANCELLED');
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:roomCart('2035-12-08')})).status,200);
});

test('cash ledger is append only, idempotent, caps receipts/refunds and distinguishes agreements',async()=>{
  let d=await confirm(await held(roomCart('2035-12-09')));
  const body={expectedToken:d.booking.token,idempotencyKey:randomUUID(),occurredAt:atNow(),note:'Nhận tiền mặt',type:'RECEIPT',amountVnd:200000,paymentMethod:'CASH',receiptPurpose:'DEPOSIT'};
  let r=await request(`/households/me/bookings/${d.booking.id}/financial-entries`,{session:a.owner,method:'POST',body});assert.equal(r.status,201,r.code);d=r.data;
  const replay=await request(`/households/me/bookings/${d.booking.id}/financial-entries`,{session:a.owner,method:'POST',body});assert.equal(replay.data.entry.id,d.entry.id);assert.equal(replay.data.replayed,true);
  assert.equal((await entry(d,{type:'RECEIPT',amountVnd:300000,paymentMethod:'CASH',receiptPurpose:'BALANCE'})).code,'FINANCIAL_CONFLICT');
  assert.equal((await entry(d,{type:'REFUND',amountVnd:50000,paymentMethod:'CASH',agreementId:d.entry.id})).code,'FINANCIAL_CONFLICT');
  r=await entry(d,{type:'REFUND_AGREEMENT',amountVnd:100000});assert.equal(r.status,201,r.code);d=r.data;const agreementId=d.entry.id;
  assert.equal(d.booking.summary.refundedVnd,0);assert.equal(d.booking.summary.refundDueVnd,100000);
  r=await entry(d,{type:'REFUND',amountVnd:60000,paymentMethod:'BANK_TRANSFER',agreementId});assert.equal(r.status,201,r.code);d=r.data;
  assert.equal(d.booking.summary.netReceivedVnd,140000);assert.equal(d.booking.summary.refundDueVnd,40000);
  assert.equal((await entry(d,{type:'REFUND',amountVnd:50000,paymentMethod:'CASH',agreementId})).code,'FINANCIAL_CONFLICT');
  r=await request(`/households/me/bookings/${d.booking.id}/financial-entries/${d.entry.id}/reverse`,{session:a.owner,method:'POST',body:{expectedToken:d.booking.token,idempotencyKey:randomUUID(),occurredAt:atNow(),note:'Ghi sai khoản hoàn, đảo chứng từ'}});assert.equal(r.status,201,r.code);assert.equal(r.data.booking.summary.refundedVnd,0);
  const [[count]]=await pool.execute('SELECT COUNT(*) total FROM financial_entries WHERE booking_id=?',[d.booking.id]);assert.equal(Number(count.total),4);
  const page=await request('/households/me/financial-entries',{session:a.owner,query:{bookingId:d.booking.id,pageSize:1,page:2}});
  assert.equal(page.status,200,page.code);
  const [original]=page.data.items;
  assert.equal(original.id,d.entry.id);
  assert.equal(original.reversed,true);
  assert.equal(original.customerName,d.booking.contact.name);
  assert.ok(original.recordedByName);
  const history=await request('/households/me/financial-entries',{session:a.owner,query:{bookingId:d.booking.id}});
  assert.equal(history.status,200,history.code);
  assert.deepEqual(history.data.items.map(item=>item.reversed),[false,true,false,false]);
});
test('only booking customer can review completed visits; moderation hides and restores public review',async()=>{
  let d=await confirm(await held(roomCart('2035-12-10'))),id=d.booking.id;
  const review={rating:5,comment:'Gia đình đón tiếp chu đáo, phòng sạch sẽ.'};
  assert.equal((await request(`/bookings/${id}/review`,{method:'POST',body:review})).code,'INVALID_STATE');
  assert.equal((await request(`/households/me/bookings/${id}/complete`,{session:a.owner,method:'POST',body:command(d)})).code,'INVALID_STATE');
  const future=createBookingService({repository:{transaction:work=>repository.transaction(tx=>work({...tx,databaseNow:async()=>({now_at:new Date('2036-01-01T00:00:00Z')})}))}});
  d=await future.transition(await actor(a.owner),id,'complete',command(d),audit());assert.equal(d.booking.status,'COMPLETED');assert.equal(d.items[0].outcome,'SERVED');
  assert.equal((await request(`/bookings/${id}/review`,{session:other,method:'POST',body:review})).code,'FORBIDDEN');
  let r=await request(`/bookings/${id}/review`,{method:'POST',body:review});assert.equal(r.status,201);let current=r.data.review;
  assert.equal(current.moderationStatus,'PENDING');
  assert.equal((await request(`/bookings/${id}/review`,{method:'POST',body:{...review,rating:4}})).code,'REVIEW_ALREADY_EXISTS');
  let list=await request(`/public/households/${a.householdId}/reviews`,{session:null});assert.equal(list.data.total,0);assert.equal(list.data.averageRating,null);
  assert.equal((await request(`/households/me/reviews/${current.id}/reply`,{session:a.owner,method:'PUT',body:{expectedToken:current.token,comment:'Chưa được trả lời đánh giá chờ duyệt'}})).code,'INVALID_STATE');
  r=await request(`/admin/reviews/${current.id}`,{session:admin,method:'PATCH',body:{expectedToken:current.token,reason:'Cần kiểm tra thêm thông tin',target:'REVIEW',decision:'REJECTED'}});assert.equal(r.status,200);current=r.data.review;
  assert.equal((await request(`/public/households/${a.householdId}/reviews`,{session:null,query:{moderationStatus:'REJECTED'}})).data.total,0);
  r=await request(`/admin/reviews/${current.id}`,{session:admin,method:'PATCH',body:{expectedToken:current.token,reason:'Đã kiểm tra nội dung đánh giá',target:'REVIEW',decision:'APPROVED'}});assert.equal(r.status,200);current=r.data.review;
  list=await request(`/public/households/${a.householdId}/reviews`,{session:null});assert.equal(list.data.total,1);assert.doesNotMatch(JSON.stringify(list.data),/bookingId|customerId|phone|email|hiddenReason/);
  r=await request(`/admin/reviews/${current.id}`,{session:admin,method:'PATCH',body:{expectedToken:current.token,reason:'Ẩn để kiểm tra phản ánh',hidden:true}});assert.equal(r.status,200);current=r.data.review;
  assert.equal((await request(`/public/households/${a.householdId}/reviews`,{session:null})).data.total,0);
  await request(`/admin/reviews/${current.id}`,{session:admin,method:'PATCH',body:{expectedToken:current.token,reason:'Đã kiểm tra, khôi phục',hidden:false}});
  assert.equal((await request(`/public/households/${a.householdId}/reviews`,{session:null})).data.total,1);
});

test('household replies require separate admin approval; edits, rejection and hiding never leak publicly',async()=>{
  let current=(await request('/households/me/reviews',{session:a.owner})).data.items[0];
  const path=`/households/me/reviews/${current.id}/reply`,adminPath=`/admin/reviews/${current.id}`;
  const visible=async()=> (await request(`/public/households/${a.householdId}/reviews`,{session:null})).data;
  const reply=comment=>({expectedToken:current.token,comment});
  assert.equal((await request(path,{session:null,method:'PUT',body:reply('Trái phép')})).code,'UNAUTHENTICATED');
  for(const session of [customer,b.owner,admin])assert.equal((await request(path,{session,method:'PUT',body:reply('Trái phép')})).code,'FORBIDDEN');
  assert.equal((await request('/households/me/reviews',{session:b.owner,query:{householdId:a.householdId}})).code,'FORBIDDEN');
  assert.equal((await request(path,{session:a.owner,method:'PUT',body:reply(' ')})).status,422);
  let r=await request(path,{session:a.owner,method:'PUT',body:reply('Cảm ơn quý khách đã ghé thăm!')});assert.equal(r.status,200);current=r.data.review;
  assert.equal(current.reply.status,'PENDING');assert.equal((await visible()).items[0].reply,null);
  assert.equal((await request(`/bookings/${current.bookingId}`)).data.review.reply,null);
  const customerRetry=await request(`/bookings/${current.bookingId}/review`,{method:'POST',body:{rating:current.rating,comment:current.comment}});
  assert.equal(customerRetry.data.replayed,true);assert.equal(customerRetry.data.review.reply,null);
  const retry=await request(path,{session:a.owner,method:'PUT',body:{expectedToken:'a'.repeat(64),comment:current.reply.comment}});assert.equal(retry.data.replayed,true);
  const queue=await request('/admin/reviews',{session:admin,query:{target:'REPLY',moderationStatus:'PENDING'}});assert.ok(queue.data.items.some(r=>r.id===current.id));
  async function decide(target,decision,reason='Quản trị đã kiểm tra nội dung'){
    const result=await request(adminPath,{session:admin,method:'PATCH',body:{expectedToken:current.token,target,decision,reason}});
    assert.equal(result.status,200,result.code);current=result.data.review;
  }
  assert.equal((await request(adminPath,{session:a.owner,method:'PATCH',body:{expectedToken:current.token,target:'REPLY',decision:'APPROVED',reason:'Tự duyệt'}})).code,'FORBIDDEN');
  assert.equal((await request(adminPath,{session:admin,method:'PATCH',body:{expectedToken:current.token,target:'REPLY',decision:'APPROVED',reason:' '}})).status,422);
  const stale=current.token;await decide('REPLY','APPROVED');assert.equal((await visible()).items[0].reply.comment,current.reply.comment);
  assert.equal((await request(path,{session:a.owner,method:'PUT',body:{expectedToken:stale,comment:'Sửa bằng phiên bản cũ'}})).code,'STALE_VERSION');
  const unchanged=current.reply.comment;
  r=await request(path,{session:a.owner,method:'PUT',body:reply('Nội dung sửa cần Admin kiểm tra lại')});current=r.data.review;
  assert.equal(current.reply.status,'PENDING');assert.equal((await visible()).items[0].reply,null);
  await decide('REPLY','REJECTED','Cần điều chỉnh cách diễn đạt');assert.equal(current.reply.moderationReason,'Cần điều chỉnh cách diễn đạt');
  assert.equal((await visible()).items[0].reply,null);
  r=await request(path,{session:a.owner,method:'PUT',body:reply(unchanged)});current=r.data.review;
  await decide('REPLY','APPROVED');await decide('REPLY','HIDDEN');assert.equal((await visible()).items[0].reply,null);
  await decide('REPLY','APPROVED');await decide('REVIEW','HIDDEN');assert.equal((await visible()).total,0);assert.equal((await visible()).averageRating,null);
  assert.equal((await request(`/bookings/${current.bookingId}`)).data.review.reply,null);
  assert.equal((await request(path,{session:a.owner,method:'PUT',body:reply('Không trả lời khi đánh giá bị ẩn')})).code,'INVALID_STATE');
  await decide('REVIEW','APPROVED');assert.equal((await visible()).items[0].reply.comment,unchanged);
  assert.doesNotMatch(JSON.stringify(await visible()),/bookingId|moderationReason|expectedToken|token|repliedBy/);
});

test('reply submission and moderation roll back when audit fails',async()=>{
  const current=(await request('/households/me/reviews',{session:a.owner})).data.items[0];
  const failing=createBookingService({repository:{transaction:work=>repository.transaction(tx=>work({...tx,event:async()=>{throw new Error('review audit unavailable');}}))}});
  await assert.rejects(failing.replyReview(await actor(a.owner),current.id,{expectedToken:current.token,comment:'Không được lưu khi audit lỗi'},audit()),/review audit unavailable/);
  await assert.rejects(failing.moderateReview(await actor(admin),current.id,{expectedToken:current.token,target:'REVIEW',decision:'HIDDEN',reason:'Ẩn thử'},audit()),/review audit unavailable/);
  const after=(await request('/households/me/reviews',{session:a.owner})).data.items.find(r=>r.id===current.id);assert.equal(after.token,current.token);
});
test('owner/customer/admin boundaries and cross-household baskets cannot leak or mutate data',async()=>{
  const d=await confirm(await held(roomCart('2035-12-11'))),id=d.booking.id;
  assert.equal((await request(`/bookings/${id}`,{session:other})).code,'FORBIDDEN');
  assert.equal((await request(`/households/me/bookings/${id}`,{session:b.owner})).code,'FORBIDDEN');
  assert.equal((await request(`/admin/bookings/${id}`,{session:admin})).status,200);
  assert.equal((await request(`/admin/bookings`,{session:other})).code,'FORBIDDEN');
  assert.equal((await request(`/households/me/bookings/${id}/confirm`,{method:'POST',body:command(d)})).code,'FORBIDDEN');
  const mixed=roomCart('2035-12-12');mixed.items.push({...mixed.items[0],roomId:b.roomIds[0]});assert.equal((await request('/bookings/quote',{method:'POST',body:mixed})).code,'AVAILABILITY_CONFLICT');
  const hostList=await request('/households/me/bookings',{session:a.owner});assert.ok(hostList.data.items.every(i=>i.householdId===a.householdId));
  const customerList=await request('/bookings',{session:a.owner});assert.equal(customerList.data.total,0);
});
test('audit failure rolls back bookings, holds, items and financial writes',async()=>{
  const failing=createBookingService({repository:{transaction:work=>repository.transaction(tx=>work({...tx,event:async()=>{throw new Error('audit unavailable');}}))}});
  const cart=roomCart('2035-12-13'),auth=await actor(customer),q=await booking.quote(auth,cart);
  const [[before]]=await pool.execute('SELECT COUNT(*) total FROM bookings');
  await assert.rejects(failing.hold(auth,{...cart,contact:{name:'Khách',phone:'0901234567'},expectedQuoteToken:q.quote.token,idempotencyKey:randomUUID()},audit()),/audit unavailable/);
  const [[after]]=await pool.execute('SELECT COUNT(*) total FROM bookings');assert.equal(after.total,before.total);
  assert.equal((await request('/bookings/quote',{method:'POST',body:cart})).status,200);
  const d=await confirm(await held(cart));
  await assert.rejects(failing.addEntry(await actor(a.owner),d.booking.id,{expectedToken:d.booking.token,idempotencyKey:randomUUID(),type:'RECEIPT',amountVnd:100000,paymentMethod:'CASH',receiptPurpose:'DEPOSIT',occurredAt:atNow(),note:'Thu tiền có kiểm tra audit'},audit()),/audit unavailable/);
  const [[money]]=await pool.execute('SELECT COUNT(*) total FROM financial_entries WHERE booking_id=?',[d.booking.id]);assert.equal(Number(money.total),0);
});
test('room blocks forbid occupied intervals while adjacent check-out/check-in dates remain bookable',async()=>{
  await calendar.createBlock(a.auth,{roomId:a.roomIds[0],startsAt:'2035-12-15T07:00:00Z',endsAt:'2035-12-16T05:00:00Z',quantity:1,reason:'Bảo trì phòng'},audit());
  assert.equal((await request('/bookings/quote',{method:'POST',body:roomCart('2035-12-15')})).code,'AVAILABILITY_CONFLICT');
  assert.equal((await request('/bookings/quote',{method:'POST',body:roomCart('2035-12-16')})).status,200);
});
test('concurrent last-person holds and duplicate network retries each produce one reservation',async()=>{
  const s=await slot({personCapacity:1}),cart=serviceCart(s,{participants:1}),q=await booking.quote(await actor(customer),cart);
  const input={...cart,contact:{name:'Khách',phone:'0901234567'},expectedQuoteToken:q.quote.token,idempotencyKey:randomUUID()};
  const results=await Promise.all([customer,other].map(session=>request('/bookings',{session,method:'POST',body:{...input,idempotencyKey:randomUUID()}})));
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);await confirm(results.find(r=>r.status===201).data);
  const same=await held(roomCart('2035-12-17'));
  const replay=await Promise.all([1,2].map(()=>request('/bookings',{method:'POST',body:same.requestBody})));
  assert.ok(replay.every(r=>r.data.booking.id===same.booking.id));await confirm(same);
});
test('shared-once resources are charged once per session while their people limit still applies',async()=>{
  const resource=(await calendar.createResource(a.auth,{code:`GUIDE_${++sequence}`,name:'Hướng dẫn viên',resourceType:'SINGLE',totalQuantity:1,maxPeoplePerUnit:4},audit())).resource;
  const s=await slot({assignments:[{resourceId:resource.id,quantity:1,allocationMode:'SESSION_SHARED',rules:a.offers.map(o=>({offerId:o.id,usageBasis:'SHARED_ONCE',unitsRequired:1,maxPeoplePerUnit:4}))}]});
  await confirm(await held(serviceCart(s,{participants:2})));
  await confirm(await held(serviceCart(s,{participants:2}),{session:other}));
  assert.equal((await request('/bookings/quote',{method:'POST',body:serviceCart(s,{participants:1})})).code,'AVAILABILITY_CONFLICT');
});
test('racing confirmation and cancellation serialize with one successful transition',async()=>{
  const d=await held(roomCart('2035-12-18')),body=command(d);
  const results=await Promise.all([request(`/households/me/bookings/${d.booking.id}/confirm`,{session:a.owner,method:'POST',body}),request(`/bookings/${d.booking.id}/cancellation-requests`,{method:'POST',body:{...body,idempotencyKey:randomUUID()}})]);
  assert.equal(results.filter(r=>[200,201].includes(r.status)).length,1,JSON.stringify(results));assert.equal(results.filter(r=>r.status===409).length,1);
  const final=(await request(`/bookings/${d.booking.id}`)).data;assert.ok(['CONFIRMED','CANCEL_REQUESTED'].includes(final.booking.displayStatus));
});
test('refund adjustments preserve settled refunds and enable correction without deleting obligations',async()=>{
  let d=await confirm(await held(roomCart('2035-12-19')));
  d=(await entry(d,{type:'RECEIPT',amountVnd:200000,paymentMethod:'CASH',receiptPurpose:'DEPOSIT'})).data;const receiptId=d.entry.id;
  d=(await entry(d,{type:'REFUND_AGREEMENT',amountVnd:100000})).data;const agreementId=d.entry.id;
  let r=await request(`/households/me/bookings/${d.booking.id}/financial-entries/${receiptId}/reverse`,{session:a.owner,method:'POST',body:{expectedToken:d.booking.token,idempotencyKey:randomUUID(),occurredAt:atNow(),note:'Đảo khoản thu ghi sai'}});assert.equal(r.code,'FINANCIAL_CONFLICT');
  d=(await entry(d,{type:'REFUND',amountVnd:60000,paymentMethod:'CASH',agreementId})).data;
  assert.equal((await entry(d,{type:'REFUND_ADJUSTMENT',amountVnd:-50000,agreementId})).code,'FINANCIAL_CONFLICT');
  r=await entry(d,{type:'REFUND_ADJUSTMENT',amountVnd:-40000,agreementId});assert.equal(r.status,201,r.code);assert.equal(r.data.booking.summary.refundDueVnd,0);assert.equal(r.data.booking.summary.refundAgreedVnd,60000);
});
test('the active hold limit is per customer and only confirmed cancellation frees an allowance',async()=>{
  const session=await account(),holds=[];
  for(let index=20;index<25;index++)holds.push(await held(roomCart(`2035-12-${index}`),{session}));
  const q=await booking.quote(await actor(session),roomCart('2035-12-25'));
  const body={...roomCart('2035-12-25'),contact:{name:'Khách',phone:'0901234567'},expectedQuoteToken:q.quote.token,idempotencyKey:randomUUID()};
  assert.equal((await request('/bookings',{session,method:'POST',body})).code,'HOLD_LIMIT');
  const pending=(await request(`/bookings/${holds[0].booking.id}/cancellation-requests`,{session,method:'POST',body:{...command(holds[0]),idempotencyKey:randomUUID()}})).data;
  assert.equal((await request('/bookings',{session,method:'POST',body})).code,'HOLD_LIMIT');
  await request(`/households/me/bookings/${pending.booking.id}/cancellation-requests/${pending.booking.pendingCancellation.id}/confirm`,{session:a.owner,method:'POST',body:{...command(pending),idempotencyKey:randomUUID()}});
  assert.equal((await request('/bookings',{session,method:'POST',body})).status,201);
  for(const d of holds.slice(1))await request(`/households/me/bookings/${d.booking.id}/cancel`,{session:a.owner,method:'POST',body:command(d)});
});
test('live account block and household suspension prohibit acquisition without altering old snapshots',async()=>{
  const cart=roomCart('2035-12-14'),q=await booking.quote(await actor(customer),cart);
  await pool.execute("UPDATE households SET visibility='HIDDEN' WHERE id=?",[a.householdId]);
  assert.equal((await request('/bookings/quote',{method:'POST',body:cart})).code,'HOUSEHOLD_NOT_APPROVED');
  await pool.execute("UPDATE households SET visibility='VISIBLE' WHERE id=?",[a.householdId]);
  const blocked=await account();
  await pool.execute("UPDATE users SET status='BLOCKED',disabled_at=UTC_TIMESTAMP(6) WHERE id=?",[blocked.user.id]);
  assert.equal((await request('/bookings/quote',{session:blocked,method:'POST',body:cart})).code,'ACCOUNT_BLOCKED');
  assert.ok(q.quote.totalVnd>0);
});

const cancelCommand=d=>({...command(d),idempotencyKey:randomUUID()});
async function requestCancellation(d,session=customer){
  const r=await request(`/bookings/${d.booking.id}/cancellation-requests`,{session,method:'POST',body:cancelCommand(d)});
  assert.equal(r.status,201,r.code);return r.data;
}
const cancellationPath=(d,action)=>`${action==='confirm'?'/households/me':''}/bookings/${d.booking.id}/cancellation-requests/${d.booking.pendingCancellation.id}/${action}`;
const clockService=at=>createBookingService({repository:{transaction:work=>repository.transaction(tx=>work({...tx,databaseNow:async()=>({now_at:new Date(at)})}))}});

test('confirmed cancellation keeps capacity and cash until host acknowledgment; duplicates are replayed',async()=>{
  const cart=roomCart('2036-02-01');let d=await confirm(await held(cart));
  d=(await entry(d,{type:'RECEIPT',amountVnd:100000,paymentMethod:'CASH',receiptPurpose:'DEPOSIT'})).data;
  const original=d,body=cancelCommand(d),path=`/bookings/${d.booking.id}/cancellation-requests`;
  const replies=await Promise.all([1,2].map(()=>request(path,{method:'POST',body})));
  assert.ok(replies.every(r=>r.status===201),JSON.stringify(replies));d=replies[0].data;
  assert.equal(d.booking.status,'CONFIRMED');assert.equal(d.booking.displayStatus,'CANCEL_REQUESTED');
  assert.equal(d.cancellations.length,1);assert.equal(d.booking.summary.receivedVnd,100000);
  assert.notEqual(d.booking.token,original.booking.token);
  assert.equal((await request(path,{method:'POST',body:{...body,reason:'Different payload'}})).code,'IDEMPOTENCY_CONFLICT');
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:cart})).code,'AVAILABILITY_CONFLICT');
  const [[set]]=await pool.execute('SELECT status,released_at FROM reservation_sets WHERE booking_id=?',[d.booking.id]);assert.equal(set.status,'COMMITTED');assert.equal(set.released_at,null);
  const list=(await request('/admin/bookings',{session:admin,query:{status:'CANCEL_REQUESTED'}})).data;
  assert.ok(list.items.some(b=>b.id===d.booking.id));assert.ok(list.items.every(b=>b.displayStatus==='CANCEL_REQUESTED'));
  assert.equal((await request(`/households/me/bookings/${d.booking.id}/complete`,{session:a.owner,method:'POST',body:command(d)})).code,'CANCELLATION_PENDING');
  const confirmPath=cancellationPath(d,'confirm'),confirmBody=cancelCommand(d);
  const result=await request(confirmPath,{session:a.owner,method:'POST',body:confirmBody});assert.equal(result.status,200,result.code);d=result.data;
  assert.equal(d.booking.status,'CANCELLED');assert.equal(d.booking.pendingCancellation,null);assert.equal(d.cancellations[0].status,'ACCEPTED');
  assert.equal(d.booking.summary.receivedVnd,100000);assert.equal(d.booking.summary.refundedVnd,0);assert.equal(d.entries.length,1);
  assert.equal((await request(confirmPath,{session:a.owner,method:'POST',body:confirmBody})).data.replayed,true);
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:cart})).status,200);
  const [[messages]]=await pool.execute("SELECT COUNT(*) total FROM notifications WHERE event_key IN (?,?)",[`cancel:${d.cancellations[0].id}:request`,`cancel:${d.cancellations[0].id}:confirm`]);assert.equal(Number(messages.total),4);
  const agreement=(await entry(d,{type:'REFUND_AGREEMENT',amountVnd:100000})).data;
  const refund=await entry(agreement,{type:'REFUND',amountVnd:100000,paymentMethod:'CASH',agreementId:agreement.entry.id});assert.equal(refund.status,201,refund.code);
});

test('withdrawal keeps the original hold deadline and races safely with host acknowledgment',async()=>{
  let d=await held(roomCart('2036-02-02'));const deadline=d.booking.holdExpiresAt;
  d=await requestCancellation(d);
  for(const action of ['confirm','reject','cancel'])assert.equal((await request(`/households/me/bookings/${d.booking.id}/${action}`,{session:a.owner,method:'POST',body:command(d)})).code,'CANCELLATION_PENDING');
  const withdraw=cancellationPath(d,'withdraw'),body=cancelCommand(d);
  let r=await request(withdraw,{method:'POST',body});assert.equal(r.status,200,r.code);d=r.data;
  assert.equal(d.booking.status,'PENDING');assert.equal(d.booking.displayStatus,'PENDING');assert.equal(d.booking.holdExpiresAt,deadline);assert.equal(d.cancellations[0].status,'WITHDRAWN');
  assert.equal((await request(withdraw,{method:'POST',body})).data.replayed,true);
  d=await requestCancellation(d);
  const results=await Promise.all([
    request(cancellationPath(d,'withdraw'),{method:'POST',body:cancelCommand(d)}),
    request(cancellationPath(d,'confirm'),{session:a.owner,method:'POST',body:cancelCommand(d)}),
  ]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409],JSON.stringify(results));
  const final=(await request(`/bookings/${d.booking.id}`)).data;
  if(final.booking.status==='PENDING')await request(`/households/me/bookings/${d.booking.id}/cancel`,{session:a.owner,method:'POST',body:command(final)});
});

test('pending cancellation expires and closes atomically at the exact deadline',async()=>{
  let d=await requestCancellation(await held(roomCart('2036-02-03')));
  const deadline=d.booking.holdExpiresAt,requestId=d.booking.pendingCancellation.id;
  await assert.rejects(clockService(deadline).cancellation(await actor(a.owner),d.booking.id,'confirm',requestId,cancelCommand(d),audit()),{code:'HOLD_EXPIRED'});
  d=(await request(`/bookings/${d.booking.id}`)).data;
  assert.equal(d.booking.status,'EXPIRED');assert.equal(d.cancellations[0].status,'CLOSED');assert.equal(d.cancellations[0].resolutionCode,'HOLD_EXPIRED');
  assert.equal(d.history.filter(h=>h.to==='EXPIRED').length,1);
});

test('confirmed pending cancellation survives old hold deadline and allows late acknowledgment before any actual service',async()=>{
  let d=await requestCancellation(await confirm(await held(roomCart('2036-02-04'))));
  await pool.execute('UPDATE bookings SET hold_expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?',[d.booking.id]);
  await booking.expireHolds();d=(await request(`/bookings/${d.booking.id}`)).data;assert.equal(d.booking.displayStatus,'CANCEL_REQUESTED');
  const late=clockService('2036-02-06T12:00:00Z');
  const result=await late.cancellation(await actor(a.owner),d.booking.id,'confirm',d.booking.pendingCancellation.id,cancelCommand(d),audit());assert.equal(result.booking.status,'CANCELLED');
  assert.equal(result.booking.closedAt,'2036-02-06T12:00:00.000Z');
});

test('actual service prevents blanket cancellation and unauthorized callers cannot process a request',async()=>{
  let d=await requestCancellation(await confirm(await held(roomCart('2036-02-05'))));
  for(const session of [other,b.owner,admin])assert.equal((await request(cancellationPath(d,'confirm'),{session,method:'POST',body:cancelCommand(d)})).code,'FORBIDDEN');
  await pool.execute('UPDATE booking_items SET actual_participant_count=1 WHERE id=?',[d.items[0].id]);
  assert.equal((await request(cancellationPath(d,'confirm'),{session:a.owner,method:'POST',body:cancelCommand(d)})).code,'SERVICE_ALREADY_STARTED');
  assert.equal((await request(`/bookings/${d.booking.id}`)).data.booking.displayStatus,'CANCEL_REQUESTED');
});

test('audit, notification and idempotency persistence failures roll back cancellation including release',async()=>{
  let d=await confirm(await held(roomCart('2036-02-06')));
  for(const hook of ['event','notifyBooking','saveIdempotency']){
    const failing=createBookingService({repository:{transaction:work=>repository.transaction(tx=>work({...tx,[hook]:async()=>{throw new Error('injected rollback');}}))}});
    await assert.rejects(failing.cancellation(await actor(customer),d.booking.id,'request',null,cancelCommand(d),audit()),/injected rollback/);
    assert.equal((await request(`/bookings/${d.booking.id}`)).data.cancellations.length,0);
  }
  d=await requestCancellation(d);
  const failing=createBookingService({repository:{transaction:work=>repository.transaction(tx=>work({...tx,notifyBooking:async()=>{throw new Error('injected rollback');}}))}});
  await assert.rejects(failing.cancellation(await actor(a.owner),d.booking.id,'confirm',d.booking.pendingCancellation.id,cancelCommand(d),audit()),/injected rollback/);
  const result=(await request(`/bookings/${d.booking.id}`)).data;assert.equal(result.booking.status,'CONFIRMED');assert.equal(result.booking.pendingCancellation.id,d.booking.pendingCancellation.id);
  const [[set]]=await pool.execute('SELECT status FROM reservation_sets WHERE booking_id=?',[d.booking.id]);assert.equal(set.status,'COMMITTED');
});

test('hold policy is enforced by the server at 30-minute boundary and retries never extend it',async()=>{
  const cart=roomCart('2037-01-01'),at='2037-01-01T04:30:00Z',clock=clockService(at),auth=await actor(customer),q=await clock.quote(auth,cart);
  assert.equal(q.quote.canHold,true);assert.equal(q.quote.holdExpiresAt,'2037-01-01T05:00:00.000Z');
  const input={...cart,contact:{name:'Khách gần giờ',phone:'0901234567'},expectedQuoteToken:q.quote.token,idempotencyKey:randomUUID()};
  await assert.rejects(clockService('2037-01-01T04:30:01Z').hold(auth,input,audit()),{code:'HOLD_WINDOW_TOO_SHORT'});
  const d=await clock.hold(auth,input,audit());assert.equal(d.booking.holdExpiresAt,q.quote.holdExpiresAt);
  const replay=await clockService('2037-01-01T04:45:00Z').hold(auth,input,audit());assert.equal(replay.booking.holdExpiresAt,d.booking.holdExpiresAt);assert.equal(replay.replayed,true);
  await assert.rejects(clockService(d.booking.holdExpiresAt).transition(await actor(a.owner),d.booking.id,'confirm',command(d),audit()),{code:'HOLD_EXPIRED'});
});

test('notifications are scoped, paginated, readable once and cannot be read across accounts',async()=>{
  const result=await request('/notifications',{session:customer,query:{unreadOnly:'true',pageSize:5}});assert.equal(result.status,200,result.code);assert.ok(result.data.items.length>0);assert.ok(result.data.unreadCount>=result.data.items.length);
  const id=result.data.items[0].id;
  assert.equal((await request(`/notifications/${id}/read`,{session:other,method:'POST'})).code,'NOT_FOUND');
  const first=await request(`/notifications/${id}/read`,{method:'POST'}),second=await request(`/notifications/${id}/read`,{method:'POST'});assert.equal(first.status,200,first.code);assert.equal(first.data.notification.readAt,second.data.notification.readAt);
  assert.equal((await request('/notifications',{session:null})).status,401);
  const requests=await request('/notifications',{session:customer,query:{group:'BOOKINGS'}});
  assert.equal(requests.status,200,requests.code);
  assert.ok(requests.data.items.every(item=>/^(BOOKING_|CANCELLATION_)/.test(item.type)&&item.type!=='BOOKING_MONEY_UPDATED'));
  const otherBefore=(await request('/notifications',{session:other})).data.unreadCount;
  assert.equal((await request('/notifications/read-all',{session:customer,method:'POST'})).status,200);
  assert.equal((await request('/notifications',{session:customer})).data.unreadCount,0);
  assert.equal((await request('/notifications',{session:other})).data.unreadCount,otherBefore);
});

test('cancelling one shared booking preserves the other booking and the shared resource assignment',async()=>{
  const resource=(await calendar.createResource(a.auth,{code:`CANCEL_SHARED_${++sequence}`,name:'Hướng dẫn chung',resourceType:'SINGLE',totalQuantity:1,maxPeoplePerUnit:4},audit())).resource;
  const s=await slot({personCapacity:4,assignments:[{resourceId:resource.id,quantity:1,allocationMode:'SESSION_SHARED',rules:a.offers.map(o=>({offerId:o.id,usageBasis:'SHARED_ONCE',unitsRequired:1,maxPeoplePerUnit:4}))}]});
  let d=await confirm(await held(serviceCart(s,{participants:2}))),second=await confirm(await held(serviceCart(s,{participants:2}),{session:other}));
  d=await requestCancellation(d);
  assert.equal((await request('/bookings/quote',{method:'POST',body:serviceCart(s,{participants:1})})).code,'AVAILABILITY_CONFLICT');
  const r=await request(cancellationPath(d,'confirm'),{session:a.owner,method:'POST',body:cancelCommand(d)});assert.equal(r.status,200,r.code);
  const otherBooking=(await request(`/bookings/${second.booking.id}`,{session:other})).data;assert.equal(otherBooking.booking.status,'CONFIRMED');
  assert.equal((await request('/bookings/quote',{method:'POST',body:serviceCart(s,{participants:2})})).status,200);
  assert.equal((await request('/bookings/quote',{method:'POST',body:serviceCart(s,{participants:3})})).code,'AVAILABILITY_CONFLICT');
});

test('requesting cancellation closes pending rescheduling and only releases its supplemental hold',async()=>{
  let d=await confirm(await held(roomCart('2036-03-01')));
  const [[current]]=await pool.execute('SELECT current_reservation_set_id FROM bookings WHERE id=?',[d.booking.id]);
  const change=await insert(pool,'schedule_requests',{household_id:a.householdId,customer_user_id:customer.user.id,request_code:`CH-${randomUUID()}`,request_kind:'BOOKING_CHANGE',booking_id:d.booking.id,created_by:customer.user.id,message:'Xin đổi lịch',preferences:{},status:'PROPOSED'});
  const proposal=await insert(pool,'booking_proposals',{household_id:a.householdId,request_id:change,booking_id:d.booking.id,version:1,created_by:a.owner.user.id,status:'SENT',sent_at:atNow().slice(0,19).replace('T',' '),expires_at:new Date(Date.now()+3600000).toISOString().slice(0,19).replace('T',' '),total_vnd:400000,terms_snapshot:{}});
  const set=await insert(pool,'reservation_sets',{household_id:a.householdId,booking_id:d.booking.id,proposal_id:proposal,status:'HELD',purpose:'RESCHEDULE',base_set_id:current.current_reservation_set_id,version:2,first_starts_at:'2036-03-03 07:00:00',last_ends_at:'2036-03-04 05:00:00',hold_started_at:atNow().slice(0,19).replace('T',' '),expires_at:new Date(Date.now()+3600000).toISOString().slice(0,19).replace('T',' '),total_vnd:400000,terms_snapshot:{}});
  await insert(pool,'booking_items',{household_id:a.householdId,reservation_set_id:set,kind:'ROOM',room_id:a.roomIds[0],participant_count:2,quantity:1,pricing_type:'PER_NIGHT',is_exclusive:1,check_in_date:'2036-03-03',check_out_date:'2036-03-04',starts_at:'2036-03-03 07:00:00',ends_at:'2036-03-04 05:00:00',unit_price_vnd:400000,base_amount_vnd:400000,snapshot:{title:'Alternative'}});
  d=await requestCancellation(d);
  const [sets]=await pool.execute('SELECT id,status FROM reservation_sets WHERE booking_id=? ORDER BY id',[d.booking.id]);assert.deepEqual(sets.map(s=>s.status),['COMMITTED','RELEASED']);
  const [[closed]]=await pool.execute('SELECT status,resolution_code FROM schedule_requests WHERE id=?',[change]);assert.equal(closed.status,'CLOSED');assert.equal(closed.resolution_code,'CANCELLATION_REQUESTED');
  const [[proposed]]=await pool.execute('SELECT status FROM booking_proposals WHERE id=?',[proposal]);assert.equal(proposed.status,'WITHDRAWN');
  assert.equal((await request('/bookings/quote',{method:'POST',body:roomCart('2036-03-03')})).status,200);
  assert.equal((await request('/bookings/quote',{method:'POST',body:roomCart('2036-03-01')})).code,'AVAILABILITY_CONFLICT');
});

test('an outstanding asset handover prevents cancellation even without a recorded outcome',async()=>{
  const resource=(await calendar.createResource(a.auth,{code:`CANCEL_ASSET_${++sequence}`,name:'Xe của khách',resourceType:'POOL',totalQuantity:2,maxPeoplePerUnit:2},audit())).resource;
  const s=await slot({personCapacity:4,assignments:[{resourceId:resource.id,quantity:2,allocationMode:'PER_BOOKING_QUOTA',rules:a.offers.map(o=>({offerId:o.id,usageBasis:'FIXED',unitsRequired:1,maxPeoplePerUnit:2}))}]});
  let d=await requestCancellation(await confirm(await held(serviceCart(s,{participants:2}))));
  const [[usage]]=await pool.execute('SELECT id FROM item_resource_usages WHERE item_id=?',[d.items[0].id]);
  await insert(pool,'resource_handovers',{household_id:a.householdId,usage_id:usage.id,event_kind:'ISSUE',quantity:1,condition_note:'Xe đã giao',occurred_at:atNow().slice(0,19).replace('T',' '),recorded_by:a.owner.user.id,operation_key:randomUUID()});
  assert.equal((await request(cancellationPath(d,'confirm'),{session:a.owner,method:'POST',body:cancelCommand(d)})).code,'SERVICE_ALREADY_STARTED');
  d=(await request(`/bookings/${d.booking.id}`)).data;assert.ok(!d.allowedActions.includes('confirmCancellation'));assert.equal(d.booking.displayStatus,'CANCEL_REQUESTED');
});

test('outbound Mock completes a multi-booking payout with one household notification',async t=>{
  const clock={now:new Date('2034-01-30T00:00:00Z')};
  const a=await fixture();
  const {post,call,place,service}=await providerFixture(t,createMockProvider(),clock,{fulfillment:true,cooperate:true,
    outboundOptions:{key:randomBytes(32),permit:id=>String(id)===String(admin.user.id)}});
  const ok=response=>{assert.equal(response.status,200,JSON.stringify(response.payload));return response.payload.data;};
  const actorAdmin=await actor(admin);
  const paid=[];
  for(const day of ['2036-04-01','2036-04-09']){
    const initial=await place(day,a,1);
    paid.push(await service.simulatePayment(actorAdmin,initial.booking.id,initial.payment.intents[0].id,
      {amountVnd:initial.booking.totalVnd,idempotencyKey:randomUUID()},audit()));
  }
  const mine='/households/me/cooperation';
  const terms=ok(await call(mine,{session:a.owner})).terms;
  ok(await post(mine+'/agreement',{termsId:terms.id},a.owner));
  const {payout}=ok(await post(mine+'/payout-account',{bank:'Sandbox',holder:'Hộ kiểm thử',accountNumber:'0000000002'},a.owner,'PUT'));
  ok(await post(`/admin/cooperation/${a.householdId}/verify-payout`,{version:payout.version,last4:'0002'}));
  const bookingIds=[];
  for(const {booking,items} of paid){
    const id=booking.id;
    bookingIds.push(id);
    const path='/bookings/'+id+'/fulfillment/',host='/households/me'+path;
    clock.now=new Date(booking.firstStartsAt);
    const {code}=ok(await post(path+'issue-code',{},customer));
    ok(await post(host+'check-in',{code},a.owner));
    clock.now=new Date(booking.lastEndsAt);
    ok(await post(host+'outcomes',{items:[{id:items[0].id,outcome:'SERVED'}]},a.owner));
    ok(await post(host+'confirm',{},a.owner));
    ok(await post(path+'confirm',{},customer));
    ok(await post('/admin/bookings/'+id+'/settlement',{reason:'Đủ căn cứ phục vụ và thanh toán',idempotencyKey:randomUUID()}));
  }
  const base='/admin/finance/outbound-orders';
  const {eligible}=ok(await call('/admin/finance/payout-overview')).groups.find(g=>g.householdId===String(a.householdId));
  const expectedLines=eligible.map(line=>({bookingId:line.id,settlementId:line.settlementId,amountVnd:line.amountVnd}));
  const body={kind:'PAYOUT',bookingIds,idempotencyKey:randomUUID(),expectedLines,expectedAmountVnd:776000,recipientVersion:payout.version};
  const shifted=expectedLines.map((line,i)=>({...line,amountVnd:line.amountVnd+(i?1:-1)}));
  assert.equal((await post(base,{...body,expectedLines:shifted})).payload.error.code,'STALE_VERSION');
  const swapped=expectedLines.map((line,i)=>({...line,settlementId:expectedLines[1-i].settlementId}));
  assert.equal((await post(base,{...body,expectedLines:swapped})).payload.error.code,'STALE_VERSION');
  const {order}=ok(await post(base,body));
  assert.equal(ok(await post(base,body)).order.id,order.id);
  const act=(action,data={})=>post(base+'/'+order.id+'/'+action,data);
  ok(await act('start'));
  ok(await act('record',{outcome:'MATCH',reference:randomUUID()}));
  assert.equal(ok(await act('reconcile')).order.status,'COMPLETED');
  const [notifications]=await pool.execute('SELECT id,navigation FROM notifications WHERE event_key=? AND user_id=?',
    ['outbound:'+order.id+':completed',a.owner.user.id]);
  assert.equal(notifications.length,1);
  const link=notifications[0].navigation;
  assert.deepEqual(typeof link==='string'?JSON.parse(link):link,{audience:'host',screen:'payoutHistory',orderId:String(order.id)});
  for(const id of bookingIds)assert.equal((await service.get(actorAdmin,id)).outbound.payoutSentVnd,388000);
});

test('outbound Mock settles, deduplicates payouts, protects execution, adjusts a paid order and recovers debt',async t=>{
  const clock={now:new Date('2034-02-01T00:00:00Z')};
  const a=await fixture();
  const supervisor=await account('ADMIN');
  const {post,call,place,service}=await providerFixture(t,createMockProvider(),clock,{fulfillment:true,cooperate:true,
    outboundOptions:{key:randomBytes(32),schedulerActorId:String(admin.user.id),permit:(id,action)=>String(id)===String((admin.user??admin).id)||
      (String(id)===String((supervisor.user??supervisor).id)&&['execute','read','reconcile'].includes(action))}});
  const adminActor=await actor(admin),customerActor=await actor(customer);
  const base='/admin/finance/outbound-orders';
  const requireOk=response=>{assert.equal(response.status,200,JSON.stringify(response.payload));return response.payload.data;};
  const order=(ids,kind='PAYOUT',session=admin)=>post(base,{kind,bookingIds:ids,idempotencyKey:randomUUID()},session);
  const act=(id,action,body={},session=admin)=>post(`${base}/${id}/${action}`,body,session);
  const record=(id,outcome='MATCH',reference=randomUUID())=>act(id,'record',{reference,outcome});
  const byRole=(id,action,session,body={},host=false)=>post(`${host?'/households/me':''}/bookings/${id}/fulfillment/${action}`,body,session);
  const prepare=async(day,nights)=>{
    const first=await place(day,a,nights);
    return service.simulatePayment(adminActor,first.booking.id,first.payment.intents[0].id,
      {amountVnd:first.booking.totalVnd,idempotencyKey:randomUUID()},audit());
  };
  const initial=await prepare('2036-04-01',5),second=await prepare('2036-04-08',6),third=await prepare('2036-04-16',7),
    fourth=await prepare('2036-04-25',5),cancelled=await prepare('2036-06-01',1);
  const [bookingId,groupA,groupB,offsetDebtId]=[initial,second,third,fourth].map(result=>result.booking.id);
  const mine='/households/me/cooperation';
  const terms=requireOk(await call(mine,{session:a.owner})).terms;
  requireOk(await post(mine+'/agreement',{termsId:terms.id},a.owner));
  const accountResult=await post(mine+'/payout-account',{bank:'Sandbox',holder:'Hộ kiểm thử',accountNumber:'0000000002'},a.owner,'PUT');
  const version=requireOk(accountResult).payout.version;
  requireOk(await post(`/admin/cooperation/${a.householdId}/verify-payout`,{version,last4:'0002'}));
  const invoice=requireOk(await post(`${mine}/invoices`,{months:1,idempotencyKey:randomUUID()},a.owner));
  requireOk(await post(`/admin/finance/demo-fees/${invoice.intentId}`,{amountVnd:invoice.amountVnd,idempotencyKey:randomUUID()}));
  assert.equal(requireOk(await call(mine,{session:a.owner})).status,'ACTIVE');
  for(const data of [initial,second,third,fourth]){
    const id=data.booking.id;
    clock.now=new Date(data.booking.firstStartsAt);
    const code=requireOk(await byRole(id,'issue-code',customer)).code;
    assert.equal((await byRole(id,'check-in',a.owner,{code},true)).status,200);
    clock.now=new Date(data.booking.lastEndsAt);
    const end=await byRole(id,'outcomes',a.owner,{items:[{id:data.items[0].id,outcome:'SERVED'}]},true);
    requireOk(end);
    requireOk(await byRole(id,'confirm',a.owner,{},true));
    requireOk(await byRole(id,'confirm',customer));
  }
  const settle=id=>post(`/admin/bookings/${id}/settlement`,{reason:'Đủ căn cứ phục vụ và thanh toán',idempotencyKey:randomUUID()});
  assert.equal((await order([bookingId])).status,409);
  assert.equal(requireOk(await call(mine,{session:a.owner})).status,'EXPIRED');
  const full=requireOk(await settle(bookingId)).settlement;
  assert.deepEqual([full.serviceVnd,full.feeVnd,full.householdVnd],[2000000,60000,1940000]);
  assert.equal((await order([bookingId],'PAYOUT',supervisor)).status,403);
  const competing=await Promise.all([order([bookingId]),order([bookingId])]);
  assert.deepEqual(competing.map(result=>result.status).sort(),[200,409]);
  const payout=requireOk(competing.find(result=>result.status===200)).order;
  const claimers=await Promise.all([act(payout.id,'start'),act(payout.id,'start',{},supervisor)]);
  assert.deepEqual(claimers.map(result=>result.status).sort(),[200,409]);
  const claimant=claimers[0].status===200?admin:supervisor;
  const proof={reference:randomUUID(),outcome:'MATCH'};
  assert.equal((await act(payout.id,'record',proof,claimant)).status,200);
  assert.equal((await act(payout.id,'record',proof,claimant)).status,200);
  const issue={kind:'SERVICE',subject:'Cần xác minh một phần dịch vụ',description:'Có phần dịch vụ không thực hiện được theo cam kết.',
    requestedResolution:'Xác định lại quyền lợi từ nguồn hợp lệ',idempotencyKey:randomUUID()};
  const dispute=requireOk(await byRole(bookingId,'dispute',customer,issue)).complaintId;
  const frozen=requireOk(await call(`${base}/${payout.id}`)).order;
  assert.equal(frozen.status,'UNKNOWN');
  assert.equal((await act(payout.id,'start')).status,409);
  assert.equal((await act(payout.id,'verify',{finding:'NO_TRANSFER',reason:'Không thể phủ nhận giao dịch đã ghi nhận'})).status,409);
  const resolve=(id,complaintId,refundVnd)=>post(`/admin/bookings/${id}/fulfillment/dispute-resolve`,
    {complaintId,decision:'PARTIAL_REFUND',refundVnd,reason:'Đối chiếu phần dịch vụ theo hồ sơ kiểm thử'});
  assert.equal((await resolve(bookingId,dispute,500000)).status,409);
  const sent=requireOk(await act(payout.id,'reconcile')).order;
  assert.equal(sent.status,'COMPLETED');
  for(const [prefix,session] of [['',customer],['/households/me',a.owner],['/admin',admin]]){
    const view=requireOk(await call(`${prefix}/bookings/${bookingId}`,{session}));
    assert.equal(view.booking.financeStatus.settlement,'SETTLED');
    // This order is disputed until a separate responsibility decision.
    assert.equal(view.booking.financeStatus.dispute,'OPEN');
    if(prefix)assert.equal(view.booking.financeStatus.payout,'PAID');
  }
  requireOk(await resolve(bookingId,dispute,500000));
  for(const [prefix,session] of [['',customer],['/households/me',a.owner],['/admin',admin]]){
    const listed=requireOk(await call(`${prefix}/bookings?pageSize=100`,{session})).items.find(item=>item.id===bookingId);
    assert.equal(listed.fulfillmentStage,'COMPLETED');
    assert.equal(listed.financeStatus.settlement,'SETTLED');
  }
  const amended=(await service.get(adminActor,bookingId)).outbound;
  assert.deepEqual([amended.settlement.serviceVnd,amended.settlement.householdVnd,amended.settlement.feeVnd,
    amended.debtVnd,amended.refundUnfundedVnd,amended.refundVnd,amended.payoutSentVnd],[1500000,1455000,45000,485000,485000,500000,1940000]);
  const customerProjection=(await service.get(customerActor,bookingId)).outbound;
  assert.equal(customerProjection.debtVnd,undefined);
  assert.deepEqual(customerProjection.orders,[]);
  const reserve={amountVnd:100000,idempotencyKey:randomUUID(),reason:'Ứng từ nguồn dự phòng riêng của Nếp'};
  const originalCapital=await repository.transaction(async tx=>financeLedgerOf(tx,await tx.demoCapitalBook()));
  await assert.rejects(service.fundDebtRefund(adminActor,bookingId,reserve,audit()),{code:'FINANCIAL_CONFLICT'});
  await repository.transaction(tx=>recordDemoCapital(tx,{amountVnd:100000,eventKey:'OUTBOUND:CAPITAL:FIXTURE',
    reference:'OUTBOUND:CAPITAL:FIXTURE',reason:'Vốn dự phòng mô phỏng trong ca kiểm thử',actorId:adminActor.user.id}));
  await service.fundDebtRefund(adminActor,bookingId,reserve,audit());
  assert.equal((await service.get(adminActor,bookingId)).outbound.refundUnfundedVnd,385000);
  const debt=requireOk(await post(`/households/me/bookings/${bookingId}/debt/payment-claim`,{},a.owner));
  assert.equal(debt.amountVnd,485000);
  for(const amountVnd of [200000,285000])requireOk(await post(`/admin/finance/demo-debt-repayments/${debt.intentId}`,
    {amountVnd,idempotencyKey:randomUUID()}));
  const afterDebt=(await service.get(adminActor,bookingId)).outbound;
  assert.deepEqual([afterDebt.debtVnd,afterDebt.refundUnfundedVnd],[0,0]);
  const platform=await repository.transaction(async tx=>financeLedgerOf(tx,await tx.demoCapitalBook()));
  assert.equal(platform.accounts.PLATFORM_FUNDS,originalCapital.accounts.PLATFORM_FUNDS+100000);
  const accountInput={bank:'Sandbox',holder:'Khách kiểm thử',accountNumber:'0000000003'};
  const refundRecipientPath=`/bookings/${bookingId}/refund-recipient`;
  const refundAccount=requireOk(await post(refundRecipientPath,accountInput,customer,'PUT'));
  assert.equal(refundAccount.verifiedAt,null);
  requireOk(await post(`/admin${refundRecipientPath}/verify`,{version:refundAccount.version,last4:'0003',reason:'Xác minh tài khoản mô phỏng'}));
  const refund=requireOk(await order([bookingId],'REFUND')).order;
  assert.equal(refund.amountVnd,500000);
  requireOk(await act(refund.id,'start'));
  assert.equal((await record(refund.id,'MATCH',proof.reference)).status,409);
  requireOk(await record(refund.id));
  assert.equal(requireOk(await act(refund.id,'reconcile')).order.status,'COMPLETED');
  const refunded=await service.get(customerActor,bookingId);
  assert.equal(refunded.outbound.refundPaidVnd,500000);
  assert.equal(refunded.payment.needsReview,false);
  const statement=requireOk(await call(`/bookings/${bookingId}/finance-statement`,{session:customer}));
  const refundDocument=statement.rows.find(row=>row.kind==='REFUND');
  assert.equal(refundDocument.status,'COMPLETED');
  assert.equal(refundDocument.amountVnd,'500000');
  const refundProof=refunded.outbound.orders.find(entry=>entry.id===refund.id);
  assert.equal(refundDocument.at,refundProof.transferredAt);
  assert.equal(refundDocument.reconciledAt,refundProof.completedAt);
  assert.ok(statement.rows.find(row=>row.kind==='REFUND_ENTITLEMENT').basisAt);

  const smaller=requireOk(await byRole(groupA,'dispute',customer,{...issue,idempotencyKey:randomUUID()})).complaintId;
  requireOk(await resolve(groupA,smaller,200000));
  requireOk(await settle(groupA));
  requireOk(await settle(groupB));
  const batch=requireOk(await order([groupA,groupB])).order;
  assert.equal(batch.amountVnd,4850000);
  const blocked=requireOk(await byRole(groupB,'dispute',customer,{...issue,idempotencyKey:randomUUID()})).complaintId;
  assert.equal(requireOk(await call(`${base}/${batch.id}`)).order.status,'BLOCKED');
  assert.equal((await act(batch.id,'start')).status,409);
  requireOk(await act(batch.id,'cancel',{reason:'Lập lại lệnh cho đơn không vướng tranh chấp'}));
  const withheld=(await service.get(adminActor,groupB)).outbound;
  assert.equal(withheld.payoutDueVnd,0);
  assert.equal(withheld.disputedVnd,2716000);
  clock.now=new Date(Date.UTC(clock.now.getUTCFullYear(),clock.now.getUTCMonth(),clock.now.getUTCDate(),2,0,0));
  await Promise.all([service.sweepDailyPayout(),service.sweepDailyPayout()]);
  await service.sweepDailyPayout();
  const scheduled=(await service.get(adminActor,groupA)).outbound.orders.filter(entry=>entry.status==='READY');
  assert.equal(scheduled.length,1);
  assert.equal(scheduled[0].amountVnd,2134000);
  requireOk(await act(scheduled[0].id,'cancel',{reason:'Dừng lệnh kiểm thử gom nhóm trước khi chuyển'}));
  requireOk(await post(`/admin/bookings/${groupB}/fulfillment/dispute-resolve`,
    {complaintId:blocked,decision:'RESTORE',reason:'Đã đối chiếu phạm vi tranh chấp mô phỏng'}));
  requireOk(await settle(offsetDebtId));
  const forOffset=requireOk(await order([offsetDebtId])).order;
  requireOk(await act(forOffset.id,'start'));
  requireOk(await record(forOffset.id));
  requireOk(await act(forOffset.id,'reconcile'));
  const offsetDispute=requireOk(await byRole(offsetDebtId,'dispute',customer,{...issue,idempotencyKey:randomUUID()})).complaintId;
  requireOk(await resolve(offsetDebtId,offsetDispute,500000));
  assert.equal((await post(`/admin/bookings/${offsetDebtId}/debt/offset`,{earningBookingId:groupA})).status,409);
  requireOk(await post(`/households/me/bookings/${offsetDebtId}/debt/offset-consent`,{earningBookingId:groupA,
    amountVnd:485000,reason:'Hộ đồng ý bù đúng khoản phải trả của đơn đã chọn'},a.owner));
  const consentPath=`/households/me/bookings/${offsetDebtId}/debt/offset-consent`;
  const revoke={action:'REVOKE',earningBookingId:groupA,reason:'Hộ thu hồi chấp thuận trước khi áp dụng'};
  assert.equal((await post(consentPath+'/action',revoke,b.owner)).status,403);
  requireOk(await post(consentPath+'/action',revoke,a.owner));
  assert.equal(requireOk(await call(consentPath,{session:a.owner})).items[0].status,'REVOKED');
  assert.equal((await post(`/admin/bookings/${offsetDebtId}/debt/offset`,{earningBookingId:groupA})).status,409);
  requireOk(await post(consentPath,{earningBookingId:groupA,amountVnd:485000,reason:'Hộ xác nhận lại khoản bù trừ đã kiểm tra'},a.owner));
  const offset=requireOk(await post(`/admin/bookings/${offsetDebtId}/debt/offset`,{earningBookingId:groupA}));
  assert.equal(offset.amountVnd,485000);
  assert.equal((await post(consentPath+'/action',revoke,a.owner)).status,409);
  assert.equal((await service.get(adminActor,offsetDebtId)).outbound.debtVnd,0);
  const rebuilt=requireOk(await order([groupA,groupB])).order;
  assert.equal(rebuilt.amountVnd,4365000);
  requireOk(await act(rebuilt.id,'start'));
  requireOk(await record(rebuilt.id,'SHORT'));
  const mismatch=requireOk(await act(rebuilt.id,'reconcile')).order;
  assert.equal(mismatch.status,'MISMATCH');
  assert.equal((await act(rebuilt.id,'start')).status,409);
  const bookingLedger=(await service.financeLedger(adminActor,bookingId)).ledger;
  assert.deepEqual([bookingLedger.accounts.PAYOUT_SENT,bookingLedger.accounts.REFUND_SENT,bookingLedger.accounts.PLATFORM_FEE],
    [1940000,500000,45000]);
  const lateReceipt=await service.simulatePayment(adminActor,bookingId,initial.payment.intents[0].id,
    {amountVnd:20000,idempotencyKey:randomUUID()},audit());
  requireOk(await post(`/admin/bookings/${bookingId}/fulfillment/unallocated-refund`,
    {receiptId:lateReceipt.payment.transactions.at(-1).id,reason:'Đối chiếu tiền đến sau khi đã chi'}));
  const staleOrder=requireOk(await order([bookingId],'REFUND')).order;
  const changed=requireOk(await post(refundRecipientPath,{...accountInput,accountNumber:'0000000004'},customer,'PUT'));
  assert.equal((await act(staleOrder.id,'start')).payload.error.code,'STALE_VERSION');
  requireOk(await act(staleOrder.id,'cancel',{reason:'Khách đã cập nhật tài khoản nhận hoàn'}));
  requireOk(await post(`/admin${refundRecipientPath}/verify`,{version:changed.version,last4:'0004',reason:'Đối chiếu lại tài khoản mới'}));
  const unsuccessful=requireOk(await order([bookingId],'REFUND')).order;
  requireOk(await act(unsuccessful.id,'start'));
  requireOk(await record(unsuccessful.id,'FAIL'));
  assert.equal(requireOk(await act(unsuccessful.id,'reconcile')).order.status,'FAILED');
  const abandoned=requireOk(await order([bookingId],'REFUND')).order;
  requireOk(await act(abandoned.id,'start'));
  clock.now=new Date(+clock.now+16*60000);
  await service.sweepOutbound();
  assert.equal(requireOk(await call(`${base}/${abandoned.id}`)).order.status,'UNKNOWN');
  assert.equal((await act(abandoned.id,'start')).status,409);
  assert.deepEqual([(await service.financeLedger(adminActor,bookingId)).ledger.accounts.REFUND_RESERVED,abandoned.amountVnd],[20000,20000]);
  assert.equal(requireOk(await act(abandoned.id,'verify',{finding:'NOTE',reason:'Đã kiểm tra nhật ký, cần thêm thời gian đối soát'})).order.status,'UNKNOWN');
  assert.equal(requireOk(await act(abandoned.id,'verify',{finding:'NO_TRANSFER',reason:'Kho giao dịch Mock xác nhận chưa có lần chuyển'})).order.status,'FAILED');
  assert.equal((await service.financeLedger(adminActor,bookingId)).ledger.accounts.REFUND_DUE,20000);
  const secondDispute=requireOk(await byRole(bookingId,'dispute',customer,{...issue,idempotencyKey:randomUUID()})).complaintId;
  requireOk(await resolve(bookingId,secondDispute,200000));
  const laterSettlement=(await service.get(adminActor,bookingId)).outbound;
  assert.equal(laterSettlement.settlement.version,3);
  assert.equal(laterSettlement.refundPaidVnd,500000);
  assert.equal(laterSettlement.debtVnd,194000);
  const furtherDebt=requireOk(await post(`/households/me/bookings/${bookingId}/debt/payment-claim`,{},a.owner));
  assert.notEqual(furtherDebt.intentId,debt.intentId);
  assert.equal(furtherDebt.amountVnd,194000);
  assert.equal(requireOk(await post(`/admin/finance/demo-debt-repayments/${furtherDebt.intentId}`,
    {amountVnd:194000,idempotencyKey:randomUUID()})).applied,194000);
  const furtherRefund=requireOk(await order([bookingId],'REFUND')).order;
  assert.equal(furtherRefund.amountVnd,220000);
  requireOk(await act(furtherRefund.id,'start'));
  requireOk(await record(furtherRefund.id));
  assert.equal(requireOk(await act(furtherRefund.id,'reconcile')).order.status,'COMPLETED');
  assert.equal((await service.get(customerActor,bookingId)).outbound.refundPaidVnd,720000);
  const updatedStatement=requireOk(await call(`/bookings/${bookingId}/finance-statement`,{session:customer}));
  assert.deepEqual(updatedStatement.rows.filter(row=>row.kind==='REFUND').map(row=>Number(row.amountVnd)).sort((x,y)=>x-y),
    [220000,500000]);
  const cancelledId=cancelled.booking.id,cancelPath=`/bookings/${cancelledId}/cancellation-requests`;
  const requested=await post(cancelPath,{expectedToken:cancelled.booking.token,
    reason:'Khách hủy sớm trước khi sử dụng dịch vụ',idempotencyKey:randomUUID()},customer);
  assert.equal(requested.status,201);
  const request=requested.payload.data;
  const pendingCancellation=request.cancellations.find(entry=>entry.status==='OPEN');
  requireOk(await post(`/households/me${cancelPath}/${pendingCancellation.id}/confirm`,{expectedToken:request.booking.token,
    reason:'Hộ xác nhận hủy sớm đúng quyền lợi',idempotencyKey:randomUUID()},a.owner));
  const cancelledAccount=requireOk(await post(`/bookings/${cancelledId}/refund-recipient`,accountInput,customer,'PUT'));
  requireOk(await post(`/admin/bookings/${cancelledId}/refund-recipient/verify`,{version:cancelledAccount.version,last4:'0003',reason:'Đã kiểm tra tài khoản nhận tiền giả lập'}));
  const earlyRefund=requireOk(await order([cancelledId],'REFUND')).order;
  requireOk(await act(earlyRefund.id,'start'));
  requireOk(await record(earlyRefund.id));
  requireOk(await act(earlyRefund.id,'reconcile'));
  const priorToSettlement=(await service.get(customerActor,cancelledId)).booking.financeStatus;
  assert.equal(priorToSettlement.refund,'PAID');
  assert.equal(priorToSettlement.settlement,'PENDING');
  const cancelledSettlement=requireOk(await settle(cancelledId)).settlement;
  assert.equal(cancelledSettlement.refundVnd,400000);
  assert.equal(cancelledSettlement.evidence.newRefundVnd,0);
  assert.equal((await service.financeLedger(adminActor,cancelledId)).ledger.accounts.REFUND_DUE,0);

  const day=new Date(Date.now()+7*3600_000).toISOString().slice(0,10);
  const nextDay=new Date(Date.parse(day)+86400_000).toISOString().slice(0,10);
  const ordersPath='/households/me/finance/outbound';
  for(let index=0;index<27;index++)await pool.execute(`INSERT INTO finance_outbound_orders
    (code,household_id,source,kind,status,amount_vnd,recipient_sealed,recipient_version,recipient_hash,recipient_last4,
      request_key,request_hash,due_at,created_by,created_at)
    SELECT ?,household_id,source,kind,'COMPLETED',amount_vnd,recipient_sealed,recipient_version,recipient_hash,recipient_last4,
      ?,request_hash,due_at,created_by,created_at FROM finance_outbound_orders WHERE id=?`,
  [`NC-${randomBytes(12).toString('hex').toUpperCase()}`,randomUUID(),payout.id]);
  const filters=new URLSearchParams({from:day,to:day,status:'COMPLETED',pageSize:'25'});
  const page1=requireOk(await call(`${ordersPath}?${filters}`,{session:a.owner}));
  assert.equal(page1.orders.length,25);
  assert.ok(page1.nextBefore);
  filters.set('before',page1.nextBefore);
  const page2=requireOk(await call(`${ordersPath}?${filters}`,{session:a.owner}));
  const allOrders=[...page1.orders,...page2.orders];
  assert.ok(allOrders.length>25);
  assert.equal(new Set(allOrders.map(row=>row.id)).size,allOrders.length);
  assert.ok(allOrders.every(row=>row.status==='COMPLETED'&&row.kind==='PAYOUT'));
  const originalPayoutLine=allOrders.find(row=>row.id===payout.id).lines[0];
  assert.deepEqual([originalPayoutLine.grossVnd,originalPayoutLine.feeVnd,originalPayoutLine.offsetVnd,originalPayoutLine.receivedVnd],
    [2000000,60000,0,1940000]);
  assert.equal((await call(`${ordersPath}?${filters}`,{session:customer})).status,403);
  const range=new URLSearchParams({from:`${day}T00:00:00+07:00`,to:`${nextDay}T00:00:00+07:00`});
  const reportPath=`/households/me/workspace/report?${range}`;
  const platformReport=requireOk(await call(`${reportPath}&mode=PLATFORM`,{session:a.owner})).platform;
  const combined=requireOk(await call(`${reportPath}&mode=COMBINED`,{session:a.owner}));
  assert.ok(platformReport.payoutReceivedVnd>0);
  assert.deepEqual(combined.platform,platformReport);
  assert.equal(combined.direct.receivedVnd,0);
  assert.equal(combined.netCashVnd,platformReport.netCashVnd);
  const offlinePath='/households/me/bookings/offline';
  const directCart={items:roomCart('2036-06-15',a).items};
  const directQuote=requireOk(await post(`${offlinePath}/quote`,directCart,a.owner)).quote;
  const offline=await post(offlinePath,{...directCart,contact:{name:'Khách trả tiền trực tiếp',phone:'0901234567'},
    channel:'WALK_IN',agreementNote:'Khách xác nhận thanh toán trực tiếp cho hộ dân.',
    idempotencyKey:randomUUID(),expectedQuoteToken:directQuote.token},a.owner);
  assert.equal(offline.status,201);
  const directOrder=offline.payload.data.booking;
  const receipt=await post(`/households/me/bookings/${directOrder.id}/financial-entries`,{
    expectedToken:directOrder.token,idempotencyKey:randomUUID(),type:'RECEIPT',amountVnd:150000,paymentMethod:'CASH',
    receiptPurpose:'DEPOSIT',occurredAt:atNow(),note:'Nhận tiền mặt riêng tại hộ'},a.owner);
  assert.equal(receipt.status,201);
  const twoSources=requireOk(await call(`${reportPath}&mode=COMBINED`,{session:a.owner}));
  assert.deepEqual(twoSources.platform,platformReport);
  assert.equal(twoSources.direct.receivedVnd,150000);
  assert.equal(twoSources.netCashVnd,platformReport.netCashVnd+150000);
  t.diagnostic(`FINAL_REPORT ${JSON.stringify({orders:allOrders.length,onlineCashVnd:platformReport.netCashVnd,combinedCashVnd:twoSources.netCashVnd,directCashVnd:twoSources.direct.netCashVnd})}`);
  t.diagnostic(`OUTBOUND_EVIDENCE ${JSON.stringify({settled:{serviceVnd:2000000,householdVnd:1940000,feeVnd:60000},
    inFlightDispute:frozen.status,afterPayout:{refundVnd:500000,debtVnd:485000,feeReductionVnd:15000},recovery:[200000,285000],
    reserve:{fundedVnd:100000,replenishedVnd:100000},refund:{amountVnd:500000,status:'COMPLETED'},batch:{beforeOffsetVnd:4850000,
      offsetVnd:485000,amountVnd:4365000,lines:2,disputedStatus:'BLOCKED',variance:mismatch.status},
    controls:{recipientChanged:'STALE_VERSION',verifiedFailureReleases:true,unknownRetainsVnd:20000,
      verifiedNoTransferReleasesVnd:20000,disputeKeptVnd:withheld.disputedVnd,automaticPayoutCount:scheduled.length,expiredCooperationAllowsExistingPayout:true}})}`);
});

test('an add-on during service preserves check-in and old outcomes through rejection and full payment',async t=>{
  const clock={now:new Date('2034-07-01T00:00:00Z')};
  const home=await fixture();
  const {post,call,place,service}=await providerFixture(t,createMockProvider(),clock,{fulfillment:true,requests:true,
    outboundOptions:{key:randomBytes(32),permit:id=>String(id)===String(admin.user.id)}});
  const data=async result=>{const response=await result;assert.ok([200,201].includes(response.status),JSON.stringify(response.payload));return response.payload.data;};
  const mockedAdmin=await actor(admin);
  const booked=await place('2037-10-01',home),id=booked.booking.id;
  const adminPath=`/admin/bookings/${id}`,hostPath=`/households/me/bookings/${id}`,guestPath=`/bookings/${id}`;
  const get=()=>service.get(mockedAdmin,id);
  const pay=(intent,amountVnd)=>service.simulatePayment(mockedAdmin,id,intent,{amountVnd,idempotencyKey:randomUUID()},audit());
  await pay(booked.payment.intents[0].id,400000);
  clock.now=new Date(booked.booking.firstStartsAt);
  const code=(await data(post(guestPath+'/fulfillment/issue-code',{},customer))).code;
  await data(post(hostPath+'/fulfillment/check-in',{code},home.owner));
  const before=await get();
  assert.equal(before.fulfillment.stage,'IN_SERVICE');
  const oldItemId=before.items[0].id,arrivedAt=before.fulfillment.arrivalAt;
  await data(post(hostPath+'/fulfillment/outcomes',{items:[{id:oldItemId,outcome:'PARTIALLY_SERVED',reason:'OTHER',
    detail:{reason:'Phòng đã bàn giao cho khách',served:'Đã nhận phòng',unserved:'Thời gian lưu trú đang tiếp tục'}}]},home.owner));
  const startsAt=new Date(+clock.now+25*60000).toISOString(),endsAt=new Date(+clock.now+115*60000).toISOString();
  const slot=(await calendar.createSlot(home.auth,{serviceId:home.serviceId,startsAt,endsAt,personCapacity:10,
    visibility:'PUBLIC',salesStatus:'OPEN',readinessStatus:'CONFIRMED',offers:home.offers.map(offer=>({offerId:offer.id}))},audit())).slot;
  const terms='Chỉ bổ sung trải nghiệm tại vườn theo lịch đã chọn và giữ nguyên phòng.';
  async function propose(){
    const current=await data(call(hostPath,{session:home.owner}));
    assert.ok(current.allowedActions.includes('proposeSupplement'));
    const {request}=await data(post(hostPath+'/change-requests',{expectedToken:current.booking.token,
      idempotencyKey:randomUUID(),message:terms,scope:'IN_SERVICE_SUPPLEMENT'},home.owner));
    const path=`/households/me/schedule-requests/${request.id}/proposals`;
    const input={expectedRequestToken:request.token,items:[{kind:'SERVICE',slotId:slot.id,offerId:home.offers[0].id,participants:2}],terms};
    const {quote}=await data(post(path+'/quote',input,home.owner));
    assert.equal(quote.additionalVnd,200002);
    const {proposal}=await data(post(path,{...input,expectedQuoteToken:quote.token,idempotencyKey:randomUUID()},home.owner));
    return proposal;
  }
  let proposal=await propose();
  const decision=(action)=>post(`/booking-proposals/${proposal.id}/${action}`,
    {expectedToken:proposal.token,idempotencyKey:randomUUID()},customer);
  await data(decision('reject'));
  assert.deepEqual((await get()).items.map(item=>item.id),[oldItemId]);
  proposal=await propose();
  await data(decision('accept'));
  const beforePay=await get(),intent=beforePay.payment.intents.find(row=>row.purpose==='BOOKING_ADJUSTMENT'&&row.canApply);
  assert.equal(beforePay.booking.totalVnd,400000);
  await pay(intent.id,100001);
  assert.equal((await get()).items.length,1);
  await pay(intent.id,100001);
  const paid=await get();
  assert.equal(paid.booking.totalVnd,600002);
  assert.equal(paid.fulfillment.arrivalAt,arrivedAt);
  assert.deepEqual(paid.items.map(row=>row.kind),['ROOM','SERVICE']);
  assert.equal(paid.items[0].id,oldItemId);
  assert.equal(paid.items[0].outcome,'PARTIALLY_SERVED');
  assert.equal(paid.payment.appliedVnd,600002);
  clock.now=new Date(paid.booking.lastEndsAt);
  await data(post(hostPath+'/fulfillment/outcomes',{items:paid.items.map(row=>({id:row.id,outcome:'SERVED'}))},home.owner));
  await data(post(hostPath+'/fulfillment/confirm',{},home.owner));
  await data(post(guestPath+'/fulfillment/confirm',{},customer));
  const settled=await data(post(adminPath+'/settlement',{reason:'Đủ căn cứ phục vụ dịch vụ ban đầu và phần bổ sung',idempotencyKey:randomUUID()}));
  assert.equal(settled.settlement.serviceVnd,600002);
  assert.equal((await get()).booking.financeStatus.settlement,'SETTLED');
  t.diagnostic(`FINAL_SUPPLEMENT ${JSON.stringify({rejectedWithoutChange:true,bookingVnd:paid.booking.totalVnd,
    preservedArrival:true,preservedItemId:oldItemId,addedVnd:200002,settledVnd:settled.settlement.serviceVnd})}`);
});

test('Phase 06 validates regenerated check-in, unchanged 72-hour deadline, competing dispute and item-wise settlement',async t=>{
  const clock={now:new Date('2034-03-01T00:00:00Z')};
  const a=await fixture();
  const {post,place,service}=await providerFixture(t,createMockProvider(),clock,{fulfillment:true,
    outboundOptions:{key:randomBytes(32),permit:id=>String(id)===String(admin.user.id)}});
  const adminActor=await actor(admin),guestActor=await actor(customer);
  const before=await place('2036-06-01',a);
  const advance=await service.simulatePayment(adminActor,before.booking.id,before.payment.intents[0].id,
    {amountVnd:120000,idempotencyKey:randomUUID()},audit());
  const cart=roomCart('2036-06-08',a);
  cart.items.push({...cart.items[0],roomId:a.roomIds[1]});
  const {quote}=await service.quote(guestActor,cart);
  const held=await service.hold(guestActor,{...cart,contact:{name:'Khách kiểm nhiều hạng mục',phone:'0901234569'},
    expectedQuoteToken:quote.token,idempotencyKey:randomUUID()},audit());
  const pending=await service.transition(a.auth,held.booking.id,'confirm',command(held),audit());
  const trip=await service.simulatePayment(adminActor,held.booking.id,pending.payment.intents[0].id,
    {amountVnd:pending.booking.totalVnd,idempotencyKey:randomUUID()},audit());
  const guest=(id,action,body={})=>post(`/bookings/${id}/fulfillment/${action}`,body,customer);
  const host=(id,action,body={})=>post(`/households/me/bookings/${id}/fulfillment/${action}`,body,a.owner);
  const balance=advance.payment.intents.find(intent=>intent.purpose==='BOOKING_BALANCE');
  clock.now=new Date(advance.booking.firstStartsAt);
  const late=await service.simulatePayment(adminActor,advance.booking.id,balance.id,{amountVnd:280000,idempotencyKey:randomUUID()},audit());
  assert.equal(late.payment.outstandingVnd,280000);
  assert.equal((await guest(advance.booking.id,'issue-code')).status,409);
  const id=trip.booking.id;
  clock.now=new Date(trip.booking.firstStartsAt);
  const original=(await guest(id,'issue-code')).payload.data.code;
  assert.equal((await guest(id,'issue-code')).status,429);
  const incorrect=original==='00000000'?'11111111':'00000000';
  for(let attempt=0;attempt<5;attempt++)assert.equal((await host(id,'check-in',{code:incorrect})).payload.error.code,'CHECK_IN_CODE_INVALID');
  assert.equal((await host(id,'check-in',{code:original})).payload.error.code,'CHECK_IN_CODE_EXPIRED');
  clock.now=new Date(+clock.now+11*60000);
  const renewed=(await guest(id,'issue-code')).payload.data.code;
  assert.notEqual(original,renewed);
  assert.equal((await host(id,'check-in',{code:original})).payload.error.code,'CHECK_IN_CODE_INVALID');
  const competing=await Promise.all([host(id,'check-in',{code:renewed}),host(id,'check-in',{code:renewed})]);
  assert.equal(competing.filter(result=>result.status===200).length,1);
  clock.now=new Date(trip.booking.lastEndsAt);
  const [served,partial]=trip.items;
  assert.equal((await host(id,'outcomes',{items:[{id:served.id,outcome:'SERVED'},{id:partial.id,outcome:'PARTIALLY_SERVED',
    reason:'WEATHER',detail:{reason:'Đóng một phần do thời tiết',served:'Đã phục vụ nửa thời gian',unserved:'Phần còn lại bị gián đoạn'}}]})).status,200);
  const first=(await host(id,'confirm')).payload.data.fulfillment.responseDue;
  clock.now=new Date(+clock.now+3600_000);
  assert.equal((await host(id,'confirm')).payload.data.fulfillment.responseDue,first);
  const [confirm,dispute]=await Promise.all([guest(id,'confirm'),guest(id,'dispute',{kind:'SERVICE',subject:'Xác minh hạng mục bị gián đoạn',
    description:'Khách và hộ cần kiểm lại phần còn thiếu của hai hạng mục.',requestedResolution:'Xác định quyền lợi',idempotencyKey:randomUUID()})]);
  assert.ok([200,409].includes(confirm.status));assert.equal(dispute.status,200);
  assert.equal((await service.get(adminActor,id)).fulfillment.stage,'DISPUTED');
  assert.equal((await post(`/admin/bookings/${id}/settlement`,{reason:'Chưa thể chốt',idempotencyKey:randomUUID()})).status,409);
  assert.equal((await post(`/admin/bookings/${id}/fulfillment/dispute-resolve`,{complaintId:dispute.payload.data.complaintId,decision:'RESTORE',reason:'Đã có căn cứ về mức phục vụ'})).status,200);
  if(confirm.status!==200)assert.equal((await guest(id,'confirm')).status,200);
  const result=await post(`/admin/bookings/${id}/settlement`,{reason:'Có căn cứ phần đã phục vụ',idempotencyKey:randomUUID(),
    itemAwards:[{itemId:partial.id,amountVnd:200000,reason:'Đối chiếu phần đã cung cấp'}]});
  assert.equal(result.status,200,JSON.stringify(result.payload));
  const actual=result.payload.data.settlement;
  assert.deepEqual([actual.serviceVnd,actual.householdVnd,actual.feeVnd,actual.refundVnd],[600000,582000,18000,200000]);
  t.diagnostic(`OUTBOUND_PHASE04_EVIDENCE ${JSON.stringify({checkInConcurrentWinners:1,confirmationDeadlineUnchanged:true,
    unpaidBalanceVnd:late.payment.outstandingVnd,partial:{serviceVnd:actual.serviceVnd,householdVnd:actual.householdVnd,feeVnd:actual.feeVnd,refundVnd:actual.refundVnd}})}`);
});

test('Phase 07 reports reconcile to the ledger, preserve expense history and close unpaid balances safely',async t=>{
  const clock={now:new Date('2034-08-01T00:00:00Z')},household=await fixture(),rival=await account('ADMIN');
  const {post,call,place,service,origin}=await providerFixture(t,createMockProvider(),clock,{fulfillment:true,
    outboundOptions:{key:randomBytes(32),permit:id=>[admin.user.id,rival.user.id].includes(String(id))}});
  const adminActor=await actor(admin);
  const policy={...demoFinanceTerms,effectiveAt:new Date(+clock.now+1000).toISOString()};
  const versions=await Promise.all([post('/admin/finance/policies',policy,admin),post('/admin/finance/policies',policy,rival)]);
  assert.deepEqual(versions.map(result=>result.status).sort(),[201,409]);
  const initial=await place('2037-09-01',household);
  const advance=await service.simulatePayment(adminActor,initial.booking.id,initial.payment.intents[0].id,
    {amountVnd:120000,idempotencyKey:randomUUID()},audit());
  clock.now=new Date(Date.parse(advance.booking.firstStartsAt)-3600000);
  await service.sweepFulfillment();await service.sweepFulfillment();
  clock.now=new Date(advance.booking.firstStartsAt);
  await Promise.all([service.sweepFulfillment(),service.sweepFulfillment()]);
  const closed=await service.get(adminActor,initial.booking.id);
  assert.equal(closed.booking.status,'CANCELLED');
  assert.equal(closed.outbound.refundVnd,120000);
  assert.equal(closed.fulfillment.decisions[0].compensationVnd,0);
  assert.equal(closed.fulfillment.events.filter(event=>event.type==='BALANCE_REMINDER').length,1);
  assert.equal(closed.fulfillment.events.filter(event=>event.type==='BALANCE_EXPIRED').length,1);
  const actualAt=await repository.transaction(async tx=>(await tx.databaseNow()).now_at);
  clock.now=new Date(+actualAt+5000);
  const actualDay=new Date(+actualAt+7*3600000).toISOString().slice(0,10);
  const query=new URLSearchParams({from:actualDay,to:actualDay,source:'DEMO',householdId:household.householdId});
  const report=await call(`/admin/finance/report?${query}`);
  assert.equal(report.status,200,JSON.stringify(report.payload));
  const data=report.payload.data;
  assert.equal(data.period.bookingVnd,'400000');
  assert.equal(data.period.customerPaidVnd,'120000');
  assert.equal(data.period.transactionRevenueVnd,'0');
  assert.equal(data.balances.REFUND_DUE,'120000');
  assert.equal(data.balances.REFUND_RESERVED,'0');
  assert.equal(data.includesPlatformExpenses,false);
  assert.equal(data.reconciliation,null);
  const csv=await fetch(origin+`/api/v1/admin/finance/report.csv?${query}`,{headers:{Authorization:`Bearer ${admin.accessToken}`}});
  assert.equal(csv.status,200);assert.match(csv.headers.get('content-type'),/^text\/csv/);assert.match(await csv.text(),/"120000"/);
  const path='/admin/finance/platform-expenses';
  const expense={category:'INFRASTRUCTURE',amountVnd:10000000,description:'Chi phí hạ tầng trong bộ thử',
    evidence:'Chứng từ mô phỏng để kiểm sổ quản trị',incurredAt:actualAt.toISOString(),idempotencyKey:randomUUID()};
  const first=await post(path,expense);
  assert.equal(first.status,200,JSON.stringify(first.payload));
  const id=first.payload.data.id;
  assert.equal((await post(path,expense)).payload.data.id,id);
  assert.equal((await post(path,{...expense,amountVnd:1})).status,409);
  assert.equal((await post(`${path}/${id}/events`,{kind:'PAID',reason:'Đã đối chiếu biên nhận nội bộ'})).status,200);
  assert.equal((await post(`${path}/${id}/events`,{kind:'VOID',reason:'Không hủy bản ghi đã chi trong bộ thử'})).status,409);
  const global=await call(`/admin/finance/report?from=${actualDay}&to=${actualDay}&source=DEMO`);
  assert.equal(global.payload.data.period.expenseVnd,'10000000');
  assert.equal(global.payload.data.period.expensePaidVnd,'10000000');
  const flow=global.payload.data.reconciliation;
  assert.equal(BigInt(flow.openingVnd)+BigInt(flow.inboundVnd)-BigInt(flow.outboundVnd),BigInt(flow.closingVnd));
  assert.equal(flow.inboundVnd,global.payload.data.period.bankInVnd);
  assert.equal((await call(`/admin/finance/report?${query}`,{session:customer})).status,403);
  t.diagnostic(`PHASE07_REPORT_EVIDENCE ${JSON.stringify({household:{period:data.period,balances:data.balances},
    expenses:{recognizedVnd:global.payload.data.period.expenseVnd,paidVnd:global.payload.data.period.expensePaidVnd},policyRace:versions.map(result=>result.status).sort()})}`);
});

test('Phase 07 voucher sponsors, concurrent limit, partial delivery and refunds use the correct source',async t=>{
  const clock={now:new Date('2034-10-01T00:00:00Z')},household=await fixture();
  const {post,service}=await providerFixture(t,createMockProvider(),clock,{fulfillment:true,
    outboundOptions:{key:randomBytes(32),permit:id=>String(id)===String(admin.user.id)}});
  const adminActor=await actor(admin),customerActor=await actor(customer);
  await pool.execute('UPDATE rooms SET nightly_price_vnd=? WHERE id=?',[1000000,household.roomIds[0]]);
  await repository.transaction(tx=>recordDemoCapital(tx,{amountVnd:100000,eventKey:'PHASE07:VOUCHER:RESERVE',reference:'PHASE07:VOUCHER:RESERVE',
    reason:'Nạp vốn Mock dành cho kiểm thử mã ưu đãi',actorId:admin.user.id}));
  const input={kind:'FIXED',value:100000,maxDiscountVnd:100000,minimumVnd:500000,budgetVnd:100000,useLimit:1,
    startsAt:clock.now.toISOString(),endsAt:'2035-12-01T00:00:00.000Z'};
  const hostVoucher=await post('/households/me/finance/vouchers',{...input,code:'HO-100'},household.owner);
  assert.equal(hostVoucher.status,200,JSON.stringify(hostVoucher.payload));
  const platformVoucher=await post('/admin/finance/vouchers',{...input,code:'NEP-100',householdId:household.householdId});
  assert.equal(platformVoucher.status,200,JSON.stringify(platformVoucher.payload));
  const prepare=async(day,voucherCode)=>{
    const cart={...roomCart(day,household),voucherCode};
    const {quote}=await service.quote(customerActor,cart);
    assert.deepEqual([quote.voucher.grossVnd,quote.voucher.discountVnd,quote.totalVnd],[1000000,100000,900000]);
    return {...cart,contact:{name:'Khách sử dụng voucher',phone:'0901234569'},expectedQuoteToken:quote.token,idempotencyKey:randomUUID()};
  };
  const quotes=await Promise.all([prepare('2035-06-03','HO-100'),prepare('2035-06-05','HO-100')]);
  const race=await Promise.allSettled(quotes.map(cart=>service.hold(customerActor,cart,audit())));
  const winners=race.filter(result=>result.status==='fulfilled');
  assert.equal(winners.length,1);
  assert.equal(race.find(result=>result.status==='rejected').reason.code,'VOUCHER_UNAVAILABLE');
  const hostHold=winners[0].value;
  const platformHold=await service.hold(customerActor,await prepare('2035-06-09','NEP-100'),audit());
  const capital=await repository.transaction(async tx=>financeLedgerOf(tx,await tx.demoCapitalBook()));
  assert.equal(capital.accounts.PROMOTION_RESERVED,100000);
  const paid=[];
  for(const held of [hostHold,platformHold]){
    const pending=await service.transition(household.auth,held.booking.id,'confirm',command(held),audit());
    assert.equal(pending.payment.totalVnd,900000);
    paid.push(await service.simulatePayment(adminActor,held.booking.id,pending.payment.intents[0].id,{amountVnd:900000,idempotencyKey:randomUUID()},audit()));
  }
  const settlements=[];
  for(const detail of paid){
    const id=detail.booking.id,mine=`/bookings/${id}/fulfillment`,own=`/households/me${mine}`;
    clock.now=new Date(detail.booking.firstStartsAt);
    const code=(await post(`${mine}/issue-code`,{},customer)).payload.data.code;
    assert.equal((await post(`${own}/check-in`,{code},household.owner)).status,200);
    clock.now=new Date(detail.booking.lastEndsAt);
    assert.equal((await post(`${own}/outcomes`,{items:[{id:detail.items[0].id,outcome:'SERVED'}]},household.owner)).status,200);
    assert.equal((await post(`${own}/confirm`,{},household.owner)).status,200);
    assert.equal((await post(`${mine}/confirm`,{},customer)).status,200);
    const result=await post(`/admin/bookings/${id}/settlement`,{reason:'Đã đối chiếu kết quả phục vụ theo giá sau ưu đãi',idempotencyKey:randomUUID()});
    assert.equal(result.status,200,JSON.stringify(result.payload));
    settlements.push(result.payload.data.settlement);
  }
  assert.deepEqual(settlements.map(row=>[row.serviceVnd,row.feeVnd,row.householdVnd]),[[900000,27000,873000],[1000000,30000,970000]]);
  const hostId=hostHold.booking.id,platformId=platformHold.booking.id;
  const beforePlatformRefund=await service.financeLedger(adminActor,hostId);
  const issue={kind:'SERVICE',subject:'Đối chiếu quyền lợi đặt thử',description:'Yêu cầu xác minh trách nhiệm và quyền hoàn đúng nguồn đã thanh toán',
    requestedResolution:'Xác định khoản hoàn phù hợp',idempotencyKey:randomUUID()};
  const operatorCase=await post(`/bookings/${hostId}/fulfillment/dispute`,issue,customer);
  assert.equal(operatorCase.status,200);
  const responsible=await post(`/admin/bookings/${hostId}/fulfillment/dispute-resolve`,{complaintId:operatorCase.payload.data.complaintId,
    decision:'PARTIAL_REFUND',responsibility:'PLATFORM',refundVnd:100000,reason:'Xác nhận lỗi nền tảng trong kịch bản Mock'});
  assert.equal(responsible.status,200,JSON.stringify(responsible.payload));
  const goodwill=(await service.get(adminActor,hostId)).outbound;
  assert.deepEqual([goodwill.debtVnd,goodwill.settlement.householdVnd,goodwill.settlement.feeVnd],
    [0,873000,beforePlatformRefund.ledger.accounts.PLATFORM_FEE]);
  const dispute=await post(`/bookings/${platformId}/fulfillment/dispute`,{...issue,idempotencyKey:randomUUID()},customer);
  const complaintId=dispute.payload.data.complaintId;
  assert.equal((await post(`/admin/bookings/${platformId}/fulfillment/dispute-resolve`,{complaintId,decision:'PARTIAL_REFUND',
    refundVnd:950000,reason:'Vượt số tiền thực trả của khách'})).status,409);
  const refund=await post(`/admin/bookings/${platformId}/fulfillment/dispute-resolve`,{complaintId,decision:'FULL_REFUND',
    reason:'Hoàn đủ phần khách thực trả trong kịch bản kiểm thử'});
  assert.equal(refund.status,200,JSON.stringify(refund.payload));
  const current=(await service.get(adminActor,platformId)).outbound;
  assert.equal(current.refundVnd,900000);
  assert.equal(current.settlement.evidence.subsidyVnd,100000);
  assert.equal((await repository.transaction(async tx=>financeLedgerOf(tx,await tx.demoCapitalBook()))).accounts.PROMOTION_RESERVED,0);
  t.diagnostic(`PHASE07_VOUCHER_EVIDENCE ${JSON.stringify({customerPaidVnd:900000,host:{feeVnd:27000,householdVnd:873000},
    platform:{fundedVnd:100000,feeVnd:30000,householdVnd:970000,cashRefundVnd:900000},concurrentWinners:winners.length,
    platformResponsibility:{retainsHouseholdVnd:goodwill.settlement.householdVnd,debtVnd:goodwill.debtVnd,unfundedVnd:goodwill.refundUnfundedVnd}})}`);
});

test('local MySQL production-contract room checkout verifies full VietQR and applies receipts once', async t => {
  const clock = {now: new Date()}, accountId = randomUUID(), accountNumber = '00000000001';
  const provider = createSePayPollingProvider({production: true, accountId, token: 'x'.repeat(64), expectedAccountNumber: accountNumber, expectedHolder: 'TEST FIXTURE'}, {
    fetchBank: async () => { throw new Error('External bank calls are forbidden in this test'); },
    fetchQr: async () => { throw new Error('Image service unavailable'); },
  });
  provider.verify({data: {id: accountId, account_number: accountNumber, bank_short_name: 'VietinBank', bank_bin: '970415', account_holder_name: 'TEST FIXTURE', active: 1}});
  provider.sync.status = 'HEALTHY';
  const {service, call} = await providerFixture(t, provider, clock, {fulfillment: true});
  await repository.transaction(tx => appendFinancePolicy(tx, provider.source, {...demoFinanceTerms, advancePercent: 100, paymentMinutes: 30}, new Date(+clock.now - 1000)));
  const cart = {...roomCart('2036-12-29'), paymentMethod: 'BANK_TRANSFER'};
  const auth = await actor(customer);
  const {quote} = await service.quote(auth, cart);
  assert.equal(quote.paymentFullOnly, true);
  assert.equal(quote.instant.paymentMinutes, 15);
  const held = await service.hold(auth, {...cart, contact: {name: 'Khách kiểm thử', phone: '0900000001'}, expectedQuoteToken: quote.token, idempotencyKey: randomUUID(), paymentMode: 'FULL'}, audit());
  const id = held.booking.id;
  const pending = await service.get(auth, id);
  assert.equal(pending.booking.status, 'PENDING');
  const [intent] = pending.payment.intents;
  assert.equal(intent.requiredVnd, pending.booking.totalVnd);
  assert.equal(intent.mode, 'FULL');
  await verifyVietQrImage(Buffer.from(intent.paymentQrPng, 'base64'), {bankBin: '970415', accountNumber, amount: intent.requiredVnd, content: `SEVQR ${intent.referenceCode}`});

  // Read-only timing samples in this isolated fixture, including the cached QR.
  for (const path of ['/notifications?pageSize=1', '/bookings', `/bookings/${id}`]) {
    const samples = [];
    for (let index = 0; index < 10; index++) {
      const started = performance.now();
      const response = await call(path, {session: customer});
      assert.equal(response.status, 200);
      samples.push(performance.now() - started);
    }
    samples.sort((left, right) => left - right);
    const round = value => Math.round(value * 10) / 10;
    t.diagnostic(`LOCAL_API_SAMPLE ${JSON.stringify({path, n: samples.length, successes: samples.length, meanMs: round(samples.reduce((sum, value) => sum + value, 0) / samples.length), p50Ms: round((samples[4] + samples[5]) / 2), p95Ms: round(samples[9]), maxMs: round(samples.at(-1))})}`);
  }

  const [[stored]] = await pool.execute('SELECT created_at FROM payment_intents WHERE id=?', [intent.id]);
  clock.now = new Date(+stored.created_at + 2000);
  const event = amount => provider.normalize({id: randomUUID(), bank_account_id: accountId, account_number: accountNumber, transfer_type: 'in', amount_in: amount, amount_out: 0, transaction_date: new Date(+clock.now + 7 * 3600_000).toISOString().slice(0, 19).replace('T', ' '), transaction_content: `SEVQR ${intent.referenceCode}`});
  const partial = event(100000);
  assert.equal((await service.ingestPolledPayment(partial)).applied, 100000);
  assert.equal((await service.ingestPolledPayment(partial)).replayed, true);
  assert.equal((await service.get(auth, id)).booking.status, 'PENDING');
  assert.equal((await service.ingestPolledPayment(event(intent.requiredVnd - 100000))).applied, intent.requiredVnd - 100000);
  for (const viewer of [auth, a.auth, await actor(admin)]) {
    const confirmed = await service.get(viewer, id);
    assert.equal(confirmed.booking.status, 'CONFIRMED');
    assert.equal(confirmed.payment.appliedVnd, intent.requiredVnd);
    assert.equal(confirmed.payment.outstandingVnd, 0);
  }
  assert.equal((await call(`/bookings/${id}`, {session: other})).status, 403);
  const ledger = await service.financeLedger(await actor(admin), id);
  assert.equal(ledger.ledger.accounts.PENDING_SERVICE, intent.requiredVnd);
});

// Inline private slots need services without equipment bindings left by other tests.
test('inline private preview is read only, commit shares seats and retries never duplicate slots',async()=>{
  const home=await fixture();
  const publicSlot=await slot({startsAt:'2037-05-11T04:00:00Z',endsAt:'2037-05-11T06:00:00Z',personCapacity:2},home);
  const path='/households/me/bookings/offline';
  const items=[{kind:'SERVICE',serviceId:home.serviceId,offerId:home.offers[0].id,participants:1,
    startsAt:'2037-05-11T04:30:00Z',endsAt:'2037-05-11T05:30:00Z'}];
  const count=async()=>Number((await pool.query("SELECT COUNT(*) n FROM service_slots WHERE visibility='PRIVATE' AND service_id=?",[home.serviceId]))[0][0].n);
  const beforeCount=await count();
  const post=(route,body,session=home.owner)=>request(route,{method:'POST',session,body});
  assert.equal((await post(path+'/quote',{items},customer)).status,403);
  const preview=await post(path+'/quote',{items});
  assert.equal(preview.status,200,preview.code);
  assert.equal(await count(),beforeCount);
  const body={items,contact:{name:'Khách riêng',phone:'0901234567'},channel:'PHONE',agreementNote:'Đã đồng ý',
    expectedQuoteToken:preview.data.quote.token,idempotencyKey:randomUUID()};
  assert.equal((await post(path,{...body,expectedQuoteToken:'0'.repeat(64)})).code,'QUOTE_CHANGED');
  assert.equal(await count(),beforeCount);
  const [first,retry]=await Promise.all([post(path,body),post(path,body)]);
  assert.equal(first.status,201,first.code);
  assert.equal(first.data.booking.id,retry.data.booking.id);
  assert.equal(await count(),beforeCount+1);
  const hostView=await calendar.getSlot(home.auth,publicSlot.id);
  assert.equal(hostView.occupiedPeople,1);
  assert.equal(hostView.hasExclusiveReservation,false);
  assert.equal(hostView.slot.remaining,1);
  assert.equal((await post(path+'/quote', {items:serviceCart(publicSlot,{participants:1},home).items})).status,200);
  assert.equal((await post(path+'/quote', {items:serviceCart(publicSlot,{participants:2},home).items})).code,'AVAILABILITY_CONFLICT');
});

test('inline private exclusive session without a public anchor prevents a second booking',async()=>{
  const home=await fixture();
  const item={kind:'SERVICE',serviceId:home.serviceId,offerId:home.offers[1].id,participants:2,
    startsAt:'2037-05-12T04:30:00Z',endsAt:'2037-05-12T05:30:00Z'};
  const post=(suffix,body)=>request('/households/me/bookings/offline'+suffix,{session:home.owner,method:'POST',body});
  const q=await post('/quote',{items:[item]});
  assert.equal(q.status,200,q.code);
  const response=await post('',{items:[item],contact:{name:'Nhóm riêng',phone:'0901234567'},channel:'PHONE',agreementNote:'Đã đồng ý',
    expectedQuoteToken:q.data.quote.token,idempotencyKey:randomUUID()});
  assert.equal(response.status,201,response.code);
  assert.equal(response.data.items[0].snapshot.slotVisibility,'PRIVATE');
  assert.equal((await post('/quote',{items:[{...item,offerId:home.offers[0].id}]})).code,'AVAILABILITY_CONFLICT');
});

test('agenda distinguishes slot visibility from the source of persisted bookings', async () => {
  const home=await fixture();
  const day = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const publicSlot = await slot({
    startsAt: `${day}T04:00:00Z`, endsAt: `${day}T05:30:00Z`,
  },home);
  const online = await confirm(await held(serviceCart(publicSlot, {participants:3},home)),home.owner);
  await pool.execute(
    "UPDATE booking_items SET snapshot=JSON_REMOVE(snapshot,'$.slotVisibility') WHERE slot_id=?",
    [publicSlot.id],
  );
  const path = '/households/me/bookings/offline';
  const items = [{
    kind:'SERVICE', serviceId:home.serviceId, offerId:home.offers[0].id, participants:4,
    startsAt:`${day}T02:00:00Z`, endsAt:`${day}T03:30:00Z`,
  }];
  const quote = await request(`${path}/quote`, {session:home.owner, method:'POST', body:{items}});
  assert.equal(quote.status, 200, quote.code);
  const privateBooking = await request(path, {session:home.owner, method:'POST', body:{
    items, contact:{name:'Minh Anh', phone:'0901234567'}, channel:'OTHER',
    agreementNote:'Kênh đặt: Zalo\nKhách dị ứng tôm. Vui lòng tách riêng dụng cụ chế biến.',
    expectedQuoteToken:quote.data.quote.token, idempotencyKey:randomUUID(),
  }});
  assert.equal(privateBooking.status, 201, privateBooking.code);
  const privateId = privateBooking.data.booking.id;
  const agenda = await request('/households/me/workspace/agenda', {session:home.owner, query:{
    from:`${day}T00:00:00+07:00`, to:`${day}T23:59:59+07:00`,
  }});
  assert.equal(agenda.status, 200, agenda.code);
  const shows = agenda.data.events.filter(event => event.kind === 'ACTIVITY');
  assert.deepEqual(shows.map(event => [event.bookingId,event.visibility,event.source,event.viaZalo]), [
    [privateId,'PRIVATE','OFFLINE',true], [online.booking.id,'PUBLIC','ONLINE',undefined],
  ]);
  const detail = await request(`/households/me/bookings/${privateId}`, {session:home.owner});
  assert.equal(detail.data.booking.viaZalo, true);
  assert.equal(detail.data.items[0].snapshot.slotVisibility, 'PRIVATE');
  const legacy = await request(`/households/me/bookings/${online.booking.id}`, {session:home.owner});
  assert.equal(legacy.data.items[0].snapshot.slotVisibility, 'PUBLIC');
});

test('household meals: category, per-session cap, menu units and prices independent of guests',async()=>{
  const cuisine=await cuisineFixture();
  const profile={title:'Bữa cơm gia đình',body:'Cá kho, canh chua, rau vườn và cơm trắng.',categoryId:cuisine.id,
    defaultPlaceId:a.placeId,defaultDurationMinutes:90,details:{serviceGroup:'MEAL',sessionCapacity:10}};
  const initialOffer={name:profile.title,mealMode:'HOST_CHOICE',pricingType:'PER_PERSON',unitPriceVnd:170000,
    participationMode:'SHARED',minParticipants:1,maxParticipants:10,terms:{scopeDescription:profile.body}};
  const open=async input=>{
    const draft=await services.create(a.auth,input,audit());
    const serviceId=draft.service.id;
    await services.submit(a.auth,serviceId,{...ref(draft),offersToken:draft.offersToken},audit());
    return {...a,serviceId,offers:(await services.publicDetail(serviceId)).service.offers};
  };
  await assert.rejects(open({...profile,categoryId:(await services.mine(a.auth,a.serviceId)).profile.categoryId,initialOffer}),{code:'INVALID_SERVICE_CATEGORY'});
  const family=await open({...profile,initialOffer});
  const at=async (f,day,personCapacity)=>slot({startsAt:'2037-06-'+day+'T04:00:00Z',endsAt:'2037-06-'+day+'T05:30:00Z',personCapacity},f);
  const cart=(f,s,participants,addons=[])=>({householdId:a.householdId,items:[{kind:'SERVICE',slotId:s.id,offerId:f.offers[0].id,participants,addons}]});
  await assert.rejects(at(family,'02',11),{code:'AVAILABILITY_CONFLICT'});
  const first=await at(family,'02',10), second=await at(family,'03',6);
  assert.equal(second.personCapacity,6);
  for(const n of [1,5]) assert.equal((await held(cart(family,first,n))).quote.totalVnd,n*170000);
  const excess=await request('/bookings/quote',{method:'POST',session:customer,body:cart(family,first,5)});
  assert.equal(excess.status,409);
  const dishes=[['fish','Cá kho','phần',120000],['soup','Canh chua','tô',80000],['veg','Rau luộc','đĩa',30000]]
    .map(([key,name,unit,unitPriceVnd])=>({key,name,unit,unitPriceVnd,isActive:true,resourceFree:true}));
  const menu=await open({...profile,title:'Gọi món theo thực đơn',details:{serviceGroup:'MEAL',sessionCapacity:8},
    initialOffer:{...initialOffer,mealMode:'MENU',unitPriceVnd:0,addons:dishes}});
  assert.deepEqual(menu.offers[0].addons,dishes);
  const categories=async serviceGroup=>(await request('/public/categories',{session:null,query:{kind:'SERVICE',serviceGroup}})).data.items;
  assert.deepEqual((await categories('MEAL')).map(c=>c.id),[cuisine.id]);
  assert.ok((await categories('ACTIVITY')).every(c=>c.id!==cuisine.id));
  const list=async meals=>(await request('/public/services',{session:null,query:{meals,householdId:a.householdId}})).data.items.map(s=>s.id);
  assert.ok((await list('true')).includes(menu.serviceId));
  assert.ok(!(await list('false')).includes(family.serviceId));
  assert.ok((await list('false')).includes(a.serviceId));
  await assert.rejects(services.createOffer(a.auth,menu.serviceId,{...initialOffer,mealMode:'MENU',unitPriceVnd:0,addons:[{...dishes[0],photoKey:randomUUID()+'.webp'}]},audit()),{code:'INVALID_REQUEST'});
  const third=await at(menu,'02',8);
  const placed=await held(cart(menu,third,5,[{key:'fish',quantity:2},{key:'soup',quantity:1},{key:'veg',quantity:1}]));
  assert.equal(placed.quote.totalVnd,350000);
  const remaining=async f=>(await calendar.publicSlots(f.serviceId,{from:'2037-06-02T00:00:00Z',to:'2037-06-03T00:00:00Z',participants:1,units:1,page:1,pageSize:20})).items[0].remainingCapacity;
  assert.equal(await remaining(menu),3);
  assert.equal(await remaining(family),4);
});

test('activity category enforces per-person pricing, respects old rates and shares guest availability',async()=>{
  const guest=await account();
  const categoryId=(await services.mine(a.auth,a.serviceId)).profile.categoryId;
  const profile={title:'Dạo vườn bằng xe đạp',body:'Đạp xe quanh vườn cùng người hướng dẫn.',categoryId,
    defaultPlaceId:a.placeId,defaultDurationMinutes:120,details:{serviceGroup:'ACTIVITY',sessionCapacity:6}};
  const initialOffer={name:'Tham quan',pricingType:'PER_PERSON',unitPriceVnd:50000,
    participationMode:'SHARED',minParticipants:1,maxParticipants:6,terms:{scopeDescription:profile.body}};
  const bad={...initialOffer,pricingType:'PER_HOUR'};
  await assert.rejects(services.create(a.auth,{...profile,initialOffer:bad},audit()),{code:'SERVICE_OFFER_INVALID'});
  await assert.rejects(services.create(a.auth,{...profile,initialOffer,extraOffers:[bad]},audit()),{code:'SERVICE_OFFER_INVALID'});
  const draft=await services.create(a.auth,{...profile,initialOffer},audit()),serviceId=draft.service.id;
  await assert.rejects(services.createOffer(a.auth,serviceId,bad,audit()),{code:'SERVICE_OFFER_INVALID'});
  await assert.rejects(services.updateOffer(a.auth,serviceId,draft.offers[0].id,{configuration:bad,expectedToken:draft.offers[0].token,reason:'Thử chuyển sang giờ'},audit()),{code:'SERVICE_OFFER_INVALID'});
  await services.submit(a.auth,serviceId,{...ref(draft),offersToken:draft.offersToken},audit());
  const f={...a,serviceId,offers:(await services.publicDetail(serviceId)).service.offers};
  const s=await slot({startsAt:'2037-06-06T04:00:00Z',endsAt:'2037-06-06T06:00:00Z',personCapacity:6},f);
  const order=await held({householdId:a.householdId,items:[{kind:'SERVICE',slotId:s.id,offerId:f.offers[0].id,participants:5}]},{session:guest});
  assert.equal(order.quote.totalVnd,250000);
  assert.equal((await calendar.publicSlots(serviceId,{from:'2037-06-06T00:00:00Z',to:'2037-06-07T00:00:00Z',participants:1,units:1,page:1,pageSize:20})).items[0].remainingCapacity,1);
  const old=await slot({startsAt:'2037-06-07T04:00:00Z',endsAt:'2037-06-07T06:00:00Z'},a);
  const group=a.offers.find(o=>o.pricingType==='PER_GROUP');
  assert.equal((await held({householdId:a.householdId,items:[{kind:'SERVICE',slotId:old.id,offerId:group.id,participants:5}]},{session:guest})).quote.totalVnd,group.unitPriceVnd);
});

test('equipment rental quotes use one basis per offer: selected units, slot hours or one trip',async()=>{
  const home=await fixture();
  const categoryId=(await rentalFixture()).id;
  const profile={title:'Thuê xe tại vườn',body:'Thuê xe tham quan khu vườn trong khung giờ đăng ký.',categoryId,
    defaultPlaceId:home.placeId,defaultDurationMinutes:120,details:{serviceGroup:'ACTIVITY',sessionCapacity:6}};
  const base={name:'Thuê xe tại vườn',unitPriceVnd:30000,participationMode:'SHARED',minParticipants:1,
    maxParticipants:6,terms:{scopeDescription:profile.body}};
  await assert.rejects(services.create(home.auth,{...profile,initialOffer:{...base,pricingType:'PER_PERSON'}},audit()),{code:'SERVICE_OFFER_INVALID'});
  for(const [pricingType,units,total] of [['PER_UNIT',3,90000],['PER_HOUR',1,60000],['PER_TRIP',1,30000]]){
    const initialOffer={...base,pricingType,...(pricingType==='PER_UNIT'?{unitLabel:'xe',maxUnits:6,participantsPerUnit:1}:{})};
    const draft=await services.create(home.auth,{...profile,initialOffer},audit()),serviceId=draft.service.id;
    await services.submit(home.auth,serviceId,{...ref(draft),offersToken:draft.offersToken},audit());
    const f={...home,serviceId,offers:(await services.publicDetail(serviceId)).service.offers};
    const s=await slot({startsAt:'2037-06-11T04:00:00Z',endsAt:'2037-06-11T06:00:00Z',personCapacity:6},f);
    const result=await request('/bookings/quote',{method:'POST',body:serviceCart(s,{participants:3,units},f)});
    assert.equal(result.status,200,result.code);
    assert.equal(result.data.quote.totalVnd,total,pricingType);
  }
});

test('rental fleet shares five bikes across time rates, overlapping slots and concurrent holds', async()=>{
  const home=await fixture();
  const categoryId=(await rentalFixture()).id;
  const rate=(rentalPeriod,unitPriceVnd)=>({
    name:'Thuê xe '+rentalPeriod,pricingType:'PER_UNIT',unitLabel:'xe',unitPriceVnd,rentalPeriod,
    minParticipants:1,maxParticipants:10,participantsPerUnit:2,maxUnits:5,participationMode:'SHARED',
    terms:{scopeDescription:'Xe đạp đôi tại nhà vườn.'},
  });
  const input={title:'Thuê xe đạp đôi',body:'Thuê xe đạp đôi đi dọc con đường làng.',categoryId,
    defaultPlaceId:home.placeId,defaultDurationMinutes:120,details:{serviceGroup:'ACTIVITY',sessionCapacity:10},
    initialOffer:rate('HOUR',30000),extraOffers:[rate('DAY',100000),rate('TRIP',50000)]};
  await assert.rejects(services.create(home.auth,{...input,extraOffers:[{...rate('DAY',100000),maxUnits:6}]},audit()),{code:'SERVICE_OFFER_INVALID'});
  const draft=await services.create(home.auth,input,audit()),serviceId=draft.service.id;
  await services.submit(home.auth,serviceId,{...ref(draft),offersToken:draft.offersToken},audit());
  const f={...home,serviceId,offers:(await services.publicDetail(serviceId)).service.offers};
  const first=await slot({startsAt:'2037-06-17T04:00:00Z',endsAt:'2037-06-17T06:00:00Z'},f);
  const second=await slot({startsAt:'2037-06-17T05:00:00Z',endsAt:'2037-06-17T07:00:00Z'},f);
  const later=await slot({startsAt:'2037-06-17T07:00:00Z',endsAt:'2037-06-17T09:00:00Z'},f);
  const cart=(s,period,units)=>serviceCart(s,{participants:2,units,offer:f.offers.findIndex(o=>o.rentalPeriod===period)},f);
  const result=await held(cart(first,'HOUR',2),{session:await account()});
  assert.equal(result.quote.totalVnd,120000);
  assert.equal(result.items[0].snapshot.offer.rentalPeriod,'HOUR');
  const listing=await calendar.publicSlots(serviceId,{from:'2037-06-17T00:00:00Z',to:'2037-06-18T00:00:00Z',participants:2,units:4,page:1,pageSize:20});
  for(const o of listing.items.find(s=>s.id===second.id).offers){assert.equal(o.remainingUnits,3);assert.equal(o.available,false);}
  assert.equal(listing.items.find(s=>s.id===later.id).offers[0].remainingUnits,5);
  const send=(body,session,path='/bookings/quote')=>request(path,{method:'POST',session,body});
  const reserve=async period=>{
    const session=await account(),body=cart(second,period,3);
    const q=await send(body,session);
    assert.equal(q.data.quote.totalVnd,period==='DAY'?300000:150000);
    return ()=>send({...body,contact:{name:'Khách thuê xe',phone:'0901234567'},expectedQuoteToken:q.data.quote.token,idempotencyKey:randomUUID()},session,'/bookings');
  };
  const day=await reserve('DAY'),trip=await reserve('TRIP');
  const results=await Promise.all([day(),trip()]);
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
  assert.equal((await send(cart(first,'HOUR',1),customer)).code,'AVAILABILITY_CONFLICT');
});

test('direct receipts confirm immediately, preserve separate payments and avoid double entry',async()=>{
  const owner=await actor(a.owner);
  for(const amountVnd of [0,255000,850000]){
    const day=amountVnd===0?12:amountVnd===850000?10:11;
    const schedule=await slot({startsAt:'2039-10-'+day+'T03:00:00Z',endsAt:'2039-10-'+day+'T05:00:00Z',personCapacity:5,offers:[{offerId:a.offers[0].id,priceOverrideVnd:170000}]});
    const {items}=serviceCart(schedule,{participants:5});
    const {quote}=await booking.quoteOffline(owner,{items});
    assert.equal(quote.totalVnd,850000);
    const input={items,contact:{name:'Test',phone:'0900000001'},
      expectedQuoteToken:quote.token,idempotencyKey:randomUUID(),paymentMethod:'BANK_TRANSFER',
      ...(amountVnd?{initialReceipt:{amountVnd,confirmed:true,externalReference:'fixture-'+day}}:{})};
    await assert.rejects(booking.recordOffline(owner,{...input,initialReceipt:{amountVnd:100,confirmed:true}},audit()),e=>e.code==='INVALID_REQUEST');
    await assert.rejects(booking.recordOffline(owner,{...input,initialReceipt:{amountVnd:850001,confirmed:true,externalReference:'over'}},audit()),e=>e.code==='FINANCIAL_CONFLICT');
    const result=await booking.recordOffline(owner,input,audit());
    assert.equal(result.booking.status,'CONFIRMED');
    assert.ok(!result.booking.holdExpiresAt&&!result.payment);
    assert.equal(result.booking.source,'OFFLINE');
    assert.equal(result.booking.offlineChannel,'OTHER');
    assert.equal(result.terms.customerRequest,undefined);
    if(amountVnd){
      const ledger=await booking.ledger(owner,{bookingId:result.booking.id});
      assert.equal(ledger.items[0].source,'OFFLINE');
    }
    assert.equal(result.booking.summary.balanceDueVnd,850000-amountVnd);
    const replay=await booking.recordOffline(owner,input,audit());
    assert.equal(replay.replayed,true);
    assert.equal(replay.entries.length,amountVnd?1:0);
    if(amountVnd)assert.equal(replay.entries[0].paymentMethod,'BANK_TRANSFER');
    if(amountVnd===255000){
      const cash={amountVnd:595000,type:'RECEIPT',receiptPurpose:'BALANCE',paymentMethod:'CASH',note:'Cash on arrival',
        occurredAt:new Date().toISOString(),expectedToken:result.booking.token,idempotencyKey:randomUUID()};
      const paid=await booking.addEntry(owner,result.booking.id,cash,audit());
      assert.equal(paid.booking.summary.balanceDueVnd,0);
      assert.equal(paid.entry.paymentMethod,'CASH');
      assert.equal((await booking.addEntry(owner,result.booking.id,cash,audit())).entries.length,2);
    }
  }
});

test('household night inventory closes two nights, protects bookings and reopens without checkout overlap',async()=>{
  const id=a.roomIds[0],auth=a.auth,month='2038-12',days=['2038-12-29','2038-12-30'];
  const change=open=>calendar.roomNights(auth,id,{month,days,open},audit());
  const closed=await change(false);
  assert.deepEqual(closed.nights.slice(-3).map(n=>n.status),['CLOSED','CLOSED','OPEN']);
  const window={checkInDate:days[0],checkOutDate:'2038-12-31',guests:1};
  assert.equal((await calendar.roomAvailability(id,window)).available,false);
  await change(true);
  assert.equal((await calendar.roomAvailability(id,window)).available,true);
  const cart=roomCart(days[1]);await held(cart,{session:await account()});
  await assert.rejects(change(false),e=>e.code==='AVAILABILITY_CONFLICT');
  const after=await calendar.roomNights(auth,id,{month});
  assert.deepEqual(after.nights.slice(-3).map(n=>n.status),['OPEN','HELD','OPEN']);
});

test('offline link enforces ownership, 24 hours, replacement, revoke, retry limits and one guest',async()=>{
  const host=await actor(a.owner),guest=await actor(customer),second=await actor(other);
  const {items}=roomCart('2039-11-17');
  const {quote}=await booking.quoteOffline(host,{items});
  const result=await booking.recordOffline(host,{items,contact:{name:'Khách riêng',phone:'0900000001'},
    expectedQuoteToken:quote.token,idempotencyKey:randomUUID()},audit());
  const id=result.booking.id;
  const issue=async()=> (await request('/households/me/bookings/'+id+'/link/issue',{method:'POST',session:a.owner})).data.code;
  const receive=(who,code)=>booking.receiveOrder(who,{code,password},audit());
  const unavailable=e=>e.code==='LINK_UNAVAILABLE';
  const snapshot=async()=>JSON.stringify(await Promise.all(['bookings','reservation_sets','financial_entries'].map(async t=>
    (await pool.query('SELECT * FROM '+t+' WHERE '+(t==='bookings'?'id':'booking_id')+'=?',[id]))[0])));
  const before=await snapshot();
  await assert.rejects(booking.manageLink(await actor(b.owner),id,false,audit()),e=>e.code==='FORBIDDEN');
  await assert.rejects(booking.get(guest,id),e=>e.code==='FORBIDDEN');
  const old=await issue(),fresh=await issue();
  assert.notEqual(old,fresh);
  const [[timing]]=await pool.query('SELECT TIMESTAMPDIFF(SECOND,UTC_TIMESTAMP(6),expires_at) ttl FROM offline_booking_links WHERE booking_id=?',[id]);
  assert.ok(timing.ttl>86380&&timing.ttl<=86400);
  await assert.rejects(receive(guest,old),unavailable);
  await assert.rejects(booking.manageLink(await actor(b.owner),id,true,audit()),e=>e.code==='FORBIDDEN');
  await booking.manageLink(host,id,true,audit());
  await assert.rejects(receive(guest,fresh),unavailable);
  const expired=await issue();
  await pool.query('UPDATE offline_booking_links SET expires_at=UTC_TIMESTAMP() WHERE booking_id=?',[id]);
  await assert.rejects(receive(guest,expired),unavailable);
  const blocked=await issue();
  for(let i=0;i<5;i++)await assert.rejects(receive(guest,old),unavailable);
  await assert.rejects(receive(guest,blocked),unavailable);
  const code=await issue();
  await assert.rejects(booking.receiveOrder(guest,{code,password:'wrong'},audit()),e=>e.code==='LINK_AUTH_FAILED');
  const results=await Promise.allSettled([guest,second].map(who=>receive(who,code)));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const [winner,loser]=results[0].status==='fulfilled'?[guest,second]:[second,guest];
  await assert.rejects(receive(winner,code),unavailable);
  await assert.rejects(booking.manageLink(host,id,false,audit()),e=>e.code==='INVALID_STATE');
  await assert.rejects(booking.get(loser,id),e=>e.code==='FORBIDDEN');
  assert.equal((await booking.get(winner,id)).booking.referenceCode,result.booking.referenceCode);
  assert.ok((await booking.list(winner,{source:'OFFLINE'})).items.some(item=>item.id===id));
  assert.equal((await booking.get(host,id)).booking.accountLinked,true);
  assert.equal(await snapshot(),before);
});

test('pickup purchases reserve inventory, preserve quote price, and share order and receipt APIs', async ()=>{
  const products=createContentService({repository:createContentRepository(access)}).products;
  const profile={title:'Mật ong chai',body:'Mật ong đóng chai, nhận trực tiếp tại nhà vườn.',
    details:{pricingMode:'FIXED',fixedPriceVnd:120000,saleUnit:'BOTTLE',availability:'IN_STOCK',pickupPlaceId:a.placeId},
    inventory:{unit:'BOTTLE',physicalMinor:3000}};
  let product=await products.create(a.auth,profile,audit());
  const id=product.product.id;
  product=await products.submit(a.auth,id,ref(product),audit());
  assert.equal((await products.publicDetail(id)).product.availableMinor,3000);
  const line={productId:id,quantityMinor:2000};
  const q=await request('/bookings/products/quote',{method:'POST',body:line});
  assert.equal(q.status,200,q.code);
  assert.equal(q.data.quote.totalVnd,240000);
  assert.equal((await products.publicDetail(id)).product.availableMinor,3000);
  const input={...line,paymentMethod:'AT_HOUSEHOLD',expectedQuoteToken:q.data.quote.token,
    contact:{name:'Khách nhận tại hộ',phone:'0901234567'}};
  const replies=await Promise.all([customer,other].map(session=>request('/bookings/products',
    {method:'POST',session,body:{...input,idempotencyKey:randomUUID()}})));
  const accepted=replies.find(r=>r.status===201),rejected=replies.find(r=>r.status===409);
  assert.equal(rejected?.code,'PRODUCT_STOCK_LIMIT',JSON.stringify(replies));
  assert.ok(accepted);
  const {booking:order,productItems}=accepted.data;
  assert.equal(order.firstStartsAt,null);
  assert.equal(order.status,'CONFIRMED');
  assert.equal(order.summary.receivedVnd,0);
  assert.equal(productItems[0].quantityMinor,2000);
  assert.equal((await products.detail(a.auth,id)).inventory.committedMinor,2000);
  await assert.rejects(()=>products.inventory(a.auth,id,{unit:'BOTTLE',physicalMinor:1000,expectedPhysicalMinor:3000},audit()),
    {code:'PRODUCT_STOCK_COMMITTED'});
  product=await products.save(a.auth,id,{...profile,inventory:undefined,details:{...profile.details,fixedPriceVnd:150000},...ref(product)},audit());
  await products.submit(a.auth,id,ref(product),audit());
  for(const [path,session] of [[`/admin/bookings/${order.id}`,admin],[`/households/me/bookings/${order.id}`,a.owner],
    [`/bookings/${order.id}`,replies[0]===accepted?customer:other]]){
    const view=await request(path,{session});
    assert.equal(view.status,200,view.code);
    assert.equal(view.data.booking.referenceCode,order.referenceCode);
    assert.equal(view.data.productItems[0].unitPriceVnd,120000);
  }
  const received=await entry(accepted.data,{type:'RECEIPT',amountVnd:240000,receiptPurpose:'BALANCE',paymentMethod:'CASH'});
  assert.equal(received.status,201,received.code);
  const outcome=await request(`/households/me/bookings/${order.id}/complete`,{session:a.owner,method:'POST',body:command(received.data)});
  assert.equal(outcome.status,200,outcome.code);
  assert.equal(outcome.data.booking.status,'COMPLETED');
  assert.equal(outcome.data.booking.summary.receivedVnd,240000);
  const paidProducts=await request('/admin/bookings',{session:admin,query:{orderKind:'PRODUCT',paymentStatus:'PAID',householdId:a.householdId}});
  assert.equal(paidProducts.status,200,paidProducts.code);
  assert.ok(paidProducts.data.items.some(row=>row.id===order.id&&row.status==='COMPLETED'));
  assert.deepEqual((await products.detail(a.auth,id)).inventory,{unit:'BOTTLE',physicalMinor:1000,heldMinor:0,committedMinor:0,availableMinor:1000});
  const retry=await request(`/households/me/bookings/${order.id}/complete`,{session:a.owner,method:'POST',body:command(outcome.data)});
  assert.equal(retry.status,409);
  assert.equal((await products.detail(a.auth,id)).inventory.physicalMinor,1000);
});

test('product purchase cancellation releases fractional inventory and keeps reference prices informational', async ()=>{
  const products=createContentService({repository:createContentRepository(access)}).products;
  const profile={title:'Trái cây tính theo kg',body:'Trái cây được nhận ngay tại nhà vườn của hộ.',
    details:{pricingMode:'FIXED',fixedPriceVnd:50000,saleUnit:'KG',availability:'IN_STOCK'},
    inventory:{unit:'KG',physicalMinor:1250}};
  let product=await products.create(b.auth,profile,audit());
  const {id}=product.product;
  product=await products.submit(b.auth,id,ref(product),audit());
  const customerAuth=await actor(customer);
  const line={productId:id,quantityMinor:1250};
  const {quote}=await booking.quoteProduct(customerAuth,line);
  assert.equal(quote.totalVnd,62500);
  const input={...line,contact:{name:'Khách kiểm thử',phone:'0901234567'},paymentMethod:'AT_HOUSEHOLD',
    expectedQuoteToken:quote.token,idempotencyKey:randomUUID()};
  const purchase=await booking.buyProduct(customerAuth,input,audit());
  assert.equal((await booking.buyProduct(customerAuth,input,audit())).booking.id,purchase.booking.id);
  assert.equal((await products.publicDetail(id)).product.purchaseState,'SOLD_OUT');
  const cancelled=await booking.cancellation(customerAuth,purchase.booking.id,'request',null,
      {...command(purchase),idempotencyKey:randomUUID()},audit());
  assert.equal((await products.publicDetail(id)).product.availableMinor,0);
  const after=await booking.cancellation(b.auth,purchase.booking.id,'confirm',cancelled.booking.pendingCancellation.id,
      {...command(cancelled),idempotencyKey:randomUUID()},audit());
  assert.equal(after.booking.status,'CANCELLED');
  assert.equal((await products.publicDetail(id)).product.availableMinor,1250);
  product=await products.save(b.auth,id,{title:profile.title,body:profile.body,...ref(product),
    details:{referencePriceVnd:60000,priceUnit:'kg',availability:'IN_STOCK'}},audit());
  await products.submit(b.auth,id,ref(product),audit());
  const listing=(await products.publicDetail(id)).product;
  assert.equal(listing.pricingMode,'REFERENCE');
  assert.equal(listing.purchaseState,'CONTACT');
  await assert.rejects(()=>booking.quoteProduct(customerAuth,line),{code:'PRODUCT_NOT_FOR_SALE'});
});

test('unpaid product bank checkout expires and releases stock without making a transfer', async t=>{
  const provider=createSePayPollingProvider({production:true,accountId:randomUUID(),token:'x'.repeat(64),
    expectedAccountNumber:'00000000001',expectedHolder:'TEST FIXTURE'});
  provider.verify({data:{id:provider.accountId,account_number:'00000000001',bank_short_name:'VietinBank',
    bank_bin:'970415',account_holder_name:'TEST FIXTURE',active:1}});
  provider.sync.status='HEALTHY';
  const clock={now:new Date()};
  const {service}=await providerFixture(t,provider,clock,{fulfillment:true});
  const products=createContentService({repository:createContentRepository(access)}).products;
  let product=await products.create(b.auth,{title:'Mật ong thử giữ hàng',body:'Dùng kiểm tra tạo đơn chưa thanh toán và hết hạn.',
    details:{pricingMode:'FIXED',fixedPriceVnd:120000,saleUnit:'BOTTLE',availability:'IN_STOCK'},
    inventory:{unit:'BOTTLE',physicalMinor:3000}},audit());
  const productId=product.product.id;
  product=await products.submit(b.auth,productId,ref(product),audit());
  const auth=await actor(await account()),line={productId,quantityMinor:2000};
  const {quote}=await service.quoteProduct(auth,line);
  assert.equal(quote.bankTransferAvailable,true);
  const pending=await service.buyProduct(auth,{...line,paymentMethod:'BANK_TRANSFER',expectedQuoteToken:quote.token,
    idempotencyKey:randomUUID(),contact:{name:'Khách kiểm thử',phone:'0901234567'}},audit());
  assert.equal(pending.booking.status,'PENDING');
  assert.equal(pending.payment.intents[0].requiredVnd,240000);
  assert.equal(pending.payment.intents[0].mode,'FULL');
  assert.equal((await products.detail(b.auth,productId)).inventory.heldMinor,2000);
  clock.now=new Date(Date.parse(pending.booking.holdExpiresAt)+1000);
  const expired=await service.get(auth,pending.booking.id);
  assert.equal(expired.booking.status,'EXPIRED');
  assert.equal(expired.payment.transactions.length,0);
  assert.equal((await products.publicDetail(productId)).product.availableMinor,3000);
});

test('eight-seat sessions distinguish shared occupancy from a reserved exclusive offer',async t=>{
  const home=await fixture(), s=await slot({personCapacity:8},home);
  const firstGuest=await account(), secondGuest=await account();
  const readCapacity=async(target=s)=>{
    const publicView=(await calendar.publicSlots(home.serviceId,{from:target.startsAt,to:target.endsAt},{slotId:target.id})).items[0];
    const hostView=await calendar.getSlot(home.auth,target.id);
    assert.equal(hostView.slot.remaining,publicView.remainingCapacity);
    assert.equal(hostView.slot.remainingSeats,publicView.remainingSeats);
    return {publicView,hostView};
  };
  const remaining=async(value)=>{
    const {publicView}=await readCapacity();
    assert.equal(publicView.remainingCapacity,value);
    assert.equal(publicView.remainingSeats,value);
  };
  const one=await confirm(await held(serviceCart(s,{participants:1},home),{session:firstGuest}),home.owner);
  assert.equal(one.items[0].isExclusive,false);
  await remaining(7);
  const three=await confirm(await held(serviceCart(s,{participants:3},home),{session:secondGuest}),home.owner);
  assert.equal(three.items[0].isExclusive,false);
  await remaining(4);
  const exclusiveQuote=await request('/bookings/quote',{session:secondGuest,method:'POST',body:serviceCart(s,{offer:1,participants:1},home)});
  assert.equal(exclusiveQuote.availability.reason,'EXCLUSIVE_UNAVAILABLE');
  for(const [participants,session] of [[2,firstGuest],[2,secondGuest]]){
    await confirm(await held(serviceCart(s,{participants},home),{session}),home.owner);
  }
  await remaining(0);
  assert.equal((await readCapacity()).hostView.slot.bookability,'FULL');
  const canceled=await request(`/households/me/bookings/${one.booking.id}/cancel`,
    {session:home.owner,method:'POST',body:command(one)});
  assert.equal(canceled.status,200,canceled.code);
  await remaining(1);

  const racing=serviceCart(s,{participants:1},home),holders=[firstGuest,secondGuest];
  const quotes=await Promise.all(holders.map(async session=>(await booking.quote(await actor(session),racing)).quote));
  const results=await Promise.all(holders.map(async (session,index)=>{
    return {session,reply:await request('/bookings',{method:'POST',session,body:{...racing,expectedQuoteToken:quotes[index].token,
      contact:{name:'Khách kiểm tra đồng thời',phone:'0901234567'},idempotencyKey:randomUUID()}})};
  }));
  assert.deepEqual(results.map(r=>r.reply.status).sort(),[201,409]);
  await remaining(0);
  const winner=results.find(r=>r.reply.status===201);
  const bank=createSePayPollingProvider({production:true,accountId:randomUUID(),token:'x'.repeat(64),
    expectedAccountNumber:'00000000001',expectedHolder:'TEST FIXTURE'});
  bank.verify({data:{id:bank.accountId,account_number:'00000000001',bank_short_name:'VietinBank',
    bank_bin:'970415',account_holder_name:'TEST FIXTURE',active:1}});
  bank.sync.status='HEALTHY';
  const clock={now:new Date()};
  const {service}=await providerFixture(t,bank,clock,{fulfillment:true});
  async function moveDeadlineToPast(bookingId){
    await pool.execute('UPDATE bookings SET hold_expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?',[bookingId]);
    await pool.execute('UPDATE reservation_sets SET hold_started_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 MINUTE),expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE booking_id=?',[bookingId]);
  }
  await moveDeadlineToPast(winner.reply.data.booking.id);
  await remaining(1);
  const bankCart={...racing,paymentMethod:'BANK_TRANSFER'};
  const customerAuth=await actor(firstGuest), quote=(await service.quote(customerAuth,bankCart)).quote;
  const pending=await service.hold(customerAuth,{...bankCart,expectedQuoteToken:quote.token,paymentMode:'FULL',
    contact:{name:'Khách kiểm tra hạn',phone:'0901234567'},idempotencyKey:randomUUID()},audit());
  assert.equal(pending.booking.status,'PENDING');
  assert.equal(pending.payment.intents.length,1);
  await remaining(0);
  await moveDeadlineToPast(pending.booking.id);
  await remaining(1);
  assert.equal((await service.get(customerAuth,pending.booking.id)).booking.status,'EXPIRED');

  const limitedOffer=(await services.createOffer(home.auth,home.serviceId,{
    name:'Một khách mỗi đơn',pricingType:'PER_PERSON',unitPriceVnd:50000,minParticipants:1,maxParticipants:1,
    terms:{scopeDescription:'Giá của một khách cho mỗi lượt đặt.'},
  },audit())).offer;
  assert.equal(limitedOffer.participationMode,'SHARED');
  const limited=await slot({personCapacity:8,offers:[{offerId:limitedOffer.id}]},home);
  const limitedCart={householdId:home.householdId,items:[{kind:'SERVICE',slotId:limited.id,offerId:limitedOffer.id,participants:1}]};
  await confirm(await held(limitedCart,{session:firstGuest}),home.owner);
  const limits=(await readCapacity(limited)).publicView;
  assert.equal(limits.remainingSeats,7);
  assert.equal(limits.remainingCapacity,1);

  const reserved=await slot({personCapacity:8},home);
  const dedicated=await confirm(await held(serviceCart(reserved,{offer:1,participants:1},home),{session:firstGuest}),home.owner);
  assert.equal(dedicated.items[0].isExclusive,true);
  const {publicView,hostView}=await readCapacity(reserved);
  assert.equal(publicView.remainingCapacity,0);
  assert.ok(publicView.offers.every(o=>o.unavailableReason==='EXCLUSIVE_BOOKED'));
  assert.equal(hostView.slot.bookability,'EXCLUSIVE_BOOKED');
  assert.equal(hostView.hasExclusiveReservation,true);
  assert.equal((await request('/bookings/quote',{session:secondGuest,method:'POST',
    body:serviceCart(reserved,{participants:1},home)})).availability.reason,'EXCLUSIVE_BOOKED');
});
