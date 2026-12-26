import { earnNearest } from './captains';
import { distance } from './data';
import { production, reach, stewardAt, villageYield, type Village } from './holdings';
import { capacity } from './keep';
import { sidelined } from './loyalty';
import { breakTerms, parleyRules } from './parley';
import { courtYield } from './politics';
import type { Owner, Pos, Side } from './types';
import { receipt } from './war-record';
import { worldRules } from './world';
import {
  span,
  clock,
  point,
  season,
  seen,
  sides,
  title,
  type Eye,
  type Seat,
  type Squad,
  type Year,
} from './year';

export const ashRules = {
  wake: 360,
  winter: 960,
  edge: 24,
  limit: 38,
  cap: 2,
  speed: 0.36,
  health: 70,
  range: 5,
  damage: 2,
  blight: 20,
  fall: 60,
  cleanse: 20,
  seal: 30,
  sealed: 180,
  sanctuary: 9,
  truce: 120,
  interval: 240,
  treaties: 3,
  request: 60,
};
type Favor = (year: Year, seat: Seat, side: Side, amount: number, deed: string) => void;
type Hold = { by: Owner; seconds: number };
type Barrow = Pos & Hold & { name: string; seals: number; until: number; next: number };
type Blight = Hold & { root: number; fallen: boolean; next: number };
export type Wraith = Pos & {
  id: string;
  kind: 'wraith';
  side: 'neutral';
  root: number;
  hp: number;
  moving: boolean;
  damage: Record<Side, number>;
  target: string;
  arrival: number;
  stood: number;
};
type Plea = Pos & { court: Seat['id']; name: string; side: Side; expires: number };
export type AshOrder = { type: 'ashen'; action: 'offer' | 'accept' | 'decline' };
const empty = (): Hold => ({ by: 'neutral', seconds: 0 });
export function newAshen() {
  const barrow = (name: string, sign: number): Barrow => ({
    name,
    x: -16 * sign,
    z: 36 * sign,
    seals: 0,
    until: 0,
    next: ashRules.wake,
    ...empty(),
  });
  return {
    barrows: [barrow('south', 1), barrow('north', -1)],
    bands: [] as Wraith[],
    blight: {} as Record<string, Blight>,
    pleas: [] as Plea[],
    steady: {} as Partial<Record<Seat['id'], { side: Side; until: number }>>,
    offer: null as { side: Side; expires: number } | null,
    peace: 0,
    nextTruce: 0,
    ended: false,
    stats: {
      sent: 0,
      blighted: 0,
      fallen: 0,
      cleansed: 0,
      truces: 0,
      fought: { player: false, enemy: false },
    },
  };
}
export type Ashen = ReturnType<typeof newAshen>;

export function ashView(year: Year, side: Side, eyes: Eye[]) {
  const { barrows, bands, blight, pleas, offer, peace, ended } = year.ashen!;
  return {
    barrows: barrows.map((site) => (site.by === side ? site : { ...site, ...empty() })),
    bands: bands.filter((band) => seen(eyes, band)).map(({ id, hp, x, z }) => ({ id, hp, x, z })),
    routes: bands.map(({ target, arrival }) => ({ target, arrival })),
    blight: Object.fromEntries(
      Object.entries(blight).map(([id, site]) => [
        id,
        site.by === side ? site : { ...site, ...empty() },
      ]),
    ),
    pleas: pleas.filter((plea) => plea.side === side),
    offer,
    peace,
    nextTruce: year.ashen!.nextTruce,
    exhausted: year.ashen!.stats.truces >= ashRules.treaties,
    ended,
  };
}

function news(year: Year, text: string, side?: Side) {
  year.news.push({ tick: year.tick, text, world: true, ...(side && { side }) });
}

export function stormSight(year: Year, list: Eye[]) {
  if (year.ashen && !year.ashen.ended && year.tick >= 2 * span(year))
    for (const eye of list) if (Math.abs(eye.z) >= ashRules.edge) eye.radius /= 2;
  return list;
}

