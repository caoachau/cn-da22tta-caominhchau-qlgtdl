import assert from 'node:assert/strict';
import {before,after,test} from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import mysql from 'mysql2/promise';
import SwaggerParser from '@apidevtools/swagger-parser';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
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
import {openApiDocument} from '../../src/openapi.js';
import {createCustomerRepository} from '../../src/customers/repository.js';
import {createCustomerService} from '../../src/customers/service.js';
import {createCustomerRequestService} from '../../src/customers/requests.js';
import {createApp} from '../../src/app.js';
import {createLogger} from '../../src/shared/logger.js';

let database,pool,authRepository,authService,households,catalog,services,rooms,calendar,repository,booking,customerExperience,customerRequests,server,url,contract,passwordHash,admin,customer,other,a,b,sequence=0;
const password='Long isolated booking fixture password',audit=()=>randomUUID(),actor=s=>authService.authenticate(s.accessToken);
const ref=data=>({revisionId:data.profile.revisionId,version:data.profile.version});
const ajv=addFormats(new Ajv({strict:false,allErrors:true}));
const command=detail=>({expectedToken:detail.booking.token,reason:'Ghi nhận quyết định phục vụ khách'});
const atNow=()=>new Date().toISOString().replace(/\.\d{3}Z$/,'Z');
async function account(role='CUSTOMER'){
  const u=await authRepository.transaction(tx=>tx.createUser({email:`booking-${++sequence}@example.invalid`,displayName:'Booking fixture',passwordHash,role}));
  return authService.login({email:u.email,password});
}
async function request(path,{session=customer,method='GET',body,query}={}){
  const target=new URL(`${url}/api/v1${path}`);for(const [key,value]of Object.entries(query??{}))target.searchParams.set(key,value);
  const response=await fetch(target,{method,headers:{...(session?{Authorization:`Bearer ${session.accessToken}`} : {}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const payload=await response.json();
  let key=`/api/v1${path}`;
  key=key.replace(/\/me\/operations\/[^/]+$/, '/me/operations/{key}');
  for(const template of Object.keys(contract.paths)){
    const pattern='^'+template.replace(/\{[^}]+\}/g,'[1-9][0-9]*')+'$';
    if(new RegExp(pattern).test(key)){key=template;break;}
  }
  key=key.replace(/\/information\/(HOUSEHOLD|ROOM|SERVICE)\/\d+/, '/information/{type}/{id}');
  const operation=contract.paths[key]?.[method.toLowerCase()];assert.ok(operation,`Undocumented ${method} ${key}`);
  const validator=ajv.compile((operation.responses[response.status]??operation.responses.default).content['application/json'].schema);
  assert.equal(validator(payload),true,JSON.stringify(validator.errors));assert.equal(response.headers.get('cache-control'),'no-store');
  return {status:response.status,data:payload.data,code:payload.error?.code};
}
async function fixture(){
  const owner=await account(),auth=await actor(owner),adminAuth=await actor(admin);
  let h=await households.open(auth,{title:'Hộ du lịch booking',body:'Gia đình cung cấp lưu trú và trải nghiệm tại nhà vườn.',details:{address:'Ấp Bình Hòa, xã An Bình',locality:'Vĩnh Long',contactPhone:'0901234567',aliases:['Vườn Thanh Bình']}},audit());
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
const serviceCart=(s,{participants=2,offer=0,units=1,addons=[]}={})=>({householdId:a.householdId,items:[{kind:'SERVICE',slotId:s.id,offerId:a.offers[offer].id,participants,units,addons}]});
async function held(cart,{session=customer,key=randomUUID()}={}){
  const q=await request('/bookings/quote',{session,method:'POST',body:cart});assert.equal(q.status,200,q.code);
  const body={...cart,contact:{name:'Khách kiểm thử',phone:'0901234567'},expectedQuoteToken:q.data.quote.token,idempotencyKey:key};
  const result=await request('/bookings',{session,method:'POST',body});assert.equal(result.status,201,result.code);return {...result.data,requestBody:body,quote:q.data.quote};
}
async function confirm(detail){const r=await request(`/households/me/bookings/${detail.booking.id}/confirm`,{session:a.owner,method:'POST',body:command(detail)});assert.equal(r.status,200,r.code);return r.data;}
async function entry(detail,extra){return request(`/households/me/bookings/${detail.booking.id}/financial-entries`,{session:a.owner,method:'POST',body:{expectedToken:detail.booking.token,idempotencyKey:randomUUID(),occurredAt:atNow(),note:'Ghi nhận thực tế có chứng từ',...extra}});}

before(async()=>{
  database=await createTestDatabase(process.env,{schema:'survey'});pool=mysql.createPool({...testDatabaseOptions(),database:database.name,connectionLimit:10});const access=databaseAccess(pool);
  passwordHash=await hashPassword(password);authRepository=createAuthRepository(access);authService=createAuthService({repository:authRepository,options:authOptions({JWT_SECRET:randomBytes(32).toString('base64url')})});
  households=createHouseholdService({repository:createHouseholdRepository(access)});catalog=createCatalogService({repository:createCatalogRepository(access)});services=createServiceService({repository:createServiceRepository(access)});rooms=createRoomService({repository:createRoomRepository(access)});
  calendar=createCalendarService({repository:createCalendarRepository(access),serviceService:services,roomService:rooms});repository=createBookingRepository(access);booking=createBookingService({repository});
  contract=await SwaggerParser.dereference(structuredClone(openApiDocument),{resolve:{external:false}});
  customerExperience=createCustomerService({repository:createCustomerRepository(access),serviceService:services,roomService:rooms,catalogService:catalog});
  customerRequests=createCustomerRequestService({database:access,serviceService:services});
  server=createApp({workspace:{database:access},logger:createLogger({env:{LOG_LEVEL:'silent'}}),authService,bookingService:booking,calendarService:calendar,customerService:customerExperience,customerRequestService:customerRequests}).listen(0);await new Promise(resolve=>server.once('listening',resolve));url=`http://127.0.0.1:${server.address().port}`;
  admin=await account('ADMIN');customer=await account();other=await account();a=await fixture();b=await fixture();
});
after(async()=>{if(server)await new Promise(resolve=>server.close(resolve));await pool?.end();await database?.dispose();});

test('public household search is accent insensitive, published-only and excludes identity/private fields',async()=>{
  const result=await request('/public/households',{session:null,query:{q:'vuon thanh binh'}});assert.equal(result.status,200,result.code);assert.equal(result.data.items.length,2);
  const response=await request(`/public/households/${a.householdId}`,{session:null});assert.equal(response.status,200,response.code);
  assert.equal(response.data.services.items.length,1);assert.equal(response.data.rooms.items.length,2);assert.equal(response.data.places.items.length,1);
  const serialized=JSON.stringify(response.data);assert.equal(serialized.includes('ownerUserId'),false);assert.equal(serialized.includes('@example.invalid'),false);
  const old=await households.mine(a.auth);await households.save(a.auth,{...ref(old),title:'SECRET_UNPUBLISHED_ALIAS',body:old.profile.body,details:{...old.profile.details,aliases:['PRIVATE_DRAFT_ALIAS']}},audit());
  const hidden=await request('/public/households',{session:null,query:{q:'PRIVATE_DRAFT_ALIAS'}});assert.equal(hidden.data.total,0);
  assert.equal((await request('/public/households',{session:null,query:{q:'vuon thanh binh'}})).data.total,2);
});

test('information confirmations require ownership and invalidate when a live price changes',async()=>{
  const path=`/public/information/ROOM/${a.roomIds[0]}`;
  const first=await request(path,{session:null});assert.equal(first.status,200,first.code);assert.equal(first.data.information.confirmedAt,null);
  const confirmPath=`/households/me/information/ROOM/${a.roomIds[0]}/confirm`,body={expectedToken:first.data.information.token};
  assert.equal((await request(confirmPath,{session:b.owner,method:'POST',body})).status,403);
  assert.equal((await request(confirmPath,{session:a.owner,method:'POST',body})).status,200);
  const confirmed=await request(path,{session:null});assert.ok(confirmed.data.information.confirmedAt);
  await pool.execute('UPDATE rooms SET nightly_price_vnd=nightly_price_vnd+1 WHERE id=?',[a.roomIds[0]]);
  const changed=await request(path,{session:null});assert.equal(changed.data.information.confirmedAt,null);assert.ok(changed.data.information.previousConfirmationAt);
  assert.equal((await request(confirmPath,{session:a.owner,method:'POST',body})).code,'STALE_VERSION');
});

test('public estimates share pricing, report missing items and never reserve capacity',async()=>{
  const [[before]]=await pool.query('SELECT COUNT(*) total FROM reservation_sets');
  const result=await request('/public/estimates',{session:null,method:'POST',body:{items:[
    {kind:'SERVICE',id:a.serviceId,offerId:a.offers[0].id,participants:4,addons:[{key:'drink',quantity:2}]},
    {kind:'SERVICE',id:a.serviceId,offerId:a.offers[1].id,participants:4},
    {kind:'SERVICE',id:a.serviceId,offerId:a.offers[3].id,participants:2,minutes:90},
    {kind:'ROOM',id:b.roomIds[0],participants:2,nights:2},
    {kind:'ROOM',id:'999999999',participants:1,nights:1},
  ],extraCostVnd:200000,groupSize:4}});
  assert.equal(result.status,200,result.code);const e=result.data.estimate;
  assert.deepEqual(e.items.map(x=>x.totalVnd),[420004,100001,150002,800000,null]);
  assert.equal(e.totalKnownVnd,1670007);assert.equal(e.groups.length,2);assert.equal(e.unpricedCount,1);assert.equal(e.reservesCapacity,false);assert.equal(e.requiresQuote,true);
  const [[after]]=await pool.query('SELECT COUNT(*) total FROM reservation_sets');assert.equal(after.total,before.total);
  const invalid=await request('/public/estimates',{session:null,method:'POST',body:{items:[{kind:'SERVICE',id:a.serviceId,offerId:a.offers[2].id,participants:5,units:1}]}});
  assert.equal(invalid.data.estimate.items[0].status,'INVALID_SELECTION');assert.equal(invalid.data.estimate.items[0].totalVnd,null);
  assert.equal((await request('/public/estimates',{session:null,method:'POST',body:{items:[{kind:'ROOM',id:a.roomIds[0],participants:1,nights:1,price:1}]}})).status,422);
});

const inquiry=(extra={})=>({householdId:a.householdId,kind:'SERVICE_INQUIRY',serviceId:a.serviceId,message:'Nhóm có người lớn tuổi cần chuẩn bị gì?',contact:{name:'Khách hỏi',phone:'0901234567'},idempotencyKey:randomUUID(),...extra});
test('customer inquiry is idempotent, private and produces a household notification without a hold',async()=>{
  const body=inquiry();const first=await request('/schedule-requests',{method:'POST',body});assert.equal(first.status,201,first.code);const id=first.data.request.id;
  assert.equal((await request('/schedule-requests',{method:'POST',body})).data.request.id,id);
  assert.equal((await request('/schedule-requests',{method:'POST',body:{...body,message:'Thay đổi nội dung'}})).code,'IDEMPOTENCY_CONFLICT');
  assert.equal((await request(`/schedule-requests/${id}`,{session:other})).status,403);
  assert.equal((await request(`/households/me/schedule-requests/${id}`,{session:b.owner})).status,403);
  const inbox=await request('/households/me/schedule-requests',{session:a.owner});assert.ok(inbox.data.items.some(r=>r.id===id));
  const unread=()=>request('/households/me/schedule-requests/unread-count',{session:a.owner});
  const mark=(read,session=a.owner)=>request(`/households/me/schedule-requests/${id}/read-state`,{session,method:'PUT',body:{read}});
  assert.equal(inbox.data.items.find(r=>r.id===id).unread,true);
  const count=(await unread()).data.unreadCount;
  assert.ok(count>0);
  assert.equal((await mark(true,b.owner)).status,403);
  assert.equal((await mark(true)).status,200);
  assert.equal((await unread()).data.unreadCount,count-1);
  assert.equal((await mark(false)).status,200);
  assert.equal((await unread()).data.unreadCount,count);
  const needsReply=owner=>request('/households/me/schedule-requests',{session:owner,query:{needsReply:'true'}});
  assert.ok((await needsReply(a.owner)).data.items.some(r=>r.id===id));
  assert.ok(!(await needsReply(b.owner)).data.items.some(r=>r.id===id));
  assert.ok((await request('/notifications',{session:a.owner})).data.items.some(n=>n.navigation.requestId===id));
  assert.equal((await request('/schedule-requests',{session:a.owner,method:'POST',body:inquiry()})).status,403);
  assert.equal((await request('/schedule-requests',{method:'POST',body:inquiry({serviceId:b.serviceId})})).status,400);
  const reply=await request(`/households/me/schedule-requests/${id}/reply`,{session:a.owner,method:'POST',body:{expectedToken:first.data.request.token,idempotencyKey:randomUUID(),decision:'ANSWERED',reply:'Có chỗ nghỉ, xin báo trước nhu cầu hỗ trợ.'}});
  assert.equal(reply.status,200,reply.code);assert.equal(reply.data.request.status,'ANSWERED');
  assert.equal((await unread()).data.unreadCount,count-1);
  assert.equal((await request(`/schedule-requests/${id}`)).data.request.reply,'Có chỗ nghỉ, xin báo trước nhu cầu hỗ trợ.');
  assert.ok(!(await needsReply(a.owner)).data.items.some(r=>r.id===id));
  const [[row]]=await pool.query('SELECT first_hold_started_at,initial_hold_deadline FROM schedule_requests WHERE id=?',[id]);assert.equal(row.first_hold_started_at,null);assert.equal(row.initial_hold_deadline,null);
});

test('withdraw and reply race accepts exactly one decision and retains private calendar inquiry semantics',async()=>{
  const created=await request('/schedule-requests',{method:'POST',body:{householdId:a.householdId,kind:'PRIVATE_SCHEDULE',message:'Muốn tổ chức ăn và trải nghiệm ngày khác',contact:{name:'Khách hỏi lịch',phone:'0901234567'},preferences:{participants:4,preferredFrom:'2035-10-10',preferredTo:'2035-10-11'},idempotencyKey:randomUUID()}});
  assert.equal(created.status,201,created.code);const r=created.data.request,command={expectedToken:r.token,idempotencyKey:randomUUID()};
  const results=await Promise.all([
    request(`/schedule-requests/${r.id}/withdraw`,{method:'POST',body:command}),
    request(`/households/me/schedule-requests/${r.id}/reply`,{session:a.owner,method:'POST',body:{...command,idempotencyKey:randomUUID(),decision:'DECLINED',reply:'Hộ chưa thể phục vụ ngày đó.'}}),
  ]);
  assert.equal(results.filter(r=>r.status===200).length,1);assert.equal(results.filter(r=>r.status===409).length,1);
});

test('complaint may precede completed booking and only reporter/admin can read or resolve it',async()=>{
  const booking=await held(roomCart('2035-12-15'));
  const body={householdId:a.householdId,bookingId:booking.booking.id,subject:'Cần hỗ trợ trước chuyến đi',description:'Tôi cần xác minh thông tin liên hệ và điều kiện đi lại.',idempotencyKey:randomUUID()};
  const created=await request('/complaints',{method:'POST',body});assert.equal(created.status,201,created.code);const c=created.data.complaint;
  assert.equal((await request('/complaints',{method:'POST',body})).data.complaint.id,c.id);
  assert.equal((await request('/complaints',{session:other,method:'POST',body:{...body,idempotencyKey:randomUUID()}})).status,403);
  assert.equal((await request(`/complaints/${c.id}`,{session:a.owner})).status,404);
  assert.equal((await request(`/complaints/${c.id}`,{session:other})).status,404);
  assert.equal((await request('/admin/complaints',{session:customer})).status,403);
  const resolved=await request(`/admin/complaints/${c.id}/resolve`,{session:admin,method:'POST',body:{expectedToken:c.token,idempotencyKey:randomUUID(),status:'RESOLVED',resolutionNote:'Đã hướng dẫn liên hệ đúng đầu mối và xác minh thông tin.'}});
  assert.equal(resolved.status,200,resolved.code);
  assert.equal((await request(`/complaints/${c.id}`)).data.complaint.status,'RESOLVED');
  assert.equal((await request(`/bookings/${booking.booking.id}`)).data.booking.status,'PENDING');
  assert.ok((await request('/notifications')).data.items.some(n=>n.navigation.complaintId===c.id));
});

test('customer money projection hides internal references and notifies on real ledger changes',async()=>{
  const booking=await confirm(await held(roomCart('2035-12-20')));
  const result=await entry(booking,{type:'RECEIPT',amountVnd:100000,paymentMethod:'CASH',receiptPurpose:'DEPOSIT',note:'PRIVATE_OWNER_NOTE',externalReference:'PRIVATE_EXTERNAL_REFERENCE'});
  assert.equal(result.status,201,result.code);assert.equal(result.data.entry.note,'PRIVATE_OWNER_NOTE');
  const own=await request(`/bookings/${booking.booking.id}`);assert.equal(JSON.stringify(own.data).includes('PRIVATE_OWNER_NOTE'),false);assert.equal(JSON.stringify(own.data).includes('PRIVATE_EXTERNAL_REFERENCE'),false);
  assert.equal(own.data.booking.summary.receivedVnd,100000);
  assert.ok((await request('/notifications')).data.items.some(n=>n.type==='BOOKING_MONEY_UPDATED'&&n.navigation.bookingId===booking.booking.id));
});

async function privateRequest(){const r=await request('/schedule-requests',{method:'POST',body:{householdId:a.householdId,kind:'PRIVATE_SCHEDULE',message:'Đề nghị lịch phục vụ riêng cho nhóm',contact:{name:'Khách lịch riêng',phone:'0901234567'},idempotencyKey:randomUUID()}});assert.equal(r.status,201,r.code);return r.data.request;}
async function proposal(r,items,sourceItemIds){
  const base={expectedRequestToken:r.token,items,terms:'Phục vụ theo nội dung và lịch đã chọn, khoản thu/hoàn ghi nhận riêng.',...(sourceItemIds?{sourceItemIds}:{})};
  const q=await request(`/households/me/schedule-requests/${r.id}/proposals/quote`,{session:a.owner,method:'POST',body:base});assert.equal(q.status,200,q.code);
  const body={...base,expectedQuoteToken:q.data.quote.token,idempotencyKey:randomUUID()};
  const sent=await request(`/households/me/schedule-requests/${r.id}/proposals`,{session:a.owner,method:'POST',body});assert.equal(sent.status,201,sent.code);return {...sent.data.proposal,sentBody:body};
}
const decide=(p,decision='accept',session=customer,body={expectedToken:p.token,idempotencyKey:randomUUID()})=>request(`/booking-proposals/${p.id}/${decision}`,{session,method:'POST',body});

test('private confirmed-ready slots are held by a proposal and accepted once into a confirmed booking',async()=>{
  const s=await slot({visibility:'PRIVATE',salesStatus:'CLOSED'}),r=await privateRequest();
  const p=await proposal(r,serviceCart(s).items);assert.equal(p.status,'SENT');
  const listing=await request('/schedule-requests');
  assert.equal(listing.data.items.find(item=>item.id===r.id).proposalExpiresAt,p.expiresAt);
  assert.equal((await request(`/bookings/quote`,{method:'POST',body:serviceCart(s)})).code,'AVAILABILITY_CONFLICT');
  assert.equal((await decide(p,'accept',other)).status,403);
  const body={expectedToken:p.token,idempotencyKey:randomUUID()},accepted=await decide(p,'accept',customer,body);assert.equal(accepted.status,200,accepted.code);
  const repeat=await decide(p,'accept',customer,body);assert.equal(repeat.data.bookingId,accepted.data.bookingId);
  const booked=await request(`/bookings/${accepted.data.bookingId}`);assert.equal(booked.data.booking.status,'CONFIRMED');assert.equal(booked.data.booking.source,'CUSTOM_PROPOSAL');assert.equal(booked.data.booking.summary.receivedVnd,0);
  assert.equal((await request(`/schedule-requests/${r.id}`)).data.request.status,'ACCEPTED');
});

async function capacitySlots(day, privateStart, privateEnd) {
  const capacity = {personCapacity:2,offers:[{offerId:a.offers[0].id}]};
  const publicSlot = await slot({...capacity,startsAt:`${day}T04:00:00Z`,endsAt:`${day}T06:00:00Z`});
  const privateSlot = await slot({...capacity,visibility:'PRIVATE',salesStatus:'CLOSED',
    startsAt:`${day}T${privateStart}:00Z`,endsAt:`${day}T${privateEnd}:00Z`});
  return {publicSlot,privateSlot};
}

const quotePublicCapacity = (slot,participants) => request('/bookings/quote',{
  session:other,method:'POST',body:serviceCart(slot,{participants}),
});

test('shared capacity: overlapping PRIVATE proposal consumes PUBLIC capacity for the same service and venue',async()=>{
  const {publicSlot,privateSlot}=await capacitySlots('2036-08-11','04:30','05:30');
  const sent=await proposal(await privateRequest(),serviceCart(privateSlot,{participants:1}).items);
  const listing=await request(`/public/services/${a.serviceId}/slots`,{
    session:null,query:{from:'2036-08-11T00:00:00Z',to:'2036-08-12T00:00:00Z',participants:2},
  });
  assert.equal(listing.status,200,listing.code);
  assert.deepEqual(listing.data.items.map(({id,remainingCapacity,available})=>({id,remainingCapacity,available})),
    [{id:publicSlot.id,remainingCapacity:1,available:false}]);
  assert.equal((await quotePublicCapacity(publicSlot,1)).status,200);
  const quote=await quotePublicCapacity(publicSlot,2);
  assert.equal(quote.code,'AVAILABILITY_CONFLICT','Two public places must not remain after a private hold consumes one place');
  assert.equal((await decide(sent,'reject')).status,200);
  assert.equal((await quotePublicCapacity(publicSlot,2)).status,200);
});

test('shared capacity: a nonoverlapping PRIVATE proposal leaves PUBLIC capacity intact',async()=>{
  const {publicSlot,privateSlot}=await capacitySlots('2036-08-12','07:00','08:00');
  const sent=await proposal(await privateRequest(),serviceCart(privateSlot,{participants:2}).items);
  assert.equal((await quotePublicCapacity(publicSlot,2)).status,200);
  assert.equal((await decide(sent,'reject')).status,200);
});

test('shared capacity: a full PUBLIC slot blocks an overlapping PRIVATE proposal',async()=>{
  const {publicSlot,privateSlot}=await capacitySlots('2036-08-13','04:30','05:30');
  await confirm(await held(serviceCart(publicSlot,{participants:2}),{session:other}));
  const inquiry=await privateRequest();
  const quote=await request(`/households/me/schedule-requests/${inquiry.id}/proposals/quote`,{
    session:a.owner,method:'POST',body:{expectedRequestToken:inquiry.token,
      items:serviceCart(privateSlot,{participants:1}).items,terms:'Phục vụ riêng theo giờ đã chọn.'},
  });
  assert.equal(quote.code,'AVAILABILITY_CONFLICT','A private proposal must not bypass a full shared capacity');
  const create=await request('/households/me/calendar/slots',{
    session:a.owner,method:'POST',body:{serviceId:a.serviceId,personCapacity:3,
      startsAt:'2036-08-13T04:45:00Z',endsAt:'2036-08-13T05:15:00Z',
      visibility:'PRIVATE',salesStatus:'CLOSED',readinessStatus:'CONFIRMED',
      offers:[{offerId:a.offers[0].id}]},
  });
  assert.equal(create.code,'AVAILABILITY_CONFLICT');
});

test('shared capacity: disjoint private holds use their peak rather than their sum',async()=>{
  const {publicSlot,privateSlot}=await capacitySlots('2036-08-16','04:00','05:00');
  const later=await slot({
    visibility:'PRIVATE',salesStatus:'CLOSED',personCapacity:5,
    startsAt:'2036-08-16T05:00:00Z',endsAt:'2036-08-16T06:00:00Z',
    offers:[{offerId:a.offers[0].id}],
  });
  await proposal(await privateRequest(),serviceCart(privateSlot,{participants:1}).items);
  await proposal(await privateRequest(),serviceCart(later,{participants:1}).items);
  assert.equal((await quotePublicCapacity(publicSlot,1)).status,200);
  assert.equal((await quotePublicCapacity(publicSlot,2)).code,'AVAILABILITY_CONFLICT');
});

test('shared capacity: online, direct and private proposal race for the same two places',async()=>{
  const {publicSlot,privateSlot}=await capacitySlots('2036-08-15','04:30','05:30');
  const cart=serviceCart(publicSlot,{participants:1});
  const inquiry=await privateRequest();
  const proposalPath=`/households/me/schedule-requests/${inquiry.id}/proposals`;
  const proposalBody={expectedRequestToken:inquiry.token,items:serviceCart(privateSlot,{participants:1}).items,
    terms:'Phục vụ riêng theo giờ đã chọn.'};
  const offlinePath='/households/me/bookings/offline';
  const [online,direct,privateQuote]=await Promise.all([
    quotePublicCapacity(publicSlot,1),
    request(`${offlinePath}/quote`,{session:a.owner,method:'POST',body:{items:cart.items}}),
    request(`${proposalPath}/quote`,{session:a.owner,method:'POST',body:proposalBody}),
  ]);
  for(const result of [online,direct,privateQuote])assert.equal(result.status,200,result.code);
  const contact={name:'Khách kiểm thử',phone:'0901234567'};
  const send=(path,session,body,quote)=>request(path,{session,method:'POST',body:{
    ...body,expectedQuoteToken:quote.data.quote.token,idempotencyKey:randomUUID(),
  }});
  const results=await Promise.all([
    send('/bookings',other,{...cart,contact},online),
    send(offlinePath,a.owner,{items:cart.items,contact,channel:'PHONE',agreementNote:'Khách đã đồng ý.'},direct),
    send(proposalPath,a.owner,proposalBody,privateQuote),
  ]);
  assert.deepEqual(results.map(result=>result.status).sort(),[201,201,409]);
  assert.equal(results.find(result=>result.status===409).code,'AVAILABILITY_CONFLICT');
  assert.equal((await quotePublicCapacity(publicSlot,1)).code,'AVAILABILITY_CONFLICT');
});

test('replacing a proposal preserves the first deadline; stale versions cannot accept and rejection releases holds',async()=>{
  const r=await privateRequest(),p=await proposal(r,roomCart('2035-12-23').items);
  const nextRequest=(await request(`/schedule-requests/${r.id}`)).data.request;
  const next=await proposal(nextRequest,roomCart('2035-12-24').items);
  assert.equal(next.expiresAt,p.expiresAt);assert.equal(next.version,2);
  assert.equal((await decide(p)).status,409);
  const rejected=await decide(next,'reject');assert.equal(rejected.status,200,rejected.code);assert.equal(rejected.data.proposal.status,'REJECTED');
  assert.equal((await request('/bookings/quote',{method:'POST',body:roomCart('2035-12-24')})).status,200);
});

test('rescheduling preserves old commitment, unchanged service quota and atomically replaces the reservation',async()=>{
  const s=await slot(),cart={householdId:a.householdId,items:[...roomCart('2035-12-26').items,...serviceCart(s).items]},old=await confirm(await held(cart));
  const created=await request(`/bookings/${old.booking.id}/change-requests`,{method:'POST',body:{expectedToken:old.booking.token,message:'Đề nghị chuyển đêm phòng sang ngày kế tiếp, giữ trải nghiệm.',idempotencyKey:randomUUID()}});
  assert.equal(created.status,201,created.code);const r=created.data.request;
  const items=[...roomCart('2035-12-27').items,...serviceCart(s).items],source=old.items.map(i=>i.id);
  const p=await proposal(r,items,source);
  assert.equal((await request(`/bookings/${old.booking.id}`)).data.items[0].checkInDate,'2035-12-26');
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:roomCart('2035-12-26')})).code,'AVAILABILITY_CONFLICT');
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:roomCart('2035-12-27')})).code,'AVAILABILITY_CONFLICT');
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:serviceCart(s,{participants:8})})).status,200);
  const invalid=await request(`/households/me/schedule-requests/${r.id}/proposals/quote`,{session:a.owner,method:'POST',body:{expectedRequestToken:(await request(`/schedule-requests/${r.id}`)).data.request.token,items:[{...items[0],participants:3},items[1]],sourceItemIds:source,terms:'Không được đổi lượng qua luồng đổi lịch'}});
  assert.equal(invalid.status,400,invalid.code);
  const accepted=await decide(p);assert.equal(accepted.status,200,accepted.code);assert.equal(accepted.data.bookingId,old.booking.id);
  assert.equal((await request(`/bookings/${old.booking.id}`)).data.items[0].checkInDate,'2035-12-27');
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:roomCart('2035-12-26')})).status,200);
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:serviceCart(s,{participants:8})})).status,200);
});

