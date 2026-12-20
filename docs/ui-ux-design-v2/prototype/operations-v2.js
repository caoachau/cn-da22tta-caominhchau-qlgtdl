const availabilityStates=['Đã hoàn thành','Chưa hoàn thành','Đang chờ','Cần chỉnh sửa','Bị hạn chế','Không áp dụng'];
const stepRow=(label,state,detailText,where)=>`<div class="readiness">${pill(state,state==='Đã hoàn thành'?'':state==='Bị hạn chế'?'danger':'warn',state==='Đã hoàn thành'?'CheckCircle':'Clock')}<strong>${esc(label)}</strong><small>${esc(detailText)}</small>${where?link('Mở bước này','go',where):''}</div>`;
const stateForProgress=(status)=>({'Chờ duyệt':'Đang chờ','Cần bổ sung':'Cần chỉnh sửa','Cần hoàn thiện':'Chưa hoàn thành','Tạm ngưng':'Bị hạn chế','Đang hoạt động':'Đã hoàn thành'})[status]||'Chưa hoàn thành';
screens['h-service-detail']=()=>{
 const r=resourceList.find(x=>x.id===s.serviceId)||resourceList[2],prod=r.group==='Đặc sản',room=r.group==='Lưu trú';
 const status=s.progressPreview||stateForProgress(r.status);
 const green=status==='Đã hoàn thành',blocked=status==='Bị hạn chế';
 const target=room?'Lịch phòng theo khoảng ngày':'Lịch theo khung giờ';
 return screen(title(r.title||getItem(r.id).title,`${r.group} · Tiến độ ${prod?'công khai':'mở bán'}`)+
 note(prod?(green?'Đang giới thiệu cho khách':'Cần hoàn thiện thông tin công khai'):
 green?'Đã duyệt · Có thể xem lịch':blocked?'Bị hạn chế nhận khách':'Khách chưa thể đặt',
 prod?'Sản phẩm công khai theo duyệt nội dung, khách liên hệ hộ.':green?(room?'Phòng kiểm tra theo khoảng lưu trú.':'Khả dụng phụ thuộc khung giờ, điểm, sức chứa và trạng thái hợp tác.'):'Mở điều kiện bên dưới để kiểm lý do.',green?'':'warn')+
 section('Điều kiện của nội dung',`<div class="stack">`+
 stepRow('Thông tin và điểm',status==='Cần chỉnh sửa'?status:'Đã hoàn thành',prod?'Thông tin giới thiệu và liên hệ':room?'Nhà vườn ven mương':'Hiên bếp theo mùa','h-editor')+
 stepRow('Xét duyệt nội dung',status,'Theo phiên bản mới nhất và kết quả của Nếp.','h-service-review')+
 stepRow('Quyền nhận khách theo hợp tác',prod?'Không áp dụng':blocked?'Bị hạn chế':'Đã hoàn thành',prod?'Đặc sản dùng cho giới thiệu':'Xem tài khoản nhận tiền, kỳ và hiệu lực','h-cooperation')+
 stepRow('Giá, cách phục vụ và sức chứa',prod?'Không áp dụng':green?'Đã hoàn thành':'Chưa hoàn thành',room?'Giá đêm và khách tối đa':prod?'Có thể có giá tham khảo':'Theo phương thức bán','h-editor')+
 stepRow('Lịch nhận khách',prod?'Không áp dụng':green?'Đã hoàn thành':'Chưa hoàn thành',prod?'Chỉ giới thiệu':target,prod?'':room?'h-calendar':'h-slot')+
 stepRow('Trạng thái cung cấp',blocked?'Bị hạn chế':green?'Đã hoàn thành':'Chưa hoàn thành',prod?'Hiển thị công khai theo hồ sơ':'Nhận khách khi các điều kiện còn hiệu lực','h-services')+
 '</div>')+
 (prod?actions(button('Sửa nội dung','v2EditCurrent',r.id)):room?actions(button('Xem lịch phòng','hostCalendar','Lịch mở bán')):actions(button('Thiết lập lịch của dịch vụ','v2StartSlot',r.id,{disabled:!green})))+
 detail('Tình huống dùng để duyệt thiết kế',`<div class="stack">${availabilityStates.map(v=>button(v,'previewProgress',v,{style:'secondary'})).join('')}</div>`));
};
act.previewProgress=(v)=>{s.progressPreview=v;render();};
const beforeDetails=act.v2ServiceDetail;
act.v2ServiceDetail=(id)=>{s.progressPreview='';beforeDetails(id);};
act.v2EditCurrent=id=>{
 const r=resourceList.find(item=>item.id===id);if(!r)return;
 s.draftRecordId=id;s.editingExisting=true;
 act.v2Create(r.group);
};
screens['h-equipment']=()=>screen(title('Điểm và đồ dùng','Các điều kiện hỗ trợ việc phục vụ.')+
 section('Điểm phục vụ',houses['1'].places.map(p=>row(p.name,p.kind,'MapPin','go','h-profile')).join(''))+
 section('Đồ dùng dùng chung',row('Xem và chọn dụng cụ theo giờ','Sức chứa và chuẩn bị dùng chung theo lịch','Package','hostCalendar','Lịch mở bán')));
