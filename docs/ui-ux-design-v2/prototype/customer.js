const customerItemRoutes={room:'c-room',room2:'c-room',room3:'c-room',food:'c-food',experience:'c-experience',package:'c-package',product:'c-product',guide:'c-story'};
const catalogView=(items)=>`<div class="grid2">${items.map((item)=>`<article class="card">
  <button type="button" class="card-cover" aria-label="Xem ${esc(item.title)}" ${params('item',item.id)}>
    <img src="assets/${item.photo}" alt="">
    <span class="card-copy" style="display:block">
      ${pill(item.type)}<strong>${esc(item.title)}</strong>${meta(item.place)}
      <span class="price">${esc(itemPrice(item))}</span>
    </span>
  </button>
  <button type="button" class="iconbtn save" aria-label="${s.saved.has(item.id)?'Bỏ lưu':'Lưu'} ${esc(item.title)}" aria-pressed="${s.saved.has(item.id)}" ${params('save',item.id)}>${icon('Heart')}</button>
</article>`).join('')}</div>`;
const queryOptions=()=>['all',...nep.categories.filter(x=>x[2]!=='all').map(x=>x[2]),'house','place','story'];
const filterName=(id)=>nep.categories.find(x=>x[2]===id)?.[0]||({house:'Hộ dân',place:'Điểm phục vụ',story:'Câu chuyện'}[id]??'Tất cả');
const keyedChoices=(ids,active,action)=>`<div class="chips">${ids.map(id=>`<button class="chip" type="button" aria-pressed="${id===active}" ${params(action,id)}>${esc(filterName(id))}</button>`).join('')}</div>`;
const searchbar=(hint)=>`<button type="button" class="searchbox" ${params('go','c-search')}>${icon('MagnifyingGlass')}<span>${esc(hint)}</span>${icon('ArrowRight')}</button>`;
const activeTrip=()=>s.signedIn?row('Đơn DC-000001','19/12 · Đã xác nhận','CalendarCheck','orderMode','upcoming'):'';
screens['c-home']=()=>screen(`
 <div class="location-row">${link(s.locality,'locality')}${link('Bản đồ','go','c-map')}</div>
 ${searchbar('Tìm hộ dân, dịch vụ hoặc địa điểm')}
 <section class="hero"><img src="assets/pao_landscape.jpg" alt=""><div><h2>Đi gần hơn.<br>Hiểu nhiều hơn.</h2>${button('Khám phá địa phương','filter','all',{icon:'ArrowRight'})}</div></section>
 ${section('Bạn muốn trải nghiệm gì?',`<div class="categories">${nep.categories.map(([n,symbol,key])=>`<button type="button" class="category" ${params('filter',key)}><span>${icon(symbol)}</span>${esc(n)}</button>`).join('')}</div>`)}
 ${s.signedIn?section('Chuyến đi của bạn',activeTrip()):''}
 ${section('Gặp gỡ hộ dân',row('Vườn mát Cồn Chim','Cồn Chim, Trà Vinh · 2 điểm phục vụ','House','go','c-house')+row('Hiên bếp theo mùa','Điểm phục vụ · Cồn Chim','MapPin','go','c-place'),link('Xem thêm','filter','house'))}
 ${section('Ở và trải nghiệm',catalogView([getItem('room'),getItem('experience'),getItem('food'),getItem('package')]),link('Xem thêm','filter','all'))}
 ${section('Đặc sản',catalogView([getItem('product')]),link('Xem thêm','filter','product'))}
 ${section('Câu chuyện địa phương',row('Một buổi làm quen nghề đan','Câu chuyện và văn hóa địa phương','BookOpen','go','c-story'))}
`);
function resultsForFilter(){
 const phrase=s.query.trim().toLocaleLowerCase('vi');
 const list=nep.catalog.filter(x=>x.cat!=='story'&&
 (s.filter==='all'||x.cat===s.filter)&&(!phrase||[x.title,x.house,x.place].some(v=>v.toLocaleLowerCase('vi').includes(phrase))));
 if(s.filter==='house')return !phrase||'vườn mát cồn chim nhà ven gió'.includes(phrase)?row('Vườn mát Cồn Chim','Cồn Chim, Trà Vinh','House','go','c-house'):empty('Chưa tìm thấy hộ phù hợp','Thử một tên khác.','MagnifyingGlass');
 if(s.filter==='place')return !phrase||'hiên bếp theo mùa cồn chim'.includes(phrase)?row('Hiên bếp theo mùa','Vườn mát Cồn Chim','MapPin','go','c-place'):empty('Chưa tìm thấy điểm phù hợp','Thử một tên khác.','MagnifyingGlass');
 if(s.filter==='story')return row('Một buổi làm quen nghề đan','Câu chuyện địa phương','BookOpen','go','c-story');
 if(s.filter==='rental')return empty('Chưa có dịch vụ thuê xe phù hợp','Thử đổi địa phương hoặc điều kiện tìm kiếm.','Bicycle',button('Xóa bộ lọc','filter','all',{style:'secondary'}));
 if(s.filter==='guide')return empty('Chưa có hướng dẫn phù hợp','Danh mục này chỉ hiển thị dịch vụ hướng dẫn.','PersonSimpleWalk',button('Xem tất cả dịch vụ','filter','all',{style:'secondary'}));
 return list.length?catalogView(list):empty('Chưa có kết quả phù hợp','Đổi từ khóa hoặc bỏ bớt bộ lọc.','MagnifyingGlass',button('Xóa bộ lọc','resetSearch'));
}
function resultHeader(mapMode){
 return title(mapMode?'Bản đồ kết quả':'Tìm kiếm',s.locality)+
 field('Tìm theo hộ, điểm hoặc dịch vụ','searchQuery',s.query,'search')+
 actions(button('Tìm','searchApply',mapMode?'c-map':'c-search',{icon:'MagnifyingGlass'}),button('Bộ lọc','filters',null,{style:'secondary',icon:'FunnelSimple'}),button(mapMode?'Danh sách':'Bản đồ','go',mapMode?'c-search':'c-map',{style:'secondary',icon:mapMode?'ListBullets':'MapTrifold'}))+
 keyedChoices(queryOptions(),s.filter,'filterMode');
}
screens['c-search']=()=>screen(resultHeader(false)+resultsForFilter());
screens['c-map']=()=>screen(resultHeader(true)+(s.filter==='rental'||s.filter==='guide'?resultsForFilter():`<div class="map" aria-label="Minh họa vị trí trên bản đồ">
 ${button('Cồn Chim','go','c-house',{icon:'MapPin'})}${button('Hiên bếp','go','c-place',{style:'secondary',icon:'MapPin'})}<span>Sơ đồ vị trí minh họa</span>
 </div>${section('Các điểm trong vùng xem',resultsForFilter())}`));
