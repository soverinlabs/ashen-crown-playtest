import { expect, test, vi } from 'vitest';
import { answerAlarm, memory, playTurn, senses, styles, think } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { distance } from '../src/sim/data';
import { newRelics, relicIds, shards, type Treasure } from '../src/sim/relics';
import type { Pos, Side } from '../src/sim/types';
import { bearerLight } from '../src/view/year-relics';
import { relicPanel } from '../src/ui/year-relics';
import { archive, pastWars, warLength } from '../src/ui/year-chronicle';
import { warReport } from '../src/ui/year-report';
import { roster } from '../src/ui/year-cards';
import {
  eyes,
  hills,
  issue,
  keeps,
  mills,
  newYear,
  point,
  recordYear,
  replayYear,
  SEASON,
  seen,
  sides,
  stepYear,
  woods,
  type Squad,
  type Year,
} from '../src/sim/year';

const war = () => newYear(17, null, 9);
const post = (unit: Squad, pos: Pos) => Object.assign(unit, point(pos), { goal: point(pos) });
function equip(year: Year, id: Treasure, side: Side = 'player', army = 0) {
  const state = year.relics!;
  const item = state.items[id];
  state.sites[item.site].found = true;
  item.holder = { side, army, name: year.realms[side].captains![army].name };
  item.since = year.tick;
  return item;
}
function exact(year: Year) {
  expect(replayYear(JSON.parse(JSON.stringify(recordYear(year))))).toStrictEqual(year);
}

test('five mirrored pairs clear every settlement, crossing, wood, hill and reserved point', () => {
  const year = war();
  const obstacles = [
    ...Object.values(keeps),
    ...Object.values(mills),
    ...year.seats,
    ...year.villages!,
    ...woods,
    ...hills,
    year.world!.hold,
    { x: 0, z: 14 },
    { x: 0, z: -14 },
    { x: -16, z: 36 },
    { x: 16, z: -36 },
  ];
  const { sites } = year.relics!;
  expect(sites).toHaveLength(10);
  expect(new Set(sites.map((site) => site.kind)).size).toBe(5);
  for (const site of sites) {
    expect(Math.abs(site.z)).toBeGreaterThanOrEqual(30);
    expect(Math.abs(site.z)).toBeLessThanOrEqual(46);
    expect(sites).toContainEqual(
      expect.objectContaining({ kind: site.kind, x: -site.x, z: -site.z }),
    );
    for (const pos of obstacles) expect(distance(site, pos)).toBeGreaterThanOrEqual(10);
  }
  for (let seed = 0; seed < 100; seed += 2) {
    const state = newRelics(seed),
      mirror = newRelics(seed + 1);
    expect(state.sites.filter((site) => site.guards.length)).toHaveLength(5);
    expect(new Set(shards.map((id) => state.items[id].site)).size).toBe(3);
    expect(
      new Set(relicIds.filter((id) => !shards.includes(id)).map((id) => state.items[id].site)).size,
    ).toBe(8);
    for (const id of relicIds) {
      const first = state.sites[state.items[id].site],
        second = mirror.sites[mirror.items[id].site];
      expect(distance(first, keeps.player)).toBe(distance(second, keeps.enemy));
      expect(first.guards.length).toBe(second.guards.length);
    }
  }
  for (const version of [6, 7, 8] as const) {
    const old = newYear(17, null, version);
    expect(old).not.toHaveProperty('relics');
    expect(senses(old, 'player')).not.toHaveProperty('relics');
    expect(
      issue(old, 'player', { type: 'field', stance: 'hold', ids: ['player0'], pos: sites[0] }),
    ).toBeTruthy();
  }
});

test.each(['scout', 'warden'] as const)(
  '%s must hold alone; no seed loot or unseen guards in either view',
  (kind) => {
    const year = war();
    const site = year.relics!.sites[2];
    const unit = year.units[0],
      rival = year.units[9];
    unit.kind = kind;
    for (const side of sides) {
      const map = senses(year, side).relics!;
      expect(map.sites.every((site) => !site.known && !site.guards.length)).toBe(true);
      expect(map.items.every((item) => item.origin === undefined)).toBe(true);
    }
    post(unit, site);
    stepYear(year, 5);
    expect(site.seen).toEqual({ player: true, enemy: false });
    expect(
      year.news.some(
        (news) => !news.side && news.text.includes('search the southern drowned chapel'),
      ),
    ).toBe(true);
    post(rival, site);
    stepYear(year);
    expect(site.search).toBeUndefined();
    post(rival, keeps.enemy);
    stepYear(year, kind === 'scout' ? 9 : 19);
    expect(site.found).toBe(false);
    stepYear(year);
    expect(site.found).toBe(true);
    const { map, dawn } = year.relics!.items;
    expect(dawn.holder).toMatchObject({ name: 'Bran' });
    expect(map.holder).toEqual(dawn.holder);
    expect(
      year.news.some(
        (news) => !news.side && /Bran.*Dawn shard.*southern drowned chapel/.test(news.text),
      ),
    ).toBe(true);
    expect(senses(year, 'enemy').foes.map((foe) => foe.id)).toEqual([
      'player0',
      'player1',
      'player2',
    ]);
  },
);

