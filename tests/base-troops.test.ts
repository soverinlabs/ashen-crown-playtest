import { expect, test } from 'vitest';
import { memory, resolveTurn, senses, styles, think } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { earn, rank, lord, veteran } from '../src/sim/captains';
import { resources, startingPrices } from '../src/sim/keep';
import { baseKinds, troops, type Troop } from '../src/sim/troops';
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
import { commands, roster, villageCard } from '../src/ui/year-cards';
import { keepPanel } from '../src/ui/year-keep';

function camp() {
  const year = newYear(17, null, 9);
  const realm = year.realms.player;
  Object.assign(realm, { gold: 300, food: 200, timber: 200, stone: 200 });
  return { year, realm, leader: realm.captains![0], keep: realm.keep!, village: year.villages![0] };
}
const raise = (kind: Troop, place?: string) =>
  ({ type: 'raise', kind, army: 0, ...(place && { place }) }) as const;

test.each([
  ['levy', null, 0, 0, 0, 20, 10, 0, 0],
  ['archer', 'fletcher', 40, 0, 25, 40, 20, 12, 0],
  ['ram', 'siegeYard', 60, 30, 40, 60, 20, 20, 10],
] as const)(
  '%s needs the finished workshop and the whole price',
  (kind, work, wood, rock, seconds, gold, food, timber, stone) => {
    const { year, realm } = camp();
    if (work) {
      expect(issue(year, 'player', raise(kind))).toMatch(/Build the/);
      expect(issue(year, 'player', { type: 'build', place: 'keep', work })).toBeNull();
      expect(realm).toMatchObject({ timber: 200 - wood, stone: 200 - rock, gold: 300 });
      stepYear(year, seconds - 1);
      expect(issue(year, 'player', raise(kind))).toContain('1s left');
      const panel = keepPanel(senses(year, 'player'), false);
      expect(panel.match(/Building · 1s/g)).toHaveLength(1);
      expect(panel).not.toContain('under way');
      stepYear(year);
    }
    const cost = { gold, food, timber, stone };
    for (const key of resources) {
      if (!cost[key]) continue;
      const funds = realm[key]!;
      realm[key] = cost[key] - 1;
      const before = structuredClone(year);
      expect(issue(year, 'player', raise(kind))).toContain(key);
      expect(year).toStrictEqual(before);
      realm[key] = funds;
    }
    const before = structuredClone(realm);
    expect(issue(year, 'player', raise(kind))).toBeNull();
    for (const key of resources) expect(realm[key]).toBe(before[key]! - cost[key]);
    expect(year.units.at(-1)).toMatchObject({ kind, army: 0, side: 'player', hp: 100 });
  },
);

test('only Levies may muster at an intact level 2 village of their own', () => {
  const { year, village, realm } = camp();
  const order = raise('levy', village.id);
  for (const owner of ['neutral', 'enemy', 'player'] as const) {
    village.owner = owner;
    village.level = owner === 'player' ? 1 : 2;
    expect(issue(year, 'player', order)).toBeTruthy();
  }
  village.level = 2;
  village.burnedUntil = 10;
  expect(issue(year, 'player', order)).toBeTruthy();
  village.burnedUntil = 0;
  expect(issue(year, 'player', raise('levy', 'missing'))).toBeTruthy();
  expect(issue(year, 'player', raise('warden', village.id))).toBeTruthy();
  expect(year.journal).toHaveLength(0);
  expect(villageCard(senses(year, 'player'), village, [], 0)).toContain('Raise Levies here');
  expect(issue(year, 'player', order)).toBeNull();
  expect(realm).toMatchObject({ gold: 280, food: 190 });
  expect(year.units.at(-1)).toMatchObject({
    ...point(village),
    goal: point(village),
    kind: 'levy',
  });
});

test('two living rams per side, twelve squads total; a loss frees a slot', () => {
  const { year, keep } = camp();
  keep.built.push('siegeYard');
  for (let index = 0; index < 2; index++) expect(issue(year, 'player', raise('ram'))).toBeNull();
  expect(issue(year, 'player', raise('ram'))).toMatch(/2 Rams/);
  year.units.at(-1)!.hp = 0;
  year.units.at(-1)!.hit = 0;
  stepYear(year);
  expect(issue(year, 'player', raise('ram'))).toBeNull();
  expect(issue(year, 'player', raise('levy'))).toBeNull();
  expect(issue(year, 'player', raise('levy'))).toMatch(/12 squads/);
});

