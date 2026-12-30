export function createFulfillmentQueries(execute,rows,insert){
  const first=async(sql,args)=>(await rows(sql,args))[0]??null;
  return {
    fulfillmentPolicy:at=>first('SELECT * FROM fulfillment_policies WHERE effective_at<=? ORDER BY effective_at DESC LIMIT 1 FOR SHARE',[at]),
    addFulfillmentPolicy:data=>insert('fulfillment_policies',data),
    fulfillment:(id,lock=true)=>first('SELECT * FROM booking_fulfillment WHERE booking_id=?'+(lock?' FOR UPDATE':''),[id]),
    fulfillmentPreviews:ids=>rows(`SELECT f.*,
      EXISTS (SELECT 1 FROM booking_disputes d JOIN complaints c ON c.id=d.complaint_id
        WHERE d.booking_id=f.booking_id AND c.status IN ('OPEN','IN_REVIEW')) disputed,
      EXISTS (SELECT 1 FROM booking_items i WHERE i.reservation_set_id=f.reservation_set_id AND i.outcome='UNRESOLVED') unresolved
      FROM booking_fulfillment f WHERE f.booking_id IN (${ids.map(()=>'?').join(',')})`,ids),
    bookingFinancialFacts:ids=>rows(`SELECT b.id booking_id,
      EXISTS (SELECT 1 FROM finance_settlements s WHERE s.booking_id=b.id) settled,
      EXISTS (SELECT 1 FROM booking_disputes d JOIN complaints c ON c.id=d.complaint_id
        WHERE d.booking_id=b.id AND c.status IN ('OPEN','IN_REVIEW')) disputed,
      EXISTS (SELECT 1 FROM finance_refund_recipients r WHERE r.booking_id=b.id AND r.verified_at IS NOT NULL) recipient_verified,
      (SELECT SUM(d.refund_vnd) FROM booking_obligation_decisions d WHERE d.booking_id=b.id) refund_due,
      j.refund_paid,j.refund_reserved,j.payout_sent,j.payout_reserved,j.payout_due
      FROM bookings b LEFT JOIN LATERAL (
        SELECT SUM(IF(j.to_account='REFUND_SENT',j.amount_vnd,IF(j.from_account='REFUND_SENT',-j.amount_vnd,0))) refund_paid,
          SUM(IF(j.to_account='REFUND_RESERVED',j.amount_vnd,IF(j.from_account='REFUND_RESERVED',-j.amount_vnd,0))) refund_reserved,
          SUM(IF(j.to_account='PAYOUT_SENT',j.amount_vnd,IF(j.from_account='PAYOUT_SENT',-j.amount_vnd,0))) payout_sent,
          SUM(IF(j.to_account='PAYOUT_RESERVED',j.amount_vnd,IF(j.from_account='PAYOUT_RESERVED',-j.amount_vnd,0))) payout_reserved,
          SUM(IF(j.to_account='HOUSEHOLD_DUE',j.amount_vnd,IF(j.from_account='HOUSEHOLD_DUE',-j.amount_vnd,0))) payout_due
        FROM finance_books k JOIN finance_journal j ON j.book_id=k.id
        WHERE k.booking_id=b.id AND k.source=JSON_UNQUOTE(JSON_EXTRACT(b.terms_snapshot,'$.contract.providerPaymentPolicy.source'))
      ) j ON TRUE WHERE b.id IN (${ids.map(()=>'?').join(',')})`,ids),
    async ensureFulfillment(row){
      await execute(`INSERT INTO booking_fulfillment(booking_id,reservation_set_id) VALUES (?,?)
        ON DUPLICATE KEY UPDATE booking_id=booking_id`,[row.id,row.current_reservation_set_id]);
      return this.fulfillment(row.id);
    },
    setFulfillmentCode:(id,digest,expires)=>execute(
      'UPDATE booking_fulfillment SET code_digest=?,code_expires_at=?,attempts=0 WHERE booking_id=?',[digest,expires,id]),
    changeFulfillmentSet:(id,set)=>execute(`UPDATE booking_fulfillment SET reservation_set_id=?,code_digest=NULL,code_expires_at=NULL,
      attempts=0,start_reminded_at=NULL,review_opened_at=NULL,review_reason=NULL WHERE booking_id=?`,[set,id]),
    failedFulfillmentCode:id=>execute('UPDATE booking_fulfillment SET attempts=attempts+1 WHERE booking_id=?',[id]),
    checkIn:(id,actor,at,method)=>execute(`UPDATE booking_fulfillment SET checked_in_by=?,checked_in_at=?,arrival_method=?,
      code_digest=NULL,code_expires_at=NULL,attempts=0,review_opened_at=NULL,review_reason=NULL WHERE booking_id=?`,[actor,at,method,id]),
    confirmFulfillment:(id,role,at)=>execute(`UPDATE booking_fulfillment SET
      ${role==='HOUSEHOLD'?'household_confirmed_at':'customer_confirmed_at'}=? WHERE booking_id=?`,[at,id]),
    completeFulfillment:(id,method)=>execute(`UPDATE booking_fulfillment SET completion_method=?,
      review_opened_at=NULL,review_reason=NULL WHERE booking_id=?`,[method,id]),
    openFulfillmentReview:(id,reason,at)=>execute(
      'UPDATE booking_fulfillment SET review_opened_at=?,review_reason=? WHERE booking_id=?',[at,reason,id]),
    remindFulfillment:(id,marker,at)=>marker===0
      ?execute('UPDATE booking_fulfillment SET start_reminded_at=? WHERE booking_id=?',[at,id])
      :execute('UPDATE booking_fulfillment SET reminded_hours=? WHERE booking_id=?',[marker,id]),
    reportNoShow:(id,at,due)=>execute('UPDATE booking_fulfillment SET no_show_at=?,no_show_reply_due=? WHERE booking_id=?',[at,due,id]),
    resolveNoShow:(id,at)=>execute('UPDATE booking_fulfillment SET no_show_resolved_at=? WHERE booking_id=?',[at,id]),
    setItemOutcome:(id,outcome,reason,detail,ended,by,at)=>execute(`UPDATE booking_items SET outcome=?,reason_code=?,outcome_detail=?,
      actual_ended_at=?,outcome_recorded_by=?,outcome_recorded_at=? WHERE id=?`,[outcome,reason,detail,ended,by,at,id]),
    addFulfillmentEvent:data=>insert('fulfillment_events',data),
    fulfillmentEvents:id=>rows(`SELECT id,item_id,actor_id,event_type,note,details,occurred_at FROM fulfillment_events
      WHERE booking_id=? ORDER BY id DESC LIMIT 100`,[id]),
    fulfillmentEvidence:(bookingId,eventId)=>first(`SELECT details FROM fulfillment_events
      WHERE booking_id=? AND id=? AND event_type='IMAGE_EVIDENCE'`,[bookingId,eventId]),
    fulfillmentEvidenceCount:(bookingId,actorId)=>first(`SELECT COUNT(*) count FROM fulfillment_events
      WHERE booking_id=? AND actor_id=? AND event_type='IMAGE_EVIDENCE'`,[bookingId,actorId]),
    addDispute:data=>insert('booking_disputes',data),
    newBookingComplaint:data=>insert('complaints',data),
    bookingDisputes:(id,admin=false)=>rows(`SELECT d.*, c.subject,c.description,c.status,c.reported_by,c.resolution_note,c.resolved_at,c.created_at
      ${admin?`, (SELECT display_name FROM users WHERE id=c.reported_by) reporter_name,
        (SELECT display_name FROM users WHERE id=c.handled_by) handler_name`:''}
      FROM booking_disputes d JOIN complaints c ON c.id=d.complaint_id WHERE d.booking_id=? ORDER BY d.complaint_id FOR UPDATE`,[id]),
    disputeByComplaint:id=>first('SELECT complaint_id FROM booking_disputes WHERE complaint_id=?',[id]),
    replyDispute:(id,actor,text,at)=>execute(
      'UPDATE booking_disputes SET response_text=?,response_by=?,response_at=? WHERE complaint_id=?',[text,actor,at,id]),
    decideDispute:async(id,actor,decision,note,at)=>{
      await execute('UPDATE booking_disputes SET decision=? WHERE complaint_id=?',[decision,id]);
      await execute("UPDATE complaints SET status='RESOLVED',handled_by=?,resolution_note=?,resolved_at=? WHERE id=?",[actor,note,at,id]);
    },
    obligationDecision:(id,key)=>first('SELECT * FROM booking_obligation_decisions WHERE booking_id=? AND decision_key=? FOR UPDATE',[id,key]),
    updateDisputeFunds:(id,funds)=>execute('UPDATE booking_disputes SET locked_funds=? WHERE complaint_id=?',[JSON.stringify(funds),id]),
    disputedItemValue:id=>first('SELECT total_vnd FROM booking_items WHERE id=?',[id]),
    obligationDecisions:id=>rows('SELECT * FROM booking_obligation_decisions WHERE booking_id=? ORDER BY id',[id]),
    addObligationDecision:data=>insert('booking_obligation_decisions',data),
    fulfillmentQueue:()=>rows(`SELECT DISTINCT f.booking_id,b.household_id,IF(c.id IS NULL,f.review_reason,'DISPUTED') review_reason,
      COALESCE(c.created_at,f.review_opened_at) review_opened_at,b.total_vnd
      FROM booking_fulfillment f JOIN bookings b ON b.id=f.booking_id
      LEFT JOIN booking_disputes d ON d.booking_id=b.id
      LEFT JOIN complaints c ON c.id=d.complaint_id AND c.status IN ('OPEN','IN_REVIEW')
      WHERE c.id IS NOT NULL OR (f.review_opened_at IS NOT NULL AND b.status='CONFIRMED' AND
        NOT EXISTS (SELECT 1 FROM booking_disputes d2 JOIN complaints c2 ON c2.id=d2.complaint_id
          WHERE d2.booking_id=b.id AND c2.status IN ('OPEN','IN_REVIEW')))
      ORDER BY review_opened_at,f.booking_id LIMIT 100`,[]),
    fulfillmentTargets:at=>rows(`SELECT b.id,b.household_id FROM bookings b JOIN booking_fulfillment f ON f.booking_id=b.id
      WHERE b.status='CONFIRMED' AND f.review_opened_at IS NULL
      AND (b.last_ends_at<=? OR f.no_show_reply_due<=?)
      ORDER BY COALESCE(f.no_show_reply_due,b.last_ends_at),b.id LIMIT 150`,[at,at]),
    balanceTargets:at=>rows(`SELECT b.id,b.household_id FROM bookings b JOIN booking_fulfillment f ON f.booking_id=b.id
      JOIN payment_claims c ON c.booking_id=b.id AND c.purpose='BOOKING_BALANCE'
      WHERE b.status='CONFIRMED' AND f.checked_in_at IS NULL AND f.no_show_at IS NULL AND f.review_opened_at IS NULL
        AND c.expires_at<=DATE_ADD(?,INTERVAL 2 HOUR)
        AND NOT EXISTS (SELECT 1 FROM schedule_requests r WHERE r.booking_id=b.id AND r.request_kind='BOOKING_CANCEL' AND r.status='OPEN')
        AND NOT EXISTS (SELECT 1 FROM booking_disputes d JOIN complaints p ON p.id=d.complaint_id
          WHERE d.booking_id=b.id AND p.status IN ('OPEN','IN_REVIEW'))
        AND (c.expires_at<=? OR NOT EXISTS (SELECT 1 FROM fulfillment_events e WHERE e.booking_id=b.id AND e.event_type='BALANCE_REMINDER'))
        AND (SELECT COALESCE(SUM(p.applied_vnd),0) FROM payment_receipts p JOIN payment_intents i ON i.id=p.intent_id
          WHERE i.claim_id=c.id)<c.amount_vnd
      ORDER BY c.expires_at,b.id LIMIT 100`,[at,at]),
    hasFulfillmentEvent:async(id,kind)=>Boolean(await first('SELECT id FROM fulfillment_events WHERE booking_id=? AND event_type=? LIMIT 1',[id,kind])),
    dueCancellations:at=>rows(`SELECT b.id,b.household_id FROM bookings b JOIN booking_fulfillment f ON f.booking_id=b.id
      JOIN schedule_requests r ON r.booking_id=b.id AND r.request_kind='BOOKING_CANCEL' AND r.status='OPEN'
      JOIN reservation_sets s ON s.id=b.current_reservation_set_id
      WHERE b.status='CONFIRMED' AND (TIMESTAMPDIFF(SECOND,r.created_at,?)>=3600*
        JSON_EXTRACT(b.terms_snapshot,'$.contract.fulfillmentPolicy.cancellationHours') OR s.first_starts_at<=?)
      ORDER BY r.created_at,r.id LIMIT 100`,[at,at]),
  };
}
