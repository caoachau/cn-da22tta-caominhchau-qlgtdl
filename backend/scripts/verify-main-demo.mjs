import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { databaseOptions } from '../src/config/database.js';
import { testDatabaseOptions, quoteTestSchema } from '../test/support/config.js';
import { createRoomRepository } from '../src/rooms/repository.js';
import { createRoomService } from '../src/rooms/service.js';
import { createServiceRepository } from '../src/services/repository.js';
import { createServiceService } from '../src/services/service.js';
import { createBookingQueries } from '../src/bookings/repository.js';
import { createAvailabilityService } from '../src/bookings/availability-service.js';
import { days, endExclusive } from './nep-refresh-content.mjs';

const root = fileURLToPath(new URL('../../',import.meta.url));
const output = join(root,'.cache','data-refresh-nep27');
const primary = databaseOptions();
assert.equal(primary.host,'127.0.0.1');
assert.equal(primary.port,3307);
assert.equal(primary.database,'community-tourism-db');
const rehearsal = process.argv.includes('--rehearsal');
const receipt = JSON.parse(await readFile(join(output,rehearsal?'rehearsal.json':'applied.json'),'utf8'));
assert.equal(receipt.status,'PASS');
if (rehearsal) quoteTestSchema(receipt.schema);
else assert.equal(receipt.schema,primary.database);
const options = rehearsal
  ? {...testDatabaseOptions({NODE_ENV:'test',DATABASE_URL:process.env.DATABASE_URL}),database:receipt.schema}
  : primary;
const pool = mysql.createPool({...options,connectionLimit:4,queueLimit:20});
const open = work => pool.getConnection().then(async c=>{try{return await work(c);}finally{c.release();}});
const readTransaction = work => open(async c=>{
  await c.beginTransaction();
  try { return await work(c); } finally { await c.rollback(); }
});
const database = { withConnection:open,transaction:readTransaction };
const service = createServiceService({repository:createServiceRepository(database)});
const rooms = createRoomService({repository:createRoomRepository(database)});
const availability = createAvailabilityService();
const dateList = days();
assert.equal(dateList.length,62);
const now = new Date();
const dayOf = value => new Date(+value+7*3600000).toISOString().slice(0,10);
const plus = (day,n) => new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
const until = day => new Date(day+'T00:00:00+07:00');
const report = { mode:rehearsal?'REHEARSAL':'MAIN', schema:receipt.schema, start:dateList[0], end:dateList.at(-1), timeZone:'Asia/Ho_Chi_Minh',
  counters:{services:0,rooms:0,passed:0,failed:0,past:0,quotes:0,crossMonthPassed:0,crossMonthFailed:0},
  failures:[], externalUnchanged:[], modes:{} };

async function all(method) {
  const items = [];
  for (let page=1;page<=100;page++) {
    const result = await method({page,pageSize:100});
    items.push(...result.items);
    if (items.length>=result.total || !result.items.length) break;
  }
  return items;
}

function describe(entity,day,reason,kind='service') {
  return { kind,id:entity.id,code:entity.code,title:entity.title,household:entity.householdName,day,reason };
}
function fail(entity,day,reason,kind) {
  report.counters.failed++;
  report.failures.push(describe(entity,day,reason,kind));
}
function countMode(mode) {report.modes[mode]=(report.modes[mode]??0)+1;}

