import { expect, test } from 'vitest';
import { advance, war } from '../scripts/events-war';
import { bestEvent, candidates, chooseEvent, publicWar } from '../src/brain/events/choose';
import {
  eventKinds,
  eventLine,
  parseEvent,
  places,
  type EventKind,
} from '../src/brain/events/lang';
import { chooseTrained, predictedChange } from '../src/brain/events/model';
import { distance } from '../src/sim/data';
import { activeEvent, scheduleEvent } from '../src/sim/events';
import type { Pos, Side } from '../src/sim/types';
import {
  eyes,
  hills,
  issue,
  march,
  newYear,
  point,
  recordYear,
  replayYear,
  sides,
  stepYear,
  THAW,
  type Year,
} from '../src/sim/year';

function scheduled(kind: EventKind, place: string = places[kind][0]) {
  const year = newYear(57, null, 8, { events: true });
  year.tick = 180;
  expect(scheduleEvent(year, `event ${kind} ${place} warn=20 last=30`)).toBe(true);
  return year;
}

function post(year: Year, side: Side, pos: Pos, size = 1) {
  const group = year.units.filter((unit) => unit.side === side).slice(0, size);
  for (const unit of group) Object.assign(unit, point(pos), { goal: point(pos), kind: 'warden' });
  return group;
}

test('the event language accepts only a single well-formed order and a suitable site', () => {
  for (const kind of eventKinds)
    for (const place of places[kind]) {
      const line = `event ${kind} ${place} warn=60 last=90`;
      expect(eventLine(parseEvent(line)!)).toBe(line);
    }
  for (const line of [
    'fog north',
    'famine west',
    'fair everywhere',
    'bandits vale',
    'flood east',
    'deserters redreach',
    'rain north',
  ])
    expect(parseEvent(`event ${line} warn=30 last=45`)).toBeNull();
  for (const tail of [
    '19 last=30',
    '61 last=45',
    '20 last=29',
    '20 last=91',
    '20 last=30\nevent fog everywhere warn=20 last=30',
    '20 last=30 bonus=3',
  ])
    expect(parseEvent(`event fog everywhere warn=${tail}`)).toBeNull();
});

test.each(eventKinds)('%s warns, starts and expires publicly without overlapping', (kind) => {
  const year = scheduled(kind);
  const label = kind[0].toUpperCase() + kind.slice(1);
  stepYear(year, 19);
  expect(activeEvent(year)).toBeUndefined();
  expect(year.events?.neutral).toBeUndefined();
  stepYear(year);
  expect(activeEvent(year)?.kind).toBe(kind);
  expect(scheduleEvent(year, 'event fog everywhere warn=20 last=90')).toBe(false);
  stepYear(year, 30);
  expect(activeEvent(year)).toBeUndefined();
  expect(year.events?.neutral).toBeUndefined();
  expect(year.bridge).toBeNull();
  const notices = year.news.filter((row) => row.text.startsWith(label));
  expect(notices.map(({ tick }) => tick)).toEqual([180, 200, 230]);
  expect(notices.every((row) => !row.side)).toBe(true);
  expect(scheduleEvent(year, 'event fog everywhere warn=20 last=30')).toBe(false);
});

test('the referee guards both ends of the year and spaces starts as well as warnings', () => {
  const year = newYear(1, null, 8, { events: true });
  const line = 'event fair elderfen warn=20 last=30';
  year.tick = 179;
  expect(scheduleEvent(year, line)).toBe(false);
  year.tick++;
  expect(scheduleEvent(year, 'event fog everywhere warn=60 last=30')).toBe(true);
  stepYear(year, 119);
  year.tick = 300;
  expect(scheduleEvent(year, line)).toBe(false);
  year.tick = THAW - 169;
  expect(scheduleEvent(year, line)).toBe(false);
  year.tick--;
  expect(scheduleEvent(year, line)).toBe(true);
});

test('tied home courts split the choices without inheriting the three intervening sites', () => {
  const year = newYear();
  year.tick = 180;
  const view = publicWar(year);
  expect(bestEvent(view, () => 0)).toBeUndefined();
  const picks = { redreach: 0, highmere: 0 };
  for (let total = 0; total <= 80; total++) {
    view.seats.forEach(
      (seat, index) => (seat.favor = Math.min(16, Math.max(0, total - 16 * index))),
    );
    const line = bestEvent(view, ({ kind, place }) =>
      Number(kind === 'bandits' && (place === 'redreach' || place === 'highmere')),
    );
    const event = parseEvent(line!);
    if (event?.place !== 'redreach' && event?.place !== 'highmere') throw Error('Not a top site');
    picks[event.place]++;
  }
  expect(Math.min(picks.redreach, picks.highmere)).toBeGreaterThan(30);
});