test('cancellation closes a sent reschedule and prevents later acceptance without releasing the original booking',async()=>{
  const old=await confirm(await held(roomCart('2035-12-29')));
  const r=(await request(`/bookings/${old.booking.id}/change-requests`,{method:'POST',body:{expectedToken:old.booking.token,message:'Muốn đổi ngày phòng',idempotencyKey:randomUUID()}})).data.request;
  const p=await proposal(r,roomCart('2035-12-30').items,old.items.map(i=>i.id));
  const current=(await request(`/bookings/${old.booking.id}`)).data;
  const cancellation=await request(`/bookings/${old.booking.id}/cancellation-requests`,{method:'POST',body:{expectedToken:current.booking.token,idempotencyKey:randomUUID(),reason:'Khách không thể tiếp tục kế hoạch'}});
  assert.equal(cancellation.status,201,cancellation.code);
  assert.equal((await decide(p)).status,409);
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:roomCart('2035-12-29')})).code,'AVAILABILITY_CONFLICT');
  assert.equal((await request('/bookings/quote',{session:other,method:'POST',body:roomCart('2035-12-30')})).status,200);
});

test('expired proposal cannot accept and reading proposals releases expired holds',async()=>{
  const r=await privateRequest(),p=await proposal(r,roomCart('2036-01-02').items);
  await pool.execute('UPDATE booking_proposals SET sent_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 HOUR),expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 HOUR) WHERE id=?',[p.id]);
  await pool.execute('UPDATE reservation_sets SET hold_started_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 HOUR),expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 HOUR) WHERE proposal_id=?',[p.id]);
  assert.equal((await decide(p)).code,'HOLD_EXPIRED');
  const result=await request(`/schedule-requests/${r.id}/proposals`);assert.equal(result.status,200,result.code);assert.equal(result.data.items[0].status,'EXPIRED');
  const [[set]]=await pool.execute('SELECT status FROM reservation_sets WHERE proposal_id=?',[p.id]);assert.equal(set.status,'RELEASED');
});

