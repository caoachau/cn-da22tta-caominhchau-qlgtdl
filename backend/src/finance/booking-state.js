const terminal=new Set(['COMPLETED','CANCELLED','NO_SHOW','EXPIRED','REJECTED']);

export function bookingFinancialState(row, facts={}, payment='NOT_REQUIRED', {customer=false}={}){
  const refund=Number(facts.refund_due??0);
  const refundPaid=Number(facts.refund_paid??0);
  return {
    service:row.status,
    payment,
    settlement:Number(facts.settled)?'SETTLED':terminal.has(row.status)?'PENDING':'NOT_DUE',
    dispute:Number(facts.disputed)?'OPEN':'NONE',
    refund:refund<=0?'NONE':refundPaid>=refund?'PAID':Number(facts.refund_reserved)>0?'PROCESSING':
      Number(facts.recipient_verified)?'READY':'NEEDS_RECIPIENT',
    refundAmountVnd:refund,
    refundPaidVnd:refundPaid,
    ...(!customer?{payout:Number(facts.payout_reserved)>0?'PROCESSING':Number(facts.payout_due)>0?'DUE':
      Number(facts.payout_sent)>0?'PAID':'NONE'}:{}),
  };
}
