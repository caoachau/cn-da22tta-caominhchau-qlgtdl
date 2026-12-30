import {test,expect} from '@playwright/test';
import {apiOrigin,adminOrigin,hostOrigin} from '../../../backend/test/support/ui-addresses.js';
const base=`${apiOrigin}/api/v1`,password='An isolated booking browser acceptance password';
async function api(request,path,{token,method='GET',body}={}){
  const response=await request.fetch(`${base}${path}`,{method,headers:token?{Authorization:`Bearer ${token}`}:{},...(body?{data:body}:{})});
  const payload=await response.json();expect(response.ok(),`${method} ${path}: ${payload.error?.code??response.status()}`).toBeTruthy();return payload.data;
}
async function fill(page,label,value){const field=page.getByRole('textbox',{name:new RegExp(`^${label}( \\*)?$`)});await field.focus();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await field.fill(value);await expect(field).toHaveValue(value);}
function changed(page,path,method='POST'){return page.waitForResponse(r=>new URL(r.url()).pathname===`/api/v1${path}`&&r.request().method()===method);}
async function saved(response) {
  const result = await response;
  const path = new URL(result.url()).pathname;
  const payload = await result.json().catch(() => null);
  expect(result.ok(), `${result.request().method()} ${path}: HTTP ${result.status()} ${payload?.error?.code ?? ''}`).toBeTruthy();
  return payload.data;
}
async function mobileLogin(page,email){
  await page.setViewportSize({width:430,height:1500});await page.goto(`${apiOrigin}/mobile/`);await page.locator('flt-semantics-placeholder').evaluate(node=>node.click());await expect(page.getByRole('button',{name:'Khám phá ngay',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Cá nhân',exact:true}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await fill(page,'Email',email);await fill(page,'Mật khẩu',password);const response=changed(page,'/auth/login');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await saved(response);await expect(page.getByRole('heading',{name:'Đăng nhập',exact:true})).not.toBeVisible();
}
async function back(page){await page.getByRole('button',{name:/Quay lại/}).first().click();}
async function openBookingListing(page,title){
  const search=page.getByRole('banner').getByRole('textbox');
  await search.focus();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await search.fill(title);
  await search.press('Enter');
  await page.getByRole('button',{name:`Xem chi tiết ${title}`,exact:true}).click();
  await page.getByRole('button',{name:'Đặt ngay',exact:true}).click();
}
async function openHostBooking(page,reference,{upcoming=false}={}){
  await page.getByRole('button',{name:/^Đơn khách/}).click();
  if(upcoming) await page.getByRole('checkbox',{name:'Sắp đón',exact:true}).click();
  const name=new RegExp(reference);
  await page.getByRole('button',{name}).or(page.getByRole('group',{name})).last().click();
}
let fixtureAdmin;
async function seed(request, serviceTitle='Trải nghiệm Booking UI',{instantBooking=false,price=150000,uniqueCatalog=false,capacity=10}={}){
  fixtureAdmin??=await api(request,'/auth/login',{method:'POST',body:{email:'ui-admin@example.invalid',password:'Isolated UI test administrator password'}});
  const admin=fixtureAdmin,suffix=Date.now();
  const roomTitles=['Phòng Booking A','Phòng Booking B'].map(title=>uniqueCatalog?`${title} ${suffix}`:title);
  if(uniqueCatalog) serviceTitle=`${serviceTitle} ${suffix}`;
  const register=name=>api(request,'/auth/register',{method:'POST',body:{email:`${name}-${suffix}@example.invalid`,displayName:name,password,phone:'0901234567'}});
  const owner=await register('booking-host'),guest=await register('booking-guest'),token=owner.accessToken;
  const submit=async(path,data)=>api(request,path,{token,method:'POST',body:{revisionId:data.profile.revisionId,version:data.profile.version,...(data.offersToken?{offersToken:data.offersToken}:{}),...(data.room?{pricingToken:data.room.pricingToken}:{})}});
  const approve=async(kind,data)=>api(request,`/admin/${kind}/${data.profile.revisionId}/review`,{token:admin.accessToken,method:'POST',body:{version:data.profile.version,decision:'APPROVED'}});
  let h=await api(request,'/households',{token,method:'POST',body:{title:'Hộ booking trình duyệt',body:'Hộ đón khách lưu trú và tham gia trải nghiệm nhà vườn.',details:{address:'Ấp Bình Hòa, xã An Bình',locality:'Vĩnh Long',contactPhone:'0901234567'}}});await submit('/households/me/submissions',h);await approve('household-applications',h);
  let p=await api(request,'/households/me/places',{token,method:'POST',body:{title:'Vườn booking trình duyệt',body:'Điểm đón khách và tổ chức hoạt động tại nhà vườn.',details:{address:'Ấp Bình Hòa, xã An Bình',locality:'Vĩnh Long'}}});await submit(`/households/me/places/${p.place.id}/submissions`,p);await approve('place-submissions',p);
  const rooms=[];for(const title of roomTitles){let r=await api(request,'/households/me/rooms',{token,method:'POST',body:{title,body:'Phòng riêng thoáng mát, phục vụ lưu trú theo đêm.',placeId:p.place.id,maxGuests:4,nightlyPriceVnd:400000,terms:{includedItems:['Bữa sáng tại nhà vườn'],excludedItems:[]}}});await submit(`/households/me/rooms/${r.room.id}/submissions`,r);await approve('room-submissions',r);rooms.push(r.room);}
  const category=await api(request,'/admin/categories',{token:admin.accessToken,method:'POST',body:{kind:'SERVICE',code:`BK_UI_${suffix}`,name:'Booking UI',isActive:true,reason:'Kiểm thử booking'}});
  let s=await api(request,'/households/me/services',{token,method:'POST',body:{title:serviceTitle,body:'Trải nghiệm tại vườn, theo khung giờ và số người đặt.',categoryId:category.category.id,defaultPlaceId:p.place.id,defaultDurationMinutes:120}});
  await api(request,`/households/me/services/${s.service.id}/offers`,{token,method:'POST',body:{name:'Khách ghép Booking UI',pricingType:'PER_PERSON',participationMode:'SHARED',unitPriceVnd:price,minParticipants:1,maxParticipants:10,terms:{scopeDescription:'Trọn hoạt động trong khung giờ đã chọn.'}}});s=await api(request,`/households/me/services/${s.service.id}`,{token});await submit(`/households/me/services/${s.service.id}/submissions`,s);await approve('service-submissions',s);
  const day=new Date(Date.now()+7*3600000+86400000).toISOString().slice(0,10),end=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
  await api(request,'/households/me/calendar/slots',{token,method:'POST',body:{serviceId:s.service.id,startsAt:`${day}T09:00:00+07:00`,endsAt:`${day}T11:00:00+07:00`,personCapacity:capacity,readinessStatus:'CONFIRMED',salesStatus:'OPEN',instantBooking,offers:[{offerId:s.offers[0].id}]}});
  return {owner,guest,rooms,roomTitles,day,end,serviceTitle,serviceId:s.service.id};
}

test('public search keeps accent-insensitive results and applies the selected room price range', async ({page, request}) => {
  const fixture = await seed(request, 'Trải nghiệm tìm kiếm', {uniqueCatalog: true});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({width: 430, height: 1300});
  await page.goto(`${apiOrigin}/mobile/`);
  await page.locator('flt-semantics-placeholder').dispatchEvent('click');
  const entry = page.getByRole('banner').getByRole('textbox');
  const keyword = fixture.roomTitles[0];
  const unaccented = keyword.normalize('NFD').replace(/\p{Diacritic}/gu, '');
  await entry.focus();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await entry.fill(unaccented);
  await entry.press('Enter');
  const card = page.getByRole('button', {name: `Xem chi tiết ${keyword}`, exact: true});
  await expect(card).toBeVisible();

  await page.getByRole('button', {name: 'Giá phòng', exact: true}).click();
  const minimum = String.raw`Giá tối thiểu mỗi đêm \(VND\)`;
  const maximum = String.raw`Giá tối đa mỗi đêm \(VND\)`;
  await fill(page, minimum, '450000');
  await fill(page, maximum, '460000');
  await page.getByRole('button', {name: 'Áp dụng bộ lọc', exact: true}).click();
  await expect(card).toHaveCount(0);
  await expect(page.getByText(/không tìm thấy|không có kết quả|chưa có kết quả/i).first()).toBeVisible();

  await page.getByRole('button', {name: 'Giá phòng', exact: true}).click();
  await fill(page, minimum, '390000');
  await fill(page, maximum, '410000');
  await page.getByRole('button', {name: 'Áp dụng bộ lọc', exact: true}).click();
  await expect(card).toBeVisible();
  expect(errors).toEqual([]);
});

test('current booking navigation loads customer trips and household work with the isolated schema',async({page,request,browser})=>{
  const fixture=await seed(request,'Trải nghiệm kiểm tra điều hướng');
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await mobileLogin(page,fixture.guest.user.email);
  const trips=changed(page,'/bookings','GET');
  await page.getByRole('button',{name:'Chuyến đi',exact:true}).click();
  expect((await trips).status()).toBe(200);
  await expect(page.getByRole('heading',{name:'Chuyến đi',exact:true})).toBeVisible();
  await page.screenshot({path:test.info().outputPath('customer-trips.png')});

  const household=await browser.newPage();
  try{
    household.on('pageerror',error=>errors.push(error.message));
    const today=changed(household,'/households/me/bookings','GET');
    await mobileLogin(household,fixture.owner.user.email);
    expect((await today).status()).toBe(200);
    await expect(household.getByRole('heading',{name:'Hôm nay',exact:true})).toBeVisible();
    await household.screenshot({path:test.info().outputPath('household-today.png')});
    const orders=changed(household,'/households/me/bookings','GET');
    await household.getByRole('button',{name:/^Đơn khách/}).click();
    expect((await orders).status()).toBe(200);
    await expect(household.getByRole('heading',{name:'Đơn khách',exact:true})).toBeVisible();
    expect(await household.locator('body').ariaSnapshot()).not.toMatch(/Máy chủ gặp lỗi|Không kết nối được máy chủ/);
    await household.screenshot({path:test.info().outputPath('household-orders.png')});
    expect(errors).toEqual([]);
  }finally{await household.close();}
});

test('public checkout confirms an unpaid booking for payment at the household',async({page,request})=>{
  test.skip(process.env.NEP_TEST_DIRECT_CHECKOUT!=='1','Requires the isolated direct checkout configuration');
  const fixture=await seed(request,'Trải nghiệm thanh toán với hộ',{price:400000});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:430,height:1200});
  await page.goto(`${apiOrigin}/mobile/#/kham-pha/dich-vu/${fixture.serviceId}`);
  await page.locator('flt-semantics-placeholder').dispatchEvent('click');
  await page.getByRole('button',{name:'Đặt ngay',exact:true}).click();
  await page.getByRole('button',{name:/Còn 10 chỗ Chọn$/}).first().click();
  await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await fill(page,'Email',fixture.guest.user.email);
  await fill(page,'Mật khẩu',password);
  const login=changed(page,'/auth/login');
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await saved(login);
  await page.getByRole('button',{name:'Xem lại và xác nhận',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Thanh toán',exact:true})).toBeVisible();
  await expect(page.getByText('Thanh toán với hộ',{exact:true})).toBeVisible();
  await expect(page.getByText(/Hạn dự kiến:/)).toHaveCount(0);
  await page.getByRole('checkbox',{name:/Tôi đã kiểm tra/}).check();
  const created=changed(page,'/bookings');
  await page.getByRole('button',{name:'Xác nhận đặt chỗ',exact:true}).click();
  const booked=await saved(created);
  expect(booked.booking.status).toBe('CONFIRMED');
  expect(booked.booking.totalVnd).toBe(400000);
  expect(booked.booking.summary).toMatchObject({receivedVnd:0,balanceDueVnd:400000});
  await expect(page.getByText(/Thanh toán với hộ · Chưa thanh toán/)).toBeVisible();
  await expect(page.getByText(new RegExp(booked.booking.referenceCode))).toBeVisible();
  await page.screenshot({path:test.info().outputPath('customer-direct-checkout.png'),
    mask:[page.getByText(/booking-guest.*0901234567/s)]});
  const host=await api(request,`/households/me/bookings/${booked.booking.id}`,{token:fixture.owner.accessToken});
  expect(host.booking.referenceCode).toBe(booked.booking.referenceCode);
  expect(host.booking.status).toBe('CONFIRMED');
  expect(host.booking.summary).toMatchObject({receivedVnd:0,balanceDueVnd:400000});
  expect(errors).toEqual([]);
});

test('two customer sessions cannot both confirm the last available place', async ({page, request, browser}) => {
  test.skip(process.env.NEP_TEST_DIRECT_CHECKOUT !== '1', 'Run with the isolated direct checkout configuration');
  const fixture = await seed(request, 'Trải nghiệm tranh chỗ', {capacity: 1, uniqueCatalog: true});
  const other = await api(request, '/auth/register', {method: 'POST', body: {
    email: `last-seat-${Date.now()}@example.invalid`, displayName: 'Khách đặt thứ hai', password,
    phone: '0901234568',
  }});
  const second = await browser.newPage();
  const pageErrors = [];
  for (const customer of [page, second]) customer.on('pageerror', error => pageErrors.push(error.message));

  async function prepareCheckout(customer, email) {
    await customer.setViewportSize({width: 430, height: 1200});
    await customer.goto(`${apiOrigin}/mobile/#/kham-pha/dich-vu/${fixture.serviceId}`);
    await customer.locator('flt-semantics-placeholder').dispatchEvent('click');
    await customer.getByRole('button', {name: 'Đặt ngay', exact: true}).click();
    await customer.getByRole('button', {name: /Còn 1 chỗ Chọn$/}).first().click();
    await customer.getByRole('button', {name: 'Thêm vào giỏ', exact: true}).click();
    await customer.getByRole('button', {name: 'Đăng nhập', exact: true}).click();
    await fill(customer, 'Email', email);
    await fill(customer, 'Mật khẩu', password);
    const login = changed(customer, '/auth/login');
    await customer.getByRole('button', {name: 'Đăng nhập', exact: true}).click();
    await saved(login);
    await customer.getByRole('button', {name: 'Xem lại và xác nhận', exact: true}).click();
    await customer.getByRole('checkbox', {name: /Tôi đã kiểm tra/}).check();
  }

  try {
    await Promise.all([
      prepareCheckout(page, fixture.guest.user.email),
      prepareCheckout(second, other.user.email),
    ]);
    const customers = [page, second];
    const responses = customers.map(customer => changed(customer, '/bookings'));
    await Promise.all(customers.map(customer =>
      customer.getByRole('button', {name: 'Xác nhận đặt chỗ', exact: true}).click()));
    const results = await Promise.all(responses);
    expect(results.filter(result => result.status() === 201)).toHaveLength(1);
    expect(results.filter(result => result.status() === 409)).toHaveLength(1);
    const winnerIndex = results.findIndex(result => result.status() === 201);
    const booked = (await results[winnerIndex].json()).data.booking;
    const rejection = await results[1 - winnerIndex].json();
    expect(rejection.error.code).toBe('AVAILABILITY_CONFLICT');
    await expect(customers[winnerIndex].getByText(booked.referenceCode, {exact: false}).first()).toBeVisible();
    await expect(customers[1 - winnerIndex].getByText(/hết sức chứa|không còn đủ chỗ|đã hết chỗ/i).first()).toBeVisible();
    const persisted = await api(request, `/households/me/bookings/${booked.id}`, {token: fixture.owner.accessToken});
    expect(persisted.booking).toMatchObject({referenceCode: booked.referenceCode, status: 'CONFIRMED'});
    expect(persisted.booking.summary).toMatchObject({receivedVnd: 0, balanceDueVnd: 150000});
    expect(pageErrors).toEqual([]);
  } finally {
    await second.close();
  }
});

test('the household records an offline stay and a partial cash payment in one booking',async({page,request})=>{
  const fixture=await seed(request,'Trải nghiệm kiểm thử ghi đơn ngoài Nếp',{uniqueCatalog:true});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const checkIn=fixture.day;
  const checkOut=fixture.end;
  const roomId=fixture.rooms[0].id;
  const availability=`/public/rooms/${roomId}/availability?checkInDate=${checkIn}&checkOutDate=${checkOut}&guests=1`;
  expect((await api(request,availability)).available).toBe(true);
  await mobileLogin(page,fixture.owner.user.email);
  await page.getByRole('button',{name:'Ghi đơn khách',exact:true}).click();
  await fill(page,'Tên khách','Khách ghi đơn tại hộ');
  await fill(page,'Số điện thoại','0901234567');
  await fill(page,'Yêu cầu của khách.*','Nhận phòng sau 14 giờ.');
  await page.getByRole('button',{name:'Phòng nghỉ',exact:true}).click();
  await page.getByRole('button',{name:new RegExp(fixture.roomTitles[0])}).click();
  await page.getByRole('button',{name:/→/}).click();
  await page.getByRole('button',{name:'Chuyển sang chế độ nhập',exact:true}).click();
  const dateInput=day=>day.split('-').reverse().join('/');
  await fill(page,'Ngày nhận phòng',dateInput(checkIn));
  await fill(page,'Ngày trả phòng',dateInput(checkOut));
  await page.getByRole('button',{name:'OK',exact:true}).click();
  const quote=changed(page,'/households/me/bookings/offline/quote');
  await page.getByRole('button',{name:'Thêm phòng',exact:true}).click();
  expect((await saved(quote)).quote.totalVnd).toBe(400000);
  await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();
  await page.getByRole('radio',{name:'Thanh toán trực tiếp',exact:true}).click();
  await fill(page,String.raw`Đã nhận \(đ\).*`,'150000');
  await page.getByRole('checkbox',{name:'Đã nhận tiền mặt từ khách',exact:true}).check();
  const created=changed(page,'/households/me/bookings/offline');
  await page.getByRole('button',{name:'Xác nhận ghi đơn',exact:true}).click();
  const booked=await saved(created);
  expect(booked.booking).toMatchObject({source:'OFFLINE',status:'CONFIRMED',totalVnd:400000,
    summary:{receivedVnd:150000,balanceDueVnd:250000}});
  expect(booked.items[0]).toMatchObject({roomId,checkInDate:checkIn,checkOutDate:checkOut});
  expect((await api(request,availability)).available).toBe(false);
  const host=await api(request,`/households/me/bookings/${booked.booking.id}`,{token:fixture.owner.accessToken});
  expect(host.booking.referenceCode).toBe(booked.booking.referenceCode);
  expect(host.booking.summary.receivedVnd).toBe(150000);
  expect(errors).toEqual([]);
});

test('checkout splits a cart across two households and preserves both booking totals',async({page,request})=>{
  test.skip(process.env.NEP_TEST_DIRECT_CHECKOUT!=='1','Requires the isolated direct checkout configuration');
  const first=await seed(request,'Trải nghiệm hộ thứ nhất',{uniqueCatalog:true});
  const second=await seed(request,'Trải nghiệm hộ thứ hai',{uniqueCatalog:true,price:230000});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await mobileLogin(page,first.guest.user.email);
  await page.getByRole('button',{name:'Khám phá',exact:true}).click();
  await page.getByRole('button',{name:'Trải nghiệm',exact:true}).click();
  for(const fixture of [first,second]){
    await openBookingListing(page,fixture.serviceTitle);
    await page.getByRole('button',{name:/Còn 10 chỗ Chọn$/}).first().click();
    await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();
    if(fixture===first){
      await back(page);
      await expect(page.getByRole('button',{name:'Đặt ngay',exact:true})).toBeVisible();
      await back(page);
    }
  }
  await expect(page.getByText('Các hộ khác trong giỏ',{exact:true})).toBeVisible();
  for(const fixture of [first,second]){
    await expect.poll(()=>page.locator('body').ariaSnapshot()).toContain(fixture.serviceTitle);
  }
  const bookings=[];
  for(let index=0;index<2;index++){
    await page.getByRole('button',{name:'Xem lại và xác nhận',exact:true}).click();
    await page.getByRole('checkbox',{name:/Tôi đã kiểm tra/}).check();
    const placed=changed(page,'/bookings');
    await page.getByRole('button',{name:'Xác nhận đặt chỗ',exact:true}).click();
    bookings.push(await saved(placed));
    await expect(page.getByRole('heading',{name:'Chi tiết đặt chỗ',exact:true})).toBeVisible();
    if(index===0) await back(page);
  }
  const serviceIds=bookings.map(result=>String(result.items[0]?.serviceId));
  expect(new Set(serviceIds)).toEqual(new Set([String(first.serviceId),String(second.serviceId)]));
  expect(new Set(bookings.map(({booking})=>booking.referenceCode)).size).toBe(2);
  for(const [fixture,amount] of [[first,150000],[second,230000]]){
    const booked=bookings.find(result=>String(result.items[0]?.serviceId)===String(fixture.serviceId));
    expect(booked.items).toHaveLength(1);
    expect(booked.booking).toMatchObject({status:'CONFIRMED',totalVnd:amount,summary:{receivedVnd:0,balanceDueVnd:amount}});
    const owned=await api(request,`/households/me/bookings/${booked.booking.id}`,{token:fixture.owner.accessToken});
    expect(owned.booking.referenceCode).toBe(booked.booking.referenceCode);
    expect(owned.booking.totalVnd).toBe(amount);
  }
  expect(errors).toEqual([]);
});

test('Flutter instant checkout confirms after a Mock receipt and both roles read the same booking',async({page,request,browser})=>{
  test.skip(process.env.NEP_TEST_PAYMENT_PROVIDER!=='mock','Requires explicit isolated Mock mode');
  const fixture=await seed(request,'Một buổi đặt ngay kiểm thử',{instantBooking:true,price:500000});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:430,height:1200});
  await page.goto(`${apiOrigin}/mobile/#/kham-pha/dich-vu/${fixture.serviceId}`);
  await page.locator('flt-semantics-placeholder').dispatchEvent('click');
  await page.getByRole('button',{name:'Đặt ngay',exact:true}).click();
  await page.getByRole('button',{name:/Còn 10 chỗ Chọn$/}).first().click();
  await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await fill(page,'Email',fixture.guest.user.email);
  await fill(page,'Mật khẩu',password);
  const signedIn=changed(page,'/auth/login');
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await saved(signedIn);
  await page.getByRole('button',{name:'Xem lại và xác nhận',exact:true}).click();
  await expect(page.getByText(/Trả trước 150.000đ/).first()).toBeVisible();
  await expect(page.getByText(/Còn lại sau khi trả trước: 350.000đ/)).toBeVisible();
  await page.getByRole('checkbox',{name:/Tôi đã kiểm tra/}).check();
  const created=changed(page,'/bookings');
  await page.getByRole('button',{name:'Thanh toán ngay',exact:true}).click();
  const booked=await saved(created);
  expect(booked.booking.status).toBe('PENDING');
  expect(booked.payment.intents).toHaveLength(1);
  const intent=booked.payment.intents[0];
  expect(intent.requiredVnd).toBe(150000);
  for(const width of [360,390,430,1280]){
    await page.setViewportSize({width,height:width>=768?900:1040});
    await expect(page.getByRole('textbox',{name:/Cần thanh toán 150\.000đ/})).toBeVisible();
    await expect(page.getByRole('button',{name:'Sao chép nội dung'})).toBeVisible();
    const evidence=test.info().outputPath(`instant-checkout-mock-${width}.png`);
    await page.screenshot({path:evidence});
    await test.info().attach(`instant-checkout-mock-${width}`,{path:evidence,contentType:'image/png'});
  }
  await page.setViewportSize({width:430,height:1040});
  const admin=await api(request,'/auth/login',{method:'POST',body:{email:'ui-admin@example.invalid',password:'Isolated UI test administrator password'}});
  // The deposit below is a test fixture, issued through the explicit Mock API.
  await api(request,`/admin/bookings/${booked.booking.id}/demo-payments/${intent.id}`,{
    token:admin.accessToken,method:'POST',body:{amountVnd:150000,idempotencyKey:'mock-ui-instant-deposit-01'}});
  await expect(page.getByRole('textbox',{name:/Cần thanh toán 350\.000đ/})).toBeVisible({timeout:20000});
  const owner=await api(request,'/auth/login',{method:'POST',body:{email:fixture.owner.user.email,password}});
  for(const [root,token] of [['/households/me/bookings',owner.accessToken],['/admin/bookings',admin.accessToken]]){
    const detail=await api(request,`${root}/${booked.booking.id}`,{token});
    expect(detail.booking.referenceCode).toBe(booked.booking.referenceCode);
    expect(detail.booking.status).toBe('CONFIRMED');
    expect(detail.payment.outstandingVnd).toBe(350000);
  }
  const host=await browser.newPage();
  try{
    host.on('pageerror',error=>errors.push(error.message));
    await mobileLogin(host,fixture.owner.user.email);
    await openHostBooking(host,booked.booking.referenceCode,{upcoming:true});
    await expect(host.getByRole('heading',{name:'Chi tiết đơn khách',exact:true})).toBeVisible();
    await expect.poll(()=>host.locator('body').ariaSnapshot()).toContain(booked.booking.referenceCode);
    await host.getByRole('button',{name:/Thanh toán và chuyển tiền/}).click();
    await expect.poll(()=>host.locator('body').ariaSnapshot()).toMatch(/Đã tính vào đơn 150\.000đ[\s\S]*Còn lại 350\.000đ/);
    await host.screenshot({path:test.info().outputPath('instant-payment-host.png')});
  }finally{
    await host.close();
  }
  const consolePage=await browser.newPage();
  try{
    await consolePage.goto(adminOrigin);
    await consolePage.getByLabel('Email').fill('ui-admin@example.invalid');
    await consolePage.getByLabel('Mật khẩu',{exact:false}).first().fill('Isolated UI test administrator password');
    await consolePage.getByRole('button',{name:'Đăng nhập',exact:true}).click();
    await consolePage.getByRole('button',{name:'Giao dịch tiền vào',exact:true}).click();
    const receipt=consolePage.getByRole('row').filter({hasText:booked.booking.referenceCode});
    await expect(receipt).toContainText(/150[.,]000/);
    await consolePage.screenshot({path:test.info().outputPath('instant-payment-admin.png')});
  }finally{
    await consolePage.close();
  }
  expect(errors).toEqual([]);
});

test('Flutter creates a mixed booking, host confirms and records money, React Admin reads the same records',async({page,request,browser})=>{
  test.setTimeout(240000);const f=await seed(request,'Trải nghiệm Booking UI',{uniqueCatalog:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));await mobileLogin(page,f.guest.user.email);await page.getByRole('button',{name:'Khám phá',exact:true}).click();await page.getByRole('button',{name:'Lưu trú',exact:true}).click();
  for(const title of f.roomTitles){
    await openBookingListing(page,title);await page.getByRole('button',{name:'Tăng số khách ở phòng',exact:true}).click();let response=changed(page,'/bookings/quote');await page.getByRole('button',{name:/^Thêm (phòng|vào giỏ)$/}).click();await saved(response);
    await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();
    expect(await page.locator('body').ariaSnapshot()).toContain(title);
    await back(page);await expect(page.getByRole('button',{name:'Đặt ngay',exact:true})).toBeVisible();await back(page);
  }
  await page.getByRole('button',{name:'Dịch vụ',exact:true}).click();await openBookingListing(page,f.serviceTitle);let response=page.waitForResponse(r=>r.url().includes('/slots?')&&r.request().method()==='GET'&&new URL(r.url()).searchParams.get('participants')==='2');await page.getByRole('button',{name:'Tăng số người tham gia',exact:true}).click();await saved(response);await page.getByRole('button',{name:/Còn \d+ chỗ Chọn$/}).first().click();response=changed(page,'/bookings/quote');await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();await saved(response);
  await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();await page.getByRole('button',{name:'Xem lại và xác nhận',exact:true}).click();await expect(page.getByRole('heading',{name:'Thanh toán',exact:true})).toBeVisible();await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();response=changed(page,'/bookings');await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();let d=await saved(response);expect(d.items).toHaveLength(3);expect(d.booking.totalVnd).toBe(1100000);expect(d.booking.status).toBe('PENDING');
  const host=await browser.newPage();host.on('pageerror',e=>errors.push(e.message));await mobileLogin(host,f.owner.user.email);await openHostBooking(host,d.booking.referenceCode);await host.getByRole('button',{name:'Đồng ý nhận khách',exact:true}).click();response=changed(host,`/households/me/bookings/${d.booking.id}/confirm`);await host.getByRole('button',{name:'Xác nhận',exact:true}).click();d=await saved(response);expect(d.booking.status).toBe('CONFIRMED');
  await host.getByRole('button',{name:/Lịch sử và chứng từ/}).click();await host.getByRole('button',{name:'Ghi thu tiền',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','200000');await fill(host,'Ghi chú tùy chọn','Thu tiền mặt tại hộ');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Xác nhận đã nhận tiền',exact:true}).click();await host.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.summary.receivedVnd).toBe(200000);
  await host.getByRole('button',{name:'Thỏa thuận hoàn',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','50000');await fill(host,'Lý do','Thống nhất hoàn một phần cho khách');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Ghi nhận',exact:true}).click();d=await saved(response);expect(d.booking.summary.refundDueVnd).toBe(50000);expect(d.booking.summary.refundedVnd).toBe(0);
  await host.getByRole('button',{name:'Ghi hoàn tiền',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','50000');await fill(host,'Ghi chú tùy chọn','Đã hoàn tiền mặt cho khách');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Ghi nhận',exact:true}).click();await host.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.summary.refundedVnd).toBe(50000);expect(d.booking.summary.refundDueVnd).toBe(0);expect(d.booking.summary.netReceivedVnd).toBe(150000);
  await expect.poll(()=>page.locator('body').ariaSnapshot()).toMatch(/Đã xác nhận[^\n]*Tổng giá trị/);
  const admin=await browser.newPage();admin.on('pageerror',e=>errors.push(e.message));await admin.goto(`${adminOrigin}/`);await admin.getByLabel('Email',{exact:false}).fill('ui-admin@example.invalid');await admin.getByLabel('Mật khẩu',{exact:false}).first().fill('Isolated UI test administrator password');await admin.getByRole('button',{name:'Đăng nhập',exact:true}).click();await admin.getByRole('navigation',{name:'Điều hướng quản trị'}).getByRole('button',{name:'Đặt chỗ và sổ tiền',exact:true}).click();const row=admin.getByRole('row').filter({hasText:d.booking.referenceCode});await expect(row).toBeVisible();await row.getByRole('button',{name:'Xem đơn'}).click();const dialog=admin.getByRole('dialog');await expect(dialog).toContainText('Phòng Booking A');await expect(dialog).toContainText('Phòng Booking B');await expect(dialog).toContainText('Trải nghiệm Booking UI');await expect(dialog).toContainText('Thu tiền mặt tại hộ');await expect(dialog).toContainText('Còn phải hoàn: 0đ');await expect(dialog).toContainText('Đã hoàn tiền mặt cho khách');await dialog.getByRole('button',{name:'Đóng',exact:true}).click();await admin.getByRole('button',{name:'Sổ tiền',exact:true}).click();await expect(admin.getByRole('row').filter({hasText:'Đã hoàn tiền mặt cho khách'})).toBeVisible();await admin.screenshot({path:'../../.cache/ui-audit/booking-admin-ledger.png'});await host.screenshot({path:'../../.cache/ui-audit/booking-flutter-host.png'});
  await page.getByRole('button',{name:'Yêu cầu hủy đơn',exact:true}).click();await fill(page,'Lý do','Khách thay đổi kế hoạch chuyến đi');response=changed(page,`/bookings/${d.booking.id}/cancellation-requests`);await page.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.status).toBe('CONFIRMED');expect(d.booking.displayStatus).toBe('CANCEL_REQUESTED');await expect.poll(()=>page.locator('body').ariaSnapshot()).toMatch(/Chờ xử lý hủy[^\n]*Tổng giá trị/);
  const availabilityPath=`/public/rooms/${f.rooms[0].id}/availability?checkInDate=${f.day}&checkOutDate=${f.end}&guests=2`;
  expect((await api(request,availabilityPath)).available).toBe(false);
  await admin.getByRole('button',{name:'Booking',exact:true}).click();await admin.getByLabel('Trạng thái',{exact:false}).selectOption('CANCEL_REQUESTED');await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toContainText('Chờ xử lý hủy');
  await host.getByRole('button',{name:'Xác nhận hủy theo yêu cầu khách',exact:true}).click();await fill(host,'Lý do','Đã trao đổi với khách và xác nhận hủy');response=changed(host,`/households/me/bookings/${d.booking.id}/cancellation-requests/${d.booking.pendingCancellation.id}/confirm`);await host.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.status).toBe('CANCELLED');expect(d.booking.summary.netReceivedVnd).toBe(150000);expect(d.entries).toHaveLength(3);
  await expect.poll(()=>page.locator('body').ariaSnapshot()).toMatch(/Đã hủy[^\n]*Tổng giá trị/);await expect(page.getByRole('button',{name:'Yêu cầu hủy đơn',exact:true})).not.toBeVisible();
  expect((await api(request,availabilityPath)).available).toBe(true);
  await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toHaveCount(0,{timeout:6000});
  await admin.getByLabel('Trạng thái',{exact:false}).selectOption('CANCELLED');
  await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toContainText('Đã hủy');
  expect(errors).toEqual([]);await host.close();await admin.close();
});

