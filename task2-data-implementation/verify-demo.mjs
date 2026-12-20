import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { atomicJson, origin, readJson, runtimeFile, source } from './runtime.mjs';

const file = name => new URL(name, import.meta.url);
const runtime = await readJson(runtimeFile);
const validation = await readJson(file('validation-runtime.json'));
const prepared = await readJson(file('data-prepared.json'));
const checkpoint = validation.mapped;
const identity = await fetch(origin + '/__task2/identity', { headers: { 'x-nep-task2-key': runtime.localKey } }).then(r => r.json());
assert.deepEqual(identity, validation.identity);
const api = async path => {
  const response = await fetch(origin + '/api/v1' + path, { redirect: 'error' });
  assert.equal(response.status, 200, path);
  return (await response.json()).data;
};
const applicationGroups = await readFile(new URL(
  'frontend/mobile-app/tourism_ui/lib/src/live/service_group.dart', source), 'utf8');
// Compare the actual regex in the approved Flutter source and data returned via
// the public API. This is separate from a browser or widget test.
const [dining, pack, experience] = [...applicationGroups.matchAll(/RegExp\(r'([^']+)'\)/g)]
  .map(match => new RegExp(match[1], 'iu'));
const group = row => {
  const label = row.category?.code + ' ' + row.category?.name;
  if (row.offers.some(offer => offer.mealMode != null)) return 'dining';
  if (row.offers.some(offer => offer.pricingType === 'FIXED_PACKAGE')) return 'package';
  if (dining.test(label)) return 'dining';
  if (pack.test(label)) return 'package';
  return experience.test(label) ? 'experience' : 'support';
};
const publicLists = Object.fromEntries(await Promise.all(
  ['households', 'places', 'rooms', 'services', 'products', 'articles', 'categories'].map(async name =>
    [name, (await api('/public/' + name + '?pageSize=100')).items])));
const findings = [];
const verify = (label, outcome, context) => findings.push({ label, status: outcome ? 'PASS' : 'FAIL', ...context });
verify('H11 absent from public listings', !publicLists.households.some(row => row.id === checkpoint.H11.id), {});
verify('9 public categories', publicLists.categories.length === 9, { total: publicLists.categories.length });
verify('Prepared articles without placeholders', prepared.articles.every(row => row.payloadDraft.body.length > 100 &&
  !row.payloadDraft.body.includes('Chủ đề biên tập dự kiến')), { published: publicLists.articles.length });
verify('Fictional addresses without maps', publicLists.places.every(row => !row.details?.coordinates && !row.details?.mapUrl), {});
for (const preparedService of prepared.services.filter(x => x.publicState === 'APPROVED')) {
  const saved = checkpoint[preparedService.code];
  const publicService = publicLists.services.find(row => row.id === saved?.id);
  const expectedOffers = prepared.offers.filter(row => row.service === preparedService.code);
  const groupOfCategory = {
    N2_DINING_HOME: 'dining', N2_DINING_MENU: 'dining', N2_EXPERIENCE_GARDEN: 'experience',
    N2_EXPERIENCE_CRAFT: 'experience', N2_EXPERIENCE_CULTURE: 'experience',
    N2_PACKAGE_SESSION: 'package', N2_SUPPORT_SESSION: 'support',
  }[preparedService.categoryCode];
  const offerParity = expectedOffers.every(row => publicService?.offers.some(value =>
    value.id === checkpoint[row.code]?.id && Number(value.unitPriceVnd) === row.payloadDraft.unitPriceVnd));
  verify(preparedService.code, publicService && publicService.category.code === preparedService.categoryCode &&
    String(publicService.householdId) === checkpoint[preparedService.household].id &&
    group(publicService) === groupOfCategory && offerParity, { stage: 'public-api/source-mapping', expectedGroup: groupOfCategory });
}
const media = await readJson(file('media-manifest.json'));
verify('Verified editorial derivatives', media.filter(row => row.sha256).length > 0, { prepared: media.filter(row => row.sha256).length, published: 0 });
const observed = { identity, publicCounts: Object.fromEntries(Object.entries(publicLists).map(([k, v]) => [k, v.length])),
  result: findings.some(item => item.status === 'FAIL') ? 'FAIL' : 'PASS', findings };
await atomicJson(file('validation-verification.json'), observed);
console.log(JSON.stringify({ result: observed.result, counts: observed.publicCounts, failed: findings.filter(x => x.status === 'FAIL') }));

if (!process.argv.includes('--admin-ui')) process.exit(Number(observed.result !== 'PASS'));
const { chromium } = await import(new URL('node_modules/playwright/index.mjs', source));
const browser = await chromium.launch({ executablePath: process.env.NEP_TASK2_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const evidence = { origin: 'http://127.0.0.1:5173', errors: [], completed: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => evidence.errors.push(error.message));
  await page.goto(evidence.origin, { waitUntil: 'networkidle' });
  await page.locator('input[name="email"]').fill('task2-admin@example.invalid');
  await page.locator('input[name="password"]').fill(runtime.password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.getByRole('button', { name: 'Danh mục', exact: true }).click();
  await page.getByText('N2_EXPERIENCE_CRAFT', { exact: true }).waitFor({ timeout: 20000 });
  await page.screenshot({ path: fileURLToPath(file('admin-taxonomy.png')), fullPage: true });
  evidence.completed.push('Admin login → Danh mục → N2_EXPERIENCE_CRAFT');
  await page.getByRole('button', { name: 'Hộ dân', exact: true }).click();
  await page.getByRole('row').filter({ hasText: 'Hộ Tập Sự Lá Sáng (mô phỏng)' }).first().waitFor({ timeout: 20000 });
  await page.screenshot({ path: fileURLToPath(file('admin-pending-household.png')), fullPage: true });
  evidence.completed.push('Admin Hộ dân → hồ sơ H11 đang chờ duyệt');
  assert.deepEqual(evidence.errors, []);
  evidence.result = 'PASS';
} catch (error) {
  evidence.result = 'FAIL';
  evidence.reason = error.message.split('\n')[0];
  process.exitCode = 1;
} finally {
  await browser.close();
  await atomicJson(file('validation-admin-ui.json'), evidence);
}