test('expiry sweep releases only the proposal and lets the customer request another change',async()=>{
  const old=await confirm(await held(roomCart('2036-01-10')));
  const r=(await request(`/bookings/${old.booking.id}/change-requests`,{method:'POST',body:{expectedToken:old.booking.token,message:'Đổi ngày nhận phòng',idempotencyKey:randomUUID()}})).data.request;
  const p=await proposal(r,roomCart('2036-01-11').items,old.items.map(i=>i.id));
  await pool.execute('UPDATE booking_proposals SET sent_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 HOUR),expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 HOUR) WHERE id=?',[p.id]);
  await pool.execute('UPDATE reservation_sets SET hold_started_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 HOUR),expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 HOUR) WHERE proposal_id=?',[p.id]);
  assert.equal((await customerRequests.expireHolds()).expired,1);
  assert.equal((await customerRequests.expireHolds()).expired,0);
  const current=(await request(`/bookings/${old.booking.id}`)).data;
  assert.equal(current.items[0].checkInDate,'2036-01-10');assert.ok(current.allowedActions.includes('requestChange'));
  assert.equal((await request(`/schedule-requests/${r.id}`)).data.request.status,'EXPIRED');
  assert.ok((await request('/notifications')).data.items.some(n=>n.navigation.requestId===r.id&&n.title==='Phương án đã hết hạn'));
  const again=await request(`/bookings/${old.booking.id}/change-requests`,{method:'POST',body:{expectedToken:current.booking.token,message:'Xin đổi sang ngày mới',idempotencyKey:randomUUID()}});
  assert.equal(again.status,201,again.code);
  const invalid=await request(`/households/me/schedule-requests/${again.data.request.id}/proposals/quote`,{session:a.owner,method:'POST',body:{expectedRequestToken:again.data.request.token,items:roomCart('2036-01-10').items,sourceItemIds:old.items.map(i=>i.id),terms:'Không đổi ngày giờ'}});
  assert.equal(invalid.code,'INVALID_REQUEST');
});

