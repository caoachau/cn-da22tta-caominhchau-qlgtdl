const stageNames=Object.fromEntries(nep.orderStates.map(row=>[row[0],row[1]]));
Object.assign(stageNames,{partial:'Phục vụ một phần',late:'Khách báo đến trễ',noShow:'Khách chưa đến',completedRefund:'Đã hoàn thành · Chờ hoàn một phần'});
const orderIdTag=(o)=>`<span class="order-ref">${esc(o.code)}</span>`;
function recordCard(o,role){
 const action=role==='host'?'houseOrder':'customerOrder';
 return row(o.name,`${role==='host'?o.partner:houses[o.owner]?.name||o.house} · ${formatDay(o.date)} ${o.time} · ${o.people||'Theo hạng mục'} khách · ${stageNames[o.state]} · ${o.code}`,'Suitcase',action,o.id);
}
const classifyTrip=(o)=>['done','cancelled','expired','refund','refunded'].includes(o.state)?'Lịch sử':['service','arrive','partial','late','noShow','complete'].includes(o.state)?'Đang đi':'Sắp tới';
screens['c-trips']=()=>screen(title('Chuyến đi','Lịch, đơn đã gửi và việc của bạn.')+
 (!s.signedIn?empty('Đăng nhập để xem chuyến đi','Các đơn và yêu cầu nằm ở đây sau khi đăng nhập.','Suitcase',button('Đăng nhập','go','c-signin')):
 section('Cần xử lý',recordCard(recordsV2[2],'customer'))+
 `<div class="gap">${field('Tìm dịch vụ, hộ hoặc mã đơn','tripQuery',s.tripQuery,'search')}</div>`+
 actions(button('Tìm','tripSearch',null,{icon:'MagnifyingGlass'}))+
 choice(['Sắp tới','Đang đi','Lịch sử','Tất cả'],s.trip,'setTrip')+
 `<div class="stack">${recordsV2.filter(o=>(s.trip==='Tất cả'||s.trip===classifyTrip(o))&&(!s.tripQuery||[o.name,o.code,houses[o.owner]?.name].join(' ').toLocaleLowerCase('vi').includes(s.tripQuery.toLocaleLowerCase('vi').trim()))).map(o=>recordCard(o,'customer')).join('')||empty('Chưa có chuyến phù hợp','Chọn nhóm khác hoặc đổi từ khóa.','Suitcase')}</div>`));
screens['c-alerts']=()=>screen(title('Thông báo')+recordCard(recordsV2[2],'customer')+recordCard(recordsV2[0],'customer'));
screens['c-thread']=()=>screen(title(houses[selectedOrder()?.owner]?.name||'Vườn mát Cồn Chim','Cuộc trò chuyện')+
 recordCard(selectedOrder()||recordsV2[0],'customer')+
 section('Trao đổi',box('<p>Hộ dân: Nhà mình sẽ hướng dẫn đường đến đúng điểm đón trước buổi trải nghiệm.</p>'))+
 area('Tin nhắn','message','Nhập nội dung')+actions(button('Gửi tin nhắn','chatSend',null,{icon:'PaperPlaneTilt'}),button('Gửi yêu cầu chính thức','inquiry',null,{style:'secondary'})));
