import React,{useRef,useState} from 'react';
import gsap from 'gsap';
import {useGSAP} from '@gsap/react';
import {date,Empty,ErrorNotice,Field,Loading,Modal,money} from './components.jsx';
import {useRemote} from './pages.jsx';
import {OutboundFinance} from './OutboundFinance.jsx';
import {downloadFinanceRows,FinanceDashboard,FinanceExportButtons,FinanceVouchers,PlatformExpenses} from './FinanceDashboard.jsx';

gsap.registerPlugin(useGSAP);
const statuses={APPLIED:'Đã phân bổ',EXCESS:'Có tiền thừa',UNMATCHED:'Chưa khớp mã',INELIGIBLE:'Không đủ điều kiện',LATE:'Đến muộn'};
const purposes={BOOKING_ADVANCE:'Trả trước',BOOKING_BALANCE:'Trả phần còn lại',BOOKING_ADJUSTMENT:'Thanh toán bổ sung',
  HOUSEHOLD_FEE:'Phí định kỳ',DEBT_REPAYMENT:'Thu hồi công nợ'};
const operations={NORMAL:'Bình thường',PAUSED:'Tạm nghỉ',SUSPENDED:'Tạm đình chỉ',TERMINATED:'Chấm dứt'};
const cooperationStatuses={NOT_ACTIVATED:'Chưa kích hoạt',ACTIVE:'Đang hoạt động',EXPIRING:'Sắp hết hạn',EXPIRED:'Hết hạn',
  PAUSED:'Tạm nghỉ',SUSPENDED:'Tạm đình chỉ',TERMINATED:'Đã chấm dứt'};

function useCommand(api,onSuccess){
  const [busy,setBusy]=useState(false),[error,setError]=useState(null);
  return {busy,error,run:async(method,path,body)=>{
    if(busy)return;
    setBusy(true);setError(null);
    try{const result=await api.request(method,path,{body});onSuccess?.(result);}
    catch(failure){setError(failure);}
    finally{setBusy(false);}
  }};
}

export function FinanceConsole({api,source,cooperationEnabled,outboundEnabled,onBooking,onFulfillment,onClose,
  initialTab='dashboard',initialQueue={},embedded=false,onNavigate}){
  const [tab,setTab]=useState(initialTab),[queue,setQueue]=useState(initialQueue),scope=useRef(null);
  useGSAP(()=>{
    const media=gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)',()=>{
      gsap.from('.finance-content',{opacity:0,y:4,duration:.18});
    });
    return ()=>media.revert();
  },{scope,dependencies:[tab],revertOnUpdate:true});
  const content=<div className={embedded?'finance-page':'dialog-body finance-dialog-body'} ref={scope}>
      <p className="notice">{source==='PLATFORM_VERIFIED'?'SePay Production · Giao dịch thật':source==='SEPAY_SANDBOX'?'SePay Sandbox':'Dữ liệu mô phỏng'}</p>
      {!embedded&&<div className="segmented" role="group" aria-label="Nghiệp vụ tài chính">
        {[['dashboard','Tổng quan'],['receipts','Tiền vào'],...(outboundEnabled?[['outbound','Quyết toán và tiền ra'],['vouchers','Voucher']]:[]),
          ['expenses','Chi phí nền tảng'],['policies','Chính sách'],...(cooperationEnabled?[['cooperation','Hợp tác và phí định kỳ']]:[])]
          .map(([key,label])=><button type="button" key={key} onClick={()=>setTab(key)} aria-pressed={key===tab}>{label}</button>)}
      </div>}
      <div className="finance-content">
        {tab==='dashboard'&&<FinanceDashboard api={api} source={source} onFulfillment={onFulfillment}
          onQueue={outboundEnabled||onNavigate?(filters,section='orders')=>{
            if(onNavigate)onNavigate(section,filters);
            else{setQueue({filters,section});setTab('outbound');}
          }:undefined}/>}
        {tab==='receipts'&&<Receipts api={api} source={source} onBooking={onBooking} initialReview={queue.filters?.needsReview==='true'}/>}
        {tab==='outbound'&&<OutboundFinance api={api} onBooking={onBooking} onNavigate={onNavigate} initialFilters={queue.filters} initialTab={queue.section} independent={embedded}/>}
        {tab==='expenses'&&(source==='PLATFORM_VERIFIED'?<p className="notice">Chưa mở ghi nhận chi phí trên nguồn thanh toán Production.</p>:<PlatformExpenses api={api} source={source}/>)}
        {tab==='vouchers'&&<FinanceVouchers api={api} production={source==='PLATFORM_VERIFIED'}/>}
        {tab==='policies'&&<><Policies api={api}/>{(outboundEnabled||source==='PLATFORM_VERIFIED')&&<FulfillmentPolicies api={api}/>}</>}
        {tab==='cooperation'&&<Cooperation api={api} source={source} initialHousehold={queue.filters?.payoutHouseholdId}/>}
      </div>
    </div>;
  return embedded?content:<Modal title="Tài chính" wide onClose={onClose}>{content}</Modal>;
}

