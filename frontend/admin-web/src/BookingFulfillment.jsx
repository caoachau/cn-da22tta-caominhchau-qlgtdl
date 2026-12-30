import React,{useEffect,useRef,useState} from 'react';
import gsap from 'gsap';
import {useGSAP} from '@gsap/react';
import {date,Empty,ErrorNotice,Field,Loading,Modal,money} from './components.jsx';
import {useRemote} from './pages.jsx';

gsap.registerPlugin(useGSAP);
const labels={ARRIVAL_EXCEPTION:'Cần xác minh khách đến',MISSING_CONFIRMATION:'Thiếu xác nhận',NO_CONFIRMATIONS:'Quá hạn 5 ngày',
  NO_SHOW:'Khách chưa đến',DISPUTED:'Tranh chấp',WAITING_PAYMENT:'Chờ thanh toán',READY_FOR_ARRIVAL:'Chuẩn bị đón khách',
  IN_SERVICE:'Đang phục vụ',OUTCOMES_RECORDED:'Đã ghi nhận kết quả',WAITING_CONFIRMATION:'Chờ xác nhận',
  AWAITING_SETTLEMENT:'Chờ quyết toán',NEEDS_REVIEW:'Cần xác minh',NO_SHOW_REVIEW:'Xác minh khách chưa đến',
  CANCELLED:'Đã hủy',COMPLETED:'Đã hoàn thành',EXPIRED:'Hết hạn',NO_SHOW_RESOLVED:'Đã xử lý vắng mặt',PENDING:'Giữ chỗ'};
export const fulfillmentLabel=stage=>['PENDING','WAITING_PAYMENT','READY_FOR_ARRIVAL'].includes(stage)?null:labels[stage];
const eventLabels={ARRIVAL_VERIFIED:'Đã xác thực khách đến',ITEM_OUTCOME:'Ghi kết quả hạng mục',CONFIRMED:'Đã xác nhận kết quả',
  COMPLETED:'Đã hoàn thành',NO_SHOW:'Báo khách chưa đến',ADMIN_DECISION:'Quyết định của Admin',NEEDS_REVIEW:'Chuyển xác minh',
  DISPUTE_OPENED:'Mở tranh chấp',DISPUTE_RESOLVED:'Đã xử lý tranh chấp',LATE:'Báo đến trễ',EVIDENCE:'Ghi chú làm căn cứ',
  ARRIVAL_EXCEPTION:'Ngoại lệ khi khách đến',IMAGE_EVIDENCE:'Ảnh đính kèm'};
const outcomes={UNRESOLVED:'Chưa ghi nhận',SERVED:'Đã phục vụ',PARTIALLY_SERVED:'Phục vụ một phần',NOT_SERVED:'Chưa phục vụ'};
const decisions={VERIFY_ARRIVAL:'Xác thực khách đã đến',CONFIRM_SERVICE:'Xác nhận kết quả phục vụ',
  ACCEPT_NO_SHOW:'Xác định khách không đến',DECLINE_NO_SHOW:'Bác báo cáo khách không đến',
  RESTORE:'Mở khóa và trả về nghĩa vụ trước',FULL_REFUND:'Xác định hoàn toàn bộ khoản đang xét',
  PARTIAL_REFUND:'Xác định hoàn một phần'};

export function FulfillmentQueue({api,onClose,onBooking,initialReason='',embedded=false}){
  const state=useRemote(api,'/admin/finance/fulfillment-queue');
  const [reason,setReason]=useState(initialReason),[household,setHousehold]=useState('');
  const scope=useRef(null);
  useGSAP(()=>{
    const media=gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)',()=>{gsap.from('.fulfillment-filters',{opacity:0,y:4,duration:.2});});
    return ()=>media.revert();
  },{scope});
  const items=(state.data?.items??[]).filter(item=>(!reason||item.reason===reason)&&(!household||item.householdId===household));
  const content=<div className={embedded?undefined:'dialog-body'} ref={scope}>
    <div className="toolbar fulfillment-filters">
      <Field label="Loại việc" name="queue-reason" as="select" value={reason} onChange={event=>setReason(event.target.value)}>
        <option value="">Tất cả</option>
        {['ARRIVAL_EXCEPTION','MISSING_CONFIRMATION','NO_CONFIRMATIONS','NO_SHOW','DISPUTED'].map(key=><option key={key} value={key}>{labels[key]}</option>)}
      </Field>
      <Field label="Mã hộ dân" name="queue-household" value={household} onChange={event=>setHousehold(event.target.value.trim())}/>
    </div>
    <ErrorNotice error={state.error} onRetry={state.reload}/>
    {state.loading?<Loading/>:items.length===0?<Empty>Chưa có đơn cần xác minh trong bộ lọc này.</Empty>:
      <div className="table-wrap"><table><thead><tr><th>Đơn / hộ</th><th>Việc cần xử lý</th><th>Mở lúc</th><th>Giá trị đơn</th><th></th></tr></thead>
        <tbody>{items.map(item=><tr key={item.bookingId}>
          <td>DC-{item.bookingId.padStart(6,'0')}<small>Hộ #{item.householdId}</small></td>
          <td>{labels[item.reason]??item.reason}</td><td>{date(item.openedAt)}</td><td>{money(item.totalVnd)}</td>
          <td><button className="text-button" onClick={()=>onBooking(item.bookingId)}>Xem đơn</button></td>
        </tr>)}</tbody></table></div>}
  </div>;
  return embedded?content:<Modal title="Xác minh đặt chỗ" wide onClose={onClose}>{content}</Modal>;
}

