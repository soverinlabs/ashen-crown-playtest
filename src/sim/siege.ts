import { sanctuary } from './ashen';
import { rulers, type Region } from './courts';
import { distance, other } from './data';
import { capacity, type Resource } from './keep';
import { production, villageYield, type Village } from './holdings';
import { parleyRules } from './parley';
import { courtYield, note } from './politics';
import { carries, lostArmy, relicIds } from './relics';
import type { Pos, Side } from './types';
import { receipt } from './war-record';
import {
  clock,
  keeps,
  point,
  season,
  sides,
  title,
  type Seat,
  type Shot,
  type Squad,
  type Year,
} from './year';

export const siegeRules = {
  wallRadius: 7.5,
  towerHealth: 100,
  towerVulnerability: 2,
  gateHealth: 110,
  breachDamage: 160,
  towerRange: 13,
  towerDamage: 5,
  towerInterval: 3,
  wallsBonus: 1.35,
  gateScratch: 0.06,
  campReach: 16,
  campSeconds: 30,
  campClear: 12,
  climbSeconds: 10,
  climbReach: 10,
  ladderCap: 2,
  ladderTimber: 15,
  rebuildTimber: 20,
  rebuildStone: 15,
  rebuildSeconds: 30,
  sallySeconds: 40,
  termsSeconds: 180,
  termsGold: 40,
  termsWord: 3,
  termsFavor: 2,
} as const;

type Favor = (year: Year, seat: Seat, side: Side, amount: number, deed: string) => void;

export type Tower = Pos & {
  id: number;
  hp: number;
  max: number;
  fired: number;
  rebuild: number | null;
};

export type Gate = Pos & {
  hp: number;
  max: number;
  openUntil: number;
};

export type Fort = {
  towers: Tower[];
  gate: Gate;
  camp: { since: number; clear: number } | null;
  presence: number;
  sallyUntil: number;
  ladders: number;
};

export type SiegePay =
  | { kind: 'gold'; amount: number }
  | { kind: 'village'; id: string }
  | { kind: 'oath'; court: Region };

export type SiegeOrder =
  | { type: 'siege'; action: 'ladder'; id: string }
  | { type: 'siege'; action: 'rebuild'; tower: number }
  | { type: 'siege'; action: 'sally' }
  | { type: 'siege'; action: 'offer'; pay: SiegePay }
  | { type: 'siege'; action: 'accept' | 'decline' };

type Ladder = {
  id: string;
  side: Side;
  seconds: number;
  climbed: boolean;
};

type Offer = { side: Side; expires: number; pay: SiegePay };
type Peace = { until: number; giver: Side; taker: Side; pay: SiegePay };

export const keepName = (side: Side) => (side === 'player' ? 'Dawn Keep' : 'Dusk Keep');

function place(home: Pos, angle: number, radius: number): Pos {
  const x = Math.round((home.x + Math.cos(angle) * radius) * 1000) / 1000;
  const z = Math.round((home.z + Math.sin(angle) * radius) * 1000) / 1000;
  return { x: Object.is(x, -0) ? 0 : x, z: Object.is(z, -0) ? 0 : z };
}

function fortOf(side: Side): Fort {
  const home = keeps[side];
  const toward = side === 'player' ? 1 : -1;
  const r = siegeRules.wallRadius;
  const gateAngle = toward > 0 ? 0 : Math.PI;
  const towers: Tower[] = [0, 1, 2, 3].map((id) => {
    const angle = gateAngle + Math.PI / 4 + id * (Math.PI / 2);
    return {
      id,
      ...place(home, angle, r),
      hp: siegeRules.towerHealth,
      max: siegeRules.towerHealth,
      fired: -99,
      rebuild: null,
    };
  });
  return {
    towers,
    gate: {
      ...place(home, gateAngle, r),
      hp: siegeRules.gateHealth,
      max: siegeRules.gateHealth,
      openUntil: 0,
    },
    camp: null,
    presence: 0,
    sallyUntil: 0,
    ladders: 0,
  };
}

