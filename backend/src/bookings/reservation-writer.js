// Only called after token verification under the household lock, inside the reservation transaction.
export async function commitPrivateSlots(tx,state,items) {
  for(const item of items){
    if(item.kind!=='SERVICE'||item.slotId!=null)continue;
    const input={serviceId:item.serviceId,placeId:item.snapshot.placeId,startsAt:item.startsAt,endsAt:item.endsAt,
      personCapacity:item.participants,visibility:'PRIVATE',salesStatus:'CLOSED',readinessStatus:'CONFIRMED',
      readinessNote:'Lịch phát sinh theo đơn',offers:[{offerId:item.offerId,isEnabled:true,priceOverrideVnd:null}],assignments:[]};
    item.slotId=await tx.createSlot(state.household.id,state.actor.id,input);
    await tx.saveSlotConfiguration(await tx.slot(item.slotId,state.household.id),input);
  }
}

export async function writeQuotedItems(tx,householdId,setId,items,sourceItemIds=[]) {
  for(const [index,i] of items.entries()) {
    const itemId=await tx.createItem({household_id:householdId,reservation_set_id:setId,kind:i.kind,room_id:i.roomId,service_id:i.serviceId,offer_id:i.offerId,slot_id:i.slotId,
      participant_count:i.participants,quantity:i.quantity,pricing_type:i.pricingType,is_exclusive:Number(i.isExclusive),check_in_date:i.checkInDate,check_out_date:i.checkOutDate,
      starts_at:new Date(i.startsAt),ends_at:new Date(i.endsAt),occupied_starts_at:new Date(i.startsAt),occupied_ends_at:new Date(i.endsAt),unit_price_vnd:i.unitPriceVnd,
      base_amount_vnd:i.baseAmountVnd,addons_amount_vnd:i.addonsAmountVnd,snapshot:JSON.stringify(i.snapshot),addons_snapshot:JSON.stringify(i.addons),
      ...(sourceItemIds[index]?{source_item_id:sourceItemIds[index]}:{})});
    for(const usage of i.usages)await tx.createUsage({household_id:householdId,slot_id:i.slotId,item_id:itemId,assignment_id:usage.assignmentId,quantity:usage.quantity,rule_snapshot:JSON.stringify(usage.snapshot)});
  }
}
