import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { atomicJson, digest, readJson, source } from '../task2-data-implementation/runtime.mjs';
import { localDay, standardDemo } from '../task2-data-implementation/final-api.mjs';

const root = new URL('./', import.meta.url);
const task2 = new URL('../task2-data-implementation/', root);
const evidence = name => new URL('evidence/' + name, root);
const sharp = createRequire(new URL('backend/package.json', source))('sharp');
const { identity, api, data, checkpoint, tokenFor, admin } = await standardDemo();
const id = code => checkpoint.entities[code].id;
const before = await readJson(new URL('validation-final-reconcile.json', task2));
assert.deepEqual(before.identity, identity);
const precise = await readJson(new URL('validation-runtime.json', task2));
const f1 = { identity, differences: [], changes: [], assets: [], availability: [], counts: {} };
const allowWrite = process.argv.includes('--apply');
const localDate = date => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
const thisDay = localDate(new Date());

const wiki = 'https://commons.wikimedia.org/wiki/File:';
const uploads = 'https://upload.wikimedia.org/wikipedia/commons/';
const pitaya = 'A_pitaya_farm,_%C4%90%E1%BB%A9c_M%E1%BB%B9,_C%C3%A0ng_Long,_Tr%C3%A0_Vinh.jpg';
const plans = [
  { code: 'BN04-IMG01', title: 'Vườn thanh long ở Đức Mỹ, vùng Trà Vinh cũ', author: 'TUIBAJAVE',
    license: '4.0', page: pitaya,
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/' + pitaya + '/960px-' + pitaya,
    sourceSha256: 'daf404c0bab558c200d71df82495c9f1f7113b216f007fd80bfe6e30a93860c3', use: 'BANNER_CONTEXT_ONLY' },
  { code: 'AR13-IMG01', title: 'Bảo tàng Văn hóa dân tộc Khmer, ảnh chụp 2013', author: 'Bùi Thụy Đào Nguyên',
    license: '3.0', page: 'B%E1%BA%A3o_t%C3%A0ng_Khmer_%E1%BB%9F_Tr%C3%A0_Vinh.jpg',
    url: uploads + '8/8b/B%E1%BA%A3o_t%C3%A0ng_Khmer_%E1%BB%9F_Tr%C3%A0_Vinh.jpg',
    sourceSha256: '202d37b0c109c6750919b1f5476dc3cfa2bc878fe1cc4432f0d18e70b5f1f305', use: 'EDITORIAL_ONLY' },
  { code: 'AR15-IMG01', title: 'Chợ Trà Vinh nhìn qua kênh, ảnh chụp 2013', author: 'Bùi Thụy Đào Nguyên',
    license: '3.0', page: 'Ch%E1%BB%A3_Tr%C3%A0_Vinh.jpg', url: uploads + '6/68/Ch%E1%BB%A3_Tr%C3%A0_Vinh.jpg',
    sourceSha256: 'c7b01be3c96c344dd7d845a60f4a98f333ea441a554a0d6df756a1b39a43d0cd', use: 'EDITORIAL_ONLY' },
];
const license = version => 'https://creativecommons.org/licenses/by-sa/' + version + '/';
const sha = bytes => digest(bytes);
const download = async url => {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(24000),
    headers: { 'user-agent': 'NepCommunityTourism-F1/1.0 (licensed media review)' } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^image\/jpeg/);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.ok(bytes.length < 6_000_000);
  return bytes;
};
const signature = async bytes => {
  const value = await sharp(bytes).removeAlpha().greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  let bits = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    bits = (bits << 1n) | BigInt(value[y * 9 + x] > value[y * 9 + x + 1]);
  }
  return bits.toString(16).padStart(16, '0');
};
await mkdir(new URL('evidence/editorial/', root), { recursive: true });
for (const art of await readJson(new URL('media-manifest.json', task2))) {
  const bytes = art.file ? await readFile(new URL(art.file, task2)) : await download(art.imageUrl);
  assert.equal(sha(bytes), art.sha256);
  const { format, height, width } = await sharp(bytes).metadata();
  assert.deepEqual([width, height], [art.width, art.height]);
  f1.assets.push({ ...art, file: art.file ? '../task2-data-implementation/' + art.file : undefined,
    format, aspect: width / height, check: 'PASS', dHash: await signature(bytes) });
}
for (const plan of plans) {
  const downloaded = await download(plan.url);
  assert.equal(sha(downloaded), plan.sourceSha256, 'Source derivative drift: ' + plan.code);
  const file = plan.use === 'EDITORIAL_ONLY' ? 'evidence/editorial/' + plan.code + '.webp' : undefined;
  const bytes = file ? await sharp(downloaded).resize({ width: 1120 }).webp({ quality: 83, effort: 5 }).toBuffer() : downloaded;
  const { format, width, height } = await sharp(bytes).metadata();
  assert.ok(bytes.length >= 100000 && bytes.length <= 300000);
  if (file) await writeFile(new URL(file, root), bytes);
  f1.assets.push({ code: plan.code, subject: plan.title, author: plan.author, sourceUrl: wiki + plan.page,
    downloadedUrl: plan.url, sourceSha256: plan.sourceSha256, license: 'CC BY-SA ' + plan.license,
    licenseUrl: license(plan.license), file, publication: plan.use, sha256: sha(bytes), width, height, format,
    aspect: width / height, bytes: bytes.length, dHash: await signature(bytes), check: 'PASS',
    changes: file ? 'Thu nhỏ và chuyển WebP, giữ bố cục.' : 'Ảnh thu nhỏ của Wikimedia, JPEG.' });
}
assert.equal(new Set(f1.assets.map(x => x.sha256)).size, f1.assets.length);
f1.similarity = [];
for (let i = 0; i < f1.assets.length; i++) for (const b of f1.assets.slice(i + 1)) {
  const a = f1.assets[i];
  const differences = (BigInt('0x' + a.dHash) ^ BigInt('0x' + b.dHash)).toString(2).replaceAll('0', '').length;
  f1.similarity.push({ assets: [a.code, b.code], hammingDistance: differences });
}
assert.ok(f1.similarity.every(row => row.hammingDistance > 5), 'Candidate photos may be perceptually similar');

