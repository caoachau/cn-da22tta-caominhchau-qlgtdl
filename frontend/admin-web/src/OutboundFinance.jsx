import React,{useRef,useState} from 'react';
import gsap from 'gsap';
import {useGSAP} from '@gsap/react';
import {date,Empty,ErrorNotice,Field,Loading,money} from './components.jsx';
import {useRemote} from './pages.jsx';
import {FinanceExportButtons} from './FinanceDashboard.jsx';
import {mergePayoutResults,payoutTotal,preparePayouts,summarizePayout} from './payout-batch.js';

gsap.registerPlugin(useGSAP);
const orderPath='/admin/finance/outbound-orders';
const statusLabels={READY:'Chờ thực hiện',EXECUTING:'Đang thực hiện',RECONCILING:'Chờ đối soát',BLOCKED:'Tạm khóa',
  UNKNOWN:'Chưa rõ kết quả',MISMATCH:'Sai lệch cần xử lý',FAILED:'Thất bại',COMPLETED:'Đã đối soát mô phỏng',CANCELLED:'Đã hủy lệnh'};
const kindLabels={PAYOUT:'Giải ngân',REFUND:'Hoàn tiền'};
const orderStatus=row=>row.status==='COMPLETED'&&row.source==='PLATFORM_VERIFIED'?'Đã đối soát':statusLabels[row.status];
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

export function OutboundFinance({api,onBooking,onNavigate,initialFilters,initialTab='settlements',independent=false}){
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
      {tab==='orders'&&initialFilters?.kind==='PAYOUT'&&<PayoutWorklist api={api} onBooking={onBooking} onNavigate={onNavigate}/>}
      {tab==='orders'&&initialFilters?.kind==='REFUND'&&!initialFilters.status&&<>
        <h3>Khoản cần hoàn cho khách</h3>
        <BookingQueue api={api} tab="refund" onBooking={onBooking}/>
        <h3>Lệnh hoàn tiền</h3>
      </>}
      {['orders','exceptions'].includes(tab)?<OutboundOrders api={api} onBooking={onBooking} exceptions={tab==='exceptions'} initialFilters={initialFilters}/>:<BookingQueue api={api} tab={tab} onBooking={onBooking}/>}
    </div>
  </section>;
}

function PayoutAdjustments({summary}){
  return <>
    {summary.compensation!==0n&&<span> · Bồi hoàn {money(summary.compensation)}</span>}
    {summary.offset!==0n&&<span> · Đã bù trừ {money(summary.offset)}</span>}
    {summary.other!==0n&&<span> · Chênh lệch khác so với quyết toán {money(summary.other)}</span>}
  </>;
}

function PayoutBreakdown({row,onBooking}){
  return <div>
    <button type="button" className="text-button" onClick={()=>onBooking(row.id)}>{bookingCode(row.id)}</button>
    {' · '}Dịch vụ {money(row.serviceVnd)} · Phí {money(row.feeVnd)}
    <PayoutAdjustments summary={summarizePayout([row])}/>
    {' · '}{row.reason?'Tạm giữ':'Chuyển'} {money(row.amountVnd)}
    {row.reason&&<small>{row.reason==='DISPUTED'?'Đang tranh chấp':'Tài khoản chưa xác minh'}</small>}
  </div>;
}

