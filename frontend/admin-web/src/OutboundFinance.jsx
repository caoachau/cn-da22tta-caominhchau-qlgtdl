import React,{useRef,useState} from 'react';
import gsap from 'gsap';
import {useGSAP} from '@gsap/react';
import {date,Empty,ErrorNotice,Field,Loading,money} from './components.jsx';
import {useRemote} from './pages.jsx';
import {FinanceExportButtons} from './FinanceDashboard.jsx';

gsap.registerPlugin(useGSAP);
const orderPath='/admin/finance/outbound-orders';
const statusLabels={READY:'Chờ thực hiện',EXECUTING:'Đang thực hiện',RECONCILING:'Chờ đối soát',BLOCKED:'Tạm khóa',
  UNKNOWN:'Chưa rõ kết quả',MISMATCH:'Sai lệch cần xử lý',FAILED:'Thất bại',COMPLETED:'Đã đối soát mô phỏng',CANCELLED:'Đã hủy lệnh'};
const kindLabels={PAYOUT:'Giải ngân',REFUND:'Hoàn tiền'};
const bookingCode=id=>`DC-${id.padStart(6,'0')}`;
const pastDisbursementDeadline=order=>!['COMPLETED','CANCELLED','FAILED'].includes(order.status)&&Date.parse(order.dueAt)<Date.now();

function useAction(api,done){
  const [busy,setBusy]=useState(false),[error,setError]=useState(null);
  async function run(method,path,body){
    if(busy)return;
    setBusy(true);setError(null);
    try{done(await api.request(method,path,{body}));}
    catch(failure){setError(failure);}
    finally{setBusy(false);}
  }
  return {run,busy,error};
}

function Pager({state,history,setHistory}){
  return <div className="toolbar">
    {history.length>0&&<button className="secondary" onClick={()=>setHistory(old=>old.slice(0,-1))}>Trang trước</button>}
    {state.data?.nextBefore&&<button className="secondary" onClick={()=>setHistory(old=>[...old,state.data.nextBefore])}>Trang sau</button>}
  </div>;
}

export function OutboundFinance({api,onBooking,initialFilters,initialTab='settlements',independent=false}){
  const [tab,setTab]=useState(initialTab),scope=useRef(null);
  useGSAP(()=>{
    const media=gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)',()=>gsap.from('.outbound-content',{opacity:0,y:4,duration:.18}));
    return ()=>media.revert();
  },{scope,dependencies:[tab],revertOnUpdate:true});
  return <section ref={scope}>
    {!independent&&<div className="toolbar" role="group" aria-label="Quyết toán và tiền ra">
      {[['settlements','Chờ quyết toán'],['payout','Khoản phải trả hộ'],['refund','Khoản phải hoàn'],['orders','Lệnh chi'],['exceptions','Ngoại lệ lệnh chi'],['debt','Công nợ']].map(([id,label])=>
        <button key={id} className={id===tab?'primary':'secondary'} aria-pressed={id===tab} onClick={()=>setTab(id)}>{label}</button>)}
    </div>}
    <div className="outbound-content" key={tab}>
      {['orders','exceptions'].includes(tab)?<OutboundOrders api={api} onBooking={onBooking} exceptions={tab==='exceptions'} initialFilters={initialFilters}/>:<BookingQueue api={api} tab={tab} onBooking={onBooking}/>}
    </div>
  </section>;
}

