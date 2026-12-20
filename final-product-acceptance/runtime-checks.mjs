import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { atomicJson, origin } from '../task2-data-implementation/runtime.mjs';
import { standardDemo, localDay } from '../task2-data-implementation/final-api.mjs';

const { api, identity, checkpoint, admin, tokenFor } = await standardDemo();
const id = code => checkpoint.entities[code].id;
const guest = await tokenFor('G10');
const otherGuest = await tokenFor('G15');
const host = await tokenFor('OWNER-H05');
const otherHost = await tokenFor('OWNER-H01');
const demoToday = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const windows = '?from=' + encodeURIComponent(demoToday + 'T00:00:00+07:00') +
  '&to=' + encodeURIComponent(localDay(demoToday, 30) + 'T00:00:00+07:00') + '&pageSize=20';
const bookingId = id('BKD010');
const report = { identity, runAt: new Date().toISOString(), checks: [], measurements: [] };

async function expected(label, route, auth, expectedCodes, body, method) {
  try {
    await api(route, auth, body, method);
    report.checks.push({ label, route, status: 'FAIL', reason: 'Expected request to be denied' });
  } catch (error) {
    report.checks.push({ label, route, http: error.status, code: error.code, expectedCodes,
      status: expectedCodes.includes(error.status) ? 'PASS API' : 'FAIL' });
  }
}
await expected('Visitor checks private booking', '/bookings/' + bookingId, null, [401]);
await expected('Other guest checks private booking', '/bookings/' + bookingId, otherGuest, [403, 404]);
await expected('Other household checks private booking', '/households/me/bookings/' + bookingId, otherHost, [403, 404]);
await expected('Other household checks finance ledger', '/households/me/bookings/' + bookingId + '/finance-ledger', otherHost, [403, 404]);
await expected('Guest opens Admin finance', '/admin/finance/receipts', guest, [403]);
await expected('Guest opens Admin bookings', '/admin/bookings', guest, [403]);
await expected('Missing public room', '/public/rooms/999999999', null, [404]);
await expected('Invalid headcount', '/bookings/quote', guest, [400, 422],
  { householdId: id('H05'), items: [{ kind: 'ROOM', roomId: id('H05-R01'), participants: -1 }] });
await expected('Invalid bearer is rejected', '/auth/me', 'invalid-test-token', [401]);
const permissions = await Promise.all([
  api('/bookings/' + bookingId, guest), api('/households/me/bookings/' + bookingId, host), api('/admin/bookings/' + bookingId, admin),
]);
const stamps = permissions.map(row => ({ id: row.booking.id, reference: row.booking.referenceCode,
  state: row.booking.status, total: row.booking.totalVnd, householdId: row.booking.householdId,
  itemCount: row.items.length, paid: row.payment?.paidVnd ?? null }));
assert.ok(stamps.every(x => JSON.stringify(x) === JSON.stringify(stamps[0])));
report.checks.push({ label: 'BKD010 owner, customer and admin agree', status: 'PASS API', byRole: stamps });
const publicHost = await api('/public/households/' + id('H05'));
const names = /^(?:password|passwordHash|accessToken|refreshToken|nationalId|accountNumber)$/i;
const walk = object => Object.entries(object).some(([key, value]) => names.test(key) ||
  (value && typeof value === 'object' && walk(value)));
report.checks.push({ label: 'Public profile does not contain private fields checked', status: walk(publicHost) ? 'FAIL' : 'PASS API' });

async function measure(label, task) {
  const samples = [];
  for (let i = 0; i < 4; i++) {
    const start = performance.now();
    const result = await task();
    samples.push(Math.round(performance.now() - start));
    assert.ok(result);
  }
  const warm = samples.slice(1).sort((a, b) => a - b);
  report.measurements.push({ label, firstMs: samples[0], warmMedianMs: warm[1], warmMs: warm });
}
const draft = { householdId: id('H05'), items: [{ kind: 'ROOM', roomId: id('H05-R01'), checkInDate: '2026-12-20',
  checkOutDate: '2026-12-21', participants: 1 }] };
await measure('public home banners', () => api('/public/home-banners'));
await measure('public services page', () => api('/public/services?pageSize=12'));
await measure('public search services', () => api('/public/services?q=' + encodeURIComponent('Cơm chiều') + '&pageSize=12'));
await measure('public household detail H05', () => api('/public/households/' + id('H05')));
await measure('booking quote H05-R01', () => api('/bookings/quote', guest, draft));
await measure('owned open slots H05', () => api('/households/me/calendar/slots' + windows, host));
await measure('booking detail BKD010', () => api('/bookings/' + bookingId, guest));
await measure('Mock receipt list', () => api('/admin/finance/receipts', admin));
report.measurementEnvironment = { origin, requestsSequential: true, coldProcess: false, network: 'loopback' };
await atomicJson(new URL('./evidence/api-and-performance.json', import.meta.url), report);
console.log(JSON.stringify({ checks: report.checks.map(({ label, status, http }) => ({ label, status, http })), metrics: report.measurements }));
