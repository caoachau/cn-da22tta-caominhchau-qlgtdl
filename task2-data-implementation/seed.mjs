import assert from 'node:assert/strict';
import { atomicJson, commit, digest, origin, readJson, runtimeFile, stateDir } from './runtime.mjs';
import { prepare } from './content.mjs';
import { seedOperations } from './operations.mjs';

// A later walkthrough can verify the existing run after time-dependent orders
// moved on, without trying to replay their earlier state transitions.
if (process.argv.includes('--verify-only')) {
  await import('./final-reconcile.mjs');
  process.exit(0);
}

const design = new URL('../task2-data-design/data/', import.meta.url);
const file = name => new URL(name + '.json', import.meta.url);
const names = {
  accounts: 'accounts', categories: 'categories', households: 'households', places: 'places',
  rooms: 'rooms', services: 'services', offers: 'offers', menu: 'menu-items', products: 'products',
  resources: 'resources', slots: 'slots', assignments: 'slot-assignments', blocks: 'blocks',
  articles: 'articles', banners: 'banners', cases: 'booking-scenarios', journeys: 'journeys',
};
const raw = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([key, name]) =>
  [key, await readJson(new URL(name + '.json', design))])));
const data = prepare(raw);
const validation = await readJson(file('validation-design'));
assert.equal(validation.result, 'PASS');
const contentDigest = digest(JSON.stringify(data));
await atomicJson(file('data-prepared'), data);
if (process.argv.includes('--prepare-only')) process.exit(0);

const instance = await readJson(runtimeFile);
const test = async (name, method = 'GET', body) => {
  const r = await fetch(origin + '/__task2/' + name, {
    method, redirect: 'error', headers: { 'x-nep-task2-key': instance.localKey }, body: body && JSON.stringify(body),
  });
  assert.ok(r.ok, 'Test harness failed ' + r.status);
  return method === 'GET' && r.json();
};
const attestation = await test('identity');
for (const key of ['run', 'day', 'schema', 'markerHash', 'migrationHash']) assert.equal(attestation[key], instance[key]);
assert.equal(attestation.commit, commit);
assert.match(attestation.schema, /^ctp_test_\d+_[0-9a-f]{16}$/);
assert.deepEqual([attestation.driver, attestation.finance, attestation.cooperation, attestation.fulfillment, attestation.outbound],
  ['MOCK', 'DEMO', true, true, true]);

