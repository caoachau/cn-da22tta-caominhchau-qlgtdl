export function createCooperationQueries(execute,rows,insert){
  const first=async(sql,args)=>(await rows(sql,args))[0]??null;
  return {
    cooperationProfile:id=>first('SELECT * FROM cooperation_profiles WHERE household_id=? FOR UPDATE',[id]),
    listCooperation:({source,at,before,q,status,renewBefore})=>rows(`SELECT x.* FROM (
      SELECT h.id,COALESCE(r.title,u.display_name) title,m.ends_at paid_through,
        LEAST(a.ends_at,m.ends_at) renewal_at,
        CASE WHEN p.operation_status<>'NORMAL' THEN p.operation_status
          WHEN p.payout_verified_at IS NULL OR a.ends_at IS NULL OR m.ends_at IS NULL THEN 'NOT_ACTIVATED'
          WHEN LEAST(a.ends_at,m.ends_at)<=? THEN 'EXPIRED'
          WHEN LEAST(a.ends_at,m.ends_at)<=DATE_ADD(?,INTERVAL 7 DAY) THEN 'EXPIRING'
          ELSE 'ACTIVE' END status
      FROM households h JOIN users u ON u.id=h.owner_user_id LEFT JOIN content_revisions r ON r.id=h.published_revision_id
      LEFT JOIN cooperation_profiles p ON p.household_id=h.id
      LEFT JOIN LATERAL (SELECT a.ends_at FROM cooperation_agreements a JOIN cooperation_terms t ON t.id=a.terms_id
        WHERE a.household_id=h.id AND t.source=? ORDER BY a.id DESC LIMIT 1) a ON TRUE
      LEFT JOIN LATERAL (SELECT MAX(m.ends_at) ends_at FROM cooperation_fee_months m JOIN payment_claims c ON c.id=m.claim_id
        WHERE m.household_id=h.id AND c.source=?) m ON TRUE
      WHERE h.approval_status='APPROVED' AND h.archived_at IS NULL AND h.id<?
        ${q?'AND (CAST(h.id AS CHAR)=? OR INSTR(COALESCE(r.title,u.display_name),?)>0)':''}
      ) x WHERE 1=1 ${status?'AND status=?':''} ${renewBefore?'AND renewal_at<?':''}
      ORDER BY id DESC LIMIT 51`,[at,at,source,source,before,...(q?[q,q]:[]),...(status?[status]:[]),...(renewBefore?[renewBefore]:[])]),
    async ensureCooperationProfile(id){
      await execute('INSERT INTO cooperation_profiles (household_id) VALUES (?) ON DUPLICATE KEY UPDATE household_id=household_id',[id]);
    },
    savePayoutAccount:(id,bank,last4,cipher)=>execute(`UPDATE cooperation_profiles SET payout_bank=?,payout_last4=?,payout_cipher=?,
      payout_version=payout_version+1,payout_verified_at=NULL,payout_verified_by=NULL WHERE household_id=?`,[bank,last4,cipher,id]),
    verifyPayoutAccount:(id,actor,at)=>execute(
      'UPDATE cooperation_profiles SET payout_verified_at=?,payout_verified_by=? WHERE household_id=?',[at,actor,id]),
    setCooperationOperation:(id,state)=>execute(
      'UPDATE cooperation_profiles SET operation_status=? WHERE household_id=?',[state,id]),
    currentCooperationTerms:(source,at)=>first('SELECT * FROM cooperation_terms WHERE source=? AND effective_at<=? ORDER BY effective_at DESC LIMIT 1 FOR SHARE',[source,at]),
    addCooperationTerms:data=>insert('cooperation_terms',data),
    currentCooperationAgreement:(id,source)=>first(`SELECT a.* FROM cooperation_agreements a JOIN cooperation_terms t ON t.id=a.terms_id
      WHERE a.household_id=? AND t.source=? ORDER BY a.id DESC LIMIT 1 FOR UPDATE`,[id,source]),
    addCooperationAgreement:data=>insert('cooperation_agreements',data),
    cooperationInvoice:id=>first('SELECT * FROM cooperation_invoices WHERE claim_id=? FOR UPDATE',[id]),
    cooperationInvoices:(id,source)=>rows(`SELECT i.*,c.amount_vnd,c.expires_at FROM cooperation_invoices i
      JOIN payment_claims c ON c.id=i.claim_id WHERE i.household_id=? AND c.source=? ORDER BY i.claim_id DESC LIMIT 50 FOR UPDATE`,[id,source]),
    createCooperationInvoice:data=>insert('cooperation_invoices',data),
    payCooperationInvoice:(id,at)=>execute('UPDATE cooperation_invoices SET paid_at=? WHERE claim_id=? AND paid_at IS NULL',[at,id]),
    lastCooperationMonth:(id,source)=>first(`SELECT m.* FROM cooperation_fee_months m JOIN payment_claims c ON c.id=m.claim_id
      WHERE m.household_id=? AND c.source=? ORDER BY m.ends_at DESC LIMIT 1 FOR UPDATE`,[id,source]),
    createCooperationMonth:data=>insert('cooperation_fee_months',data),
    async recognizeCooperationPeriods(source,at){
      const [result]=await execute(`UPDATE cooperation_fee_months m SET recognized_at=?
        WHERE m.recognized_at IS NULL AND m.ends_at<=? AND EXISTS (SELECT 1 FROM payment_claims c WHERE c.id=m.claim_id AND c.source=?)`,
        [at,at,source]);
      return result.affectedRows;
    },
    cooperationRevenue(source,id){
      const filter=id?'AND c.household_id=?':'';
      const args=id?[source,id]:[source];
      return first(`SELECT (
        SELECT COALESCE(SUM(r.applied_vnd),0) FROM payment_receipts r JOIN payment_intents i ON i.id=r.intent_id
          JOIN payment_claims c ON c.id=i.claim_id WHERE c.source=? AND c.purpose='HOUSEHOLD_FEE' ${filter}
        ) paid_vnd, (
        SELECT COALESCE(SUM(m.amount_vnd),0) FROM cooperation_fee_months m JOIN payment_claims c ON c.id=m.claim_id
          WHERE c.source=? AND m.recognized_at IS NOT NULL ${filter}
        ) recognized_vnd`,[...args,...args]);
    },
  };
}
