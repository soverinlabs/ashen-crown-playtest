import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { memory, playTurn, resolveTurn, senses, styles, think } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { capacity, quote, resources, startingPrices, type Building } from '../src/sim/keep';
import {
  issue,
  keeps,
  newYear,
  point,
  recordYear,
  replayYear,
  sides,
  stepYear,
  WALL,
} from '../src/sim/year';
import { keepPanel } from '../src/ui/year-keep';

function camp() {
  const year = newYear(17, null, 9);
  for (const side of sides) Object.assign(year.realms[side], { timber: 150, stone: 150 });
  const realm = year.realms.player;
  return { year, realm, keep: realm.keep! };
}
const build = (work: Building) => ({ type: 'build', place: 'keep', work }) as const;
const sale = { type: 'trade', give: 'gold', get: 'food' } as const;

test.each([
  ['kilnYard', 40, 20, 0, 30],
  ['mothLoft', 50, 0, 0, 30],
  ['granary', 30, 30, 0, 40],
  ['market', 40, 20, 20, 40],
  ['walls', 0, 80, 0, 60],
] as const)(
  '%s: atomic cost, exclusive crew, completion and duplicates',
  (id, timber, stone, gold, seconds) => {
    const { year, realm, keep } = camp();
    const order = build(id);
    for (const [key, price] of Object.entries({ timber, stone, gold })) {
      if (!price) continue;
      const poor = { ...realm, [key]: price - 1 };
      year.realms.player = { ...poor };
      expect(issue(year, 'player', order)).toContain(`${price} ${key}`);
      expect(year.realms.player).toEqual(poor);
    }
    year.realms.player = realm;
    expect(year.journal).toHaveLength(0);
    expect(issue(year, 'player', order)).toBeNull();
    expect(realm).toMatchObject({ timber: 150 - timber, stone: 150 - stone, gold: 100 - gold });
    expect(issue(year, 'enemy', order)).toBeNull();
    stepYear(year, seconds - 1);
    expect(keep.built).toEqual([]);
    expect(issue(year, 'player', build(id === 'walls' ? 'market' : 'walls'))).toContain('1s left');
    expect(keepPanel(senses(year, 'player'), false)).toContain('Building · 1s');
    stepYear(year);
    expect(keep.built).toEqual([id]);
    expect(keep.work).toBeNull();
    expect(issue(year, 'player', order)).toMatch(/already built/);
    expect(year.journal).toHaveLength(2);
    expect(
      year.news.filter((line) => line.side === 'player' && /started|finished/.test(line.text)),
    ).toHaveLength(2);
  },
);

test.each([
  ['kiln', 'kilnYard'],
  ['moth', 'mothLoft'],
] as const)('%s needs its own finished workshop', (kind, id) => {
  const { year } = camp();
  const recruit = { type: 'raise', army: 0, kind } as const;
  expect(year.units.map((unit) => unit.kind)).toEqual(newYear().units.map((unit) => unit.kind));
  expect(issue(year, 'player', recruit)).toMatch(/Build the/);
  expect(issue(year, 'player', build(id))).toBeNull();
  stepYear(year, 29);
  expect(issue(year, 'player', recruit)).toContain('1s left');
  stepYear(year);
  expect(issue(year, 'player', recruit)).toBeNull();
  expect(issue(year, 'enemy', recruit)).toMatch(/Build the/);
  for (const free of ['warden', 'commander'] as const)
    expect(issue(year, 'enemy', { ...recruit, kind: free })).toBeNull();
});

test('granary enlarges the same store for the mill, villages, market and grain orders', () => {
  const { year, realm, keep } = camp();
  expect(capacity(realm, 'food')).toBe(400);
  expect(issue(year, 'player', build('granary'))).toBeNull();
  stepYear(year, 39);
  realm.food = 399;
  stepYear(year);
  expect(realm.food).toBe(402.5);
  expect(capacity(realm, 'food')).toBe(600);
  expect(capacity(year.realms.enemy, 'food')).toBe(400);
  year.villages![1].owner = 'player';
  stepYear(year, 5);
  expect(realm.food).toBe(412);
  expect(issue(year, 'player', { type: 'court', deal: 'grain', place: 'highmere' })).toBeNull();
  keep.built.push('market');
  expect(issue(year, 'player', sale)).toBeNull();
  year.tick = 480;
  stepYear(year, 5);
  expect(realm.food).toBe(488);
  realm.food = 599;
  stepYear(year, 10);
  expect(realm.food).toBe(600);
});

