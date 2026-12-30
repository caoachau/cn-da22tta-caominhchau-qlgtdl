import React,{useRef,useState} from 'react';
import gsap from 'gsap';
import {useGSAP} from '@gsap/react';
import {date,Empty,ErrorNotice,Field,Loading} from './components.jsx';
import {useRemote} from './pages.jsx';
import {collectFinancePages,profitBar} from './finance-pagination.js';

gsap.registerPlugin(useGSAP);
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
export const reportMoney=value=>`${BigInt(value??0).toLocaleString('vi-VN')} ₫`;
const sourceLabels={DEMO:'Mock',SEPAY_SANDBOX:'SePay Test Mode',PLATFORM_VERIFIED:'SePay Production'};
const categories={INFRASTRUCTURE:'Hạ tầng',SERVERS:'Máy chủ',STORAGE:'Lưu trữ',MARKETING:'Marketing',PROMOTION:'Khuyến mãi nền tảng',
  SUPPORT:'Hỗ trợ vận hành',PAYMENT:'Ngân hàng và thanh toán',OTHER:'Khác'};
const bookingLabels={PENDING:'Giữ chỗ',CONFIRMED:'Đã xác nhận',COMPLETED:'Hoàn thành',CANCELLED:'Đã hủy',REJECTED:'Từ chối',EXPIRED:'Hết hạn',NO_SHOW:'Vắng mặt',INTERRUPTED:'Gián đoạn'};
const orderLabels={READY:'Chờ thực hiện',EXECUTING:'Đang xử lý',RECONCILING:'Chờ đối soát',UNKNOWN:'Chưa rõ kết quả',MISMATCH:'Sai lệch',BLOCKED:'Tạm khóa'};
const periodLabels={bookingVnd:'Giá trị đơn tạo trong kỳ',serviceVnd:'Dịch vụ đủ điều kiện tính phí',customerPaidVnd:'Tiền vào theo đơn',
  bankInVnd:'Tổng tiền ngân hàng ghi nhận',unmatchedBankInVnd:'Tiền vào chưa khớp',
  refundSentVnd:'Đã hoàn và đối soát',payoutSentVnd:'Đã giải ngân và đối soát',periodicPaidVnd:'Thực thu phí định kỳ',periodicRevenueVnd:'Doanh thu phí định kỳ',
  transactionRevenueVnd:'Phí giao dịch ghi nhận',revenueReductionVnd:'Giảm doanh thu phí',netRevenueVnd:'Doanh thu thuần',expenseVnd:'Chi phí ghi nhận',
  expensePaidVnd:'Chi phí đã thanh toán',profitVnd:'Lợi nhuận trước thuế',debtRecoveredVnd:'Công nợ đã thu hồi'};
const stockLabels={UNALLOCATED:'Tiền chưa phân bổ',PENDING_SERVICE:'Chờ phục vụ xong',PENDING_SETTLEMENT:'Chờ quyết toán',REFUND_DUE:'Phải hoàn khách',
  HOUSEHOLD_DUE:'Phải trả hộ',DISPUTED:'Tạm giữ do tranh chấp',REFUND_RESERVED:'Đã dành để hoàn',PAYOUT_RESERVED:'Đã dành để giải ngân',
  DEBT:'Công nợ phải thu',PLATFORM_FUNDS:'Dự phòng khả dụng',PROMOTION_RESERVED:'Đã dành cho voucher nền tảng'};

function dateRange(unit,anchor=calendar.format(new Date())){
  const [year,month]=anchor.split('-').map(Number);
  if(unit==='day')return {from:anchor,to:anchor};
  const start=unit==='year'?0:unit==='quarter'?Math.floor((month-1)/3)*3:month-1;
  const size=unit==='year'?12:unit==='quarter'?3:1;
  const ymd=date=>date.toISOString().slice(0,10);
  return {from:ymd(new Date(Date.UTC(year,start,1))),to:ymd(new Date(Date.UTC(year,start+size,0)))};
}

