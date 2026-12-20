import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { atomicJson, source } from '../task2-data-implementation/runtime.mjs';
import { standardDemo } from '../task2-data-implementation/final-api.mjs';

const { identity, api, admin, tokenFor, checkpoint } = await standardDemo();
const evidence = name => new URL('evidence/f31/' + name, import.meta.url);
const { chromium } = await import(new URL('node_modules/playwright/index.mjs', source));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const report = { dataIdentity: identity, observedAt: new Date().toISOString(), devices: [], banner: {} };
const snapshot = checkpoint.entities;
const banners = (await api('/admin/home-banners?pageSize=100', admin)).items;
const bn04 = banners.find(row => row.title === 'Một buổi cùng người dẫn (mô phỏng)');
assert.ok(bn04);
const apiVisible = (await api('/public/home-banners')).items.some(item => item.id === bn04.id);
const activeWindow = Date.now() >= Date.parse(bn04.startsAt) && Date.now() < Date.parse(bn04.endsAt);
assert.equal(apiVisible, activeWindow && bn04.active);
report.banner = { id: bn04.id, startsAt: bn04.startsAt, endsAt: bn04.endsAt, apiVisible, target: bn04.target,
  status: apiVisible ? 'PUBLIC_WINDOW' : 'SCHEDULED_NOT_YET_VISIBLE' };
const image = await fetch(bn04.imageUrl, { signal: AbortSignal.timeout(15000) });
assert.equal(image.status, 200);
assert.match(image.headers.get('content-type'), /^image\//);
report.banner.urlReturnsImage = true;
const { items: routes } = await api('/households/me/services?pageSize=100', await tokenFor('OWNER-H05'));
const service = routes.find(row => row.service.id === snapshot['H05-S05'].id);
assert.equal(service.profile.title, 'Đạp xe trong sân (mô phỏng)');

const tap = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' }).first().click({ timeout: 15000 });
try {
  for (const width of [360, 390, 430]) {
    const page = await browser.newPage({ viewport: { width, height: 940 } });
    const record = { width, status: 'FAIL', pageErrors: [] };
    page.on('pageerror', error => record.pageErrors.push(error.message));
    try {
      await page.goto('http://127.0.0.1:5177/', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.locator('flt-semantics-placeholder').dispatchEvent('click', {}, { timeout: 65000 });
      const { runtimeFile, readJson } = await import('../task2-data-implementation/runtime.mjs');
      const runtime = await readJson(runtimeFile);
      for (const [name, value] of [[/Email/, 'owner-h05@nep-demo.invalid'], [/Mật khẩu/, runtime.password]]) {
        const input = page.getByRole('textbox', { name }).first();
        await input.focus();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await input.fill(value);
      }
      await tap(page, 'Đăng nhập');
      await tap(page, 'Dịch vụ');
      await tap(page, /^Trải nghiệm/);
      const price = page.getByRole('button', { name: /Đạp xe trong sân/ }).first();
      await price.waitFor({ timeout: 18000 });
      const state = await page.locator('body').ariaSnapshot();
      assert.match(state, /Đang cung cấp/);
      assert.match(state, /Từ\s+134\.000đ/);
      assert.doesNotMatch(state, /T\?\s*\d/);
      assert.deepEqual(record.pageErrors, []);
      await page.screenshot({ path: fileURLToPath(evidence('h05-services-' + width + '.png')) });
      await tap(page, 'Lịch');
      const title = page.getByText(/Lịch và sức chứa|Lịch mở bán|Quan sát lịch|Đạp xe trong sân/).first();
      await title.waitFor({ timeout: 12000 });
      const after = await page.locator('body').ariaSnapshot();
      assert.match(after, /Khung giờ|Tạo khung giờ|Lịch mở bán/);
      record.status = 'PASS UI';
    } catch (error) {
      record.reason = error.message.split('\n')[0];
      record.state = (await page.locator('body').ariaSnapshot().catch(() => '')).slice(0, 1400);
    } finally {
      report.devices.push(record);
      await page.close();
    }
  }
} finally {
  await browser.close();
  await atomicJson(evidence('demo-ui.json'), report);
}
console.log(JSON.stringify({ banner: report.banner, devices: report.devices.map(({width,status,reason}) => ({width,status,reason})) }));
