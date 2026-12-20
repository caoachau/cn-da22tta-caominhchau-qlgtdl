// Additive demo fixture for the isolated UI acceptance server.
const {readFile,writeFile,mkdir}=require('node:fs/promises');
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const randomUUID=()=>randomBytes(16).toString('hex');
const base=process.env.NEP_DEMO_API_BASE??'http://127.0.0.1:5009/api/v1';
if(!['http://127.0.0.1:5009/api/v1','http://127.0.0.1:5000/api/v1'].includes(base))throw Error('Unsupported demo API target');
if(base.includes(':5000/')&&!process.env.NEP_DEMO_ADMIN_TOKEN)throw Error('Primary demo requires an authorized administrator session');
const photoDirectory=process.env.NEP_DEMO_PHOTO_DIRECTORY;
const photoManifest=photoDirectory?require(path.resolve(photoDirectory,'manifest.json')):null;
const photoAliases={bedroom:'room',private_room:'room',host:'eco'};
function photoFile(name){
  if(photoManifest){
    const source=photoManifest[photoAliases[name]??name];
    if(!source)throw Error('Missing real photograph '+name);
    return path.resolve(source.file);
  }
  return path.resolve(__dirname,'../../frontend/mobile-app/tourism_ui/assets/images/'+name+'.jpg');
}
const password='NepDemo2026!TraVinh';
const report=[];
const date=n=>new Date(Date.now()+7*3600000+n*86400000).toISOString().slice(0,10);
async function call(route,token,body,method=body?'POST':'GET'){
  const r=await fetch(base+route,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const data=await r.json();
  if(!r.ok)throw new Error(method+' '+route+' '+r.status+' '+data.error?.code+' '+JSON.stringify(data.error?.details??[]));
  return data.data;
}
async function account(email,displayName){
  if(process.env.NEP_DEMO_SESSIONS){
    const known=JSON.parse(process.env.NEP_DEMO_SESSIONS)[email];
    if(!known)throw Error('Missing prepared demo account '+email);
    return known;
  }
  try{return await call('/auth/login',null,{email,password});}
  catch{return call('/auth/register',null,{email,password,displayName});}
}
async function photos(route,token,names,avatar=false){
  let state=await call(route+'/images',token);
  if(state.images.length)return;
  for(const name of names){
    const buffer=await readFile(photoFile(name));
    const query=new URLSearchParams({revisionId:state.revisionId,version:String(state.version),expectedToken:state.mediaToken});
    const response=await fetch(base+route+'/images?'+query,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'image/jpeg'},body:buffer});
    const result=await response.json();
    if(!response.ok)throw new Error('image '+route+' '+response.status+' '+JSON.stringify(result.error));
    state=result.data;
  }
  if(avatar){
    const buffer=await readFile(photoFile('host'));
    state=await call(route+'/images',token);
    const query=new URLSearchParams({revisionId:state.revisionId,version:String(state.version),expectedToken:state.mediaToken,sizes:String(buffer.length),avatar:'true',batchKey:randomUUID()});
    const response=await fetch(base+route+'/images/batch?'+query,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream'},body:buffer});
    if(!response.ok)throw new Error('avatar '+response.status+' '+await response.text());
  }
}
const households=[
  {key:'con-chim',owner:'Cô Sáu',title:'Nhà vườn Cô Sáu – Cồn Chim',area:'Khu vực Cồn Chim, Trà Vinh',address:'Điểm đón mô phỏng tại khu vực Cồn Chim',story:'Gia đình giới thiệu cuộc sống ở cù lao, cùng khách đi dạo vườn, chuẩn bị bữa cơm theo mùa và tìm hiểu cách giữ gìn môi trường sông nước.',activity:'Dạo vườn và tìm hiểu đời sống Cồn Chim',product:'Mứt dừa nhà làm',price:120000},
  {key:'long-tri',owner:'Chú Ba',title:'Homestay Chú Ba – Long Trị',area:'Khu vực Long Trị, Trà Vinh',address:'Điểm đón mô phỏng tại khu vực cù lao Long Trị',story:'Không gian lưu trú dành cho gia đình và nhóm bạn muốn nghỉ giữa vườn cây. Chủ hộ hướng dẫn chăm sóc cây, hái trái theo mùa và chuẩn bị trà chiều tại nhà.',activity:'Một buổi chăm vườn cùng Chú Ba',product:'Trà thảo mộc vườn nhà',price:160000},
  {key:'van-hoa-khmer',owner:'Cô Sô Phi',title:'Bếp nhà Sô Phi – Văn hóa Khmer',area:'Khu vực trung tâm Trà Vinh',address:'Điểm hẹn mô phỏng tại khu vực trung tâm Trà Vinh',story:'Gia đình chia sẻ câu chuyện bữa cơm, phong tục sinh hoạt và nghề thủ công trong cộng đồng Khmer. Khách được tìm hiểu nguyên liệu địa phương, cùng chuẩn bị món ăn và dùng bữa tại nhà.',activity:'Tìm hiểu văn hóa và làm đồ thủ công cùng hộ',product:'Giỏ thủ công địa phương',price:190000},
  {key:'bien-ba-dong',owner:'Anh Tư',title:'Nhà nghỉ Anh Tư – Miền biển Ba Động',area:'Khu vực Ba Động, Trà Vinh',address:'Điểm đón mô phỏng tại khu vực biển Ba Động',story:'Hộ đón khách nghỉ ngắn ngày và trải nghiệm sinh hoạt miền biển. Chương trình có đi bộ tìm hiểu cảnh quan, trò chuyện về nghề biển và thưởng thức bữa cơm từ nguyên liệu theo mùa.',activity:'Khám phá sinh hoạt miền biển Ba Động',product:'Muối gia vị bếp nhà',price:140000},
];
async function main(){
  const admin=process.env.NEP_DEMO_ADMIN_TOKEN??(await call('/auth/login',null,{email:'ui-admin@example.invalid',password:'Isolated UI test administrator password'})).accessToken;
  const guests=[];
  for(const [i,name] of ['Minh Anh','Hoàng Nam','Thu Hà'].entries()){
    const email='khach'+(i+1)+'.travinh@example.invalid';
    guests.push({...await account(email,name+' (demo)'),email});
  }
  const categories=(await call('/admin/categories?kind=SERVICE&pageSize=100',admin)).items;
  let category=categories.find(c=>c.code==='DEMO_TRA_VINH');
  if(!category)category=(await call('/admin/categories',admin,{kind:'SERVICE',code:'DEMO_TRA_VINH',name:'Trải nghiệm địa phương Trà Vinh',isActive:true,reason:'Danh mục dữ liệu mô phỏng'})).category;
  for(const [index,h] of households.entries()){
    if(process.env.NEP_DEMO_HOUSEHOLD_KEY&&process.env.NEP_DEMO_HOUSEHOLD_KEY!==h.key)continue;
    const email=h.key+'.travinh@example.invalid';
    const session=await account(email,h.owner+' (demo)'),token=session.accessToken;
    let existing;
    try{existing=await call('/households/me',token);}catch{}
    const credits=photoManifest?' Nguồn ảnh chụp thật (thu nhỏ và chuyển định dạng để hiển thị): '+Object.values(photoManifest).map(p=>p.title+' — '+p.author+' — '+p.license+' — '+p.url+' — '+p.licenseUrl).join('\n'):'';
    const text=h.story+' Đón khách theo lịch đã xác nhận, ưu tiên nhóm nhỏ để gia đình chăm sóc chu đáo. Đây là hộ mô phỏng phục vụ kiểm thử Nếp; ảnh chụp cảnh quan và sinh hoạt dùng minh họa, chưa phải ảnh xác nhận của hộ. Địa chỉ và số liên hệ không dùng để giao dịch thật.'+credits;
    let profile=existing??await call('/households',token,{title:h.title+' (demo)',body:text,details:{address:h.address,locality:h.area,contactPhone:'090000000'+index,initialPlaceName:h.title+' (demo)',businessPlan:'Lưu trú, bữa cơm gia đình, trải nghiệm địa phương và sản phẩm thủ công.',introductionSections:[{heading:'Giờ đón khách',text:'Nhận phòng từ 14 giờ, trả phòng trước 12 giờ. Trải nghiệm buổi sáng từ 9 giờ đến 11 giờ, ăn trưa từ 12 giờ đến 13 giờ 30.'},{heading:'Lưu ý cho nhóm khách',text:'Báo trước số trẻ em, người cần hỗ trợ di chuyển và thực phẩm cần tránh. Mang nón, nước uống cá nhân và trang phục phù hợp thời tiết.'},{heading:'Thông tin demo',text:'Hồ sơ và giao dịch mô phỏng. Ảnh minh họa có sẵn trong dự án.'}]}});
    await photos('/households/me',token,photoManifest&&h.key==='bien-ba-dong'?['sea','detail','food']:['eco','food','craft'],true);
    if(profile.household.approvalStatus!=='APPROVED'){
      await call('/households/me/submissions',token,{revisionId:profile.profile.revisionId,version:profile.profile.version});
      await call('/admin/household-applications/'+profile.profile.revisionId+'/review',admin,{version:profile.profile.version,decision:'APPROVED'});
    }
    const place=(await call('/households/me/places',token)).items[0];
    const placeId=place.place?.id??place.id;
    const id=profile.household.id;
    const approve=async(kind,root,draft,images)=>{
      const route='/households/me/'+kind+'/'+draft[root].id;
      draft=await call(route,token);
      if(draft.profile.status==='APPROVED')return draft;
      await photos(route,token,images);
      draft=await call(route,token);
      const ref={revisionId:draft.profile.revisionId,version:draft.profile.version};
      if(root==='room')ref.pricingToken=draft.room.pricingToken;
      if(root==='service')ref.offersToken=draft.offersToken;
      await call(route+'/submissions',token,ref);
      await call('/admin/'+root+'-submissions/'+ref.revisionId+'/review',admin,{version:ref.version,decision:'APPROVED'});
      return call(route,token);
    };
    const rooms=[];
    for(let n=0;n<2;n++){
      const title=(n?'Phòng gia đình':'Phòng đôi')+' – '+h.owner+' (demo)';
      const previous=(await call('/households/me/rooms?pageSize=100',token)).items.find(row=>(row.profile?.title??row.title)===title);
      if(previous){
        const room=await approve('rooms','room',await call('/households/me/rooms/'+(previous.room?.id??previous.id),token),['room']);
        rooms.push(room.room.id);
        continue;
      }
      let room=await call('/households/me/rooms',token,{title:(n?'Phòng gia đình':'Phòng đôi')+' – '+h.owner+' (demo)',body:'Phòng riêng sạch sẽ, có cửa sổ và không gian nghỉ yên tĩnh. '+(n?'Một giường đôi và hai giường đơn, phù hợp gia đình có trẻ nhỏ.':'Một giường đôi dành cho hai khách.')+' Bao gồm nước uống và khăn tắm. Không hút thuốc trong phòng. Khách thông báo trước giờ đến và nhu cầu hỗ trợ. Ảnh chụp phòng lưu trú tại Việt Nam dùng tham khảo cho dữ liệu demo, chưa phải ảnh phòng của hộ.'+credits,placeId,maxGuests:n?4:2,nightlyPriceVnd:(n?650000:380000)+index*40000});
      room=await approve('rooms','room',room,['room']);
      rooms.push(room.room.id);
    }
    const services=[];
    for(let n=0;n<3;n++){
      const title=n===0?h.activity:n===1?'Bữa cơm nhà '+h.owner:'Đặt món theo thực đơn – '+h.owner;
      const previous=(await call('/households/me/services?pageSize=100',token)).items.find(row=>(row.profile?.title??row.title)===title);
      const offer={name:n===0?'Tham gia theo người':n===1?'Bữa cơm do hộ chuẩn bị':'Khách chọn món theo thực đơn',pricingType:'PER_PERSON',participationMode:'SHARED',unitPriceVnd:n===0?h.price:n===1?170000:0,minParticipants:1,maxParticipants:12,terms:{scopeDescription:'Phục vụ theo lịch và số khách xác nhận. Báo trước ít nhất một ngày nếu có thay đổi.',includedItems:['Hướng dẫn của gia đình','Nước uống'],excludedItems:['Di chuyển đến điểm hẹn','Chi phí cá nhân']}};
      if(n)offer.mealMode=n===1?'HOST_CHOICE':'MENU';
      if(n===2)offer.addons=[['com','Cơm và rau theo mùa',45000],['ca','Cá kho phần gia đình',150000],['canh','Canh rau vườn',65000]].map(([key,name,price])=>({key,name,unitPriceVnd:price,maxQuantity:20,isActive:true,resourceFree:true}));
      let service=previous?await call('/households/me/services/'+(previous.service?.id??previous.id),token):await call('/households/me/services',token,{title,body:(n===0?h.story:'Gia đình chuẩn bị bữa ăn từ nguyên liệu địa phương, dùng tại khu vực sinh hoạt chung. Khách chọn số người và ghi rõ dị ứng, món kiêng, mức cay và nhu cầu ăn chay. Thực đơn theo mùa được thống nhất trước khi phục vụ.')+' Thời lượng '+(n?90:120)+' phút. Giá chưa bao gồm đưa đón. Trời mưa hoặc điều kiện phục vụ thay đổi, hộ liên hệ khách để thống nhất phương án. Nội dung và ảnh minh họa dành cho demo.'+credits,categoryId:category.id,defaultPlaceId:placeId,defaultDurationMinutes:n?90:120,details:{participationConditions:['Trẻ em đi cùng người lớn','Thông báo nhu cầu hỗ trợ trước khi đến'],preparationNotes:['Mang theo nón và nước cá nhân','Đến điểm hẹn trước 15 phút']},initialOffer:offer});
      service=await approve('services','service',service,n?['food','detail']:['eco','craft']);
      const slots=[];
      const previousSlots=(await call('/households/me/calendar/slots?'+new URLSearchParams({from:date(2)+'T00:00:00+07:00',to:date(9)+'T00:00:00+07:00',pageSize:100}),token)).items;
      for(let d=2;d<=8;d++){
        const previousSlot=previousSlots.find(slot=>slot.serviceId===service.service.id&&Date.parse(slot.startsAt)===Date.parse(date(d)+(n?'T12:00:00+07:00':'T09:00:00+07:00')));
        if(previousSlot){slots.push(previousSlot.id);continue;}
        const slot=await call('/households/me/calendar/slots',token,{serviceId:service.service.id,startsAt:date(d)+(n?'T12:00:00+07:00':'T09:00:00+07:00'),endsAt:date(d)+(n?'T13:30:00+07:00':'T11:00:00+07:00'),personCapacity:12,readinessStatus:'CONFIRMED',salesStatus:'OPEN',offers:[{offerId:service.offers[0].id}]});
        slots.push(slot.slot.id);
      }
      services.push({id:service.service.id,offer:service.offers[0].id,slots});
      console.log('Service and slots ready',h.key,n+1);
    }
    for(let n=0;n<2;n++){
      const title=(n?'Bánh tét phần gia đình – ':'Bánh tét dùng thử – ')+h.owner+' (demo)';
      const previous=(await call('/households/me/products?pageSize=100',token)).items.find(row=>(row.profile?.title??row.title)===title);
      if(previous){await approve('products','product',await call('/households/me/products/'+(previous.product?.id??previous.id),token),['food']);continue;}
      const prod=await call('/households/me/products',token,{title:(n?'Bánh tét phần gia đình – ':'Bánh tét dùng thử – ')+h.owner+' (demo)',body:'Sản phẩm mô phỏng trong bộ dữ liệu Trà Vinh. Đóng gói theo đơn vị, dùng trong ngày, bảo quản theo hướng dẫn khi nhận. Khách nhắn hộ để xác nhận nguyên liệu, số lượng, thời gian chuẩn bị và cách nhận trực tiếp. Giá tham khảo. Ảnh chụp bánh tét thật dùng minh họa.'+credits,details:{referencePriceVnd:n?95000:65000,priceUnit:n?'hộp':'phần'}});
      await approve('products','product',prod,['food']);
    }
    const resource=(await call('/households/me/calendar/resources?pageSize=100',token)).items.find(row=>row.code==='DEMO_'+index)??
      (await call('/households/me/calendar/resources',token,{code:'DEMO_'+index,name:'Bộ dụng cụ trải nghiệm – '+h.owner,resourceType:'POOL',totalQuantity:12})).resource;
    const blocks=await call('/households/me/calendar/blocks?'+new URLSearchParams({from:date(4)+'T00:00:00+07:00',to:date(5)+'T00:00:00+07:00'}),token);
    if(!blocks.items.some(block=>block.resourceId===resource.id))await call('/households/me/calendar/blocks',token,{resourceId:resource.id,startsAt:date(4)+'T14:00:00+07:00',endsAt:date(4)+'T16:00:00+07:00',quantity:4,reason:'Vệ sinh và bảo dưỡng dụng cụ sau buổi phục vụ'});
    const previousBookings=(await call('/households/me/bookings?pageSize=100',token)).items;
    for(let n=0;n<4;n++){
      if(previousBookings.some(b=>Date.parse(b.firstStartsAt)===Date.parse(date(n+2)+'T09:00:00+07:00')))continue;
      const guest=guests[n%guests.length];
      const cart={householdId:id,items:[{kind:'SERVICE',slotId:services[0].slots[n],offerId:services[0].offer,participants:n+2}]};
      if(n===1)cart.items.push({kind:'ROOM',roomId:rooms[1],checkInDate:date(3),checkOutDate:date(4),participants:3});
      const q=await call('/bookings/quote',guest.accessToken,cart);
      let b=(await call('/bookings',guest.accessToken,{...cart,expectedQuoteToken:q.quote.token,idempotencyKey:randomUUID(),contact:{name:guest.user.displayName,phone:'090000001'+n,email:guest.email}})).booking;
      const route='/households/me/bookings/'+b.id;
      if(n===3)b=(await call(route+'/reject',token,{expectedToken:b.token,reason:'Nhóm yêu cầu hỗ trợ ngoài khả năng hộ trong ngày này (tình huống demo).'})).booking;
      if(n===1||n===2){
        b=(await call(route+'/confirm',token,{expectedToken:b.token,reason:'Hộ đã thống nhất giờ đón và chuẩn bị phục vụ nhóm.'})).booking;
        b=(await call(route+'/financial-entries',token,{expectedToken:b.token,idempotencyKey:randomUUID(),type:'RECEIPT',amountVnd:100000,paymentMethod:'CASH',receiptPurpose:'DEPOSIT',occurredAt:new Date().toISOString(),note:'Ghi nhận cọc mô phỏng, không có chuyển tiền thực tế.'})).booking;
      }
      if(n===2)await call('/bookings/'+b.id+'/cancellation-requests',guest.accessToken,{expectedToken:b.token,idempotencyKey:randomUUID(),reason:'Gia đình thay đổi kế hoạch, đề nghị hộ xác nhận hủy (demo).'});
      const thread=(await call('/chat/threads',guest.accessToken,{kind:'BOOKING',id:b.id})).thread;
      await call('/chat/threads/'+thread.id+'/messages',guest.accessToken,{key:randomUUID(),text:'Chào gia đình, nhóm có trẻ nhỏ. Xin hướng dẫn điểm đón và món ăn phù hợp.'});
      await call('/chat/threads/'+thread.id+'/messages',token,{key:randomUUID(),text:'Gia đình đã nhận thông tin. Nhóm vui lòng đến trước 15 phút, mang nón và báo món cần tránh để bếp chuẩn bị.'});
    }
    if(!(await call('/households/me/schedule-requests',token)).items.some(r=>r.kind==='PRIVATE_SCHEDULE'))await call('/schedule-requests',guests[0].accessToken,{householdId:id,kind:'PRIVATE_SCHEDULE',message:'Nhóm 8 người muốn trải nghiệm và ăn trưa riêng, có một khách ăn chay, xin hộ đề xuất giờ và chi phí.',contact:{name:'Minh Anh (demo)',phone:'0900000011'},preferences:{participants:8,preferredFrom:date(10),preferredTo:date(11),notes:'Cần lối đi dễ di chuyển cho người lớn tuổi.'},idempotencyKey:randomUUID()});
    if(!(await call('/households/me/articles',token)).items.length){
    let article=(await call('/households/me/articles',token,{kind:'PLACE_STORY',title:'Một ngày cùng '+h.owner+' tại Trà Vinh',body:text+' Buổi sáng gia đình đón khách, giới thiệu nếp sinh hoạt và hướng dẫn hoạt động. Buổi trưa cùng dùng cơm, kể chuyện địa phương. Buổi chiều khách có thể nghỉ ngơi hoặc hỏi thêm sản phẩm của hộ. Khách tôn trọng không gian gia đình, xin phép trước khi chụp ảnh người dân và thu gom rác sau hoạt động.'})).article;
    await call('/households/me/articles/'+article.id+'/submit',token,{expectedToken:article.token});
    await call('/admin/article-submissions/'+article.revisionId+'/review',admin,{decision:'APPROVED'});
    }
    report.push({email,householdId:id,rooms:rooms.length,services:services.length,slots:21,products:2,bookings:4});
    console.log('Seeded',h.title);
  }
  await mkdir(path.resolve(__dirname,'../../.cache'),{recursive:true});
  await writeFile(path.resolve(__dirname,'../../.cache/tra-vinh-demo-result.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
}
module.exports={call,account,photos,date,password,households};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