function download(blob,name){
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=name;link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function Figures({data,labels,links={}}){
  return <dl className="finance-figures">{Object.entries(labels).map(([key,label])=><div key={key}>
    <dt>{links[key]?<button type="button" className="text-button" onClick={links[key]}>{label}</button>:label}</dt><dd>{data[key]===null?'—':reportMoney(data[key])}</dd>
  </div>)}</dl>;
}

export function downloadFinanceRows(name,rows){
  const quote=value=>{
    const text=String(value??'');
    const safe=/^\s*[+=@-]/.test(text)&&!(/^-?\d+$/.test(text))?`'${text}`:text;
    return `"${safe.replaceAll('"','""')}"`;
  };
  download(new Blob(['\uFEFF',rows.map(row=>row.map(quote).join(',')).join('\r\n'),'\r\n'],{type:'text/csv;charset=utf-8'}),name);
}

export function FinanceExportButtons({name,items,columns,loadPage}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(null);
  const save=rows=>downloadFinanceRows(name,[columns.map(([label])=>label),...rows.map(row=>columns.map(([,get])=>get(row)))]);
  async function all(){
    setBusy(true);setError(null);
    try{save(await collectFinancePages(loadPage));}
    catch(failure){setError(failure);}
    finally{setBusy(false);}
  }
  if(!items?.length)return null;
  return <div className="toolbar finance-exports">
    <button type="button" className="secondary" disabled={busy} onClick={()=>save(items)}>Tải CSV trang này</button>
    <button type="button" className="secondary" disabled={busy} onClick={all}>{busy?'Đang tải kết quả…':'Tải toàn bộ CSV theo bộ lọc'}</button>
    <ErrorNotice error={error}/>
  </div>;
}

function FinanceTrends({series,keys,label}){
  if(!series.length)return <Empty>Chưa có phát sinh trong kỳ đã chọn.</Empty>;
  const byMonth=series.length>18;
  const rows=new Map();
  for(const row of series){
    const period=byMonth?row.day.slice(0,7):row.day;
    const group=rows.get(period)??Object.fromEntries(keys.map(key=>[key,0n]));
    for(const key of keys)group[key]+=BigInt(row[key]);
    rows.set(period,group);
  }
  const abs=value=>value<0n?-value:value;
  const max=[...rows.values()].flatMap(row=>keys.map(key=>abs(row[key]))).reduce((a,b)=>a>b?a:b,1n);
  return <div className="finance-trends" aria-label={label}>
    {[...rows].map(([period,row])=><div className="finance-trend-row" key={period}><strong>{period}</strong>
      <div>{keys.map(key=>{
        const signed=key==='profitVnd',bar=signed?profitBar(row[key],max):null;
        return <div className="finance-bar-row" key={key}>
          <span>{periodLabels[key]}</span><span className={`finance-bar-track${signed?' signed':''}`} aria-hidden="true">
            <span className={`finance-bar ${key}${bar?.negative?' negative':''}`}
              style={signed?{width:`${bar.width}%`,left:`${bar.left}%`}:{width:`${Number(abs(row[key])*100n/max)}%`}}/>
          </span><strong>{reportMoney(row[key])}</strong>
        </div>;
      })}</div>
    </div>)}
    {keys.includes('profitVnd')&&<p className="finance-axis-caption">Lợi nhuận âm ở trái trục 0, lợi nhuận dương ở phải.</p>}
  </div>;
}

function DailyReportRows({report,onExportAll}){
  const [page,setPage]=useState(0);
  const pageSize=25,totalPages=Math.ceil(report.series.length/pageSize);
  const rows=report.series.slice(page*pageSize,(page+1)*pageSize);
  const keys=['bookingVnd','customerPaidVnd','netRevenueVnd','expenseVnd','profitVnd'];
  function exportPage(){
    downloadFinanceRows(`nep-tai-chinh-trang-${page+1}.csv`,[
      ['Nguồn','Ngày',...keys.map(key=>periodLabels[key])],
      ...rows.map(row=>[report.source,row.day,...keys.map(key=>row[key])]),
    ]);
  }
  return <details className="offer"><summary>Số liệu từng ngày</summary>
    {rows.length===0?<Empty>Chưa có phát sinh trong kỳ đã chọn.</Empty>:<>
      <div className="toolbar">
        <button type="button" className="secondary" onClick={exportPage}>Tải CSV trang này</button>
        <button type="button" className="secondary" onClick={onExportAll}>Tải toàn bộ CSV theo bộ lọc</button>
      </div>
      <div className="table-wrap"><table><thead><tr><th>Ngày</th>{keys.map(key=><th key={key}>{periodLabels[key]}</th>)}</tr></thead>
        <tbody>{rows.map(row=><tr key={row.day}><td>{row.day}</td>{keys.map(key=><td key={key}>{row[key]==null?'—':reportMoney(row[key])}</td>)}</tr>)}</tbody>
      </table></div>
      <div className="toolbar"><button type="button" className="secondary" disabled={page===0} onClick={()=>setPage(page-1)}>Trang trước</button>
        <span>Trang {page+1}/{totalPages}</span>
        <button type="button" className="secondary" disabled={page+1===totalPages} onClick={()=>setPage(page+1)}>Trang sau</button></div>
    </>}
  </details>;
}

export function FinanceDashboard({api,source,onQueue,onFulfillment}){
  const [query,setQuery]=useState(()=>({...dateRange('month'),source}));
  const [range,setRange]=useState(query),[error,setError]=useState(null);
  const data=useRemote(api,'/admin/finance/report',query);
  const scope=useRef(null);
  useGSAP(()=>{
    const media=gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)',()=>gsap.from('.finance-summary',{opacity:0,y:5,duration:.18}));
    return ()=>media.revert();
  },{scope,dependencies:[data.data?.asOf],revertOnUpdate:true});
  function filter(event){
    event.preventDefault();
    setQuery(Object.fromEntries([...new FormData(event.currentTarget)].filter(([key,value])=>key!=='preset'&&String(value).trim()).map(([key,value])=>[key,String(value).trim()])));
  }
  async function exportReport(){
    setError(null);
    try{
      const csv=await api.request('GET','/admin/finance/report.csv',{query,binary:'text/csv'});
      download(csv,`nep-tai-chinh-${report.from}-${report.to}.csv`);
    }
    catch(failure){setError(failure);}
  }
  const report=data.data;
  const operating={periodicPaidVnd:periodLabels.periodicPaidVnd,periodicRevenueVnd:periodLabels.periodicRevenueVnd,
    transactionRevenueVnd:periodLabels.transactionRevenueVnd,revenueReductionVnd:periodLabels.revenueReductionVnd,netRevenueVnd:periodLabels.netRevenueVnd,
    ...(report?.includesPlatformExpenses?{expenseVnd:periodLabels.expenseVnd,expensePaidVnd:periodLabels.expensePaidVnd,profitVnd:periodLabels.profitVnd}:{})};
  const cashKeys=['bookingVnd','serviceVnd','bankInVnd','unmatchedBankInVnd','customerPaidVnd','refundSentVnd','payoutSentVnd','debtRecoveredVnd'];
  return <section ref={scope} aria-label="Tổng quan tài chính">
    <form className="finance-filter-grid" onSubmit={filter}>
      <Field label="Khoảng thời gian" as="select" name="preset" defaultValue="month" onChange={event=>{if(event.target.value!=='range')setRange(dateRange(event.target.value));}}>
        <option value="day">Hôm nay</option><option value="month">Tháng này</option><option value="quarter">Quý này</option>
        <option value="year">Năm nay</option><option value="range">Tùy chọn</option>
      </Field>
      <Field label="Từ ngày" name="from" type="date" value={range.from} max={range.to} required onChange={event=>setRange({...range,from:event.target.value})}/>
      <Field label="Đến ngày" name="to" type="date" value={range.to} min={range.from} required onChange={event=>setRange({...range,to:event.target.value})}/>
      <Field label="Môi trường" name="source" as="select" defaultValue={source}>{Object.entries(sourceLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</Field>
      <Field label="Mã hộ" name="householdId" pattern="[1-9][0-9]{0,19}"/>
      <Field label="Địa phương" name="locality" maxLength={120}/>
      <Field label="Loại hạng mục" name="itemType" as="select"><option value="">Tất cả</option><option value="ROOM">Lưu trú</option><option value="SERVICE">Dịch vụ</option><option value="PRODUCT">Sản phẩm</option></Field>
      <Field label="Trạng thái đơn" name="status" as="select"><option value="">Tất cả</option>{Object.entries(bookingLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</Field>
      <div className="toolbar"><button className="primary">Áp dụng</button><button type="button" className="secondary" disabled={!report||data.loading} onClick={exportReport}>Tải toàn bộ CSV theo bộ lọc</button></div>
    </form>
    <ErrorNotice error={data.error??error} onRetry={data.error?data.reload:undefined}/>
    {data.loading?<Loading/>:report&&<div className="finance-summary">
      <h3>Kết quả kinh doanh trong kỳ</h3>
      <p className="muted">{sourceLabels[report.source]} · {report.from} đến {report.to} · Giờ Việt Nam</p>
      <Figures data={report.period} labels={operating}/>
      {!report.includesPlatformExpenses&&<p className="muted">Chi phí dùng chung và lợi nhuận toàn nền tảng chỉ có khi bỏ bộ lọc chi tiết.</p>}
      <FinanceTrends series={report.series} label="Doanh thu, chi phí và lợi nhuận theo kỳ"
        keys={report.includesPlatformExpenses?['netRevenueVnd','expenseVnd','profitVnd']:['netRevenueVnd']}/>
      <details><summary>Cơ cấu doanh thu phí theo kỳ</summary>
        <FinanceTrends series={report.series} keys={['periodicRevenueVnd','transactionRevenueVnd','revenueReductionVnd']} label="Cơ cấu doanh thu phí"/>
      </details>
      {report.expenses.length>0&&<details><summary>Chi phí theo nhóm</summary><Figures data={Object.fromEntries(report.expenses.map(item=>[item.category,item.recognizedVnd]))}
        labels={Object.fromEntries(report.expenses.map(item=>[item.category,categories[item.category]]))}/></details>}
      <h3>Dòng tiền trong kỳ</h3>
      {report.reconciliation&&<details className="offer">
        <summary>Đối chiếu thu qua Nếp và lệnh chi đã hoàn tất</summary>
        <p>Số lũy kế từ giao dịch vào đã ghi nhận và lệnh hoàn, giải ngân đã đối soát. Không bao gồm thu trực tiếp tại hộ, chi phí nội bộ hoặc số dư ngân hàng ngoài hệ thống.</p>
        <Figures data={report.reconciliation} labels={{openingVnd:'Lũy kế đầu kỳ',inboundVnd:'Tiền vào',outboundVnd:'Lệnh chi đã đối soát',
          closingVnd:'Lũy kế cuối kỳ',differenceVnd:'Chênh lệch với sổ chi'}}/>
        {BigInt(report.reconciliation.differenceVnd)!==0n&&<p role="status">Kiểm tra lại thời điểm chốt lệnh và sổ hoàn tiền, giải ngân trong kỳ.</p>}
      </details>}
      <Figures data={report.period} labels={Object.fromEntries(cashKeys.map(key=>[key,periodLabels[key]]))}
        links={onQueue?{bankInVnd:()=>onQueue({},'receipts'),unmatchedBankInVnd:()=>onQueue({needsReview:'true'},'receipts'),
          customerPaidVnd:()=>onQueue({},'receipts'),refundSentVnd:()=>onQueue({kind:'REFUND',status:'COMPLETED'}),
          payoutSentVnd:()=>onQueue({kind:'PAYOUT',status:'COMPLETED'}),debtRecoveredVnd:()=>onQueue({},'debt')}:undefined}/>
      {report.bookingKinds.length>0&&<Figures data={Object.fromEntries(report.bookingKinds.map(item=>[item.kind,item.amountVnd]))}
        labels={Object.fromEntries(report.bookingKinds.map(item=>[item.kind,({ROOM:'Giá trị phòng lưu trú',SERVICE:'Giá trị dịch vụ',PRODUCT:'Giá trị sản phẩm'})[item.kind]]))}/>}
      <details><summary>Hoàn tiền, giải ngân và thu hồi công nợ theo kỳ</summary>
        <FinanceTrends series={report.series} keys={['refundSentVnd','payoutSentVnd','debtRecoveredVnd']} label="Dòng tiền ra và thu hồi công nợ"/>
      </details>
      <BookingRatios period={report.period}/>
      <DailyReportRows key={report.asOf} report={report} onExportAll={exportReport}/>
      <h3>Số dư tại {date(report.asOf)}</h3>
      <Figures data={report.balances} labels={stockLabels} links={onQueue?{
        UNALLOCATED:()=>onQueue({needsReview:'true'},'receipts'),PENDING_SETTLEMENT:()=>onQueue({},'settlements'),
        REFUND_RESERVED:()=>onQueue({kind:'REFUND',status:'READY'}),PAYOUT_RESERVED:()=>onQueue({kind:'PAYOUT',status:'READY'}),
        DEBT:()=>onQueue({},'debt'),DISPUTED:onFulfillment}:undefined}/>
      <h3>Cần xử lý</h3>
      <div className="toolbar">
        {report.actions.map(row=><button type="button" key={`${row.kind}-${row.status}`} className="secondary"
          onClick={()=>onQueue?.({kind:row.kind,status:row.status})}>{row.kind==='PAYOUT'?'Giải ngân':'Hoàn tiền'} · {orderLabels[row.status]} ({row.count})</button>)}
        {report.actions.some(row=>row.overdue>0)&&<button type="button" className="secondary" onClick={()=>onQueue?.({overdue:'true'})}>
          Lệnh quá hạn ({report.actions.reduce((sum,row)=>sum+row.overdue,0)})</button>}
        {Boolean(report.disputes||report.fulfillmentReviews)&&<button type="button" className="secondary" onClick={onFulfillment}>
          Tranh chấp ({report.disputes}) và xác minh ({report.fulfillmentReviews})</button>}
        {BigInt(report.balances.DEBT)>0n&&<button type="button" className="secondary" onClick={()=>onQueue?.({},'debt')}>Xem công nợ</button>}
      </div>
      <details><summary>Cách đọc số liệu</summary><p>GMV lấy giá trị cam kết hiện hành của đơn tạo trong kỳ. Doanh thu phí định kỳ lấy thời điểm ghi nhận kỳ sử dụng. Tiền khách chuyển vào lấy khoản nạp gốc trong sổ theo đơn. Phí giao dịch, hoàn và giải ngân lấy ngày ghi bút toán.</p>
      <p>Số dư theo thời điểm hiển thị. Khoản đã dành đã được chuyển khỏi nhóm nghĩa vụ gốc. Công nợ là khoản phải thu. Phí giao dịch khi quyết toán và chi phí nội bộ không thể hiện một lần chuyển tiền ngân hàng.</p></details>
    </div>}
  </section>;
}

function BookingRatios({period}){
  if(!period.bookingCount)return <p className="muted">Chưa có đơn tạo trong kỳ.</p>;
  const percent=new Intl.NumberFormat('vi-VN',{style:'percent',maximumFractionDigits:1});
  return <p>{period.bookingCount} đơn tạo trong kỳ · {period.cancelledCount} đã hủy ({percent.format(period.cancelledCount/period.bookingCount)})
    {' · '}{period.disputedCount} có tranh chấp ({percent.format(period.disputedCount/period.bookingCount)})</p>;
}

export function PlatformExpenses({api,source}){
  const path='/admin/finance/platform-expenses';
  const [query,setQuery]=useState(()=>({...dateRange('month'),source})),[stack,setStack]=useState([]),[selected,setSelected]=useState(null);
  const [error,setError]=useState(null),[busy,setBusy]=useState(false),attempt=useRef(null);
  const state=useRemote(api,path,{...query,before:stack.at(-1)});
  const read=useRemote(api,selected?`${path}/${selected}`:null,{source});
  async function save(path,body){
    setBusy(true);setError(null);
    try{const result=await api.request('POST',path,{body});setSelected(result.id);attempt.current=null;state.reload();read.reload();}
    catch(failure){setError(failure);}
    finally{setBusy(false);}
  }
  function create(event){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const body={source,category:form.get('category'),amountVnd:Number(form.get('amountVnd')),description:form.get('description'),
      incurredAt:new Date(`${form.get('day')}T00:00:00+07:00`).toISOString(),evidence:form.get('evidence')};
    const signature=JSON.stringify(body);
    if(attempt.current?.signature!==signature)attempt.current={signature,key:crypto.randomUUID()};
    save(path,{...body,idempotencyKey:attempt.current.key});
  }
  return <section><h3>Chi phí nền tảng</h3>
    <form className="inline-filter" onSubmit={event=>{event.preventDefault();const form=new FormData(event.currentTarget);
      setStack([]);setQuery({source,from:form.get('from'),to:form.get('to')});}}>
      <Field label="Từ ngày" name="from" type="date" defaultValue={query.from} required/>
      <Field label="Đến ngày" name="to" type="date" defaultValue={query.to} required/>
      <button className="secondary">Lọc chi phí</button>
    </form>
    <details className="offer"><summary>Ghi nhận khoản chi phí</summary><form className="form-stack" onSubmit={create}>
      <Field label="Nhóm chi phí" as="select" name="category">{Object.entries(categories).map(([value,label])=><option value={value} key={value}>{label}</option>)}</Field>
      <Field label="Số tiền (đồng)" name="amountVnd" type="number" min={1} max={999999999999999} required/>
      <Field label="Ngày phát sinh theo giờ Việt Nam" name="day" type="date" defaultValue={calendar.format(new Date())} max={calendar.format(new Date())} required/>
      <Field label="Nội dung" name="description" minLength={5} maxLength={300} required/>
      <Field label="Căn cứ hoặc mã chứng từ" name="evidence" as="textarea" minLength={5} maxLength={2000} required/>
      <button className="primary" disabled={busy}>Ghi nhận chi phí</button>
    </form></details>
    <ErrorNotice error={state.error??read.error??error}/>
    {!state.loading&&<FinanceExportButtons name="nep-chi-phi.csv" items={state.data?.items}
      columns={[[ 'Nguồn',row=>row.source],['Nhóm chi',row=>categories[row.category]],['Nội dung',row=>row.description],
        ['Ngày phát sinh',row=>date(row.incurredAt)],['Số tiền (đ)',row=>row.amountVnd],
        ['Trạng thái',row=>row.voidedAt?'Đã hủy':row.paidAt?'Đã thanh toán':'Đã ghi nhận']]}
      loadPage={before=>api.request('GET',path,{query:{...query,before}})}/>}
    {state.loading?<Loading/>:!state.data?.items.length?<Empty>Chưa có chi phí đã ghi trong kỳ này.</Empty>:<div className="table-wrap"><table>
      <thead><tr><th>Khoản chi</th><th>Ngày phát sinh</th><th>Số tiền</th><th>Trạng thái</th><th>Chi tiết</th></tr></thead>
      <tbody>{state.data.items.map(row=><tr key={row.id}><td>{row.description}<small>{categories[row.category]}</small></td><td>{date(row.incurredAt)}</td>
        <td>{reportMoney(row.amountVnd)}</td><td>{row.voidedAt?'Đã hủy':row.paidAt?'Đã ghi nhận thanh toán':'Đã ghi nhận'}</td>
        <td><button className="text-button" onClick={()=>setSelected(row.id)}>Xem khoản chi</button></td></tr>)}</tbody>
    </table></div>}
    <div className="toolbar">{stack.length>0&&<button className="secondary" onClick={()=>setStack(values=>values.slice(0,-1))}>Trang trước</button>}
      {state.data?.nextBefore&&<button className="secondary" onClick={()=>setStack(values=>[...values,state.data.nextBefore])}>Trang sau</button>}</div>
    {read.data&&<article className="offer"><h4>#{read.data.id} · {read.data.description}</h4><p>{read.data.evidence}</p><p>Ghi bởi Admin #{read.data.actorId} · {date(read.data.createdAt)}</p>
      {read.data.events.map(event=><p key={event.kind}>{event.kind==='PAID'?'Đã ghi nhận thanh toán':'Đã hủy chi phí'} · Admin #{event.actorId} · {date(event.at)} · {event.reason}</p>)}
      {!read.data.paidAt&&!read.data.voidedAt&&<form className="form-stack" onSubmit={event=>{event.preventDefault();const form=new FormData(event.currentTarget);
        save(`${path}/${selected}/events`,{kind:form.get('kind'),reason:form.get('reason')});}}>
        <Field label="Cập nhật sổ chi phí" as="select" name="kind"><option value="PAID">Ghi đã thanh toán</option><option value="VOID">Hủy khoản chưa thanh toán</option></Field>
        <Field label="Lý do" name="reason" minLength={5} maxLength={2000} required/><button className="secondary" disabled={busy}>Lưu lịch sử</button>
      </form>}
    </article>}
  </section>;
}

export function FinanceVouchers({api,production=false}){
  const path='/admin/finance/vouchers',state=useRemote(api,path);
  const [error,setError]=useState(null),[busy,setBusy]=useState(false);
  async function create(event){
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const numbers=['value','maxDiscountVnd','minimumVnd','budgetVnd','useLimit'];
    setBusy(true);setError(null);
    try{
      await api.request('POST',path,{body:{code:data.get('code'),householdId:data.get('householdId'),kind:data.get('kind'),
        ...Object.fromEntries(numbers.map(name=>[name,Number(data.get(name))])),
        startsAt:new Date(`${data.get('startsAt')}+07:00`).toISOString(),endsAt:new Date(`${data.get('endsAt')}+07:00`).toISOString()}});
      state.reload();
    }catch(failure){setError(failure);}finally{setBusy(false);}
  }
  return <section><h3>Voucher theo hộ dân</h3><p>{production?'Mã ưu đãi do hộ dân chịu phần giảm giá, áp dụng trực tiếp vào tổng tiền khách thanh toán.':'Mã do Nếp. tài trợ chỉ được giữ khi sổ vốn Mock còn đủ nguồn riêng.'}</p>
    <ErrorNotice error={state.error??error}/>
    <details className="offer"><summary>{production?'Tạo mã ưu đãi do hộ tài trợ':'Tạo voucher do Nếp. tài trợ'}</summary><form className="finance-filter-grid" onSubmit={create}>
      <Field label="Mã ưu đãi" name="code" pattern="[A-Za-z0-9_\-]{3,32}" required/>
      <Field label="Mã hộ áp dụng" name="householdId" pattern="[1-9][0-9]{0,19}" required/>
      <Field label="Cách giảm" name="kind" as="select"><option value="FIXED">Số tiền cố định</option><option value="PERCENT">Phần trăm</option></Field>
      {[['value','Giá trị giảm (% hoặc đồng)'],['maxDiscountVnd','Mức giảm tối đa (đồng)'],['minimumVnd','Đơn tối thiểu (đồng)'],
        ['budgetVnd','Ngân sách (đồng)'],['useLimit','Số lượt']].map(([name,label])=><Field key={name} label={label} name={name} type="number" min={1} required/>)}
      <Field label="Bắt đầu (giờ Việt Nam)" name="startsAt" type="datetime-local" required/>
      <Field label="Kết thúc (giờ Việt Nam)" name="endsAt" type="datetime-local" required/>
      <button className="primary" disabled={busy}>Lưu voucher</button>
    </form></details>
    {state.loading?<Loading/>:!state.data?.items.length?<Empty>Chưa có voucher được cấu hình.</Empty>:<div className="table-wrap"><table>
      <thead><tr><th>Mã</th><th>Bên tài trợ</th><th>Giảm</th><th>Ngân sách</th><th>Lượt tối đa</th><th>Kết thúc</th></tr></thead>
      <tbody>{state.data.items.map(row=><tr key={row.id}><td>{row.code}<small>Hộ #{row.householdId}</small></td>
        <td>{row.sponsor==='PLATFORM'?'Nếp.':'Hộ dân'}</td><td>{row.kind==='PERCENT'?`${row.value}%`:reportMoney(row.value)}</td>
        <td>{reportMoney(row.budgetVnd)}</td><td>{row.useLimit}</td><td>{date(row.endsAt)}</td></tr>)}</tbody>
    </table></div>}
  </section>;
}