function DecisionForm({options,refund=false,settled=false,onSubmit,busy,formKey,latestDecision}){
  const [selection,setSelection]=useState(options[0]);
  function submit(event){
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    onSubmit({decision:selection,reason:data.get('reason').trim(),
      ...(selection==='PARTIAL_REFUND'?{refundVnd:Number(data.get('refundVnd'))}:{}),
      ...(settled&&selection!=='RESTORE'?{responsibility:data.get('responsibility')}: {})});
  }
  return <form className="form-stack" onSubmit={submit} key={formKey}>
    <Field label="Quyết định" name="decision" as="select" value={selection} onChange={event=>setSelection(event.target.value)}>
      {options.map(option=><option key={option} value={option}>{decisions[option]}</option>)}
    </Field>
    {refund&&selection==='PARTIAL_REFUND'&&<Field label="Khoản hoàn đề nghị (đồng)" name="refundVnd" type="number" min={1} step={1} required/>}
    {settled&&selection!=='RESTORE'&&<Field label="Bên chịu trách nhiệm" name="responsibility" as="select" required>
      <option value="HOUSEHOLD">Điều chỉnh phần dịch vụ của hộ</option><option value="PLATFORM">Nếp. hoàn từ nguồn riêng</option>
    </Field>}
    <Field label="Căn cứ xử lý" name="reason" as="textarea" rows={3} minLength={5} maxLength={2000} required/>
    {latestDecision&&<p className="notice">{latestDecision}</p>}
    <button className="primary" disabled={busy}>Lưu quyết định</button>
  </form>;
}

