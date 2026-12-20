import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { atomicJson, readJson } from './runtime.mjs';
import { localDay, output, standardDemo } from './final-api.mjs';

const { identity, checkpoint, api, tokenFor, data, admin } = await standardDemo();
const local = (offset, time) => localDay(identity.day, offset) + 'T' + time + ':00+07:00';
const ids = checkpoint.entities;
const tokens = {};
const status = {};
const owner = key => tokens[data.households.find(h => h.code === key).accountCode];
for (const row of data.accounts.filter(x => x.role !== 'ADMIN')) tokens[row.code] = await tokenFor(row.code);
const selected = /^\d+$/.test(ids.H11.id);
assert.ok(selected);
const { profile } = await api('/households/me', owner('H11'));
assert.equal(profile.status, 'PENDING');
assert.ok(profile.details.initialPlaceName);
assert.ok(!(await api('/public/households?pageSize=100')).items.some(x => x.id === ids.H11.id));
for (const code of ['H09', 'H10', 'H12']) status[code] = await api('/households/me/cooperation', owner(code));
assert.deepEqual([status.H09.status, status.H10.status, status.H12.status], ['EXPIRING', 'EXPIRED', 'NOT_ACTIVATED']);
const fromTo = new URLSearchParams({ from: local(-41, '00:00'), to: local(21, '00:00'), pageSize: '100' });
const ownedSlots = new Map();
const articles = [];
for (const household of data.households.filter(h => h.code !== 'H11')) {
  const token = owner(household.code);
  const response = await api('/households/me/calendar/slots?' + fromTo, token);
  assert.equal(response.total, response.items.length);
  for (const row of response.items) ownedSlots.set(row.id, { ...row, ownerCode: household.code });
  const returned = await api('/households/me/articles?pageSize=100', token);
  for (const draft of data.articles.filter(row => row.household === household.code)) {
    const row = returned.items.find(x => x.id === ids[draft.code]?.id);
    assert.ok(row && row.title === draft.payloadDraft.title && row.body === draft.payloadDraft.body);
    assert.equal(row.status, draft.publicState);
    assert.equal(row.kind, draft.payloadDraft.kind);
    assert.ok(row.body.length > 100 && !/chủ đề biên tập dự kiến|lorem ipsum|placeholder/i.test(row.body));
    articles.push({ code: draft.code, id: row.id, state: row.status, kind: row.kind, source: draft.editorialSource });
  }
}
assert.equal(articles.length, 16);
const uncertainty = Object.entries(checkpoint.commands).filter(([, v]) => v.status === 'uncertain').map(([code]) => code);
const prior = (await readJson(output('validation-runtime.json'))).mapped;
for (const [code, previous] of Object.entries(prior)) {
  assert.deepEqual([ids[code]?.id, ids[code]?.owner, ids[code]?.kind], [previous.id, previous.owner, previous.kind]);
}

