import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { createLogger } from '../src/shared/logger.js';
import { createChangeFeed, publishMutation, userAudience } from '../src/shared/realtime.js';
import { databaseAccess } from '../src/database.js';
import { markChange } from '../src/shared/realtime.js';

test('change cursor wakes only eligible viewers and never exposes private data or recipients', async () => {
  const feed = createChangeFeed({waitMs:100});
  const actors = new Map([
    ['guest.test.token', {id:'1',role:'CUSTOMER',status:'ACTIVE'}],
    ['host.test.token', {id:'2',role:'HOUSEHOLD',status:'ACTIVE'}],
    ['admin.test.token', {id:'3',role:'ADMIN',status:'ACTIVE'}],
  ]);
  const authService = {authenticate: async token => ({user:actors.get(token),sessionId:'1'})};
  const app = createApp({changeFeed:feed,authService,logger:createLogger({env:{LOG_LEVEL:'silent'}})});
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/v1/changes`;
  const read = async (token, cursor) => {
    const response = await fetch(url+(cursor?`?cursor=${cursor}`:''), {headers:token?{Authorization:`Bearer ${token}`}:{}});
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'no-store');
    return (await response.json()).data;
  };
  try {
    const owner = await read('host.test.token');
    const response = read('host.test.token', owner.cursor);
    feed.publish([{audience:userAudience('2'),topics:['profiles','notifications']}]);
    const updated = await response;
    assert.notEqual(updated.cursor,owner.cursor);
    assert.deepEqual(Object.keys(updated.versions).sort(),['notifications','profiles']);
    assert.deepEqual((await read('guest.test.token')).versions,{});
    assert.deepEqual((await read()).versions,{});
    publishMutation(feed,{method:'POST',originalUrl:'/api/v1/households/me/submissions'},actors.get('host.test.token'),{});
    assert.ok((await read('admin.test.token')).versions.profiles);
    assert.deepEqual((await read()).versions,{});
    const before = await read('guest.test.token');
    publishMutation(feed,{method:'POST',originalUrl:'/api/v1/bookings/quote'},actors.get('guest.test.token'),{});
    assert.equal((await read('guest.test.token')).cursor,before.cursor);
    feed.publish([{audience:'public',topics:['availability']}]);
    assert.ok((await read()).versions.availability);
    assert.equal((await fetch(url,{headers:{Authorization:'Bearer wrong.test.token'}})).status,401);
  } finally {
    feed.close();
    await new Promise(resolve=>server.close(resolve));
  }
});

test('transaction-scoped invalidation runs after commit and discards rolled-back changes', async () => {
  const observed=[];
  const connection={
    query:async()=>{},beginTransaction:async()=>{},
    commit:async()=>{observed.push('commit');},rollback:async()=>{observed.push('rollback');},
    release:()=>{},
  };
  const database=databaseAccess({getConnection:async()=>connection},changes=>observed.push(changes));
  await assert.rejects(database.transaction(async c=>{
    markChange(c,userAudience('1'),'bookings');
    throw new Error('rollback fixture');
  }), /rollback fixture/);
  assert.deepEqual(observed,['rollback']);
  await database.transaction(async c=>markChange(c,userAudience('2'),'profiles'));
  assert.deepEqual(observed,['rollback','commit',[{audience:userAudience('2'),topics:['profiles']}]]);
});

test('publishing a service and changing its offer invalidates the public catalogue and availability', () => {
  const actor={id:'2',role:'HOUSEHOLD',status:'ACTIVE'};
  const changes=[];
  const feed={publish:entries=>changes.push(...entries)};
  for(const [method,path] of [
    ['POST','/households/me/services/4/submissions'],
    ['PUT','/households/me/services/4/offers/9'],
    ['PATCH','/households/me/services/4/offers/9/pricing'],
  ]){
    changes.length=0;
    publishMutation(feed,{method,originalUrl:'/api/v1'+path},actor,{});
    assert.deepEqual(changes.find(entry=>entry.audience==='public')?.topics,['catalog','availability']);
  }
});
