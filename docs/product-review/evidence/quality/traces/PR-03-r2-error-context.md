# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: mobile.spec.js >> Flutter registers a customer, submits a household and room, then shows the approved room publicly
- Location: e2e\mobile.spec.js:35:1

# Error details

```
TimeoutError: locator.click: Timeout 15000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /^Dịch vụ \/ trải nghiệm / })

```

# Page snapshot

```yaml
- generic [ref=e4]:
  - generic:
    - generic:
      - generic:
        - generic:
          - generic:
            - heading "Dịch vụ" [level=1] [ref=e5]
            - button "Tin nhắn" [ref=e6]
            - button "Mở thông báo, 2 chưa đọc" [ref=e7]
            - button "Hồ sơ của tôi" [ref=e8]:
              - img "Ảnh đại diện" [ref=e9]
            - generic:
              - generic:
                - generic:
                  - group:
                    - generic [ref=e10]: Nội dung hộ cung cấp
                    - generic:
                      - button "Phòng lưu trú Phòng, giá theo đêm và số khách" [active] [ref=e11]
                      - button "Dịch vụ Ăn uống, trải nghiệm và dịch vụ bổ trợ" [ref=e12]
                      - button "Sản phẩm Giới thiệu sản phẩm địa phương" [ref=e13]
                      - button "Tài nguyên Đồ dùng, phương tiện và số lượng phục vụ" [ref=e14]
            - button "Tổng quan" [ref=e15]
            - button "Đơn đặt" [ref=e16]
            - button "Lịch" [ref=e17]
            - button "Dịch vụ" [ref=e18]
            - button "Quản lý" [ref=e19]
```

# Test source

