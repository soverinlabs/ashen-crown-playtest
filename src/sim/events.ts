import { allowed, chooseEvent, publicWar } from '../brain/events/choose';
import { parseEvent, type EventSpec } from '../brain/events/lang';
import { chooseTrained } from '../brain/events/model';
import { distance } from './data';
import { counters } from './troops';
import type { Side } from './types';
import {
  clock,
  high,
  hills,
  kinds,
  point,
  seen,
  sides,
  title,
  troops,
  type Eye,
  type Seat,
  type Squad,
  type Year,
} from './year';

export type EventMode = 'rule' | 'trained';
type Occurrence = EventSpec & {
  announced: number;
  start: number;
  end: number;
  ended?: number;
  helped: Side[];
};
export type Neutral = Omit<Squad, 'side'> & { side: 'neutral'; damage: Record<Side, number> };
export type Events = {
  mode: EventMode;
  history: Occurrence[];
  lastAction: number;
  neutral?: Neutral;
};
type Favor = (year: Year, seat: Seat, side: Side, amount: number, deed: string) => void;

const news = (year: Year, text: string) => year.news.push({ tick: year.tick, text });
const instructions = {
  bandits: 'Defeat the camp for 2 favor.',
  fair: 'Gifts earn 50% more favor.',
  famine: 'Send 80 food first for 2 extra favor.',
  flood: 'Use the other bridge or pay to repair this one.',
  fog: 'Sight shrinks by 4 for both armies.',
  deserters: 'Reach them first with fewer than 12 squads to recruit them.',
};
function label(year: Year, event: EventSpec) {
  const court = year.seats.find((seat) => seat.id === event.place);
  const place =
    court?.name ??
    (event.place === 'everywhere'
      ? 'everywhere'
      : `${event.place} ${event.place === 'west' || event.place === 'east' ? 'hill' : 'crossing'}`);
  return `${event.kind[0].toUpperCase() + event.kind.slice(1)} · ${place}`;
}

export function scheduleEvent(year: Year, line: string) {
  const state = year.events;
  const event = parseEvent(line);
  if (!state || year.winner || !event || !allowed(publicWar(year), event)) return false;
  const start = year.tick + event.warn;
  const end = start + event.last;
  state.history.push({ ...event, announced: year.tick, start, end, helped: [] });
  if (event.kind === 'flood')
    year.bridge = { crossing: event.place === 'north' ? -14 : 14, closes: start, opens: end };
  news(
    year,
    `${label(year, event)} at ${clock(start)} for ${event.last}s. ${instructions[event.kind]}`,
  );
  return true;
}

export function activeEvent(year: Year) {
  const event = year.events?.history.at(-1);
  return event && !event.ended && event.start <= year.tick && year.tick < event.end
    ? event
    : undefined;
}

function finish(year: Year, event: Occurrence) {
  event.ended = year.tick;
  delete year.events!.neutral;
  if (event.kind === 'flood') year.bridge = null;
  news(year, `${label(year, event)} ended.`);
}

export function eventTick(year: Year) {
  const state = year.events!;
  const event = state.history.at(-1);
  if (!event || event.ended) return;
  if (event.end <= year.tick) return finish(year, event);
  if (event.start !== year.tick) return;
  news(year, `${label(year, event)} started. ${instructions[event.kind]}`);
  if (event.kind !== 'bandits' && event.kind !== 'deserters') return;
  const court = year.seats.find((seat) => seat.id === event.place);
  const pos = court
    ? { x: court.x, z: court.z + (court.z > 0 ? -2 : 2) }
    : event.place === 'west'
      ? hills[0]
      : event.place === 'east'
        ? hills[1]
        : { x: 0, z: event.place === 'north' ? -14 : 14 };
  state.neutral = {
    ...pos,
    goal: point(pos),
    id: `neutral${year.tick}`,
    side: 'neutral',
    army: -1,
    kind: kinds[((year.seed ^ Math.imul(year.tick, 2654435761)) >>> 8) % kinds.length],
    hp: 100,
    stance: 'hold',
    moving: false,
    fired: -10,
    hit: -10,
    damage: { player: 0, enemy: 0 },
  };
}

