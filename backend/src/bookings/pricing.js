import { AppError } from '../shared/errors.js';
import { amount, multiply, hourlyAmount } from './models.js';

// Pure pricing shared by estimates and committed quotes. Capacity belongs to
// AvailabilityService; calling this function never reserves anything.
export function servicePrice(offer, { participants, units = 1, minutes, addons = [] }, price = offer.unitPriceVnd) {
  if (!Number.isInteger(participants) || participants < offer.minParticipants || participants > offer.maxParticipants ||
      !Number.isInteger(units) || units < 1 || (offer.pricingType !== 'PER_UNIT' && units !== 1) ||
      (offer.pricingType === 'PER_UNIT' && (units > offer.maxUnits || participants > units * offer.participantsPerUnit))) {
    throw new AppError('INVALID_REQUEST');
  }
  if (offer.pricingType === 'PER_HOUR' && (!Number.isInteger(minutes) || minutes < 1)) throw new AppError('INVALID_REQUEST');
  if (new Set(addons.map(a => a.key)).size !== addons.length) throw new AppError('INVALID_REQUEST');
  const quantity = offer.pricingType === 'PER_PERSON' ? participants : offer.pricingType === 'PER_UNIT' ? units :
    offer.pricingType === 'PER_HOUR' ? Math.round(minutes / 60 * 10000) / 10000 : 1;
  const lines = addons.map(a => {
    const approved = offer.addons.find(item => item.key === a.key && item.isActive);
    if (!approved || !Number.isInteger(a.quantity) || a.quantity < 1 || a.quantity > approved.maxQuantity) throw new AppError('INVALID_REQUEST');
    return { key: a.key, name: approved.name, quantity: a.quantity, unit_price_vnd: approved.unitPriceVnd, amount_vnd: multiply(approved.unitPriceVnd, a.quantity) };
  });
  return { quantity, unitPriceVnd: Number(price), baseAmountVnd: offer.pricingType === 'PER_HOUR' ? hourlyAmount(price, minutes) : multiply(price, quantity),
    addonsAmountVnd: amount(lines.reduce((sum, a) => sum + BigInt(a.amount_vnd), 0n)), addons: lines };
}
