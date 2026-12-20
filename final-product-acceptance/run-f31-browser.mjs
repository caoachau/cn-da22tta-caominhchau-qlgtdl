import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { source } from '../task2-data-implementation/runtime.mjs';

const mode = process.argv[2];
const phase = process.env.NEP_ACCEPTANCE_PHASE ?? 'f31';
const label = process.env.NEP_ACCEPTANCE_RUN_LABEL ?? mode;
assert.match(label,/^[a-z0-9-]+$/);
assert.ok(['f31','f32','freeze'].includes(phase));
const currentAcceptance=phase!=='f31';
assert.ok(['admin', 'direct', 'mock', 'extra', 'review', 'recover', 'extra-retry', 'recover-verified',
  'close-refund', 'close-payout', 'close-review', 'close-dispute', 'close-supplement', 'resolve-supplement-ui', 'onboard-ui', 'payout-reload', 'adjusted-date', 'offline-only',
  'sync-supplement', 'supplement-api', 'dispute-only', 'admin-reject-only', 'fulfillment-only', 'verify-payout', 'prove-payout-ledger'].includes(mode));
assert.equal(process.env.NODE_ENV, 'test');
if(currentAcceptance){
  const bundle=await readFile(pathToFileURL(join(process.env.UI_TEST_MOBILE_ROOT,'main.dart.js')), 'utf8');
  assert.ok(bundle.includes('http://127.0.0.1:5000/api/v1'),'The isolated Flutter bundle needs its absolute loopback API URL');
}
const original = new URL('frontend/admin-web/', source);
const temporary = new URL(`.cache/${phase}-e2e-${label}/`, source);
const evidence = new URL(`evidence/${phase}/`, import.meta.url);
await mkdir(temporary, { recursive: true });
const fixtures = name => readFile(new URL(name, import.meta.url), 'utf8');
const specs = name => readFile(new URL('e2e/' + name, original), 'utf8');
const relocate = source => source
  .replace("'../../../backend/test/support/ui-addresses.js'", "'../../backend/test/support/ui-addresses.js'")
  .replaceAll(/await (admin|host|visitor)\.screenshot\(\{path:'\.\.\/\.\.\/\.cache\/ui-audit\/([^']+)'\}\);/g,
    (_, page, name) => `await ${page}.screenshot({path:${JSON.stringify(fileURLToPath(new URL(name, temporary)))}});`);
