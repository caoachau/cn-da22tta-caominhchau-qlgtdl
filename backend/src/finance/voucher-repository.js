export function createVoucherQueries(execute,rows,insert){
  const one=async(sql,args)=>(await rows(sql,args))[0]??null;
  return {
    voucherProgram:(householdId,code)=>one('SELECT * FROM finance_vouchers WHERE household_id=? AND code=? FOR UPDATE',[householdId,code]),
    voucherProgramById:id=>one('SELECT * FROM finance_vouchers WHERE id=?',[id]),
    voucherPrograms:householdId=>rows(`SELECT * FROM finance_vouchers ${householdId?'WHERE household_id=?':''} ORDER BY id DESC LIMIT 100`,householdId?[householdId]:[]),
    voucherRedemptions:voucherId=>rows(`SELECT reserved_vnd,spent_vnd,state FROM finance_voucher_uses
      WHERE voucher_id=? AND state IN ('HELD','USED') FOR UPDATE`,[voucherId]),
    voucherUse:bookingId=>one('SELECT * FROM finance_voucher_uses WHERE booking_id=? FOR UPDATE',[bookingId]),
    voucherCapital:()=>one("SELECT * FROM finance_books WHERE source='DEMO' AND subject_ref='PLATFORM' FOR UPDATE",[]),
    addVoucherProgram:data=>insert('finance_vouchers',data),
    addVoucherUse:data=>insert('finance_voucher_uses',data),
    closeVoucherUse:(bookingId,state,amount)=>execute('UPDATE finance_voucher_uses SET state=?,spent_vnd=? WHERE booking_id=?',[state,amount,bookingId]),
  };
}
