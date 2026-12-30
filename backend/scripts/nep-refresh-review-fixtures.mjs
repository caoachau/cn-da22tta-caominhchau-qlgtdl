import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { databaseOptions } from '../src/config/database.js';
import { testDatabaseOptions, quoteTestSchema } from '../test/support/config.js';

const workspace = fileURLToPath(new URL('../../', import.meta.url));
const cache = join(workspace, '.cache', 'data-refresh-nep27');
const primary = databaseOptions();
assert.deepEqual([primary.host, primary.port, primary.database], ['127.0.0.1', 3307, 'community-tourism-db']);
const mode = process.argv[2];
assert(['--rehearsal', '--apply'].includes(mode));
const isolated = mode === '--rehearsal';
const receipt = await readJson(join(cache, isolated ? 'rehearsal.json' : 'applied.json'));
assert.equal(receipt.status, 'PASS');
assert.equal(receipt.dataset, 'NEP27');
if (isolated) quoteTestSchema(receipt.schema);
else {
  assert.equal(receipt.schema, primary.database);
  const backup = resolve(process.argv[3] ?? '');
  assert.equal(dirname(backup), join(workspace, 'database-backups'));
  const verified = await readJson(join(backup, 'verification.json'));
  assert.equal(verified.status, 'PASS');
  assert.equal(verified.dump, 'database.sql');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(join(backup, verified.dump))) hash.update(chunk);
  assert.equal(hash.digest('hex'), verified.dumpSha256);
}

const fixtures = [
  ['H01', 'G2', 5, 'Phòng thoáng, dễ nghỉ. Hộ hướng dẫn rõ đường vào nhà và giờ ăn sáng.'],
  ['H01', 'G3', 5, 'Chỗ nghỉ yên tĩnh, hiên có ghế ngồi. Nhà mình chỉ đường đi dọc bờ rạch rất dễ theo.'],
  ['H01', 'G4', 4, 'Phòng gọn và sạch. Nếu có thêm móc treo cho khách đi mưa về thì tiện hơn.'],
  ['H03', 'G5', 5, 'Nhà đón khách đúng giờ. Hộ giới thiệu đường đi tham quan bằng lời dễ hiểu.'],
  ['H03', 'G6', 4, 'Phòng sáng và dễ nghỉ. Nên hẹn trước giờ đến để hộ đón ở đầu đường.'],
  ['H05', 'G7', 5, 'Không gian quanh nhà yên tĩnh. Nhà chuẩn bị nước uống và chỗ nghỉ rất chu đáo.'],
  ['H05', 'G8', 4, 'Phòng ngăn nắp, cuối ngày khá mát. Mong có thêm đèn đọc sách ở đầu giường.'],
  ['H05', 'G9', 4, 'Nhà trao đổi rõ giờ nhận phòng và vị trí gặp. Nên có thêm hướng dẫn khi trời mưa.'],
  ['H06', 'G10', 4, 'Phòng đơn giản, sạch sẽ. Buổi tối yên tĩnh, nên hỏi hộ trước khi đến muộn.'],
];
const protectedTables = [
  'financial_entries', 'payment_receipts', 'payment_claims', 'payment_intents',
  'sepay_webhook_inbox', 'finance_books', 'finance_journal', 'finance_settlements',
  'finance_outbound_orders', 'finance_outbound_lines', 'finance_verified_outbound_transfers',
];
const marker = 'Đánh giá trình diễn · ';
const email = code => code.toLowerCase() + '@nep-refresh.example.invalid';
const config = isolated
  ? { ...testDatabaseOptions({ NODE_ENV: 'test', DATABASE_URL: process.env.DATABASE_URL }), database: receipt.schema }
  : primary;
const connection = await mysql.createConnection(config);
const rows = async (sql, params = []) => (await connection.query(sql, params))[0];
const first = async (sql, params) => (await rows(sql, params))[0];
const insert = async (table, values) => String((await rows('INSERT INTO ?? SET ?', [table, values])).insertId);
const digest = value => createHash('sha256').update(value).digest('hex');

function readJson(path) {
  return readFile(path, 'utf8').then(JSON.parse);
}

async function protectedState() {
  const hashes = {};
  for (const table of protectedTables) {
    const values = await rows('SELECT * FROM ??', [table]);
    hashes[table] = digest(JSON.stringify(values.map(row => JSON.stringify(row)).sort()));
  }
  return hashes;
}

