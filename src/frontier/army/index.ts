import { dispute } from '../../sim/market';
import { cartHandle, shoveAt, marketOpens } from '../world/handcart';
import { Frustum, Matrix4, Sphere, Vector3 } from 'three/webgpu';

import { counters, healthPercent, troops, type Troop } from '../../sim/troops';
import { keeps, type Squad } from '../../sim/year';
import { SCALE, type FrontierContext } from '../types';
import { Effects, Soldier } from './effects';
import { followSlot, march } from './march';
import { command } from './command';
import { Standards, type Silk } from './standards';
import { moments } from './moments';
import { Ranks } from './ranks';
import { Remains } from './remains';
import { Siege } from './siege';
import { Shade } from './shade';
import { mounted, ranged } from './sculpt';
import { FieldSight } from './sight';
import { colours, type Colours } from './colours';
import { alignRanks, bearerSlot, stepOff } from './footwork';
import {
  block,
  entry,
  fence,
  idleShift,
  salute as saluteWave,
  settle,
  stoppingOffset,
  strideAt,
  thrust,
} from './motion';
import { Occasions } from './occasions';
import { Litters } from './litter';

const sizes: Record<Troop, number> = {
  warden: 48,
  kiln: 32,
  moth: 40,
  commander: 24,
  levy: 54,
  archer: 40,
  ram: 24,
  scout: 24,
};
const noise = (seed: number) => ((Math.sin(seed * 71.143 + 4.17) * 17346.262) % 1) * 0.5 + 0.5;
const bound = (value: number) => Math.min(1, Math.max(0, value));
// Whole companies keep clear of buildings and walls; soldiers alone weave
// between trees and rocks.

const density = new URLSearchParams(location.search).get('density');
const copies = density === 'low' ? 1 : density === 'medium' ? 2 : 3;
const strength = (unit: Squad) => (unit.guard ? 1 : sizes[unit.kind] * copies);
const living = (unit: Squad) =>
  unit.men
    ? Math.max(1, Math.min(strength(unit), unit.men.length * copies))
    : Math.max(1, Math.ceil(strength(unit) * bound(healthPercent(unit) / 100)));

class Company {
  readonly columns: number;
  readonly front: number;
  readonly spacing: number;
  visible = false;
  anchor = new Vector3();
  flag: Silk = [new Vector3(), new Vector3(), new Vector3()];
  staff = new Vector3();
  bearer?: Soldier;
  officer?: Colours;
  captain?: Soldier;
  flight = 0;
  match = 0;
  empty = 0;
  spent = 0;
  answered = -10;
  raised = -Infinity;
  captured = -Infinity;
  halted = -Infinity;
  waiting = false;
  delivery?: { due: number; start: number; runner?: Soldier };
  destination: Squad['goal'];
  stance: Squad['stance'];
  sighting = -10;
  firstContact?: string;
  bar = 0;
  shoulder = 0;
  lane = NaN;
  lateral = 0;
  retreat = 0;
  withdrawal?: number;
  glanceHome = 0;
  giveWay = 0;
  watch = 0;
  yard = false;
  previous = new Vector3();
  lastStep = -10;
  station = new Vector3();
  perimeter = new Vector3();
  departure = new Vector3();
  post?: { x: number; z: number; id?: string };
  guard = 0;
  center = new Vector3();
  /** How far the centre moved this frame, in metres. */
  stepped = 0;
  /** Where it stood last frame before spacing. */
  raw = new Vector3();
  /** Shift from spacing, carried frame to frame. */
  spread = new Vector3();
  /** Offset still being closed after a jump, in metres. */
  glide = new Vector3();
  lastAnchor = new Vector3();
  /** Half width and half depth of the ranks, in metres. */
  wide = 5;
  deep = 5;
  speed = 0;
  gather = 0;
  phase = 0;
  heading: number;
  facing = 0;
  layout = NaN;
  fileSin = 0;
  fileCos = 1;
  formUp = false;
  stagger = 0;
  seed: number;
  count: number;
  contact = 0;
  routed = false;
  pursuit = 0;
  target?: Company;
  slots: Soldier[];
  shotAt = new Vector3();
  shotTarget?: Company;
  impact = -10;
  hitFile = 0;
  attacker = -1;
  rim = new Vector3();
  squeeze = 0;
  lastVolley = -10;
  grime = 0;
  forward = 0;
  right = 1;
  constructor(public unit: Squad) {
    this.stance = unit.stance;
    this.destination = unit.goal;
    this.seed = Array.from(unit.id).reduce(
      (hash, char) => (hash * 31 + char.charCodeAt(0)) % 10007,
      0,
    );
    this.count = living(unit);
    const rider = mounted(unit.kind);
    this.columns = unit.guard
      ? 1
      : (rider ? 6 : unit.kind === 'ram' ? 4 : unit.kind === 'levy' ? 9 : 8) +
        (copies - 1) * (rider ? 1 : 2);
    this.spacing = rider ? 2.48 : 1.27 - 0.115 * (copies - 1);
    this.front = (Math.ceil(strength(unit) / this.columns) - 1) * this.spacing * 0.5;
    this.slots = Array.from({ length: strength(unit) }, (_, slot) => this.recruit(slot));
    this.heading = unit.side === 'player' ? Math.PI / 2 : -Math.PI / 2;
  }

  recruit(slot: number) {
    const soldier = new Soldier();
    soldier.variety = noise(this.seed + slot);
    soldier.size = 0.917 + noise(this.seed * 2.3 + slot) * 0.158;
    soldier.jitter = noise(this.seed + slot + 87) - 0.5;
    soldier.leftLead = Math.floor(slot / 2) % 2 === 0;
    return soldier;
  }

  remove(index: number, last: number, now: number) {
    const lost = this.slots[index];
    lost.alive = false;
    while (index < last) {
      const next = Math.min(last, index + this.columns);
      this.slots[index] = this.slots[next];
      const recruit = this.slots[index];
      recruit.closing = now;
      recruit.shift += Math.floor(next / this.columns) - Math.floor(index / this.columns);
      index = next;
    }
    this.slots[last] = this.recruit(last);
    return lost;
  }
}

function dress(
  company: Company,
  companies: Company[],
  ctx: FrontierContext,
  dt: number,
  initial: boolean,
) {
  const { unit, anchor, center } = company;
  const middle = (Math.min(company.count, company.columns) - 1) * 0.5;
  company.hitFile =
    Math.round(middle + Math.sin(unit.hit * 9 + company.seed) * Math.min(middle, 2.6)) - middle;
  let nearest = Infinity;
  company.target = undefined;
  for (const other of companies) {
    if (unit.side === other.unit.side) continue;
    const east = other.anchor.x - anchor.x,
      north = other.anchor.z - anchor.z;
    const gap = east * east + north * north;
    if (gap < nearest) {
      nearest = gap;
      company.target = other;
    }
  }
  nearest = Math.sqrt(nearest);
  const { target, routed } = company;
  const deltaEast = unit.x * SCALE - anchor.x,
    deltaNorth = unit.z * SCALE - anchor.z;
  const moving = Math.hypot(deltaEast, deltaNorth) > 0.0001;
  const sign = unit.side === 'player' ? 1 : -1;
  const returning = unit.stance === 'back' && !routed;
  company.retreat += (Number(returning) - company.retreat) * (initial ? 1 : 1 - Math.exp(-dt * 3));
  company.glanceHome +=
    (Number(!!unit.repeat) - company.glanceHome) * (initial ? 1 : 1 - Math.exp(-dt * 6));
  const engaged =
    !returning &&
    !routed &&
    !!target &&
    nearest < (ranged(unit.kind) ? 56 : 45) &&
    (ctx.sim.year.tick - unit.fired < 3 || ctx.sim.year.tick - unit.hit < 3 || nearest < 17);
  let angle = company.heading;
  if (target && !routed && !returning && (engaged || nearest < 34 || unit.kind === 'scout'))
    angle = Math.atan2(target.anchor.x - anchor.x, target.anchor.z - anchor.z);
  else if (routed) angle = Math.atan2(keeps[unit.side].x * SCALE - anchor.x, -anchor.z);
  else if (returning)
    angle = target
      ? Math.atan2(target.anchor.x - anchor.x, target.anchor.z - anchor.z)
      : (sign * Math.PI) / 2;
  else if (moving) angle = Math.atan2(deltaEast, deltaNorth);
  company.facing = angle;
  company.formUp = !routed && (engaged || nearest < 34);
  const turn = Math.atan2(Math.sin(angle - company.heading), Math.cos(angle - company.heading));
  company.heading += initial ? turn : Math.max(-dt * 2.6, Math.min(dt * 2.6, turn));
  company.forward = Math.sin(company.heading);
  company.right = Math.cos(company.heading);
  const response = initial ? 1 : 1 - Math.exp(-dt * 6);
  const close =
    engaged &&
    !ranged(unit.kind) &&
    unit.kind !== 'scout' &&
    unit.kind !== 'ram' &&
    nearest < (troops[unit.kind].range + 2) * SCALE;
  company.contact += (Number(close) - company.contact) * (initial ? 1 : 1 - Math.exp(-dt * 3.2));
  company.pursuit += (Number(close && target?.routed === true) - company.pursuit) * response;

  const channel =
    bound((39 - Math.abs(anchor.x)) / 11) * bound((30 - Math.abs(Math.abs(anchor.z) - 70)) / 13);
  company.squeeze += (channel - company.squeeze) * response;
  if (!channel && company.squeeze < 0.001) company.squeeze = 0;
  const destination = (site: { x: number; z: number }) =>
    (site.x - unit.goal.x) ** 2 + (site.z - unit.goal.z) ** 2 < 3.6 ** 2;
  company.post =
    unit.side === 'player' && unit.stance === 'hold' && !routed && unit.kind !== 'ram'
      ? (ctx.sim.year.seats.find(destination) ?? ctx.sim.year.villages?.find(destination))
      : undefined;
  center.copy(anchor);
  const gate = bound((Math.abs(anchor.x) - 211) / 59) * bound((57 - Math.abs(anchor.z)) / 12);
  if (!(unit.guard && ctx.sim.year.household))
    center.x -= Math.sign(anchor.x) * 29 * gate * (1 - company.contact);
  if (target && company.contact > 0.001) {
    const depth = company.front + (mounted(unit.kind) ? 1.45 : 0.56);
    const seam = ranged(target.unit.kind) ? nearest - target.front - 0.68 : nearest * 0.5;
    const reach = Math.min(17, seam - depth) * company.contact;
    center.x += Math.sin(angle) * reach;
    center.z += Math.cos(angle) * reach;
  }
}

