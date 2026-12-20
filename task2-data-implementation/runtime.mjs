// Local Task 2 orchestration. The application is imported from the approved worktree.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile, rename, rmdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export const source = new URL('../.cache/finance-final-verified-checkout/', import.meta.url);
export const stateDir = new URL('../.cache/task2-data-implementation/', import.meta.url);
export const runtimeFile = new URL('runtime.json', stateDir);
export const origin = 'http://127.0.0.1:5098';
export const commit = '027b7731e865b58c7c82e59c49cc62bcb59501a4';
export const digest = value => createHash('sha256').update(value).digest('hex');
export const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
export async function atomicJson(path, value) {
  const temporary = new URL(path.href + '.tmp');
  await writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  await rename(temporary, path);
}

export async function start({ day, proof }) {
  assert.equal(process.env.NODE_ENV, 'test');
  assert.equal(process.env.NEP_TEST_PAYMENT_PROVIDER, 'mock');
  assert.equal(process.env.NEP_TEST_COOPERATION, '1');
  assert.equal(process.env.NEP_TEST_FULFILLMENT, '1');
  assert.equal(process.env.NEP_TEST_OUTBOUND, '1');
  assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8' }).trim(), commit);
  assert.equal(execFileSync('git', ['--no-optional-locks', 'status', '--porcelain', '--untracked-files=all'], {
    cwd: source, encoding: 'utf8',
  }).trim(), '', 'Approved worktree has local changes');

  const binding = JSON.parse(execFileSync('docker', ['inspect', '--format', '{{json .NetworkSettings.Ports}}',
    'ctp-mysql-test-mysql-1'], { encoding: 'utf8' }));
  assert.deepEqual(binding['3306/tcp'], [{ HostIp: '127.0.0.1', HostPort: '3307' }]);
  const revision = execFileSync('docker', ['inspect', '--format', '{{.Config.Image}} {{index .Config.Labels "com.docker.compose.project"}}',
    'ctp-mysql-test-mysql-1'], { encoding: 'utf8' }).trim();
  assert.equal(revision, 'mysql:8.4.11 ctp-mysql-test');
  const appEnvPath = new URL('../backend/.env', import.meta.url);
  let appEnv = {};
  try { appEnv = parseEnv(await readFile(appEnvPath, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const load = (path, options) => import(new URL(path, source), options);
  const { testDatabaseOptions, quoteTestSchema, LOCAL_TEST_URL } = await load('backend/test/support/config.js');
  assert.equal(process.env.TEST_DATABASE_URL, LOCAL_TEST_URL);
  const config = testDatabaseOptions({ ...process.env, DATABASE_URL: appEnv.DATABASE_URL ?? process.env.DATABASE_URL });
  assert.ok(![appEnv.DB_HOST, appEnv.MYSQL_HOST].includes(config.host), 'Application MySQL host matches test host');
  const { default: mysql } = await load('node_modules/mysql2/promise.js');
  const { createTestDatabase } = await load('backend/test/support/mysql.js');
  await mkdir(stateDir, { recursive: true });

  const listen = createServer();
  const port = proof ? 5099 : 5098;
  const apiOrigin = 'http://127.0.0.1:' + port;
  await new Promise((resolve, reject) => {
    listen.once('error', reject);
    listen.listen(port, '127.0.0.1', resolve);
  });
  let created, pool, stop, proofMedia;
  try {
    const control = await mysql.createConnection(config);
    let instance;
    try {
      const [[db]] = await control.query('SELECT DATABASE() AS db, @@server_uuid AS id, VERSION() AS version');
      assert.equal(db.db, 'ctp_test_control');
      assert.match(db.version, /^8\.4\./);
      const [[{ permitted }]] = await control.query("SELECT CURRENT_USER() LIKE 'ctp_test@%' AS permitted");
      assert.equal(Number(permitted), 1);
      const [grants] = await control.query('SHOW GRANTS');
      assert.ok(grants.some(row => Object.values(row).some(value => /^GRANT USAGE ON \*\.\*/.test(value))));
      assert.ok(grants.every(row => Object.values(row).every(value => !/ON \*\.\* /.test(value) || /^GRANT USAGE/.test(value))));
      if (!proof) {
        try { instance = await readJson(runtimeFile); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      if (!instance) {
        created = await createTestDatabase(process.env, { schema: 'survey' });
        const [[marker]] = await control.query(`SELECT run_token, migration_hash FROM ${quoteTestSchema(created.name)}.__test_harness WHERE id=1`);
        assert.match(marker?.run_token, /^[0-9a-f]{64}$/);
        assert.match(marker?.migration_hash, /^[0-9a-f]{64}$/);
        instance = {
          day, commit, schema: created.name, markerHash: digest(marker.run_token), migrationHash: marker.migration_hash,
          serverUuid: db.id, run: randomBytes(9).toString('hex'), password: randomBytes(24).toString('base64url'),
          jwtSecret: randomBytes(48).toString('base64url'), localKey: randomBytes(32).toString('hex'),
        };
        if (!proof) await atomicJson(runtimeFile, instance);
      }
      assert.deepEqual([instance.day, instance.commit, instance.serverUuid], [day, commit, db.id]);
      const [[marker]] = await control.query(`SELECT run_token, migration_hash FROM ${quoteTestSchema(instance.schema)}.__test_harness WHERE id=1`);
      assert.equal(digest(marker.run_token), instance.markerHash);
      assert.equal(marker.migration_hash, instance.migrationHash);
    } finally {
      await control.end();
      if (created && !proof) await created.dispose({ keep: true });
    }
    pool = mysql.createPool({ ...config, database: instance.schema, connectionLimit: 8 });
    const [[{ selected }]] = await pool.query('SELECT DATABASE() AS selected');
    assert.equal(selected, instance.schema);
    const runtime = await import('./runtime-services.mjs');
    let clock = null;
    const clockNow = () => clock;
    if (proof) proofMedia = pathToFileURL(await mkdtemp(fileURLToPath(new URL('proof-media-', stateDir))) + '/');
    const services = await runtime.createRuntime({ load, pool, instance, clockNow, origin: apiOrigin,
      media: proofMedia, useProofCalendarClock: Boolean(proof) });
    const { app } = services;
    stop = services.stop;
    const attestation = { run: instance.run, day, commit, markerHash: instance.markerHash,
      migrationHash: instance.migrationHash, schema: selected, driver: 'MOCK', finance: 'DEMO',
      cooperation: true, fulfillment: true, outbound: true, mysql: '8.4.11' };
    listen.on('request', async (request, response) => {
      if (!request.url.startsWith('/__task2/')) return app(request, response);
      const provided = Buffer.from(String(request.headers['x-nep-task2-key'] ?? ''));
      const expected = Buffer.from(instance.localKey);
      if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
        return response.writeHead(403).end();
      }
      if (request.url === '/__task2/identity' && request.method === 'GET') {
        return response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(attestation));
      }
      if (request.url === '/__task2/clock' && request.method === 'PUT') {
        try {
          let body = '';
          for await (const chunk of request) {
            body += chunk;
            if (body.length > 512) return response.writeHead(413).end();
          }
          const { now } = JSON.parse(body);
          const fixed = now === null ? null : new Date(now);
          if (fixed && !Number.isFinite(+fixed)) return response.writeHead(400).end();
          clock = fixed;
          return response.writeHead(204).end();
        } catch { return response.writeHead(400).end(); }
      }
      response.writeHead(404).end();
    });
    if (proof) {
      await proof({ identity: attestation, apiOrigin, password: instance.password,
        setClock: now => { clock = now ? new Date(now) : null; } });
      return;
    }
    const shutdown = () => listen.close(async () => { await stop(); await pool.end(); });
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
    console.log(JSON.stringify(attestation));
  } catch (error) {
    listen.close();
    if (!proof) {
      await stop?.();
      await pool?.end();
    }
    throw error;
  } finally {
    if (proof) {
      await stop?.();
      listen.closeAllConnections();
      if (listen.listening) await new Promise(resolve => listen.close(resolve));
      await pool?.end();
      await created?.dispose();
      if (proofMedia) await rmdir(proofMedia);
    }
  }
}
