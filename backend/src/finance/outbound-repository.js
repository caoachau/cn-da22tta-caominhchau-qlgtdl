export function createOutboundQueries(execute,rows,insert,{productOrders=true}={}){
  const one=async(sql,values)=>(await rows(sql,values))[0]??null;
  const completedAt=`(SELECT e.created_at FROM finance_outbound_events e WHERE e.order_id=o.id AND e.event_type='COMPLETED'
    ORDER BY e.id DESC LIMIT 1) completed_at`;
  return {
    payoutReviewSchedule:source=>one(`SELECT after_data,created_at FROM activity_events
      WHERE entity_type='PAYOUT_SCHEDULE' AND after_data->>'$.source'=? ORDER BY id DESC LIMIT 1`,[source]),
    payoutReviewNotified:eventKey=>one('SELECT id FROM notifications WHERE event_key=? LIMIT 1',[eventKey]),
    settlements:id=>rows('SELECT * FROM finance_settlements WHERE booking_id=? ORDER BY version FOR UPDATE',[id]),
    addSettlement:data=>insert('finance_settlements',data),
    refundRecipient:id=>one('SELECT * FROM finance_refund_recipients WHERE booking_id=? FOR UPDATE',[id]),
    saveRefundRecipient:data=>execute(`INSERT INTO finance_refund_recipients
      (booking_id,version,account_sealed,account_hash,last4,user_id) VALUES (?,?,?,?,?,?) AS incoming
      ON DUPLICATE KEY UPDATE version=incoming.version,account_sealed=incoming.account_sealed,account_hash=incoming.account_hash,
      last4=incoming.last4,user_id=incoming.user_id,verified_by=NULL,verified_at=NULL,verification_note=NULL`,data),
    verifyRefundRecipient:(id,actor,at,note)=>execute(`UPDATE finance_refund_recipients
      SET verified_by=?,verified_at=?,verification_note=? WHERE booking_id=?`,[actor,at,note,id]),
    outboundOrder:(id,lock=true)=>one(`SELECT * FROM finance_outbound_orders WHERE id=?${lock?' FOR UPDATE':''}`,[id]),
    outboundByKey:(household,key)=>one(`SELECT * FROM finance_outbound_orders WHERE household_id=? AND request_key=? FOR UPDATE`,[household,key]),
    outboundLines:id=>rows(`SELECT l.*,r.reservation_code,r.released_at,r.spent_at FROM finance_outbound_lines l
      JOIN finance_reservations r ON r.id=l.reservation_id WHERE l.order_id=? ORDER BY l.booking_id`,[id]),
    outboundEvents:id=>rows('SELECT * FROM finance_outbound_events WHERE order_id=? ORDER BY id',[id]),
    addOutboundOrder:data=>insert('finance_outbound_orders',data),
    addOutboundLine:data=>insert('finance_outbound_lines',data),
    addOutboundEvent:data=>insert('finance_outbound_events',data),
    claimOutbound:(id,actor,at)=>execute("UPDATE finance_outbound_orders SET status='EXECUTING',claimed_by=?,claimed_at=? WHERE id=?",[actor,at,id]),
    setOutboundStatus:(id,status)=>execute('UPDATE finance_outbound_orders SET status=? WHERE id=?',[status,id]),
    mockOutbound:id=>one('SELECT * FROM finance_mock_outbound_transfers WHERE order_id=? FOR UPDATE',[id]),
    expiredOutboundClaims:(at,source)=>rows(`SELECT id FROM finance_outbound_orders WHERE source=? AND status='EXECUTING' AND claimed_at<=?
      ORDER BY id LIMIT 50 FOR UPDATE`,[source,at]),
    mockOutboundByReference:reference=>one('SELECT order_id FROM finance_mock_outbound_transfers WHERE reference_code=? FOR UPDATE',[reference]),
    verifiedOutbound:id=>one('SELECT * FROM finance_verified_outbound_transfers WHERE order_id=? FOR UPDATE',[id]),
    verifiedOutboundTransaction:(account,id)=>one('SELECT * FROM finance_verified_outbound_transfers WHERE account_id=? AND provider_tx_id=? FOR UPDATE',[account,id]),
    addVerifiedOutbound:data=>insert('finance_verified_outbound_transfers',data),
    addMockOutbound:data=>insert('finance_mock_outbound_transfers',data),
    spendFinanceReservation:id=>execute('UPDATE finance_reservations SET spent_at=UTC_TIMESTAMP(6) WHERE id=?',[id]),
    outboundForBooking:id=>rows(`SELECT o.*,l.amount_vnd line_vnd,${completedAt},m.created_at transferred_at FROM finance_outbound_lines l
      JOIN finance_outbound_orders o ON o.id=l.order_id
      LEFT JOIN finance_mock_outbound_transfers m ON m.order_id=o.id AND o.status='COMPLETED'
      WHERE l.booking_id=? ORDER BY o.id DESC`,[id]),
    outboundQueue:({before,status,kind,householdId,code,exceptions,overdue,q,from,to,source='DEMO'})=>rows(`SELECT o.*,r.title household_name,${completedAt},
      (SELECT e.reason FROM finance_outbound_events e WHERE e.order_id=o.id AND e.reason IS NOT NULL
        ORDER BY e.id DESC LIMIT 1) basis FROM finance_outbound_orders o
      JOIN households h ON h.id=o.household_id LEFT JOIN content_revisions r ON r.id=h.published_revision_id
      WHERE o.source=? AND o.id<? ${status?'AND o.status=?':''} ${kind?'AND o.kind=?':''} ${householdId?'AND o.household_id=?':''} ${code?'AND o.code=?':''}
      ${q?`AND (INSTR(r.title,?)>0 OR INSTR(o.code,?)>0 OR EXISTS (SELECT 1 FROM finance_outbound_lines l
        WHERE l.order_id=o.id AND l.booking_id=?))`:''}
      ${from?'AND o.created_at>=?':''} ${to?'AND o.created_at<DATE_ADD(?,INTERVAL 1 DAY)':''}
      ${exceptions?"AND o.status IN ('UNKNOWN','MISMATCH','BLOCKED')":''}
      ${overdue?"AND o.due_at<UTC_TIMESTAMP(6) AND o.status NOT IN ('COMPLETED','CANCELLED','FAILED')":''}
      ORDER BY o.id DESC LIMIT 51`,[source,before,...[status,kind,householdId,code].filter(Boolean),
        ...(q?[q,q,/^(?:DC-)?0*([1-9]\d{0,19})$/i.exec(q)?.[1]??'0']:[]),
        ...[from,to].filter(Boolean).map(day=>new Date(day+'T00:00:00+07:00'))]),
    settlementQueue:(before,source='DEMO')=>rows(`SELECT b.id,b.household_id,b.status,b.total_vnd,
      (b.status='COMPLETED' AND f.booking_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM booking_items i WHERE i.reservation_set_id=b.current_reservation_set_id
      ) AND NOT EXISTS (
        SELECT 1 FROM booking_items i WHERE i.reservation_set_id=b.current_reservation_set_id
          AND i.outcome IN ('UNRESOLVED','PARTIALLY_SERVED')
      )) can_batch FROM bookings b
      LEFT JOIN booking_fulfillment f ON f.booking_id=b.id JOIN finance_books k ON k.booking_id=b.id AND k.source=?
      WHERE (f.booking_id IS NOT NULL ${productOrders?"OR b.order_kind='PRODUCT'":''}) AND b.id<? AND b.status IN ('COMPLETED','CANCELLED','NO_SHOW','EXPIRED','REJECTED')
        AND NOT EXISTS (SELECT 1 FROM finance_settlements s WHERE s.booking_id=b.id)
        AND NOT EXISTS (SELECT 1 FROM booking_disputes d JOIN complaints c ON c.id=d.complaint_id
          WHERE d.booking_id=b.id AND c.status IN ('OPEN','IN_REVIEW'))
      ORDER BY b.id DESC LIMIT 51`,[source,before]),
    outboundBalances:({before,householdId,account,source='DEMO'})=>rows(`SELECT b.id,b.household_id,b.status,
      ${account==='REFUND_DUE'?'MAX(rec.booking_id) recipient_id, MAX(rec.verified_at) recipient_verified,':''}
      MAX(s.reason) basis,MAX(s.created_by) reviewed_by,MAX(c.expires_at) due_at,
      SUM(CASE WHEN j.to_account=? THEN j.amount_vnd WHEN j.from_account=? THEN -j.amount_vnd ELSE 0 END) amount_vnd
      FROM bookings b JOIN finance_books k ON k.booking_id=b.id AND k.source=?
      JOIN finance_journal j ON j.book_id=k.id AND (j.to_account=? OR j.from_account=?)
      ${account==='REFUND_DUE'?'LEFT JOIN finance_refund_recipients rec ON rec.booking_id=b.id':''}
      LEFT JOIN LATERAL (SELECT reason,created_by FROM finance_settlements WHERE booking_id=b.id ORDER BY version DESC LIMIT 1) s ON TRUE
      LEFT JOIN LATERAL (SELECT p.expires_at FROM finance_debt_claims d JOIN payment_claims p ON p.id=d.claim_id
        WHERE d.booking_id=b.id ORDER BY p.id DESC LIMIT 1) c ON ${account==='DEBT'?'TRUE':'FALSE'}
      WHERE b.id<? ${householdId?'AND b.household_id=?':''}
      ${account==='HOUSEHOLD_DUE'?`AND EXISTS (SELECT 1 FROM finance_settlements s WHERE s.booking_id=b.id)
        AND NOT EXISTS (SELECT 1 FROM booking_disputes d JOIN complaints c ON c.id=d.complaint_id
          WHERE d.booking_id=b.id AND c.status IN ('OPEN','IN_REVIEW'))`:''}
      GROUP BY b.id,b.household_id,b.status HAVING amount_vnd>0 ORDER BY b.id DESC LIMIT 51`,
      [account,account,source,account,account,before,...(householdId?[householdId]:[])]),
    outboundHouseholdMoney:(id,source='DEMO')=>rows(`SELECT b.status,j.from_account,j.to_account,SUM(j.amount_vnd) amount_vnd
      FROM bookings b JOIN finance_books k ON k.booking_id=b.id AND k.source=?
      JOIN booking_fulfillment f ON f.booking_id=b.id JOIN finance_journal j ON j.book_id=k.id
      WHERE b.household_id=? GROUP BY b.status,j.from_account,j.to_account`,[source,id]),
    outboundHouseholdOrders:(id,{before,from,to,status,limit,source='DEMO'})=>rows(`SELECT o.*,${completedAt}
      FROM finance_outbound_orders o WHERE source=? AND household_id=? AND kind='PAYOUT' AND o.id<?
      ${from?'AND o.created_at>=? AND o.created_at<?':''} ${status?'AND o.status=?':''}
      ORDER BY o.id DESC LIMIT ?`,[source,id,before,...(from?[from,to]:[]),...(status?[status]:[]),limit]),
    outboundHouseholdLines:id=>rows(`SELECT l.booking_id,l.amount_vnd,s.service_vnd,s.fee_vnd,s.compensation_vnd,
      s.service_vnd-s.fee_vnd+s.compensation_vnd-(base.service_vnd-base.fee_vnd+base.compensation_vnd) adjustment_vnd,
      (SELECT SUM(j.amount_vnd) FROM finance_journal j WHERE j.book_id=l.book_id
        AND j.from_account='HOUSEHOLD_DUE' AND j.to_account='TREASURY_OUT'
        AND j.source_reference LIKE 'DEBTOFFSET:%' AND j.created_at<=o.created_at
        AND (previous_payout.created_at IS NULL OR j.created_at>previous_payout.created_at)) offset_vnd
      FROM finance_outbound_lines l JOIN finance_outbound_orders o ON o.id=l.order_id
      LEFT JOIN finance_settlements s ON s.id=l.settlement_id
      LEFT JOIN finance_settlements base ON base.booking_id=l.booking_id AND base.version=1
      LEFT JOIN LATERAL (
        SELECT prior.created_at FROM finance_outbound_lines previous_line JOIN finance_outbound_orders prior ON prior.id=previous_line.order_id
        WHERE previous_line.booking_id=l.booking_id AND prior.kind='PAYOUT' AND prior.status='COMPLETED' AND prior.id<o.id
        ORDER BY prior.id DESC LIMIT 1
      ) previous_payout ON TRUE
      WHERE l.order_id=? ORDER BY l.booking_id`,[id]),
    automaticPayoutCandidates:(source='DEMO')=>rows(`SELECT b.id,b.household_id FROM finance_books k JOIN bookings b ON b.id=k.booking_id
      JOIN cooperation_profiles p ON p.household_id=b.household_id AND p.payout_verified_at IS NOT NULL
      JOIN finance_journal j ON j.book_id=k.id AND ('HOUSEHOLD_DUE' IN (j.from_account,j.to_account))
      WHERE k.source=? AND EXISTS (SELECT 1 FROM finance_settlements s WHERE s.booking_id=b.id)
        AND NOT EXISTS (SELECT 1 FROM booking_disputes d JOIN complaints c ON c.id=d.complaint_id
          WHERE d.booking_id=b.id AND c.status IN ('OPEN','IN_REVIEW'))
      GROUP BY b.id,b.household_id HAVING SUM(IF(j.to_account='HOUSEHOLD_DUE',j.amount_vnd,-j.amount_vnd))>0
      ORDER BY b.household_id,b.id LIMIT 100`,[source]),
    payoutWorklist:(source,cutoff=null)=>rows(`SELECT b.id,b.booking_code,b.household_id,r.title household_name,
      p.payout_bank,p.payout_last4,p.payout_version,p.payout_verified_at,payable.amount_vnd,s.id settlement_id,
      s.service_vnd,s.fee_vnd,s.compensation_vnd,payable.offset_vnd,
      EXISTS (SELECT 1 FROM booking_disputes d JOIN complaints c ON c.id=d.complaint_id
        WHERE d.booking_id=b.id AND c.status IN ('OPEN','IN_REVIEW')) disputed
      FROM (SELECT j.book_id,SUM(IF(j.to_account='HOUSEHOLD_DUE',j.amount_vnd,-j.amount_vnd)) amount_vnd,
        SUM(IF(j.from_account='HOUSEHOLD_DUE' AND j.to_account='TREASURY_OUT'
          AND j.source_reference LIKE 'DEBTOFFSET:%',j.amount_vnd,0)) offset_vnd
        FROM finance_journal j JOIN finance_books bk ON bk.id=j.book_id AND bk.source=?
        WHERE 'HOUSEHOLD_DUE' IN (j.from_account,j.to_account) GROUP BY j.book_id HAVING amount_vnd>0) payable
      JOIN finance_books k ON k.id=payable.book_id JOIN bookings b ON b.id=k.booking_id
      JOIN LATERAL (SELECT id,service_vnd,fee_vnd,compensation_vnd,created_at FROM finance_settlements s
        WHERE s.booking_id=b.id ORDER BY s.version DESC LIMIT 1) s ON TRUE
      JOIN households h ON h.id=b.household_id LEFT JOIN content_revisions r ON r.id=h.published_revision_id
      LEFT JOIN cooperation_profiles p ON p.household_id=b.household_id
      ${cutoff?'WHERE s.created_at<=?':''} ORDER BY b.household_id,b.id`,[source,...(cutoff?[cutoff]:[])]),
    outboundActiveForDispute:id=>rows(`SELECT o.* FROM finance_outbound_lines l
      JOIN finance_outbound_orders o ON o.id=l.order_id WHERE l.booking_id=?
        AND o.status IN ('READY','EXECUTING','RECONCILING','BLOCKED','UNKNOWN','MISMATCH') ORDER BY o.id FOR UPDATE`,[id]),
    debtClaims:bookingId=>rows(`SELECT c.* FROM finance_debt_claims d JOIN payment_claims c ON c.id=d.claim_id
      WHERE d.booking_id=? ORDER BY c.id DESC FOR UPDATE`,[bookingId]),
    debtClaimForIntent:intentId=>one(`SELECT d.booking_id FROM finance_debt_claims d JOIN payment_intents i
      ON i.claim_id=d.claim_id AND i.source='DEMO' WHERE i.id=?`,[intentId]),
    addDebtClaim:data=>insert('finance_debt_claims',data),
    debtMovements:bookId=>rows('SELECT * FROM finance_debt_movements WHERE book_id=? ORDER BY id FOR UPDATE',[bookId]),
    addDebtMovement:data=>insert('finance_debt_movements',data),
    debtConsent:(bookingId,earningId)=>one('SELECT * FROM finance_debt_offset_consents WHERE booking_id=? AND earning_booking_id=? FOR UPDATE',[bookingId,earningId]),
    debtConsents:bookingId=>rows('SELECT * FROM finance_debt_offset_consents WHERE booking_id=? ORDER BY id DESC FOR UPDATE',[bookingId]),
    debtConsentEvent:id=>one(`SELECT a.* FROM (
        SELECT id,JSON_UNQUOTE(JSON_EXTRACT(after_data,'$.action')) action,reason,after_data,created_at
        FROM activity_events WHERE entity_type='DEBT_OFFSET_CONSENT' AND entity_id=?
      ) a WHERE a.action IN ('MOCK_OFFSET_REVOKED','MOCK_OFFSET_DECLINED','MOCK_OFFSET_REAPPROVED','MOCK_OFFSET_REPORTED')
      ORDER BY a.id DESC LIMIT 1`,[id]),
    addDebtConsent:data=>insert('finance_debt_offset_consents',data),
    useDebtConsent:(id,at)=>execute('UPDATE finance_debt_offset_consents SET used_at=? WHERE id=?',[at,id]),
  };
}