test('operation recovery finds the original result only for its actor and never replays a mutation',async()=>{
  const key=randomUUID(),hold=await held(roomCart('2036-02-01'),{key});
  const found=await request(`/me/operations/${key}`,{query:{operation:'HOLD'}});
  assert.deepEqual(found.data,{status:'RECORDED',navigation:{screen:'booking',id:hold.booking.id}});
  assert.equal((await request(`/me/operations/${key}`,{session:other,query:{operation:'HOLD'}})).data.status,'UNKNOWN');
  assert.equal((await request(`/me/operations/${randomUUID()}`,{query:{operation:'HOLD'}})).data.status,'UNKNOWN');
  assert.equal((await request(`/me/operations/${key}`,{session:admin,query:{operation:'HOLD'}})).status,403);
  const r=await privateRequest(),p=await proposal(r,roomCart('2036-02-04').items),decisionKey=randomUUID();
  const accepted=await decide(p,'accept',customer,{expectedToken:p.token,idempotencyKey:decisionKey});assert.equal(accepted.status,200,accepted.code);
  const recovered=await request(`/me/operations/${decisionKey}`,{query:{operation:'ACCEPT',targetId:p.id}});
  assert.equal(recovered.data.navigation.id,accepted.data.bookingId);
  assert.equal((await request(`/me/operations/${decisionKey}`,{query:{operation:'ACCEPT'}})).code,'INVALID_REQUEST');
  const [[count]]=await pool.execute('SELECT COUNT(*) total FROM bookings WHERE accepted_proposal_id=?',[p.id]);assert.equal(Number(count.total),1);
});

