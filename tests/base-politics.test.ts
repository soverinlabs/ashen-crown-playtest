import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { answerAlarm, memory, senses, styles, think } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { politics } from '../src/sim/politics';
import {
  eyes,
  issue,
  newYear,
  point,
  recordYear,
  replayYear,
  sides,
  stepYear,
  type Deal,
} from '../src/sim/year';
import { audience, oaths } from '../src/ui/year-cards';
import { keepPanel } from '../src/ui/year-keep';

function court() {
  const year = newYear(17, null, 9);
  const realm = year.realms.player;
  const state = year.politics!;
  const [road, fen, glass, salt, high] = year.seats;
  const [wood, farm, quarry] = year.villages!;
  const offer = (place: string, deal: Deal) =>
    issue(year, 'player', { type: 'court', place, deal });
  return { year, state, realm, road, fen, glass, salt, high, wood, farm, quarry, offer };
}

test.each(sides)('rivalries charge %s only for actual gains, round down and speak once', (side) => {
  const { year, state, road, salt, fen, glass } = court();
  const sign = side === 'player' ? 1 : -1;
  const realm = year.realms[side];
  realm.word = 5;
  realm.gold = 400;
  const send = (place: string, deal: Deal) => {
    expect(issue(year, side, { type: 'court', place, deal })).toBeNull();
    stepYear(year, 15);
  };
  send('redreach', 'bread');
  expect(salt.favor).toBe(0);
  send('redreach', 'feast');
  expect(salt.favor).toBe(-2 * sign);
  send('redreach', 'gift');
  expect(salt.favor).toBe(-3 * sign);
  send('redreach', 'feast');
  expect(road.favor).toBe(16 * sign);
  expect(salt.favor).toBe(-3 * sign);
  send('saltmere', 'gift');
  expect(road.favor).toBe(15 * sign);
  send('glasscourt', 'gift');
  expect(fen.favor).toBe(-sign);
  send('elderfen', 'gift');
  expect(glass.favor).toBe(3 * sign);
  expect(state[side].lost).toBe(6);
  expect(year.news.filter((line) => line.text.includes('Marek: I resent'))).toHaveLength(1);
});

test.each(sides)('Highmere checks the three-oath threshold every 30s for %s', (side) => {
  const { year, high, fen, road, salt } = court();
  year.tick = 600;
  road.willing = fen.willing = side;
  stepYear(year, 30);
  expect(high.favor).toBe(0);
  salt.willing = side;
  stepYear(year, 29);
  expect(high.favor).toBe(0);
  stepYear(year, 31);
  expect(high.favor).toBe(side === 'player' ? -2 : 2);
  expect(year.news.filter((line) => line.text.includes('Taren: Too many'))).toHaveLength(1);
});

test('Redreach extends sight around the seat and both villages, not the rival’s view', () => {
  const { year, road, wood, farm } = court();
  year.units = [];
  road.oath = 'player';
  const view = eyes(year, 'player');
  expect(view).toEqual(
    expect.arrayContaining([
      { ...point(road), radius: 18 },
      { ...point(wood), radius: 6 },
      { ...point(farm), radius: 6 },
    ]),
  );
  expect(eyes(year, 'enemy')).toHaveLength(2);
  road.oath = 'enemy';
  expect(eyes(year, 'player')).toHaveLength(2);
});

test('Elderfen, Saltmere and Highmere pay only the holder, every fifteenth second', () => {
  const { year, realm, fen, salt, high, wood, quarry } = court();
  year.tick = 600;
  year.units = [];
  realm.mill = 0;
  wood.owner = quarry.owner = fen.willing = salt.willing = high.willing = 'player';
  stepYear(year, 14);
  expect(realm).toMatchObject({ timber: 30, stone: 20, food: 110 });
  stepYear(year);
  expect(realm).toMatchObject({ timber: 36.25, stone: 25, food: 115 });
  fen.willing = salt.willing = high.willing = 'enemy';
  stepYear(year, 15);
  expect(realm).toMatchObject({ timber: 41.25, stone: 29, food: 115 });
});

test('Glasscourt adjusts market preview, room check and payment together', () => {
  const { year, realm, glass } = court();
  glass.oath = 'player';
  realm.keep!.built.push('market');
  const trade = { type: 'trade', give: 'gold', get: 'timber' } as const;
  expect(keepPanel(senses(year, 'player'), true)).toContain('Trade 20 gold for 22 timber');
  realm.timber = 279;
  expect(issue(year, 'player', trade)).toContain('22 timber');
  realm.timber = 278;
  expect(issue(year, 'player', trade)).toBeNull();
  expect(realm.timber).toBe(300);
});

