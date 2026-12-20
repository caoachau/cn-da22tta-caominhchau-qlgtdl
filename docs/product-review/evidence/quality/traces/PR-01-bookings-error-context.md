# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: bookings.spec.js >> Flutter creates a mixed booking, host confirms and records money, React Admin reads the same records
- Location: e2e\bookings.spec.js:46:1

# Error details

```
Error: expect(received).toBeTruthy()

Received: false
```

# Page snapshot

```yaml
- generic [ref=e4] [cursor=pointer]:
  - generic:
    - generic:
      - generic:
        - generic:
          - generic:
            - generic:
              - generic:
                - generic:
                  - button "Quay lại" [active] [ref=e5]
                  - heading "Chi tiết đặt chỗ" [level=2] [ref=e6]
                  - button "Tải lại chi tiết" [ref=e7]
                - generic:
                  - group:
                    - generic [ref=e8]: Đã xác nhận 2026-12-16 09:00 – 2026-12-17 12:00 Tổng giá trị 1.100.000đ Mã đơn DC-000001
                    - generic [ref=e11]: Lịch và hạng mục đã đặt
                    - button "Phòng Booking A 2026-12-16 14:00 → 2026-12-17 12:00 2 khách · 400.000đ Điểm hẹn và điều kiện" [ref=e13]
                    - button "Phòng Booking B 2026-12-16 14:00 → 2026-12-17 12:00 2 khách · 400.000đ Điểm hẹn và điều kiện" [ref=e14]
                    - button "Trải nghiệm Booking UI 2026-12-16 09:00 → 2026-12-16 11:00 2 khách · 300.000đ Điểm hẹn và điều kiện" [ref=e15]
                    - generic [ref=e17]: Liên hệ đặt chỗ booking-guest · 0901234567 booking-guest-1797337121246@example.invalid
                    - button "Nhắn tin với hộ" [ref=e18]
                    - button "Đề nghị đổi ngày / giờ" [ref=e19]
                    - button "Yêu cầu hủy đơn" [ref=e20]
                    - button "Cần hỗ trợ / Báo vấn đề" [ref=e21]
                    - generic [ref=e23]: Thu và hoàn tiền do hộ ghi nhận
                    - generic [ref=e25]: Đã thu 200.000đ Đã hoàn 0đ Hộ đang giữ 200.000đ Còn phải thu 900.000đ Còn phải hoàn 0đ
                    - generic [ref=e26]: Thu tiền · 200.000đ Hộ ghi nhận giao dịch; liên hệ hộ nếu cần đối chiếu. 2026-12-15 19:19
                    - button "Lịch sử xử lý" [ref=e28]
```

# Test source

