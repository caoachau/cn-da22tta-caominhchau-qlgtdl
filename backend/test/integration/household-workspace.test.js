import assert from 'node:assert/strict';
import {before,after,test} from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import mysql from 'mysql2/promise';
import {createTestDatabase} from '../support/mysql.js';
import {testDatabaseOptions} from '../support/config.js';
import {createApp} from '../../src/app.js';
import {databaseAccess} from '../../src/database.js';
import {authOptions} from '../../src/config/auth.js';
import {createAuthRepository} from '../../src/auth/repository.js';
import {createAuthService} from '../../src/auth/service.js';
import {hashPassword} from '../../src/auth/passwords.js';
import {createHouseholdService} from '../../src/households/service.js';
import {createHouseholdRepository} from '../../src/households/repository.js';
import {createImageStorage} from '../../src/content/storage.js';
import {createLogger} from '../../src/shared/logger.js';
import {createChangeFeed} from '../../src/shared/realtime.js';

let database,pool,server,media,url,authService,households,admin,host,otherHost,customer,outsider,hostId,storage,feed;
let sequence=0;
const password='Long isolated household-workspace fixture password';
const workspace='/households/me/workspace';
const nonce=()=>randomBytes(16).toString('hex');
const window={from:'2035-01-01T00:00:00+07:00',to:'2035-01-03T00:00:00+07:00'};
const image=Buffer.from('UklGRjoAAABXRUJQVlA4IC4AAADQAQCdASoEAAQAAUAmJaACdLoB+AADsAD+82mX/mwIGaH0wf+mkeNI8aR8poAA','base64');

async function request(route,{session,method='GET',body,query,bytes}={}) {
  const target=new URL(url+'/api/v1'+route);
  for(const [key,value] of Object.entries(query??{})) target.searchParams.set(key,value);
  const response=await fetch(target,{method,headers:{
    ...(session?{Authorization:'Bearer '+session.accessToken}:{}),
    ...(body?{'Content-Type':'application/json'}:{}),
    ...(bytes?{'Content-Type':'application/octet-stream'}:{}),
  },body:bytes??(body?JSON.stringify(body):undefined)});
  if(response.headers.get('content-type')?.startsWith('image/webp')) {
    return {status:response.status,bytes:Buffer.from(await response.arrayBuffer()),cache:response.headers.get('cache-control')};
  }
  const payload=await response.json();
  return {status:response.status,data:payload.data,code:payload.error?.code};
}

before(async ()=>{
  database=await createTestDatabase(process.env,{schema:'survey'});
  pool=mysql.createPool({...testDatabaseOptions(),database:database.name});
  feed=createChangeFeed({waitMs:150});
  const access=databaseAccess(pool,feed.publish),repository=createAuthRepository(access);
  authService=createAuthService({repository,options:authOptions({JWT_SECRET:randomBytes(48).toString('base64url')})});
  households=createHouseholdService({repository:createHouseholdRepository(access)});
  media=await fs.mkdtemp(path.join(os.tmpdir(),'ctp-workspace-test-'));
  storage=createImageStorage({NODE_ENV:'test',MEDIA_STORAGE_DIR:media});
  const passwordHash=await hashPassword(password);
  async function account(role='CUSTOMER') {
    const user=await repository.transaction(tx=>tx.createUser({
      email:'test-household-'+(++sequence)+'@example.invalid',displayName:'Người dùng '+sequence,role,passwordHash,
    }));
    return authService.login({email:user.email,password});
  }
  admin=await account('ADMIN');
  async function owner() {
    const session=await account(),actor=await authService.authenticate(session.accessToken);
    const h=await households.open(actor,{title:'Nhà vườn '+sequence,body:'Gia đình cung cấp du lịch cộng đồng và chỗ nghỉ cho khách.',
      details:{address:'Ấp Bình Hòa',locality:'Vĩnh Long',contactPhone:'0901234567'}},randomUUID());
    await households.submit(actor,{revisionId:h.profile.revisionId,version:h.profile.version},randomUUID());
    await households.review(await authService.authenticate(admin.accessToken),h.profile.revisionId,{decision:'APPROVED',version:h.profile.version},randomUUID());
    return [session,h.household.id];
  }
  [host,hostId]=await owner();
  [otherHost]=await owner();
  customer=await account();
  outsider=await account();
  const app=createApp({authService,workspace:{database:access,storage},changeFeed:feed,logger:createLogger({env:{LOG_LEVEL:'silent'}})});
  await new Promise((resolve,reject)=>{
    server=app.listen(0,'127.0.0.1',resolve);
    server.once('error',reject);
  });
  url='http://127.0.0.1:'+server.address().port;
});