async function quote(entity,item) {
  for(let attempt=0;attempt<3;attempt++) {
    report.counters.quotes++;
    try {
      return await readTransaction(async connection=>{
        // Exercise the actual checkout capacity locks and roll back after each quote.
        const tx = createBookingQueries(connection,{productOrders:false});
        const household = await tx.household(entity.householdId,true);
        const at = (await tx.databaseNow()).now_at;
        return availability.quote(tx,household,{items:[item]},at);
      });
    } catch(error) {
      const transient = ['ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes(error.code);
      if (!transient||attempt===2) throw error;
      await new Promise(resolve=>setTimeout(resolve,75*(attempt+1)));
    }
  }
}
const reasonOf = error => error.availability?.reason ?? error.code ?? 'QUOTE_ERROR';

async function serviceMatrix(s) {
  const candidates = await open(async connection=>(await connection.query(`
    SELECT s.id,s.starts_at,o.offer_id FROM service_slots s
    JOIN slot_offers o ON o.slot_id=s.id AND o.is_enabled
    WHERE s.service_id=? AND s.visibility='PUBLIC' AND s.sales_status='OPEN' AND s.readiness_status='CONFIRMED'
    AND s.archived_at IS NULL AND s.starts_at>=? AND s.starts_at<? ORDER BY s.starts_at,o.offer_id`,
    [s.id,until(dateList[0]),until(endExclusive)]))[0]);
  const byDate = new Map();
  for (const slot of candidates) {
    const day = dayOf(slot.starts_at);
    if (!byDate.has(day)) byDate.set(day,[]);
    byDate.get(day).push(slot);
  }
  for (const day of dateList) {
    const slots = byDate.get(day) ?? [];
    const future = slots.filter(s=>+s.starts_at>+now);
    if (+until(plus(day,1))<=+now || (slots.length>0 && !future.length && day===dayOf(now))) {
      report.counters.past++;
      continue;
    }
    const tested = new Set();
    const reasons = new Set();
    // Try every published way to buy. For capacity coverage one successful
    // sellable slot on the day is sufficient, while modes are reported separately.
    for (const slot of future) {
      const o = s.offers.find(offer=>offer.id===String(slot.offer_id));
      if (!o || tested.has(o.id)) continue;
      const addon = o.addons.find(item=>item.isActive);
      try {
        const request = {
          kind:'SERVICE',slotId:String(slot.id),offerId:o.id,participants:o.minParticipants,
          units:o.pricingType==='PER_UNIT'?Math.ceil(o.minParticipants/o.participantsPerUnit):1,
          addons:o.mealMode==='MENU'&&addon?[{key:addon.key,quantity:1}]:[],
        };
        const priced = await quote(s,request);
        assert(Number.isSafeInteger(priced.totalVnd) && priced.totalVnd>=0,'Invalid quote price');
        tested.add(o.id);
        countMode([o.participationMode,o.mealMode??o.rentalPeriod??o.pricingType].join('/'));
      } catch(error) {reasons.add(reasonOf(error));}
    }
    if (tested.size) report.counters.passed++;
    else fail(s,day,[...reasons].join(', ')||'NO_PUBLIC_SLOT_WITH_OFFER');
  }
}

async function roomMatrix(room) {
  for (const day of dateList) {
    const start = Date.parse(day+'T'+room.checkInTime+':00+07:00');
    if (start<=+now) {report.counters.past++;continue;}
    try {
      const result = await quote(room,{kind:'ROOM',roomId:room.id,participants:Math.min(2,room.maxGuests),
        checkInDate:day,checkOutDate:plus(day,1)});
      assert.equal(result.totalVnd,room.nightlyPriceVnd);
      report.counters.passed++;
    } catch(error) {fail(room,day,reasonOf(error),'room');}
  }
  for (const [checkIn,checkOut] of [['2026-12-31','2027-01-02'],['2027-01-31','2027-02-02'],['2027-02-27','2027-03-01']]) {
    if (Date.parse(checkIn+'T'+room.checkInTime+':00+07:00')<=+now) continue;
    try {
      const result = await quote(room,{kind:'ROOM',roomId:room.id,participants:Math.min(2,room.maxGuests),
        checkInDate:checkIn,checkOutDate:checkOut});
      assert.equal(result.totalVnd,2*room.nightlyPriceVnd);
      report.counters.crossMonthPassed++;
    } catch(error) {
      report.counters.crossMonthFailed++;
      report.failures.push(describe(room,checkIn,reasonOf(error),'cross-month'));
    }
  }
}

try {
  const serviceList = await all(service.publicList);
  const roomList = await all(rooms.publicList);
  report.counters.services = serviceList.length;
  report.counters.rooms = roomList.length;
  // Running many lock-taking reads together can deadlock on shared category
  // and capacity rows and would misreport a false inventory gap.
  for(const item of serviceList) await serviceMatrix(item);
  for(const room of roomList) await roomMatrix(room);
  report.counters.totalPairs=(serviceList.length+roomList.length)*dateList.length;
  report.externalUnchanged = report.failures.filter(item=>!item.code?.startsWith('NEP27-'));
  report.failures.sort((a,b)=>String(a.id).localeCompare(String(b.id))||a.day.localeCompare(b.day));
  await writeFile(join(output,rehearsal?'coverage-rehearsal.json':'coverage-main.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({schema:report.schema,counters:report.counters,modes:report.modes,
    failures:report.failures.filter((item,i,list)=>list.findIndex(x=>x.id===item.id&&x.kind===item.kind&&x.reason===item.reason)===i).slice(0,20)}));
} finally { await pool.end(); }