screens['c-house']=()=>screen(thumb('eco.jpg','Cảnh vườn minh họa')+`<div class="heading-block">${pill('Hộ dân')}<h1 tabindex="-1">Vườn mát Cồn Chim</h1>${meta('Cồn Chim, Trà Vinh')}<p class="tight">Ở nhà vườn, dùng bữa theo mùa và đi dạo cùng người địa phương.</p></div>`+
 actions(button('Xem dịch vụ','jump','house-list'),button('Nhắn tin','go','c-thread',{style:'secondary'}))+
 section('Điểm đón khách',row('Điểm Vườn mát','Khu lưu trú','MapPin','go','c-place')+row('Hiên bếp theo mùa','Bữa ăn, trải nghiệm và gói','MapPin','go','c-place'))+
 `<div id="house-list">${section('Chọn thêm tại hộ',`<div class="stack">${['room','room2','experience','food','package'].map(id=>{
  const i=getItem(id);
  return `<div class="box">${row(i.title,i.place+' · '+itemPrice(i),i.cat==='stay'?'Bed':'Package','item',i.id)}${actions(button(i.cat==='stay'?'Chọn ngày ở':i.cat==='food'?'Chọn giờ ăn':'Chọn lịch trải nghiệm','pick',i.id,{style:'secondary'}))}</div>`;
 }).join('')}</div>`)}</div>`+
 detail('Giới thiệu và đánh giá',`<p>Địa chỉ cụ thể và hướng dẫn đến điểm phục vụ nằm trên mỗi dịch vụ. Đánh giá đã kiểm duyệt hiển thị khi có dữ liệu.</p>`));
screens['c-place']=()=>screen(thumb('woodhouse.jpg','Không gian điểm phục vụ minh họa')+
 `<div class="heading-block">${pill('Điểm phục vụ')}<h1 tabindex="-1">Hiên bếp theo mùa</h1>${meta('Vườn mát Cồn Chim · Trà Vinh')}<p>Điểm đón của bữa ăn và hoạt động. Kiểm tra địa chỉ hẹn trên từng hạng mục đã đặt.</p></div>`+
 actions(button('Xem bản đồ','go','c-map',{style:'secondary'}),button('Xem hộ cung cấp','go','c-house'))+
 section('Tại điểm này',catalogView([getItem('food'),getItem('experience'),getItem('package')])));
