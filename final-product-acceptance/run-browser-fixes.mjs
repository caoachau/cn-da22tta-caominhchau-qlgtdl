import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { source } from '../task2-data-implementation/runtime.mjs';

const client = new URL('frontend/admin-web/', source);
const temp = new URL('.cache/f123-browser-fixes/', source);
const output = new URL('evidence/', import.meta.url);
assert.equal(process.env.NODE_ENV, 'test');
assert.equal(process.env.UI_TEST_API_PORT, '5000');
await mkdir(temp, { recursive: true });
const readSpec = async name => (await readFile(new URL('e2e/' + name, client), 'utf8'))
  .replace("'../../../backend/test/support/ui-addresses.js'", "'../../backend/test/support/ui-addresses.js'");
const onboard = (await readSpec('mobile.spec.js'))
  .replace("await fill(page,'Ngày bắt đầu',tomorrow);await fill(page,'Giờ bắt đầu','13:00');await fill(page,'Giờ kết thúc','15:00');",
    "await fill(page,'Ngày bắt đầu',tomorrow);await fill(page,'Giờ bắt đầu','13:00');\n  await expect(page.getByRole('switch',{name:'Đổi thời lượng (mặc định 120 phút)',exact:true})).toBeVisible();")
  .replace("expect(direct.serviceId).toBe(scheduleService.service.id);",
    "expect(direct.serviceId).toBe(scheduleService.service.id);\n  expect(Date.parse(direct.endsAt)-Date.parse(direct.startsAt)).toBe(120*60000);")
  .replace("expect(slot.salesStatus).toBe('OPEN');",
    "expect(slot.salesStatus).toBe('OPEN');\n  expect(Date.parse(slot.endsAt)-Date.parse(slot.startsAt)).toBe(120*60000);")
  .replaceAll("error=>errors.push(error.message)", "error=>errors.push((error.stack ?? error.message).split('\\n').slice(0,5).join('\\n'))")
  .replace("await visitor.screenshot({path:'../../.cache/ui-audit/flutter-room-live.png'});",
    `await visitor.screenshot({path:${JSON.stringify(fileURLToPath(new URL('playwright-public-room.png', output)))}});`);
