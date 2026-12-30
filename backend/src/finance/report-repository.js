const day=column=>`DATE_FORMAT(DATE_ADD(${column},INTERVAL 7 HOUR),'%Y-%m-%d')`;

function bookingFilters({householdId,locality,itemType,status},productOrders){
  const conditions=[],values=[];
  if(householdId){conditions.push('b.household_id=?');values.push(householdId);}
  if(locality){conditions.push(`EXISTS (SELECT 1 FROM households h JOIN content_revisions r ON r.id=h.published_revision_id
    WHERE h.id=b.household_id AND JSON_UNQUOTE(JSON_EXTRACT(r.details,'$.locality'))=?)`);values.push(locality);}
  if(itemType==='PRODUCT')conditions.push(productOrders?"b.order_kind='PRODUCT'":"1=0");
  else if(itemType){conditions.push('EXISTS (SELECT 1 FROM booking_items i WHERE i.reservation_set_id=b.current_reservation_set_id AND i.kind=?)');values.push(itemType);}
  if(status){conditions.push('b.status=?');values.push(status);}
  return {where:conditions.length?`AND ${conditions.join(' AND ')}`:'',values,scoped:conditions.length>0};
}

export function createFinanceReportQueries(execute,rows,insert,{productOrders=true}={}){
  const one=async(sql,args)=>(await rows(sql,args))[0]??null;
  return {
    async financeReportFacts(filter,{from,until,at}){
      const {where,values,scoped}=bookingFilters(filter,productOrders),{source,householdId,locality,itemType,status}=filter;
      const match=`k.source=? ${where}`,bookings=`FROM finance_books k LEFT JOIN bookings b ON b.id=k.booking_id`;
      const bookingWindow=`b.created_at>=? AND b.created_at<? AND (
        JSON_UNQUOTE(JSON_EXTRACT(b.terms_snapshot,'$.contract.providerPaymentPolicy.source'))=?
        OR (?='DEMO' AND JSON_CONTAINS_PATH(b.terms_snapshot,'one','$.contract.demoPaymentPolicy')))`;
      const bookingRows=await rows(`SELECT ${day('b.created_at')} day,COUNT(*) booking_count,SUM(b.total_vnd) booking_vnd,
        SUM(b.status='CANCELLED') cancelled_count,SUM(EXISTS (SELECT 1 FROM booking_disputes d WHERE d.booking_id=b.id)) disputed_count
        FROM bookings b WHERE ${bookingWindow} ${where} GROUP BY day ORDER BY day`,[from,until,source,source,...values]);
      const bookingKinds=await rows(`SELECT i.kind,SUM(i.total_vnd) amount_vnd FROM bookings b
        JOIN (
          SELECT kind,total_vnd,reservation_set_id FROM booking_items
          ${productOrders?"UNION ALL SELECT 'PRODUCT',total_vnd,reservation_set_id FROM booking_product_items":''}
        ) i ON i.reservation_set_id=b.current_reservation_set_id
        WHERE ${bookingWindow} ${where} GROUP BY i.kind`,[from,until,source,source,...values]);
      const ledger=await rows(`SELECT ${day('j.created_at')} day,j.from_account,j.to_account,
        SUM(j.amount_vnd) amount_vnd FROM finance_journal j JOIN finance_books k ON k.id=j.book_id
        JOIN bookings b ON b.id=k.booking_id WHERE ${match} AND j.created_at>=? AND j.created_at<?
        GROUP BY day,j.from_account,j.to_account ORDER BY day`,[source,...values,from,until]);
      const balances=await rows(`SELECT j.from_account,j.to_account,SUM(j.amount_vnd) amount_vnd,
        CASE WHEN b.id IS NOT NULL AND b.status IN ('COMPLETED','CANCELLED','NO_SHOW','EXPIRED','REJECTED','INTERRUPTED') THEN 'CLOSED'
          WHEN b.id IS NOT NULL THEN 'OPEN' WHEN k.subject_ref='PLATFORM' THEN 'PLATFORM' ELSE 'OTHER' END scope_kind
        ${bookings} JOIN finance_journal j ON j.book_id=k.id
        WHERE ${match} AND j.created_at<=? GROUP BY scope_kind,j.from_account,j.to_account`,[source,...values,at]);
      const service=await rows(`SELECT ${day('d.created_at')} day,SUM(d.service_delta) service_vnd FROM (
        SELECT s.created_at,s.service_vnd-COALESCE(LAG(s.service_vnd) OVER (PARTITION BY s.booking_id ORDER BY s.version),0) service_delta
        FROM finance_settlements s JOIN finance_books k ON k.id=s.book_id JOIN bookings b ON b.id=s.booking_id
        WHERE ${match} AND s.created_at<?) d WHERE d.created_at>=? GROUP BY day ORDER BY day`,[source,...values,until,from]);
      const charges=await rows(`SELECT ${day('m.recognized_at')} day,SUM(m.amount_vnd) recognized_vnd
        FROM cooperation_fee_months m JOIN payment_claims c ON c.id=m.claim_id
        WHERE c.source=? AND m.recognized_at>=? AND m.recognized_at<? ${householdId?'AND c.household_id=?':''}
        GROUP BY day`,[source,from,until,...(householdId?[householdId]:[])]);
      const paidFees=await rows(`SELECT ${day('r.provider_at')} day,SUM(r.applied_vnd) paid_vnd
        FROM payment_receipts r JOIN payment_intents i ON i.id=r.intent_id JOIN payment_claims c ON c.id=i.claim_id
        WHERE c.source=? AND c.purpose='HOUSEHOLD_FEE' AND r.provider_at>=? AND r.provider_at<?
        ${householdId?'AND c.household_id=?':''} GROUP BY day`,[source,from,until,...(householdId?[householdId]:[])]);
      const expenseFacts=scoped?[]:await rows(`SELECT ${day('d.occurs')} day,d.category,d.kind,SUM(d.amount_vnd) amount_vnd FROM (
        SELECT e.incurred_at occurs,e.category,'RECOGNIZED' kind,e.amount_vnd FROM finance_platform_expenses e WHERE e.source=?
        UNION ALL SELECT v.occurred_at,e.category,v.kind,e.amount_vnd FROM finance_platform_expenses e
        JOIN finance_platform_expense_events v ON v.expense_id=e.id WHERE e.source=?
        UNION ALL SELECT d.basis_at,'SUPPORT','RECOGNIZED',d.refund_vnd FROM booking_obligation_decisions d
        JOIN finance_books k ON k.id=d.book_id WHERE k.source=? AND d.cause='PLATFORM_REFUND'
        UNION ALL SELECT j.created_at,'PROMOTION','RECOGNIZED',j.amount_vnd FROM finance_journal j
        JOIN finance_books k ON k.id=j.book_id WHERE k.source=? AND j.to_account='VOUCHER_CREDIT'
        ) d WHERE d.occurs>=? AND d.occurs<? GROUP BY day,d.category,d.kind`,[source,source,source,source,from,until]);
      const orderTasks=await rows(`SELECT o.kind,o.status,COUNT(*) total,SUM(o.due_at<?) overdue
        FROM finance_outbound_orders o WHERE o.source=? AND o.status NOT IN ('COMPLETED','FAILED','CANCELLED')
        ${scoped?`AND EXISTS (SELECT 1 FROM finance_outbound_lines l JOIN bookings b ON b.id=l.booking_id WHERE l.order_id=o.id ${where})`:''}
        GROUP BY o.kind,o.status`,[at,source,...values]);
      const bankIn=await rows(`SELECT ${day('r.provider_at')} day,SUM(r.received_vnd) received,
        SUM(IF(r.disposition='UNMATCHED',r.received_vnd,0)) unmatched FROM payment_receipts r
        LEFT JOIN finance_books k ON k.id=r.book_id LEFT JOIN bookings b ON b.id=k.booking_id
        WHERE r.source=? AND r.provider_at>=? AND r.provider_at<? ${where} GROUP BY day`,[source,from,until,...values]);
      // Each verified transfer appears once, regardless of the number of bookings
      // on the order or the number of internal reclassifications in the ledger.
      const cashWindow=scoped?null:await one(`SELECT
        COALESCE(SUM(IF(posted_at<?,delta,0)),0) opening,
        COALESCE(SUM(IF(posted_at>=? AND delta<0,-delta,0)),0) outbound,
        COALESCE(SUM(delta),0) closing
        FROM (
          SELECT r.provider_at posted_at,CAST(r.received_vnd AS DECIMAL(30,0)) delta
          FROM payment_receipts r WHERE r.source=? AND r.provider_at<?
          UNION ALL
          SELECT MIN(e.created_at) posted_at,-CAST(o.amount_vnd AS DECIMAL(30,0)) delta
          FROM finance_outbound_orders o JOIN finance_outbound_events e ON e.order_id=o.id
          WHERE o.source=? AND o.status='COMPLETED' AND e.event_type='COMPLETED' AND e.created_at<?
          GROUP BY o.id,o.amount_vnd
        ) flows`,[from,from,source,until,source,until]);
      const exceptions=await one(`SELECT COUNT(*) total,
        SUM(EXISTS (SELECT 1 FROM booking_disputes d JOIN complaints c ON c.id=d.complaint_id
          WHERE d.booking_id=b.id AND c.status IN ('OPEN','IN_REVIEW'))) disputes,
        SUM(f.review_opened_at IS NOT NULL AND b.status='CONFIRMED') reviews
        FROM bookings b JOIN booking_fulfillment f ON f.booking_id=b.id
        WHERE JSON_UNQUOTE(JSON_EXTRACT(b.terms_snapshot,'$.contract.providerPaymentPolicy.source'))=? ${where}`,[source,...values]);
      return {bookingRows,bookingKinds,ledger,balances,service,bankIn,cashWindow,
        charges:locality||itemType||status?[]:charges,paidFees:locality||itemType||status?[]:paidFees,expenseFacts,orderTasks,exceptions,scoped};
    },
    financeExpenseByKey:(source,key)=>one('SELECT * FROM finance_platform_expenses WHERE source=? AND request_key=? FOR UPDATE',[source,key]),
    financeExpense:(source,id)=>one('SELECT * FROM finance_platform_expenses WHERE source=? AND id=? FOR UPDATE',[source,id]),
    financeExpenseEvents:id=>rows('SELECT * FROM finance_platform_expense_events WHERE expense_id=? ORDER BY id FOR UPDATE',[id]),
    addFinanceExpense:data=>insert('finance_platform_expenses',data),
    addFinanceExpenseEvent:data=>insert('finance_platform_expense_events',data),
    financeExpenses:({source,before,from,until})=>rows(`SELECT e.*,
      (SELECT MAX(v.occurred_at) FROM finance_platform_expense_events v WHERE v.expense_id=e.id AND v.kind='PAID') paid_at,
      (SELECT MAX(v.occurred_at) FROM finance_platform_expense_events v WHERE v.expense_id=e.id AND v.kind='VOID') voided_at
      FROM finance_platform_expenses e WHERE e.source=? AND e.id<? AND e.incurred_at>=? AND e.incurred_at<?
      ORDER BY e.id DESC LIMIT 51`,[source,before,from,until]),
    financeFulfillmentPolicyHistory:()=>rows('SELECT * FROM fulfillment_policies ORDER BY effective_at DESC,id DESC LIMIT 50',[]),
  };
}