```ts
  1   | import {test,expect} from '@playwright/test';
  2   | import {apiOrigin,adminOrigin} from '../../../backend/test/support/ui-addresses.js';
  3   | const base=`${apiOrigin}/api/v1`,password='[TEST_REDACTED]';
  4   | async function api(request,path,{token,method='GET',body}={}){
  5   |   const response=await request.fetch(`${base}${path}`,{method,headers:token?{Authorization:`Bearer ${token}`}:{},...(body?{data:body}:{})});
  6   |   const payload=await response.json();expect(response.ok(),`${method} ${path}: ${payload.error?.code??response.status()}`).toBeTruthy();return payload.data;
  7   | }
  8   | async function fill(page,label,value){const field=page.getByRole('textbox',{name:new RegExp(`^${label}( \\*)?$`)});await field.focus();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await field.fill(value);await expect(field).toHaveValue(value);}
  9   | function changed(page,path,method='POST'){return page.waitForResponse(r=>new URL(r.url()).pathname===`/api/v1${path}`&&r.request().method()===method);}
> 10  | async function saved(response){const r=await response;expect(r.ok()).toBeTruthy();return(await r.json()).data;}
      |                                                                      ^ Error: expect(received).toBeTruthy()
  11  | async function mobileLogin(page,email){
  12  |   await page.setViewportSize({width:430,height:1500});await page.goto(`${apiOrigin}/mobile/`);await page.locator('flt-semantics-placeholder').evaluate(node=>node.click());
  13  |   await page.getByRole('button',{name:'Cá nhân',exact:true}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await fill(page,'Email',email);await fill(page,'Mật khẩu',password);const response=changed(page,'/auth/login');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await saved(response);await expect(page.getByRole('heading',{name:'Đăng nhập',exact:true})).not.toBeVisible();
  14  | }
  15  | async function back(page){await page.getByRole('button',{name:/Quay lại/}).first().click();}
  16  | async function seed(request, serviceTitle='Trải nghiệm Booking UI', label=''){
  17  |   const admin=await api(request,'/auth/login',{method:'POST',body:{email:'ui-admin@example.invalid',password:'[TEST_REDACTED]'}}),suffix=Date.now();
  18  |   const register=name=>api(request,'/auth/register',{method:'POST',body:{email:`${name}-${suffix}@example.invalid`,displayName:name,password,phone:'0901234567'}});
  19  |   const owner=await register('booking-host'),guest=await register('booking-guest'),token=owner.accessToken;
  20  |   const submit=async(path,data)=>api(request,path,{token,method:'POST',body:{revisionId:data.profile.revisionId,version:data.profile.version,...(data.offersToken?{offersToken:data.offersToken}:{}),...(data.room?{pricingToken:data.room.pricingToken}:{})}});
  21  |   const approve=async(kind,data)=>api(request,`/admin/${kind}/${data.profile.revisionId}/review`,{token:admin.accessToken,method:'POST',body:{version:data.profile.version,decision:'APPROVED'}});
  22  |   let h=await api(request,'/households',{token,method:'POST',body:{title:'Hộ booking trình duyệt'+label,body:'Hộ đón khách lưu trú và tham gia trải nghiệm nhà vườn.',details:{address:'Ấp Bình Hòa, xã An Bình',locality:'Vĩnh Long',contactPhone:'0901234567'}}});await submit('/households/me/submissions',h);await approve('household-applications',h);
  23  |   if(process.env.NEP_TEST_COOPERATION==='1'){
  24  |     const path='/households/me/cooperation';
  25  |     const state=await api(request,path,{token});
  26  |     await api(request,path+'/agreement',{token,method:'POST',body:{termsId:state.terms.id}});
  27  |     const submitted=await api(request,path+'/payout-account',{token,method:'PUT',
  28  |       body:{bank:'Ngân hàng kiểm thử',holder:'Hộ kiểm thử Web',accountNumber:'0000000002'}});
  29  |     await api(request,`/admin/cooperation/${h.household.id}/verify-payout`,{token:admin.accessToken,
  30  |       method:'POST',body:{version:submitted.payout.version,last4:'0002'}});
  31  |     const invoice=await api(request,path+'/invoices',{token,method:'POST',body:{months:1,idempotencyKey:crypto.randomUUID()}});
  32  |     await api(request,`/admin/finance/demo-fees/${invoice.intentId}`,{token:admin.accessToken,method:'POST',
  33  |       body:{amountVnd:invoice.amountVnd,idempotencyKey:crypto.randomUUID()}});
  34  |     expect((await api(request,path,{token})).status).toBe('ACTIVE');
  35  |   }
  36  |   let p=await api(request,'/households/me/places',{token,method:'POST',body:{title:'Vườn booking trình duyệt',body:'Điểm đón khách và tổ chức hoạt động tại nhà vườn.',details:{address:'Ấp Bình Hòa, xã An Bình',locality:'Vĩnh Long'}}});await submit(`/households/me/places/${p.place.id}/submissions`,p);await approve('place-submissions',p);
  37  |   const rooms=[];for(const title of ['Phòng Booking A'+label,'Phòng Booking B'+label]){let r=await api(request,'/households/me/rooms',{token,method:'POST',body:{title,body:'Phòng riêng thoáng mát, phục vụ lưu trú theo đêm.',placeId:p.place.id,maxGuests:4,nightlyPriceVnd:400000,terms:{includedItems:['Bữa sáng tại nhà vườn'],excludedItems:[]}}});await submit(`/households/me/rooms/${r.room.id}/submissions`,r);await approve('room-submissions',r);rooms.push(r.room);}
  38  |   const category=await api(request,'/admin/categories',{token:admin.accessToken,method:'POST',body:{kind:'SERVICE',code:`BK_UI_${suffix}`,name:'Booking UI',isActive:true,reason:'Kiểm thử booking'}});
  39  |   let s=await api(request,'/households/me/services',{token,method:'POST',body:{title:serviceTitle,body:'Trải nghiệm tại vườn, theo khung giờ và số người đặt.',categoryId:category.category.id,defaultPlaceId:p.place.id,defaultDurationMinutes:120}});
  40  |   await api(request,`/households/me/services/${s.service.id}/offers`,{token,method:'POST',body:{name:'Khách ghép Booking UI',pricingType:'PER_PERSON',participationMode:'SHARED',unitPriceVnd:150000,minParticipants:1,maxParticipants:10,terms:{scopeDescription:'Trọn hoạt động trong khung giờ đã chọn.'}}});s=await api(request,`/households/me/services/${s.service.id}`,{token});await submit(`/households/me/services/${s.service.id}/submissions`,s);await approve('service-submissions',s);
  41  |   const day=new Date(Date.now()+7*3600000+86400000).toISOString().slice(0,10),end=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
  42  |   await api(request,'/households/me/calendar/slots',{token,method:'POST',body:{serviceId:s.service.id,startsAt:`${day}T09:00:00+07:00`,endsAt:`${day}T11:00:00+07:00`,personCapacity:10,readinessStatus:'CONFIRMED',salesStatus:'OPEN',offers:[{offerId:s.offers[0].id}]}});
  43  |   return {owner,guest,rooms,day,end};
  44  | }
  45  | 
  46  | test('Flutter creates a mixed booking, host confirms and records money, React Admin reads the same records',async({page,request,browser},testInfo)=>{
  47  |   test.setTimeout(240000);const f=await seed(request),errors=[];page.on('pageerror',e=>errors.push(e.message));await mobileLogin(page,f.guest.user.email);await page.getByRole('button',{name:'Khám phá',exact:true}).click();await page.getByRole('button',{name:'Lưu trú',exact:true}).click();
  48  |   const availability=(room)=>`/public/rooms/${room.id}/availability?checkInDate=${f.day}&checkOutDate=${f.end}&guests=2`;
  49  |   const previous=(await api(request,'/bookings',{token:f.guest.accessToken})).total;
  50  |   for(const title of ['Phòng Booking A','Phòng Booking B']){
  51  |     await page.getByRole('button',{name:new RegExp(`Xem chi tiết ${title}`)}).click({position:{x:70,y:220}});await page.getByRole('button',{name:'Đặt ngay',exact:true}).click();await page.getByRole('button',{name:'Tăng số khách ở phòng',exact:true}).click();let response=changed(page,'/bookings/quote');await page.getByRole('button',{name:'Thêm phòng',exact:true}).click();await saved(response);
  52  |     await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();
  53  |     await expect(page.getByRole('group',{name:new RegExp(`^${title} Vừa chọn`)})).toBeVisible();
  54  |     await expect(page.getByRole('button',{name:'Chọn thêm phòng hoặc dịch vụ',exact:true})).toBeEnabled();
  55  |     await back(page);await expect(page.getByRole('button',{name:'Đặt ngay',exact:true})).toBeVisible();await back(page);
  56  |   }
  57  |   await back(page);await page.getByRole('button',{name:'Trải nghiệm',exact:true}).click();await page.getByRole('button',{name:/Xem chi tiết Trải nghiệm Booking UI/}).click({position:{x:70,y:220}});await page.getByRole('button',{name:'Đặt ngay',exact:true}).click();let response=page.waitForResponse(r=>r.url().includes('/slots?')&&r.request().method()==='GET'&&new URL(r.url()).searchParams.get('participants')==='2');await page.getByRole('button',{name:'Tăng số người tham gia',exact:true}).click();await saved(response);await page.getByRole('button',{name:'Chọn',exact:true}).click();response=changed(page,'/bookings/quote');await page.getByRole('button',{name:'Thêm dịch vụ',exact:true}).click();await saved(response);
  58  |   expect((await api(request,'/bookings',{token:f.guest.accessToken})).total).toBe(previous);
  59  |   for(const room of f.rooms)expect((await api(request,availability(room))).available).toBe(true);
  60  |   await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();response=changed(page,'/bookings');await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();let d=await saved(response);expect(d.items).toHaveLength(3);expect(d.booking.totalVnd).toBe(1100000);expect(d.booking.status).toBe('PENDING');
  61  |   for(const room of f.rooms)expect((await api(request,availability(room))).available).toBe(false);
  62  |   const host=await browser.newPage();host.on('pageerror',e=>errors.push(e.message));await mobileLogin(host,f.owner.user.email);await host.getByRole('button',{name:new RegExp(`Đơn mới · ${d.booking.contact.name}`)}).click();await host.getByRole('button',{name:'Xác nhận nhận khách',exact:true}).click();response=changed(host,`/households/me/bookings/${d.booking.id}/confirm`);await host.getByRole('button',{name:'Xác nhận',exact:true}).click();d=await saved(response);expect(d.booking.status).toBe('CONFIRMED');
  63  |   await host.getByRole('button',{name:'Ghi thu tiền',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','200000');await fill(host,'Nội dung / chứng từ','Thu tiền mặt tại hộ');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Ghi nhận',exact:true}).click();d=await saved(response);expect(d.booking.summary.receivedVnd).toBe(200000);
  64  |   await host.getByRole('button',{name:'Thỏa thuận hoàn',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','50000');await fill(host,'Nội dung / chứng từ','Thống nhất hoàn một phần cho khách');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Ghi nhận',exact:true}).click();d=await saved(response);expect(d.booking.summary.refundDueVnd).toBe(50000);expect(d.booking.summary.refundedVnd).toBe(0);
  65  |   await host.getByRole('button',{name:'Ghi hoàn tiền',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','50000');await fill(host,'Nội dung / chứng từ','Đã hoàn tiền mặt cho khách');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Ghi nhận',exact:true}).click();d=await saved(response);expect(d.booking.summary.refundedVnd).toBe(50000);expect(d.booking.summary.refundDueVnd).toBe(0);expect(d.booking.summary.netReceivedVnd).toBe(150000);
  66  |   await expect(page.getByText(/^Đã xác nhận[\s\S]*Tổng giá trị/)).toBeVisible();
  67  |   const admin=await browser.newPage();admin.on('pageerror',e=>errors.push(e.message));await admin.goto(`${adminOrigin}/`);await admin.getByLabel('Email',{exact:false}).fill('ui-admin@example.invalid');await admin.getByLabel('Mật khẩu',{exact:false}).first().fill('[TEST_REDACTED]');await admin.getByRole('button',{name:'Đăng nhập',exact:true}).click();await admin.getByRole('navigation',{name:'Điều hướng quản trị'}).getByRole('button',{name:'Đặt chỗ và sổ tiền',exact:true}).click();const row=admin.getByRole('row').filter({hasText:d.booking.referenceCode});await expect(row).toBeVisible();await row.getByRole('button',{name:'Xem đơn'}).click();const dialog=admin.getByRole('dialog');await expect(dialog).toContainText('Phòng Booking A');await expect(dialog).toContainText('Phòng Booking B');await expect(dialog).toContainText('Trải nghiệm Booking UI');await expect(dialog).toContainText('Thu tiền mặt tại hộ');await expect(dialog).toContainText('Còn phải hoàn: 0đ');await expect(dialog).toContainText('Đã hoàn tiền mặt cho khách');await dialog.getByRole('button',{name:'Đóng',exact:true}).click();await admin.getByRole('button',{name:'Sổ tiền',exact:true}).click();await expect(admin.getByRole('row').filter({hasText:'Đã hoàn tiền mặt cho khách'})).toBeVisible();await admin.screenshot({path:'../../.cache/ui-audit/booking-admin-ledger.png'});await host.screenshot({path:'../../.cache/ui-audit/booking-flutter-host.png'});
  68  |   const operator=await api(request,'/auth/login',{method:'POST',
  69  |     body:{email:'ui-admin@example.invalid',password:'[TEST_REDACTED]'}});
  70  |   const snapshots=await Promise.all([
  71  |     api(request,`/bookings/${d.booking.id}`,{token:f.guest.accessToken}),
  72  |     api(request,`/households/me/bookings/${d.booking.id}`,{token:f.owner.accessToken}),
  73  |     api(request,`/admin/bookings/${d.booking.id}`,{token:operator.accessToken}),
  74  |   ]);
  75  |   const roles=['customer','household','admin'];
  76  |   const values=snapshots.map(({booking},index)=>({role:roles[index],code:booking.referenceCode,
  77  |     state:booking.status,householdId:booking.householdId,totalVnd:booking.totalVnd,netReceivedVnd:booking.summary.netReceivedVnd}));
  78  |   for(const value of values)expect(value).toMatchObject({code:d.booking.referenceCode,state:'CONFIRMED',
  79  |     householdId:d.booking.householdId,totalVnd:1100000,netReceivedVnd:150000});
  80  |   await testInfo.attach('booking-cross-role',{body:JSON.stringify(values,null,2),contentType:'application/json'});
  81  |   await testInfo.attach('guest-confirmed-order',{body:await page.screenshot(),contentType:'image/png'});
  82  |   await testInfo.attach('household-confirmed-order',{body:await host.screenshot(),contentType:'image/png'});
  83  | 
  84  |   await page.getByRole('button',{name:'Yêu cầu hủy đơn',exact:true}).click();await fill(page,'Lý do','Khách thay đổi kế hoạch chuyến đi');response=changed(page,`/bookings/${d.booking.id}/cancellation-requests`);await page.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.status).toBe('CONFIRMED');expect(d.booking.displayStatus).toBe('CANCEL_REQUESTED');await expect(page.getByText(/^Chờ xử lý hủy[\s\S]*Tổng giá trị/)).toBeVisible();
  85  |   const availabilityPath=`/public/rooms/${f.rooms[0].id}/availability?checkInDate=${f.day}&checkOutDate=${f.end}&guests=2`;
  86  |   expect((await api(request,availabilityPath)).available).toBe(false);
  87  |   await admin.getByRole('button',{name:'Booking',exact:true}).click();await admin.getByLabel('Trạng thái',{exact:false}).selectOption('CANCEL_REQUESTED');await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toContainText('Chờ xử lý hủy');
  88  |   await host.getByRole('button',{name:'Xác nhận hủy theo yêu cầu khách',exact:true}).click();await fill(host,'Lý do','Đã trao đổi với khách và xác nhận hủy');response=changed(host,`/households/me/bookings/${d.booking.id}/cancellation-requests/${d.booking.pendingCancellation.id}/confirm`);await host.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.status).toBe('CANCELLED');expect(d.booking.summary.netReceivedVnd).toBe(150000);expect(d.entries).toHaveLength(3);
  89  |   await expect(page.getByText(/^Đã hủy\s+Tổng giá trị/)).toBeVisible();await expect(page.getByRole('button',{name:'Yêu cầu hủy đơn',exact:true})).not.toBeVisible();
  90  |   expect((await api(request,availabilityPath)).available).toBe(true);
  91  |   await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toHaveCount(0,{timeout:6000});
  92  |   await admin.getByLabel('Trạng thái',{exact:false}).selectOption('CANCELLED');
  93  |   await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toContainText('Đã hủy');
  94  |   expect(errors).toEqual([]);await host.close();await admin.close();
  95  | });
  96  | 
  97  | test('Flutter customer requests a date change, host sends a proposal and customer accepts the exact replacement',async({page,request,browser},testInfo)=>{
  98  |   test.setTimeout(240000);const f=await seed(request),errors=[];page.on('pageerror',e=>errors.push(e.message));
  99  |   const cart={householdId:(await api(request,`/public/rooms/${f.rooms[0].id}`)).room.householdId,items:[{kind:'ROOM',roomId:f.rooms[0].id,checkInDate:f.day,checkOutDate:f.end,participants:2}]};
  100 |   const q=await api(request,'/bookings/quote',{token:f.guest.accessToken,method:'POST',body:cart});
  101 |   let d=await api(request,'/bookings',{token:f.guest.accessToken,method:'POST',body:{...cart,contact:{name:'Khách đổi lịch',phone:'0901234567'},expectedQuoteToken:q.quote.token,idempotencyKey:crypto.randomUUID()}});
  102 |   d=await api(request,`/households/me/bookings/${d.booking.id}/confirm`,{token:f.owner.accessToken,method:'POST',body:{expectedToken:d.booking.token,reason:'Hộ đã sẵn sàng phục vụ'}});
  103 |   const paidMock=process.env.NEP_TEST_PAYMENT_PROVIDER==='mock';
  104 |   const newEnd=new Date(Date.parse(f.end)+(paidMock?2:1)*86400000).toISOString().slice(0,10);
  105 |   const operator=await api(request,'/auth/login',{method:'POST',
  106 |     body:{email:'ui-admin@example.invalid',password:'[TEST_REDACTED]'}});
  107 |   const adminBooking=`/admin/bookings/${d.booking.id}`;
  108 |   if(paidMock){
  109 |     const initial=await api(request,adminBooking,{token:operator.accessToken});
  110 |     await api(request,`${adminBooking}/demo-payments/${initial.payment.intents[0].id}`,{
```