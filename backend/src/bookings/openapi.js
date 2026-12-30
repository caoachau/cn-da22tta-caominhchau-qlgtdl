import { bookingSorts, notificationGroups, offlineChannels, statuses } from './schemas.js';
import { financeAccounts } from '../finance/ledger.js';
import { outboundKind, outboundStatus } from '../finance/outbound-orders.js';
import { moneyFields, platformExpenseKinds } from '../finance/reporting.js';

export function bookingsOpenApi({reference:r,jsonResponse,successSchema}){
  const obj=(properties,required=Object.keys(properties))=>({type:'object',additionalProperties:false,properties,
    ...(required.length?{required}:{})});
  const arr=items=>({type:'array',items}),id=r('DatabaseId'),vnd=r('VndAmount'),text={type:'string'},date={type:'string',format:'date-time'},nilDate={...date,nullable:true};
  const nilId={type:'string',pattern:'^[1-9][0-9]*$',nullable:true},nullableText={type:'string',nullable:true},integer={type:'integer',minimum:1,maximum:100000};
  const token={type:'string',pattern:'^[a-f0-9]{64}$'},key={type:'string',minLength:16,maxLength:100,pattern:'^[A-Za-z0-9_-]+$'},reason={type:'string',minLength:1,maxLength:2000};
  const choice=values=>({type:'string',enum:values}),opaque={type:'object',additionalProperties:true};
  const room=obj({kind:choice(['ROOM']),roomId:id,checkInDate:{type:'string',format:'date'},checkOutDate:{type:'string',format:'date'},participants:{...integer,maximum:1000}});
  const addon=obj({key:{type:'string',pattern:'^[A-Za-z0-9_-]{1,64}$'},quantity:integer});
  const service=obj({kind:choice(['SERVICE']),slotId:id,offerId:id,participants:{...integer,maximum:1000},units:integer,addons:{...arr(addon),maxItems:32},dietaryNotes:{type:'string',maxLength:1000}},['kind','slotId','offerId','participants']);
  const cart={householdId:id,items:{type:'array',minItems:1,maxItems:20,items:{oneOf:[room,service]}}};
  const {slotId:ignoredSlot,...serviceFields}=service.properties;
  const privateService=obj({...serviceFields,serviceId:id,startsAt:date,endsAt:date},['kind','serviceId','offerId','participants','startsAt','endsAt']);
  const hostItems={...cart.items,items:{oneOf:[room,service,privateService]}};
  const voucherCodeDoc={type:'string',pattern:'^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$'};
  const voucherSponsor=choice(['HOUSEHOLD','PLATFORM']),voucherKind=choice(['FIXED','PERCENT']);
  const voucherFields={code:voucherCodeDoc,kind:voucherKind,value:vnd,maxDiscountVnd:vnd,minimumVnd:vnd,budgetVnd:vnd,useLimit:integer,startsAt:date,endsAt:date};
  const voucherView=obj({...voucherFields,id,householdId:id,sponsor:voucherSponsor});
  const voucherSnapshot=obj({programId:id,code:voucherCodeDoc,sponsor:voucherSponsor,reservedDiscountVnd:vnd,grossVnd:vnd,discountVnd:vnd,customerVnd:vnd});
  const contact=obj({name:{type:'string',minLength:1,maxLength:150},phone:{type:'string',pattern:'^\\+?[0-9][0-9 ()-]{6,30}$'},email:{type:'string',format:'email',nullable:true}},['name','phone']);
  const addonSnapshot=obj({key:text,name:text,quantity:integer,unit_price_vnd:vnd,amount_vnd:vnd});
  const itemFields={kind:choice(['ROOM','SERVICE']),roomId:nilId,serviceId:nilId,offerId:nilId,slotId:nilId,participants:integer,quantity:{type:'number',minimum:0.0001},
    pricingType:choice(['PER_NIGHT','PER_PERSON','PER_GROUP','PER_TRIP','FIXED_PACKAGE','PER_HOUR','PER_UNIT']),isExclusive:{type:'boolean'},checkInDate:{type:'string',format:'date',nullable:true},checkOutDate:{type:'string',format:'date',nullable:true},
    startsAt:date,endsAt:date,unitPriceVnd:vnd,baseAmountVnd:vnd,addonsAmountVnd:vnd,totalVnd:vnd,snapshot:opaque,addons:arr(addonSnapshot)};
  const summary=obj(Object.fromEntries(['receivedVnd','refundedVnd','netReceivedVnd','refundAgreedVnd','refundDueVnd','balanceDueVnd'].map(k=>[k,vnd])));
  const cancellation=obj({id,status:choice(['OPEN','ACCEPTED','WITHDRAWN','CLOSED']),reason:text,createdAt:date,closedAt:nilDate,closedReason:nullableText,resolutionCode:nullableText});
  const sources=choice(['DEMO','SEPAY_SANDBOX','PLATFORM_VERIFIED']);
  const instructions={...obj({mode:choice(['MOCK','SANDBOX','PRODUCTION']),bank:nullableText,accountNumber:nullableText,qrUrl:nullableText,accountLast4:nullableText,holder:nullableText,contentPrefix:text},['mode','bank','accountNumber','qrUrl']),nullable:true};
  const intentFields={id,purpose:choice(['BOOKING_ADVANCE','BOOKING_BALANCE','BOOKING_ADJUSTMENT']),referenceCode:text,requiredVnd:vnd,paidVnd:vnd,expiresAt:date,canApply:{type:'boolean'}};
  const syncStatus={status:choice(['STARTING','HEALTHY','RETRYING','CONFIGURATION_REQUIRED']),lastSuccessAt:nilDate};
  const paymentFields={mode:sources,totalVnd:vnd,appliedVnd:vnd,outstandingVnd:vnd,unappliedVnd:vnd,
    needsReview:{type:'boolean'},canSimulate:{type:'boolean'},
    intents:arr(obj({...intentFields,mode:choice(['STANDARD','FULL']),sandboxQrPng:{type:'string',format:'byte'},paymentQrPng:{type:'string',format:'byte'}},Object.keys(intentFields))),
    transactions:arr(obj({id,intentId:id,receivedVnd:vnd,appliedVnd:vnd,receivedAt:date}))};
  const payment=obj({...paymentFields,reviewUnallocatedVnd:vnd,instructions,sync:obj(syncStatus),adjustment:obj({dueVnd:vnd,totalVnd:vnd,paidVnd:vnd,expiresAt:date})},Object.keys(paymentFields));
  const policyTerms={advancePercent:{...integer,maximum:100},paymentMinutes:{...integer,maximum:1440},
    monthlyFeeVnd:vnd,transactionFeeBps:{type:'integer',minimum:0,maximum:10000},
    agreementMonths:{...integer,maximum:120},effectiveAt:date};
  const financePolicy=obj({id,source:sources,...policyTerms});
  const reservationKind=choice(['REFUND','PAYOUT']);
  const financeReservation=obj({id,code:text,kind:reservationKind,amountVnd:vnd,status:choice(['RESERVED','RELEASED','SPENT']),createdAt:date,releasedAt:nilDate});
  const financeLedger={...obj({source:sources,bookId:id,subjectReference:text,policyId:id,receivedVnd:vnd,
    accounts:obj(Object.fromEntries(financeAccounts.map(account=>[account,vnd]))),
    postings:arr(obj({id,from:choice(['FUNDING_INPUT','DEBT_CONTROL','TREASURY_INPUT',...financeAccounts]),to:choice(['DEBT_CONTROL',...financeAccounts]),
      amountVnd:vnd,reference:text,reason:text,actorId:nilId,createdAt:date})),
    reservations:arr(financeReservation)},['source','bookId','subjectReference','receivedVnd','accounts']),nullable:true};
  const cooperationRevenue=obj(Object.fromEntries(['paidVnd','recognizedVnd','deferredVnd']
    .map(field=>[field,{type:'string',pattern:'^[0-9]+$'}])));
  const cooperationInvoice=obj({claimId:id,months:{type:'integer',enum:[1,3,6,12]},monthlyFeeVnd:vnd,
    amountVnd:vnd,appliedVnd:vnd,expiresAt:date,paidAt:nilDate,status:choice(['PAID','OPEN','EXPIRED']),referenceCode:text,intentId:id,instructions});
  cooperationInvoice.properties.paymentQrPng={type:'string',nullable:true};
  const cooperationDetail=obj({
    householdId:id,source:sources,status:choice(['NOT_ACTIVATED','ACTIVE','EXPIRING','EXPIRED','PAUSED','SUSPENDED','TERMINATED']),
    acceptsBookings:{type:'boolean'},paidThrough:nilDate,policy:{...financePolicy,nullable:true},
    terms:{...obj({id,body:text,effectiveAt:date}),nullable:true},
    agreement:{...obj({id,termsId:id,body:text,acceptedAt:date,endsAt:date}),nullable:true},
    payout:{...obj({bank:text,last4:text,version:{type:'integer',minimum:1,maximum:4294967295},verifiedAt:nilDate,
      holder:text,supplementReason:nullableText,recipient:obj({bank:text,accountNumber:text,holder:text})},['bank','last4','version','verifiedAt']),nullable:true},
    invoices:arr(cooperationInvoice),revenue:cooperationRevenue,
  });
  const cancellationEstimate=obj({guaranteeVnd:vnd,rate:{type:'integer',minimum:0,maximum:100},refundVnd:vnd,compensationVnd:vnd});
  const percent={type:'integer',minimum:0,maximum:100};
  const policyHours={...integer,maximum:720},policyIds={...arr(id),maxItems:100};
  const fulfillmentTerms={standardGuarantee:percent,specialGuarantee:percent,specialServiceIds:policyIds,
    earlyHours:policyHours,middleHours:policyHours,middleRate:percent,lateRate:percent,noShowRate:percent,
    waitMinutes:{...integer,maximum:1440},confirmHours:policyHours,exceptionHours:policyHours,cancellationHours:policyHours};
  const unallocatedRefunds=arr(obj({receiptId:id,receivedAt:date,amountVnd:vnd}));
  const fulfillment=obj({stage:text,actions:arr(text),arrivalAt:nilDate,arrivalMethod:nullableText,
    customerConfirmedAt:nilDate,householdConfirmedAt:nilDate,responseDue:nilDate,completionMethod:nullableText,
    reviewReason:nullableText,noShowReplyDue:nilDate,handledItems:{type:'integer',minimum:0},itemCount:{type:'integer',minimum:0},
    events:arr(obj({id,type:text,itemId:nilId,at:date,note:nullableText,details:{...opaque,nullable:true}})),
    cancellationPreview:{...cancellationEstimate,nullable:true},
    decisions:arr(obj({id,cause:text,basisAt:date,recordedAt:date,refundVnd:vnd,compensationVnd:vnd})),disputes:arr(opaque)});
  fulfillment.properties.unallocatedRefunds=unallocatedRefunds;
  const settlement=obj({id,bookingId:id,version:integer,serviceVnd:vnd,feeBps:{type:'integer',minimum:0,maximum:10000},feeVnd:vnd,
    compensationVnd:vnd,householdVnd:vnd,refundVnd:vnd,debtVnd:vnd,reason:text,evidence:opaque,at:date,actorId:id});
  const orderFields={id,code:text,kind:choice(outboundKind),status:choice(outboundStatus),amountVnd:vnd,source:choice(['DEMO','PLATFORM_VERIFIED']),dueAt:date,createdAt:date,completedAt:nilDate};
  const order=obj({...orderFields,transferredAt:nilDate},Object.keys(orderFields));
  const recipient=obj({bank:text,holder:text,accountNumber:{type:'string',pattern:'^[0-9]{5,32}$'}});
  const recipientFields={version:integer,last4:text,verifiedAt:nilDate};
  const orderLine={bookingId:id,amountVnd:vnd};
  const orderDetailFields={...orderFields,householdId:id,recipientLast4:text,claimedBy:nilId,claimedAt:nilDate,actions:arr(text),
    noTransferAllowed:{type:'boolean'},lines:arr(obj({...orderLine,settlementId:nilId,reservationCode:text,obligationIds:arr(id),
      reservationStatus:choice(['RESERVED','RELEASED','SPENT'])})),events:arr(obj({type:text,actorId:nilId,reason:nullableText,at:date})),
    mockTransfer:{...obj({reference:text,outcome:choice(['TRANSFERRED','FAILED']),amountVnd:vnd,matchesRecipient:{type:'boolean'},at:date}),nullable:true}};
  const orderDetail=obj({...orderDetailFields,recipient,transferContent:text,verifiedTransfer:{...opaque,nullable:true}},Object.keys(orderDetailFields));
  const refundFields={refundVnd:vnd,refundPaidVnd:vnd,refundUnfundedVnd:vnd,refundReasons:arr(text),
    refundRecipient:{...obj(recipientFields),nullable:true},orders:arr(order)};
  const outbound=obj({...refundFields,settlement:{...settlement,nullable:true},
    pendingVnd:vnd,disputedVnd:vnd,payoutDueVnd:vnd,payoutReservedVnd:vnd,payoutSentVnd:vnd,debtVnd:vnd,refundDueVnd:vnd,platformRefundUnfundedVnd:vnd},Object.keys(refundFields));
  const notification=obj({id,type:text,title:text,body:text,navigation:opaque,createdAt:date,readAt:nilDate});
  const localDate={type:'string',format:'date'},decimalVnd={type:'string',pattern:'^-?[0-9]+$'},count={type:'integer',minimum:0};
  const reportingMoney={...Object.fromEntries(moneyFields.map(name=>[name,decimalVnd])),bookingCount:count,cancelledCount:count,disputedCount:count};
  const expenseEvent=choice(['PAID','VOID']),expenseCategory=choice(platformExpenseKinds);
  const expenseFields={category:expenseCategory,description:text,evidence:text,amountVnd:vnd,incurredAt:date};
  const platformExpense=obj({...expenseFields,source:sources,id,amountVnd:decimalVnd,createdAt:date,actorId:id,paidAt:nilDate,voidedAt:nilDate,
    events:arr(obj({kind:expenseEvent,reason:text,actorId:id,at:date}))});
  const productQuoteInput={productId:id,quantityMinor:{type:'integer',minimum:1,maximum:1_000_000_000_000}};
  const productLine={...productQuoteInput,title:text,householdTitle:text,pickup:opaque,unit:text,unitPriceVnd:vnd,totalVnd:vnd,imageUrl:text};
  const bookingFields={orderKind:choice(['SERVICE','PRODUCT']),id,code:text,householdId:id,customerId:nilId,status:choice(statuses),displayStatus:choice([...statuses,'CANCEL_REQUESTED']),pendingCancellation:{...cancellation,nullable:true},source:choice(['ONLINE','OFFLINE','CUSTOM_PROPOSAL']),contact,totalVnd:vnd,firstStartsAt:nilDate,lastEndsAt:nilDate,
    holdExpiresAt:nilDate,confirmedAt:nilDate,closedAt:nilDate,closedReason:nullableText,createdAt:date,summary,token};
  const booking=obj({...bookingFields,accountLinked:{type:"boolean"},linkExpiresAt:date,referenceCode:text,offlineChannel:text,viaZalo:{type:'boolean'},paymentMethod:choice(['AT_HOUSEHOLD']),paymentStage:choice(['AWAITING_HOST','AWAITING_ADVANCE','AWAITING_BALANCE','PAID','CLOSED']),
    paymentOverview:obj({mode:sources,appliedVnd:vnd,dueVnd:vnd,expiresAt:nilDate}),paymentFullOnly:{type:'boolean'},fulfillmentStage:text,customerActionRequired:{type:'boolean'},
    financeStatus:obj({service:text,payment:text,settlement:text,dispute:text,refund:text,payout:text,refundAmountVnd:vnd,refundPaidVnd:vnd},
      ['service','payment','settlement','dispute','refund','refundAmountVnd','refundPaidVnd']),
    productPreview:opaque,firstItemTitle:{...text,nullable:true},householdTitle:{...text,nullable:true},hasReview:{type:'boolean'},
  },[...Object.keys(bookingFields),'referenceCode']);
  const entryFields={id,bookingId:id,householdId:id,type:choice(['RECEIPT','REFUND','REFUND_AGREEMENT','REFUND_ADJUSTMENT','OTHER_INCOME','EXPENSE']),amountVnd:{type:'integer'},
    paymentMethod:nullableText,receiptPurpose:nullableText,agreementId:nilId,reversesEntryId:nilId,occurredAt:date,note:text,externalReference:nullableText,createdAt:date,hasEvidence:{type:'boolean'}};
  const entry=obj({...entryFields,source:text,reversed:{type:'boolean'},customerName:nullableText,recordedByName:nullableText},Object.keys(entryFields));
  const moderationStatus=choice(['PENDING','APPROVED','REJECTED','HIDDEN']);
  const publicReply={...obj({comment:text,createdAt:date}),nullable:true};
  const review=obj({id,bookingId:id,householdId:id,rating:{type:'integer',minimum:1,maximum:5},comment:text,hiddenAt:nilDate,hiddenReason:nullableText,createdAt:date,token,
    moderationStatus,moderationReason:nullableText,moderatedAt:nilDate,version:integer,
    reply:{...obj({comment:text,status:moderationStatus,createdAt:date,moderationReason:nullableText,moderatedAt:nilDate}),nullable:true}});
  const detail={booking,activeProposal:obj({id,requestId:id}),refundableProductReceipts:unallocatedRefunds,productItems:arr(obj({...productLine,id,pickedUpAt:nilDate},[...Object.keys(productLine).filter(k=>k!=='imageUrl'),'id','pickedUpAt'])),allowedActions:arr(choice(['requestCancellation','withdrawCancellation','confirmCancellation','confirm','reject','cancel','complete','requestChange','proposeChange','proposeSupplement','enableBankTransfer','payHeldRoom'])),cancellations:arr(cancellation),serverNow:date,items:arr(obj({...itemFields,id,outcome:choice(['UNRESOLVED','SERVED','PARTIALLY_SERVED','NOT_SERVED'])})),entries:arr(entry),review:{...review,nullable:true},terms:opaque,
    history:arr(obj({from:nullableText,to:choice(statuses),actorType:choice(['CUSTOMER','HOUSEHOLD','SYSTEM']),reason:nullableText,createdAt:date})),replayed:{type:'boolean'},entry,payment,financeLedgerEnabled:{type:'boolean'},fulfillment,outbound,complaintId:id};
  const paged=item=>obj({items:arr(item),total:{type:'integer',minimum:0},page:integer,pageSize:{...integer,maximum:100}});
  const quoteFields={householdId:id,householdTitle:text,items:arr(obj({...itemFields,usages:arr(obj({assignmentId:id,quantity:integer,snapshot:opaque}))})),
    totalVnd:vnd,firstStartsAt:date,lastEndsAt:date,timeZone:choice(['Asia/Ho_Chi_Minh']),token};
  const schemas={
    DemoBookingTransfer:obj({amountVnd:{...vnd,description:'Positive simulated VND amount.'},idempotencyKey:key}),
    DemoFinanceLedger:successSchema(obj({source:choice(['DEMO','SEPAY_SANDBOX','PLATFORM_VERIFIED','HOUSEHOLD_MANUAL']),ledger:financeLedger})),
    DemoFinanceReserve:obj({kind:reservationKind,amountVnd:{...vnd,minimum:1},idempotencyKey:{...key,minLength:8}}),
    DemoFinanceReservationResult:successSchema(obj({reservation:financeReservation,replayed:{type:'boolean'}})),
    DemoFinancePolicyInput:obj(policyTerms),DemoFinancePolicy:successSchema(financePolicy),
    DemoFinancePolicies:successSchema(obj({items:arr(financePolicy)})),
    ProviderPaymentAttempt:obj({mode:choice(['STANDARD','FULL']),idempotencyKey:key}),
    ProviderPaymentAttemptResult:successSchema(obj({intentId:id,amountVnd:vnd,referenceCode:text,expiresAt:date,instructions})),
    SePayWebhookEvent:{type:'object',required:['id','transferType','accountNumber','transferAmount','referenceCode','transactionDate'],
      properties:{id:{oneOf:[integer,text]},transferType:choice(['in']),accountNumber:text,transferAmount:vnd,
        referenceCode:text,transactionDate:text,content:text,code:nullableText}},
    SePayProductionWebhookEvent:{type:'object',required:['id','gateway','transferType','accountNumber','transferAmount','transactionDate'],
      properties:{id:{oneOf:[{type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER},text]},gateway:text,transferType:choice(['in','out']),accountNumber:text,transferAmount:vnd,referenceCode:nullableText,transactionDate:text,content:nullableText,code:nullableText}},
    ProviderReceipts:successSchema(obj({source:sources,cooperationEnabled:{type:'boolean'},voucherEnabled:{type:'boolean'},outboundEnabled:{type:'boolean'},sync:obj({...syncStatus,mode:choice(['POLLING']),exceptions:arr(obj({reason:text,count:integer})),policyReady:{type:'boolean'},fulfillmentReady:{type:'boolean'},webhookEnabled:{type:'boolean'},webhooks:arr(obj({status:choice(['PENDING','VERIFIED','REVIEW']),count:integer})),webhookReview:arr(obj({webhookId:text,bankReference:nullableText,amountVnd:vnd,receivedAt:date,status:choice(['PENDING','REVIEW']),reason:nullableText,transactionId:nullableText}))},[...Object.keys(syncStatus),'mode','exceptions']),nextBefore:nilId,items:arr(obj({id,provider:text,transactionId:text,
      bankReference:nullableText,paymentCode:nullableText,receivedVnd:vnd,appliedVnd:vnd,disposition:text,receivedAt:date,bookingId:nilId,subjectName:nullableText,purpose:nullableText}))},['source','cooperationEnabled','nextBefore','items'])),
    ReceiptNote:obj({note:{type:'string',minLength:5,maxLength:2000},idempotencyKey:{type:'string',format:'uuid'}}),
    ReceiptNoteSaved:successSchema(obj({replayed:{type:'boolean'}})),
    ReceiptNotes:successSchema(obj({items:arr(obj({id,at:date,author:nullableText,note:text})),nextBefore:nilId,canReview:{type:'boolean'}})),
    MockSettlementInput:obj({idempotencyKey:key,reason,itemAwards:{...arr(obj({itemId:id,amountVnd:vnd,reason})),maxItems:20}},['idempotencyKey','reason']),
    MockSettlementResult:successSchema(obj({settlement,replayed:{type:'boolean'}})),
    MockSettlementQueue:successSchema(obj({source:sources,items:arr(obj({id,householdId:id,status:text,totalVnd:vnd,canBatch:{type:'boolean'}})),nextBefore:nilId})),
    MockOutboundBalanceQueue:successSchema(obj({source:sources,items:arr(obj({id,householdId:id,status:text,amountVnd:vnd,basis:nullableText,reviewedBy:nilId,dueAt:nilDate})),nextBefore:nilId})),
    MockOutboundHousehold:successSchema(obj({source:choice(['DEMO','PLATFORM_VERIFIED']),asOf:date,from:{...localDate,nullable:true},to:{...localDate,nullable:true},
      nextBefore:nilId,nextPayoutReviewAt:nilDate,payoutAccount:{...obj({bank:text,last4:text,verified:{type:'boolean'}}),nullable:true},
      ...Object.fromEntries(['pendingServiceVnd','pendingSettlementVnd','payoutDueVnd',
      'payoutReservedVnd','payoutSentVnd','disputedVnd','feeVnd','debtVnd'].map(field=>[field,{type:'string',pattern:'^[0-9]+$'}])),
      orders:arr(obj({...orderFields,lines:arr(obj({...orderLine,grossVnd:vnd,feeVnd:vnd,adjustmentVnd:{type:'integer'},offsetVnd:vnd,receivedVnd:vnd}))}))})),
    MockRefundRecipientInput:recipient,MockRefundRecipientResult:successSchema(obj(recipientFields)),
    MockRefundRecipientDetails:successSchema(obj({...recipientFields,recipient})),
    MockRefundRecipientVerify:obj({version:integer,last4:{type:'string',pattern:'^[0-9]{4}$'},reason}),
    MockOutboundCreate:obj({kind:choice(outboundKind),bookingIds:{...arr(id),minItems:1,maxItems:20},idempotencyKey:key,
      expectedLines:{...arr(obj({bookingId:id,settlementId:id,amountVnd:vnd})),minItems:1,maxItems:20},
      expectedAmountVnd:vnd,recipientVersion:integer},['kind','bookingIds','idempotencyKey']),
    MockOutboundResult:successSchema(obj({order:orderDetail,replayed:{type:'boolean'}},['order'])),
    MockOutboundQueue:successSchema(obj({source:sources,items:arr(obj({...orderFields,householdId:id,recipientLast4:text,claimedBy:nilId,basis:nullableText})),nextBefore:nilId})),
    MockOutboundEmpty:obj({}),MockOutboundReason:obj({reason}),
    MockOutboundVerify:obj({finding:choice(['NOTE','NO_TRANSFER']),reason}),
    FinanceDashboard:successSchema(obj({source:sources,from:localDate,to:localDate,asOf:date,period:obj(reportingMoney),
      reconciliation:{...obj({openingVnd:decimalVnd,inboundVnd:decimalVnd,outboundVnd:decimalVnd,closingVnd:decimalVnd,differenceVnd:decimalVnd}),nullable:true},
      series:arr(obj({day:localDate,...reportingMoney})),balances:{type:'object',additionalProperties:decimalVnd},
      expenses:arr(obj({category:expenseCategory,recognizedVnd:decimalVnd,paidVnd:decimalVnd})),bookingKinds:arr(obj({kind:text,amountVnd:decimalVnd})),
      actions:arr(obj({kind:choice(outboundKind),status:choice(outboundStatus),count,overdue:count})),disputes:count,fulfillmentReviews:count,
      includesPlatformExpenses:{type:'boolean'}})),
    PlatformExpenseCreate:obj({...expenseFields,source:sources,idempotencyKey:key},[...Object.keys(expenseFields),'idempotencyKey']),
    PlatformExpenseAction:obj({kind:expenseEvent,reason}),PlatformExpense:successSchema(platformExpense),
    PlatformExpenseList:successSchema(obj({source:sources,items:arr(platformExpense),nextBefore:nilId})),
    FinanceStatement:successSchema(obj({reference:text,source:sources,asOf:date,subject:text,label:text,
      rows:arr(obj({kind:text,kindLabel:text,reference:text,at:date,timeLabel:text,basisAt:date,reconciledAt:nilDate,status:text,
        amountVnd:decimalVnd,appliedVnd:decimalVnd},['kind','kindLabel','reference','at','timeLabel','status','amountVnd']))})),
    FinanceVoucherInvite:obj(voucherFields),FinanceVoucherPlatform:obj({...voucherFields,householdId:id}),
    FinanceVoucher:successSchema(voucherView),FinanceVouchers:successSchema(obj({items:arr(voucherView),householdOnly:{type:'boolean'}},['items'])),
    FulfillmentPolicyVersions:successSchema(obj({currentId:nilId,items:arr(obj({id,effectiveAt:date,terms:opaque}))})),
    MockOutboundRecord:{oneOf:[obj({reference:{type:'string',pattern:'^[A-Za-z0-9_-]{8,80}$'},outcome:choice(['MATCH','FAIL','SHORT','EXCESS','WRONG_RECIPIENT'])}),
      obj({transactionId:{type:'string',format:'uuid'},confirmedRecipient:{type:'boolean',enum:[true]}})]},
    MockDebtClaim:successSchema(obj({intentId:id,referenceCode:text,amountVnd:vnd,receivedVnd:vnd,expiresAt:date,instructions})),
    MockDebtConsent:obj({earningBookingId:id,amountVnd:vnd,reason}),MockDebtConsentResult:successSchema(obj({consentId:id})),
    MockDebtConsentAction:obj({earningBookingId:id,reason,action:choice(['DECLINE','REVOKE','REPORT'])},['reason','action']),
    MockDebtConsentActionResult:successSchema(obj({status:choice(['DECLINE','REVOKE','REPORT']),replayed:{type:'boolean'}})),
    MockDebtConsents:successSchema(obj({items:arr(obj({id,earningBookingId:id,amountVnd:vnd,usedAt:nilDate,
      status:choice(['ACTIVE','USED','REVOKED','DECLINED','REPORTED'])}))})),
    MockDebtOffset:obj({earningBookingId:id}),MockDebtReserve:obj({amountVnd:vnd,reason,idempotencyKey:key,responsibility:choice(['HOUSEHOLD','PLATFORM'])},['amountVnd','reason','idempotencyKey']),
    MockDebtActionResult:successSchema(obj({amountVnd:vnd,replayed:{type:'boolean'}})),
    ProviderReconcileInput:obj({transactionId:{type:'string',format:'uuid'}}),
    ProviderReceiptResult:successSchema(obj({receiptId:id,applied:vnd,disposition:text,replayed:{type:'boolean'}})),
    CooperationTermsInput:obj({body:{type:'string',minLength:30,maxLength:12000},effectiveAt:date}),
    CooperationAcceptInput:obj({termsId:id}),
    CooperationPayoutInput:obj({bank:text,accountNumber:{type:'string',pattern:'^[0-9]{5,32}$'},holder:text}),
    CooperationVerifyInput:obj({version:integer,last4:{type:'string',pattern:'^[0-9]{4}$'}}),
    CooperationSupplementInput:obj({version:integer,last4:{type:'string',pattern:'^[0-9]{4}$'},reason}),
    PayoutVerificationQueue:successSchema(obj({total:count,nextBefore:nilId,items:arr(obj({householdId:id,name:text,bank:text,last4:text}))})),
    CooperationOperationInput:obj({operation:choice(['NORMAL','PAUSED','SUSPENDED','TERMINATED']),reason:text}),
    CooperationInvoiceInput:obj({months:{type:'integer',enum:[1,3,6,12]},idempotencyKey:{...key,maxLength:64}}),
    CooperationInvoiceResult:successSchema(cooperationInvoice),
    CooperationDetail:successSchema(cooperationDetail),
    CooperationQueue:successSchema(obj({items:arr(obj({id,title:text,status:text,renewalAt:nilDate,paidThrough:nilDate})),nextBefore:nilId,asOf:date})),
    CooperationRevenue:successSchema(cooperationRevenue),
    CooperationRecognition:successSchema(obj({updated:{type:'integer',minimum:0},revenue:cooperationRevenue})),
    CooperationTermsResult:successSchema(obj({id,effectiveAt:date})),
    FulfillmentEmpty:obj({}),FulfillmentCheckIn:obj({code:{type:'string',pattern:'^[0-9]{8}$'}}),
    FulfillmentCode:successSchema(obj({code:{type:'string',pattern:'^[0-9]{8}$'},expiresAt:date})),
    FulfillmentNote:obj({note:{type:'string',minLength:5,maxLength:2000},itemId:id,idempotencyKey:key},['note','idempotencyKey']),
    FulfillmentOutcomes:obj({items:{...arr({oneOf:[
      obj({id,outcome:choice(['SERVED'])}),
      obj({id,outcome:choice(['PARTIALLY_SERVED','NOT_SERVED']),reason:choice(['WEATHER','PROVIDER_FAILURE','CUSTOMER_LEFT','OTHER']),
        detail:obj({reason:text,served:text,unserved:text})}),
    ]}),minItems:1,maxItems:20}}),
    FulfillmentReview:obj({decision:choice(['VERIFY_ARRIVAL','CONFIRM_SERVICE','ACCEPT_NO_SHOW','DECLINE_NO_SHOW']),reason:text}),
    FulfillmentDispute:obj({kind:choice(['SERVICE','NO_SHOW','CANCELLATION','PAYMENT','OTHER']),subject:text,
      description:text,requestedResolution:text,itemId:id,idempotencyKey:key},['kind','subject','description','requestedResolution','idempotencyKey']),
    FulfillmentDisputeReply:obj({complaintId:id,note:text,idempotencyKey:key}),
    FulfillmentUnallocatedRefund:obj({receiptId:id,reason:text}),
    FulfillmentDisputeResolve:obj({complaintId:id,decision:choice(['RESTORE','FULL_REFUND','PARTIAL_REFUND']),reason:text,refundVnd:vnd,responsibility:choice(['HOUSEHOLD','PLATFORM'])},
      ['complaintId','decision','reason']),
    FulfillmentPolicy:obj({effectiveAt:date,terms:obj({...fulfillmentTerms,specialCategoryIds:policyIds,
      refundBusinessDays:{...integer,maximum:30},payoutBusinessDays:{...integer,maximum:30}},Object.keys(fulfillmentTerms))}),
    FulfillmentQueue:successSchema(obj({items:arr(obj({bookingId:id,householdId:id,reason:text,openedAt:date,totalVnd:vnd}))})),
    ProductPurchaseQuote:obj(productQuoteInput),
    ProductPurchaseCheckout:obj({...productQuoteInput,contact,note:{type:'string',maxLength:1000},expectedQuoteToken:token,
      idempotencyKey:key,paymentMethod:choice(['BANK_TRANSFER','AT_HOUSEHOLD'])},[...Object.keys(productQuoteInput),'contact','expectedQuoteToken','idempotencyKey','paymentMethod']),
    ProductPurchaseQuoteResponse:successSchema(obj({quote:opaque})),
    BookingCart:obj({...cart,voucherCode:voucherCodeDoc,paymentMethod:choice(['BANK_TRANSFER','AT_HOUSEHOLD'])},Object.keys(cart)),BookingHold:obj({...cart,contact,expectedQuoteToken:token,idempotencyKey:key,voucherCode:voucherCodeDoc,paymentMethod:choice(['BANK_TRANSFER','AT_HOUSEHOLD']),paymentMode:choice(['ADVANCE','FULL'])},[...Object.keys(cart),'contact','expectedQuoteToken','idempotencyKey']),BookingCommand:obj({expectedToken:token,reason}),BookingCancellationCommand:obj({expectedToken:token,idempotencyKey:key,reason}),
    OfflineBookingQuote:obj({items:hostItems}),
    ReceiveOrder:obj({code:text,password:{type:'string',format:'password',writeOnly:true}}),
    OrderLinked:successSchema(obj({bookingId:id})),
    LinkIssued:successSchema(obj({code:text,expiresAt:date})),
    LinkRevoked:successSchema(obj({revoked:{type:'boolean'}})),
    OfflineBookingCreate:obj({items:hostItems,contact,channel:choice(offlineChannels),agreementNote:reason,expectedQuoteToken:token,idempotencyKey:key,paymentMethod:choice(['CASH','BANK_TRANSFER']),initialReceipt:obj({amountVnd:{type:'integer',minimum:1},confirmed:{type:'boolean',enum:[true]},externalReference:text},['amountVnd','confirmed'])},['items','contact','expectedQuoteToken','idempotencyKey']),
    OfflineBookingQuoteResponse:successSchema(obj({quote:obj(quoteFields)})),
    BookingNotifications:successSchema(obj({...paged(notification).properties,unreadCount:{type:'integer',minimum:0}})),BookingNotification:successSchema(obj({notification})),
    NotificationsReadAll:successSchema(obj({unreadCount:{type:'integer',minimum:0}})),
    BookingQuoteResponse:successSchema(obj({quote:obj({...quoteFields,canHold:{type:'boolean'},holdExpiresAt:nilDate,holdPolicyVersion:nullableText,holdUnavailableReason:nullableText,serverNow:date,
      instant:obj({advanceVnd:vnd,fullVnd:vnd,paymentMinutes:{type:'number',minimum:0,maximum:15}}),voucher:voucherSnapshot,voucherEligible:{type:'boolean'},paymentMethod:choice(['BANK_TRANSFER','AT_HOUSEHOLD']),paymentMethodOptions:arr(choice(['BANK_TRANSFER','AT_HOUSEHOLD'])),bankTransferAvailable:{type:'boolean'},bankTransferReason:{type:'string',enum:['NO_PAYMENT_REQUIRED','UNCONFIGURED','SYNC_UNAVAILABLE','POLICY_UNAVAILABLE',null],nullable:true},paymentUnavailable:{type:'boolean'},paymentFullOnly:{type:'boolean'},directConfirmation:{type:'boolean'}},[...Object.keys(quoteFields),'canHold','holdExpiresAt','holdPolicyVersion','holdUnavailableReason','serverNow'])})),
    BookingDetail:successSchema(obj(detail,['booking','items','entries','review','terms','history','cancellations','serverNow','allowedActions'])),BookingList:successSchema(paged(booking)),
    BookingFinancialEntry:obj({expectedToken:token,idempotencyKey:key,type:choice(['RECEIPT','REFUND_AGREEMENT','REFUND_ADJUSTMENT','REFUND']),amountVnd:{type:'integer',minimum:-999999999999999,maximum:999999999999999,description:'Nonzero; negative only for REFUND_ADJUSTMENT.'},
      paymentMethod:{type:'string',enum:['CASH','BANK_TRANSFER','OTHER',null],nullable:true},receiptPurpose:{type:'string',enum:['DEPOSIT','BALANCE',null],nullable:true},agreementId:nilId,
      occurredAt:date,note:reason,externalReference:{type:'string',maxLength:150,nullable:true}},['expectedToken','idempotencyKey','type','amountVnd','occurredAt','note']),
    BookingReversal:obj({expectedToken:token,idempotencyKey:key,occurredAt:date,note:reason}),BookingLedger:successSchema(paged(entry)),
    BookingReviewCreate:obj({rating:{type:'integer',minimum:1,maximum:5},comment:{type:'string',minLength:1,maxLength:4000}}),
    BookingReviewReply:obj({expectedToken:token,comment:{type:'string',minLength:1,maxLength:4000}}),
    BookingReviewModerate:{oneOf:[obj({expectedToken:token,reason,target:choice(['REVIEW','REPLY']),decision:choice(['APPROVED','REJECTED','HIDDEN'])}),obj({expectedToken:token,reason,hidden:{type:'boolean'}})]},BookingReviewResponse:successSchema(obj({review,replayed:{type:'boolean'}},['review'])),
    BookingReviews:successSchema(obj({...paged(review).properties,averageRating:{type:'number',minimum:1,maximum:5,nullable:true}})),
    PublicBookingReviews:successSchema(obj({...paged(obj({id,rating:{type:'integer',minimum:1,maximum:5},comment:text,createdAt:date,reply:publicReply})).properties,averageRating:{type:'number',minimum:1,maximum:5,nullable:true}})),
  };
  const paging=['page','pageSize'].map(name=>({name,in:'query',schema:{...integer,maximum:name==='page'?100000:100,default:name==='page'?1:20}}));
  const param=name=>({name,in:'path',required:true,schema:id});
  const householdFilter={name:'householdId',in:'query',schema:id};
  const op=(operationId,summary,response,{body,parameters=[],status=200,publicRoute=false}={})=>({operationId,summary,tags:['Bookings'],security:publicRoute?[]:[{BearerAuth:[]}],parameters,
    ...(body?{requestBody:{required:true,content:{'application/json':{schema:r(body)}}}}:{}),responses:{[status]:jsonResponse('Success; Cache-Control: no-store',r(response)),default:{$ref:'#/components/responses/ApiError'}}});
  const rangeFilters=[{name:'paymentStatus',in:'query',schema:choice(['PAID','PARTIAL','UNPAID'])},{name:'orderKind',in:'query',schema:choice(['SERVICE','PRODUCT'])},{name:'from',in:'query',schema:date},{name:'to',in:'query',schema:date},{name:'source',in:'query',schema:choice(['ONLINE','OFFLINE','CUSTOM_PROPOSAL'])},
    {name:'sort',in:'query',schema:choice(bookingSorts),description:'HOLD_EXPIRY ưu tiên đơn giữ chỗ còn hạn gần nhất; START_TIME xếp theo giờ bắt đầu tăng dần. ACTION ưu tiên yêu cầu hủy và đơn sắp hết hạn.'},
    {name:'needsHostResponse',in:'query',schema:choice(['true']),description:'Chỉ trả đơn giữ chỗ đang cần hộ phản hồi.'}];
  const paths={
    '/api/v1/bookings/products/quote':{post:op('product-purchase-quote','Báo giá sản phẩm và kiểm tra tồn kho','ProductPurchaseQuoteResponse',{body:'ProductPurchaseQuote'})},
    '/api/v1/bookings/products':{post:op('product-purchase-checkout','Đặt mua sản phẩm nhận tại hộ','BookingDetail',{body:'ProductPurchaseCheckout',status:201})},
    '/api/v1/bookings/quote':{post:op('booking-quote','Báo giá và kiểm tra toàn bộ giỏ; không giữ chỗ','BookingQuoteResponse',{body:'BookingCart'})},
    '/api/v1/bookings':{get:op('booking-mine','Booking khách đã đặt, bao gồm khách có vai trò HOUSEHOLD','BookingList',{parameters:[...paging,...rangeFilters,householdFilter,{name:'q',in:'query',schema:{type:'string',maxLength:100}},{name:'status',in:'query',schema:choice([...statuses,'CANCEL_REQUESTED'])}]}),
      post:op('booking-hold','Giữ chỗ tối đa 24 giờ, kết thúc trước sử dụng 2 giờ, cần ít nhất 30 phút phản hồi; chấp nhận báo giá và khóa chống trùng; idempotencyKey cố định khi thử lại','BookingDetail',{body:'BookingHold',status:201})},
  };
  for(const [base,name]of [['/bookings','customer'],['/households/me/bookings','host'],['/admin/bookings','admin']]){
    if(name!=='customer')paths[`/api/v1${base}`]={get:op(`booking-list-${name}`,'Danh sách booking theo quyền; quản trị chỉ đọc','BookingList',{parameters:[...paging,...rangeFilters,householdFilter,{name:'q',in:'query',schema:{type:'string',maxLength:100}},{name:'status',in:'query',schema:choice([...statuses,'CANCEL_REQUESTED'])}]})};
    paths[`/api/v1${base}/{bookingId}`]={get:op(`booking-detail-${name}`,'Booking, các hạng mục, điều kiện chốt, lịch sử, sổ tiền và review','BookingDetail',{parameters:[param('bookingId')]})};
  }
  paths['/api/v1/bookings/receive-order']={post:op('receive-order','Nhận đơn bằng mã dùng một lần và xác thực lại','OrderLinked',{body:'ReceiveOrder'})};
  for(const action of ['issue','revoke'])paths[`/api/v1/households/me/bookings/{bookingId}/link/${action}`]={post:op('order-link-'+action,action==='issue'?'Cấp mã mới trong 24 giờ và vô hiệu mã cũ':'Thu hồi mã nhận đơn',action==='issue'?'LinkIssued':'LinkRevoked',{parameters:[param('bookingId')]})};
  paths['/api/v1/households/me/bookings/offline/quote']={post:op('booking-offline-quote','Chủ hộ kiểm tra sức chứa và giá đang áp dụng; chưa giữ chỗ','OfflineBookingQuoteResponse',{body:'OfflineBookingQuote'})};
  paths['/api/v1/households/me/bookings/offline']={post:op('booking-offline-record','Hộ tự ghi đơn đã xác nhận, tùy chọn ghi thu thực tế','BookingDetail',{body:'OfflineBookingCreate',status:201})};
  for(const action of ['confirm','reject','cancel','complete'])paths[`/api/v1${action==='cancel'?'/bookings':'/households/me/bookings'}/{bookingId}/${action}`]={post:op(`booking-${action}`,`${action}: kiểm tra trạng thái, quyền, thời điểm và expectedToken`,'BookingDetail',{body:'BookingCommand',parameters:[param('bookingId')]})};
  paths['/api/v1/households/me/bookings/{bookingId}/cancel']={post:op('booking-host-cancel','Hộ chủ động hủy trước giờ sử dụng, khi chưa có yêu cầu hủy đang mở','BookingDetail',{body:'BookingCommand',parameters:[param('bookingId')]})};
  paths['/api/v1/bookings/{bookingId}/cancel'].post.summary='Legacy: khách nhận CANCELLATION_REQUEST_REQUIRED; dùng cancellation-requests';
  paths['/api/v1/bookings/{bookingId}/cancel'].post.deprecated=true;
  paths['/api/v1/bookings/{bookingId}/cancellation-requests']={post:op('booking-cancellation-request','Gửi yêu cầu hủy; giữ cam kết cho đến khi hộ xác nhận. Không kéo dài hạn đơn PENDING.','BookingDetail',{body:'BookingCancellationCommand',parameters:[param('bookingId')],status:201})};
  for(const [base,action] of [['bookings','withdraw'],['households/me/bookings','confirm']])paths[`/api/v1/${base}/{bookingId}/cancellation-requests/{requestId}/${action}`]={post:op(`booking-cancellation-${action}`,'Rút yêu cầu hoặc hộ xác nhận hủy; idempotent, kiểm token và cam kết gốc','BookingDetail',{body:'BookingCancellationCommand',parameters:[param('bookingId'),param('requestId')]})};
  paths['/api/v1/notifications']={get:op('booking-notifications','Thông báo riêng của tài khoản hiện tại','BookingNotifications',{parameters:[...paging,{name:'unreadOnly',in:'query',schema:choice(['true','false'])},{name:'group',in:'query',schema:choice(notificationGroups)}]})};
  paths['/api/v1/notifications/read-all']={post:op('booking-notifications-read-all','Đánh dấu tất cả thông báo của tài khoản hiện tại đã đọc','NotificationsReadAll')};
  paths['/api/v1/notifications/{notificationId}/read']={post:op('booking-notification-read','Đánh dấu thông báo của chính tài khoản là đã đọc','BookingNotification',{parameters:[param('notificationId')]})};
  paths['/api/v1/households/me/bookings/{bookingId}/financial-entries']={post:op('booking-entry','Ghi thu tiền, thỏa thuận hoàn (không phải thực chi) hoặc thực hoàn; chỉ chủ hộ','BookingDetail',{body:'BookingFinancialEntry',parameters:[param('bookingId')],status:201})};
  paths['/api/v1/households/me/bookings/{bookingId}/financial-entries/{entryId}/reverse']={post:op('booking-reversal','Đảo dòng thu/hoàn bằng bút toán mới; không xóa lịch sử','BookingDetail',{body:'BookingReversal',parameters:[param('bookingId'),param('entryId')],status:201})};
  const imageParams=[param('bookingId'),param('entryId')],binary={schema:{type:'string',format:'binary'}};
  const financialEvidence={tags:['Bookings'],security:[{BearerAuth:[]}],parameters:imageParams};
  const imageError={$ref:'#/components/responses/ApiError'};
  paths['/api/v1/bookings/{bookingId}/financial-entries/{entryId}/image']={get:{
    ...financialEvidence,operationId:'booking-entry-image-read',summary:'Xem ảnh thu hoặc hoàn tiền của đơn được phép truy cập',
    responses:{200:{description:'Ảnh riêng tư',content:{'image/webp':binary}},default:imageError}}};
  paths['/api/v1/households/me/bookings/{bookingId}/financial-entries/{entryId}/image']={post:{
    ...financialEvidence,operationId:'booking-entry-image-attach',summary:'Hộ gắn ảnh vào khoản đã thu hoặc đã hoàn',
    requestBody:{required:true,content:{'application/octet-stream':binary}},
    responses:{201:jsonResponse('Đã gắn ảnh',successSchema(obj({hasEvidence:{type:'boolean'}}))),default:imageError}}};
  for(const base of ['households/me','admin'])paths[`/api/v1/${base}/financial-entries`]={get:op(`booking-ledger-${base.replace('/','-')}`,'Sổ tiền theo quyền, phân trang','BookingLedger',{parameters:[...paging,householdFilter,{name:'bookingId',in:'query',schema:id},{name:'movement',in:'query',schema:choice(['RECEIPT','REFUND'])}]})};
  const reviewFilters=[{name:'moderationStatus',in:'query',schema:moderationStatus},{name:'target',in:'query',schema:choice(['REVIEW','REPLY'])}];
  paths['/api/v1/bookings/{bookingId}/review']={post:op('booking-review','Khách đánh giá booking hoàn thành; chờ Admin duyệt trước khi công khai','BookingReviewResponse',{body:'BookingReviewCreate',parameters:[param('bookingId')],status:201})};
  paths['/api/v1/households/me/reviews']={get:op('host-booking-reviews','Đánh giá thuộc hộ và trạng thái kiểm duyệt của đánh giá, phản hồi','BookingReviews',{parameters:[...paging,householdFilter,...reviewFilters]})};
  paths['/api/v1/households/me/reviews/{reviewId}/reply']={put:op('host-booking-review-reply','Hộ trả lời đánh giá đã được duyệt; gửi mới hoặc sửa đều chờ Admin duyệt lại','BookingReviewResponse',{body:'BookingReviewReply',parameters:[param('reviewId')]})};
  paths['/api/v1/public/households/{householdId}/reviews']={get:op('public-booking-reviews','Chỉ đánh giá và phản hồi đã được Admin duyệt; điểm trung bình không tính đánh giá chưa công khai','PublicBookingReviews',{publicRoute:true,parameters:[param('householdId'),...paging,...reviewFilters]})};
  paths['/api/v1/admin/reviews']={get:op('admin-booking-reviews','Hàng đợi kiểm duyệt đánh giá và phản hồi, lọc theo đối tượng và trạng thái','BookingReviews',{parameters:[...paging,householdFilter,...reviewFilters]})};
  paths['/api/v1/admin/reviews/{reviewId}']={patch:op('admin-booking-review-moderate','Duyệt, từ chối, ẩn hoặc khôi phục từng đánh giá/phản hồi; bắt buộc lý do, token và audit','BookingReviewResponse',{body:'BookingReviewModerate',parameters:[param('reviewId')]})};
  paths['/api/v1/admin/bookings/{bookingId}/demo-payments/{intentId}']={post:op('admin-demo-booking-transfer','Ghi tiền vào mô phỏng trên môi trường kiểm thử cô lập, chống ghi trùng theo mã yêu cầu','BookingDetail',{body:'DemoBookingTransfer',parameters:[param('bookingId'),param('intentId')]})};
  const adminLedger='/api/v1/admin/bookings/{bookingId}/finance-ledger';
  paths[adminLedger]={get:op('admin-demo-finance-ledger','Sổ đối ứng của đơn trong môi trường demo','DemoFinanceLedger',{parameters:[param('bookingId')]})};
  paths['/api/v1/households/me/bookings/{bookingId}/finance-ledger']={get:op('host-demo-finance-ledger','Tổng hợp sổ mô phỏng của đơn thuộc hộ','DemoFinanceLedger',{parameters:[param('bookingId')]})};
  paths[`${adminLedger}/sync-demo`]={post:op('admin-sync-demo-finance','Đồng bộ giao dịch mô phỏng cũ theo mã tham chiếu gốc','DemoFinanceLedger',{parameters:[param('bookingId')]})};
  paths[`${adminLedger}/reservations`]={post:op('admin-reserve-demo-finance','Dành tiền mô phỏng trong phạm vi nghĩa vụ đã có','DemoFinanceReservationResult',{body:'DemoFinanceReserve',parameters:[param('bookingId')]})};
  paths[`${adminLedger}/reservations/{reservationId}/release`]={post:op('admin-release-demo-finance','Bỏ dành tiền mô phỏng','DemoFinanceReservationResult',{parameters:[param('bookingId'),param('reservationId')]})};
  paths['/api/v1/admin/finance/policies']={
    get:op('admin-demo-finance-policies','Danh sách phiên bản chính sách demo','DemoFinancePolicies'),
    post:op('admin-create-demo-finance-policy','Thêm chính sách demo có hiệu lực trong tương lai','DemoFinancePolicy',{body:'DemoFinancePolicyInput',status:201}),
  };
  paths['/api/v1/bookings/{bookingId}/payment-attempts']={post:op('provider-payment-attempt','Tạo mã chuyển tiền cho khoản đang có, cùng nghĩa vụ thanh toán','ProviderPaymentAttemptResult',{body:'ProviderPaymentAttempt',parameters:[param('bookingId')]})};
  paths['/api/v1/payments/sepay/sandbox/webhook']={post:{
    operationId:'sepay-sandbox-webhook',summary:'Thông báo tiền vào SePay Test Mode, đối chứng qua Sandbox API v2',
    tags:['Bookings'],security:[{SePayWebhookKey:[]}],requestBody:{required:true,content:{'application/json':{schema:r('SePayWebhookEvent')}}},
    responses:{201:jsonResponse('Đã nhận sự kiện',obj({success:{type:'boolean',enum:[true]}})),default:{$ref:'#/components/responses/ApiError'}},
  }};
  paths['/api/v1/payments/sepay/webhook']={post:{
    operationId:'sepay-production-webhook',summary:'Tiếp nhận thông báo VietinBank Production, đối chứng qua API v2 và ghi vào sổ hiện tại',
    description:'201 xác nhận đã tiếp nhận sự kiện. Worker xác minh giao dịch ngân hàng bằng UUID giao dịch API v2; trạng thái đơn chỉ thay đổi sau ghi sổ.',
    tags:['Bookings'],security:[{SePayWebhookKey:[]}],requestBody:{required:true,content:{'application/json':{schema:r('SePayProductionWebhookEvent')}}},
    responses:{201:jsonResponse('Đã nhận sự kiện',obj({success:{type:'boolean',enum:[true]}})),default:{$ref:'#/components/responses/ApiError'}},
  }};
  paths['/api/v1/admin/finance/receipts']={get:op('provider-receipts','Sổ tiền vào và giao dịch cần đối soát, theo nguồn đang bật','ProviderReceipts',{
    parameters:[{name:'before',in:'query',schema:id},{name:'needsReview',in:'query',schema:choice(['true','false'])}]} )};
  paths['/api/v1/admin/finance/receipts/{receiptId}/notes']={
    get:op('receipt-notes','Lịch sử kiểm tra khoản tiền vào','ReceiptNotes',{parameters:[param('receiptId'),{name:'before',in:'query',schema:id}]}),
    post:op('receipt-note','Ghi căn cứ đối chiếu, giữ nguyên phân bổ và trạng thái giao dịch','ReceiptNoteSaved',{parameters:[param('receiptId')],body:'ReceiptNote'})};
  paths['/api/v1/admin/finance/reconcile']={post:op('provider-reconcile','Khôi phục giao dịch Sandbox thiếu webhook qua ID giao dịch API v2','ProviderReceiptResult',{body:'ProviderReconcileInput'})};
  const cooperationRoutes=[
    ['get','households/me/cooperation','host-cooperation','Điều khoản, kỳ đã thanh toán và hóa đơn của hộ','CooperationDetail'],
    ['post','households/me/cooperation/agreement','host-cooperation-accept','Chấp thuận phiên bản điều khoản','CooperationDetail','CooperationAcceptInput'],
    ['put','households/me/cooperation/payout-account','host-payout-account','Gửi tài khoản nhận tiền cho Admin xác minh','CooperationDetail','CooperationPayoutInput'],
    ['post','households/me/cooperation/invoices','host-cooperation-invoice','Tạo khoản phải đóng theo kỳ','CooperationInvoiceResult','CooperationInvoiceInput'],
    ['get','admin/cooperation/{householdId}','admin-cooperation','Hồ sơ hợp tác theo hộ','CooperationDetail',null,['householdId']],
    ['post','admin/cooperation/{householdId}/verify-payout','admin-cooperation-verify','Xác minh tài khoản nhận tiền đã gửi','CooperationDetail','CooperationVerifyInput',['householdId']],
    ['post','admin/cooperation/{householdId}/payout-supplement','admin-payout-supplement','Yêu cầu hộ bổ sung thông tin nhận tiền','CooperationDetail','CooperationSupplementInput',['householdId']],
    ['patch','admin/cooperation/{householdId}/operation','admin-cooperation-operation','Quản lý trạng thái hoạt động','CooperationDetail','CooperationOperationInput',['householdId']],
    ['post','admin/cooperation/terms','admin-cooperation-terms','Lưu phiên bản điều khoản hiệu lực tương lai','CooperationTermsResult','CooperationTermsInput'],
    ['get','admin/cooperation/revenue','admin-cooperation-revenue','Tổng tiền phí và doanh thu theo kỳ','CooperationRevenue'],
    ['post','admin/cooperation/revenue/recognize','admin-cooperation-recognize','Chạy lại phân bổ doanh thu các kỳ đã kết thúc','CooperationRecognition'],
    ['post','admin/finance/demo-fees/{intentId}','admin-cooperation-mock-fee','Mô phỏng giao dịch phí định kỳ','ProviderReceiptResult','DemoBookingTransfer',['intentId']],
  ];
  for(const [method,path,opId,title,result,body,params=[]] of cooperationRoutes){
    paths[`/api/v1/${path}`]={[method]:op(opId,title,result,{body,parameters:params.map(param)})};
  }
  paths['/api/v1/admin/cooperation']={get:op('admin-cooperation-queue','Tìm hồ sơ hợp tác và kỳ gia hạn','CooperationQueue',{
    parameters:[{name:'before',in:'query',schema:id},{name:'q',in:'query',schema:text},
      {name:'status',in:'query',schema:choice(['ACTIVE','EXPIRING','EXPIRED','NOT_ACTIVATED','PAUSED','SUSPENDED','TERMINATED'])},
      {name:'renewBefore',in:'query',schema:localDate}]})};
  paths['/api/v1/admin/cooperation/payout-verifications']={get:op('payout-verification-queue','Hồ sơ tài khoản nhận tiền chờ xác minh','PayoutVerificationQueue',
    {parameters:[{name:'before',in:'query',schema:id}]})};
  const fulfillmentOperations={
    'issue-code':['Cấp mã khách đến','FulfillmentEmpty','FulfillmentCode'],
    'check-in':['Xác thực mã do khách cung cấp','FulfillmentCheckIn'],
    'arrival-exception':['Đề nghị Admin xác minh việc tiếp nhận','FulfillmentNote'],
    'late':['Ghi nhận khách báo đến trễ','FulfillmentNote'],'evidence':['Gắn căn cứ dạng văn bản vào tiến trình','FulfillmentNote'],
    'no-show':['Báo khách chưa đến sau thời gian chờ','FulfillmentNote'],'confirm':['Xác nhận kết quả phục vụ','FulfillmentEmpty'],
    'outcomes':['Ghi kết quả các hạng mục đã chọn','FulfillmentOutcomes'],
    'admin-review':['Xử lý ngoại lệ có căn cứ','FulfillmentReview'],
    'dispute':['Gửi phản ánh và tạm giữ khoản liên quan','FulfillmentDispute'],
    'dispute-reply':['Phản hồi hồ sơ tranh chấp','FulfillmentDisputeReply'],
    'dispute-resolve':['Giải quyết tranh chấp và phân bổ nghĩa vụ, chưa thực chi','FulfillmentDisputeResolve'],
    'unallocated-refund':['Xác định hoàn số chưa phân bổ của giao dịch đã khớp đơn','FulfillmentUnallocatedRefund'],
  };
  for(const [audience,base,actions] of [
    ['customer','bookings',['issue-code','late','confirm','evidence','dispute','dispute-reply']],
    ['host','households/me/bookings',['check-in','arrival-exception','outcomes','no-show','confirm','evidence','dispute','dispute-reply']],
    ['admin','admin/bookings',['admin-review','dispute-resolve','unallocated-refund']],
  ]){
    for(const action of actions){
      const [summary,body,result='BookingDetail']=fulfillmentOperations[action];
      paths[`/api/v1/${base}/{bookingId}/fulfillment/${action}`]={post:op(`fulfillment-${audience}-${action}`,summary,result,{body,parameters:[param('bookingId')]})};
    }
    const imagePath=`/api/v1/${base}/{bookingId}/fulfillment/images`;
    if(audience!=='admin')paths[imagePath]={post:{
      ...op(`fulfillment-${audience}-upload`,'Đính kèm ảnh riêng tư của đơn','FulfillmentImageResult',{
        status:201,parameters:[param('bookingId'),{name:'itemId',in:'query',schema:id},{name:'note',in:'query',schema:text}]}),
      requestBody:{required:true,content:Object.fromEntries(['application/octet-stream','image/jpeg','image/png','image/webp']
        .map(mime=>[mime,{schema:{type:'string',format:'binary'}}]))},
    }};
    paths[`${imagePath}/{imageId}`]={get:{
      ...op(`fulfillment-${audience}-image`,'Chỉ những bên có quyền với đơn mới xem được ảnh','BookingDetail',{parameters:[param('bookingId'),param('imageId')]}),
      responses:{200:{description:'Ảnh WebP riêng tư',content:{'image/webp':{schema:{type:'string',format:'binary'}}}},
        default:{$ref:'#/components/responses/ApiError'}},
    }};
  }
  schemas.FulfillmentImageResult=successSchema(obj({id}));
  paths['/api/v1/admin/finance/fulfillment-queue']={get:op('fulfillment-queue','Hàng đợi xác minh phục vụ và No-show','FulfillmentQueue')};
  paths['/api/v1/admin/finance/fulfillment-policies']={get:op('fulfillment-policy-history','Chính sách hiện hành, tương lai và lịch sử','FulfillmentPolicyVersions'),
    post:op('fulfillment-policy-new','Thêm chính sách hủy và phục vụ có hiệu lực tương lai',
    'CooperationTermsResult',{body:'FulfillmentPolicy',status:201})};
  const previous={name:'before',in:'query',schema:id},out='/api/v1/admin/finance/outbound-orders';
  const adminBooking='/api/v1/admin/bookings/{bookingId}',bid=[param('bookingId')];
  paths['/api/v1/admin/finance/settlements']={get:op('mock-settlement-queue','Đơn đủ trạng thái đưa vào hàng chờ quyết toán','MockSettlementQueue',{parameters:[previous]})};
  const payoutRow=obj({id,bookingCode:text,amountVnd:vnd,serviceVnd:vnd,feeVnd:vnd,
    settlementId:id,compensationVnd:vnd,offsetVnd:vnd,
    reason:{...choice(['DISPUTED','UNVERIFIED_ACCOUNT',null]),nullable:true}});
  const scheduleFields={enabled:{type:'boolean'},weekday:{...integer,minimum:1,maximum:7},time:{type:'string',pattern:'^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'}};
  const payoutSchedule=obj({...scheduleFields,weekday:{...scheduleFields.weekday,nullable:true},
    time:{...scheduleFields.time,nullable:true},latestAt:nilDate,nextAt:nilDate});
  paths['/api/v1/admin/finance/payout-overview']={get:{
    operationId:'finance-payout-overview',summary:'Tổng hợp tiền có thể lập lệnh theo hộ',tags:['Bookings'],
    parameters:[{name:'period',in:'query',schema:choice(['LATEST'])}],
    security:[{BearerAuth:[]}],responses:{200:jsonResponse('Danh sách khoản chờ chi',successSchema(obj({
      source:sources,canCreate:{type:'boolean'},canConfigure:{type:'boolean'},schedule:payoutSchedule,
      groups:arr(obj({householdId:id,name:text,bank:nullableText,last4:nullableText,
        recipientVersion:{...integer,nullable:true},eligible:arr(payoutRow),blocked:arr(payoutRow)})),
    }))),default:{$ref:'#/components/responses/ApiError'}}}};
  paths['/api/v1/admin/finance/payout-schedule']={put:{
    operationId:'finance-payout-schedule',summary:'Cấu hình thời điểm nhắc tổng hợp theo giờ Việt Nam',tags:['Bookings'],
    security:[{BearerAuth:[]}],requestBody:{required:true,content:{'application/json':{schema:obj(scheduleFields)}}},
    responses:{200:jsonResponse('Lịch tổng hợp',successSchema(payoutSchedule)),default:{$ref:'#/components/responses/ApiError'}}}};
  paths['/api/v1/households/me/finance/outbound']={get:op('mock-household-outbound','Phiếu giải ngân, số dư hiện tại và lọc theo kỳ của hộ','MockOutboundHousehold',{
    parameters:[previous,...['from','to'].map(name=>({name,in:'query',schema:localDate})),{name:'status',in:'query',schema:choice(outboundStatus)},
      {name:'pageSize',in:'query',schema:{type:'integer',minimum:1,maximum:50,default:25}}]})};
  paths['/api/v1/admin/finance/outbound-balances/{kind}']={get:op('mock-outbound-balances','Khoản phải trả, hoàn và công nợ theo đơn','MockOutboundBalanceQueue',
    {parameters:[{name:'kind',in:'path',required:true,schema:choice(['payout','refund','debt'])},previous,householdFilter]})};
  paths[`${adminBooking}/settlement`]={post:op('mock-settlement-create','Chốt quyết toán theo snapshot và kết quả phục vụ','MockSettlementResult',{body:'MockSettlementInput',parameters:bid})};
  paths['/api/v1/bookings/{bookingId}/refund-recipient']={put:op('mock-refund-recipient-save','Khách khai tài khoản thử nhận hoàn','MockRefundRecipientResult',{body:'MockRefundRecipientInput',parameters:bid})};
  paths[`${adminBooking}/refund-recipient`]={get:op('mock-refund-recipient-check','Xem tài khoản thử để xác minh, theo quyền','MockRefundRecipientDetails',{parameters:bid})};
  paths[`${adminBooking}/refund-recipient/verify`]={post:op('mock-refund-recipient-verify','Xác minh phiên bản tài khoản thử','MockRefundRecipientResult',{body:'MockRefundRecipientVerify',parameters:bid})};
  paths[out]={get:op('mock-outbound-queue','Danh sách lệnh chi mô phỏng','MockOutboundQueue',{parameters:[previous,householdFilter,
    {name:'code',in:'query',schema:text},{name:'kind',in:'query',schema:choice(outboundKind)},{name:'status',in:'query',schema:choice(outboundStatus)},
    {name:'exceptions',in:'query',schema:choice(['true'])},{name:'overdue',in:'query',schema:choice(['true'])}]}),
    post:op('mock-outbound-create','Lập lệnh và dành tiền đồng thời','MockOutboundResult',{body:'MockOutboundCreate'})};
  paths[`${out}/{orderId}`]={get:op('mock-outbound-detail','Chi tiết lệnh, nghĩa vụ và lịch sử mô phỏng','MockOutboundResult',{parameters:[param('orderId')]})};
  for(const [action,body] of Object.entries({start:'MockOutboundEmpty',cancel:'MockOutboundReason',unknown:'MockOutboundReason',record:'MockOutboundRecord',reconcile:'MockOutboundEmpty',verify:'MockOutboundVerify'})){
    paths[`${out}/{orderId}/${action}`]={post:op(`mock-outbound-${action}`,'Xử lý lệnh chi thử theo quyền và trạng thái','MockOutboundResult',{body,parameters:[param('orderId')]})};
  }
  paths['/api/v1/households/me/bookings/{bookingId}/debt/payment-claim']={post:op('mock-debt-claim','Hộ lấy mã thu hồi công nợ mô phỏng','MockDebtClaim',{body:'MockOutboundEmpty',parameters:bid})};
  const offsetConsent='/api/v1/households/me/bookings/{bookingId}/debt/offset-consent';
  paths[offsetConsent]={get:op('mock-debt-consents','Hộ xem chấp thuận bù trừ theo đơn','MockDebtConsents',{parameters:bid}),
    post:op('mock-debt-consent','Hộ đồng ý bù trừ đúng đơn và hạn mức','MockDebtConsentResult',{body:'MockDebtConsent',parameters:bid})};
  paths[offsetConsent+'/action']={post:op('mock-debt-consent-action','Hộ từ chối, thu hồi trước khi dùng hoặc báo sai lệch','MockDebtConsentActionResult',
    {body:'MockDebtConsentAction',parameters:bid})};
  paths[`${adminBooking}/debt/offset`]={post:op('mock-debt-offset','Bù trừ công nợ theo đồng ý của hộ','MockDebtActionResult',{body:'MockDebtOffset',parameters:bid})};
  paths[`${adminBooking}/debt/fund-refund`]={post:op('mock-debt-reserve','Cấp nguồn dự phòng cho khoản hoàn mô phỏng','MockDebtActionResult',{body:'MockDebtReserve',parameters:bid})};
  paths['/api/v1/admin/finance/demo-debt-repayments/{intentId}']={post:op('mock-debt-receipt','Đối chiếu tiền vào mô phỏng theo mã trả công nợ','ProviderReceiptResult',
    {body:'DemoBookingTransfer',parameters:[param('intentId')]})};
  const sourceFilter={name:'source',in:'query',schema:sources};
  const reportRange=[...['from','to'].map(name=>({name,in:'query',required:true,schema:localDate})),sourceFilter];
  const reportParameters=[...reportRange,householdFilter,{name:'locality',in:'query',schema:text},
    {name:'itemType',in:'query',schema:choice(['ROOM','SERVICE','PRODUCT'])},{name:'status',in:'query',schema:choice(statuses)}];
  paths['/api/v1/admin/finance/report']={get:op('finance-report','Số dư hiện tại và doanh thu, chi phí, tiền ra theo kỳ giờ Việt Nam','FinanceDashboard',{parameters:reportParameters})};
  paths['/api/v1/admin/finance/report.csv']={get:{...op('finance-report-csv','Tải bảng số liệu theo bộ lọc báo cáo','FinanceDashboard',{parameters:reportParameters}),
    responses:{200:{description:'Bảng kê CSV UTF-8',content:{'text/csv':{schema:text}}},default:{$ref:'#/components/responses/ApiError'}}}};
  const expensePath='/api/v1/admin/finance/platform-expenses';
  paths[expensePath]={get:op('platform-expenses','Danh sách chi phí nền tảng','PlatformExpenseList',{parameters:[...reportRange,previous]}),
    post:op('platform-expense-create','Ghi chi phí nội bộ, không chuyển tiền','PlatformExpense',{body:'PlatformExpenseCreate'})};
  paths[`${expensePath}/{id}`]={get:op('platform-expense-detail','Lịch sử khoản chi nội bộ','PlatformExpense',{parameters:[param('id'),sourceFilter]})};
  paths[`${expensePath}/{id}/events`]={post:op('platform-expense-action','Xác nhận đã thanh toán hoặc hủy bản ghi chưa chi','PlatformExpense',{body:'PlatformExpenseAction',parameters:[param('id')]})};
  for(const [scope,body] of [['admin','FinanceVoucherPlatform'],['households/me','FinanceVoucherInvite']]){
    paths[`/api/v1/${scope}/finance/vouchers`]={get:op(`finance-voucher-list-${body}`,'Chương trình mã ưu đãi của hộ','FinanceVouchers'),
      post:op(`finance-voucher-create-${body}`,'Tạo voucher có hạn mức theo đúng bên tài trợ','FinanceVoucher',{body})};
  }
  for(const [base,who] of [['/bookings','customer'],['/households/me/bookings','household'],['/admin/bookings','admin']]){
    const core=`/api/v1${base}/{bookingId}/finance-statement`;
    paths[core]={get:op(`finance-statement-${who}`,'Chứng từ nghiệp vụ của đơn theo quyền','FinanceStatement',{parameters:bid})};
    paths[`${core}.csv`]={get:{...op(`finance-statement-csv-${who}`,'Tải chứng từ nghiệp vụ dạng CSV','FinanceStatement',{parameters:bid}),
      responses:{200:{description:'Chứng từ CSV UTF-8',content:{'text/csv':{schema:text}}},default:{$ref:'#/components/responses/ApiError'}}}};
  }
  return {paths,schemas};
}