export function sanctuary(year: Year, pos: Pos) {
  const ash = year.ashen;
  if (!ash?.peace) return false;
  const near = (place: Pos) => distance(place, pos) <= ashRules.sanctuary;
  return (
    ash.barrows.some(near) ||
    year.villages!.some((site) => ash.blight[site.id]?.fallen && near(site))
  );
}

export function ashParley(year: Year, side: Side, order: AshOrder) {
  const ash = year.ashen,
    table = year.parley;
  if (!ash || !table || ash.ended || year.tick < 300) return 'The barrows are quiet.';
  if (ash.peace) return 'The Ashen truce still holds.';
  if (ash.stats.truces >= ashRules.treaties) return 'Three Ashen truces have already been made.';
  if (year.tick < ash.nextTruce)
    return `Wait until ${clock(ash.nextTruce)} for another Ashen truce.`;
  if (order.action === 'offer') {
    if (ash.offer || table[side].next > year.tick || table.open.some((item) => item.side === side))
      return 'Wait until you can offer terms again.';
    ash.offer = { side, expires: year.tick + parleyRules.lifetime };
    table[side].next = year.tick + parleyRules.cooldown;
    news(year, `${title(side)} proposed a truce against the Ashen for 120s.`);
  } else {
    if (!ash.offer || ash.offer.side === side || !['accept', 'decline'].includes(order.action))
      return 'No Ashen truce to answer.';
    const accepted = order.action === 'accept';
    if (accepted) {
      ash.peace = year.tick + ashRules.truce;
      ash.nextTruce = year.tick + ashRules.interval;
      ash.stats.truces++;
    }
    news(year, `${title(side)} ${accepted ? 'accepted' : 'declined'} the truce against the Ashen.`);
    ash.offer = null;
  }
  return null;
}

export function breakAshPeace(year: Year, side: Side, favor: Favor) {
  year.ashen!.peace = 0;
  breakTerms(year, side, 'truce', favor);
  news(year, `${title(side)} broke the truce against the Ashen.`);
}

function send(year: Year, root: number, from: Pos, name: string) {
  const ash = year.ashen!;
  if (ash.bands.filter((band) => band.root === root).length >= ashRules.cap) return;
  const target = year
    .villages!.filter((site) => !ash.blight[site.id])
    .sort((left, right) => distance(from, left) - distance(from, right))[0];
  if (!target) return;
  const eta = Math.ceil(distance(from, target) / ashRules.speed);
  ash.bands.push({
    ...point(from),
    id: `ash-${++ash.stats.sent}`,
    side: 'neutral',
    kind: 'wraith',
    root,
    target: target.id,
    arrival: year.tick + eta,
    stood: 0,
    moving: true,
    hp: ashRules.health,
    damage: { player: 0, enemy: 0 },
  });
  news(year, `Ash wraiths leave ${name} for ${target.name} · ${clock(eta)}`);
}

export function ashAttacks(year: Year, hits: Map<Squad, number>) {
  const world = year.world!;
  for (const band of year.ashen!.bands) {
    for (const unit of year.units)
      if (distance(band, unit) <= ashRules.range) {
        hits.set(unit, (hits.get(unit) ?? 0) + ashRules.damage);
        unit.hit = year.tick;
      }
    for (const party of [world.camp, world.raid?.party]) {
      if (!party?.units.length) continue;
      for (const unit of party.units)
        if (distance(band, unit) <= ashRules.range) unit.hp -= ashRules.damage;
      party.units = party.units.filter((unit) => unit.hp > 0);
      if (party.units.length) continue;
      if (party === world.camp) {
        world.returns = year.tick + worldRules.camp.returnAfter;
        news(year, `Wraiths cleared the bandit hold. Bandits return at ${clock(world.returns)}.`);
      } else {
        world.raid = null;
        news(year, 'Wraiths destroyed the raiding party.');
      }
    }
    const cart = world.wagon?.cart;
    if (cart && distance(band, cart) <= ashRules.range && (cart.hp -= ashRules.damage) <= 0) {
      world.wagon = null;
      news(year, 'The caravan fell to the Ashen.');
    }
  }
}

