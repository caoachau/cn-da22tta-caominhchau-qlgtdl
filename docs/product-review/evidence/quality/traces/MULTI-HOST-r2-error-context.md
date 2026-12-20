# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: bookings.spec.js >> one cart keeps two households separate and creates no booking until each group submits
- Location: e2e\bookings.spec.js:174:1

# Error details

```
TimeoutError: locator.click: Timeout 15000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /Tiếp tục đặt với.*Nhóm 1/ })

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
                  - button [active] [ref=e5]:
                    - text: Quay lại
                    - generic: Quay lại
                  - heading "Giỏ đặt chỗ" [level=2] [ref=e7]
                - generic:
                  - group:
                    - generic [ref=e8]: Giỏ chưa giữ chỗ. Khi bạn gửi yêu cầu, hệ thống kiểm tra lại giá và chỗ trống cho từng hộ.
                    - generic [ref=e9]: Đặt chỗ với Hộ booking trình duyệt Nhóm 1
                    - group "Phòng Booking A Nhóm 1 1 khách · 2026-12-16 → 2026-12-17":
                      - button "Đổi lịch hoặc số khách" [ref=e10]
                      - button "Gỡ hạng mục" [ref=e11]
                    - button "Chọn thêm phòng hoặc dịch vụ" [ref=e12]
                    - button "Kiểm tra và lấy báo giá" [ref=e13]
                    - button "Gửi yêu cầu giữ chỗ" [disabled] [ref=e14]
```

# Test source

```ts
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
  111 |   await back(page);await page.getByRole('checkbox',{name:/^Yêu cầu/}).click();await page.getByRole('button',{name:/Đề nghị đổi lịch/}).click();await page.getByRole('button',{name:'Xem phương án và lịch giữ chỗ',exact:true}).click();await expect(page.getByRole('group',{name:/Trước phương án đổi lịch[\s\S]*Phương án đề xuất/})).toBeVisible();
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
> 198 |   await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();
      |                                                                    ^ TimeoutError: locator.click: Timeout 15000ms exceeded.
  199 |   await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();
  200 |   const b=await saved(secondRequest);
  201 |   expect(b.booking.householdId).toBe(second.rooms[0].householdId);
  202 |   expect(b.items.map(item=>item.roomId)).toEqual([second.rooms[0].id]);
  203 |   await back(page);
  204 |   await page.getByRole('button',{name:/Tiếp tục đặt với.*Nhóm 1/}).click();
  205 |   const firstRequest=changed(page,'/bookings');
  206 |   await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();
  207 |   await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();
  208 |   const a=await saved(firstRequest);
  209 |   expect(a.booking.householdId).toBe(first.rooms[0].householdId);
  210 |   expect(a.items.map(item=>item.roomId)).toEqual([first.rooms[0].id]);
  211 |   expect(a.booking.referenceCode).not.toBe(b.booking.referenceCode);
  212 |   expect((await api(request,'/bookings',{token})).total).toBe(2);
  213 | });
  214 | test('host dashboard separates an overlapping stay from a new arrival in Vietnam time',async({page,request},testInfo)=>{
  215 |   const f=await seed(request,'Trải nghiệm kiểm tra lịch',' Lịch');
  216 |   const expectedStart=f.end;
  217 |   const later=new Date(Date.parse(f.end)+86400000).toISOString().slice(0,10);
  218 |   const token=f.guest.accessToken;
  219 |   async function reserve(room,checkInDate,checkOutDate,name){
  220 |     const items=[{kind:'ROOM',roomId:room.id,checkInDate,checkOutDate,participants:1}];
  221 |     const input={householdId:room.householdId,items};
  222 |     const {quote}=await api(request,'/bookings/quote',{token,method:'POST',body:input});
  223 |     const draft=await api(request,'/bookings',{token,method:'POST',body:{
  224 |       ...input,contact:{name,phone:'0901234567'},expectedQuoteToken:quote.token,idempotencyKey:crypto.randomUUID(),
  225 |     }});
  226 |     const confirmed=await api(request,`/households/me/bookings/${draft.booking.id}/confirm`,
  227 |       {token:f.owner.accessToken,method:'POST',body:{expectedToken:draft.booking.token,reason:'Đã chuẩn bị phòng thử'}});
  228 |     return confirmed.booking;
  229 |   }
  230 |   const staying=await reserve(f.rooms[0],f.day,expectedStart,'Khách đang lưu trú');
  231 |   const arriving=await reserve(f.rooms[1],expectedStart,later,'Khách sắp đến');
  232 |   await page.clock.setFixedTime(new Date(`${expectedStart}T09:00:00+07:00`));
  233 |   await mobileLogin(page,f.owner.user.email);
  234 |   const stay=page.getByRole('button',{name:/Khách đang lưu trú.*Phòng Booking A Lịch/s});
  235 |   const arrival=page.getByRole('button',{name:/Khách sắp đến.*Phòng Booking B Lịch/s});
  236 |   await expect(page.getByText('Đón khách hôm nay và ngày mai',{exact:true})).toBeVisible();
  237 |   await expect(page.getByText('Đang lưu trú',{exact:true})).toBeVisible();
  238 |   await expect(stay).toHaveCount(2);
  239 |   await expect(arrival).toHaveCount(1);
  240 |   const window=new URLSearchParams({from:`${expectedStart}T00:00:00+07:00`,to:`${new Date(Date.parse(later)+86400000).toISOString().slice(0,10)}T00:00:00+07:00`});
  241 |   const {events}=await api(request,'/households/me/workspace/agenda?'+window,{token:f.owner.accessToken});
  242 |   expect(events.filter(event=>event.bookingId===staying.id).map(event=>event.kind).sort()).toEqual(['CHECK_OUT','STAY']);
  243 |   expect(events.filter(event=>event.bookingId===arriving.id).map(event=>event.kind).sort()).toEqual(['CHECK_IN','CHECK_OUT']);
  244 |   await testInfo.attach('host-arrivals-and-stays',{body:await page.screenshot(),contentType:'image/png'});
  245 |   await arrival.click();
  246 |   await expect(page.getByText(arriving.referenceCode,{exact:false})).toBeVisible();
  247 | });
  248 | 
```