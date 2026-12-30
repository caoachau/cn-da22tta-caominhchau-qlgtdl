import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dateInVietnam, readJson, saveJson, stateDirectory} from './runtime.mjs';

const directory = stateDirectory(process.argv[2] ?? dateInVietnam());
const instance = await readJson(new URL('instance.json', directory));
const evidence = new URL('screens/', directory);
await mkdir(evidence, {recursive:true});
const browser = await chromium.launch({channel:'chrome', headless:true});
const button = (page,name) => page.getByRole('button',{name,exact:typeof name==='string'}).last();
const tap = (page,name) => button(page,name).click({timeout:5000});
const results = [];
const articleOnly=process.argv.includes('--article');
async function tapAfterScroll(page,name) {
  for(let attempt=0;attempt<6;attempt++){
    if(await button(page,name).isVisible())return tap(page,name);
    await page.mouse.move(213,742);
    await page.mouse.wheel(0,420);
    await page.waitForTimeout(300);
  }
  await tap(page,name);
}
async function showArticles(page) {
  await page.mouse.move(213,710);
  for(let attempt=0;attempt<9;attempt++){
    await page.mouse.wheel(0,650);
    await page.waitForTimeout(360);
  }
  if((await page.locator('body').ariaSnapshot()).includes('Câu chuyện bản địa'))return;
  throw Error('Chưa tìm thấy mục Câu chuyện bản địa trên màn Khám phá');
}

async function login(page,role,email) {
  if (role==='admin') {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Mật khẩu').first().fill(instance.password);
  } else {
    if (role==='customer') await tap(page,'Cá nhân');
    if (!await page.getByRole('textbox',{name:/^Email/}).count()) await tap(page,'Đăng nhập');
    for (const [label,value] of [[/^Email/,email],[/^Mật khẩu/,instance.password]]) {
      const field = page.getByRole('textbox',{name:label}).first();
      await field.focus();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await field.fill(value);
    }
  }
  const outcome = page.waitForResponse(response=>response.url().includes('/auth/login')&&response.request().method()==='POST');
  outcome.catch(()=>{});
  await tap(page,'Đăng nhập');
  if (!(await outcome).ok()) throw Error('Đăng nhập thất bại');
}

async function check(page,name,action) {
  try {
    await action();
    await page.waitForTimeout(1400);
    const snapshot = await page.locator('body').ariaSnapshot({timeout:5000});
    if (/Không kết nối được|Chưa thể hoàn tất thao tác/.test(snapshot)) throw Error('Giao diện báo lỗi');
    if (!name.includes('-ve-')) {
      await page.screenshot({path:fileURLToPath(new URL(name+'.png',evidence)),timeout:8000});
    }
    results.push({name,status:'CAPTURED'});
  } catch(error) {
    results.push({name,status:'NOT_CAPTURED',reason:error.message.split('\n')[0]});
  }
}

async function capture(role,port,viewport,email,steps) {
  const page = await browser.newPage({viewport});
  page.on('pageerror',error=>results.push({role,status:'PAGE_ERROR',reason:error.message.split('\n')[0]}));
  try {
    await page.goto('http://127.0.0.1:'+port,{waitUntil:'domcontentloaded'});
    if (role!=='admin') await page.locator('flt-semantics-placeholder').dispatchEvent('click',{timeout:30000});
    await login(page,role,email+'@nep.example.invalid');
    for (const [name,label] of steps) await check(page,role+'-'+name,async()=>{
      if(typeof label==='function')await label(page);
      else if(label)await tap(page,label);
    });
  } catch(error) {
    results.push({role,status:'BLOCKED',reason:error.message.split('\n')[0]});
  } finally {
    await page.close();
  }
}

try {
  if(articleOnly){
    const before=await readJson(new URL('ui-results.json',directory));
    results.push(...before.filter(row=>row.name!=='customer-bai-viet'));
    await capture('customer',5191,{width:430,height:930},'minhanh',[
      ['ve-kham-pha-6','Khám phá'],['bai-viet',showArticles],
    ]);
  }else await Promise.all([
    capture('customer',5191,{width:430,height:930},'minhanh',[
      ['kham-pha','Khám phá'],['ho-dan','Hộ dân'],['chi-tiet-ho',page=>page.mouse.click(290,655)],
      ['ve-kham-pha-1','Khám phá'],['an-uong','Đặt món'],['chi-tiet-mon',/Gọi món dưới mái hiên/],
      ['thuc-don',/^Xem thực đơn|^Thực đơn/],['ve-kham-pha-2','Khám phá'],['trai-nghiem','Trải nghiệm'],
      ['ve-kham-pha-3','Khám phá'],['luu-tru','Lưu trú'],['ve-kham-pha-4','Khám phá'],
      ['san-pham','Đặc sản'],['chuyen-di','Chuyến đi'],['tin-nhan',/^Tin nhắn/],
      ['ve-kham-pha-5','Khám phá'],['bai-viet',showArticles],
    ]),
    capture('host',5197,{width:430,height:930},'co-sau',[
      ['hom-nay','Hôm nay'],['lich-khach','Lịch khách'],['don-khach',/^Đơn khách/],
      ['chi-tiet-don',/DC-\d+/],['ve-don-khach','Quay lại'],
      ['so-tien','Sổ tiền'],['tien-nep-chuyen',page=>tapAfterScroll(page,/^Xem tiền Nếp/)],
      ['ve-so-tien','Quay lại'],['nha-minh','Thêm'],['ho-so',/^Hồ sơ hộ dân/],
      ['ve-nha-minh','Quay lại'],['bai-viet',/^Bài viết địa phương/],['ve-nha-minh-2','Quay lại'],
      ['dich-vu',/^Xem tất cả dịch vụ/],
      ['chi-tiet-dich-vu',page=>page.mouse.click(274,264)],
      ['thuc-don',page=>tapAfterScroll(page,/^(Xem |Quản lý |Chỉnh sửa )?Thực đơn/i)],
    ]),
    capture('admin',5193,{width:1440,height:1000},'quantri',[
      ['tong-quan'],['ho-dan',/^Quản lý hộ dân$|^Hộ dân$/],['danh-muc',/^Danh mục$/],
      ['noi-dung','Kiểm soát nội dung'],
      ['don-dat',/^Đặt chỗ và sổ tiền$/],['giao-dich',/^Giao dịch tiền vào$/],
      ['quyet-toan',/^Quyết toán$/],['giai-ngan',/^Giải ngân$|^Lệnh giải ngân$/],
    ]),
  ]);
} finally {
  await browser.close();
  await saveJson(new URL('ui-results.json',directory),results);
  console.log(JSON.stringify(results));
}