test('Flutter customer requests a date change, host sends a proposal and customer accepts the exact replacement',async({page,request,browser})=>{
  test.setTimeout(240000);const f=await seed(request),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const cart={householdId:(await api(request,`/public/rooms/${f.rooms[0].id}`)).room.householdId,items:[{kind:'ROOM',roomId:f.rooms[0].id,checkInDate:f.day,checkOutDate:f.end,participants:2}]};
  const q=await api(request,'/bookings/quote',{token:f.guest.accessToken,method:'POST',body:cart});
  let d=await api(request,'/bookings',{token:f.guest.accessToken,method:'POST',body:{...cart,contact:{name:'Khách đổi lịch',phone:'0901234567'},expectedQuoteToken:q.quote.token,idempotencyKey:crypto.randomUUID()}});
  d=await api(request,`/households/me/bookings/${d.booking.id}/confirm`,{token:f.owner.accessToken,method:'POST',body:{expectedToken:d.booking.token,reason:'Hộ đã sẵn sàng phục vụ'}});
  await mobileLogin(page,f.guest.user.email);await page.getByRole('button',{name:'Chuyến đi',exact:true}).click();await page.getByRole('checkbox',{name:'Sắp tới',exact:true}).click();await page.getByRole('group',{name:new RegExp(d.booking.referenceCode)}).click();
  await page.getByRole('button',{name:'Đề nghị đổi ngày / giờ',exact:true}).click();await fill(page,'Ngày/giờ mong muốn và lý do','Xin chuyển ngày nhận phòng sang ngày kế tiếp.');let response=changed(page,`/bookings/${d.booking.id}/change-requests`);await page.getByRole('button',{name:'Gửi đề nghị',exact:true}).click();const change=await saved(response);
  const host=await browser.newPage();host.on('pageerror',e=>errors.push(e.message));await mobileLogin(host,f.owner.user.email);await host.getByRole('button',{name:/^Đơn khách/}).click();await host.getByRole('button',{name:/Khách hỏi riêng/}).click();await host.getByRole('button',{name:/Đề nghị đổi lịch/}).click();await host.getByRole('button',{name:'Lập phương án',exact:true}).click();
  await host.getByRole('button',{name:/Phòng Booking A/}).click();
  await fill(host,'Ngày nhận phòng \\(YYYY-MM-DD\\)',f.end);
  const quotePath=`/api/v1/households/me/schedule-requests/${change.request.id}/proposals/quote`;
  const nextQuote=host.waitForResponse(r=>new URL(r.url()).pathname===quotePath &&
    r.request().method()==='POST' && r.request().postDataJSON()?.items?.[0]?.checkInDate===f.end);
  await host.getByRole('button',{name:'Chọn phòng',exact:true}).click();
  const priced=await saved(nextQuote);
  expect(priced.quote.totalVnd).toBe(400000);
  response=changed(host,`/households/me/schedule-requests/${change.request.id}/proposals`);await host.getByRole('button',{name:'Gửi phương án và giữ chỗ',exact:true}).click();const proposed=await saved(response);
  expect((await api(request,`/bookings/${d.booking.id}`,{token:f.guest.accessToken})).items[0].checkInDate).toBe(f.day);
  await back(page);await page.getByRole('checkbox',{name:'Yêu cầu',exact:true}).click();await page.getByRole('button',{name:/Đề nghị đổi lịch/}).click();await page.getByRole('button',{name:'Xem phương án và lịch giữ chỗ',exact:true}).click();
  await expect(page.getByRole('group',{name:/Hạng mục đã cam kết[\s\S]*Phương án đề xuất[\s\S]*Giá giữ nguyên/})).toBeVisible();
  await page.getByRole('button',{name:'Đồng ý phương án',exact:true}).click();response=changed(page,`/booking-proposals/${proposed.proposal.id}/accept`);await page.getByRole('button',{name:'Xác nhận',exact:true}).last().click();const accepted=await saved(response);expect(accepted.bookingId).toBe(d.booking.id);
  const current=await api(request,`/bookings/${d.booking.id}`,{token:f.guest.accessToken});expect(current.items[0].checkInDate).toBe(f.end);expect(current.booking.status).toBe('CONFIRMED');expect(current.entries).toHaveLength(0);expect(errors).toEqual([]);await host.close();
});