// Half the company's width and depth, measured from where its soldiers stand.
function measure(company: Company) {
  let east = 0,
    north = 0,
    count = 0;
  for (let index = 0; index < company.count; index++) {
    const slot = company.slots[index];
    if (!slot.alive || slot.entry === 0) continue;
    east += slot.x;
    north += slot.z;
    count++;
  }
  if (!count) return;
  east /= count;
  north /= count;
  let wide = 0,
    deep = 0;
  for (let index = 0; index < company.count; index++) {
    const slot = company.slots[index];
    if (!slot.alive || slot.entry === 0) continue;
    const dx = slot.x - east,
      dz = slot.z - north;
    wide = Math.max(wide, Math.abs(dx * company.right - dz * company.forward));
    deep = Math.max(deep, Math.abs(dx * company.forward + dz * company.right));
  }
  // Stragglers, arrivals and routs scatter; cap near the drilled block so a
  // few runners cannot shove a whole line.
  const files = Math.min(company.columns, count);
  const drilled = {
    wide: ((files - 1) / 2) * (10.5 / company.columns) + 0.6,
    deep: (Math.ceil(count / company.columns) - 1) * company.spacing * 0.5 + 0.6,
  };
  company.wide = Math.min(drilled.wide * 1.4, Math.max(drilled.wide, wide + 0.45));
  company.deep = Math.min(drilled.deep * 1.4, Math.max(drilled.deep, deep + 0.45));
}

// How far a company reaches from its centre toward a direction (east, north).
const reach = (company: Company, east: number, north: number) =>
  Math.abs(east * company.forward + north * company.right) * company.deep +
  Math.abs(east * company.right - north * company.forward) * company.wide;

// Which way a pair steps apart, remembered so two companies in line do not
// swap sides (a 17 m jump) when one drifts a hand's width across the other.
const sides = new Map<string, number>();
function side(key: string, value: number, deadband: number) {
  const before = sides.get(key);
  if (before === undefined || (Math.sign(value) !== before && Math.abs(value) > deadband)) {
    const chosen = value < 0 ? -1 : 1;
    sides.set(key, chosen);
    return chosen;
  }
  return before;
}

function separate(companies: Company[]) {
  for (const company of companies) measure(company);
  for (let pass = 0; pass < 4; pass++) {
    for (let index = 0; index < companies.length; index++) {
      const left = companies[index];
      for (let rightIndex = index + 1; rightIndex < companies.length; rightIndex++) {
        const right = companies[rightIndex];
        if (left.unit.side !== right.unit.side) continue;
        const east = right.center.x - left.center.x,
          north = right.center.z - left.center.z;
        if (Math.abs(east) > 30 || Math.abs(north) > 30) continue;
        const narrow = Math.min(left.squeeze, right.squeeze);
        const gap = Math.hypot(east, north);
        if (left.contact > 0.6 && right.contact > 0.6) {
          const across = east * left.right - north * left.forward;
          const space = 9.8 - Math.abs(across);
          if (space > 0 && gap < 11) {
            const push = side(`m${left.unit.id}/${right.unit.id}`, across, 2) * space * 0.45;
            left.center.x -= push * left.right;
            right.center.x += push * left.right;
            left.center.z += push * left.forward;
            right.center.z -= push * left.forward;
          }
          continue;
        }
        const passing =
          !narrow &&
          (mounted(left.unit.kind) || mounted(right.unit.kind)) &&
          left.contact + right.contact < 0.1 &&
          Math.abs(left.anchor.x) < 232;
        if (passing) {
          const horse = mounted(left.unit.kind) ? left : right;
          const along = east * horse.forward + north * horse.right;
          const across = east * horse.right - north * horse.forward;
          const space = Math.min(14.6 - Math.abs(across), 21 - Math.abs(along));
          if (space > 0) {
            const pair = `${left.unit.id}/${right.unit.id}`;
            // Blend sideways and lengthways so the push never swaps axis at once.
            const sideways = Math.max(
              bound((Math.abs(across) - 2) / 2),
              bound((10 - Math.abs(along)) / 2),
            );
            const wide = side(`a${pair}`, across, 2) * sideways;
            const long = side(`l${pair}`, along, 2) * (1 - sideways);
            const push = space * 0.46;
            const dx = (horse.right * wide + horse.forward * long) * push;
            const dz = (-horse.forward * wide + horse.right * long) * push;
            left.center.x -= dx;
            right.center.x += dx;
            left.center.z -= dz;
            right.center.z += dz;
          }
          continue;
        }
        const toward = gap > 0.05 ? [east / gap, north / gap] : [1, 0];
        // Fighting lines keep the old spacing; pushing them apart drives them into the foe.
        const fighting = left.contact + right.contact > 0.05;
        const overlap =
          (fighting
            ? 11.9
            : reach(left, toward[0], toward[1]) + reach(right, toward[0], toward[1]) + 0.9) - gap;
        if (overlap <= 0) continue;
        const push = overlap * 0.42;
        const sideways =
          (gap > 0.05 ? east / gap : 1) * (1 - narrow) +
          narrow * side(`n${left.unit.id}/${right.unit.id}`, east, 2);
        const along = (gap > 0.05 ? north / gap : 0) * (1 - narrow);
        left.center.x -= sideways * push;
        right.center.x += sideways * push;
        left.center.z -= along * push;
        right.center.z += along * push;
      }
    }
  }
}

function postGuard(
  company: Company,
  companies: Company[],
  ctx: FrontierContext,
  dt: number,
  initial: boolean,
) {
  const { unit, anchor, center, station, post } = company;
  const sign = unit.side === 'player' ? 1 : -1;
  const rider = mounted(unit.kind);
  const bow = ranged(unit.kind);
  let near = 0;
  if (post) {
    const east = post.x * SCALE,
      north = post.z * SCALE;
    near = bound((42 - Math.hypot(anchor.x - east, anchor.z - north)) / 22) * (1 - company.contact);
    if (near > 0) {
      const village = ctx.sim.year.villages?.some((site) => site === post);
      let rank = 0;
      for (const other of companies) {
        if (other === company) break;
        if (
          other.post === post &&
          unit.side === other.unit.side &&
          mounted(other.unit.kind) === rider &&
          (village || ranged(other.unit.kind) === bow)
        )
          rank++;
      }
      const side = rank % 2 === 0 ? -1 : 1;
      const depth = rider
        ? (village ? 10 : 16) + Math.floor(rank / 2) * 24
        : village
          ? 23 + Math.floor(rank / 4) * 13
          : (bow ? 13 : 19) + rank * 13;
      const lateral = rider
        ? side * (village ? 25 : 36)
        : village
          ? side * (rank % 4 < 2 ? 10 : 24)
          : bow
            ? 15
            : 0;
      const bank = sign * east > 0 && Math.abs(east) - depth < (rider ? 33 : 26) ? -sign : sign;
      station.set(east - bank * depth, 0, north + sign * lateral);
      if (post.id === 'fenacre') {
        const tier = Math.floor(rank / 2);
        if (!rider && rank >= 4) station.set(east - 20 - 14 * (rank - 4), 0, north + 24.6);
        else {
          const back = rider ? 1 + tier * 25 : 19 + 14 * tier;
          const wing = rider ? 10.8 : 11.3 + tier * 1.4;
          station.set(east - back, 0, north + side * wing);
        }
      }
      company.perimeter.set(east, 0, north);
      company.departure.copy(anchor);
    }
  }
  const response = initial ? 1 : 1 - Math.exp(-dt * 4);
  const leaving = near === 0 && company.guard > 0.001 && company.contact < 0.01;
  if (leaving) {
    const { departure, perimeter } = company;
    const radius = Math.hypot(anchor.x - perimeter.x, anchor.z - perimeter.z);
    station.x += (anchor.x - departure.x) * 0.58;
    station.z += (anchor.z - departure.z) * 0.58;
    departure.copy(anchor);
    near = Math.min(company.guard, bound((33 - radius) / 17));
    const dx = station.x - perimeter.x,
      dz = station.z - perimeter.z;
    const distance = Math.hypot(dx, dz);
    const clearance = company.yard ? 10.4 : 18;
    if (distance < clearance) {
      const angle = Math.atan2(dz, dx) + Math.sign(dz || sign) * sign * dt * company.speed * 0.16;
      station.x = perimeter.x + Math.cos(angle) * clearance;
      station.z = perimeter.z + Math.sin(angle) * clearance;
    }
  }
  company.guard += (near - company.guard) * response;
  company.watch += ((unit.moving || leaving ? 0 : near) - company.watch) * response;
  if (company.guard < 0.001) return;
  center.lerp(station, company.guard);
  if (leaving) return;
  const facing = (sign * Math.PI) / 2 + (rider ? 0.09 : -0.08);
  const delta = facing - company.heading;
  company.heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * company.guard;
  company.forward = Math.sin(company.heading);
  company.right = Math.cos(company.heading);
}