function detailItem(id){
 const item=getItem(id),bookable=['stay','food','experience','package'].includes(item.cat);
 const callLabel=({stay:'Chọn ngày ở',food:'Chọn giờ ăn',experience:'Chọn lịch trải nghiệm',package:'Chọn lịch của gói'})[item.cat]||'Liên hệ hộ';
 const main=button(callLabel,bookable?'pick':'go',bookable?id:'c-thread');
 const high={
 stay:row('Tối đa 4 khách','Ngày nhận và trả phòng hiển thị khi chọn lịch','Bed'),
 food:row('Hộ lên món theo mùa','Số người, khung ăn và ghi chú ăn uống','ForkKnife'),
 experience:row('2 giờ · Theo người','Đến điểm đón trước giờ ghi trên đơn','Clock'),
 package:row('Giá trọn gói','Xem mô tả hạng mục đi kèm và số người phù hợp','Package'),
 product:row('Giới thiệu đặc sản','Liên hệ hộ để biết tình trạng cung cấp','Basket')
 }[item.cat];
 return screen(thumb(item.photo,`Hình minh họa ${item.title}`)+`<div class="heading-block">${pill(item.type)}<h1 tabindex="-1">${esc(item.title)}</h1>${meta(item.place+' · Trà Vinh')}<p class="price">${esc(itemPrice(item))}</p></div>`+
 high+section('Hộ cung cấp',row(item.house,'Xem các dịch vụ cùng hộ','House','go','c-house'))+
 detail(item.cat==='food'?'Thực đơn và lưu ý':'Điều kiện phục vụ',`<ul class="detail-list"><li>${esc(item.tag)}.</li><li>${item.cat==='food'?'Gửi ghi chú dị ứng. Hỏi hộ khi cần xác nhận nguyên liệu.':'Kiểm tra giờ và điều kiện trên giá đã báo trước khi gửi.'}</li></ul>`)+
 detail('Thông tin điểm hẹn',`<p>${esc(item.place)} · Trà Vinh</p>${link('Xem điểm phục vụ','go','c-place')}`)+
 actions(button(s.saved.has(id)?'Bỏ lưu':'Lưu','save',id,{style:'secondary',icon:'Heart'}),button('Hỏi hộ dân','go','c-thread',{style:'secondary'})),dock(itemPrice(item),item.type,main));
}
screens['c-room']=()=>detailItem(getItem(s.item).cat==='stay'?s.item:'room');
screens['c-food']=()=>detailItem('food');
screens['c-experience']=()=>detailItem('experience');
screens['c-package']=()=>detailItem('package');
screens['c-product']=()=>detailItem('product');
screens['c-rental']=()=>screen(title('Thuê xe',s.locality)+empty('Chưa có xe phù hợp','Danh mục này sẽ hiện dịch vụ cho thuê khi có đúng dữ liệu.','Bicycle',button('Đổi địa phương','locality')));
screens['c-guide']=()=>screen(title('Hướng dẫn',s.locality)+empty('Chưa có dịch vụ hướng dẫn','Hãy thử một địa phương khác hoặc hỏi hộ nếu cần gợi ý.','PersonSimpleWalk',button('Liên hệ hộ','go','c-thread',{style:'secondary'})));
screens['c-story']=()=>screen(thumb('craft.jpg','Nghề đan minh họa')+title('Một buổi làm quen nghề đan','Câu chuyện địa phương')+`<p>Tìm hiểu câu chuyện nghề và cách người địa phương gìn giữ kỹ năng qua các thế hệ.</p>`+link('Xem hộ và điểm phục vụ','go','c-house'));
screens['c-bookmarks']=()=>screen(title('Đã lưu','Những nơi và dịch vụ bạn muốn xem lại.')+(s.saved.size?catalogView([...s.saved].map(getItem)):empty('Chưa có mục đã lưu','Bấm biểu tượng trái tim ở thẻ hoặc chi tiết dịch vụ.','Heart',button('Khám phá','go','c-home'))));
function amountSelector(label,minus,plus,value){
 return `<div class="quantity"><strong>${esc(label)}</strong><div class="actions tight">${iconButton('Giảm '+label,'Minus',minus)}<b class="amount">${value}</b>${iconButton('Tăng '+label,'Plus',plus)}</div></div>`;
}
function pickerView(){
 const i=getItem(s.item),room=i.cat==='stay';
 const name=room?'Chọn ngày ở':i.cat==='food'?'Chọn giờ ăn':i.cat==='package'?'Chọn lịch của gói':'Chọn lịch trải nghiệm';
 const days=room?`<div class="grid2">${field('Nhận phòng','checkIn',s.days[0],'date')}${field('Trả phòng','checkOut',s.days[1],'date')}</div>`:
 field('Ngày phục vụ','serviceDate',s.days[0],'date')+selectField('Khung giờ','serviceTime',['09:00 – 11:00','12:00 – 13:30','15:00 – 17:00'],i.cat==='food'?'12:00 – 13:30':'09:00 – 11:00');
 return title(name,i.title)+days+amountSelector('Số khách','minus','plus',s.count)+
 (i.cat==='food'?area('Lưu ý ăn uống','diet','Dị ứng hoặc cần món chay'):'' )+
 note('Giá theo '+(i.unit||'hạng mục'),'Nếp. kiểm tra lại giá và tình trạng khi bạn vào giỏ. Chỉ gửi yêu cầu mới bắt đầu giữ chỗ.')+
 actions(button('Thêm vào giỏ','add',i.id),button('Quay lại','back',null,{style:'secondary'}));
}
screens['c-pick']=()=>screen(pickerView());
function cartGroups(){
 const groups=new Map();
 for(const line of s.cart){
  const item=getItem(line.id);
  if(!groups.has(item.house))groups.set(item.house,[]);
  groups.get(item.house).push(line);
 }
 return groups;
}
function lineTotal(line){
 const i=getItem(line.id);
 if(i.cat==='stay'){
  const days=Math.round((Date.parse(line.dateEnd)-Date.parse(line.dateStart))/864e5)||1;
  return i.cost*Math.max(1,days);
 }
 return i.cost*(i.unit==='người'?line.count:1);
}
function cartLine(line){
 const item=getItem(line.id);
 return `<div class="line"><div><b>${esc(item.title)}</b><small style="display:block">${esc(item.place)} · ${esc(line.dateStart)} ${line.dateEnd?'→ '+esc(line.dateEnd):' · '+esc(line.time)} · ${line.count} khách</small><small>${esc(itemPrice(item))}</small><p class="tight price">${cash(lineTotal(line))}</p></div><div class="tile-actions">${iconButton(`Sửa ${item.title}`,'PencilSimple','editLine',line.id)}${iconButton(`Xóa ${item.title}`,'Trash','deleteLine',line.id)}</div></div>`;
}
screens['c-cart']=()=>{
 const groups=cartGroups();
 return screen(title('Giỏ đặt chỗ','Kiểm tra lịch, giá và điều kiện trước khi gửi.')+(!s.cart.length?
 empty('Giỏ đang trống','Chọn phòng hoặc dịch vụ để thêm.','ShoppingBag',button('Tiếp tục chọn','go','c-home')) :
 note(groups.size>1?'Mỗi hộ nhận một đơn riêng':'Gửi yêu cầu cho từng hộ', 'Các hạng mục vẫn ở giỏ cho đến khi gửi thành công. Chỗ chỉ được giữ sau khi hệ thống nhận yêu cầu.')+
 [...groups].map(([house,lines])=>`<div class="section group"><h2>${esc(house)}</h2>${lines.map(cartLine).join('')}${infoLine('Tổng tạm tính',cash(lines.reduce((t,line)=>t+lineTotal(line),0)))}
 ${s.invalidGroup===house?note('Giá hoặc lịch cần kiểm tra lại','Mở kiểm tra để xem giá mới trước khi gửi.','warn'):''}
 ${actions(button('Kiểm tra và gửi','checkout',house),button('Chọn tiếp','go','c-house',{style:'secondary'}))}</div>`).join('')+
 detail('Thông tin liên hệ mặc định','<p>Lan (demo). Xem và sửa trên bước xác nhận gửi nếu cần.</p>'))+
 (s.sent.length?section('Đã gửi trong lượt này',s.sent.map(g=>row(g.house,g.code+' · Chờ hộ xác nhận','CheckCircle','go','c-receipt')).join('')):''));
};
function checkoutBody(house) {
 const lines=cartGroups().get(house)||[];
 return `<div class="stack">${note(house,'Giữ chỗ theo hạn hệ thống trả về. Đây là minh họa thao tác.')}${infoLine('Tổng tạm tính',cash(lines.reduce((all,i)=>all+lineTotal(i),0)))}</div>`+
 field('Tên liên hệ','contactName','Lan (demo)')+field('Số điện thoại','contactPhone','0900000000','tel')+
 detail('Voucher và điều kiện',field('Mã voucher nếu có','voucher','')+`<p>Kiểm lại các điều kiện, thời gian và khoản cần thanh toán của từng hạng mục.</p>`)+
 `<label class="inline-check"><input type="checkbox" data-field="agreed" ${s.form.agreed?'checked':''}> Tôi đã kiểm lịch, giá và điều kiện phục vụ.</label>`+
 actions(button('Gửi yêu cầu giữ chỗ','sendHold',house),button('Kiểm tra lại giá','quote',house,{style:'secondary'}));
}
screens['c-receipt']=()=>screen(title('Kết quả gửi yêu cầu','Mỗi hộ xử lý đơn thuộc phần phục vụ của mình.')+
 (s.sent.length?s.sent.map(x=>box(`${pill('Đã gửi','', 'Check')}<h2 class="tight">${esc(x.code)}</h2><p>${esc(x.house)} · Chờ hộ xác nhận</p>${link('Mở chi tiết đơn','openReceipt',x.code)}`)).join(''):box(`${pill('Kết quả minh họa')}<h2 class="tight">DC-000001</h2><p>Vườn mát Cồn Chim · Chờ hộ xác nhận</p>`))+
 section('Nhóm chưa gửi',s.cart.length?row(`${cartGroups().size} hộ còn hạng mục trong giỏ`,'Kiểm lại lịch trước khi gửi','ShoppingBag','go','c-cart'):empty('Giỏ không còn nhóm chờ gửi','Theo dõi đơn đã gửi trong Chuyến đi.','Suitcase',button('Mở Chuyến đi','go','c-trips'))));
