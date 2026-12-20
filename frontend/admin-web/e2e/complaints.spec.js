import {test,expect} from '@playwright/test';
import {apiOrigin} from '../../../backend/test/support/ui-addresses.js';
import {randomUUID} from 'node:crypto';
const base=`${apiOrigin}/api/v1`;
async function call(request,path,{token,method='GET',body}={}){
  const response=await request.fetch(`${base}${path}`,{method,headers:token?{Authorization:`Bearer ${token}`}:{},...(body?{data:body}:{})});
  const payload=await response.json();expect(response.ok(),`${path}: ${payload.error?.code}`).toBeTruthy();return payload.data;
}
test('admin receives a customer report, marks it in review and then resolves it with a visible response',async({page,request})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const admin=await call(request,'/auth/login',{method:'POST',body:{email:'ui-admin@example.invalid',password:'Isolated UI test administrator password'}});
  const register=()=>call(request,'/auth/register',{method:'POST',body:{email:`customer-${randomUUID()}@example.invalid`,displayName:'Khách kiểm thử',password:'Isolated customer experience test password'}});
  const owner=await register(),customer=await register();
  const h=await call(request,'/households',{token:owner.accessToken,method:'POST',body:{title:'Hộ hỗ trợ khách UI',body:'Gia đình cung cấp hoạt động trải nghiệm và đón khách tại vườn.',details:{address:'Ấp Bình Hòa',locality:'Vĩnh Long',contactPhone:'0901234567'}}});
  await call(request,'/households/me/submissions',{token:owner.accessToken,method:'POST',body:{revisionId:h.profile.revisionId,version:h.profile.version}});
  await call(request,`/admin/household-applications/${h.profile.revisionId}/review`,{token:admin.accessToken,method:'POST',body:{version:1,decision:'APPROVED'}});
  const report=await call(request,'/complaints',{token:customer.accessToken,method:'POST',body:{householdId:h.household.id,subject:'Cần xác minh thông tin liên hệ',description:'Số liên hệ hiển thị chưa kết nối được; xin hỗ trợ kiểm tra.',idempotencyKey:randomUUID()}});
  await page.goto('/');await page.getByLabel('Email',{exact:false}).fill('ui-admin@example.invalid');await page.getByLabel('Mật khẩu',{exact:false}).first().fill('Isolated UI test administrator password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.getByRole('navigation',{name:'Điều hướng quản trị'}).getByRole('button',{name:'Phản ánh',exact:true}).click();
  const open=()=>page.getByRole('button',{name:`Xem phản ánh #${report.complaint.id}`,exact:true}).click();
  await open();let dialog=page.getByRole('dialog');await dialog.getByLabel('Nội dung gửi người phản ánh').fill('Đang xác minh đầu mối liên hệ với hộ.');await dialog.getByRole('button',{name:'Gửi kết quả'}).click();await expect(dialog).not.toBeVisible();
  expect((await call(request,`/complaints/${report.complaint.id}`,{token:customer.accessToken})).complaint.status).toBe('IN_REVIEW');
  await open();dialog=page.getByRole('dialog');await expect(dialog.getByLabel('Kết quả',{exact:true})).toHaveValue('RESOLVED');await dialog.getByLabel('Nội dung gửi người phản ánh').fill('Đã xác minh liên hệ và hướng dẫn khách.');await dialog.getByRole('button',{name:'Gửi kết quả'}).click();await expect(dialog).not.toBeVisible();
  const result=(await call(request,`/complaints/${report.complaint.id}`,{token:customer.accessToken})).complaint;expect(result.status).toBe('RESOLVED');expect(result.resolutionNote).toBe('Đã xác minh liên hệ và hướng dẫn khách.');expect(errors).toEqual([]);
});