function hold(year: Year, site: Pos, progress: Hold, count: number) {
  let by: Owner = 'neutral',
    present = 0;
  if (!year.ashen!.bands.some((band) => distance(band, site) <= ashRules.range)) {
    for (const unit of year.units) {
      if (distance(unit, site) > reach || sidelined(year, unit)) continue;
      if (by !== 'neutral' && by !== unit.side) {
        present = 0;
        break;
      }
      by = unit.side;
      present++;
    }
  }
  if (present < count) by = 'neutral';
  progress.seconds = by === 'neutral' ? 0 : by === progress.by ? progress.seconds + 1 : 1;
  progress.by = by;
  return by;
}

function seals(year: Year, favor: Favor) {
  const ash = year.ashen!;
  for (const [root, tomb] of ash.barrows.entries()) {
    if (tomb.seals === 3 || tomb.until > year.tick) continue;
    const side = hold(year, tomb, tomb, 3);
    if (side !== 'neutral' && tomb.seconds === ashRules.seal) {
      Object.assign(tomb, empty());
      tomb.seals++;
      earnNearest(year, side, tomb, 'seal', `${tomb.name} barrow`, reach);
      tomb.next = tomb.until = year.tick + ashRules.sealed;
      const duration = tomb.seals === 3 ? 'for the war' : `until ${clock(tomb.until)}`;
      news(
        year,
        `${title(side)} sealed the ${tomb.name} barrow ${duration}. +1 favor at every court.`,
      );
      for (const seat of year.seats) favor(year, seat, side, 1, 'sealed a barrow');
    } else if (year.tick >= tomb.next) {
      send(year, root, tomb, `the ${tomb.name} barrow`);
      tomb.next =
        year.tick >= 2 * span(year)
          ? year.tick + 60
          : Math.min(year.tick + 90, Math.max(year.tick + 60, 2 * span(year)));
    }
  }
  if (ash.barrows.every((tomb) => tomb.seals === 3)) {
    ash.ended = true;
    ash.bands = [];
    ash.blight = {};
    ash.pleas = [];
    ash.steady = {};
    ash.offer = null;
    ash.peace = 0;
    news(year, 'Both barrows are closed. The Ashen are gone for this war.');
  }
}

function plead(year: Year, seat: Seat, site: Pos & { name: string }) {
  const ash = year.ashen!;
  if (seat.oath === 'neutral' || ash.pleas.some((plea) => plea.court === seat.id)) return;
  ash.pleas.push({
    ...point(site),
    name: site.name,
    court: seat.id,
    side: seat.oath,
    expires: year.tick + ashRules.request,
  });
  news(year, `${seat.ruler}: Send a squad to ${site.name} within 60s, or lose 2 favor.`, seat.oath);
}

function invade(year: Year, band: Wraith, favor: Favor) {
  const ash = year.ashen!;
  const site = year.villages!.find((village) => village.id === band.target)!;
  const seat = year.seats.find((court) => court.id === site.region)!;
  if (band.moving) {
    const remaining = band.arrival - year.tick + 1;
    const start = point(band);
    band.x += (site.x - band.x) / remaining;
    band.z += (site.z - band.z) / remaining;
    for (const court of year.seats)
      if (distance(court, band) <= reach && distance(court, start) > reach)
        plead(year, court, court);
    if (remaining === 1) {
      band.moving = false;
      plead(year, seat, site);
      news(year, `Wraiths reached ${site.name}. Clear them within 20s to prevent blight.`);
    }
    return;
  }
  band.stood++;
  if (!ash.blight[site.id] && band.stood === ashRules.blight) {
    ash.blight[site.id] = { ...empty(), root: band.root, fallen: false, next: 0 };
    site.taking = 'neutral';
    site.seconds = site.raidSeconds = 0;
    ash.stats.blighted++;
    news(
      year,
      `${site.name} is blighted. Half yield. It falls in 40s unless you clear the wraiths.`,
    );
  }
  const blight = ash.blight[site.id];
  if (blight && !blight.fallen && band.stood === ashRules.fall) {
    blight.fallen = true;
    blight.next = year.tick + 120;
    ash.stats.fallen++;
    if (site.owner !== 'neutral')
      favor(year, seat, site.owner, -2, `lost ${site.name} to the Ashen`);
    site.owner = 'neutral';
    delete site.holder;
    news(
      year,
      `${site.name} fell to the Ashen. The band sank into the ground. Wraiths leave in 120s unless cleansed.`,
    );
  }
}