const customerOrderBase=()=>`<div class="stack">${infoLine('Mã đơn',s.activeOrder?.code||'DC-000001')}${infoLine('Hộ cung cấp',s.activeOrder?.house||'Vườn mát Cồn Chim')}${infoLine('Thời gian',s.activeOrder?.lines[0]?.dateStart||'19/12 · 09:00')}${infoLine('Số khách',s.activeOrder?.lines.length?'Theo từng hạng mục':'2 người')}${infoLine('Tổng đơn',cash(s.activeOrder?.total??920000))}</div>`;
screens['c-trips']=()=>screen(title('Chuyến đi','Đơn, lịch và các việc cần xử lý.')+
 (!s.signedIn?empty('Đăng nhập để xem chuyến đi','Các đơn và yêu cầu nằm ở đây sau khi đăng nhập.','Suitcase',button('Đăng nhập','go','c-signin')):
 `<section class="well"><div class="section-head"><h2>Cần xử lý</h2>${pill('1 việc','warn','Clock')}</div>${row('Xem phương án đổi lịch','DC-000001 · Hạn xem trên đề nghị','ArrowsLeftRight','orderMode','change')}</section>`+
 `<div class="gap">${field('Tìm tên dịch vụ, tên hộ, mã đơn','tripQuery',s.tripQuery,'search')}</div>`+
 actions(button('Tìm','tripSearch',null,{icon:'MagnifyingGlass'}),button('Tất cả đơn','tripAll',null,{style:'secondary',icon:'FunnelSimple'}))+
 choice(['Sắp tới','Đang đi','Lịch sử'],s.trip,'setTrip')+
 ((s.tripQuery&&!('DC-000001 vườn mát cồn chim dạo vườn vùng nước lợ'.includes(s.tripQuery.toLocaleLowerCase('vi'))))?
 empty('Chưa tìm thấy đơn','Kiểm tra mã hoặc đổi nhóm trạng thái.','Suitcase'):
 row('DC-000001 · Vườn mát Cồn Chim',s.trip==='Lịch sử'?'Đã hoàn thành · 2 khách':s.trip==='Đang đi'?'Đang phục vụ · 2 khách':'19/12, 09:00 · 2 khách','Suitcase','orderMode',s.trip==='Lịch sử'?'done':s.trip==='Đang đi'?'service':'upcoming'))));
