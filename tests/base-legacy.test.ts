import { createHash } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { memory, playTurn, senses, styles, think } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { earn, fieldXP, lord, veteran } from '../src/sim/captains';
import { burnVillage } from '../src/sim/holdings';
import { buildLegacy, counterOpening, rememberedFavor, type Legacy } from '../src/sim/legacy';
import { note, payCourts } from '../src/sim/politics';
import {
  chronicle,
  issue,
  newYear,
  point,
  recordYear,
  replayYear,
  SEASON,
  sides,
  stepYear,
  THAW,
  type Year,
} from '../src/sim/year';
import { archive, pastWars } from '../src/ui/year-chronicle';

const war = (legacy?: Legacy) => newYear(17, null, 9, { legacy, schedule: [] });
function finish(year: Year) {
  year.keeps.enemy = 0;
  return stepYear(year).bequest!;
}

test('the bequest records the first successful claim, work and muster, not starting troops or failed orders', () => {
  const year = war();
  expect(() => buildLegacy(year)).toThrow();
  const village = year.villages![0];
  const holder = year.units[0];
  Object.assign(holder, point(village), { goal: point(village) });
  expect(issue(year, 'player', { type: 'raise', kind: 'ram', army: 0 })).toBeTruthy();
  expect(issue(year, 'player', { type: 'raise', kind: 'scout', army: 0 })).toBeNull();
  expect(issue(year, 'player', { type: 'raise', kind: 'levy', army: 1 })).toBeNull();
  stepYear(year, 45);
  expect(issue(year, 'player', { type: 'build', place: 'keep', work: 'fletcher' })).toBeNull();
  const legacy = finish(year);
  expect(legacy).toMatchObject({
    winner: 'player',
    end: 'keep',
    lines: chronicle(year),
    opening: { village: 'wood', building: 'fletcher', squad: 'scout' },
  });
  expect(legacy.captains.enemy.map((entry) => entry.fate)).toEqual(['stood', 'stood', 'stood']);
  expect(legacy).toEqual(buildLegacy(year));
  expect(legacy).not.toHaveProperty('legacy');
});

test.each(sides)('all deeds survive the short news window, including tribute, for %s', (side) => {
  const year = war();
  year.tick = SEASON;
  year.seats[0].oath = side;
  payCourts(year, SEASON);
  for (const deed of [
    'defended',
    'avenged',
    'raided',
    'broken share',
    'broken truce',
    'gift',
    'lie',
  ] as const)
    note(year, 'redreach', side, deed);
  const past = finish(year);
  expect(past.courts.redreach[side]).toEqual({
    tribute: 1,
    defended: 1,
    avenged: 1,
    raided: 1,
    'broken share': 1,
    'broken truce': 1,
  });
  const next = war(past);
  expect(next.seats[0].favor).toBe(side === 'player' ? -1 : 1);
  expect(next.news[0]).toMatchObject({ tick: 0, legacy: true });
  expect(next.news[0].text).not.toContain('received tribute');
  expect(next.news[0].text).toContain('broke a truce (−1)');
  expect(next.politics!.history.redreach[side]).toEqual({});
});

test('favor is symmetric, bounded per side and at the court, without a loser adjustment', () => {
  const past = finish(war());
  expect(rememberedFavor({ defended: 1 })).toBe(1);
  expect(rememberedFavor({ avenged: 1 })).toBe(1);
  expect(rememberedFavor({ tribute: 2 })).toBe(0);
  for (const deed of ['broken truce', 'broken share', 'raided'])
    expect(rememberedFavor({ [deed]: 1 })).toBe(-1);
  past.courts.redreach = { player: { defended: 5 }, enemy: { raided: 4 } };
  past.courts.elderfen.enemy = { avenged: 5 };
  past.courts.glasscourt.player = { 'broken truce': 2, 'broken share': 1 };
  past.courts.highmere = { player: { defended: 1 }, enemy: { avenged: 1 } };
  const next = war(past);
  expect(next.seats.map((seat) => seat.favor)).toEqual([2, -2, -2, 0, 0]);
  const reversed = war({ ...past, winner: 'enemy' });
  delete next.legacy;
  delete reversed.legacy;
  expect(reversed).toEqual(next);
  expect(next.realms).toEqual(war().realms);
});

test.each(sides)(
  'rank and trait return for %s, but not old XP, rout, rewards or sway timers',
  (side) => {
    const year = war();
    const leaders = year.realms[side].captains!;
    for (let index = 0; index < lord + 5; index++) earn(year, side, 0, 'kill');
    for (let index = 0; index < veteran; index++) earn(year, side, 1, 'claim');
    year.tick = 200;
    leaders[0].asideUntil = 120;
    leaders[1].routUntil = 209;
    const past = finish(year);
    expect(past.captains[side].map((entry) => entry.fate)).toEqual(['swayed', 'routed', 'stood']);
    const next = war(past);
    const [first, second] = next.realms[side].captains!;
    expect(first).toMatchObject({ xp: lord, specialty: 'Hunter', loyalty: 5, asideUntil: 0 });
    expect(second).toMatchObject({ xp: veteran, specialty: 'Steward', loyalty: 6, routUntil: 0 });
    expect(fieldXP(first)).toBe(0);
    expect(next.news.map((line) => line.text).join(' ')).toContain('Loyalty 5');
    expect(finish(next).captains[side][0].fate).toBe('stood');
  },
);

