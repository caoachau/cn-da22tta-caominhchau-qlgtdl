const {randomBytes}=require('node:crypto');
const {call,account,photos,date,password,households}=require('./seed-tra-vinh-demo.cjs');
const key=()=>randomBytes(16).toString('hex');
async function main(){
  const admin=process.env.NEP_DEMO_ADMIN_TOKEN??(await call('/auth/login',null,{email:'ui-admin@example.invalid',password:'Isolated UI test administrator password'})).accessToken;
  for(const [index,h] of households.entries()){
    const guest=await account('nhom'+(index+1)+'.travinh@example.invalid','Nhóm gia đình '+(index+1)+' (demo)');
    const host=await account(h.key+'.travinh@example.invalid',h.owner+' (demo)'),token=host.accessToken;
    const data=await call('/households/me',token),id=data.household.id;
    const existing=(await call('/households/me/bookings?pageSize=100',token)).items;
    for(const pending of existing.filter(b=>b.displayStatus==='CANCEL_REQUESTED')){
      let result=await call('/households/me/bookings/'+pending.id,token);
      result=await call('/households/me/bookings/'+pending.id+'/cancellation-requests/'+result.booking.pendingCancellation.id+'/confirm',token,{expectedToken:result.booking.token,idempotencyKey:key(),reason:'Đã thống nhất hủy và hoàn lại tiền cọc trong tình huống demo.'});
      if(result.booking.summary.receivedVnd===0)continue;
      const route='/households/me/bookings/'+pending.id+'/financial-entries';
      result=await call(route,token,{expectedToken:result.booking.token,idempotencyKey:key(),type:'REFUND_AGREEMENT',amountVnd:100000,occurredAt:new Date().toISOString(),note:'Thỏa thuận hoàn toàn bộ cọc demo.'});
      const agreement=result.entry.id;
      await call(route,token,{expectedToken:result.booking.token,idempotencyKey:key(),type:'REFUND',amountVnd:100000,paymentMethod:'BANK_TRANSFER',agreementId:agreement,occurredAt:new Date().toISOString(),note:'Ghi nhận hoàn cọc mô phỏng, không chuyển tiền thật.'});
    }
    // A distinct pending cancellation remains visible alongside settled refunds.
    const publicService=(await call('/public/services?householdId='+id)).items[0];
    const slots=(await call('/households/me/calendar/slots?'+new URLSearchParams({from:date(2)+'T00:00:00+07:00',to:date(9)+'T00:00:00+07:00'}),token)).items.filter(s=>s.serviceId===publicService.id);
    if(!slots.length)throw new Error('Missing demo slots');
    const selection={householdId:id,items:[{kind:'SERVICE',slotId:slots.at(-1).id,offerId:publicService.offers[0].id,participants:2,...(publicService.offers[0].mealMode==='MENU'?{addons:[{key:'com',quantity:2}]}:{})}]};
    const quote=await call('/bookings/quote',guest.accessToken,selection);
    let b=(await call('/bookings',guest.accessToken,{...selection,expectedQuoteToken:quote.quote.token,idempotencyKey:key(),contact:{name:'Minh Anh (demo)',phone:'0900000011'}})).booking;
    await call('/bookings/'+b.id+'/cancellation-requests',guest.accessToken,{expectedToken:b.token,idempotencyKey:key(),reason:'Xin đổi kế hoạch, đang chờ hộ xác nhận hủy.'});
    await call('/complaints',guest.accessToken,{householdId:id,bookingId:b.id,subject:'Cần hướng dẫn điểm hẹn rõ hơn',description:'Tình huống demo để Admin tiếp nhận phản ánh. Khách muốn được mô tả lối vào và vị trí đón nhóm.',idempotencyKey:key()});
    const route='/households/me/articles';
    if(!(await call(route,token)).items.length){
      const article=(await call(route,token,{kind:'CULTURE',title:'Nếp sinh hoạt của '+h.owner+' tại Trà Vinh',body:h.story+' Khách được hướng dẫn chuẩn bị trước chuyến đi, dùng bữa cùng gia đình và tìm hiểu văn hóa địa phương. Đây là câu chuyện mô phỏng dành cho kiểm thử.'})).article;
      await call(route+'/'+article.id+'/submit',token,{expectedToken:article.token});
      await call('/admin/article-submissions/'+article.revisionId+'/review',admin,{decision:'APPROVED'});
    }
    const media=await call('/households/me/images',token);
    if(!media.avatar)console.log('Avatar field absent',id);
    console.log('Verified household',id,'photos',media.images.length,'bookings',(await call('/households/me/bookings',token)).total);
  }
  for(const [code,title,rejected] of [
    ['cho-duyet','Vườn dừa Út Hiền – Chờ duyệt',false],
    ['can-bo-sung','Bếp quê Hai Lúa – Cần bổ sung',true],
  ]){
    const session=await account(code+'.travinh@example.invalid',title+' (demo)');
    let data;
    try{data=await call('/households/me',session.accessToken);}catch{}
    if(data)continue;
    data=await call('/households',session.accessToken,{title:title+' (demo)',body:'Hộ mô phỏng tại khu vực Trà Vinh, dự định phục vụ bữa cơm gia đình, thăm vườn dừa và giới thiệu sản phẩm địa phương. Hồ sơ dùng thử luồng xét duyệt, chưa công khai cho khách.',details:{locality:'Khu vực Trà Vinh',address:'Địa chỉ mô phỏng, cần bổ sung hướng dẫn điểm đón',contactPhone:'0900000099',businessPlan:'Thăm vườn, ăn trưa và sản phẩm theo mùa.'}});
    await photos('/households/me',session.accessToken,['eco','food']);
    const ref={revisionId:data.profile.revisionId,version:data.profile.version};
    await call('/households/me/submissions',session.accessToken,ref);
    if(rejected)await call('/admin/household-applications/'+ref.revisionId+'/review',admin,{version:ref.version,decision:'REJECTED',reason:'Bổ sung ảnh thực tế khu đón khách và chỉ dẫn đường đến trước khi gửi lại hồ sơ.'});
    console.log('Application',code);
  }
  console.log('Demo password',password);
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
