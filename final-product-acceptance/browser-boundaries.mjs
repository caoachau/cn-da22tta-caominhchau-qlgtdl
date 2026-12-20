import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { atomicJson, commit, source } from '../task2-data-implementation/runtime.mjs';

const root = new URL('evidence/', import.meta.url);
const { chromium } = await import(new URL('node_modules/playwright/index.mjs', source));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const cases = [];
async function verify(name, work) {
  const page = await browser.newPage({ viewport: { width: 390, height: 925 } });
  const result = { name, status: 'FAIL', observations: [] };
  try {
    await work(page, result.observations);
    result.status = 'PASS UI';
  } catch (error) {
    result.message = error.message.split('\n')[0];
    result.snapshot = (await page.locator('body').ariaSnapshot().catch(() => '')).slice(0, 1800);
  } finally {
    cases.push(result);
    await page.close();
  }
}
const landing = async page => {
  await page.goto('http://127.0.0.1:5005/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('flt-semantics-placeholder').dispatchEvent('click', {}, { timeout: 50000 });
};
const cta = page => page.getByRole('button', { name: 'Khám phá ngay', exact: true }).first();
try {
  await verify('Public banner remains usable if its image fetch fails', async (p, steps) => {
    let attempts = 0;
    await p.route(url => /\.wikimedia\.org$/.test(url.hostname) && url.pathname.includes('panoramio.jpg'), async route => {
      attempts++;
      await route.abort('failed');
    });
    await landing(p);
    await cta(p).waitFor({ timeout: 15000 });
    await p.waitForTimeout(1000);
    const captured = p.locator('body');
    await captured.screenshot({ path: fileURLToPath(new URL('customer-banner-fallback.png', root)) });
    assert.ok(attempts > 0, 'Browser did not request the banner image in this run');
    await cta(p).click();
    await p.getByRole('button', { name: /Xem chi tiết .*mô phỏng/ }).first().waitFor({ timeout: 14000 });
    steps.push('Intercepted the approved image URL and confirmed CTA still opens places');
  });
  await verify('Temporary public catalog disruption and reload', async (p, steps) => {
    let hits = 0;
    const handler = async route => { hits++; await route.abort('internetdisconnected'); };
    await p.route(url => url.port === '5098' && url.pathname.startsWith('/api/v1/public/'), handler);
    await landing(p);
    const visibleNotice = p.getByText(/kết nối|thử lại|không tải|kiểm tra mạng|chưa tải/i).first();
    await visibleNotice.waitFor({ timeout: 14000 });
    assert.ok(hits > 0);
    steps.push('Network error was presented on initial discovery load');
    await p.unrouteAll({ behavior: 'wait' });
    const reload = p.getByRole('button', { name: /Thử lại|Tải lại/ }).first();
    if (await reload.isVisible()) {
      await reload.click();
      steps.push('Used the visible retry control');
    } else {
      await p.reload({ waitUntil: 'domcontentloaded' });
      await p.locator('flt-semantics-placeholder').dispatchEvent('click', {}, { timeout: 50000 });
      steps.push('Reloaded the browser page');
    }
    await p.getByText('Đi giữa vùng nước lợ (mô phỏng)', { exact: true }).waitFor({ timeout: 20000 });
    steps.push('Discovery restored after the simulated interruption');
  });
} finally {
  await browser.close();
  await atomicJson(new URL('browser-boundaries.json', root), { commit, cases });
}
console.log(JSON.stringify(cases.map(({ name, status, message }) => ({ name, status, message }))));