const checkpointFile = new URL('checkpoint.json', stateDir);
let state;
try { state = await readJson(checkpointFile); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
if (!state) state = { identity: attestation, contentDigest, commands: {}, entities: {} };
assert.deepEqual(state.identity, attestation);
assert.equal(state.contentDigest, contentDigest, 'Prepared content changed; use a new run or reconcile deliberately');
const save = () => atomicJson(checkpointFile, state);
const result = { identity: attestation, contentDigest, checks: {}, blocked: [], failures: [], mapped: {} };
const persistResult = async () => {
  result.mapped = state.entities;
  await atomicJson(file('validation-runtime'), result);
};

class ApiError extends Error {
  constructor(status, payload) {
    const fields = Array.isArray(payload?.error?.details) ? payload.error.details.map(x => x.path ?? x.field ?? '') : [];
    super(`HTTP ${status} ${payload?.error?.code ?? 'NON_JSON'} ${fields.filter(Boolean).join(',')}`.trim());
    this.status = status;
    this.code = payload?.error?.code;
  }
}
async function api(route, token, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch(origin + '/api/v1' + route, {
    method, redirect: 'error', signal: AbortSignal.timeout(25000),
    headers: { ...(token && { authorization: 'Bearer ' + token }), ...(body !== undefined && { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const value = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, value);
  assert.ok(value?.data !== undefined, 'Expected application response envelope');
  return value.data;
}
async function lookup(route, token) {
  try { return await api(route, token); }
  catch (error) { if (error.status === 404) return null; throw error; }
}
const key = (...names) => digest([instance.run, ...names].join(':')).slice(0, 32);
const confirmedAbsent = Symbol('confirmed-absent');
async function once(id, work, verify, select = () => ({})) {
  const current = state.commands[id];
  if (current?.status === 'done') return current.result;
  if (current?.status === 'uncertain') {
    const found = verify && await verify();
    if (found !== confirmedAbsent) {
      if (!found) throw Error('Kết quả lần gửi trước chưa xác định; cần đối chiếu ' + id);
      const value = select(found);
      state.commands[id] = { status: 'done', result: value, reconciled: true };
      await save();
      return value;
    }
  }
  state.commands[id] = { status: 'uncertain' };
  await save();
  try {
    const value = select(await work());
    state.commands[id] = { status: 'done', result: value };
    await save();
    return value;
  } catch (error) {
    if (error.status >= 400 && error.status < 500) {
      state.commands[id] = { status: 'rejected', error: error.message };
      await save();
    }
    throw error;
  }
}
async function map(code, kind, id, owner, details = {}) {
  assert.match(String(id), /^[1-9][0-9]*$/);
  const previous = state.entities[code];
  if (previous) assert.deepEqual([previous.kind, previous.id, previous.owner], [kind, String(id), owner]);
  state.entities[code] = { kind, id: String(id), owner, ...details };
  await save();
  return String(id);
}
const id = code => {
  const actual = state.entities[code]?.id;
  assert.ok(actual, 'Chưa ánh xạ ' + code);
  return actual;
};
const scope = '/households/me';
const day = offset => new Date(Date.parse(instance.day + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
const local = (offset, time) => day(offset) + 'T' + time + ':00+07:00';
const asTime = input => Date.parse(input);
const sessionFile = new URL('sessions.json', stateDir);
let savedSessions = {};
try { savedSessions = await readJson(sessionFile); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
async function remember(email, value) {
  savedSessions[email] = { accessToken: value.accessToken, user: value.user };
  await atomicJson(sessionFile, savedSessions);
  return value;
}
async function login(email, { renewedRole = false } = {}) {
  const cached = savedSessions[email];
  if (cached && !renewedRole) {
    try {
      const { user } = await api('/auth/me', cached.accessToken);
      if (user.email === email) return { ...cached, user };
    } catch (error) { if (![401, 403].includes(error.status)) throw error; }
  }
  return remember(email, await api('/auth/login', null, { email, password: instance.password }));
}
const operator = await login('task2-admin@example.invalid');
const admin = operator.accessToken;
await map(data.accounts.find(row => row.role === 'ADMIN').code, 'account', operator.user.id, null, { role: 'ADMIN' });
const receipts = await api('/admin/finance/receipts', admin);
assert.equal(receipts.source, 'DEMO');
assert.equal(receipts.cooperationEnabled, true);
result.checks.isolation = { status: 'PASS', authentication: 'ADMIN', providerSource: receipts.source };
const accounts = new Map();
const phone = '0000000000';
const userCode = hostCode => data.households.find(row => row.code === hostCode).accountCode;
const tokens = new Map();
const host = code => tokens.get(userCode(code)).accessToken;
const selectedIds = new Set();
const list = (route, token) => api(route + (route.includes('?') ? '&' : '?') + 'pageSize=100', token);

async function account(row) {
  const email = row.loginAlias;
  const found = state.entities[row.code];
  let session;
  if (found || state.commands[row.code + '/register']?.status === 'uncertain') {
    try { session = await login(email); } catch (error) { if (error.status !== 401) throw error; }
  }
  if (!session) {
    await once(row.code + '/register', async () => {
      session = await remember(email, await api('/auth/register', null,
        { email, password: instance.password, displayName: row.displayName, phone }));
      return session;
    }, null, x => ({ user: x.user.id }));
    session ??= await login(email);
  }
  assert.equal(session.user.email, email);
  await map(row.code, 'account', session.user.id, null, { role: session.user.role });
  accounts.set(row.code, row);
  tokens.set(row.code, session);
}

async function record(section, row, work) {
  try { await work(); }
  catch (error) {
    result.failures.push({ section, code: row.code, error: error.message });
    console.error(section, row.code, error.message);
  }
}
function block(section, code, reason) { result.blocked.push({ section, code, reason }); }
async function publish(code, route, review, token, target) {
  const get = () => api(route, token);
  let current = await get();
  if (target === 'DRAFT') return current;
  if (!['PENDING', 'APPROVED'].includes(current.profile.status)) {
    const ref = { revisionId: current.profile.revisionId, version: current.profile.version };
    if (current.offersToken) ref.offersToken = current.offersToken;
    if (current.room?.pricingToken) ref.pricingToken = current.room.pricingToken;
    await once(code + '/submit', () => api(route + '/submissions', token, ref), async () => {
      const value = await get();
      return ['PENDING', 'APPROVED'].includes(value.profile.status) ? value : null;
    });
    current = await get();
  }
  if (target === 'APPROVED' && current.profile.status !== 'APPROVED') {
    const ref = current.profile;
    await once(code + '/approved', () => api('/admin/' + review + '/' + ref.revisionId + '/review', admin,
      { version: ref.version, decision: 'APPROVED' }), async () => {
      const value = await get();
      return value.profile.status === 'APPROVED' ? value : null;
    });
    current = await get();
  }
  assert.equal(current.profile.status, target);
  return current;
}

async function admit(row) {
  const ownerCode = userCode(row.code);
  const token = host(row.code);
  const draft = structuredClone(row.payloadDraft);
  draft.details.contactPhone = phone;
  const discover = () => lookup(scope, token);
  if (!await discover()) await once(row.code + '/create', () => api('/households', token, draft), discover);
  const result = await publish(row.code, scope, 'household-applications', token, row.publicState);
  assert.equal(result.profile.title, draft.title);
  await map(row.code, 'household', result.household.id, id(ownerCode), { status: result.profile.status });
  if (row.publicState === 'APPROVED' && tokens.get(ownerCode).user.role !== 'HOUSEHOLD') {
    const session = await login(accounts.get(ownerCode).loginAlias, { renewedRole: true });
    assert.equal(session.user.role, 'HOUSEHOLD');
    tokens.set(ownerCode, session);
    await map(ownerCode, 'account', session.user.id, null, { role: session.user.role });
  }
}

async function catalog(kind, row, payload) {
  const code = row.code;
  const token = host(row.household);
  const root = scope + '/' + kind + 's';
  const discover = async () => {
    const matches = (await list(root, token)).items.filter(x => (x.profile?.title ?? x.title) === payload.title);
    assert.ok(matches.length <= 1, 'Tên trùng trong phạm vi hộ ' + code);
    return matches[0];
  };
  let item = state.entities[code] ? await api(root + '/' + id(code), token) : await discover();
  if (!item) {
    const created = await once(code + '/create', () => api(root, token, payload), discover,
      response => ({ id: response[kind]?.id ?? response.id }));
    item = await api(root + '/' + created.id, token);
  }
  const route = root + '/' + (item[kind]?.id ?? item.id);
  if (kind === 'place' && row.creationMode !== 'SEPARATE_PLACE' && item.profile?.body !== payload.body) {
    const profile = item.profile ?? (await api(route, token)).profile;
    if (profile.status !== 'PENDING') {
      await once(code + '/profile', () => api(route + '/profile', token,
        { ...payload, revisionId: profile.revisionId, version: profile.version }, 'PUT'),
      async () => (await api(route, token)).profile.body === payload.body);
    }
  }
  const value = await publish(code, route, kind + '-submissions', token, row.publicState);
  assert.equal(value.profile.title, payload.title);
  const rootOf = value[kind];
  if (rootOf.householdId !== undefined) assert.equal(String(rootOf.householdId), id(row.household));
  await map(code, kind, rootOf.id, id(row.household), { status: value.profile.status });
  return value;
}

async function cooperate(row) {
  const route = scope + '/cooperation';
  const token = host(row.code);
  const get = () => api(route, token);
  const target = row.cooperationTarget;
  if (target === 'NOT_ON_SALE') {
    assert.equal((await get()).acceptsBookings, false);
    result.checks[row.code + '/cooperation'] = (await get()).status;
    return;
  }
  const offset = target === 'EXPIRING' ? -27 : target === 'EXPIRED' ? -40 : null;
  const number = ('100000000' + row.code.slice(1)).slice(-10);
  const prior = await get();
  try {
    if (!prior.paidThrough) {
      if (offset !== null) await test('clock', 'PUT', { now: local(offset, '09:00') });
      const current = await get();
      await once(row.code + '/agreement', () => api(route + '/agreement', token, { termsId: current.terms.id }),
        async () => (await get()).agreement);
      await once(row.code + '/payout', () => api(route + '/payout-account', token,
        { bank: 'Ngân hàng Mock', holder: 'Chủ hộ mô phỏng ' + row.code, accountNumber: number }, 'PUT'),
      async () => (await get()).payout);
      const info = await get();
      await once(row.code + '/payout-verify', () => api('/admin/cooperation/' + id(row.code) + '/verify-payout', admin,
        { version: info.payout.version, last4: number.slice(-4) }),
      async () => (await get()).payout?.verifiedAt);
      const invoice = await once(row.code + '/invoice', () => api(route + '/invoices', token,
        { months: 1, idempotencyKey: key(row.code, 'invoice') }),
      async () => (await get()).invoices[0], value => ({ intentId: value.intentId, amountVnd: value.amountVnd }));
      await once(row.code + '/fee', () => api('/admin/finance/demo-fees/' + invoice.intentId, admin,
        { amountVnd: invoice.amountVnd, idempotencyKey: key(row.code, 'fee') }), async () => (await get()).paidThrough);
    }
  } finally { await test('clock', 'PUT', { now: null }); }
  const verified = await get();
  result.checks[row.code + '/cooperation'] = { status: verified.status, acceptsBookings: verified.acceptsBookings, paidThrough: verified.paidThrough };
  assert.equal(verified.status, target);
}

async function article(row) {
  const token = host(row.household), root = scope + '/articles';
  const get = async () => (await list(root, token)).items.find(x => x.title === row.payloadDraft.title);
  let value = await get();
  if (!value) {
    await once(row.code + '/create', () => api(root, token, row.payloadDraft), get);
    value = await get();
  }
  if (row.publicState !== 'DRAFT' && value.status === 'DRAFT') {
    await once(row.code + '/submit', () => api(root + '/' + value.id + '/submit', token, { expectedToken: value.token }),
      async () => ['PENDING', 'APPROVED'].includes((await get())?.status));
    value = await get();
  }
  if (row.publicState === 'APPROVED' && value.status === 'PENDING') {
    await once(row.code + '/approved', () => api('/admin/article-submissions/' + value.revisionId + '/review', admin,
      { decision: 'APPROVED' }), async () => (await get())?.status === 'APPROVED');
    value = await get();
  }
  assert.equal(value.status, row.publicState);
  await map(row.code, 'article', value.id, id(row.household), { status: value.status, kindOfArticle: value.kind });
}

async function resourcesAndSchedule() {
  const root = scope + '/calendar';
  for (const row of data.resources) await record('resource', row, async () => {
    const token = host(row.household);
    const get = async () => (await list(root + '/resources', token)).items.find(x => x.code === row.code);
    let value = await get();
    if (!value) {
      await once(row.code + '/create', () => api(root + '/resources', token, row.payloadDraft), get);
      value = await get();
    }
    assert.equal(value.code, row.code);
    await map(row.code, 'resource', value.id, id(row.household));
  });
  for (const row of data.slots) {
    const start = local(row.offsetDay, row.startLocal);
    const endsAt = new Date(asTime(start) + row.durationMinutes * 60000).toISOString();
    if (asTime(start) <= Date.now()) {
      block('slot', row.code, 'Khung bắt đầu trong quá khứ theo đồng hồ lịch và MySQL. Giữ trong thiết kế; không dịch ngày âm sang tương lai.');
      continue;
    }
    if (!state.entities[row.service]) { block('slot', row.code, 'Dịch vụ chưa ánh xạ'); continue; }
    if (row.preparePhase === 'AFTER_APPROVAL_ONLY') { block('slot', row.code, 'Để nguyên dịch vụ đang chờ duyệt'); continue; }
    await record('slot', row, async () => {
      const token = host(row.household), serviceId = id(row.service), placeId = id(row.place);
      const assignments = data.assignments.filter(item => item.slot === row.code).map(item => ({
        ...item.payloadDraft, resourceId: id(item.resource),
        rules: item.rules.map(({ offer, ...rule }) => ({ ...rule, offerId: id(offer) })),
      }));
      const existing = async allowReconciliation => {
        const page = await list(root + '/slots?' + new URLSearchParams({
          from: local(row.offsetDay, '00:00'), to: local(row.offsetDay + 1, '00:00'), serviceId, placeId,
        }), token);
        const value = page.items.find(x => asTime(x.startsAt) === asTime(start));
        return value ?? (allowReconciliation && page.total === page.items.length ? confirmedAbsent : undefined);
      };
      const offers = row.offers.map(code => ({ offerId: id(code) }));
      let value = await existing(false);
      if (!value) {
        await once(row.code + '/create', () => api(root + '/slots', token, {
          ...row.payloadDraft, serviceId, placeId, startsAt: start, endsAt,
          offers, assignments,
        }), () => existing(true));
        value = await existing(false);
      }
      assert.equal(value.personCapacity, row.payloadDraft.personCapacity);
      assert.equal(value.salesStatus, row.payloadDraft.salesStatus);
      assert.equal(asTime(value.endsAt), asTime(endsAt));
      await map(row.code, 'slot', value.id, id(row.household), { startsAt: value.startsAt, salesStatus: value.salesStatus,
        personCapacity: value.personCapacity, assignmentCount: assignments.length });
      for (const assignment of data.assignments.filter(item => item.slot === row.code)) {
        selectedIds.add(assignment.code);
      }
    });
  }
  for (const row of data.blocks) await record('block', row, async () => {
    const token = host(row.household), startsAt = local(row.fromDay, row.fromLocal), endsAt = local(row.toDay, row.toLocal);
    const filter = row.room ? { roomId: id(row.room) } : { resourceId: id(row.resource) };
    const get = async () => (await list(root + '/blocks?' + new URLSearchParams({
      from: local(row.fromDay, '00:00'), to: local(row.toDay + 1, '00:00'), ...filter,
    }), token)).items.find(x => asTime(x.startsAt) === asTime(startsAt) && x.reason === row.reason);
    let value = await get();
    if (!value) {
      await once(row.code + '/create', () => api(root + '/blocks', token, { ...filter, startsAt, endsAt, quantity: row.quantity, reason: row.reason }), get);
      value = await get();
    }
    await map(row.code, 'block', value.id, id(row.household));
  });
}

try {
  for (const row of data.accounts.filter(x => x.role !== 'ADMIN')) await record('account', row, () => account(row));
  for (const row of data.categories) await record('category', row, async () => {
    const get = async () => (await list('/admin/categories?kind=' + row.payloadDraft.kind, admin)).items.find(x => x.code === row.code);
    let value = await get();
    if (!value) {
      await once(row.code + '/create', () => api('/admin/categories', admin, row.payloadDraft), get);
      value = await get();
    }
    assert.equal(value.kind, row.payloadDraft.kind);
    assert.equal(value.isActive, true);
    await map(row.code, 'category', value.id, null, { categoryKind: value.kind });
  });
  for (const row of data.households) await record('household', row, () => admit(row));
  for (const row of data.places) {
    if (row.household === 'H11') { block('place', row.code, 'Điểm đề xuất nằm trong hồ sơ đang chờ duyệt'); continue; }
    await record('place', row, () => catalog('place', row, row.payloadDraft));
  }
  for (const row of data.rooms) await record('room', row, () => catalog('room', row, { ...row.payloadDraft, placeId: id(row.place) }));
  for (const row of data.services) await record('service', row, async () => {
    const [first, ...extra] = data.offers.filter(offer => offer.service === row.code);
    const value = await catalog('service', row, { ...row.payloadDraft, defaultPlaceId: id(row.place),
      categoryId: id(row.categoryCode), initialOffer: first.payloadDraft, extraOffers: extra.map(offer => offer.payloadDraft) });
    for (const offer of [first, ...extra]) {
      const saved = value.offers.find(item => item.name === offer.payloadDraft.name &&
        item.pricingType === offer.payloadDraft.pricingType && Number(item.unitPriceVnd) === offer.payloadDraft.unitPriceVnd);
      assert.ok(saved, 'Offer thiếu ' + offer.code);
      assert.equal(Number(saved.unitPriceVnd), offer.payloadDraft.unitPriceVnd);
      const addons = saved.addons ?? [];
      assert.deepEqual(addons.map(item => [item.key, Number(item.unitPriceVnd)]),
        (offer.payloadDraft.addons ?? []).map(item => [item.key, item.unitPriceVnd]));
      await map(offer.code, 'offer', saved.id, id(row.household), { serviceId: id(row.code), priceVnd: Number(saved.unitPriceVnd), menus: addons.length });
    }
  });
  for (const row of data.products) await record('product', row, () => catalog('product', row,
    { ...row.payloadDraft, details: { ...row.payloadDraft.details, categoryId: id(row.categoryCode) } }));
  for (const row of data.articles) await record('article', row, () => article(row));
  for (const row of data.households.filter(x => x.publicState === 'APPROVED')) await record('cooperation', row, () => cooperate(row));
  for (const row of data.banners) block('banner', row.code, 'Thiếu ảnh đúng bối cảnh có quyền và URL HTTPS cho vị trí banner.');
  if (!process.argv.includes('--catalog-only')) await resourcesAndSchedule();
  for (const route of ['households', 'places', 'rooms', 'services', 'products', 'articles']) {
    try { result.checks['public/' + route] = { total: (await list('/public/' + route)).total }; }
    catch (error) { result.checks['public/' + route] = { status: 'BLOCKED', reason: error.message }; }
  }
  result.checks.scheduleAssignments = selectedIds.size;
  if (process.argv.includes('--operations')) {
    await seedOperations({ data, api, list, host, tokens, admin, id, day, local, key, once, map, state, result, block, record });
  }
} finally {
  await persistResult();
  console.log(JSON.stringify({ mapped: Object.keys(state.entities).length, failures: result.failures.length, blocked: result.blocked.length }));
}