function showOrder(){
 const entry=nep.orderStates.find(i=>i[0]===s.order)||nep.orderStates[0];
 const [key,badge,owner,cta,due,short]=entry;
 return screen(title('Chi tiết đơn',s.activeOrder?s.activeOrder.code+' · '+s.activeOrder.house:'DC-000001 · Vườn mát Cồn Chim')+note(badge,owner,['cancel','expired','dispute'].includes(key)?'warn':'','Clock')+
 `<div class="gap">${pill('Hành động hiện tại')}<p class="tight"><strong>${esc(due)}</strong></p><p class="tight muted">${esc(short)}</p></div>`+
 section('Lịch đã thỏa thuận',box(customerOrderBase()))+
 section('Thanh toán và hoàn tiền',box(infoLine('Tổng đơn',cash(s.activeOrder?.total??920000))+infoLine('Trạng thái thanh toán',key==='advance'||key==='balance'?'Còn khoản phải trả':'Xem giao dịch đã ghi nhận')+link('Mở chứng từ','orderAction','statement')))+
 detail('Hạng mục, điểm hẹn và điều kiện',(s.activeOrder?s.activeOrder.lines.map(cartLine).join('').replace(/<div class="tile-actions">.*?<\/div>/gs,''):`<p>Phòng tre hướng vườn và dự kiến bữa ăn tại Hiên bếp. Xem lịch và ghi chú của từng hạng mục trên đơn.</p>`))+
 detail('Lịch sử, phản ánh và trao đổi',actions(button('Gửi phản ánh','go','c-issue',{style:'secondary'}),button('Nhắn tin','go','c-thread',{style:'secondary'}),['upcoming','balance'].includes(key)?button('Đề nghị đổi ngày / giờ','orderAction','requestChange',{style:'secondary'}):'', ['host','advance','balance','upcoming'].includes(key)?button('Yêu cầu hủy','orderAction','cancelRequest',{style:'secondary'}):''))+
 selectField('Xem tình huống khác trong prototype','orderScenario',nep.orderStates.map(x=>x[1]),badge)+button('Mở tình huống đã chọn','orderScenario',null,{style:'secondary'}),
 dock(badge,owner,button(cta,'orderAction',key)));
}
screens['c-order']=showOrder;
screens['c-messages']=()=>screen(title('Tin nhắn','Trao đổi với hộ dân và mở lại các yêu cầu.')+choice(['Tin nhắn','Yêu cầu'],s.inbox,'setInbox')+
 (!s.signedIn?empty('Đăng nhập để nhắn tin','Bạn có thể xem công khai thông tin hộ.','ChatsCircle',button('Đăng nhập','go','c-signin')):
  s.inbox==='Yêu cầu'?row('Phương án đổi lịch','DC-000001 · Cần xem trước hạn','ArrowsLeftRight','orderMode','change'):row('Vườn mát Cồn Chim','Hẹn gặp tại Hiên bếp · Đơn DC-000001','ChatsCircle','go','c-thread')));
screens['c-thread']=()=>screen(title('Vườn mát Cồn Chim','Cuộc trò chuyện')+row('Đơn DC-000001','Xem ngày giờ và việc cần xử lý','Suitcase','orderMode','upcoming')+
 section('Trao đổi với hộ',box(`<p><strong>Hộ dân</strong><br>Nhà mình sẽ hướng dẫn đường đến Hiên bếp trước buổi trải nghiệm.</p>`))+
 detail('Thao tác cho đơn',actions(button('Đề nghị đổi lịch','orderAction','requestChange',{style:'secondary'}),button('Gửi yêu cầu riêng','inquiry',null,{style:'secondary'})))+
 area('Tin nhắn','message','Nhập nội dung')+actions(button('Gửi tin nhắn','chatSend',null,{icon:'PaperPlaneTilt'}),button('Ảnh đính kèm','toast','Xem bố cục đính kèm trong đặc tả.',{style:'secondary',icon:'Image'})));
screens['c-profile']=()=>screen(title('Cá nhân',s.signedIn?'Lan (demo)':'Khách vãng lai')+
 (s.signedIn?row('Hồ sơ của tôi','Sửa tên và số điện thoại','UserCircle','go','c-profile-edit'):actions(button('Đăng nhập','go','c-signin'),button('Tạo tài khoản','go','c-register',{style:'secondary'})))+
 section('Tài khoản và hỗ trợ',`<div class="stack">${row('Đăng ký trở thành hộ dân','Xem bước chuẩn bị và hồ sơ','House','startOnboard')}${row('Phản ánh và hỗ trợ','Gửi hoặc xem xử lý','Question','go','c-issue')}${row('Cài đặt tài khoản','Thông tin đăng nhập và bảo mật hiện có','Gear','accountSettings')}${s.signedIn?row('Đăng xuất','Xem trải nghiệm khách vãng lai','SignIn','signout'):''}</div>`));