const openingSlots=[
 {day:'2026-12-18',id:'experience',time:'09:00–11:00',capacity:12,booked:0,held:0},
 {day:'2026-12-19',id:'experience',time:'09:00–11:00',capacity:12,booked:2,held:0},
 {day:'2026-12-19',id:'food',time:'12:00–13:30',capacity:8,booked:2,held:0},
 {day:'2026-12-20',id:'package',time:'15:00–17:00',capacity:5,booked:0,held:2}
];
const blocksV2=[{day:'2026-12-21',place:'Hiên bếp theo mùa',time:'08:00–11:00',note:'Tạm ngưng nhận khách để chuẩn bị'}];
function scheduled(day){
 return sourceOrders.flatMap(o=>{
  const events=[];
  if(o.state!=='host'&&o.date===day)events.push({o,type:'Khách đến',a:o.time});
  if(o.state!=='host'&&o.end===day)events.push({o,type:'Khách trả phòng',a:'12:00'});
  return events;
 });
}
const dayCounts=(day,open)=>open?openingSlots.filter(r=>r.day===day).length+blocksV2.filter(r=>r.day===day).length:scheduled(day).length;
function getCalendarDates(period,date){
 const d=isoLocal(date);
 if(period==='Ngày')return [date];
 if(period==='Tuần'){
  const monday=plusDay(date,-((d.getDay()+6)%7));
  return Array.from({length:7},(_,i)=>plusDay(monday,i));
 }
 const first=isoDate(new Date(d.getFullYear(),d.getMonth(),1));
 const blank=(isoLocal(first).getDay()+6)%7;
 return Array.from({length:blank},()=>null).concat(Array.from({length:new Date(d.getFullYear(),d.getMonth()+1,0).getDate()},(_,i)=>plusDay(first,i)));
}
screens['h-calendar']=()=>{
 const day=s.calendarDate,open=s.calendar==='Lịch mở bán',period=s.period;
 const entries=open?
 openingSlots.filter(x=>x.day===day).map(slot=>{
  const i=getItem(slot.id);
  return box(`<strong>${esc(i.title)}</strong>${meta(i.place)}${meta(slot.time,'Clock')}${infoLine('Sức chứa',slot.capacity)}${infoLine('Đã đặt',slot.booked)}${infoLine('Đang giữ',slot.held)}${infoLine('Còn lại',slot.capacity-slot.held-slot.booked)}`);
 }).concat(blocksV2.filter(x=>x.day===day).map(x=>note(x.note,x.place+' · '+x.time,'warn','Clock'))).join(''):
 scheduled(day).map(e=>row(`${e.a} · ${e.type}`,`${e.o.name} · ${e.o.people} khách · ${e.o.code}`,'CalendarCheck','houseOrder',e.o.id)).join('');
 const monthTitle=isoLocal(day).toLocaleDateString('vi-VN',{month:'long',year:'numeric'});
 return screen(title('Lịch',open?'Thời gian, sức chứa và tạm ngưng nhận khách.':'Khách đã đặt và công việc theo lịch.')+
 choice(['Lịch phục vụ','Lịch mở bán'],s.calendar,'hostCalendar')+choice(['Ngày','Tuần','Tháng'],period,'period')+
 `<div class="calendar-nav">${iconButton('Khoảng trước','CaretLeft','calendarShift',-1)}<strong>${esc(period==='Ngày'?formatDay(day):monthTitle)}</strong>${iconButton('Khoảng sau','CaretRight','calendarShift',1)}</div>`+
 (period==='Ngày'?'':`<div class="week-label">${['T2','T3','T4','T5','T6','T7','CN'].map(x=>`<span>${x}</span>`).join('')}</div>`+
 `<div class="actual-calendar">${getCalendarDates(period,day).map(v=>v?`<button type="button" aria-pressed="${day===v}" aria-label="${formatDay(v)} · ${dayCounts(v,open)} ${open?'khung hoặc khoảng chặn':'công việc'}" ${params('calendarDayV2',v)}>
 <strong>${Number(v.slice(-2))}</strong><small>${dayCounts(v,open)||'·'}</small></button>`:'<span></span>').join('')}</div>`)+
 section(`${open?'Khung và khoảng chặn':'Lịch phục vụ'} · ${formatDay(day)}`,entries||empty('Chưa có mục vào ngày này',open?'Chọn ngày khác hoặc thiết lập khung.':'Chuyển ngày để xem công việc đã nhận.','CalendarBlank'))+
 (open?section('Phòng và nguồn lực',row('Lịch phòng theo khoảng ngày','Nhà vườn ven mương · Xem thông tin lưu trú','Bed','v2ServiceDetail','room')+
 row('Điểm, đồ dùng và tạm ngưng','Xem điều kiện nhận khách','Package','go','h-equipment')+actions(button('Thêm lịch mở bán','v2StartSlot','experience',{icon:'Plus'}))):
 actions(button('Ghi đơn trực tiếp','directOrder',null,{style:'secondary'}))));
};
act.hostCalendar=(mode)=>{s.calendar=mode;if(s.route==='h-calendar')render({keep:true});else navigate('h-calendar');};
act.period=(value)=>{s.period=value;render({keep:true});};
act.calendarDayV2=(value)=>{s.calendarDate=value;render({keep:true});};
act.calendarShift=(number)=>{
 const n=Number(number);
 if(s.period==='Tháng'){const d=isoLocal(s.calendarDate);s.calendarDate=isoDate(new Date(d.getFullYear(),d.getMonth()+n,1));}
 else s.calendarDate=plusDay(s.calendarDate,n*(s.period==='Tuần'?7:1));
 render();
};
act.v2StartSlot=(id)=>{const r=resourceList.find(x=>x.id===id);s.slotService=id;s.slotLabel=r?.title||getItem(id).title;s.slotPlace=getItem(id).place||'Hiên bếp theo mùa';navigate('h-slot');};
screens['h-slot']=()=>screen(title('Thiết lập lịch mở bán',(s.slotLabel||'Dạo vườn vùng nước lợ')+' · '+(s.slotPlace||'Hiên bếp theo mùa'))+
 field('Ngày phục vụ','slotStart',s.calendarDate,'date')+
 `<div class="grid2">${field('Giờ bắt đầu','slotHour','09:00','time')}${field('Giờ kết thúc','slotEndHour','11:00','time')}</div>`+
 field('Tổng số khách có thể nhận','slotCapacity','12','number')+selectField('Phương thức bán','slotOffer',['Theo người','Theo nhóm','Theo gói'],'Theo người')+
 detail('Đồ dùng và nguồn lực',selectField('Nguồn lực dùng chung nếu có','slotAsset',['Không chọn','Thiết bị của hộ'],'Không chọn')+
 field('Số lượng dùng','slotAssetQty','','number')+`<div class="grid2">${field('Phút chuẩn bị','slotPrep','','number')}${field('Phút dọn dẹp','slotCleanup','','number')}</div>`)+
 actions(button('Xem lại lịch','go','h-slot-review'),button('Giữ trong phiên','keepDraft',null,{style:'secondary'})));
