import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { atomicJson, readJson, runtimeFile, source } from './runtime.mjs';

const runtime = await readJson(runtimeFile);
const { chromium } = await import(new URL('node_modules/playwright/index.mjs', source));
const browser = await chromium.launch({ executablePath: process.env.NEP_TASK2_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const localFile = name => new URL(name, import.meta.url);
const findings = {};
async function probe(role, port, work) {
  const page = await browser.newPage({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 1 });
  const result = { status: 'FAIL', steps: [], errors: [] };
  page.on('pageerror', error => result.errors.push(error.message));
  try {
    await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.locator('flt-semantics-placeholder').dispatchEvent('click', {}, { timeout: 45000 });
    await work(page, result);
    assert.deepEqual(result.errors, []);
    result.status = 'PASS';
  } catch (error) {
    result.reason = error.message.split('\n')[0];
    result.accessibleState = (await page.locator('body').ariaSnapshot()).slice(0, 2900);
  } finally {
    findings[role] = result;
    await page.close();
  }
}
const capture = (page, name) => page.screenshot({ path: fileURLToPath(localFile(name)), fullPage: true });
try {
  await Promise.all([
    probe('customer', 5005, async (page, result) => {
      const experience = page.getByRole('button', { name: 'Trải nghiệm', exact: true });
      await experience.waitFor({ timeout: 30000 });
      await experience.click();
      const card = page.getByRole('button', { name: /Xem chi tiết.+\(mô phỏng\)/ }).first();
      await card.waitFor({ timeout: 20000 });
      assert.match(await card.getAttribute('aria-label') ?? await card.innerText(), /mô phỏng/);
      result.steps.push('Vãng lai mở nhóm Trải nghiệm và thấy thẻ dữ liệu Task 2');
      await capture(page, 'flutter-customer-experiences.png');
    }),
    probe('household', 5177, async (page, result) => {
      const start = page.getByRole('textbox', { name: /Email/ });
      await start.fill('owner-h05@nep-demo.invalid');
      await page.getByRole('textbox', { name: /Mật khẩu/ }).fill(runtime.password);
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await page.getByRole('heading', { name: 'Việc cần làm' }).waitFor({ timeout: 20000 });
      const order = page.getByRole('button', { name: /BKD002.*Khách mô phỏng 02/ });
      await order.waitFor({ timeout: 20000 });
      const nav = page.getByRole('button', { name: 'Dịch vụ', exact: true });
      await nav.waitFor({ timeout: 20000 });
      await nav.click();
      const tab = page.getByRole('button', { name: /^Trải nghiệm/ }).first();
      if (await tab.isVisible()) await tab.click();
      await page.getByRole('button', { name: /Góc ruộng và sinh kế/ }).waitFor({ timeout: 15000 });
      result.steps.push('H05 đăng nhập → thấy đơn BKD002 → mở Dịch vụ → đọc nội dung Task 2');
      await capture(page, 'flutter-household-catalog.png');
    }),
  ]);
} finally {
  await browser.close();
}
await atomicJson(localFile('validation-flutter-ui.json'), findings);
console.log(JSON.stringify(findings));
process.exitCode = Number(Object.values(findings).some(item => item.status !== 'PASS'));