test('a customer asks about a service and sees the household reply without creating a booking', async ({page, request, browser}) => {
  const fixture = await seed(request, 'Trải nghiệm hỏi đáp UI');
  const question = 'Hộ có thể chuẩn bị món chay cho nhóm không?';
  const reply = 'Hộ có thể chuẩn bị món chay nếu khách báo trước.';
  await mobileLogin(page, fixture.guest.user.email);
  await page.getByRole('button', {name:'Khám phá', exact:true}).click();
  await page.getByRole('button', {name:'Trải nghiệm', exact:true}).click();
  await page.getByRole('button', {name:/Xem chi tiết Trải nghiệm hỏi đáp UI/}).click({position:{x:70,y:220}});
  await page.getByRole('button', {name:'Gửi yêu cầu riêng', exact:true}).click();
  await fill(page, 'Câu hỏi / hoạt động mong muốn', question);
  const created = changed(page, '/schedule-requests');
  await page.getByRole('button', {name:'Gửi yêu cầu', exact:true}).click();
  const {request: inquiry} = await saved(created);
  expect(inquiry.kind).toBe('SERVICE_INQUIRY');
  expect(inquiry.bookingId).toBeNull();

  const host = await browser.newPage();
  try {
    await mobileLogin(host, fixture.owner.user.email);
    const unread = host.getByRole('button',{name:'Đơn khách, 1 đơn và yêu cầu cần xử lý',exact:true});
    const allRead = host.getByRole('button',{name:'Đơn khách',exact:true});
    await expect(unread).toBeVisible();
    await unread.click();
    await host.getByRole('button',{name:/Khách hỏi riêng/}).click();
    const questionRow=host.getByRole('button', {name:/Hỏi dịch vụ.*Hộ có thể chuẩn bị món chay/s});
    let readState=changed(host, `/households/me/schedule-requests/${inquiry.id}/read-state`, 'PUT');
    await questionRow.click();
    expect((await saved(readState)).read).toBe(true);
    readState=changed(host, `/households/me/schedule-requests/${inquiry.id}/read-state`, 'PUT');
    await host.getByRole('button',{name:'Đánh dấu chưa đọc',exact:true}).click();
    expect((await saved(readState)).read).toBe(false);
    await expect(unread).toBeVisible();
    await questionRow.click();
    await host.getByRole('button', {name:'Trả lời khách', exact:true}).click();
    await fill(host, 'Nội dung gửi khách', reply);
    const answered = changed(host, `/households/me/schedule-requests/${inquiry.id}/reply`);
    await host.getByRole('button', {name:'Gửi phản hồi', exact:true}).click();
    expect((await saved(answered)).request.status).toBe('ANSWERED');
    await back(host);
    await expect(allRead).toBeVisible();

    await expect(page.getByText('Phản hồi của hộ', {exact:true})).toBeVisible({timeout:6000});
    const bookings = await api(request, '/bookings', {token:fixture.guest.accessToken});
    expect(bookings.total).toBe(0);
  } finally {
    await host.close();
  }
});

