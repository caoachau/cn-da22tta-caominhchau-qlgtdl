const hostTasks=[
 ['Xác nhận yêu cầu giữ chỗ','DC-000002 · Trả lời trước 20:00','ClipboardText','h-order'],
 ['Kiểm tra khách sắp đến','Hiên bếp theo mùa · 09:00','CalendarCheck','h-calendar'],
 ['Trả lời đề nghị đổi lịch','DC-000001 · Khách đề nghị đổi ngày','ChatsCircle','h-requests']
];
const stage=()=>nep.hostStages.find(x=>x[0]===s.state)||nep.hostStages[6];
const tasks=()=>`<div class="stack">${hostTasks.map(([a,b,c,d])=>row(a,b,c,'go',d)).join('')}</div>`;
const hostScenario=()=>detail('Xem tình trạng hộ khác',selectField('Tình trạng trong bản thử','hostScenario',nep.hostStages.map(x=>x[1]),stage()[1])+button('Áp dụng tình trạng minh họa','hostScenario',null,{style:'secondary'}));
function onboardSteps(code){
 const level=({apply:0,pending:1,changes:1,activation:2,empty:3,draft:4,active:5,expiring:5})[code]||0;
 return `<ol class="progress-list">${['Hồ sơ hộ và điểm phục vụ','Kết quả xét duyệt','Điều kiện hợp tác','Dịch vụ đầu tiên','Lịch có thể nhận khách'].map((label,i)=>`<li>${icon(i<level?'CheckCircle':i===level?'Clock':'ListBullets')}${esc(label)}${i===level?pill('Bước hiện tại','warn'):''}</li>`).join('')}</ol>`;
}
screens['h-home']=()=>{
 const [code,badge,headline,label,destination]=stage();
 return screen(title('Tổng quan','Vườn mát Cồn Chim · Trà Vinh')+note(badge,headline,code==='expiring'||code==='changes'?'warn':'','Plant')+
 (code==='active'?section('Việc cần làm',tasks(),link('Xem đơn','go','h-orders'))+section('Sắp phục vụ',box(`${pill('19/12 · 09:00')}<h2 class="tight">Dạo vườn vùng nước lợ</h2>${meta('Hiên bếp theo mùa · 2 khách')}${link('Mở lịch phục vụ','go','h-calendar')}`))+
 section('Thao tác nhanh',actions(button('Ghi đơn trực tiếp','directOrder',null,{style:'secondary'}),button('Khoản được nhận','go','h-money',{style:'secondary'}))):section('Bước tiếp theo',box(`<p>${esc(headline)}</p>${button(label,'go',destination)}`))+section('Tiến độ thiết lập',onboardSteps(code)))+hostScenario());
};
screens['h-onboard']=()=>{
 const [code,badge,headline,label,destination]=stage();
 return screen(title('Bắt đầu làm hộ dân','Dùng tài khoản hiện tại để gửi hồ sơ và chuẩn bị nhận khách.')+
 note(badge,headline,code==='changes'?'warn':'')+section('Các bước của bạn',onboardSteps(code))+actions(button(label,'go',destination),button('Xem điều kiện hợp tác','go','h-cooperation',{style:'secondary'}))+hostScenario());
};
screens['h-profile']=()=>screen(title('Hồ sơ và điểm phục vụ','Thông tin để Nếp. xét duyệt và để khách tìm đúng nơi.')+
 section('Hộ của bạn',field('Tên hộ','houseTitle','Vườn mát Cồn Chim')+area('Giới thiệu','houseIntro','Mô tả hoạt động của hộ')+field('Số điện thoại liên hệ','housePhone','0900000000','tel'))+
 section('Điểm đầu tiên',field('Tên điểm phục vụ','placeTitle','Điểm Vườn mát')+selectField('Tỉnh/thành','province',['Trà Vinh (tên vùng demo)'],'Trà Vinh (tên vùng demo)')+
 field('Xã/phường','ward','Chọn theo danh mục')+field('Địa chỉ cụ thể','address','Cồn Chim')+field('Liên kết vị trí nếu có','mapUrl','','url'))+
 section('Hình ảnh hồ sơ',field('Chọn ảnh','profileImage','','file')+row('Ảnh bìa và thứ tự','Xem lại ảnh đã chọn trước khi gửi','Image'))+
 actions(button('Xem lại hồ sơ','go','h-review'),button('Lưu bản nháp','saveDraft',null,{style:'secondary'})));
