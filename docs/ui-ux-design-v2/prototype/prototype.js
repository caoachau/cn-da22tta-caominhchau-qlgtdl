"use strict";
const $ = (selector) => document.querySelector(selector);
const node = $('#device');
const sheet = $('#sheet');
const picker = $('#screen-picker');
const names = Object.fromEntries([...nep.customer, ...nep.host]);
const scrollOffsets = new Map();
const routeHistory = [];
const s = {
  route: 'c-home', previous: '', filter: 'all', query: '', locality: 'Trà Vinh', saved: new Set(), cart: [],
  item: 'room', count: 2, days: ['2026-12-19','2026-12-20'], serviceTime:'09:00', pickOrigin: 'c-house',
  trip: 'Sắp tới', tripQuery:'', order:'upcoming', state:'active', hostGroup:'Cần xác nhận', hostOrder:'host',
  calendar: 'Lịch phục vụ', period: 'Tuần', finance: 'Tổng hợp', draftType: 'Trải nghiệm', sent: [], checked: false,
  selectedGroup: '', invalidGroup:'', signedIn: true, decision:'', inbox:'Tin nhắn', changedDraft:false, arrivalDone:false,
  oldSource:'Khám phá', checkoutStep:'', quantities: {}, form: {}, wire: false
};
const customerTabs=[['c-home','Compass','Khám phá'],['c-bookmarks','Heart','Đã lưu'],['c-trips','Suitcase','Chuyến đi'],['c-messages','ChatsCircle','Tin nhắn'],['c-profile','UserCircle','Cá nhân']];
const hostTabs=[['h-home','House','Tổng quan'],['h-orders','ClipboardText','Đơn đặt'],['h-calendar','CalendarDots','Lịch'],['h-services','Storefront','Dịch vụ'],['h-manage','SquaresFour','Quản lý']];
const cash=(n)=>new Intl.NumberFormat('vi-VN').format(n)+' đ';
const esc=(value='')=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name)=>icons[name]||icons.Leaf||'';
const getItem=(id)=>nep.catalog.find((x)=>x.id===id)||nep.catalog[0];
const getRole=()=>s.route.startsWith('h-')?'host':'customer';
const itemPrice=(item)=>item.cost&&item.id!=='product'?`${cash(item.cost)} / ${item.unit}`:'Liên hệ hộ';
const params=(action,value)=>`data-action="${esc(action)}"${value==null?'':` data-value="${esc(value)}"`}`;
function button(text,action='go',value,options={}) {
 const style=options.style||'';
 const classes=`button${style?' '+style:''}${options.full?' full':''}`;
 return `<button type="button" class="${classes}" ${params(action,value)} ${options.disabled?'disabled':''}>${options.icon?icon(options.icon):''}${esc(text)}</button>`;
}
const link=(text,action,value)=>`<button type="button" class="textlink" ${params(action,value)}>${esc(text)}${icon('ArrowRight')}</button>`;
const iconButton=(label,symbol,action,value,badge='')=>`<button type="button" class="iconbtn" aria-label="${esc(label)}" ${params(action,value)}>${icon(symbol)}${badge?`<span class="app-dot" aria-hidden="true">${esc(badge)}</span>`:''}</button>`;
const meta=(text,symbol='MapPin')=>`<span class="meta">${icon(symbol)}${esc(text)}</span>`;
const pill=(text,tone='',symbol='')=>`<span class="pill ${tone}">${symbol?icon(symbol):''}${esc(text)}</span>`;
const note=(title,description,tone='',symbol='')=>`<div class="callout ${tone}">${icon(symbol||(tone==='danger'?'WarningCircle':'Note'))}<div><strong>${esc(title)}</strong>${description?`<p>${esc(description)}</p>`:''}</div></div>`;
const title=(name,description='')=>`<h1 tabindex="-1">${esc(name)}</h1>${description?`<p class="muted">${esc(description)}</p>`:''}`;
const section=(name,content,more='')=>`<section class="section"><div class="section-head"><h2>${esc(name)}</h2>${more}</div>${content}</section>`;
const box=(content)=>`<div class="box">${content}</div>`;
const actions=(...buttons)=>`<div class="actions">${buttons.join('')}</div>`;
const row=(name,description,symbol,action,value)=>action?
 `<button type="button" class="row is-open" ${params(action,value)}><span class="rowicon">${icon(symbol)}</span><span class="label"><strong>${esc(name)}</strong>${description?`<small>${esc(description)}</small>`:''}</span>${icon('CaretRight')}</button>`:
 `<div class="row"><span class="rowicon">${icon(symbol)}</span><span class="label"><strong>${esc(name)}</strong>${description?`<small>${esc(description)}</small>`:''}</span></div>`;
