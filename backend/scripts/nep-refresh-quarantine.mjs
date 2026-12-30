import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { databaseOptions } from '../src/config/database.js';
import { testDatabaseOptions, quoteTestSchema } from '../test/support/config.js';

const folder = fileURLToPath(new URL('../../.cache/data-refresh-nep27/',import.meta.url));
const rehearsal = process.argv.includes('--rehearsal');
const apply = process.argv.includes('--apply');
const reportFile = folder+(rehearsal?'quarantine-rehearsal.json':'quarantine-main.json');
const seed = JSON.parse(await readFile(folder+(rehearsal?'rehearsal.json':'applied.json'),'utf8'));
const primary = databaseOptions();
assert.deepEqual([primary.host,primary.port,primary.database],['127.0.0.1',3307,'community-tourism-db']);
if (rehearsal) quoteTestSchema(seed.schema);
else assert.equal(seed.schema,primary.database);
const options = rehearsal
  ? {...testDatabaseOptions({NODE_ENV:'test',DATABASE_URL:process.env.DATABASE_URL}),database:seed.schema}
  : primary;
const targets = [
  {id:'4', revision:'30', photos:['2','3']},
  {id:'6', revision:'36', photos:['10','11','12']},
];
if(apply&&!rehearsal) {
  const tested = JSON.parse(await readFile(folder+'quarantine-rehearsal.json','utf8'));
  assert.equal(tested.seedVersion,seed.version);
  assert.equal(tested.applied,true);
  assert.deepEqual(tested.targets,targets);
}
const connection = await mysql.createConnection(options);
try {
  await connection.beginTransaction();
  const changes = [];
  for (const target of targets) {
    const [[current]] = await connection.execute('SELECT published_revision_id,visibility FROM households WHERE id=? FOR UPDATE',[target.id]);
    assert.equal(String(current?.published_revision_id),target.revision,'Reviewed public profile changed');
    const [media] = await connection.execute('SELECT id FROM revision_media WHERE revision_id=? ORDER BY id FOR UPDATE',[target.revision]);
    assert.deepEqual(media.map(row=>String(row.id)),target.photos,'Reviewed gallery changed');
    const [[data]] = await connection.execute(`SELECT
      EXISTS(SELECT 1 FROM bookings b WHERE b.household_id=? AND b.status IN ('CONFIRMED','COMPLETED','PENDING')) operations,
      EXISTS(SELECT 1 FROM payment_receipts p JOIN payment_intents t ON t.id=p.intent_id JOIN payment_claims q ON q.id=t.claim_id
        WHERE q.household_id=? AND p.source='PLATFORM_VERIFIED') received`,[target.id,target.id]);
    assert(!Number(data.operations)&&!Number(data.received),'Do not change publication of an operational profile');
    if(apply&&current.visibility==='VISIBLE') {
      await connection.execute("UPDATE households SET visibility='HIDDEN' WHERE id=? AND published_revision_id=?",[target.id,target.revision]);
    }
    changes.push({id:target.id,before:current.visibility,after:'HIDDEN',reason:'Toàn bộ bộ ảnh công khai được đối chiếu là ảnh chụp màn hình hoặc ảnh quảng cáo ngoài chủ đề.'});
  }
  if(apply) {
    await connection.commit();
    await writeFile(reportFile,JSON.stringify({applied:true,seedVersion:seed.version,targets,changes},null,2)+'\n');
  } else await connection.rollback();
  console.log(JSON.stringify({apply,rehearsal,changes}));
} catch(error) {
  await connection.rollback();
  throw error;
} finally {
  await connection.end();
}