const bookings = relocate(await specs('bookings.spec.js')).replace(
  "await page.getByRole('button',{name:'Chọn lịch Phòng Booking A Khôi phục độc lập',exact:true}).click();",
  `const search=page.getByRole('banner').getByRole('textbox');
  await search.focus();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await search.fill('Khôi phục độc lập');
  await search.press('Enter');
  const fixtureCard=page.getByRole('button',{name:'Xem chi tiết Phòng Booking A Khôi phục độc lập',exact:true});
  await expect(fixtureCard).toHaveCount(1);
  await fixtureCard.click({position:{x:60,y:70}});
  await page.getByRole('button',{name:'Đặt ngay',exact:true}).click();`,
).replaceAll("  await expect(page.getByText(/Giá cũ 400.000đ · Giá mới 450.000đ/)).toBeVisible();",
  "  await expectVisibleQuoteChange(page, testInfo);")
  + `
async function expectVisibleQuoteChange(page, testInfo) {
  const fs = await import('node:fs/promises');
  const {execFileSync} = await import('node:child_process');
  const screenshot = testInfo.outputPath('price-' + crypto.randomUUID() + '.png');
  await expect.poll(async () => {
    const refresh = page.getByRole('button',{name:'Kiểm tra và lấy báo giá',exact:true});
    await expect(refresh).toBeEnabled();
    await refresh.scrollIntoViewIfNeeded();
    await page.screenshot({path:screenshot});
    const text = execFileSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',
      ${JSON.stringify(fileURLToPath(new URL('f31-ocr.ps1', import.meta.url)))},screenshot],{encoding:'utf8'});
    return text.normalize('NFD').replace(/\\p{M}/gu,'').toLowerCase().replace(/o/g,'0').replace(/\\s+/g,'');
  },{timeout:10000}).toMatch(/400[.,]?000.{1,20}450[.,]?000.{1,30}50[.,]?000/);
  await testInfo.attach('quote-change-visually-confirmed',{body:await fs.readFile(screenshot),contentType:'image/png'});
}
`;
const prefix = bookings.slice(0, bookings.indexOf("test('Flutter creates a mixed booking"));
assert.ok(prefix.includes('async function seed'));
const transportStart = bookings.indexOf("test('Flutter recovers a committed hold");
const price = bookings.indexOf('  const roomPath=', transportStart);
const transport = bookings.indexOf('  let committed', price);
assert.ok(transportStart > 0 && price > 0 && transport > 0);
const fulfillmentSource = bookings.slice(bookings.indexOf("test('Flutter completes arrival"), transportStart);
const fulfillment=currentAcceptance?fulfillmentSource.replace("name:'Tất cả',exact:true", 'name:/^Sắp tới/'):fulfillmentSource;
const afterCompletion = "    await expect(page.getByRole('button',{name:'Viết đánh giá',exact:true})).toBeVisible();";
assert.ok(fulfillment.includes(afterCompletion));
const review = prefix + fulfillment.replace('Flutter completes arrival and service', 'Flutter and Admin approve guest review and host reply after arrival')
  .replace(afterCompletion, afterCompletion + '\n' + await fixtures('f31-review-steps.txt'));
const settlement = prefix + fulfillment.replace('Flutter completes arrival and service', 'Admin settles and reconciles a payout after fulfillment')
  .replace("name:'Tất cả',exact:true", 'name:/^Sắp tới/')
  .replace(afterCompletion, afterCompletion + '\n' + await fixtures(currentAcceptance?'f32-payout-steps.txt':'f31-payout-steps.txt'));
const afterArrival = "    await testInfo.attach('household-checked-in'";
assert.ok(fulfillment.includes(afterArrival));
const dispute = prefix + fulfillment.slice(0, fulfillment.indexOf(afterArrival))
  .replace('Flutter completes arrival and service', 'Flutter guest and household submit a dispute and Admin resolves it') +
  '\n' + await fixtures('f31-dispute-steps.txt') +
  '\n  }finally{await setClock(null);await host.close();}\n});\n';
const supplementSteps=await fixtures('f31-supplement-steps.txt');
const supplementSource=mode==='resolve-supplement-ui'?
  supplementSteps.slice(0,supplementSteps.indexOf('    const entered=')) + await fixtures('f32-supplement-ui.txt') +
  supplementSteps.slice(supplementSteps.indexOf("    await tap(page,'Tải lại chi tiết');")):supplementSteps;
const supplement = prefix.replace('return {owner,guest,rooms,day,end};', 'return {owner,guest,rooms,day,end,service:s};') +
  fulfillment.slice(0, fulfillment.indexOf(afterArrival))
    .replace("test('Flutter completes arrival and service in both roles using the isolated Mock clock',",
      `for (const decision of ['accept','reject']) test('${mode==='resolve-supplement-ui'?'F3.2 host prepares supplement through Flutter, guest decision ':'Flutter supplement decision '}' + decision,`) +
  '\n' + supplementSource +
  '\n  }finally{await setClock(null);await host.close();}\n});\n';
const beforeArrival = '    await setClock(current.items[0].startsAt);';
assert.ok(fulfillment.includes(beforeArrival));
const refund = prefix + fulfillment.slice(0, fulfillment.indexOf(beforeArrival))
  .replace('Flutter completes arrival and service in both roles using the isolated Mock clock', 'Flutter cancellation and Admin Mock refund reconcile across roles') +
  '\n' + await fixtures('f31-refund-steps.txt') +
  '\n  }finally{await setClock(null);await host.close();}\n});\n';
