import {test,expect} from '@playwright/test';
import {apiOrigin,adminOrigin} from '../../../backend/test/support/ui-addresses.js';
const base=`${apiOrigin}/api/v1`,password='An isolated booking browser acceptance password';
async function api(request,path,{token,method='GET',body}={}){
  const response=await request.fetch(`${base}${path}`,{method,headers:token?{Authorization:`Bearer ${token}`}:{},...(body?{data:body}:{})});
  const payload=await response.json();expect(response.ok(),`${method} ${path}: ${payload.error?.code??response.status()}`).toBeTruthy();return payload.data;
}
async function fill(page,label,value){const field=page.getByRole('textbox',{name:new RegExp(`^${label}( \\*)?$`)});await field.focus();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await field.fill(value);await expect(field).toHaveValue(value);}
function changed(page,path,method='POST'){return page.waitForResponse(r=>new URL(r.url()).pathname===`/api/v1${path}`&&r.request().method()===method);}
async function saved(response){const r=await response;expect(r.ok()).toBeTruthy();return(await r.json()).data;}
async function mobileLogin(page,email){
  await page.setViewportSize({width:430,height:1500});await page.goto(`${apiOrigin}/mobile/`);await page.locator('flt-semantics-placeholder').evaluate(node=>node.click());await expect(page.getByRole('button',{name:'Khám phá ngay',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Cá nhân',exact:true}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await fill(page,'Email',email);await fill(page,'Mật khẩu',password);const response=changed(page,'/auth/login');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await saved(response);await expect(page.getByRole('heading',{name:'Đăng nhập',exact:true})).not.toBeVisible();
}
async function back(page){await page.getByRole('button',{name:/Quay lại/}).first().click();}
async function seed(request, serviceTitle='Trải nghiệm Booking UI',{instantBooking=false,price=150000}={}){
  const admin=await api(request,'/auth/login',{method:'POST',body:{email:'ui-admin@example.invalid',password:'Isolated UI test administrator password'}}),suffix=Date.now();
  const register=name=>api(request,'/auth/register',{method:'POST',body:{email:`${name}-${suffix}@example.invalid`,displayName:name,password,phone:'0901234567'}});
  const owner=await register('booking-host'),guest=await register('booking-guest'),token=owner.accessToken;
  const submit=async(path,data)=>api(request,path,{token,method:'POST',body:{revisionId:data.profile.revisionId,version:data.profile.version,...(data.offersToken?{offersToken:data.offersToken}:{}),...(data.room?{pricingToken:data.room.pricingToken}:{})}});
  const approve=async(kind,data)=>api(request,`/admin/${kind}/${data.profile.revisionId}/review`,{token:admin.accessToken,method:'POST',body:{version:data.profile.version,decision:'APPROVED'}});
  let h=await api(request,'/households',{token,method:'POST',body:{title:'Hộ booking trình duyệt',body:'Hộ đón khách lưu trú và tham gia trải nghiệm nhà vườn.',details:{address:'Ấp Bình Hòa, xã An Bình',locality:'Vĩnh Long',contactPhone:'0901234567'}}});await submit('/households/me/submissions',h);await approve('household-applications',h);
  let p=await api(request,'/households/me/places',{token,method:'POST',body:{title:'Vườn booking trình duyệt',body:'Điểm đón khách và tổ chức hoạt động tại nhà vườn.',details:{address:'Ấp Bình Hòa, xã An Bình',locality:'Vĩnh Long'}}});await submit(`/households/me/places/${p.place.id}/submissions`,p);await approve('place-submissions',p);
  const rooms=[];for(const title of ['Phòng Booking A','Phòng Booking B']){let r=await api(request,'/households/me/rooms',{token,method:'POST',body:{title,body:'Phòng riêng thoáng mát, phục vụ lưu trú theo đêm.',placeId:p.place.id,maxGuests:4,nightlyPriceVnd:400000,terms:{includedItems:['Bữa sáng tại nhà vườn'],excludedItems:[]}}});await submit(`/households/me/rooms/${r.room.id}/submissions`,r);await approve('room-submissions',r);rooms.push(r.room);}
  const category=await api(request,'/admin/categories',{token:admin.accessToken,method:'POST',body:{kind:'SERVICE',code:`BK_UI_${suffix}`,name:'Booking UI',isActive:true,reason:'Kiểm thử booking'}});
  let s=await api(request,'/households/me/services',{token,method:'POST',body:{title:serviceTitle,body:'Trải nghiệm tại vườn, theo khung giờ và số người đặt.',categoryId:category.category.id,defaultPlaceId:p.place.id,defaultDurationMinutes:120}});
  await api(request,`/households/me/services/${s.service.id}/offers`,{token,method:'POST',body:{name:'Khách ghép Booking UI',pricingType:'PER_PERSON',participationMode:'SHARED',unitPriceVnd:price,minParticipants:1,maxParticipants:10,terms:{scopeDescription:'Trọn hoạt động trong khung giờ đã chọn.'}}});s=await api(request,`/households/me/services/${s.service.id}`,{token});await submit(`/households/me/services/${s.service.id}/submissions`,s);await approve('service-submissions',s);
  const day=new Date(Date.now()+7*3600000+86400000).toISOString().slice(0,10),end=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
  await api(request,'/households/me/calendar/slots',{token,method:'POST',body:{serviceId:s.service.id,startsAt:`${day}T09:00:00+07:00`,endsAt:`${day}T11:00:00+07:00`,personCapacity:10,readinessStatus:'CONFIRMED',salesStatus:'OPEN',instantBooking,offers:[{offerId:s.offers[0].id}]}});
  return {owner,guest,rooms,day,end,serviceId:s.service.id};
}

test('Flutter instant checkout confirms after a Mock receipt and both roles read the same booking',async({page,request,browser})=>{
  test.skip(process.env.NEP_TEST_PAYMENT_PROVIDER!=='mock','Requires explicit isolated Mock mode');
  const fixture=await seed(request,'Một buổi đặt ngay kiểm thử',{instantBooking:true,price:500000});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:430,height:1200});
  await page.goto(`${apiOrigin}/mobile/#/kham-pha/dich-vu/${fixture.serviceId}`);
  await page.locator('flt-semantics-placeholder').dispatchEvent('click');
  await page.getByRole('button',{name:'Chọn lịch',exact:true}).click();
  await page.getByRole('button',{name:/Còn 10 chỗ Chọn$/}).first().click();
  await page.getByRole('button',{name:'Thêm dịch vụ',exact:true}).click();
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
  await page.getByRole('button',{name:'Thanh toán',exact:true}).click();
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
    await host.getByRole('button',{name:/^Đơn đặt(?:,|$)/}).click();
    await host.getByRole('button',{name:new RegExp(booked.booking.referenceCode)}).click();
    await expect(host.getByText(new RegExp(booked.booking.referenceCode)).first()).toBeVisible();
    await expect(host.getByText(/Đã tính vào đơn 150\.000đ/)).toBeVisible();
    await expect(host.getByText(/Còn lại 350\.000đ/)).toBeVisible();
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
  test.setTimeout(240000);const f=await seed(request),errors=[];page.on('pageerror',e=>errors.push(e.message));await mobileLogin(page,f.guest.user.email);await page.getByRole('button',{name:'Khám phá',exact:true}).click();await page.getByRole('button',{name:'Lưu trú',exact:true}).click();
  for(const title of ['Phòng Booking A','Phòng Booking B']){
    await page.getByRole('button',{name:new RegExp(`Xem chi tiết ${title}`)}).click({position:{x:70,y:220}});await page.getByRole('button',{name:'Chọn lịch',exact:true}).click();await page.getByRole('button',{name:'Tăng số khách ở phòng',exact:true}).click();let response=changed(page,'/bookings/quote');await page.getByRole('button',{name:'Thêm phòng',exact:true}).click();await saved(response);
    await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();
    expect(await page.locator('body').ariaSnapshot()).toContain(title);
    await back(page);await expect(page.getByRole('button',{name:'Chọn lịch',exact:true})).toBeVisible();await back(page);
  }
  await page.getByRole('button',{name:'Trải nghiệm',exact:true}).click();await page.getByRole('button',{name:/Xem chi tiết Trải nghiệm Booking UI/}).click({position:{x:70,y:220}});await page.getByRole('button',{name:'Chọn lịch',exact:true}).click();let response=page.waitForResponse(r=>r.url().includes('/slots?')&&r.request().method()==='GET'&&new URL(r.url()).searchParams.get('participants')==='2');await page.getByRole('button',{name:'Tăng số người tham gia',exact:true}).click();await saved(response);await page.getByRole('button',{name:/Còn \d+ chỗ Chọn$/}).first().click();response=changed(page,'/bookings/quote');await page.getByRole('button',{name:'Thêm dịch vụ',exact:true}).click();await saved(response);
  await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();await page.getByRole('button',{name:'Xem lại và xác nhận',exact:true}).click();await expect(page.getByRole('heading',{name:'Xác nhận yêu cầu',exact:true})).toBeVisible();await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();response=changed(page,'/bookings');await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();let d=await saved(response);expect(d.items).toHaveLength(3);expect(d.booking.totalVnd).toBe(1100000);expect(d.booking.status).toBe('PENDING');
  const host=await browser.newPage();host.on('pageerror',e=>errors.push(e.message));await mobileLogin(host,f.owner.user.email);await host.getByRole('button',{name:new RegExp(`Đơn mới · ${d.booking.contact.name}`)}).click();await host.getByRole('button',{name:'Xác nhận nhận khách',exact:true}).click();response=changed(host,`/households/me/bookings/${d.booking.id}/confirm`);await host.getByRole('button',{name:'Xác nhận',exact:true}).click();d=await saved(response);expect(d.booking.status).toBe('CONFIRMED');
  await host.getByRole('button',{name:'Ghi thu tiền',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','200000');await fill(host,'Nội dung / chứng từ','Thu tiền mặt tại hộ');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Ghi nhận',exact:true}).click();d=await saved(response);expect(d.booking.summary.receivedVnd).toBe(200000);
  await host.getByRole('button',{name:'Thỏa thuận hoàn',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','50000');await fill(host,'Nội dung / chứng từ','Thống nhất hoàn một phần cho khách');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Ghi nhận',exact:true}).click();d=await saved(response);expect(d.booking.summary.refundDueVnd).toBe(50000);expect(d.booking.summary.refundedVnd).toBe(0);
  await host.getByRole('button',{name:'Ghi hoàn tiền',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','50000');await fill(host,'Nội dung / chứng từ','Đã hoàn tiền mặt cho khách');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Ghi nhận',exact:true}).click();d=await saved(response);expect(d.booking.summary.refundedVnd).toBe(50000);expect(d.booking.summary.refundDueVnd).toBe(0);expect(d.booking.summary.netReceivedVnd).toBe(150000);
  await expect(page.getByText(/^Đã xác nhận\s+Tổng giá trị/)).toBeVisible();
  const admin=await browser.newPage();admin.on('pageerror',e=>errors.push(e.message));await admin.goto(`${adminOrigin}/`);await admin.getByLabel('Email',{exact:false}).fill('ui-admin@example.invalid');await admin.getByLabel('Mật khẩu',{exact:false}).first().fill('Isolated UI test administrator password');await admin.getByRole('button',{name:'Đăng nhập',exact:true}).click();await admin.getByRole('navigation',{name:'Điều hướng quản trị'}).getByRole('button',{name:'Đặt chỗ và sổ tiền',exact:true}).click();const row=admin.getByRole('row').filter({hasText:d.booking.referenceCode});await expect(row).toBeVisible();await row.getByRole('button',{name:'Xem đơn'}).click();const dialog=admin.getByRole('dialog');await expect(dialog).toContainText('Phòng Booking A');await expect(dialog).toContainText('Phòng Booking B');await expect(dialog).toContainText('Trải nghiệm Booking UI');await expect(dialog).toContainText('Thu tiền mặt tại hộ');await expect(dialog).toContainText('Còn phải hoàn: 0đ');await expect(dialog).toContainText('Đã hoàn tiền mặt cho khách');await dialog.getByRole('button',{name:'Đóng',exact:true}).click();await admin.getByRole('button',{name:'Sổ tiền',exact:true}).click();await expect(admin.getByRole('row').filter({hasText:'Đã hoàn tiền mặt cho khách'})).toBeVisible();await admin.screenshot({path:'../../.cache/ui-audit/booking-admin-ledger.png'});await host.screenshot({path:'../../.cache/ui-audit/booking-flutter-host.png'});
  await page.getByRole('button',{name:'Yêu cầu hủy đơn',exact:true}).click();await fill(page,'Lý do','Khách thay đổi kế hoạch chuyến đi');response=changed(page,`/bookings/${d.booking.id}/cancellation-requests`);await page.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.status).toBe('CONFIRMED');expect(d.booking.displayStatus).toBe('CANCEL_REQUESTED');await expect(page.getByText(/^Chờ xử lý hủy\s+Tổng giá trị/)).toBeVisible();
  const availabilityPath=`/public/rooms/${f.rooms[0].id}/availability?checkInDate=${f.day}&checkOutDate=${f.end}&guests=2`;
  expect((await api(request,availabilityPath)).available).toBe(false);
  await admin.getByRole('button',{name:'Booking',exact:true}).click();await admin.getByLabel('Trạng thái',{exact:false}).selectOption('CANCEL_REQUESTED');await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toContainText('Chờ xử lý hủy');
  await host.getByRole('button',{name:'Xác nhận hủy theo yêu cầu khách',exact:true}).click();await fill(host,'Lý do','Đã trao đổi với khách và xác nhận hủy');response=changed(host,`/households/me/bookings/${d.booking.id}/cancellation-requests/${d.booking.pendingCancellation.id}/confirm`);await host.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.status).toBe('CANCELLED');expect(d.booking.summary.netReceivedVnd).toBe(150000);expect(d.entries).toHaveLength(3);
  await expect(page.getByText(/^Đã hủy\s+Tổng giá trị/)).toBeVisible();await expect(page.getByRole('button',{name:'Yêu cầu hủy đơn',exact:true})).not.toBeVisible();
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
  await mobileLogin(page,f.guest.user.email);await page.getByRole('button',{name:'Chuyến đi',exact:true}).click();await page.getByRole('button',{name:new RegExp(d.booking.referenceCode)}).click();
  await page.getByRole('button',{name:'Đề nghị đổi ngày / giờ',exact:true}).click();await fill(page,'Ngày/giờ mong muốn và lý do','Xin chuyển ngày nhận phòng sang ngày kế tiếp.');let response=changed(page,`/bookings/${d.booking.id}/change-requests`);await page.getByRole('button',{name:'Gửi đề nghị',exact:true}).click();const change=await saved(response);
  const host=await browser.newPage();host.on('pageerror',e=>errors.push(e.message));await mobileLogin(host,f.owner.user.email);await host.getByRole('button',{name:/^Đơn đặt(?:,|$)/}).click();await host.getByRole('button',{name:'Yêu cầu riêng',exact:true}).click();await host.getByRole('button',{name:/Đề nghị đổi lịch/}).click();await host.getByRole('button',{name:'Lập phương án',exact:true}).click();
  await host.getByRole('button',{name:/Phòng Booking A/}).click();await fill(host,'Ngày nhận phòng \\(YYYY-MM-DD\\)',f.end);await host.getByRole('button',{name:'Chọn phòng',exact:true}).click();
  response=changed(host,`/households/me/schedule-requests/${change.request.id}/proposals/quote`);await host.getByRole('button',{name:'Kiểm tra lịch và báo giá',exact:true}).click();await saved(response);
  response=changed(host,`/households/me/schedule-requests/${change.request.id}/proposals`);await host.getByRole('button',{name:'Gửi phương án và giữ chỗ',exact:true}).click();const proposed=await saved(response);
  expect((await api(request,`/bookings/${d.booking.id}`,{token:f.guest.accessToken})).items[0].checkInDate).toBe(f.day);
  await back(page);await page.getByRole('button',{name:'Yêu cầu',exact:true}).click();await page.getByRole('button',{name:/Đề nghị đổi lịch/}).click();await page.getByRole('button',{name:'Xem phương án và lịch giữ chỗ',exact:true}).click();await expect(page.getByRole('group',{name:/Trước phương án đổi lịch[\s\S]*Phương án đề xuất/})).toBeVisible();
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
  await page.getByRole('button', {name:'Hỏi dịch vụ', exact:true}).click();
  await fill(page, 'Câu hỏi / hoạt động mong muốn', question);
  const created = changed(page, '/schedule-requests');
  await page.getByRole('button', {name:'Gửi yêu cầu', exact:true}).click();
  const {request: inquiry} = await saved(created);
  expect(inquiry.kind).toBe('SERVICE_INQUIRY');
  expect(inquiry.bookingId).toBeNull();

  const host = await browser.newPage();
  try {
    await mobileLogin(host, fixture.owner.user.email);
    const unread = host.getByRole('button',{name:'Đơn đặt, 1 đơn và yêu cầu cần xử lý',exact:true});
    const allRead = host.getByRole('button',{name:'Đơn đặt',exact:true});
    await expect(unread).toBeVisible();
    await unread.click();
    await host.getByRole('button',{name:'Yêu cầu riêng',exact:true}).click();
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
