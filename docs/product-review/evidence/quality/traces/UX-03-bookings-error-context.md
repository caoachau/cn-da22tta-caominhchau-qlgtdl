# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: bookings.spec.js >> host dashboard separates an overlapping stay from a new arrival in Vietnam time
- Location: e2e\bookings.spec.js:230:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('Đón khách hôm nay và ngày mai', { exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText('Đón khách hôm nay và ngày mai', { exact: true }) with timeout 5000ms
  - waiting for getByText('Đón khách hôm nay và ngày mai', { exact: true })

```

```yaml
- heading "Tổng quan" [level=1]
- button "Tin nhắn"
- button "Mở thông báo, 9 chưa đọc"
- button "Hồ sơ của tôi B"
- heading "Việc cần làm" [level=2]
- button "Tải lại"
- group:
  - text: Hôm nay, 17/12 Cần xử lý Chưa có đơn hoặc yêu cầu cần xử lý. Đón khách hôm nay và ngày mai Chưa có lượt nhận phòng trong hai ngày này.
  - group "Tình hình hôm nay":
    - button "Lịch phục vụ 1 nhận phòng · 1 trả phòng 1 lượt đang phục vụ"
    - button "Thực thu 0đ Đã hoàn 0đ Giá trị đơn hoàn thành 0đ"
  - button "9 thông báo chưa đọc"
- button "Tổng quan"
- button "Đơn đặt"
- button "Lịch"
- button "Dịch vụ"
- button "Quản lý"
```

# Test source

```ts
  152 |   await page.getByRole('button', {name:'Hỏi dịch vụ', exact:true}).click();
  153 |   await fill(page, 'Câu hỏi / hoạt động mong muốn', question);
  154 |   const created = changed(page, '/schedule-requests');
  155 |   await page.getByRole('button', {name:'Gửi yêu cầu', exact:true}).click();
  156 |   const {request: inquiry} = await saved(created);
  157 |   expect(inquiry.kind).toBe('SERVICE_INQUIRY');
  158 |   expect(inquiry.bookingId).toBeNull();
  159 | 
  160 |   const host = await browser.newPage();
  161 |   try {
  162 |     await mobileLogin(host, fixture.owner.user.email);
  163 |     const unread = host.getByRole('button',{name:'Đơn đặt, 1 đơn và yêu cầu cần xử lý',exact:true});
  164 |     const allRead = host.getByRole('button',{name:'Đơn đặt',exact:true});
  165 |     await expect(unread).toBeVisible();
  166 |     await unread.click();
  167 |     await host.getByRole('button',{name:'Yêu cầu riêng',exact:true}).click();
  168 |     const questionRow=host.getByRole('button', {name:/Hỏi dịch vụ.*Hộ có thể chuẩn bị món chay/s});
  169 |     let readState=changed(host, `/households/me/schedule-requests/${inquiry.id}/read-state`, 'PUT');
  170 |     await questionRow.click();
  171 |     expect((await saved(readState)).read).toBe(true);
  172 |     readState=changed(host, `/households/me/schedule-requests/${inquiry.id}/read-state`, 'PUT');
  173 |     await host.getByRole('button',{name:'Đánh dấu chưa đọc',exact:true}).click();
  174 |     expect((await saved(readState)).read).toBe(false);
  175 |     await expect(unread).toBeVisible();
  176 |     await questionRow.click();
  177 |     await host.getByRole('button', {name:'Trả lời khách', exact:true}).click();
  178 |     await fill(host, 'Nội dung gửi khách', reply);
  179 |     const answered = changed(host, `/households/me/schedule-requests/${inquiry.id}/reply`);
  180 |     await host.getByRole('button', {name:'Gửi phản hồi', exact:true}).click();
  181 |     expect((await saved(answered)).request.status).toBe('ANSWERED');
  182 |     await back(host);
  183 |     await expect(allRead).toBeVisible();
  184 | 
  185 |     await expect(page.getByText('Phản hồi của hộ', {exact:true})).toBeVisible({timeout:6000});
  186 |     const bookings = await api(request, '/bookings', {token:fixture.guest.accessToken});
  187 |     expect(bookings.total).toBe(0);
  188 |   } finally {
  189 |     await host.close();
  190 |   }
  191 | });
  192 | 
  193 | test('one cart keeps two households separate and creates no booking until each group submits',async({page,request})=>{
  194 |   const first=await seed(request,'Dịch vụ nhóm 1',' Nhóm 1');
  195 |   const second=await seed(request,'Dịch vụ nhóm 2',' Nhóm 2');
  196 |   const token=first.guest.accessToken;
  197 |   await mobileLogin(page,first.guest.user.email);
  198 |   await page.getByRole('button',{name:'Khám phá',exact:true}).click();
  199 |   await page.getByRole('button',{name:'Lưu trú',exact:true}).click();
  200 |   for(const label of ['Nhóm 1','Nhóm 2']){
  201 |     await page.getByRole('button',{name:new RegExp(`Xem chi tiết Phòng Booking A ${label}`)}).click({position:{x:70,y:220}});
  202 |     await page.getByRole('button',{name:'Đặt ngay',exact:true}).click();
  203 |     const quote=changed(page,'/bookings/quote');
  204 |     await page.getByRole('button',{name:'Thêm phòng',exact:true}).click();
  205 |     expect((await saved(quote)).quote.totalVnd).toBe(400000);
  206 |     await expect(page.getByRole('heading',{name:'Giỏ đặt chỗ',exact:true})).toBeVisible();
  207 |     if(label==='Nhóm 1'){await back(page);await back(page);}
  208 |   }
  209 |   expect((await api(request,'/bookings',{token})).total).toBe(0);
  210 |   const secondRequest=changed(page,'/bookings');
  211 |   await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();
  212 |   await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();
  213 |   const b=await saved(secondRequest);
  214 |   expect(b.booking.householdId).toBe(second.rooms[0].householdId);
  215 |   expect(b.items.map(item=>item.roomId)).toEqual([second.rooms[0].id]);
  216 |   await back(page);
  217 |   await expect(page.getByText('Đặt chỗ với Hộ booking trình duyệt Nhóm 1',{exact:true})).toBeVisible();
  218 |   const refreshFirst=changed(page,'/bookings/quote');
  219 |   await page.getByRole('button',{name:'Kiểm tra và lấy báo giá',exact:true}).click();
  220 |   expect((await saved(refreshFirst)).quote.totalVnd).toBe(400000);
  221 |   const firstRequest=changed(page,'/bookings');
  222 |   await page.getByRole('checkbox',{name:'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.'}).check();
  223 |   await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click();
  224 |   const a=await saved(firstRequest);
  225 |   expect(a.booking.householdId).toBe(first.rooms[0].householdId);
  226 |   expect(a.items.map(item=>item.roomId)).toEqual([first.rooms[0].id]);
  227 |   expect(a.booking.referenceCode).not.toBe(b.booking.referenceCode);
  228 |   expect((await api(request,'/bookings',{token})).total).toBe(2);
  229 | });
  230 | test('host dashboard separates an overlapping stay from a new arrival in Vietnam time',async({page,request},testInfo)=>{
  231 |   const f=await seed(request,'Trải nghiệm kiểm tra lịch',' Lịch');
  232 |   const expectedStart=f.end;
  233 |   const later=new Date(Date.parse(f.end)+86400000).toISOString().slice(0,10);
  234 |   const token=f.guest.accessToken;
  235 |   async function reserve(room,checkInDate,checkOutDate,name){
  236 |     const items=[{kind:'ROOM',roomId:room.id,checkInDate,checkOutDate,participants:1}];
  237 |     const input={householdId:room.householdId,items};
  238 |     const {quote}=await api(request,'/bookings/quote',{token,method:'POST',body:input});
  239 |     const draft=await api(request,'/bookings',{token,method:'POST',body:{
  240 |       ...input,contact:{name,phone:'0901234567'},expectedQuoteToken:quote.token,idempotencyKey:crypto.randomUUID(),
  241 |     }});
  242 |     const confirmed=await api(request,`/households/me/bookings/${draft.booking.id}/confirm`,
  243 |       {token:f.owner.accessToken,method:'POST',body:{expectedToken:draft.booking.token,reason:'Đã chuẩn bị phòng thử'}});
  244 |     return confirmed.booking;
  245 |   }
  246 |   const staying=await reserve(f.rooms[0],f.day,expectedStart,'Khách đang lưu trú');
  247 |   const arriving=await reserve(f.rooms[1],expectedStart,later,'Khách sắp đến');
  248 |   await page.clock.setFixedTime(new Date(`${expectedStart}T09:00:00+07:00`));
  249 |   await mobileLogin(page,f.owner.user.email);
  250 |   const stay=page.getByRole('button',{name:/Khách đang lưu trú.*Phòng Booking A Lịch/s});
  251 |   const arrival=page.getByRole('button',{name:/Khách sắp đến.*Phòng Booking B Lịch/s});
> 252 |   await expect(page.getByText('Đón khách hôm nay và ngày mai',{exact:true})).toBeVisible();
      |                                                                              ^ Error: expect(locator).toBeVisible() failed
  253 |   await expect(page.getByText('Đang lưu trú',{exact:true})).toBeVisible();
  254 |   await expect(stay).toHaveCount(2);
  255 |   await expect(arrival).toHaveCount(1);
  256 |   const window=new URLSearchParams({from:`${expectedStart}T00:00:00+07:00`,to:`${new Date(Date.parse(later)+86400000).toISOString().slice(0,10)}T00:00:00+07:00`});
  257 |   const {events}=await api(request,'/households/me/workspace/agenda?'+window,{token:f.owner.accessToken});
  258 |   expect(events.filter(event=>event.bookingId===staying.id).map(event=>event.kind).sort()).toEqual(['CHECK_OUT','STAY']);
  259 |   expect(events.filter(event=>event.bookingId===arriving.id).map(event=>event.kind).sort()).toEqual(['CHECK_IN','CHECK_OUT']);
  260 |   await testInfo.attach('host-arrivals-and-stays',{body:await page.screenshot(),contentType:'image/png'});
  261 |   await arrival.click();
  262 |   await expect(page.getByText(arriving.referenceCode,{exact:false})).toBeVisible();
  263 | });
  264 | 
```