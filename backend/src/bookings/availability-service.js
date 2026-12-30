import { AppError } from '../shared/errors.js';
import { approvedOffers, digest, json } from '../services/models.js';
import { profileInput as roomProfile } from '../rooms/models.js';
import { profileInput as serviceProfile } from '../services/models.js';
import { iso, overlaps, peakQuantity, offerAvailability } from '../calendar/models.js';
import { busyUnits, limitRentals, limitSharedCapacity, sharedCapacity } from '../calendar/shared-capacity.js';
import { amount, multiply } from './models.js';
import { servicePrice } from './pricing.js';

const arrivalOf=(place,householdRevision)=>{
  const p=json(place.details)??{},h=json(householdRevision.details)??{};
  return {placeId:String(place.id),title:place.title??null,address:p.address??null,locality:p.locality??null,directions:p.directions??null,coordinates:p.coordinates??null,
    ...(p.mapUrl ? {mapUrl:p.mapUrl} : {}),
    contactPhone:p.contact_phone??h.contact_phone??null,zaloContact:h.zalo_contact??null};
};
export function createAvailabilityService(){
  return {
    // Caller holds live owner/account and household locks. All reads of capacity
    // use FOR UPDATE, even if an earlier lookup established a consistent snapshot.
    async quote(tx,household,input,at,{allowPrivate=false,inlinePrivate=false,excludeSetIds=[]}={}){
      if(household.approval_status!=='APPROVED'||household.archived_at||household.visibility!=='VISIBLE'||!household.published_revision_id)throw new AppError('HOUSEHOLD_NOT_APPROVED');
      const householdRevision=await tx.revision(household.published_revision_id);
      if(householdRevision?.status!=='APPROVED')throw new AppError('AVAILABILITY_CONFLICT');
      const items=[];
      // Price fixed slots first so drafts see all commitments in this same cart.
      const ordered=[...input.items.entries()].sort((a,b)=>Number(!!a[1].serviceId)-Number(!!b[1].serviceId));
      for(const [itemIndex, requested] of ordered){
        const unavailable=(remainingCapacity,reason,remainingUnits)=>{
          throw new AppError('AVAILABILITY_CONFLICT',{availability:{itemIndex,remainingCapacity,reason,remainingUnits}});
        };
        if(requested.kind==='ROOM'){
          const room=await tx.room(requested.roomId,household.id);
          if(!room||room.archived_at||room.supply_status!=='AVAILABLE'||room.visibility!=='VISIBLE'||!room.published_revision_id)unavailable();
          const revision=await tx.revision(room.published_revision_id);
          if(revision?.status!=='APPROVED'||String(revision.room_id)!==String(room.id))unavailable();
          const profile=roomProfile(revision,room);
          const place=profile.placeId?await tx.readyPlace(profile.placeId,household.id):null;
          if(!place)unavailable();
          if(requested.participants>profile.maxGuests)unavailable(profile.maxGuests);
          const startsAt=iso(`${requested.checkInDate}T${profile.checkInTime}:00+07:00`),endsAt=iso(`${requested.checkOutDate}T${profile.checkOutTime}:00+07:00`);
          const window={startsAt,endsAt};
          if(Date.parse(startsAt)<=+at)unavailable();
          const commitments=await tx.liveItems({roomId:room.id,excludeSetIds}),blocks=await tx.roomBlocks(room.id);
          if([...commitments,...blocks].some(r=>overlaps(window,{startsAt:r.starts_at,endsAt:r.ends_at})))unavailable(undefined,'ROOM_UNAVAILABLE');
          const nights=(Date.parse(requested.checkOutDate)-Date.parse(requested.checkInDate))/86400000;
          items.push({kind:'ROOM',roomId:String(room.id),serviceId:null,offerId:null,slotId:null,participants:requested.participants,quantity:nights,pricingType:'PER_NIGHT',isExclusive:true,
            checkInDate:requested.checkInDate,checkOutDate:requested.checkOutDate,startsAt,endsAt,unitPriceVnd:Number(room.nightly_price_vnd),baseAmountVnd:multiply(room.nightly_price_vnd,nights),addonsAmountVnd:0,addons:[],
            snapshot:{title:revision.title,revisionId:String(revision.id),profile,householdTitle:householdRevision.title,arrival:arrivalOf(place,householdRevision)},usages:[]});
        }else{
          const draft=inlinePrivate && requested.serviceId && !requested.slotId;
          const ownerService=draft?await tx.service(requested.serviceId,household.id):null;
          if(draft&&!ownerService)unavailable();
          const slot=draft?{
            id:'0',service_id:ownerService.id,household_id:household.id,place_id:ownerService.default_place_id,
            starts_at:new Date(requested.startsAt),ends_at:new Date(requested.endsAt),person_capacity:requested.participants,
            visibility:'PRIVATE',sales_status:'CLOSED',readiness_status:'CONFIRMED',
          }:await tx.slot(requested.slotId,household.id);
          if(slot?.visibility==='PUBLIC'&&['CLOSED','CANCELLED'].includes(slot.sales_status))unavailable(undefined,'CLOSED');
          if(slot&&+slot.starts_at<=+at&&+slot.ends_at>+at)unavailable(undefined,'IN_PROGRESS');
          if(!slot||slot.archived_at||!(slot.visibility==='PUBLIC'&&slot.sales_status==='OPEN'||(draft||allowPrivate)&&slot.visibility==='PRIVATE'&&slot.sales_status==='CLOSED')||slot.readiness_status!=='CONFIRMED'||+slot.starts_at<=+at)unavailable();
          const service=ownerService??await tx.service(slot.service_id,household.id);
          if(service?.supply_status==='PAUSED')unavailable(undefined,'SERVICE_PAUSED');
          if(!service||service.archived_at||service.supply_status!=='AVAILABLE'||service.visibility!=='VISIBLE'||!service.published_revision_id)unavailable();
          const revision=await tx.revision(service.published_revision_id),category=await tx.category(service.category_id,true);
          if(revision?.status!=='APPROVED'||!category?.is_active||!service.default_place_id||!await tx.readyPlace(service.default_place_id,household.id)||!slot.place_id||!await tx.readyPlace(slot.place_id,household.id))unavailable();
          const place=await tx.readyPlace(slot.place_id,household.id);
          const offer=approvedOffers(revision,await tx.serviceOffers(service.id)).find(o=>o.id===requested.offerId);
          if(draft){
            // Never infer that a resource-dependent service is equipment-free.
            if(await tx.serviceUsesEquipment(household.id,service.id,place.id))throw new AppError('PRIVATE_RESOURCES_REQUIRED');
            if(items.some(i=>i.serviceId===String(service.id)&&!i.slotId&&overlaps(i,{startsAt:slot.starts_at,endsAt:slot.ends_at})))unavailable();
          }
          const slotOffer=draft?{}:(await tx.slotOffers(slot.id)).find(o=>String(o.offer_id)===requested.offerId&&o.is_enabled);
          if(!offer||!slotOffer)unavailable();
          if((offer.mealMode==='MENU'&&!requested.addons.length) ||
            (offer.mealMode==='HOST_CHOICE'&&requested.addons.length) ||
            (!offer.mealMode&&requested.dietaryNotes))throw new AppError('MEAL_SELECTION_INVALID');
          if(offer.pricingType!=='PER_UNIT'&&requested.units!==1)throw new AppError('INVALID_REQUEST');
          const assignments=draft?[]:(await tx.assignments(slot.id)).filter(a=>!a.released_at);
          const rules=draft?[]:await tx.rules(slot.id);
          const booked=draft?[]:await tx.liveItems({slotId:slot.id,excludeSetIds});
          const usages=draft?[]:await tx.usages(slot.id,{excludeSetIds});
          const sessionCapacity=serviceProfile(revision,service).details.sessionCapacity;
          if(sessionCapacity)slot.person_capacity=Math.min(slot.person_capacity,sessionCapacity);
          const shared=await sharedCapacity(tx,slot,{excludeSetIds,pending:items,privateLimit:offer.maxParticipants,sessionCapacity});
          const availability=limitRentals(limitSharedCapacity(
            offerAvailability(offer,slot,booked,assignments,rules,usages,requested.participants,requested.units),
            shared,offer,requested.participants),offer,offer.rentalPeriod?await busyUnits(tx,slot,excludeSetIds,items):0,requested.units,requested.participants);
          const needed=[];
          for(const assignment of assignments){
            const resource=await tx.resource(assignment.resource_id,household.id);
            const interval={startsAt:new Date(+slot.starts_at-assignment.preparation_minutes*60000),endsAt:new Date(+slot.ends_at+assignment.cleanup_minutes*60000)};
            if(!resource||resource.archived_at||peakQuantity(await tx.resourceIntervals(resource.id),interval)>resource.total_quantity)unavailable(undefined,'EQUIPMENT_UNAVAILABLE');
            const rule=rules.find(r=>String(r.assignment_id)===String(assignment.id)&&String(r.offer_id)===offer.id);
            if(!rule)unavailable();
            // SESSION_SHARED is allocated once for the entire slot, never once per customer.
            if(rule.usage_basis!=='SHARED_ONCE')needed.push({assignmentId:String(assignment.id),quantity:rule.units_required*(rule.usage_basis==='PER_PERSON'?requested.participants:rule.usage_basis==='PER_UNIT'?requested.units:rule.usage_basis==='PER_GROUP'?Math.ceil(requested.participants/rule.max_people_per_unit):1),
              snapshot:{resourceId:String(resource.id),resourceName:resource.name,usageBasis:rule.usage_basis,unitsRequired:rule.units_required,maxPeoplePerUnit:rule.max_people_per_unit}});
          }
          if(!availability.available){
            const capacity=availability.remainingCapacity<requested.participants?availability.remainingCapacity:undefined;
            if(availability.exclusiveBooked)unavailable(0,'EXCLUSIVE_BOOKED');
            if(availability.exclusiveUnavailable)unavailable(0,'EXCLUSIVE_UNAVAILABLE');
            if(offer.rentalPeriod&&availability.remainingUnits<requested.units)
              unavailable(capacity,'RENTAL_UNAVAILABLE',availability.remainingUnits);
            if(availability.limitedByEquipment)unavailable(capacity,'EQUIPMENT_UNAVAILABLE');
            unavailable(capacity,availability.remainingCapacity===0?'FULL':'GROUP_SIZE');
          }
          const minutes=(+slot.ends_at-+slot.starts_at)/60000;
          if(offer.pricingType==='PER_HOUR'&&(!Number.isInteger(minutes)||+slot.starts_at%60000||+slot.ends_at%60000))unavailable();
          const price=Number(slotOffer.price_override_vnd??offer.unitPriceVnd);
          const pricing=servicePrice(offer,{...requested,minutes},price);
          items.push({kind:'SERVICE',roomId:null,serviceId:String(service.id),offerId:offer.id,slotId:draft?null:String(slot.id),participants:requested.participants,...pricing,pricingType:offer.pricingType,isExclusive:offer.participationMode==='EXCLUSIVE',
            checkInDate:null,checkOutDate:null,startsAt:iso(slot.starts_at),endsAt:iso(slot.ends_at),
            snapshot:{title:revision.title,revisionId:String(revision.id),profile:serviceProfile(revision,service),offer,
              slotVisibility:slot.visibility,...(offer.rentalPeriod?{rentalRateVnd:price}:{}),
              ...(offer.mealMode?{meal:{mode:offer.mealMode,dietaryNotes:requested.dietaryNotes||null}}:{}),
              placeId:String(slot.place_id),householdTitle:householdRevision.title,arrival:arrivalOf(place,householdRevision)},usages:needed});
        }
      }
      const sorted=[...items];
      ordered.forEach(([index],position)=>{items[index]=sorted[position];});
      for(const item of items)item.totalVnd=amount(BigInt(item.baseAmountVnd)+BigInt(item.addonsAmountVnd));
      const totalVnd=amount(items.reduce((sum,i)=>sum+BigInt(i.totalVnd),0n));
      const firstStartsAt=items.map(i=>i.startsAt).sort()[0],lastEndsAt=items.map(i=>i.endsAt).sort().at(-1);
      if(Date.parse(lastEndsAt)-Date.parse(firstStartsAt)>366*86400000)throw new AppError('INVALID_REQUEST');
      const data={householdId:String(household.id),householdTitle:householdRevision.title,items,totalVnd,firstStartsAt,lastEndsAt,timeZone:'Asia/Ho_Chi_Minh'};
      return {...data,token:digest(data)};
    },
  };
}
