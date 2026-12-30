import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('../../',import.meta.url));
const state = join(root,'.cache','data-refresh-nep27');
const accounts = JSON.parse(await readFile(join(state,'accounts.json'),'utf8'));
const evidence = join(state,'screens');
const base = 'http://127.0.0.1:5000/api/v1';
const results = [];
const browser = await chromium.launch({channel:'chrome',headless:true});
await mkdir(evidence,{recursive:true});

const button = (page,name) => page.getByRole('button',{name,exact:typeof name==='string'}).first();
const tap = (page,name) => button(page,name).click({timeout:8000});
const mobile = () => browser.newPage({viewport:{width:430,height:930},serviceWorkers:'block'});
const first = async path => {
  const response = await fetch(base+path,{signal:AbortSignal.timeout(9000)});
  assert(response.ok,path+' '+response.status);
  return (await response.json()).data;
};
async function open(page,path) {
  await page.goto('about:blank');
  const response = await page.goto(path,{waitUntil:'domcontentloaded'});
  assert(response.ok());
  await page.locator('flt-semantics-placeholder').dispatchEvent('click',{timeout:25000});
}
async function find(page,name) {
  await page.mouse.move(210,750);
  for(let i=0;i<7;i++){
    if(await button(page,name).isVisible()) return tap(page,name);
    await page.mouse.wheel(0,500);
    await page.waitForTimeout(300);
  }
  return tap(page,name);
}
async function capture(page,name,action) {
  try {
    await action();
    await page.waitForTimeout(800);
    const snapshot = await page.locator('body').ariaSnapshot({timeout:5000});
    const status = /Máy chủ gặp lỗi|Không kết nối được|Chưa thể hoàn tất thao tác/.test(snapshot) ? 'UI_ERROR' : 'CAPTURED';
    await page.screenshot({path:join(evidence,name+'.png'),timeout:8000});
    results.push({name,status});
  } catch(error) {
    results.push({name,status:'BLOCKED',reason:error.message.split('\n')[0]});
  }
}
async function login(page,email) {
  const data = accounts[email];
  assert(data);
  const fields = page.locator('input');
  for(const [i,value] of [email,data.password].entries()){
    await fields.nth(i).click({timeout:12000});
    await page.keyboard.type(value);
  }
  await tap(page,'Đăng nhập');
  await button(page,data.role==='HOUSEHOLD'?'Lịch khách':'Chỉnh sửa hồ sơ').waitFor({timeout:15000});
}

async function customer() {
  const url = 'http://127.0.0.1:5005/mobile/';
  const page = await mobile();
  try {
    await capture(page,'01-khach-kham-pha',async()=>{
      await open(page,url);
      await button(page,'Đặt món').waitFor({timeout:15000});
    });
    for (const [name,type,segment,code,action] of [
      ['02-khach-thuc-don','services','dich-vu','NEP27-H01-S01',/Xem thực đơn/],
      ['03-khach-lich-trai-nghiem','services','dich-vu','NEP27-H01-S03',/Đặt ngay|Chọn lịch|Chọn giờ/],
      ['04-khach-lich-luu-tru','rooms','phong','NEP27-H01-R01',/Đặt ngay|Đặt phòng|Chọn ngày/],
    ]){
      await capture(page,name,async()=>{
        const {items} = await first('/public/'+type+'?pageSize=100');
        const row = items.find(item=>item.code===code);
        assert(row,'Public fixture not found');
        await open(page,url+'#/kham-pha/'+segment+'/'+row.id);
        if(action) await find(page,action);
        if(type==='rooms'){
          await page.waitForTimeout(800);
          const snapshot = await page.locator('body').ariaSnapshot();
          assert(/Chọn lịch ở|Chọn ngày lưu trú|Đặt phòng/.test(snapshot),'Room calendar not reached');
        }
      });
      if(type==='rooms')await capture(page,'04a-khach-luu-tru-xuyen-thang',async()=>{
        // Coordinates match the verified 430 × 930 calendar layout.
        await page.mouse.click(382,239);
        await page.waitForTimeout(400);
        await page.mouse.click(382,239);
        await page.waitForTimeout(400);
        assert((await page.locator('body').ariaSnapshot()).includes('Tháng 2, 2027'));
        await page.mouse.click(377,432);
        await page.mouse.click(382,239);
        await page.waitForTimeout(400);
        assert((await page.locator('body').ariaSnapshot()).includes('Tháng 3, 2027'));
        const [availability] = await Promise.all([
          page.waitForResponse(response=>{
            const url=new URL(response.url());
            return /^\/api\/v1\/public\/rooms\/\d+\/availability$/.test(url.pathname)
              && url.searchParams.get('checkInDate')==='2027-02-28'
              && url.searchParams.get('checkOutDate')==='2027-03-01';
          },{timeout:8000}),
          page.mouse.click(53,302),
        ]);
        assert(availability.ok() && (await availability.json()).data.available===true,'Room is not available overnight');
        const snapshot=await page.locator('body').ariaSnapshot();
        assert(snapshot.includes('Phòng còn trống') && snapshot.includes('Tháng 2, 2027'),'Cross-month stay not verified');
      });
    }
    await capture(page,'05-khach-chuyen-di',async()=>{
      await open(page,url);
      await tap(page,'Cá nhân');
      await login(page,'g1@nep-refresh.example.invalid');
      await tap(page,'Chuyến đi');
    });
  } finally {await page.close();}
}

