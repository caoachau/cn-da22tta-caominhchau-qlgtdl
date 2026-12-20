import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allocateService, feeFor } from '../src/finance/settlement.js';

test('settlement fees use only eligible service and round once to integer VND',()=>{
  const examples=[[2000000,0,60000,1940000],[2400000,300000,63000,2037000],[2000000,500000,45000,1455000]];
  for(const [contractVnd,refundVnd,feeVnd,payoutVnd] of examples){
    const serviceVnd=contractVnd-refundVnd;
    assert.equal(feeFor(serviceVnd,300),feeVnd);
    assert.equal(serviceVnd-feeVnd,payoutVnd);
  }
  assert.equal(feeFor(0,300),0);
  assert.equal(feeFor(50,300),2);
});

test('reallocation preserves the exact eligible total and excludes items not served',()=>{
  const result=allocateService([{itemId:'1',awardedVnd:300001},{itemId:'2',awardedVnd:600001},{itemId:'3',awardedVnd:0}],700000);
  assert.deepEqual(result.map(item=>item.serviceVnd),[233333,466667,0]);
  assert.equal(result.reduce((sum,item)=>sum+item.serviceVnd,0),700000);
});