const bannerRoute = '/admin/home-banners';
const bannerMatches = async title => {
  const { items } = await api(bannerRoute + '?pageSize=100', admin);
  const matches = items.filter(row => row.title === title);
  assert.ok(matches.length <= 1);
  return matches[0];
};
const banner = data.banners.find(row => row.code === 'BN04');
const photo = plans[0];
const instant = value => {
  const [, offset, time] = /^D\+(\d+) (\d{2}:\d{2}) \+07:00$/.exec(value);
  return new Date(localDay(identity.day, Number(offset)) + 'T' + time + ':00+07:00').toISOString();
};
const bannerPayload = { ...banner.payloadDraft, startsAt: instant(banner.timeWindow.start), endsAt: instant(banner.timeWindow.end),
  imageUrl: photo.url, body: 'Trải nghiệm và gói một buổi trong bộ mô phỏng. Ảnh cảnh quan vùng Đức Mỹ: TUIBAJAVE · CC BY-SA 4.0 · https://creativecommons.org/licenses/by-sa/4.0/ · ảnh thu nhỏ.' };
let liveBanner = await bannerMatches(bannerPayload.title);
let bannerPosts = 0;
if (!liveBanner && allowWrite) {
  await api(bannerRoute, admin, bannerPayload);
  bannerPosts = 1;
  liveBanner = await bannerMatches(bannerPayload.title);
}
if (liveBanner) for (const key of Object.keys(bannerPayload)) assert.equal(liveBanner[key], bannerPayload[key]);
const publicBanners = (await api('/public/home-banners')).items;
f1.banners = [];
for (const d of data.banners) {
  const row = d.code === 'BN04' ? liveBanner : await bannerMatches(d.payloadDraft.title);
  f1.banners.push({ code: d.code, state: row ? (publicBanners.some(x => x.id === row.id) ? 'VISIBLE' : 'SCHEDULED') : 'BLOCKED',
    id: row?.id, order: d.payloadDraft.order, target: d.payloadDraft.target, startsAt: row?.startsAt, endsAt: row?.endsAt,
    active: row?.active ?? false, reason: row ? null : 'Thiếu ảnh đúng chủ thể, quyền sử dụng và URL HTTPS đã xác nhận.' });
}
f1.changes.push({ object: 'BN04', operation: bannerPosts ? 'POST' : liveBanner ? 'REUSED' : 'NOT RUN', id: liveBanner?.id });

