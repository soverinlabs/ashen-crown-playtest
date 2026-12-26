import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { memory, resolveTurn, senses, styles, think } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { other } from '../src/sim/data';
import { catchChance, type SpyTarget } from '../src/sim/spies';
import type { Side } from '../src/sim/types';
import {
  issue,
  keeps,
  mills,
  newYear,
  point,
  recordYear,
  replayYear,
  sides,
  squadEyes,
  stepYear,
  THAW,
  troops,
  WALL,
  type Year,
} from '../src/sim/year';
import { knowledgePanel, spyCard } from '../src/ui/year-intelligence';

const war = (seed = 17) => newYear(seed, null, 9);
const spy = (year: Year, side: Side, target: SpyTarget = 'keep') =>
  issue(year, side, { type: 'spy', target });
const recruit = { type: 'raise', kind: 'scout', army: 0 } as const;

test('a single casualty or a loyal captain prevents a rout even after losing half', () => {
  for (const [strength, loyalty, routed] of [
    [2, 3, 0],
    [4, 9, 0],
    [4, 5, 1],
  ]) {
    const year = war();
    const leader = year.realms.player.captains![0];
    leader.loyalty = loyalty;
    year.units = year.units.slice(0, strength);
    for (const [index, unit] of year.units.entries()) {
      const pos = { x: -20, z: 0 };
      Object.assign(unit, pos, { army: 0, goal: pos, hp: index < strength / 2 ? 0 : 100 });
    }
    stepYear(year);
    expect(leader.routed).toBe(routed);
  }
});

test('each side can send independently; neither sees a mission or private queue in transit', () => {
  const year = war();
  const before = senses(year, 'enemy');
  expect(spy(year, 'player')).toBeNull();
  expect(senses(year, 'enemy')).toEqual(before);
  expect(spy(year, 'enemy', 'glasscourt')).toBeNull();
  for (const side of sides) {
    const info = senses(year, side);
    expect(info.knowledge?.spy?.target).toBe(side === 'player' ? 'keep' : 'glasscourt');
    expect(info.knowledge).not.toHaveProperty('unseen');
    expect(info.knowledge).not.toHaveProperty('state');
    expect(info.realm.gold).toBe(60);
  }
  stepYear(year, 120);
  expect(JSON.stringify(replayYear(recordYear(year)))).toBe(JSON.stringify(year));
});

test.each(sides)(
  '%s recruits fragile, fast, unarmed Scouts without a workshop under the same cap',
  (side) => {
    const year = war();
    const realm = year.realms[side];
    expect(troops.scout).toMatchObject({ speed: 2.2, damage: 0, siege: 0 });
    expect(issue(year, side, recruit)).toBeNull();
    expect(realm).toMatchObject({ gold: 75, food: 105, timber: 30, stone: 20 });
    const unit = year.units.at(-1)!;
    expect(unit.hp).toBeLessThan(50);
    const sight = squadEyes(year, side).at(-1)!.radius;
    unit.kind = 'warden';
    expect(sight).toBe(squadEyes(year, side).at(-1)!.radius * 1.5);
    unit.kind = 'scout';
    for (let index = 0; index < 2; index++) expect(issue(year, side, recruit)).toBeNull();
    expect(issue(year, side, recruit)).toContain('12 squads');
    const target = year.units.find((item) => item.side !== side)!;
    year.units = [unit, target];
    const home = keeps[other(side)];
    for (const squad of year.units) Object.assign(squad, home, { goal: point(home) });
    unit.stance = 'press';
    stepYear(year);
    expect(target.hp).toBe(100);
    expect(year.keeps[other(side)]).toBe(WALL);
    expect(unit.fired).toBeLessThan(0);
    year.units = [unit];
    const mill = mills[other(side)];
    Object.assign(unit, mill, { goal: point(mill) });
    stepYear(year, 5);
    expect(year.realms[other(side)].mill).toBe(100);
  },
);