screens['h-slot-review']=()=>screen(title('Xem lại lịch')+box(infoLine('Dịch vụ',s.slotLabel||'Dạo vườn vùng nước lợ')+infoLine('Điểm',s.slotPlace||'Hiên bếp theo mùa')+
 infoLine('Ngày',formatDay(s.form.slotStart||s.calendarDate))+infoLine('Giờ',(s.form.slotHour||'09:00')+' → '+(s.form.slotEndHour||'11:00'))+
 infoLine('Tổng sức chứa',s.form.slotCapacity||'12'))+note('Kiểm tra điều kiện trước khi mở','Lịch chặn, xung đột tài nguyên và chỗ còn lại phải được hệ thống kiểm tra.')+
 actions(button('Mở nhận đặt chỗ','v2OpenSlot'),button('Sửa lịch','go','h-slot',{style:'secondary'})));
act.v2OpenSlot=()=>{
 const start=s.form.slotHour||'09:00',end=s.form.slotEndHour||'11:00',cap=Number(s.form.slotCapacity??12);
 if(end<=start||cap<1){openSheet('Chưa thể mở lịch',note('Kiểm tra giờ và sức chứa','Giờ kết thúc phải sau giờ bắt đầu. Số khách phải lớn hơn 0.','danger')+button('Sửa lịch','go','h-slot'));return;}
 s.calendarDate=s.form.slotStart||s.calendarDate;
 openingSlots.push({day:s.calendarDate,id:s.slotService||'experience',time:start+'–'+end,capacity:cap,held:0,booked:0});
 act.hostCalendar('Lịch mở bán');
};
const hostGroupFor=o=>o.state==='host'?'Cần xác nhận':o.state==='upcoming'?'Sắp phục vụ':o.state==='service'?'Đang phục vụ':'Lịch sử';
act.hostOrderGroup=(value)=>{s.hostGroup=value;navigate('h-orders');};
screens['h-orders']=()=>screen(title('Đơn đặt','Các việc của hộ được nhóm từ dữ liệu đơn.')+
 choice(['Cần xác nhận','Sắp phục vụ','Đang phục vụ','Cần xử lý','Lịch sử','Tất cả'],s.hostGroup,'hostGroup')+
 actions(button('Bộ lọc','hostSheet','orderFilter',{style:'secondary',icon:'FunnelSimple'}),button('Ghi đơn trực tiếp','directOrder',null,{style:'secondary'}))+
 `<div class="stack gap">${sourceOrders.filter(o=>s.hostGroup==='Tất cả'||hostGroupFor(o)===s.hostGroup).map(o=>recordCard(o,'host')).join('')||
 empty('Chưa có đơn ở nhóm này','Mở Tất cả để xem các đơn khác.','ClipboardText')}</div>`+
 section('Yêu cầu riêng',row('Đề nghị và phản hồi','Mở việc liên quan tới khách','ChatsCircle','go','h-requests')));
