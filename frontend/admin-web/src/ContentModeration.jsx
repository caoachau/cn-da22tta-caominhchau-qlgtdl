import React,{useRef,useState} from 'react';
import gsap from 'gsap';
import {useGSAP} from '@gsap/react';
import {ArrowClockwise} from '@phosphor-icons/react';
import {Badge,Empty,ErrorNotice,Field,Loading,Modal,Pagination,money} from './components.jsx';
import {MediaGallery} from './MediaGallery.jsx';
import {useRemote} from './pages.jsx';

const titles={households:'Hồ sơ hộ dân',places:'Điểm phục vụ',rooms:'Phòng lưu trú',services:'Dịch vụ / trải nghiệm',products:'Sản phẩm địa phương',articles:'Bài viết địa phương'};

const unitNames={KG:'kg',GRAM:'gram',LITRE:'lít',BOTTLE:'chai',BOX:'hộp',PACK:'gói',FRUIT:'quả',PIECE:'cái',OTHER:'đơn vị'};
function ProductSale({sale}){
  if(!sale)return null;
  const fixed=sale.pricingMode==='FIXED';
  const label=({FIXED:'Giá cố định',REFERENCE:'Giá tham khảo',CONTACT:'Liên hệ để biết giá'})[sale.pricingMode];
  const price=fixed?sale.fixedPriceVnd:sale.referencePriceVnd;
  const unit=fixed?unitNames[sale.saleUnit]:sale.unitLabel;
  const quantity=new Intl.NumberFormat('vi-VN',{maximumFractionDigits:3}).format(sale.availableMinor/1000);
  const supply=sale.supplyStatus!=='AVAILABLE'?'Tạm ngưng nhận đơn':({IN_STOCK:fixed&&sale.availableMinor===0?'Hết hàng':'Đang có sẵn',ASK:'Cần hỏi trước',SEASONAL:'Theo mùa',OUT_OF_STOCK:'Tạm hết'})[sale.availability];
  return <div><small>{label}{price!=null&&` · ${money(price)}${unit?`/${unit}`:''}`}</small>
    <small>{supply}{fixed&&sale.availableMinor>0&&` · Còn ${quantity} ${unit}`}</small></div>;
}

export function ContentModeration({api,kind,notify}){
  const [selectedKind,setSelectedKind]=useState('services');
  const type=kind??selectedKind;
  const [page,setPage]=useState(1),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[selected,setSelected]=useState(null);
  const scope=useRef(null);
  const state=useRemote(api,`/admin/content-moderation/${type}`,{page,pageSize:20,...(query?{q:query}:{})});
  useGSAP(()=>{if(!scope.current?.querySelector('.table-wrap'))return;const media=gsap.matchMedia();media.add('(prefers-reduced-motion: no-preference)',()=>gsap.from('.table-wrap',{opacity:0,y:5,duration:.18}));return()=>media.revert();},{scope,dependencies:[type,state.loading],revertOnUpdate:true});
  return <section ref={scope} className="catalog-controls">
    <header className="page-heading"><div><p className="eyebrow">Quản lý nội dung hộ dân</p><h1>{kind?titles[kind]:'Kiểm soát nội dung'}</h1><p>Hộ dân tự công khai nội dung. Admin có thể kiểm tra, tạm ẩn và gỡ hạn chế khi cần.</p></div><button className="secondary" onClick={state.reload}><ArrowClockwise/>Tải lại</button></header>
    <form className="toolbar" onSubmit={event=>{event.preventDefault();setPage(1);setQuery(search.trim());}}>
      {!kind&&<label>Loại nội dung <select value={type} onChange={event=>{setSelectedKind(event.target.value);setPage(1);}}>{Object.entries(titles).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label>}
      <input aria-label="Tìm nội dung hoặc hộ dân" placeholder="Tìm nội dung hoặc hộ dân" value={search} onChange={event=>setSearch(event.target.value)}/><button className="secondary" type="submit">Tìm kiếm</button>
    </form>
    <ErrorNotice error={state.error} onRetry={state.reload}/>
    {state.loading?<Loading/>:state.data&&<>{state.data.items.length===0?<Empty>Chưa có nội dung phù hợp.</Empty>:<div className="table-wrap"><table><thead><tr><th>Nội dung</th><th>Hộ dân</th><th>Hiển thị</th><th>Kiểm soát</th><th>Thao tác</th></tr></thead><tbody>{state.data.items.map(row=><tr key={row.id}><td><strong>{row.title}</strong><br/><small className="muted">#{row.id} · {titles[row.kind]} · {row.publishedRevisionId?'Đã công khai':'Chưa công khai'}</small><ProductSale sale={row.sale}/></td><td>{row.householdTitle}</td><td><Badge value={row.visibility}/>{row.archivedAt&&<small> · Đã lưu trữ</small>}</td><td>{row.hiddenByAdmin?<span className="badge badge-rejected">Admin tạm ẩn</span>:<span className="muted">Hộ tự quản lý</span>}</td><td><button className="text-button" onClick={()=>setSelected(row)}>Xem nội dung</button></td></tr>)}</tbody></table></div>}
      <Pagination total={state.data.total} page={page} onPage={setPage}/></>}
    {selected&&<ModerationDialog api={api} row={selected} onClose={()=>setSelected(null)} onSaved={()=>{setSelected(null);state.reload();notify('Đã cập nhật trạng thái kiểm soát nội dung.');}}/>}
  </section>;
}

function ModerationDialog({api,row,onClose,onSaved}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(null);
  async function submit(event){
    event.preventDefault();if(busy)return;
    const reason=new FormData(event.currentTarget).get('reason').trim();
    setBusy(true);setError(null);
    try{await api.request('POST',`/admin/content-moderation/${row.kind}/${row.id}`,{body:{expectedToken:row.token,hidden:!row.hiddenByAdmin,reason}});onSaved();}
    catch(error){setError(error);}finally{setBusy(false);}
  }
  return <Modal title={row.title} wide onClose={onClose} busy={busy}><div className="dialog-body form-stack">
    <p><strong>{row.householdTitle}</strong> · {titles[row.kind]} · <Badge value={row.visibility}/></p>
    <ProductSale sale={row.sale}/>
    <p style={{whiteSpace:'pre-wrap'}}>{row.body}</p>
    {row.kind!=='articles'&&row.publishedRevisionId&&<MediaGallery api={api} revisionId={row.revisionId}/>}
    {row.hiddenByAdmin&&<p className="notice">Admin đã tạm ẩn. Lý do {row.reason}</p>}
    <form onSubmit={submit} className="form-stack"><ErrorNotice error={error}/><fieldset disabled={busy}>
      <Field label={row.hiddenByAdmin?'Lý do gỡ hạn chế':'Lý do tạm ẩn'} name="reason" as="textarea" minLength={1} maxLength={2000} rows={3} required/>
      <p className="muted">Thao tác áp dụng cho hiển thị công khai và yêu cầu đặt mới. Các đơn đã đặt vẫn được giữ trong hệ thống.</p>
      <div className="button-row"><button type="button" className="secondary" onClick={onClose}>Đóng</button><button className="primary" type="submit">{busy?'Đang xử lý…':row.hiddenByAdmin?'Gỡ hạn chế':'Tạm ẩn nội dung'}</button></div>
    </fieldset></form>
  </div></Modal>;
}