const slots = data.slots.map(row => {
  const startsAt = local(row.offsetDay, row.startLocal), endsAt = local(row.offsetDay, row.endLocal);
  const household = data.households.find(x => x.code === row.household);
  const service = data.services.find(x => x.code === row.service);
  const assignments = data.assignments.filter(x => x.slot === row.code);
  const actual = ids[row.code];
  const existing = ownedSlots.get(actual?.id);
  const runtimeCooperation = status[row.household]?.status ?? household.cooperationTarget;
  const eligible = !actual && Date.parse(startsAt) > Date.now() &&
    ['ACTIVE', 'EXPIRING'].includes(runtimeCooperation) && service.publicState === 'APPROVED' &&
    row.preparePhase !== 'AFTER_APPROVAL_ONLY';
  let reason = '';
  if (existing) {
    assert.equal(existing.ownerCode, row.household);
    assert.deepEqual([existing.serviceId, existing.placeId], [ids[row.service].id, ids[row.place].id]);
    assert.equal(Date.parse(existing.startsAt), Date.parse(startsAt));
    assert.equal(Date.parse(existing.endsAt), Date.parse(startsAt) + row.durationMinutes * 60000);
    assert.equal(existing.personCapacity, row.payloadDraft.personCapacity);
  } else if (actual) throw new Error('Không tìm được slot đã ghi checkpoint: ' + row.code);
  else if (row.household === 'H10') reason = 'Hợp tác EXPIRED; bộ lịch lịch sử giữ ngoài schema chuẩn.';
  else if (row.preparePhase === 'AFTER_APPROVAL_ONLY') reason = 'Dịch vụ chờ duyệt hoặc chưa đủ điều kiện mở bán; giữ H12 theo thiết kế.';
  else if (Date.parse(startsAt) <= Date.now()) reason = 'Giờ bắt đầu đã qua theo clock lịch và MySQL. Chỉ tái tạo bằng nhánh đã kiểm chứng.';
  else if (!eligible) reason = 'Hộ chưa kích hoạt hợp tác; giữ trạng thái hiện tại.';
  else reason = 'Khung đủ điều kiện cần nạp và xác minh.';
  return { code: row.code, household: row.household, service: row.service, serviceName: service.payloadDraft.title,
    window: row.window, cooperation: runtimeCooperation, approval: service.publicState, startsAt, endsAt,
    resources: assignments.map(x => x.resource).join(', '), state: existing ? 'PASS API' : eligible ? 'PENDING' : 'BLOCKED',
    apiId: actual?.id ?? '', reason, next: eligible ? 'Nạp ở schema chuẩn' : existing ? '' : 'Giữ ở nhánh thử hoặc chờ điều kiện' };
});
const eligibleSlots = slots.filter(slot => slot.state === 'PENDING');
assert.equal(eligibleSlots.length, 0, 'Điều kiện đã đổi. Cần xác minh các slot PENDING trước khi nạp.');
const bookingRows = [];
const followupProof = await readJson(output('validation-final-proof.json'));
const branchCases = { BKD022: { status: 'PASS theo nhánh', reference: 'validation-proof-branch.json' },
  ...Object.fromEntries(Object.entries(followupProof.cases).map(([code, item]) =>
    [code, { status: item.status, reference: 'validation-final-proof.json' }])) };