function PayoutWorklist({api,onBooking,onNavigate}){
  const [latest,setLatest]=useState(false);
  const state=useRemote(api,'/admin/finance/payout-overview',latest?{period:'LATEST'}:{});
  const [selected,setSelected]=useState([]),[pending,setPending]=useState(null),[result,setResult]=useState([]);
  const [busy,setBusy]=useState(false),inFlight=useRef(false);
  const scheduleAction=useAction(api,state.reload);
  const groups=state.data?.groups??[];
  const eligible=groups.filter(group=>group.eligible.length>0);
  const total=groups=>groups.reduce((sum,group)=>sum+payoutTotal(group.eligible),0n);
  const choose=householdId=>setSelected(values=>values.includes(householdId)?values.filter(id=>id!==householdId):[...values,householdId]);
  const selectedGroups=eligible.filter(group=>selected.includes(group.householdId));
  const retrying=Boolean(pending&&result.length);
  function prepare(){
    setResult([]);
    setPending(preparePayouts(selectedGroups));
  }
  async function create(){
    if(inFlight.current||!pending?.length)return;
    inFlight.current=true;setBusy(true);
    const retry=[],results=[];
    try{
      for(const item of pending){
        try{
          const {order}=await api.request('POST',orderPath,{body:item.body});
          results.push({id:item.body.idempotencyKey,text:`${item.name} · Đã lập ${order.code} · ${money(order.amountVnd)}`});
        }catch(error){
          const conflict=['STALE_VERSION','FINANCIAL_CONFLICT','BOOKING_DISPUTED','INVALID_STATE','FORBIDDEN'].includes(error.code);
          if(!conflict)retry.push(item);
          results.push({id:item.body.idempotencyKey,text:`${item.name} · ${conflict?'Thông tin đã thay đổi. Hãy xem lại danh sách.':'Chưa nhận được kết quả. Có thể kiểm tra lại yêu cầu.'}`});
        }
      }
      setResult(previous=>mergePayoutResults(previous,results));
      setPending(retry.length?retry:null);
      setSelected([]);
      state.reload();
    }finally{inFlight.current=false;setBusy(false);}
  }
  return <section aria-label="Khoản chờ chuyển cho hộ">
    <h2>Khoản chờ chuyển cho hộ</h2>
    {state.data&&<p>{state.data.source==='PLATFORM_VERIFIED'
      ?'Lập lệnh chỉ dành tiền. Admin chuyển tại ngân hàng và đối soát từng lệnh.'
      :'Môi trường mô phỏng. Lệnh chi tại đây không chuyển tiền tại ngân hàng.'}</p>}
    <ErrorNotice error={state.error} onRetry={state.reload}/>
    {state.data?.schedule.nextAt&&<p>Kỳ tổng hợp dự kiến {date(state.data.schedule.nextAt)} (giờ Việt Nam).</p>}
    {state.data?.schedule.latestAt&&<label><input type="checkbox" checked={latest} disabled={busy||Boolean(pending)}
      onChange={event=>{setLatest(event.target.checked);setSelected([]);}}/> Chỉ xem khoản đến kỳ {date(state.data.schedule.latestAt)}</label>}
    {state.data?.canConfigure&&<details className="offer">
      <summary>Lịch tổng hợp hằng tuần</summary>
      <form className="inline-filter" key={JSON.stringify(state.data.schedule)} onSubmit={event=>{
        event.preventDefault();
        const data=new FormData(event.currentTarget);
        scheduleAction.run('PUT','/admin/finance/payout-schedule',{
          enabled:data.has('enabled'),weekday:Number(data.get('weekday')),time:data.get('time'),
        });
      }}>
        <label><input type="checkbox" name="enabled" defaultChecked={state.data.schedule.enabled}/> Bật nhắc kỳ tổng hợp</label>
        <Field label="Ngày trong tuần" name="weekday" as="select" defaultValue={state.data.schedule.weekday??1}>
          {['Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy','Chủ Nhật'].map((label,index)=>
            <option key={index} value={index+1}>{label}</option>)}
        </Field>
        <Field label="Giờ Việt Nam" name="time" type="time" defaultValue={state.data.schedule.time??'09:00'} required/>
        <button className="secondary" disabled={scheduleAction.busy}>Lưu lịch tổng hợp</button>
        <ErrorNotice error={scheduleAction.error}/>
      </form>
      <p className="muted">Lịch gửi nhắc và chuẩn bị danh sách. Lệnh chi vẫn theo thời hạn đã áp dụng.</p>
    </details>}
    {state.loading?<Loading/>:groups.length===0?(retrying?null:<Empty>Chưa có khoản chờ chuyển.</Empty>):<>
      <p><strong>{eligible.length} hộ đủ điều kiện · {eligible.reduce((sum,row)=>sum+row.eligible.length,0)} đơn · {money(total(eligible))}</strong></p>
      {state.data.canCreate&&eligible.length>0&&<label><input type="checkbox" disabled={busy||Boolean(pending)}
        checked={selectedGroups.length===eligible.length}
        onChange={event=>setSelected(event.target.checked?eligible.map(group=>group.householdId):[])}/> Chọn tất cả hộ đủ điều kiện</label>}
      <div className="table-wrap"><table><thead><tr><th>Hộ dân</th><th>Tài khoản</th><th>Trạng thái đơn</th><th>Giá trị dịch vụ</th><th>Phí và điều chỉnh</th><th>Số tiền lập lệnh</th><th>Bảng kê</th></tr></thead>
        <tbody>{groups.map(group=>{
          const summary=summarizePayout(group.eligible);
          return <tr key={group.householdId}>
          <td>{state.data.canCreate&&<input type="checkbox" checked={selected.includes(group.householdId)}
            disabled={!group.eligible.length||busy||Boolean(pending)} aria-label={`Chọn ${group.name}`} onChange={()=>choose(group.householdId)}/>} {group.name}</td>
          <td>{group.last4?`${group.bank} · •••• ${group.last4}`:'Chưa thiết lập'}
            {onNavigate&&group.blocked.some(row=>row.reason==='UNVERIFIED_ACCOUNT')&&
              <button type="button" className="text-button" onClick={()=>onNavigate('cooperation',{payoutHouseholdId:group.householdId})}>Kiểm tra tài khoản</button>}</td>
          <td>{group.eligible.length} đủ điều kiện{group.blocked.length>0&&<small>{group.blocked.length} cần xử lý</small>}</td>
          <td>{money(summary.service)}</td>
          <td>{money(summary.fee)}<PayoutAdjustments summary={summary}/></td>
          <td>{money(summary.amount)}</td>
          <td><details><summary>Xem các đơn</summary>{[...group.eligible,...group.blocked].map(row=>
            <PayoutBreakdown key={row.id} row={row} onBooking={onBooking}/>)}</details></td>
        </tr>})}</tbody></table></div>
      {selectedGroups.length>0&&!pending&&<div className="toolbar"><strong>{selectedGroups.length} hộ · {money(total(selectedGroups))}</strong>
        <button className="primary" onClick={prepare}>Xem lại trước khi lập lệnh</button></div>}
    </>}
    {pending&&<section aria-label="Xem lại lệnh giải ngân"><h3>Xác nhận thông tin nhận tiền</h3>
      {retrying&&<p className="notice">Gửi lại bằng mã yêu cầu ban đầu. Nếu lệnh đã được tạo, hệ thống trả về lệnh cũ. Nếu chưa, hệ thống sẽ lập lệnh sau khi kiểm tra điều kiện.</p>}
      {state.data?.source==='DEMO'&&<small>Mô phỏng · Không chuyển tiền thật</small>}
      <p>{new Set(pending.map(item=>item.householdId)).size} hộ · {pending.length} lệnh · {money(payoutTotal(pending.flatMap(item=>item.rows)))}</p>
      {pending.map(item=><article className="offer" key={item.body.idempotencyKey}>
        <strong>{item.name} · {item.bank} •••• {item.last4} · {item.rows.length} đơn · {money(item.body.expectedAmountVnd)}</strong>
        {item.rows.map(row=><PayoutBreakdown key={row.id} row={row} onBooking={onBooking}/>)}
      </article>)}
      <div className="toolbar"><button className="secondary" disabled={busy} onClick={()=>setPending(null)}>Quay lại</button>
        <button className="primary" disabled={busy} onClick={create}>{busy?'Đang xử lý…':retrying?'Gửi lại yêu cầu lập lệnh':'Xác nhận lập lệnh'}</button></div>
    </section>}
    {result.length>0&&<ul role="status">{result.map((item,index)=><li key={item.id+'-'+index}>{item.text}</li>)}</ul>}
  </section>;
}