test('host can decline a date change and the confirmed booking retains its arrival snapshot after the place is hidden',async()=>{
  const old=await confirm(await held(roomCart('2036-02-10')));
  assert.equal(old.items[0].snapshot.arrival.contactPhone,'0901234567');
  assert.equal(old.items[0].snapshot.arrival.title,'Nhà vườn booking');
  const r=(await request(`/bookings/${old.booking.id}/change-requests`,{method:'POST',body:{expectedToken:old.booking.token,message:'Đề nghị đổi ngày đã chốt',idempotencyKey:randomUUID()}})).data.request;
  const reply=await request(`/households/me/schedule-requests/${r.id}/reply`,{session:a.owner,method:'POST',body:{expectedToken:r.token,idempotencyKey:randomUUID(),decision:'DECLINED',reply:'Hộ chưa có lịch thay thế phù hợp; lịch cũ vẫn được phục vụ.'}});
  assert.equal(reply.status,200,reply.code);assert.equal(reply.data.request.status,'DECLINED');
  await pool.execute("UPDATE places SET visibility='HIDDEN' WHERE id=?",[a.placeId]);
  try{
    const current=(await request(`/bookings/${old.booking.id}`)).data;
    assert.equal(current.booking.status,'CONFIRMED');assert.deepEqual(current.items[0].snapshot.arrival,old.items[0].snapshot.arrival);
    assert.ok(current.allowedActions.includes('requestChange'));
  }finally{await pool.execute("UPDATE places SET visibility='VISIBLE' WHERE id=?",[a.placeId]);}
});


