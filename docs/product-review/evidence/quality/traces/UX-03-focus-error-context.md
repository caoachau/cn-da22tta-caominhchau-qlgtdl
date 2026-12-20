# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: bookings.spec.js >> host dashboard separates an overlapping stay from a new arrival in Vietnam time
- Location: e2e\bookings.spec.js:234:1

# Error details

```
Error: expect(locator).toHaveCount(expected) failed

Locator:  getByRole('button', { name: /Khách sắp đến.*Phòng Booking B Lịch/s })
Expected: 1
Received: 2
Timeout:  5000ms

Call log:
  - Expect "toHaveCount" getByRole('button', { name: /Khách sắp đến.*Phòng Booking B Lịch/s }) with timeout 5000ms
  - waiting for getByRole('button', { name: /Khách sắp đến.*Phòng Booking B Lịch/s })
    14 × locator resolved to 2 elements
       - unexpected value "2"

```

# Page snapshot

```yaml
- generic [ref=e4] [cursor=pointer]:
  - generic:
    - generic:
      - generic:
        - generic:
          - generic:
            - heading "Tổng quan" [level=1] [ref=e5]
            - button "Tin nhắn" [ref=e6]
            - button "Mở thông báo, 9 chưa đọc" [ref=e7]
            - button "Hồ sơ của tôi B" [ref=e8]
            - generic:
              - generic:
                - generic:
                  - heading "Việc cần làm" [active] [level=2] [ref=e9]
                  - button "Tải lại" [ref=e10]
                - generic:
                  - group:
                    - generic [ref=e11]: Hôm nay, 18/12 Cần xử lý
                    - generic [ref=e12]: Chưa có đơn hoặc yêu cầu cần xử lý.
                    - button "Đón khách hôm nay và ngày mai 1 Khách sắp đến · Phòng Booking B Lịch 2026-12-18 14:00 · Vườn booking trình duyệt" [ref=e14]:
                      - button "Xem tất cả" [ref=e15]
                    - button "Đang lưu trú 1 Khách đang lưu trú · Phòng Booking A Lịch 2026-12-17 14:00 · Vườn booking trình duyệt" [ref=e16]:
                      - button "Xem tất cả" [ref=e17]
                    - group "Khách trả phòng 2":
                      - button "Khách đang lưu trú · Phòng Booking A Lịch 2026-12-18 12:00 · Vườn booking trình duyệt" [ref=e18]
                      - button "Khách sắp đến · Phòng Booking B Lịch 2026-12-19 12:00 · Vườn booking trình duyệt" [ref=e19]
                      - button "Xem tất cả" [ref=e20]
                    - group "Tình hình hôm nay":
                      - button "Lịch phục vụ 1 nhận phòng · 1 trả phòng 1 lượt đang phục vụ" [ref=e22]
                      - button "Thực thu 0đ Đã hoàn 0đ Giá trị đơn hoàn thành 0đ" [ref=e23]
                    - button "9 thông báo chưa đọc" [ref=e24]
            - button "Tổng quan" [ref=e25]
            - button "Đơn đặt" [ref=e26]
            - button "Lịch" [ref=e27]
            - button "Dịch vụ" [ref=e28]
            - button "Quản lý" [ref=e29]
```

# Test source