const owner = async household => tokenFor(data.households.find(row => row.code === household).accountCode);
const h05 = await owner('H05');
const path = '/households/me/services/' + id('H05-S05');
let svc = await api(path, h05);
const original = data.services.find(row => row.code === 'H05-S05').payloadDraft.title;
const corrected = original.replace(/ mô phỏng \(mô phỏng\)$/u, ' (mô phỏng)');
assert.notEqual(corrected, original);
const offersBefore = svc.offers;
const previousRevisionId = svc.service.publishedRevisionId;
assert.ok([original, corrected].includes(svc.publishedProfile.title));
assert.equal(svc.service.householdId, id('H05'));
const wasOriginal = svc.publishedProfile.title === original;
if (wasOriginal && allowWrite) {
  const draft = svc.profile;
  assert.ok([original, corrected].includes(draft.title));
  if (draft.status === 'APPROVED') {
    const { body, defaultPlaceId, defaultDurationMinutes, details, revisionId, version, categoryId } = draft;
    svc = await api(path + '/profile', h05, { title: corrected, body, defaultPlaceId, defaultDurationMinutes,
      details, revisionId, version, categoryId }, 'PUT');
  }
  assert.equal(svc.profile.title, corrected);
  const { revisionId, version, status } = svc.profile;
  if (status === 'DRAFT') await api(path + '/submissions', h05, { revisionId, version, offersToken: svc.offersToken });
  const pending = await api('/admin/service-submissions/' + revisionId, admin);
  assert.equal(pending.profile.status, 'PENDING');
  assert.equal(pending.profile.title, corrected);
  await api('/admin/service-submissions/' + revisionId + '/review', admin, { version, decision: 'APPROVED' });
  svc = await api(path, h05);
  assert.equal(svc.publishedProfile.title, corrected);
}
const offerSignature = rows => rows.map(x => [x.id, x.pricingType, x.unitPriceVnd, x.mealMode, x.addons]).sort();
assert.deepEqual(offerSignature(svc.offers), offerSignature(offersBefore));
f1.changes.push({ object: 'H05-S05', operation: wasOriginal && allowWrite ? 'REVISION_APPROVED' : wasOriginal ? 'NOT RUN' : 'REUSED',
  before: original, after: svc.publishedProfile.title, previousRevisionId, revisionId: svc.service.publishedRevisionId,
  offersUntouched: true });