function serviceItems(o,mode){
 return `<div class="stack">${o.items.map((id,index)=>{
  const item=getItem(id);
  const completed=mode==='done'||mode==='completedRefund'||mode==='complete'||mode==='partial';
  const status=completed?(mode==='partial'&&index===0?'Đã phục vụ một phần':'Đã phục vụ'):
   mode==='service'&&index===0?'Đang phục vụ':'Theo lịch cam kết';
  return box(`<strong>${esc(item.title)}</strong>${item.place?meta(item.place):''}<p class="tight">${pill(status,mode==='partial'&&index===0?'warn':'')}</p>${mode==='partial'&&index===0?'<small>Đã hướng dẫn phần đầu. Còn thiếu phần đi dạo ở đoạn cuối.</small>':''}`);
 }).join('')}</div>`;
}
function orderInfo(o,role){
 return `<div class="order-identity">${orderIdTag(o)}<h1 tabindex="-1">${esc(o.name)}</h1>${meta(role==='host'?o.partner:houses[o.owner]?.name||o.house,'Users')}
 ${meta(`${formatDay(o.date)} · ${o.time} · ${o.people||'Theo hạng mục'} khách`,'CalendarBlank')}</div>`;
}
function moneyStats(o,key){
 const paid=key==='advance'?0:key==='balance'?Math.round(o.total*0.30):o.paid;
 const next=key==='advance'?(o.due||Math.round(o.total*0.30)):key==='balance'?o.total-paid:0;
 return box(infoLine('Tổng đơn',cash(o.total))+infoLine('Đã thanh toán',cash(paid))+infoLine('Còn phải thanh toán',cash(o.total-paid))+
 (next&&next!==o.total-paid?infoLine('Cần trả đợt này',cash(next)):'')+
 (next?infoLine('Hạn của khoản này',key==='advance'?'20:00 · 17/12/2026':'18:00 · 18/12/2026'):''));
}
const beforeAfter=(o)=>`<div class="grid2">${box(`<small>Lịch đang cam kết</small><strong class="block">${formatDay(o.date)} · ${o.time}</strong>`)}${box(`<small>Lịch hộ đề xuất</small><strong class="block">${formatDay(plusDay(o.date,1))} · ${o.time}</strong>`)}</div>`;
function casePanel(o,k,role){
 if(['advance','balance'].includes(k))return section(role==='host'?'Khách cần thanh toán':'Thanh toán',moneyStats(o,k)+
   note(role==='host'?'Đang chờ khách':'Thanh toán theo hạn trên đơn',role==='host'?'Hộ tiếp tục xem lịch đã cam kết và trạng thái giao dịch.':'Đối chiếu số tiền, mã và hạn khi mở hướng dẫn.'));
 if(k==='change')return section('Phương án đổi lịch',beforeAfter(o)+box(infoLine('Chênh theo báo giá mẫu','120.000 đ')+infoLine('Hạn trả lời','20:00 · 18/12/2026')+
   '<p>Lịch cũ hiện cùng phương án. Lịch mới áp dụng khi đủ xác nhận và điều kiện thanh toán.</p>'));
 if(k==='addon')return section('Đề nghị bổ sung',box(infoLine('Hạng mục mới','Bữa cơm nhà theo mùa')+ infoLine('Khoản chênh','290.000 đ')+
   infoLine('Hạn','12:00 · 19/12/2026')+'<p>Bữa ăn chỉ được đưa vào cam kết nếu khách đồng ý và hoàn tất điều kiện. Các hạng mục đã có giữ nguyên.</p>'));
 if(['refund','refunded','completedRefund'].includes(k)){
  const refunded=k==='refunded'?180000:60000;
  return (k==='completedRefund'?section('Kết quả phục vụ',serviceItems(o,'done')):'')+
   section('Hoàn tiền',box(infoLine('Được duyệt hoàn',cash(180000))+infoLine('Đã hoàn',cash(refunded))+infoLine('Còn phải hoàn',cash(180000-refunded))));
 }
 if(['done','service','complete','partial'].includes(k))return section('Kết quả từng hạng mục',serviceItems(o,k));
 if(['cancelled','expired','cancel'].includes(k))return section('Thông tin xử lý',note(stageNames[k],k==='cancel'?'Chờ hộ xử lý đề nghị. Chỗ được giữ theo trạng thái của hệ thống.':k==='expired'?'Yêu cầu giữ chỗ đã hết hạn. Chọn lại ngày nếu muốn đặt tiếp.':'Đơn đã kết thúc. Xem điều kiện và khoản hoàn nếu có.','warn'));
 if(k==='dispute')return section('Theo dõi tranh chấp',note('Nếp. đang xem xét','Hạn phản hồi và người cần xử lý lấy từ yêu cầu. Có thể đọc lại hạng mục và minh chứng.','warn'));
 if(k==='late'||k==='noShow')return section('Tình huống đến',note(stageNames[k],k==='late'?'Khách báo trễ. Kiểm tra điểm hẹn và khả năng phục vụ.':'Kiểm ngưỡng ghi vắng và điều kiện trước khi gửi.','warn')+serviceItems(o,'upcoming'));
 if(k==='host')return section('Kiểm khả năng phục vụ',note('Khách đang chờ hộ trả lời','Xem giờ, số khách, điểm và hạng mục. Kết quả giữ chỗ chưa phải xác nhận nhận khách.')+serviceItems(o,'upcoming'));
 return section(k==='arrive'?'Xác thực khi đến':'Điểm hẹn và lịch phục vụ',serviceItems(o,'upcoming'));
}
const variantKeys=['host','advance','balance','upcoming','arrive','service','partial','late','noShow','complete','done','cancel','cancelled','expired','refund','refunded','change','addon','dispute','completedRefund'];
act.v2Variant=(k)=>{s.variant=k;render({keep:false});};
function actualAction(o,key,role){
 if(role==='host'){
  if(key==='host')return actions(button('Xác nhận nhận khách','v2OrderAction','accept'),button('Từ chối','v2OrderAction','reject',{style:'secondary'}));
  if(['arrive','service','partial','late','noShow','complete'].includes(key))return button(key==='arrive'?'Xác thực khách đến':key==='noShow'?'Kiểm tra điều kiện ghi vắng':'Ghi kết quả từng hạng mục','v2OrderAction',key);
  if(['change','addon','cancel','dispute'].includes(key))return button('Mở đề nghị','v2OrderAction',key);
  return button('Xem hạng mục','v2OrderAction','summary',{style:'secondary'});
 }
 if(['advance','balance'].includes(key))return button('Xem hướng dẫn thanh toán','v2OrderAction',key);
 if(key==='arrive')return button('Xem mã khách đến','v2OrderAction',key);
 if(key==='done')return button('Viết đánh giá','v2OrderAction',key);
 if(key==='complete')return button('Xác nhận kết quả','v2OrderAction',key);
 if(['change','addon','refund','refunded','completedRefund','dispute','cancel'].includes(key))return button('Xem thông tin và điều kiện','v2OrderAction',key);
 return button('Xem hạng mục','v2OrderAction','summary',{style:'secondary'});
}
function orderForView(role){
 let o=selectedOrder()||recordsV2[0];
 if(role==='customer'&&s.activeOrder)o={id:'preview-'+s.activeOrder.code,code:s.activeOrder.code,name:'Yêu cầu giữ chỗ mẫu',house:s.activeOrder.house,date:s.activeOrder.lines[0].dateStart,time:'Theo mục',items:s.activeOrder.lines.map(v=>v.id),total:s.activeOrder.total,paid:0,state:'host',partner:'Lan (demo)'};
 if(role==='host'&&o.owner!=='1')o=recordsV2[0];
 return o;
}
function orderDesign(role){
 const o=orderForView(role),k=s.variant||o.state;
 const work={
  host:role==='host'?'Hộ cần xác nhận':'Hộ đang xem yêu cầu',
  advance:role==='host'?'Chờ khách thanh toán trước':'Bạn cần thanh toán trước',
  balance:role==='host'?'Chờ khách trả phần còn lại':'Bạn cần thanh toán phần còn lại',
  change:'Phương án báo hạn và điều kiện trên đơn',addon:'Khoản bổ sung cần được chấp nhận theo quyền',
  complete:'Xem hiệu lực và người đã xác nhận',dispute:'Theo dõi phản hồi của Nếp.',
  completedRefund:'Kết quả phục vụ và tiền hoàn theo hai tiến trình'
 };
 return screen(orderInfo(o,role)+note(stageNames[k],work[k]||'Thông tin cập nhật theo tình huống đang xem.', ['host','advance','balance','expired','cancel','noShow','dispute'].includes(k)?'warn':'')+
 casePanel(o,k,role)+actions(actualAction(o,k,role))+
 (['upcoming','host','arrive','service','done','cancelled','expired','change','addon'].includes(k)?detail('Thanh toán và chứng từ',moneyStats(o,k)):'')+
 detail('Trao đổi và hỗ trợ',actions(button('Tin nhắn','go',role==='host'?'h-thread':'c-thread',{style:'secondary'})))+
 detail('Tình huống dùng để duyệt thiết kế',`<div class="stack">${variantKeys.map(v=>button(stageNames[v],'v2Variant',v,{style:'secondary'})).join('')}</div>`));
}
screens['c-order']=()=>orderDesign('customer');
screens['h-order']=()=>orderDesign('host');
const oldReceipt=act.openReceipt;
act.openReceipt=(code)=>{s.variant='';oldReceipt(code);};
act.customerOrder=(id)=>{s.variant='';s.activeOrder=null;openSameOrder(id,'customer');};
act.houseOrder=(id)=>{s.variant='';openSameOrder(id,'host');};
act.v2OrderAction=(k)=>{
 const role=getRole(),o=orderForView(role);
 if(k==='accept'||k==='reject'){
  const accept=k==='accept';
  openSheet(accept?'Xác nhận nhận khách':'Từ chối nhận khách',orderInfo(o,role)+
  (accept?note('Đối chiếu ngày, giờ và hạng mục','Kiểm khả năng phục vụ trước khi xác nhận.'):area('Lý do từ chối','rejectReason','Nêu rõ lý do cho khách'))+
  actions(button(accept?'Xác nhận':'Gửi lý do','v2Decision',k,{style:accept?'':'danger'}),button('Quay lại đơn','close',null,{style:'secondary'})));return;
 }
 if(role==='host'&&['service','partial','late','noShow','complete','arrive'].includes(k)){
  openSheet(stageNames[k],orderInfo(o,role)+(k==='arrive'?field('Mã gồm 8 chữ số','checkInCode',''):'')+
   (k==='late'||k==='noShow'?note('Kiểm điều kiện của đơn','Xem mốc cho phép và nhập minh chứng nếu cần.')+area('Ghi nhận','visitNote','Nêu tình huống'):
   o.items.map(id=>selectField(getItem(id).title,'result-'+id,['Chưa ghi nhận','Đã phục vụ','Phục vụ một phần','Không phục vụ'],'Chưa ghi nhận')).join('')+
   area('Phần đã phục vụ và lý do nếu còn thiếu','serveResult','Diễn giải kết quả'))+button('Xem lại ghi nhận','finishNotice','Đã xem bước ghi nhận trong bản thiết kế.'));return;
 }
 const confirm=role==='customer'&&['change','addon','complete'].includes(k)?button('Xem lại trước khi xác nhận','v2ConfirmCustomer',k):'';
 openSheet(stageNames[k]||'Hạng mục đơn',casePanel(o,k,role)+confirm+button('Đóng','close',null,{style:'secondary'}));
};
act.v2ConfirmCustomer=(k)=>openSheet('Xác nhận thao tác',note(stageNames[k],'Kiểm lịch, kết quả và khoản tiền trước khi xác nhận.')+
 actions(button('Xác nhận','finishNotice','Đã xem bước xác nhận trong thiết kế.'),button('Quay lại','v2OrderAction',k,{style:'secondary'})));
act.v2Decision=(k)=>{
 if(k==='reject'&&!s.form.rejectReason?.trim()){toast('Nhập lý do từ chối.');return;}
 const o=selectedOrder();if(!o||o.owner!=='1')return;
 o.state=k==='accept'?'upcoming':'cancelled';s.variant='';
 closeSheet();render();toast(`${o.code} · Tình huống thiết kế đã cập nhật.`);
};