after(async ()=>{
  feed?.close();
  if(server) await new Promise(resolve=>server.close(resolve));
  await pool?.end();
  await database?.dispose();
  if(media) await fs.rm(media,{force:true,recursive:true});
});

test('private chat supports bidirectional messages, search, images, replay and read markers',async()=>{
  const threadResponse=await request('/chat/threads',{session:customer,method:'POST',body:{kind:'HOUSEHOLD',id:hostId}});
  assert.equal(threadResponse.status,200,threadResponse.code);
  const id=threadResponse.data.thread.id,thread='/chat/threads/'+id, key=nonce();
  assert.equal((await request(thread,{session:outsider})).status,404);
  assert.equal((await request(thread,{session:otherHost})).status,404);
  assert.equal((await request(thread,{session:admin})).status,403);
  assert.equal((await request(thread,{session:host})).data.thread.perspective,'HOUSEHOLD');
  const body={text:'Xin hỏi giờ đón khách',key};
  const first=await request(thread+'/messages',{session:customer,method:'POST',body});
  assert.equal(first.status,201,first.code);
  assert.equal((await request(thread+'/messages',{session:customer,method:'POST',body})).data.replayed,true);
  assert.equal((await request(thread+'/messages',{session:customer,method:'POST',body:{...body,text:'Khác'}})).status,409);
  assert.equal((await request('/chat/unread-count',{session:host})).data.unreadCount,1);
  const inbox=await request('/chat/threads',{session:host,query:{q:'giờ đón'}});
  assert.equal(inbox.data.total,1);
  assert.equal(inbox.data.items[0].lastMessage.text,body.text);
  assert.equal(inbox.data.items[0].unreadCount,1);
  const reply=await request(thread+'/messages',{session:host,method:'POST',body:{text:'Nhà vườn mở lúc 8 giờ',key:nonce()}});
  assert.equal(reply.status,201,reply.code);
  const imageKey=nonce();
  const photo=await request(thread+'/images',{session:host,method:'POST',query:{key:imageKey},bytes:image});
  assert.equal(photo.status,201,photo.code);
  assert.equal(photo.data.message.hasImage,true);
  const replay=await request(thread+'/images',{session:host,method:'POST',query:{key:imageKey},bytes:image});
  assert.equal(replay.data.replayed,true);
  const photoPath=thread+'/images/'+photo.data.message.id;
  assert.equal((await request(photoPath,{session:otherHost})).status,404);
  const fetched=await request(photoPath,{session:customer});
  assert.equal(fetched.status,200);
  assert.equal(fetched.cache,'private, no-store');
  assert.ok(fetched.bytes.length>0);
  assert.equal((await request('/chat/unread-count',{session:customer})).data.unreadCount,2);
  const read=await request(thread+'/read',{session:customer,method:'POST',body:{through:reply.data.message.id}});
  assert.equal(read.status,200,read.code);
  assert.equal((await request('/chat/unread-count',{session:customer})).data.unreadCount,1);
  const listed=await request(thread,{session:customer});
  assert.deepEqual(listed.data.messages.map(row=>row.id),[first.data.message.id,reply.data.message.id,photo.data.message.id]);
  assert.equal((await request(thread+'/read',{session:outsider,method:'POST',body:{through:photo.data.message.id}})).status,404);
});