screens['h-review']=()=>screen(title('Xem lại hồ sơ hộ')+note(stage()[1],s.state==='changes'?'Ghi chú minh họa: làm rõ vị trí điểm đón.':'Kiểm tra hồ sơ và điểm đầu tiên trước khi gửi.')+
 section('Nội dung gửi',box(infoLine('Hộ',s.form.houseTitle||'Vườn mát Cồn Chim')+infoLine('Điểm',s.form.placeTitle||'Điểm Vườn mát')+infoLine('Điện thoại',s.form.housePhone||'0900000000')))+
 actions(button('Gửi Nếp. duyệt','sendHostReview',null,{disabled:s.state==='pending'}),button('Sửa hồ sơ','go','h-profile',{style:'secondary'})));
screens['h-cooperation']=()=>screen(title('Hợp tác và gia hạn','Xem điều kiện, kỳ và tài khoản nhận tiền.')+
 note(stage()[1],'Thời hạn và quyền nhận đơn mới lấy từ hồ sơ hợp tác. Xem đơn đã cam kết tại Lịch phục vụ.')+
 section('Điều kiện hợp tác',`<div class="stack">${row('Thỏa thuận và phiên bản','Xem trước khi xác nhận','FileText','hostSheet','agreement')}${row('Tài khoản nhận tiền','Xem trạng thái xác minh','Wallet','hostSheet','payout')}${row('Kỳ phí và giao dịch','Xem hạn và chứng từ','CreditCard','hostSheet','fees')}</div>`));
const businesses=['Lưu trú','Ẩm thực','Trải nghiệm','Gói kết hợp','Đặc sản','Dịch vụ khác'];
const symbols=['Bed','ForkKnife','Mountains','Package','Basket','Plant'];
screens['h-services']=()=>screen(title('Dịch vụ','Chọn nhóm kinh doanh cần quản lý.')+actions(button('Tạo dịch vụ','go','h-editor',{icon:'Plus'}),button('Tìm nội dung','hostSheet','serviceFind',{style:'secondary'}))+
 section('Nội dung của hộ',`<div class="stack">${businesses.map((n,i)=>row(n,['Phòng và giá theo đêm','Thực đơn và giờ ăn','Hoạt động theo giờ','Nội dung và giá trọn gói','Giới thiệu và liên hệ','Thuê xe, hướng dẫn và dịch vụ khác'][i],symbols[i],'businessType',n)).join('')}</div>`)+
 section('Điều kiện hỗ trợ',row('Điểm phục vụ','Quản lý địa chỉ và vị trí','MapPin','go','h-content')+row('Đồ dùng phục vụ','Xem dụng cụ và phương tiện','Package','showCalendar','Lịch mở bán')));
screens['h-editor']=()=>{
 const selected=s.draftType,prod=selected==='Đặc sản',stay=selected==='Lưu trú',food=selected==='Ẩm thực';
 const modes=stay?['Theo đêm']:selected==='Gói kết hợp'?['Theo gói']:selected==='Dịch vụ khác'?['Theo giờ','Theo đơn vị','Theo chuyến']:['Theo người','Theo nhóm','Theo chuyến','Theo gói'];
 const defaultName=['Phòng tre hướng vườn','Bữa cơm nhà theo mùa','Dạo vườn vùng nước lợ','Gói một buổi','Mứt dừa dùng thử','Dịch vụ mới'][businesses.indexOf(selected)];
 return screen(title('Bạn muốn cung cấp gì?','Các câu hỏi thay đổi theo loại nội dung đã chọn.')+choice(businesses,selected,'draftType')+
 section('Thông tin khách sẽ thấy',field('Tên nội dung','serviceName',defaultName)+area('Mô tả và điều kiện','serviceDescription','Nói rõ khách sẽ nhận được gì')+selectField('Khách sẽ đến đâu?','meetingPlace',['Hiên bếp theo mùa','Điểm Vườn mát'],'Hiên bếp theo mùa')+field('Ảnh minh họa','serviceImage','','file'))+
 (prod?section('Thông tin sản phẩm',field('Thông tin liên hệ','productInfo','Liên hệ hộ để biết tình trạng cung cấp')):section('Giá và cách phục vụ',selectField('Bạn muốn tính giá theo gì?','priceMode',modes,modes[0])+field('Mức giá (đồng)','price','160000','number')+
 (food?selectField('Cách chọn món','mealMode',['Hộ lên món','Chọn theo thực đơn'],'Hộ lên món'):'')+
 (food&&s.form.mealMode==='Chọn theo thực đơn'?field('Món và lựa chọn thêm','menuName','Món theo thực đơn'):'')+
 field(stay?'Tối đa bao nhiêu người một phòng?':'Có thể phục vụ bao nhiêu khách?','capacity','12','number')+
 (stay?'':field('Thời lượng (phút)','duration','120','number'))))+
 actions(button('Xem lại nội dung','go','h-service-review'),button('Lưu bản nháp','saveDraft',null,{style:'secondary'})));
};
screens['h-service-review']=()=>screen(title('Xem lại trước khi gửi')+note('Xét duyệt thông tin công khai','Điều kiện nhận đặt sẽ được kiểm tra ở bước mở bán.')+
 section('Thông tin dịch vụ',box(infoLine('Loại',s.draftType)+infoLine('Tên',s.form.serviceName||'Dạo vườn vùng nước lợ')+infoLine('Điểm',s.form.meetingPlace||'Hiên bếp theo mùa')))+
 actions(button('Gửi xét duyệt','submitService'),button('Sửa nội dung','go','h-editor',{style:'secondary'})));