const bookingPrerequisites = {
  IN_SERVICE: 'Cần tới thời điểm sử dụng và xác thực khách đến trong nhánh.',
  PARTIAL: 'Cần bắt đầu phục vụ, ghi số khách thực phục vụ và các hạng mục chưa đủ.',
  COMPLETED_REVIEW: 'Cần kết thúc dịch vụ, xác nhận kết quả rồi thực hiện biến thể đánh giá.',
  SUPPLEMENT: 'Cần đơn đang phục vụ và hạng mục bổ sung khả dụng.',
  DISPUTE: 'Cần kết quả phục vụ để mở tranh chấp và thực thi đúng quyết định mẫu.',
  PAYOUT_MOCK: 'Cần đủ điều kiện quyết toán, lập lệnh và đối soát Mock đúng mốc.',
  REJECT_OR_EXPIRE: 'Cần chuyển đồng hồ trong nhánh để giữ nguyên cửa sổ của các đơn chuẩn.',
};
for (const row of data.cases) {
  const actual = ids[row.code];
  if (!actual) {
    const proof = branchCases[row.code];
    bookingRows.push({ code: row.code, household: row.household, customer: row.customer, fixture: row.fixture,
      status: 'BLOCKED', designedVariant: row.variant, branchStatus: proof?.status ?? 'NOT RUN',
      branchEvidence: proof?.reference ?? '', reason: bookingPrerequisites[row.fixture] });
    continue;
  }
  const route = '/admin/bookings/' + actual.id;
  const [operator, host, guest] = await Promise.all([api(route, admin),
    api('/households/me/bookings/' + actual.id, owner(row.household)),
    row.customer ? api('/bookings/' + actual.id, tokens[row.customer]) : null]);
  for (const view of [host, guest].filter(Boolean)) {
    assert.deepEqual([view.booking.id, view.booking.householdId, view.booking.referenceCode, view.booking.totalVnd, view.booking.status],
      [operator.booking.id, ids[row.household].id, operator.booking.referenceCode, operator.booking.totalVnd, operator.booking.status]);
  }
  bookingRows.push({ code: row.code, household: row.household, customer: row.customer, fixture: row.fixture,
    status: 'PASS API', designedVariant: row.variant,
    bookingId: actual.id, reference: operator.booking.referenceCode, state: operator.booking.status,
    orderSource: operator.booking.source, totalVnd: operator.booking.totalVnd, earlierState: actual.state });
}
const mediaRows = await readJson(new URL('../task2-data-design/data/media-shot-list.json', import.meta.url));
const known = await readJson(output('media-manifest.json'));
const mediaGroups = {
  HOUSEHOLD: 'Hộ dân', PLACE: 'Điểm phục vụ', ROOM: 'Phòng', PRODUCT: 'Đặc sản', ARTICLE: 'Bài viết', BANNER: 'Banner',
};
const serviceGroups = {
  N2_DINING_HOME: 'Ẩm thực', N2_DINING_MENU: 'Ẩm thực', N2_EXPERIENCE_GARDEN: 'Trải nghiệm',
  N2_EXPERIENCE_CRAFT: 'Trải nghiệm', N2_EXPERIENCE_CULTURE: 'Trải nghiệm', N2_PACKAGE_SESSION: 'Gói một suất',
  N2_SUPPORT_SESSION: 'Dịch vụ bổ trợ',
};
const media = mediaRows.map(row => {
  const asset = known.find(x => x.code === row.code);
  const group = mediaGroups[row.entityKind] ?? serviceGroups[data.services.find(x => x.code === row.entity)?.categoryCode];
  assert.ok(group, row.code);
  const found = asset?.publication === 'BANNER_CONTEXT_ONLY' ? 'PASS API' : asset?.file ? 'EDITORIAL_ONLY' : 'BLOCKED';
  const action = found === 'BLOCKED'
    ? (row.entityKind === 'BANNER' ? 'Cung cấp ảnh đúng chủ đề, quyền sử dụng và URL HTTPS.'
      : row.entityKind === 'ARTICLE' ? 'Cung cấp ảnh đúng chủ đề và quyền dùng cho hồ sơ biên tập.'
        : 'Cung cấp ảnh của đúng chủ thể, tên tác giả và biên bản/giấy phép; xin phép người nhận diện được.')
    : found === 'PASS API' ? 'Nguồn HTTPS và quyền đã đối chiếu.' : 'Giữ cho biên tập; bài viết chưa có API ảnh.';
  return { code: row.code, entity: row.entity, household: row.household ?? '', group,
    priority: ['H01', 'H05'].includes(row.household) ? 'Cao' : 'Theo danh mục',
    role: row.role, ratio: row.aspectRatio, shot: row.intendedUse, status: found, next: action };
});
const csv = (rows, filename) => {
  const keys = [...new Set(rows.flatMap(Object.keys))];
  const safe = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  return writeFile(output(filename + '.csv'), '\uFEFF' + keys.join(',') + '\r\n' +
    rows.map(row => keys.map(key => safe(row[key])).join(',')).join('\r\n') + '\r\n', 'utf8');
};
await Promise.all([csv(slots, 'final-slot-register'), csv(bookingRows, 'final-booking-register'), csv(media, 'final-media-register')]);
await atomicJson(output('validation-final-reconcile.json'), { identity, mode: 'READ_ONLY_RECONCILIATION',
  catalogWrites: 0, bookingWrites: 0, scheduleWrites: 0, confirmedExistingMappings: Object.keys(prior).length,
  unresolvedCommands: uncertainty, slotExisting: ownedSlots.size, slotEligible: eligibleSlots.length,
  bookingsExisting: bookingRows.filter(x => x.bookingId).length, articles,
  householdStates: { H09: status.H09.status, H10: status.H10.status, H11: profile.status, H12: status.H12.status },
  uncreatedPlace: { code: 'H11-P01', keptOnApplication: true, name: profile.details.initialPlaceName },
  mediaCounts: Object.fromEntries(['BLOCKED', 'EDITORIAL_ONLY', 'PASS API'].map(x => [x, media.filter(r => r.status === x).length])),
});
console.log(JSON.stringify({ slots: ownedSlots.size, books: bookingRows.filter(x => x.bookingId).length, articles: articles.length,
  media: media.length, eligibleSlots: eligibleSlots.length, uncertain: uncertainty }));
