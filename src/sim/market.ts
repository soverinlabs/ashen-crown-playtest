import type { Year } from './year';

export type CartAction =
  'cart-pay' | 'cart-lift' | 'cart-steal' | 'cart-check' | 'cart-proof' | 'cart-leave';
export function dispute(y: Year) {
  const h = y.household;
  return !!(
    y.openCampaign &&
    h?.localStart &&
    (!h.day || h.day.stage === 'home') &&
    !h.cart &&
    !h.cargo &&
    !h.mission &&
    !h.freight &&
    !h.done?.length &&
    !h.atWar &&
    !h.fed.some(Boolean)
  );
}
// Both buyers compete for the same first catch. Buying bread uses the baker's oven.
export function hasCatch(y: Year) {
  const h = y.household;
  return h?.cart === 'cart-lift' && !h.traded?.includes(5) && y.realms.player.food >= 6;
}

export function liviaOffer(y: Year, buyer?: 'crew' | 'baker') {
  const h = y.household;
  return (
    h?.day?.stage === 'safe' &&
    !h.day.shipment &&
    !h.freight &&
    !h.porter &&
    !h.restock &&
    !h.mission &&
    !h.cargo &&
    !h.atWar &&
    !y.winner &&
    y.realms.player.gold >= 2 &&
    ((buyer !== 'crew' && !h.traded?.includes(1)) || (buyer !== 'baker' && !h.traded?.includes(5)))
  );
}

export function nextBuyer(y: Year) {
  const h = y.household;
  if (h?.cart !== 'cart-lift') return;
  if (h.baked) return { shop: 'trade-5', name: 'dock crew', extra: 2 };
  if (h.lunchAt !== undefined && (h.restock || !h.traded?.includes(1)))
    return { shop: 'trade-1', name: 'baker', extra: 3 };
}

export function backedBySeller(y: Year) {
  const h = y.household;
  return (
    h?.day?.stage === 'safe' ||
    h?.cart === 'cart-pay' ||
    h?.cart === 'cart-proof' ||
    (h?.cart === 'cart-lift' && !!h.sharedMeal)
  );
}

// Fixed lots keep receipts valid across saves. Positive stock goes to Veyra.
const trades = [
  ['Sawmill', 'timber', 5, 3, 0x427069, 'Fresh boards for repairs at home.'],
  ['Bakehouse', 'food', 6, 2, 0xa8482e, 'The morning loaves are ready.'],
  ['Boatbuilder', 'timber', -5, -2, 0x375578, 'They need boards for a fishing boat.'],
  ['Stone yard', 'stone', 5, 3, 0x746284, 'Cut stone for construction.'],
  ['Road crew', 'stone', -5, -2, 0x966134, 'They need stone to mend the road.'],
  ['Workers’ kitchen', 'food', -6, -1, 0x66763e, 'The cooks need food for the next shift.'],
] as const;
// Append only. The lot number identifies an individual basket in saved orders.
const stands = [
  [-263, -5],
  [-289, -131],
  [-279, -114],
  [-268, -134],
  [-255, -189],
  [-296, 54],
  [-248, -27],
  [-236, -26],
  [-219, -27],
  [-261, 25],
  [-249, 25],
  [-236, 25],
  [-236, -47],
  [-279, 68],
  [-266, 73],
  [-271, 80],
  [-252, 103],
  [-255, 107],
  [-269, 117],
  [-274, 118],
  [-276, 112],
  [-308, 112],
  [-299, 108],
  [-144, -72],
  [-145, -97],
  [-184, -77],
  [-179, -89],
];
export function fruitLot(x: number, z: number) {
  const index = stands.findIndex(([u, v]) => Math.round(x) === u && Math.round(z) === v);
  return index < 0 ? undefined : 60 + index;
}
export const fruitStandCount = stands.length;
export function isFruit(id: number) {
  return id >= 60 && id < 60 + stands.length;
}
export function business(id: number) {
  if (isFruit(id))
    return {
      name: 'Fruit stand',
      item: 'food' as const,
      count: 6,
      cost: 2,
      color: 0xb45731,
      why: 'One basket holds six portions.',
      label: 'Buy 6 food · 2 gold',
    };
  const [name, item, count, cost, color, why] = trades[id % trades.length];
  const label =
    (count > 0 ? 'Buy ' : 'Sell ') +
    Math.abs(count) +
    ' ' +
    item +
    ' · ' +
    Math.abs(cost) +
    ' gold';
  return { name, item, count, cost, color, why, label };
}
export function validLot(y: Year, id: number) {
  if (!Number.isSafeInteger(id) || id < 0) return false;
  if (id < 100) return id < 15 || isFruit(id);
  const index = Math.floor(id / 10) - 10;
  return index < (y.villages?.length ?? 0) && id % 10 < 4 + (index % 3);
}