screens['h-service-detail']=()=>{
 const local=s.draftType==='Đặc sản';
 return screen(title(s.form.serviceName||'Dạo vườn vùng nước lợ',local?'Tiến độ công khai':'Tiến độ mở bán')+
 (s.changedDraft?note('Chờ Nếp. duyệt nội dung','Xem phiên bản đã gửi hoặc bổ sung theo ghi chú.','warn'):note('Đã duyệt nội dung',local?'Khách xem và liên hệ theo trạng thái công khai.':'Thiết lập lịch để khách thấy chỗ có thể đặt.','', 'CheckCircle'))+
 section('Điều kiện',`<div class="stack">${row('Thông tin và điểm phục vụ','Xem nội dung công khai','CheckCircle','go','h-editor')}${row('Phiên bản xét duyệt',s.changedDraft?'Đang chờ':'Đã duyệt','FileText','go','h-service-review')}${row('Điều kiện hợp tác','Kiểm tra quyền nhận khách','Wallet','go','h-cooperation')}${local?'':row('Giá, sức chứa và lịch','Mở lịch của đúng dịch vụ','CalendarDots','go','h-slot')}</div>`)+
 detail('Trạng thái cung cấp',actions(button('Tạm ngưng nhận khách','hostSheet','stop',{style:'secondary'}),button('Quản lý nội dung','go','h-services',{style:'secondary'}))),
 dock(local?'Hiển thị công khai':'Lịch mở bán',s.changedDraft?'Đang xem tình huống chờ duyệt':'Chọn bước cần thực hiện',button(local?'Xem nội dung':'Tạo lịch','go',local?'h-editor':'h-slot',{disabled:s.changedDraft&&!local})));
};
screens['h-calendar']=()=>{
 const opening=s.calendar==='Lịch mở bán';
 const dates=s.period==='Ngày'?['19/12']:s.period==='Tuần'?['14/12','15/12','16/12','17/12','18/12','19/12','20/12']:['Tuần 1','Tuần 2','Tuần 3','Tuần 4','Tuần 5'];
 return screen(title('Lịch',opening?'Khoảng và nguồn lực có thể nhận khách.':'Khách và công việc đã có lịch phục vụ.')+
 choice(['Lịch phục vụ','Lịch mở bán'],s.calendar,'showCalendar')+
 `<div class="location-row">${choice(['Ngày','Tuần','Tháng'],s.period,'period')}${iconButton('Lọc lịch','FunnelSimple','hostSheet','calendarFilter')}</div>`+
 `<div class="day-buttons">${dates.map(d=>`<button class="chip" type="button" aria-pressed="${(s.calendarDay||dates.at(-1))===d}" ${params('calendarDay',d)}>${esc(d)}</button>`).join('')}</div>`+
 section(opening?'Khung đang quản lý':'Lịch ngày '+(s.calendarDay||dates.at(-1)),opening?
 `<div class="stack">${row('Nhận khách 09:00 – 11:00','Dạo vườn vùng nước lợ · Còn 10 / 12 chỗ','Clock','go','h-service-detail')}${row('Phòng và khoảng có thể đặt','Điểm Vườn mát','Bed','go','h-services')}${row('Đồ dùng và lịch tạm ngưng','Thiết bị và thời gian không nhận khách','Package','hostSheet','blocked')}</div>`:
 `<div class="stack">${row('Khách đến 09:00','DC-000001 · Hiên bếp theo mùa · 2 khách','CalendarCheck','hostOrder','arrive')}${row('Khách đang ở','Điểm Vườn mát · Xem đơn phòng','Bed','hostOrder','service')}${row('Công việc sau phục vụ','Xem kết quả hạng mục','ClipboardText','hostOrder','complete')}</div>`)+
 actions(opening?button('Thêm lịch mở bán','go','h-slot',{icon:'Plus'}):button('Ghi đơn trực tiếp','directOrder',null,{style:'secondary'})));
};
screens['h-slot']=()=>screen(title('Thiết lập lịch mở bán','Dạo vườn vùng nước lợ · Hiên bếp theo mùa')+
 `<div class="grid2">${field('Ngày bắt đầu','slotStart','2026-12-19','date')}${field('Ngày kết thúc','slotEnd','2026-12-19','date')}${field('Giờ bắt đầu','slotHour','09:00','time')}${field('Giờ kết thúc','slotEndHour','11:00','time')}</div>`+
 field('Số khách có thể nhận','slotCapacity','12','number')+
 detail('Cách bán và đồ dùng',selectField('Phương thức','slotOffer',['Theo người','Theo nhóm'],'Theo người')+row('Đồ dùng phục vụ','Chọn khi hoạt động cần nguồn lực chung','Package','hostSheet','blocked'))+
 actions(button('Xem lại lịch','go','h-slot-review'),button('Lưu nháp','saveDraft',null,{style:'secondary'})));
