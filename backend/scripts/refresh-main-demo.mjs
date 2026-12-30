import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { databaseOptions } from '../src/config/database.js';
import { hashPassword } from '../src/auth/passwords.js';
import { testDatabaseOptions, quoteTestSchema } from '../test/support/config.js';
import { data, dataset, cleanTitle, demoAccounts, preparePhotos, seedContent, sha256 } from './nep-refresh-content.mjs';
import { seedCalendar } from './nep-refresh-calendar.mjs';

const project = fileURLToPath(new URL('../../',import.meta.url));
const backend = join(project,'backend');
const work = join(project,'.cache','data-refresh-nep27');
const options = databaseOptions();
const mode = process.argv[2] ?? '--plan';
assert(['--plan','--rehearse','--apply'].includes(mode), 'Use --plan, --rehearse or --apply');
assert.equal(options.host,'127.0.0.1');
assert.equal(options.port,3307);
assert.equal(options.database,'community-tourism-db');
assert.equal(process.env.MEDIA_STORAGE_DRIVER ?? 'local','local');
const media = resolve(backend,process.env.MEDIA_STORAGE_DIR || 'storage/media');
const backup = mode === '--plan' ? null : resolve(process.argv[3] ?? '');
const viewSecret = mode !== '--plan' && join(work,mode === '--rehearse' ? 'rehearsal-accounts.json' : 'accounts.json');
const lockName = 'nep27-catalog-refresh';

const quarantine = [
  {table:'services',id:'18',title:'ăn 1',reason:'Tên thử được nhận diện trong phạm vi yêu cầu'},
  {table:'services',id:'19',title:'AAA',reason:'Tên thử trên hồ sơ demo và giá mẫu không phù hợp'},
  {table:'services',id:'20',title:'sdfsdf',reason:'Nội dung thử. Có khoản SePay nên giữ nguyên khóa liên kết'},
  {table:'services',id:'21',title:'tes1k',reason:'Nội dung thử trên hồ sơ demo'},
  {table:'local_products',id:'9',title:'test',reason:'Sản phẩm thử trên hồ sơ demo'},
];
const protectedTables = [
  'bookings','booking_items','reservation_sets','booking_adjustments','financial_entries',
  'payment_receipts','payment_intents','payment_claims','sepay_webhook_inbox','sepay_poll_exceptions',
  'finance_books','finance_journal','finance_settlements','finance_outbound_orders','finance_outbound_lines',
  'finance_verified_outbound_transfers','finance_refund_recipients','cooperation_profiles',
];
const metrics = {
  accounts:'users',households:'households',places:'places',rooms:'rooms',services:'services',products:'local_products',
  articles:'cultural_articles',slots:'service_slots',offers:'service_offers',resources:'resources',
  bookings:'bookings',receipts:'payment_receipts',photos:'revision_media',threads:'chat_threads',
  messages:'chat_messages',requests:'schedule_requests',banners:'customer_home_banners',
};

function db(connection) {
  const execute = async (sql, params=[]) => (await connection.query({sql,timeout:15000},params))[0];
  const rows = execute;
  const first = async (...args) => (await rows(...args))[0] ?? null;
  const insert = async (table,fields) => String((await execute('INSERT INTO ?? SET ?', [table,fields])).insertId);
  return { execute, rows, first, insert, connection };
}
async function writeJson(file,value) {
  const next = file+'.next';
  await writeFile(next,JSON.stringify(value,null,2)+'\n',{mode:0o600});
  await rename(next,file);
}
const readJson = async file => JSON.parse(await readFile(file,'utf8'));
const secretJson = file => readJson(file).catch(error=>{ if(error.code==='ENOENT')return {}; throw error; });

async function inventory(cx) {
  const counts = {};
  for (const [kind,table] of Object.entries(metrics)) {
    counts[kind] = Number((await cx.first('SELECT COUNT(*) n FROM ??',[table])).n);
  }
  return counts;
}

async function protection(cx) {
  const hashes = {};
  for (const table of protectedTables) {
    const values = await cx.rows('SELECT * FROM ??',[table]);
    // A hash covers identifiers, amounts, timestamps, FK values and immutable snapshots.
    hashes[table] = sha256(JSON.stringify(values.map(row=>JSON.stringify(row)).sort()));
  }
  const receipts = await cx.first("SELECT COUNT(*) n,COALESCE(SUM(received_vnd),0) total FROM payment_receipts WHERE source='PLATFORM_VERIFIED'");
  return { hashes,receipts };
}