const figures={
 platform:{paid:1800000,refund:420000,net:1450000,revenue:2500000,cost:200000,fee:135000,entitled:950000,service:920000,payout:620000,debt:185000},
 direct:{paid:2550000,refund:250000,net:1600000,cost:700000}
};
const amountLine=(name,value)=>infoLine(name,typeof value==='number'?cash(value):value);
function chartV2(showPlatform,showDirect){
 const data=[...(showPlatform?[['Qua Nếp.',figures.platform.net]]:[]),...(showDirect?[['Trực tiếp',figures.direct.net]]:[])],max=Math.max(...data.map(x=>x[1]));
 return box(`<div class="chart" role="img" aria-label="Dòng tiền ròng trong kỳ. ${esc(data.map(([n,v])=>n+' '+cash(v)).join(', '))}">${data.map(([n,v])=>`<div class="chart-row"><span>${esc(n)}</span><span class="track"><span style="width:${v/max*100}%"></span></span><strong>${cash(v)}</strong></div>`).join('')}</div>`);
}
screens['h-money']=()=>{
 const combine=s.finance==='Tổng hợp',showPlatform=s.finance!=='Trực tiếp',showDirect=s.finance!=='Qua Nếp.',a=figures.platform,b=figures.direct;
 return screen(title('Tiền và kinh doanh','Vườn mát Cồn Chim · Số liệu thiết kế')+choice(['Tổng hợp','Qua Nếp.','Trực tiếp'],s.finance,'financeMode')+
 meta('Trong kỳ 01/12–16/12/2026','CalendarBlank')+
 section('Dòng tiền ròng trong kỳ',chartV2(showPlatform,showDirect)+(combine?box(amountLine('Tổng dòng tiền ròng hai nguồn',a.net+b.net)):'') )+
 (showPlatform?section('Qua Nếp. · Trong kỳ',box(amountLine('Đã nhận qua giải ngân',a.paid)+amountLine('Nếp. hoàn cho khách, theo dõi riêng',a.refund)+amountLine('Doanh thu dịch vụ ghi nhận',a.revenue)+amountLine('Chi phí định kỳ ghi nhận',a.cost)+amountLine('Phí nền tảng',a.fee)+link('Bảng kê và chứng từ','go','h-statements'))):'')+
 (showDirect?section('Trực tiếp · Trong kỳ',box(amountLine('Hộ ghi đã thu',b.paid)+amountLine('Hộ ghi đã hoàn',b.refund)+amountLine('Chi phí đã ghi',b.cost)+amountLine('Doanh thu ghi nhận','Xem phạm vi báo cáo hiện có')+link('Sổ thu và hoàn tiền','go','h-direct'))):'')+
 (showPlatform?section('Qua Nếp. · Tại 09:00, 16/12/2026',box(amountLine('Quyền hưởng theo quyết toán mẫu',a.entitled)+amountLine('Chờ phục vụ',a.service)+amountLine('Đủ điều kiện giải ngân',a.payout)+amountLine('Công nợ cần hoàn trả',a.debt))):''));
};

names['h-account-edit']='Hồ sơ tài khoản hộ';
nep.host.push(['h-account-edit','Hồ sơ tài khoản hộ']);
screens['h-settings']=()=>screen(title('Tài khoản và hỗ trợ','Quản lý thiết lập của hồ sơ hộ')+row('Chỉnh hồ sơ tài khoản hộ','Tên và số liên hệ','UserCircle','go','h-account-edit')+row('Tùy chọn thông báo','Thiết lập hiệu lực trong ứng dụng hộ','Bell','hostSheet','notice')+row('Hồ sơ hộ và điểm','Mở hồ sơ cung cấp dịch vụ','House','go','h-profile'));
screens['h-account-edit']=()=>screen(title('Hồ sơ tài khoản hộ','Vườn mát Cồn Chim')+field('Người liên hệ','hostPerson','Chủ hộ (demo)')+field('Điện thoại','hostPhone','0900000000','tel')+actions(button('Lưu trong bản thử','hostProfileSave'),button('Quay lại','go','h-settings',{style:'secondary'})));
act.hostProfileSave=()=>{navigate('h-settings');toast('Đã xem bước lưu tài khoản hộ.');};
