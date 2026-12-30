import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transformWithOxc} from 'vite';

test('Admin finance screens can be transformed by the same JSX compiler as the application',async()=>{
  for(const file of ['App','FinanceConsole','FinancePages','FinanceDashboard','BookingFulfillment','Bookings','OutboundFinance']){
    const name=file+'.jsx';
    const source=await readFile(new URL('../src/'+name,import.meta.url),'utf8');
    const transformed=await transformWithOxc(source,name);
    assert.ok(transformed.code,name);
  }
});
