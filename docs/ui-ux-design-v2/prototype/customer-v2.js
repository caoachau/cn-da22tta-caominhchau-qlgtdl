const v2PlacePhoto=(p)=>`<img src="assets/${p.photo}" alt="" loading="lazy">`;
const houseCards=()=>`<div class="grid2">${Object.entries(houses).map(([id,h])=>`<article class="card"><button class="card-cover editorial-cover" ${params('homeHouse',id)}>${v2PlacePhoto(h)}<span class="card-copy"><strong>${esc(h.name)}</strong>${meta(h.where)}<small>${h.places.length} điểm phục vụ</small></span></button></article>`).join('')}</div>`;
screens['c-home']=()=>screen(`<div class="location-row">${link(s.locality,'locality')}${link('Bản đồ','go','c-map')}</div>${searchbar('Tìm hộ dân, dịch vụ hoặc địa điểm')}
 <section class="hero community"><img src="assets/eco.jpg" alt=""><div><small>Ảnh minh họa du lịch cộng đồng</small><h2>Một ngày cùng người địa phương</h2>${button('Gặp hộ dân','homeHouse','1',{icon:'ArrowRight'})}</div></section>
 ${section('Khám phá theo sở thích',`<div class="categories">${nep.categories.map(([n,g,k])=>`<button class="category" ${params('filter',k)}><span>${icon(g)}</span>${esc(n)}</button>`).join('')}</div>`)}
 ${s.signedIn?section('Chuyến đi của bạn',row('Ở vườn và dạo vùng nước lợ','Vườn mát Cồn Chim · 19/12, 09:00','CalendarCheck','customerOrder','1')):''}
 ${section('Gặp gỡ hộ dân',houseCards(),link('Xem thêm','filter','house'))}
 ${section('Ở và trải nghiệm',catalogView(['room','experience','food','package'].map(getItem)),link('Xem thêm','filter','all'))}
 ${section('Đặc sản và câu chuyện',catalogView([getItem('product')])+row('Một buổi làm quen nghề đan','Câu chuyện địa phương','BookOpen','go','c-story'))}`);
act.homeHouse=(id)=>{s.houseId=id;s.houseFilter='all';navigate('c-house');};
act.openPlace=(data)=>{[s.houseId,s.placeId]=data.split(':');navigate('c-place');};
const placeTile=(p,id)=>`<article class="card"><button class="card-cover editorial-cover" ${params('openPlace',id+':'+p.id)}>${v2PlacePhoto(p)}<span class="card-copy"><strong>${esc(p.name)}</strong><small>${esc(p.kind)}</small></span></button></article>`;
const selectText=(item)=>({stay:'Chọn ngày ở',food:'Chọn giờ ăn',experience:'Chọn lịch trải nghiệm',package:'Chọn lịch của gói'})[item.cat];
const serviceTile=(item)=>`<article class="service-tile"><img src="assets/${item.photo}" alt="" loading="lazy"><div>
 <p class="tight">${pill(item.type)}</p><h3>${esc(item.title)}</h3>${item.place?meta(item.place):meta(item.house,'House')}
 <p class="tight price">${esc(itemPrice(item))}</p><small>${esc(item.max?`${item.min||1}–${item.max} khách${item.duration?' · '+item.duration+' phút':''}`:'Giới thiệu và liên hệ')}</small></div>
 <div class="tile-buttons">${button('Xem chi tiết','item',item.id,{style:'secondary'})}${selectText(item)?button(selectText(item),'v2Pick',item.id):button('Liên hệ hộ','go','c-thread')}</div></article>`;