test('tomb guards attack, block searching, die to ordinary shots and stay dead', () => {
  const year = war();
  const site = year.relics!.sites[0];
  const group = year.units.slice(0, 3);
  for (const unit of group) post(unit, site);
  stepYear(year);
  expect(group.reduce((sum, unit) => sum + unit.hp, 0)).toBe(292);
  expect(site.search).toBeUndefined();
  expect(site.guards.some((guard) => guard.hp < 38)).toBe(true);
  for (let second = 0; second < 20 && site.guards.length; second++) stepYear(year);
  expect(site.guards).toHaveLength(0);
  expect(site.search).toBeUndefined();
  stepYear(year, 20);
  expect(year.relics!.items.dusk.holder?.name).toBe('Bran');
});

test('one relic per captain; the next falls and takes ten uncontested seconds to recover', () => {
  const year = war();
  const site = year.relics!.sites[2];
  const item = year.relics!.items.map;
  equip(year, 'horn');
  post(year.units[0], site);
  stepYear(year, 30);
  expect(item.drop).toEqual(point(site));
  expect(item.holder).toBeUndefined();
  expect(senses(year, 'enemy').relics!.items.find((row) => row.id === 'map')?.drop).toEqual(
    item.drop,
  );
  post(year.units[3], site);
  stepYear(year, 9);
  expect(item.holder).toBeUndefined();
  stepYear(year);
  expect(item.holder?.name).toBe('Nessa');
});

test('Horn holds against casualties, prevents rout for 60s and renews at summer', () => {
  for (const active of [false, true]) {
    const year = war();
    const leader = year.realms.player.captains![0];
    const item = equip(year, 'horn');
    const use = () => issue(year, 'player', { type: 'relic', use: 'horn' });
    leader.loyalty = 5;
    const pos = { x: -18, z: 4 };
    for (const unit of year.units.slice(0, 3)) post(unit, pos);
    expect(issue(year, 'enemy', { type: 'relic', use: 'horn' })).toBeTruthy();
    if (active) expect(use()).toBeNull();
    stepYear(year, 59);
    year.units[0].hp = year.units[1].hp = 0;
    stepYear(year);
    expect(leader.routed).toBe(active ? 0 : 1);
    expect(leader.loyalty).toBe(active ? 5 : 4);
    if (!active) expect(item.drop).toEqual(pos);
    else {
      expect(use()).toBeTruthy();
      year.tick = SEASON;
      expect(use()).toBeNull();
    }
  }
});

test('Veil lasts 45 seconds, is public and never masks a beam', () => {
  const year = war();
  const unit = post(year.units[0], { x: 39, z: 1 });
  equip(year, 'veil');
  const visible = () => seen(eyes(year, 'enemy'), unit);
  const hide = () => issue(year, 'player', { type: 'relic', use: 'veil' });
  expect(visible()).toBe(true);
  expect(hide()).toBeNull();
  expect(year.news.at(-1)?.text).toContain('Veil of the Fen');
  expect(visible()).toBe(false);
  stepYear(year, 44);
  expect(visible()).toBe(false);
  stepYear(year);
  expect(visible()).toBe(true);
  expect(hide()).toBeTruthy();
  year.tick = SEASON;
  expect(hide()).toBeNull();
  equip(year, 'night');
  expect(visible()).toBe(true);
});