export function newSiege() {
  return {
    forts: { player: fortOf('player'), enemy: fortOf('enemy') } as Record<Side, Fort>,
    ladders: {} as Record<string, Ladder>,
    offer: null as Offer | null,
    peace: null as Peace | null,
    stats: {
      camps: 0,
      campWars: { player: false, enemy: false },
      sallies: 0,
      sallyWars: { player: false, enemy: false },
      climbs: 0,
      gatesBroken: 0,
      towersLost: 0,
      towersRebuilt: 0,
      termsOffered: 0,
      termsAccepted: 0,
      termsBroken: 0,
      ladderOrders: 0,
    },
  };
}
export type Siege = ReturnType<typeof newSiege>;

function news(year: Year, text: string, side?: Side) {
  year.news.push({ tick: year.tick, text, world: true, ...(side && { side }) });
}

export function gateOpen(fort: Fort, tick: number) {
  return fort.gate.hp <= 0 || fort.gate.openUntil > tick;
}

export function canStrikeKeep(year: Year, unit: Squad, foe: Side) {
  const siege = year.siege;
  if (!siege) return true;
  if (siege.peace && siege.peace.until > year.tick) return false;
  const fort = siege.forts[foe];
  // Both sides need a supply line across the river before a keep can fall.
  if (
    year.household &&
    (!fort.camp ||
      !year.villages?.some(
        (v) => v.owner === unit.side && v.burnedUntil <= year.tick && v.x * keeps[foe].x > 0,
      ))
  )
    return false;
  if (fort.gate.hp <= 0) return true;
  return !!siege.ladders[unit.id]?.climbed;
}

export function siegeView(year: Year, side: Side, visible: { id: string }[] = []) {
  const siege = year.siege!;
  const rival = other(side);
  return {
    home: {
      ...siege.forts[side],
      gate: { ...siege.forts[side].gate },
      towers: siege.forts[side].towers.map((tower) => ({ ...tower })),
    },
    rival: {
      ...siege.forts[rival],
      gate: { ...siege.forts[rival].gate },
      towers: siege.forts[rival].towers.map((tower) => ({ ...tower })),
    },
    ladders: Object.values(siege.ladders)
      .filter(
        (item) =>
          item.side === side || (item.seconds > 0 && visible.some((unit) => unit.id === item.id)),
      )
      .map((item) => ({ ...item })),
    offer: siege.offer,
    peace: siege.peace,
    stats: { ...siege.stats },
  };
}

function wallsBuilt(year: Year, side: Side) {
  return !!year.realms[side].keep?.built.includes('walls');
}

function yardBuilt(year: Year, side: Side) {
  return !!year.realms[side].keep?.built.includes('siegeYard');
}

function rivalsNear(year: Year, side: Side, place: Pos, reach: number) {
  return year.units.some(
    (unit) => unit.side !== side && distance(unit, place) <= reach && unit.hp > 0,
  );
}

function describePay(year: Year, pay: SiegePay, incoming = false) {
  if (pay.kind === 'gold') return `${pay.amount} gold`;
  if (pay.kind === 'village') {
    const site = year.villages?.find((village) => village.id === pay.id);
    return site ? site.name : 'a village';
  }
  const seat = year.seats.find((item) => item.id === pay.court);
  return seat ? `${incoming ? 'your' : 'their'} oath at ${seat.name}` : 'a court oath';
}

