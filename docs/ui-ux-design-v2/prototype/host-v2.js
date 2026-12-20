nep.hostStages.splice(7,1,
 ['expiring','Hợp tác sắp hết hạn','Gia hạn trước hạn theo hồ sơ','Xem kỳ hợp tác','h-cooperation'],
 ['expired','Hợp tác đã hết hạn','Xem điều kiện để nhận đơn mới','Kiểm tra gia hạn','h-cooperation']);
const groupsV2=['Lưu trú','Ẩm thực','Trải nghiệm','Gói kết hợp','Đặc sản','Dịch vụ khác'];
const listStatus=['Tất cả','Cần hoàn thiện','Chờ duyệt','Cần bổ sung','Đang hoạt động','Tạm ngưng'];
const resourceList=[
 ['room','Lưu trú','Đang hoạt động','công khai'],
 ['food','Ẩm thực','Chờ duyệt','đang xem phiên bản cập nhật'],
 ['experience','Trải nghiệm','Đang hoạt động','công khai'],
 ['package','Gói kết hợp','Đang hoạt động','công khai'],
 ['product','Đặc sản','Đang hoạt động','giới thiệu công khai']
].map(([id,group,status,desc])=>({id,group,status,desc}));
const sourceOrders=recordsV2.filter(o=>o.owner==='1');
function hostDayOverview(){
 return section('Lịch phục vụ hôm nay',empty('Hôm nay chưa có khách đến','Mở lịch để xem các buổi sắp tới.','CalendarCheck',button('Mở Lịch phục vụ','hostCalendar','Lịch phục vụ',{style:'secondary'})))+
 section('Trong 7 ngày tới',sourceOrders.map(o=>recordCard(o,'host')).join(''))+
 section('Tình hình kinh doanh',row('Tiền và kinh doanh','Xem kỳ và nguồn tiền đang theo dõi','Wallet','go','h-money'));
}
screens['h-home']=()=>{
 const [code,label,text,next,dest]=stage(),active=code==='active'||code==='expiring'||code==='expired';
 const waiting=sourceOrders.filter(o=>o.state==='host');
 return screen(title('Tổng quan','Vườn mát Cồn Chim')+
 (code==='active'?'':note(label,text,code==='changes'||active?'warn':'','Plant'))+
 (active?
 section('Việc cần làm',waiting.length?`<div class="stack">${waiting.map(o=>row('Xác nhận '+o.name,`${o.code} · Hạn 20:00, 17/12`, 'Clock','houseOrder',o.id)).join('')}</div>`:empty('Không có việc cần xác nhận','Xem việc sắp tới trong lịch.','Clock'),link(`${waiting.length} đơn cần xác nhận`,'hostOrderGroup','Cần xác nhận'))+
 `<div class="section overview-grid">${[['Đơn mới',waiting.length,'ClipboardText','hostOrderGroup','Cần xác nhận'],['Khách sắp đến',sourceOrders.filter(o=>o.state==='upcoming').length,'CalendarCheck','hostCalendar','Lịch phục vụ'],['Đang sử dụng',sourceOrders.filter(o=>o.state==='service').length,'House','hostOrderGroup','Đang phục vụ'],['Trả phòng hôm nay',scheduled(today).filter(e=>e.type==='Khách trả phòng').length,'Bed','hostCalendar','Lịch phục vụ']].map(([n,v,g,a,d])=>`<button class="metric-btn" ${params(a,d)}>${icon(g)}<strong>${v}</strong><span>${n}</span></button>`).join('')}</div>`+
 section('Cần hoàn thành',sourceOrders.some(o=>o.state==='complete')?sourceOrders.filter(o=>o.state==='complete').map(o=>recordCard(o,'host')).join(''):row('Chưa có kết quả cần hoàn thành','Xem các đơn đang phục vụ','ClipboardText','hostOrderGroup','Đang phục vụ'))+
 section('Thao tác nhanh',actions(button('Ghi đơn trực tiếp','directOrder',null,{style:'secondary'}),button('Khoản được nhận','go','h-money',{style:'secondary'})))+
 (code!=='active'?actions(button(next,'go',dest)):'')+hostDayOverview():
 section('Bước tiếp theo',box(`<p>${esc(text)}</p>${button(next,'go',dest)}`))+section('Tiến độ thiết lập',onboardSteps(code)))+
 hostScenario());
};
screens['h-alerts']=()=>screen(title('Thông báo của hộ')+sourceOrders.map(o=>recordCard(o,'host')).join(''));
screens['h-messages']=()=>screen(title('Tin nhắn của hộ')+row('Lan (demo)','Hỏi điểm đón · DC-000001','ChatsCircle','v2HostThread','1')+
 row('Khách thử của hộ','Hỏi về gói một buổi · DC-000002','ChatsCircle','v2HostThread','2')+
 section('Yêu cầu chính thức',row('Yêu cầu khách','Mở đề nghị cần xử lý','ClipboardText','go','h-requests')));