test('the ledger identifies the bearer and both views draw light on every squad in the army', () => {
  const year = war();
  equip(year, 'night');
  const gradient = { addColorStop: vi.fn() };
  const rays = vi.fn(() => gradient);
  const ink = {
    createLinearGradient: rays,
    createRadialGradient: () => gradient,
    beginPath: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
  for (const side of sides) {
    const view = senses(year, side);
    const panel = relicPanel(view.relics!, year.tick, false);
    expect(panel).toContain('Night shard');
    expect(panel).toContain('Bran');
    rays.mockClear();
    for (const unit of [...view.own, ...view.foes]) bearerLight(ink, view, unit, 12, 60, 0);
    expect(rays).toHaveBeenCalledTimes(3);
    expect(rays).toHaveBeenCalledWith(12, 60, 12, expect.any(Number));
  }
});

test('Ember only boosts Kilns; the Aegis reduces incoming damage', () => {
  const damage = (kiln: boolean, banner: boolean, armor: boolean) => {
    const year = war();
    if (banner) equip(year, 'ember');
    if (armor) equip(year, 'aegis', 'enemy');
    const first = post(year.units[0], { x: -20, z: 3 });
    const target = post(year.units[9], { x: -17, z: 3 });
    first.kind = kiln ? 'kiln' : 'warden';
    target.kind = 'levy';
    stepYear(year);
    return 100 - target.hp;
  };
  expect(damage(true, true, false)).toBeCloseTo(7 * 1.25);
  expect(damage(false, true, false)).toBeCloseTo(7);
  expect(damage(true, true, true)).toBeCloseTo(7 * 1.25 * 0.85);
});

test('Road Map adds 15% on land but not in the river', () => {
  function travel(mapped: boolean, river: boolean) {
    const year = war();
    if (mapped) equip(year, 'map');
    const start = { x: river ? 0 : -30, z: 14 };
    const unit = post(year.units[0], start);
    unit.goal = { x: start.x + 6, z: 14 };
    stepYear(year);
    return distance(start, unit);
  }
  expect(travel(true, false)).toBeCloseTo(1.15 * travel(false, false));
  expect(travel(true, true)).toBeCloseTo(travel(false, true));
});

test('Tithe Seal pays a quarter more only where the holder stands', () => {
  const year = war();
  equip(year, 'seal');
  const site = year.villages![0];
  site.owner = 'player';
  const unit = post(year.units[0], site);
  stepYear(year, 15);
  expect(year.realms.player.timber).toBeCloseTo(36.25);
  post(unit, keeps.player);
  stepYear(year, 15);
  expect(year.realms.player.timber).toBeCloseTo(41.25);
});

test('Oath Ring requires a continuous minute guarding the same town', () => {
  const year = war();
  equip(year, 'ring');
  const seat = year.seats[0];
  seat.guard = 'player';
  const unit = post(year.units[0], seat);
  stepYear(year, 59);
  expect(seat.favor).toBe(0);
  stepYear(year);
  expect(seat.favor).toBe(1);
  post(unit, keeps.player);
  stepYear(year, 60);
  expect(seat.favor).toBe(1);
});

test('Seer’s Glass dates the nearest army, not its neighbors or future movement', () => {
  const year = war();
  equip(year, 'glass');
  post(year.units[12], { x: 14, z: 5 });
  const facts = year.intelligence!.player.facts;
  stepYear(year, 119);
  expect(facts.enemy3).toBeUndefined();
  stepYear(year);
  for (const id of ['enemy3', 'enemy4', 'enemy5'])
    expect(facts[id]).toMatchObject({ tick: 120, type: 'sighting', captain: 'Edda' });
  expect(facts.enemy0).toBeUndefined();
  post(year.units[12], keeps.enemy);
  stepYear(year);
  expect(facts.enemy3).toMatchObject({ tick: 120, pos: { x: 14, z: 5 } });
});

test.each([1, 2])('%i shards give one Word per turn, not one per piece', (count) => {
  const year = war();
  for (const id of shards.slice(0, count)) equip(year, id);
  year.tick = SEASON - 1;
  stepYear(year);
  expect(year.realms.player.word).toBe(3);
});

test('a dead army drops every treasure and breaks the count; recovering starts a fresh minute', () => {
  const year = war();
  const state = year.relics!;
  for (const id of shards) equip(year, id);
  equip(year, 'ember');
  const pos = { x: -19, z: 1 };
  for (const unit of year.units.slice(0, 3)) post(unit, pos);
  year.tick = 2 * SEASON - 2;
  stepYear(year);
  expect(state.crown).toBeUndefined();
  stepYear(year, 60);
  for (const side of sides)
    expect(senses(year, side).relics!.crown).toMatchObject({ start: 960, side: 'player' });
  for (const unit of year.units.slice(0, 3)) unit.hp = 0;
  stepYear(year);
  expect(state.crown).toBeUndefined();
  for (const id of [...shards, 'ember'] as const) expect(state.items[id].drop).toEqual(pos);
  post(
    year.units.find((unit) => unit.side === 'enemy')!,
    pos,
  );
  stepYear(year, 10);
  expect(state.crown).toEqual({ side: 'enemy', start: 1030 });
  stepYear(year, 59);
  expect(year.winner).toBeNull();
  stepYear(year);
  expect(year).toMatchObject({ end: 'crown', winner: 'enemy', tick: 1090 });
});

test('the browser opening wins on the sixtieth second and replays exactly', () => {
  const year = war(),
    book = memory(undefined, false);
  for (const [army, index] of [0, 2, 9].entries()) {
    const ids = year.units
      .filter((unit) => unit.side === 'player' && unit.army === army)
      .map((unit) => unit.id);
    expect(
      issue(year, 'player', { type: 'field', stance: 'hold', ids, pos: year.relics!.sites[index] }),
    ).toBeNull();
  }
  for (let second = 0; second < 1020; second++) {
    if (!(second % 15)) playTurn(year, 'enemy', book);
    stepYear(year);
    answerAlarm(year, 'enemy', book);
    if (year.tick === 32) expect(senses(year, 'player').relics!.sites[0].guards).toHaveLength(2);
    if (year.tick === 104) {
      expect(year.facts!.deeds).toContainEqual({
        tick: 68,
        name: 'Nessa',
        text: 'Found the Road Map',
        points: 2,
      });
      expect(year.facts!.deeds).toContainEqual({
        tick: 68,
        name: 'Nessa',
        text: 'Found the Dawn shard',
        points: 3,
      });
      expect(roster(senses(year, 'player'), 1, [])).toContain('Found the Dawn shard · +3 XP');
      expect(shards.map((id) => year.relics!.items[id].holder?.name)).toEqual([
        'Nessa',
        'Bran',
        'Tove',
      ]);
      expect(year.relics!.crown).toBeUndefined();
      for (const army of [0, 1, 2, 2]) {
        const ids = year.units
          .filter((unit) => unit.side === 'player' && unit.army === army)
          .map((unit) => unit.id);
        expect(issue(year, 'player', { type: 'field', stance: 'back', ids })).toBeNull();
      }
    }
    if (year.tick === 959) expect(year.relics!.crown).toBeUndefined();
    if (year.tick === 990) expect(year.relics!.crown?.start).toBe(960);
  }
  expect(year).toMatchObject({ winner: 'player', end: 'crown', tick: 1020 });
  exact(year);
  expect(warReport(year).marks).toContainEqual({
    tick: 68,
    kind: 'deed',
    text: 'Nessa · Found the Dawn shard · +3 XP',
  });
  let saved = '[]';
  vi.stubGlobal('localStorage', {
    getItem: () => saved,
    setItem: (_key: string, value: string) => {
      saved = value;
    },
  });
  try {
    archive(year.bequest!);
    expect(pastWars()[0].legacy.end).toBe('crown');
    expect(warLength(pastWars()[0])).toBe('17:00');
  } finally {
    vi.unstubAllGlobals();
  }
});

test.each([undefined, ...styles])(
  '%s explores with escorts and chases a rival reforging the crown',
  (style) => {
    const year = war();
    year.tick = 150;
    const side = style ? 'player' : 'enemy';
    const rival = side === 'player' ? 'enemy' : 'player';
    const book = memory(style, false);
    const state = year.relics!;
    post(
      year.units.find((unit) => unit.side === rival)!,
      state.sites[2],
    );
    stepYear(year);
    expect(state.sites[2].search?.side).toBe(rival);
    const expedition = think(senses(year, side), book);
    expect(
      expedition.some((plan) => plan.pos && Math.abs(plan.pos.z) > 30 && plan.ids!.length >= 2),
    ).toBe(true);
    for (const id of shards) equip(year, id, rival);
    year.tick = 2 * SEASON - 1;
    stepYear(year);
    const view = senses(year, side);
    const orders = think(view, book);
    expect(
      orders.some(
        (plan) => plan.do === 'attack' && view.foes.some((unit) => distance(unit, plan.pos!) === 0),
      ),
    ).toBe(true);
  },
);

test('all five styles and Veyra replay their full mixed journals', () => {
  for (const index of styles.keys()) exact(baseTrial(index).year);
}, 15000);
