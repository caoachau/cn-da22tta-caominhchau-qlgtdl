import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { atomicJson, digest, readJson, runtimeFile, source } from './runtime.mjs';
import { output } from './final-api.mjs';

// Read-only discovery. A matching historical ID is insufficient without the owner,
// title, environment marker and a runnable test API with the original roles.
const runtime = await readJson(runtimeFile);
const container = 'ctp-mysql-test-mysql-1';
const binding = execFileSync('docker', ['inspect', '--format',
  '{{.Config.Image}} {{index .Config.Labels "com.docker.compose.project"}} {{json (index .NetworkSettings.Ports "3306/tcp")}}', container],
{ encoding: 'utf8' }).trim();
assert.equal(binding, 'mysql:8.4.11 ctp-mysql-test [{"HostIp":"127.0.0.1","HostPort":"3307"}]');
const { default: mysql } = await import(new URL('node_modules/mysql2/promise.js', source));
const { LOCAL_TEST_URL, testDatabaseOptions } = await import(new URL('backend/test/support/config.js', source));
const approved = await readJson(new URL('../docs/product-review/evidence/release-2026-12-16/demo-manifest.json', import.meta.url));
const reclassification = await readJson(new URL('../task2-data-design/data/existing-service-reclassification.json', import.meta.url));
const wanted = approved.household.map((x, i) => ({
  serviceId: x.services[1].id, owner: x.email, householdId: x.id, offerId: x.services[1].offerId,
  title: reclassification[i].knownExample, category: reclassification[i].plannedCategoryCode,
}));
const conn = await mysql.createConnection(testDatabaseOptions({ NODE_ENV: 'test', TEST_DATABASE_URL: LOCAL_TEST_URL }));
const results = [];
try {
  const [[{ id }]] = await conn.query('SELECT @@server_uuid AS id');
  assert.equal(id, runtime.serverUuid);
  const [schemas] = await conn.query('SHOW DATABASES');
  const names = schemas.map(row => row.Database).filter(name => /^ctp_test_\d+_[a-f0-9]{16}$/.test(name) && name !== runtime.schema);
  for (const name of names) {
    const [[known]] = await conn.execute('SELECT COUNT(*) AS found FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME IN (?,?,?,?,?)',
      [name, '__test_harness', 'services', 'households', 'users', 'content_revisions']);
    if (Number(known.found) !== 5) continue;
    const [markers] = await conn.query(`SELECT run_token,migration_hash FROM \`${name}\`.__test_harness WHERE id=1`);
    if (!markers[0]?.run_token) continue;
    try {
      const [matches] = await conn.query(`SELECT s.id, s.household_id, s.category_id, u.email, r.title
        FROM \`${name}\`.services s JOIN \`${name}\`.households h ON h.id=s.household_id
        JOIN \`${name}\`.users u ON u.id=h.owner_user_id
        JOIN \`${name}\`.content_revisions r ON r.id=s.published_revision_id
        WHERE s.id IN (2,5,8,11,13,14,15)`);
      const verified = wanted.filter(w => matches.some(x => String(x.id) === w.serviceId && String(x.household_id) === w.householdId &&
        x.email === w.owner && x.title === w.title)).map(x => x.serviceId);
      if (verified.length) {
        const probes = matches.filter(x => ['13', '14', '15'].includes(String(x.id)) && wanted.some(w => w.owner === x.email));
        const [slots] = await conn.query(`SELECT id,service_id,starts_at FROM \`${name}\`.service_slots WHERE id=61 AND service_id=15`);
        const matchedProbe13and14 = await Promise.all(probes.filter(x => String(x.id) !== '15').map(async row => {
          const [[count]] = await conn.execute(`SELECT COUNT(*) AS count FROM \`${name}\`.service_slots WHERE service_id=?`, [row.id]);
          return { id: String(row.id), householdId: String(row.household_id), title: row.title, slots: Number(count.count) };
        }));
        results.push({ schema: name, markerHash: digest(markers[0].run_token), verifiedOriginalServiceIds: verified,
          candidateProbeIds: probes.map(p => String(p.id)), matchedProbe13and14,
          probe15Title: probes.find(p => String(p.id) === '15')?.title,
          probe15SlotManifestMatch: slots[0]?.starts_at?.toISOString() === '2027-01-25T08:07:44.000Z' });
      }
    } catch (error) {
      if (error.code !== 'ER_BAD_FIELD_ERROR' && error.code !== 'ER_NO_SUCH_TABLE') throw error;
    }
  }
  await atomicJson(output('validation-legacy-discovery.json'), {
    mode: 'READ_ONLY', eligibleTestSchemasScanned: names.length, candidates: results,
    mutationCount: 0, staleIdGuard: true,
  });
} finally {
  await conn.end();
}
console.log(JSON.stringify(results));