screens['h-slot-review']=()=>screen(title('Xem lại lịch trước khi mở')+
 box(infoLine('Điểm','Hiên bếp theo mùa')+infoLine('Ngày',s.form.slotStart||'19/12/2026')+infoLine('Giờ',(s.form.slotHour||'09:00')+' → '+(s.form.slotEndHour||'11:00'))+infoLine('Số khách',s.form.slotCapacity||'12'))+
 `<div class="gap">${note('Kiểm tra lịch và sức chứa','Chỉ mở nhận đặt chỗ khi hệ thống xác nhận đủ điều kiện.')}</div>`+
 actions(button('Mở nhận đặt chỗ','openSlot'),button('Quay lại chỉnh','go','h-slot',{style:'secondary'})));
const orderGroups={
 'Cần xác nhận':['host','DC-000002 · Yêu cầu giữ chỗ','Khách chờ hộ phản hồi'],
 'Sắp phục vụ':['upcoming','DC-000001 · Đã xác nhận','19/12 · 09:00 · 2 khách'],
 'Đang phục vụ':['service','DC-000001 · Đang phục vụ','Hiên bếp theo mùa · 2 khách'],
 'Cần xử lý':['change','DC-000001 · Đề nghị đổi lịch','Khách đề nghị đổi ngày'],
 'Lịch sử':['done','DC-000001 · Đã hoàn thành','Xem kết quả và chứng từ']
};
screens['h-orders']=()=>{
 const [mode,name,sub]=orderGroups[s.hostGroup]||orderGroups['Cần xác nhận'];
 return screen(title('Đơn đặt','Xem đơn theo việc hộ cần làm.')+choice(Object.keys(orderGroups),s.hostGroup,'hostGroup')+
 actions(button('Bộ lọc','hostSheet','orderFilter',{style:'secondary',icon:'FunnelSimple'}),button('Ghi đơn trực tiếp','directOrder',null,{style:'secondary'}))+
 section(s.hostGroup,row(name,sub,'ClipboardText','hostOrder',mode))+
 section('Trao đổi cần phản hồi',row('Yêu cầu riêng','Mở yêu cầu hoặc phương án','ChatsCircle','go','h-requests')));
};
screens['h-order']=()=>{
 const [key,badge,,,due]=nep.orderStates.find(x=>x[0]===s.hostOrder)||nep.orderStates[0];
 const main=key==='host'?button('Xác nhận nhận khách','hostSheet','accept'):['arrive','service','complete'].includes(key)?button('Đón khách và kết quả','go','h-fulfill'):
 ['cancel','change','addon','dispute'].includes(key)?button('Mở việc cần xử lý','go','h-requests'):button('Xem lịch phục vụ','showCalendar','Lịch phục vụ');
 return screen(title('Chi tiết đơn hộ',key==='host'?'DC-000002 · Qua Nếp.':'DC-000001 · Qua Nếp.')+
 note(badge,key==='host'?'Hộ cần xác nhận hoặc từ chối.':key==='advance'||key==='balance'?'Đang chờ khách thanh toán.':'Việc tiếp theo theo điều kiện của đơn.',key==='host'?'warn':'')+
 section('Khách và buổi phục vụ',box(infoLine('Khách','Lan (demo) · 2 người')+infoLine('Đón lúc','19/12 · 09:00')+infoLine('Điểm','Hiên bếp theo mùa')+infoLine('Hạn liên quan',due)))+
 section('Hạng mục',row('Dạo vườn vùng nước lợ','2 người · Hiên bếp theo mùa','Mountains')+row('Phòng tre hướng vườn','Khi có trong đơn · Điểm Vườn mát','Bed'))+
 section('Tiền của đơn',box(infoLine('Nguồn tiền','Qua Nếp.')+infoLine('Giá trị',key==='host'?'480.000 đ':'920.000 đ')+link('Xem số tiền được nhận','go','h-money')))+
 detail('Điều chỉnh và chăm sóc khách',actions(key==='service'?button('Đề xuất bổ sung','hostSheet','supplement',{style:'secondary'}):'', ['upcoming','change'].includes(key)?button('Đổi lịch','go','h-requests',{style:'secondary'}):'', ['host','upcoming','cancel'].includes(key)?button('Hủy hoặc từ chối','hostSheet','reject',{style:'danger'}):''))+
 detail('Đối chiếu',actions(button('Xem chứng từ','go','h-statements',{style:'secondary'}),button('Sổ thu và hoàn tiền','go','h-direct',{style:'secondary'})))+
 selectField('Tình huống đơn trong bản thử','hostOrderScenario',nep.orderStates.map(x=>x[1]),badge)+button('Mở tình huống','hostOrderScenario',null,{style:'secondary'}),
 dock(badge,'Theo tiến trình đơn',main));
};
screens['h-fulfill']=()=>screen(title('Đón khách và kết quả','DC-000001 · Hiên bếp theo mùa')+
 (s.arrivalDone?note('Đã xác thực trong tình huống mẫu','Ghi kết quả từng hạng mục trước khi báo hoàn thành.','', 'CheckCircle'):
 note('Xác thực khách đến','Mã có hiệu lực theo giờ và điều kiện thanh toán của đơn.'))+
 (!s.arrivalDone?field('Mã khách đến gồm 8 chữ số','arrivalCode','','text')+actions(button('Xác thực mẫu','confirmArrival'),button('Tình huống khác','hostSheet','arrivalHelp',{style:'secondary'})):
 section('Kết quả hạng mục',selectField('Dạo vườn vùng nước lợ','result',['Đã phục vụ','Phục vụ một phần','Không phục vụ'],'Đã phục vụ')+
 area('Kết quả hoặc lý do','resultNote','Mô tả phần đã làm, phần còn thiếu')+actions(button('Lưu kết quả','saveOutcome'),button('Báo hoàn thành','hostSheet','complete',{style:'secondary'})))));