function duel(kind: Troop, target: Troop, gap: number) {
  const state = camp();
  const { year } = state;
  const [ours, theirs] = [year.units[0], year.units[9]];
  year.units = [ours, theirs];
  year.tick = 480;
  Object.assign(ours, { x: -10, z: 4, kind, goal: { x: -10, z: 4 } });
  Object.assign(theirs, { x: -10 + gap, z: 4, kind: target, goal: { x: -10 + gap, z: 4 } });
  return { ...state, ours, theirs };
}

test.each([
  ['levy', 'moth', 4, 0.6],
  ['levy', 'warden', 4.01, 0],
  ['archer', 'moth', 10, 1.7],
  ['archer', 'levy', 9, 1.7],
  ['archer', 'warden', 10, 1],
  ['archer', 'moth', 10.01, 0],
  ['commander', 'archer', 6, 1.7],
  ['commander', 'moth', 6, 1.7],
  ['ram', 'levy', 1, 0],
] as const)('%s against %s at range %s', (kind, target, gap, multiplier) => {
  const { year, theirs } = duel(kind, target, gap);
  stepYear(year);
  expect(theirs.hp).toBeCloseTo(100 - 7 * multiplier);
});

test.each(baseKinds)('%s hits the gate first, then the exposed keep after the flood', (kind) => {
  const { year, ours, theirs } = duel(kind, 'levy', 1);
  const gate = year.siege!.forts.enemy.gate;
  Object.assign(ours, { x: 47, z: 0, goal: { x: 47, z: 0 }, stance: 'press' });
  if (kind === 'ram') Object.assign(theirs, { x: 46, z: 0 });
  stepYear(year);
  const scratch = kind === 'scout' ? 0 : kind === 'ram' ? 28 : 0.15;
  expect(gate.hp).toBe(110 - scratch);
  expect(year.keeps.enemy).toBe(WALL);
  expect(theirs.hp).toBe(100);
  if (kind === 'scout') {
    expect(year.shots.enemy.some((shot) => shot.side === 'player')).toBe(false);
  } else {
    expect(year.shots.enemy.find((shot) => shot.side === 'player')?.keepDamage).toBe(scratch);
  }

  if (kind !== 'ram') {
    year.realms.player.keep!.built.push('siegeYard');
    expect(issue(year, 'player', raise('ram'))).toBeNull();
    Object.assign(year.units.at(-1)!, point(gate), { goal: point(gate) });
  }
  stepYear(year, kind === 'ram' ? 5 : 6);
  expect(gate.hp).toBeCloseTo(26 - (kind === 'ram' ? 0 : 4 * scratch), 10);
  expect(year.keeps.enemy).toBe(WALL);
  stepYear(year);
  expect(gate.hp).toBe(0);
  expect(year.keeps.enemy).toBe(WALL - 160);
  stepYear(year, kind === 'ram' ? 2 : 1);
  const damage =
    kind === 'scout' ? 0 : kind === 'ram' ? 43.4 : (7 * (kind === 'levy' ? 0.6 : 1)) / 3;
  expect(year.keeps.enemy).toBeCloseTo(WALL - 160 - damage, 10);
  const shot = year.shots.enemy.find((shot) => shot.side === 'player');
  if (kind === 'scout') expect(shot).toBeUndefined();
  else expect(shot?.keepDamage).toBeCloseTo(damage, 10);
});

test('Levies must finish the ten-second climb before hitting the keep behind an intact gate', () => {
  const { year, ours, keep } = duel('levy', 'warden', 1);
  keep.built.push('siegeYard');
  expect(issue(year, 'player', { type: 'siege', action: 'ladder', id: ours.id })).toBeNull();
  const gate = year.siege!.forts.enemy.gate;
  Object.assign(ours, point(gate), { goal: point(gate), stance: 'press' });
  stepYear(year, 10);
  expect(year.siege!.ladders[ours.id]).toMatchObject({ seconds: 10, climbed: true });
  expect(gate.hp).toBeCloseTo(110 - 5 * 0.15, 10);
  expect(year.keeps.enemy).toBe(WALL);
  stepYear(year);
  expect(gate.hp).toBeCloseTo(110 - 5 * 0.15, 10);
  expect(year.keeps.enemy).toBeCloseTo(WALL - 1.4, 10);
});

test('speed ratings, no chasing by rams, and spring protection', () => {
  expect([troops.levy.speed, troops.archer.speed, troops.ram.speed]).toEqual([1.4, 1.25, 0.8]);
  const { year, ours } = duel('ram', 'warden', 2);
  ours.goal = point(keeps.player);
  ours.stance = 'press';
  stepYear(year);
  expect(ours.x).toBeLessThan(-10);
  year.tick = 100;
  Object.assign(ours, { x: 47, z: 0, fired: 0 });
  stepYear(year);
  expect(year.siege!.forts.enemy.gate.hp).toBe(109);
  expect(year.keeps.enemy).toBe(WALL);
});