const choice=(options,current,action)=>`<div class="chips">${options.map(v=>`<button class="chip" type="button" aria-pressed="${v===current}" ${params(action,v)}>${esc(v)}</button>`).join('')}</div>`;
const field=(label,id,value='',type='text',hint='')=>`<div class="fieldset"><label for="${esc(id)}">${esc(label)}</label><input id="${esc(id)}" data-field="${esc(id)}" type="${esc(type)}" value="${esc(s.form[id]??value)}" ${hint?`aria-describedby="${esc(id)}-hint"`:''}>${hint?`<small id="${esc(id)}-hint">${esc(hint)}</small>`:''}</div>`;
const selectField=(label,id,options,value)=>`<div class="fieldset"><label for="${esc(id)}">${esc(label)}</label><select data-field="${esc(id)}" id="${esc(id)}">${options.map(o=>`<option${(s.form[id]??value)===o?' selected':''}>${esc(o)}</option>`).join('')}</select></div>`;
const area=(label,id,hint)=>`<div class="fieldset"><label for="${esc(id)}">${esc(label)}</label><textarea id="${esc(id)}" data-field="${esc(id)}" placeholder="${esc(hint)}">${esc(s.form[id]??'')}</textarea></div>`;
const detail=(label,body)=>`<details><summary>${esc(label)}</summary>${body}</details>`;
const infoLine=(name,value)=>`<div class="line"><span>${esc(name)}</span><strong>${esc(value)}</strong></div>`;
const empty=(name,description,symbol,action)=>`<div class="empty">${icon(symbol)}<strong>${esc(name)}</strong><p>${esc(description)}</p>${action||''}</div>`;
const thumb=(asset,alt='')=>`<img class="photo-large" src="assets/${esc(asset)}" alt="${esc(alt)}">`;
const dock=(name,description,action)=>`<div class="dock"><div><strong>${esc(name)}</strong><small>${esc(description)}</small></div>${action}</div>`;
const screen=(html,bottom='')=>({html,bottom});
const screens={};
const act={};
let lastToast;
function clearToast(){clearTimeout(lastToast);$('#toast').hidden=true;}
function toast(message,focusAction=''){
 clearTimeout(lastToast);
 const t=$('#toast');
 t.innerHTML=esc(message)+focusAction;
 t.hidden=false;
 lastToast=setTimeout(()=>{t.hidden=true;},3700);
}
function openSheet(name,body) {
 sheet.innerHTML=`<div class="sheethead"><h2 id="sheet-title">${esc(name)}</h2>${iconButton('Đóng','X','close')}</div>${body}`;
 if(!sheet.open)sheet.showModal();
}
function closeSheet(){if(sheet.open)sheet.close();}
function switchWire(value){s.wire=value;document.body.classList.toggle('wire',value);$('#wire').checked=value;sheet.classList.toggle('wire',value);}
function navigate(route,options={}){
 if(!names[route])return;
 if(options.keep!==false&&$('.view'))scrollOffsets.set(s.route,$('.view').scrollTop);
 closeSheet();
 clearToast();
 const prev=s.route;
 if(prev!==route&&!options.fromHash&&!options.back)routeHistory.push(prev);
 if(prev!==route)s.previous=prev;
 s.route=route;
 if(!options.fromHash&&location.hash.split('?')[0]!==`#${route}`)history.pushState(null,'','#'+route+(s.wire?'?wire=1':''));
 render({restore:options.restore===true});
 if(options.focus!==false)node.querySelector('h1')?.focus({preventScroll:true});
}
function appHeader(role,isRoot) {
 const main=isRoot&&s.route==='c-home'?`<button type="button" class="brand" ${params('go','c-home')}>${icon('Leaf')} nếp.</button>`:
 isRoot?`<div class="app-title">${esc(names[s.route])}</div>`:
 `${iconButton('Quay lại','CaretLeft','back')}<div class="app-title">${esc(names[s.route])}</div>`;
 if(role==='host')return `<header class="appbar">${main}<div class="grow"></div>${iconButton('Tin nhắn','ChatsCircle','go','h-messages')}${iconButton('Cài đặt hộ','Gear','go','h-settings')}</header>`;
 return `<header class="appbar">${main}<div class="grow"></div>${iconButton('Giỏ đặt chỗ','ShoppingBag','go','c-cart',s.cart.length||'')}${iconButton('Thông báo','Bell','go','c-alerts')}</header>`;
}
function render({keep=false,restore=false}={}){
 const last=$('.view')?.scrollTop||0;
 const role=getRole();
 const tabs=role==='host'?hostTabs:customerTabs;
 const isRoot=tabs.some(([id])=>id===s.route);
 const output=screens[s.route]?.() || screen(title(names[s.route])+empty('Chưa có mẫu phối cảnh','Đọc đặc tả màn này trong bộ bàn giao.','FileText'));
 const navigation=`<nav class="appnav" aria-label="Điều hướng ${role==='host'?'hộ dân':'khách'}">${tabs.map(([id,symbol,label])=>`<button type="button" class="navitem" aria-current="${s.route===id?'page':'false'}" ${params('go',id)}><span class="icon-bg">${icon(symbol)}</span>${esc(label)}</button>`).join('')}</nav>`;
 node.innerHTML=appHeader(role,isRoot)+`<main class="view" aria-label="${esc(names[s.route])}"><div class="screen">${output.html}</div></main>`+(output.bottom||navigation);
 if(picker.dataset.ready!=='yes'){
  picker.innerHTML=`<optgroup label="Khách du lịch">${nep.customer.map(([id,label])=>`<option value="${id}">${esc(label)}</option>`).join('')}</optgroup><optgroup label="Hộ dân">${nep.host.map(([id,label])=>`<option value="${id}">${esc(label)}</option>`).join('')}</optgroup>`;
  picker.dataset.ready='yes';
 }
 picker.value=s.route;
 if(keep)$('.view').scrollTop=last;else if(restore)$('.view').scrollTop=scrollOffsets.get(s.route)||0;
 $('#rail-modes').innerHTML=button('Khách','go','c-home',{style:role==='customer'?'':'secondary'})+button('Hộ dân','go','h-home',{style:role==='host'?'':'secondary'});
}
act.go=(page)=>navigate(page,{restore:true});
act.close=closeSheet;
act.back=()=>{
 if(sheet.open){closeSheet();return;}
 const fallback=getRole()==='host'?'h-home':'c-home';
 const parent=routeHistory.pop();
 navigate(parent||fallback,{restore:true,back:true});
};
act.toast=(message)=>toast(message);
act.set=(payload)=>{
 const [key,...values]=payload.split('|');
 s[key]=values.join('|');
 render({keep:true});
};
document.addEventListener('click',(event)=>{
 const control=event.target.closest('[data-action]');
 if(!control||control.disabled)return;
 const handler=act[control.dataset.action];
 if(handler)handler(control.dataset.value??'',control);
});
document.addEventListener('input',(event)=>{
 const fieldId=event.target.dataset.field;
 if(fieldId)s.form[fieldId]=event.target.type==='checkbox'?event.target.checked:event.target.value;
});
picker.addEventListener('change',()=>navigate(picker.value));
$('#wire').addEventListener('change',(event)=>switchWire(event.target.checked));
const fromHash=()=>{
 const [path,query]=location.hash.slice(1).split('?');
 switchWire(new URLSearchParams(query||'').get('wire')==='1');
 clearToast();
 if(names[path])navigate(path,{fromHash:true,restore:true,focus:false});else navigate('c-home',{fromHash:true,focus:false});
};
window.addEventListener('popstate',fromHash);
window.addEventListener('DOMContentLoaded',()=>{
 $('#mark').innerHTML=icon('Leaf');
 fromHash();
});