function ReceiptReview({api,receipt,onClose}){
  const path=`/admin/finance/receipts/${receipt.id}/notes`;
  const [pages,setPages]=useState([]),[note,setNote]=useState(''),[saved,setSaved]=useState(false);
  const key=useRef(null),posting=useRef(false);
  const state=useRemote(api,path,{before:pages.at(-1)});
  const save=useCommand(api,()=>{
    setSaved(true);setNote('');key.current=null;setPages([]);state.reload();
  });
  async function submit(event){
    event.preventDefault();
    if(posting.current||note.trim().length<5)return;
    posting.current=true;
    try{
      key.current??=crypto.randomUUID();
      await save.run('POST',path,{note:note.trim(),idempotencyKey:key.current});
    }finally{posting.current=false;}
  }
  return <Modal title="Đối chiếu giao dịch" busy={save.busy} onClose={onClose}>
    <p>{date(receipt.receivedAt)} · {statuses[receipt.disposition]} · Đã nhận {money(receipt.receivedVnd)}</p>
    <p>Tham chiếu ngân hàng · {receipt.bankReference??'Chưa có'}</p>
    <p>Chưa phân bổ khi nhận · {money(receipt.receivedVnd-receipt.appliedVnd)}</p>
    <p>Đối chiếu người chuyển, thời gian, mã và số tiền với chứng từ. Ghi chú chỉ lưu căn cứ kiểm tra. Việc phân bổ hoặc hoàn tiền cần xử lý riêng theo đơn đã xác minh.</p>
    <ErrorNotice error={state.error??save.error} onRetry={state.error?state.reload:undefined}/>
    {state.data?.canReview&&receipt.receivedVnd>receipt.appliedVnd&&<form className="form-stack" onSubmit={submit}>
      <Field as="textarea" label="Căn cứ và việc cần xử lý tiếp" name="note" required minLength={5} maxLength={2000}
        value={note} disabled={save.busy} onChange={event=>{key.current=null;setSaved(false);setNote(event.target.value);}}/>
      <button className="primary" disabled={save.busy||note.trim().length<5}>Lưu ghi chú đối chiếu</button>
    </form>}
    {saved&&<p role="status">Đã lưu ghi chú. Trạng thái thanh toán giữ nguyên.</p>}
    <h4>Nhật ký kiểm tra</h4>
    {state.loading?<Loading/>:state.data?.items.length===0?<p>Chưa có ghi chú.</p>:state.data?.items.map(item=>
      <article key={item.id}><small>{date(item.at)} · {item.author??'Quản trị viên'}</small><p>{item.note}</p></article>)}
    {pages.length>0&&<button className="text-button" onClick={()=>setPages(p=>p.slice(0,-1))}>Mới hơn</button>}
    {state.data?.nextBefore&&<button className="text-button" onClick={()=>setPages(p=>[...p,state.data.nextBefore])}>Cũ hơn</button>}
  </Modal>;
}

