import { json } from '../services/models.js';
import { itemOf } from '../bookings/models.js';

export function createPaymentQueries(execute,rows,insert){
  const first=async(sql,args)=>(await rows(sql,args))[0]??null;
  return {
    paymentClaim:(id,source)=>first('SELECT * FROM payment_claims WHERE id=? AND source=? FOR UPDATE',[id,source]),
    bookingClaims:(id,source)=>rows('SELECT * FROM payment_claims WHERE booking_id=? AND source=? ORDER BY id FOR UPDATE',[id,source]),
    providerBookingProgress:ids=>rows(`SELECT c.id,c.booking_id,c.source,c.purpose,c.amount_vnd,c.expires_at,
      COALESCE(SUM(r.applied_vnd),0) paid_vnd,MAX(a.status) adjustment_status
      FROM payment_claims c LEFT JOIN payment_intents i ON i.claim_id=c.id
      LEFT JOIN payment_receipts r ON r.intent_id=i.id
      LEFT JOIN booking_adjustments a ON a.claim_id=c.id
      WHERE c.booking_id IN (${ids.map(()=>'?').join(',')}) GROUP BY c.id`,ids),
    claimByKey:(source,key)=>first('SELECT * FROM payment_claims WHERE source=? AND business_key=? FOR UPDATE',[source,key]),
    createPaymentClaim:data=>insert('payment_claims',data),
    addAdjustment:data=>insert('booking_adjustments',data),
    adjustment:id=>first('SELECT * FROM booking_adjustments WHERE claim_id=? FOR UPDATE',[id]),
    adjustmentByProposal:proposal=>first('SELECT * FROM booking_adjustments WHERE proposal_id=? FOR UPDATE',[proposal]),
    resolveAdjustment:(id,status,at)=>execute('UPDATE booking_adjustments SET status=?,resolved_at=? WHERE claim_id=?',[status,at,id]),
    expiredAdjustments:at=>rows(`SELECT DISTINCT a.booking_id id,b.household_id
      FROM booking_adjustments a JOIN payment_claims c ON c.id=a.claim_id JOIN bookings b ON b.id=a.booking_id
      JOIN booking_proposals p ON p.id=a.proposal_id
      WHERE a.status='WAITING_PAYMENT' AND (c.expires_at<=? OR p.status<>'SENT' OR b.status<>'CONFIRMED')
      ORDER BY a.booking_id LIMIT 150`,[at]),
    openAdjustments:id=>rows("SELECT * FROM booking_adjustments WHERE booking_id=? AND status='WAITING_PAYMENT' ORDER BY claim_id FOR UPDATE",[id]),
    async expireAdjustmentSet(change,at){
      await execute(`UPDATE booking_items i JOIN reservation_sets s ON s.id=i.reservation_set_id
        SET i.released_at=? WHERE s.id=? AND s.status='HELD'`,[at,change.new_set_id]);
      await execute("UPDATE reservation_sets SET status='RELEASED',released_at=?,release_reason='Hết hiệu lực phương án bổ sung' WHERE id=? AND status='HELD'",[at,change.new_set_id]);
      await execute(`UPDATE schedule_requests r JOIN booking_proposals p ON p.request_id=r.id
        SET r.status='EXPIRED',r.closed_at=?,r.closed_reason='Phương án bổ sung hết hiệu lực'
        WHERE p.id=? AND p.status='SENT' AND r.status='PROPOSED'`,[at,change.proposal_id]);
      await execute("UPDATE booking_proposals SET status='EXPIRED' WHERE id=? AND status='SENT'",[change.proposal_id]);
      this.changeAvailability();
    },
    async applyAdjustment(row,decision,at){
      const next=await first('SELECT * FROM reservation_sets WHERE id=? FOR UPDATE',[decision.new_set_id]);
      const contract=json(next.terms_snapshot);
      const evidence={actorId:String(decision.accepted_by),proposalId:String(decision.proposal_id),claimId:String(decision.claim_id)};
      if(contract.inServiceSupplement){
        // Empty the temporary hold into the existing committed set. Old item
        // IDs, asset usage, outcomes and the check-in record remain linked.
        const supplementItems=(await this.bookingItems(next.id)).map(itemOf);
        await execute('UPDATE booking_items SET reservation_set_id=? WHERE reservation_set_id=?',[decision.old_set_id,next.id]);
        await execute("UPDATE reservation_sets SET status='RELEASED',released_at=?,release_reason='Hạng mục đã nhập vào cam kết đang phục vụ',accepted_at=?,acceptance_evidence=? WHERE id=?",
          [at,at,JSON.stringify({...evidence,supplementItems}),next.id]);
        await execute('UPDATE reservation_sets SET last_ends_at=GREATEST(last_ends_at,?),total_vnd=? WHERE id=?',
          [next.last_ends_at,next.total_vnd,decision.old_set_id]);
        await execute('UPDATE bookings SET last_ends_at=GREATEST(last_ends_at,?),total_vnd=? WHERE id=?',
          [next.last_ends_at,next.total_vnd,row.id]);
      }else{
        await execute("UPDATE reservation_sets SET status='RELEASED',released_at=?,release_reason='Áp dụng điều chỉnh đã thanh toán' WHERE id=?",[at,decision.old_set_id]);
        await execute('UPDATE booking_items SET released_at=? WHERE reservation_set_id=?',[at,decision.old_set_id]);
        await execute("UPDATE reservation_sets SET status='COMMITTED',accepted_at=?,acceptance_evidence=? WHERE id=?",
          [at,JSON.stringify(evidence),next.id]);
        await execute('UPDATE bookings SET current_reservation_set_id=?,first_starts_at=?,last_ends_at=?,total_vnd=?,terms_snapshot=? WHERE id=?',
          [next.id,next.first_starts_at,next.last_ends_at,next.total_vnd,JSON.stringify({contract}),row.id]);
        await this.changeFulfillmentSet(row.id,next.id);
      }
      const proposal=await first('SELECT request_id FROM booking_proposals WHERE id=? FOR UPDATE',[decision.proposal_id]);
      await execute("UPDATE booking_proposals SET status='ACCEPTED',accepted_at=? WHERE id=?",[at,decision.proposal_id]);
      await execute("UPDATE schedule_requests SET status='ACCEPTED',closed_at=?,closed_by=? WHERE id=?",[at,decision.accepted_by,proposal.request_id]);
      this.changeAvailability();
      await this.resolveAdjustment(decision.claim_id,'APPLIED',at);
    },
    createProviderIntent:data=>insert('payment_intents',data),
    providerIntents:id=>rows('SELECT * FROM payment_intents WHERE claim_id=? ORDER BY id FOR UPDATE',[id]),
    providerIntentTarget:(source,code)=>first(`SELECT i.*,c.booking_id,c.household_id,c.purpose FROM payment_intents i
      JOIN payment_claims c ON c.id=i.claim_id WHERE i.source=? AND i.reference_code=?`,[source,code]),
    providerIntentById:(id,source)=>first('SELECT * FROM payment_intents WHERE id=? AND source=?',[id,source]),
    claimReceipts:id=>rows(`SELECT r.* FROM payment_receipts r JOIN payment_intents i
      ON i.id=r.intent_id WHERE i.claim_id=? ORDER BY r.id FOR UPDATE`,[id]),
    async captureProviderReceipt(data){
      const fields=Object.keys(data);
      await execute(`INSERT INTO payment_receipts (${fields.join(',')}) VALUES (${fields.map(()=>'?').join(',')})
        ON DUPLICATE KEY UPDATE id=id`,Object.values(data));
      return first('SELECT * FROM payment_receipts WHERE source=? AND provider=? AND provider_tx_id=? FOR UPDATE',
        [data.source,data.provider,data.provider_tx_id]);
    },
    completeProviderReceipt:(id,bookId,applied,disposition)=>execute(
      'UPDATE payment_receipts SET book_id=?,applied_vnd=?,disposition=? WHERE id=?',[bookId,applied,disposition,id]),
    matchProviderReceipt:(id,intentId,code,eventHash,stamp)=>execute(
      "UPDATE payment_receipts SET intent_id=?,payment_code=?,event_hash=?,ingest_key=? WHERE id=? AND intent_id IS NULL AND disposition='UNMATCHED' AND applied_vnd=0",
      [intentId,code,eventHash,stamp,id]),
    matchedBookingReceipt:(id,bookingId,source)=>first(`SELECT r.* FROM payment_receipts r
      JOIN payment_intents i ON i.id=r.intent_id JOIN payment_claims c ON c.id=i.claim_id
      WHERE r.id=? AND c.booking_id=? AND r.source=? FOR UPDATE`,[id,bookingId,source]),
    sePayPollingExceptions:accountId=>rows(`SELECT reason, COUNT(*) AS total FROM sepay_poll_exceptions
      WHERE account_id=? GROUP BY reason ORDER BY reason`,[accountId]),
    async enqueueSePayWebhook(data){
      const fields=Object.keys(data);
      await execute(`INSERT INTO sepay_webhook_inbox (${fields.join(',')}) VALUES (${fields.map(()=>'?').join(',')})
        ON DUPLICATE KEY UPDATE webhook_id=webhook_id`,Object.values(data));
      return first('SELECT event_hash,status FROM sepay_webhook_inbox WHERE account_id=? AND webhook_id=? FOR UPDATE',[data.account_id,data.webhook_id]);
    },
    sePayWebhookStats:accountId=>rows('SELECT status,COUNT(*) total FROM sepay_webhook_inbox WHERE account_id=? GROUP BY status',[accountId]),
    sePayWebhookReview:accountId=>rows(`SELECT webhook_id,bank_reference,amount_vnd,provider_at,status,last_error,verified_transaction_id
      FROM sepay_webhook_inbox WHERE account_id=? AND status<>'VERIFIED' ORDER BY created_at DESC LIMIT 20`,[accountId]),
    reviewReceipt:(source,id,lock=false)=>first(`SELECT id,disposition,received_vnd,applied_vnd FROM payment_receipts
      WHERE source=? AND id=?${lock?' FOR UPDATE':''}`,[source,id]),
    receiptNotes:(id,before)=>rows(`SELECT a.id,a.created_at,a.reason,u.display_name
      FROM activity_events a LEFT JOIN users u ON u.id=a.actor_user_id
      WHERE a.entity_type='RECEIPT_REVIEW' AND a.entity_id=? AND a.id<? ORDER BY a.id DESC LIMIT 26`,[id,before]),
    recentPaymentReceipts:(source,before,needsReview)=>rows(`SELECT r.id,r.provider,r.provider_tx_id,r.bank_reference,
      r.payment_code,r.received_vnd,r.applied_vnd,r.disposition,r.provider_at,c.purpose,b.id booking_id,
      COALESCE(b.contact_name,hp.title,u.display_name) subject_name
      FROM payment_receipts r LEFT JOIN payment_intents i ON i.id=r.intent_id AND i.source=r.source
      LEFT JOIN payment_claims c ON c.id=i.claim_id AND c.source=r.source
      LEFT JOIN finance_debt_claims dc ON dc.claim_id=c.id
      LEFT JOIN bookings b ON b.id=COALESCE(c.booking_id,dc.booking_id)
      LEFT JOIN households h ON h.id=COALESCE(c.household_id,b.household_id)
      LEFT JOIN content_revisions hp ON hp.id=h.published_revision_id LEFT JOIN users u ON u.id=h.owner_user_id
      WHERE r.source=? AND r.id<?
      ${needsReview?"AND r.disposition IN ('EXCESS','UNMATCHED','INELIGIBLE','LATE')":''} ORDER BY r.id DESC LIMIT 51`,[source,before]),
    async providerFinanceBook({source,subject,bookingId=null,householdId=null,policyId=null}){
      await execute(`INSERT INTO finance_books (source,subject_ref,booking_id,household_id,policy_id)
        VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE id=id`,[source,subject,bookingId,householdId,policyId]);
      return first('SELECT * FROM finance_books WHERE source=? AND subject_ref=? FOR UPDATE',[source,subject]);
    },
  };
}