act.v2HostThread=(id)=>{s.orderId=id;navigate('h-thread');};
screens['h-thread']=()=>{const o=selectedOrder()||sourceOrders[0];return screen(title('Trao đổi với khách',o.partner)+recordCard(o,'host')+
 area('Tin nhắn','hostChatV2','Nhập nội dung')+actions(button('Gửi tin nhắn mẫu','v2ChatSend'),button('Yêu cầu chính thức','go','h-requests',{style:'secondary'})));};
act.v2ChatSend=()=>{if(!s.form.hostChatV2?.trim()){toast('Nhập nội dung trước khi gửi.');return;}delete s.form.hostChatV2;render();toast('Đã xem thao tác gửi trong thiết kế.');};

screens['h-services']=()=>screen(title('Dịch vụ','Xem nội dung và điều kiện mở bán theo từng nhóm.')+
 `<div class="stack">${groupsV2.map((g,i)=>row(g,`${resourceList.filter(r=>r.group===g).length} nội dung trong mẫu`,['Bed','ForkKnife','Mountains','Package','Basket','Plant'][i],'v2Services',g)).join('')}</div>`+
 section('Điều kiện hỗ trợ',row('Điểm và đồ dùng','Quản lý địa điểm và nguồn lực ở cùng một nơi','MapPin','go','h-equipment')));