const manageGroups=[
 ['Tiền và kinh doanh','Tiền đã nhận, khoản chờ, công nợ và báo cáo','Wallet','h-money'],
 ['Hợp tác và gia hạn','Kỳ, phí và tài khoản nhận tiền','FileText','h-cooperation'],
 ['Hồ sơ và quảng bá','Hộ, điểm, bài viết và trang công khai','House','h-content'],
 ['Đánh giá và chăm sóc khách','Đánh giá, phản ánh và yêu cầu','ChatsCircle','h-feedback'],
 ['Voucher','Mã ưu đãi của hộ','Ticket','h-voucher'],
 ['Tài khoản và hỗ trợ','Cài đặt và trợ giúp','Gear','h-settings']
];
screens['h-manage']=()=>screen(title('Quản lý','Các việc quản lý kinh doanh của hộ.')+
 `<div class="stack">${manageGroups.map(([a,b,c,d])=>row(a,b,c,'go',d)).join('')}</div>`);
screens['h-money']=()=>{
 const platform=s.finance!=='Trực tiếp',direct=s.finance!=='Qua Nếp.';
 return screen(title('Tiền và kinh doanh','Vườn mát Cồn Chim')+choice(['Tổng hợp','Qua Nếp.','Trực tiếp'],s.finance,'financeMode')+
 `<div class="location-row">${link('Kỳ 01/12 – 16/12','moneyDate')}${link('Thời điểm báo cáo','moneyDate')}</div>`+
 (platform?`<div class="money-hero"><small>Qua Nếp. · Khoản đã nhận trong kỳ đã chọn</small><strong class="money-value">0 đ</strong><span>Đã nhận qua giải ngân trong mẫu</span></div>`:'')+
 (platform?section('Qua Nếp. · Số dư hiện tại',box(infoLine('Chờ phục vụ xong','920.000 đ')+infoLine('Đủ điều kiện giải ngân','0 đ')+infoLine('Công nợ hộ phải trả','0 đ')+link('Xem bảng kê và chứng từ','go','h-statements'))):'')+
 (direct?section('Trực tiếp',box(infoLine('Hộ ghi nhận đã thu trong kỳ','0 đ')+infoLine('Hộ ghi nhận đã hoàn trong kỳ','0 đ')+link('Mở sổ thu và hoàn tiền','go','h-direct'))):'')+
 section('Kết quả trong kỳ',box(infoLine('Doanh thu ghi nhận','Theo báo cáo và nguồn')+infoLine('Chi phí và phí nền tảng','Xem chi tiết theo kỳ')+link('Mở báo cáo','hostSheet','report')))+
 detail('Quyền hưởng, bù trừ và tranh chấp',`<p>Xem căn cứ, số dư và nghĩa vụ theo từng đơn.</p>${link('Mở công nợ và bù trừ','hostSheet','debt')}`));
};
screens['h-statements']=()=>screen(title('Bảng kê và chứng từ','Qua Nếp. · Theo ngày lập lệnh')+box(infoLine('Kỳ','01/12 – 16/12')+infoLine('Lệnh giải ngân','Chưa có trong mẫu')+link('Đổi khoảng ngày','moneyDate'))+
 section('Chứng từ theo đơn',row('DC-000001','Mã đơn và các khoản đã ghi nhận','FileText','hostSheet','statement')));
