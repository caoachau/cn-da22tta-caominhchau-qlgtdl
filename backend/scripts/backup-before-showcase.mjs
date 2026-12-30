import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import mysql from 'mysql2/promise';
import { testDatabaseOptions, quoteTestSchema } from '../test/support/config.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const primaryEnv = parseEnv(await readFile(join(root, 'backend/.env'), 'utf8'));
const optional = await readFile(join(root, '.cache/sepay-production/production.env'), 'utf8')
  .then(parseEnv, error => { if (error.code !== 'ENOENT') throw error; return {}; });
const active = { ...primaryEnv, ...optional };
const url = new URL(primaryEnv.DATABASE_URL);
const database = decodeURIComponent(url.pathname.slice(1));
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.port, '3307');
assert.equal(database, primaryEnv.DB_EXPECTED_DATABASE);
assert.ok(database && !database.startsWith('ctp_test_'));
assert.ok(!optional.DATABASE_URL || optional.DATABASE_URL === primaryEnv.DATABASE_URL,
  'Configured runtime uses a different database');
assert.ok(!active.MEDIA_STORAGE_DRIVER || active.MEDIA_STORAGE_DRIVER === 'local');
const media = active.MEDIA_STORAGE_DIR
  ? resolve(join(root, 'backend'), active.MEDIA_STORAGE_DIR)
  : join(root, 'backend/storage/media');
const bin = process.env.NEP_MYSQL_BIN || 'C:/Program Files/MySQL/MySQL Server 8.4/bin';
const target = join(root, 'database-backups', 'before-showcase-' +
  new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomBytes(3).toString('hex'));
await mkdir(target);

function run(exe, args, password, input) {
  return new Promise((ok, reject) => {
    const child = spawn(join(bin, exe), args, {
      env: { ...process.env, MYSQL_PWD: password },
      stdio: [input ? 'pipe' : 'ignore', 'ignore', 'inherit'],
    });
    if (input) createReadStream(input).pipe(child.stdin).on('error', reject);
    child.once('error', reject);
    child.once('exit', code => code === 0 ? ok() : reject(Error(exe + ' exited ' + code)));
  });
}
const options = { host: url.hostname, port: Number(url.port),
  user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), database };
const isolated = testDatabaseOptions({ NODE_ENV: 'test', DATABASE_URL: primaryEnv.DATABASE_URL });
assert.equal(isolated.port, 33307);
const flags = info => ['--protocol=TCP', '--host=' + info.host, '--port=' + info.port,
  '--user=' + info.user, '--default-character-set=utf8mb4'];
const dump = join(target, 'database.sql');
const hash = async path => createHash('sha256').update(await readFile(path)).digest('hex');
async function files(directory, prefix = '') {
  const result = {};
  for (const entry of await readdir(join(directory, prefix), { withFileTypes: true })) {
    const relative = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) Object.assign(result, await files(directory, relative));
    else {
      assert.ok(entry.isFile(), 'Unexpected object in media archive');
      result[relative] = await hash(join(directory, relative));
    }
  }
  return result;
}
async function inventory(connection) {
  const [tables] = await connection.query("SHOW FULL TABLES WHERE Table_type='BASE TABLE'");
  const counts = {};
  for (const table of tables) {
    const name = Object.values(table)[0];
    const [[row]] = await connection.query('SELECT COUNT(*) n FROM ' + mysql.escapeId(name));
    counts[name] = String(row.n);
  }
  const [[receipts]] = await connection.query("SELECT COUNT(*) n,COALESCE(SUM(received_vnd),0) total FROM payment_receipts WHERE source='PLATFORM_VERIFIED'");
  return { counts, verifiedReceipts: { count: String(receipts.n), total: String(receipts.total) } };
}

const primary = await mysql.createConnection(options);
const restore = await mysql.createConnection(isolated);
const restoreName = 'ctp_test_restore_' + randomBytes(8).toString('hex');
let created = false;
try {
  const before = await inventory(primary);
  await run('mysqldump.exe', [...flags(options), '--single-transaction', '--no-tablespaces',
    '--set-gtid-purged=OFF', '--skip-lock-tables', '--hex-blob', '--result-file=' + dump, database], options.password);
  const mediaSource = await files(media);
  await cp(media, join(target, 'media'), { recursive: true, errorOnExist: true, force: false });
  assert.deepEqual(await files(join(target, 'media')), mediaSource);
  const sql = await readFile(dump, 'utf8');
  assert.ok(!/^\s*(?:USE|CREATE DATABASE|DROP DATABASE)\b/im.test(sql), 'Dump selects a database');
  await restore.query('CREATE DATABASE ' + quoteTestSchema(restoreName) +
    ' CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci');
  created = true;
  await run('mysql.exe', [...flags(isolated), '--binary-mode', restoreName], isolated.password, dump);
  await restore.changeUser({ database: restoreName });
  const restored = await inventory(restore);
  assert.deepEqual(restored, before, 'Table counts changed during backup or restore');
  assert.deepEqual(await inventory(primary), before, 'Primary counts changed during backup');
  const report = { status: 'PASS', dump: basename(dump), dumpBytes: (await stat(dump)).size,
    dumpSha256: await hash(dump), ...restored, mediaFiles: Object.keys(mediaSource).length, mediaSha256: mediaSource };
  await writeFile(join(target, 'verification.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ target, tables: Object.keys(restored.counts).length, mediaFiles: report.mediaFiles,
    receipts: restored.verifiedReceipts, restore: 'PASS' }));
} finally {
  try { if (created) await restore.query('DROP DATABASE ' + quoteTestSchema(restoreName)); }
  finally { await Promise.all([restore.end(), primary.end()]); }
}