test.each(sides)(
  '%s earns one credit per claim, raid, guard and occupied oath, none for an absent oath',
  (side) => {
    const { year, village } = camp();
    const holder = year.units.find((unit) => unit.side === side && unit.army === 1)!;
    year.units = [holder];
    const leader = year.realms[side].captains![1];
    Object.assign(holder, point(village), { goal: point(village) });
    stepYear(year, 15);
    expect(leader.xp).toBe(1);
    village.owner = side === 'player' ? 'enemy' : 'player';
    holder.stance = 'press';
    stepYear(year, 10);
    expect(leader.xp).toBe(3);
    const seat = year.seats[1];
    year.tick = 480;
    Object.assign(holder, point(seat), { goal: point(seat), stance: 'hold' });
    year.seats[0].willing = side;
    stepYear(year, 34);
    expect(year.seats[0].oath).toBe(side);
    expect(leader.xp).toBe(3);
    stepYear(year);
    expect(seat.guard).toBe(side);
    expect(seat.oath).toBe(side);
    expect(leader).toMatchObject({
      xp: 8,
      specialty: null,
      earned: { Steward: 1, Raider: 2, Shield: 5 },
    });
    stepYear(year, 10);
    expect(leader.xp).toBe(8);
  },
);

test('a kill goes once to the strongest contributor, even on simultaneous deaths', () => {
  const { year, ours, theirs, leader } = duel('archer', 'levy', 2);
  year.units.push({ ...ours, id: 'ally', kind: 'levy', army: 1 });
  ours.hp = theirs.hp = 1;
  stepYear(year);
  expect(leader.xp).toBe(1);
  expect(year.realms.player.captains![1].xp).toBe(0);
  expect(year.realms.enemy.captains![0].xp).toBe(1);
});

test('Veteran at sixteen, Lord at forty-one; weighted deeds choose once and announce to both sides', () => {
  const { year, leader } = camp();
  expect([veteran, lord]).toEqual([16, 41]);
  for (const deed of ['raid', 'claim', 'raid'] as const) earn(year, 'player', 0, deed);
  for (let index = 5; index < veteran - 1; index++) earn(year, 'player', 0, 'kill');
  expect(rank(leader.xp)).toBe('Captain');
  expect(leader.specialty).toBeNull();
  earn(year, 'player', 0, 'kill');
  expect(leader.specialty).toBe('Raider');
  expect(roster(senses(year, 'player'), 0, [])).toContain('Veteran · 16/41 XP · Raider');
  for (let index = veteran; index < lord - 1; index++) earn(year, 'player', 0, 'kill');
  expect(rank(leader.xp)).toBe('Veteran');
  earn(year, 'player', 0, 'kill');
  expect(rank(leader.xp)).toBe('Lord');
  expect(leader.specialty).toBe('Raider');
  for (const side of sides) {
    const lines = senses(year, side).news;
    expect(lines).toHaveLength(2);
    expect(lines[0].text).toMatch(/Bran.*Veteran.*Raider/);
    expect(lines[1].text).toMatch(/Bran.*Lord/);
  }
});

test('a Raider burns in six uninterrupted seconds; a stationed Steward boosts yields only once', () => {
  const { year, village, realm, leader } = camp();
  for (let index = 0; index < veteran; index += 2) earn(year, 'player', 0, 'raid');
  expect(leader.specialty).toBe('Raider');
  const holder = year.units[0];
  Object.assign(holder, point(village), { goal: point(village), stance: 'press' });
  village.owner = 'enemy';
  stepYear(year, 5);
  expect(village.owner).toBe('enemy');
  stepYear(year);
  expect(village.burnedUntil).toBe(66);
  for (let index = 0; index < veteran; index++) earn(year, 'player', 1, 'claim');
  expect(realm.captains![1].specialty).toBe('Steward');
  village.owner = 'player';
  village.burnedUntil = 0;
  village.level = 2;
  for (const unit of year.units.slice(3, 5))
    Object.assign(unit, point(village), { goal: point(village) });
  const before = realm.timber!;
  stepYear(year, 9);
  expect(realm.timber).toBe(before + 9);
  year.units = [holder];
  stepYear(year, 15);
  expect(realm.timber).toBe(before + 16.5);
});

test.each(['hold', 'press'] as const)(
  'Hunter and Shield depend on stance; Lord applies to the whole army on %s',
  (stance) => {
    const { year, ours, theirs, leader } = duel('warden', 'warden', 3);
    for (let index = 0; index < lord; index++) earn(year, 'player', 0, 'kill');
    for (let index = 0; index < veteran; index += 3) earn(year, 'enemy', 0, 'oath');
    expect(leader.specialty).toBe('Hunter');
    expect(year.realms.enemy.captains![0].specialty).toBe('Shield');
    ours.stance = theirs.stance = stance;
    year.units.push({ ...ours, id: 'ally' });
    stepYear(year);
    expect(theirs.hp).toBeCloseTo(100 - 14 * 1.1 * (stance === 'hold' ? 0.9 : 1.1));
  },
);