test.each(sides)(
  '%s pays once, waits 30s, sees a live keep report for exactly 60s, then only a dated copy',
  (side) => {
    const year = war();
    const rival = other(side);
    const known = year.intelligence![side];
    const realm = year.realms[rival];
    expect(spy(year, side, 'mill' as SpyTarget)).toBeTruthy();
    year.realms[side].gold = 39;
    expect(spy(year, side)).toBeTruthy();
    year.realms[side].gold = 100;
    expect(spy(year, side)).toBeNull();
    expect(spy(year, side, 'highmere')).toBeTruthy();
    expect(year.realms[side].gold).toBe(60);
    stepYear(year, 29);
    expect(known.facts.stores).toBeUndefined();
    realm.keep!.built.push('kilnYard');
    realm.stone = 90;
    expect(issue(year, rival, { type: 'build', work: 'walls', place: 'keep' })).toBeNull();
    stepYear(year);
    expect(known.facts.keep).toMatchObject({
      source: 'spied',
      tick: 30,
      built: ['kilnYard'],
      work: { id: 'walls', finish: 89 },
    });
    expect(known.facts.stores).toMatchObject({
      stores: { gold: realm.gold, food: realm.food, stone: 10, timber: realm.timber },
    });
    expect(known.facts.march).toMatchObject({
      armies: realm.captains!.map(({ name }) => ({ name })),
    });
    const leader = year.units.find((unit) => unit.side === rival)!;
    expect(
      issue(year, rival, { type: 'field', ids: [leader.id], stance: 'hold', pos: year.seats[2] }),
    ).toBeNull();
    expect(known.facts.march).toMatchObject({
      armies: expect.arrayContaining([
        expect.objectContaining({ goals: expect.arrayContaining([point(leader.goal)]) }),
      ]),
    });
    expect(spyCard(senses(year, side), 'keep')).toContain('Spy report · 60s');
    expect(spyCard(senses(year, side), 'glasscourt')).not.toContain('Stores:');
    stepYear(year, 59);
    expect(known.facts.keep).toMatchObject({ tick: 89, built: ['kilnYard', 'walls'], work: null });
    expect(spy(year, side)).toBeTruthy();
    const last = structuredClone(known.facts.stores);
    stepYear(year);
    expect(known.spy).toBeNull();
    expect(known.facts.stores).toEqual(last);
    expect(spyCard(senses(year, side), 'keep')).not.toContain('Stores:');
    expect(knowledgePanel(senses(year, side))).toContain('spied · 1:29');
    expect(spy(year, side, 'elderfen')).toBeNull();
  },
);

test('a court report covers only that court, including the promise currently due', () => {
  const year = war();
  expect(spy(year, 'player', 'elderfen')).toBeNull();
  stepYear(year, 10);
  expect(issue(year, 'enemy', { type: 'court', place: 'elderfen', deal: 'pledge' })).toBeNull();
  stepYear(year, 20);
  const facts = year.intelligence!.player.facts;
  expect(facts.elderfen).toMatchObject({
    type: 'court',
    source: 'spied',
    tick: 30,
    pledges: 0,
    due: 40,
  });
  expect(facts.stores).toBeUndefined();
  expect(facts.highmere).toBeUndefined();
  stepYear(year, 10);
  expect(facts.elderfen).toMatchObject({
    favor: 9,
    proof: 'mill supplied our bakers',
    deed: 'promised grain arrived',
    pledges: 1,
    due: null,
  });
  expect(spyCard(senses(year, 'player'), 'elderfen')).toContain('Pledges kept: 1');
  stepYear(year, 60);
  expect(facts.elderfen.tick).toBe(89);
});