test.each([
  [9, 0.8],
  [9.01, 1],
] as const)('walls grant 120 health and protect at range %s', (range, multiplier) => {
  const { year } = camp();
  year.keeps.player -= 15;
  expect(issue(year, 'player', build('walls'))).toBeNull();
  stepYear(year, 59);
  expect(year.keeps.player).toBe(WALL - 15);
  const [guard, foe] = [year.units[0], year.units[9]];
  year.units = [guard, foe];
  Object.assign(guard, { x: keeps.player.x + range, z: 0, kind: 'warden' });
  Object.assign(foe, { x: guard.x + 3, z: 0, kind: 'warden' });
  stepYear(year);
  expect(year.keeps.player).toBe(WALL - 15 + 120);
  expect(guard.hp).toBeCloseTo(100 - 7 * multiplier);
});

test('lots use the live shared rate, independent cooldowns and 15-second drift', () => {
  const { year, realm, keep } = camp();
  expect(issue(year, 'player', sale)).toMatch(/Market/);
  expect(issue(year, 'player', build('market'))).toBeNull();
  stepYear(year, 39);
  expect(issue(year, 'player', sale)).toMatch(/Market/);
  stepYear(year);
  const before = { ...realm };
  expect(issue(year, 'player', sale)).toBeNull();
  expect(realm.gold).toBe(before.gold - 20);
  expect(realm.food).toBe(before.food + 25);
  expect(year.prices!.gold).toBeCloseTo(0.95);
  expect(year.prices!.food).toBeCloseTo(0.84);
  expect(senses(year, 'enemy').prices).toEqual(year.prices);
  expect(quote(year.prices!, 'gold', 'food')).toBe(22);
  year.realms.enemy.keep!.built.push('market');
  expect(issue(year, 'enemy', sale)).toBeNull();
  expect(keep.tradeAt).toBe(45);
  const gold = year.prices!.gold,
    food = year.prices!.food;
  stepYear(year, 4);
  expect(year.prices!.gold).toBe(gold);
  expect(issue(year, 'player', sale)).toContain('1s');
  stepYear(year);
  expect(year.prices!.gold).toBeCloseTo(gold + (startingPrices.gold - gold) * 0.01, 10);
  expect(year.prices!.food).toBeCloseTo(food + (startingPrices.food - food) * 0.01, 10);
  expect(issue(year, 'player', sale)).toBeNull();
  expect(keepPanel(senses(year, 'player'), true).match(/data-give=/g)).toHaveLength(12);
});

test('a bad lot never changes stores, prices, cooldown or journal', () => {
  for (const get of resources) {
    const { year, realm, keep } = camp();
    keep.built.push('market');
    const give = get === 'gold' ? 'stone' : 'gold';
    realm[get] = capacity(realm, get) - quote(year.prices!, give, get) + 1;
    const before = structuredClone(year);
    expect(issue(year, 'player', { type: 'trade', give, get })).toContain('room');
    expect(issue(year, 'player', { ...sale, get: 'gold' })).toMatch(/different/);
    expect(year).toStrictEqual(before);
    realm[get] = realm[get]! - 1;
    realm[give] = 19;
    expect(issue(year, 'player', { type: 'trade', give, get })).toContain(`20 ${give}`);
    realm[give] = 20;
    expect(issue(year, 'player', { type: 'trade', give, get })).toBeNull();
    expect(realm[get]).toBe(capacity(realm, get));
  }
});

test('winter rounds upkeep down across the army and hunger announcements are private transitions', () => {
  const { year, realm } = camp();
  realm.mill = 0;
  realm.food = 22;
  year.tick = 950;
  stepYear(year, 5);
  expect(realm.food).toBe(13);
  stepYear(year, 10);
  expect(realm.food).toBe(0);
  expect(realm.keep!.hungry).toBe(true);
  expect(issue(year, 'player', { type: 'court', place: 'elderfen', deal: 'grain' })).toBeNull();
  expect(realm.keep!.hungry).toBe(false);
  const changes = year.news.filter((item) => /Hungr|Hunger/.test(item.text));
  expect(changes.map(({ tick, side }) => [tick, side])).toEqual([
    [960, 'player'],
    [965, 'player'],
  ]);
  expect(senses(year, 'enemy').news).not.toContainEqual(changes[0]);
});

test('last food spent on a recruit weakens fire immediately; resupply restores damage', () => {
  const { year, realm } = camp();
  const [ours, foe] = [year.units[0], year.units[9]];
  year.units = [ours, foe];
  for (const unit of year.units)
    Object.assign(unit, { x: -15, z: 0, kind: 'warden', goal: { x: -15, z: 0 } });
  realm.food = 20;
  expect(issue(year, 'player', { type: 'raise', kind: 'commander', army: 2 })).toBeNull();
  expect(realm.keep!.hungry).toBe(true);
  stepYear(year);
  expect(foe.hp).toBe(100 - 7 * 0.75);
  expect(issue(year, 'player', { type: 'court', place: 'elderfen', deal: 'grain' })).toBeNull();
  stepYear(year, 2);
  expect(foe.hp).toBe(100 - 7 * 0.75 - 7);
});