f1.households = {};
for (const code of ['H09', 'H10', 'H11', 'H12']) {
  const token = await owner(code);
  const row = code === 'H11' ? (await api('/households/me', token)).profile : await api('/households/me/cooperation', token);
  f1.households[code] = row.status;
}
assert.deepEqual(f1.households, before.householdStates);
for (const [name, total] of Object.entries({ households: 12, places: 17, rooms: 16, services: 60, offers: 63, menu: 27, products: 20, articles: 16 })) {
  const records = data[name];
  assert.ok(Array.isArray(records));
  const observed = records.filter(x => checkpoint.entities[x.code] || name === 'menu');
  assert.equal(observed.length, total);
  f1.counts[name] = observed.length;
  if (name !== 'offers' && name !== 'menu') {
    const descriptions = new Map();
    for (const row of observed) {
      const { title, body } = row.payloadDraft;
      if (!title || typeof body !== 'string') continue;
      if (/lorem ipsum|placeholder|chủ đề biên tập dự kiến|^test$/i.test(title + '\n' + body)) f1.differences.push({ code: row.code, type: 'PLACEHOLDER' });
      if (!/mô phỏng/iu.test(title + body)) f1.differences.push({ code: row.code, type: 'SIMULATION_LABEL_REVIEW' });
      if (descriptions.has(body)) f1.differences.push({ code: row.code, type: 'EXACT_BODY_REPEAT', earlier: descriptions.get(body) });
      descriptions.set(body, row.code);
      if (name === 'rooms') assert.ok(row.payloadDraft.maxGuests > 0 && row.payloadDraft.nightlyPriceVnd > 0);
      if (name === 'services') assert.ok(row.payloadDraft.defaultDurationMinutes > 0 && checkpoint.entities[row.place]);
    }
  }
}
const publicMatchers = { households: 11, places: 17, rooms: 16, services: 59, products: 19, articles: 14 };
const publicRecords = {};
f1.publicCounts = Object.fromEntries(await Promise.all(Object.entries(publicMatchers).map(async ([key, count]) => {
  const found = await api('/public/' + key + '?pageSize=100');
  assert.equal(found.total, count);
  publicRecords[key] = found.items;
  return [key, found.total];
})));
f1.recordAudit = [];
const compare = (code, field, observed, expected) => {
  if (observed !== expected) f1.differences.push({ code, field, type: 'API_FIELD_DIFF', observed, expected });
};
const offers = new Map();
for (const [key, list] of Object.entries(publicRecords)) {
  for (const expected of data[key]) {
    const actual = list.find(row => row.id === checkpoint.entities[expected.code]?.id);
    if (expected.publicState !== 'APPROVED') {
      assert.ok(!actual, expected.code + ' should not be public');
      continue;
    }
    assert.ok(actual, expected.code + ' should be public');
    const d = expected.payloadDraft;
    compare(expected.code, 'title', actual.title, expected.code === 'H05-S05' ? svc.publishedProfile.title : d.title);
    compare(expected.code, 'body', actual.body, d.body);
    if (expected.household) compare(expected.code, 'householdId', actual.householdId, id(expected.household));
    if (key === 'rooms') {
      for (const field of ['nightlyPriceVnd', 'maxGuests', 'checkInTime', 'checkOutTime']) compare(expected.code, field, actual[field], d[field]);
      compare(expected.code, 'placeId', actual.placeId, id(expected.place));
      for (const field of ['includedItems', 'excludedItems']) compare(expected.code, field, JSON.stringify(actual.terms[field]), JSON.stringify(d.terms[field]));
    }
    if (key === 'products') {
      compare(expected.code, 'referencePriceVnd', actual.referencePriceVnd, d.details.referencePriceVnd);
      compare(expected.code, 'priceUnit', actual.priceUnit, d.details.priceUnit);
    }
    if (key === 'places') {
      for (const field of ['locality', 'address']) compare(expected.code, field, actual.details[field], d.details[field]);
    }
    if (key === 'services') {
      compare(expected.code, 'defaultDurationMinutes', actual.defaultDurationMinutes, d.defaultDurationMinutes);
      compare(expected.code, 'category', actual.category.code, expected.categoryCode);
      compare(expected.code, 'placeId', actual.place.id, id(expected.place));
      for (const offer of actual.offers) offers.set(offer.id, offer);
    }
    f1.recordAudit.push({ code: expected.code, visibility: 'PUBLIC' });
  }
}
const h12 = await owner('H12');
const pendingService = await api('/households/me/services/' + id('H12-S02'), h12);
assert.equal(pendingService.profile.status, 'PENDING');
const pendingHousehold = (await api('/households/me', await owner('H11'))).profile;
const draftProduct = (await api('/households/me/products/' + id('H12-PR01'), h12)).profile;
assert.equal(draftProduct.status, 'DRAFT');
for (const [code, row, list] of [['H11', pendingHousehold, 'households'], ['H12-S02', pendingService.profile, 'services'],
  ['H12-PR01', draftProduct, 'products']]) {
  const d = data[list].find(item => item.code === code).payloadDraft;
  compare(code, 'title', row.title, d.title);
  compare(code, 'body', row.body, d.body);
  f1.recordAudit.push({ code, visibility: 'OWNER_ONLY' });
}
for (const offer of pendingService.offers) offers.set(offer.id, offer);
for (const expected of data.offers) {
  const found = offers.get(id(expected.code));
  assert.ok(found, expected.code);
  for (const field of ['name', 'pricingType', 'unitPriceVnd', 'minParticipants', 'maxParticipants']) {
    compare(expected.code, field, found[field], expected.payloadDraft[field]);
  }
  f1.recordAudit.push({ code: expected.code, visibility: expected.service === 'H12-S02' ? 'OWNER_ONLY' : 'PUBLIC' });
}
for (const expected of data.menu) {
  const actual = offers.get(id(expected.offer)).addons.find(row => row.key === expected.payloadDraft.key);
  assert.ok(actual, expected.code);
  for (const field of Object.keys(expected.payloadDraft)) compare(expected.code, field, actual[field], expected.payloadDraft[field]);
  f1.recordAudit.push({ code: expected.code, visibility: 'PUBLIC' });
}
for (const code of ['AR13', 'AR16']) {
  const draft = data.articles.find(x => x.code === code);
  const token = draft.household === 'H12' ? h12 : await owner(draft.household);
  const { items } = await api('/households/me/articles?pageSize=100', token);
  const row = items.find(x => x.id === id(code));
  assert.equal(row.status, draft.publicState);
  compare(code, 'body', row.body, draft.payloadDraft.body);
  f1.recordAudit.push({ code, visibility: 'OWNER_ONLY' });
}
assert.equal(f1.recordAudit.length, 231);
f1.galleryRequests = [];
for (const [kind, code] of [['households', 'H01'], ['households', 'H05'], ['rooms', 'H05-R01'],
  ['services', 'H05-S01'], ['products', 'H05-PR01'], ['places', 'H05-P01']]) {
  const route = '/public/' + kind + '/' + id(code) + '/images';
  const list = await api(route);
  const items = list.items ?? list.images;
  assert.ok(Array.isArray(items), route);
  f1.galleryRequests.push({ code, route, images: items.length, status: 'PASS API' });
}
const slots = await api('/households/me/calendar/slots?from=' +
  encodeURIComponent(thisDay + 'T00:00:00+07:00') + '&to=' +
  encodeURIComponent(localDay(thisDay, 12) + 'T23:59:59+07:00') + '&pageSize=100', h05);