test('Veyra’s captains have distinct identities, visible only with their troops', () => {
  const { year } = camp();
  expect(senses(year, 'player').foes).toHaveLength(0);
  for (const unit of year.units.slice(9)) Object.assign(unit, keeps.player);
  const leaders = senses(year, 'player')
    .foes.filter((_, index) => index % 3 === 0)
    .map((unit) => unit.captain!);
  expect(leaders.map(({ name }) => name)).toEqual(['Rusk', 'Edda', 'Valen']);
  expect(leaders.map(({ nature }) => nature)).toEqual(['Headstrong', 'Watchful', 'Defiant']);
});

test('all policies respond to visible moths and an exposed keep, not hidden foes', () => {
  for (const style of [undefined, ...styles]) {
    const { year, keep } = camp();
    const book = memory(style, false);
    keep.built.push('market', 'kilnYard', 'mothLoft', 'granary', 'walls');
    year.tick = 480;
    const hidden = senses(year, 'player');
    expect(think(hidden, book).some((step) => step.kind === 'levy')).toBe(true);
    resolveTurn(year, 'player', [], book);
    expect(keep.work?.id).not.toBe('fletcher');
    keep.work = null;
    Object.assign(year.units[9], keeps.player, { kind: 'moth' });
    resolveTurn(year, 'player', [], book);
    expect(keep.work?.id).toBe('fletcher');
    keep.work = null;
    keep.built.push('fletcher');
    year.units[0].kind = 'levy';
    const moth = year.units[9];
    year.units = year.units.filter((unit) => unit.id !== 'player8' && unit.kind !== 'scout');
    expect(think(senses(year, 'player'), book).some((step) => step.kind === 'archer')).toBe(true);
    Object.assign(moth, keeps.enemy);
    Object.assign(year.units[1], keeps.enemy);
    year.keeps.enemy = 300;
    resolveTurn(year, 'player', [], book);
    expect(keep.work?.id).toBe('siegeYard');
    keep.work = null;
    keep.built.push('siegeYard');
    expect(think(senses(year, 'player'), book).some((step) => step.kind === 'ram')).toBe(true);
  }
});

test('market prices cannot move past half or double even under one-way demand', () => {
  const { year, realm, keep } = camp();
  keep.built.push('market');
  for (const [give, get] of [
    ['food', 'timber'],
    ['stone', 'gold'],
  ] as const) {
    for (let index = 0; index < 30; index++) {
      realm[give] = 100;
      realm[get] = 0;
      year.tick += 5;
      expect(issue(year, 'player', { type: 'trade', give, get })).toBeNull();
    }
    expect(year.prices![give]).toBe(startingPrices[give] / 2);
    expect(year.prices![get]).toBe(startingPrices[get] * 2);
  }
});

test('format 9 replays full wars with new recruits, promotions and ordered builds byte for byte', () => {
  const raised = new Set<Troop>();
  for (const [index, promotions] of [
    [0, 4],
    [1, 4],
    [6, 4],
    [3, 4],
    [4, 3],
    [5, 3],
  ]) {
    const { year } = baseTrial(index);
    for (const { command } of year.journal) if (command.type === 'raise') raised.add(command.kind);
    expect(year.news.some((item) => item.promotion)).toBe(true);
    expect(year.news.filter((item) => item.promotion)).toHaveLength(promotions);
    expect(JSON.stringify(replayYear(JSON.parse(JSON.stringify(recordYear(year)))))).toBe(
      JSON.stringify(year),
    );
  }
  expect([...raised]).toEqual(expect.arrayContaining(['levy', 'archer', 'ram']));
}, 20000);

test.each([6, 7, 8] as const)(
  'format %i rejects new recruits and never writes their fields',
  (version) => {
    const year = newYear(17, null, version);
    const before = JSON.stringify(year);
    for (const kind of ['levy', 'archer', 'ram'] as const)
      expect(issue(year, 'player', raise(kind))).toBeTruthy();
    expect(JSON.stringify(year)).toBe(before);
    expect(commands(senses(year, 'player'), 0, [], true)).not.toMatch(/Levies|Archers|Rams/);
    stepYear(year, 600);
    const json = JSON.stringify(year);
    expect(json).not.toMatch(/"captains"|"specialty"|"keepDamage"|"promotion"|"raidLimit"/);
    expect(JSON.stringify(replayYear(recordYear(year)))).toBe(json);
  },
);
