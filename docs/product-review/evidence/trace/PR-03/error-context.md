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

Locator: getByRole('button', { name: 'Chuyến đi', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('button', { name: 'Chuyến đi', exact: true }) with timeout 5000ms
  - waiting for getByRole('button', { name: 'Chuyến đi', exact: true })

```

```yaml
- button "Quay lại"
- heading "Chỉnh sửa hồ sơ" [level=2]
- group:
  - textbox "Họ và tên *"
  - textbox "Số điện thoại"
  - textbox "Email đăng nhập"
- button "Lưu thông tin"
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
  35  | test('Flutter registers a customer, submits a household and room, then shows the approved room publicly',async({page,request,browser})=>{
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
  46  |   await fill(page,'Mật khẩu','An isolated Flutter UI acceptance password');
  47  |   let response=changed(page,'/auth/register');
  48  |   await page.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
  49  |   const account=await saved(response);expect(account.user.role).toBe('CUSTOMER');
  50  |   await expect(page.getByRole('heading',{name:'Tạo tài khoản',exact:true})).not.toBeVisible();
  51  |   await page.getByRole('button',{name:'Chỉnh sửa hồ sơ',exact:true}).click();
> 52  |   await expect(page.getByRole('button',{name:'Chuyến đi',exact:true})).toBeVisible();
      |                                                                        ^ Error: expect(locator).toBeVisible() failed
  53  |   await fill(page,'Họ và tên','Khách đã cập nhật hồ sơ');
  54  |   response=changed(page,'/auth/me','PATCH');
  55  |   await page.getByRole('button',{name:'Lưu thông tin',exact:true}).click();
  56  |   expect((await saved(response)).user.displayName).toBe('Khách đã cập nhật hồ sơ');
  57  |   await page.getByRole('button',{name:'Đăng ký trở thành hộ dân',exact:true}).click();
  58  |   await expect(page.getByRole('button',{name:'Giỏ',exact:true})).toBeVisible();
  59  |   await page.getByRole('button',{name:'Mở hồ sơ hộ dân',exact:true}).click();
  60  |   await fill(page,'Tên giới thiệu','Hộ Flutter kiểm thử');await fill(page,'Mô tả','Gia đình đón khách tham gia các hoạt động trong vườn và lưu trú.');
  61  |   await fill(page,'Địa chỉ cụ thể','Ấp Bình Hòa');await chooseArea(page);await fill(page,'Số liên hệ','0901234567');
  62  |   await fill(page,'Dịch vụ hoặc sản phẩm dự định cung cấp','Trải nghiệm làm vườn, bán mật ong và phòng nghỉ.');
  63  |   await fill(page,'Tên điểm phục vụ đầu tiên','Nhà vườn Flutter');
  64  |   const avatarPick=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Chọn ảnh',exact:true}).click();
  65  |   await (await avatarPick).setFiles({name:'avatar-ho.webp',mimeType:'image/webp',buffer:imageBytes});
  66  |   response=changed(page,'/households');await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();
  67  |   let h=await saved(response);expect(h.household.approvalStatus).toBe('DRAFT');
  68  |   expect(h.profile.details.locality).toBe('Xã An Bình, Tỉnh Vĩnh Long');
  69  |   expect(h.profile.details.businessPlan).toContain('mật ong');
  70  |   await expect(page.getByRole('heading',{name:'Xác nhận gửi xét duyệt'})).toBeVisible();
  71  |   const reviewer=await browser.newPage();
  72  |   await reviewer.goto(adminOrigin);
  73  |   await reviewer.getByLabel('Email').fill('ui-admin@example.invalid');
  74  |   await reviewer.getByLabel('Mật khẩu',{exact:false}).first().fill('Isolated UI test administrator password');
  75  |   await reviewer.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  76  |   await expect(reviewer.getByRole('heading',{name:'Tổng quan quản trị',exact:true})).toBeVisible();
  77  |   await reviewer.getByRole('navigation',{name:'Điều hướng quản trị'}).getByRole('button',{name:'Hộ dân',exact:true}).click();
  78  |   await expect(reviewer.getByRole('heading',{name:'Hộ dân',exact:true})).toBeVisible();
  79  |   const application=reviewer.getByRole('row').filter({hasText:'Hộ Flutter kiểm thử'});
  80  |   await expect(application).toHaveCount(0);
  81  |   response=changed(page,'/households/me/submissions');await page.getByRole('button',{name:'Gửi Admin duyệt',exact:true}).click();h=await saved(response);
  82  |   await expect(application).toBeVisible({timeout:6000});
  83  |   await expect(reviewer.getByRole('button',{name:/Thông báo xét duyệt, .* đang chờ/})).toBeVisible({timeout:6000});
  84  |   await application.getByRole('button',{name:/Xem hồ sơ/}).click();
  85  |   await expect(reviewer.getByRole('img',{name:'Ảnh đại diện',exact:true})).toBeVisible();
  86  |   await expect(reviewer.getByRole('dialog')).toContainText('Nhà vườn Flutter');
  87  |   await reviewer.getByRole('button',{name:'Duyệt phiên bản này',exact:true}).click();
  88  |   await expect(application).toHaveCount(0,{timeout:6000});
  89  |   await reviewer.close();
  90  |   const admin=await api(request,'/auth/login',{method:'POST',body:{email:'ui-admin@example.invalid',password:'Isolated UI test administrator password'}});
  91  |   await expect(page.getByRole('button',{name:'Tổng quan',exact:true})).toBeVisible({timeout:6000});
  92  |   expect((await api(request,'/auth/me',{token:account.accessToken})).user.role).toBe('HOUSEHOLD');
  93  |   const publicPlace=await api(request,`/public/places?householdId=${h.household.id}`);
  94  |   expect(publicPlace.items.map(place=>place.title)).toEqual(['Nhà vườn Flutter']);
  95  |   const publishedHousehold=await api(request,`/public/households/${h.household.id}`);
  96  |   expect(publishedHousehold.household.avatarUrl).toMatch(/^\/media\//);
  97  |   await page.getByRole('button',{name:'Dịch vụ',exact:true}).click();
  98  |   await page.getByRole('button',{name:/^Phòng lưu trú /}).click();await page.getByRole('button',{name:'Thêm phòng lưu trú',exact:true}).click();
  99  |   await fill(page,'Tên giới thiệu','Phòng Flutter hướng vườn');await fill(page,'Mô tả','Phòng nghỉ rộng rãi, thoáng mát, cung cấp theo từng đêm.');
  100 |   await expect(page.getByRole('button',{name:/^Điểm lưu trú: Nhà vườn Flutter/})).toBeVisible();
  101 |   await fill(page,'Số khách tối đa mỗi phòng','4');await fill(page,'Giá một phòng / một đêm \\(VND\\)','420000');
  102 |   const picking=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Chọn ảnh từ thiết bị',exact:true}).click();
  103 |   await (await picking).setFiles(['phong-1.webp','phong-2.webp'].map(name=>({name,mimeType:'image/webp',buffer:imageBytes})));
  104 |   await expect(page.getByRole('img',{name:/^2\. phong-2\.webp/})).toBeVisible();
  105 |   await page.getByRole('button',{name:'Đổi vị trí ảnh',exact:true}).last().click();
  106 |   await page.getByRole('menuitem',{name:'Ảnh số 1',exact:true}).click();
  107 |   await expect(page.getByRole('img',{name:/^1\. phong-2\.webp/})).toBeVisible();
  108 |   const coverSwitch=page.getByRole('switch',{name:'Chọn ảnh số 2 làm ảnh bìa',exact:true});
  109 |   await coverSwitch.click();
  110 |   await expect(coverSwitch).toBeChecked();
  111 |   response=changed(page,'/households/me/rooms');
  112 |   const roomBatch=page.waitForResponse(result=>/\/households\/me\/rooms\/\d+\/images\/batch$/.test(new URL(result.url()).pathname)&&result.request().method()==='POST');
  113 |   await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();let r=await saved(response);
  114 |   const batchResult=await saved(roomBatch);expect(batchResult.images).toHaveLength(2);expect(batchResult.images[1].isCover).toBe(true);
  115 |   expect(r.room.nightlyPriceVnd).toBe(420000);
  116 |   await page.getByRole('button',{name:'Xem hoặc bổ sung ảnh',exact:true}).click();
  117 |   const imagePath=`/households/me/rooms/${r.room.id}/images`;
  118 |   const uploaded=await api(request,imagePath,{token:account.accessToken});
  119 |   expect(uploaded.images).toHaveLength(2);
  120 |   expect(uploaded.images[1].isCover).toBe(true);
  121 |   response=changed(page,`${imagePath}/order`,'PUT');await page.getByRole('button',{name:'Đưa ảnh ra sau',exact:true}).first().click();await saved(response);
  122 |   const secondPhoto=page.getByRole('img',{name:'Ảnh 2',exact:true});
  123 |   const secondPhotoBounds=await secondPhoto.boundingBox();
  124 |   expect(secondPhotoBounds).not.toBeNull();
  125 |   response=changed(page,`${imagePath}/order`,'PUT');
  126 |   // Flutter merges this control's accessibility bounds with the card. Tap the visible switch below its image.
  127 |   await page.mouse.click(secondPhotoBounds.x+122,secondPhotoBounds.y+secondPhotoBounds.height+32);
  128 |   const covered=await saved(response);expect(covered.images[1].isCover).toBe(true);
  129 |   await page.getByRole('button',{name:'Gỡ ảnh',exact:true}).last().click();
  130 |   response=changed(page,`${imagePath}/${covered.images[1].id}`,'DELETE');await page.getByRole('button',{name:'Gỡ ảnh',exact:true}).last().click();expect((await saved(response)).images).toHaveLength(1);
  131 |   await back(page,'Xác nhận gửi xét duyệt');
  132 |   response=changed(page,`/households/me/rooms/${r.room.id}/submissions`);await page.getByRole('button',{name:'Gửi Admin duyệt',exact:true}).click();r=await saved(response);
  133 |   await api(request,`/admin/room-submissions/${r.profile.revisionId}/review`,{token:admin.accessToken,method:'POST',body:{version:r.profile.version,decision:'APPROVED'}});
  134 |   const published=await api(request,`/public/rooms/${r.room.id}`);expect(published.room.title).toBe('Phòng Flutter hướng vườn');
  135 |   expect((await api(request,`/public/rooms/${r.room.id}/images`)).images).toHaveLength(1);
  136 |   await expect(page.getByRole('checkbox',{name:'Đã duyệt',exact:true})).toBeVisible();
  137 |   await expect(page.getByRole('button',{name:'Sửa nội dung',exact:true})).toBeEnabled();
  138 |   await page.getByRole('button',{name:'Lưu trữ',exact:true}).click();await fill(page,'Lý do','Ngừng nhận đặt để bảo trì');
  139 |   response=changed(page,`/households/me/rooms/${r.room.id}`,'DELETE');await page.getByRole('button',{name:'Xác nhận',exact:true}).click();expect((await saved(response)).archivedAt).toBeTruthy();
  140 |   expect((await request.get(`${base}/public/rooms/${r.room.id}`)).status()).toBe(404);
  141 |   await page.getByRole('button',{name:'Khôi phục hồ sơ',exact:true}).click();await fill(page,'Lý do','Đã bảo trì xong');
  142 |   response=changed(page,`/households/me/rooms/${r.room.id}/restore`);await page.getByRole('button',{name:'Xác nhận',exact:true}).click();expect((await saved(response)).archivedAt).toBeNull();
  143 |   await back(page,'Phòng lưu trú');await back(page,'Dịch vụ');
  144 |   const tomorrow=new Date(Date.now()+7*3600000+86400000).toISOString().slice(0,10);
  145 |   await api(request,'/admin/categories',{token:admin.accessToken,method:'POST',body:{kind:'SERVICE',code:`CAL_UI_${Date.now()}`,name:'Lịch phục vụ UI',isActive:true,reason:'Kiểm thử lịch'}});
  146 |   await page.getByRole('button',{name:/^Dịch vụ \/ trải nghiệm /}).click();
  147 |   await page.getByRole('button',{name:'Thêm dịch vụ / trải nghiệm',exact:true}).click();
  148 |   await fill(page,'Tên giới thiệu','Dịch vụ lịch Flutter');
  149 |   await fill(page,'Mô tả','Trải nghiệm trong vườn theo khung giờ phục vụ của gia đình.');
  150 |   await page.getByRole('button',{name:/^Danh mục dịch vụ:/}).click();
  151 |   await page.getByRole('button',{name:/Lịch phục vụ UI/}).click();
  152 |   await expect(page.getByRole('button',{name:/^Điểm tổ chức: Nhà vườn Flutter/})).toBeVisible();
```