export function siegeOrder(year: Year, side: Side, order: SiegeOrder, favor: Favor) {
  const siege = year.siege;
  if (!siege || !year.prices) return 'Siege works are not ready.';
  const fort = siege.forts[side];
  const realm = year.realms[side];

  if (order.action === 'ladder') {
    if (!yardBuilt(year, side)) return 'Build the Siege yard first.';
    const unit = year.units.find((item) => item.id === order.id && item.side === side);
    if (!unit || unit.kind !== 'levy') return 'Only Levies can carry ladders.';
    if (siege.ladders[unit.id]) return 'That squad already carries ladders.';
    if ((realm.timber ?? 0) < siegeRules.ladderTimber)
      return `You need ${siegeRules.ladderTimber} timber.`;
    realm.timber! -= siegeRules.ladderTimber;
    siege.ladders[unit.id] = { id: unit.id, side, seconds: 0, climbed: false };
    siege.stats.ladderOrders++;
    news(
      year,
      `${title(side)} fitted ladders to a Levy squad (−${siegeRules.ladderTimber} timber).`,
      side,
    );
    return null;
  }

  if (order.action === 'rebuild') {
    const tower = fort.towers.find((item) => item.id === order.tower);
    if (!tower) return 'Choose a fallen tower.';
    if (tower.hp > 0) return 'That tower still stands.';
    if (tower.rebuild !== null) return 'That tower is already rebuilding.';
    if (rivalsNear(year, side, tower, siegeRules.campReach))
      return 'Drive rivals away before rebuilding.';
    if ((realm.timber ?? 0) < siegeRules.rebuildTimber)
      return `You need ${siegeRules.rebuildTimber} timber.`;
    if ((realm.stone ?? 0) < siegeRules.rebuildStone)
      return `You need ${siegeRules.rebuildStone} stone.`;
    realm.timber! -= siegeRules.rebuildTimber;
    realm.stone! -= siegeRules.rebuildStone;
    tower.rebuild = year.tick + siegeRules.rebuildSeconds;
    news(year, `Tower repairs at ${keepName(side)} take ${siegeRules.rebuildSeconds}s.`, side);
    return null;
  }

  if (order.action === 'sally') {
    if (fort.sallyUntil > year.tick) return 'A sally is already under way.';
    if (fort.gate.hp <= 0) return 'The gate is already broken.';
    if (fort.gate.openUntil > year.tick) return 'The gate is already open.';
    fort.sallyUntil = year.tick + siegeRules.sallySeconds;
    fort.gate.openUntil = fort.sallyUntil;
    siege.stats.sallies++;
    siege.stats.sallyWars[side] = true;
    news(
      year,
      `The garrison sallies from ${keepName(side)}. Gate open for ${siegeRules.sallySeconds}s.`,
    );
    return null;
  }

  if (order.action === 'offer') {
    if (siege.peace && siege.peace.until > year.tick) return 'Siege terms still hold.';
    if (siege.offer || year.parley![side].next > year.tick)
      return 'Wait until you can offer terms again.';
    const rivalCamp = siege.forts[side].camp;
    if (!rivalCamp) return 'No siege camp stands at your keep.';
    const error = payError(year, side, order.pay, false);
    if (error) return error;
    siege.offer = { side, expires: year.tick + parleyRules.lifetime, pay: order.pay };
    year.parley![side].next = year.tick + parleyRules.cooldown;
    siege.stats.termsOffered++;
    news(
      year,
      `${title(side)} offered siege terms: ${describePay(year, order.pay)} to lift the siege for ${clock(siegeRules.termsSeconds)}.`,
    );
    return null;
  }

  if (order.action === 'accept' || order.action === 'decline') {
    const offer = siege.offer;
    if (!offer || offer.side === side) return 'No siege terms to answer.';
    if (order.action === 'decline') {
      news(year, `${title(side)} declined the siege terms.`);
      siege.offer = null;
      return null;
    }
    const error = payError(year, offer.side, offer.pay, true);
    if (error) return error;
    settlePay(year, offer.side, side, offer.pay, favor);
    siege.peace = {
      until: year.tick + siegeRules.termsSeconds,
      giver: offer.side,
      taker: side,
      pay: offer.pay,
    };
    for (const owner of sides) {
      siege.forts[owner].camp = null;
      siege.forts[owner].presence = 0;
    }
    siege.stats.termsAccepted++;
    news(
      year,
      `${title(side)} accepted siege terms: siege lifts for ${clock(siegeRules.termsSeconds)}.`,
    );
    siege.offer = null;
    return null;
  }

  return 'Unknown siege order.';
}