export function BookingFulfillment({api,bookingId,data,onSaved}){
  const state=data.fulfillment;
  const [busy,setBusy]=useState(false),[error,setError]=useState(null);
  const [image,setImage]=useState(null);
  useEffect(()=>()=>{if(image)URL.revokeObjectURL(image);},[image]);
  async function showImage(eventId){
    setError(null);
    try{
      const blob=await api.request('GET',`/admin/bookings/${bookingId}/fulfillment/images/${eventId}`,{binary:true});
      setImage(URL.createObjectURL(blob));
    }catch(failure){setError(failure);}
  }
  async function command(action,body){
    if(busy)return;
    setBusy(true);setError(null);
    try{await api.request('POST',`/admin/bookings/${bookingId}/fulfillment/${action}`,{body});onSaved();}
    catch(failure){setError(failure);}
    finally{setBusy(false);}
  }
  function recordUnallocatedRefund(event,receiptId){
    event.preventDefault();
    const reason=new FormData(event.currentTarget).get('refundBasis').trim();
    if(reason.length>=5)command('unallocated-refund',{receiptId,reason});
  }
  return <section className="offer" aria-label="Tiến trình phục vụ">
    <h3>Tiến trình phục vụ</h3>
    <p>{labels[state.stage]??state.stage} · Đã ghi kết quả {state.handledItems}/{state.itemCount} hạng mục</p>
    {state.arrivalAt&&<p>Khách được tiếp nhận lúc {date(state.arrivalAt)} · {state.arrivalMethod==='CODE'?'Khách cung cấp mã':'Admin xác minh'}</p>}
    {data.terms.fulfillmentPolicy&&<p>Chính sách #{data.terms.fulfillmentPolicy.id} · Bảo đảm {money(data.terms.fulfillmentPolicy.guaranteeVnd)}</p>}
    {data.items.map(item=><p key={item.id}>{item.snapshot.title} · {outcomes[item.outcome]}</p>)}
    {state.events.length>0&&<details><summary>Lịch sử ({state.events.length})</summary>{state.events.map(event=><p key={event.id}>
      {date(event.at)} · {eventLabels[event.type]??event.type}{event.note&&<> · {event.note}</>}
      {event.details?.outcome&&<> · {outcomes[event.details.outcome]} {event.details.reason} {event.details.unserved}</>}
      {event.details?.image&&<button type="button" className="text-button" onClick={()=>showImage(event.id)}>Mở ảnh</button>}
    </p>)}</details>}
    {image&&<figure><img src={image} alt="Ảnh đính kèm của đơn" style={{maxWidth:'100%',maxHeight:360,objectFit:'contain'}}/>
      <figcaption><button type="button" className="text-button" onClick={()=>setImage(null)}>Đóng ảnh</button></figcaption></figure>}
    <ErrorNotice error={error}/>
    {state.actions.includes('admin-review')&&<DecisionForm key={state.reviewReason}
      options={state.reviewReason==='ARRIVAL_EXCEPTION'?['VERIFY_ARRIVAL']:state.reviewReason==='NO_SHOW'?['DECLINE_NO_SHOW','ACCEPT_NO_SHOW']:['CONFIRM_SERVICE']}
      onSubmit={body=>command('admin-review',body)} busy={busy} latestDecision={labels[state.reviewReason]}/>}
    {state.disputes.map(dispute=><article className="offer" key={dispute.id}>
      <h4>{dispute.subject}</h4>
      <p>{dispute.reporterRole==='CUSTOMER'?'Khách':'Hộ dân'} · {dispute.reporterName} · {date(dispute.openedAt)}</p>
      <p>{dispute.description}</p><p>Đề nghị của người gửi · {dispute.requestedResolution}</p>
      <p>{dispute.itemId?data.items.find(i=>i.id===dispute.itemId)?.snapshot.title??'Hạng mục trong lịch sử đơn':'Toàn bộ đơn'}
        {' · '}{dispute.resolutionNote?'Đã từng khóa':'Đang khóa'} {money(dispute.lockedVnd)}</p>
      <p>Phụ trách · {dispute.handlerName??'Chưa ghi nhận người xử lý'}</p>
      {!dispute.resolutionNote&&<p>{dispute.response?'Chờ Admin quyết định':dispute.reporterRole==='CUSTOMER'?'Chờ hộ dân phản hồi':'Chờ khách phản hồi'}
        {' · '}Mốc phản hồi đầu tiên {date(dispute.firstResponseTarget)}</p>}
      {dispute.response&&<p>Phản hồi · {dispute.response}</p>}
      <details><summary>Minh chứng của đơn</summary>
        {['CUSTOMER','HOUSEHOLD'].map(role=>{
          const photos=state.events.filter(event=>event.details?.image&&event.submittedBy===role);
          return <p key={role}>{role==='CUSTOMER'?'Khách':'Hộ dân'} · {photos.length===0?'Chưa thấy ảnh trong lịch sử hiện có':
            photos.map(photo=><button type="button" key={photo.id} className="text-button" onClick={()=>showImage(photo.id)}>Xem ảnh {date(photo.at)}</button>)}</p>;
        })}
      </details>
      {dispute.refundPolicyRequired&&!dispute.resolutionNote&&<p className="notice">Đơn đã quyết toán. Nếu cần hoàn, giữ hồ sơ mở đến khi có quyết định về nguồn tiền hoàn và trách nhiệm bù trừ.</p>}
      {dispute.resolutionNote?<p>{decisions[dispute.decision]??'Đã xử lý'} · {dispute.resolutionNote}</p>:<DecisionForm
        key={String(dispute.refundPolicyRequired)} options={dispute.refundPolicyRequired?['RESTORE']:['RESTORE','FULL_REFUND','PARTIAL_REFUND']} refund settled={Boolean(data.outbound?.settlement)} busy={busy}
        onSubmit={body=>command('dispute-resolve',{...body,complaintId:dispute.id})}/>}
    </article>)}
    {state.unallocatedRefunds?.length>0&&<article className="offer">
      <h4>Tiền chưa phân bổ của đơn</h4>
      <p>Xác định khoản cần hoàn về nguồn chuyển ban đầu sau khi đối chiếu giao dịch.</p>
      {state.unallocatedRefunds.map(receipt=><details key={receipt.receiptId}>
        <summary>Giao dịch #{receipt.receiptId} · {money(receipt.amountVnd)} · {date(receipt.receivedAt)}</summary>
        <form className="form-stack" onSubmit={event=>recordUnallocatedRefund(event,receipt.receiptId)}>
          <Field label="Căn cứ xác định khoản hoàn" name="refundBasis" as="textarea" rows={3} minLength={5} maxLength={2000} required disabled={busy}/>
          <button className="primary" disabled={busy}>Ghi nghĩa vụ hoàn tiền</button>
        </form>
      </details>)}
    </article>}
    {state.decisions.map(decision=><p key={decision.id}>Nghĩa vụ hoàn {money(decision.refundVnd)} · Bồi hoàn {money(decision.compensationVnd)}</p>)}
  </section>;
}