const houseCats=['all','stay','food','experience','package','product'];
screens['c-house']=()=>{
 const h=currentHouse();
 const selected=h.ids.map(getItem).filter(item=>s.houseFilter==='all'||s.houseFilter===item.cat);
 return screen(thumb(h.photo,`Ảnh minh họa ${h.name}`)+`<div class="heading-block">${meta(h.where)}${title(h.name,'Hộ dân · '+h.places.length+' điểm phục vụ')}</div>`+
 section('Chọn tại hộ',keyedChoices(houseCats,s.houseFilter,'houseCat')+`<div class="stack">${selected.map(serviceTile).join('')||empty('Chưa có nội dung trong nhóm này','Xem nhóm khác của cùng hộ.','Storefront')}</div>`)+
 section('Điểm phục vụ',`<div class="grid2">${h.places.map(p=>placeTile(p,s.houseId)).join('')}</div>`)+detail('Liên hệ và đánh giá',button('Nhắn tin','go','c-thread',{style:'secondary'})));
};
const baseResultsV2=resultsForFilter;
resultsForFilter=()=>{
 const query=s.query.trim().toLocaleLowerCase('vi');
 if(s.filter==='house')return !query||Object.values(houses).some(h=>h.name.toLocaleLowerCase('vi').includes(query))?houseCards():empty('Chưa tìm thấy hộ phù hợp','Thử tên khác.','MagnifyingGlass');
 if(['stay','food','experience','package'].includes(s.filter)){
  const rows=nep.catalog.filter(i=>i.cat===s.filter&&[i.title,i.house,i.place].some(t=>t.toLocaleLowerCase('vi').includes(query)));
  return rows.length?`<div class="stack">${rows.map(serviceTile).join('')}</div>`:empty('Chưa có kết quả phù hợp','Thử từ khóa khác.','MagnifyingGlass');
 }
 return baseResultsV2();
};
act.houseCat=(value)=>{s.houseFilter=value;render({keep:true});};
screens['c-place']=()=>{
 const h=currentHouse(),p=h.places.find(it=>it.id===s.placeId)||h.places[0];
 const items=h.ids.map(getItem).filter(i=>i.place===p.name);
 return screen(thumb(p.photo)+title(p.name,h.name)+meta(h.where)+actions(button('Xem hộ cung cấp','homeHouse',s.houseId),button('Bản đồ','go','c-map',{style:'secondary'}))+
 section('Phục vụ tại điểm này',items.map(serviceTile).join('')||empty('Chưa có dịch vụ hiển thị tại điểm này','Nhắn hộ để hỏi.','MapPin')));
};
const paintDetail=(id)=>{
 const item=getItem(id),call=selectText(item);
 const partner=houses[houseOf(item)];
 return screen(thumb(item.photo)+`<div class="heading-block">${pill(item.type)}${title(item.title,item.house)}${meta(item.place||partner.where)}</div>`+
 `<div class="price-band"><strong>${esc(itemPrice(item))}</strong><span>${esc(item.max?`${item.min||1}–${item.max} khách${item.duration?' · '+item.duration+' phút':''}`:'Giới thiệu đặc sản')}</span></div>`+
 box(`<strong>${esc(item.hours||'Liên hệ hộ để hỏi')}</strong><p>${esc(item.facts)}</p>`)+
 section('Hộ cung cấp',row(item.house,partner.where,'House','homeHouse',houseOf(item)))+
 detail('Điều kiện và địa điểm',`<p>${esc(item.place||'Hỏi hộ về nơi liên hệ.')}</p><p>${esc(item.facts)}</p>`)+
 actions(button(s.saved.has(id)?'Bỏ lưu':'Lưu','save',id,{style:'secondary',icon:'Heart'}),button('Hỏi hộ dân','go','c-thread',{style:'secondary'})),
 dock(itemPrice(item),item.type,button(call||'Liên hệ hộ',call?'v2Pick':'go',call?id:'c-thread')));
};
screens['c-room']=()=>paintDetail(getItem(s.item).cat==='stay'?s.item:'room');
screens['c-food']=()=>paintDetail('food');
screens['c-experience']=()=>paintDetail('experience');
screens['c-package']=()=>paintDetail('package');
screens['c-product']=()=>paintDetail('product');
act.v2Pick=(id)=>{s.editingLine='';s.count=s.suggestPeople||2;act.pick(id);};
const oldPick=act.pick;
act.pick=(id)=>{
 const i=getItem(id);
 if(!s.editingLine){
  delete s.form.serviceTime;delete s.form.serviceDate;
  if(i.id==='food')s.form.serviceTime='12:00 – 13:30';
  if(i.id==='package')s.form.serviceTime='15:00 – 17:00';
 }
 oldPick(id);
};
const oldAdd=act.add;
act.add=(id)=>{
 const item=getItem(id);
 const first=s.form.checkIn||s.days[0],last=s.form.checkOut||s.days[1];
 if(item.cat==='stay'&&last<=first){toast('Ngày trả phòng phải sau ngày nhận phòng.');return;}
 if(s.count>(item.max||8)||s.count<(item.min||1)){openSheet('Kiểm tra số khách',note('Số khách chưa phù hợp',`Từ ${item.min||1} đến ${item.max||8} khách.`,'warn')+button('Chỉnh số khách','v2Pick',id));return;}
 if(!s.editingLine)s.suggestPeople=s.count;
 oldAdd(id);s.editingLine='';
 s.quoteAccepted={};
};
act.editLine=(id)=>{
 const line=s.cart.find(i=>i.id===id);if(!line)return;
 s.editingLine=id;s.count=line.count;
 if(getItem(id).cat==='stay'){s.form.checkIn=line.dateStart;s.form.checkOut=line.dateEnd;}
 else{s.form.serviceDate=line.dateStart;s.form.serviceTime=line.time;}
 act.pick(id);
};
const removeLine=act.confirmDelete;
act.confirmDelete=(id)=>{s.quoteAccepted={};removeLine(id);};
const quoteV2={};
const groupWork={};
const totalFor=(lines)=>lines.reduce((sum,line)=>sum+lineTotal(line),0);
const terms=()=>`<ul class="detail-list"><li>Đối chiếu ngày, giờ, nơi đến và số người của từng hạng mục.</li><li>Mỗi hộ xác nhận và xử lý phần dịch vụ của mình. Sau khi gửi hợp lệ, hệ thống mới giữ chỗ theo hạn của đơn.</li></ul>`;
screens['c-cart']=()=>{
 const groups=cartGroups(),grand=[...groups.values()].reduce((all,lines)=>all+totalFor(lines),0);
 return screen(title('Giỏ đặt chỗ',`${s.cart.length} hạng mục · ${groups.size} hộ`)+
 (groups.size?`<div class="money-banner"><small>Tổng tạm tính của giỏ</small><strong>${cash(grand)}</strong><p>Gửi và xác nhận riêng theo từng hộ. Số này dùng để tham khảo.</p></div>`+
 [...groups].map(([h,lines])=>{
  const state=groupWork[h];
  return `<section class="section group"><h2>${esc(h)}</h2>${lines.map(cartLine).join('')}${infoLine('Tạm tính của hộ',cash(totalFor(lines)))}
  ${state==='unknown'?note('Chưa rõ kết quả gửi','Đối chiếu thao tác trước khi có thể gửi lại.','warn'):
    quoteV2[h]?note('Có báo giá mới','Mở phần kiểm tra để xem giá cũ, giá mới và xác nhận lại.','warn'):''}
  ${actions(state==='unknown'?button('Đối chiếu thao tác','reconcileCart',h):button('Kiểm tra và gửi','checkout',h),button('Chọn tiếp','homeHouse',houseOf(getItem(lines[0].id)),{style:'secondary'}))}</section>`;
 }).join(''):empty('Giỏ đang trống','Chọn phòng hoặc dịch vụ phù hợp để thêm.','ShoppingBag',button('Tiếp tục chọn','go','c-home')))+
 (s.sent.length?section('Đã gửi',s.sent.map(r=>row(r.house,r.code+' · Chờ hộ xác nhận','CheckCircle','openReceipt',r.code)).join('')):''));
};
function checkoutV2(h){
 const lines=cartGroups().get(h)||[],old=totalFor(lines),current=quoteV2[h],ready=!current||s.quoteAccepted?.[h];
 return note(h,'Xem rõ nội dung gửi cho hộ này. Một hộ nhận một yêu cầu.')+
 (current?box(infoLine('Tạm tính cũ',cash(old))+infoLine('Báo giá mới',cash(current))+infoLine('Chênh lệch',cash(current-old))+
 (!ready?button('Dùng báo giá mới','quoteAccept',h,{style:'secondary'}):pill('Đã chọn báo giá mới'))):
 box(infoLine('Tạm tính của hộ',cash(old))))+
 field('Tên liên hệ','contactName','Lan (demo)')+field('Số điện thoại','contactPhone','0900000000','tel')+
 detail('Mã ưu đãi',field('Voucher (nếu có)','voucher','')+button('Kiểm tra giá áp dụng','voucherQuote',h,{style:'secondary'}))+
 detail('Điều kiện đặt chỗ',terms())+
 `<label class="inline-check"><input type="checkbox" data-field="agreed" ${s.form.agreed&&ready?'checked':''} ${!ready?'disabled':''}> Tôi đã xem lịch, giá và điều kiện phục vụ.</label>`+
 button('Gửi yêu cầu giữ chỗ','submitV2',h,{full:true,disabled:!ready||!s.form.agreed})+
 detail('Tình huống dùng để duyệt thiết kế',actions(button('Mô phỏng đổi giá','quoteChanged',h,{style:'secondary'}),button('Gửi và mất phản hồi','simulateUnknown',h,{style:'secondary',disabled:!ready||!s.form.agreed})));
}
const openCheckout=(h)=>openSheet('Kiểm tra trước khi gửi',checkoutV2(h));
act.checkout=(h)=>{s.form.agreed=false;s.checkingHouse=h;openCheckout(h);};
document.addEventListener('change',(e)=>{
 if(e.target.dataset.field!=='agreed'||!sheet.open||!s.checkingHouse)return;
 const b=sheet.querySelector('[data-action="submitV2"]');
 if(b)b.disabled=!e.target.checked;
 const unknown=sheet.querySelector('[data-action="simulateUnknown"]');
 if(unknown)unknown.disabled=!e.target.checked;
});
act.quoteChanged=(h)=>{quoteV2[h]=totalFor(cartGroups().get(h)||[])+20000;s.quoteAccepted={};s.form.agreed=false;openCheckout(h);};
act.quoteAccept=(h)=>{s.quoteAccepted={...s.quoteAccepted,[h]:true};s.form.agreed=false;openCheckout(h);};
act.voucherQuote=(h)=>{s.form.agreed=false;openCheckout(h);toast('Đã yêu cầu đối chiếu mã trong tình huống minh họa. Xem lại điều kiện trước khi gửi.');};
act.simulateUnknown=(h)=>{if(!s.form.agreed)return;groupWork[h]='unknown';s.form.agreed=false;closeSheet();render({keep:true});};
act.reconcileCart=(h)=>openSheet('Đối chiếu thao tác',note('Chưa nhận được xác nhận','Trong ứng dụng, tra mã thao tác trước khi gửi lại. Thiết kế minh họa kết quả chưa ghi nhận.', 'warn')+
 button('Đã đối chiếu · kiểm tra lại','retryAfterRecovery',h));
act.retryAfterRecovery=(h)=>{delete groupWork[h];act.checkout(h);};
act.submitV2=(h)=>{
 if(!s.form.agreed||groupWork[h]==='unknown'||(quoteV2[h]&&!s.quoteAccepted?.[h]))return;
 if(s.form.contactPhone&&s.form.contactPhone.replace(/\D/g,'').length<8){openCheckout(h);toast('Kiểm tra số điện thoại liên hệ.');return;}
 const lines=cartGroups().get(h);if(!lines?.length)return;
 const code='MẪU-'+String(s.sent.length+1).padStart(2,'0');
 s.sent.push({house:h,code,lines,total:quoteV2[h]||totalFor(lines)});
 delete quoteV2[h];
 s.cart=s.cart.filter(l=>getItem(l.id).house!==h);
 s.form.agreed=false;
 navigate('c-receipt');
};
