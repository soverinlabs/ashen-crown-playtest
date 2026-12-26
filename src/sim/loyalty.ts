import { clamp, distance, other } from './data';
import { spyRules } from './spies';
import { fieldXP, lord, type Captain } from './captains';
import type { Pos, Side } from './types';
import { eyes, keeps, mills, point, seen, sides, squadEyes, type Squad, type Year } from './year';

export const loyaltyRules = {
  min: 0,
  max: 10,
  start: 6,
  change: 1,
  loyal: 8,
  wavering: 3,
  delay: 3,
  fight: 30,
  losses: 60,
  half: 0.5,
  hunger: 30,
  bold: 0,
  careful: 1,
  proud: 2,
  hold: 90,
  overlooked: 2,
  local: 14,
  reward: { gold: 30, cooldown: 90 },
  rout: { window: 20, duration: 15, refuge: 9, pace: 1.5 },
  sway: { gold: 80, word: 2, duration: 120, restore: 5 },
  policy: {
    rewardAt: 4,
    wounded: 28,
    boldWarning: 75,
    interval: 120,
    deficit: 0.75,
    reserve: 3,
    plunderHealth: 85,
    raiderPriority: 10,
  },
} as const;
const rules = loyaltyRules;

export function newResolve() {
  return {
    loyalty: Number(rules.start),
    reason: 'At muster',
    rewardAt: 0,
    overlooked: 0,
    hungry: 0,
    holding: 0,
    asideUntil: 0,
    routUntil: 0,
    routed: 0,
    wavered: false,
    fightUntil: 0,
    balance: 0,
    regroupAt: 0,
    losses: [] as number[],
    shocks: [] as number[],
  };
}

export function mood(leader: Captain) {
  return leader.loyalty <= rules.wavering ? 'wavering' : 'steady';
}

export function changeLoyalty(
  leader: Captain,
  rise: boolean,
  reason: string,
  amount: number = rules.change,
) {
  const next = clamp(leader.loyalty + (rise ? amount : -amount), rules.min, rules.max);
  if (leader.loyalty === next) return;
  leader.loyalty = next;
  leader.reason = reason;
  if (next <= rules.wavering) leader.wavered = true;
}

export function unavailable(leader: Captain, tick: number) {
  // Heroes
  if (leader.fighting) return `${leader.name} is dueling.`;
  if (leader.asideUntil > tick)
    return `${leader.name} stands aside for ${leader.asideUntil - tick}s.`;
  if (leader.routUntil > tick) return `${leader.name} is fleeing for ${leader.routUntil - tick}s.`;
  return null;
}

export function sidelined(year: Year, unit: Squad) {
  const leader = year.realms[unit.side].captains?.[unit.army];
  return (
    leader && (leader.fighting || leader.asideUntil > year.tick || leader.routUntil > year.tick)
  );
}

function withdraw(year: Year, side: Side, army: number, goal: Pos) {
  for (const unit of year.units) {
    if (unit.side !== side || unit.army !== army) continue;
    unit.goal = point(goal);
    unit.stance = 'back';
    delete unit.pending;
    delete unit.repeat;
    delete unit.caution;
  }
}

export type CaptainOrder = { type: 'sway'; army: number } | { type: 'reward'; army: number };
export function captainOrder(year: Year, side: Side, { type, army }: CaptainOrder) {
  const realm = year.realms[side];
  const owner = type === 'reward' ? side : other(side);
  const leaders = year.realms[owner].captains;
  const leader = leaders?.[army];
  if (!leaders || !leader || !Number.isInteger(army)) return 'Choose a captain.';
  if (leader.away || leader.fighting) return `${leader.name} is away.`;
  const { tick } = year;
  if (type === 'reward') {
    if (leader.asideUntil > tick) return unavailable(leader, tick);
    if (leader.rewardAt > tick) return `Wait ${leader.rewardAt - tick}s to reward ${leader.name}.`;
    if (leader.loyalty === rules.max) return 'Already fully loyal.';
    const price = year.heroes?.half[side] ? rules.reward.gold / 2 : rules.reward.gold;
    if (realm.gold < price) return `You need ${price} gold.`;
    realm.gold -= price;
    if (year.heroes) year.heroes.half[side] = false;
    leader.rewardAt = tick + rules.reward.cooldown;
    changeLoyalty(leader, true, 'Rewarded');
    for (const proud of leaders) {
      if (proud.temper !== rules.proud || proud.away) continue;
      if (leader === proud) proud.overlooked = 0;
      else if (++proud.overlooked >= rules.overlooked) {
        proud.overlooked = 0;
        changeLoyalty(proud, false, 'Passed over twice');
      }
    }
    return null;
  }
  const view = eyes(year, side);
  if (!year.units.some((unit) => unit.side === owner && unit.army === army && seen(view, unit)))
    return 'Bring that army into sight.';
  if (leader.asideUntil > tick) return 'Already standing aside.';
  if (mood(leader) !== 'wavering') return `${leader.name} is steady.`;
  const { gold, word, duration } = rules.sway;
  if (realm.gold < gold || realm.word < word) return `You need ${gold} gold and ${word} Word.`;
  realm.gold -= gold;
  realm.word -= word;
  leader.asideUntil = tick + duration;
  leader.routUntil = 0;
  withdraw(year, owner, army, keeps[owner]);
  year.news.push({
    tick,
    morale: true,
    text: `${side === 'player' ? 'You' : 'Veyra'} swayed ${leader.name}. Their army stands aside for ${duration}s.`,
  });
  return null;
}

