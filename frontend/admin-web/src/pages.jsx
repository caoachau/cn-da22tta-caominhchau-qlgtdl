import React,{useEffect,useState} from 'react';
import {ArrowClockwise,Check,Plus,MagnifyingGlass,Trash,WarningCircle,X} from '@phosphor-icons/react';
import {ApiError} from './api.js';
import {MediaGallery} from './MediaGallery.jsx';
import {Badge,CopyId,Empty,ErrorNotice,Field,Loading,Modal,Pagination,Profile,date,label,money} from './components.jsx';
import {Button} from './ui.jsx';

export const reviewKinds={
  households:{title:'Hộ dân',singular:'hộ dân',path:'/admin/household-applications',root:'household'},
  places:{title:'Điểm phục vụ',singular:'điểm phục vụ',path:'/admin/place-submissions',root:'place'},
  rooms:{title:'Phòng lưu trú',singular:'phòng lưu trú',path:'/admin/room-submissions',root:'room'},
  services:{title:'Dịch vụ / trải nghiệm',singular:'dịch vụ',path:'/admin/service-submissions',root:'service'},
  products:{title:'Sản phẩm địa phương',singular:'sản phẩm',path:'/admin/product-submissions',root:'product'},
};
export function useRemote(api,path,query={}) {
  const [version,setVersion]=useState(0),[state,setState]=useState({data:null,error:null,loading:true}),signature=JSON.stringify(query);
  const key=JSON.stringify([path,signature]);
  useEffect(()=>{
    if(!path)return;
    const topic=path.startsWith('/admin/complaints')?'exchanges':/^\/admin\/(?:bookings|financial-entries|reviews|finance|cooperation)(?:\/|$)/.test(path)?'bookings':'profiles';
    let debounce;
    const unsubscribe=api.subscribeChanges(changes=>{
      if(changes.has('*')||changes.has(topic)){
        clearTimeout(debounce);
        debounce=setTimeout(()=>setVersion(value=>value+1),160);
      }
    });
    return()=>{unsubscribe();clearTimeout(debounce);};
  },[api,path]);
  useEffect(()=>{
    if(!path)return;
    let active=true;const controller=new AbortController();
    setState(previous=>previous.key===key&&previous.api===api&&previous.data?{...previous,error:null}:{key,api,data:null,error:null,loading:true});
    api.request('GET',path,{query:JSON.parse(signature),signal:controller.signal}).then(data=>{if(active)setState({key,api,data,error:null,loading:false});}).catch(error=>{if(active&&!controller.signal.aborted)setState(previous=>({key,api,data:previous.key===key?previous.data:null,error,loading:false}));});
    return()=>{active=false;controller.abort();};
  },[api,path,signature,version,key]);
  // Effects run after rendering: never expose a previous tab's differently shaped data.
  const current=state.key===key&&state.api===api?state:{data:null,error:null,loading:true};
  return {...current,reload:()=>setVersion(value=>value+1)};
}
export function Reviews({api,kind,onAccount,notify,onRefresh}) {
  const config=reviewKinds[kind],[status,setStatus]=useState('PENDING'),[page,setPage]=useState(1),[householdId,setHouseholdId]=useState(''),[filter,setFilter]=useState(''),[selected,setSelected]=useState(null);
  const state=useRemote(api,config.path,{status,page,pageSize:20,...(kind!=='households'&&filter?{householdId:filter}:{})});
  function reload(){setPage(1);state.reload();onRefresh?.();}
  return <section><header className="page-heading"><div><p className="eyebrow">Kiểm duyệt nội dung</p><h1>{config.title}</h1><p>Duyệt đúng phiên bản được gửi. Bản đã duyệt tiếp tục công khai trong lúc chờ bản sửa.</p></div><button className="secondary" onClick={reload} disabled={state.loading}><ArrowClockwise/>Tải lại</button></header>
    <div className="toolbar"><div className="segmented" role="group" aria-label="Lọc trạng thái">{['PENDING','APPROVED','REJECTED'].map(value=><button key={value} aria-pressed={status===value} onClick={()=>{setStatus(value);setPage(1);}}>{label(value)}</button>)}</div>
      {kind!=='households'&&<form className="inline-filter" onSubmit={event=>{event.preventDefault();if(!householdId||/^[1-9][0-9]{0,19}$/.test(householdId)){setFilter(householdId);setPage(1);}}}><label className="sr-only" htmlFor="household-filter">Mã hộ dân</label><input id="household-filter" placeholder="Lọc theo mã hộ" value={householdId} onChange={event=>setHouseholdId(event.target.value)} inputMode="numeric" pattern="[1-9][0-9]{0,19}"/><button className="secondary" type="submit">Lọc</button></form>}
    </div>
    <ErrorNotice error={state.error} onRetry={state.reload}/>{state.loading?<Loading/>:state.data&&<>
      {state.data.items.length===0?<Empty>Chưa có hồ sơ {config.singular} trong trạng thái này.</Empty>:<div className="table-wrap"><table><thead><tr><th>Nội dung gửi duyệt</th><th>Phiên bản</th><th>Trạng thái</th><th>Thời điểm gửi</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>{state.data.items.map(row=><tr key={row.revisionId}><td><strong>{row.title}</strong><small>Hộ #{row.householdId}{row.code&&` · ${row.code}`}</small></td><td>{row.version}</td><td><Badge value={row.status}/></td><td>{date(row.submittedAt)}</td><td><button className="text-button" onClick={()=>setSelected(row)}>Xem hồ sơ<span className="sr-only"> {row.title}</span></button></td></tr>)}</tbody></table></div>}
      <Pagination page={page} total={state.data.total} onPage={setPage}/>
    </>}
    {selected&&<ReviewDetail api={api} config={config} selected={selected} onClose={()=>setSelected(null)} onAccount={onAccount} onChanged={decision=>{reload();setSelected(null);notify(decision==='APPROVED'?'Đã duyệt nội dung.':'Đã gửi kết quả cần điều chỉnh.');}}/>}
  </section>;
}
function ReviewDetail({api,config,selected,onClose,onChanged,onAccount}) {
  const state=useRemote(api,`${config.path}/${selected.revisionId}`),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(null);
  async function review(decision){
    if(busy)return;if(decision==='REJECTED'&&!reason.trim()){setError(new ApiError('VALIDATION_ERROR',{issues:[{path:['reason']}]}));return;}
    setBusy(true);setError(null);
    try{await api.request('POST',`${config.path}/${selected.revisionId}/review`,{body:{version:state.data.profile.version,decision,...(reason.trim()?{reason:reason.trim()}:{})}});onChanged(decision);}
    catch(error){setError(error);}finally{setBusy(false);}
  }
  const root=state.data?.[config.root],user=state.data?.user;
  const published=state.data?.publishedProfile;
  const compare=published&&published.revisionId!==state.data?.profile?.revisionId;
  return <Modal title={`Xét duyệt ${config.singular}`} wide onClose={onClose} busy={busy}>
    <div className="dialog-body"><ErrorNotice error={state.error} onRetry={state.reload}/>{state.loading?<Loading/>:state.data&&<>
      <div className="review-context"><div><span className="muted">Hộ #{root?.householdId??root?.id}</span><div className="badge-row">{root?.approvalStatus&&<Badge value={root.approvalStatus}/>} {root?.supplyStatus&&<Badge value={root.supplyStatus}/>} {root?.visibility&&<Badge value={root.visibility}/>}</div></div>
        {user&&<div><strong>{user.displayName}</strong><p>{user.email}</p><CopyId value={user.id}/><button className="text-button" onClick={()=>{onClose();onAccount(user.id);}}>Quản lý tài khoản</button></div>}
      </div>
      {config.root==='room'&&<div className="notice">Giá hiện hành: <strong>{money(root.nightlyPriceVnd)} / đêm</strong>. Duyệt nội dung không thay đổi giá hiện hành hoặc cam kết cũ.</div>}
      <div className={compare?'comparison':'review-single'}>
        {compare&&<section><h2 className="column-heading">Đang công khai</h2><Profile profile={published} kind={config.root}/><MediaGallery api={api} revisionId={published.revisionId}/></section>}
        <section>{compare&&<h2 className="column-heading">Phiên bản được gửi</h2>}<Profile profile={state.data.profile} kind={config.root}/><MediaGallery api={api} revisionId={state.data.profile.revisionId}/></section>
      </div>
      <ErrorNotice error={error}/>
      {state.data.profile.status==='PENDING'?<div className="review-actions"><Field label="Ghi chú xét duyệt" name="reviewReason" as="textarea" rows={3} maxLength={2000} value={reason} onChange={event=>setReason(event.target.value)} disabled={busy} hint="Bắt buộc nêu lý do khi yêu cầu điều chỉnh."/>
        <div className="button-row"><Button type="button" variant="outline" className="danger" disabled={busy} onClick={()=>review('REJECTED')}><X/>Yêu cầu điều chỉnh</Button><Button type="button" disabled={busy} onClick={()=>review('APPROVED')}><Check/>{busy?'Đang xử lý…':'Duyệt phiên bản này'}</Button></div></div>
        :<div className="notice">Phiên bản này đã có kết quả xét duyệt. Không thể thay đổi kết quả cũ.</div>}
    </>}</div>
  </Modal>;
}

export function Categories({api,notify}) {
  const [kind,setKind]=useState('SERVICE'),[active,setActive]=useState(''),[page,setPage]=useState(1),[editing,setEditing]=useState(null),[creating,setCreating]=useState(false);
  const [group,setGroup]=useState('');
  const state=useRemote(api,'/admin/categories',{kind,page,pageSize:20,...(kind==='SERVICE'&&group?{serviceGroup:group}:{}),...(active?{isActive:active}:{})});
  return <section className="catalog-controls"><header className="page-heading"><div><p className="eyebrow">Danh mục nền tảng</p><h1>Phân loại nội dung</h1><p>Danh mục dùng chung cho các hộ. Giữ nguyên mã và nhóm khi chỉnh sửa.</p></div><button className="primary" onClick={()=>setCreating(true)}><Plus/>Thêm danh mục</button></header>
    <div className="toolbar"><label>Nhóm <select value={kind} onChange={event=>{setKind(event.target.value);setPage(1);}}>{['SERVICE','PRODUCT','CONTENT'].map(value=><option key={value} value={value}>{label(value)}</option>)}</select></label>{kind==='SERVICE'&&<label>Loại dịch vụ<select value={group} onChange={e=>{setGroup(e.target.value);setPage(1);}}><option value="">Tất cả</option><option value="MEAL">Ăn uống</option><option value="ACTIVITY">Trải nghiệm và bổ trợ</option></select></label>}<label>Hiển thị <select value={active} onChange={event=>{setActive(event.target.value);setPage(1);}}><option value="">Tất cả</option><option value="true">Đang hoạt động</option><option value="false">Đã ngừng</option></select></label><button className="icon-button" aria-label="Tải lại danh mục" onClick={state.reload}><ArrowClockwise/></button></div>
    <ErrorNotice error={state.error} onRetry={state.reload}/>{state.loading?<Loading/>:state.data&&<>
      {state.data.items.length===0?<Empty>Chưa có danh mục phù hợp.</Empty>:<div className="table-wrap"><table><thead><tr><th>Tên danh mục</th><th>Mã</th><th>Trạng thái</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>{state.data.items.map(row=><tr key={row.id}><td><strong>{row.name}</strong></td><td>{row.code}</td><td><Badge value={row.isActive?'ACTIVE':'PAUSED'}/></td><td><button className="text-button" onClick={()=>setEditing(row)}>Chỉnh sửa<span className="sr-only"> {row.name}</span></button></td></tr>)}</tbody></table></div>}
      <Pagination page={page} total={state.data.total} onPage={setPage}/>
    </>}
    {(creating||editing)&&<CategoryForm api={api} initial={editing} kind={kind} onClose={()=>{setCreating(false);setEditing(null);}} onSaved={()=>{setCreating(false);setEditing(null);state.reload();notify('Đã lưu danh mục.');}}/>}
  </section>;
}
function CategoryForm({api,initial,kind,onClose,onSaved}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState(null);
  async function submit(event){event.preventDefault();if(busy)return;const fields=new FormData(event.currentTarget),name=fields.get('name').trim(),isActive=fields.get('isActive')==='on',reason=fields.get('reason').trim();
    setBusy(true);setError(null);
    try{await api.request(initial?'PATCH':'POST',initial?`/admin/categories/${initial.id}`:'/admin/categories',{body:initial?{name,isActive,reason,expectedState:{name:initial.name,isActive:initial.isActive}}:{kind:fields.get('kind'),code:fields.get('code').trim().toUpperCase(),name,isActive,reason}});onSaved();}
    catch(error){setError(error);}finally{setBusy(false);}
  }
  return <Modal title={initial?'Chỉnh sửa danh mục':'Thêm danh mục'} onClose={onClose} busy={busy}><form onSubmit={submit} className="dialog-body form-stack"><ErrorNotice error={error}/><fieldset disabled={busy}>
    {initial?<p className="notice">{initial.code} · {label(initial.kind)}</p>:<><Field label="Nhóm nội dung" name="kind" as="select" defaultValue={kind} required>{['SERVICE','PRODUCT','CONTENT'].map(value=><option key={value} value={value}>{label(value)}</option>)}</Field><Field label="Mã danh mục" name="code" required maxLength={50} pattern="[A-Za-z][A-Za-z0-9_]*" hint="Chữ cái, số và dấu gạch dưới; bắt đầu bằng chữ cái."/></>}
    <Field label="Tên danh mục" name="name" required maxLength={150} defaultValue={initial?.name??''}/><label className="check-field"><input type="checkbox" name="isActive" defaultChecked={initial?.isActive??true}/>Đang hoạt động</label>
    <Field label="Lý do thay đổi" name="reason" as="textarea" rows={3} required maxLength={2000}/>
    {initial&&<p className="muted">Ngừng danh mục giữ lại lịch sử và tham chiếu cũ; nội dung liên quan có thể ngừng xuất hiện công khai.</p>}
    <div className="button-row"><button className="secondary" type="button" onClick={onClose}>Đóng</button><button className="primary" type="submit">{busy?'Đang lưu…':'Lưu danh mục'}</button></div>
  </fieldset></form></Modal>;
}

export function Accounts({api,targetId='',notify}) {
  const [userId,setUserId]=useState(targetId),[search,setSearch]=useState(''),[q,setQuery]=useState('');
  const [role,setRole]=useState(''),[status,setStatus]=useState(''),[page,setPage]=useState(1),[action,setAction]=useState(null);
  const state=useRemote(api,'/admin/users',{page,pageSize:20,userId,q,role,status});
  useEffect(()=>{setUserId(targetId);setPage(1);},[targetId]);
  useEffect(()=>{
    if (state.data&&page>1&&state.data.items.length===0) setPage(Math.max(1,Math.ceil(state.data.total/20)));
  },[state.data,page]);
  return <section>
    <header className="page-heading">
      <div><h1>Quản lý tài khoản</h1><p>Tìm và quản lý tài khoản khách, chủ hộ và quản trị viên.</p></div>
      <button type="button" className="secondary" onClick={state.reload} disabled={state.loading}><ArrowClockwise/>Tải lại</button>
    </header>
    <div className="toolbar account-toolbar">
      <form className="inline-filter" onSubmit={event=>{event.preventDefault();setUserId('');setQuery(search.trim());setPage(1);}}>
        <label htmlFor="account-search" className="sr-only">Tìm tài khoản</label>
        <input id="account-search" type="search" placeholder="Tên, email, số điện thoại hoặc mã" value={search} maxLength={254} onChange={event=>setSearch(event.target.value)}/>
        <button type="submit" className="secondary"><MagnifyingGlass/>Tìm</button>
      </form>
      <label>Vai trò <select value={role} onChange={event=>{setRole(event.target.value);setPage(1);}}><option value="">Tất cả</option>{['CUSTOMER','HOUSEHOLD','ADMIN'].map(value=><option key={value} value={value}>{label(value)}</option>)}</select></label>
      <label>Trạng thái <select value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}}><option value="">Hoạt động và đã khóa</option>{['ACTIVE','BLOCKED','DELETED'].map(value=><option key={value} value={value}>{label(value)}</option>)}</select></label>
      {userId&&<button type="button" className="secondary" onClick={()=>{setUserId('');setPage(1);}}>Bỏ lọc tài khoản #{userId}</button>}
    </div>
    <ErrorNotice error={state.error} onRetry={state.reload}/>
    {state.loading?<Loading/>:state.data&&<>
      {state.data.items.length===0?<Empty>Không tìm thấy tài khoản phù hợp.</Empty>:<div className="table-wrap"><table className="account-table">
        <thead><tr><th>Tài khoản</th><th>Vai trò</th><th>Trạng thái</th><th>Ngày tạo</th><th>Thao tác</th></tr></thead>
        <tbody>{state.data.items.map(user=><tr key={user.id}>
          <td><strong>{user.displayName}</strong><small>{user.email}{user.phone&&` · ${user.phone}`}</small><small>#{user.id}{user.householdId&&` · Hộ #${user.householdId}`}</small></td>
          <td><Badge value={user.role}/></td><td><Badge value={user.status}/></td><td>{date(user.createdAt)}</td>
          <td>{user.id===api.user?.id?<span className="muted">Tài khoản của bạn</span>:user.status==='DELETED'?<span className="muted">Đã xóa</span>:<div className="account-row-actions">
            <button type="button" className="text-button" onClick={()=>setAction({user,kind:user.status==='BLOCKED'?'ACTIVE':'BLOCKED'})}>{user.status==='BLOCKED'?'Mở khóa':'Khóa'}</button>
            <button type="button" className="text-button danger" onClick={()=>setAction({user,kind:'DELETE'})}><Trash aria-hidden/>Xóa</button>
          </div>}</td>
        </tr>)}</tbody>
      </table></div>}
      <Pagination page={page} total={state.data.total} onPage={setPage}/>
    </>}
    {action&&<AccountAction api={api} action={action} onClose={()=>setAction(null)} onSaved={message=>{
      setAction(null);state.reload();notify(message);
    }}/>}
  </section>;
}

function AccountAction({api,action,onClose,onSaved}) {
  const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(null);
  const {user,kind}=action,removing=kind==='DELETE';
  const title=removing?'Xóa tài khoản':kind==='ACTIVE'?'Mở khóa tài khoản':'Khóa tài khoản';
  async function submit(event) {
    event.preventDefault();
    if (busy||!reason.trim()) return;
    setBusy(true);setError(null);
    try {
      await api.request(removing?'DELETE':'PATCH',`/admin/users/${user.id}${removing?'':'/status'}`,{
        body:{reason:reason.trim(),...(!removing?{status:kind}:{})},
      });
      onSaved(removing?'Đã xóa tài khoản.':kind==='ACTIVE'?'Đã mở khóa tài khoản.':'Đã khóa tài khoản.');
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }
  return <Modal title={title} busy={busy} onClose={onClose}>
    <form className="dialog-body form-stack" onSubmit={submit}>
      <p><strong>{user.displayName}</strong> · #{user.id}<br/>{user.email}</p>
      <div className="notice"><WarningCircle size={20}/><p>{removing
        ? 'Xóa thông tin đăng nhập và thu hồi mọi phiên. Tài khoản này không thể khôi phục. Các đơn đã xử lý và lịch sử nghiệp vụ được lưu để đối soát.'
        : kind==='ACTIVE'?'Người dùng có thể đăng nhập lại.':'Các phiên đăng nhập hiện tại sẽ bị thu hồi.'}</p></div>
      <ErrorNotice error={error}/>
      <Field label="Lý do" name="reason" as="textarea" rows={3} value={reason} onChange={event=>setReason(event.target.value)} required maxLength={2000} disabled={busy}/>
      <div className="button-row">
        <button type="button" className="secondary" onClick={onClose} disabled={busy}>Hủy</button>
        <button type="submit" className={kind==='ACTIVE'?'primary':'primary danger-fill'} disabled={busy||!reason.trim()}>{busy?'Đang xử lý…':removing?'Xác nhận xóa':'Xác nhận thay đổi'}</button>
      </div>
    </form>
  </Modal>;
}
