# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: bookings.spec.js >> Flutter customer requests a date change, host sends a proposal and customer accepts the exact replacement
- Location: e2e\bookings.spec.js:84:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('group', { name: /Trước phương án đổi lịch[\s\S]*Phương án đề xuất/ })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('group', { name: /Trước phương án đổi lịch[\s\S]*Phương án đề xuất/ }) with timeout 5000ms
  - waiting for getByRole('group', { name: /Trước phương án đổi lịch[\s\S]*Phương án đề xuất/ })

```

```yaml
- button "Quay lại"
- heading "Phương án của hộ" [level=2]
- button "Tải lại"
- group:
  - 'group "Phiên bản 1 · Chờ bạn trả lời Hạn phản hồi: 2026-12-16 12:00 Hạng mục đã cam kết Phòng Booking A 2026-12-16 14:00 → 2026-12-17 12:00 2 người · 1 Theo đêm · 400.000đ Thông tin điểm hẹn tại lúc chốt phương án Vườn booking trình duyệt Bao gồm: Bữa sáng tại nhà vườn Phương án đề xuất Phòng Booking A 2026-12-17 14:00 → 2026-12-18 12:00 2 người · 1 Theo đêm · 400.000đ Thông tin điểm hẹn tại lúc chốt phương án Vườn booking trình duyệt Bao gồm: Bữa sáng tại nhà vườn Giá đang cam kết 400.000đ Tổng mới 400.000đ Giá giữ nguyên Giá và điều kiện chỉ có hiệu lực theo phiên bản bạn chấp nhận. Thu/hoàn tiền ghi nhận riêng."':
    - textbox [disabled]
    - textbox [disabled]
    - textbox [disabled]
    - textbox [disabled]
    - textbox [disabled]
    - button "Đồng ý phương án"
    - button "Từ chối phương án"