screens['c-profile-edit']=()=>screen(title('Chỉnh hồ sơ khách')+field('Họ và tên','profileName','Lan (demo)')+field('Số điện thoại','profilePhone','0900000000','tel')+
 infoLine('Email đăng nhập','khach1.nepdemo@example.invalid')+actions(button('Lưu thông tin','profileSave'),button('Quay lại','go','c-profile',{style:'secondary'})));
screens['c-signin']=()=>screen(title('Đăng nhập','Xem chuyến đi và gửi yêu cầu cho hộ.')+field('Email','email','','email')+field('Mật khẩu','password','','password')+
 actions(button('Tiếp tục với hồ sơ mẫu','signIn'),button('Tạo tài khoản','go','c-register',{style:'secondary'})));
screens['c-register']=()=>screen(title('Tạo tài khoản')+field('Tên hiển thị','registerName')+field('Email','registerEmail','','email')+field('Mật khẩu','registerPassword','','password')+
 actions(button('Xem tiếp trong thiết kế thử','signIn'),button('Đăng nhập','go','c-signin',{style:'secondary'})));
screens['c-alerts']=()=>screen(title('Thông báo')+
 row('Phương án đổi lịch đã sẵn sàng','DC-000001 · Cần đối chiếu phương án','Bell','orderMode','change')+
 row('Chuyến đi đã xác nhận','DC-000001 · 19/12','CalendarCheck','orderMode','upcoming'));
screens['c-issue']=()=>screen(title('Phản ánh và hỗ trợ','Đơn DC-000001 · Vườn mát Cồn Chim')+
 selectField('Bạn cần hỗ trợ về',['issueKind'].join(''),['Phục vụ','Đổi hoặc hủy','Thanh toán','Khác'],'Phục vụ')+
 area('Mô tả vấn đề','issueText','Cho Nếp. biết chuyện gì đã xảy ra')+
 actions(button('Xem lại phản ánh','issueReview'),button('Về đơn','orderMode','upcoming',{style:'secondary'})));
screens['c-empty']=()=>screen(title('Đã lưu')+empty('Chưa có mục đã lưu','Bấm biểu tượng trái tim để tìm lại dễ dàng.','Heart',button('Khám phá','go','c-home')));
screens['c-error']=()=>screen(title('Chưa tải được dữ liệu')+note('Kết nối bị gián đoạn','Giữ bộ lọc của bạn. Thử tải lại hoặc quay về màn trước.','danger')+actions(button('Thử tải lại','go','c-search',{icon:'ArrowClockwise'}),button('Quay lại','back',null,{style:'secondary'})));
screens['c-loading']=()=>screen(title('Đang tải kết quả')+'<div aria-busy="true" class="box" role="status"><span>Đang lấy thông tin từ Nếp.</span><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>');
act.jump=(id)=>document.getElementById(id)?.scrollIntoView({block:'start'});
act.filter=(id)=>{s.filter=id;navigate('c-search');};
act.filterMode=(id)=>{s.filter=id;render({keep:true});};
act.resetSearch=()=>{s.query='';s.form.searchQuery='';s.filter='all';render();};
act.searchApply=(destination)=>{s.query=s.form.searchQuery??s.query;navigate(destination);};
act.locality=()=>openSheet('Chọn địa phương',selectField('Khu vực','newLocality',['Trà Vinh','Cả nước'],s.locality)+button('Dùng khu vực này','localityApply'));
act.localityApply=()=>{s.locality=s.form.newLocality??s.locality;closeSheet();render({keep:true});};
act.filters=()=>openSheet('Bộ lọc tìm kiếm',selectField('Nhóm nội dung','filterNew',queryOptions().map(filterName),filterName(s.filter))+
 selectField('Sắp xếp','filterSort',['Phù hợp','Mới nhất'],'Phù hợp')+
 actions(button('Áp dụng','applyFilters'),button('Đặt lại','resetFilters',null,{style:'secondary'})));