screens['h-direct']=()=>screen(title('Sổ thu và hoàn tiền','Giao dịch hộ trực tiếp ghi nhận.')+
 row('Đã thu trong kỳ','Lọc theo ngày giao dịch và mã đơn','HandCoins','moneyDate')+
 row('Cần hoàn và thực hoàn','Đối chiếu thỏa thuận theo đơn','ArrowsLeftRight','go','h-orders')+
 note('Nguồn tiền trực tiếp','Chọn đúng đơn và khoản thu hoặc hoàn. Các khoản qua Nếp. xem trong bảng kê riêng.')+
 actions(button('Tìm đơn để ghi tiền','go','h-orders'),button('Về trung tâm tiền','go','h-money',{style:'secondary'})));
screens['h-messages']=()=>screen(title('Tin nhắn của hộ','Trao đổi với khách liên quan tới dịch vụ hoặc đơn đang có.')+row('Lan (demo)','Điểm hẹn · Đơn DC-000001','ChatsCircle','go','h-thread')+section('Yêu cầu chính thức',row('Yêu cầu khách','Xem các đề nghị cần xử lý','ClipboardText','go','h-requests')));
screens['h-thread']=()=>screen(title('Trao đổi với khách','Lan (demo)')+row('Đơn DC-000001','Xem ngày giờ và hạng mục','Suitcase','hostOrder','upcoming')+section('Tin nhắn',box('<p><strong>Lan (demo)</strong><br>Mình muốn hỏi cách đến Hiên bếp.</p>'))+area('Tin nhắn','message','Nhập nội dung')+actions(button('Gửi tin nhắn','chatSend',null,{icon:'PaperPlaneTilt'}),button('Mở yêu cầu','go','h-requests',{style:'secondary'})));
screens['h-requests']=()=>screen(title('Yêu cầu khách','Trao đổi nghiệp vụ liên quan đơn hoặc dịch vụ.')+
 row('Đề nghị đổi lịch · DC-000001','Khách muốn chuyển ngày','ArrowsLeftRight','hostSheet','proposal')+
 row('Câu hỏi về bữa ăn','Khách hỏi món chay','ChatsCircle','hostSheet','reply')+
 row('Phản ánh và tranh chấp','Mở chi tiết để phản hồi','Question','go','h-feedback'));
screens['h-content']=()=>screen(title('Hồ sơ và quảng bá')+`<div class="stack">${row('Hồ sơ hộ và điểm','Chỉnh thông tin','House','go','h-profile')}${row('Trang khách nhìn thấy','Xem nội dung công khai','Compass','go','c-house')}${row('Bài viết địa phương','Câu chuyện và văn hóa','BookOpen','go','c-story')}${row('Quản lý ảnh','Ảnh bìa và thứ tự','Image','hostSheet','images')}</div>`);
screens['h-voucher']=()=>screen(title('Voucher của hộ')+empty('Chưa có mã trong tình huống mẫu','Xem điều kiện áp dụng theo quy tắc hiện có.','Ticket',button('Mở biểu mẫu mã ưu đãi','hostSheet','voucher')));
screens['h-feedback']=()=>screen(title('Đánh giá và chăm sóc khách')+row('Đánh giá của khách','Trả lời và theo dõi duyệt','Heart','hostSheet','reviews')+
 row('Phản ánh đang xử lý','Xem hạn và quyền phản hồi','WarningCircle','hostSheet','support')+
 row('Yêu cầu riêng','Các đề nghị liên quan đơn hoặc dịch vụ','ChatsCircle','go','h-requests'));