function payError(year: Year, giver: Side, pay: SiegePay, accepting: boolean) {
  if (pay.kind === 'gold') {
    if (!Number.isInteger(pay.amount) || pay.amount !== siegeRules.termsGold)
      return `Offer ${siegeRules.termsGold} gold.`;
    if (year.realms[giver].gold < pay.amount) return `Short of ${pay.amount} gold.`;
    return null;
  }
  if (pay.kind === 'village') {
    const site = year.villages?.find((village) => village.id === pay.id);
    if (!site || site.owner !== giver) return 'Choose a village you hold.';
    if (site.burnedUntil > year.tick) return 'That village is burned.';
    return null;
  }
  const seat = year.seats.find((item) => item.id === pay.court);
  if (!seat || seat.oath !== giver) return 'Choose a court whose oath you hold.';
  if (accepting && seat.oath !== giver) return 'That oath is gone.';
  return null;
}

function settlePay(year: Year, giver: Side, taker: Side, pay: SiegePay, favor: Favor) {
  if (pay.kind === 'gold') {
    year.realms[giver].gold -= pay.amount;
    year.realms[taker].gold = Math.min(
      capacity(year.realms[taker], 'gold'),
      year.realms[taker].gold + pay.amount,
    );
    receipt(year, giver, 'Trade', 'gold', -pay.amount);
    receipt(year, taker, 'Trade', 'gold', pay.amount);
    return;
  }
  if (pay.kind === 'village') {
    const site = year.villages!.find((village) => village.id === pay.id)!;
    site.owner = taker;
    site.taking = 'neutral';
    site.seconds = 0;
    site.holder = undefined;
    news(year, `${site.name} passes to ${taker === 'player' ? 'you' : 'Veyra'} under siege terms.`);
    return;
  }
  const seat = year.seats.find((item) => item.id === pay.court)!;
  seat.oath = taker;
  seat.guard = 'neutral';
  seat.taking = 'neutral';
  seat.seconds = 0;
  favor(year, seat, taker, 1, 'siege terms won the oath');
  news(year, `${seat.name} swears to ${taker === 'player' ? 'you' : 'Veyra'} under siege terms.`);
}

function breakSiegePeace(year: Year, side: Side, favor: Favor) {
  const siege = year.siege!;
  if (!siege.peace) return;
  siege.peace = null;
  siege.stats.termsBroken++;
  const loss = Math.min(year.realms[side].word, siegeRules.termsWord);
  year.realms[side].word -= loss;
  let lostFavor = 0;
  for (const seat of year.seats) {
    note(year, seat.id, side, 'broken truce');
    const before = seat.favor;
    favor(year, seat, side, -siegeRules.termsFavor, 'broke siege terms');
    lostFavor += Math.abs(before - seat.favor);
  }
  year.facts?.breaches.push({
    tick: year.tick,
    text: `${title(side)} broke siege terms`,
    word: loss,
    favor: lostFavor,
  });
  year.parley![side].broken++;
  news(
    year,
    `${title(side)} broke the siege terms: −${loss} Word, −${siegeRules.termsFavor} favor at every court.`,
  );
}

export function siegeYield(year: Year, village: Village) {
  const siege = year.siege;
  if (!siege || year.tick % 15 !== 0 || village.owner === 'neutral') return;
  if (village.burnedUntil >= year.tick) return;
  if (!siege.forts[village.owner].camp) return;
  const realm = year.realms[village.owner];
  const resource = production[village.kind].resource as Resource;
  const amount =
    (villageYield(village, season(year.tick, year)) * courtYield(village, year.seats)) / 2;
  const before = realm[resource]!;
  realm[resource] = Math.max(0, Math.round((realm[resource]! - amount) * 1000) / 1000);
  receipt(year, village.owner, village.kind, resource, realm[resource]! - before);
}

function towerDamage(year: Year, side: Side) {
  return siegeRules.towerDamage * (wallsBuilt(year, side) ? siegeRules.wallsBonus : 1);
}

