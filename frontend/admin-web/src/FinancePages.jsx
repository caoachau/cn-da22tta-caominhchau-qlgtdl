import React,{useState} from 'react';
import {date,Empty,ErrorNotice,Loading,money} from './components.jsx';
import {useRemote} from './pages.jsx';
import {FinanceConsole} from './FinanceConsole.jsx';
import {BookingDetail} from './Bookings.jsx';
import {FulfillmentQueue} from './BookingFulfillment.jsx';

export const financeSections=[
  ['finance-overview','Tổng quan tài chính','dashboard'],
  ['finance-receipts','Giao dịch tiền vào','receipts'],
  ['finance-settlements','Quyết toán','outbound','settlements'],
  ['finance-refunds','Hoàn tiền','outbound','orders',{kind:'REFUND'}],
  ['finance-payouts','Giải ngân','outbound','orders',{kind:'PAYOUT'}],
  ['finance-reconcile','Đối soát','outbound','exceptions'],
  ['finance-disputes','Tranh chấp và xác minh','disputes'],
  ['finance-debt','Công nợ','outbound','debt'],
  ['finance-reports','Báo cáo và chứng từ','dashboard'],
  ['finance-costs','Chi phí vận hành nền tảng','expenses'],
  ['finance-cooperation','Hợp tác và gia hạn','cooperation'],
  ['finance-policies','Chính sách tài chính','policies'],
  ['finance-vouchers','Voucher','vouchers'],
];

export const financeGroupTitles={
  'finance-overview':'Tổng quan',
  'finance-receipts':'Xử lý giao dịch',
  'finance-reconcile':'Kiểm soát',
  'finance-reports':'Quản lý',
};

export function FinancePage({api,section,filters,onNavigate}){
  const [selected,setSelected]=useState(filters?.bookingId??null);
  const configuration=useRemote(api,'/admin/finance/receipts');
  const [,,tab,queue,defaults]=section;
  function goToQueue(target,query){
    if(target==='cooperation')return onNavigate('finance-cooperation',query);
    const destination=target==='receipts'?'finance-receipts':target==='debt'?'finance-debt':target==='settlements'?'finance-settlements':
      query?.kind==='REFUND'?'finance-refunds':query?.kind==='PAYOUT'?'finance-payouts':'finance-reconcile';
    onNavigate(destination,{...query,...(destination==='finance-reconcile'&&query?.overdue?{allStatuses:true}:{})});
  }
  return <section>
    <header className="page-heading"><div><p className="eyebrow">Tài chính</p><h1>{section[1]}</h1></div></header>
    <ErrorNotice error={configuration.error?.code==='NOT_FOUND'?null:configuration.error} onRetry={configuration.reload}/>
    {configuration.loading?<Loading/>:configuration.data?tab==='disputes'?
      <FulfillmentQueue embedded api={api} onBooking={setSelected}/>:
      tab==='outbound'&&!configuration.data.outboundEnabled?
        <Empty>{configuration.data.source==='PLATFORM_VERIFIED'?'Quyết toán và lệnh chi Production chưa được tích hợp.':'Tiền ra chỉ có trong hệ thống Mock được cấu hình.'}</Empty>:
      tab==='cooperation'&&!configuration.data.cooperationEnabled?<Empty>Chưa bật quản lý phí định kỳ.</Empty>:
      <FinanceConsole embedded api={api} source={configuration.data.source} initialTab={tab}
        initialQueue={{section:filters?.allStatuses?'orders':queue,filters:{...defaults,...Object.fromEntries(Object.entries(filters??{}).filter(([key])=>key!=='allStatuses'&&key!=='bookingId'))}}}
        cooperationEnabled={configuration.data.cooperationEnabled} outboundEnabled={configuration.data.outboundEnabled}
        onBooking={setSelected} onFulfillment={()=>onNavigate('finance-disputes')} onNavigate={goToQueue}/>:
      <Empty>Chưa bật phân hệ tài chính trên máy chủ này.</Empty>}
    {selected&&<BookingDetail api={api} id={selected} onClose={()=>setSelected(null)}/>}
  </section>;
}

export function OperationsDashboard({api,counts,payoutWaiting,reviewKinds,onNavigate}){
  const bookings=useRemote(api,'/admin/bookings',{page:1,pageSize:1});
  const disputes=useRemote(api,'/admin/finance/fulfillment-queue');
  const payouts=useRemote(api,'/admin/finance/payout-overview');
  const groups=payouts.data?.groups??[];
  const eligible=groups.filter(group=>group.eligible.length);
  return <section>
    <header className="page-heading"><div><p className="eyebrow">Vận hành Nếp.</p><h1>Tổng quan quản trị</h1></div></header>
    <div className="finance-figures operations-cards">
      {Object.entries(reviewKinds).map(([key,value])=><div key={key}><button className="text-button" onClick={()=>onNavigate(key)}>{value.title}</button>
        <strong>{String(counts[key]??'—')} chờ duyệt</strong></div>)}
      <div><button className="text-button" onClick={()=>onNavigate('bookings')}>Đơn đặt</button>
        <strong>{bookings.data?.total??'—'} đơn</strong></div>
      <div><button className="text-button" onClick={()=>onNavigate('finance-disputes')}>Việc cần xác minh</button>
        <strong>{disputes.data?.items?.length??'—'} mục đang hiển thị</strong></div>
      <div><button className="text-button" onClick={()=>onNavigate('finance-overview')}>Mở tổng quan tài chính</button></div>
      {payoutWaiting!==null&&<div><button className="text-button" onClick={()=>onNavigate('finance-cooperation')}>Xác minh tài khoản nhận tiền</button>
        <strong>{payoutWaiting} hồ sơ</strong></div>}
      {payouts.data&&<div><button className="text-button" onClick={()=>onNavigate('finance-payouts')}>Xem kỳ chuyển tiền</button>
        <small>{payouts.data.schedule.nextAt?'Kỳ tới · '+date(payouts.data.schedule.nextAt):'Chưa bật lịch tuần'}</small>
        <strong>{eligible.length} hộ · {eligible.reduce((n,group)=>n+group.eligible.length,0)} đơn</strong>
        <span>Đủ điều kiện hiện tại · {money(eligible.flatMap(group=>group.eligible).reduce((sum,row)=>sum+BigInt(row.amountVnd),0n))}</span>
        <small>{groups.filter(group=>group.blocked.some(row=>row.reason==='UNVERIFIED_ACCOUNT')).length} hộ cần xác minh tài khoản</small>
        <small>{groups.reduce((n,group)=>n+group.blocked.length,0)} đơn cần xử lý trước khi chuyển</small>
      </div>}
    </div>
    <ErrorNotice error={bookings.error} onRetry={bookings.reload}/>
  </section>;
}