export function afterEvents(year: Year) {
  const state = year.events!;
  if (year.shots.player.length || year.shots.enemy.length) state.lastAction = year.tick;
  if (year.winner) {
    const event = state.history.at(-1);
    if (event && !event.ended) finish(year, event);
  } else if (year.tick % 30 === 0) {
    const war = publicWar(year);
    const line = state.mode === 'trained' ? chooseTrained(war) : chooseEvent(war);
    if (line) scheduleEvent(year, line);
  }
}

export function repairFlood(year: Year) {
  const event = year.events?.history.at(-1);
  if (event?.kind !== 'flood' || event.ended) return true;
  if (year.tick < event.start) return false;
  finish(year, event);
  return true;
}

export function eventFavor(year: Year, seat: Seat, side: Side, amount: number, food = false) {
  const event = activeEvent(year);
  if (!event || event.place !== seat.id || event.kind !== (food ? 'famine' : 'fair')) return amount;
  if (!event.helped.includes(side) && (side === 'player' ? seat.favor : -seat.favor) + amount < 16)
    event.helped.push(side);
  if (!food) return amount * 1.5;
  news(year, `${title(side)} sent food first to ${seat.name}.`);
  finish(year, event);
  return amount + 2;
}

export function campInSight(year: Year, eyes: Eye[]) {
  const camp = year.events?.neutral;
  return camp && seen(eyes, camp) ? camp : undefined;
}

export function neutralTurn(year: Year, hits: Map<Squad, number>) {
  const state = year.events!;
  const camp = state.neutral!;
  const event = activeEvent(year)!;
  const nearest = sides
    .map((side) => {
      const army = year.units.filter((unit) => unit.side === side);
      const unit = army.sort((left, right) => distance(left, camp) - distance(right, camp))[0];
      return { side, unit, size: army.length, gap: unit ? distance(unit, camp) : Infinity };
    })
    .sort((left, right) => left.gap - right.gap);
  if (event.kind === 'deserters') {
    const eligible = nearest.filter(({ gap, size }) => gap <= 4.5 && size < 12);
    if (eligible.length && eligible[0].gap !== eligible[1]?.gap) {
      const { side, unit } = eligible[0];
      const { damage, ...squad } = camp;
      year.units.push({ ...squad, side, army: unit.army, id: side + year.realms[side].next++ });
      event.helped.push(side);
      news(year, `The deserters joined ${side === 'player' ? 'you' : 'Veyra'}.`);
      return finish(year, event);
    }
  }
  const stats = troops[camp.kind];
  if (year.tick - camp.fired < 2 || nearest[0].gap > stats.range + (high(camp) ? 3 : 0)) return;
  const targets = nearest.filter(({ gap }) => gap === nearest[0].gap);
  for (const { unit } of targets) {
    const damage = (7 * (counters(camp.kind, unit.kind) ? 1.7 : 1)) / targets.length;
    hits.set(unit, (hits.get(unit) ?? 0) + damage);
  }
  camp.fired = state.lastAction = year.tick;
}

export function settleCamp(year: Year, favor: Favor) {
  const camp = year.events!.neutral!;
  const { player, enemy } = camp.damage;
  if (!player && !enemy) return;
  camp.hit = year.tick;
  camp.hp -= player + enemy;
  camp.damage = { player: 0, enemy: 0 };
  if (camp.hp > 0) return;
  const event = activeEvent(year)!;
  for (const side of sides)
    for (const shot of year.shots[side]) if (!distance(shot.to, camp)) shot.fell = true;
  if (event.kind === 'bandits' && player !== enemy) {
    const seat = year.seats.find((seat) => seat.id === event.place)!;
    const side = player > enemy ? 'player' : 'enemy';
    const before = seat.favor;
    favor(year, seat, side, 2, 'patrol defeated the bandits');
    if (seat.favor !== before) event.helped.push(side);
    news(year, `${title(side)} defeated the bandits at ${seat.name}.`);
  }
  finish(year, event);
}
