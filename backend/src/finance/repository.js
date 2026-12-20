export function createFinanceQueries(execute,rows,insert) {
  const lock=enabled=>enabled?' FOR UPDATE':'';
  const first=async(sql,args)=>(await rows(sql,args))[0]??null;
  return {
    financeBook:(id,forUpdate=false)=>first('SELECT * FROM finance_books WHERE id=?'+lock(forUpdate),[id]),
    bookForBooking:(bookingId,source,forUpdate=false)=>first(
      'SELECT * FROM finance_books WHERE booking_id=? AND source=?'+lock(forUpdate),[bookingId,source]),
    createBook:data=>insert('finance_books',data),
    async demoCapitalBook(){
      await execute("INSERT INTO finance_books (source,subject_ref) VALUES ('DEMO','PLATFORM') ON DUPLICATE KEY UPDATE id=id");
      return first("SELECT * FROM finance_books WHERE source='DEMO' AND subject_ref='PLATFORM' FOR UPDATE",[]);
    },
    journal:(bookId,forUpdate=false)=>rows('SELECT * FROM finance_journal WHERE book_id=? ORDER BY id'+lock(forUpdate),[bookId]),
    addPosting:data=>insert('finance_journal',data),
    financeReservations:(bookId,forUpdate=false)=>rows('SELECT * FROM finance_reservations WHERE book_id=? ORDER BY id'+lock(forUpdate),[bookId]),
    financeReservationByKey:(bookId,key)=>first('SELECT * FROM finance_reservations WHERE book_id=? AND request_key=? FOR UPDATE',[bookId,key]),
    financeReservation:(bookId,id,forUpdate=false)=>first('SELECT * FROM finance_reservations WHERE book_id=? AND id=?'+lock(forUpdate),[bookId,id]),
    createFinanceReservation:data=>insert('finance_reservations',data),
    releaseFinanceReservation:(id,actorId)=>execute('UPDATE finance_reservations SET released_at=UTC_TIMESTAMP(6),released_by=? WHERE id=?',[actorId,id]),
    activeFinancePolicy:(source,at)=>first('SELECT * FROM finance_policy_versions WHERE source=? AND effective_at<=? ORDER BY effective_at DESC LIMIT 1 FOR SHARE',[source,at]),
    financePolicies:source=>rows('SELECT * FROM finance_policy_versions WHERE source=? ORDER BY effective_at DESC LIMIT 100',[source]),
    financePolicy:id=>first('SELECT * FROM finance_policy_versions WHERE id=?',[id]),
    createFinancePolicy:data=>insert('finance_policy_versions',data),
  };
}