const changeStart = bookings.indexOf("test('Flutter customer requests a date change");
const changeEnd = bookings.indexOf("test('a customer asks", changeStart);
const dateChange = bookings.slice(changeStart, changeEnd);
const paymentCall = dateChange.indexOf('    await api(request,' + String.fromCharCode(96) + '$' + '{adminBooking}/demo-payments/' + '$' + '{adjustment.id}');
const paymentEnd = dateChange.indexOf('    });', paymentCall);
assert.ok(paymentCall > 0 && paymentEnd > paymentCall);
const adjusted = (dateChange.slice(0, paymentCall) + await fixtures('f31-adjustment-payment.txt') +
  dateChange.slice(paymentEnd + '    });'.length)).replace('Flutter customer requests a date change', 'Flutter and Admin complete a paid date change');
const offlineSource = await fixtures('offline-booking.spec.txt');
const offline=currentAcceptance?offlineSource.replace('new Date(Date.parse(fixture.day) - 86400000).toISOString().slice(0, 10)', 'fixture.day')
  .replace('sameDay, fixture.day','sameDay, fixture.end').replace('checkOutDate:fixture.day','checkOutDate:fixture.end')
  .replace('  await tap(/Phòng Booking A Trực tiếp/);',`  await tap(/Phòng Booking A Trực tiếp/);
  await tap(/^.+ → .+$/);
  await tap(/Chuyển sang chế độ nhập|Switch to input/);
  const dateText=date=>date.split('-').reverse().join('/');
  await fill(page,'Ngày nhận phòng.*',dateText(sameDay));
  await fill(page,'Ngày trả phòng.*',dateText(fixture.end));
  await tap('OK');`):offlineSource;
