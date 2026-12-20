import assert from 'node:assert/strict';
import { atomicJson, digest, readJson } from './runtime.mjs';
import { checkpointUrl, localDay, output, standardDemo } from './final-api.mjs';

const { api, data, checkpoint, identity, admin } = await standardDemo();
const code = 'BN01';
const image = {
  code: code + '-IMG01',
  entity: code,
  subject: 'Kênh 3, vùng Trà Vinh cũ, minh họa cảnh quan vùng',
  author: 'Phuc Tran Hoang',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:K%C3%AAnh_3_-_panoramio.jpg',
  originalUrl: 'https://upload.wikimedia.org/wikipedia/commons/9/9e/K%C3%AAnh_3_-_panoramio.jpg',
  imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9e/K%C3%AAnh_3_-_panoramio.jpg/960px-K%C3%AAnh_3_-_panoramio.jpg',
  license: 'CC BY-SA 3.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  sha256: 'a0445f93f54278a4ce2ba97d8367e26abff21b8c43d6bcd0d468361a0fa1bb59',
  sourceSha256: 'ccc339345e6b431106e4e188addfa7256a10ceee24f7768282ac27090d0390d2',
  width: 960, height: 540,
  checkedOn: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()),
  label: 'Ảnh thật, minh họa vùng; không phải điểm đón',
  changes: 'Thumbnail 960 × 540 do Wikimedia cung cấp, giữ tỷ lệ; không chỉnh ảnh gốc.',
};
const source = await fetch(image.imageUrl, { signal: AbortSignal.timeout(14000), redirect: 'error',
  headers: { 'user-agent': 'NepCommunityTourism-Task2/1.0 (license review)' } });
assert.equal(source.status, 200);
assert.match(source.headers.get('content-type'), /^image\/jpeg/);
const bytes = Buffer.from(await source.arrayBuffer());
assert.equal(digest(bytes), image.sha256);
assert.ok(bytes.length < 300000);
const record = data.banners.find(x => x.code === code);
const at = value => {
  const [, offset, hhmm] = /^D\+([0-9]+) ([0-9:]+) \+07:00$/.exec(value);
  return new Date(localDay(identity.day, Number(offset)) + 'T' + hhmm + ':00+07:00').toISOString();
};
const payload = {
  ...record.payloadDraft,
  body: 'Cảnh quan vùng Trà Vinh cũ. Kênh 3 · Phuc Tran Hoang · CC BY-SA 3.0 · https://creativecommons.org/licenses/by-sa/3.0/ · ảnh thu nhỏ.',
  imageUrl: image.imageUrl, startsAt: at(record.timeWindow.start), endsAt: at(record.timeWindow.end),
};
const route = '/admin/home-banners';
const get = async () => {
  const page = await api(route + '?pageSize=100', admin);
  const matches = page.items.filter(x => x.title === payload.title);
  assert.ok(matches.length < 2);
  assert.equal(page.total, page.items.length);
  return matches[0];
};
let banner = await get();
const commands = checkpoint.commands;
const operation = code + '/banner-create';
let submitted = 0;
if (!banner) {
  assert.notEqual(commands[operation]?.status, 'done', 'Existing banner disappeared');
  commands[operation] = { status: 'uncertain' };
  await atomicJson(checkpointUrl, checkpoint);
  await api(route, admin, payload);
  submitted++;
  banner = await get();
}
assert.ok(banner);
for (const field of Object.keys(payload)) assert.equal(banner[field], payload[field], field);
if (checkpoint.entities[code]) assert.equal(checkpoint.entities[code].id, banner.id);
checkpoint.entities[code] = { kind: 'banner', id: banner.id, owner: null, status: 'ACTIVE' };
commands[operation] = { status: 'done', result: { id: banner.id } };
await atomicJson(checkpointUrl, checkpoint);
const visible = (await api('/public/home-banners')).items.some(x => x.id === banner.id && x.imageUrl === image.imageUrl && x.target === 'places');
assert.equal(visible, Date.now() >= Date.parse(banner.startsAt) && Date.now() < Date.parse(banner.endsAt));
const prior = (await readJson(output('media-manifest.json'))).filter(x => x.code !== image.code);
prior.push({ ...image, publication: 'BANNER_CONTEXT_ONLY', bytes: bytes.length });
await atomicJson(output('media-manifest.json'), prior);
await atomicJson(output('validation-banners.json'), {
  identity, results: data.banners.map(x => x.code === code
    ? { code, status: 'PASS API', ...banner, visible, imageSha256: image.sha256 }
    : { code: x.code, status: 'BLOCKED', target: x.payloadDraft.target, order: x.payloadDraft.order,
      startsAt: at(x.timeWindow.start), endsAt: at(x.timeWindow.end), active: false,
      reason: 'Chưa có ảnh đúng chủ thể với quyền sử dụng và URL HTTPS đã xác minh.' }),
  submitted,
});
console.log(JSON.stringify({ code, id: banner.id, visible, submitted, bytes: bytes.length }));