test('different deeds on the two banks cannot steer trained camps to one home court', () => {
  const year = newYear();
  year.tick = 180;
  year.seats[0].deed = { player: 'patrol', enemy: 'bread' };
  year.seats[0].favor = 12;
  year.seats[4].deed.enemy = 'winter stores';
  year.seats[4].favor = -16;
  const view = publicWar(year, 0);
  const scores = candidates(view)
    .filter((event) => event.kind === 'bandits')
    .map((event) => predictedChange(view, event));
  expect(scores[0]).toBe(scores[4]);
  expect(scores[1]).toBe(scores[3]);
});

test('a flood cannot replace a bridge order or run past spring', () => {
  const year = newYear(1, null, 8, { events: true });
  const line = 'event flood south warn=20 last=30';
  year.tick = 180;
  year.bridge = { crossing: -14, closes: 190, opens: 250 };
  expect(scheduleEvent(year, line)).toBe(false);
  expect(year.bridge.crossing).toBe(-14);
  year.bridge = null;
  year.tick = 431;
  expect(scheduleEvent(year, line)).toBe(false);
  expect(year.news).toHaveLength(0);
});

test('a simultaneous camp kill cannot turn unit iteration order into a reward', () => {
  const year = stepYear(scheduled('bandits'), 20);
  const camp = year.events!.neutral!;
  camp.hp = 10;
  for (const side of sides)
    post(year, side, { x: camp.x + (side === 'player' ? -4 : 4), z: camp.z });
  const reverse = structuredClone(year);
  reverse.units.reverse();
  for (const copy of [year, reverse]) {
    stepYear(copy);
    expect(copy.events?.neutral).toBeUndefined();
    expect(copy.seats[0].favor).toBe(0);
    expect(copy.events?.history[0].helped).toEqual([]);
    for (const side of sides)
      expect(copy.units.find((unit) => unit.id === side + '0')!.hp).toBeLessThan(100);
  }
});

test('public context changes the rule-based choice; both choosers respect blackout periods', () => {
  const year = newYear();
  year.tick = 450;
  for (const seat of year.seats) seat.deed.enemy = 'town received a gift';
  expect(chooseEvent(publicWar(year, 0))).not.toBe(chooseEvent(publicWar(year, 90)));
  for (const tick of [150, 1290, THAW]) {
    year.tick = tick;
    expect(chooseEvent(publicWar(year))).toBeUndefined();
    expect(chooseTrained(publicWar(year))).toBeUndefined();
  }
});

test.each(sides)('mirrored court bonuses and the first successful delivery: %s', (side) => {
  const sign = side === 'player' ? 1 : -1;
  const other = side === 'player' ? 'enemy' : 'player';
  for (const [deal, gain] of [
    ['bread', 3],
    ['gift', 6],
    ['feast', 12],
  ] as const) {
    const year = stepYear(scheduled('fair'), 20);
    year.realms[side].word = 4;
    expect(issue(year, side, { type: 'court', place: 'redreach', deal })).toBeNull();
    expect(year.seats[0].favor).toBe(gain * sign);
    expect(issue(year, other, { type: 'court', place: 'elderfen', deal: 'gift' })).toBeNull();
    expect(year.seats[1].favor).toBe(-4 * sign);
  }
  const year = stepYear(scheduled('famine'), 20);
  const order = { type: 'court', place: 'redreach', deal: 'send_food' } as const;
  year.realms[other].food = 0;
  expect(issue(year, other, order)).toBeTruthy();
  year.realms[side].food = year.realms[other].food = 80;
  expect(issue(year, side, order)).toBeNull();
  expect(year.seats[0].favor).toBe(5 * sign);
  expect(issue(year, other, { ...order, deal: 'relief' })).toBeNull();
  expect(year.seats[0].favor).toBe(2 * sign);
  expect(year.events?.history[0].helped).toEqual([side]);
});

test.each(sides)('bandits trade blows with %s and only their defeat earns favor', (side) => {
  const year = stepYear(scheduled('bandits'), 19);
  const guards = post(year, side, year.seats[0], 3);
  stepYear(year);
  const camp = year.events!.neutral!;
  expect(camp.side).toBe('neutral');
  expect(distance(camp, year.seats[0])).toBeLessThanOrEqual(6);
  expect(camp.hp).toBeLessThan(100);
  expect(guards[0].hp).toBeLessThan(100);
  expect(year.seats[0].favor).toBe(0);
  stepYear(year, 10);
  expect(year.events?.neutral).toBeUndefined();
  expect(year.seats[0].favor).toBe(side === 'player' ? 2 : -2);
  expect(year.events?.history[0].helped).toEqual([side]);
});

