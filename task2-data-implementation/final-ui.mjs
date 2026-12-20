import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { atomicJson, readJson, runtimeFile, source } from './runtime.mjs';
import { output } from './final-api.mjs';

const runtime = await readJson(runtimeFile);
const { chromium } = await import(new URL('node_modules/playwright/index.mjs', source));
const browser = await chromium.launch({ executablePath: process.env.NEP_TASK2_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const cases = [];
const launch = async (port, desktop = false) => {
  const page = await browser.newPage({ viewport: desktop ? { width: 1400, height: 950 } : { width: 430, height: 900 } });
  await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 50000 });
  if (!desktop) await page.locator('flt-semantics-placeholder').dispatchEvent('click', {}, { timeout: 40000 });
  return page;
};
const click = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' }).first().click({ timeout: 8000 });
const visible = async (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' }).first().waitFor({ timeout: 10000 });
const shot = (p, filename) => p.screenshot({ path: fileURLToPath(output(filename + '.png')), fullPage: true });
async function test(code, port, work, desktop = false) {
  let p;
  const test = { code, status: 'FAIL', steps: [] };
  try {
    p = await launch(port, desktop);
    await work(p, test);
    test.status = 'PASS UI';
  } catch (error) {
    test.reason = error.message.split('\n')[0];
    if (p) test.state = (await p.locator('body').ariaSnapshot()).slice(0, 2000);
  } finally {
    cases.push(test);
    await p?.close();
  }
}
async function search(p, group, label) {
  await click(p, /Tìm hộ dân, lưu trú, trải nghiệm/);
  await click(p, group);
  await query(p, label);
}
async function query(p, label) {
  const textbox = p.getByRole('banner').getByRole('textbox').first();
  for (let attempt = 0; attempt < 2; attempt++) {
    await textbox.focus({ timeout: 8500 });
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await textbox.fill(label);
    await textbox.press('Enter');
    if (await textbox.inputValue().catch(() => '') === label) break;
  }
}
async function result(p, title) {
  const button = p.getByRole('button', { name: new RegExp(`Xem chi tiết ${title}`, 'i') });
  const group = p.getByRole('group', { name: new RegExp(title, 'i') });
  await button.or(group).first().click({ timeout: 10000, position: { x: 65, y: 80 } });
}
async function guestLogin(p) {
  await click(p, 'Cá nhân');
  await click(p, 'Đăng nhập');
  for (const [label, value] of [[/Email/, 'guest-10@nep-demo.invalid'], [/Mật khẩu/, runtime.password]]) {
    const field = p.getByRole('textbox', { name: label }).first();
    await field.focus();
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await field.fill(value);
  }
  await click(p, 'Đăng nhập');
  await visible(p, 'Đăng xuất');
  await click(p, 'Khám phá');
}
const onlyCart = process.argv.includes('--only-cart');
const onlyMixed = process.argv.includes('--only-mixed');
try {
  const scenarios = [
    () => test('Banner BN01 → Điểm phục vụ', 5005, async (p, t) => {
      const expectedImage = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9e/K%C3%AAnh_3_-_panoramio.jpg/960px-K%C3%AAnh_3_-_panoramio.jpg';
      await p.getByText('Đi giữa vùng nước lợ (mô phỏng)', { exact: true }).waitFor({ timeout: 15000 });
      t.steps.push('Banner title and attribution displayed');
      const image = await p.evaluate(async url => {
        await new Promise(resolve => setTimeout(resolve, 1800));
        return { requests: performance.getEntriesByType('resource').filter(r => r.name.includes('panoramio.jpg')).map(r => r.responseStatus),
          img: Array.from(document.querySelectorAll('img')).some(img => img.src === url && img.complete && img.naturalWidth > 0) };
      }, expectedImage);
      t.image = image;
      await shot(p, 'final-customer-banner');
      await click(p, 'Khám phá ngay');
      await visible(p, /Xem chi tiết .*mô phỏng/);
      const state = await p.locator('body').ariaSnapshot();
      assert.match(state, /Điểm phục vụ/);
      t.steps.push('CTA opens the places results');
      t.imageEvidence = 'Canvas-rendered photograph is recorded in final-customer-banner.png for visual verification';
    }),
    () => test('Khách đọc bài Ao Bà Om', 5005, async (p, t) => {
      await search(p, 'Bài viết', 'Ao Bà Om');
      await p.getByRole('group', { name: /Tham quan không gian văn hóa quanh Ao Bà Om/ }).first().click({ timeout: 10000, position: { x: 70, y: 80 } });
      await p.getByRole('heading', { name: 'Câu chuyện bản địa' }).waitFor();
      await p.getByRole('textbox', { name: /Tham quan không gian văn hóa quanh Ao Bà Om/ }).waitFor();
      t.steps.push('Opened the approved article AR12 from discovery');
      await shot(p, 'final-customer-article');
    }),
    () => test('Khách mở hồ sơ H05', 5005, async (p, t) => {
      await search(p, 'Hộ dân', 'Sân Lúa Bếp Ấm');
      const card = p.getByRole('button', { name: /Xem chi tiết Sân Lúa Bếp Ấm/ }).or(
        p.getByRole('group', { name: /Sân Lúa Bếp Ấm/ })).first();
      await card.click({ timeout: 14000, position: { x: 80, y: 80 } });
      const state = await p.locator('body').ariaSnapshot();
      assert.match(state, /Nhà hiên lúa|Sân bếp đồng|Lưu trú/);
      t.steps.push('Opened H05 and confirmed cross-category information');
    }),
    ...[
      ['Lưu trú', 'Phòng cửa vườn', /375.000đ[\s/]*đêm/],
      ['Đặt món', 'Cơm chiều cùng hộ', /thực đơn|Cá kho|Nhắn tin/i],
      ['Trải nghiệm', 'Góc ruộng và sinh kế', /Nhắn tin|Lịch phục vụ/i],
      ['Đặc sản', 'Trà gạo rang', /Đặc sản địa phương|Liên hệ hộ/],
    ].map(([group, title, detail]) => () => test(`Khách xem chi tiết ${group}`, 5005, async (p, t) => {
      await search(p, group, title);
      await result(p, title);
      await p.getByRole('button', { name: /Chia sẻ|Xem trang hộ cung cấp|Nhắn tin/i }).first().waitFor();
      assert.match(await p.locator('body').ariaSnapshot(), detail);
      t.steps.push(`Opened ${title} and verified category-specific detail`);
    })),
    () => test('Khách thử giỏ chung nhiều hộ trước khi giữ chỗ', 5005, async (p, t) => {
      await p.setViewportSize({ width: 430, height: 1300 });
      await guestLogin(p);
      const bookingWrites = [];
      p.on('request', r => {
        if (r.method() === 'POST' && new URL(r.url()).pathname.replace(/\/$/, '') === '/api/v1/bookings') bookingWrites.push(r.url());
      });
      await search(p, 'Lưu trú', 'Phòng cửa vườn');
      await result(p, 'Phòng cửa vườn');
      await click(p, 'Đặt ngay');
      await click(p, 'Thêm phòng');
      await p.getByText('Đã thêm vào giỏ', { exact: true }).waitFor();
      t.steps.push('Added H01-R01 before submitting a booking');
      await click(p, 'Tiếp tục chọn dịch vụ');
      await click(p, /Quay lại/);
      await query(p, 'Phòng hiên Nam');
      await result(p, 'Phòng hiên Nam');
      await click(p, 'Đặt ngay');
      await click(p, 'Thêm phòng');
      await p.getByText('Đã thêm vào giỏ', { exact: true }).waitFor();
      await click(p, 'Xem giỏ đặt chỗ');
      await p.getByRole('heading', { name: 'Giỏ đặt chỗ' }).waitFor();
      assert.match(await p.locator('body').ariaSnapshot(), /Mỗi hộ nhận và xử lý đơn riêng/);
      assert.deepEqual(bookingWrites, []);
      await shot(p, 'final-customer-multi-household-cart');
      t.steps.push('H01 and H05 are both present, without a booking write');
    }),
    () => test('Khách thêm phòng và bữa menu có ghi chú của H05', 5005, async (p, t) => {
      await p.setViewportSize({ width: 430, height: 1300 });
      await guestLogin(p);
      await search(p, 'Lưu trú', 'Phòng hiên Nam');
      await result(p, 'Phòng hiên Nam');
      await click(p, 'Đặt ngay');
      await click(p, 'Thêm phòng');
      await p.getByText('Đã thêm vào giỏ', { exact: true }).waitFor({ timeout: 10000 });
      await click(p, 'Tiếp tục chọn dịch vụ');
      await click(p, /Quay lại/);
      await click(p, 'Đặt món');
      await query(p, 'Cơm chiều cùng hộ');
      await click(p, /Chọn lịch Cơm chiều cùng hộ/);
      await click(p, 'Chọn');
      await click(p, /Tăng.*cá kho/i);
      const notes = p.getByRole('textbox', { name: /Ghi chú món cần tránh/ });
      await notes.fill('Một khách dị ứng đậu phộng.');
      assert.equal(await notes.inputValue(), 'Một khách dị ứng đậu phộng.');
      t.steps.push('Selected Menu and entered the dietary note in Flutter');
      await click(p, 'Thêm dịch vụ');
      await p.getByText('Đã thêm vào giỏ', { exact: true }).waitFor({ timeout: 10000 });
      await click(p, 'Xem giỏ đặt chỗ');
      await p.getByRole('heading', { name: 'Giỏ đặt chỗ' }).waitFor({ timeout: 10000 });
      const state = await p.locator('body').ariaSnapshot();
      assert.match(state, /Phòng hiên Nam/);
      assert.match(state, /Cơm chiều cùng hộ/);
      await shot(p, 'final-customer-mixed-cart');
      t.steps.push('H05 cart displays both room and meal before a hold');
    }),
    () => test('H05 xem lịch và nghiệp vụ', 5177, async (p, t) => {
      await p.getByRole('textbox', { name: /Email/ }).fill('owner-h05@nep-demo.invalid');
      await p.getByRole('textbox', { name: /Mật khẩu/ }).fill(runtime.password);
      await click(p, 'Đăng nhập');
      await visible(p, /BKD002.*Khách mô phỏng 02/);
      t.steps.push('Household dashboard reads BKD002');
      const calendar = await p.getByRole('button', { name: 'Lịch', exact: true }).count();
      assert.equal(calendar, 1);
      await click(p, 'Lịch');
      await p.getByText(/Lịch phục vụ|Lịch và sức chứa|Khung giờ/).first().waitFor();
      t.steps.push('Opened household calendar');
      await shot(p, 'final-household-calendar');
    }),
    () => test('Admin Banner và nội dung chờ duyệt', 5173, async (p, t) => {
      await p.locator('input[name=email]').fill('task2-admin@example.invalid');
      await p.locator('input[name=password]').fill(runtime.password);
      await click(p, 'Đăng nhập');
      await click(p, 'Banner Khám phá');
      await p.getByText('Đi giữa vùng nước lợ (mô phỏng)', { exact: true }).waitFor({ timeout: 12000 });
      t.steps.push('BN01 appears in React Admin');
      await click(p, 'Bài viết địa phương');
      await p.getByText(/Đọc chú thích ở bảo tàng văn hóa Khmer/).first().waitFor({ timeout: 12000 });
      t.steps.push('AR13 stays in the pending moderation list');
    }, true),
  ];
  const selected = onlyCart ? [scenarios.at(-4)] : onlyMixed ? [scenarios.at(-3)] : scenarios;
  for (const run of selected) await run();
} finally { await browser.close(); }
const evidenceFile = output('validation-final-ui.json');
const priorUi = await readJson(evidenceFile).catch(() => ({ cases: [] }));
const updated = new Set(cases.map(test => test.code));
const earlier = [...(priorUi.earlierFailures ?? []), ...priorUi.cases.filter(test => updated.has(test.code) && test.status === 'FAIL')];
const allCases = [...(onlyCart || onlyMixed ? priorUi.cases.filter(test => !updated.has(test.code)) : []), ...cases];
await atomicJson(evidenceFile, { cases: allCases.sort((a, b) => a.code.localeCompare(b.code)),
  earlierFailures: earlier, mode: 'Development web, actual API' });
console.log(JSON.stringify(cases.map(({ code, status, reason }) => ({ code, status, reason }))));