export function crossesCareful(year: Year, side: Side, ids: string[]) {
  const friends = year.units.filter((unit) => unit.side === side);
  const careful = friends.filter(
    (unit) =>
      year.realms[side].captains![unit.army].temper === rules.careful && ids.includes(unit.id),
  );
  if (!careful.length) return false;
  const view = eyes(year, side);
  const rivals = year.units.filter((unit) => unit.side !== side && seen(view, unit));
  return careful.some((unit) => {
    const nearby = (other: Pos) => distance(unit, other) < rules.local;
    return rivals.filter(nearby).length > friends.filter(nearby).length;
  });
}

export function casualty(year: Year, side: Side, army: number, kill: boolean) {
  const leader = year.realms[side].captains![army];
  if (!leader.fightUntil) leader.fightUntil = year.tick + rules.fight;
  if (kill) leader.balance++;
  else {
    leader.balance--;
    if (year.tick >= leader.regroupAt) leader.losses.push(year.tick);
    leader.shocks.push(year.tick);
  }
}

function regroup(year: Year, side: Side, army: number, leader: Captain, survivors: Squad[]) {
  const { tick } = year;
  const half = (losses: number[]) =>
    losses.length >= (survivors.length + losses.length) * rules.half;
  if (leader.losses.length && half(leader.losses)) {
    changeLoyalty(leader, false, 'Lost half the army');
    leader.regroupAt = leader.losses[0] + rules.losses;
    leader.losses.length = 0;
  }
  if (leader.shocks.length < spyRules.rout.losses || !half(leader.shocks)) return;
  leader.shocks.length = 0;
  if (leader.loyalty > spyRules.rout.loyalty) return;
  if (!survivors.length || (!leader.away && fieldXP(leader) >= lord) || unavailable(leader, tick))
    return;
  const home = keeps[side];
  const lead = survivors[0];
  if (distance(lead, home) <= rules.rout.refuge) return;
  const sites = [
    home,
    ...year.seats.filter((seat) => seat.oath === side),
    ...year.villages!.filter((site) => site.owner === side),
  ];
  if (year.realms[side].mill) sites.push(mills[side]);
  const refuge = sites.reduce((best, site) =>
    distance(lead, site) < distance(lead, best) ? site : best,
  );
  leader.routUntil = tick + rules.rout.duration;
  leader.routed++;
  withdraw(year, side, army, refuge);
  year.news.push({
    tick,
    morale: true,
    mark: 'rout',
    text: `${leader.name} broke! Falling back for ${rules.rout.duration}s.`,
  });
}

export function moraleTick(year: Year) {
  const { tick } = year;
  for (const side of sides) {
    const realm = year.realms[side];
    for (const [army, leader] of realm.captains!.entries()) {
      if (leader.fightUntil === tick) {
        if (leader.balance > 0) changeLoyalty(leader, true, 'Won a fight');
        leader.fightUntil = leader.balance = 0;
      }
      while (leader.losses[0] < tick - rules.losses) leader.losses.shift();
      while (leader.shocks[0] < tick - rules.rout.window) leader.shocks.shift();
      if (leader.losses.at(-1) === tick || leader.shocks.at(-1) === tick)
        regroup(
          year,
          side,
          army,
          leader,
          year.units.filter((unit) => unit.side === side && unit.army === army),
        );
      leader.hungry = realm.food ? 0 : leader.hungry + 1;
      if (leader.hungry === rules.hunger) {
        changeLoyalty(leader, false, 'Hungry');
        leader.hungry = 0;
      }
      if (leader.asideUntil === tick) {
        leader.loyalty = rules.sway.restore;
        leader.reason = 'Returned to duty';
        year.news.push({ tick, morale: true, text: `${leader.name} has returned to duty.` });
      }
    }
  }
}

export function holdTick(year: Year, side: Side, rivals: Squad[]) {
  for (const [army, leader] of year.realms[side].captains!.entries()) {
    if (leader.temper !== rules.bold || leader.away || leader.fighting) continue;
    const view = rivals.length ? squadEyes(year, side, undefined, army) : [];
    const held = rivals.some((foe) => seen(view, foe));
    leader.holding = held ? leader.holding + 1 : 0;
    if (leader.holding === rules.hold) {
      changeLoyalty(leader, false, 'Held back in sight of rivals');
      leader.holding = 0;
    }
  }
}