```ts
  64  |   await fill(page,'Dịch vụ hoặc sản phẩm dự định cung cấp','Trải nghiệm làm vườn, bán mật ong và phòng nghỉ.');
  65  |   await fill(page,'Tên điểm phục vụ đầu tiên','Nhà vườn Flutter');
  66  |   const avatarPick=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Chọn ảnh',exact:true}).click();
  67  |   await (await avatarPick).setFiles({name:'avatar-ho.webp',mimeType:'image/webp',buffer:imageBytes});
  68  |   response=changed(page,'/households');await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();
  69  |   let h=await saved(response);expect(h.household.approvalStatus).toBe('DRAFT');
  70  |   expect(h.profile.details.locality).toBe('Xã An Bình, Tỉnh Vĩnh Long');
  71  |   expect(h.profile.details.businessPlan).toContain('mật ong');
  72  |   await expect(page.getByRole('heading',{name:'Xác nhận gửi xét duyệt'})).toBeVisible();
  73  |   await testInfo.attach('household-application-review',{body:await page.screenshot(),contentType:'image/png'});
  74  |   const reviewer=await browser.newPage();
  75  |   await reviewer.goto(adminOrigin);
  76  |   await reviewer.getByLabel('Email').fill('ui-admin@example.invalid');
  77  |   await reviewer.getByLabel('Mật khẩu',{exact:false}).first().fill('[TEST_REDACTED]');
  78  |   await reviewer.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  79  |   await expect(reviewer.getByRole('heading',{name:'Tổng quan quản trị',exact:true})).toBeVisible();
  80  |   await reviewer.getByRole('navigation',{name:'Điều hướng quản trị'}).getByRole('button',{name:'Hộ dân',exact:true}).click();
  81  |   await expect(reviewer.getByRole('heading',{name:'Hộ dân',exact:true})).toBeVisible();
  82  |   const application=reviewer.getByRole('row').filter({hasText:'Hộ Flutter kiểm thử'});
  83  |   await expect(application).toHaveCount(0);
  84  |   response=changed(page,'/households/me/submissions');await page.getByRole('button',{name:'Gửi Admin duyệt',exact:true}).click();h=await saved(response);
  85  |   await expect(application).toBeVisible({timeout:6000});
  86  |   await expect(reviewer.getByRole('button',{name:/Thông báo xét duyệt, .* đang chờ/})).toBeVisible({timeout:6000});
  87  |   await application.getByRole('button',{name:/Xem hồ sơ/}).click();
  88  |   await expect(reviewer.getByRole('img',{name:'Ảnh đại diện',exact:true})).toBeVisible();
  89  |   await expect(reviewer.getByRole('dialog')).toContainText('Nhà vườn Flutter');
  90  |   const reviewResponse=changed(reviewer,`/admin/household-applications/${h.profile.revisionId}/review`);
  91  |   await reviewer.getByRole('button',{name:'Duyệt phiên bản này',exact:true}).click();
  92  |   await saved(reviewResponse);
  93  |   await expect(application).toHaveCount(0,{timeout:6000});
  94  |   await reviewer.close();
  95  |   const admin=await api(request,'/auth/login',{method:'POST',body:{email:'ui-admin@example.invalid',password:'[TEST_REDACTED]'}});
  96  |   await expect(page.getByRole('button',{name:'Tổng quan',exact:true})).toBeVisible({timeout:6000});
  97  |   expect((await api(request,'/auth/me',{token:account.accessToken})).user.role).toBe('HOUSEHOLD');
  98  |   const publicPlace=await api(request,`/public/places?householdId=${h.household.id}`);
  99  |   expect(publicPlace.items.map(place=>place.title)).toEqual(['Nhà vườn Flutter']);
  100 |   const publishedHousehold=await api(request,`/public/households/${h.household.id}`);
  101 |   expect(publishedHousehold.household.avatarUrl).toMatch(/^\/media\//);
  102 |   if(process.env.NEP_TEST_COOPERATION==='1'){
  103 |     const path='/households/me/cooperation',host=account.accessToken,operator=admin.accessToken;
  104 |     const state=await api(request,path,{token:host});
  105 |     await api(request,path+'/agreement',{token:host,method:'POST',body:{termsId:state.terms.id}});
  106 |     const submitted=await api(request,path+'/payout-account',{token:host,method:'PUT',
  107 |       body:{bank:'Ngân hàng kiểm thử',holder:'Hộ kiểm thử Web',accountNumber:'0000000002'}});
  108 |     await api(request,`/admin/cooperation/${h.household.id}/verify-payout`,{token:operator,method:'POST',
  109 |       body:{version:submitted.payout.version,last4:'0002'}});
  110 |     const invoice=await api(request,path+'/invoices',{token:host,method:'POST',
  111 |       body:{months:1,idempotencyKey:crypto.randomUUID()}});
  112 |     await api(request,`/admin/finance/demo-fees/${invoice.intentId}`,{token:operator,method:'POST',
  113 |       body:{amountVnd:invoice.amountVnd,idempotencyKey:crypto.randomUUID()}});
  114 |     expect((await api(request,path,{token:host})).status).toBe('ACTIVE');
  115 |   }
  116 |   await page.getByRole('button',{name:'Dịch vụ',exact:true}).click();
  117 |   await page.getByRole('button',{name:/^Phòng lưu trú /}).click();await page.getByRole('button',{name:'Thêm phòng lưu trú',exact:true}).click();
  118 |   await fill(page,'Tên giới thiệu','Phòng Flutter hướng vườn');await fill(page,'Mô tả','Phòng nghỉ rộng rãi, thoáng mát, cung cấp theo từng đêm.');
  119 |   await expect(page.getByRole('button',{name:/^Điểm lưu trú: Nhà vườn Flutter/})).toBeVisible();
  120 |   await fill(page,'Số khách tối đa mỗi phòng','4');await fill(page,'Giá một phòng / một đêm \\(VND\\)','420000');
  121 |   const picking=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Chọn ảnh từ thiết bị',exact:true}).click();
  122 |   await (await picking).setFiles(['phong-1.webp','phong-2.webp'].map(name=>({name,mimeType:'image/webp',buffer:imageBytes})));
  123 |   await expect(page.getByRole('img',{name:/^2\. phong-2\.webp/})).toBeVisible();
  124 |   await page.getByRole('button',{name:'Đổi vị trí ảnh',exact:true}).last().click();
  125 |   await page.getByRole('menuitem',{name:'Ảnh số 1',exact:true}).click();
  126 |   await expect(page.getByRole('img',{name:/^1\. phong-2\.webp/})).toBeVisible();
  127 |   const coverSwitch=page.getByRole('switch',{name:'Chọn ảnh số 2 làm ảnh bìa',exact:true});
  128 |   await coverSwitch.click();
  129 |   await expect(coverSwitch).toBeChecked();
  130 |   response=changed(page,'/households/me/rooms');
  131 |   const roomBatch=page.waitForResponse(result=>/\/households\/me\/rooms\/\d+\/images\/batch$/.test(new URL(result.url()).pathname)&&result.request().method()==='POST');
  132 |   await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();let r=await saved(response);
  133 |   const batchResult=await saved(roomBatch);expect(batchResult.images).toHaveLength(2);expect(batchResult.images[1].isCover).toBe(true);
  134 |   expect(r.room.nightlyPriceVnd).toBe(420000);
  135 |   await page.getByRole('button',{name:'Xem hoặc bổ sung ảnh',exact:true}).click();
  136 |   const imagePath=`/households/me/rooms/${r.room.id}/images`;
  137 |   const uploaded=await api(request,imagePath,{token:account.accessToken});
  138 |   expect(uploaded.images).toHaveLength(2);
  139 |   expect(uploaded.images[1].isCover).toBe(true);
  140 |   response=changed(page,`${imagePath}/order`,'PUT');await page.getByRole('button',{name:'Đưa ảnh ra sau',exact:true}).first().click();await saved(response);
  141 |   const secondPhoto=page.getByRole('img',{name:'Ảnh 2',exact:true});
  142 |   const secondPhotoBounds=await secondPhoto.boundingBox();
  143 |   expect(secondPhotoBounds).not.toBeNull();
  144 |   response=changed(page,`${imagePath}/order`,'PUT');
  145 |   // Flutter merges this control's accessibility bounds with the card. Tap the visible switch below its image.
  146 |   await page.mouse.click(secondPhotoBounds.x+122,secondPhotoBounds.y+secondPhotoBounds.height+32);
  147 |   const covered=await saved(response);expect(covered.images[1].isCover).toBe(true);
  148 |   await page.getByRole('button',{name:'Gỡ ảnh',exact:true}).last().click();
  149 |   response=changed(page,`${imagePath}/${covered.images[1].id}`,'DELETE');await page.getByRole('button',{name:'Gỡ ảnh',exact:true}).last().click();expect((await saved(response)).images).toHaveLength(1);
  150 |   await back(page,'Xác nhận gửi xét duyệt');
  151 |   response=changed(page,`/households/me/rooms/${r.room.id}/submissions`);await page.getByRole('button',{name:'Gửi Admin duyệt',exact:true}).click();r=await saved(response);
  152 |   await api(request,`/admin/room-submissions/${r.profile.revisionId}/review`,{token:admin.accessToken,method:'POST',body:{version:r.profile.version,decision:'APPROVED'}});
  153 |   const published=await api(request,`/public/rooms/${r.room.id}`);expect(published.room.title).toBe('Phòng Flutter hướng vườn');
  154 |   expect((await api(request,`/public/rooms/${r.room.id}/images`)).images).toHaveLength(1);
  155 |   await expect(page.getByRole('checkbox',{name:'Đã duyệt',exact:true})).toBeVisible();
  156 |   await expect(page.getByRole('button',{name:'Sửa nội dung',exact:true})).toBeEnabled();
  157 |   await page.getByRole('button',{name:'Lưu trữ',exact:true}).click();await fill(page,'Lý do','Ngừng nhận đặt để bảo trì');
  158 |   response=changed(page,`/households/me/rooms/${r.room.id}`,'DELETE');await page.getByRole('button',{name:'Xác nhận',exact:true}).click();expect((await saved(response)).archivedAt).toBeTruthy();
  159 |   expect((await request.get(`${base}/public/rooms/${r.room.id}`)).status()).toBe(404);
  160 |   await page.getByRole('button',{name:'Khôi phục hồ sơ',exact:true}).click();await fill(page,'Lý do','Đã bảo trì xong');
  161 |   response=changed(page,`/households/me/rooms/${r.room.id}/restore`);await page.getByRole('button',{name:'Xác nhận',exact:true}).click();expect((await saved(response)).archivedAt).toBeNull();
  162 |   await back(page,'Phòng lưu trú');await back(page,'Dịch vụ');
  163 |   const tomorrow=new Date(Date.now()+7*3600000+86400000).toISOString().slice(0,10);
> 164 |   await api(request,'/admin/categories',{token:admin.accessToken,method:'POST',body:{kind:'SERVICE',code:`CAL_UI_${Date.now()}`,name:'Lịch phục vụ UI',isActive:true,reason:'Kiểm thử lịch'}});
      |                                                                    ^ TimeoutError: locator.click: Timeout 15000ms exceeded.
  165 |   await page.getByRole('button',{name:/^Dịch vụ \/ trải nghiệm /}).click();
  166 |   await page.getByRole('button',{name:'Thêm dịch vụ / trải nghiệm',exact:true}).click();
  167 |   await fill(page,'Tên giới thiệu','Dịch vụ lịch Flutter');
  168 |   await fill(page,'Mô tả','Trải nghiệm trong vườn theo khung giờ phục vụ của gia đình.');
  169 |   await page.getByRole('button',{name:/^Danh mục dịch vụ:/}).click();
  170 |   await page.getByRole('button',{name:/Lịch phục vụ UI/}).click();
  171 |   await expect(page.getByRole('button',{name:/^Điểm tổ chức: Nhà vườn Flutter/})).toBeVisible();
  172 |   await fill(page,'Mức giá \\(VND\\)','150000');
  173 |   await fill(page,'Mức giá bao gồm những gì\\?','Toàn bộ trải nghiệm trong khung giờ đã chọn.');
  174 |   response=changed(page,'/households/me/services');
  175 |   await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();
  176 |   let scheduleService=await saved(response);
  177 |   expect(scheduleService.profile.status).toBe('DRAFT');
  178 |   expect(scheduleService.offers[0].unitPriceVnd).toBe(150000);
  179 |   await expect(page.getByRole('button',{name:'Gửi Admin duyệt',exact:true})).toBeEnabled();
  180 |   response=changed(page,`/households/me/services/${scheduleService.service.id}/submissions`);
  181 |   await page.getByRole('button',{name:'Gửi Admin duyệt',exact:true}).click();
  182 |   scheduleService=await saved(response);
  183 |   await api(request,`/admin/service-submissions/${scheduleService.profile.revisionId}/review`,{token:admin.accessToken,method:'POST',body:{version:scheduleService.profile.version,decision:'APPROVED'}});
  184 |   await back(page,'Dịch vụ / trải nghiệm');await back(page,'Dịch vụ');
  185 |   await page.getByRole('button',{name:'Lịch',exact:true}).click();
  186 |   await page.getByRole('button',{name:'Khung giờ',exact:true}).click();
  187 |   await page.getByRole('button',{name:/^Tạo khung giờ/}).click();
  188 |   await expect(page.getByRole('heading',{name:'Tạo khung giờ',exact:true})).toBeVisible();
  189 |   await expect(page.getByRole('button',{name:'Quản lý',exact:true})).not.toBeVisible();
  190 |   await page.getByRole('button',{name:/^Bạn tổ chức hoạt động nào\?/}).click();await page.getByRole('button',{name:/Dịch vụ lịch Flutter/}).click();
  191 |   await fill(page,'Ngày bắt đầu',tomorrow);await fill(page,'Giờ bắt đầu','09:00');await fill(page,'Giờ kết thúc','11:00');
  192 |   await fill(page,'Tối đa bao nhiêu khách\\?','10');
  193 |   await page.getByRole('button',{name:'Xem lại lịch',exact:true}).click();
  194 |   await expect(page.getByRole('heading',{name:'Xác nhận khung giờ'})).toBeVisible();
  195 |   response=changed(page,'/households/me/calendar/slots');await page.getByRole('button',{name:'Mở nhận đặt chỗ',exact:true}).click();let slot=(await saved(response)).slot;
  196 |   expect(slot.salesStatus).toBe('OPEN');
  197 |   expect(slot.readinessStatus).toBe('CONFIRMED');
  198 |   const serviceResults=await api(request,`/public/services?householdId=${h.household.id}`);
  199 |   expect(serviceResults.items.some(row=>row.id===scheduleService.service.id)).toBe(true);
  200 |   const publicWindow=new URLSearchParams({from:`${tomorrow}T00:00:00+07:00`,to:`${tomorrow}T23:59:59+07:00`,participants:'2'});
  201 |   const publicSlots=await api(request,`/public/services/${scheduleService.service.id}/slots?${publicWindow}`);
  202 |   expect(publicSlots.items.some(row=>row.id===slot.id)).toBe(true);
  203 | 
  204 |   await expect(page.getByRole('heading',{name:'Chi tiết khung giờ',exact:true})).toBeVisible();
  205 |   await page.getByRole('button',{name:'Sửa khung giờ và sức chứa',exact:true}).click();
  206 |   await fill(page,'Sức chứa \\(người\\)','12');await fill(page,'Lý do thay đổi','Tăng sức chứa đã chuẩn bị');
  207 |   response=changed(page,`/households/me/calendar/slots/${slot.id}`,'PUT');await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();slot=(await saved(response)).slot;expect(slot.personCapacity).toBe(12);
  208 |   await page.getByRole('button',{name:'Đóng bán',exact:true}).click();
  209 |   await fill(page,'Lý do','Tạm ngừng nhận lượt đặt mới');
  210 |   response=changed(page,`/households/me/calendar/slots/${slot.id}/close`);
  211 |   await page.getByRole('button',{name:'Xác nhận',exact:true}).click();
  212 |   slot=(await saved(response)).slot;expect(slot.salesStatus).toBe('CLOSED');expect(slot.archivedAt).toBeNull();
  213 |   await page.getByRole('button',{name:'Lưu trữ khung giờ',exact:true}).click();
  214 |   await fill(page,'Lý do','Đưa lịch đã đóng vào lịch sử');
  215 |   response=changed(page,`/households/me/calendar/slots/${slot.id}`,'DELETE');
  216 |   await page.getByRole('button',{name:'Xác nhận',exact:true}).click();
  217 |   slot=(await saved(response)).slot;expect(slot.salesStatus).toBe('CLOSED');expect(slot.archivedAt).toBeTruthy();
  218 |   await back(page,'Lịch phục vụ');await page.getByRole('button',{name:'Đồ dùng',exact:true}).click();await page.getByRole('button',{name:'Thêm đồ dùng',exact:true}).click();
  219 |   await fill(page,'Tên đồ dùng','Xe đạp lịch UI');await fill(page,'Hộ có bao nhiêu món\\?','3');
  220 |   response=changed(page,'/households/me/calendar/resources');await page.getByRole('button',{name:'Lưu đồ dùng',exact:true}).click();const resource=(await saved(response)).resource;expect(resource.totalQuantity).toBe(3);
  221 |   await page.getByRole('button',{name:'Tạm ngưng',exact:true}).click();await page.getByRole('button',{name:'Lên lịch tạm ngưng',exact:true}).click();
  222 |   await page.getByRole('button',{name:'Bạn cần tạm ngưng mục nào? Phòng lưu trú',exact:true}).click();
  223 |   await page.getByRole('menuitem',{name:'Đồ dùng',exact:true}).click();
  224 |   await page.getByRole('button',{name:/^Đồ dùng:/}).click();await page.getByRole('button',{name:/Xe đạp lịch UI/}).click();
  225 |   await fill(page,'Ngày bắt đầu',tomorrow);await fill(page,'Giờ bắt đầu','09:00');await fill(page,'Ngày kết thúc',tomorrow);await fill(page,'Giờ kết thúc','11:00');await fill(page,'Lý do tạm ngưng','Bảo trì lịch UI');
  226 |   response=changed(page,'/households/me/calendar/blocks');await page.getByRole('button',{name:'Lưu lịch tạm ngưng',exact:true}).click();const block=(await saved(response)).block;expect(block.resourceId).toBe(resource.id);
  227 |   await page.getByRole('button',{name:/Xe đạp lịch UI/}).click();
  228 |   await page.getByRole('button',{name:'Gỡ lịch tạm ngưng',exact:true}).click();await fill(page,'Lý do','Đã bảo trì xong');
  229 |   response=changed(page,`/households/me/calendar/blocks/${block.id}`,'DELETE');await page.getByRole('button',{name:'Xác nhận',exact:true}).click();expect((await saved(response)).block.releasedAt).toBeTruthy();
  230 |   const visitor=await browser.newPage({viewport:{width:430,height:1400}});
  231 |   visitor.on('pageerror',error=>errors.push(error.message));
  232 |   await visitor.goto(`${apiOrigin}/mobile/`);
  233 |   await visitor.locator('flt-semantics-placeholder').evaluate(node=>node.click());
  234 |   await visitor.getByRole('button',{name:'Khám phá ngay',exact:true}).click();
  235 |   await visitor.getByRole('button',{name:'Lưu trú',exact:true}).click();
  236 |   const roomSearch = visitor.getByRole('textbox').first();
  237 |   await roomSearch.focus();
  238 |   await frame(visitor);
  239 |   await roomSearch.fill('Phòng Flutter hướng vườn');
  240 |   await frame(visitor);
  241 |   await roomSearch.press('Enter');
  242 |   await visitor.getByRole('button',{name:/Xem chi tiết Phòng Flutter hướng vườn/}).click({position:{x:70,y:220}});
  243 |   await expect(visitor.getByRole('button',{name:'Đặt ngay',exact:true})).toBeVisible();
  244 |   response=changed(visitor,`/public/rooms/${r.room.id}/availability`,'GET');
  245 |   await visitor.getByRole('button',{name:'Đặt ngay',exact:true}).click();
  246 |   expect((await saved(response)).available).toBe(true);
  247 |   await expect(visitor.getByText('Phòng còn trống theo lịch đã chọn. Thêm vào giỏ chưa giữ chỗ.',{exact:true})).toBeVisible();
  248 |   await expect(visitor.getByRole('button',{name:'Thêm phòng',exact:true})).toBeEnabled();
  249 |   await visitor.screenshot({path:'../../.cache/ui-audit/flutter-room-live.png'});
  250 |   await visitor.close();
  251 |   expect(errors).toEqual([]);
  252 | });
  253 | 
```