const reportCheck = "  expect(same.booking.summary.receivedVnd).toBe(150000);";
assert.ok(offline.includes(reportCheck));
const originalMobile=relocate(await specs('mobile.spec.js'));
let mobile=originalMobile;
if(mode==='onboard-ui'){
  const before=mobile.indexOf("  if(process.env.NEP_TEST_COOPERATION==='1'){");
  const startServices=mobile.indexOf('  const tomorrow=',before);
  const endDirectSlot=mobile.indexOf("  await back(page,'Dịch vụ lịch Flutter');", startServices);
  assert.ok(before>0&&startServices>before&&endDirectSlot>startServices);
  const serviceSteps=mobile.slice(startServices,endDirectSlot).replace(
    "  await api(request,`/admin/service-submissions/${scheduleService.profile.revisionId}/review`,{token:admin.accessToken,method:'POST',body:{version:scheduleService.profile.version,decision:'APPROVED'}});",`
  await adminTap('Dịch vụ / trải nghiệm');
  await operator.getByRole('row').filter({hasText:'Dịch vụ lịch Flutter'}).getByRole('button',{name:/Xem/}).click();
  response=changed(operator,'/admin/service-submissions/'+scheduleService.profile.revisionId+'/review');
  await adminTap('Duyệt phiên bản này');
  await saved(response);`);
  const leaveDuringRefresh=phase==='freeze'?await fixtures('freeze-cooperation-navigation.txt'):'';
  mobile=mobile.slice(0,before)+await fixtures('f32-onboarding-cooperation.txt')+leaveDuringRefresh+"\n  await hostTap('Dịch vụ');\n"+
    serviceSteps+await fixtures('f32-onboarding-sell.txt')+'\n  expect(errors).toEqual([]);\n});\n';
  mobile=mobile.replace('Flutter registers a customer, submits a household and room, then shows the approved room publicly',
    'F3.2 activates a household, approves a service and books it through the three screens');
  mobile=mobile.replace("page.on('pageerror',error=>errors.push(error.message));",
    "page.on('pageerror',error=>{errors.push(error.message); console.log('F3.2 Flutter error stack',error.stack??error.message);});\n"+
    "  page.on('console',message=>{if(message.type()==='error')console.log('F3.2 Flutter console',message.text());});");
}
const assetContents = {
  'bookings.spec.js': bookings,
  'mobile.spec.js': mobile,
  'workflows.spec.js': relocate(await specs('workflows.spec.js')),
  'complaints.spec.js': relocate(await specs('complaints.spec.js')),
  'room.spec.js': prefix + await fixtures('single-room-mock.spec.txt'),
  'offline.spec.js': prefix + offline,
  'offline-report.spec.js': prefix + offline.replace('Offline booking from household screen uses the shared room availability and cash ledger',
    'Offline booking revenue appears in the direct household report')
    .replace('async ({page, request}) =>', 'async ({page, request}, testInfo) =>')
    .replace(reportCheck, reportCheck + '\n' + await fixtures('f31-direct-report-steps.txt')),
  'transport.spec.js': (prefix + bookings.slice(transportStart, price)
    .replace('recovers a committed hold', 'independent response loss: recovers a committed hold') +
    bookings.slice(transport, bookings.indexOf('\nasync function expectVisibleQuoteChange', transport)))
    .replaceAll('Khôi phục độc lập', 'Gián đoạn độc lập'),
  'mixed-menu.spec.js': prefix + await fixtures('f31-mixed-menu.spec.txt'),
  'review.spec.js': review,
  'payout.spec.js': settlement,
  'fulfillment-only.spec.js': prefix + fulfillment,
  'payout-reload.spec.js': settlement.replace('Admin settles and reconciles a payout after fulfillment',
    'Admin recovers a committed payout after response loss and page reload'),
  'dispute.spec.js': dispute,
  'supplement.spec.js': supplement,
  'refund.spec.js': refund,
  'date-payment.spec.js': prefix + adjusted,
};
for (const [name, body] of Object.entries(assetContents)) await writeFile(new URL(name, temporary), body);
let serverCommand;
const synchronizeClock=['sync-supplement','supplement-api','resolve-supplement-ui'].includes(mode);
const bindLocalBundle=currentAcceptance&&process.env.UI_TEST_API_PORT!=='5000';
if (synchronizeClock || bindLocalBundle) {
  const originalServer = new URL('backend/test/support/ui-server.js', source);
  const stagedServer = new URL('ui-server.mjs', temporary);
  const originalSource = await readFile(originalServer, 'utf8');
  let staged=originalSource.replaceAll(/from '(\.\.?\/[^']+)'/g,
    (_, specifier) => `from '${new URL(specifier, originalServer).href}'`);
  if(synchronizeClock){
    assert.equal(process.env.NEP_TEST_PAYMENT_PROVIDER, 'mock');
    assert.ok(process.env.NEP_TEST_FULFILLMENT_CLOCK_FILE);
    const requestDatabase = 'customerRequestService:createCustomerRequestService({database:access,';
    assert.ok(staged.includes(requestDatabase));
    staged=staged.replace('  const app=createApp', `  // Keep proposal deadlines on the isolated clock used by booking payments.
  const requestAccess = {...access, transaction: work => access.transaction(async connection => {
    const execute = connection.execute;
    connection.execute = async function (statement, values) {
      if (statement?.sql === 'SELECT UTC_TIMESTAMP(6) now_at') {
        const {now} = JSON.parse(await fs.readFile(clockFile, 'utf8'));
        if (now !== null) {
          const at = new Date(now);
          if (Number.isNaN(+at)) throw new Error('Invalid fixture clock');
          return [[{now_at: at}]];
        }
      }
      return execute.call(connection, statement, values);
    };
    try { return await work(connection); }
    finally { connection.execute = execute; }
  })};
  const app=createApp`)
      .replace(requestDatabase, 'customerRequestService:createCustomerRequestService({database:requestAccess,');
  }
  if(bindLocalBundle){
    const response="res.end(await fs.readFile(target));";
    assert.ok(staged.includes(response));
    staged=staged.replace('  server=createServer(', '  let boundMobileScript;\n  server=createServer(')
      .replace(response,`if(url.pathname==='/mobile/main.dart.js'){
        boundMobileScript??=(await fs.readFile(target,'utf8')).replaceAll('http://127.0.0.1:5000/api/v1',apiOrigin+'/api/v1');
        res.end(boundMobileScript);
      }else res.end(await fs.readFile(target));`);
  }
  await writeFile(stagedServer, staged);
  serverCommand = `node "${fileURLToPath(stagedServer).replaceAll('\\', '/')}"`;
}
const config = `import base from ${JSON.stringify(new URL('playwright.config.js', original).href)};
export default {...base, testDir: ${JSON.stringify(fileURLToPath(temporary))}, globalTeardown: ${JSON.stringify(fileURLToPath(new URL('e2e/teardown.js', original)))},
  webServer: base.webServer.map((server, index) => ({...server, cwd: ${JSON.stringify(fileURLToPath(original))}, timeout: 240000,
    ${serverCommand ? `command: index === 0 ? ${JSON.stringify(serverCommand)} : server.command,` : ''}}))};
`;
const configFile = new URL('playwright.config.mjs', temporary);
await writeFile(configFile, config);
const playwright = new URL('node_modules/@playwright/test/cli.js', source);
const args = {
  admin: ['workflows.spec.js', 'complaints.spec.js'],
  direct: ['bookings.spec.js', 'transport.spec.js', 'offline.spec.js', '--grep-invert', 'isolated Mock clock'],
  mock: ['bookings.spec.js', 'mobile.spec.js', 'room.spec.js', '--grep',
    'date change|isolated Mock clock|registers a customer|One room through Flutter'],
  extra: ['mixed-menu.spec.js', 'offline-report.spec.js'],
  'extra-retry': ['mixed-menu.spec.js', 'offline-report.spec.js'],
  review: ['review.spec.js', 'payout.spec.js', 'date-payment.spec.js', 'dispute.spec.js', 'supplement.spec.js', 'refund.spec.js'],
  recover: ['bookings.spec.js', 'transport.spec.js', '--grep', 'recovers a committed hold'],
  'recover-verified': ['bookings.spec.js', 'transport.spec.js', '--grep', 'recovers a committed hold'],
  'close-refund': ['refund.spec.js'],
  'close-payout': ['payout.spec.js'],
  'close-review': ['review.spec.js'],
  'close-dispute': ['dispute.spec.js', 'offline-report.spec.js'],
  'close-supplement': ['supplement.spec.js'],
  'sync-supplement': ['supplement.spec.js', '--grep', 'decision accept'],
  'supplement-api': ['supplement.spec.js'],
  'dispute-only': ['dispute.spec.js'],
  'admin-reject-only': ['workflows.spec.js','--grep','Admin rejects a submitted version'],
  'fulfillment-only': ['fulfillment-only.spec.js'],
  'resolve-supplement-ui': ['supplement.spec.js'],
  'onboard-ui': ['mobile.spec.js'],
  'payout-reload': ['payout-reload.spec.js'],
  'adjusted-date': ['date-payment.spec.js'],
  'offline-only': ['offline.spec.js','offline-report.spec.js'],
  'verify-payout': ['payout.spec.js'],
  'prove-payout-ledger': ['payout.spec.js'],
}[mode];
const child = spawnSync(process.execPath, [fileURLToPath(playwright), 'test', '--config', fileURLToPath(configFile),
  '--trace', 'off', '--output', fileURLToPath(new URL('results/', temporary)), '--reporter=list,json', ...args],
{ cwd: fileURLToPath(original), stdio: 'inherit',
  env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: fileURLToPath(new URL(label + '.raw.json', evidence)) } });
process.exitCode = child.status ?? 1;