export function ashTick(year: Year, favor: Favor) {
  const ash = year.ashen!,
    tick = year.tick;
  if (ash.ended) return;
  if (tick === 300) {
    news(year, 'The barrows stir.');
    news(year, 'North and south barrows wake at 6:00. Bring kilns.');
  }
  if (ash.offer && tick >= ash.offer.expires) {
    ash.offer = null;
    news(year, 'The Ashen truce offer expired.');
  }
  if (ash.peace && tick >= ash.peace) {
    ash.peace = 0;
    for (const side of sides) {
      const realm = year.realms[side];
      if (realm.word < parleyRules.wordCap) {
        realm.word++;
        year.parley![side].gained++;
      }
    }
    news(year, 'Both sides kept the Ashen truce. +1 Word each.');
  }
  if (tick < ashRules.wake) return;
  if (tick === ashRules.wake) news(year, 'The barrows wake.');
  if (tick === 2 * span(year) - 30)
    news(year, 'Ash storm in 30s. Sight halves along the north and south edges.');
  if (tick === 2 * span(year))
    news(year, 'Ash storm. Sight halved at both edges. Barrows send wraiths every 60s.');
  ash.bands = ash.bands.filter((band) => {
    for (const side of sides) {
      if (band.damage[side]) ash.stats.fought[side] = true;
      band.hp -= band.damage[side];
      band.damage[side] = 0;
    }
    if (band.hp <= 0) return false;
    invade(year, band, favor);
    return !ash.blight[band.target]?.fallen;
  });
  ash.pleas = ash.pleas.filter((plea) => {
    const helped = year.units.some(
      (unit) => unit.side === plea.side && !sidelined(year, unit) && distance(unit, plea) <= reach,
    );
    if (!helped && tick < plea.expires) return true;
    const seat = year.seats.find((court) => court.id === plea.court)!;
    if (helped) ash.steady[seat.id] = { side: plea.side, until: tick + 60 };
    favor(
      year,
      seat,
      plea.side,
      helped ? 1 : -2,
      helped ? 'answered the Ashen call' : 'ignored the Ashen call',
    );
    news(
      year,
      `${seat.ruler}: ${helped ? 'Help arrived. +1 favor.' : 'No help came. −2 favor.'}`,
      plea.side,
    );
    return false;
  });
  seals(year, favor);
  for (const site of year.villages!) {
    const blight = ash.blight[site.id];
    if (!blight) continue;
    const side = hold(year, site, blight, 1);
    if (side !== 'neutral' && blight.seconds === ashRules.cleanse) {
      delete ash.blight[site.id];
      const seat = year.seats.find((court) => court.id === site.region)!;
      favor(year, seat, side, 2, `cleansed ${site.name}`);
      year.realms[side].word = Math.min(parleyRules.wordCap, year.realms[side].word + 1);
      ash.stats.cleansed++;
      earnNearest(year, side, site, 'cleanse', site.name, reach);
      news(year, `${title(side)} cleansed ${site.name}. +2 favor with ${seat.name}, +1 Word.`);
    } else if (blight.fallen && tick >= blight.next) {
      send(year, blight.root, site, site.name);
      blight.next = tick + 120;
    }
  }
}

export function tendBlight(year: Year, site: Village) {
  if (site.owner === 'neutral' || year.tick % 15 || site.burnedUntil >= year.tick) return;
  const realm = year.realms[site.owner],
    resource = production[site.kind].resource;
  const amount =
    (villageYield(site, season(year.tick, year), stewardAt(site, year.units, realm)) *
      courtYield(site, year.seats)) /
    2;
  const before = realm[resource]!;
  realm[resource] = Math.min(
    capacity(realm, resource),
    Math.round((before + amount) * 1000) / 1000,
  );
  receipt(year, site.owner, site.kind, resource, realm[resource]! - before);
}
