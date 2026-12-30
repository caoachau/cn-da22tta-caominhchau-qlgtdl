import assert from 'node:assert/strict';
import {guests, rooms, services} from './catalog.mjs';

const serviceWithKey = key => services.find(row=>row.key===key);
const ownedBookings = '/households/me/bookings';
const adminBookings = '/admin/bookings';
const outbound = '/admin/finance/outbound-orders';
const notes = [
  'Nhóm có một em nhỏ, hộ chuẩn bị giúp ghế thấp.',
  'Một khách kiêng đậu phộng, xin báo bếp trước.',
  'Nhóm sẽ đến sớm mười phút để tìm chỗ đón.',
  'Nếu trời mưa, nhóm sẽ nhắn hộ trước khi đi.',
  'Khách mang hành lý nhỏ và cần chỗ gửi trước giờ nhận phòng.',
  'Xin bố trí phần ăn riêng cho một người ăn chay.',
];

export async function seedOperations(c) {
  const {get,post,put,patch,once,key,admin,clock,login,email,phone,identity,
    localDay,localTime,tokenOf,homeId,placeId,ownerOf,offerOf,roomId}=c;
  const scope='/households/me/calendar';
  const guestTokens=[];
  for(const [slug,name] of guests) guestTokens.push(await login(slug,name));
  const chosen = (service,count=2) => ({
    kind:'SERVICE',offerId:offerOf.get(service.key).id,participants:count,
    ...(service.menu&&{addons:[{key:'mon-1',quantity:count},{key:'mon-2',quantity:1}]}),
    ...(service.unit&&{units:count}),
  });
  const dateAt = (offset,h,m=0)=>localTime(offset,String(h).padStart(2,'0')+':'+String(m).padStart(2,'0'));
  const shift = (date,minutes)=>new Date(Date.parse(date)+minutes*60000).toISOString().replace('.000Z','Z');
  const resourceIds=new Map();
  const resourceName = {xe:'Xe đạp đường làng',ro:'Bộ khung đan',gio:'Giỏ và dụng cụ hái trái'};
  for(const service of services.filter(row=>row.unit)){
    const owner=ownerOf.get(service.place), token=tokenOf.get(owner);
    const resourceCode=service.key.toUpperCase().replace('-','_');
    const id=await once('resource/'+service.key,async()=>{
      const prior=(await get(scope+'/resources?pageSize=100',token)).items.find(row=>row.code===resourceCode);
      const data=prior??await post(scope+'/resources',token,{
        code:resourceCode,name:resourceName[service.key.split('-').at(-1)],
        resourceType:'POOL',totalQuantity:service.capacity,maxPeoplePerUnit:1,
      });
      return (data.resource??data).id;
    });
    resourceIds.set(service.key,id);
  }
  async function createSlot(service,marker,startsAt,instantBooking=false,resourceQuantity=service.capacity){
    const {owner,id,serviceId}=offerOf.get(service.key);
    return once('slot/'+service.key+'/'+marker,async()=>{
      const resource=resourceIds.get(service.key==='dap-xe'?'thue-xe':service.key);
      const endsAt=shift(startsAt,service.minutes);
      const token=tokenOf.get(owner);
      const existing=(await get(scope+'/slots?'+new URLSearchParams({
        from:startsAt,to:shift(endsAt,1),serviceId,
      }),token)).items.find(item=>Date.parse(item.startsAt)===Date.parse(startsAt));
      if(existing)return {id:existing.id,startsAt:existing.startsAt,endsAt:existing.endsAt};
      const {slot}=await post(scope+'/slots',token,{serviceId,placeId:placeId.get(service.place),startsAt,endsAt,
        personCapacity:service.capacity,visibility:'PUBLIC',salesStatus:'OPEN',readinessStatus:'CONFIRMED',
        instantBooking,offers:[{offerId:id}],
        assignments:resource?[{resourceId:resource,quantity:resourceQuantity,allocationMode:'PER_BOOKING_QUOTA',
          rules:[{offerId:id,usageBasis:service.unit?'PER_UNIT':'PER_PERSON',unitsRequired:1}]}]:[],
      });
      return {id:slot.id,startsAt:slot.startsAt,endsAt:slot.endsAt};
    });
  }

  const futureSlots=new Map();
  for(const [index,service] of services.entries()){
    for(const offset of [1,3,6,12,20,29]){
      const hour = service.key==='dap-xe'?9:service.key==='thue-xe'?14:service.category==='CUISINE'?11+index%2:9+index%4;
      const slot=await createSlot(service,'day-'+offset,dateAt(offset,hour),offset===1&&index%2===0);
      futureSlots.set(service.key+':'+offset,slot);
    }
  }
  // Reserve three of the six shared bicycles for each overlapping activity.
  await createSlot(serviceWithKey('dap-xe'),'shared-bike-window',dateAt(13,9),true,3);
  await createSlot(serviceWithKey('thue-xe'),'shared-bike-window',dateAt(13,10),true,3);
  for(const [index,[code,place]] of rooms.entries()){
    const closed=localDay(8+index);
    await once('night/'+code,()=>put(scope+'/rooms/'+roomId.get(code)+'/nights',tokenOf.get(ownerOf.get(place)),
      {month:closed.slice(0,7),days:[closed],open:false}));
  }
  console.log('Đã cấu hình lịch mở bán, đêm nghỉ và thiết bị theo buổi');

  const command = (detail,reason) => ({expectedToken:detail.booking.token,reason});
  const contact = index => ({name:guests[index%guests.length][1],phone,email:email(guests[index%guests.length][0])});
  async function offline(marker,owner,items,index,ratio,paymentMethod){
    const token=tokenOf.get(owner);
    return once('booking/'+marker,async()=>{
      const {quote}=await post(ownedBookings+'/offline/quote',token,{items});
      const amountVnd=Math.floor(quote.totalVnd*ratio);
      const outcome=await post(ownedBookings+'/offline',token,{items,contact:contact(index),
        agreementNote:notes[index%notes.length],paymentMethod,expectedQuoteToken:quote.token,idempotencyKey:key(marker),
        ...(amountVnd&&{initialReceipt:{amountVnd,confirmed:true,
          ...(paymentMethod==='BANK_TRANSFER'&&{externalReference:'NH-'+marker.toUpperCase()})}})});
      assert.equal(outcome.booking.totalVnd,quote.totalVnd);
      return outcome.booking.id;
    });
  }
  async function online(marker,owner,items,index,mode='FULL'){
    const token=guestTokens[index%guests.length];
    return once('booking/'+marker,async()=>{
      const cart={householdId:homeId.get(owner),items};
      const {quote}=await post('/bookings/quote',token,cart);
      const order=await post('/bookings',token,{...cart,contact:contact(index),expectedQuoteToken:quote.token,
        idempotencyKey:key(marker),...(quote.instant&&{paymentMode:mode})});
      assert.equal(order.booking.totalVnd,quote.totalVnd);
      return order.booking.id;
    });
  }
  async function simulatedPayment(marker,id,fraction=1){
    return once(marker,async()=>{
      const current=await get(adminBookings+'/'+id,admin);
      const intent=current.payment.intents.find(item=>item.canApply);
      assert.ok(intent,'Khoản thanh toán phải đang mở');
      return post(adminBookings+'/'+id+'/demo-payments/'+intent.id,admin,{
        amountVnd:Math.floor((intent.requiredVnd-intent.paidVnd)*fraction),idempotencyKey:key(marker),
      });
    });
  }
  async function closeOrder(marker,id,kind){
    const {order}=await once(marker+'/create',()=>post(outbound,admin,{kind,bookingIds:[id],idempotencyKey:key(marker)}));
    await once(marker+'/start',()=>post(outbound+'/'+order.id+'/start',admin,{}));
    await once(marker+'/record',()=>post(outbound+'/'+order.id+'/record',admin,{reference:'NC-'+key(marker,'debit'),outcome:'MATCH'}));
    const result=await once(marker+'/reconcile',()=>post(outbound+'/'+order.id+'/reconcile',admin,{}));
    assert.equal(result.order.status,'COMPLETED');
  }
  function roomItem(code,offset,nights=2) {
    return {kind:'ROOM',roomId:roomId.get(code),checkInDate:localDay(offset),
      checkOutDate:localDay(offset+nights),participants:2};
  }
  for(const [index,[code,place]] of rooms.entries()){
    const owner=ownerOf.get(place);
    await offline('stay-'+code,owner,[roomItem(code,2)],index,[0,0.3,1][index%3],index%2?'BANK_TRANSFER':'CASH');
  }
  for(const [index,name] of ['com-sau','mon-huong','mon-phuc','dap-xe','thue-xe','thue-ro','thue-gio','dan-tham'].entries()){
    const service=serviceWithKey(name),slot=futureSlots.get(name+':3');
    await offline('direct-'+name,ownerOf.get(service.place),[{...chosen(service),slotId:slot.id}],index,
      [0,0.5,1][index%3],index%2?'BANK_TRANSFER':'CASH');
  }
  for(const [index,name] of ['dao-vuon','chuyen-song','banh-phuc'].entries()){
    const service=serviceWithKey(name),startsAt=dateAt(4,13+index);
    await offline('private-'+name,ownerOf.get(service.place),[{...chosen(service),serviceId:offerOf.get(name).serviceId,
      startsAt,endsAt:shift(startsAt,service.minutes)}],index+2,0.3,'BANK_TRANSFER');
  }
  for(const [index,name] of ['com-sau','dao-vuon','mon-huong','com-song','dap-xe','dan-tham'].entries()){
    const service=serviceWithKey(name),owner=ownerOf.get(service.place),start=dateAt(2,15+index%3);
    const slot=await createSlot(service,'upcoming-paid',start,true);
    const id=await online('online-'+name,owner,[{...chosen(service),slotId:slot.id}],index);
    await simulatedPayment('payment/online-'+name,id);
  }

  const historical = [['mon-sau','settle'],['banh-huong','paid-out'],['com-phuc','await-settlement'],['chuyen-soi','refund']];
  for(const [index,[name,stage]] of historical.entries()){
    const service=serviceWithKey(name),owner=ownerOf.get(service.place),offset=-4+index;
    const host=tokenOf.get(owner), guest=guestTokens[index];
    const start=dateAt(offset,11);
    await clock(dateAt(offset-1,8));
    try{
      const slot=await createSlot(service,'historical',start,true);
      const id=await online('history-'+name,owner,[{...chosen(service),slotId:slot.id}],index);
      await simulatedPayment('payment/history-'+name,id);
      if(stage==='refund'){
        const hostPath=ownedBookings+'/'+id;
        await once('history/'+name+'/cancel',async()=>post(hostPath+'/cancel',host,
          command(await get(hostPath,host),'Hộ xin hủy vì không thể chuẩn bị buổi hướng dẫn theo lịch.')));
        const receiver=await once('history/'+name+'/recipient',()=>put('/bookings/'+id+'/refund-recipient',guest,
          {bank:'Ngân hàng minh họa',holder:guests[index][1],accountNumber:'0000000018'}));
        await once('history/'+name+'/verify',()=>post(adminBookings+'/'+id+'/refund-recipient/verify',admin,
          {version:receiver.version,last4:receiver.last4,reason:'Đã đối chiếu thông tin người nhận hoàn.'}));
        await closeOrder('history/'+name+'/refund',id,'REFUND');
        continue;
      }
      const booked=await get('/bookings/'+id,guest);
      await clock(slot.startsAt);
      const {code}=await once('history/'+name+'/arrival-code',()=>post('/bookings/'+id+'/fulfillment/issue-code',guest,{}));
      await once('history/'+name+'/check-in',()=>post(ownedBookings+'/'+id+'/fulfillment/check-in',host,{code}));
      await clock(slot.endsAt);
      await once('history/'+name+'/outcomes',()=>post(ownedBookings+'/'+id+'/fulfillment/outcomes',host,
        {items:booked.items.map(item=>({id:item.id,outcome:'SERVED'}))}));
      await once('history/'+name+'/host-confirm',()=>post(ownedBookings+'/'+id+'/fulfillment/confirm',host,{}));
      await once('history/'+name+'/guest-confirm',()=>post('/bookings/'+id+'/fulfillment/confirm',guest,{}));
      if(stage!=='await-settlement'){
        await once('history/'+name+'/settlement',()=>post(adminBookings+'/'+id+'/settlement',admin,{
          idempotencyKey:key(name,'settlement'),reason:'Hai bên đã xác nhận đầy đủ kết quả phục vụ.',itemAwards:[],
        }));
      }
      if(stage==='paid-out')await closeOrder('history/'+name+'/payout',id,'PAYOUT');
      const {review}=await once('history/'+name+'/review',()=>post('/bookings/'+id+'/review',guest,{
        rating:index===1?4:5,comment:['Món lên nóng, cả nhóm thích canh chua. Cảm ơn cô đã chuẩn bị phần không cay cho bé.',
          'Hướng dẫn từng bước dễ hiểu. Nếu có thêm thời gian ngồi thử bánh sẽ vui hơn.',
          'Gia đình báo điểm hẹn rõ ràng và dọn bữa đúng giờ. Nhóm có người ăn chay cũng được chuẩn bị phần riêng.'][index],
      }));
      if(index<2){
        const moderate=async (target)=>{
          const current=(await get('/admin/reviews?pageSize=100',admin)).items.find(row=>row.id===review.id);
          assert.ok(current,'Admin phải thấy đánh giá đã gửi');
          return patch('/admin/reviews/'+review.id,admin,{expectedToken:current.token,target,decision:'APPROVED',
            reason:'Đánh giá phù hợp và gắn với đơn đã hoàn thành.'});
        };
        const {review:approved}=await once('history/'+name+'/review-approval',()=>moderate('REVIEW'));
        if(index===0){
          await once('history/'+name+'/review-reply',()=>put('/households/me/reviews/'+review.id+'/reply',host,
            {expectedToken:approved.token,comment:'Cảm ơn cả nhà đã ghé. Lần sau cô sẽ chuẩn bị thêm một đĩa rau vườn cho bé.'}));
          await once('history/'+name+'/reply-approval',()=>moderate('REPLY'));
        }
      }
    } finally {await clock(null);}
  }

  if(identity.day===new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date())){
    const service=serviceWithKey('com-phuc'),owner=ownerOf.get(service.place);
    const now=Math.floor(Date.now()/60000)*60000;
    const iso=offset=>new Date(now+offset*60000).toISOString().replace('.000Z','Z');
    try{
      await clock(iso(-300));
      const slot=await createSlot(service,'today-serving',iso(-15),true);
      const id=await online('today-serving',owner,[{...chosen(service),slotId:slot.id}],6);
      await simulatedPayment('payment/today-serving',id);
      await clock(slot.startsAt);
      const {code}=await once('today/code',()=>post('/bookings/'+id+'/fulfillment/issue-code',guestTokens[6],{}));
      await once('today/arrival',()=>post(ownedBookings+'/'+id+'/fulfillment/check-in',tokenOf.get(owner),{code}));
    } finally {await clock(null);}
    const upcoming=serviceWithKey('mon-sau'), upOwner=ownerOf.get(upcoming.place);
    const next=await createSlot(upcoming,'short-hold',iso(180),true);
    const id=await online('short-hold',upOwner,[{...chosen(upcoming),slotId:next.id}],7);
    // This order may naturally expire during a long presentation.
    await simulatedPayment('payment/short-hold-partial',id,0.4);
  }

  const exchanges=[
    ['co-sau',0,'Nhà mình có đón khách sớm hơn giờ ăn khoảng hai mươi phút không cô?','Được, cả nhà cứ ngồi chờ ở hiên. Cô sẽ dọn cơm đúng giờ đã hẹn.'],
    ['ut-huong',1,'Một bạn dị ứng đậu phộng. Bếp có thể để riêng nước chấm được không?','Bếp sẽ để riêng nước chấm và hỏi lại thành phần trước khi dọn món.'],
    ['ben-song',2,'Nhóm đến trước giờ nhận phòng, bên nhà có chỗ gửi hành lý không?','Có chỗ gửi ở hiên. Anh nhắn giờ tới để nhà chuẩn bị người nhận đồ.'],
    ['muoi-tham',3,'Nhà mình còn giỏ đan cỡ nhỏ để làm quà không ạ?','Cô sẽ xem lại giỏ vừa đan xong và báo kích cỡ để con chọn.'],
  ];
  for(const [owner,index,message,reply] of exchanges){
    const {id}=await once('chat/'+owner+'/thread',()=>post('/chat/threads',guestTokens[index],{kind:'HOUSEHOLD',id:homeId.get(owner)}).then(data=>data.thread??data));
    await once('chat/'+owner+'/ask',()=>post('/chat/threads/'+id+'/messages',guestTokens[index],{key:key(owner,'chat','ask'),text:message}));
    await once('chat/'+owner+'/reply',()=>post('/chat/threads/'+id+'/messages',tokenOf.get(owner),{key:key(owner,'chat','reply'),text:reply}));
  }
  await once('request/ride-private',()=>post('/schedule-requests',guestTokens[4],{
    householdId:homeId.get('ba-lanh'),kind:'PRIVATE_SCHEDULE',
    message:'Nhóm năm người muốn đi một vòng xe buổi chiều và ghé nghỉ uống nước. Hộ có sắp xếp giờ riêng được không?',
    contact:contact(4),idempotencyKey:key('private-ride'),
  }));
  console.log('Đã tạo đơn, trao đổi, đánh giá và các khoản tài chính qua nghiệp vụ hiện có');
}
