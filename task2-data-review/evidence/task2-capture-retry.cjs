const {chromium} = require('playwright');
const {writeFile, readFile, mkdir, stat} = require('node:fs/promises');
const path = require('node:path');
const root = process.argv[2];
const builds = process.argv[3] || 'web';
const out = path.join(root,'screenshots');
const mock = 'http://127.0.0.1:5097';
const url = 'http://127.0.0.1:5096';
const hostUrl = 'http://127.0.0.1:5266';
const mime = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.ttf':'font/ttf','.woff2':'font/woff2','.otf':'font/otf','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.css':'text/css'};
const password = process.env.NEP_TASK2_DEMO_CUSTOMER_PASSWORD;
const proof = [];
const report = path.join(root,'evidence','task2-live-ui-retry.json');

async function routeFor(context, app) {
  await context.route('**/*', async route => {
    const target = new URL(route.request().url());
    if (!['127.0.0.1'].includes(target.hostname)) return route.continue();
    if (['/api/','/media/'].some(prefix => target.pathname.startsWith(prefix))) {
      const origin=route.request().headers().origin??(app==='flutter_ho'?hostUrl:url);
      const responseHeaders={
        'access-control-allow-origin':origin,
        'access-control-allow-methods':'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'access-control-allow-headers':'authorization, content-type, x-correlation-id, last-event-id',
      };
      if (route.request().method()==='OPTIONS') return route.fulfill({status:204,headers:responseHeaders});
      if (target.pathname.endsWith('/changes/stream') || route.request().resourceType() === 'eventsource') return route.abort();
      try {
        const response = await route.fetch({url:mock+target.pathname+target.search,headers:{...route.request().headers(),origin:mock},timeout:16000});
        return await route.fulfill({response,headers:{...response.headers(),...responseHeaders}});
      } catch { return route.abort(); }
    }
    if (![url,hostUrl].includes(target.origin)) return route.continue();
    if (target.pathname.includes('service_worker')) return route.fulfill({status:404,body:''});
    const pathname = app === 'flutter_khach' ? target.pathname.replace(/^\/mobile/,'') : target.pathname;
    const home = path.resolve(builds,app);
    const file = path.resolve(home,'.'+decodeURIComponent(pathname));
    if (file!==home && !file.startsWith(home+path.sep)) return route.abort();
    try {
      const actual = (await stat(file)).isDirectory() ? path.join(file,'index.html') : file;
      return await route.fulfill({status:200,body:await readFile(actual),contentType:mime[path.extname(actual)]??'application/octet-stream'});
    } catch { return route.fulfill({status:404,body:''}); }
  });
}

async function screenshot(page, role, checkpoint, width, extra={}) {
  const stamp = role+'-'+checkpoint+'-'+width;
  const image=stamp+'.png';
  if (page.isClosed()) throw Error('Unexpectedly closed');
  await page.screenshot({path:path.join(out,image)});
  const dimensions=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,height:innerHeight}));
  proof.push({role,checkpoint,viewport:dimensions,screenshot:image,...extra,
      status:dimensions.scrollWidth<=dimensions.width?'PASS':'FAIL'});
  console.log(JSON.stringify(proof.at(-1)));
}
const btn=(page,name)=>page.getByRole('button',{name,exact:true}).first();
async function startup(page,link) {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(link);
  await page.locator('flt-semantics-placeholder').evaluate(node=>node.click(),{},{timeout:30000});
  return errors;
}
async function fill(page,name,value) {
  const textbox=page.getByRole('textbox',{name:new RegExp('^'+name)}).first();
  await textbox.focus();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await textbox.fill(value);
}
async function login(page,role) {
  if(role==='customer') await btn(page,'Cá nhân').click();
  if(!await page.getByRole('textbox',{name:/^Email/}).first().isVisible()) {
    await btn(page,'Đăng nhập').click();
  }
  await fill(page,'Email',role==='customer'?'khach1.nepdemo@example.invalid':'conchim.nepdemo@example.invalid');
  await fill(page,'Mật khẩu',password);
  const response=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/v1/auth/login');
  await btn(page,'Đăng nhập').click();
  if((await response).status()!==200) throw Error('Demo login failed');
}
async function scoped(label,work,page) {
  try { await work(); }
  catch(e) {
    proof.push({checkpoint:label,status:'FAIL',reason:e.message.split('\n')[0]});
    console.log(JSON.stringify(proof.at(-1)));
    if(page) await writeFile(path.join(root,'evidence',label+'-browser-state.txt'), (await page.locator('body').ariaSnapshot()).slice(0,9500));
  }
  finally { await writeFile(report,JSON.stringify(proof,null,2)+'\n'); }
}