test('summer and winter pay the current oaths once each, with public receipts', () => {
  const { year, state, realm, road, fen, salt, high, glass } = court();
  year.tick = 478;
  road.willing = fen.willing = glass.willing = 'player';
  salt.willing = high.willing = 'enemy';
  stepYear(year);
  expect(state.player.tribute.gold).toBe(0);
  stepYear(year);
  expect(state.player.tribute).toEqual({ gold: 110, food: 20, timber: 20, stone: 0 });
  expect(state.enemy.tribute).toEqual({ gold: 60, food: 20, timber: 0, stone: 20 });
  expect(realm).toMatchObject({ gold: 217, food: 141, timber: 50 });
  year.tick = 958;
  road.willing = 'neutral';
  stepYear(year);
  expect(state.player.tribute.gold).toBe(110);
  stepYear(year, 2);
  expect(state.player.tribute).toEqual({ gold: 190, food: 20, timber: 40, stone: 0 });
  expect(state.enemy.tribute).toEqual({ gold: 120, food: 40, timber: 0, stone: 40 });
  expect(year.news.filter((line) => !line.side && line.text.includes(' tribute '))).toHaveLength(9);
});

function invaded(raid: boolean) {
  const camp = court();
  const { year, road, wood } = camp;
  const [defender, attacker] = [year.units[0], year.units[9]];
  road.favor = 1;
  wood.owner = 'player';
  Object.assign(attacker, point(wood), { goal: point(wood), stance: raid ? 'press' : 'hold' });
  year.units = [attacker];
  stepYear(year);
  Object.assign(defender, point(wood), { goal: point(wood) });
  return { ...camp, defender };
}

test.each([false, true])(
  'defend on a threatened holding: retake or drive off (raid %s)',
  (raid) => {
    const { year, state, road, wood, defender } = invaded(raid);
    const info = senses(year, 'player');
    expect(info.appeals).toEqual([
      { need: 'defend', place: road.id, village: wood.name, opened: 1, expires: 61 },
    ]);
    expect(senses(year, 'enemy').appeals).toEqual([]);
    expect(oaths(info)).toContain('⚔');
    const card = audience(info, info.seats[0], []);
    expect(card).toContain('Defend Hazelwick · 60s');
    expect(card).toContain('Saltmere');
    expect(card).toContain('Watch: +6 sight');
    if (!raid) stepYear(year, 24);
    year.units = [defender];
    if (!raid) {
      stepYear(year, 24);
      expect(wood.owner).toBe('enemy');
      expect(road.favor).toBe(1);
    }
    stepYear(year, 2);
    expect(state.requests.defend).toEqual({ opened: 1, done: 1 });
    expect(road.favor).toBe(4);
    expect(state.memory.redreach).toMatchObject([
      { side: 'player', deed: 'defended', village: 'Hazelwick' },
    ]);
  },
);

test('a real counter-raid answers avenge once for favor and Word even without prior favor', () => {
  const { year, state, road, realm, quarry, defender } = invaded(true);
  road.favor = 0;
  stepYear(year, 9);
  expect(state.player.appeals.at(-1)).toMatchObject({ need: 'avenge', expires: 100 });
  quarry.owner = 'enemy';
  Object.assign(defender, point(quarry), { goal: point(quarry), stance: 'press' });
  year.units = [defender];
  stepYear(year, 9);
  expect(road.favor).toBe(0);
  stepYear(year, 2);
  expect(road.favor).toBe(3);
  expect(realm.word).toBe(3);
  expect(state.requests.avenge).toEqual({ opened: 2, done: 1 });
  expect(state.memory.redreach).toMatchObject([
    { side: 'enemy', deed: 'raided' },
    { side: 'player', deed: 'avenged' },
  ]);
});

test('both unanswered appeals expire at their deadlines without penalty', () => {
  const { year, state, realm, road } = invaded(true);
  stepYear(year, 59);
  year.units = [];
  expect(state.player.appeals).toHaveLength(2);
  stepYear(year);
  expect(state.player.appeals.map((call) => call.need)).toEqual(['avenge']);
  stepYear(year, 39);
  expect(state.player.appeals).toEqual([]);
  expect(realm.word).toBe(2);
  expect(road.favor).toBe(1);
  expect(state.memory.redreach).toHaveLength(1);
  expect(
    year.news.filter((line) => /request to (?:defend|avenge).*lapsed/.test(line.text)),
  ).toHaveLength(2);
});