function BookingQueue({api,tab,onBooking}){
  const [history,setHistory]=useState([]),[selected,setSelected]=useState([]),[order,setOrder]=useState(null);
  const attempt=useRef(null),first=selected[0];
  const path=tab==='settlements'?'/admin/finance/settlements':`/admin/finance/outbound-balances/${tab}`;
  const state=useRemote(api,path,{
    ...(history.length?{before:history.at(-1)}:{}),
  });
  const action=useAction(api,result=>{setOrder(result.order);setSelected([]);attempt.current=null;state.reload();});
  const toggle=row=>setSelected(values=>values.some(item=>item.id===row.id)?values.filter(item=>item.id!==row.id):[...values,row]);
  function create(){
    const bookingIds=selected.map(row=>row.id);
    const signature=bookingIds.join(',');
    if(attempt.current?.signature!==signature)attempt.current={signature,idempotencyKey:crypto.randomUUID()};
    action.run('POST',orderPath,{kind:'PAYOUT',bookingIds,idempotencyKey:attempt.current.idempotencyKey});
  }
  return <section>
    <ErrorNotice error={state.error??action.error} onRetry={state.error?state.reload:undefined}/>
    {order&&<p role="status">Đã lập lệnh {order.code} · {money(order.amountVnd)}.</p>}
    {!state.loading&&<FinanceExportButtons name={`nep-${tab}-demo.csv`} items={state.data?.items}
      columns={[[ 'Môi trường',()=> 'DEMO'],['Đơn',row=>bookingCode(row.id)],['Hộ dân',row=>row.householdId],
        ['Trạng thái đơn',row=>row.status],['Số tiền (đ)',row=>row.totalVnd??row.amountVnd]]}
      loadPage={before=>api.request('GET',path,{query:{before}})}/>}
    {state.loading?<Loading/>:!state.data?.items.length?<Empty>Chưa có đơn cần xử lý trong trang này.</Empty>:
      <div className="table-wrap"><table><thead><tr>{tab==='payout'&&<th scope="col">Chọn đơn</th>}<th scope="col">Đơn</th>
        <th scope="col">Hộ dân</th><th scope="col">Số tiền</th>{tab==='debt'&&<><th>Căn cứ</th><th>Hạn thanh toán</th><th>Người chốt</th></>}<th scope="col">Chi tiết</th></tr></thead>
        <tbody>{state.data.items.map(row=><tr key={row.id}>
          {tab==='payout'&&<td><input type="checkbox" aria-label={`Chọn ${bookingCode(row.id)}`}
            checked={selected.some(item=>item.id===row.id)} disabled={Boolean(first&&first.householdId!==row.householdId)||
              (selected.length>=20&&!selected.some(item=>item.id===row.id))} onChange={()=>toggle(row)}/></td>}
          <td>{bookingCode(row.id)}</td><td>Hộ #{row.householdId}</td><td>{money(row.totalVnd??row.amountVnd)}</td>
          {tab==='debt'&&<><td>{row.basis??'Phát sinh trên sổ công nợ'}</td><td>{row.dueAt?date(row.dueAt):'Chưa phát hành yêu cầu trả'}</td><td>{row.reviewedBy?`Quản trị #${row.reviewedBy}`:'Chưa có'}</td></>}
          <td><button className="text-button" onClick={()=>onBooking(row.id)}>Xem đơn</button></td>
        </tr>)}</tbody></table></div>}
    {tab==='payout'&&selected.length>0&&<div className="toolbar">
      <strong>{selected.length} đơn · {money(selected.reduce((sum,row)=>sum+row.amountVnd,0))}</strong>
      <button className="primary" disabled={action.busy} onClick={create}>Dành tiền và lập lệnh giải ngân</button>
    </div>}
    <Pager state={state} history={history} setHistory={setHistory}/>
  </section>;
}