async function plan(cx) {
  const actions = [];
  for (const target of quarantine) {
    const record = await cx.first(`SELECT o.visibility,r.title,o.household_id FROM ?? o
      JOIN content_revisions r ON r.id=o.published_revision_id WHERE o.id=?`,[target.table,target.id]);
    actions.push({
      ...target,
      outcome:record?.title === target.title ? (record.visibility==='HIDDEN'?'ALREADY_HIDDEN':'HIDE') : 'NEEDS_REVIEW',
    });
  }
  const additional = await cx.rows(`SELECT r.id revisionId,r.content_type kind,r.title
    FROM content_revisions r JOIN households h ON r.id=h.published_revision_id
    JOIN users u ON u.id=h.owner_user_id
    WHERE u.email NOT LIKE '%@example.invalid' AND u.email NOT LIKE '%@nep-refresh.example.invalid'
       AND h.visibility='VISIBLE' ORDER BY h.id`);
  return {
    counts:await inventory(cx), protection:await protection(cx), actions,
    outsideDemoScope:additional,
    proposedDemoCounts:Object.fromEntries(['accounts','households','places','rooms','services','products','articles'].map(group=>[
      group,group==='accounts'?demoAccounts.length:data[group].length,
    ])),
  };
}

async function restore(sql) {
  const isolated = testDatabaseOptions({NODE_ENV:'test',DATABASE_URL:process.env.DATABASE_URL});
  assert.equal(isolated.host,'127.0.0.1');
  assert.equal(isolated.port,33307);
  const control = await mysql.createConnection(isolated);
  const schema = 'ctp_test_nep27_'+randomBytes(6).toString('hex');
  try {
    await control.query('CREATE DATABASE '+quoteTestSchema(schema)+' CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci');
    const base = process.env.NEP_MYSQL_BIN || 'C:/Program Files/MySQL/MySQL Server 8.4/bin';
    await new Promise((done,reject)=>{
      const child = spawn(join(base,'mysql.exe'),[
        '--protocol=TCP','--host=127.0.0.1','--port=33307','--user='+isolated.user,'--binary-mode',schema,
      ],{env:{...process.env,MYSQL_PWD:isolated.password},stdio:['pipe','ignore','inherit']});
      child.once('error',reject);
      child.once('exit',code=>code===0 ? done() : reject(Error('Isolated restore failed')));
      createReadStream(sql).pipe(child.stdin).on('error',reject);
    });
  } finally { await control.end(); }
  return mysql.createConnection({...isolated,database:schema,timezone:'Z',supportBigNumbers:true,bigNumberStrings:true});
}

async function accountSecrets(cx) {
  const previous = await secretJson(viewSecret);
  const next = {};
  for (const account of demoAccounts) {
    const exists = await cx.first('SELECT id FROM users WHERE email=?',[account.email]);
    if (exists) assert(previous[account.email]?.password, 'Demo alias already in use without a matching credential record');
    next[account.email] = {
      name:account.name,role:account.role,
      password:previous[account.email]?.password ?? ('Nep27!'+randomBytes(18).toString('base64url')),
      reused:Boolean(exists),
    };
  }
  // Save only demo credentials locally so a retry after connection loss can reuse them.
  await writeJson(viewSecret,next);
  for (const account of Object.values(next)) {
    if (!account.reused) account.passwordHash = await hashPassword(account.password);
  }
  return next;
}