async function seedReview([hostCode, guestCode, rating, comment], index) {
  const room = await first(`SELECT r.id,rr.title,r.household_id,r.place_id,h.owner_user_id
    FROM rooms r JOIN content_revisions rr ON rr.id=r.published_revision_id AND rr.status='APPROVED'
    JOIN households h ON h.id=r.household_id JOIN users u ON u.id=h.owner_user_id
    WHERE h.code=? AND u.email=? AND h.visibility='VISIBLE' AND r.visibility='VISIBLE' AND r.archived_at IS NULL
    ORDER BY r.id LIMIT 1`, ['NEP27-' + hostCode, email(hostCode)]);
  assert(room, 'Missing public demo room for ' + hostCode);
  const guest = await first("SELECT id,display_name FROM users WHERE email=? AND role='CUSTOMER' AND status='ACTIVE'", [email(guestCode)]);
  assert(guest, 'Missing demo guest ' + guestCode);
  const bookingCode = 'BK-' + digest('NEP27-REVIEW-1:' + hostCode + ':' + guestCode).slice(0, 32);
  const previous = await first('SELECT id,customer_user_id,household_id,total_vnd,terms_snapshot FROM bookings WHERE booking_code=? FOR UPDATE', [bookingCode]);
  if (previous) {
    assert.deepEqual([previous.customer_user_id, previous.household_id, Number(previous.total_vnd), previous.terms_snapshot.fixture],
      [guest.id, room.household_id, 0, 'NEP27-REVIEW-1']);
    const current = await first('SELECT id FROM reviews WHERE booking_id=?', [previous.id]);
    assert(current, 'Existing fixture booking has no review');
    return false;
  }

  // Import complimentary historical stays for demo accounts. They do not hold
  // today’s inventory or enter a payment, fulfillment or disbursement flow.
  const checkIn = new Date(Date.UTC(2026, 10, 19 + index, 7));
  const checkOut = new Date(Date.UTC(2026, 10, 20 + index, 5));
  assert(checkOut < new Date());
  const checkInDay = checkIn.toISOString().slice(0, 10);
  const checkOutDay = checkOut.toISOString().slice(0, 10);
  const submitted = new Date(+checkIn - 2 * 86_400_000);
  const terms = JSON.stringify({ fixture: 'NEP27-REVIEW-1', contract: { paymentMethod: 'AT_HOUSEHOLD' } });
  const bookingId = await insert('bookings', {
    booking_code: bookingCode, household_id: room.household_id, customer_user_id: guest.id,
    created_by: guest.id, source: 'ONLINE', status: 'COMPLETED', contact_name: '[Trình diễn Nếp] ' + guest.display_name,
    contact_phone: '0000000000', contact_email: email(guestCode), first_starts_at: checkIn, last_ends_at: checkOut,
    check_in_date: checkInDay, check_out_date: checkOutDay, total_vnd: 0, terms_snapshot: terms,
    confirmed_at: submitted, closed_at: checkOut, created_at: submitted,
    closed_reason: 'Kỳ nghỉ minh họa được nhập cho dữ liệu trình diễn, không thu tiền.',
  });
  const set = await insert('reservation_sets', {
    booking_id: bookingId, household_id: room.household_id, status: 'RELEASED', created_at: submitted,
    released_at: checkOut, release_reason: 'Kỳ nghỉ trình diễn đã kết thúc', total_vnd: 0, terms_snapshot: terms,
    first_starts_at: checkIn, last_ends_at: checkOut, accepted_at: submitted,
  });
  await rows('UPDATE bookings SET current_reservation_set_id=? WHERE id=?', [set, bookingId]);
  await insert('booking_items', {
    household_id: room.household_id, reservation_set_id: set, kind: 'ROOM', room_id: room.id,
    participant_count: 1, quantity: 1, pricing_type: 'PER_NIGHT', is_exclusive: 1,
    check_in_date: checkInDay, check_out_date: checkOutDay, starts_at: checkIn, ends_at: checkOut,
    unit_price_vnd: 0, base_amount_vnd: 0, snapshot: JSON.stringify({ title: room.title, placeId: String(room.place_id) }),
    released_at: checkOut, outcome: 'SERVED', outcome_recorded_by: room.owner_user_id,
    outcome_recorded_at: checkOut, actual_ended_at: checkOut, created_at: submitted,
  });
  await insert('reviews', {
    booking_id: bookingId, household_id: room.household_id, customer_user_id: guest.id,
    rating, comment: marker + comment, moderation_status: 'APPROVED', moderated_at: new Date(),
    moderation_reason: 'Nhập bộ đánh giá trình diễn NEP27',
  });
  return true;
}

try {
  const lock = await first("SELECT GET_LOCK('nep27-demo-reviews', 3) ok");
  assert.equal(Number(lock.ok), 1);
  await connection.beginTransaction();
  const before = await protectedState();
  let added = 0;
  for (const [index, fixture] of fixtures.entries()) if (await seedReview(fixture, index)) added++;
  const results = await rows(`SELECT h.code, ROUND(AVG(r.rating),2) score, COUNT(*) reviews
    FROM reviews r JOIN households h ON h.id=r.household_id
    JOIN bookings b ON b.id=r.booking_id AND b.current_reservation_set_id IS NOT NULL AND b.total_vnd=0
    JOIN reservation_sets s ON s.id=b.current_reservation_set_id AND s.status='RELEASED'
    WHERE r.comment LIKE ? AND b.terms_snapshot->>'$.fixture'='NEP27-REVIEW-1'
    GROUP BY h.code ORDER BY AVG(r.rating) DESC,COUNT(*) DESC,h.code`, [marker + '%']);
  assert.equal(results.reduce((sum, result) => sum + Number(result.reviews), 0), fixtures.length);
  assert.deepEqual(await protectedState(), before);
  if (isolated) await connection.rollback();
  else await connection.commit();
  const report = { mode, added, existing: fixtures.length - added, protectedTablesUnchanged: true, results };
  await writeFile(join(cache, isolated ? 'reviews-rehearsal.json' : 'reviews-main.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
} catch (error) {
  await connection.rollback();
  throw error;
} finally {
  await connection.end();
}