test.each(sides)(
  'watch at arrival protects %s; capture costs Word and reveals stores only once',
  (defender) => {
    const year = war(2);
    const side = other(defender);
    expect(spy(year, side)).toBeNull();
    stepYear(year, 29);
    const keep = year.realms[defender].keep!;
    expect(catchChance(year, defender)).toBe(20);
    keep.built.push('walls');
    expect(catchChance(year, defender)).toBe(35);
    keep.built.push('market');
    expect(catchChance(year, defender)).toBe(45);
    year.seats[0].oath = defender;
    expect(catchChance(year, defender)).toBe(60);
    expect(catchChance(year, side)).toBe(20);
    stepYear(year);
    expect(year.realms[side].word).toBe(1);
    expect(year.intelligence![side].spy).toBeNull();
    expect(year.intelligence![side].facts.stores).toBeUndefined();
    const gold = year.realms[side].gold;
    stepYear(year, 10);
    expect(year.realms[side].gold).not.toBe(gold);
    expect(year.intelligence![defender].facts.stores).toMatchObject({
      tick: 30,
      intercepted: true,
      stores: { gold },
    });
    expect(spy(year, side, 'redreach')).toBeNull();
  },
);

test('same roll at arrival fails against a stronger watch, not just a different seed', () => {
  let extra = 0;
  for (let seed = 0; seed < 160; seed++) {
    const year = war(seed);
    spy(year, 'enemy');
    year.tick = 29;
    const watched = structuredClone(year);
    watched.realms.player.keep!.built.push('walls', 'market');
    stepYear(year);
    stepYear(watched);
    if (!year.intelligence!.enemy.spy) expect(watched.intelligence!.enemy.spy).toBeNull();
    else if (!watched.intelligence!.enemy.spy) extra++;
  }
  expect(extra).toBeGreaterThan(25);
  expect(extra).toBeLessThan(55);
});

test('sight records positions, not unseen orders; both sides hear only their own true rumour each interval', () => {
  const year = war();
  expect(issue(year, 'player', recruit)).toBeNull();
  const scout = year.units.at(-1)!;
  Object.assign(scout, keeps.enemy, { goal: point(keeps.enemy) });
  expect(issue(year, 'enemy', recruit)).toBeNull();
  stepYear(year);
  expect(year.intelligence!.player.facts[year.units.at(-1)!.id]).toMatchObject({
    source: 'seen',
    tick: 1,
    type: 'sighting',
    kind: 'scout',
  });
  expect(year.intelligence!.player.facts.stores).toBeUndefined();
  expect(issue(year, 'enemy', { type: 'court', deal: 'pledge', place: 'redreach' })).toBeNull();
  stepYear(year, 118);
  expect(year.news.filter((item) => item.rumour)).toHaveLength(0);
  stepYear(year);
  const reports = () => year.news.filter((item) => item.rumour);
  expect(reports()).toMatchObject([
    { tick: 120, side: 'player', text: expect.stringContaining('Redreach') },
    { tick: 120, side: 'enemy', text: expect.stringContaining('Scouts') },
  ]);
  expect(senses(year, 'enemy').news.some((item) => item.rumour && item.side === 'player')).toBe(
    false,
  );
  expect(issue(year, 'enemy', { type: 'raise', kind: 'levy', army: 1 })).toBeNull();
  stepYear(year, 120);
  expect(reports().slice(2)).toMatchObject([
    { tick: 240, side: 'player', text: expect.stringContaining('Levies') },
    { tick: 240, side: 'enemy', text: expect.stringContaining('No unseen') },
  ]);
});

test('all four kinds of unseen, accepted action have comparable chances across seeds', () => {
  const counts = { offer: 0, build: 0, improve: 0, raise: 0 };
  for (let seed = 0; seed < 400; seed++) {
    const year = war(seed);
    year.tick = 119;
    Object.assign(year.realms.enemy, { timber: 100, stone: 100 });
    year.villages![8].owner = 'enemy';
    expect(issue(year, 'enemy', { type: 'court', place: 'saltmere', deal: 'gift' })).toBeNull();
    expect(issue(year, 'enemy', { type: 'build', place: 'keep', work: 'kilnYard' })).toBeNull();
    expect(issue(year, 'enemy', { type: 'build', place: 'thornwood', work: 'improve' })).toBeNull();
    expect(issue(year, 'enemy', recruit)).toBeNull();
    expect(issue(year, 'enemy', { type: 'raise', kind: 'ram', army: 0 })).toBeTruthy();
    expect(year.intelligence!.unseen.player).toHaveLength(4);
    stepYear(year);
    const fact = year.intelligence!.player.facts['rumour:120'];
    expect(fact).toMatchObject({ tick: 120, source: 'rumoured' });
    counts[fact.type as keyof typeof counts]++;
  }
  for (const count of Object.values(counts)) {
    expect(count).toBeGreaterThan(70);
    expect(count).toBeLessThan(130);
  }
});

