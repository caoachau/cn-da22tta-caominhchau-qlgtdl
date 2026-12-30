import React,{lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import gsap from 'gsap';
import {useGSAP} from '@gsap/react';
import {Bed,Bell,BookOpenText,ChatsCircle,CheckCircle,ClipboardText,Compass,House,ImageSquare,List,MapPin,Shapes,ShieldCheck,SignOut} from '@phosphor-icons/react';
import {ApiClient} from './api.js';
import {ErrorNotice,Field,Loading} from './components.jsx';
import {Accounts,Categories,Reviews,reviewKinds} from './pages.jsx';
import {Button} from './ui.jsx';
import {FinancePage,OperationsDashboard,financeSections,financeGroupTitles} from './FinancePages.jsx';
import terraces from '../../mobile-app/tourism_ui/assets/images/terraces.jpg';

gsap.registerPlugin(useGSAP);
const Bookings=lazy(()=>import('./Bookings.jsx').then(module=>({default:module.Bookings})));
const Complaints=lazy(()=>import('./Complaints.jsx').then(module=>({default:module.Complaints})));
const HomeBanners=lazy(()=>import('./HomeBanners.jsx').then(module=>({default:module.HomeBanners})));
const ContentModeration=lazy(()=>import('./ContentModeration.jsx').then(module=>({default:module.ContentModeration})));
function NepBrand() {
  return <span className="nep-wordmark">
    <span className="nep-image"><img src="/nep.jpg" alt="Nếp" /></span>
    <small>Vị di sản đậm tinh hoa</small>
  </span>;
}

const api=new ApiClient({baseUrl:import.meta.env.VITE_API_BASE_URL??'/api/v1'});
export default function App({client=api}) {
  const [user,setUser]=useState(client.user);
  useEffect(()=>client.subscribe(()=>setUser(client.user)),[client]);
  useEffect(()=>{
    if(user?.role!=='ADMIN')return;
    return client.followChanges();
  },[client,user?.id,user?.role]);
  useEffect(()=>{
    if(!user)return;
    const refresh=()=>{if(document.visibilityState==='visible')client.currentUser().catch(()=>{});};
    window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);const timer=setInterval(refresh,60000);
    return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);clearInterval(timer);};
  },[client,Boolean(user)]);
  return user?.role==='ADMIN'?<AdminShell api={client} user={user}/>:<Login api={client}/>;
}
function Login({api}) {
  const [error,setError]=useState(null),[busy,setBusy]=useState(false),[visible,setVisible]=useState(false);
  const scope=useRef(null);
  useGSAP(()=>{
    const media=gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)',()=>{
      gsap.from('.login-form',{opacity:0,y:9,duration:.26,ease:'power2.out'});
    });
    return()=>media.revert();
  },{scope});
  async function submit(event){event.preventDefault();if(busy)return;const data=new FormData(event.currentTarget);setBusy(true);setError(null);try{await api.login({email:data.get('email').trim(),password:data.get('password')});}catch(error){setError(error);}finally{setBusy(false);}}
  return <main ref={scope} className="login-layout"><section className="login-story">
    <a className="brand" href="/" aria-label="nếp. Quản trị"><NepBrand/></a>
    <div className="login-copy"><p className="eyebrow">Không gian quản trị</p><h1>Chăm chút nội dung.<br/>Kết nối cộng đồng.</h1><p>Duyệt hộ dân và các trải nghiệm địa phương trên nền tảng du lịch cộng đồng.</p></div>
    <img className="login-landscape" src={terraces} alt="" width="512" height="279" decoding="async" fetchPriority="low"/>
  </section>
    <section className="login-panel"><div className="login-form"><span className="login-emblem" aria-hidden="true"><ShieldCheck size={28}/></span><h2>Đăng nhập quản trị</h2><p className="muted">Dùng tài khoản Admin đã được cấp.</p>{api.notice&&<div className="notice" role="status">{api.notice}</div>}<ErrorNotice error={error}/><form className="form-stack" onSubmit={submit}><fieldset disabled={busy}>
      <Field label="Email" name="email" type="email" autoComplete="username" required maxLength={254}/>
      <Field label="Mật khẩu" name="password" type={visible?'text':'password'} autoComplete="current-password" required maxLength={128}/>
      <label className="check-field"><input type="checkbox" checked={visible} onChange={event=>setVisible(event.target.checked)}/>Hiện mật khẩu</label>
      <Button className="full-width" type="submit">{busy?'Đang đăng nhập…':'Đăng nhập'}</Button>
    </fieldset></form><p className="session-note">Phiên làm việc được giữ trong bộ nhớ trình duyệt. Tải lại trang sẽ cần đăng nhập lại.</p></div></section></main>;
}
const navigation=[['overview','Tổng quan quản trị',House],['households','Hộ dân',House],['content-moderation','Kiểm soát nội dung',ShieldCheck],['places','Điểm phục vụ',MapPin],['rooms','Phòng lưu trú',Bed],['services','Dịch vụ / trải nghiệm',Compass],['products','Sản phẩm địa phương',Shapes],['bookings','Đặt chỗ và sổ tiền',ClipboardText],['complaints','Phản ánh',ChatsCircle],['categories','Danh mục',Shapes],['home-banners','Banner Khám phá',ImageSquare],['articles','Bài viết địa phương',BookOpenText],['accounts','Tài khoản',ShieldCheck]];
function AdminShell({api,user}) {
  const [tab,setTab]=useState('overview'),[targetId,setTargetId]=useState(''),[mobileOpen,setMobileOpen]=useState(false),[toast,setToast]=useState(''),[error,setError]=useState(null),[loggingOut,setLoggingOut]=useState(false);
  const [financeFilters,setFinanceFilters]=useState(null);
  const content=useRef(null),toastTimer=useRef(null),toastContainer=useRef(null),menuButton=useRef(null);
  const [reviewInbox,setReviewInbox]=useState({}),[inboxOpen,setInboxOpen]=useState(false),[queueSelection,setQueueSelection]=useState(0);
  const [financeInbox,setFinanceInbox]=useState({items:[],unreadCount:0}),[payoutWaiting,setPayoutWaiting]=useState(null);
  const inboxRequest=useRef();
  const refreshInbox=useCallback(async()=>{
    inboxRequest.current?.abort();
    const controller=new AbortController();
    inboxRequest.current=controller;
    const money=Promise.allSettled([
      api.request('GET','/notifications',{query:{unreadOnly:'true',pageSize:10},signal:controller.signal}),
      api.request('GET','/admin/cooperation/payout-verifications',{signal:controller.signal}),
    ]).then(([notes,queue])=>{
      if(controller.signal.aborted)return;
      if(notes.status==='fulfilled')setFinanceInbox(notes.value);
      if(queue.status==='fulfilled')setPayoutWaiting(queue.value.total);
    });
    const counts=await Promise.allSettled(Object.entries(reviewKinds).filter(([key])=>key==='households').map(async([key,config])=>{
      const data=await api.request('GET',config.path,{query:{status:'PENDING',page:1,pageSize:1},signal:controller.signal});
      return [key,data.total];
    }));
    if(!controller.signal.aborted) setReviewInbox(previous=>({
      ...previous,...Object.fromEntries(counts.filter(result=>result.status==='fulfilled').map(result=>result.value)),
    }));
    await money;
  },[api]);
  useEffect(()=>{
    const refresh=()=>{if(document.visibilityState==='visible')refreshInbox();};
    let debounce;
    const off=api.subscribeChanges(changes=>{
      if(changes.has('*')||changes.has('profiles')||changes.has('notifications')||changes.has('bookings')){
        clearTimeout(debounce);
        debounce=setTimeout(refreshInbox,180);
      }
    });
    refresh();
    document.addEventListener('visibilitychange',refresh);
    const timer=setInterval(refresh,30000);
    return()=>{off();clearTimeout(debounce);clearInterval(timer);document.removeEventListener('visibilitychange',refresh);inboxRequest.current?.abort();};
  },[api,refreshInbox]);
  const waiting=financeInbox.unreadCount;
  useGSAP(()=>{
    const media=gsap.matchMedia();media.add('(prefers-reduced-motion: no-preference)',()=>{gsap.from('.page-heading > *',{opacity:0,y:7,duration:.22,stagger:.035,ease:'power2.out'});});return()=>media.revert();
  },{scope:content,dependencies:[tab],revertOnUpdate:true});
  useGSAP(()=>{
    if(!toastContainer.current)return;
    const media=gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)',()=>{
      gsap.from(toastContainer.current,{opacity:0,y:8,duration:.18,ease:'power2.out'});
    });
    return()=>media.revert();
  },{scope:toastContainer,dependencies:[toast],revertOnUpdate:true});
  useEffect(()=>()=>clearTimeout(toastTimer.current),[]);
  function notify(message){clearTimeout(toastTimer.current);setToast(message);toastTimer.current=setTimeout(()=>setToast(''),5000);}
  function closeMenu() { setMobileOpen(false); menuButton.current?.focus(); }
  function change(next,accountId=''){setTab(next);setTargetId(accountId);if(mobileOpen)closeMenu();setError(null);}
  function financeNavigation(next,filters){setFinanceFilters(filters??null);change(next);}
  const section=financeSections.find(([key])=>key===tab);
  async function logout(){setLoggingOut(true);try{await api.logout();}catch(error){setError(error);}finally{setLoggingOut(false);}}
  return <div className="admin-layout" onKeyDown={event=>{if(mobileOpen&&event.key==='Escape')closeMenu();}}><aside id="admin-sidebar" className={`sidebar ${mobileOpen?'sidebar-open':''}`}><p className="sidebar-caption">QUẢN TRỊ CỘNG ĐỒNG</p><div className="sidebar-scroll"><nav aria-label="Điều hướng quản trị">{navigation.map(([key,title,Icon])=><button key={key} aria-current={tab===key?'page':undefined} onClick={()=>change(key)}><Icon size={21}/><span>{title}</span></button>)}</nav>
      <nav aria-label="Điều hướng tài chính">{financeSections.map(([key,title])=><React.Fragment key={key}>
        {financeGroupTitles[key]&&<p className="sidebar-caption">{financeGroupTitles[key]}</p>}
        <button aria-current={tab===key?'page':undefined} onClick={()=>financeNavigation(key)}>
          <ClipboardText size={19}/><span>{title}{key==='finance-cooperation'&&payoutWaiting>0&&` (${payoutWaiting})`}</span>
        </button>
      </React.Fragment>)}</nav></div>
      <div className="sidebar-foot"><span className="avatar">{user.displayName.slice(0,1)}</span><div><strong>{user.displayName}</strong><small>Quản trị viên</small></div><button className="icon-button" aria-label="Đăng xuất" onClick={logout} disabled={loggingOut}><SignOut/></button></div></aside>
    {mobileOpen&&<button className="sidebar-scrim" aria-label="Đóng điều hướng" onClick={closeMenu}/>}
    <div className="admin-main"><header className="admin-topbar"><button ref={menuButton} className="icon-button mobile-menu" aria-label="Mở điều hướng" aria-expanded={mobileOpen} aria-controls="admin-sidebar" onClick={()=>setMobileOpen(!mobileOpen)}><List/></button><span className="admin-location">{section?.[1]??navigation.find(([key])=>key===tab)?.[1]}</span><span className="admin-tag">ADMIN</span>
      <div className="review-inbox" onKeyDown={event=>{if(event.key==='Escape')setInboxOpen(false);}}>
        <button type="button" className="icon-button review-bell" aria-label={`Thông báo${waiting?`, ${waiting} chưa đọc`:''}`} aria-expanded={inboxOpen} onClick={()=>{setInboxOpen(value=>!value);if(!inboxOpen)refreshInbox();}}><Bell/>{waiting>0&&<span aria-hidden="true">{waiting>99?'99+':waiting}</span>}</button>
        {inboxOpen&&<section className="review-inbox-panel" aria-label="Thông báo và việc chờ xử lý"><strong>Thông báo chưa đọc</strong>
          {financeInbox.items.map(note=><button key={note.id} type="button" className="text-button" onClick={async()=>{
            try{await api.request('POST',`/notifications/${note.id}/read`);void refreshInbox();}
            catch(error){setError(error);}
            if(note.navigation?.screen==='payoutVerification'){
              setInboxOpen(false);financeNavigation('finance-cooperation',{payoutHouseholdId:note.navigation.householdId});
            }
            if(note.navigation?.screen==='payoutOverview'){
              setInboxOpen(false);financeNavigation('finance-payouts');
            }
            if(note.navigation?.screen==='financeReceipts'){
              setInboxOpen(false);financeNavigation('finance-receipts',{needsReview:'true'});
            }
            if(note.navigation?.screen==='financeBooking'){
              setInboxOpen(false);financeNavigation(note.navigation.queue==='settlement'?'finance-settlements':'finance-disputes',
                {bookingId:note.navigation.bookingId});
            }
          }}>{note.title}{note.navigation?.screen==='financeBooking'&&<> · DC-{String(note.navigation.bookingId).padStart(6,'0')}</>}</button>)}
          <strong>Hồ sơ chờ xử lý</strong>
          {payoutWaiting!==null&&<button type="button" className="text-button" onClick={()=>{setInboxOpen(false);financeNavigation('finance-cooperation');}}>
            Xác minh tài khoản nhận tiền <span>{payoutWaiting}</span></button>}
          {Object.entries(reviewKinds).filter(([key])=>key==='households').map(([key,config])=><button key={key} type="button" className="text-button" onClick={()=>{setInboxOpen(false);setQueueSelection(value=>value+1);change(key);}}>{config.title}<span>{reviewInbox[key]??'—'}</span></button>)}
        </section>}
      </div></header>
      <main ref={content} className="content"><ErrorNotice error={error}/><Suspense fallback={<Loading/>}>{
        section?<FinancePage key={`${tab}:${JSON.stringify(financeFilters)}`} api={api} section={section} filters={financeFilters} onNavigate={financeNavigation}/>:
        tab==='overview'?<OperationsDashboard api={api} counts={reviewInbox} payoutWaiting={payoutWaiting} reviewKinds={{households:reviewKinds.households}}
          onNavigate={key=>key.startsWith('finance-')?financeNavigation(key):change(key)}/>:
        tab==='households'?<Reviews key={`${tab}:${queueSelection}`} api={api} kind={tab} notify={notify} onRefresh={refreshInbox} onAccount={id=>change('accounts',id)}/>:
        (reviewKinds[tab]||tab==='articles'||tab==='content-moderation')?<ContentModeration key={tab} api={api} kind={tab==='content-moderation'?undefined:tab} notify={notify}/>:
        tab==='bookings'?<Bookings api={api} notify={notify} onFinance={()=>financeNavigation('finance-overview')} onDisputes={()=>financeNavigation('finance-disputes')}/>:
        tab==='complaints'?<Complaints api={api} notify={notify}/>:tab==='categories'?<Categories api={api} notify={notify}/>:
        tab==='home-banners'?<HomeBanners api={api} notify={notify}/>:
        <Accounts api={api} targetId={targetId} notify={notify}/>}</Suspense></main>
      <footer className="admin-footer">nếp. · Nền tảng du lịch cộng đồng <span>Giờ Việt Nam · UTC+7</span></footer>
    </div>{toast&&<div ref={toastContainer} className="toast" role="status"><CheckCircle size={20} aria-hidden="true"/>{toast}</div>}
  </div>;
}