test('inline private proposal holds one place and rejection restores it',async()=>{
  const pub=await slot({startsAt:'2036-10-01T04:00:00Z',endsAt:'2036-10-01T06:00:00Z',personCapacity:2});
  const draft={kind:'SERVICE',serviceId:a.serviceId,offerId:a.offers[0].id,participants:1,
    startsAt:'2036-10-01T04:30:00Z',endsAt:'2036-10-01T05:30:00Z'};
  const sent=await proposal(await privateRequest(),[draft]);
  const id=sent.items[0].slotId;
  const agenda=await request('/households/me/workspace/agenda',{session:a.owner,query:{from:'2036-10-01T00:00:00Z',to:'2036-10-02T00:00:00Z'}});
  assert.equal(agenda.status,200,agenda.code);
  const sessions=agenda.data.events.filter(e=>e.kind==='SLOT');
  assert.equal(sessions.find(e=>e.id===id).visibility,'PRIVATE');
  assert.equal(sessions.find(e=>e.id===pub.id).remaining,1);
  assert.equal(sessions.find(e=>e.id===pub.id).capacity,2);
  assert.ok(id);
  assert.equal((await quotePublicCapacity({id},1)).code,'AVAILABILITY_CONFLICT');
  assert.equal((await quotePublicCapacity(pub,2)).code,'AVAILABILITY_CONFLICT');
  assert.equal((await quotePublicCapacity(pub,1)).status,200);
  assert.equal((await decide(sent,'reject')).status,200);
  assert.equal((await quotePublicCapacity(pub,2)).status,200);
});
