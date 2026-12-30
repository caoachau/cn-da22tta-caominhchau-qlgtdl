import { createCalendarQueries } from '../src/calendar/repository.js';
import { slotCreateSchema } from '../src/calendar/schemas.js';
import { approvedOffers } from '../src/services/models.js';
import { dataset, days, startDay, endExclusive } from './nep-refresh-content.mjs';

const hour = 3600000;
const marker = `${dataset} · Buổi phục vụ minh họa`;
const instant = date => date.toISOString().replace('.000Z','Z');
const dateAt = (day, h) => new Date(Date.parse(day+'T00:00:00+07:00')+h*hour);

export async function seedCalendar(db, scheduled) {
  const { rows, first, insert, connection } = db;
  const tx = createCalendarQueries(connection);
  const known = new Map(scheduled.map(row => [row.id,row]));
  const targets = await rows(`SELECT s.*, h.owner_user_id, r.details, r.status, c.code category_code
    FROM services s JOIN households h ON h.id=s.household_id
    JOIN users u ON u.id=h.owner_user_id
    JOIN content_revisions r ON r.id=s.published_revision_id
    JOIN categories c ON c.id=s.category_id
    WHERE (s.code LIKE 'NEP27-%' OR (h.id IN (7,8,9,10) AND u.email LIKE '%.travinh@example.invalid'))
    AND s.supply_status='AVAILABLE' AND s.visibility='VISIBLE' AND s.archived_at IS NULL
    AND r.status='APPROVED' AND h.approval_status='APPROVED' AND h.visibility='VISIBLE' AND h.archived_at IS NULL
    ORDER BY h.id,s.default_place_id,s.id`);
  const today = new Date();
  const result = { services:targets.length, slotsAdded:0, reused:0, blockers:[], privateHoldsAdded:0 };
  const lanes = new Map();
  for (const service of targets) {
    const id = String(service.id), householdId = String(service.household_id), owner = String(service.owner_user_id);
    const placeId = service.default_place_id==null ? null : String(service.default_place_id);
    const place = placeId && await tx.readyPlace(placeId,householdId);
    const offers = approvedOffers(service,await tx.serviceOffers(id));
    if (!place || !offers.length) {
      result.blockers.push({serviceId:id, reason:place?'NO_APPROVED_OFFER':'NO_READY_PLACE'});
      continue;
    }
    const capacity = Math.min(Number(service.details?.session_capacity) || 1000, Math.max(...offers.map(o=>o.maxParticipants)));
    const duration = service.default_duration_minutes*60000;
    if (duration > 6*hour) {
      result.blockers.push({serviceId:id,reason:'DURATION_OUTSIDE_DEMO_WINDOW'});
      continue;
    }
    const laneKey = `${householdId}:${placeId}`;
    const lane = lanes.get(laneKey) ?? 0;
    lanes.set(laneKey,lane+1);
    const isMeal = known.get(id)?.kind === 'DINING' || offers.some(o=>o.mealMode);
    const times = isMeal ? [11.5 + (lane%3)*.5,17.25+(lane%3)*.5,8] :
      [8+(lane%5)*.75,14+(lane%4)*.75,16.5,10.5];
    const pooled = offers.some(o=>o.rentalPeriod);
    let resourceId;
    if (pooled) {
      if (service.category_code !== 'EQUIPMENT_RENTAL' || !offers.every(o=>o.rentalPeriod && o.pricingType==='PER_UNIT')) {
        result.blockers.push({serviceId:id,reason:'RENTAL_NEEDS_VERIFIED_FLEET'});
        continue;
      }
      const code = `${dataset}-XE-${id}`;
      const previous = await first('SELECT id,archived_at,total_quantity FROM resources WHERE household_id=? AND code=?',[householdId,code]);
      const units = Math.max(...offers.map(o=>o.maxUnits));
      if (previous && (previous.archived_at || previous.total_quantity < units)) {
        result.blockers.push({serviceId:id,reason:'FLEET_UNAVAILABLE'});
        continue;
      }
      resourceId = previous?.id ?? await insert('resources',{
        household_id:householdId,code,name:'Xe đạp phục vụ buổi minh họa',resource_type:'POOL',total_quantity:units,max_people_per_unit:1,
      });
    }
    const intervals = await rows(`SELECT starts_at,ends_at,visibility,sales_status,readiness_status,place_id,
      EXISTS(SELECT 1 FROM slot_offers so JOIN service_offers o ON o.id=so.offer_id AND o.is_active
        WHERE so.slot_id=s.id AND so.is_enabled) enabled
      FROM service_slots s WHERE service_id=? AND archived_at IS NULL AND sales_status<>'CANCELLED'
      AND starts_at<? AND ends_at>?`,[id,dateAt(endExclusive,0),dateAt(startDay,0)]);
    for (const day of days()) {
      const candidates = [];
      const overlaps = (start,end) => intervals.some(row=>+row.starts_at < +end && +row.ends_at > +start);
      const existing = intervals.filter(row=>+row.starts_at>=+dateAt(day,0) && +row.starts_at<+dateAt(day,24)
        && row.visibility==='PUBLIC' && row.sales_status==='OPEN' && row.readiness_status==='CONFIRMED'
        && Number(row.enabled)===1 && String(row.place_id)===placeId && +row.starts_at>+today);
      const need = isMeal ? 2 : 1;
      if (existing.length >= need) {
        result.reused++;
        continue;
      }
      for (const h of times) {
        const start = dateAt(day,h);
        const end = new Date(+start+duration);
        if (+start <= +today+10*60000 || +end > +dateAt(day,23) || overlaps(start,end)) continue;
        candidates.push(start);
        const slot = slotCreateSchema.parse({
          serviceId:id,placeId,startsAt:instant(start),endsAt:instant(end),personCapacity:capacity,
          visibility:'PUBLIC',salesStatus:'OPEN',readinessStatus:'CONFIRMED',readinessNote:marker,
          offers:offers.map(o=>({offerId:o.id})),
          assignments:resourceId ? [{
            resourceId:String(resourceId),quantity:Math.max(...offers.map(o=>o.maxUnits)),allocationMode:'PER_BOOKING_QUOTA',
            rules:offers.map(o=>({offerId:o.id,usageBasis:'PER_UNIT',unitsRequired:1})),
          }] : [],
        });
        const slotId = await tx.createSlot(householdId,owner,slot);
        await tx.saveSlotConfiguration({id:slotId,household_id:householdId,service_id:id},slot);
        intervals.push({starts_at:start,ends_at:end});
        result.slotsAdded++;
        if (existing.length + candidates.length >= need) break;
      }
      if (!existing.length && !candidates.length && +dateAt(day,23)>+today) {
        result.blockers.push({serviceId:id,day,reason:'NO_SAFE_WINDOW'});
      }
    }
  }
  return result;
}