function BookingQueue({api,tab,onBooking}){
  const [history,setHistory]=useState([]),[selected,setSelected]=useState([]),[order,setOrder]=useState(null);
  const [showBatch,setShowBatch]=useState(false),[batchBusy,setBatchBusy]=useState(false),[batchResult,setBatchResult]=useState([]);
  const batch=useRef(new Map()),batchInFlight=useRef(false);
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
  async function settleSelected(){
    if(batchInFlight.current||!selected.length)return;
    batchInFlight.current=true;setBatchBusy(true);
    const results=[],retry=[];
    try{
      for(const row of selected){
        if(!batch.current.has(row.id))batch.current.set(row.id,crypto.randomUUID());
        try{
          await api.request('POST',`/admin/bookings/${row.id}/settlement`,{body:{
            idempotencyKey:batch.current.get(row.id),reason:'Admin kiểm tra và chốt các đơn đã có đủ kết quả phục vụ.',itemAwards:[],
          }});
          results.push({id:row.id,message:'Đã quyết toán'});
          batch.current.delete(row.id);
        }catch(error){
          if(!['STALE_VERSION','INVALID_STATE','FINANCIAL_CONFLICT','BOOKING_DISPUTED','FORBIDDEN'].includes(error.code))retry.push(row);
          results.push({id:row.id,message:'Chưa chốt được. Mở đơn để kiểm tra hoặc thử lại yêu cầu.'});
        }
      }
      setBatchResult(results);setSelected(retry);setShowBatch(retry.length>0);state.reload();
    }finally{batchInFlight.current=false;setBatchBusy(false);}
  }
  return <section>
    <ErrorNotice error={state.error??action.error} onRetry={state.error?state.reload:undefined}/>
    {order&&<p role="status">Đã lập lệnh {order.code} · {money(order.amountVnd)}.</p>}
    {!state.loading&&<FinanceExportButtons name={`nep-${tab}.csv`} items={state.data?.items}
      columns={[[ 'Môi trường',()=> state.data?.source],['Đơn',row=>bookingCode(row.id)],['Hộ dân',row=>row.householdId],
        ['Trạng thái đơn',row=>row.status],['Số tiền (đ)',row=>row.totalVnd??row.amountVnd]]}
      loadPage={before=>api.request('GET',path,{query:{before}})}/>}
    {state.loading?<Loading/>:!state.data?.items.length?<Empty>Chưa có đơn cần xử lý trong trang này.</Empty>:
      <div className="table-wrap"><table><thead><tr>{['payout','settlements'].includes(tab)&&<th scope="col">Chọn đơn</th>}<th scope="col">Đơn</th>
        <th scope="col">Hộ dân</th><th scope="col">Số tiền</th>{tab==='refund'&&<th scope="col">Việc cần làm</th>}{tab==='debt'&&<><th>Căn cứ</th><th>Hạn thanh toán</th><th>Người chốt</th></>}<th scope="col">Chi tiết</th></tr></thead>
        <tbody>{state.data.items.map(row=><tr key={row.id}>
          {tab==='settlements'&&<td><input type="checkbox" aria-label={`Chọn ${bookingCode(row.id)}`}
            disabled={!row.canBatch||batchBusy||showBatch} checked={selected.some(item=>item.id===row.id)} onChange={()=>toggle(row)}/></td>}
          {tab==='payout'&&<td><input type="checkbox" aria-label={`Chọn ${bookingCode(row.id)}`}
            checked={selected.some(item=>item.id===row.id)} disabled={Boolean(first&&first.householdId!==row.householdId)||
              (selected.length>=20&&!selected.some(item=>item.id===row.id))} onChange={()=>toggle(row)}/></td>}
          <td>{bookingCode(row.id)}</td><td>Hộ #{row.householdId}</td><td>{money(row.totalVnd??row.amountVnd)}</td>
          {tab==='refund'&&<td>{{MISSING:'Chờ khách cung cấp tài khoản',PENDING:'Xác minh tài khoản nhận hoàn',VERIFIED:'Kiểm tra và lập lệnh hoàn'}[row.recipientStatus]??'Kiểm tra khoản hoàn'}</td>}
          {tab==='debt'&&<><td>{row.basis??'Phát sinh trên sổ công nợ'}</td><td>{row.dueAt?date(row.dueAt):'Chưa phát hành yêu cầu trả'}</td><td>{row.reviewedBy?`Quản trị #${row.reviewedBy}`:'Chưa có'}</td></>}
          <td><button className="text-button" onClick={()=>onBooking(row.id)}>Xem đơn</button></td>
        </tr>)}</tbody></table></div>}
    {tab==='payout'&&selected.length>0&&<div className="toolbar">
      <strong>{selected.length} đơn · {money(selected.reduce((sum,row)=>sum+row.amountVnd,0))}</strong>
      <button className="primary" disabled={action.busy} onClick={create}>Dành tiền và lập lệnh giải ngân</button>
    </div>}
    {tab==='settlements'&&selected.length>0&&<div className="toolbar">
      <strong>{selected.length} đơn đã chọn</strong>
      {showBatch?<><button className="secondary" disabled={batchBusy} onClick={()=>setShowBatch(false)}>Xem lại</button>
        <button className="primary" disabled={batchBusy} onClick={settleSelected}>Xác nhận chốt các đơn đã chọn</button></>:
        <button className="primary" onClick={()=>setShowBatch(true)}>Chuẩn bị chốt quyết toán</button>}
    </div>}
    {batchResult.length>0&&<ul role="status">{batchResult.map(row=><li key={row.id}>{bookingCode(row.id)} · {row.message}</li>)}</ul>}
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
      {initialFilters.kind?<input type="hidden" name="kind" value={initialFilters.kind}/>:<Field label="Loại lệnh" name="kind" as="select" defaultValue=""><option value="">Tất cả</option>
        {Object.entries(kindLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}
      </Field>}
      <Field label="Trạng thái" name="status" as="select" defaultValue={initialFilters.status??''}><option value="">Tất cả</option>
        {Object.entries(statusLabels).map(([key,label])=><option value={key} key={key}>{key==='COMPLETED'?'Đã đối soát':label}</option>)}
      </Field>
      <Field label="Tên hộ, mã đơn hoặc mã lệnh" name="q" maxLength={120}/>
      <Field label="Lập từ ngày" name="from" type="date"/>
      <Field label="Đến ngày" name="to" type="date"/>
      <label><input type="checkbox" name="overdue" value="true" defaultChecked={initialFilters.overdue==='true'}/> Chỉ lệnh quá hạn</label>
      <button type="submit" className="secondary">Lọc lệnh</button>
    </form>
    {!state.loading&&<FinanceExportButtons name="nep-lenh-chi.csv" items={state.data?.items}
      columns={[[ 'Môi trường',row=>row.source],['Mã lệnh',row=>row.code],['Hộ dân',row=>row.householdId],
        ['Loại lệnh',row=>kindLabels[row.kind]],['Trạng thái',orderStatus],['Hạn xử lý',row=>date(row.dueAt)],
        ['Đã đối soát lúc',row=>row.completedAt?date(row.completedAt):null],['Số tiền (đ)',row=>row.amountVnd]]}
      loadPage={before=>api.request('GET',orderPath,{query:{...query,before}})}/>}
    <ErrorNotice error={state.error} onRetry={state.reload}/>
    {state.loading?<Loading/>:!state.data?.items.length?<Empty>Chưa có lệnh phù hợp.</Empty>:
      <div className="table-wrap"><table><thead><tr><th>Hộ dân / mã lệnh</th><th>Loại lệnh</th><th>Trạng thái</th><th>Hạn xử lý</th><th>Số tiền</th>{exceptions&&<><th>Căn cứ gần nhất</th><th>Người nhận xử lý</th></>}<th></th></tr></thead>
        <tbody>{state.data.items.map(row=><tr key={row.id}><td>{row.householdName??`Hộ #${row.householdId}`}<small>{row.code}</small></td>
          <td>{kindLabels[row.kind]}</td><td>{orderStatus(row)}</td><td>{date(row.dueAt)}{pastDisbursementDeadline(row)&&<small>Quá hạn xử lý</small>}</td><td>{money(row.amountVnd)}</td>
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
      <p>{money(order.amountVnd)} · {orderStatus(order)} · Hạn {date(order.dueAt)}</p>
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
        {order.events.map((event,index)=><p key={index}>{date(event.at)} · {orderStatus({source:order.source,status:event.type})??'Lập lệnh'}{event.reason&&` · ${event.reason}`}</p>)}
      </details>
    </>}
  </article>;
}

export function BookingOutbound({api,data,onSaved}){
  const id=data.booking.id,view=data.outbound,bookingPath=`/admin/bookings/${id}`;
  const production=data.payment?.mode==='PLATFORM_VERIFIED';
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
    <p>Chờ hoàn có nguồn {money(view.refundDueVnd)} · {production?'Đã hoàn và đối soát':'Đã hoàn mô phỏng'} {money(view.refundPaidVnd)}</p>
    <p>Chờ giải ngân {money(view.payoutDueVnd)} · Đã dành {money(view.payoutReservedVnd)} · {production?'Đã chuyển và đối soát':'Đã chi mô phỏng'} {money(view.payoutSentVnd)}</p>
    {(view.debtVnd>0||view.refundUnfundedVnd>0)&&<p className="notice">Công nợ {money(view.debtVnd)} · Thiếu nguồn hoàn {money(view.refundUnfundedVnd)}</p>}
    {!production&&(view.debtVnd>0||view.platformRefundUnfundedVnd>0)&&view.refundUnfundedVnd>0&&<details>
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
      <button className="primary" disabled={action.busy}>{production?'Chốt quyết toán':'Chốt quyết toán mô phỏng'}</button>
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