test('Veyra and each persona counter a rumoured loft but cannot inspect the hidden queue', () => {
  const year = war();
  year.tick = 119;
  year.realms.player.timber = 100;
  const realm = year.realms.enemy;
  Object.assign(realm, { timber: 150, stone: 120, gold: 150 });
  realm.keep!.built.push('kilnYard', 'market', 'mothLoft', 'granary');
  const before = senses(year, 'enemy');
  expect(issue(year, 'player', { type: 'build', place: 'keep', work: 'mothLoft' })).toBeNull();
  year.realms.player.gold = 411;
  year.seats[1].deed.player = 'hidden deed';
  year.seats[1].hearings.player.pledges = 3;
  expect(senses(year, 'enemy')).toEqual(before);
  stepYear(year);
  expect(year.intelligence!.enemy.facts['rumour:120']).toMatchObject({
    type: 'build',
    building: 'mothLoft',
  });
  for (const style of [undefined, ...styles]) {
    const hidden = structuredClone(year);
    hidden.intelligence!.enemy.facts = {};
    hidden.news = [];
    const informed = structuredClone(year);
    for (const state of [hidden, informed]) {
      const book = memory(style, false);
      resolveTurn(state, 'enemy', [], book);
    }
    expect(hidden.realms.enemy.keep!.work?.id).not.toBe('fletcher');
    expect(informed.realms.enemy.keep!.work?.id).toBe('fletcher');
  }
});

test('a reported destination changes the front, but a secret march does not', () => {
  const year = war();
  year.tick = 150;
  const plans = () => think(senses(year, 'enemy'), memory(undefined, false));
  const before = plans();
  for (const unit of year.units.filter((unit) => unit.side === 'player'))
    unit.goal = point(year.seats[2]);
  expect(plans()).toEqual(before);
  expect(spy(year, 'enemy')).toBeNull();
  stepYear(year, 30);
  const reported = plans();
  delete year.intelligence!.enemy.facts.march;
  expect(plans()).not.toEqual(reported);
});

test.each([3, 8, 19])(
  'format 9 war %i replays intelligence, missions and policy orders byte for byte',
  (index) => {
    const { year } = baseTrial(index);
    for (const side of sides) {
      const orders = year.journal.filter((row) => row.side === side).map((row) => row.command);
      expect(orders.some((order) => order.type === 'raise' && order.kind === 'scout')).toBe(true);
      expect(orders.some((order) => order.type === 'spy')).toBe(true);
    }
    expect(JSON.stringify(replayYear(JSON.parse(JSON.stringify(recordYear(year)))))).toBe(
      JSON.stringify(year),
    );
  },
);

test.each([
  [6, '7038abe964b6251baef4400a81e0de424e72837563f20600d3a10ed2872adec1'],
  [7, 'e81a4ace09b7c1f00d495f4c5cad007bf7c40b67c497fd40d481fb1fc41de7f4'],
  [8, '269db59f4772510fdc26c255a4f7ec86c38121ccb840cc4af5fd4147e4eb106e'],
] as const)('format %i rejects both orders and retains its original JSON', (version, digest) => {
  const year = newYear(411, null, version);
  expect(issue(year, 'player', recruit)).toBeTruthy();
  expect(spy(year, 'enemy')).toBeTruthy();
  stepYear(year, THAW);
  expect(JSON.stringify([year, recordYear(year), senses(year, 'enemy')])).not.toMatch(
    /intelligence|knowledge|rumour/,
  );
  expect(createHash('sha256').update(JSON.stringify(year)).digest('hex')).toBe(digest);
  expect(JSON.stringify(replayYear(recordYear(year)))).toBe(JSON.stringify(year));
});
