import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { atomicJson, digest, readJson, runtimeFile, source, stateDir } from './runtime.mjs';
import { httpApi, output } from './final-api.mjs';

const discovery = await readJson(output('validation-legacy-discovery.json'));
const runtime = await readJson(runtimeFile);
assert.equal(discovery.candidates.length, 1);
const target = discovery.candidates[0];
assert.match(target.schema, /^ctp_test_\d+_[a-f0-9]{16}$/);
assert.notEqual(target.schema, runtime.schema);
assert.deepEqual(target.verifiedOriginalServiceIds, ['2', '5', '8', '11']);
assert.deepEqual(target.candidateProbeIds.toSorted(), ['13', '14', '15']);
assert.equal(target.probe15SlotManifestMatch, true);
assert.match(target.probe15Title, /^Chuyến vườn sau 30 ngày \d+$/);
assert.ok(target.matchedProbe13and14.every(p => p.slots === 0 && p.householdId === '1' && p.title === 'Chuyến vườn sau 30 ngày'));
const binding = execFileSync('docker', ['inspect', '--format',
  '{{.Config.Image}} {{index .Config.Labels "com.docker.compose.project"}} {{json (index .NetworkSettings.Ports "3306/tcp")}}',
  'ctp-mysql-test-mysql-1'], { encoding: 'utf8' }).trim();