test('household report distinguishes expense and revenue and never exposes another household',async()=>{
  const before=await request(workspace+'/report',{session:host,query:window});
  assert.equal(before.status,200,before.code);
  const data={key:nonce(),description:'Mua nguyên liệu',amountVnd:150000,occurredOn:'2035-01-02'};
  const added=await request(workspace+'/expenses',{session:host,method:'POST',body:data});
  assert.equal(added.status,201,added.code);
  assert.equal((await request(workspace+'/expenses',{session:host,method:'POST',body:data})).data.expense.id,added.data.expense.id);
  const report=await request(workspace+'/report',{session:host,query:window});
  assert.equal(report.data.expensesVnd,150000);
  assert.equal(report.data.netCashVnd,-150000);
  assert.equal(report.data.bookingValueVnd,0);
  assert.equal(report.data.receivedVnd,0);
  assert.equal((await request(workspace+'/report',{session:otherHost,query:window})).data.expensesVnd,0);
  const expense=workspace+'/expenses/'+added.data.expense.id+'/void';
  assert.equal((await request(expense,{session:otherHost,method:'POST'})).status,404);
  assert.equal((await request(expense,{session:host,method:'POST'})).status,200);
  assert.equal((await request(workspace+'/report',{session:host,query:window})).data.expensesVnd,0);
  assert.equal((await request(workspace+'/report',{session:customer,query:window})).status,403);
  const list=await request(workspace+'/expenses',{session:host,query:{from:'2035-01-01',to:'2035-01-02'}});
  assert.ok(list.data.items[0].voidedAt);
});

test('agenda checks ownership and uses real blocking and resource allocation totals',async()=>{
  const [r]=await pool.execute("INSERT INTO resources (household_id,code,name,resource_type,total_quantity) VALUES (?,'BOAT','Xuồng','POOL',2)",[hostId]);
  await pool.execute("INSERT INTO availability_blocks (household_id,resource_id,starts_at,ends_at,quantity,reason,created_by) VALUES (? ,?,'2035-01-02 02:00:00','2035-01-02 05:00:00',2,'Bảo dưỡng',?)",[hostId,r.insertId,host.user.id]);
  const agenda=await request(workspace+'/agenda',{session:host,query:{...window,resourceId:String(r.insertId)}});
  assert.equal(agenda.status,200,agenda.code);
  assert.equal(agenda.data.events[0].kind,'BLOCK');
  assert.equal(agenda.data.events[0].title,'Xuồng');
  assert.deepEqual(agenda.data.resourceUsage,[{id:String(r.insertId),name:'Xuồng',used:2,total:2}]);
  assert.equal(agenda.data.warnings.length,1);
  const denied=await request(workspace+'/agenda',{session:otherHost,query:{...window,resourceId:String(r.insertId)}});
  assert.equal(denied.data.events.length,0);
  assert.equal(denied.data.resourceUsage.length,0);
});

