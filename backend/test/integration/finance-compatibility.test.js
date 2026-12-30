import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createTestDatabase} from '../support/mysql.js';
import {createBookingQueries} from '../../src/bookings/repository.js';
import {createContentQueries} from '../../src/content/repository.js';

test('booking and finance reads work with migration 022 and no product inventory', async t=>{
  const database=await createTestDatabase(process.env,{schema:'survey',through022:true});
  t.after(()=>database.dispose());
  const c=await database.connect();
  try{
    const [[check]]=await c.query(`SELECT COUNT(*) AS total FROM information_schema.tables
      WHERE table_schema=DATABASE() AND table_name='booking_product_items'`);
    assert.equal(Number(check.total),0);
    const tx=createBookingQueries(c,{productOrders:false});
    const paging={page:1,pageSize:20};
    assert.deepEqual(await tx.listBookings({},paging),{rows:[],total:0});
    assert.deepEqual(await tx.listBookings({},{...paging,orderKind:'PRODUCT'}),{rows:[],total:0});
    const from=new Date('2026-01-01'),until=new Date('2026-02-01');
    const report=await tx.financeReportFacts({source:'PLATFORM_VERIFIED'},{from,until,at:until});
    assert.deepEqual(report.bookingKinds,[]);
    assert.deepEqual(await tx.settlementQueue('18446744073709551615','PLATFORM_VERIFIED'),[]);
    assert.equal(await createContentQueries(c,{productOrders:false}).productStock('1'),null);
  }finally{await database.closeConnection(c);}
});
