import assert from 'node:assert/strict';
import test from 'node:test';
import {collectFinancePages,profitBar} from '../src/finance-pagination.js';

test('finance CSV collects all filtered pages in the same order',async()=>{
  const all=Array.from({length:126},(_,index)=>({id:String(200-index),source:'DEMO'}));
  const cursors=[];
  const fileRows=await collectFinancePages(async before=>{
    cursors.push(before);
    const start=before?all.findIndex(row=>row.id===before)+1:0;
    const items=all.slice(start,start+50);
    return {items,nextBefore:start+items.length<all.length?items.at(-1).id:null};
  });
  assert.deepEqual(cursors,[undefined,'151','101']);
  assert.deepEqual(fileRows,all);
  await assert.rejects(collectFinancePages(async()=>({items:[],nextBefore:'1'})),/trang đã tải/);
});

test('profit is drawn on either side of a zero baseline',()=>{
  assert.deepEqual(profitBar(-80n,100n),{left:10,width:40,negative:true});
  assert.deepEqual(profitBar(80n,100n),{left:50,width:40,negative:false});
  assert.deepEqual(profitBar(0n,100n),{left:50,width:0,negative:false});
});