assert.match(onboard, /getByRole\('switch',\{name:'Đổi thời lượng/);
await writeFile(new URL('mobile.spec.js', temp), onboard);
const verify = (await readSpec('bookings.spec.js')).replace(
  "const fixture=await seed(request,'Trải nghiệm thử khôi phục');",
  "const fixture=await seed(request,'Trải nghiệm thử khôi phục',' Khôi phục độc lập');",
).replace("name:'Chọn lịch Phòng Booking A',exact:true", "name:'Chọn lịch Phòng Booking A Khôi phục độc lập',exact:true");
assert.match(verify, /name:'Chọn lịch Phòng Booking A Khôi phục độc lập'/);
await writeFile(new URL('bookings.spec.js', temp), verify);
const room = verify.slice(0, verify.indexOf("test('Flutter creates a mixed booking")) +
  await readFile(new URL('single-room-mock.spec.txt', import.meta.url), 'utf8');
await writeFile(new URL('room.spec.js', temp), room);
const offline = verify.slice(0, verify.indexOf("test('Flutter creates a mixed booking")) +
  await readFile(new URL('offline-booking.spec.txt', import.meta.url), 'utf8');
await writeFile(new URL('offline.spec.js', temp), offline);
const startHold = verify.indexOf("test('Flutter recovers a committed hold");
const priceStart = verify.indexOf("  const roomPath=", startHold);
const transportStart = verify.indexOf("  let committed", priceStart);
assert.ok(startHold > 0 && priceStart > startHold && transportStart > priceStart);
const transportTail = verify.slice(transportStart, verify.indexOf("  const recover=", transportStart));
const transport = verify.slice(0, verify.indexOf("test('Flutter creates a mixed booking")) +
  verify.slice(startHold, priceStart).replace('recovers a committed hold', 'independent response loss: recovers a committed hold') +
  transportTail.replace("'**/api/v1/bookings'", "url=>url.pathname.replace(/\\/$/,'')==='/api/v1/bookings'")
    .replace('let committed, sentBody, sendCount=0;', 'let committed, sentBody, sendCount=0, intercepted=false;')
    .replace("await route.abort('connectionreset');", "await route.abort('connectionreset');\n    intercepted=true;") + `
  await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();
  await expect.poll(()=>intercepted).toBe(true);
  const details=page.getByRole('heading',{name:'Chi tiết đặt chỗ',exact:true});
  const recover=page.getByRole('button',{name:'Đối chiếu yêu cầu',exact:true});
  await expect(details.or(recover).first()).toBeVisible();
  if(!await details.isVisible()){
    try { await recover.click({timeout:3000}); }
    catch(error) { if(!await details.isVisible())throw error; }
  }
  const recorded=await api(request,'/me/operations/'+sentBody.idempotencyKey+'?operation=HOLD',{token:guest});
  expect(recorded.status).toBe('RECORDED');
  await expect(page.getByText(new RegExp(committed.referenceCode))).toBeVisible();
  await expect(page.getByRole('button',{name:'Gửi lại cùng yêu cầu',exact:true})).toHaveCount(0);
  expect(sendCount).toBe(1);
  expect((await api(request,'/bookings',{token:guest})).items.map(row=>row.id)).toEqual([committed.id]);
  await testInfo.attach('finish-hold-recovery',{body:JSON.stringify({code:committed.referenceCode,sendCount,lookup:'RECORDED'}),contentType:'application/json'});
});
`;
await writeFile(new URL('transport.spec.js', temp), transport);
const config = `import base from ${JSON.stringify(new URL('playwright.config.js', client).href)};
export default {...base, testDir: ${JSON.stringify(fileURLToPath(temp))}, globalTeardown: ${JSON.stringify(fileURLToPath(new URL('e2e/teardown.js', client)))},
  webServer: base.webServer.map(server => ({...server, cwd: ${JSON.stringify(fileURLToPath(client))}, timeout: 240000}))};
`;
const configFile = new URL('playwright.config.mjs', temp);
await writeFile(configFile, config);
const cli = new URL('node_modules/@playwright/test/cli.js', source);
const mock = { NEP_TEST_PAYMENT_PROVIDER: 'mock', NEP_TEST_COOPERATION: '1', NEP_TEST_FULFILLMENT: '1', NEP_TEST_OUTBOUND: '1' };
const attempts = [
  { name: 'hold-replay', file: 'bookings.spec.js', filter: 'recovers a committed hold', env: {} },
  { name: 'onboarding-replay', file: 'mobile.spec.js', filter: 'registers a customer', env: mock },
  { name: 'single-room-mock', file: 'room.spec.js', filter: 'One room through Flutter with Mock payment', env: mock },
];
const transportCase = { name: 'hold-transport', file: 'transport.spec.js', filter: 'independent response loss', env: {} };
const selected = process.argv.includes('--resolved') ? [
  transportCase, { ...attempts[2], name: 'single-room-mock-final' }, { ...attempts[1], name: 'onboarding-final' },
] : process.argv.includes('--transport-final') ? [{ ...transportCase, name: 'hold-transport-final' }]
  : process.argv.includes('--remaining') ? [{ ...transportCase, name: 'hold-recovery-verified' },
    { ...attempts[1], name: 'onboarding-isolated' }]
  : process.argv.includes('--last-tests') ? [{ ...transportCase, name: 'hold-recovery-pathname' },
    { name: 'offline-ui', file: 'offline.spec.js', filter: 'Offline booking', env: {} }]
  : process.argv.includes('--closing-observations') ? [
    { name: 'offline-final', file: 'offline.spec.js', filter: 'Offline booking', env: {} },
    { ...attempts[1], name: 'onboarding-observe' },
  ] : process.argv.includes('--offline-verified') ? [
    { name: 'offline-completed', file: 'offline.spec.js', filter: 'Offline booking', env: {} },
  ] : attempts;
for (const test of selected) {
  const result = spawnSync(process.execPath, [fileURLToPath(cli), 'test', test.file, '--grep', test.filter, '--config',
    fileURLToPath(configFile), '--trace', 'off', '--output', fileURLToPath(new URL(test.name + '/', temp)), '--reporter=list,json'],
  { cwd: fileURLToPath(client), encoding: 'utf8', maxBuffer: 4_000_000,
    env: { ...process.env, ...test.env, PLAYWRIGHT_JSON_OUTPUT_FILE: fileURLToPath(new URL(test.name + '.raw.json', output)) } });
  await writeFile(new URL(test.name + '.log', output), result.stdout + result.stderr);
  console.log(JSON.stringify({ test: test.name, exitCode: result.status }));
}