function Receipts({api,source,onBooking,initialReview=false}){
  const [inspecting,setInspecting]=useState(null);
  const [history,setHistory]=useState([]),[issuesOnly,setIssuesOnly]=useState(initialReview);
  const before=history.at(-1);
  const path='/admin/finance/receipts',query=issuesOnly?{needsReview:'true'}:{};
  const state=useRemote(api,path,{...query,before});
  const reconcile=useCommand(api,state.reload);
  const items=state.data?.items??[];
  function submit(event){
    event.preventDefault();
    const transactionId=new FormData(event.currentTarget).get('transactionId').trim();
    reconcile.run('POST','/admin/finance/reconcile',{transactionId});
  }
  const code=row=>row.bookingId?`DC-${row.bookingId.padStart(6,'0')}`:row.paymentCode??'Chưa khớp mã';
  return <section>
    {state.data?.sync?.mode==='POLLING'&&<p role="status">
      {({STARTING:'Đang kiểm tra kết nối SePay',HEALTHY:'Đồng bộ SePay đang hoạt động',
        RETRYING:'Tạm gián đoạn đồng bộ, hệ thống sẽ thử lại',
        CONFIGURATION_REQUIRED:'Kiểm tra token và UUID tài khoản trong môi trường SePay đã chọn'})[state.data.sync.status]}
      {state.data.sync.lastSuccessAt&&` · Lần thành công gần nhất ${date(state.data.sync.lastSuccessAt)}`}
    </p>}
    {state.data?.sync?.exceptions?.length>0&&<p role="status">
      {state.data.sync.exceptions.reduce((sum,row)=>sum+row.count,0)} giao dịch bị cách ly vì dữ liệu không khớp
    </p>}
    {source==='PLATFORM_VERIFIED'&&<p role="status">Webhook {state.data?.sync?.webhookEnabled?'đã cấu hình khóa xác thực':'chưa cấu hình khóa xác thực'} · {state.data?.sync?.webhooks?.find(row=>row.status==='VERIFIED')?.count??0} đã xác minh · {state.data?.sync?.webhooks?.find(row=>row.status==='PENDING')?.count??0} chờ đối chiếu · {state.data?.sync?.webhooks?.find(row=>row.status==='REVIEW')?.count??0} cần kiểm tra.</p>}
    {source==='PLATFORM_VERIFIED'&&state.data?.sync&&(!state.data.sync.policyReady||!state.data.sync.fulfillmentReady)&&<p className="notice">Cần có phiên bản chính sách tài chính và chính sách phục vụ đang hiệu lực để mở thanh toán VietQR.</p>}
    {source==='PLATFORM_VERIFIED'&&Boolean(state.data?.sync?.webhookReview?.length)&&<details className="offer"><summary>Webhook đang chờ hoặc cần đối soát (20 mục gần nhất)</summary>{state.data.sync.webhookReview.map(row=><p key={row.webhookId}>#{row.webhookId} · {money(row.amountVnd)} · {date(row.receivedAt)} · {row.status==='REVIEW'?'Cần kiểm tra':'Chờ xác minh'}{row.reason&&` · ${row.reason}`} · {row.bankReference??'Chưa có tham chiếu'}</p>)}</details>}
    {source==='SEPAY_SANDBOX'&&state.data&&state.data.sync?.mode!=='POLLING'&&<form className="inline-filter" onSubmit={submit}>
      <Field label="ID giao dịch SePay Sandbox" name="transactionId" required/>
      <button type="submit" className="secondary" disabled={reconcile.busy}>Đối soát giao dịch</button>
    </form>}
    <label><input type="checkbox" checked={issuesOnly} onChange={event=>{setIssuesOnly(event.target.checked);setHistory([]);}}/> Xem khoản cần đối soát</label>
    {!state.loading&&<FinanceExportButtons name="nep-doi-soat-tien-vao.csv" items={items}
      columns={[[ 'Môi trường',()=>source],['Đơn / mã thanh toán',code],['Chủ thể',row=>row.subjectName],
        ['Mục đích',row=>purposes[row.purpose]],['Mã thanh toán',row=>row.paymentCode],['Đã nhận (đ)',row=>row.receivedVnd],
        ['Đã phân bổ (đ)',row=>row.appliedVnd],['Trạng thái',row=>statuses[row.disposition]],['Thời điểm',row=>date(row.receivedAt)],
        ['Tham chiếu ngân hàng',row=>row.bankReference],['ID đối soát',row=>row.transactionId]]}
      loadPage={cursor=>api.request('GET',path,{query:{...query,before:cursor}})}/>}
    <ErrorNotice error={state.error??reconcile.error} onRetry={state.error?state.reload:undefined}/>
    {state.loading?<Loading/>:items.length===0?<Empty>Chưa có giao dịch trong trang này.</Empty>:
      <div className="table-wrap"><table><thead><tr><th>Đơn / chủ thể</th><th>Mục đích</th><th>Đã nhận</th><th>Đã phân bổ</th><th>Trạng thái</th><th>Thời điểm</th><th>Chi tiết</th></tr></thead>
        <tbody>{items.map(row=><tr key={row.id}><td>{row.bookingId&&onBooking?
          <button className="text-button" type="button" onClick={()=>onBooking(row.bookingId)}>Xem đơn {code(row)}</button>:<strong>{code(row)}</strong>}
          <small>{row.subjectName??'Chưa xác định chủ thể'}</small>
          {!row.bookingId&&row.receivedVnd>row.appliedVnd&&<small>Chờ đối chiếu người chuyển và mục đích trước khi xử lý.</small>}</td>
          <td>{purposes[row.purpose]??'Chưa xác định'}</td>
          <td>{money(row.receivedVnd)}</td><td>{money(row.appliedVnd)}</td><td>{statuses[row.disposition]??row.disposition}</td><td>{date(row.receivedAt)}</td>
          <td><button type="button" className="text-button" onClick={()=>setInspecting(row)}>Nhật ký đối chiếu</button>
            <details><summary>Xem tham chiếu</summary><p>{row.bankReference??'Chưa có tham chiếu ngân hàng'}</p><p>{row.paymentCode}</p>
            <button className="text-button" type="button" onClick={()=>navigator.clipboard.writeText(row.transactionId)}>Sao chép ID</button></details></td></tr>)}</tbody>
      </table></div>}
    {inspecting&&<ReceiptReview api={api} receipt={inspecting} onClose={()=>setInspecting(null)}/>}
    <div className="toolbar">
      {before&&<button className="secondary" onClick={()=>setHistory(values=>values.slice(0,-1))}>Trang trước</button>}
      {state.data?.nextBefore&&<button className="secondary" onClick={()=>setHistory(values=>[...values,state.data.nextBefore])}>Trang sau</button>}
    </div>
  </section>;
}

const policyFields=[
  ['advancePercent','Trả trước (%)',1,100],['paymentMinutes','Hạn thanh toán (phút)',1,1440],
  ['monthlyFeeVnd','Phí định kỳ (đồng/tháng)',0,999999999999999],
  ['transactionFeeBps','Phí giao dịch (điểm cơ bản, 300 = 3%)',0,10000],['agreementMonths','Thời hạn hợp tác (tháng)',1,120],
];
function Policies({api}){
  const state=useRemote(api,'/admin/finance/policies'),command=useCommand(api,state.reload);
  const [editing,setEditing]=useState(false);
  const items=state.data?.items??[];
  function submit(event){
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const body=Object.fromEntries(policyFields.map(([key])=>[key,Number(data.get(key))]));
    body.effectiveAt=new Date(data.get('effectiveAt')).toISOString();
    command.run('POST','/admin/finance/policies',body);
  }
  return <section>
    <ErrorNotice error={state.error??command.error}/>
    {state.loading?<Loading/>:items.map(policy=><article className="offer" key={policy.id}>
      <strong>Phiên bản #{policy.id}</strong><p>Hiệu lực {date(policy.effectiveAt)}</p>
      <p>{money(policy.monthlyFeeVnd)}/tháng · Phí giao dịch {policy.transactionFeeBps/100}% · Trả trước {policy.advancePercent}%</p>
    </article>)}
    <button className="secondary" onClick={()=>setEditing(value=>!value)}>{editing?'Đóng biểu mẫu':'Thêm phiên bản'}</button>
    {editing&&<form className="form-stack" onSubmit={submit}>
      {policyFields.map(([key,label,min,max])=><Field key={key} label={label} name={key} type="number" min={min} max={max} defaultValue={items[0]?.[key]} required/>)}
      <Field label="Thời điểm hiệu lực" type="datetime-local" name="effectiveAt" required/>
      <button className="primary" type="submit" disabled={command.busy}>Lưu phiên bản</button>
    </form>}
  </section>;
}

const fulfillmentFields=[
  ['standardGuarantee','Bảo đảm tiêu chuẩn (%)',0,100,30],['specialGuarantee','Bảo đảm nhóm đặc biệt (%)',0,100,50],
  ['earlyHours','Hủy sớm (giờ trước phục vụ)',1,720,72],['middleHours','Hủy sát giờ từ (giờ)',1,720,24],
  ['middleRate','Bồi hoàn khi hủy trong khoảng giữa (%)',0,100,50],['lateRate','Bồi hoàn khi hủy sát giờ (%)',0,100,100],
  ['noShowRate','Bồi hoàn khi xác định vắng mặt (%)',0,100,100],['waitMinutes','Thời gian chờ khách (phút)',1,1440,30],
  ['confirmHours','Thời hạn phản hồi (giờ)',1,720,72],['exceptionHours','Đưa vào ngoại lệ sau (giờ)',1,720,120],
  ['cancellationHours','Thời hạn phản hồi yêu cầu hủy (giờ)',1,720,24],
  ['refundBusinessDays','Hạn hoàn dự kiến (ngày làm việc)',1,30,3],['payoutBusinessDays','Hạn giải ngân dự kiến (ngày làm việc)',1,30,2],
];
function FulfillmentPolicies({api}){
  const path='/admin/finance/fulfillment-policies';
  const state=useRemote(api,path),command=useCommand(api,state.reload);
  const items=state.data?.items??[],current=items.find(row=>row.id===state.data.currentId);
  function save(event){
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const terms=Object.fromEntries(fulfillmentFields.map(([key])=>[key,Number(data.get(key))]));
    for(const key of ['specialServiceIds','specialCategoryIds'])terms[key]=[...new Set(data.get(key).split(/[\s,]+/).filter(Boolean))];
    command.run('POST',path,{terms,effectiveAt:new Date(`${data.get('effectiveAt')}+07:00`).toISOString()});
  }
  return <section><h3>Bảo đảm hủy, thời hạn và phục vụ</h3>
    <p>Bảo đảm khi hủy xác định phần bồi hoàn. Tỷ lệ trả trước được cấu hình ở nhóm phí.</p>
    <ErrorNotice error={state.error??command.error}/>
    {state.loading?<Loading/>:<>
      {items.map(row=><details className="offer" key={row.id}><summary>Phiên bản #{row.id} · {row.id===state.data.currentId?'Hiện hành':Date.parse(row.effectiveAt)>Date.now()?'Hiệu lực tương lai':'Lịch sử'} · {date(row.effectiveAt)}</summary>
        <dl className="finance-figures">{fulfillmentFields.map(([key,label,,,fallback])=><div key={key}><dt>{label}</dt><dd>{row.terms[key]??fallback}</dd></div>)}</dl>
        <p>Nhóm đặc biệt {row.terms.specialCategoryIds?.join(', ')||'Chưa có'} · Dịch vụ đặc biệt {row.terms.specialServiceIds?.join(', ')||'Chưa có'}</p>
      </details>)}
      <details className="offer"><summary>Tạo phiên bản chính sách</summary><form className="finance-filter-grid" onSubmit={save} key={current?.id}>
        {fulfillmentFields.map(([key,label,min,max,fallback])=><Field key={key} name={key} label={label} type="number" min={min} max={max} defaultValue={current?.terms[key]??fallback} required/>)}
        <Field label="Mã danh mục dịch vụ đặc biệt" name="specialCategoryIds" defaultValue={current?.terms.specialCategoryIds?.join(', ')??''}/>
        <Field label="Mã dịch vụ đặc biệt" name="specialServiceIds" defaultValue={current?.terms.specialServiceIds?.join(', ')??''}/>
        <Field label="Hiệu lực theo giờ Việt Nam" name="effectiveAt" type="datetime-local" required/>
        <button className="primary" disabled={command.busy}>Lưu phiên bản</button>
      </form></details>
    </>}
  </section>;
}

function Cooperation({api,source,initialHousehold}){
  const [household,setHousehold]=useState(initialHousehold??null),[verificationPages,setVerificationPages]=useState([]);
  const pending=useRemote(api,'/admin/cooperation/payout-verifications',{before:verificationPages.at(-1)});
  const [filters,setFilters]=useState({}),[pages,setPages]=useState([]);
  const list=useRemote(api,'/admin/cooperation',{...filters,before:pages.at(-1)});
  const revenue=useRemote(api,'/admin/cooperation/revenue');
  const adminAction=useCommand(api,revenue.reload);
  function terms(event){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    adminAction.run('POST','/admin/cooperation/terms',{body:form.get('body'),effectiveAt:new Date(form.get('effectiveAt')).toISOString()});
  }
  return <section>
    <h3>Xác minh tài khoản nhận tiền{pending.data&&` · ${pending.data.total} hồ sơ`}</h3>
    <ErrorNotice error={pending.error} onRetry={pending.reload}/>
    {pending.data?.items.map(row=><p key={row.householdId}><button className="text-button" onClick={()=>setHousehold(row.householdId)}>{row.name}</button> · {row.bank} •••• {row.last4}</p>)}
    {verificationPages.length>0&&<button className="secondary" onClick={()=>setVerificationPages(old=>old.slice(0,-1))}>Trang xác minh trước</button>}
    {pending.data?.nextBefore&&<button className="secondary" onClick={()=>setVerificationPages(old=>[...old,pending.data.nextBefore])}>Trang xác minh sau</button>}
    {household&&<HouseholdCooperation key={household} api={api} id={household} source={source}
      onChanged={()=>{revenue.reload();list.reload();pending.reload();}}/>}
    <h3>Doanh thu phí định kỳ</h3>
    <ErrorNotice error={revenue.error??adminAction.error}/>
    {revenue.data&&<div className="comparison">
      <p>Đã thu <strong>{money(revenue.data.paidVnd)}</strong></p>
      <p>Đã ghi nhận <strong>{money(revenue.data.recognizedVnd)}</strong></p>
      <p>Chờ ghi nhận <strong>{money(revenue.data.deferredVnd)}</strong></p>
    </div>}
    <button className="secondary" disabled={adminAction.busy} onClick={()=>adminAction.run('POST','/admin/cooperation/revenue/recognize')}>Phân bổ kỳ đã kết thúc</button>
    <details className="offer">
      <summary>Thêm phiên bản thỏa thuận</summary>
      <form className="form-stack" onSubmit={terms}>
        <Field label="Điều khoản" as="textarea" name="body" minLength={30} maxLength={12000} required/>
        <Field label="Thời điểm hiệu lực" name="effectiveAt" type="datetime-local" required/>
        <button className="primary" disabled={adminAction.busy}>Lưu điều khoản</button>
      </form>
    </details>
    <form className="inline-filter" onSubmit={event=>{
      event.preventDefault();
      setFilters(Object.fromEntries([...new FormData(event.currentTarget)].flatMap(([key,value])=>value.trim()?[[key,value.trim()]]:[])));
      setPages([]);
    }}>
      <Field label="Tên hoặc mã hộ dân" name="q" maxLength={120}/>
      <Field label="Trạng thái hợp tác" name="status" as="select"><option value="">Tất cả</option>
        {Object.entries(cooperationStatuses).map(([key,title])=><option key={key} value={key}>{title}</option>)}</Field>
      <Field label="Hạn gia hạn đến ngày" name="renewBefore" type="date"/>
      <button type="submit" className="secondary">Lọc hộ hợp tác</button>
    </form>
    <ErrorNotice error={list.error} onRetry={list.reload}/>
    {list.loading?<Loading/>:!list.data?.items.length?<Empty>Chưa có hộ phù hợp.</Empty>:<div className="table-wrap"><table>
      <thead><tr><th>Hộ dân</th><th>Trạng thái</th><th>Kỳ phí đến</th><th>Hạn gia hạn</th><th>Hồ sơ</th></tr></thead>
      <tbody>{list.data.items.map(row=><tr key={row.id}><td>{row.title}<small>Hộ #{row.id}</small></td>
        <td>{cooperationStatuses[row.status]}</td><td>{row.paidThrough?date(row.paidThrough):'—'}</td>
        <td>{row.renewalAt?date(row.renewalAt):'—'}</td><td><button type="button" className="text-button" onClick={()=>setHousehold(row.id)}>Xem hồ sơ hợp tác</button></td>
      </tr>)}</tbody></table></div>}
    <div className="toolbar">{pages.length>0&&<button className="secondary" onClick={()=>setPages(old=>old.slice(0,-1))}>Trang trước</button>}
      {list.data?.nextBefore&&<button className="secondary" onClick={()=>setPages(old=>[...old,list.data.nextBefore])}>Trang sau</button>}</div>
  </section>;
}

function HouseholdCooperation({api,id,source,onChanged}){
  const path=`/admin/cooperation/${id}`;
  const attempt=useRef(null);
  const state=useRemote(api,path),command=useCommand(api,()=>{attempt.current=null;state.reload();onChanged();});
  const data=state.data;
  const [operation,setOperation]=useState('NORMAL'),[reason,setReason]=useState('');
  const [accountReason,setAccountReason]=useState('');
  function simulateFee(invoice){
    const amountVnd=invoice.amountVnd-invoice.appliedVnd;
    if(attempt.current?.intentId!==invoice.intentId||attempt.current.amountVnd!==amountVnd){
      attempt.current={intentId:invoice.intentId,amountVnd,idempotencyKey:crypto.randomUUID()};
    }
    command.run('POST',`/admin/finance/demo-fees/${invoice.intentId}`,{amountVnd,idempotencyKey:attempt.current.idempotencyKey});
  }
  return <article className="offer">
    <ErrorNotice error={state.error??command.error} onRetry={state.error?state.reload:undefined}/>
    {state.loading?<Loading/>:data&&<>
      <h4>Hộ #{data.householdId} · {cooperationStatuses[data.status]}</h4>
      {data.agreement&&<p>Thỏa thuận #{data.agreement.id} đến {date(data.agreement.endsAt)}</p>}
      {data.paidThrough&&<p>Đã đóng phí đến {date(data.paidThrough)}</p>}
      {data.payout&&<section>
        <p>{data.payout.bank} · {data.payout.recipient.holder} · {data.payout.recipient.accountNumber}</p>
        {data.payout.verifiedAt?<p>Đã xác minh {date(data.payout.verifiedAt)}</p>:data.payout.supplementReason?
          <p>Đã yêu cầu bổ sung · {data.payout.supplementReason}</p>:<>
          <button className="secondary" disabled={command.busy} onClick={()=>command.run('POST',`${path}/verify-payout`,
            {version:data.payout.version,last4:data.payout.last4})}>Xác minh tài khoản</button>
          <form className="inline-filter" onSubmit={event=>{
            event.preventDefault();
            command.run('POST',`${path}/payout-supplement`,{version:data.payout.version,last4:data.payout.last4,reason:accountReason});
          }}>
            <Field label="Thông tin hộ cần bổ sung" name="accountReason" minLength={5} maxLength={1000} required
              value={accountReason} onChange={event=>setAccountReason(event.target.value)}/>
            <button className="secondary" disabled={command.busy}>Yêu cầu bổ sung</button>
          </form></>}
      </section>}
      <form className="inline-filter" onSubmit={event=>{event.preventDefault();command.run('PATCH',`${path}/operation`,{operation,reason});}}>
        <Field label="Hoạt động" as="select" name="operation" value={operation} onChange={event=>setOperation(event.target.value)}>
          {Object.entries(operations).map(([key,title])=><option key={key} value={key}>{title}</option>)}
        </Field>
        <Field label="Lý do" name="reason" minLength={5} maxLength={1000} value={reason} onChange={event=>setReason(event.target.value)} required/>
        <button className="secondary" disabled={command.busy}>Lưu trạng thái</button>
      </form>
      {data.invoices.length>0&&<button className="secondary" onClick={()=>downloadFinanceRows(`nep-phi-ky-ho-${data.householdId}.csv`,
        [['Môi trường','Mã hộ','Mã thanh toán','Số tháng','Phí kỳ (đ)','Đã phân bổ (đ)','Hạn','Đã thanh toán lúc','Trạng thái'],
          ...data.invoices.map(invoice=>[data.source,data.householdId,invoice.referenceCode,invoice.months,invoice.amountVnd,
            invoice.appliedVnd,invoice.expiresAt,invoice.paidAt,invoice.status])])}>Tải bảng kê phí định kỳ</button>}
      {data.invoices.map(invoice=><div className="offer" key={invoice.claimId}>
        <strong>{invoice.months} tháng · {money(invoice.amountVnd)}</strong>
        <p>{invoice.referenceCode} · {invoice.paidAt?'Đã đóng':'Đã nhận '+money(invoice.appliedVnd)}</p>
        {source==='DEMO'&&invoice.status==='OPEN'&&<button className="secondary" disabled={command.busy}
          onClick={()=>simulateFee(invoice)}>Mô phỏng đóng phí</button>}
      </div>)}
    </>}
  </article>;
}
