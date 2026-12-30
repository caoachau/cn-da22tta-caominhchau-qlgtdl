import { AppError } from '../shared/errors.js';
import { digest, json } from '../services/models.js';
import { iso } from '../calendar/models.js';
import { productAmount, productPurchaseState, isProductQuantity } from '../content/product-inventory.js';
import { financePolicyOf } from '../finance/policy.js';
import { openProviderAdvance } from '../finance/payments.js';
import { productCheckout, productQuote } from './schemas.js';

export const isProductOrder=row=>row?.order_kind==='PRODUCT';
export function productItemOf(row){
  return {id:String(row.id),productId:String(row.product_id),quantityMinor:Number(row.quantity_minor),
    unit:row.unit_code,unitPriceVnd:Number(row.unit_price_vnd),totalVnd:Number(row.total_vnd),
    pickedUpAt:iso(row.picked_up_at),...json(row.snapshot)};
}

export function productOrderMethods({repository,parse,context,cooperation,paymentProvider,bankTransferPolicies,detail,notify,audit,expire,enabled=true}) {
  async function quote(tx,state,input) {
    const row=await tx.pickupProduct(input.productId);
    if(!row||String(row.household_id)!==String(state.household.id))throw new AppError('NOT_FOUND');
    const sale=await productPurchaseState(tx,row,true);
    if(sale.purchaseState==='SOLD_OUT')throw new AppError('PRODUCT_STOCK_LIMIT');
    if(sale.purchaseState!=='BUY')throw new AppError('PRODUCT_NOT_FOR_SALE');
    if(!isProductQuantity(sale.saleUnit,input.quantityMinor))throw new AppError('INVALID_REQUEST');
    if(input.quantityMinor>sale.availableMinor)throw new AppError('PRODUCT_STOCK_LIMIT');
    const totalVnd=productAmount(sale.fixedPriceVnd,input.quantityMinor);
    if(totalVnd<=0)throw new AppError('INVALID_REQUEST');
    const {active,available}=paymentProvider?await bankTransferPolicies(tx,state.at):{active:null,available:false};
    const snapshot={title:row.title,householdTitle:row.household_title,pickup:sale.pickup};
    const cover=await tx.pickupProductCover(row.published_revision_id);
    if(cover?.object_key)snapshot.imageUrl=`/media/${cover.object_key}`;
    const line={productId:String(row.id),quantityMinor:input.quantityMinor,unit:sale.saleUnit,
      unitPriceVnd:sale.fixedPriceVnd,totalVnd,...snapshot};
    const token=digest({line,revisionId:String(row.published_revision_id)});
    return {active,quote:{...line,householdId:String(row.household_id),availableMinor:sale.availableMinor,bankTransferAvailable:available,token},snapshot};
  }
  async function checkoutContext(tx,auth,productId){
    return context(tx,auth,await tx.productTarget(productId),{acquire:true});
  }
  return {
    quoteProduct(auth,input){
      if(!enabled)throw new AppError('NOT_FOUND');
      input=parse(productQuote,input);
      return repository.transaction(async tx=>{
        const state=await checkoutContext(tx,auth,input.productId);
        await cooperation?.assertCanReceive(tx,state.household,state.at);
        return {quote:(await quote(tx,state,input)).quote};
      });
    },
    buyProduct(auth,input,requestId){
      if(!enabled)throw new AppError('NOT_FOUND');
      input=parse(productCheckout,input);
      return repository.transaction(async tx=>{
        const state=await checkoutContext(tx,auth,input.productId);
        const code=`BK-${digest({kind:'PRODUCT',customer:state.actor.id,key:input.idempotencyKey}).slice(0,32)}`;
        const requestDigest=digest(input);
        const existing=await tx.bookingByCode(code);
        if(existing){
          if(String(existing.household_id)!==String(state.household.id)||json(existing.terms_snapshot)?.requestDigest!==requestDigest)
            throw new AppError('IDEMPOTENCY_CONFLICT');
          await expire(tx,existing,state.at);
          return {...await detail(tx,existing,state),replayed:true};
        }
        await cooperation?.assertCanReceive(tx,state.household,state.at);
        const {active,quote:priced,snapshot}=await quote(tx,state,input);
        if(priced.token!==input.expectedQuoteToken)throw new AppError('QUOTE_CHANGED');
        const bank=input.paymentMethod==='BANK_TRANSFER';
        if(bank&&!priced.bankTransferAvailable)throw new AppError('BOOKING_PAYMENT_UNAVAILABLE');
        if(bank&&await tx.pendingCount(state.actor.id)+await tx.proposalHoldCount(state.actor.id)>=5)throw new AppError('HOLD_LIMIT');
        const status=bank?'PENDING':'CONFIRMED';
        const minutes=bank?Math.min(15,Number(active.payment_minutes)):null;
        const expires=bank?new Date(+state.at+minutes*60000):null;
        const contract={paymentMethod:input.paymentMethod,householdTitle:priced.householdTitle,
          customerRequest:input.note??null,pickup:snapshot.pickup,directConfirmation:!bank};
        if(bank){
          contract.financePolicy=financePolicyOf(active);
          contract.instantPaymentMode='FULL';
          contract.providerPaymentPolicy={id:String(active.id),source:active.source,advancePercent:100,paymentMinutes:minutes,
            ...(paymentProvider.source==='PLATFORM_VERIFIED'?{bankAccountId:paymentProvider.accountId}:{})};
        }
        const id=await tx.createBooking({household_id:state.household.id,booking_code:code,customer_user_id:state.actor.id,
          created_by:state.actor.id,order_kind:'PRODUCT',source:'ONLINE',status,total_vnd:priced.totalVnd,
          contact_name:input.contact.name,contact_phone:input.contact.phone,contact_email:input.contact.email,
          confirmed_at:bank?null:state.at,hold_expires_at:expires,terms_snapshot:JSON.stringify({contract,requestDigest})});
        const reservation=bank?{status:'HELD',hold_started_at:state.at,expires_at:expires}:
          {status:'COMMITTED',accepted_at:state.at,acceptance_evidence:JSON.stringify({paymentMethod:input.paymentMethod,customerId:state.actor.id})};
        const setId=await tx.createSet({household_id:state.household.id,booking_id:id,reservation_kind:'PRODUCT',
          total_vnd:priced.totalVnd,terms_snapshot:JSON.stringify(contract),...reservation});
        await tx.setCurrent(id,setId);
        await tx.createProductItem({reservation_set_id:setId,household_id:state.household.id,product_id:input.productId,
          unit_code:priced.unit,quantity_minor:priced.quantityMinor,unit_price_vnd:priced.unitPriceVnd,
          total_vnd:priced.totalVnd,snapshot:JSON.stringify(snapshot)});
        const reason=bank?'Khách đặt mua, chờ đối soát chuyển khoản':'Khách đặt mua và chọn thanh toán với hộ';
        await tx.history(state.household.id,id,null,status,state.actor.id,'CUSTOMER',reason);
        state.row=await tx.booking(id,state.household.id);
        if(bank)await openProviderAdvance(tx,state.row,state.at,{full:true});
        await audit(tx,state,bank?'BOOKING_HELD':'BOOKING_CONFIRMED',requestId,null,{status,orderKind:'PRODUCT',totalVnd:priced.totalVnd});
        tx.changeAdmin('bookings');
        tx.changeProductAvailability();
        await notify(tx,state.row,`booking:${id}:${status}`,bank?'BOOKING_HELD':'BOOKING_CONFIRMED',
          bank?'Đơn mua đang chờ thanh toán':'Có đơn mua sản phẩm',reason);
        return detail(tx,await tx.booking(id,state.household.id),state);
      });
    },
  };
}
