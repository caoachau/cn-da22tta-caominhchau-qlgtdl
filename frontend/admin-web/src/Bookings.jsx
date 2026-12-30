import React,{useEffect,useRef,useState} from 'react';
import gsap from 'gsap';
import {useGSAP} from '@gsap/react';
import {ArrowClockwise} from '@phosphor-icons/react';
import {useRemote} from './pages.jsx';
import {Empty,ErrorNotice,Field,Loading,Modal,Pagination,date,money,Offer} from './components.jsx';
import {FinanceConsole} from './FinanceConsole.jsx';
import {BookingOutbound} from './OutboundFinance.jsx';
import {BookingFulfillment,FulfillmentQueue,fulfillmentLabel} from './BookingFulfillment.jsx';

const statuses={CANCEL_REQUESTED:'Chờ xử lý hủy',PENDING:'Chờ hộ xác nhận',CONFIRMED:'Đã xác nhận',REJECTED:'Hộ từ chối',EXPIRED:'Hết hạn',CANCELLED:'Đã hủy',COMPLETED:'Đã hoàn thành',NO_SHOW:'Khách vắng mặt',INTERRUPTED:'Dừng phục vụ'};
function sourceLabel(booking){
  if(booking.source==='OFFLINE')return 'Hộ tự ghi';
  return ['ONLINE','CUSTOM_PROPOSAL'].includes(booking.source)?'Qua Nếp':'Chưa rõ nguồn đơn';
}
const units={KG:'kg',GRAM:'gram',LITRE:'lít',BOTTLE:'chai',BOX:'hộp',PACK:'gói',FRUIT:'quả',PIECE:'cái',OTHER:'đơn vị'};
const quantity=minor=>new Intl.NumberFormat('vi-VN',{maximumFractionDigits:3}).format(Number(minor)/1000);
function statusLabel(booking) {
  const state=booking.displayStatus??booking.status;
  if(booking.orderKind==='PRODUCT')return ({PENDING:'Chờ thanh toán',CONFIRMED:'Chờ nhận',COMPLETED:'Đã nhận',EXPIRED:'Hết hạn thanh toán'})[state]??statuses[state];
  const fulfillment=state==='CANCEL_REQUESTED'?null:fulfillmentLabel(booking.fulfillmentStage);
  if(fulfillment)return fulfillment;
  if(state==='PENDING'&&booking.paymentStage==='AWAITING_ADVANCE')return booking.paymentFullOnly?'Chờ thanh toán đủ':'Chờ thanh toán trước';
  if(state==='CONFIRMED'&&booking.paymentStage==='AWAITING_BALANCE')return 'Chờ thanh toán còn lại';
  return statuses[state]??state;
}
const entries={RECEIPT:'Thu tiền',REFUND:'Thực hoàn',REFUND_AGREEMENT:'Thỏa thuận hoàn',REFUND_ADJUSTMENT:'Điều chỉnh hoàn'};
const methods={CASH:'Tiền mặt',BANK_TRANSFER:'Chuyển khoản',OTHER:'Khác'};
const moderationStates={PENDING:'Chờ Admin duyệt',APPROVED:'Đã duyệt',REJECTED:'Từ chối',HIDDEN:'Đang ẩn'};
gsap.registerPlugin(useGSAP);
export function Bookings({api,notify,onFinance,onDisputes}){
  const finance=useRemote(api,'/admin/finance/receipts'),[financeOpen,setFinanceOpen]=useState(false);
  const queue=useRemote(api,'/admin/finance/fulfillment-queue'),[queueOpen,setQueueOpen]=useState(false);
  const scope=useRef(null),[reviewStatus,setReviewStatus]=useState(''),[reviewTarget,setReviewTarget]=useState('REVIEW');
  useGSAP(()=>{const media=gsap.matchMedia();media.add('(prefers-reduced-motion: no-preference)',()=>{gsap.from('.booking-intro',{opacity:0,y:6,duration:.2});});return()=>media.revert();},{scope});
  const [tab,setTab]=useState('bookings'),[status,setStatus]=useState(''),[household,setHousehold]=useState(''),[filter,setFilter]=useState(''),[page,setPage]=useState(1),[selected,setSelected]=useState(null),[moderating,setModerating]=useState(null);
  const [source,setSource]=useState(''),[day,setDay]=useState(''),[orderKind,setOrderKind]=useState(''),[paymentStatus,setPaymentStatus]=useState('');
  const query={page,pageSize:20,...(tab==='bookings'&&orderKind?{orderKind}:{}),...(tab==='bookings'&&paymentStatus?{paymentStatus}:{}),...(tab==='bookings'&&source?{source}:{}),...(tab==='bookings'&&day?{from:day+'T00:00:00+07:00',to:new Date(Date.parse(day+'T00:00:00+07:00')+86400000).toISOString()}:{}),...(filter?{householdId:filter}:{}),...(tab==='bookings'&&status?{status}:{}),...(tab==='reviews'?{target:reviewTarget,...(reviewStatus?{moderationStatus:reviewStatus}:{})}:{})};
  const state=useRemote(api,`/admin/${tab}`,query);
  return <section ref={scope}><header className="page-heading booking-intro"><div><p className="eyebrow">Vận hành và đối soát</p><h1>Đặt chỗ và sổ tiền</h1><p>Theo dõi booking nhiều hạng mục, khoản thu/hoàn và kiểm duyệt đánh giá, phản hồi.</p></div><button className="secondary" disabled={state.loading} onClick={state.reload}><ArrowClockwise/>Tải lại</button></header>
    <div className="toolbar"><div className="segmented" role="group" aria-label="Nghiệp vụ đặt chỗ">{[['bookings','Booking'],['financial-entries','Sổ tiền'],['reviews','Đánh giá khách']].map(([value,title])=><button key={value} aria-pressed={tab===value} onClick={()=>{setTab(value);setPage(1);}}>{title}</button>)}</div>
      {finance.data&&<button className="secondary" onClick={onFinance??(()=>setFinanceOpen(true))}>Tài chính</button>}
      {queue.data&&<button className="secondary" onClick={onDisputes??(()=>setQueueOpen(true))}>Cần xác minh{queue.data.items.length>0&&` (${queue.data.items.length})`}</button>}
      <form className="inline-filter" onSubmit={e=>{e.preventDefault();setFilter(household);setPage(1);}}><label className="sr-only" htmlFor="booking-household">Mã hộ dân</label><input id="booking-household" placeholder="Lọc theo mã hộ" pattern="[1-9][0-9]{0,19}" value={household} onChange={e=>setHousehold(e.target.value)}/><button className="secondary">Lọc</button></form>
      {tab==='bookings'&&<><label>Nguồn <select value={source} onChange={e=>{setSource(e.target.value);setPage(1)}}><option value="">Tất cả</option><option value="OFFLINE">Hộ tự ghi</option><option value="ONLINE">Qua Nếp</option></select></label><label>Ngày phục vụ <input type="date" value={day} onChange={e=>{setDay(e.target.value);setPage(1)}}/></label></>}
      {tab==='bookings'&&<><label>Loại đơn <select value={orderKind} onChange={e=>{setOrderKind(e.target.value);setPage(1)}}><option value="">Tất cả</option><option value="SERVICE">Dịch vụ</option><option value="PRODUCT">Sản phẩm</option></select></label>
        <label>Thanh toán <select value={paymentStatus} onChange={e=>{setPaymentStatus(e.target.value);setPage(1)}}><option value="">Tất cả</option><option value="UNPAID">Chưa thanh toán</option><option value="PARTIAL">Đã trả một phần</option><option value="PAID">Đã thanh toán đủ</option></select></label></>}
      {tab==='bookings'&&<label>Trạng thái <select value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">Tất cả</option>{Object.entries(statuses).map(([value,title])=><option key={value} value={value}>{title}</option>)}</select></label>}
      {tab==='reviews'&&<><label>Nội dung kiểm duyệt <select value={reviewTarget} onChange={e=>{setReviewTarget(e.target.value);setPage(1);}}><option value="REVIEW">Đánh giá của khách</option><option value="REPLY">Trả lời của hộ dân</option></select></label><label>Trạng thái kiểm duyệt <select value={reviewStatus} onChange={e=>{setReviewStatus(e.target.value);setPage(1);}}><option value="">Tất cả</option>{Object.entries(moderationStates).map(([value,title])=><option key={value} value={value}>{title}</option>)}</select></label></>}
    </div><ErrorNotice error={state.error} onRetry={state.reload}/>{state.loading?<Loading/>:state.data&&<>
      {state.data.items.length===0?<Empty>Chưa có dữ liệu trong bộ lọc này.</Empty>:<div className="table-wrap"><table><thead><tr>{(tab==='bookings'?['Mã đơn / hộ','Khách liên hệ','Trạng thái','Thời gian','Giá trị','']:tab==='financial-entries'?['Chứng từ / hộ','Nội dung','Số tiền','Thời điểm','Hình thức','']:['Đánh giá / hộ','Nội dung','Số sao','Hiển thị','Thời điểm','']).map((h,i)=><th key={i}>{h||<span className="sr-only">Thao tác</span>}</th>)}</tr></thead><tbody>{state.data.items.map(row=><tr key={row.id}>
        {tab==='bookings'?<><td><strong title={row.code}>{row.referenceCode??row.code}</strong><small>Hộ #{row.householdId} · {sourceLabel(row)}</small></td><td>{row.contact.name}<small>{row.contact.phone}</small></td><td>{statusLabel(row)}</td><td>{row.orderKind==='PRODUCT'?<>{row.firstItemTitle??'Sản phẩm'}<small>{quantity(row.productPreview?.quantityMinor??0)} {units[row.productPreview?.unit]} · Nhận tại hộ</small></>:<>{date(row.firstStartsAt)}<small>đến {date(row.lastEndsAt)}</small></>}</td><td>{money(row.totalVnd)}<small>Đã thu {money(row.paymentOverview?.appliedVnd??row.summary?.receivedVnd??0)}</small>{row.paymentStage&&<small>{{AWAITING_ADVANCE:row.paymentFullOnly?'Chờ thanh toán':'Chờ cọc',AWAITING_BALANCE:'Còn phải thu',PAID:'Đã thanh toán',CLOSED:'Đã đóng',AWAITING_HOST:'Chờ hộ'}[row.paymentStage]}</small>}</td><td><button className="text-button" onClick={()=>setSelected(row.id)}>Xem đơn</button></td></>
          :tab==='financial-entries'?<><td><strong>#{row.id} · {entries[row.type]??row.type}</strong><small>Hộ #{row.householdId}{row.source && ` · ${sourceLabel(row)}`}{row.reversesEntryId&&` · Đảo #${row.reversesEntryId}`}</small></td><td>{row.note}{row.agreementId&&<small>Thỏa thuận #{row.agreementId}</small>}</td><td>{money(row.amountVnd)}</td><td>{date(row.occurredAt)}</td><td>{methods[row.paymentMethod]??'Nghĩa vụ chưa chi tiền'}</td><td><button className="text-button" onClick={()=>setSelected(row.bookingId)}>Đơn #{row.bookingId}</button></td></>
          :<><td>#{row.id}<small>Hộ #{row.householdId} · Đơn #{row.bookingId}</small></td><td className="preserve">{row.comment}{row.reply&&<><hr/><strong>Hộ trả lời:</strong><p>{row.reply.comment}</p><small>{moderationStates[row.reply.status]}</small>{row.reply.moderationReason&&<small>{row.reply.moderationReason}</small>}</>}</td><td>{row.rating}/5</td><td>{moderationStates[row.moderationStatus]}{row.moderationReason&&<small>{row.moderationReason}</small>}</td><td>{date(row.createdAt)}</td><td><button className="text-button" onClick={()=>setModerating({review:row,target:'REVIEW'})}>Kiểm duyệt đánh giá</button>{row.reply&&<button className="text-button" onClick={()=>setModerating({review:row,target:'REPLY'})}>Kiểm duyệt trả lời</button>}</td></>}
      </tr>)}</tbody></table></div>}
      {tab==='financial-entries'&&<p className="muted">Thỏa thuận hoàn ghi nghĩa vụ hoàn; thực hoàn ghi khoản chi thực tế. Chứng từ đảo được tính ngược với chứng từ gốc.</p>}
      <Pagination page={page} total={state.data.total} onPage={setPage}/>
    </>}
    {selected&&<BookingDetail api={api} id={selected} onClose={()=>setSelected(null)}/>}
    {financeOpen&&finance.data&&<FinanceConsole api={api} source={finance.data.source} cooperationEnabled={finance.data.cooperationEnabled}
      outboundEnabled={finance.data.outboundEnabled} onBooking={id=>{setFinanceOpen(false);setSelected(id);}}
      onFulfillment={queue.data?()=>{setFinanceOpen(false);setQueueOpen(true);}:undefined} onClose={()=>setFinanceOpen(false)}/>}
    {queueOpen&&<FulfillmentQueue api={api} onClose={()=>setQueueOpen(false)}
      onBooking={id=>{setQueueOpen(false);setSelected(id);}}/>}
    {moderating&&<ModerateReview api={api} review={moderating.review} target={moderating.target} onClose={()=>setModerating(null)} onSaved={()=>{setModerating(null);state.reload();notify('Đã lưu quyết định kiểm duyệt và lý do.');}}/>}
  </section>;
}
export function BookingDetail({api,id,onClose}){
  const state=useRemote(api,`/admin/bookings/${id}`),b=state.data?.booking,summary=b?.summary;
  const detail=useRef(null);
  useGSAP(()=>{const media=gsap.matchMedia();media.add('(prefers-reduced-motion: no-preference)',()=>{if(detail.current?.querySelector('h3'))gsap.from(detail.current.querySelectorAll('h3'),{opacity:0,y:3,duration:.15});});return()=>media.revert();},{scope:detail,dependencies:[id,state.loading],revertOnUpdate:true});
  return <Modal title={b?.orderKind==='PRODUCT'?'Chi tiết đơn mua sản phẩm':'Chi tiết đơn đặt chỗ'} wide onClose={onClose}><div ref={detail} className="dialog-body order-summary"><ErrorNotice error={state.error} onRetry={state.reload}/>{state.loading?<Loading/>:state.data&&<>
    <div className="review-context"><div><h3 title={b.code}>{b.referenceCode??b.code}</h3><p>{state.data.terms?.householdTitle ?? state.data.items[0]?.snapshot?.householdTitle ?? `Hộ #${b.householdId}`} · {sourceLabel(b)} · {statusLabel(b)}</p><p>{b.contact.name} · {b.contact.phone} · {b.contact.email}</p></div><strong>{money(b.totalVnd)}</strong></div>
    {b.financeStatus&&<div className="comparison">
      <p>Quyết toán · {({PENDING:'Chờ chốt sổ',SETTLED:'Đã quyết toán',NOT_DUE:'Chưa đến hạn'})[b.financeStatus.settlement]}</p>
      <p>Hoàn tiền · {({PAID:'Đã hoàn đủ',PROCESSING:'Đang xử lý',READY:'Chờ lập lệnh',NEEDS_RECIPIENT:'Cần xác minh người nhận',NONE:'Chưa phát sinh'})[b.financeStatus.refund]}</p>
      <p>Giải ngân · {({PAID:'Đã giải ngân',PROCESSING:'Đang xử lý',DUE:'Đến hạn trả hộ',NONE:'Chưa phát sinh'})[b.financeStatus.payout]}</p>
    </div>}
    {b.status==='PENDING'&&<div className="notice">{b.paymentStage==='AWAITING_ADVANCE'?'Hạn thanh toán':'Giữ chỗ đến'} {date(b.holdExpiresAt)}.</div>}{b.closedReason&&<p>Lý do đóng: {b.closedReason}</p>}
    {b.pendingCancellation&&<div className="notice"><strong>Khách đề nghị hủy lúc {date(b.pendingCancellation.createdAt)}</strong><p>{b.pendingCancellation.reason}</p><p>Chỗ vẫn được giữ đến khi hộ xác nhận hủy. Khoản thu/hoàn được theo dõi riêng.</p></div>}
    {state.data.refundableProductReceipts?.length>0&&
      <ProductRefunds api={api} id={id} receipts={state.data.refundableProductReceipts} reload={state.reload}/>}
    {b.orderKind==='PRODUCT'?<>
      <h3>Sản phẩm và nơi nhận</h3>
      {state.data.productItems?.map(item=><article className="offer" key={item.id}><header><h4>{item.title}</h4><strong>{money(item.totalVnd)}</strong></header>
        <p>{quantity(item.quantityMinor)} {units[item.unit]} × {money(item.unitPriceVnd)}</p>
        <p>{item.pickup?.title} · {item.pickup?.address}</p>
        {item.pickedUpAt&&<p>Đã nhận lúc {date(item.pickedUpAt)}</p>}
      </article>)}
      {state.data.terms?.customerRequest&&<p>Ghi chú nhận sản phẩm · {state.data.terms.customerRequest}</p>}
    </>:<h3>Lịch phục vụ và hạng mục</h3>}{state.data.items.map(item=><article className="offer" key={item.id}><header><h4>{item.snapshot.title}</h4><strong>{money(item.totalVnd)}</strong></header><p>{{PUBLIC:'Theo lịch đã mở · ',PRIVATE:'Lịch phát sinh · '}[item.snapshot.slotVisibility]}{date(item.startsAt)} → {date(item.endsAt)} · {item.participants} khách</p>{item.snapshot.meal?.dietaryNotes&&<p className="notice" role="note"><strong>{/dị ứng|di ung|allerg|phản vệ/i.test(item.snapshot.meal.dietaryNotes)?'Lưu ý dị ứng':'Yêu cầu ăn uống'}</strong> · {item.snapshot.meal.dietaryNotes}</p>}{item.snapshot.offer?<details><summary>{item.snapshot.offer.name} · Điều kiện phục vụ</summary><Offer offer={{...item.snapshot.offer,unitPriceVnd:item.snapshot.rentalRateVnd??item.unitPriceVnd,addons:[]}} snapshot/></details>:<><p>Bao gồm: {item.snapshot.profile?.terms?.includedItems?.join(', ')||'Không ghi thêm'}</p><p>Không bao gồm: {item.snapshot.profile?.terms?.excludedItems?.join(', ')||'Không ghi thêm'}</p><p>{item.snapshot.profile?.details?.houseRules?.join('\n')}</p></>} {item.snapshot.offer?.rentalPeriod&&<p>{item.quantity} {item.snapshot.offer.unitLabel} × {money(item.unitPriceVnd)} cho cả buổi</p>}
 {item.addons.length>0&&<div className="order-lines"><table><thead><tr><th>Món / dịch vụ thêm</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead><tbody>{item.addons.map(addon=><tr key={addon.key}><td>{addon.name}</td><td>{addon.quantity} {item.snapshot.offer?.addons?.find(a=>a.key===addon.key)?.unit}</td><td>{money(addon.unit_price_vnd)}</td><td><strong>{money(addon.amount_vnd)}</strong></td></tr>)}</tbody></table></div>}</article>)}
    {b.accountLinked && <p>Đã liên kết tài khoản</p>}
    {(b.source==='OFFLINE' || b.paymentMethod==='AT_HOUSEHOLD') && summary && <p>
      {b.paymentMethod==='AT_HOUSEHOLD' ? 'Thanh toán với hộ · ' : state.data.terms?.paymentMethod && <>Dự kiến · {methods[state.data.terms.paymentMethod]} · </>}
      {summary.refundedVnd>0?'Có hoàn tiền':summary.balanceDueVnd===0?'Đã thu đủ':summary.receivedVnd>0?'Thanh toán một phần':'Chưa thu tiền'}
    </p>}
    {state.data.payment ? (
      <DemoPayment api={api} bookingId={id} payment={state.data.payment} stage={b.paymentStage} onSaved={state.reload}/>
    ) : (
      <><h3>Tiền do hộ ghi nhận</h3><div className="comparison"><p>Hộ đã thu: {money(summary.receivedVnd)}<br/>Hộ đã hoàn: {money(summary.refundedVnd)}<br/>Hộ đã thu ròng: {money(summary.netReceivedVnd)}</p><p>Khách còn phải trả: {money(summary.balanceDueVnd)}<br/>Đã thỏa thuận hoàn: {money(summary.refundAgreedVnd)}<br/>Còn phải hoàn: {money(summary.refundDueVnd)}</p></div></>
    )}
    {state.data.financeLedgerEnabled&&<DemoFinanceLedger key={state.data.payment.transactions.length} api={api} bookingId={id} payment={state.data.payment} policy={state.data.terms.financePolicy}/>}
    {state.data.fulfillment&&<BookingFulfillment api={api} bookingId={id} data={state.data} onSaved={state.reload}/>}
    {state.data.outbound&&<BookingOutbound api={api} data={state.data} onSaved={state.reload}/>}
    {state.data.entries.map(e=><article className="offer" key={e.id}><strong>{entries[e.type]??e.type} · {money(e.amountVnd)}</strong><p>{e.note}</p><small>{date(e.occurredAt)} · {methods[e.paymentMethod]??'Không phát sinh tiền'}{e.reversesEntryId&&` · Điều chỉnh khoản #${e.reversesEntryId}`}</small>
      {e.hasEvidence&&<FinancialEntryImage api={api} entry={e}/>}</article>)}
    {state.data.cancellations?.length>0&&<><h3>Lịch sử yêu cầu hủy</h3>{state.data.cancellations.map(r=><p key={r.id}>{date(r.createdAt)} · {{OPEN:'Chờ xử lý',ACCEPTED:'Hộ đã xác nhận hủy',WITHDRAWN:'Khách đã rút yêu cầu',CLOSED:'Đã đóng'}[r.status]} · {r.reason}{r.closedAt&&<> · {date(r.closedAt)} · {r.closedReason}</>}</p>)}</>}
    <h3>Lịch sử trạng thái</h3>{state.data.history.map((h,i)=><p key={i}>{date(h.createdAt)} · {statuses[h.to]} · {h.reason}</p>)}
    {state.data.review&&<><h3>Đánh giá chuyến đi</h3><p>{state.data.review.rating}/5 · {state.data.review.comment}</p><p>{moderationStates[state.data.review.moderationStatus]}</p>{state.data.review.reply&&<><h4>Trả lời của hộ dân</h4><p>{state.data.review.reply.comment}</p><p>{moderationStates[state.data.review.reply.status]}</p></>}</>}
  </>}</div></Modal>;
}
function FinancialEntryImage({api,entry}){
  const [open,setOpen]=useState(false),[image,setImage]=useState(null),[error,setError]=useState(null);
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    let url;
    api.request('GET',`/bookings/${entry.bookingId}/financial-entries/${entry.id}/image`,{binary:'image/webp',signal:controller.signal})
      .then(blob=>{if(!controller.signal.aborted){url=URL.createObjectURL(blob);setImage(url);}})
      .catch(failure=>{if(!controller.signal.aborted)setError(failure);});
    return()=>{controller.abort();if(url)URL.revokeObjectURL(url);};
  },[api,entry.bookingId,entry.id,open]);
  return <div><button className="text-button" aria-expanded={open} onClick={()=>{
    setImage(null);setError(null);setOpen(value=>!value);
  }}>{open?'Đóng ảnh minh chứng':'Xem ảnh minh chứng'}</button>
    {open&&(error?<ErrorNotice error={error}/>:image?<p><img src={image} alt="Minh chứng khoản thu hoặc hoàn" style={{maxWidth:'100%',maxHeight:360,objectFit:'contain'}}/></p>:<Loading/> )}
  </div>;
}
const ledgerAccounts={
  FUNDING_INPUT:'Tiền mô phỏng vào',DEBT_CONTROL:'Đối ứng phi tiền mặt',UNALLOCATED:'Chờ phân bổ',PENDING_SERVICE:'Chờ hoàn thành',
  REFUND_DUE:'Chờ hoàn khách',HOUSEHOLD_DUE:'Đủ điều kiện trả hộ',DISPUTED:'Đang tranh chấp',
  PLATFORM_FEE:'Phí nền tảng',DEBT:'Công nợ',PLATFORM_FUNDS:'Nguồn riêng của nền tảng',
  REFUND_RESERVED:'Đã dành để hoàn khách',PAYOUT_RESERVED:'Đã dành để trả hộ',
  REFUND_SENT:'Đã hoàn mô phỏng',PAYOUT_SENT:'Đã trả hộ mô phỏng',TREASURY_INPUT:'Nguồn cấp cho hoàn',TREASURY_OUT:'Nguồn đã điều chuyển',
};
function DemoFinanceLedger({api,bookingId,payment,policy}){
  const path=`/admin/bookings/${bookingId}/finance-ledger`;
  const state=useRemote(api,path),ledger=state.data?.ledger;
  const [busy,setBusy]=useState(false),[error,setError]=useState(null);
  const received=payment.appliedVnd+payment.unappliedVnd;
  const needsSync=state.data&&received>(ledger?.receivedVnd??0);
  async function sync(){
    setBusy(true);
    setError(null);
    try{await api.request('POST',`${path}/sync-demo`);state.reload();}
    catch(failure){setError(failure);}
    finally{setBusy(false);}
  }
  return <section className="offer" aria-label="Sổ tài chính mô phỏng">
    <header><h3>{payment.mode==='PLATFORM_VERIFIED'?'Sổ tài chính tiền thật':payment.mode==='SEPAY_SANDBOX'?'Sổ tài chính Sandbox':'Sổ tài chính mô phỏng'}</h3>{ledger&&<strong>{money(ledger.receivedVnd)}</strong>}</header>
    {policy&&<p>Chính sách #{policy.id} · Trả trước {policy.advancePercent}% · Hạn tối đa {policy.paymentMinutes} phút</p>}
    <ErrorNotice error={state.error??error} onRetry={state.error?state.reload:undefined}/>
    {state.loading&&<Loading/>}
    {needsSync&&<button className="secondary" onClick={sync} disabled={busy}>{busy?'Đang đồng bộ…':'Đồng bộ giao dịch mô phỏng cũ'}</button>}
    {state.data&&!ledger&&!needsSync&&<p>Chưa phát sinh bút toán.</p>}
    {ledger&&<>
      <div className="comparison">
        {Object.entries(ledger.accounts).filter(([key,amount])=>amount||key==='UNALLOCATED'||key==='PENDING_SERVICE')
          .map(([key,amount])=><p key={key}>{ledgerAccounts[key]} <strong>{money(amount)}</strong></p>)}
      </div>
      <details>
        <summary>Lịch sử bút toán ({ledger.postings.length})</summary>
        {ledger.postings.map(entry=><p key={entry.id}><strong>{money(entry.amountVnd)}</strong> · {ledgerAccounts[entry.from]} → {ledgerAccounts[entry.to]}<br/><small>{date(entry.createdAt)} · {entry.reference}</small></p>)}
      </details>
      {ledger.reservations.map(item=><p key={item.id}>{item.code} · {item.kind==='REFUND'?'Hoàn khách':'Trả hộ'} · {money(item.amountVnd)} ·
        {{RESERVED:'Đã dành tiền',RELEASED:'Đã bỏ dành tiền',SPENT:'Đã đối soát mô phỏng'}[item.status]}</p>)}
    </>}
  </section>;
}
function DemoPayment({api,bookingId,payment,stage,onSaved}) {
  const [selection,setSelection]=useState(null);
  const [amount,setAmount]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(null);
  const attempt=useRef(null);
  const intent=payment.intents.find(item=>selection?.stage===stage&&item.id===selection.id)
    ??payment.intents.find(item=>item.canApply)??payment.intents.at(-1);
  const intentId=intent?.id??'';
  const title=item=>item.purpose==='BOOKING_ADVANCE'?'Thanh toán trước':item.purpose==='BOOKING_ADJUSTMENT'?'Thanh toán bổ sung':'Thanh toán phần còn lại';
  async function record(event) {
    event.preventDefault();
    const amountVnd=Number(amount);
    if (busy || !intent || !Number.isSafeInteger(amountVnd) || amountVnd<1) return;
    if (attempt.current?.intentId!==intentId || attempt.current?.amountVnd!==amountVnd) {
      attempt.current={intentId,amountVnd,idempotencyKey:crypto.randomUUID()};
    }
    setBusy(true);
    setError(null);
    try {
      await api.request('POST',`/admin/bookings/${bookingId}/demo-payments/${intentId}`,{
        body:{amountVnd,idempotencyKey:attempt.current.idempotencyKey},
      });
      attempt.current=null;
      setAmount('');
      onSaved();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }
  return <section className="offer" aria-label={payment.mode==='PLATFORM_VERIFIED'?'Thanh toán qua SePay':payment.mode==='SEPAY_SANDBOX'?'Thanh toán thử SePay':'Thanh toán mô phỏng'}>
    <h3>{payment.mode==='PLATFORM_VERIFIED'?'Thanh toán qua SePay Production':payment.mode==='SEPAY_SANDBOX'?'Thanh toán thử SePay':'Thanh toán mô phỏng'}</h3>
    <p>Đã tính vào đơn {money(payment.appliedVnd)}{stage==='CLOSED'?' · Đơn đã đóng, không còn phải thanh toán.':` · Còn lại ${money(payment.outstandingVnd)}`}</p>
    {!payment.canSimulate && payment.intents.map(i=><p key={i.id}>{title(i)} · {money(i.paidVnd)} / {money(i.requiredVnd)} · {i.referenceCode}{i.canApply && i.expiresAt && <> · Hạn {date(i.expiresAt)}</>}</p>)}
    {payment.needsReview&&<p className="notice">Cần đối soát. Tiền chưa phân bổ {money(payment.reviewUnallocatedVnd??payment.unappliedVnd)}.</p>}
    {!payment.intents.length&&<p>Đang chờ hộ đồng ý phục vụ.</p>}
    {payment.canSimulate&&payment.intents.length>0&&<form onSubmit={record}>
      <ErrorNotice error={error}/>
      <Field label="Khoản thanh toán" name="demo-intent" as="select" value={intentId} onChange={e=>setSelection({id:e.target.value,stage})} disabled={busy}>
        {payment.intents.map(item=><option key={item.id} value={item.id}>{title(item)} · {item.referenceCode}</option>)}
      </Field>
      {intent&&<p>{intent.canApply?'Còn thiếu '+money(intent.requiredVnd-intent.paidVnd):'Tiền đến lúc này sẽ được ghi vào mục cần đối soát.'} · Hạn {date(intent.expiresAt)}</p>}
      <Field label="Số tiền mô phỏng (đồng)" name="demo-amount" type="number" min={1} max={999999999999999} step={1} value={amount} required onChange={e=>setAmount(e.target.value)} disabled={busy}/>
      <button className="primary" disabled={busy || !amount}>{busy?'Đang ghi nhận…':'Mô phỏng tiền vào'}</button>
    </form>}
    {payment.transactions.map(transfer=><p key={transfer.id}>
      {date(transfer.receivedAt)} · Nhận {money(transfer.receivedVnd)} · Tính vào đơn {money(transfer.appliedVnd)}
    </p>)}
  </section>;
}
function ModerateReview({api,review,target,onClose,onSaved}){
  const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(null);
  const current=target==='REPLY'?review.reply.status:review.moderationStatus;
  const [decision,setDecision]=useState(current==='APPROVED'?'HIDDEN':'APPROVED');
  async function submit(e){e.preventDefault();if(busy)return;setBusy(true);setError(null);try{await api.request('PATCH',`/admin/reviews/${review.id}`,{body:{expectedToken:review.token,reason:reason.trim(),target,decision}});onSaved();}catch(error){setError(error);}finally{setBusy(false);}}
  const blocked=target==='REPLY'&&decision==='APPROVED'&&review.moderationStatus!=='APPROVED';
  return <Modal title={target==='REPLY'?'Kiểm duyệt trả lời của hộ':'Kiểm duyệt đánh giá của khách'} onClose={onClose} busy={busy}><form className="dialog-body form-stack" onSubmit={submit}><p>{review.rating}/5 · {review.comment}</p>{target==='REPLY'&&<p className="preserve">Hộ trả lời: {review.reply.comment}</p>}<p>Hiện tại: {moderationStates[current]}</p><ErrorNotice error={error}/><Field label="Quyết định" name="decision" as="select" value={decision} onChange={e=>setDecision(e.target.value)} disabled={busy}>{current!=='APPROVED'&&<option value="APPROVED">{current==='PENDING'?'Duyệt công khai':'Khôi phục công khai'}</option>}{current==='PENDING'&&<option value="REJECTED">Từ chối</option>}{current==='APPROVED'&&<option value="HIDDEN">Ẩn nội dung</option>}</Field>{blocked&&<p className="notice">Cần duyệt công khai đánh giá gốc trước khi duyệt câu trả lời.</p>}<Field label="Lý do kiểm duyệt" name="reason" as="textarea" rows={3} required maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)} disabled={busy}/><button className="primary" disabled={busy||blocked||!reason.trim()}>{busy?'Đang lưu…':'Lưu quyết định'}</button></form></Modal>;
}

function ProductRefunds({api,id,receipts,reload}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(null);
  async function record(event,receiptId){
    event.preventDefault();
    if(busy)return;
    const reason=new FormData(event.currentTarget).get('reason').trim();
    setBusy(true);setError(null);
    try{
      await api.request('POST',`/admin/bookings/${id}/fulfillment/unallocated-refund`,{body:{receiptId,reason}});
      reload();
    }catch(failure){setError(failure);}
    finally{setBusy(false);}
  }
  return <article className="offer">
    <h3>Khoản chuyển chưa phân bổ</h3>
    <ErrorNotice error={error}/>
    {receipts.map(receipt=><details key={receipt.receiptId}>
      <summary>{money(receipt.amountVnd)} · {date(receipt.receivedAt)} · Giao dịch #{receipt.receiptId}</summary>
      <form className="form-stack" onSubmit={event=>record(event,receipt.receiptId)}>
        <Field label="Căn cứ xác định khoản hoàn" name="reason" as="textarea" minLength={5} maxLength={2000} required/>
        <button className="primary" disabled={busy}>Ghi nghĩa vụ hoàn tiền</button>
      </form>
    </details>)}
  </article>;
}
