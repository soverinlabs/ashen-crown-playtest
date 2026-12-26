import { distance } from './data';
// Heroes
import { rider } from './heroes';
import { changeLoyalty, newResolve, sidelined } from './loyalty';
import { politics } from './politics';
import type { Pos, Side } from './types';
import type { Year } from './year';

export const captains = [
  { name: 'Bran', nature: 'Bold', trait: 'On Press, charges past his goal.' },
  { name: 'Nessa', nature: 'Careful', trait: 'Stops for orders when outnumbered.' },
  { name: 'Tove', nature: 'Proud', trait: 'Needs two orders to fall back.' },
];
export const rivals = [
  { name: 'Rusk', nature: 'Headstrong', trait: 'Rushes ahead on Press.' },
  { name: 'Edda', nature: 'Watchful', trait: 'Waits for orders when outnumbered.' },
  { name: 'Valen', nature: 'Defiant', trait: 'Needs two orders to withdraw.' },
];
export const traits = {
  Raider: 'Burn undefended villages in 6s.',
  Steward: 'Villages with your garrison yield 20% more.',
  Hunter: 'Deal 10% more damage on Press.',
  Shield: 'Take 10% less damage on Hold.',
};
export type Trait = keyof typeof traits;
export const { veteran, lord } = politics.ranks;
export function newCaptains(side: Side) {
  return (side === 'player' ? captains : rivals).map((person, army) => ({
    ...person,
    ...rider(army),
    ...newResolve(),
    xp: 0,
    lastDeed: '',
    inherited: 0,
    earned: { Raider: 0, Steward: 0, Hunter: 0, Shield: 0 },
    specialty: null as Trait | null,
  }));
}
export type Captain = ReturnType<typeof newCaptains>[number];
export const fieldXP = (leader: Captain) =>
  leader.inherited
    ? Object.values(leader.earned).reduce((sum, value) => sum + value, 0)
    : leader.xp;
export const rank = (xp: number) => (xp >= lord ? 'Lord' : xp >= veteran ? 'Veteran' : 'Captain');
const deeds = {
  seal: ['Shield', 2, 'Sealed the'],
  cleanse: ['Steward', 1, 'Cleansed'],
  relic: ['Hunter', 2, 'Found the'],
  shard: ['Hunter', 3, 'Found the'],
  feud: ['Raider', 2, 'Won a feud with'],
  duel: ['Hunter', 3, 'Won a duel against'],
  kill: ['Hunter', 1, 'Defeated'],
  claim: ['Steward', 1, 'Claimed'],
  raid: ['Raider', 2, 'Raided'],
  guard: ['Shield', 2, 'Guarded'],
  oath: ['Shield', 3, 'Won the oath of'],
} as const;

export function earn(year: Year, side: Side, army: number, deed: keyof typeof deeds, place = '') {
  const leader = year.realms[side].captains?.[army];
  if (!leader || leader.away) return;
  const [trait, points, verb] = deeds[deed];
  const text = `${verb} ${place}`.trim();
  leader.lastDeed = `${text} · +${points} XP`;
  year.facts?.deeds.push({
    tick: year.tick,
    name: leader.name,
    points,
    text,
  });
  const before = rank(leader.xp);
  leader.earned[trait] += points;
  leader.xp = leader.inherited ? Math.max(leader.inherited, fieldXP(leader)) : leader.xp + points;
  if (before === rank(leader.xp)) return;
  changeLoyalty(leader, true, 'Promoted');
  if (!leader.specialty) {
    let best: Trait = trait;
    const score = (key: Trait) => leader.earned[key] * politics.ranks.weight[key];
    for (const key of Object.keys(traits) as Trait[]) if (score(key) > score(best)) best = key;
    leader.specialty = best;
  }
  const reward =
    leader.xp >= lord ? 'Army damage +10%.' : `${leader.specialty} · ${traits[leader.specialty]}`;
  year.news.push({
    tick: year.tick,
    promotion: true,
    text: `${side === 'enemy' ? 'Veyra’s ' : ''}${leader.name} became ${rank(leader.xp)}. ${reward}`,
  });
}

export function earnNearest(
  year: Year,
  side: Side,
  site: Pos,
  deed: 'seal' | 'cleanse' | 'feud',
  name: string,
  radius = Infinity,
) {
  const unit = year.units
    .filter(
      (unit) =>
        unit.side === side &&
        !sidelined(year, unit) &&
        !year.realms[side].captains![unit.army].away,
    )
    .sort((left, right) => distance(left, site) - distance(right, site))[0];
  if (unit && distance(unit, site) <= radius) earn(year, side, unit.army, deed, name);
}

export function atCourt(
  year: Year,
  side: Side,
  seat: Pos & { name?: string },
  deed: 'guard' | 'oath',
) {
  if (!year.realms[side].captains) return;
  const holders = year.units.filter(
    (unit) => unit.side === side && !sidelined(year, unit) && distance(unit, seat) < 4.5,
  );
  const holder = holders[0];
  if (deed === 'oath')
    for (const army of new Set(holders.map((unit) => unit.army)))
      changeLoyalty(year.realms[side].captains![army], true, 'Won an oath');
  if (holder) earn(year, side, holder.army, deed, seat.name);
}
