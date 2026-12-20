# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: bookings.spec.js >> Flutter creates a mixed booking, host confirms and records money, React Admin reads the same records
- Location: e2e\bookings.spec.js:33:1

# Error details

```
TimeoutError: locator.click: Timeout 15000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: 'Chọn lịch', exact: true })

```

# Page snapshot

```yaml
- generic [active] [ref=e4]:
  - generic:
    - generic:
      - generic:
        - generic:
          - generic:
            - generic:
              - generic:
                - generic:
                  - group:
                    - group "Chưa có ảnh thực tế":
                      - button "Quay lại" [ref=e5]
                      - button "Lưu trên thiết bị" [ref=e6]
                      - button "Chia sẻ liên kết" [ref=e7]
                    - banner "Trải nghiệm Trải nghiệm Booking UI Vĩnh Long Hộ booking trình duyệt Từ 150.000đ /người Chưa có xác nhận còn khớp thông tin/giá hiện tại. Chưa có thông tin xác nhận về điều kiện tham gia. Liên hệ hộ nếu cần hỗ trợ trẻ em/người lớn tuổi. Khách ghép Booking UI 150.000đ / người 1–10 người / hạng mục Trọn hoạt động trong khung giờ đã chọn. Booking UI 120 phút":
                      - button "Xem trang hộ cung cấp" [ref=e8]
                      - checkbox "Bán ghép" [ref=e9]
                      - checkbox "Theo người" [ref=e10]
                      - checkbox "Đang mở bán" [ref=e11]
                    - generic:
                      - button "Giới thiệu" [ref=e13]
                      - button "Phương thức" [ref=e14]
                      - button "Đánh giá" [ref=e15]
                      - button "Vị trí" [ref=e16]
                    - group "Trải nghiệm tại vườn, theo khung giờ và số người đặt.":
                      - button "Nhắn tin với hộ" [ref=e17]
                      - button "Hỏi dịch vụ" [ref=e18]
                      - button "Báo sai thông tin" [ref=e19]
                      - button "Thông tin liên hệ hộ dân" [ref=e20]
                - button "Nhắn tin" [ref=e21]
                - generic [ref=e22]: Từ 150.000đ /người
                - button "Đặt ngay" [ref=e23]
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
  10  | async function saved(response){const r=await response;expect(r.ok()).toBeTruthy();return(await r.json()).data;}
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
  23  |   let p=await api(request,'/households/me/places',{token,method:'POST',body:{title:'Vườn booking trình duyệt',body:'Điểm đón khách và tổ chức hoạt động tại nhà vườn.',details:{address:'Ấp Bình Hòa, xã An Bình',locality:'Vĩnh Long'}}});await submit(`/households/me/places/${p.place.id}/submissions`,p);await approve('place-submissions',p);
  24  |   const rooms=[];for(const title of ['Phòng Booking A'+label,'Phòng Booking B'+label]){let r=await api(request,'/households/me/rooms',{token,method:'POST',body:{title,body:'Phòng riêng thoáng mát, phục vụ lưu trú theo đêm.',placeId:p.place.id,maxGuests:4,nightlyPriceVnd:400000,terms:{includedItems:['Bữa sáng tại nhà vườn'],excludedItems:[]}}});await submit(`/households/me/rooms/${r.room.id}/submissions`,r);await approve('room-submissions',r);rooms.push(r.room);}
  25  |   const category=await api(request,'/admin/categories',{token:admin.accessToken,method:'POST',body:{kind:'SERVICE',code:`BK_UI_${suffix}`,name:'Booking UI',isActive:true,reason:'Kiểm thử booking'}});
  26  |   let s=await api(request,'/households/me/services',{token,method:'POST',body:{title:serviceTitle,body:'Trải nghiệm tại vườn, theo khung giờ và số người đặt.',categoryId:category.category.id,defaultPlaceId:p.place.id,defaultDurationMinutes:120}});
  27  |   await api(request,`/households/me/services/${s.service.id}/offers`,{token,method:'POST',body:{name:'Khách ghép Booking UI',pricingType:'PER_PERSON',participationMode:'SHARED',unitPriceVnd:150000,minParticipants:1,maxParticipants:10,terms:{scopeDescription:'Trọn hoạt động trong khung giờ đã chọn.'}}});s=await api(request,`/households/me/services/${s.service.id}`,{token});await submit(`/households/me/services/${s.service.id}/submissions`,s);await approve('service-submissions',s);
  28  |   const day=new Date(Date.now()+7*3600000+86400000).toISOString().slice(0,10),end=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
  29  |   await api(request,'/households/me/calendar/slots',{token,method:'POST',body:{serviceId:s.service.id,startsAt:`${day}T09:00:00+07:00`,endsAt:`${day}T11:00:00+07:00`,personCapacity:10,readinessStatus:'CONFIRMED',salesStatus:'OPEN',offers:[{offerId:s.offers[0].id}]}});
  30  |   return {owner,guest,rooms,day,end};
  31  | }
  32  | 
  33  | test('Flutter creates a mixed booking, host confirms and records money, React Admin reads the same records',async({page,request,browser},testInfo)=>{
  34  |   test.setTimeout(240000);const f=await seed(request),errors=[];page.on('pageerror',e=>errors.push(e.message));await mobileLogin(page,f.guest.user.email);await page.getByRole('button',{name:'Khám phá',exact:true}).click();await page.getByRole('button',{name:'Lưu trú',exact:true}).click();
  35  |   const availability=(room)=>`/public/rooms/${room.id}/availability?checkInDate=${f.day}&checkOutDate=${f.end}&guests=2`;
  36  |   const previous=(await api(request,'/bookings',{token:f.guest.accessToken})).total;
  37  |   for(const title of ['Phòng Booking A','Phòng Booking B']){
  38  |     await page.getByRole('button',{name:new RegExp(`Xem chi tiết ${title}`)}).click({position:{x:70,y:220}});await page.getByRole('button',{name:'Đặt ngay',exact:true}).click();await page.getByRole('button',{name:'Tăng số khách ở phòng',exact:true}).click();let response=changed(page,'/bookings/quote');await page.getByRole('button',{name:'Thêm phòng',exact:true}).click();await saved(response);
  39  |     await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();
  40  |     await expect(page.getByRole('group',{name:new RegExp(`^${title} Vừa chọn`)})).toBeVisible();
  41  |     await expect(page.getByRole('button',{name:'Chọn thêm phòng hoặc dịch vụ',exact:true})).toBeEnabled();
  42  |     await back(page);await expect(page.getByRole('button',{name:'Đặt ngay',exact:true})).toBeVisible();await back(page);
  43  |   }
> 44  |   await back(page);await page.getByRole('button',{name:'Trải nghiệm',exact:true}).click();await page.getByRole('button',{name:/Xem chi tiết Trải nghiệm Booking UI/}).click({position:{x:70,y:220}});await page.getByRole('button',{name:'Chọn lịch',exact:true}).click();let response=page.waitForResponse(r=>r.url().includes('/slots?')&&r.request().method()==='GET'&&new URL(r.url()).searchParams.get('participants')==='2');await page.getByRole('button',{name:'Tăng số người tham gia',exact:true}).click();await saved(response);await page.getByRole('button',{name:'Chọn',exact:true}).click();response=changed(page,'/bookings/quote');await page.getByRole('button',{name:'Thêm dịch vụ',exact:true}).click();await saved(response);
      |                                                                                                                                                                                                                                                                   ^ TimeoutError: locator.click: Timeout 15000ms exceeded.
  45  |   expect((await api(request,'/bookings',{token:f.guest.accessToken})).total).toBe(previous);
  46  |   for(const room of f.rooms)expect((await api(request,availability(room))).available).toBe(true);
  47  |   await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();response=changed(page,'/bookings');await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();let d=await saved(response);expect(d.items).toHaveLength(3);expect(d.booking.totalVnd).toBe(1100000);expect(d.booking.status).toBe('PENDING');
  48  |   for(const room of f.rooms)expect((await api(request,availability(room))).available).toBe(false);
  49  |   const host=await browser.newPage();host.on('pageerror',e=>errors.push(e.message));await mobileLogin(host,f.owner.user.email);await host.getByRole('button',{name:new RegExp(`Đơn mới · ${d.booking.contact.name}`)}).click();await host.getByRole('button',{name:'Xác nhận nhận khách',exact:true}).click();response=changed(host,`/households/me/bookings/${d.booking.id}/confirm`);await host.getByRole('button',{name:'Xác nhận',exact:true}).click();d=await saved(response);expect(d.booking.status).toBe('CONFIRMED');
  50  |   await host.getByRole('button',{name:'Ghi thu tiền',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','200000');await fill(host,'Nội dung / chứng từ','Thu tiền mặt tại hộ');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Ghi nhận',exact:true}).click();d=await saved(response);expect(d.booking.summary.receivedVnd).toBe(200000);
  51  |   await host.getByRole('button',{name:'Thỏa thuận hoàn',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','50000');await fill(host,'Nội dung / chứng từ','Thống nhất hoàn một phần cho khách');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Ghi nhận',exact:true}).click();d=await saved(response);expect(d.booking.summary.refundDueVnd).toBe(50000);expect(d.booking.summary.refundedVnd).toBe(0);
  52  |   await host.getByRole('button',{name:'Ghi hoàn tiền',exact:true}).click();await fill(host,'Số tiền \\(VND\\)','50000');await fill(host,'Nội dung / chứng từ','Đã hoàn tiền mặt cho khách');response=changed(host,`/households/me/bookings/${d.booking.id}/financial-entries`);await host.getByRole('button',{name:'Ghi nhận',exact:true}).click();d=await saved(response);expect(d.booking.summary.refundedVnd).toBe(50000);expect(d.booking.summary.refundDueVnd).toBe(0);expect(d.booking.summary.netReceivedVnd).toBe(150000);
  53  |   await expect(page.getByText(/^Đã xác nhận\s+Tổng giá trị/)).toBeVisible();
  54  |   const admin=await browser.newPage();admin.on('pageerror',e=>errors.push(e.message));await admin.goto(`${adminOrigin}/`);await admin.getByLabel('Email',{exact:false}).fill('ui-admin@example.invalid');await admin.getByLabel('Mật khẩu',{exact:false}).first().fill('[TEST_REDACTED]');await admin.getByRole('button',{name:'Đăng nhập',exact:true}).click();await admin.getByRole('navigation',{name:'Điều hướng quản trị'}).getByRole('button',{name:'Đặt chỗ và sổ tiền',exact:true}).click();const row=admin.getByRole('row').filter({hasText:d.booking.referenceCode});await expect(row).toBeVisible();await row.getByRole('button',{name:'Xem đơn'}).click();const dialog=admin.getByRole('dialog');await expect(dialog).toContainText('Phòng Booking A');await expect(dialog).toContainText('Phòng Booking B');await expect(dialog).toContainText('Trải nghiệm Booking UI');await expect(dialog).toContainText('Thu tiền mặt tại hộ');await expect(dialog).toContainText('Còn phải hoàn: 0đ');await expect(dialog).toContainText('Đã hoàn tiền mặt cho khách');await dialog.getByRole('button',{name:'Đóng',exact:true}).click();await admin.getByRole('button',{name:'Sổ tiền',exact:true}).click();await expect(admin.getByRole('row').filter({hasText:'Đã hoàn tiền mặt cho khách'})).toBeVisible();await admin.screenshot({path:'../../.cache/ui-audit/booking-admin-ledger.png'});await host.screenshot({path:'../../.cache/ui-audit/booking-flutter-host.png'});
  55  |   const operator=await api(request,'/auth/login',{method:'POST',
  56  |     body:{email:'ui-admin@example.invalid',password:'[TEST_REDACTED]'}});
  57  |   const snapshots=await Promise.all([
  58  |     api(request,`/bookings/${d.booking.id}`,{token:f.guest.accessToken}),
  59  |     api(request,`/households/me/bookings/${d.booking.id}`,{token:f.owner.accessToken}),
  60  |     api(request,`/admin/bookings/${d.booking.id}`,{token:operator.accessToken}),
  61  |   ]);
  62  |   const roles=['customer','household','admin'];
  63  |   const values=snapshots.map(({booking},index)=>({role:roles[index],code:booking.referenceCode,
  64  |     state:booking.status,householdId:booking.householdId,totalVnd:booking.totalVnd,netReceivedVnd:booking.summary.netReceivedVnd}));
  65  |   for(const value of values)expect(value).toMatchObject({code:d.booking.referenceCode,state:'CONFIRMED',
  66  |     householdId:d.booking.householdId,totalVnd:1100000,netReceivedVnd:150000});
  67  |   await testInfo.attach('booking-cross-role',{body:JSON.stringify(values,null,2),contentType:'application/json'});
  68  |   await page.getByRole('button',{name:'Yêu cầu hủy đơn',exact:true}).click();await fill(page,'Lý do','Khách thay đổi kế hoạch chuyến đi');response=changed(page,`/bookings/${d.booking.id}/cancellation-requests`);await page.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.status).toBe('CONFIRMED');expect(d.booking.displayStatus).toBe('CANCEL_REQUESTED');await expect(page.getByText(/^Chờ xử lý hủy\s+Tổng giá trị/)).toBeVisible();
  69  |   const availabilityPath=`/public/rooms/${f.rooms[0].id}/availability?checkInDate=${f.day}&checkOutDate=${f.end}&guests=2`;
  70  |   expect((await api(request,availabilityPath)).available).toBe(false);
  71  |   await admin.getByRole('button',{name:'Booking',exact:true}).click();await admin.getByLabel('Trạng thái',{exact:false}).selectOption('CANCEL_REQUESTED');await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toContainText('Chờ xử lý hủy');
  72  |   await host.getByRole('button',{name:'Xác nhận hủy theo yêu cầu khách',exact:true}).click();await fill(host,'Lý do','Đã trao đổi với khách và xác nhận hủy');response=changed(host,`/households/me/bookings/${d.booking.id}/cancellation-requests/${d.booking.pendingCancellation.id}/confirm`);await host.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.status).toBe('CANCELLED');expect(d.booking.summary.netReceivedVnd).toBe(150000);expect(d.entries).toHaveLength(3);
  73  |   await expect(page.getByText(/^Đã hủy\s+Tổng giá trị/)).toBeVisible();await expect(page.getByRole('button',{name:'Yêu cầu hủy đơn',exact:true})).not.toBeVisible();
  74  |   expect((await api(request,availabilityPath)).available).toBe(true);
  75  |   await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toHaveCount(0,{timeout:6000});
  76  |   await admin.getByLabel('Trạng thái',{exact:false}).selectOption('CANCELLED');
  77  |   await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toContainText('Đã hủy');
  78  |   expect(errors).toEqual([]);await host.close();await admin.close();
  79  | });
  80  | 
  81  | test('Flutter customer requests a date change, host sends a proposal and customer accepts the exact replacement',async({page,request,browser})=>{
  82  |   test.setTimeout(240000);const f=await seed(request),errors=[];page.on('pageerror',e=>errors.push(e.message));
  83  |   const cart={householdId:(await api(request,`/public/rooms/${f.rooms[0].id}`)).room.householdId,items:[{kind:'ROOM',roomId:f.rooms[0].id,checkInDate:f.day,checkOutDate:f.end,participants:2}]};
  84  |   const q=await api(request,'/bookings/quote',{token:f.guest.accessToken,method:'POST',body:cart});
  85  |   let d=await api(request,'/bookings',{token:f.guest.accessToken,method:'POST',body:{...cart,contact:{name:'Khách đổi lịch',phone:'0901234567'},expectedQuoteToken:q.quote.token,idempotencyKey:crypto.randomUUID()}});
  86  |   d=await api(request,`/households/me/bookings/${d.booking.id}/confirm`,{token:f.owner.accessToken,method:'POST',body:{expectedToken:d.booking.token,reason:'Hộ đã sẵn sàng phục vụ'}});
  87  |   const paidMock=process.env.NEP_TEST_PAYMENT_PROVIDER==='mock';
  88  |   const newEnd=new Date(Date.parse(f.end)+(paidMock?2:1)*86400000).toISOString().slice(0,10);
  89  |   const operator=await api(request,'/auth/login',{method:'POST',
  90  |     body:{email:'ui-admin@example.invalid',password:'[TEST_REDACTED]'}});
  91  |   const adminBooking=`/admin/bookings/${d.booking.id}`;
  92  |   if(paidMock){
  93  |     const initial=await api(request,adminBooking,{token:operator.accessToken});
  94  |     await api(request,`${adminBooking}/demo-payments/${initial.payment.intents[0].id}`,{
  95  |       token:operator.accessToken,method:'POST',body:{amountVnd:400000,idempotencyKey:crypto.randomUUID()},
  96  |     });
  97  |   }
  98  |   await mobileLogin(page,f.guest.user.email);await page.getByRole('button',{name:'Chuyến đi',exact:true}).click();await page.getByRole('checkbox',{name:/^Sắp tới/}).click();await page.getByRole('button',{name:new RegExp(d.booking.referenceCode)}).click();
  99  |   await page.getByRole('button',{name:'Đề nghị đổi ngày / giờ',exact:true}).click();await fill(page,'Ngày/giờ mong muốn và lý do','Xin chuyển ngày nhận phòng sang ngày kế tiếp.');let response=changed(page,`/bookings/${d.booking.id}/change-requests`);await page.getByRole('button',{name:'Gửi đề nghị',exact:true}).click();const change=await saved(response);
  100 |   const host=await browser.newPage();host.on('pageerror',e=>errors.push(e.message));await mobileLogin(host,f.owner.user.email);await host.getByRole('button',{name:/^Đơn đặt(?:,|$)/}).click();await host.getByRole('button',{name:'Yêu cầu riêng',exact:true}).click();await host.getByRole('button',{name:/Đề nghị đổi lịch/}).click();await host.getByRole('button',{name:'Lập phương án',exact:true}).click();
  101 |   await host.getByRole('button',{name:/Phòng Booking A/}).click();await fill(host,'Ngày nhận phòng \\(YYYY-MM-DD\\)',f.end);await fill(host,'Ngày trả phòng \\(YYYY-MM-DD\\)',newEnd);await host.getByRole('button',{name:'Chọn phòng',exact:true}).click();
  102 |   response=changed(host,`/households/me/schedule-requests/${change.request.id}/proposals/quote`);await host.getByRole('button',{name:'Kiểm tra lịch và báo giá',exact:true}).click();await saved(response);
  103 |   response=changed(host,`/households/me/schedule-requests/${change.request.id}/proposals`);await host.getByRole('button',{name:'Gửi phương án và giữ chỗ',exact:true}).click();const proposed=await saved(response);
  104 |   expect((await api(request,`/bookings/${d.booking.id}`,{token:f.guest.accessToken})).items[0].checkInDate).toBe(f.day);
  105 |   await back(page);await page.getByRole('checkbox',{name:/^Yêu cầu/}).click();await page.getByRole('button',{name:/Đề nghị đổi lịch/}).click();await page.getByRole('button',{name:'Xem phương án và lịch giữ chỗ',exact:true}).click();await expect(page.getByRole('group',{name:/Trước phương án đổi lịch[\s\S]*Phương án đề xuất/})).toBeVisible();
  106 |   await page.getByRole('button',{name:'Đồng ý phương án',exact:true}).click();response=changed(page,`/booking-proposals/${proposed.proposal.id}/accept`);await page.getByRole('button',{name:'Xác nhận',exact:true}).last().click();const accepted=await saved(response);expect(accepted.bookingId).toBe(d.booking.id);
  107 |   if(paidMock){
  108 |     const waiting=await api(request,adminBooking,{token:operator.accessToken});
  109 |     const adjustment=waiting.payment.intents.find(row=>row.purpose==='BOOKING_ADJUSTMENT'&&row.canApply);
  110 |     expect(adjustment).toBeDefined();
  111 |     expect(waiting.items[0].checkInDate).toBe(f.day);
  112 |     expect(waiting.items[0].checkOutDate).toBe(f.end);
  113 |     expect(waiting.booking.totalVnd).toBe(400000);
  114 |     await api(request,`${adminBooking}/demo-payments/${adjustment.id}`,{
  115 |       token:operator.accessToken,method:'POST',body:{amountVnd:400000,idempotencyKey:crypto.randomUUID()},
  116 |     });
  117 |   }
  118 |   const current=await api(request,`/bookings/${d.booking.id}`,{token:f.guest.accessToken});expect(current.items[0].checkInDate).toBe(f.end);expect(current.items[0].checkOutDate).toBe(newEnd);
  119 |   expect(current.booking.totalVnd).toBe(paidMock?800000:400000);
  120 |   const room=f.rooms[0].id;
  121 |   expect((await api(request,`/public/rooms/${room}/availability?checkInDate=${f.day}&checkOutDate=${f.end}&guests=2`)).available).toBe(true);
  122 |   expect((await api(request,`/public/rooms/${room}/availability?checkInDate=${f.end}&checkOutDate=${newEnd}&guests=2`)).available).toBe(false);expect(current.booking.status).toBe('CONFIRMED');expect(current.entries).toHaveLength(0);expect(errors).toEqual([]);await host.close();
  123 | });
  124 | 
  125 | test('a customer asks about a service and sees the household reply without creating a booking', async ({page, request, browser}) => {
  126 |   const fixture = await seed(request, 'Trải nghiệm hỏi đáp UI');
  127 |   const question = 'Hộ có thể chuẩn bị món chay cho nhóm không?';
  128 |   const reply = 'Hộ có thể chuẩn bị món chay nếu khách báo trước.';
  129 |   await mobileLogin(page, fixture.guest.user.email);
  130 |   await page.getByRole('button', {name:'Khám phá', exact:true}).click();
  131 |   await page.getByRole('button', {name:'Trải nghiệm', exact:true}).click();
  132 |   await page.getByRole('button', {name:/Xem chi tiết Trải nghiệm hỏi đáp UI/}).click({position:{x:70,y:220}});
  133 |   await page.getByRole('button', {name:'Hỏi dịch vụ', exact:true}).click();
  134 |   await fill(page, 'Câu hỏi / hoạt động mong muốn', question);
  135 |   const created = changed(page, '/schedule-requests');
  136 |   await page.getByRole('button', {name:'Gửi yêu cầu', exact:true}).click();
  137 |   const {request: inquiry} = await saved(created);
  138 |   expect(inquiry.kind).toBe('SERVICE_INQUIRY');
  139 |   expect(inquiry.bookingId).toBeNull();
  140 | 
  141 |   const host = await browser.newPage();
  142 |   try {
  143 |     await mobileLogin(host, fixture.owner.user.email);
  144 |     const unread = host.getByRole('button',{name:'Đơn đặt, 1 đơn và yêu cầu cần xử lý',exact:true});
```