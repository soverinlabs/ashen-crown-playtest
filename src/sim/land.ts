import { clamp, distance } from './data';
import { sidelined } from './loyalty';
import { wildLimit } from './relics';
import type { Pos, Side } from './types';
import { inRain } from './world';
import { span, clock, ford, point, river, woods, type Squad, type Year } from './year';

export const woodNames = ['West Wood', 'East Wood', 'North Wood', 'South Wood'];
export const landRules = {
  burn: 60,
  fireDamage: 3,
  floodDelay: 20,
  flood: 60,
  sweep: 6,
  floodDamage: 18,
  crowd: 6,
  span: 6,
  weight: 5,
  warning: 5,
  water: 60,
  iceDamage: 45,
  ashPace: 1.25,
  mudPace: 0.85,
  scar: 6,
  fallen: 4,
  memory: 30,
};
export type IgniteOrder = { type: 'ignite'; id: string; wood: number };
type Fire = Pos & { start: number; radius: number; ash: boolean };
type Window = { start: number; end: number };
type Load = { low: number; high: number; since: number };
export type Land = {
  fires: (Fire | null)[];
  floods: Window[];
  crack: (Window & { z: number }) | null;
  fields: Pos[];
  swept: string[];
  load: Load[];
  stats: { floods: number; cracks: number; damage: Record<Side, number> };
};
export type Terrain = Pick<Land, 'fires' | 'floods' | 'crack' | 'fields'>;
export function newLand(): Land {
  return {
    fires: woods.map(() => null),
    floods: [],
    crack: null,
    fields: [],
    swept: [],
    load: [],
    stats: { floods: 0, cracks: 0, damage: { player: 0, enemy: 0 } },
  };
}

function news(year: Year, text: string) {
  year.news.push({ tick: year.tick, text, world: true });
}

export function covered(pos: Pos, fires?: Land['fires']) {
  return woods.some((wood, index) => {
    if (distance(pos, wood) >= 6) return false;
    const fire = fires?.[index];
    return !fire || (!fire.ash && distance(pos, fire) > fire.radius);
  });
}

export function onEdge(pos: Pos, wood: Pos) {
  const gap = distance(pos, wood);
  return gap >= 5 && gap <= 7;
}

function light(year: Year, index: number, pos: Pos, cause: string) {
  const wood = woods[index];
  if (year.land!.fires[index]) return 'That wood has already burned.';
  if (inRain(year.world!.rain, wood, year.tick)) return 'The wood is too wet.';
  const ratio = Math.min(1, 5.9 / distance(wood, pos));
  year.land!.fires[index] = {
    x: wood.x + (pos.x - wood.x) * ratio,
    z: wood.z + (pos.z - wood.z) * ratio,
    start: year.tick,
    radius: 1,
    ash: false,
  };
  news(
    year,
    `${cause} set ${woodNames[index]} alight. Leave the flames or lose 3 health a second.`,
  );
  return null;
}

export function ignite(year: Year, side: Side, order: IgniteOrder) {
  if (!year.land || year.tick < span(year) || year.tick >= 2 * span(year)) return 'Only in summer.';
  const unit = year.units.find((squad) => squad.side === side && squad.id === order.id);
  if (!unit || unit.kind !== 'kiln' || sidelined(year, unit)) return 'Choose a ready Kiln squad.';
  if (!Number.isInteger(order.wood) || !woods[order.wood] || !onEdge(unit, woods[order.wood]))
    return 'Bring Kilns to the edge of the wood.';
  return light(year, order.wood, unit, side === 'player' ? 'Dawn Kilns' : 'Veyra’s Kilns');
}

export function sparks(year: Year, unit: Squad) {
  if (year.tick < span(year) || year.tick >= 2 * span(year)) return;
  const index = woods.findIndex((wood) => distance(unit, wood) < 6);
  if (index >= 0) light(year, index, unit, 'Fighting Kilns');
}

export function lightning(year: Year, index: number) {
  if (light(year, index, woods[index], 'Lightning'))
    news(year, `Lightning struck ${woodNames[index]} without starting a new fire.`);
}

export function warnFlood(year: Year, arrival: number) {
  const start = arrival + landRules.floodDelay;
  year.land!.floods.push({ start, end: start + landRules.flood });
  return ` River floods at ${clock(start)}. Use bridges for one minute.`;
}

export const flooded = (land: Terrain, tick: number) =>
  land.floods.some((window) => tick >= window.start && tick < window.end);

export function landPace(land: Terrain, pos: Pos) {
  const ash = land.fires.some((fire, index) => fire?.ash && distance(pos, woods[index]) < 6);
  const mud = land.fields.some((field) => distance(pos, field) <= landRules.scar);
  return (ash ? landRules.ashPace : 1) * (mud ? landRules.mudPace : 1);
}

export function battlefield(year: Year, unit: Squad) {
  const losses = year.facts!.losses;
  const fields = year.land!.fields;
  if (
    losses.length < landRules.fallen ||
    fields.some((site) => distance(site, unit) <= landRules.scar)
  )
    return;
  const recent = [];
  for (let index = losses.length - 1; index >= 0; index--) {
    const loss = losses[index];
    if (year.tick - loss.tick > landRules.memory) break;
    if (distance(loss, unit) <= 2 * landRules.scar) recent.push(loss);
  }
  for (const site of recent) {
    if (
      distance(site, unit) > landRules.scar ||
      fields.some((field) => distance(field, site) <= landRules.scar)
    )
      continue;
    if (recent.filter((loss) => distance(site, loss) <= landRules.scar).length < landRules.fallen)
      continue;
    fields.push(point(site));
    const near = year.seats.reduce((best, seat) =>
      distance(site, seat) < distance(site, best) ? seat : best,
    );
    news(year, `Battlefield near ${near.name}. Churned ground slows marches by 15%.`);
    break;
  }
}