test.each(sides)('deserters join %s only with space, and an exact tie waits', (side) => {
  const year = stepYear(scheduled('deserters', 'west'), 19);
  for (const faction of sides) post(year, faction, hills[0]);
  stepYear(year);
  expect(year.events?.neutral).toBeDefined();
  post(year, side === 'player' ? 'enemy' : 'player', { x: 46, z: 4 });
  const recruit = { type: 'raise', army: 0, kind: 'warden' } as const;
  year.realms[side].gold = year.realms[side].food = 200;
  for (let index = 0; index < 3; index++) expect(issue(year, side, recruit)).toBeNull();
  stepYear(year);
  expect(year.events?.neutral).toBeDefined();
  year.units.pop();
  stepYear(year);
  expect(year.events?.neutral).toBeUndefined();
  expect(year.units.filter((unit) => unit.side === side)).toHaveLength(12);
  expect(year.units.at(-1)).toMatchObject({ ...hills[0], side, army: 0 });
});

test.each(sides)('fog shrinks every eye of %s by four and restores it', (side) => {
  const year = scheduled('fog');
  year.realms[side].tower = 'redreach';
  year.seats[0].willing = side;
  stepYear(year, 19);
  const before = eyes(year, side);
  stepYear(year);
  expect(eyes(year, side)).toEqual(before.map((eye) => ({ ...eye, radius: eye.radius - 4 })));
  stepYear(year, 30);
  expect(eyes(year, side)).toEqual(before);
});

test.each(sides)('flood diverts %s to the open crossing and either side can repair it', (side) => {
  const year = stepYear(scheduled('flood'), 19);
  const sign = side === 'player' ? 1 : -1;
  const [unit] = post(year, side, { x: -3 * sign, z: -14 });
  const goal = { x: 8 * sign, z: -14 };
  const route = () => march(unit, goal, year.tick, year.version, year.bridge);
  expect(route().z).toBe(-14);
  stepYear(year);
  expect(route().z).toBeGreaterThan(-14);
  expect(issue(year, side, { type: 'bridge', crossing: 14, repair: false })).toBeTruthy();
  expect(issue(year, side, { type: 'bridge', crossing: -14, repair: true })).toBeNull();
  expect(route().z).toBe(-14);
  expect(activeEvent(year)).toBeUndefined();
});

test('neither chooser can see hidden armies, orders, hearings, resources, or the random seed', () => {
  const original = newYear(1),
    hidden = newYear(42);
  original.tick = hidden.tick = 330;
  hidden.units = [];
  hidden.realms.enemy.gold = 0;
  hidden.seats[1].hearings.enemy.proof = 'secret';
  hidden.calls.player = [{ id: 1, place: 'elderfen', need: 'escort', expires: 339 }];
  const view = publicWar(original, 40),
    copy = publicWar(hidden, 40);
  expect(view).toStrictEqual(copy);
  for (const choose of [chooseEvent, chooseTrained]) {
    expect(choose(view)).toBe(choose(copy));
    expect(candidates(view).map(eventLine)).toContain(choose(view));
  }
});

test.each(['rule', 'trained'] as const)(
  '%s wars repeat exactly and replay from commands alone',
  (mode) => {
    const first = war(8, mode),
      second = war(8, mode);
    advance(first, THAW);
    advance(second, THAW);
    const { year } = first;
    expect(second.year).toStrictEqual(year);
    const events = year.events!.history;
    expect(events.length).toBeGreaterThan(1);
    events.forEach((event, index) => {
      expect(event.announced % 30).toBe(0);
      expect(event.announced).toBeGreaterThanOrEqual(
        index ? events[index - 1].announced + 120 : 180,
      );
      expect(event.end).toBeLessThanOrEqual(THAW - 120);
      expect(event.ended).toBeLessThanOrEqual(event.end);
    });
    expect(replayYear(JSON.parse(JSON.stringify(recordYear(year))))).toStrictEqual(year);
  },
);

test.each([6, 7, 8] as const)('off leaves the version %i state and record unchanged', (version) => {
  const year = stepYear(newYear(53, null, version, { events: false }), THAW);
  expect(year).not.toHaveProperty('events');
  const record = recordYear(year);
  expect(record.options).toStrictEqual({ spoil: null });
  expect(replayYear(record)).toStrictEqual(year);
});
