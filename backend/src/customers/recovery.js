import {z} from 'zod';
import {databaseIdSchema as id} from '../shared/validation.js';
import {key} from '../bookings/schemas.js';
import {lockCurrentActor} from '../auth/transaction.js';
import {digest,json} from '../services/models.js';
import {AppError} from '../shared/errors.js';

export const recoveryQuery=z.strictObject({operation:z.enum(['HOLD','INQUIRY','COMPLAINT','CHANGE','ACCEPT','REJECT','WITHDRAW','CANCEL_REQUEST','CANCEL_WITHDRAW']),targetId:id.optional()});
export function recoveryMethod(transaction){
  return async(auth,operationKey,input)=>{
    const parsed=recoveryQuery.safeParse(input);
    if(!key.safeParse(operationKey).success||!parsed.success)throw new AppError('INVALID_REQUEST');
    const {operation,targetId}=parsed.data;
    if(['CHANGE','ACCEPT','REJECT','WITHDRAW'].includes(operation)&&!targetId)throw new AppError('INVALID_REQUEST');
    return transaction(async tx=>{
      // Same actor lock as writes. UNKNOWN is never interpreted as failure.
      const {actor}=await lockCurrentActor(tx,auth,['CUSTOMER','HOUSEHOLD']);
      let navigation=null;
      if(operation==='HOLD'){
        const code=`BK-${digest({customerId:String(actor.id),key:operationKey}).slice(0,32)}`;
        const row=await tx.first('SELECT id FROM bookings WHERE booking_code=? AND customer_user_id=?',[code,actor.id]);
        if(row)navigation={screen:'booking',id:String(row.id)};
      }else{
        const action={INQUIRY:'CUSTOMER_REQUEST_CREATE',COMPLAINT:'CUSTOMER_COMPLAINT_CREATE',CHANGE:`CUSTOMER_CHANGE_${targetId}`,ACCEPT:`PROPOSAL_ACCEPT_${targetId}`,REJECT:`PROPOSAL_REJECT_${targetId}`,WITHDRAW:`CUSTOMER_REQUEST_WITHDRAW_${targetId}`,CANCEL_REQUEST:'booking-cancellation-request',CANCEL_WITHDRAW:'booking-cancellation-withdraw'}[operation];
        const result=await tx.idempotency(actor.id,action,operationKey);
        if(result){const data=json(result.response_body);
          navigation=data.booking?.id||data.bookingId?{screen:'booking',id:String(data.booking?.id??data.bookingId)}:data.complaint?.id?{screen:'complaint',id:String(data.complaint.id)}:{screen:'request',id:String(data.request?.id??data.proposal?.requestId)};
        }
      }
      return {status:navigation?'RECORDED':'UNKNOWN',navigation};
    });
  };
}
