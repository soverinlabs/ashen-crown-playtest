import type { Senses } from '../index';
import { distance } from '../../sim/data';
import type { Pos } from '../../sim/types';
import { keeps, SEASON, THAW } from '../../sim/year';

export const aims = ['force', 'friends', 'keep'] as const;
export const targets = [
  'redreach',
  'elderfen',
  'glasscourt',
  'saltmere',
  'highmere',
  'none',
] as const;
export type Observation = Pick<Senses, 'tick' | 'foes' | 'seats' | 'word' | 'calls' | 'news'>;

export function nearby(info: Observation, place: Pos) {
  return info.foes.filter((foe) => distance(foe, place) <= 12).length;
}

function direction(from: Pos, to: Pos) {
  const length = distance(from, to);
  if (length < 0.5) return;
  return { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
}

const alignment = (first: Pos, second: Pos) => first.x * second.x + first.z * second.z;

export function motion(info: Observation, history: readonly Observation[]) {
  const start = history.find((past) => past.tick === info.tick - 30);
  const middle = history.find((past) => past.tick === info.tick - 15);
  const headings = [...info.seats, keeps.player, keeps.enemy].map((place) => ({ place, count: 0 }));
  let east = 0;
  let south = 0;
  let turns = 0;
  let inbound = 0;
  let nearest = Infinity;
  let total = 0;
  for (const foe of info.foes) {
    const gap = distance(foe, keeps.enemy);
    nearest = Math.min(nearest, gap);
    total += gap;
    const before = start?.foes.find((unit) => unit.id === foe.id);
    const midway = middle?.foes.find((unit) => unit.id === foe.id);
    if (before && midway) {
      const first = direction(before, midway);
      const second = direction(midway, foe);
      if (first && second) turns += (1 - alignment(first, second)) / 2;
    }
    const origin = before ?? midway;
    if (!origin) continue;
    const heading = direction(origin, foe);
    if (!heading) continue;
    east += heading.x;
    south += heading.z;
    if (gap < distance(origin, keeps.enemy)) inbound++;
    for (const route of headings) {
      const bearing = direction(origin, route.place);
      if (bearing && alignment(heading, bearing) > 0.98) route.count++;
    }
  }
  return {
    east,
    south,
    turns,
    inbound,
    nearest: Number.isFinite(nearest) ? nearest : 0,
    mean: total / Math.max(1, info.foes.length),
    headings: headings.map((route) => route.count),
  };
}

export function features(info: Observation, history: readonly Observation[]) {
  const { tick, foes, seats, word, calls } = info;
  const recent = history.filter((past) => past.tick >= tick - 45 && past.tick < tick);
  const previous = recent.at(-1);
  const news = info.news.filter((item) => !item.side && item.tick >= tick - 45);
  const movement = motion(info, recent);
  const values = [
    1,
    tick / THAW,
    Number(tick < SEASON),
    Number(tick >= SEASON * 2),
    foes.length / 6,
    Number(!foes.length),
    word / 10,
    word - (previous?.word ?? word),
    news.length / 3,
    Number(news.some((item) => item.text.includes('three oaths'))),
    Number(news.some((item) => item.text.includes('You spent all Word'))),
    movement.east / 3,
    movement.south / 3,
    movement.turns / 3,
    movement.inbound / 3,
    movement.nearest / 100,
    movement.mean / 100,
    ...movement.headings.map((count) => count / 3),
  ];
  const tracks = new Map<string, Pos>();
  for (const past of recent)
    for (const foe of past.foes) if (!tracks.has(foe.id)) tracks.set(foe.id, foe);
  for (const place of [...seats, keeps.player, keeps.enemy]) {
    let closing = 0;
    let leaving = 0;
    for (const foe of foes) {
      const start = tracks.get(foe.id);
      if (!start) continue;
      const change = distance(start, place) - distance(foe, place);
      closing += Math.max(0, change);
      leaving += Math.max(0, -change);
    }
    const count = nearby(info, place);
    values.push(count / 3, Number(count > 0), closing / 45, leaving / 45);
  }
  for (const seat of seats) {
    const before = previous?.seats.find((other) => other.id === seat.id);
    const requests = calls.filter((call) => call.place === seat.id);
    values.push(
      seat.favor / 16,
      (seat.favor - (before?.favor ?? seat.favor)) / 8,
      Number(!!seat.deed.player),
      Number(!!seat.deed.enemy),
      Number(!!before && before.deed.player !== seat.deed.player),
      Number(seat.deed.player === 'promised grain arrived'),
      Number(seat.oath === 'player'),
      Number(seat.oath === 'enemy'),
      Number(seat.guard === 'player'),
      Number(seat.guard === 'enemy'),
      Number(news.some((item) => item.text.includes(seat.ruler) || item.text.includes(seat.name))),
      requests.length,
      Number(requests.some((call) => call.need === 'escort')),
    );
  }
  return values;
}