function crossing(companies: Company[], dt: number) {
  for (const bank of [-70, 70]) {
    const line = companies.filter(
      ({ anchor, squeeze }) => squeeze > 0.001 && Math.abs(anchor.z - bank) < 30,
    );
    for (const sign of [-1, 1]) {
      const queue = line.filter(({ unit }) => unit.side === (sign > 0 ? 'player' : 'enemy'));
      queue.sort(
        (left, right) =>
          sign * (right.anchor.x - left.anchor.x) ||
          sign * (right.lane - left.lane) ||
          left.seed - right.seed,
      );
      let opening = 0;
      for (const company of queue)
        opening = Math.max(opening, company.retreat * bound((34 + sign * company.anchor.x) / 8));
      let stop = Infinity;
      let waiting = 0;
      for (const company of queue) {
        const { unit, center, anchor, squeeze } = company;
        const rider = mounted(unit.kind);
        const depth = rider ? 11.9 : company.front * 0.87 + 0.65;
        const leaving = company.retreat > 0.01;
        const lead =
          sign * anchor.x + company.contact * (sign * (center.x - anchor.x) + 0.12 * company.front);
        const next = leaving ? sign * anchor.x : Math.min(lead, stop - depth);
        if (!leaving) stop = next - depth - 2.3;
        const bay = !leaving && (next < -28 || opening > 0.05) ? ++waiting : 0;
        const tier = Math.floor((bay - 1) / 3);
        const yielding = rider && bay === 1 ? opening : 0;
        const eaves = sign === 1 && bank < 0 && bay > 0;
        const goal =
          eaves && bay % 3 === 2
            ? -49 - tier * 23
            : sign *
              (bay
                ? -33 - tier * (eaves ? 23 : 19) - (bay % 3 ? 0 : 10 * opening) + yielding * 5.8
                : next);
        const lateral =
          bay % 3 === 1
            ? (eaves ? 9 : 12) - yielding * 2.8
            : bay % 3 === 2
              ? eaves
                ? 18
                : -12
              : 0;
        company.giveWay +=
          ((rider && bay ? Math.sign(lateral || 1) * opening : 0) - company.giveWay) *
          (1 - Math.exp(-dt * 4));
        if (!Number.isFinite(company.lane)) {
          company.lane = goal;
          company.lateral = lateral;
        }
        company.lane += Math.max(-dt * 9, Math.min(dt * 9, goal - company.lane));
        company.lateral += Math.max(-dt * 8, Math.min(dt * 8, lateral - company.lateral));
        center.x += (company.lane - center.x) * squeeze;
        center.z +=
          (bank + company.lateral * bound((-sign * center.x - 19) / 7) - center.z) * squeeze;
        if (Math.abs(center.z - bank) > 7 && Math.abs(center.x) < 36) {
          const shore = (rider ? 24 : 21.5) + company.front;
          center.x = Math.sign(center.x || -sign) * Math.max(Math.abs(center.x), shore);
        }
        const face = ((leaving ? sign : Math.sign(company.forward || sign)) * Math.PI) / 2;
        const turn = face - company.heading;
        company.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * squeeze;
        company.forward = Math.sin(company.heading);
        company.right = Math.cos(company.heading);
      }
    }
  }
  for (const company of companies)
    if (company.squeeze < 0.01) {
      company.lane = NaN;
      company.giveWay = 0;
    }
}

const eaves = [
  [-25, -22, 7.3, 7.6],
  [-39, -16, 7.4, 7.6],
  [-27, -10, 7.4, 7.4],
  [-44, -79, 7.3, 7.6],
  [-29, -87, 7.2, 7.5],
  [-35, -45, 3.8, 4.1],
  [-51.6, -43, 3.3, 3.4],
];

function skirtYard(place: Soldier, rider: boolean) {
  for (const plot of eaves) {
    const east = place.x - plot[0],
      north = place.z - plot[1];
    const width = plot[2] + Number(rider),
      depth = plot[3] + Number(rider) * 0.44;
    if (Math.abs(east) > width + 3 || Math.abs(north) > depth + 3) continue;
    const distance = Math.sqrt((east / width) ** 2 + (north / depth) ** 2);
    if (distance >= 1.45) continue;
    const lift = 1 + 0.45 * (distance / 1.45) ** 3;
    const push = (lift - distance) / Math.max(0.001, distance);
    place.x += east * push;
    place.z += north * push;
  }
}

function placeBearer(company: Company, now: number) {
  const { unit, center, columns, count, slots, bearer } = company;
  const rider = mounted(unit.kind);
  const checked = unit.caution === -1;
  const shoulder = checked
    ? -2
    : company.yard && unit.kind !== 'ram' && company.contact < 0.05
      ? center.z < -45
        ? -1
        : 1
      : 0;
  if (bearer?.alive && company.shoulder === shoulder) return;
  company.shoulder = shoulder;
  const middle =
    shoulder === 0 ? Math.floor(columns / 2) : checked ? 1 : shoulder < 0 ? 2 : columns - 3;
  const depth = rider
    ? shoulder
      ? 3
      : 1
    : Math.floor(company.front / company.spacing) + (checked ? 3 : 0);
  const target = bearerSlot(count, columns, middle, depth);
  if (!bearer?.alive) {
    company.bearer = slots[target];
    return;
  }
  const from = slots.indexOf(bearer);
  if (target === from) return;
  const partner = slots[target];
  bearer.relief = { across: 0, ahead: 0, start: now };
  partner.relief = { across: 0, ahead: 0, start: now };
  slots[from] = partner;
  slots[target] = bearer;
}

function file(company: Company, slot: number, now: number, dt = 0, step = 0) {
  const { unit, squeeze, center, contact, fileSin: forward, fileCos: right } = company;
  const rider = mounted(unit.kind),
    ram = unit.kind === 'ram';
  const columns = company.columns;
  const row = Math.floor(slot / columns),
    col = slot % columns;
  const rank = col - (Math.min(columns, company.count) - 1) / 2;
  const place = company.slots[slot];
  const width = rider ? 10.3 / columns : (10.5 - contact * 1.2) / columns;
  const fold = squeeze * bound((35 - Math.abs(center.x)) / 13);
  const interval = Math.abs(rank - company.hitFile);
  const recoil =
    contact > 0.05
      ? contact * bound((now - unit.hit - 0.22) / 0.19) * bound((1.62 - now + unit.hit) / 0.65)
      : 0;
  const drive =
    company.attacker < 0
      ? 0
      : contact * bound((now - unit.fired - 0.04) * 5) * bound((unit.fired + 1.16 - now) * 2);
  const beside = col - company.attacker;
  let across =
    (rank * width + (ram ? Math.sign(rank) * 1.49 : 0)) * (1 - 0.47 * fold) +
    (recoil
      ? (Math.sign(rank - company.hitFile) * recoil * bound(1.6 - interval * 0.53) * 0.34) /
        (1 + row)
      : 0) +
    (drive && Math.abs(beside) <= 2
      ? (Math.sign(beside) * drive * (0.69 - Math.abs(beside) * 0.24)) / (1 + row)
      : 0) +
    (place.variety - 0.5) * (0.19 - contact * 0.12);
  const gapAge = !place.shift
    ? 1
    : bound((now - place.closing - 0.09 - place.variety * 0.29) / (0.47 + place.variety * 0.18));
  if (gapAge === 1) place.shift = 0;
  const notch =
    Math.min(0.87, place.shift) * company.spacing * (1 - gapAge * gapAge * (3 - 2 * gapAge));
  const since = now - unit.hit - row * 0.158 - interval * 0.113;
  const dent =
    unit.hit >= 0 && contact > 0.05 && since >= 0 && since < 1.89
      ? (bound(1 - (interval / 4.2) ** 2) *
          bound((since - 0.22) * 4.1) *
          bound((1.89 - since) * 0.9) *
          contact) /
        (1 + row * 0.24)
      : 0;
  place.buckle = dent;
  const push =
    drive && row < 4
      ? (Math.max(0, 1 - Math.abs(beside) / 2.46) *
          Math.sin(Math.PI * bound((now - unit.fired - row * 0.09 - 0.24) / 1.55)) *
          contact) /
        (1 + row * 0.47)
      : 0;
  const wedge = Math.abs(rank) * (0.74 - contact * 0.62);
  const offset = wedge + company.stagger * (1.3 + (col % 2 ? 0.62 : -0.62) - wedge);
  let ahead =
    (company.front - row * company.spacing - (ram ? 3.66 : 0)) * (1 - 0.14 * fold) +
    (company.pursuit * across * across * 0.097) / (1 + row) +
    place.jitter * (0.32 - contact * 0.18) -
    (rider ? offset * (1 - company.watch) : 0) -
    notch -
    dent * (row === 0 ? 1.48 : 1.79) +
    push * 0.84 +
    (drive && Math.abs(beside) === 1 ? (-0.57 * drive) / (1 + row) : 0) +
    (rider ? 0 : contact * 0.19) +
    (col % 2) * fold * 0.25 +
    contact * place.jitter * 0.46 -
    step * 0.48 * (1 - squeeze);
  const free = 1 - fold;
  if (company.flight > 0.001) {
    const disorder = company.flight * free;
    across += disorder * (rank * 0.51 + place.jitter * 2.35 + Math.sin(now * 3 + slot) * 0.32);
    ahead += company.flight * (place.variety - 0.5) * (3.8 + free * 5.6);
  } else if (unit.kind === 'scout') {
    across += free * (rank * 0.95 + (col % 2 ? -0.49 : 0.49));
    ahead += free * (Math.sin(Math.floor(col / 2) * 5.7 + row) * 2.29 + place.jitter * 0.71);
  } else if (company.match) {
    const response = company.match;
    if (unit.kind === 'warden' && response > 0) {
      across *= 1 - response * 0.14;
      ahead -= response * place.jitter * 0.23;
    } else if (unit.kind === 'moth') {
      across *= 1 + free * response * 0.39;
      ahead += response * Math.abs(rank) * 0.47;
    } else if (response > 0 && unit.kind === 'kiln') {
      across += Math.sign(rank) * response * free * (1.23 + 0.21 * (row % 2));
    } else if (unit.kind === 'archer') ahead += (row % 2) * response * 0.29;
  }
  if (company.empty) {
    across += free * company.empty * (place.jitter * 0.69 + Math.sign(rank) * 0.54);
    ahead -= company.empty * place.variety * 0.69;
  }
  if (company.delivery?.runner === place) {
    const { start, due } = company.delivery;
    const progress = bound((now - start) / Math.max(0.01, due - start));
    const passage = bound(progress * 9);
    across += ((progress - 0.5) * (10 - fold * 5) - across) * passage;
    ahead += (company.front - 1.5 * company.spacing - ahead) * passage;
  }
  if (place.relief) {
    if (now === place.relief.start) {
      const east = place.x - center.x,
        north = place.z - center.z;
      place.relief.across = right * east - forward * north - across;
      place.relief.ahead = forward * east + right * north - ahead;
    }
    const progress = bound((now - place.relief.start) / 1.9);
    const left = 1 - progress * progress * (3 - 2 * progress);
    across += place.relief.across * left;
    ahead +=
      place.relief.ahead * left +
      Math.sin(progress * Math.PI) * (place === company.bearer ? 0.63 : -0.63);
    if (!left) place.relief = undefined;
  }
  const reset = ram || now - place.lastDrawn > dt + 0.001;
  if (dt || reset)
    place.stride = stepOff(
      place,
      company.facing,
      center.x - company.previous.x,
      center.z - company.previous.z,
      dt,
      rider,
      reset,
    );
  place.lastDrawn = now;
  place.x = center.x + right * across + forward * ahead - place.lagX;
  place.z = center.z - forward * across + right * ahead - place.lagZ;
  if (place.entry < 1) {
    const left = 1 - place.entry;
    const approach = (rider ? 8.4 : 6.6) * left * (1 + 0.56 * place.entry);
    const fan = across * left * 0.39;
    place.x -= forward * approach + right * fan;
    place.z -= right * approach - forward * fan;
  }
  if (company.yard) skirtYard(place, rider);
  if (Math.abs(place.x) < 29 && Math.abs(Math.abs(center.z) - 70) < 35) {
    const offset = Math.sign(center.z) * 70 - place.z;
    const edge = bound((29 - Math.abs(place.x)) / 9);
    const spread = Math.max(0, Math.abs(offset) - (rider ? 2.36 : 2.65));
    // Release the files gradually as the column turns off the bridge.
    const bank = bound((Math.abs(Math.abs(center.z) - 70) - 5) / 4);
    place.z += Math.sign(offset) * spread * edge * (1 - bank);
    if (spread > 0) {
      const shore = Math.sign(center.x || 1) * Math.max(Math.abs(place.x), rider ? 23 : 21);
      place.x += (shore - place.x) * bank * bound(spread);
    }
  }
  return place;
}