const menuSlots = slots.items.filter(row => row.serviceId === id('H05-S01') && row.salesStatus === 'OPEN' && Date.parse(row.startsAt) > Date.now());
const customer = await tokenFor('G10');
for (const offset of [2, 3, 4, 5, 6, 7, 8]) {
  const checkInDate = localDay(thisDay, offset);
  const cart = { householdId: id('H05'), items: [{ kind: 'ROOM', roomId: id('H05-R01'), checkInDate,
    checkOutDate: localDay(thisDay, offset + 1), participants: 1 }] };
  try {
    const { quote } = await api('/bookings/quote', customer, cart);
    f1.availability.push({ code: 'H05-R01', checkInDate, totalVnd: quote.totalVnd, blockers: quote.blockers?.length ?? 0 });
    break;
  } catch (error) {
    if (error.code !== 'AVAILABILITY_CONFLICT') throw error;
    f1.availability.push({ code: 'H05-R01', checkInDate, state: error.code });
  }
}
f1.availability.push({ code: 'H05-S01', openFuture: menuSlots.map(row => ({ id: row.id, startsAt: row.startsAt })) });
f1.counts.slotsAtBaseline = before.slotExisting;
f1.counts.bookingsAtBaseline = before.bookingsExisting;
f1.counts.bookingsNow = (await api('/admin/bookings?pageSize=100', admin)).total;
assert.equal(f1.counts.bookingsNow, before.bookingsExisting);
f1.baselineMappingCount = Object.keys(precise.mapped).length;
f1.runAt = new Date().toISOString();
await atomicJson(evidence('f1-results.json'), f1);
console.log(JSON.stringify({ changes: f1.changes, counts: f1.counts, availability: f1.availability, issues: f1.differences.length }));
