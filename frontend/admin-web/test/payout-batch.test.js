import assert from 'node:assert/strict';
import test from 'node:test';
import {mergePayoutResults,payoutTotal,preparePayouts,summarizePayout} from '../src/payout-batch.js';

test('settlement adjustments remain separate from the available amount',()=>{
  const rows=[{id:'1',settlementId:'11',serviceVnd:400000,feeVnd:12000,compensationVnd:2000,offsetVnd:50000,amountVnd:340000}];
  assert.deepEqual(summarizePayout(rows),{service:400000n,fee:12000n,compensation:2000n,offset:50000n,amount:340000n,other:0n});
  assert.deepEqual(preparePayouts([{eligible:rows}])[0].body.expectedLines,[{bookingId:'1',settlementId:'11',amountVnd:340000}]);
});

test('batch isolates recipients, excludes blocked bookings and caps each payout at twenty',()=>{
  const rows=Array.from({length:21},(_,index)=>({id:String(index+1),amountVnd:388000}));
  const batches=preparePayouts([
    {householdId:'1',eligible:rows,recipientVersion:3,blocked:[{id:'25',amountVnd:1}]},
    {householdId:'2',eligible:[],blocked:rows},
    {householdId:'3',eligible:[{id:'23',amountVnd:1}],recipientVersion:4},
  ]);
  assert.deepEqual(batches.map(({householdId,body})=>[householdId,body.bookingIds.length,body.expectedAmountVnd,body.recipientVersion]),
    [['1',20,7760000,3],['1',1,388000,3],['3',1,1,4]]);
  assert.deepEqual(batches.flatMap(item=>item.body.bookingIds),[...rows.map(row=>row.id),'23']);
  assert.equal(new Set(batches.map(item=>item.body.idempotencyKey)).size,3);
});

test('large sums stay exact and respect the maximum amount of an order',()=>{
  const rows=Array.from({length:11},(_,index)=>({id:String(index+1),amountVnd:999999999999999}));
  assert.equal(payoutTotal(rows),10999999999999989n);
  assert.equal(preparePayouts([{eligible:rows}]).length,11);
});

test('retry replaces only the uncertain response',()=>{
  const success={id:'a',text:'done'},retry={id:'b',text:'confirmed'};
  assert.deepEqual(mergePayoutResults([success,{id:'b',text:'unknown'}],[retry]),[success,retry]);
});