function fireTowers(year: Year, side: Side, hits: Map<Squad, number>, shots: Shot[]) {
  const fort = year.siege!.forts[side];
  const damage = towerDamage(year, side);
  for (const tower of fort.towers) {
    if (tower.hp <= 0 || tower.rebuild !== null) continue;
    if (year.tick - tower.fired < siegeRules.towerInterval) continue;
    let target: Squad | undefined;
    let nearest = siegeRules.towerRange + 0.01;
    for (const unit of year.units) {
      if (unit.side === side || unit.hp <= 0) continue;
      // Nor at squads sheltering in an Ashen sanctuary during that truce, or at a captain's duel.
      if (year.ashen?.peace && sanctuary(year, unit)) continue;
      if (year.realms[unit.side].captains?.[unit.army]?.fighting) continue;
      const gap = distance(tower, unit);
      // Prefer climbers and soft squads; rams at the gate are harder to stop with arrows
      const ramPenalty = fort.sallyUntil > year.tick ? -2 : 4;
      const score =
        gap + (unit.kind === 'ram' ? ramPenalty : 0) - (year.siege!.ladders[unit.id] ? 3 : 0);
      if (score < nearest) {
        nearest = score;
        target = unit;
      }
    }
    if (!target || distance(tower, target) > siegeRules.towerRange) continue;
    tower.fired = year.tick;
    const dealt = target.kind === 'ram' ? damage * 0.45 : damage;
    hits.set(target, (hits.get(target) ?? 0) + dealt);
    target.hit = year.tick;
    const shot = { from: point(tower), to: point(target), side, fell: false };
    shots.push(shot);
    year.shots[side].push(shot);
    year.shots[other(side)].push(shot);
  }
}

export function siegeAttacks(year: Year, hits: Map<Squad, number>) {
  // Towers keep the same peace as everyone else: nothing fires during a paid truce.
  if (!year.siege || year.parley?.truce) return;
  const shots: Shot[] = [];
  for (const side of sides) fireTowers(year, side, hits, shots);
}

export function applySiegeHit(
  year: Year,
  unit: Squad,
  foe: Side,
  damage: number,
  range: number,
  favor: Favor,
) {
  const { kind } = unit;
  const siege = year.siege!;
  if (siege.peace && siege.peace.until > year.tick) breakSiegePeace(year, unit.side, favor);
  const fort = siege.forts[foe];
  if (canStrikeKeep(year, unit, foe)) {
    const blow = kind === 'ram' && season(year.tick, year) !== 'Spring' ? damage * 1.55 : damage;
    const dealt = Math.min(year.keeps[foe], blow);
    year.keeps[foe] = Math.max(0, year.keeps[foe] - dealt);
    return { keepDamage: dealt, ram: kind === 'ram', to: keeps[foe] };
  }

  const tower = fort.towers
    .filter((item) => item.hp > 0)
    .sort((left, right) => distance(unit, left) - distance(unit, right))[0];
  if (
    kind !== 'ram' &&
    tower &&
    distance(unit, tower) <= range + 3 &&
    (distance(unit, fort.gate) > 4.5 || distance(unit, tower) < distance(unit, fort.gate))
  ) {
    const dealt = Math.min(tower.hp, damage * siegeRules.towerVulnerability);
    tower.hp -= dealt;
    if (tower.hp <= 0) {
      siege.stats.towersLost++;
      news(year, `A tower falls at ${keepName(foe)}.`);
    }
    return { keepDamage: dealt, ram: false, to: point(tower), tower: true as const };
  }

  let hit = damage;
  if (kind !== 'ram' && damage > 0) hit = Math.max(0.15, damage * siegeRules.gateScratch);
  const before = fort.gate.hp;
  hit = Math.min(before, hit);
  fort.gate.hp = Math.max(0, fort.gate.hp - hit);
  if (before > 0 && fort.gate.hp <= 0) {
    siege.stats.gatesBroken++;
    const breach =
      season(year.tick, year) === 'Spring' ? 0 : Math.min(year.keeps[foe], siegeRules.breachDamage);
    year.keeps[foe] = Math.max(0, year.keeps[foe] - breach);
    news(
      year,
      `The gate at ${keepName(foe)} is broken. ${breach ? `The keep takes ${Math.ceil(breach)} damage.` : 'The spring flood protects the keep.'}`,
    );
  }
  return { keepDamage: hit, ram: kind === 'ram', to: point(fort.gate), gate: true as const };
}