```ts
  159 |   await page.getByRole('button', {name:'Gửi yêu cầu', exact:true}).click();
  160 |   const {request: inquiry} = await saved(created);
  161 |   expect(inquiry.kind).toBe('SERVICE_INQUIRY');
  162 |   expect(inquiry.bookingId).toBeNull();
  163 | 
  164 |   const host = await browser.newPage();
  165 |   try {
  166 |     await mobileLogin(host, fixture.owner.user.email);
  167 |     const unread = host.getByRole('button',{name:'Đơn đặt, 1 đơn và yêu cầu cần xử lý',exact:true});
  168 |     const allRead = host.getByRole('button',{name:'Đơn đặt',exact:true});
  169 |     await expect(unread).toBeVisible();
  170 |     await unread.click();
  171 |     await host.getByRole('button',{name:'Yêu cầu riêng',exact:true}).click();
  172 |     const questionRow=host.getByRole('button', {name:/Hỏi dịch vụ.*Hộ có thể chuẩn bị món chay/s});
  173 |     let readState=changed(host, `/households/me/schedule-requests/${inquiry.id}/read-state`, 'PUT');
  174 |     await questionRow.click();
  175 |     expect((await saved(readState)).read).toBe(true);
  176 |     readState=changed(host, `/households/me/schedule-requests/${inquiry.id}/read-state`, 'PUT');
  177 |     await host.getByRole('button',{name:'Đánh dấu chưa đọc',exact:true}).click();
  178 |     expect((await saved(readState)).read).toBe(false);
  179 |     await expect(unread).toBeVisible();
  180 |     await questionRow.click();
  181 |     await host.getByRole('button', {name:'Trả lời khách', exact:true}).click();
  182 |     await fill(host, 'Nội dung gửi khách', reply);
  183 |     const answered = changed(host, `/households/me/schedule-requests/${inquiry.id}/reply`);
  184 |     await host.getByRole('button', {name:'Gửi phản hồi', exact:true}).click();
  185 |     expect((await saved(answered)).request.status).toBe('ANSWERED');
  186 |     await back(host);
  187 |     await expect(allRead).toBeVisible();
  188 | 
  189 |     await expect(page.getByText('Phản hồi của hộ', {exact:true})).toBeVisible({timeout:6000});
  190 |     const bookings = await api(request, '/bookings', {token:fixture.guest.accessToken});
  191 |     expect(bookings.total).toBe(0);
  192 |   } finally {
  193 |     await host.close();
  194 |   }
  195 | });
  196 | 
  197 | test('one cart keeps two households separate and creates no booking until each group submits',async({page,request})=>{
  198 |   const first=await seed(request,'Dịch vụ nhóm 1',' Nhóm 1');
  199 |   const second=await seed(request,'Dịch vụ nhóm 2',' Nhóm 2');
  200 |   const token=first.guest.accessToken;
  201 |   await mobileLogin(page,first.guest.user.email);
  202 |   await page.getByRole('button',{name:'Khám phá',exact:true}).click();
  203 |   await page.getByRole('button',{name:'Lưu trú',exact:true}).click();
  204 |   for(const label of ['Nhóm 1','Nhóm 2']){
  205 |     await page.getByRole('button',{name:new RegExp(`Xem chi tiết Phòng Booking A ${label}`)}).click({position:{x:70,y:220}});
  206 |     await page.getByRole('button',{name:'Đặt ngay',exact:true}).click();
  207 |     const quote=changed(page,'/bookings/quote');
  208 |     await page.getByRole('button',{name:'Thêm phòng',exact:true}).click();
  209 |     expect((await saved(quote)).quote.totalVnd).toBe(400000);
  210 |     await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();
  211 |     if(label==='Nhóm 1'){await back(page);await back(page);}
  212 |   }
  213 |   expect((await api(request,'/bookings',{token})).total).toBe(0);
  214 |   const secondRequest=changed(page,'/bookings');
  215 |   await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();
  216 |   await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();
  217 |   const b=await saved(secondRequest);
  218 |   expect(b.booking.householdId).toBe(second.rooms[0].householdId);
  219 |   expect(b.items.map(item=>item.roomId)).toEqual([second.rooms[0].id]);
  220 |   await back(page);
  221 |   await expect(page.getByText('Đặt chỗ với Hộ booking trình duyệt Nhóm 1',{exact:true})).toBeVisible();
  222 |   const refreshFirst=changed(page,'/bookings/quote');
  223 |   await page.getByRole('button',{name:'Kiểm tra và lấy báo giá',exact:true}).click();
  224 |   expect((await saved(refreshFirst)).quote.totalVnd).toBe(400000);
  225 |   const firstRequest=changed(page,'/bookings');
  226 |   await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();
  227 |   await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();
  228 |   const a=await saved(firstRequest);
  229 |   expect(a.booking.householdId).toBe(first.rooms[0].householdId);
  230 |   expect(a.items.map(item=>item.roomId)).toEqual([first.rooms[0].id]);
  231 |   expect(a.booking.referenceCode).not.toBe(b.booking.referenceCode);
  232 |   expect((await api(request,'/bookings',{token})).total).toBe(2);
  233 | });
  234 | test('host dashboard separates an overlapping stay from a new arrival in Vietnam time',async({page,request},testInfo)=>{
  235 |   const f=await seed(request,'Trải nghiệm kiểm tra lịch',' Lịch');
  236 |   const expectedStart=f.end;
  237 |   const later=new Date(Date.parse(f.end)+86400000).toISOString().slice(0,10);
  238 |   const token=f.guest.accessToken;
  239 |   async function reserve(room,checkInDate,checkOutDate,name){
  240 |     const items=[{kind:'ROOM',roomId:room.id,checkInDate,checkOutDate,participants:1}];
  241 |     const input={householdId:room.householdId,items};
  242 |     const {quote}=await api(request,'/bookings/quote',{token,method:'POST',body:input});
  243 |     const draft=await api(request,'/bookings',{token,method:'POST',body:{
  244 |       ...input,contact:{name,phone:'0901234567'},expectedQuoteToken:quote.token,idempotencyKey:crypto.randomUUID(),
  245 |     }});
  246 |     const confirmed=await api(request,`/households/me/bookings/${draft.booking.id}/confirm`,
  247 |       {token:f.owner.accessToken,method:'POST',body:{expectedToken:draft.booking.token,reason:'Đã chuẩn bị phòng thử'}});
  248 |     return confirmed.booking;
  249 |   }
  250 |   const staying=await reserve(f.rooms[0],f.day,expectedStart,'Khách đang lưu trú');
  251 |   const arriving=await reserve(f.rooms[1],expectedStart,later,'Khách sắp đến');
  252 |   await page.clock.setFixedTime(new Date(`${expectedStart}T09:00:00+07:00`));
  253 |   await mobileLogin(page,f.owner.user.email);
  254 |   const stay=page.getByRole('button',{name:/Khách đang lưu trú.*Phòng Booking A Lịch/s});
  255 |   const arrival=page.getByRole('button',{name:/Khách sắp đến.*Phòng Booking B Lịch/s});
  256 |   await expect.poll(async()=>page.locator('flt-semantics-host').ariaSnapshot()).toContain('Đón khách hôm nay và ngày mai');
  257 |   await expect.poll(async()=>page.locator('flt-semantics-host').ariaSnapshot()).toContain('Đang lưu trú');
  258 |   await expect(stay).toHaveCount(2);
> 259 |   await expect(arrival).toHaveCount(1);
      |                         ^ Error: expect(locator).toHaveCount(expected) failed
  260 |   const window=new URLSearchParams({from:`${expectedStart}T00:00:00+07:00`,to:`${new Date(Date.parse(later)+86400000).toISOString().slice(0,10)}T00:00:00+07:00`});
  261 |   const {events}=await api(request,'/households/me/workspace/agenda?'+window,{token:f.owner.accessToken});
  262 |   expect(events.filter(event=>event.bookingId===staying.id).map(event=>event.kind).sort()).toEqual(['CHECK_OUT','STAY']);
  263 |   expect(events.filter(event=>event.bookingId===arriving.id).map(event=>event.kind).sort()).toEqual(['CHECK_IN','CHECK_OUT']);
  264 |   await testInfo.attach('host-arrivals-and-stays',{body:await page.screenshot(),contentType:'image/png'});
  265 |   await arrival.click();
  266 |   await expect(page.getByText(arriving.referenceCode,{exact:false})).toBeVisible();
  267 | });
  268 | 
```