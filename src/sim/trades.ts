// Survey center IDs are shared with the island labels and saved locations.
export const trades = ['nets', 'kiln', 'forge', 'hoist', 'vine', 'cloth', 'grain', 'salt'] as const;
type Trade = (typeof trades)[number];
type Roof = 0 | 1 | 2 | 7 | 8;
export const townPlans: readonly [main: Roof, secondary: Roof, local: Trade, other: Trade][] = [
  [7, 1, 'salt', 'nets'],
  [1, 0, 'forge', 'grain'],
  [7, 0, 'nets', 'hoist'],
  [8, 2, 'kiln', 'cloth'],
  [0, 8, 'kiln', 'vine'],
  [2, 1, 'grain', 'forge'],
  [0, 2, 'grain', 'cloth'],
  [2, 0, 'vine', 'grain'],
  [1, 2, 'cloth', 'forge'],
  [1, 7, 'hoist', 'nets'],
  [0, 7, 'grain', 'hoist'],
  [8, 7, 'cloth', 'vine'],
  [7, 2, 'vine', 'cloth'],
  [7, 8, 'salt', 'vine'],
  [2, 7, 'cloth', 'grain'],
  [1, 0, 'forge', 'cloth'],
  [1, 2, 'forge', 'hoist'],
  [1, 0, 'grain', 'salt'],
  [1, 7, 'salt', 'hoist'],
  [7, 0, 'hoist', 'salt'],
  [0, 1, 'hoist', 'forge'],
  [8, 7, 'cloth', 'salt'],
  [7, 8, 'kiln', 'salt'],
  [8, 2, 'grain', 'cloth'],
  [8, 7, 'salt', 'kiln'],
  [0, 2, 'nets', 'grain'],
  [2, 8, 'vine', 'kiln'],
  [0, 1, 'nets', 'salt'],
  [1, 2, 'salt', 'forge'],
  [2, 0, 'hoist', 'nets'],
  [7, 1, 'forge', 'salt'],
  [1, 0, 'cloth', 'grain'],
  [1, 2, 'cloth', 'grain'],
  [0, 2, 'kiln', 'grain'],
  [2, 7, 'hoist', 'cloth'],
  [0, 7, 'vine', 'nets'],
  [2, 0, 'vine', 'cloth'],
  [1, 7, 'nets', 'cloth'],
  [0, 1, 'grain', 'vine'],
  [7, 2, 'cloth', 'kiln'],
];

// One order per surveyed hamlet, in survey order. Keep these stable across terrain revisions.
// Forests supply timber, meadows grow food, and marsh and desert salt houses buy it.
// prettier-ignore
export const hamletTrades: readonly Trade[] = [
  'hoist', 'cloth', 'hoist', 'forge', 'grain', 'cloth', 'hoist', 'kiln',
  'hoist', 'cloth', 'hoist', 'forge', 'grain', 'cloth', 'grain', 'cloth',
  'vine', 'grain', 'forge', 'kiln', 'grain', 'salt', 'vine', 'cloth',
  'salt', 'grain', 'cloth', 'vine', 'grain', 'forge', 'kiln', 'grain',
  'salt', 'hoist', 'kiln', 'hoist', 'cloth', 'hoist', 'forge', 'grain',
  'cloth', 'hoist', 'kiln', 'hoist', 'cloth', 'hoist', 'forge', 'grain',
  'vine', 'cloth', 'salt', 'cloth', 'salt', 'cloth', 'hoist', 'kiln',
  'grain', 'cloth', 'vine', 'grain', 'forge', 'kiln', 'grain', 'kiln',
  'cloth', 'forge', 'salt', 'salt', 'kiln', 'vine', 'cloth', 'grain',
  'cloth', 'cloth', 'forge', 'salt', 'hoist', 'cloth', 'hoist', 'forge',
  'grain', 'cloth', 'hoist', 'kiln', 'hoist', 'cloth', 'hoist', 'forge',
  'grain', 'vine', 'grain', 'forge', 'kiln', 'grain', 'salt', 'vine',
  'cloth', 'grain', 'cloth', 'vine', 'grain', 'forge', 'kiln', 'grain',
  'salt', 'vine', 'cloth', 'cloth', 'grain', 'cloth', 'vine', 'grain',
  'forge', 'kiln', 'grain', 'hoist', 'kiln', 'hoist', 'cloth', 'hoist',
  'salt', 'vine', 'cloth', 'grain', 'cloth', 'vine', 'grain', 'forge',
  'kiln', 'forge', 'grain', 'salt', 'vine', 'cloth', 'grain', 'cloth',
  'hoist', 'kiln', 'hoist', 'cloth', 'hoist', 'forge', 'grain', 'cloth',
];

// Positive quantities enter Veyra's inventory. Keep the trade order stable for saved receipts.
const offers = {
  nets: { name: 'Boat repair', item: 'timber', count: -2, cost: -4 },
  kiln: { name: 'Brick kiln', item: 'stone', count: 2, cost: 2 },
  forge: { name: 'Forge', item: 'stone', count: -2, cost: -4 },
  hoist: { name: 'Timber yard', item: 'timber', count: 2, cost: 2 },
  vine: { name: 'Vineyard', item: 'food', count: 4, cost: 3 },
  cloth: { name: 'Weaving house', item: 'timber', count: -2, cost: -3 },
  grain: { name: 'Granary', item: 'food', count: 4, cost: 2 },
  salt: { name: 'Salt house', item: 'food', count: -4, cost: -5 },
} as const;
export function workshopOffer(id: number) {
  if (!Number.isSafeInteger(id) || id < 0) return;
  const site = Math.floor(id / trades.length);
  const plan = townPlans[site];
  const trade = trades[id % trades.length];
  if (
    plan ? trade === plan[2] || trade === plan[3] : trade === hamletTrades[site - townPlans.length]
  )
    return offers[trade];
}

const needs: Partial<Record<Trade, string>> = {
  nets: 'Repair a family’s fishing boat',
  forge: 'Rebuild the smith’s broken hearth',
  cloth: 'Replace a weaver’s loom',
  salt: 'Feed the salt workers’ families',
};
export function aidReason(id: number): string {
  return workshopOffer(id) ? (needs[trades[id % trades.length]] ?? '') : '';
}

export function canClaim(id: number, from: number | undefined): boolean {
  const offer = workshopOffer(id);
  return (
    from !== undefined &&
    !!aidReason(from) &&
    Math.floor(id / trades.length) !== Math.floor(from / trades.length) &&
    offer?.item === 'food' &&
    offer.count === 4
  );
}

const foodSites = [...townPlans, ...hamletTrades].flatMap((_, site) =>
  trades.map((_, i) => site * trades.length + i).filter((id) => workshopOffer(id)?.count === 4),
);
export function hasClaimSite(from: number, spent?: readonly number[], except?: number) {
  return foodSites.some((id) => id !== except && !spent?.includes(id) && canClaim(id, from));
}