async function cleanLegacy(cx,admin, actions) {
  const counts = {hidden:0,revisions:0,offers:0,archivedSlots:0};
  for (const action of actions.filter(a=>a.outcome==='HIDE')) {
    const current = await cx.first(`SELECT r.title FROM ?? o JOIN content_revisions r ON r.id=o.published_revision_id
      WHERE o.id=? FOR UPDATE`,[action.table,action.id]);
    assert.equal(current?.title,action.title,'Target changed since inventory');
    counts.hidden += (await cx.execute("UPDATE ?? SET visibility='HIDDEN' WHERE id=? AND visibility='VISIBLE'",[action.table,action.id])).affectedRows;
  }
  const legacy = [
    ['households','household_profile_id','o.id'], ['places','place_id','o.household_id'], ['rooms','room_id','o.household_id'],
    ['services','service_id','o.household_id'], ['local_products','product_id','o.household_id'],
    ['cultural_articles','article_id','o.household_id'],
  ];
  for (const [table, field, household] of legacy) {
    const values = await cx.rows(`SELECT r.*,o.id root_id FROM ?? o JOIN households h ON h.id=${household}
      JOIN users u ON u.id=h.owner_user_id JOIN content_revisions r ON r.id=o.published_revision_id
      WHERE h.id IN (7,8,9,10) AND u.email LIKE '%.travinh@example.invalid'
      AND o.visibility='VISIBLE' AND r.status='APPROVED'`,[table]);
    for (const row of values) {
      const title = cleanTitle(row.title);
      const body = row.body.split(/\r?\n/).filter(line=>!/^\s*(?:nguồn ảnh|giấy phép|https?:\/\/)/iu.test(line)).join('\n').trim();
      if (title === row.title && body === row.body) continue;
      // Keep all historical versions (including original credits and order snapshots).
      const top = await cx.first('SELECT MAX(version) v FROM content_revisions WHERE ??=?',[field,row.root_id]);
      const revisionId = await cx.insert('content_revisions',{
        [field]:row.root_id,content_type:row.content_type,version:Number(top.v)+1,title,body,
        details:JSON.stringify(row.details),schema_version:row.schema_version,status:'APPROVED',
        submitted_by:row.submitted_by,submitted_at:row.submitted_at,reviewed_by:admin,reviewed_at:new Date(),
        review_note:'NEP27 · chuẩn hóa nội dung công khai của hồ sơ trình diễn có sẵn. Giữ nguyên phiên bản trước.',
      });
      await cx.execute(`INSERT INTO revision_media
        (revision_id,storage_provider,object_key,mime_type,size_bytes,uploaded_by,sort_order,is_cover,caption)
        SELECT ?,storage_provider,object_key,mime_type,size_bytes,uploaded_by,sort_order,is_cover,caption
        FROM revision_media WHERE revision_id=?`,[revisionId,row.id]);
      await cx.execute('UPDATE ?? SET published_revision_id=? WHERE id=?',[table,revisionId,row.root_id]);
      counts.revisions++;
    }
  }
  const menu = await cx.first(`SELECT o.id,o.addons FROM service_offers o JOIN services s ON s.id=o.service_id
    JOIN households h ON h.id=s.household_id JOIN users u ON u.id=h.owner_user_id
    WHERE o.id=8 AND s.id=8 AND h.id=7 AND u.email='con-chim.travinh@example.invalid' FOR UPDATE`);
  if (menu) {
    let changed = false;
    for (const item of menu.addons.items) {
      if (['món test','hyhy'].includes(item.name) && item.is_active) {item.is_active=false;changed=true;}
    }
    if (changed) counts.offers += (await cx.execute('UPDATE service_offers SET addons=? WHERE id=?',[JSON.stringify(menu.addons),menu.id])).affectedRows;
  }
  counts.offers += (await cx.execute(`UPDATE service_offers o JOIN services s ON s.id=o.service_id
    JOIN households h ON h.id=s.household_id JOIN users u ON u.id=h.owner_user_id
    SET o.unit_price_vnd=120000
    WHERE o.id=6 AND s.id=6 AND h.id=7 AND u.email='con-chim.travinh@example.invalid' AND o.unit_price_vnd=2000`)).affectedRows;
  // The legacy menu test spans 49½ hours. Preserve the row while retiring it
  // only if there is still no order, reservation usage or resource assignment.
  const longTest = await cx.first(`SELECT s.id FROM service_slots s JOIN households h ON h.id=s.household_id
    JOIN users u ON u.id=h.owner_user_id
    WHERE s.id=122 AND s.service_id=8 AND s.household_id=7 AND u.email='con-chim.travinh@example.invalid'
    AND s.starts_at='2026-12-28 02:00:00' AND s.ends_at='2026-12-30 03:30:00' AND s.archived_at IS NULL
    AND NOT EXISTS(SELECT 1 FROM booking_items i WHERE i.slot_id=s.id)
    AND NOT EXISTS(SELECT 1 FROM slot_resource_assignments a WHERE a.slot_id=s.id) FOR UPDATE`);
  if (longTest) {
    counts.archivedSlots += (await cx.execute("UPDATE service_slots SET sales_status='CANCELLED',archived_at=UTC_TIMESTAMP(6) WHERE id=?",[longTest.id])).affectedRows;
  }
  return counts;
}