test('court records are bounded and keep gifts, lies and broken promises, not rejected orders', () => {
  const { year, state, realm, offer } = court();
  realm.food = realm.mill = 0;
  expect(offer('redreach', 'gift')).toBeNull();
  expect(offer('redreach', 'gift')).toBeTruthy();
  expect(offer('redreach', 'lie')).toBeNull();
  expect(offer('redreach', 'pledge')).toBeNull();
  stepYear(year, 30);
  expect(state.memory.redreach?.map((item) => item.deed)).toEqual([
    'gift',
    'lie',
    'broken promise',
  ]);
  for (let index = 0; index < politics.memories; index++) {
    expect(offer('redreach', 'bread')).toBeNull();
    stepYear(year, 15);
  }
  expect(state.memory.redreach).toHaveLength(politics.memories);
  expect(state.memory.redreach?.every((item) => item.deed === 'gift')).toBe(true);
});

test('each policy can act on an alarm without learning who is in the fog', () => {
  for (const style of [undefined, ...styles]) {
    const { year, road, farm } = court();
    const [defender, attacker] = [year.units[0], year.units[9]];
    road.favor = 1;
    Object.assign(defender, { x: -42, z: -23, goal: { x: -42, z: -23 } });
    Object.assign(attacker, point(farm), { goal: point(farm) });
    year.units = [defender, attacker];
    stepYear(year);
    const info = senses(year, 'player');
    expect(info.foes).toHaveLength(0);
    expect(info.villages![1].taking).toBe('neutral');
    answerAlarm(year, 'player', memory(style, false));
    expect(year.journal.at(-1)?.command).toMatchObject({
      type: 'field',
      stance: 'hold',
      pos: point(farm),
    });
  }
});

test('policies prefer a useful oath but avoid putting a fragile rival oath at risk', () => {
  const { year, fen, glass, road, salt, high, wood } = court();
  year.tick = 240;
  wood.owner = 'player';
  road.guard = high.guard = 'enemy';
  salt.favor = 2;
  glass.oath = 'player';
  for (const style of [undefined, ...styles]) {
    const gift = () =>
      think(senses(year, 'player'), memory(style, false)).find((plan) => plan.deal === 'gift');
    glass.favor = 12;
    expect(gift()?.place).toBe(fen.id);
    glass.favor = 4;
    expect(gift()?.place).toBe(salt.id);
  }
});

test('an avenge response marches under Hold, then uses Press on reaching the target', () => {
  for (const style of [undefined, ...styles]) {
    const { year, farm, defender } = invaded(true);
    stepYear(year, 9);
    farm.owner = 'enemy';
    year.units = [defender];
    const book = memory(style, false);
    answerAlarm(year, 'player', book);
    expect(year.journal.at(-1)?.command).toMatchObject({
      type: 'field',
      stance: 'hold',
      pos: point(farm),
    });
    for (let second = 0; second < 60; second++) {
      stepYear(year);
      answerAlarm(year, 'player', book);
    }
    expect(year.journal.at(-1)?.command).toMatchObject({ type: 'field', stance: 'press' });
    expect(year.politics!.requests.avenge.done).toBe(1);
  }
});

test.each([7, 29, 62])('politics and all orders replay byte for byte in war %i', (index) => {
  const { year } = baseTrial(index);
  expect(year.politics!.requests.avenge.opened).toBeGreaterThan(0);
  expect(year.politics!.requests.avenge.opened).toBe(index === 7 ? 3 : 1);
  expect(JSON.stringify(replayYear(JSON.parse(JSON.stringify(recordYear(year)))))).toBe(
    JSON.stringify(year),
  );
});

test.each([
  [6, '7038abe964b6251baef4400a81e0de424e72837563f20600d3a10ed2872adec1'],
  [7, 'e81a4ace09b7c1f00d495f4c5cad007bf7c40b67c497fd40d481fb1fc41de7f4'],
  [8, '269db59f4772510fdc26c255a4f7ec86c38121ccb840cc4af5fd4147e4eb106e'],
] as const)('format %i matches the pre-politics JSON hash', (version, hash) => {
  const year = newYear(411, null, version);
  expect(issue(year, 'player', { type: 'court', place: 'redreach', deal: 'feast' })).toContain(
    '4 Word',
  );
  stepYear(year, 1440);
  const json = JSON.stringify(year);
  expect(createHash('sha256').update(json).digest('hex')).toBe(hash);
  expect(JSON.stringify(replayYear(recordYear(year)))).toBe(json);
  expect(senses(year, 'player')).not.toHaveProperty('appeals');
});