const half = landRules.span / 2;
export const onIce = (pos: Pos) => river(pos) && !ford(pos);
export const inBreak = (pos: Pos, depth: number) => onIce(pos) && Math.abs(pos.z - depth) <= half;

function strain(year: Year) {
  const land = year.land!;
  const depths = year.units
    .filter(onIce)
    .map((unit) => unit.z)
    .sort((left, right) => left - right);
  const next: Load[] = [];
  for (let index = landRules.crowd - 1; index < depths.length; index++) {
    const low = depths[index] - half,
      high = depths[index - landRules.crowd + 1] + half;
    if (low > high) continue;
    next.push({ low, high, since: year.tick });
    for (const prior of land.load) {
      const overlap = {
        low: Math.max(low, prior.low),
        high: Math.min(high, prior.high),
        since: prior.since,
      };
      if (overlap.low > overlap.high) continue;
      if (year.tick - prior.since + 1 >= landRules.weight) {
        const start = year.tick + landRules.warning;
        const depth = (overlap.low + overlap.high) / 2;
        land.crack = { z: depth, start, end: start + landRules.water };
        land.load = [];
        news(
          year,
          `Ice cracking ${Math.abs(depth) < 4 ? 'at the centre' : depth < 0 ? 'in the north' : 'in the south'}! Reach a bank in 5s or lose 45 health.`,
        );
        return;
      }
      if (
        !next.some(
          (load) =>
            load.since <= overlap.since && load.low <= overlap.low && load.high >= overlap.high,
        )
      )
        next.push(overlap);
    }
  }
  land.load = next;
}

export function landTick(year: Year, hits: Map<Squad, number>) {
  const { tick, units } = year;
  const land = year.land!;
  land.swept.length = 0;
  if (tick < span(year)) return;
  function hurt(unit: Squad, damage: number) {
    hits.set(unit, (hits.get(unit) ?? 0) + damage);
    land.stats.damage[unit.side] += damage;
  }
  function sweep(unit: Squad, flood: boolean) {
    hurt(unit, flood ? landRules.floodDamage : landRules.iceDamage);
    unit.x = 2.5 * (Math.sign(unit.x) || (unit.side === 'player' ? -1 : 1));
    if (flood) unit.z = Math.min(wildLimit, unit.z + landRules.sweep);
    land.swept.push(unit.id);
  }
  land.fires.forEach((fire, index) => {
    if (!fire || fire.ash) return;
    const wood = woods[index];
    const rain = inRain(year.world!.rain, wood, tick);
    const age = tick - fire.start;
    if (rain || age >= landRules.burn || tick >= 2 * span(year)) {
      fire.ash = true;
      news(
        year,
        `${rain ? 'Rain put out the fire. ' : ''}${woodNames[index]} is ash. No cover, 25% faster marching.`,
      );
      return;
    }
    fire.radius = 1 + ((5 + distance(wood, fire)) * age) / landRules.burn;
    for (const unit of units)
      if (distance(unit, wood) < 6 && distance(unit, fire) <= fire.radius)
        hurt(unit, landRules.fireDamage);
  });
  if (land.floods.length) {
    land.floods = land.floods.filter((window) => window.end > tick);
    if (land.floods.some((window) => window.start === tick)) {
      land.stats.floods++;
      news(year, 'The river has flooded. Cross only at bridges.');
      for (const unit of units) if (river(unit) && !ford(unit)) sweep(unit, true);
    }
    const bridge = year.bridge;
    if (bridge && bridge.closes <= tick && bridge.opens <= 3 * span(year) && flooded(land, tick)) {
      bridge.opens = 3 * span(year) + 1;
      news(
        year,
        `The flood broke the ${bridge.crossing < 0 ? 'north' : 'south'} bridge. Mend it for 25 gold.`,
      );
      for (const unit of units)
        if (river(unit) && Math.abs(unit.z - bridge.crossing) <= 2) sweep(unit, true);
    }
  }
  if (tick < span(year) * 2) return;
  if (land.crack?.end === tick) {
    land.crack = null;
    news(year, 'The river has frozen over again.');
  }
  if (!land.crack) strain(year);
  if (land.crack?.start === tick) {
    land.stats.cracks++;
    news(year, 'The ice broke. Go around the black water for one minute.');
    for (const unit of units) if (inBreak(unit, land.crack.z)) sweep(unit, false);
  }
}

export function iceRoute(unit: Pos, goal: Pos, depth: number): Pos {
  if (unit.x * goal.x > 0 && !river(unit) && !river(goal)) return goal;
  const bank = Math.sign(unit.x || goal.x || 1) * 2.5;
  if (inBreak(goal, depth)) return river(unit) ? { x: bank, z: unit.z } : { x: bank, z: goal.z };
  const delta = goal.x - unit.x;
  const at = (edge: number) => unit.z + (goal.z - unit.z) * clamp((edge - unit.x) / delta, 0, 1);
  const near = delta ? at(bank) : unit.z,
    far = delta ? at(-bank) : goal.z;
  if (Math.min(near, far) > depth + half || Math.max(near, far) < depth - half) return goal;
  if (river(unit)) return { x: river(goal) ? bank : Math.sign(goal.x) * 2.5, z: unit.z };
  if (river(goal)) return { x: bank, z: goal.z };
  const lip = depth + (unit.z + goal.z < 2 * depth ? -1 : 1) * (half + 0.5);
  const safe = Math.abs(lip) > wildLimit ? 2 * depth - lip : lip;
  if (unit.x === bank && Math.abs(unit.z - depth) > half) return { x: -bank, z: unit.z };
  return { x: bank, z: safe };
}