(async()=>{
 await mkdir(out,{recursive:true});
 const browser=await chromium.launch({channel:'chrome'});
 const cases=[];
 const check=async(name,work,page)=>{
  try{await work();}
  catch(e){
   cases.push({name,result:'NOT CAPTURED',reason:e.message.split('\\n')[0]});
   if(page)await writeFile(path.join(root,'evidence',name+'-browser-state.txt'),await page.locator('body').ariaSnapshot().catch(()=>'')); 
  }
 };
 const expectText=async(page,text)=>{
   await page.waitForFunction(selector=>document.querySelector('flt-semantics')!==null,{}, {timeout:5000});
   const end=Date.now()+15000;
   while(!(await page.locator('body').ariaSnapshot()).includes(text)){
     if(Date.now()>=end)throw Error('Expected visible UI text missing: '+text);
     await new Promise(r=>setTimeout(r,200));
   }
 };
 try{
   const ctr=await browser.newContext({viewport:{width:430,height:1350},serviceWorkers:'block'});
   await routeFor(ctr,'flutter_khach');
   const page=await ctr.newPage();
   await startup(page,url+'/mobile/');
   await check('customer-discovery',async()=>{
      await expectText(page,'Điểm phục vụ');
      await expectText(page,'Nội dung nổi bật');
      await screenshot(page,'task2-customer','discovery',430,{source:'Flutter customer / demo snapshot'});
   },page);
   await check('customer-map',async()=>{
      await btn(page,'Bản đồ').click();
      await expectText(page,'Chỉ đường tới điểm phục vụ');
      await expectText(page,'Chọn điểm để mở ứng dụng chỉ đường.');
      await page.getByText(/Nhà nghỉ Ven Gió/).first().waitFor();
      await screenshot(page,'task2-customer','directions',430,{source:'Flutter customer / demo snapshot, no external map action'});
      await page.getByRole('button',{name:/Quay lại/}).first().click();
   },page);
   await check('customer-search',async()=>{
      await btn(page,'Lưu trú').click();
      await expectText(page,'Tìm thấy 4 kết quả');
      await screenshot(page,'task2-customer','rooms-catalog',430,{source:'Flutter customer / demo snapshot'});
      const t=page.getByRole('textbox').first();
      await t.focus();
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      await t.fill('Ven Gió');
      await t.press('Enter');
      await expectText(page,'Tìm thấy 1 kết quả');
      await screenshot(page,'task2-customer','search-ven-gio',430,{source:'Flutter customer / demo snapshot'});
   },page);
   await check('customer-place',async()=>{
      const rows=(await(await fetch(mock+'/api/v1/public/places')).json()).data.items;
      const row=rows.find(x=>x.title.includes('Ven Gió'));
      const tab=await ctr.newPage();
      await startup(tab,url+'/mobile/#/kham-pha/diem/'+row.id);
      await expectText(tab,row.title);
      await expectText(tab,'Liên hệ');
      await screenshot(tab,'task2-customer','place-detail',430,{source:'Flutter customer / demo snapshot'});
      await tab.close();
   },page);
   const admin=await browser.newPage({viewport:{width:1400,height:1050}});
   // Browser uses the local React test instance; only synthetic sign-in and reads.
   const adminUrl='http://127.0.0.1:5257';
   try{
     await admin.goto(adminUrl);
     await admin.getByLabel('Email',{exact:false}).fill('ui-admin@example.invalid');
     await admin.getByLabel('Mật khẩu',{exact:false}).first().fill(process.env.NEP_TASK2_DEMO_ADMIN_PASSWORD);
     await admin.getByRole('button',{name:'Đăng nhập',exact:true}).click();
     const nav=admin.getByRole('navigation',{name:'Điều hướng quản trị'});
     await nav.waitFor({timeout:20000});
     for(const [control,name] of [['Danh mục','categories'],['Điểm phục vụ','places'],['Dịch vụ / trải nghiệm','services'],['Sản phẩm địa phương','products'],['Banner Khám phá','banners'],['Bài viết địa phương','articles']]){
       await check('admin-'+name,async()=>{
         const data=admin.waitForResponse(r=>r.ok()&&r.request().method()==='GET'&&new URL(r.url()).pathname.includes('/api/v1/admin/'),{timeout:10000});
         data.catch(()=>{});
         await nav.getByRole('button',{name:control,exact:true}).click();
         await data;
         const approved=admin.getByRole('button',{name:'Đã duyệt',exact:true});
         if(await approved.isVisible()){
           const ended=admin.waitForResponse(r=>r.ok()&&r.request().method()==='GET'&&new URL(r.url()).pathname.includes('/api/v1/admin/'),{timeout:10000});
           ended.catch(()=>{});
           await approved.click();
           await ended;
         }
         await admin.getByRole('heading',{name:(name==='categories'?'Phân loại nội dung':control),exact:true}).first().waitFor({timeout:9000});
         await admin.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
         await screenshot(admin,'task2-admin',name,1400,{source:'React Admin / isolated 5097 demo'});
       },admin);
     }
   }catch(e){cases.push({name:'admin-login',result:'NOT CAPTURED',reason:e.message.split('\\n')[0]});}
 } finally {
    await browser.close();
    await writeFile(path.join(root,'evidence','task2-live-ui-retry.json'),JSON.stringify({screens:proof,cases},null,2)+'\\n');
 }
})().catch(e=>{console.error(e.message);process.exitCode=1});