assert.equal(binding, 'mysql:8.4.11 ctp-mysql-test [{"HostIp":"127.0.0.1","HostPort":"3307"}]');
assert.equal(process.env.NODE_ENV, 'test');
const open = file => import(new URL(file, source));
const src = file => open('backend/src/' + file);
const { default: mysql } = await open('node_modules/mysql2/promise.js');
const { LOCAL_TEST_URL, testDatabaseOptions } = await open('backend/test/support/config.js');
const options = testDatabaseOptions({ NODE_ENV: 'test', TEST_DATABASE_URL: LOCAL_TEST_URL });
const pool = mysql.createPool({ ...options, database: target.schema, connectionLimit: 4 });
const { databaseAccess } = await src('database.js');
const access = databaseAccess(pool);
const { createApp } = await src('app.js');
const { createAuthService } = await src('auth/service.js');
const { createAuthRepository } = await src('auth/repository.js');
const { authOptions } = await src('config/auth.js');
const { createCatalogRepository } = await src('catalog/repository.js');
const { createCatalogService } = await src('catalog/service.js');
const { createServiceRepository } = await src('services/repository.js');
const { createServiceService } = await src('services/service.js');
const { createLogger } = await src('shared/logger.js');
const scope = '/households/me/services/';
const ids = ['2', '5', '8', '11', '13', '14', '15'];
const planned = await readJson(new URL('../task2-data-design/data/existing-service-reclassification.json', import.meta.url));
const categories = await readJson(new URL('../task2-data-design/data/categories.json', import.meta.url));
const known = (await readJson(new URL('../docs/product-review/evidence/release-2026-12-16/demo-manifest.json', import.meta.url))).household;
const result = { schema: target.schema, markerHash: target.markerHash, mode: 'ISOLATED_LEGACY_REVISION_API', cases: [], errors: [] };
const recoveryUrl = new URL('legacy-reclass-checkpoint.json', stateDir);
let recovery;
try { recovery = await readJson(recoveryUrl); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
if (!recovery) recovery = { schema: target.schema, markerHash: target.markerHash, items: {} };
assert.deepEqual([recovery.schema, recovery.markerHash], [target.schema, target.markerHash]);
const save = () => atomicJson(recoveryUrl, recovery);
let server;

async function immutable(serviceId) {
  const [offers] = await pool.execute('SELECT * FROM service_offers WHERE service_id=? ORDER BY id', [serviceId]);
  const [slots] = await pool.execute('SELECT * FROM service_slots WHERE service_id=? ORDER BY id', [serviceId]);
  const [slotOffers] = await pool.execute(
    'SELECT o.* FROM slot_offers o JOIN service_slots s ON s.id=o.slot_id WHERE s.service_id=? ORDER BY o.slot_id,o.offer_id', [serviceId]);
  const [items] = await pool.execute('SELECT id,unit_price_vnd,total_vnd,snapshot FROM booking_items WHERE service_id=? ORDER BY id', [serviceId]);
  return { signatures: [offers, slots, slotOffers, items].map(rows => digest(JSON.stringify(rows))),
    offerCount: offers.length, slotCount: slots.length, bookingItems: items.length };
}

try {
  const [[info]] = await pool.query('SELECT DATABASE() AS selected, @@server_uuid AS server_uuid');
  const [[marker]] = await pool.query('SELECT run_token,migration_hash FROM __test_harness WHERE id=1');
  assert.equal(info.selected, target.schema);
  assert.equal(info.server_uuid, runtime.serverUuid);
  assert.equal(digest(marker.run_token), target.markerHash);
  assert.equal(marker.migration_hash, runtime.migrationHash);
  const authService = createAuthService({ repository: createAuthRepository(access),
    options: authOptions({ JWT_SECRET: randomBytes(48).toString('base64url') }) });
  const app = createApp({ authService, docsEnabled: false, logger: createLogger({ env: { LOG_LEVEL: 'silent' } }),
    catalogService: createCatalogService({ repository: createCatalogRepository(access) }),
    serviceService: createServiceService({ repository: createServiceRepository(access) }) });
  // No booking, payment, clock, media write or account management routes are reachable.
  server = createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0].replace(/^\/api\/v1/, '');
    const allowed = req.method === 'GET' && (
      /^\/public\/services(?:\/\d+)?$/.test(path) || /^\/admin\/categories(?:\/\d+)?$/.test(path) ||
      /^\/households\/me\/services\/\d+$/.test(path) || /^\/admin\/service-submissions\/\d+$/.test(path)
    ) || req.method === 'POST' && (
      path === '/auth/login' || path === '/admin/categories' ||
      /^\/households\/me\/services\/(2|5|8|11|13|14|15)\/submissions$/.test(path) ||
      /^\/admin\/service-submissions\/\d+\/review$/.test(path)
    ) || req.method === 'PUT' && /^\/households\/me\/services\/(2|5|8|11|13|14|15)\/profile$/.test(path);
    if (allowed) app(req, res);
    else res.writeHead(404).end();
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const api = httpApi('http://127.0.0.1:' + server.address().port);
  const logins = [];
  // Public, local test fixture credentials provisioned by the original NepQuality seed.
  const operator = await api('/auth/login', null, { email: 'ui-admin@example.invalid', password: 'Isolated UI test administrator password' });
  assert.equal(operator.user.role, 'ADMIN');
  const admin = operator.accessToken;
  for (const household of known) {
    const session = await api('/auth/login', null, { email: household.email, password: 'NepQuality2026!Demo' });
    assert.equal(session.user.role, 'HOUSEHOLD');
    logins.push(session.accessToken);
  }
  const initial = await api('/admin/categories?kind=SERVICE&pageSize=100', admin);
  const matchedCategory = new Map(initial.items.map(x => [x.code, x]));
  for (const code of new Set(planned.map(x => x.plannedCategoryCode))) {
    if (!matchedCategory.has(code)) {
      const draft = categories.find(x => x.code === code).payloadDraft;
      const { category } = await api('/admin/categories', admin, draft);
      matchedCategory.set(code, category);
    }
  }
  for (const [i, serviceId] of ids.entries()) {
    const key = planned[i].reviewAlias;
    const token = logins[i < 4 ? i : 0];
    const household = known[i < 4 ? i : 0];
    const path = scope + serviceId;
    try {
      let view = await api(path, token);
      assert.equal(view.service.householdId, household.id);
      const title = i < 4 ? planned[i].knownExample : serviceId === '15' ? target.probe15Title : 'Chuyến vườn sau 30 ngày';
      assert.equal(view.publishedProfile.title, title);
      if (i < 4) assert.ok(view.offers.some(x => x.id === household.services[1].offerId));
      const category = matchedCategory.get(planned[i].plannedCategoryCode);
      assert.equal(category.kind, 'SERVICE');
      const started = recovery.items[serviceId] ?? { before: await immutable(serviceId),
        categoryIdBefore: view.service.categoryId, revisionBefore: view.service.publishedRevisionId };
      recovery.items[serviceId] = started;
      await save();
      const draft = view.profile;
      if (view.service.categoryId !== category.id) {
        if (draft.status === 'APPROVED') {
          const { title, body, defaultPlaceId, defaultDurationMinutes, details, revisionId, version } = draft;
          view = await api(path + '/profile', token, {
            title, body, defaultPlaceId, defaultDurationMinutes, details, revisionId, version, categoryId: category.id,
          }, 'PUT');
        }
        assert.equal(view.profile.categoryId, category.id, key + ' draft category');
        assert.equal(view.profile.title, title);
        const { revisionId, version, status } = view.profile;
        if (status === 'DRAFT') await api(path + '/submissions', token, { revisionId, version, offersToken: view.offersToken });
        const preview = await api('/admin/service-submissions/' + revisionId, admin);
        assert.equal(preview.profile.status, 'PENDING');
        assert.equal(preview.service.householdId, household.id);
        await api('/admin/service-submissions/' + revisionId + '/review', admin, { version, decision: 'APPROVED' });
      }
      const ownerView = await api(path, token);
      const { service } = await api('/public/services/' + serviceId);
      assert.deepEqual([service.category.code, service.title, service.householdId], [category.code, title, household.id]);
      assert.equal(ownerView.profile.status, 'APPROVED');
      assert.equal((await api('/admin/categories/' + category.id, admin)).category.code, category.code);
      const after = await immutable(serviceId);
      assert.deepEqual(after, started.before, 'Offer/slot/booking snapshot changed');
      result.cases.push({ code: key, status: 'PASS API', serviceId, householdId: household.id, category: category.code,
        previousRevisionId: started.revisionBefore, revisionId: ownerView.profile.revisionId,
        offerCount: after.offerCount, slotCount: after.slotCount, bookingItemSnapshotsVerified: after.bookingItems,
        immutableSignatures: after.signatures });
    } catch (error) {
      result.errors.push({ code: key, error: error.message });
    }
  }
} catch (error) {
  result.errors.push({ code: 'LEGACY-SETUP', error: error.message });
} finally {
  if (server?.listening) {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
  await pool.end();
  await atomicJson(output('validation-legacy-reclassification.json'), result);
}
console.log(JSON.stringify({ passed: result.cases.length, errors: result.errors }));
process.exitCode = Number(result.errors.length > 0);