test('content requires admin approval of the exact submitted revision',async()=>{
  const root='/households/me/articles';
  const draft=await request(root,{session:host,method:'POST',body:{kind:'CULTURE',title:'Bữa cơm quê',body:'Câu chuyện về lễ hội và sinh hoạt của người dân địa phương.'}});
  assert.equal(draft.status,201,draft.code);
  const article=draft.data.article;
  assert.equal((await request(root+'/'+article.id,{session:otherHost})).status,404);
  const publicPath='/public/households/'+hostId+'/articles';
  assert.equal((await request(publicPath)).data.total,0);
  assert.equal((await request('/public/articles/'+article.id)).status,404);
  const submitted=await request(root+'/'+article.id+'/submit',{session:host,method:'POST',body:{expectedToken:article.token}});
  assert.equal(submitted.status,200,submitted.code);
  const locked=await request(root+'/'+article.id,{session:host,method:'PATCH',body:{
    kind:article.kind,title:article.title,body:article.body,expectedToken:submitted.data.article.token,
  }});
  assert.equal(locked.status,409);
  assert.equal(locked.code,'INVALID_STATE');
  const review='/admin/article-submissions/'+article.revisionId+'/review';
  assert.equal((await request(review,{session:host,method:'POST',body:{decision:'APPROVED'}})).status,403);
  const approved=await request(review,{session:admin,method:'POST',body:{decision:'APPROVED'}});
  assert.equal(approved.status,200,approved.code);
  assert.equal((await request(review,{session:admin,method:'POST',body:{decision:'REJECTED',note:'Cần bổ sung'}})).status,409);
  assert.equal((await request(publicPath)).data.items[0].title,'Bữa cơm quê');
  assert.equal((await request('/public/articles',{query:{q:'bua com que'}})).data.total,1);
  assert.equal((await request('/public/articles/'+article.id)).data.article.householdId,hostId);
});

test('homepage banners require admin, obey publication windows and reject stale changes',async()=>{
  const path='/admin/home-banners', published='/public/home-banners';
  const body={
    title:'Khám phá miền vườn',body:'Tìm hoạt động cùng hộ dân.',
    imageUrl:'https://example.invalid/nep.webp',target:'services',order:1,
    active:false,startsAt:null,endsAt:null,
  };
  assert.equal((await request(path,{session:customer,method:'POST',body})).status,403);
  assert.equal((await request(path,{session:customer})).status,403);
  assert.equal((await request(path,{session:admin,method:'POST',body:{...body,imageUrl:'javascript:alert(1)'}})).status,422);
  const draft=await request(path,{session:admin,method:'POST',body});
  assert.equal(draft.status,201,draft.code);
  const banner=draft.data.banner;
  assert.deepEqual((await request(published)).data.items,[]);
  const future=new Date(Date.now()+3600000).toISOString();
  const update=(version, overrides)=>request(path+'/'+banner.id,{
    session:admin,method:'PUT',body:{...body,active:true,expectedVersion:version,...overrides},
  });
  assert.equal((await update(banner.version,{startsAt:future})).status,200);
  assert.equal((await request(published)).data.items.length,0);
  assert.equal((await update(banner.version,{})).status,409);
  assert.equal((await update(banner.version+1,{})).status,200);
  const result=await request(published);
  assert.deepEqual(result.data.items,[{
    id:banner.id,title:body.title,body:body.body,imageUrl:body.imageUrl,target:body.target,
  }]);
  assert.equal((await request(path,{session:admin})).data.total,1);
});

test('preferences persist per user and password changes revoke other sessions',async()=>{
  const prefs=workspace+'/preferences';
  assert.deepEqual((await request(prefs,{session:host})).data,{chatBadge:true,notificationBadge:true});
  const update=await request(prefs,{session:host,method:'PUT',body:{chatBadge:false,notificationBadge:true}});
  assert.deepEqual(update.data,{chatBadge:false,notificationBadge:true});
  assert.equal((await request(prefs,{session:otherHost})).data.chatBadge,true);
  const before=await authService.login({email:host.user.email,password});
  const newPassword='Changed isolated household password';
  const changed=await request('/auth/me/password',{session:host,method:'POST',body:{currentPassword:password,newPassword}});
  assert.equal(changed.status,200,changed.code);
  assert.equal((await request('/auth/me',{session:before})).status,401);
  assert.equal((await request('/auth/me',{session:host})).status,200);
  assert.equal((await request('/auth/login',{method:'POST',body:{email:host.user.email,password}})).status,401);
  assert.equal((await request('/auth/login',{method:'POST',body:{email:host.user.email,password:newPassword}})).status,200);
});