act.v2Services=(g)=>{s.serviceGroup=g;s.serviceStatus='Tất cả';s.serviceQuery='';delete s.form.serviceQuery;navigate('h-service-list');};
screens['h-service-list']=()=>{
 const current=resourceList.filter(r=>r.group===s.serviceGroup&&(s.serviceStatus==='Tất cả'||r.status===s.serviceStatus)&&
 (!s.serviceQuery||(r.title||getItem(r.id).title).toLocaleLowerCase('vi').includes(s.serviceQuery.toLocaleLowerCase('vi'))));
 return screen(title(s.serviceGroup,'Danh sách dịch vụ của hộ')+ field('Tìm tên nội dung','serviceQuery',s.serviceQuery,'search')+
 actions(button('Tìm','v2ServiceSearch',null,{icon:'MagnifyingGlass'}),button('Thêm '+s.serviceGroup.toLowerCase(),'v2Create',s.serviceGroup,{style:'secondary',icon:'Plus'}))+
 choice(listStatus,s.serviceStatus,'v2ListStatus')+
 (current.length?`<div class="stack">${current.map(r=>row(r.title||getItem(r.id).title,`${r.status} · ${r.desc}`,'Storefront','v2ServiceDetail',r.id)).join('')}</div>`:
 empty('Chưa có nội dung phù hợp','Thử lọc lại hoặc tạo nội dung đúng nhóm.','Storefront',button('Thêm mới','v2Create',s.serviceGroup))));
};
act.v2ListStatus=(v)=>{s.serviceStatus=v;render({keep:true});};
act.v2ServiceSearch=()=>{s.serviceQuery=s.form.serviceQuery||'';render({keep:true});};
act.v2ServiceDetail=(id)=>{
 const rec=resourceList.find(r=>r.id===id);
 if(!rec)return;
 s.serviceId=id;s.draftType=rec.group;s.progressMode=rec.status;navigate('h-service-detail');
};
act.v2Create=(type)=>{
 if(!s.editingExisting)s.draftRecordId='';
 s.editingExisting=false;
 if(s.draftKind!==type){s.draftError='';s.draftKind=type;}
 for(const stored of Object.keys(s.form))if(stored.startsWith('draft-')||stored.startsWith('menu-'))delete s.form[stored];
 s.draftType=type;navigate('h-editor');
};
const photos={};
const draftFields={};
function draftContent(type){
 const k=groupsV2.indexOf(type),src=draftFields[type]||{};
 for(const key of Object.keys(src))s.form['draft-'+key]=src[key];
 const fieldV=(label,name,value='',format='text')=>field(label,'draft-'+name,src[name]??value,format);
 const notes=(label,key,placeholder)=>area(label,'draft-'+key,placeholder);
 const selectV=(label,key,vals,value=vals[0])=>selectField(label,'draft-'+key,vals,value);
 const prod=k===4,room=k===0,food=k===1;
 const chosen=src.unit||'Theo người';
 const gallery=photos[type]||[];
 const galleryHtml=`<div class="stack">${gallery.map((image,i)=>`<div class="row image-row"><img src="${image.url}" alt=""><span class="label"><strong>Ảnh ${i+1}</strong><small>${image.cover?'Ảnh bìa':esc(image.name)}</small></span>${iconButton('Đưa ảnh lên trước','CaretLeft','mediaUp',i)}${iconButton('Chọn ảnh bìa','Image','mediaCover',i)}${iconButton('Gỡ ảnh','X','mediaRemove',i)}</div>`).join('')}</div>`;
 const commerce=prod?selectV('Danh mục sản phẩm','category',['Đặc sản'])+fieldV('Giá tham khảo (đồng)','refPrice','','number')+fieldV('Đơn vị tham khảo','refUnit','hộp'):
 room?selectV('Điểm lưu trú','place',['Nhà vườn ven mương','Hiên bếp theo mùa'])+
 `<div class="grid2">${fieldV('Giờ nhận','checkIn','14:00','time')}${fieldV('Giờ trả','checkOut','12:00','time')}</div>`+
 fieldV('Giá một phòng / một đêm','price','390000','number')+fieldV('Khách tối đa mỗi phòng','max','4','number')+
 detail('Tiện nghi, nội quy và giá bao gồm',notes('Tiện nghi','amenities','Mỗi mục một dòng')+notes('Nội quy','houseRules','Mỗi mục một dòng')+notes('Đã bao gồm','included','Điền nếu có')+notes('Chưa bao gồm','excluded','Điền nếu có')):
 selectV('Điểm tổ chức','place',['Hiên bếp theo mùa','Nhà vườn ven mương'])+
 fieldV('Danh mục hiện có','category',type)+fieldV('Thời lượng dự kiến (phút)','duration',food?'90':'120','number')+
 selectV('Cách tham gia','participation',['Khách ghép','Thuê riêng'])+
 selectV('Cách tính tiền','unit',['Theo người','Theo nhóm','Theo chuyến','Trọn gói','Theo giờ','Theo đơn vị'],k===3?'Trọn gói':'Theo người')+
 fieldV('Tên phương thức bán','offerName','')+fieldV('Mức giá (đồng)','price',food?'145000':k===3?'480000':'120000','number')+
 `<div class="grid2">${fieldV('Khách ít nhất','min',k===3?'2':'1','number')}${fieldV('Khách nhiều nhất','max',k===3?'5':'8','number')}</div>`+
 (chosen==='Theo đơn vị'?fieldV('Đơn vị tính','unitLabel','xe')+fieldV('Số đơn vị tối đa','maxUnits','1','number')+fieldV('Người mỗi đơn vị','perUnit','2','number'):'')+
 (food?selectV('Cách chọn món','mealMode',['Hộ lên món','Chọn theo thực đơn']):'')+
 (food&&src.mealMode==='Chọn theo thực đơn'?menuDraft(type):'')+
 notes('Mức giá bao gồm những gì?','scope','Mô tả phạm vi phục vụ')+
 detail('Điều kiện và chuẩn bị',notes('Điều kiện tham gia','conditions','Mỗi mục một dòng')+notes('Khách cần chuẩn bị','preparation','Mỗi mục một dòng')+notes('Đã bao gồm','included','Mỗi mục một dòng')+notes('Chưa bao gồm','excluded','Mỗi mục một dòng')+
 row('Đồ dùng cho khung giờ','Thiết lập khi mở lịch theo nguồn lực dùng chung','Package','go','h-equipment'));
 return title('Tạo '+type.toLowerCase(),'Thông tin hiện trên trang khách và điều kiện cung cấp.')+
 (s.draftError?note('Kiểm tra nội dung',s.draftError,'danger'):'')+
 section('Giới thiệu',fieldV('Tên nội dung','title','')+notes('Mô tả','body','Mô tả hoạt động hoặc sản phẩm')+
 `<div class="fieldset"><label for="draft-photos">Thêm nhiều ảnh</label><input id="draft-photos" type="file" accept="image/*" multiple><small>Tối đa 12 ảnh. Chọn ảnh bìa và thứ tự trước khi gửi.</small></div>${galleryHtml}`)+
 section(prod?'Giới thiệu sản phẩm':room?'Phòng và giá':'Giá và cách phục vụ',commerce)+
 actions(button('Xem lại nội dung','reviewV2Draft'),button('Giữ bản nháp trong phiên','keepDraft',null,{style:'secondary'}));
}
function menuDraft(type){
 const menu=draftFields[type]?.menu||[{}];
 return `<div class="box"><strong>Thực đơn</strong>${menu.map((entry,i)=>`<div class="gap" data-menu="${i}">${field('Tên món '+(i+1),'menu-'+i+'-name',entry.name||'')}${field('Giá món '+(i+1),'menu-'+i+'-price',entry.price||'','number')}${field('Số phần tối đa '+(i+1),'menu-'+i+'-max',entry.max||'','number')}</div>`).join('')}${button('Thêm món','menuAdd',null,{style:'secondary'})}</div>`;
}
screens['h-editor']=()=>{const key=s.draftKind||s.draftType;return screen(draftContent(key));};
document.addEventListener('input',e=>{
 if(s.route!=='h-editor')return;
 const el=e.target,id=el.dataset.field;
 if(!id)return;
 const kind=s.draftKind||s.draftType,store=draftFields[kind]??={};
 if(id.startsWith('draft-'))store[id.slice(6)]=el.value;
 else if(id.startsWith('menu-')){
  const [_,index,key]=id.split('-');store.menu??=[{}];store.menu[index]??={};store.menu[index][key]=el.value;
 }
});
document.addEventListener('change',e=>{
 if(s.route!=='h-editor')return;
 const kind=s.draftKind||s.draftType;
 if(e.target.id==='draft-mealMode'||e.target.id==='draft-unit')render({keep:true});
 if(e.target.id!=='draft-photos')return;
 const gallery=photos[kind]??=[];
 for(const file of [...e.target.files].filter(f=>f.type.startsWith('image/')).slice(0,12-gallery.length)){
  gallery.push({name:file.name,url:URL.createObjectURL(file),cover:gallery.length===0});
 }
 render({keep:true});
});
act.menuAdd=()=>{const kind=s.draftKind||s.draftType;const d=draftFields[kind]??={};d.menu??=[{}];if(d.menu.length<32)d.menu.push({});render({keep:true});};
function editMedia(i,how){
 const list=photos[s.draftKind||s.draftType],index=Number(i);if(!list?.[index])return;
 if(how==='up'&&index>0)[list[index],list[index-1]]=[list[index-1],list[index]];
 if(how==='cover')list.forEach((it,j)=>it.cover=j===index);
 if(how==='remove'){const [r]=list.splice(index,1);URL.revokeObjectURL(r.url);if(list.length&&!list.some(it=>it.cover))list[0].cover=true;}
 render({keep:true});
}
act.mediaUp=i=>editMedia(i,'up');act.mediaCover=i=>editMedia(i,'cover');act.mediaRemove=i=>editMedia(i,'remove');
act.reviewV2Draft=()=>{
 const d=draftFields[s.draftKind||s.draftType]||{};
 s.draftError=!d.title?.trim()?'Nhập tên nội dung trước khi xem lại.':
 d.body?.trim().length<20||!d.body?'Mô tả cần ít nhất 20 ký tự trước khi gửi.':
 d.mealMode==='Chọn theo thực đơn'&&!(d.menu||[]).some(item=>item.name?.trim()&&Number(item.max)>0)?'Thêm ít nhất một món đủ tên và số phần.':'';
 if(s.draftError){render();return;}navigate('h-service-review');
};
act.keepDraft=()=>toast('Thông tin đang được giữ trong phiên thiết kế.');
screens['h-service-review']=()=>{
 const type=s.draftKind||s.draftType,d=draftFields[type]||{};
 return screen(title('Xem lại trước khi gửi',type)+box(infoLine('Tên',d.title||'Chưa nhập')+infoLine('Điểm',d.place||(type==='Đặc sản'?'Theo hồ sơ hộ':'Theo điểm đã chọn'))+
 infoLine('Ảnh',(photos[type]||[]).length+' ảnh')+(type==='Đặc sản'?'':infoLine('Giá',cash(Number(d.price||0))))+
 `<p>${esc(d.body||'')}</p>`)+note('Gửi xét duyệt nội dung','Các điều kiện công khai và lịch nhận khách sẽ hiển thị riêng.')+
 actions(button('Gửi xét duyệt','v2SubmitDraft'),button('Sửa nội dung','go','h-editor',{style:'secondary'}))+
 detail('Mô phỏng lỗi kết nối',button('Xem lỗi gửi và giữ dữ liệu','v2DraftOffline',null,{style:'secondary'})));
};
act.v2DraftOffline=()=>openSheet('Chưa gửi được nội dung',note('Kết nối bị gián đoạn','Các trường và ảnh vẫn được giữ trong phiên. Bạn có thể quay lại hoặc thử gửi lại.','danger')+button('Về bản xem lại','close'));
act.v2SubmitDraft=()=>{
 const type=s.draftKind||s.draftType,d=draftFields[type]||{};
 const existing=resourceList.find(x=>x.id===s.draftRecordId);
 if(existing){existing.title=d.title||existing.title;existing.status='Chờ duyệt';existing.desc='Phiên bản gửi trong bản thiết kế';}
 else{const rec={id:'draft-'+resourceList.length,group:type,status:'Chờ duyệt',title:d.title||'Nội dung thiết kế',desc:'Phiên bản gửi trong bản thiết kế'};resourceList.push(rec);s.draftRecordId=rec.id;}
 act.v2ServiceDetail(s.draftRecordId);
};