test.each(sides)(
  '%s learns only through a squad and remembers first sight, not hidden completion',
  (side) => {
    const { year } = camp();
    const rival = side === 'player' ? 'enemy' : 'player';
    const hidden = senses(year, side);
    expect(issue(year, rival, build('walls'))).toBeNull();
    expect(senses(year, side)).toStrictEqual(hidden);
    expect(think(senses(year, side), memory(undefined, false))).toEqual(
      think(hidden, memory(undefined, false)),
    );
    const scout = year.units.find((unit) => unit.side === side)!;
    const visit = (home: boolean) => {
      const pos = point(keeps[home ? side : rival]);
      pos.z = 13;
      Object.assign(scout, pos, { goal: pos, kind: 'moth' });
      stepYear(year);
    };
    visit(false);
    expect(senses(year, side).rivalWork?.id).toBe('walls');
    visit(true);
    stepYear(year, 58);
    const view = senses(year, side);
    expect(view.rivalWork).toBeNull();
    expect(view.realm.keep!.seen.walls).toEqual({ first: 1, complete: false });
    visit(false);
    expect(senses(year, side).realm.keep!.seen.walls).toEqual({ first: 1, complete: true });
    expect(year.news.filter((item) => item.text.includes('Scouts saw'))).toHaveLength(1);
  },
);

test('a hidden workshop cannot change either policy; scouting it changes the next build', () => {
  for (const style of [undefined, ...styles]) {
    const { year, keep } = camp();
    keep.built.push('market', 'granary', 'kilnYard');
    year.realms.enemy.keep!.built.push('kilnYard');
    const scout = year.units[0];
    scout.kind = 'moth';
    const unseen = structuredClone(year);
    resolveTurn(unseen, 'player', [], memory(style, false));
    Object.assign(scout, { x: 50, z: 13, goal: { x: 50, z: 13 } });
    stepYear(year);
    Object.assign(scout, keeps.player, { goal: point(keeps.player) });
    stepYear(year);
    expect(senses(year, 'player').rivalKeep).toBeNull();
    resolveTurn(year, 'player', [], memory(style, false));
    expect(keep.work?.id).toBe('mothLoft');
    if (style !== 'raider') expect(unseen.realms.player.keep!.work?.id).toBe('walls');
  }
});

test('market decisions buy food before hunger and sell from a full store', () => {
  for (const style of [undefined, ...styles]) {
    const { year, keep, realm } = camp();
    keep.built.push('granary', 'market', 'kilnYard', 'mothLoft', 'walls');
    realm.food = 10;
    realm.timber = 300;
    resolveTurn(year, 'player', [], memory(style, false));
    expect(year.journal[0].command).toEqual({ type: 'trade', give: 'timber', get: 'food' });
    expect(realm.food).toBeGreaterThan(10);
    expect(realm.timber).toBe(280);
  }
});

test('format 9 wars replay all economy orders interleaved with field and court orders', () => {
  for (const index of [1, 3, 5, 7, 9]) {
    const { year, gap } = baseTrial(index);
    expect(gap).toBeLessThanOrEqual(15);
    expect(year.journal.some(({ command }) => command.type === 'trade')).toBe(true);
    expect(
      year.journal.some(({ command }) => command.type === 'build' && command.place === 'keep'),
    ).toBe(true);
    expect(replayYear(JSON.parse(JSON.stringify(recordYear(year))))).toStrictEqual(year);
  }
}, 20000);

test.each([
  [6, 'd8cc18346e206f9aa44ca1f5c1037279ef5385792976d69ae9e404d33667b0e1'],
  [7, '4ed5d18f2ecbb6a8d6da83aab09dfa0c932743cc9bde5a204831d1fa7091828e'],
  [8, '34d9a2097c7931ea254ed0c394724ff7f48c24163e2901e22662a2260ab7462d'],
] as const)(
  'format %i: pre-round state, recording and senses match byte for byte',
  (version, hash) => {
    const year = newYear(47, null, version);
    const book = memory(undefined, false);
    expect(issue(year, 'player', build('market'))).toBeTruthy();
    expect(issue(year, 'player', sale)).toBeTruthy();
    expect(issue(year, 'player', { type: 'raise', kind: 'kiln', army: 1 })).toBeNull();
    while (!year.winner) {
      playTurn(year, 'enemy', book);
      stepYear(year, 15);
    }
    const record = recordYear(year);
    const json = JSON.stringify([year, record, senses(year, 'player')]);
    expect(createHash('sha256').update(json).digest('hex')).toBe(hash);
    expect(JSON.stringify(replayYear(JSON.parse(JSON.stringify(record))))).toBe(
      JSON.stringify(year),
    );
  },
);