function OutboundOrders({api,onBooking,exceptions=false,initialFilters={}}){
  const [filters,setFilters]=useState(initialFilters),[history,setHistory]=useState([]),[selected,setSelected]=useState(null);
  const query={...filters,...(exceptions?{exceptions:'true'}:{})};
  const state=useRemote(api,orderPath,{...query,...(history.length?{before:history.at(-1)}:{})});
  function search(event){
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    setFilters(Object.fromEntries([...data.entries()].flatMap(([key,value])=>value.trim()?[[key,key==='code'?value.trim().toUpperCase():value.trim()]]:[])));
    setHistory([]);setSelected(null);
  }
  return <section>
    <form className="inline-filter" onSubmit={search}>
      <Field label="Loại lệnh" name="kind" as="select" defaultValue={initialFilters.kind??''}><option value="">Tất cả</option>
        {Object.entries(kindLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}
      </Field>
      <Field label="Trạng thái" name="status" as="select" defaultValue={initialFilters.status??''}><option value="">Tất cả</option>
        {Object.entries(statusLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}
      </Field>
      <Field label="Mã lệnh" name="code"/><Field label="Mã hộ dân" name="householdId" pattern="[1-9][0-9]{0,19}"/>
      <label><input type="checkbox" name="overdue" value="true" defaultChecked={initialFilters.overdue==='true'}/> Chỉ lệnh quá hạn</label>
      <button type="submit" className="secondary">Lọc lệnh</button>
    </form>
    {!state.loading&&<FinanceExportButtons name="nep-lenh-chi-demo.csv" items={state.data?.items}
      columns={[[ 'Môi trường',row=>row.source],['Mã lệnh',row=>row.code],['Hộ dân',row=>row.householdId],
        ['Loại lệnh',row=>kindLabels[row.kind]],['Trạng thái',row=>statusLabels[row.status]],['Hạn xử lý',row=>date(row.dueAt)],
        ['Đã đối soát lúc',row=>row.completedAt?date(row.completedAt):null],['Số tiền (đ)',row=>row.amountVnd]]}
      loadPage={before=>api.request('GET',orderPath,{query:{...query,before}})}/>}
    <ErrorNotice error={state.error} onRetry={state.reload}/>
    {state.loading?<Loading/>:!state.data?.items.length?<Empty>Chưa có lệnh phù hợp.</Empty>:
      <div className="table-wrap"><table><thead><tr><th>Mã lệnh</th><th>Loại lệnh</th><th>Trạng thái</th><th>Hạn xử lý</th><th>Số tiền</th>{exceptions&&<><th>Căn cứ gần nhất</th><th>Người nhận xử lý</th></>}<th></th></tr></thead>
        <tbody>{state.data.items.map(row=><tr key={row.id}><td>{row.code}<small>Hộ #{row.householdId}</small></td>
          <td>{kindLabels[row.kind]}</td><td>{statusLabels[row.status]}</td><td>{date(row.dueAt)}{pastDisbursementDeadline(row)&&<small>Quá hạn xử lý</small>}</td><td>{money(row.amountVnd)}</td>
          {exceptions&&<><td>{row.basis??'Xem nhật ký lệnh'}</td><td>{row.claimedBy?`Quản trị #${row.claimedBy}`:'Chưa nhận xử lý'}</td></>}
          <td><button className="text-button" onClick={()=>setSelected(row.id)}>Xem lệnh</button></td></tr>)}</tbody></table></div>}
    <Pager state={state} history={history} setHistory={setHistory}/>
    {selected&&<OutboundOrder key={selected} api={api} id={selected} onBooking={onBooking} onChanged={state.reload}/>}
  </section>;
}

function OutboundOrder({api,id,onBooking,onChanged}){
  const path=`${orderPath}/${id}`,state=useRemote(api,path);
  const [current,setCurrent]=useState(null);
  const action=useAction(api,result=>{setCurrent(result.order);onChanged();});
  const order=current??state.data?.order;
  const can=action=>order?.actions?.includes(action);
  const ref=useRef(crypto.randomUUID());
  function send(event,command){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const body=Object.fromEntries(form.entries());
    if(body.confirmedRecipient==='true')body.confirmedRecipient=true;
    action.run('POST',`${path}/${command}`,body);
  }
  return <article className="offer" aria-label="Chi tiết lệnh chi">
    <ErrorNotice error={state.error??action.error}/>
    {!order?<Loading/>:<>
      <h4>{kindLabels[order.kind]} {order.code}</h4>
      <p>{money(order.amountVnd)} · {statusLabels[order.status]} · Hạn {date(order.dueAt)}</p>
      <p>Tài khoản kết thúc bằng {order.recipientLast4}</p>
      {order.recipient&&<div className="notice"><strong>{order.recipient.holder}</strong> · {order.recipient.bank} · {order.recipient.accountNumber}</div>}
      {order.source==='PLATFORM_VERIFIED'&&order.transferContent&&<p className="notice">Chuyển đúng số tiền và tài khoản đã xác minh bằng ứng dụng ngân hàng. Nội dung chuyển khoản <strong>{order.transferContent}</strong>. Sau khi chuyển, nhập UUID giao dịch SePay để đối soát.</p>}
      {order.claimedBy&&<p>Admin nhận xử lý #{order.claimedBy} · {date(order.claimedAt)}</p>}
      {order.lines.map(line=><div key={line.bookingId}><p><button className="text-button" onClick={()=>onBooking(line.bookingId)}>{bookingCode(line.bookingId)}</button> · {money(line.amountVnd)} · {{RESERVED:'Đang dành',SPENT:'Đã đối soát',RELEASED:'Đã bỏ dành'}[line.reservationStatus]}</p>
        <p className="muted">{line.reservationCode}{line.settlementId&&` · Quyết toán #${line.settlementId}`}{line.obligationIds?.length>0&&` · Nghĩa vụ ${line.obligationIds.join(', ')}`}</p></div>)}
      {can('start')&&<button className="primary" disabled={action.busy} onClick={()=>action.run('POST',`${path}/start`,{})}>Nhận xử lý lệnh</button>}
      {can('record')&&<form className="form-stack" onSubmit={event=>send(event,'record')}>
        {order.source==='PLATFORM_VERIFIED'?<>
          <Field label="UUID giao dịch tiền ra trên SePay" name="transactionId" required/>
          <label><input type="checkbox" required/>Tôi đã đối chiếu đúng ngân hàng, số tài khoản và tên người nhận với lệnh này.</label>
          <input type="hidden" name="confirmedRecipient" value="true"/>
        </>:<>
        <Field label="Tham chiếu giao dịch mô phỏng" name="reference" defaultValue={ref.current} required/>
        <Field label="Kết quả chạy thử" name="outcome" as="select">
          <option value="MATCH">Khớp đúng</option><option value="FAIL">Xác nhận chưa chuyển</option>
          <option value="SHORT">Thiếu tiền</option><option value="EXCESS">Thừa tiền</option><option value="WRONG_RECIPIENT">Sai tài khoản</option>
        </Field>
        </>}
        <button className="primary" disabled={action.busy}>{order.source==='PLATFORM_VERIFIED'?'Xác minh giao dịch SePay':'Ghi giao dịch mô phỏng'}</button>
      </form>}
      {(can('cancel')||can('unknown'))&&<details>
        <summary>{can('cancel')?'Hủy lệnh chưa chi':'Báo chưa rõ kết quả'}</summary>
        <form className="form-stack" onSubmit={event=>send(event,can('cancel')?'cancel':'unknown')}>
          <Field label="Lý do" name="reason" as="textarea" minLength={5} maxLength={2000} required/>
          <button className="secondary" disabled={action.busy}>Lưu thay đổi</button>
        </form>
      </details>}
      {can('reconcile')&&<button className="secondary" disabled={action.busy}
        onClick={()=>action.run('POST',`${path}/reconcile`,{})}>{order.source==='PLATFORM_VERIFIED'?'Chốt đối soát thanh toán':'Đối soát giao dịch mô phỏng'}</button>}
      {order.mockTransfer&&<p>Kết quả Mock {order.mockTransfer.reference} · {money(order.mockTransfer.amountVnd)}
        {!order.mockTransfer.matchesRecipient&&' · Lệch tài khoản nhận'} · {date(order.mockTransfer.at)}</p>}
      {order.verifiedTransfer&&<p>Giao dịch SePay đã xác minh {order.verifiedTransfer.provider_tx_id} · {money(Number(order.verifiedTransfer.amount_vnd))}. Admin đã xác nhận thông tin người nhận.</p>}
      {can('verify')&&<details><summary>Ghi căn cứ xác minh</summary><form className="form-stack" onSubmit={event=>send(event,'verify')}>
        <Field label="Kết quả xác minh" as="select" name="finding"><option value="NOTE">Lưu ghi chú, giữ khoản đã dành</option>
          {order.noTransferAllowed&&<option value="NO_TRANSFER">Sổ Mock xác nhận chưa chuyển</option>}</Field>
        <Field label="Căn cứ hoặc mã chứng từ" name="reason" as="textarea" minLength={5} maxLength={2000} required/>
        <button className="secondary" disabled={action.busy}>Ghi lịch sử xác minh</button>
      </form></details>}
      <details><summary>Lịch sử lệnh ({order.events.length})</summary>
        {order.events.map((event,index)=><p key={index}>{date(event.at)} · {statusLabels[event.type]??'Lập lệnh'}{event.reason&&` · ${event.reason}`}</p>)}
      </details>
    </>}
  </article>;
}

export function BookingOutbound({api,data,onSaved}){
  const id=data.booking.id,view=data.outbound,bookingPath=`/admin/bookings/${id}`;
  const [recipient,setRecipient]=useState(null);
  const [downloadError,setDownloadError]=useState(null);
  const attempt=useRef(null);
  const action=useAction(api,result=>{
    attempt.current=null;
    if(result.recipient)setRecipient(result);
    else {setRecipient(null);onSaved();}
  });
  const partials=data.items.filter(item=>item.outcome==='PARTIALLY_SERVED');
  const canSettle=['COMPLETED','CANCELLED','NO_SHOW','EXPIRED','REJECTED'].includes(data.booking.status)&&!view.settlement&&data.fulfillment?.stage!=='DISPUTED';
  function withKey(path,body){
    const signature=JSON.stringify([path,body]);
    if(attempt.current?.signature!==signature)attempt.current={signature,idempotencyKey:crypto.randomUUID()};
    action.run('POST',path,{...body,idempotencyKey:attempt.current.idempotencyKey});
  }
  function settle(event){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    withKey(`${bookingPath}/settlement`,{reason:form.get('reason'),itemAwards:partials.map(item=>({itemId:item.id,
      amountVnd:Number(form.get(`award-${item.id}`)),reason:form.get(`reason-${item.id}`)}))});
  }
  async function statement(){
    setDownloadError(null);
    try{
      const blob=await api.request('GET',`${bookingPath}/finance-statement.csv`,{binary:'text/csv'});
      const url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;link.download=`nep-${bookingCode(id)}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(error){setDownloadError(error);}
  }
  return <section className="offer" aria-label="Quyết toán và tiền ra của đơn">
    <header><h3>Quyết toán và tiền ra</h3><button className="secondary" onClick={statement}>Tải chứng từ của đơn</button></header>
    <ErrorNotice error={action.error??downloadError}/>
    {view.settlement&&<><p>Quyết toán lần {view.settlement.version} · Dịch vụ hợp lệ {money(view.settlement.serviceVnd)}</p>
      <p>Phí {view.settlement.feeBps/100}% · {money(view.settlement.feeVnd)} · Hộ được hưởng {money(view.settlement.householdVnd)}</p></>}
    <p>Chờ hoàn có nguồn {money(view.refundDueVnd)} · Đã hoàn mô phỏng {money(view.refundPaidVnd)}</p>
    <p>Chờ giải ngân {money(view.payoutDueVnd)} · Đã dành {money(view.payoutReservedVnd)} · Đã chi mô phỏng {money(view.payoutSentVnd)}</p>
    {(view.debtVnd>0||view.refundUnfundedVnd>0)&&<p className="notice">Công nợ {money(view.debtVnd)} · Thiếu nguồn hoàn {money(view.refundUnfundedVnd)}</p>}
    {data.payment?.mode!=='PLATFORM_VERIFIED'&&(view.debtVnd>0||view.platformRefundUnfundedVnd>0)&&view.refundUnfundedVnd>0&&<details>
      <summary>Ứng từ nguồn dự phòng</summary>
      <form className="form-stack" onSubmit={event=>{event.preventDefault();const form=new FormData(event.currentTarget);
        withKey(`${bookingPath}/debt/fund-refund`,{amountVnd:Number(form.get('amountVnd')),reason:form.get('reason'),responsibility:form.get('responsibility')});}}>
        <Field label="Căn cứ cấp nguồn" name="responsibility" as="select">
          {view.debtVnd>0&&<option value="HOUSEHOLD">Ứng hoàn, hộ còn công nợ</option>}
          {view.platformRefundUnfundedVnd>0&&<option value="PLATFORM">Khoản do Nếp. chịu trách nhiệm</option>}
        </Field>
        <Field label="Số tiền ứng (đồng)" name="amountVnd" type="number" min={1} max={view.refundUnfundedVnd} required/>
        <Field label="Căn cứ sử dụng dự phòng" name="reason" minLength={5} maxLength={2000} required/>
        <button className="secondary" disabled={action.busy}>Ghi ứng hoàn mô phỏng</button>
      </form>
    </details>}
    {view.debtVnd>0&&<details>
      <summary>Bù trừ khoản được hộ đồng ý</summary>
      <form className="form-stack" onSubmit={event=>{event.preventDefault();const form=new FormData(event.currentTarget);
        const earningBookingId=form.get('earningBookingId').trim().toUpperCase().replace(/^DC-/,'').replace(/^0+/,'');
        if(earningBookingId)action.run('POST',`${bookingPath}/debt/offset`,{earningBookingId});}}>
        <Field label="Mã đơn có tiền được hưởng" name="earningBookingId" pattern="([Dd][Cc]-)?[0-9]{1,20}" placeholder="DC-000123" required/>
        <button className="secondary" disabled={action.busy}>Áp dụng bù trừ đã được chấp thuận</button>
      </form>
    </details>}
    {canSettle&&<form className="form-stack" onSubmit={settle}>
      {partials.map(item=><fieldset key={item.id}><legend>{item.snapshot.title}</legend>
        <Field label="Giá trị phần đã phục vụ (đồng)" name={`award-${item.id}`} type="number" min={0} max={item.totalVnd} required/>
        <Field label="Căn cứ giá trị hạng mục" name={`reason-${item.id}`} minLength={5} maxLength={2000} required/>
      </fieldset>)}
      <Field label="Căn cứ quyết toán" name="reason" as="textarea" minLength={5} maxLength={2000} required/>
      <button className="primary" disabled={action.busy}>Chốt quyết toán mô phỏng</button>
    </form>}
    {view.refundDueVnd>0&&<>
      <p>{view.refundRecipient?.verifiedAt?`Tài khoản hoàn đã xác minh · ${view.refundRecipient.last4}`:
        view.refundRecipient?'Khách đã gửi tài khoản nhận hoàn':'Đang chờ khách gửi tài khoản nhận hoàn'}</p>
      {view.refundRecipient&&!view.refundRecipient.verifiedAt&&!recipient&&<button className="secondary" disabled={action.busy}
        onClick={()=>action.run('GET',`${bookingPath}/refund-recipient`)}>Xem tài khoản để xác minh</button>}
      {recipient&&<form className="form-stack" onSubmit={event=>{event.preventDefault();action.run('POST',`${bookingPath}/refund-recipient/verify`,
        {version:recipient.version,last4:recipient.last4,reason:new FormData(event.currentTarget).get('reason')});}}>
        <p>{recipient.recipient.bank} · {recipient.recipient.holder} · {recipient.recipient.accountNumber}</p>
        <Field label="Căn cứ xác minh người nhận" name="reason" minLength={5} maxLength={2000} required/>
        <button className="primary" disabled={action.busy}>Xác minh tài khoản hoàn</button>
      </form>}
      {view.refundRecipient?.verifiedAt&&<button className="primary" disabled={action.busy}
        onClick={()=>withKey(orderPath,{kind:'REFUND',bookingIds:[id]})}>Dành tiền và lập lệnh hoàn</button>}
    </>}
    {view.orders.map(order=><p key={order.id}>{kindLabels[order.kind]} · {order.code} · {money(order.amountVnd)} · {statusLabels[order.status]}</p>)}
  </section>;
}
