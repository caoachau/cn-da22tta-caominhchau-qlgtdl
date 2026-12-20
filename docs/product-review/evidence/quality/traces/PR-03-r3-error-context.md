# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: mobile.spec.js >> Flutter registers a customer, submits a household and room, then shows the approved room publicly
- Location: e2e\mobile.spec.js:35:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Tổng quan quản trị', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: 'Tổng quan quản trị', exact: true }) with timeout 5000ms
  - waiting for getByRole('heading', { name: 'Tổng quan quản trị', exact: true })

```

```yaml
- main:
  - link "nếp. Quản trị":
    - /url: /
    - text: nếp.
  - paragraph: Không gian quản trị
  - heading "Chăm chút nội dung. Kết nối cộng đồng." [level=1]
  - paragraph: Duyệt hộ dân và các trải nghiệm địa phương trên nền tảng du lịch cộng đồng.
  - heading "Đăng nhập quản trị" [level=2]
  - paragraph: Dùng tài khoản Admin đã được cấp.
  - alert:
    - strong: Có quá nhiều yêu cầu. Vui lòng thử lại sau.
    - text: "Mã hỗ trợ: ff29b46c-77ff-41bf-b555-1bbb8420eebe"
  - group:
    - text: Email
    - textbox "Email": ui-admin@example.invalid
    - text: Mật khẩu
    - textbox "Mật khẩu": [TEST_REDACTED]
    - checkbox "Hiện mật khẩu"
    - text: Hiện mật khẩu
    - button "Đăng nhập"
  - paragraph: Phiên làm việc được giữ trong bộ nhớ trình duyệt. Tải lại trang sẽ cần đăng nhập lại.