async function host() {
  const page=await mobile();
  try{
    await capture(page,'06-ho-tong-quan',async()=>{
      await open(page,'http://127.0.0.1:5177/');
      await login(page,'h01@nep-refresh.example.invalid');
      await button(page,'Lịch khách').waitFor({timeout:15000});
    });
    await capture(page,'07-ho-lich',()=>tap(page,'Lịch khách'));
    await capture(page,'07a-ho-chi-tiet-don',async()=>{
      if(await button(page,'Xem đơn').isVisible())await tap(page,'Xem đơn');
      else await page.mouse.click(355,420);
      await page.waitForTimeout(700);
      const displayed = await page.locator('body').ariaSnapshot();
      assert(displayed.includes('Chi tiết đơn khách'),'Booking detail not reached');
    });
    const advance = async (n,month)=>{
      for(let i=0;i<n;i++){
        await button(page,'Khoảng sau').press('Enter',{timeout:8000});
        await page.waitForTimeout(250);
      }
      assert((await page.locator('body').ariaSnapshot()).includes('Tháng '+month+', 2027'),'Host calendar month not reached');
    };
    if((await page.locator('body').ariaSnapshot()).includes('Chi tiết đơn khách'))await page.goBack();
    await capture(page,'08-ho-don',()=>tap(page,/^Đơn khách/));
    await capture(page,'09-ho-so-tien',()=>tap(page,'Sổ tiền'));
    await capture(page,'07b-ho-lich-thang-01',async()=>{
      await tap(page,'Lịch khách');
      await page.mouse.click(216,218);
      await advance(2,1);
    });
    await capture(page,'07c-ho-lich-thang-02',()=>advance(3,2));
  } finally {await page.close();}
}

async function admin() {
  const page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  try{
    await capture(page,'10-admin-trang-chinh',async()=>{
      assert((await page.goto('http://127.0.0.1:5173/')).ok());
      if(!process.env.NEP_REFRESH_ADMIN_EMAIL||!process.env.NEP_REFRESH_ADMIN_PASSWORD) return;
      await page.getByLabel('Email').fill(process.env.NEP_REFRESH_ADMIN_EMAIL);
      await page.getByLabel('Mật khẩu').first().fill(process.env.NEP_REFRESH_ADMIN_PASSWORD);
      await tap(page,'Đăng nhập');
    });
    if(!process.env.NEP_REFRESH_ADMIN_EMAIL||!process.env.NEP_REFRESH_ADMIN_PASSWORD) {
      results.push({name:'admin-nghiep-vu',status:'BLOCKED',reason:'Phiên chạy chưa được cấp tài khoản Admin'});
    }
  } finally {await page.close();}
}

try {
  for (const path of ['/public/households?pageSize=100','/public/services?pageSize=100','/public/rooms?pageSize=100','/public/products?pageSize=100']){
    const data = await first(path);
    assert(data.total>0);
    results.push({name:path,status:'HTTP_OK',items:data.total});
  }
  const journeys = await Promise.allSettled([customer(),host(),admin()]);
  for (const [index,journey] of journeys.entries()) {
    if (journey.status==='rejected') {
      results.push({name:['khach','ho','admin'][index],status:'BLOCKED',reason:journey.reason.message.split('\n')[0]});
    }
  }
} finally {
  await browser.close();
  await writeFile(join(state,'ui.json'),JSON.stringify(results,null,2)+'\n');
  console.log(JSON.stringify(results));
}