screens['h-settings']=()=>screen(title('Tài khoản và hỗ trợ')+`<div class="stack">${row('Hồ sơ cá nhân','Thông tin liên hệ','UserCircle','go','c-profile-edit')}${row('Tùy chọn thông báo','Chọn hiển thị nhắc việc','Bell','hostSheet','notice')}${row('Hướng dẫn nhận khách','Trợ giúp theo công việc','Question','go','h-onboard')}${row('Đăng xuất','Về trải nghiệm khách vãng lai','SignIn','signout')}</div>`);
act.hostScenario=()=>{const option=nep.hostStages.find(x=>x[1]===s.form.hostScenario);if(option)s.state=option[0];render({keep:true});};
act.saveDraft=()=>toast('Đã giữ nội dung trong phiên prototype.');
act.sendHostReview=()=>{s.state='pending';delete s.form.hostScenario;navigate('h-onboard');toast('Đang xem trạng thái chờ xét duyệt.');};
act.businessType=(value)=>{s.draftType=value;navigate('h-service-detail');};
act.draftType=(value)=>{s.draftType=value;delete s.form.priceMode;render({keep:true});};
act.submitService=()=>{s.changedDraft=true;navigate('h-service-detail');toast('Mở tình huống chờ Nếp. xét duyệt.');};
act.showCalendar=(value)=>{s.calendar=value;if(s.route==='h-calendar')render({keep:true});else navigate('h-calendar');};
act.period=(value)=>{s.period=value;s.calendarDay='';render({keep:true});};
act.calendarDay=(value)=>{s.calendarDay=value;render({keep:true});};
act.hostGroup=(value)=>{s.hostGroup=value;render({keep:true});};
act.hostOrder=(key)=>{s.hostOrder=key;delete s.form.hostOrderScenario;navigate('h-order');};
act.hostOrderScenario=()=>{const option=nep.orderStates.find(x=>x[1]===s.form.hostOrderScenario);if(option)act.hostOrder(option[0]);};
act.openSlot=()=>{
 const start=`${s.form.slotStart||'2026-12-19'}T${s.form.slotHour||'09:00'}`;
 const end=`${s.form.slotEnd||'2026-12-19'}T${s.form.slotEndHour||'11:00'}`;
 if(end<=start||Number(s.form.slotCapacity??12)<1){openSheet('Chưa thể mở lịch',note('Kiểm tra ngày giờ và sức chứa','Giờ kết thúc phải sau giờ bắt đầu và số khách phải lớn hơn 0.','danger')+button('Quay lại sửa','go','h-slot'));return;}
 s.calendar='Lịch mở bán';navigate('h-calendar');toast('Đã mở tình huống lịch đang nhận khách.');};
act.confirmArrival=()=>{if(!/^\d{8}$/.test(s.form.arrivalCode||'')){toast('Mã mẫu cần đủ 8 chữ số.');return;}s.arrivalDone=true;render();};
act.saveOutcome=()=>toast('Đã lưu kết quả trong tình huống thử.');
act.financeMode=(value)=>{s.finance=value;render({keep:true});};
act.moneyDate=()=>openSheet('Khoảng ngày',field('Từ ngày','moneyFrom','2026-12-01','date')+field('Đến ngày','moneyTo','2026-12-16','date')+button('Xem kỳ đã chọn','close'));
act.directOrder=()=>openSheet('Ghi đơn trực tiếp',field('Tên khách','directGuest')+field('Điện thoại','directPhone','','tel')+
 selectField('Nguồn khách','directSource',['Điện thoại','Khách đến trực tiếp','Nguồn khác'],'Điện thoại')+area('Nội dung đã thỏa thuận','directNote','Giờ, số khách và điều kiện')+button('Xem bước kiểm lịch','finishNotice','Đã mở bước kiểm lịch minh họa.'));