function aim(company: Company, active: Company[], ctx: FrontierContext) {
  const { unit, anchor } = company;
  const { year, alpha } = ctx.sim;
  if (unit.fired !== year.tick || unit.fired <= company.lastVolley) return;
  company.lastVolley = unit.fired;
  company.attacker = -1;
  company.shotTarget = undefined;
  const shot = year.shots.player.find(
    ({ from, side }) =>
      side === unit.side &&
      Math.abs(from.x * (1 - alpha) + unit.x * alpha - anchor.x / SCALE) < 0.001 &&
      Math.abs(from.z * (1 - alpha) + unit.z * alpha - anchor.z / SCALE) < 0.001,
  );
  if (!shot) return;
  ctx.toWorld(shot.to, 0, company.shotAt);
  company.shotTarget = active.find(
    (other) =>
      other.unit.side !== unit.side &&
      Math.abs(shot.to.x * (1 - alpha) + other.unit.x * alpha - other.anchor.x / SCALE) < 0.001 &&
      Math.abs(shot.to.z * (1 - alpha) + other.unit.z * alpha - other.anchor.z / SCALE) < 0.001,
  );
  if (!ranged(unit.kind)) {
    const target = company.shotTarget;
    if (!target || target.unit.hit !== unit.fired || unit.kind === 'ram') return;
    if (mounted(unit.kind) && !mounted(target.unit.kind) && target.impact < unit.fired - 3)
      target.impact = unit.fired + 0.26;
    const lateral = (target.hitFile * 9.3) / target.columns - 0.24;
    const depth = target.front + 0.61;
    const rim = company.rim;
    rim.set(
      target.center.x + target.forward * depth + target.right * lateral,
      target.center.y,
      target.center.z + target.right * depth - target.forward * lateral,
    );
    rim.y = ctx.terrain.heightAt(rim.x, rim.z);
    const across =
      (rim.x - company.center.x) * company.right - (rim.z - company.center.z) * company.forward;
    const front = Math.min(company.columns, company.count);
    const file = Math.round((front - 1) * 0.5 + ((across - 0.31) * company.columns) / 9.3);
    company.attacker = Math.min(front - 1, Math.max(0, file));
    if (company.slots[company.attacker] === company.bearer)
      company.attacker += company.attacker > 0 ? -1 : 1;
    return;
  }
  for (let index = 0; index < company.count; index++) {
    company.slots[index].loosed = false;
    company.slots[index].release =
      unit.fired +
      0.24 +
      ((index * 5) % company.columns) * 0.055 +
      noise(company.seed + index + unit.fired * 0.17) * 0.16;
  }
}