test('local product pickup runs through customer, household and admin interfaces',async({page,request,browser})=>{
  test.skip(process.env.NEP_TEST_PRODUCT_HOST!=='1','Requires the isolated household web build');
  test.setTimeout(240000);
  const suffix=Date.now();
  const register=name=>api(request,'/auth/register',{method:'POST',body:{
    email:`${name}-${suffix}@example.invalid`,displayName:name,password,phone:'0901234567',
  }});
  const admin=await api(request,'/auth/login',{method:'POST',body:{
    email:'ui-admin@example.invalid',password:'Isolated UI test administrator password',
  }});
  const owner=await register('host-pickup'),guest=await register('guest-pickup');
  const prepare=(path,token,body)=>api(request,path,{token,method:'POST',body});
  const hostToken=owner.accessToken;
  const fixture=await prepare('/households',hostToken,{
    title:'Nhà vườn kiểm thử nhận đặc sản',body:'Hộ gia đình sản xuất mật ong và bán tại nhà vườn.',
    details:{address:'Địa chỉ dữ liệu kiểm thử',locality:'Trà Vinh',contactPhone:'0901234567'},
  });
  const ref=data=>({revisionId:data.profile.revisionId,version:data.profile.version});
  await prepare('/households/me/submissions',hostToken,ref(fixture));
  await prepare(`/admin/household-applications/${fixture.profile.revisionId}/review`,admin.accessToken,{version:1,decision:'APPROVED'});
  const title='Mật ong nhận tại hộ';
  const ready=await prepare('/households/me/products',hostToken,{
    title,body:'Mật ong đóng chai. Khách đến nhà vườn để nhận.',
    details:{pricingMode:'FIXED',fixedPriceVnd:120000,saleUnit:'BOTTLE',availability:'IN_STOCK'},
    inventory:{unit:'BOTTLE',physicalMinor:3000},
  });
  const productId=ready.product.id;
  await prepare(`/households/me/products/${productId}/submissions`,hostToken,ref(ready));
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:390,height:1040});
  await page.goto(`${apiOrigin}/mobile/#/kham-pha/dac-san/${productId}`);
  await page.locator('flt-semantics-placeholder').dispatchEvent('click');
  await page.getByRole('button',{name:'Đặt mua',exact:true}).click();
  await fill(page,'Email',guest.user.email);
  await fill(page,'Mật khẩu',password);
  const signedIn=changed(page,'/auth/login');
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();
  await saved(signedIn);
  await expect(page.getByRole('button',{name:'Xác nhận đặt mua',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Tăng số lượng',exact:true}).click();
  const ordered=changed(page,'/bookings/products');
  await page.getByRole('button',{name:'Xác nhận đặt mua',exact:true}).click();
  const purchase=await saved(ordered);
  expect(purchase.booking.totalVnd).toBe(240000);
  expect(purchase.booking.status).toBe('CONFIRMED');
  expect(purchase.booking.summary.receivedVnd).toBe(0);
  expect(purchase.productItems[0].quantityMinor).toBe(2000);
  const code=purchase.booking.referenceCode;
  await expect(page.getByText(code,{exact:false}).first()).toBeVisible();
  const photoOptions=target=>({mask:[target.getByText(/guest-pickup|0901234567/)],maskColor:'#e7ece6'});
  await page.screenshot({path:test.info().outputPath('product-customer.png'),...photoOptions(page)});

  const host=await browser.newPage({viewport:{width:390,height:1040}});
  host.on('pageerror',error=>errors.push(error.message));
  await host.goto(hostOrigin);
  await host.locator('flt-semantics-placeholder').dispatchEvent('click');
  if(await host.getByRole('textbox',{name:/Email/}).count()===0){
    await host.getByRole('button',{name:'Đăng nhập',exact:true}).first().click();
  }
  await fill(host,'Email',owner.user.email);
  await fill(host,'Mật khẩu',password);
  const hostSignedIn=changed(host,'/auth/login');
  await host.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();
  await saved(hostSignedIn);
  await host.getByRole('button',{name:/^Đơn khách(?:,|$)/}).last().click();
  await host.getByText(new RegExp(title)).first().click();
  await host.getByRole('button',{name:'Ghi thu tiền',exact:true}).click();
  await fill(host,String.raw`Số tiền \(VND\)`,'240000');
  await fill(host,'Ghi chú tùy chọn','Thu tiền khi khách đến nhận');
  const receipt=changed(host,`/households/me/bookings/${purchase.booking.id}/financial-entries`);
  await host.getByRole('button',{name:'Xác nhận đã nhận tiền',exact:true}).click();
  await host.getByRole('button',{name:'Xác nhận',exact:true}).last().click();
  expect((await saved(receipt)).booking.summary.receivedVnd).toBe(240000);
  await host.getByRole('button',{name:'Xác nhận đã giao sản phẩm tại hộ',exact:true}).click();
  const pickup=changed(host,`/households/me/bookings/${purchase.booking.id}/complete`);
  await host.getByRole('button',{name:'Xác nhận',exact:true}).last().click();
  expect((await saved(pickup)).booking.status).toBe('COMPLETED');
  await host.screenshot({path:test.info().outputPath('product-household.png'),...photoOptions(host)});
  await expect(page.getByText('Đã nhận',{exact:true})).toBeVisible({timeout:20000});
  await page.screenshot({path:test.info().outputPath('product-customer-received.png'),...photoOptions(page)});

  const console=await browser.newPage();
  console.on('pageerror',error=>errors.push(error.message));
  await console.goto(adminOrigin);
  await console.getByLabel('Email').fill('ui-admin@example.invalid');
  await console.getByLabel('Mật khẩu',{exact:false}).first().fill('Isolated UI test administrator password');
  await console.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await console.getByRole('button',{name:'Đặt chỗ và sổ tiền',exact:true}).first().click();
  await console.getByLabel('Loại đơn').selectOption('PRODUCT');
  const row=console.getByRole('row').filter({hasText:code});
  await expect(row).toContainText('Đã nhận');
  await row.getByRole('button',{name:'Xem đơn'}).click();
  await expect(console.getByRole('heading',{name:title,exact:true})).toBeVisible();
  await expect(console.getByRole('dialog')).toContainText('240.000');
  await expect(console.getByRole('dialog')).toContainText('Địa chỉ dữ liệu kiểm thử');
  await console.screenshot({path:test.info().outputPath('product-admin.png'),...photoOptions(console)});
  const after=await api(request,`/public/products/${productId}`);
  expect(after.product.availableMinor).toBe(1000);
  expect(errors).toEqual([]);
});