act.hostSheet=(key)=>{
 const model={
 accept:['Xác nhận nhận khách',note('DC-000002','Đọc lại khách, giờ, số người và điểm trước khi xác nhận.')+actions(button('Xác nhận','hostAccept'),button('Quay lại','close',null,{style:'secondary'}))],
 reject:['Từ chối hoặc hủy',area('Lý do','hostReject','Ghi lý do')+note('Kiểm tra điều kiện','Quyền hủy hoặc từ chối dựa trên trạng thái và giao dịch.','warn')+button('Quay lại chi tiết','close')],
 arrivalHelp:['Tình huống khi đến',row('Khách đến trễ','Xem ghi chú của khách','Clock')+row('Khách chưa đến','Kiểm tra ngưỡng ghi vắng','WarningCircle')+area('Ghi nhận','arrivalNote','Mô tả tình huống')],
 complete:['Báo hoàn thành',note('Kiểm kết quả từng hạng mục','Đơn còn điều chỉnh hoặc thiếu kết quả sẽ chưa thể báo hoàn thành.')+button('Xem trạng thái chờ khách','hostOrder','complete')],
 supplement:['Đề nghị bổ sung',field('Hạng mục có lịch','supplementItem')+field('Số khách','supplementCount','2','number')+note('Kiểm tra giá và lịch','Xem khoản chênh và bước khách chấp nhận trước khi cập nhật đơn.')],
 blocked:['Đồ dùng và lịch tạm ngưng',row('Thêm tạm ngưng','Chọn điểm và khoảng ảnh hưởng','Clock')+row('Thiết bị dùng chung','Số lượng và thời gian sử dụng','Package')],
 agreement:['Thỏa thuận hợp tác',note('Phiên bản đang dùng','Đọc điều kiện và quyền nhận đơn trước khi xác nhận.')],
 payout:['Tài khoản nhận tiền',note('Thông tin nhận tiền','Trạng thái xác minh do Nếp. trả về.')],
 fees:['Kỳ phí và giao dịch',selectField('Kỳ hợp tác','feeTerm',['Kỳ theo thông tin được cấp'],'Kỳ theo thông tin được cấp')+note('Mức và hạn thanh toán','Xem chính sách, chứng từ và trạng thái kỳ đang có.')],
 debt:['Công nợ và bù trừ',infoLine('Nguồn nghĩa vụ','Qua Nếp.')+note('Căn cứ theo đơn','Quyền xem, đồng ý và phản hồi theo nghiệp vụ hiện có.')],
 report:['Kết quả kinh doanh',infoLine('Doanh thu ghi nhận','Theo kỳ và nguồn')+infoLine('Dòng tiền trong kỳ','Theo các khoản đã ghi nhận trong kỳ')+link('Đổi kỳ','moneyDate')],
 statement:['Chứng từ',infoLine('Đơn','DC-000001')+infoLine('Nguồn','Qua Nếp.')+link('Xuất CSV minh họa','toast','Xuất CSV dùng chức năng hiện có khi triển khai.')],
 proposal:['Lập phương án đổi lịch',infoLine('Lịch cũ','19/12 · 09:00')+field('Lịch hộ đề xuất','hostProposalDate','2026-12-20','date')+button('Xem bước báo giá','finishNotice','Đã mở bước minh họa báo giá.')],
 reply:['Trả lời khách',area('Nội dung','hostMessage','Nhập câu trả lời')+button('Xem lại phản hồi','finishNotice','Đã chuyển bước minh họa.')],
 voucher:['Mã ưu đãi',field('Tên hoặc mã','voucherName')+note('Điều kiện áp dụng','Nguồn tài trợ và điều kiện dùng chính sách hiện có.')],
 images:['Quản lý ảnh',field('Chọn ảnh','hostMedia','','file')+row('Ảnh bìa','Chọn vị trí hiển thị','Image')],
 reviews:['Đánh giá của khách',empty('Chưa có đánh giá mới','Xem nhận xét cho các dịch vụ của hộ.','Heart')],
 support:['Phản ánh và tranh chấp',note('Ghi phản hồi theo quyền','Xem quyết định và mốc thời gian theo từng đơn.')],
 notice:['Tùy chọn thông báo','<label class="inline-check"><input type="checkbox" checked> Hiện số tin nhắn chưa đọc</label>'],
 stop:['Tạm ngưng nhận khách',note('Kiểm tra các cam kết đang có','Đơn đã xác nhận vẫn xem ở Lịch phục vụ.','warn')],
 serviceFind:['Tìm dịch vụ',field('Tên hoặc loại','hostQuery','','search')+button('Xem dịch vụ mẫu','go','h-service-detail')],
 orderFilter:['Lọc đơn',selectField('Nguồn','orderSource',['Mọi nguồn','Qua Nếp.','Trực tiếp'],'Mọi nguồn')+selectField('Điểm','orderPlace',['Tất cả','Hiên bếp theo mùa','Điểm Vườn mát'],'Tất cả')+field('Mã đơn hoặc dịch vụ','orderQuery','','search')+button('Áp dụng','finishNotice','Đã đóng bộ lọc của tình huống mẫu.')],
 calendarFilter:['Lọc lịch',selectField('Điểm','calendarFilter',['Tất cả','Hiên bếp theo mùa','Điểm Vườn mát'],'Tất cả')+selectField('Nguồn','calendarSource',['Mọi nguồn','Qua Nếp.','Trực tiếp'],'Mọi nguồn')+button('Áp dụng','close')]
 };
 if(model[key])openSheet(model[key][0],model[key][1]);
};
act.hostAccept=()=>{act.hostOrder('upcoming');closeSheet();toast('Đơn mẫu đã chuyển sang Sắp phục vụ.');};
document.addEventListener('change',(event)=>{
 if(event.target.id==='mealMode'&&s.route==='h-editor')render({keep:true});
});