export function siegeTick(year: Year, favor: Favor) {
  const siege = year.siege;
  if (!siege) return;

  if (siege.offer && siege.offer.expires <= year.tick) {
    news(year, `${title(siege.offer.side)}: The siege terms offer lapsed.`);
    siege.offer = null;
  }
  if (siege.peace && siege.peace.until === year.tick) {
    news(year, 'Siege terms ended. The camps may rise again.');
    siege.peace = null;
  }

  for (const side of sides) {
    const fort = siege.forts[side];
    if (fort.sallyUntil === year.tick && fort.gate.hp > 0) {
      fort.gate.openUntil = 0;
      news(year, `The gate at ${keepName(side)} closes after the sally.`);
    }
    for (const tower of fort.towers) {
      if (tower.rebuild === null) continue;
      if (rivalsNear(year, side, tower, siegeRules.campReach)) {
        tower.rebuild = year.tick + siegeRules.rebuildSeconds;
        continue;
      }
      if (tower.rebuild === year.tick) {
        tower.hp = tower.max;
        tower.rebuild = null;
        siege.stats.towersRebuilt++;
        news(year, `A tower stands again at ${keepName(side)}.`, side);
      }
    }

    const attackers = year.units.filter(
      (unit) =>
        unit.side !== side && unit.hp > 0 && distance(unit, keeps[side]) <= siegeRules.campReach,
    );
    if (siege.peace && siege.peace.until > year.tick) {
      fort.presence = 0;
      continue;
    }
    if (attackers.length) {
      fort.presence++;
      fort.camp = fort.camp ? { ...fort.camp, clear: 0 } : fort.camp;
      if (!fort.camp && fort.presence === siegeRules.campSeconds) {
        fort.camp = { since: year.tick, clear: 0 };
        siege.stats.camps++;
        siege.stats.campWars[other(side)] = true;
        news(
          year,
          `Siege camp at ${keepName(side)} · ${clock(year.tick)}. Village income halves while it stands.`,
        );
      } else if (fort.camp) fort.camp.clear = 0;
    } else {
      fort.presence = 0;
      if (fort.camp) {
        fort.camp.clear++;
        if (fort.camp.clear >= siegeRules.campClear) fort.camp = null;
      }
    }
  }

  for (const id of Object.keys(siege.ladders)) {
    const ladder = siege.ladders[id];
    const unit = year.units.find((item) => item.id === id);
    const foe = other(ladder.side);
    const fort = siege.forts[foe];
    if (!unit || unit.hp <= 0) {
      if (ladder.seconds > 0 && !ladder.climbed) fort.ladders = Math.max(0, fort.ladders - 1);
      delete siege.ladders[id];
      continue;
    }
    if (ladder.climbed) continue;
    const atWall = distance(unit, keeps[foe]) <= siegeRules.climbReach;
    if (!atWall) {
      if (ladder.seconds > 0) fort.ladders = Math.max(0, fort.ladders - 1);
      ladder.seconds = 0;
      continue;
    }
    if (!ladder.seconds) {
      if (fort.ladders >= siegeRules.ladderCap) continue;
      fort.ladders++;
    }
    ladder.seconds++;
    if (ladder.seconds === siegeRules.climbSeconds) {
      ladder.climbed = true;
      fort.ladders = Math.max(0, fort.ladders - 1);
      siege.stats.climbs++;
      news(year, `${title(ladder.side)} climbed the wall at ${keepName(foe)}.`);
    }
  }
}

export function climbingAt(year: Year, foe: Side) {
  const siege = year.siege;
  if (!siege) return [];
  return Object.values(siege.ladders).filter(
    (item) =>
      item.side !== foe &&
      !item.climbed &&
      item.seconds > 0 &&
      year.units.some((unit) => unit.id === item.id),
  );
}

/** When house banners march home they leave the army list without a battle death. */
export function reclaimOrphanRelics(year: Year) {
  if (!year.relics) return;
  for (const id of relicIds) {
    const holder = year.relics.items[id].holder;
    if (!holder || year.units.some((unit) => carries(holder, unit))) continue;
    lostArmy(year, {
      ...point(keeps[holder.side]),
      id: `siege-reclaim-${holder.side}-${holder.army}`,
      side: holder.side,
      army: holder.army,
      kind: 'levy',
      hp: 0,
      stance: 'hold',
      goal: point(keeps[holder.side]),
      moving: false,
      fired: -10,
      hit: -10,
    });
  }
}
