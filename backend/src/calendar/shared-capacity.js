import { overlaps, peakQuantity } from './models.js';

const interval = slot => ({startsAt:slot.starts_at,endsAt:slot.ends_at});
const isPublic = slot => slot.visibility === 'PUBLIC';

// The caller holds the household lock used by quotes, bookings, proposals and calendar writes.
export async function sharedCapacity(tx, slot, {excludeSetIds = [], pending = [], privateLimit = null, sessionCapacity = null} = {}) {
  const peers = await tx.overlappingCapacitySlots(slot);
  const publicSlots = isPublic(slot) ? [slot] : peers.filter(isPublic);
  const privateSlots = isPublic(slot) ? peers.filter(peer => !isPublic(peer)) : [slot,...peers.filter(peer => !isPublic(peer))];
  const unconstrained = {remaining:Infinity,exclusiveRemaining:Infinity,overcommitted:false,exclusiveBooked:false,occupiedPeople:0};
  if (!privateSlots.length) return unconstrained;
  // When no public schedule sets a ceiling, check overlapping private groups against
  // the selected offer, not the party size of an individual private reservation.
  if(!publicSlots.length || (sessionCapacity && !isPublic(slot))){
    if(!sessionCapacity && (!privateLimit||privateSlots.length<2))return unconstrained;
    publicSlots.push({...slot,person_capacity:sessionCapacity??privateLimit});
  }

  const privateIds = new Set(privateSlots.map(peer => String(peer.id)));
  const scopedIds = new Set([...publicSlots.map(peer => String(peer.id)),...privateIds]);
  const items = [
    ...(await tx.liveSlotItems([...scopedIds],excludeSetIds)).map(item => ({
      slotId:String(item.slot_id),startsAt:item.starts_at,endsAt:item.ends_at,
      quantity:item.participant_count,exclusive:Boolean(item.is_exclusive),
    })),
    ...pending.filter(item => scopedIds.has(item.slotId)).map(item => ({
      slotId:item.slotId,startsAt:item.startsAt,endsAt:item.endsAt,
      quantity:item.participants,exclusive:item.isExclusive,
    })),
  ];

  let remaining = Infinity;
  let exclusiveRemaining = Infinity;
  let overcommitted = false;
  let exclusiveBooked = false;
  let occupiedPeople = 0;
  for (const anchor of publicSlots) {
    const window = {
      startsAt:new Date(Math.max(+slot.starts_at,+anchor.starts_at)),
      endsAt:new Date(Math.min(+slot.ends_at,+anchor.ends_at)),
    };
    const overlapping = items.filter(item =>
      (item.slotId === String(anchor.id) || privateIds.has(item.slotId)) && overlaps(item,window));
    const peak=peakQuantity(overlapping,window);
    occupiedPeople=Math.max(occupiedPeople,peak);
    const seats = Math.min(sessionCapacity ?? Infinity,anchor.person_capacity) - peak;
    overcommitted ||= seats < 0;
    const exclusive=overlapping.some(item=>item.exclusive);
    exclusiveBooked||=exclusive;
    const free=exclusive?0:Math.max(0,seats);
    remaining = Math.min(remaining,free);
    exclusiveRemaining = Math.min(exclusiveRemaining,overlapping.length ? 0 : free);
  }
  return {remaining,exclusiveRemaining,overcommitted,exclusiveBooked,occupiedPeople};
}

export function limitSharedCapacity(availability, shared, offer, participants) {
  const limit = offer.participationMode === 'EXCLUSIVE' ? shared.exclusiveRemaining : shared.remaining;
  return {
    ...availability,
    exclusiveBooked:availability.exclusiveBooked||shared.exclusiveBooked,
    exclusiveUnavailable:availability.exclusiveUnavailable||
      (!shared.exclusiveBooked&&offer.participationMode==='EXCLUSIVE'&&shared.occupiedPeople>0),
    available: availability.available && participants <= limit,
    remainingCapacity: Math.min(availability.remainingCapacity,limit),
  };
}

// This is a second constraint alongside seats and explicit resource assignments.
// Count concurrent units, including private sessions and earlier lines of this cart.
export async function busyUnits(tx,slot,excluded=[],pending=[]){
  const live=await tx.occupiedRentals(slot,excluded);
  return peakQuantity([
    ...live.map(i=>({startsAt:i.starts_at,endsAt:i.ends_at,quantity:Number(i.quantity)})),
    ...pending.filter(i=>i.serviceId===String(slot.service_id)),
  ],interval(slot));
}
export function limitRentals(availability,offer,occupied,units,participants){
  if(!offer.rentalPeriod)return availability;
  const remainingUnits=Math.max(0,offer.maxUnits-occupied);
  const remainingCapacity=Math.min(availability.remainingCapacity,remainingUnits*offer.participantsPerUnit);
  return {...availability,remainingUnits,remainingCapacity,
    available:availability.available&&units<=remainingUnits&&participants<=remainingCapacity};
}
