import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { atomicJson, readJson, runtimeFile, source, commit } from '../task2-data-implementation/runtime.mjs';

const { chromium } = await import(new URL('node_modules/playwright/index.mjs', source));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const report = { commit, runAt: new Date().toISOString(), browser: browser.version(), cases: [] };
const retry = process.argv.includes('--retry');
const runtime = await readJson(runtimeFile);
const evidence = file => new URL('evidence/' + file, import.meta.url);
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' }).first();
const tap = (p, name) => button(p, name).click({ timeout: 14000 });
const visible = (p, name) => button(p, name).waitFor({ timeout: 14000 });
const snapshot = p => p.locator('body').ariaSnapshot({ timeout: 6000 });
const shot = (p, file) => p.screenshot({ path: fileURLToPath(evidence(file + '.png')) });
const getText = async (p, name) => p.getByText(name).first().waitFor({ timeout: 12000 });
const pauseFor = async (callback, timeout = 10000) => {
  for (const deadline = Date.now() + timeout; Date.now() < deadline;) {
    if (await callback()) return;
    await new Promise(resolve => setTimeout(resolve, 180));
  }
  throw new Error('Timed out while waiting for observable condition');
};

async function test(name, port, width, work) {
  if (retry && !/F2-(C03|H02)/.test(name)) return;
  const page = await browser.newPage({ viewport: { width, height: width < 768 ? 940 : 950 }, deviceScaleFactor: 1 });
  const record = { name, port, width, steps: [], requestStats: {}, errors: [], status: 'FAIL' };
  page.on('pageerror', e => record.errors.push(e.message.split('\n')[0].slice(0, 180)));
  page.on('request', req => {
    const url = new URL(req.url());
    if (url.port === '5098' && url.pathname.includes('/api/v1/') && !url.pathname.endsWith('/changes')) {
      const tag = req.method() + ' ' + url.pathname;
      record.requestStats[tag] = (record.requestStats[tag] ?? 0) + 1;
    }
  });
  try {
    const begin = performance.now();
    await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (port !== 5173) await page.locator('flt-semantics-placeholder').dispatchEvent('click', {}, { timeout: 60000 });
    record.domReadyMs = Math.round(performance.now() - begin);
    await work(page, record, begin);
    record.status = 'PASS UI';
  } catch (error) {
    record.reason = error.message.split('\n')[0];
    record.state = (await snapshot(page).catch(() => '')).slice(0, 1900);
  } finally {
    report.cases.push(record);
    await page.close();
  }
}
async function query(p, name, group) {
  await tap(p, /Tìm hộ dân, lưu trú, trải nghiệm/);
  await tap(p, group);
  const input = p.getByRole('banner').getByRole('textbox').first();
  await input.focus({ timeout: 8000 });
  await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await input.fill(name);
  await input.press('Enter');
}
async function login(p, role) {
  const credentials = { guest: 'guest-10@nep-demo.invalid', host: 'owner-h05@nep-demo.invalid',
    expiring: 'owner-h09@nep-demo.invalid', admin: 'task2-admin@example.invalid' };
  if (role === 'guest') {
    await tap(p, 'Cá nhân');
    await tap(p, 'Đăng nhập');
  }
  if (role === 'admin') {
    await p.locator('input[name="email"]').fill(credentials[role]);
    await p.locator('input[name="password"]').fill(runtime.password);
  } else {
    for (const [name, value] of [[/Email/, credentials[role]], [/Mật khẩu/, runtime.password]]) {
      const field = p.getByRole('textbox', { name }).first();
      await field.focus({ timeout: 8000 });
      await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await field.fill(value);
    }
  }
  await tap(p, 'Đăng nhập');
}
try {
  for (const width of [360, 390, 430]) {
    await test('F2-C01 Responsive discovery', 5005, width, async (p, t, start) => {
      await getText(p, 'Đi giữa vùng nước lợ (mô phỏng)');
      await visible(p, 'Khám phá ngay');
      t.usableMs = Math.round(performance.now() - start);
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      assert.equal(overflow, false);
      if ([360, 430].includes(width)) await shot(p, 'customer-discovery-' + width);
      await tap(p, 'Khám phá ngay');
      await visible(p, /Xem chi tiết .*mô phỏng/);
      assert.match(await snapshot(p), /Tìm thấy 17 kết quả/);
      t.steps.push('Banner, places navigation and mobile viewport');
    });
  }
  await test('F2-C02 Search saved empty, not signed in', 5005, 390, async (p, t) => {
    const start = performance.now();
    await query(p, 'zzqkhongcovidu', 'Hộ dân');
    await pauseFor(async () => /0 kết quả|Không tìm thấy|Chưa tìm thấy/i.test(await snapshot(p)));
    t.searchEmptyMs = Math.round(performance.now() - start);
    t.steps.push('Search with no result');
    await tap(p, /Quay lại/);
    await tap(p, 'Đã lưu');
    assert.match(await snapshot(p), /Đã lưu|Chưa có/i);
    t.steps.push('Saved screen for visitor');
    await tap(p, 'Chuyến đi');
    await visible(p, 'Đăng nhập');
    t.steps.push('Private trips require sign-in');
  });
  await test('F2-C03 Profile and booking DC-000029', 5005, 430, async (p, t) => {
    await login(p, 'guest');
    await visible(p, 'Chỉnh sửa hồ sơ');
    await tap(p, 'Chỉnh sửa hồ sơ');
    await getText(p, /Hồ sơ cá nhân|Chỉnh sửa hồ sơ/);
    await tap(p, /Quay lại/);
    await tap(p, 'Chuyến đi');
    await p.getByRole('checkbox', { name: /^Sắp tới/ }).click({ timeout: 14000 });
    await tap(p, /DC-000029/);
    await pauseFor(async () => /1\.050\.000|Nhà hiên lúa/i.test(await snapshot(p)));
    await shot(p, 'customer-booking-h05');
    t.steps.push('Customer profile and booking detail');
  });
  await test('F2-H01 Dashboard and calendar H05', 5177, 390, async (p, t) => {
    await login(p, 'host');
    await pauseFor(async () => /BKD002|Việc cần làm|Đơn cần xử lý/.test(await snapshot(p)));
    await tap(p, 'Lịch');
    await getText(p, /Lịch phục vụ|Lịch và sức chứa|Khung giờ/);
    await shot(p, 'household-calendar-390');
    t.steps.push('Login, dashboard, calendar');
  });
  await test('F2-H02 Catalog typography H05', 5177, 360, async (p, t) => {
    await login(p, 'host');
    await visible(p, 'Dịch vụ');
    await tap(p, 'Dịch vụ');
    const experiences = button(p, /^Trải nghiệm/);
    if (await experiences.isVisible()) await experiences.click();
    await visible(p, /Góc ruộng và sinh kế|Đạp xe trong sân/);
    const state = await snapshot(p);
    t.moneyLabelCorruption = /T\?\s*\d/.test(state);
    await shot(p, 'household-experiences-360');
    t.steps.push('Owned services and experience pricing label');
  });
  await test('F2-A01 Review dashboard and scheduled BN04', 5173, 1440, async (p, t) => {
    await login(p, 'admin');
    await tap(p, 'Banner Khám phá');
    await getText(p, 'Một buổi cùng người dẫn (mô phỏng)');
    await shot(p, 'admin-banner-scheduled');
    await tap(p, 'Bài viết địa phương');
    await getText(p, /Đọc chú thích ở bảo tàng văn hóa Khmer/);
    t.steps.push('Admin Banner and pending article');
  });
} finally {
  await browser.close();
  if (retry) {
    const previous = await readJson(evidence('runtime-ui.json'));
    const selected = new Set(report.cases.map(x => x.name));
    report.earlierFailures = [...(previous.earlierFailures ?? []), ...previous.cases.filter(x => selected.has(x.name) && x.status === 'FAIL')];
    report.cases = [...previous.cases.filter(x => !selected.has(x.name)), ...report.cases];
  }
  await atomicJson(evidence('runtime-ui.json'), report);
}
console.log(JSON.stringify(report.cases.map(({ name, width, status, reason }) => ({ name, width, status, reason }))));
