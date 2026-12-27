import { csvCell, vietnamCsvTime } from './reporting.js';

export function bookingFinanceDocument(detail,audience){
  const {booking,payment,outbound,fulfillment}=detail;
  const source=payment.mode;
  const rows=payment.transactions.map(receipt=>({kind:'PAYMENT',kindLabel:'Khoản thanh toán',reference:`RC-${receipt.id}`,
    at:receipt.receivedAt,timeLabel:'Thời điểm nhận tiền',status:receipt.appliedVnd===receipt.receivedVnd?'APPLIED':receipt.appliedVnd>0?'PARTIALLY_APPLIED':'UNALLOCATED',
    amountVnd:String(receipt.receivedVnd),appliedVnd:String(receipt.appliedVnd)}));
  let paid=outbound?.refundPaidVnd??0;
  for(const decision of fulfillment?.decisions??[]){
    if(decision.refundVnd<=0)continue;
    const covered=Math.min(paid,decision.refundVnd);
    paid-=covered;
    rows.push({kind:'REFUND_ENTITLEMENT',kindLabel:'Quyền được hoàn',reference:`QH-${decision.id}`,at:decision.recordedAt,
      basisAt:decision.basisAt,timeLabel:'Thời điểm ghi nhận nghĩa vụ',
      status:covered===decision.refundVnd?'COVERED':covered>0?'PARTIALLY_COVERED':'OPEN',amountVnd:String(decision.refundVnd)});
  }
  for(const order of outbound?.orders??[]){
    if(audience==='customer'&&order.kind!=='REFUND')continue;
    const completed=order.status==='COMPLETED';
    rows.push({kind:completed?order.kind:`${order.kind}_ORDER`,
      kindLabel:order.kind==='REFUND'?(completed?'Giao dịch đã hoàn':'Lệnh hoàn tiền'):(completed?'Giao dịch đã giải ngân':'Lệnh giải ngân'),
      reference:order.code,at:completed?(order.transferredAt??order.completedAt):order.createdAt,
      timeLabel:completed?(order.transferredAt?'Thời điểm ghi giao dịch Mock':'Thời điểm đối soát'):'Thời điểm lập lệnh',
      ...(completed?{reconciledAt:order.completedAt}:{}),status:order.status,amountVnd:String(order.amountVnd)});
  }
  if(audience!=='customer'&&outbound?.settlement){
    const settlement=outbound.settlement,common={reference:`QT-${settlement.id}`,at:settlement.at,timeLabel:'Thời điểm quyết toán',status:'EFFECTIVE'};
    rows.push({kind:'SETTLEMENT',kindLabel:'Quyết toán',...common,amountVnd:String(settlement.householdVnd)});
    rows.push({kind:'TRANSACTION_FEE',kindLabel:'Phí giao dịch',...common,amountVnd:String(settlement.feeVnd)});
  }
  return {reference:booking.referenceCode,source,asOf:detail.serverNow,subject:audience==='customer'?booking.contact.name:`Hộ #${booking.householdId}`,
    label:source==='PLATFORM_VERIFIED'?'Bảng đối chiếu thanh toán Nếp.':source==='DEMO'?'Chứng từ mô phỏng Nếp.':'Chứng từ thử nghiệm SePay Sandbox · Nếp.',rows};
}

export const statementColumns=['booking','source','statement','subject','kind','kindLabel','reference','at','timeLabel',
  'basisAt','reconciledAt','status','amountVnd','appliedVnd'];

export function bookingFinanceCsv(doc){
  return '\uFEFF'+[statementColumns,...doc.rows.map(row=>statementColumns.map(field=>({
    booking:doc.reference,source:doc.source,statement:doc.label,subject:doc.subject,...row,
    at:vietnamCsvTime(row.at),basisAt:vietnamCsvTime(row.basisAt),reconciledAt:vietnamCsvTime(row.reconciledAt),
  })[field]))].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
