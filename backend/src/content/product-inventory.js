import { z } from 'zod';
import { AppError } from '../shared/errors.js';
import { databaseIdSchema } from '../shared/validation.js';
import { json } from '../services/models.js';
import { amount } from '../bookings/models.js';

export const productUnits = ['KG','GRAM','LITRE','BOTTLE','BOX','PACK','FRUIT','PIECE','OTHER'];
export const productUnit = z.enum(productUnits);
export const stockQuantity = z.number().int().min(0).max(1_000_000_000_000);
export const inventoryInput = z.strictObject({unit:productUnit,physicalMinor:stockQuantity});
export const inventoryUpdate = inventoryInput.extend({expectedPhysicalMinor:stockQuantity});
export const pickupPlaceId = databaseIdSchema;

export function isProductQuantity(unit, quantity) {
  return productUnits.includes(unit) && Number.isSafeInteger(quantity) && quantity >= 0 &&
    (['KG','LITRE'].includes(unit) || quantity % 1000 === 0);
}

export const productAmount = (price, quantity) => amount((BigInt(price)*BigInt(quantity)+500n)/1000n);

export function productPrice(details) {
  return {
    pricingMode:details.pricingMode ?? (details.referencePriceVnd == null ? 'CONTACT' : 'REFERENCE'),
    fixedPriceVnd:details.fixedPriceVnd ?? null,
    saleUnit:details.saleUnit ?? null,
  };
}

export async function stockView(tx, productId, lock=false) {
  const row=await tx.productStock(productId,lock);
  if(!row)return null;
  const stock={unit:row.unit_code,physicalMinor:Number(row.physical_minor),heldMinor:0,committedMinor:0};
  for(const promise of await tx.productPromises(productId,lock)){
    stock[promise.status==='HELD'?'heldMinor':'committedMinor']+=Number(promise.quantity_minor);
  }
  return {...stock,availableMinor:Math.max(0,stock.physicalMinor-stock.heldMinor-stock.committedMinor)};
}

export async function updateStock(tx, root, input) {
  if(!isProductQuantity(input.unit,input.physicalMinor))throw new AppError('INVALID_REQUEST');
  const current=await stockView(tx,root.id,true);
  if(input.expectedPhysicalMinor!==undefined&&current?.physicalMinor!==input.expectedPhysicalMinor)
    throw new AppError('STALE_VERSION');
  const promised=(current?.heldMinor??0)+(current?.committedMinor??0);
  if(input.physicalMinor<promised||(promised>0&&current.unit!==input.unit))
    throw new AppError('PRODUCT_STOCK_COMMITTED');
  await tx.saveProductStock(root.id,root.household_id,input.unit,input.physicalMinor);
}

export async function pickupInfo(tx,row,details) {
  if(details.pickupPlaceId)return tx.productPickupPlace(row.household_id,details.pickupPlaceId);
  const address=details.pricingMode==='FIXED'?row.household_address:details.pickup||row.pickup;
  return address ? {title:row.household_title,address,phone:row.contact_phone??null} : null;
}

export async function productPurchaseState(tx,row,lock=false){
  const details=json(row.details)??{};
  const price=productPrice(details);
  const pickup=await pickupInfo(tx,row,details);
  const stock=price.pricingMode==='FIXED'?await stockView(tx,row.id,lock):null;
  const availableMinor=stock?.unit===price.saleUnit?stock.availableMinor:0;
  const state=row.supply_status!=='AVAILABLE'||(row.operation_status&&row.operation_status!=='NORMAL')?'PAUSED':
    details.availability==='ASK'?'ASK':
    details.availability==='SEASONAL'?'SEASONAL':
    details.availability==='OUT_OF_STOCK'?'SOLD_OUT':
    price.pricingMode!=='FIXED'?'CONTACT':
    details.availability!=='IN_STOCK'||!price.fixedPriceVnd||!pickup?'UNAVAILABLE':
    availableMinor>0?'BUY':'SOLD_OUT';
  return {...price,availableMinor,pickup,purchaseState:state};
}

export function createProductInventoryQueries(execute,rows,first){
  return {
    productStock:(id,lock=false)=>first(`SELECT * FROM product_inventory WHERE product_id=?${lock?' FOR UPDATE':''}`,[id]),
    productPromises:(id,lock=false)=>rows(`SELECT s.status,i.quantity_minor
      FROM booking_product_items i JOIN reservation_sets s ON s.id=i.reservation_set_id AND s.household_id=i.household_id
      WHERE i.product_id=? AND i.picked_up_at IS NULL AND s.released_at IS NULL
        AND (s.status='COMMITTED' OR (s.status='HELD' AND s.expires_at>UTC_TIMESTAMP(6)))
      ORDER BY i.id${lock?' FOR UPDATE':''}`,[id]),
    saveProductStock:(id,householdId,unit,physical)=>execute(`INSERT INTO product_inventory (product_id,household_id,unit_code,physical_minor)
      VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE unit_code=?,physical_minor=?`,[id,householdId,unit,physical,unit,physical]),
    productPickupPlace:(householdId,id)=>first(`SELECT r.title,
      NULLIF(JSON_UNQUOTE(JSON_EXTRACT(r.details,'$.address')),'') address,
      JSON_UNQUOTE(JSON_EXTRACT(r.details,'$.contact_phone')) phone
      FROM places p JOIN content_revisions r ON r.id=p.published_revision_id AND r.place_id=p.id AND r.status='APPROVED'
      WHERE p.id=? AND p.household_id=? AND p.archived_at IS NULL AND p.supply_status='AVAILABLE' AND p.visibility='VISIBLE'
      AND NULLIF(JSON_UNQUOTE(JSON_EXTRACT(r.details,'$.address')),'') IS NOT NULL`,[id,householdId]),
  };
}