```

# Test source

```ts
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
  44  |   await back(page);await page.getByRole('button',{name:'Trải nghiệm',exact:true}).click();await page.getByRole('button',{name:/Xem chi tiết Trải nghiệm Booking UI/}).click({position:{x:70,y:220}});await page.getByRole('button',{name:'Đặt ngay',exact:true}).click();let response=page.waitForResponse(r=>r.url().includes('/slots?')&&r.request().method()==='GET'&&new URL(r.url()).searchParams.get('participants')==='2');await page.getByRole('button',{name:'Tăng số người tham gia',exact:true}).click();await saved(response);await page.getByRole('button',{name:'Chọn',exact:true}).click();response=changed(page,'/bookings/quote');await page.getByRole('button',{name:'Thêm dịch vụ',exact:true}).click();await saved(response);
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
  68  |   await testInfo.attach('guest-confirmed-order',{body:await page.screenshot(),contentType:'image/png'});
  69  |   await testInfo.attach('household-confirmed-order',{body:await host.screenshot(),contentType:'image/png'});
  70  | 
  71  |   await page.getByRole('button',{name:'Yêu cầu hủy đơn',exact:true}).click();await fill(page,'Lý do','Khách thay đổi kế hoạch chuyến đi');response=changed(page,`/bookings/${d.booking.id}/cancellation-requests`);await page.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.status).toBe('CONFIRMED');expect(d.booking.displayStatus).toBe('CANCEL_REQUESTED');await expect(page.getByText(/^Chờ xử lý hủy\s+Tổng giá trị/)).toBeVisible();
  72  |   const availabilityPath=`/public/rooms/${f.rooms[0].id}/availability?checkInDate=${f.day}&checkOutDate=${f.end}&guests=2`;
  73  |   expect((await api(request,availabilityPath)).available).toBe(false);
  74  |   await admin.getByRole('button',{name:'Booking',exact:true}).click();await admin.getByLabel('Trạng thái',{exact:false}).selectOption('CANCEL_REQUESTED');await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toContainText('Chờ xử lý hủy');
  75  |   await host.getByRole('button',{name:'Xác nhận hủy theo yêu cầu khách',exact:true}).click();await fill(host,'Lý do','Đã trao đổi với khách và xác nhận hủy');response=changed(host,`/households/me/bookings/${d.booking.id}/cancellation-requests/${d.booking.pendingCancellation.id}/confirm`);await host.getByRole('button',{name:'Xác nhận',exact:true}).last().click();d=await saved(response);expect(d.booking.status).toBe('CANCELLED');expect(d.booking.summary.netReceivedVnd).toBe(150000);expect(d.entries).toHaveLength(3);
  76  |   await expect(page.getByText(/^Đã hủy\s+Tổng giá trị/)).toBeVisible();await expect(page.getByRole('button',{name:'Yêu cầu hủy đơn',exact:true})).not.toBeVisible();
  77  |   expect((await api(request,availabilityPath)).available).toBe(true);
  78  |   await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toHaveCount(0,{timeout:6000});
  79  |   await admin.getByLabel('Trạng thái',{exact:false}).selectOption('CANCELLED');
  80  |   await expect(admin.getByRole('row').filter({hasText:d.booking.referenceCode})).toContainText('Đã hủy');
  81  |   expect(errors).toEqual([]);await host.close();await admin.close();
  82  | });
  83  | 
  84  | test('Flutter customer requests a date change, host sends a proposal and customer accepts the exact replacement',async({page,request,browser},testInfo)=>{
  85  |   test.setTimeout(240000);const f=await seed(request),errors=[];page.on('pageerror',e=>errors.push(e.message));
  86  |   const cart={householdId:(await api(request,`/public/rooms/${f.rooms[0].id}`)).room.householdId,items:[{kind:'ROOM',roomId:f.rooms[0].id,checkInDate:f.day,checkOutDate:f.end,participants:2}]};
  87  |   const q=await api(request,'/bookings/quote',{token:f.guest.accessToken,method:'POST',body:cart});
  88  |   let d=await api(request,'/bookings',{token:f.guest.accessToken,method:'POST',body:{...cart,contact:{name:'Khách đổi lịch',phone:'0901234567'},expectedQuoteToken:q.quote.token,idempotencyKey:crypto.randomUUID()}});
  89  |   d=await api(request,`/households/me/bookings/${d.booking.id}/confirm`,{token:f.owner.accessToken,method:'POST',body:{expectedToken:d.booking.token,reason:'Hộ đã sẵn sàng phục vụ'}});
  90  |   const paidMock=process.env.NEP_TEST_PAYMENT_PROVIDER==='mock';
  91  |   const newEnd=new Date(Date.parse(f.end)+(paidMock?2:1)*86400000).toISOString().slice(0,10);
  92  |   const operator=await api(request,'/auth/login',{method:'POST',
  93  |     body:{email:'ui-admin@example.invalid',password:'[TEST_REDACTED]'}});
  94  |   const adminBooking=`/admin/bookings/${d.booking.id}`;
  95  |   if(paidMock){
  96  |     const initial=await api(request,adminBooking,{token:operator.accessToken});
  97  |     await api(request,`${adminBooking}/demo-payments/${initial.payment.intents[0].id}`,{
  98  |       token:operator.accessToken,method:'POST',body:{amountVnd:400000,idempotencyKey:crypto.randomUUID()},
  99  |     });
  100 |   }
  101 |   await mobileLogin(page,f.guest.user.email);await page.getByRole('button',{name:'Chuyến đi',exact:true}).click();await page.getByRole('checkbox',{name:/^Sắp tới/}).click();
  102 |   await expect(page.getByRole('button',{name:new RegExp(d.booking.referenceCode)})).toBeVisible();
  103 |   await testInfo.attach('upcoming-order',{body:await page.screenshot(),contentType:'image/png'});
  104 |   await page.getByRole('button',{name:new RegExp(d.booking.referenceCode)}).click();
  105 |   await page.getByRole('button',{name:'Đề nghị đổi ngày / giờ',exact:true}).click();await fill(page,'Ngày/giờ mong muốn và lý do','Xin chuyển ngày nhận phòng sang ngày kế tiếp.');let response=changed(page,`/bookings/${d.booking.id}/change-requests`);await page.getByRole('button',{name:'Gửi đề nghị',exact:true}).click();const change=await saved(response);
  106 |   const host=await browser.newPage();host.on('pageerror',e=>errors.push(e.message));await mobileLogin(host,f.owner.user.email);await host.getByRole('button',{name:/^Đơn đặt(?:,|$)/}).click();await host.getByRole('button',{name:'Yêu cầu riêng',exact:true}).click();await host.getByRole('button',{name:/Đề nghị đổi lịch/}).click();await host.getByRole('button',{name:'Lập phương án',exact:true}).click();
  107 |   await host.getByRole('button',{name:/Phòng Booking A/}).click();await fill(host,'Ngày nhận phòng \\(YYYY-MM-DD\\)',f.end);if(paidMock)await fill(host,'Ngày trả phòng \\(YYYY-MM-DD\\)',newEnd);await host.getByRole('button',{name:'Chọn phòng',exact:true}).click();
  108 |   response=changed(host,`/households/me/schedule-requests/${change.request.id}/proposals/quote`);await host.getByRole('button',{name:'Kiểm tra lịch và báo giá',exact:true}).click();await saved(response);
  109 |   response=changed(host,`/households/me/schedule-requests/${change.request.id}/proposals`);await host.getByRole('button',{name:'Gửi phương án và giữ chỗ',exact:true}).click();const proposed=await saved(response);
  110 |   expect((await api(request,`/bookings/${d.booking.id}`,{token:f.guest.accessToken})).items[0].checkInDate).toBe(f.day);
> 111 |   await back(page);await page.getByRole('checkbox',{name:/^Yêu cầu/}).click();await page.getByRole('button',{name:/Đề nghị đổi lịch/}).click();await page.getByRole('button',{name:'Xem phương án và lịch giữ chỗ',exact:true}).click();await expect(page.getByRole('group',{name:/Trước phương án đổi lịch[\s\S]*Phương án đề xuất/})).toBeVisible();
      |                                                                                                                                                                                                                                                                                                                                         ^ Error: expect(locator).toBeVisible() failed
  112 |   await page.getByRole('button',{name:'Đồng ý phương án',exact:true}).click();response=changed(page,`/booking-proposals/${proposed.proposal.id}/accept`);await page.getByRole('button',{name:'Xác nhận',exact:true}).last().click();const accepted=await saved(response);expect(accepted.bookingId).toBe(d.booking.id);
  113 |   if(paidMock){
  114 |     const waiting=await api(request,adminBooking,{token:operator.accessToken});
  115 |     const adjustment=waiting.payment.intents.find(row=>row.purpose==='BOOKING_ADJUSTMENT'&&row.canApply);
  116 |     expect(adjustment).toBeDefined();
  117 |     expect(waiting.items[0].checkInDate).toBe(f.day);
  118 |     expect(waiting.items[0].checkOutDate).toBe(f.end);
  119 |     expect(waiting.booking.totalVnd).toBe(400000);
  120 |     await api(request,`${adminBooking}/demo-payments/${adjustment.id}`,{
  121 |       token:operator.accessToken,method:'POST',body:{amountVnd:400000,idempotencyKey:crypto.randomUUID()},
  122 |     });
  123 |   }
  124 |   const current=await api(request,`/bookings/${d.booking.id}`,{token:f.guest.accessToken});expect(current.items[0].checkInDate).toBe(f.end);expect(current.items[0].checkOutDate).toBe(newEnd);
  125 |   expect(current.booking.totalVnd).toBe(paidMock?800000:400000);
  126 |   const room=f.rooms[0].id;
  127 |   expect((await api(request,`/public/rooms/${room}/availability?checkInDate=${f.day}&checkOutDate=${f.end}&guests=2`)).available).toBe(true);
  128 |   expect((await api(request,`/public/rooms/${room}/availability?checkInDate=${f.end}&checkOutDate=${newEnd}&guests=2`)).available).toBe(false);expect(current.booking.status).toBe('CONFIRMED');expect(current.entries).toHaveLength(0);expect(errors).toEqual([]);await host.close();
  129 | });
  130 | 
  131 | test('a customer asks about a service and sees the household reply without creating a booking', async ({page, request, browser}) => {
  132 |   const fixture = await seed(request, 'Trải nghiệm hỏi đáp UI');
  133 |   const question = 'Hộ có thể chuẩn bị món chay cho nhóm không?';
  134 |   const reply = 'Hộ có thể chuẩn bị món chay nếu khách báo trước.';
  135 |   await mobileLogin(page, fixture.guest.user.email);
  136 |   await page.getByRole('button', {name:'Khám phá', exact:true}).click();
  137 |   await page.getByRole('button', {name:'Trải nghiệm', exact:true}).click();
  138 |   await page.getByRole('button', {name:/Xem chi tiết Trải nghiệm hỏi đáp UI/}).click({position:{x:70,y:220}});
  139 |   await page.getByRole('button', {name:'Hỏi dịch vụ', exact:true}).click();
  140 |   await fill(page, 'Câu hỏi / hoạt động mong muốn', question);
  141 |   const created = changed(page, '/schedule-requests');
  142 |   await page.getByRole('button', {name:'Gửi yêu cầu', exact:true}).click();
  143 |   const {request: inquiry} = await saved(created);
  144 |   expect(inquiry.kind).toBe('SERVICE_INQUIRY');
  145 |   expect(inquiry.bookingId).toBeNull();
  146 | 
  147 |   const host = await browser.newPage();
  148 |   try {
  149 |     await mobileLogin(host, fixture.owner.user.email);
  150 |     const unread = host.getByRole('button',{name:'Đơn đặt, 1 đơn và yêu cầu cần xử lý',exact:true});
  151 |     const allRead = host.getByRole('button',{name:'Đơn đặt',exact:true});
  152 |     await expect(unread).toBeVisible();
  153 |     await unread.click();
  154 |     await host.getByRole('button',{name:'Yêu cầu riêng',exact:true}).click();
  155 |     const questionRow=host.getByRole('button', {name:/Hỏi dịch vụ.*Hộ có thể chuẩn bị món chay/s});
  156 |     let readState=changed(host, `/households/me/schedule-requests/${inquiry.id}/read-state`, 'PUT');
  157 |     await questionRow.click();
  158 |     expect((await saved(readState)).read).toBe(true);
  159 |     readState=changed(host, `/households/me/schedule-requests/${inquiry.id}/read-state`, 'PUT');
  160 |     await host.getByRole('button',{name:'Đánh dấu chưa đọc',exact:true}).click();
  161 |     expect((await saved(readState)).read).toBe(false);
  162 |     await expect(unread).toBeVisible();
  163 |     await questionRow.click();
  164 |     await host.getByRole('button', {name:'Trả lời khách', exact:true}).click();
  165 |     await fill(host, 'Nội dung gửi khách', reply);
  166 |     const answered = changed(host, `/households/me/schedule-requests/${inquiry.id}/reply`);
  167 |     await host.getByRole('button', {name:'Gửi phản hồi', exact:true}).click();
  168 |     expect((await saved(answered)).request.status).toBe('ANSWERED');
  169 |     await back(host);
  170 |     await expect(allRead).toBeVisible();
  171 | 
  172 |     await expect(page.getByText('Phản hồi của hộ', {exact:true})).toBeVisible({timeout:6000});
  173 |     const bookings = await api(request, '/bookings', {token:fixture.guest.accessToken});
  174 |     expect(bookings.total).toBe(0);
  175 |   } finally {
  176 |     await host.close();
  177 |   }
  178 | });
  179 | 
  180 | test('one cart keeps two households separate and creates no booking until each group submits',async({page,request})=>{
  181 |   const first=await seed(request,'Dịch vụ nhóm 1',' Nhóm 1');
  182 |   const second=await seed(request,'Dịch vụ nhóm 2',' Nhóm 2');
  183 |   const token=first.guest.accessToken;
  184 |   await mobileLogin(page,first.guest.user.email);
  185 |   await page.getByRole('button',{name:'Khám phá',exact:true}).click();
  186 |   await page.getByRole('button',{name:'Lưu trú',exact:true}).click();
  187 |   for(const label of ['Nhóm 1','Nhóm 2']){
  188 |     await page.getByRole('button',{name:new RegExp(`Xem chi tiết Phòng Booking A ${label}`)}).click({position:{x:70,y:220}});
  189 |     await page.getByRole('button',{name:'Đặt ngay',exact:true}).click();
  190 |     const quote=changed(page,'/bookings/quote');
  191 |     await page.getByRole('button',{name:'Thêm phòng',exact:true}).click();
  192 |     expect((await saved(quote)).quote.totalVnd).toBe(400000);
  193 |     await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();
  194 |     if(label==='Nhóm 1'){await back(page);await back(page);}
  195 |   }
  196 |   expect((await api(request,'/bookings',{token})).total).toBe(0);
  197 |   const secondRequest=changed(page,'/bookings');
  198 |   await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();
  199 |   await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();
  200 |   const b=await saved(secondRequest);
  201 |   expect(b.booking.householdId).toBe(second.rooms[0].householdId);
  202 |   expect(b.items.map(item=>item.roomId)).toEqual([second.rooms[0].id]);
  203 |   await back(page);
  204 |   await expect(page.getByText('Đặt chỗ với Hộ booking trình duyệt Nhóm 1',{exact:true})).toBeVisible();
  205 |   const refreshFirst=changed(page,'/bookings/quote');
  206 |   await page.getByRole('button',{name:'Kiểm tra và lấy báo giá',exact:true}).click();
  207 |   expect((await saved(refreshFirst)).quote.totalVnd).toBe(400000);
  208 |   const firstRequest=changed(page,'/bookings');
  209 |   await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();
  210 |   await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();
  211 |   const a=await saved(firstRequest);
```