act.applyFilters=()=>{s.filter=queryOptions().find(id=>filterName(id)===s.form.filterNew)||s.filter;closeSheet();render({keep:true});};
act.resetFilters=()=>{delete s.form.filterNew;delete s.form.filterSort;s.filter='all';closeSheet();render();};
act.item=(id)=>{s.oldSource=s.route;s.item=id;navigate(customerItemRoutes[id]||'c-home');};
act.save=(id,control)=>{
 const wasSaved=s.saved.has(id);
 if(wasSaved)s.saved.delete(id);else s.saved.add(id);
 const pressed=String(!wasSaved);
 if(control.classList.contains('save')&&s.route!=='c-bookmarks'){
  control.setAttribute('aria-pressed',pressed);
  control.setAttribute('aria-label',`${wasSaved?'Lưu':'Bỏ lưu'} ${getItem(id).title}`);
 }else{
  render({keep:true});
  node.querySelector(`[data-action="save"][data-value="${id}"]`)?.focus({preventScroll:true});
 }
 toast(wasSaved?'Đã bỏ lưu.':'Đã lưu để xem lại.');
};
act.pick=(id)=>{
 const source=s.route;
 s.item=id;s.pickOrigin=['c-room','c-experience','c-food','c-package'].includes(source)?s.oldSource:source;
 if(!['c-home','c-search','c-house','c-place','c-bookmarks','c-map','c-cart'].includes(s.pickOrigin))s.pickOrigin='c-house';
 if($('.view'))scrollOffsets.set(source,$('.view').scrollTop);
 openSheet(getItem(id).type,pickerView());
};
act.minus=()=>{s.count=Math.max(1,s.count-1);if(sheet.open)openSheet(getItem(s.item).type,pickerView());else render({keep:true});sheet.querySelector('[data-action="minus"]')?.focus();};
act.plus=()=>{s.count=Math.min(8,s.count+1);if(sheet.open)openSheet(getItem(s.item).type,pickerView());else render({keep:true});sheet.querySelector('[data-action="plus"]')?.focus();};
act.add=(id)=>{
 const item=getItem(id);
 if(item.cat==='stay'&&Date.parse(s.form.checkOut??s.days[1])<=Date.parse(s.form.checkIn??s.days[0])){toast('Ngày trả phòng phải sau ngày nhận phòng.');return;}
 const line={id,count:s.count,dateStart:item.cat==='stay'?(s.form.checkIn??s.days[0]):(s.form.serviceDate??s.days[0]),
   dateEnd:item.cat==='stay'?(s.form.checkOut??s.days[1]):'',time:s.form.serviceTime||'09:00 – 11:00'};
 if(item.cat==='stay')s.days=[line.dateStart,line.dateEnd];
 s.cart=s.cart.filter(i=>i.id!==id);s.cart.push(line);
 render({keep:true});
 openSheet('Đã thêm vào giỏ',note(item.title,`${item.place} · ${line.count} khách. Bạn có thể chọn thêm ở ${item.house}.`)+
 actions(button('Tiếp tục chọn dịch vụ','continueAdding'),button('Xem giỏ đặt chỗ','go','c-cart',{style:'secondary'})));
};
act.continueAdding=()=>{closeSheet();if(s.pickOrigin===s.route){render({keep:true});return;}navigate(s.pickOrigin,{restore:true});};
act.deleteLine=(id)=>openSheet('Bỏ hạng mục khỏi giỏ',`<p>${esc(getItem(id).title)}</p>`+actions(button('Bỏ hạng mục','confirmDelete',id,{style:'danger'}),button('Giữ lại','close',null,{style:'secondary'})));
act.confirmDelete=(id)=>{s.cart=s.cart.filter((line)=>line.id!==id);closeSheet();render({keep:true});};
act.editLine=(id)=>{s.count=s.cart.find(l=>l.id===id)?.count||s.count;act.pick(id);};
act.checkout=(house)=>{s.form.agreed=false;openSheet('Kiểm tra và gửi yêu cầu',checkoutBody(house));};
act.quote=(house)=>{s.invalidGroup='';toast(`Đã xem lại giá của ${house}.`);openSheet('Kiểm tra và gửi yêu cầu',checkoutBody(house));};
act.sendHold=(house)=>{
 if(!s.form.agreed){toast('Hãy xác nhận đã kiểm tra lịch, giá và điều kiện.');sheet.querySelector('[data-field="agreed"]')?.focus();return;}
 if(s.form.contactPhone&&s.form.contactPhone.replace(/\D/g,'').length<8){toast('Kiểm tra lại số điện thoại liên hệ.');return;}
 if(s.invalidGroup===house){toast('Kiểm tra lại giá trước khi gửi.');return;}
 const code=`DC-00000${s.sent.length+1}`;
 const lines=cartGroups().get(house)||[];
 s.sent.push({house,code,lines,total:lines.reduce((sum,line)=>sum+lineTotal(line),0)});s.cart=s.cart.filter(line=>getItem(line.id).house!==house);s.checked=true;
 if(cartGroups().size)s.invalidGroup=[...cartGroups().keys()][0];
 navigate('c-receipt');toast('Đã chuyển tới kết quả minh họa.');
};
act.tripSearch=()=>{s.tripQuery=s.form.tripQuery??'';render({keep:true});};
act.setTrip=(value)=>{s.trip=value;render({keep:true});};
act.tripAll=()=>openSheet('Bộ lọc đơn đặt',choice(['Sắp tới','Đang đi','Lịch sử'],s.trip,'tripAllChoice')+button('Xem tất cả','clearTrip'));
act.tripAllChoice=(value)=>{s.trip=value;closeSheet();render({keep:true});};
act.clearTrip=()=>{s.trip='Tất cả';s.tripQuery='';s.form.tripQuery='';closeSheet();render({keep:true});};
act.openReceipt=(code)=>{s.activeOrder=s.sent.find(item=>item.code===code);s.order='host';delete s.form.orderScenario;navigate('c-order');};
act.orderMode=(value)=>{s.activeOrder=null;s.order=value;delete s.form.orderScenario;navigate('c-order');};
act.orderScenario=()=>{const chosen=nep.orderStates.find(x=>x[1]===s.form.orderScenario);if(chosen)act.orderMode(chosen[0]);};
act.orderAction=(key)=>{
 const forms={
  change:['Phương án đổi lịch',infoLine('Lịch đã cam kết','19/12, 09:00')+infoLine('Hộ đề xuất','20/12, 09:00')+infoLine('Thay đổi giá','0 đ')+note('Kiểm tra trước khi đồng ý','Cam kết cũ có hiệu lực đến khi phương án được chấp nhận.')+actions(button('Đồng ý phương án','orderConfirm','upcoming'),button('Xem lại','close',null,{style:'secondary'}))],
  complete:['Xác nhận kết quả',note('Kiểm tra hạng mục đã phục vụ','Gửi phản ánh nếu còn điểm cần giải quyết.')+actions(button('Xác nhận hoàn thành','orderConfirm','done'),button('Gửi phản ánh','go','c-issue',{style:'secondary'}))],
  addon:['Đề nghị bổ sung',infoLine('Hạng mục mới','Bữa ăn theo mùa')+infoLine('Khoản chênh','290.000 đ')+button('Xem điều kiện thanh toán','orderAction','balance')],
  advance:['Thông tin thanh toán',infoLine('Số tiền theo đơn','Xem số được yêu cầu')+note('Thanh toán minh họa','Mã, số tiền và hạn chỉ hiện nếu phiên giao dịch còn dùng được.')],
  balance:['Thông tin thanh toán',infoLine('Khoản còn lại','Xem số tiền trên đơn')+note('Kiểm tra hạn thanh toán','Đối chiếu mã và số tiền trước khi chuyển.')],
  arrive:['Mã khách đến',box('<strong class="money-value">•••• ••••</strong><p>Mã hiển thị theo quyền và thời điểm của đơn.</p>')],
  refund:['Tiến độ hoàn',infoLine('Khoản cần hoàn','Theo quyết định')+infoLine('Khoản đã hoàn','Theo giao dịch')],
  refunded:['Chứng từ hoàn tiền',infoLine('Giao dịch','Đã ghi nhận')+infoLine('Thời điểm','Theo chứng từ')],
  done:['Viết đánh giá',selectField('Điểm đánh giá','rating',['5 sao','4 sao','3 sao','2 sao','1 sao'],'5 sao')+area('Ý kiến','reviewText','Chia sẻ trải nghiệm')+button('Gửi đánh giá','finishNotice','Đã mở bước gửi đánh giá trong thiết kế thử.')],
  requestChange:['Đề nghị đổi ngày / giờ',area('Ngày giờ mong muốn và lý do','changeReason','Ví dụ 20/12, 09:00')+button('Gửi đề nghị','orderConfirm','change')],
  cancelRequest:['Yêu cầu hủy',area('Lý do','cancelReason','Mô tả ngắn')+note('Chờ hộ xử lý yêu cầu','Các quyền lợi và khoản tiền theo điều kiện của đơn.','warn')+button('Xác nhận gửi yêu cầu','orderConfirm','cancel',{style:'danger'})],
  statement:['Chứng từ',infoLine('Mã đơn',s.activeOrder?.code||'DC-000001')+infoLine('Tổng đơn',cash(s.activeOrder?.total??920000))+link('Xuất CSV minh họa','toast','Xuất CSV dùng chức năng hiện có khi triển khai.')],
  expired:['Hết hạn giữ chỗ',note('Chọn lại lịch nếu còn chỗ','Giá và số chỗ có thể đã đổi.')+button('Tìm lịch khác','go','c-search')]
 };
 const pair=forms[key]||([(['dispute','cancel','cancelled'].includes(key)?'Theo dõi xử lý':'Thông tin chuyến đi'),note('DC-000001','Trạng thái chi tiết hiển thị theo đơn và thông tin từ Nếp.')+button('Mở hỗ trợ','go','c-issue',{style:'secondary'})]);
 openSheet(pair[0],pair[1]);
};
act.orderConfirm=(key)=>{act.orderMode(key);closeSheet();toast('Đã chuyển sang tình huống tiếp theo của thiết kế thử.');};
act.finishNotice=(message)=>{closeSheet();toast(message);};
act.setInbox=(value)=>{s.inbox=value;render({keep:true});};
act.inquiry=()=>openSheet('Gửi yêu cầu cho hộ',area('Yêu cầu','requestText','Ghi điều cần hỏi')+button('Xem lại yêu cầu','finishNotice','Đã chuyển bước minh họa.'));
act.chatSend=()=>{if(!s.form.message?.trim()){toast('Nhập tin nhắn trước khi gửi.');return;}s.form.message='';render({keep:true});toast('Tin nhắn minh họa đã được gửi trong prototype.');};
act.issueReview=()=>openSheet('Xem lại phản ánh',note('DC-000001',s.form.issueText||'Thêm mô tả trước khi gửi phản ánh.')+button('Đóng','close'));
act.profileSave=()=>{navigate('c-profile');toast('Đã lưu bản xem thử.');};
act.accountSettings=()=>openSheet('Cài đặt tài khoản',row('Đổi mật khẩu','Sử dụng thông tin đăng nhập hiện có','ShieldCheck')+button('Đóng','close'));
act.signIn=()=>{s.signedIn=true;navigate('c-profile');toast('Đang xem hồ sơ mẫu.');};
act.startOnboard=()=>{s.state='apply';delete s.form.hostScenario;navigate('h-onboard');};
act.signout=()=>{s.signedIn=false;navigate('c-home');};