test('inherited Lord, Hunter and Shield give no damage bonus or reduction', () => {
  const past = finish(war());
  Object.assign(past.captains.player[0], { rank: 'Lord', trait: 'Hunter' });
  Object.assign(past.captains.enemy[0], { rank: 'Veteran', trait: 'Shield' });
  function duel(year: Year) {
    year.units = [year.units[0], year.units[9]];
    for (const unit of year.units) {
      const pos = { x: unit.side === 'player' ? 20 : 23, z: 0 };
      Object.assign(unit, pos, {
        goal: pos,
        kind: 'warden',
        stance: unit.side === 'player' ? 'press' : 'hold',
      });
    }
    return stepYear(year, 2).units.map((unit) => unit.hp);
  }
  expect(duel(war(past))).toEqual([93, 93]);
  expect(duel(war(past))).toEqual(duel(war()));
});

test('only burns in the final minute leave ruins, then a full claim is still required', () => {
  const year = war();
  year.tick = THAW - 60;
  burnVillage(year, year.villages![1]);
  stepYear(year);
  burnVillage(year, year.villages![0]);
  const past = stepYear(year, 59).bequest!;
  expect(past.ruins).toEqual(['hazelwick']);
  const next = war(past);
  const site = next.villages![0];
  expect(next.news.some((line) => line.text.includes('Hazelwick lies in ruins'))).toBe(true);
  Object.assign(next.units[0], point(site), { goal: point(site) });
  stepYear(next, 60);
  expect(site.seconds).toBe(0);
  stepYear(next, 15);
  expect(site.owner).toBe('player');
  expect(finish(war(past)).ruins).toEqual([]);
});

test('the written counter is public, paid for and expires at two minutes', () => {
  const past = finish(war());
  past.opening = { squad: 'moth', village: 'quarry', building: 'mothLoft' };
  expect(counterOpening({ village: 'wood' })).toBe('fletcher');
  expect(counterOpening({ building: 'kilnYard' })).toBe('mothLoft');
  const year = war(past);
  expect(year.news[0].text).toMatch(/Veyra: .*quarry, Moth loft, Moths.*Fletcher/);
  year.realms.enemy.timber = 40;
  playTurn(year, 'enemy', memory(undefined, false));
  expect(year.realms.enemy.keep!.work?.id).toBe('fletcher');
  expect(year.realms.enemy.timber).toBe(0);
  stepYear(year, 120);
  expect(senses(year, 'enemy')).not.toHaveProperty('counter');
});

test('Veyra raises Wardens against an opening of Lancers through the normal muster', () => {
  const past = finish(war());
  past.opening = { squad: 'commander' };
  const year = war(past);
  expect(year.news[0].text).toContain('Wardens');
  playTurn(year, 'enemy', memory(undefined, false));
  expect(year.journal.find(({ command }) => command.type === 'raise')).toMatchObject({
    tick: 0,
    side: 'enemy',
    command: { kind: 'warden' },
  });
});

test.each(sides)('%s asks a friendly court before one it betrayed', (side) => {
  const past = finish(war());
  past.courts.redreach[side] = { 'broken share': 1 };
  past.courts.glasscourt[side] = { defended: 1 };
  const year = war(past);
  year.seats.forEach((seat) => (seat.favor = 0));
  for (const style of side === 'enemy' ? [undefined] : styles) {
    const plans = think(senses(year, side), memory(style, false));
    expect(plans.find((plan) => plan.deal === 'gift')?.place).toBe('glasscourt');
  }
});

test('recorded chains replay byte for byte without storage or references to older inputs', () => {
  let legacy: Legacy | undefined;
  for (const index of [0, 1, 2]) {
    const { year } = baseTrial(index, undefined, undefined, legacy);
    const record = recordYear(year);
    if (legacy) {
      expect(record.options.legacy).toEqual(legacy);
      legacy.lines.length = 0;
      expect(record.options.legacy!.lines.length).toBeGreaterThan(0);
    } else expect(record.options).not.toHaveProperty('legacy');
    expect(JSON.stringify(replayYear(JSON.parse(JSON.stringify(record))))).toBe(
      JSON.stringify(year),
    );
    legacy = year.bequest!;
    expect(legacy.opening).toEqual({
      village: expect.any(String),
      building: expect.any(String),
      squad: expect.any(String),
    });
  }
});

test.each([
  [6, '7038abe964b6251baef4400a81e0de424e72837563f20600d3a10ed2872adec1'],
  [7, 'e81a4ace09b7c1f00d495f4c5cad007bf7c40b67c497fd40d481fb1fc41de7f4'],
  [8, '269db59f4772510fdc26c255a4f7ec86c38121ccb840cc4af5fd4147e4eb106e'],
] as const)(
  'format %i ignores even a supplied legacy and matches its original hash',
  (version, digest) => {
    const year = stepYear(newYear(411, null, version, { legacy: finish(war()) }), THAW);
    expect(createHash('sha256').update(JSON.stringify(year)).digest('hex')).toBe(digest);
    expect(recordYear(year).options).not.toHaveProperty('legacy');
    expect(replayYear(recordYear(year))).toEqual(year);
  },
);

test('the device keeps only ten completed wars, newest first, and tolerates blocked storage', () => {
  let data = 'not JSON';
  vi.stubGlobal('localStorage', {
    getItem: () => data,
    setItem: (_key: string, value: string) => {
      data = value;
    },
  });
  try {
    const past = finish(war());
    for (let index = 0; index < 12; index++) archive({ ...past, lines: [String(index)] });
    expect(pastWars().map(({ legacy }) => legacy.lines[0])).toEqual([
      '11',
      '10',
      '9',
      '8',
      '7',
      '6',
      '5',
      '4',
      '3',
      '2',
    ]);
    vi.stubGlobal('localStorage', undefined);
    expect(() => archive(past)).not.toThrow();
    expect(pastWars()).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});