async function verifyBackup() {
  assert.equal(dirname(backup),join(project,'database-backups'),'Expected verified local backup directory');
  const manifest = await readJson(join(backup,'verification.json'));
  assert.equal(manifest.status,'PASS');
  assert.equal(sha256(await readFile(join(backup,'database.sql'))),manifest.dumpSha256);
  const sql = await readFile(join(backup,'database.sql'),'utf8');
  assert(!/^\s*(?:USE|CREATE DATABASE|DROP DATABASE)\b/im.test(sql));
  return manifest;
}

async function version() {
  const files = ['refresh-main-demo.mjs','nep-refresh-content.mjs','nep-refresh-calendar.mjs'];
  return sha256(Buffer.concat([
    Buffer.from(JSON.stringify(data)),
    ...await Promise.all(files.map(file=>readFile(new URL(file,import.meta.url)))),
  ]));
}

let connection;
try {
  await mkdir(work,{recursive:true});
  let manifest, rehearsal;
  const hash = await version();
  if (mode !== '--plan') manifest = await verifyBackup();
  if (mode === '--apply') {
    rehearsal = await readJson(join(work,'rehearsal.json'));
    assert.equal(rehearsal.backupSha256,manifest.dumpSha256,'Backup differs from rehearsal');
    assert.equal(rehearsal.version,hash,'Seed differs from rehearsal');
    assert.equal(rehearsal.status,'PASS');
  }
  connection = mode === '--rehearse' ? await restore(join(backup,'database.sql')) : await mysql.createConnection(options);
  const cx = db(connection);
  const before = await plan(cx);
  if (mode === '--plan') {
    await writeJson(join(work,'plan.json'),{...before,at:new Date(),schema:options.database,version:hash});
    console.log(JSON.stringify({mode,counts:before.counts,receipts:before.protection.receipts,
      actions:before.actions, outsideDemo:before.outsideDemoScope.length,path:join(work,'plan.json')}));
  } else {
    const lock = await cx.first('SELECT GET_LOCK(?,2) ok',[lockName]);
    assert.equal(Number(lock.ok),1,'Another seed is running');
    if (mode === '--apply') {
      assert.deepEqual(before.protection.hashes,rehearsal.before.protection.hashes,'Protected rows changed since backup. Back up and rehearse again.');
    }
    const admin = await cx.first("SELECT id FROM users WHERE role='ADMIN' AND status='ACTIVE' AND disabled_at IS NULL ORDER BY id LIMIT 1");
    assert(admin,'An existing active administrator is required for content provenance');
    const passwords = await accountSecrets(cx);
    const photos = await preparePhotos(mode==='--apply' ? media : join(work,'rehearsal-media'));
    await connection.beginTransaction();
    try {
      const cleanup = await cleanLegacy(cx,admin.id,before.actions);
      const content = await seedContent(cx,{admin:admin.id,passwords,photos});
      const calendar = await seedCalendar(cx,content.scheduled);
      const after = { counts:await inventory(cx), protection:await protection(cx) };
      assert.deepEqual(after.protection,before.protection,'Protected data would change');
      assert.deepEqual(calendar.blockers,[],'Some scheduled demo services could not receive a valid slot');
      await connection.commit();
      const [{dbName}] = await cx.rows('SELECT DATABASE() dbName');
      const report = {status:'PASS',mode,dataset,version:hash,backup:basename(backup),backupSha256:manifest.dumpSha256,
        schema:dbName,before,after,cleanup,calendar,at:new Date()};
      await writeJson(join(work,mode==='--apply'?'applied.json':'rehearsal.json'),report);
      await writeJson(join(work,'media-attribution.json'),content.attribution);
      console.log(JSON.stringify({status:report.status,mode,schema:dbName,counts:after.counts,cleanup,calendar,receipts:after.protection.receipts}));
    } catch(error) {
      await connection.rollback();
      throw error;
    } finally {
      await cx.first('SELECT RELEASE_LOCK(?)',[lockName]);
    }
  }
} catch (error) {
  // Drivers attach query parameters and content to errors; keep them out of reports.
  console.error(JSON.stringify({status:'FAIL',code:error.code??error.name,
    ...(error.sqlMessage ? {
      constraint:error.sqlMessage.match(/constraint ['`]([a-z0-9_]+)['`]/i)?.[1],
      column:error.sqlMessage.match(/(?:Field|Column) ['`]([a-z0-9_]+)['`]/i)?.[1],
    } :
      {message:String(error.message).slice(0,450)})}));
  process.exitCode = 1;
} finally { await connection?.end(); }
