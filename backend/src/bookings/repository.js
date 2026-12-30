import { createCalendarQueries } from '../calendar/repository.js';
import { randomUUID } from 'node:crypto';
import { createBookingOperations } from './operations-repository.js';
import { createBookingPaymentQueries } from './demo-payment.js';
import { createFinanceQueries } from '../finance/repository.js';
import { createPaymentQueries } from '../finance/payment-repository.js';
import { createCooperationQueries } from '../finance/cooperation-repository.js';
import { createFulfillmentQueries } from '../finance/fulfillment-repository.js';
import { createOutboundQueries } from '../finance/outbound-repository.js';
import { createFinanceReportQueries } from '../finance/report-repository.js';
import { markChange } from '../shared/realtime.js';
import { createContentQueries } from '../content/repository.js';
import { createProductInventoryQueries } from '../content/product-inventory.js';
import { createVoucherQueries } from '../finance/voucher-repository.js';

export function createBookingQueries(c,{productOrders=true}={}){
  const execute=(sql,values=[])=>c.execute({sql,timeout:10000},values);
  const rows=async(sql,values=[]) => (await execute(sql,values))[0];
  const first=async(sql,values=[]) => (await rows(sql,values))[0]??null;
  const insert=async(table,data)=>{
    const fields=Object.keys(data);
    const [result]=await execute(`INSERT INTO ${table} (${fields.join(',')}) VALUES (${fields.map(()=>'?').join(',')})`,Object.values(data));
    return String(result.insertId);
  };
  const limit=i=>{if(!Number.isInteger(i.page)||!Number.isInteger(i.pageSize)||i.page<1||i.pageSize<1||i.pageSize>100||i.page>100000)throw new TypeError('Pagination');return `LIMIT ${i.pageSize} OFFSET ${(i.page-1)*i.pageSize}`;};
  return {
    ...createCalendarQueries(c),
    ...createBookingOperations(c),
    ...createBookingPaymentQueries(execute, rows, insert),
    ...createFinanceQueries(execute, rows, insert),
    ...createPaymentQueries(execute, rows, insert),
    ...createCooperationQueries(execute, rows, insert),
    ...createFulfillmentQueries(execute, rows, insert),
    ...createOutboundQueries(execute, rows, insert,{productOrders}),
    ...createFinanceReportQueries(execute, rows, insert,{productOrders}),
    ...createVoucherQueries(execute, rows, insert),
    ...createProductInventoryQueries(execute,rows,first),
    productTarget:id=>first('SELECT p.household_id,h.owner_user_id FROM local_products p JOIN households h ON h.id=p.household_id WHERE p.id=?',[id]),
    async pickupProduct(id){
      return (await createContentQueries(c).productsPage('public',{id,page:1,pageSize:1},null,true)).rows[0]??null;
    },
    changeProductAvailability:()=>{
      markChange(c,'public','catalog');
      markChange(c,'admin','profiles');
    },
    pickupProductCover:id=>first('SELECT object_key FROM revision_media WHERE revision_id=? ORDER BY is_cover DESC,sort_order LIMIT 1',[id]),
    createProductItem:data=>insert('booking_product_items',data),
    bookingProductItems:setId=>rows('SELECT * FROM booking_product_items WHERE reservation_set_id=? ORDER BY id',[setId]),
    async pickUpProduct(item,at){
      const [stock]=await execute('UPDATE product_inventory SET physical_minor=physical_minor-? WHERE product_id=? AND unit_code=? AND physical_minor>=?',
        [item.quantity_minor,item.product_id,item.unit_code,item.quantity_minor]);
      if(stock.affectedRows!==1)return false;
      const [picked]=await execute('UPDATE booking_product_items SET picked_up_at=? WHERE id=? AND picked_up_at IS NULL',[at,item.id]);
      return picked.affectedRows===1;
    },
    databaseNow:()=>first('SELECT UTC_TIMESTAMP(6) now_at'),
    household:(id,lock=false)=>first(`SELECT * FROM households WHERE id=?${lock?' FOR UPDATE':''}`,[id]),
    householdTarget:id=>first('SELECT id,owner_user_id FROM households WHERE id=?',[id]),
    offlineLink:id=>first('SELECT * FROM offline_booking_links WHERE booking_id=? FOR UPDATE',[id]),
    issueLink:(id,owner,hash,expires)=>execute(`INSERT INTO offline_booking_links (booking_id,issued_by,code_hash,expires_at)
      VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE issued_by=?,code_hash=?,expires_at=?,failed_attempts=0`,[id,owner,hash,expires,owner,hash,expires]),
    revokeLink:id=>execute('UPDATE offline_booking_links SET code_hash=NULL WHERE booking_id=? AND customer_user_id IS NULL',[id]),
    rejectLink:id=>execute('UPDATE offline_booking_links SET failed_attempts=failed_attempts+1 WHERE booking_id=? AND failed_attempts<5',[id]),
    acceptLink:(id,guest,at)=>execute('UPDATE offline_booking_links SET customer_user_id=?,linked_at=?,code_hash=NULL WHERE booking_id=? AND customer_user_id IS NULL AND code_hash IS NOT NULL',[guest,at,id]),
    bookingTarget:id=>first('SELECT b.household_id,b.customer_user_id,h.owner_user_id FROM bookings b JOIN households h ON h.id=b.household_id WHERE b.id=?',[id]),
    booking:(id,householdId)=>first('SELECT * FROM bookings WHERE id=? AND household_id=? FOR UPDATE',[id,householdId]),
    bookingByCode:code=>first('SELECT * FROM bookings WHERE booking_code=? FOR UPDATE',[code]),
    bookingSet:id=>first('SELECT * FROM reservation_sets WHERE id=? FOR UPDATE',[id]),
    bookingItems:setId=>rows('SELECT * FROM booking_items WHERE reservation_set_id=? ORDER BY id FOR UPDATE',[setId]),
    bookingSetUsages:setId=>rows(`SELECT u.item_id,u.assignment_id,u.quantity FROM item_resource_usages u
      JOIN booking_items i ON i.id=u.item_id WHERE i.reservation_set_id=? ORDER BY u.item_id,u.assignment_id FOR UPDATE`,[setId]),
    bookingDisplayItems:setId=>rows(`SELECT i.*,s.visibility slot_visibility FROM booking_items i
      LEFT JOIN service_slots s ON s.id=i.slot_id AND s.household_id=i.household_id
      WHERE i.reservation_set_id=? ORDER BY i.id`,[setId]),
    entries:(bookingId,lock=true)=>rows(`SELECT * FROM financial_entries WHERE booking_id=? ORDER BY id${lock?' FOR UPDATE':''}`,[bookingId]),
    setEntryEvidence:(bookingId,entryId,evidence)=>execute('UPDATE financial_entries SET evidence=? WHERE booking_id=? AND id=?',
      [JSON.stringify(evidence),bookingId,entryId]),
    bookingReview:(id,lock=true)=>first(`SELECT * FROM reviews WHERE booking_id=?${lock?' FOR UPDATE':''}`,[id]),
    reviewTarget:id=>first('SELECT r.booking_id,b.household_id,h.owner_user_id FROM reviews r JOIN bookings b ON b.id=r.booking_id JOIN households h ON h.id=b.household_id WHERE r.id=?',[id]),
    createBooking:data=>insert('bookings',data),createSet:data=>insert('reservation_sets',data),createItem:data=>insert('booking_items',data),createUsage:data=>insert('item_resource_usages',data),
    createEntry:data=>insert('financial_entries',data),createReview:data=>insert('reviews',data),
    setCurrent:(bookingId,setId)=>execute('UPDATE bookings SET current_reservation_set_id=? WHERE id=?',[setId,bookingId]),
    async selectBookingPayment(row,snapshot){
      await execute('UPDATE bookings SET terms_snapshot=? WHERE id=?',[JSON.stringify(snapshot),row.id]);
      await execute('UPDATE reservation_sets SET terms_snapshot=? WHERE id=?',[JSON.stringify(snapshot.contract),row.current_reservation_set_id]);
    },
    history:(householdId,bookingId,from,to,actorId,actorType,reason)=>insert('activity_events',{household_id:householdId,booking_id:bookingId,entity_type:'BOOKING',entity_id:bookingId,event_type:'BOOKING_STATUS',from_status:from,to_status:to,actor_type:actorType,actor_user_id:actorId,reason,correlation_id:randomUUID()}),
    histories:id=>rows("SELECT from_status,to_status,actor_type,reason,created_at FROM activity_events WHERE booking_id=? AND event_type='BOOKING_STATUS' ORDER BY id",[id]),
    expired:householdId=>rows("SELECT * FROM bookings WHERE household_id=? AND status='PENDING' AND hold_expires_at<=UTC_TIMESTAMP(6) ORDER BY id FOR UPDATE",[householdId]),
    pendingCount:async customerId=>Number((await first("SELECT COUNT(*) total FROM bookings WHERE customer_user_id=? AND status='PENDING' AND hold_expires_at>UTC_TIMESTAMP(6)",[customerId])).total),
    proposalHoldCount:async customerId=>Number((await first("SELECT COUNT(*) total FROM booking_proposals p JOIN schedule_requests r ON r.id=p.request_id WHERE r.customer_user_id=? AND p.status='SENT' AND p.expires_at>UTC_TIMESTAMP(6)",[customerId])).total),
    expiryTargets:()=>rows("SELECT b.id booking_id,b.household_id,b.customer_user_id,h.owner_user_id FROM bookings b JOIN households h ON h.id=b.household_id WHERE b.status='PENDING' AND b.hold_expires_at<=UTC_TIMESTAMP(6) ORDER BY b.household_id,b.id LIMIT 100"),
    async transition(row,status,reason,at){
      const terminal=!['PENDING','CONFIRMED'].includes(status);
      await execute('UPDATE bookings SET status=?,confirmed_at=IF(?=\'CONFIRMED\',?,confirmed_at),closed_at=?,closed_reason=? WHERE id=?',
        [status,status,at,terminal?at:null,terminal?reason:null,row.id]);
      if(status==='CONFIRMED')await execute("UPDATE reservation_sets SET status='COMMITTED',accepted_at=? WHERE id=?",[at,row.current_reservation_set_id]);
      if(terminal){
        await execute("UPDATE reservation_sets SET status='RELEASED',released_at=?,release_reason=? WHERE id=?",[at,reason.slice(0,1000),row.current_reservation_set_id]);
        await execute('UPDATE booking_items SET released_at=COALESCE(released_at,?) WHERE reservation_set_id=?',[at,row.current_reservation_set_id]);
      }
    },
    markServed:(setId,actorId,at)=>execute("UPDATE booking_items SET outcome='SERVED',actual_ended_at=ends_at,outcome_recorded_by=?,outcome_recorded_at=? WHERE reservation_set_id=? AND outcome='UNRESOLVED'",[actorId,at,setId]),
    replyReview:(id,comment,actorId,at)=>execute("UPDATE reviews SET reply_text=?,replied_by=?,replied_at=?,reply_status='PENDING',reply_moderation_reason=NULL,reply_moderated_by=NULL,reply_moderated_at=NULL,moderation_version=moderation_version+1 WHERE id=?",[comment,actorId,at,id]),
    moderate:(id,target,decision,actorId,reason,at)=>target==='REPLY'
      ?execute('UPDATE reviews SET reply_status=?,reply_moderation_reason=?,reply_moderated_by=?,reply_moderated_at=?,moderation_version=moderation_version+1 WHERE id=?',[decision,reason,actorId,at,id])
      :execute('UPDATE reviews SET moderation_status=?,moderation_reason=?,moderated_by=?,moderated_at=?,hidden_at=?,hidden_by=?,hidden_reason=?,moderation_version=moderation_version+1 WHERE id=?',[decision,reason,actorId,at,decision==='HIDDEN'?at:null,decision==='HIDDEN'?actorId:null,decision==='HIDDEN'?reason:null,id]),
    async listBookings(scope,input){
      const filters=[],values=[];
      if(scope.householdId){filters.push('household_id=?');values.push(scope.householdId);}
      if(scope.customerId){filters.push("(customer_user_id=? OR (source='OFFLINE' AND EXISTS (SELECT 1 FROM offline_booking_links l WHERE l.booking_id=bookings.id AND l.customer_user_id=?)))");values.push(scope.customerId,scope.customerId);}
      if(input.householdId){filters.push('household_id=?');values.push(input.householdId);}
      if(input.orderKind&&productOrders){filters.push('order_kind=?');values.push(input.orderKind);}
      if(input.orderKind==='PRODUCT'&&!productOrders)return {rows:[],total:0};
      if(input.paymentStatus){
        const received=`CASE WHEN JSON_EXTRACT(terms_snapshot,'$.contract.providerPaymentPolicy') IS NOT NULL
          THEN COALESCE((SELECT SUM(r.applied_vnd) FROM payment_claims p
            JOIN payment_intents i ON i.claim_id=p.id JOIN payment_receipts r ON r.intent_id=i.id
            LEFT JOIN booking_adjustments a ON a.claim_id=p.id
            WHERE p.booking_id=bookings.id AND p.source=JSON_UNQUOTE(JSON_EXTRACT(terms_snapshot,'$.contract.providerPaymentPolicy.source'))
              AND (a.claim_id IS NULL OR a.status='APPLIED')),0)
          ELSE COALESCE((SELECT SUM(IF(e.reverses_entry_id IS NULL,e.amount_vnd,-e.amount_vnd))
            FROM financial_entries e WHERE e.booking_id=bookings.id AND e.entry_type='RECEIPT'),0) END`;
        filters.push(`(CASE WHEN (${received})>=total_vnd THEN 'PAID'
          WHEN (${received})>0 THEN 'PARTIAL' ELSE 'UNPAID' END)=?`);
        values.push(input.paymentStatus);
      }
      if(input.status){filters.push("(CASE WHEN status='PENDING' AND hold_expires_at<=UTC_TIMESTAMP(6) THEN 'EXPIRED' WHEN status IN ('PENDING','CONFIRMED') AND EXISTS (SELECT 1 FROM schedule_requests r WHERE r.booking_id=bookings.id AND r.request_kind='BOOKING_CANCEL' AND r.status='OPEN') THEN 'CANCEL_REQUESTED' ELSE status END)=?");values.push(input.status);}
      if(input.needsHostResponse) filters.push(`status='PENDING' AND hold_expires_at>UTC_TIMESTAMP(6)
        AND NOT EXISTS (SELECT 1 FROM schedule_requests r WHERE r.booking_id=bookings.id AND r.request_kind='BOOKING_CANCEL' AND r.status='OPEN')
        AND NOT EXISTS (SELECT 1 FROM payment_claims p JOIN payment_intents i ON i.claim_id=p.id
          WHERE p.booking_id=bookings.id AND p.purpose='BOOKING_ADVANCE')
        AND NOT EXISTS (SELECT 1 FROM booking_payment_intents i WHERE i.booking_id=bookings.id)`);
      if(input.from){filters.push('first_starts_at<? AND last_ends_at>?');values.push(new Date(input.to),new Date(input.from));}
      if(input.source==='ONLINE')filters.push("source IN ('ONLINE','CUSTOM_PROPOSAL')");
      else if(input.source){filters.push('source=?');values.push(input.source);}
      if(input.q){
        const match = `%${input.q.replace(/[!%_]/g, character => `!${character}`)}%`;
        filters.push("(contact_name LIKE ? ESCAPE '!' OR contact_phone LIKE ? ESCAPE '!' OR booking_code LIKE ? ESCAPE '!' OR CONCAT('DC-',LPAD(id,GREATEST(6,CHAR_LENGTH(id)),'0')) LIKE ? ESCAPE '!')");
        values.push(match,match,match,match);
      }
      const where=filters.length?`WHERE ${filters.join(' AND ')}`:'';
      const count=await first(`SELECT COUNT(*) total FROM bookings ${where}`,values);
      const holdExpiry="CASE WHEN status='PENDING' AND hold_expires_at>UTC_TIMESTAMP(6) THEN hold_expires_at END";
      const sorts={HOLD_EXPIRY:`(${holdExpiry}) IS NULL, ${holdExpiry}, id`,START_TIME:'first_starts_at, id',ACTION:`CASE WHEN status IN ('PENDING','CONFIRMED') AND EXISTS (SELECT 1 FROM schedule_requests r WHERE r.booking_id=bookings.id AND r.status='OPEN' AND r.request_kind='BOOKING_CANCEL') THEN 0 WHEN (${holdExpiry}) IS NOT NULL THEN 1 ELSE 2 END, (${holdExpiry}) IS NULL, ${holdExpiry}, id DESC`};
      const customerPreview = scope.customerId ? `,
        (SELECT i.snapshot FROM booking_items i WHERE i.reservation_set_id=bookings.current_reservation_set_id
          AND i.household_id=bookings.household_id ORDER BY i.starts_at,i.id LIMIT 1) first_item_snapshot` : '';
      return {rows:await rows(`SELECT bookings.*${customerPreview},
        ${productOrders?'(SELECT JSON_SET(i.snapshot,\'$.quantityMinor\',i.quantity_minor,\'$.unit\',i.unit_code) FROM booking_product_items i WHERE i.reservation_set_id=bookings.current_reservation_set_id ORDER BY i.id LIMIT 1)':'NULL'} first_product_snapshot FROM bookings ${where} ORDER BY ${sorts[input.sort]??'id DESC'} ${limit(input)}`,values),total:Number(count.total)};
    },
    async listEntries(scope,input){
      const values=[],filters=['booking_id IS NOT NULL'];
      if(input.movement==='RECEIPT')filters.push("entry_type='RECEIPT'");
      if(input.movement==='REFUND')filters.push("entry_type IN ('REFUND','REFUND_AGREEMENT','REFUND_ADJUSTMENT')");
      for(const [field,value]of [['household_id',scope.householdId??input.householdId],['booking_id',input.bookingId]])if(value){filters.push(`${field}=?`);values.push(value);}
      const where=`WHERE ${filters.join(' AND ')}`,count=await first(`SELECT COUNT(*) total FROM financial_entries ${where}`,values);
      return {rows:await rows(`SELECT f.*,b.source booking_source,b.contact_name,u.display_name recorder_name,
        EXISTS(SELECT 1 FROM financial_entries rev WHERE rev.reverses_entry_id=f.id AND rev.booking_id=f.booking_id) is_reversed
        FROM (SELECT * FROM financial_entries ${where} ORDER BY id DESC ${limit(input)}) f
        JOIN bookings b ON b.id=f.booking_id AND b.household_id=f.household_id
        LEFT JOIN users u ON u.id=f.recorded_by ORDER BY f.id DESC`,values),total:Number(count.total)};
    },
    async listReviews(input,publicOnly=false){
      const filters=[],values=[];
      if(input.householdId){filters.push('r.household_id=?');values.push(input.householdId);}
      if(publicOnly)filters.push("r.moderation_status='APPROVED' AND r.hidden_at IS NULL AND b.status='COMPLETED' AND h.approval_status='APPROVED' AND h.visibility='VISIBLE' AND h.archived_at IS NULL AND u.role='HOUSEHOLD' AND u.status='ACTIVE' AND u.disabled_at IS NULL");
      else if(input.moderationStatus){filters.push(`${input.target==='REPLY'?'r.reply_status':'r.moderation_status'}=?`);values.push(input.moderationStatus);}
      if(!publicOnly&&input.target==='REPLY')filters.push('r.reply_text IS NOT NULL');
      const from=`FROM reviews r JOIN bookings b ON b.id=r.booking_id JOIN households h ON h.id=r.household_id JOIN users u ON u.id=h.owner_user_id ${filters.length?`WHERE ${filters.join(' AND ')}`:''}`;
      const count=await first(`SELECT COUNT(*) total,AVG(CASE WHEN r.moderation_status='APPROVED' AND r.hidden_at IS NULL THEN r.rating END) averageRating ${from}`,values);
      return {rows:await rows(`SELECT r.* ${from} ORDER BY r.id DESC ${limit(input)}`,values),total:Number(count.total),averageRating:count.averageRating===null?null:Number(count.averageRating)};
    },
  };
}
export function createBookingRepository(database,features){return {transaction:work=>database.transaction(c=>work(createBookingQueries(c,features)))};}