export function mount(ctx: FrontierContext) {
  const standards = new Standards(ctx);
  const effects = new Effects(ctx);
  const ranks = new Ranks(effects.group);
  const remains = new Remains(effects.group);
  const sight = new FieldSight(ctx.sim);
  const occasions = new Occasions();
  const siege = new Siege(ctx, ranks, effects, sight);
  const companies = new Map<string, Company>();
  const litters = new Litters(ctx, effects.group);
  const exertion = new WeakMap<Squad, number>();
  ctx.sim.onTick((year) => {
    for (const unit of year.units) {
      if (unit.side !== 'player') continue;
      const stress = year.tick - Math.max(unit.hit, unit.fired) < 3;
      const prior = exertion.get(unit) ?? 0;
      exertion.set(unit, bound(prior + (stress ? 0.051 : unit.moving ? 0.018 : -0.046)));
    }
  });
  const selection = command(ctx, companies, standards, sight, effects.group);
  const shade = new Shade(ctx);
  const fallen: {
    unit: Squad;
    at: Soldier;
    heading: number;
    seed: number;
    time: number;
    flee: boolean;
    dragging: boolean;
    crossing: number;
    crowded?: boolean;
    variant: number;
    memory: number;
    companion?: Soldier;
  }[] = [];
  const frustum = new Frustum(),
    projection = new Matrix4(),
    bounds = new Sphere();
  const point = { x: 0, z: 0 };
  let frame = 0;
  let initial = true;
  let saluteStart: number | undefined;
  let saluted = false;
  moments(ctx, companies);
  ctx.frame((dt, time) => {
    const { sim, camera, terrain } = ctx;
    if (terrain.solids) terrain.solids.soldiers.length = 0;
    frame++;
    const elapsed = dt * sim.speed;
    const now = sim.year.tick + sim.alpha;
    const opening =
      !saluted &&
      ctx.mode === 'cinematic' &&
      !sim.speed &&
      !sim.year.winner &&
      camera.position.x > 0;
    if (opening) saluteStart ??= time;
    else if (saluteStart !== undefined || ctx.mode !== 'cinematic') saluted = true;
    const salute = opening ? time - saluteStart! : -1;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem,
    );
    ranks.begin(time, now);
    remains.begin();
    standards.begin(time);
    shade.begin();
    effects.begin();
    sight.refresh();
    occasions.observe(sim, sight.intel);
    const active: Company[] = [];
    const pointed = sight.foes.get(selection.pointed() ?? '');
    for (const unit of opening ? sim.year.units : sight.units) {
      const foe = sight.foes.get(unit.id);
      let company = companies.get(unit.id);
      if (!company || company.unit !== unit) {
        company = new Company(unit);
        if (occasions.arrivals.has(unit.id)) company.raised = now;
        companies.set(unit.id, company);
      }
      if (occasions.salutes.has(unit.id)) company.captured = now + (company.seed % 7) * 0.052;
      if (foe) {
        const prior = sight.last.get(unit.id) ?? foe;
        point.x = prior.x + (foe.x - prior.x) * sim.alpha;
        point.z = prior.z + (foe.z - prior.z) * sim.alpha;
      } else {
        sim.at(unit, point);
        if (unit.x === unit.goal.x && unit.z === unit.goal.z && company.contact < 0.01) {
          const brake = stoppingOffset(sim.alpha);
          point.x += (unit.x - point.x) * brake;
          point.z += (unit.z - point.z) * brake;
        }
      }
      ctx.toWorld(point, 0, company.anchor);
      const leader =
        unit.side === 'player' ? sim.year.realms.player.captains?.[unit.army] : undefined;
      company.routed = leader ? leader.routUntil > sim.year.tick : !!foe?.captain?.fleeing;
      company.officer = colours(leader?.banner === unit.id ? leader : undefined, foe?.captain);
      const pending = unit.pending?.[0];
      const waiting = !!(unit.repeat || unit.caution === -1 || pending);
      const delivered =
        company.delivery && now >= company.delivery.due && unit.goal !== company.destination;
      if (
        !company.routed &&
        (company.stance !== unit.stance ||
          delivered ||
          (company.waiting && !waiting && (unit.caution ?? 0) > sim.year.tick))
      )
        company.answered = now;
      company.destination = unit.goal;
      company.stance = unit.stance;
      company.waiting = waiting;
      if (pending?.due !== company.delivery?.due) {
        const runner = company.delivery?.runner;
        if (runner?.alive) runner.relief = { across: 0, ahead: 0, start: now };
        company.delivery = pending && { due: pending.due, start: now };
      }
      const response = initial ? 1 : 1 - Math.exp(-dt * 4.5);
      company.flight += (Number(company.routed) - company.flight) * response;
      company.bar += (Number(unit.caution === -1) - company.bar) * response;
      const empty = unit.side === 'player' && sim.year.realms.player.food <= 0;
      company.empty = empty ? 0.53 + bound((leader?.hungry ?? 0) / 30) * 0.47 : 0;
      company.spent = bound(
        (exertion.get(unit) ?? 0) * 0.66 +
          (1 - healthPercent(unit) / 100) * 0.34 +
          company.empty * 0.59,
      );
      const preview =
        pointed &&
        selection.state(unit.id) % 2 &&
        !waiting &&
        !company.routed &&
        unit.stance !== 'back';
      company.match = preview
        ? Number(counters(unit.kind, pointed.kind)) - Number(counters(pointed.kind, unit.kind))
        : 0;
      active.push(company);
    }
    for (const company of active) {
      company.previous.copy(company.center);
      dress(company, active, ctx, elapsed, initial);
      if (company.unit.kind === 'scout') {
        const contact = company.target?.unit.id;
        if (contact && !company.firstContact) company.sighting = now;
        company.firstContact = contact;
      }
    }
    let queen: Company | undefined;
    if (opening) {
      let nearest = Infinity;
      for (const candidate of active) {
        if (candidate.unit.side !== 'enemy' || candidate.unit.kind !== 'commander') continue;
        const gap = Math.hypot(candidate.anchor.x - keeps.enemy.x * SCALE, candidate.anchor.z);
        if (gap < nearest) {
          queen = candidate;
          nearest = gap;
        }
      }
    }
    // Where each company should stand before spacing: its post, clear of
    // buildings, and never jumping. Spacing then has the last word, so these
    // never push one company into another.
    for (const company of active) {
      const { center, raw, glide } = company;
      postGuard(company, active, ctx, elapsed, initial);
      const fresh = initial || now - company.lastStep >= 0.5;
      // The whole block stands beside a house or hall, never half inside it.
      if (company.unit.kind !== 'ram')
        terrain.solids?.pushRank(
          center,
          Math.min(company.wide, company.deep) * 0.85,
          fresh ? undefined : raw,
          true,
        );
      // A company never jumps. When posts, the yard or the rules move where
      // it should stand by more than a stride (1.2 m) in one frame, it glides
      // from where it was and marches the gap closed at a quick pace.
      if (!fresh) {
        center.add(glide);
        const jump = Math.hypot(center.x - raw.x, center.z - raw.z);
        const marched = Math.hypot(
          company.anchor.x - company.lastAnchor.x,
          company.anchor.z - company.lastAnchor.z,
        );
        if (jump > Math.max(1.2, marched * 2)) {
          glide.x += raw.x - center.x;
          glide.z += raw.z - center.z;
          center.x = raw.x;
          center.z = raw.z;
        }
        const left = Math.hypot(glide.x, glide.z);
        if (left > 0.001) {
          const pace = (mounted(company.unit.kind) ? 11 : 7) * elapsed;
          const closed = Math.min(1, (pace + left * (1 - Math.exp(-elapsed))) / left);
          center.x -= glide.x * closed;
          center.z -= glide.z * closed;
          glide.multiplyScalar(1 - closed);
        }
      } else glide.set(0, 0, 0);
      raw.copy(center);
      company.lastAnchor.copy(company.anchor);
    }
    // Spacing remembers last frame's shift and only corrects what still
    // overlaps, so companies ease apart instead of swapping sides. The shift
    // relaxes slowly once there is room, letting each return to its own spot.
    for (const company of active) {
      // Lines in melee let go fast so the shift never shoves them at the foe.
      const rate = 2 + 8 * bound(company.contact * 4);
      company.spread.multiplyScalar(initial ? 0 : Math.exp(-elapsed * rate));
      company.center.add(company.spread);
    }
    separate(active);
    for (const company of active) {
      // Spacing must not shove a block back into a hall.
      if (company.unit.kind !== 'ram')
        terrain.solids?.pushRank(
          company.center,
          Math.min(company.wide, company.deep) * 0.85,
          initial ? undefined : company.previous,
          true,
        );
      company.spread.subVectors(company.center, company.raw).setY(0);
      if (company.spread.length() > 10) company.spread.setLength(10);
    }
    crossing(active, elapsed);
    for (const company of active) {
      const { center } = company;
      const yard = center.x < -19 && center.x > -108 && Math.abs(center.z + 48) < 65;
      company.yard = yard;
      const continuous = now - company.lastStep <= elapsed + 0.001;
      company.lastStep = now;
      const ram = company.unit.kind === 'ram';
      if (ram && now - company.raised < 2) {
        // Keep the wheels, crew and their hand grips on one moving frame.
        const remaining = 1 - bound((now - company.raised) / 2);
        center.x -= remaining * remaining * 5;
      }
      const approach = siege.approach(company.unit, center);
      if (approach) {
        const angle = ((company.unit.side === 'player' ? 1 : -1) * Math.PI) / 2 - company.heading;
        company.heading += Math.atan2(Math.sin(angle), Math.cos(angle)) * approach;
        company.forward = Math.sin(company.heading);
        company.right = Math.cos(company.heading);
      }
      // Animate the drawn path, including a blocked file or a detour around the yard.
      const dx = center.x - company.previous.x;
      const dz = center.z - company.previous.z;
      const distance = Math.hypot(dx, dz);
      company.stepped = distance;
      const rider = mounted(company.unit.kind);
      if (continuous) {
        const prior = company.speed;
        company.speed = strideAt(prior, distance, elapsed, rider);
        if (prior >= 0.38 && company.speed < 0.38) company.halted = now;
        company.phase += elapsed * company.speed * (rider ? 10.4 : 12.4);
      } else company.speed = Number(company.unit.moving);
      const constrained = company.squeeze > 0.01 || company.guard > 0.01;
      if (constrained || ram) company.facing = company.heading;
      // Turn to run home even on a bridge. Keep the file layout and the
      // shield line independent of the direction legs actually travel.
      if (company.unit.stance === 'back' && !company.routed && !ram && continuous) {
        if (distance > elapsed * 0.35 && elapsed > 0) company.withdrawal = Math.atan2(dx, dz);
        company.facing = company.withdrawal ?? company.facing;
      } else company.withdrawal = undefined;
      company.layout =
        !Number.isFinite(company.layout) || ram
          ? company.heading
          : alignRanks(company.layout, company.heading, constrained || company.formUp, elapsed);
      company.fileSin = Math.sin(company.layout);
      company.fileCos = Math.cos(company.layout);
      center.y = terrain.heightAt(center.x, center.z);
      if (mounted(company.unit.kind)) {
        // Interleave the horses when a turn puts them nose to tail across a rank.
        const across = Math.abs(Math.sin(company.facing - company.layout));
        const stagger = across ** 2 * (1 - company.squeeze);
        company.stagger += (stagger - company.stagger) * (1 - Math.exp(-elapsed * 3.5));
        const slope =
          terrain.heightAt(center.x + company.forward * 5, center.z + company.right * 5) - center.y;
        company.gather = bound(
          Math.abs(slope) * 0.53 + company.squeeze * 0.77 + company.watch * 0.76,
        );
      }
    }
    for (const [id, company] of companies) {
      const { unit, center, heading, seed, speed, contact } = company;
      const enemy = unit.side === 'enemy',
        rider = mounted(unit.kind);
      const remaining = active.includes(company) ? living(unit) : 0;
      if (!remaining && enemy) {
        if (!sight.fell(id)) {
          companies.delete(id);
          selection.forget(id);
          for (const soldier of company.slots) soldier.alive = false;
          continue;
        }
      }
      for (let slot = company.count - 1; slot >= remaining && !initial; slot--) {
        const flee = !remaining || (remaining <= strength(unit) * 0.15 && slot % 3 !== 0);
        let casualty = flee
          ? slot
          : Math.floor(noise(seed + slot + sim.year.tick) * Math.min(slot + 1, company.columns));
        if (remaining && company.slots[casualty] === company.captain)
          casualty = casualty === slot ? 0 : casualty + 1;
        if (!company.visible) file(company, casualty, now);
        const place = company.remove(casualty, slot, now);
        const dragging = slot % 2 === 0 && !rider;
        const previous = fallen.at(-1);
        if (
          flee &&
          dragging &&
          previous?.flee &&
          !previous.dragging &&
          previous.unit === unit &&
          previous.at.distanceToSquared(place) < 3
        )
          previous.companion = place;
        fallen.push({
          unit,
          at: place,
          heading: place.yaw,
          seed: place.variety,
          time: now + noise(slot) * 0.21,
          flee,
          dragging,
          crossing: Math.abs(Math.abs(place.z) - 70) < 4 ? Math.sign(place.z) * 70 : 0,
          variant: rider
            ? 3
            : ranged(unit.kind) || (unit.kind === 'ram' && casualty < 8)
              ? 2
              : Number(place.variety > 0.57),
          memory: -10,
        });
      }
      company.grime = Math.max(
        company.grime,
        1 - healthPercent(unit) / 100,
        unit.hit >= 0 || unit.fired >= 0 ? 0.36 : 0,
      );
      company.count = remaining;
      if (!remaining) {
        if (unit.hp <= 0 || sight.fell(id)) {
          const foot = company.visible ? company.staff : center;
          const leader = !enemy && sight.intel.realm.captains?.[unit.army];
          const rescue =
            leader &&
            leader.name === company.officer?.name &&
            leader.away?.kind === 'wounded' &&
            leader.away.since === sim.year.tick;
          const pole = rescue ? litters.carry(foot, now, leader.name) : undefined;
          if (rescue) {
            let porters = 0;
            for (let index = fallen.length - 1; index >= 0 && porters < 2; index--) {
              const body = fallen[index];
              if (body.unit !== unit || !body.flee || body.time < now) continue;
              fallen.splice(index, 1);
              porters++;
            }
          }
          effects.rout(foot, seed, now, unit, pole);
          const shields = fallen.filter(
            (body) => body.unit === unit && !body.flee && body.variant === 0,
          );
          shields.sort(
            (left, right) =>
              left.at.distanceToSquared(camera.position) -
              right.at.distanceToSquared(camera.position),
          );
          const exposed: typeof shields = [];
          const reflections: { shield: (typeof shields)[number]; boss: Vector3 }[] = [];
          for (const shield of shields) {
            const { at, heading } = shield;
            const boss = new Vector3(-0.53, 0.54, 0.04).multiplyScalar(at.size);
            boss.applyAxisAngle(camera.up, heading).add(at).project(camera);
            if (Math.max(Math.abs(boss.x), Math.abs(boss.y), Math.abs(boss.z)) > 1) continue;
            if (reflections.some((nearer) => boss.distanceToSquared(nearer.boss) < 0.009)) continue;
            reflections.push({ shield, boss });
          }
          const chosen: Vector3[] = [];
          while (reflections.length && exposed.length < 3) {
            let best = 0;
            let clearance = -1;
            for (const [index, { boss, shield }] of reflections.entries()) {
              let gap = 1;
              for (const other of chosen) gap = Math.min(gap, boss.distanceToSquared(other));
              const score = gap / Math.max(1, shield.at.distanceToSquared(camera.position));
              if (score > clearance) {
                best = index;
                clearance = score;
              }
            }
            const { shield, boss } = reflections.splice(best, 1)[0];
            chosen.push(boss);
            exposed.push(shield);
          }
          exposed.sort(
            (left, right) => left.at.distanceToSquared(foot) - right.at.distanceToSquared(foot),
          );
          for (const [order, shield] of exposed.entries())
            shield.memory = now + 2.33 + order * 0.124;
        }
        companies.delete(id);
        continue;
      }
      bounds.center.copy(center);
      const arriving =
        now - company.raised < 4 &&
        unit.kind !== 'ram' &&
        unit.hit < company.raised &&
        unit.fired < company.raised &&
        !company.routed;
      const cheering =
        now >= company.captured &&
        now - company.captured < 2.6 &&
        !company.routed &&
        unit.stance !== 'back' &&
        contact < 0.02 &&
        now - Math.max(unit.hit, unit.fired) > 2 &&
        !arriving;
      bounds.radius = arriving ? 24 : 16;
      const visible = frustum.intersectsSphere(bounds);
      company.visible = visible;
      const distance = center.distanceTo(camera.position);
      placeBearer(company, now);
      if (!company.officer) company.captain = undefined;
      else if (!company.captain?.alive) {
        const middle = Math.floor(Math.min(remaining, company.columns) / 2);
        const beside = middle && company.slots[middle] === company.bearer;
        company.captain = company.slots[beside ? middle - 1 : middle];
      }
      if (company.delivery && !company.delivery.runner?.alive && remaining > 2) {
        const slot = Math.min(remaining - 1, company.columns * 2);
        const available = (person: Soldier) =>
          person !== company.captain && person !== company.bearer;
        company.delivery.runner = available(company.slots[slot])
          ? company.slots[slot]
          : company.slots.find(available);
      }
      if (visible) {
        if (distance < (rider ? 210 : 105) && (speed > 0.03 || contact > 0.1))
          effects.wake(
            center,
            company.withdrawal ?? heading,
            seed,
            rider,
            Math.max(speed, contact * 0.65),
            now,
          );
      }
      const bow = ranged(unit.kind);
      aim(company, active, ctx);
      const staffOnly = !visible && (!bow || now - company.lastVolley > 1.25);
      const first = staffOnly ? company.slots.indexOf(company.bearer!) : 0;
      const ram =
        visible && unit.kind === 'ram'
          ? siege.ram(unit, center, heading, now, remaining > 9 ? company.slots[9] : undefined)
          : undefined;
      for (let slot = first; slot < (staffOnly ? first + 1 : remaining); slot++) {
        const soldier = company.slots[slot];
        // Deployment skips the march from the title screen to the market.
        // During the paused intro a swept step from that old slot never moves.
        const deploying =
          unit.guard && soldier.lastDrawn === 0 && now === marketOpens && sim.year.household?.day;
        if (deploying) {
          soldier.detour = false;
          soldier.lastFrame = -1;
        }
        const priorX = soldier.x,
          priorZ = soldier.z;
        const bearing =
          soldier === company.bearer &&
          !(unit.guard && sim.year.household && !sim.year.household.atWar);
        const officer = soldier === company.captain ? company.officer : undefined;
        const row = Math.floor(slot / company.columns);
        const col = slot % company.columns;
        const flank = Math.abs(col - (company.columns - 1) * 0.5);
        soldier.entry = arriving
          ? entry(
              now - company.raised,
              bearing ? 0 : row,
              bearing ? 0 : flank,
              bearing ? 0 : soldier.variety,
            )
          : 1;
        const carry = bearing ? standards.carry(company.flag) : undefined;
        const place = file(company, slot, now, elapsed, carry?.step);
        // Stage one of the actual foot guards. Keep his normal collision and stride.
        const collector = unit.guard && unit.army === 0 && unit.kind === 'moth' && slot === 0;
        const atCart = collector && dispute(sim.year);
        if (atCart) {
          soldier.stallExit = 1;
          const step = bound((now - marketOpens) / 0.9);
          const retreat = bound((now - shoveAt - 0.42) / 0.85);
          place.x = cartHandle.x - 2.48 + step * 1.43 - retreat * 0.45;
          place.z = cartHandle.z - 1.4 + retreat * 0.8;
        }
        const returning = !atCart && soldier.stallExit && !initial;
        if (returning) {
          // Clear the wheels before turning back toward the other guards.
          if (soldier.stallExit === 1 && priorZ > -2.85) soldier.stallExit++;
          if (soldier.stallExit === 2 && priorX > -257.2) soldier.stallExit++;
          const dx =
            (soldier.stallExit === 1 ? -261 : soldier.stallExit === 2 ? -257 : place.x) - priorX;
          const dz = (soldier.stallExit < 3 ? -2.6 : place.z) - priorZ;
          const distance = Math.hypot(dx, dz);
          const stride = Math.min(1, (elapsed * 1.8) / Math.max(0.001, distance));
          place.x = priorX + stride * dx;
          place.z = priorZ + stride * dz;
          if (soldier.stallExit === 3 && distance < 0.15) soldier.stallExit = 0;
        } else if (!atCart) soldier.stallExit = 0;
        // Nobody stands inside a wall, house or tower. A soldier a wall has
        // turned aside walks back to their file instead of snapping to it, so
        // they go round the corner rather than through the house.
        if (!ram) {
          if (soldier.detour && !initial) {
            // Walk back to the file, but only at a walking pace while a
            // straight step would cut through what turned them aside.
            const dx = place.x - priorX,
              dz = place.z - priorZ;
            const gap = Math.hypot(dx, dz);
            const solids = terrain.solids;
            const cuts =
              !!solids &&
              [0.25, 0.5, 0.75].some((t) => solids.nearest(priorX + dx * t, priorZ + dz * t, 0.25));
            const step = Math.max((rider ? 11 : 6) * elapsed, company.stepped * 1.6);
            if (cuts && gap > step) {
              place.x = priorX + (dx / gap) * step;
              place.z = priorZ + (dz / gap) * step;
            } else if (!cuts) soldier.detour = false;
          }
          const wall = terrain.solids?.pushRank(
            place,
            rider ? 0.85 : 0.36,
            initial || deploying ? undefined : { x: priorX, z: priorZ },
          );
          if (wall) soldier.detour = true;
        }
        const crew = ram && !bearing && slot < 8;
        const side = slot % 2 ? 1 : -1;
        if (ram) {
          const line = Math.floor(slot / 2);
          const across =
            side *
            (crew
              ? 1.73
              : line === 4 || line === 5
                ? 2.71 + (line - 4) * 0.52
                : 1.42 + (line % 4) * (0.81 - 0.41 * company.squeeze));
          const ahead = crew
            ? (1.29 - line * 1.04) * 1.18 - 0.42 * place.size - 0.093 + ram.arc * 0.35
            : line === 4 || line === 5
              ? -1.36 - (line - 4) * 0.79
              : -3.46 - Math.floor((line - 4) / 4) * 1.09 + (line % 4) * 0.27 + place.jitter * 0.43;
          place.x = center.x + company.forward * ahead + company.right * across;
          place.z = center.z + company.right * ahead - company.forward * across;
        }
        if (place.lastFrame === frame - 1) {
          if (crew) march(place, Math.hypot(place.x - priorX, place.z - priorZ), elapsed, rider);
          else followSlot(place, priorX, priorZ, elapsed, rider);
        } else {
          // A culled rank has no reliable previous position.
          place.phase = company.phase;
          place.speed = speed;
        }
        place.lastFrame = frame;
        if (initial || priorX !== place.x || priorZ !== place.z || Math.abs(place.x) < 24)
          place.y = terrain.heightAt(place.x, place.z);
        if (ram) siege.sill(place, ram.base);
        // Physical contact also applies to archers and standard bearers who never enter melee.
        const grid = terrain.solids;
        if (
          grid?.player &&
          place.distanceToSquared(grid.player) < 16 &&
          Math.abs(place.y - grid.player.y) < 1.5
        ) {
          grid.soldiers.push(place);
          const dx = place.x - grid.player.x,
            dz = place.z - grid.player.z;
          const overlap = (ctx.commander.mounted ? 1.08 : 0.74) - Math.hypot(dx, dz);
          if (overlap > 0 && elapsed > 0) {
            grid.move(place, Math.atan2(dx, dz), overlap, 0.23, 0);
            place.y = terrain.heightAt(place.x, place.z);
          }
        }
        const variety = place.variety;
        const runner = soldier === company.delivery?.runner;
        const delay = Math.abs(col - company.columns * 0.5) * 0.072 + row * 0.11;
        const age = now - company.answered - delay;
        const orderWave = age > 0 && age < 0.81 ? Math.sin((Math.PI * age) / 0.81) : 0;
        const call =
          company.officer && row < 2 && !company.routed && !company.waiting
            ? Math.max(0, Math.sin(time * 1.63 - (officer ? 0 : 0.72 + delay) + seed))
            : 0;
        const glance =
          unit.kind === 'scout' && now - company.sighting < 1.2
            ? 0.43
            : row > 0
              ? company.glanceHome
              : 0;
        place.answer =
          glance > 0.05 || (officer?.cut === 1 && call)
            ? -Math.max(call, glance)
            : Math.max(orderWave, call * (officer ? 1.2 : 0.51));
        place.exertion = company.spent * (0.69 + variety * 0.31);
        place.match =
          company.match &&
          company.match * (row < 2 ? 1 : 0.72) * (0.9 + 0.1 * Math.sin(time * 2 - row));
        if (rider && distance < 30)
          place.slope = Math.max(
            -0.38,
            Math.min(
              0.38,
              (terrain.heightAt(place.x + company.forward * 0.71, place.z + company.right * 0.71) -
                place.y) /
                0.71,
            ),
          );
        else place.slope = 0;
        const kneel =
          enemy && salute >= 0
            ? bound(
                (salute -
                  0.18 -
                  Math.hypot(keeps.enemy.x * SCALE - place.x, place.z) * 0.035 -
                  variety * 0.12) /
                  0.67,
              )
            : 0;
        const reverence = kneel * kneel * (3 - 2 * kneel);
        let attackAt = unit.fired;
        const ready = !bearing && !runner && !ram && !company.routed;
        place.cheer =
          ready && cheering ? saluteWave(now - company.captured, row, flank, variety) : 0;
        place.settle =
          ready && speed < 0.42 && contact < 0.05 && now - company.halted < 1
            ? settle(now - company.halted, row, variety)
            : 0;
        const exchange =
          ready && row === 0 && contact > 0.01
            ? thrust(now - unit.fired, col, company.attacker, variety) * contact
            : 0;
        const fencing =
          ready && !bow && !rider && row < 2 && contact > 0.3
            ? fence(now, col, row, variety, place.jitter)
            : undefined;
        const engaged = bound((contact - 0.3) / 0.4);
        const feint = fencing ? fencing.feint * engaged * (1 - exchange) : 0;
        place.block =
          ready && !bow && !rider && row < 2
            ? Math.max(
                block(
                  now - unit.hit,
                  Math.abs(col - (Math.min(company.columns, remaining) - 1) / 2 - company.hitFile),
                  row,
                  variety,
                ),
                fencing ? fencing.guard * engaged : 0,
              ) *
              (1 - exchange) *
              (1 - feint)
            : 0;
        place.rest =
          ready &&
          speed < 0.25 &&
          place.entry === 1 &&
          !cheering &&
          now - company.halted > 0.85 &&
          contact < 0.01 &&
          !opening &&
          !company.waiting &&
          now - Math.max(unit.hit, unit.fired) > 2 &&
          !company.match
            ? idleShift(now, variety, place.jitter) *
              (1 - speed * 4) *
              (1 - Math.min(1, Math.abs(place.answer)))
            : 0;
        let brace = bearing ? 0 : contact * (rider ? 0.31 : 0.045 + 0.1 * exchange);
        const about = bound((company.retreat - 0.14 * variety) * 1.18) * company.squeeze;
        const turn = about * place.jitter * 0.32;
        let yaw = crew
          ? heading - side * 0.085
          : ram && slot < 12
            ? heading + side * (slot < 10 ? 0.77 : 0.44)
            : place.facing +
              (runner ? 1.57 : 0) +
              (row > 0 ? -company.glanceHome * 1.12 : 0) +
              (officer?.cut === 1 ? -call * 0.81 : officer?.moving ? 0.86 : 0) +
              company.flight * (place.jitter * 1.57 + Math.sin(now * 6 + slot) * 0.24) +
              (unit.kind === 'moth'
                ? -company.match * Math.sign(col - company.columns * 0.5) * 0.49
                : 0) +
              (variety - 0.5) * (0.18 - contact * 0.09) +
              place.rest * 0.19 +
              place.buckle * (0.42 + place.jitter * 0.2) +
              turn * side -
              company.giveWay * company.forward * 0.91 +
              (row === 0 && (slot === 0 || slot === company.columns - 1)
                ? side * 0.98 * company.watch
                : 0);
        if (unit.guard && sim.year.household && !sim.year.household.fed[unit.army]) {
          const p = ctx.commander.position;
          const dx = p.x - place.x,
            dz = p.z - place.z;
          const angle = Math.atan2(-253 + unit.army * 4 - place.x, -4.2 - place.z);
          const turn = Math.atan2(dx, dz) - angle;
          yaw =
            angle +
            Math.atan2(Math.sin(turn), Math.cos(turn)) * bound((4 - Math.hypot(dx, dz)) / 2) +
            0.13 * Math.sin(now * 1.9 + seed);
        }
        if (atCart) {
          yaw = Math.atan2(cartHandle.x - place.x, cartHandle.z - 1.4 - place.z);
          const lean = bound((now - shoveAt + 0.32) / 0.35) * bound((shoveAt + 0.45 - now) / 0.42);
          brace = lean;
          attackAt = shoveAt - 0.3;
          place.rest = -lean;
        } else if (returning) {
          const turn = Math.atan2(place.x - priorX, place.z - priorZ) - place.yaw;
          yaw =
            place.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-elapsed * 10));
        }
        if (exchange && !rider && contact > 0.2) {
          const facing = Math.atan2(company.rim.x - place.x, company.rim.z - place.z);
          const delta = facing - yaw;
          const age = now - attackAt;
          const weight = bound(age * 6) * bound((0.92 - age) * 3) * contact;
          yaw +=
            Math.max(-0.52, Math.min(0.52, Math.atan2(Math.sin(delta), Math.cos(delta)))) * weight;
        }
        place.yaw = yaw;
        const effort = crew
          ? ram.arc
          : ram
            ? Math.max(
                ram.load * (0.23 + variety * 0.21),
                ram.shelter * (slot === 9 ? 1 : slot === 11 ? 0.69 : 0.12 + variety * 0.45),
              )
            : bow
              ? Number(row === 0 && slot % 5 === 0)
              : Math.max(exchange, feint);
        place.attack = ram ? effort : brace + (1 - brace) * Math.max(exchange, feint);
        if (bearing) {
          const side = place.size * 0.301,
            reach = place.size * 0.29 + speed * 0.07;
          company.staff.set(
            place.x + Math.sin(yaw) * reach + Math.cos(yaw) * side,
            place.y + (rider ? 0.62 : 0) * place.size,
            place.z + Math.cos(yaw) * reach - Math.sin(yaw) * side,
          );
          if (company.officer) standards.remember(company.officer, place);
          if (visible)
            standards.add(
              company.staff,
              seed,
              unit,
              0,
              company.flag,
              selection.state(id),
              enemy && opening
                ? company === queen
                  ? 0
                  : reverence * 0.88
                : Math.max(
                    cheering ? 0.35 * saluteWave(now - company.captured, 0, 0, 0) : 0,
                    company.bar * 0.71,
                    company.flight * 0.61,
                    about * bound((22 - Math.abs(center.x)) / 3.5),
                  ),
              place.size,
              contact,
              bound((salute - 4.12) / 0.47),
              company.officer,
            );
        }
        if (bow && !bearing && !runner && !place.loosed && now >= place.release) {
          const target =
            company.shotTarget && sight.known.has(company.shotTarget.unit.id)
              ? company.shotTarget
              : undefined;
          if (now - place.release < 0.5)
            effects.loose(
              place,
              target,
              target?.center ?? company.shotAt,
              seed + slot + unit.fired * 0.17,
              place.release,
              unit.kind === 'kiln',
            );
          place.loosed = true;
        }
        if (!visible || (!bearing && place.entry === 0)) continue;
        if (
          !ram &&
          !bearing &&
          !bow &&
          !rider &&
          !company.routed &&
          place.distanceToSquared(ctx.commander.position) < 10
        ) {
          ctx.commander.melee?.(place, enemy);
          const age = time - place.challenge;
          if (age < 0.8 || time - place.recoilAt < 0.55) {
            place.yaw = yaw = Math.atan2(
              ctx.commander.position.x - place.x,
              ctx.commander.position.z - place.z,
            );
            attackAt = now - age * sim.speed;
            place.attack = brace = time - place.recoilAt < 0.55 ? 0.06 : 0.85;
          }
        }
        if (distance < 38) {
          bounds.center.copy(place);
          bounds.center.y += 1.25;
          bounds.radius = rider ? 3.75 : 2.35;
          if (!frustum.intersectsSphere(bounds)) continue;
        }
        const near = place.distanceToSquared(camera.position);
        const edge =
          row === 0 ||
          slot + company.columns >= remaining ||
          slot % company.columns === 0 ||
          slot % company.columns === company.columns - 1;
        if (near < 225 ** 2 && (edge || (slot + row) % 4 === 0))
          shade.cast(
            place,
            Number(rider),
            place.size * (rider ? 2.54 : 1.82) * (1 - 0.29 * reverence),
            rider ? 1.29 + 1.63 * Math.abs(company.right) : 0.95,
            edge ? 0.42 : 0.15,
          );
        const joining = bound((1 - place.entry) * 4);
        const pace = runner ? 1 : Math.max(joining, place.speed * place.stride);
        const phase =
          place.phase +
          (crew ? 0 : place.jitter * (rider ? 1.4 : 2.2)) +
          (place.entry - 1) * 1.85 * (rider ? 10.4 : 12.4);
        if (near < (rider ? 20 ** 2 : 13 ** 2))
          effects.close(place, rider, pace, now, phase + variety * 4.3 + row * 0.52);
        const stagger = place.jitter * 4;
        const exposed =
          edge ||
          bearing ||
          officer ||
          crew ||
          runner ||
          place.buckle > 0.18 ||
          exchange ||
          row === 1;
        const detail =
          near < ((ctx.quality === 'high' ? (exposed ? 8.8 : 5.6) : 6) + stagger * 0.42) ** 2
            ? 2
            : near < ((exposed ? (rider ? 17 : 15) : rider ? 12 : 10) + stagger) ** 2
              ? 1
              : exposed && near < ((rider ? 31 : 26) + stagger) ** 2
                ? 3
                : 0;
        if (near < 47 ** 2) effects.ground(place, rider, false, yaw);
        if (slot === company.attacker && contact > 0.5 && exchange > 0.5 && !bearing) {
          const strike = now - unit.fired - variety * 0.08;
          if (company.rim.distanceToSquared(place) < (rider ? 4.5 : 2.8) ** 2)
            effects.sparks(company.rim, seed + slot, strike - 0.31);
        }
        ranks.add(
          unit.kind,
          detail,
          place.x,
          place.y,
          place.z,
          yaw,
          place.size,
          variety,
          enemy,
          phase +
            (rider ? (place.leftLead ? 0.51 : -0.51) : 0) +
            company.flight * variety * 14 +
            (runner ? time * 11 : 0),
          pace,
          reverence && !bearing ? -6 : company.routed && !bearing ? -2 : brace,
          0,
          bearing ? 0 : bound(1 - place.entry * 11),
          row,
          crew ? ram.grip - place.y - 1.203 * place.size : bow ? place.release : attackAt,
          company,
          place,
          bearing
            ? 'bearer'
            : runner && !ram
              ? 'courier'
              : crew
                ? 'crew'
                : ram
                  ? 'escort'
                  : rider && row === 0 && slot % 4 === 1
                    ? 'streamer'
                    : undefined,
          bearing ? (carry?.lift ?? 0) * 0.145 : reverence || effort,
          officer,
        );
      }
    }
    if (fallen.length > 600) fallen.splice(0, fallen.length - 600);
    for (let index = fallen.length - 1; index >= 0; index--) {
      const body = fallen[index];
      const { at, unit, heading, seed, flee } = body;
      const age = Math.max(0, now - body.time);
      const rider = mounted(unit.kind);
      const timeToEscape = 3.8 + seed * 2;
      if (flee && age >= timeToEscape) {
        fallen.splice(index, 1);
        continue;
      }
      const collapse = flee ? 0 : bound(age * (1.25 + seed * 0.47));
      const fall = collapse ** 1.74;
      const turn = flee ? bound(age * 2.6) : 0;
      let yaw = heading + fall * (seed - 0.5) * 2.8;
      const help = body.companion ? bound((age - 0.17) * 3.7) * bound((1.23 - age) * 2.6) : 0;
      if (flee) {
        yaw +=
          turn *
          (Math.PI +
            (seed - 0.5) * 2.55 +
            Math.sin(age * 4 + seed * 11) * 0.39 +
            Math.sin(age * 7 + seed * 33) * 0.14);
        const pace = rider ? 6.7 : body.dragging ? 2.85 + Math.sin(age * 9) * 0.81 : 3.86;
        const step = elapsed * turn * pace * (0.79 + at.jitter * 0.45 + seed * 0.4);
        at.x += Math.sin(yaw) * step;
        at.z += Math.cos(yaw) * step;
        if (body.companion && help) {
          const partner = body.companion;
          const turn = Math.atan2(Math.sin(partner.yaw - yaw), Math.cos(partner.yaw - yaw));
          yaw += turn * help;
          const weight = (1 - Math.exp(-elapsed * 18)) * help;
          at.x += (partner.x - Math.cos(yaw) * 0.74 - Math.sin(yaw) * 0.16 - at.x) * weight;
          at.z += (partner.z + Math.sin(yaw) * 0.74 - Math.cos(yaw) * 0.16 - at.z) * weight;
        }
        at.yaw = yaw;
      }
      if (body.crossing && Math.abs(at.x) < 22) {
        if (!flee && rider) {
          const axis = (Math.sign(Math.sin(heading) || 1) * Math.PI) / 2;
          const slant = Math.sin(heading - axis) * 0.39 + (seed - 0.5) * 0.95;
          const along = axis + slant - yaw;
          yaw += Math.atan2(Math.sin(along), Math.cos(along)) * bound(fall * 1.5);
          if (body.crowded === undefined) {
            body.crowded = fallen.some(
              (other) =>
                other !== body &&
                !other.flee &&
                other.variant === 3 &&
                other.crossing === body.crossing &&
                !other.crowded &&
                other.time < body.time &&
                ((other.at.x - at.x) / 3.47) ** 2 + ((other.at.z - at.z) / 2.86) ** 2 < 1,
            );
          }
        }
        const inset = rider
          ? 0.52 + (1.03 + 0.91 * Math.abs(Math.cos(yaw))) * fall
          : 0.38 + 0.86 * fall;
        const limit = Math.max(0.16, 2.57 - inset * at.size);
        at.z = body.crossing + Math.max(-limit, Math.min(limit, at.z - body.crossing));
      }
      if (body.crowded && fall >= 0.88) {
        fallen.splice(index, 1);
        continue;
      }
      bounds.center.copy(at);
      bounds.radius = rider ? 4 : 2.85;
      if (!frustum.intersectsSphere(bounds)) continue;
      at.y = terrain.heightAt(at.x, at.z);
      const sink = collapse > 0 && collapse < 1 ? Math.sin(collapse * Math.PI) * 0.24 : 0;
      const height = at.y + fall * (rider ? 0.31 : 0.16) - sink;
      const near = at.distanceToSquared(camera.position);
      if (near < 47 ** 2) effects.ground(at, rider, !flee, yaw);
      if (fall >= 0.88) {
        const flash = now - body.memory;
        const light = bound(flash * 6) * bound((1.06 - flash) * 9);
        remains.add(
          at,
          yaw,
          at.size,
          body.variant,
          unit.side === 'enemy',
          seed,
          Math.max(0, age - 0.56),
          light,
        );
        continue;
      }
      ranks.add(
        unit.kind,
        flee && near < 10 ** 2
          ? 2
          : near < (flee ? 20 : 10) ** 2
            ? 1
            : flee && near < 29 ** 2
              ? 3
              : 0,
        at.x,
        height,
        at.z,
        yaw,
        at.size,
        seed,
        unit.side === 'enemy',
        age * 16 + seed * 7,
        turn,
        flee ? (body.dragging ? -5 : -2) : 0,
        fall,
        flee ? bound((age - timeToEscape + 0.82) / 0.82) : body.crowded ? fall : 0,
        0,
        -10,
        undefined,
        undefined,
        undefined,
        help,
      );
    }
    for (const company of active) {
      if (!company.visible || company.staff.distanceToSquared(camera.position) > 275 ** 2) continue;
      const bow = queen && company !== queen && company.unit.side === 'enemy';
      const bend = bow ? bound((salute - 3.01 - noise(company.seed) * 0.22) / 0.88) : 0;
      shade.cast(
        company.staff,
        2,
        5.96,
        4.18 + 3.29 * bend,
        bow ? 0.84 : 0.46,
        queen?.staff,
        bend * bend * (3 - 2 * bend),
      );
    }
    shade.finish();
    siege.draw(now, active);
    effects.finish(now, standards);
    litters.draw(now, ranks, sight);
    ranks.finish();
    remains.finish();
    standards.finish(sight);
    selection.draw();
    initial = false;
  });
  return ctx.renderer
    .compileAsync(effects.group, ctx.camera, ctx.scene)
    .then(() => litters.ready());
}
