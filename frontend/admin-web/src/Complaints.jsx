import React,{useRef,useState} from 'react';
import gsap from 'gsap';
import {useGSAP} from '@gsap/react';
import {useRemote} from './pages.jsx';
import {ErrorNotice,Field,Loading,Empty,Modal,Pagination,date} from './components.jsx';

const statusLabel={OPEN:'Chờ tiếp nhận',IN_REVIEW:'Đang xem xét',RESOLVED:'Đã xử lý',REJECTED:'Không chấp nhận'};
gsap.registerPlugin(useGSAP);
export function Complaints({api,notify}) {
  const scope=useRef(null),[page,setPage]=useState(1),[selected,setSelected]=useState(null);
  const state=useRemote(api,'/admin/complaints',{page,pageSize:20});
  useGSAP(()=>{const media=gsap.matchMedia();media.add('(prefers-reduced-motion: no-preference)',()=>{gsap.from('.complaints-intro',{opacity:0,y:6,duration:.2});});return()=>media.revert();},{scope});
  return <section ref={scope}><header className="page-heading complaints-intro"><div><p className="eyebrow">Hỗ trợ khách</p><h1>Phản ánh</h1><p>Tiếp nhận vấn đề trước, trong và sau chuyến đi. Kết quả xử lý được gửi cho người phản ánh.</p></div><button className="secondary" onClick={state.reload}>Tải lại</button></header>
    <ErrorNotice error={state.error} onRetry={state.reload}/>{state.loading?<Loading/>:state.data&&<>
      {state.data.items.length===0?<Empty>Chưa có phản ánh.</Empty>:<div className="table-wrap"><table><thead><tr><th>Vấn đề</th><th>Hộ / booking</th><th>Trạng thái</th><th>Ngày gửi</th><th>Thao tác</th></tr></thead><tbody>{state.data.items.map(row=><tr key={row.id}><td>{row.subject}</td><td>Hộ #{row.householdId}{row.bookingId&&` · Booking #${row.bookingId}`}</td><td>{statusLabel[row.status]}</td><td>{date(row.createdAt)}</td><td><button className="text-button" onClick={()=>setSelected(row.id)}>Xem phản ánh #{row.id}</button></td></tr>)}</tbody></table></div>}
      <Pagination page={page} total={state.data.total} onPage={setPage}/>
    </>}
    {selected&&<ComplaintDetail api={api} id={selected} onClose={()=>setSelected(null)} onChanged={()=>{setSelected(null);state.reload();notify('Đã cập nhật kết quả phản ánh.');}}/>}
  </section>;
}
function ComplaintDetail({api,id,onClose,onChanged}) {
  const state=useRemote(api,`/admin/complaints/${id}`),[status,setStatus]=useState('IN_REVIEW'),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(null),pending=useRef(null);
  async function submit(event){event.preventDefault();if(busy)return;setBusy(true);setError(null);
    try{
      const body={expectedToken:state.data.complaint.token,status:effectiveStatus,resolutionNote:note.trim()};
      // A lost response retries exactly the same decision; edits cannot create a
      // second outcome with a fresh key while the first result remains unknown.
      if(!pending.current)pending.current={...body,idempotencyKey:crypto.randomUUID()};
      await api.request('POST',`/admin/complaints/${id}/resolve`,{body:pending.current});onChanged();
    }catch(e){setError(e);if(!['NETWORK_ERROR','TIMEOUT'].includes(e.code)){pending.current=null;state.reload();}}finally{setBusy(false);}
  }
  const row=state.data?.complaint;
  const effectiveStatus=status===row?.status?'RESOLVED':status;
  return <Modal title={`Phản ánh #${id}`} onClose={onClose} busy={busy}><div className="dialog-body"><ErrorNotice error={state.error} onRetry={state.reload}/>{state.loading?<Loading/>:row&&<>
    <h2>{row.subject}</h2><p style={{whiteSpace:'pre-wrap'}}>{row.description}</p><p>Trạng thái: {statusLabel[row.status]}</p>{row.resolutionNote&&<div className="notice">{row.resolutionNote}</div>}
    {['OPEN','IN_REVIEW'].includes(row.status)&&<form onSubmit={submit}><fieldset disabled={busy||Boolean(pending.current)}><Field label="Kết quả" name="complaintStatus" as="select" value={effectiveStatus} onChange={e=>setStatus(e.target.value)}>{Object.entries(statusLabel).filter(([value])=>value!=='OPEN'&&value!==row.status).map(([value,label])=><option key={value} value={value}>{label}</option>)}</Field><Field label="Nội dung gửi người phản ánh" name="resolutionNote" as="textarea" required maxLength={2000} value={note} onChange={e=>setNote(e.target.value)} hint="Người phản ánh sẽ đọc nội dung này. Không đưa ghi chú nội bộ vào đây."/></fieldset><ErrorNotice error={error}/><p className="session-note">Cập nhật phản ánh không thay trạng thái booking hoặc sổ thu–hoàn tiền.</p><button className="primary" disabled={busy||(!pending.current&&(!note.trim()||effectiveStatus===row.status))}>{busy?'Đang gửi…':pending.current?'Thử lại quyết định vừa gửi':'Gửi kết quả'}</button></form>}
  </>}</div></Modal>;
}
