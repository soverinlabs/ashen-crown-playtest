import type { Resource } from './keep';
import type { Pos, Side } from './types';
import type { Year } from './year';

type Pair = Record<Side, number>;
export type Source =
  | 'farm'
  | 'wood'
  | 'quarry'
  | 'Mill'
  | 'Tax'
  | 'Highmere'
  | 'Tribute'
  | 'Trade'
  | 'Plunder'
  | 'Roads'
  | 'Reserve'
  | 'Upkeep';
export type WarRecord = {
  samples: { tick: number; villages: Pair; strength: Pair }[];
  oaths: { tick: number; text: string; lead: number }[];
  losses: (Pos & { tick: number; side: Side })[];
  breaches: { tick: number; text: string; word: number; favor: number }[];
  deeds: { tick: number; name: string; points: number; text: string }[];
  income: { tick: number; source: Source; resource: Resource; amount: number }[];
};

export function sample(year: Year) {
  const villages = { player: 0, enemy: 0 };
  const strength = { player: 0, enemy: 0 };
  for (const site of year.villages!) if (site.owner !== 'neutral') villages[site.owner]++;
  for (const unit of year.units) strength[unit.side] += unit.hp;
  year.facts!.samples.push({ tick: year.tick, villages, strength });
}

export function receipt(
  year: Year,
  side: Side,
  source: Source,
  resource: Resource,
  amount: number,
) {
  if (side === 'player' && amount)
    year.facts?.income.push({ tick: year.tick, source, resource, amount });
}