```

# Test source

```ts
  1   | import {test,expect} from '@playwright/test';
  2   | import {apiOrigin,adminOrigin} from '../../../backend/test/support/ui-addresses.js';
  3   | const base=`${apiOrigin}/api/v1`;
  4   | const imageBytes=Buffer.from('UklGRjoAAABXRUJQVlA4IC4AAADQAQCdASoEAAQAAUAmJaACdLoB+AADsAD+82mX/mwIGaH0wf+mkeNI8aR8poAA','base64');
  5   | async function api(request,path,{token,method='GET',body}={}){
  6   |   const response=await request.fetch(`${base}${path}`,{method,headers:token?{Authorization:`Bearer ${token}`}:{},...(body?{data:body}:{})});
  7   |   const payload=await response.json();expect(response.ok(),`${method} ${path}: ${payload.error?.code??response.status()}`).toBeTruthy();return payload.data;
  8   | }
  9   | async function frame(page){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
  10  | async function fill(page,name,value){
  11  |   const field=page.getByRole('textbox',{name:new RegExp(`^${name}( \\*)?$`)});
  12  |   await field.focus();await expect(field).toBeFocused();await frame(page);
  13  |   await field.fill(value);await frame(page);await expect(field).toHaveValue(value);
  14  | }
  15  | async function chooseArea(page){
  16  |   await page.getByRole('textbox',{name:'Tỉnh/thành và xã/phường',exact:true}).click();
  17  |   await expect(page.getByRole('heading',{name:'Chọn địa chỉ hành chính'})).toBeVisible();
  18  |   await page.getByRole('button',{name:/Tỉnh \/ Thành phố/}).click();
  19  |   const menu=page.getByRole('menu',{name:'Menu bật lên'});
  20  |   const menuBounds=await menu.boundingBox();
  21  |   await page.mouse.move(menuBounds.x+menuBounds.width/2,menuBounds.y+menuBounds.height/2);
  22  |   await page.mouse.wheel(0,1000);
  23  |   await menu.getByRole('menuitem',{name:'Tỉnh Vĩnh Long',exact:true}).click();
  24  |   await fill(page,'Tìm xã / phường / đặc khu','An Binh');
  25  |   await page.getByRole('button',{name:'Xã An Bình',exact:true}).click();
  26  | }
  27  | function changed(page,path,method='POST'){return page.waitForResponse(response=>new URL(response.url()).pathname===`/api/v1${path}`&&response.request().method()===method);}
  28  | async function saved(response){const r=await response;expect(r.ok()).toBeTruthy();return (await r.json()).data;}
  29  | async function back(page,nextHeading){
  30  |   await page.getByRole('button').filter({hasText:'Quay lại'}).or(page.getByRole('button',{name:/Quay lại/})).first().click();
  31  |   await expect(page.getByRole('heading',{name:nextHeading,exact:true})).toBeVisible();
  32  |   await frame(page);
  33  | }
  34  | 
  35  | test('Flutter registers a customer, submits a household and room, then shows the approved room publicly',async({page,request,browser},testInfo)=>{
  36  |   const errors=[];page.on('pageerror',error=>errors.push(error.message));
  37  |   await page.emulateMedia({reducedMotion:'reduce'});
  38  |   await page.setViewportSize({width:430,height:1400});
  39  |   await page.goto(`${apiOrigin}/mobile/`);
  40  |   await page.locator('flt-semantics-placeholder').evaluate(node=>node.click());
  41  |   await expect(page.getByRole('button',{name:'Cá nhân',exact:true})).toBeVisible({timeout:60000});
  42  |   await page.getByRole('button',{name:'Cá nhân',exact:true}).click();
  43  |   await page.getByRole('button',{name:'Tạo tài khoản khách thành viên',exact:true}).click();
  44  |   await fill(page,'Họ và tên','Gia đình Flutter kiểm thử');
  45  |   await fill(page,'Email',`flutter-${Date.now()}@example.invalid`);
  46  |   await fill(page,'Mật khẩu','[TEST_REDACTED]');
  47  |   let response=changed(page,'/auth/register');
  48  |   await page.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
  49  |   const account=await saved(response);expect(account.user.role).toBe('CUSTOMER');
  50  |   await expect(page.getByRole('heading',{name:'Tạo tài khoản',exact:true})).not.toBeVisible();
  51  |   await page.getByRole('button',{name:'Chỉnh sửa hồ sơ',exact:true}).click();
  52  |   await expect(page.getByRole('heading',{name:'Chỉnh sửa hồ sơ',exact:true})).toBeVisible();
  53  |   await fill(page,'Họ và tên','Khách đã cập nhật hồ sơ');
  54  |   response=changed(page,'/auth/me','PATCH');
  55  |   await page.getByRole('button',{name:'Lưu thông tin',exact:true}).click();
  56  |   expect((await saved(response)).user.displayName).toBe('Khách đã cập nhật hồ sơ');
  57  |   expect((await api(request,'/auth/me',{token:account.accessToken})).user.displayName).toBe('Khách đã cập nhật hồ sơ');
  58  |   await expect(page.getByRole('button',{name:'Chuyến đi',exact:true})).toBeVisible();
  59  |   await page.getByRole('button',{name:'Đăng ký trở thành hộ dân',exact:true}).click();
  60  |   await expect(page.getByRole('heading',{name:'Đăng ký trở thành hộ dân',exact:true})).toBeVisible();
  61  |   await page.getByRole('button',{name:'Mở hồ sơ hộ dân',exact:true}).click();
  62  |   await fill(page,'Tên giới thiệu','Hộ Flutter kiểm thử');await fill(page,'Mô tả','Gia đình đón khách tham gia các hoạt động trong vườn và lưu trú.');
  63  |   await fill(page,'Địa chỉ cụ thể','Ấp Bình Hòa');await chooseArea(page);await fill(page,'Số liên hệ','0901234567');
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
> 79  |   await expect(reviewer.getByRole('heading',{name:'Tổng quan quản trị',exact:true})).toBeVisible();
      |                                                                                      ^ Error: expect(locator).toBeVisible() failed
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
  164 |   await api(request,'/admin/categories',{token:admin.accessToken,method:'POST',body:{kind:'SERVICE',code:`CAL_UI_${Date.now()}`,name:'Lịch phục vụ UI',isActive:true,reason:'Kiểm thử lịch'}});
  165 |   await page.getByRole('button',{name:/^Dịch vụ Ăn uống/}).click();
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
```