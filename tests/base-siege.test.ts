import { expect, test } from 'vitest';
import { memory, playTurn, senses, styles, think } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { siegeRules } from '../src/sim/siege';
import type { Pos } from '../src/sim/types';
import {
  issue,
  keeps,
  newYear,
  point,
  recordYear,
  replayYear,
  sides,
  stepYear,
  type Squad,
  type Year,
} from '../src/sim/year';

function war(tick = 0) {
  const year = newYear(17, null, 9, { schedule: [] });
  stepYear(year, tick);
  return year;
}
function post(unit: Squad, pos: Pos) {
  Object.assign(unit, point(pos), { goal: point(pos), stance: 'hold', moving: false });
}
function stock(year: Year, side: 'player' | 'enemy') {
  const realm = year.realms[side];
  realm.gold = 400;
  realm.food = 400;
  realm.timber = 200;
  realm.stone = 200;
  for (const id of ['siegeYard', 'walls', 'fletcher'] as const)
    if (!realm.keep!.built.includes(id)) realm.keep!.built.push(id);
}
function raise(year: Year, side: 'player' | 'enemy', kind: 'levy' | 'ram', army = 0) {
  stock(year, side);
  expect(issue(year, side, { type: 'raise', army, kind })).toBeNull();
  return year.units.filter((unit) => unit.side === side && unit.kind === kind).at(-1)!;
}
function exact(year: Year) {
  const copy = replayYear(recordYear(year));
  expect(copy.keeps).toEqual(year.keeps);
  expect(copy.siege?.forts.player.gate.hp).toBe(year.siege!.forts.player.gate.hp);
  expect(copy.siege?.forts.enemy.gate.hp).toBe(year.siege!.forts.enemy.gate.hp);
  expect(copy.siege?.stats).toEqual(year.siege!.stats);
  expect(copy.winner).toBe(year.winner);
}
function gap(a: Pos, b: Pos) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

test('each keep has a wall ring, four towers and a river-facing gate', () => {
  const year = war();
  const siege = year.siege!;
  for (const side of sides) {
    const fort = siege.forts[side];
    expect(fort.towers).toHaveLength(4);
    expect(fort.gate.hp).toBe(siegeRules.gateHealth);
    expect(fort.towers.every((tower) => tower.hp === siegeRules.towerHealth)).toBe(true);
    const home = keeps[side];
    const toward = side === 'player' ? 1 : -1;
    expect(Math.sign(fort.gate.x - home.x)).toBe(toward);
  }
  const mirror = point(siege.forts.enemy.gate);
  expect(siege.forts.player.gate.x).toBeCloseTo(-mirror.x);
  expect(siege.forts.player.gate.z).toBeCloseTo(-mirror.z);
});

test('towers fire, can be destroyed and rebuilt when clear', () => {
  const year = war(500);
  const fort = year.siege!.forts.player;
  const tower = fort.towers[0];
  const invader = year.units.find((unit) => unit.side === 'enemy')!;
  post(invader, point(tower));
  const hp = invader.hp;
  stepYear(year, siegeRules.towerInterval + 1);
  expect(invader.hp).toBeLessThan(hp);

  for (const unit of year.units.filter((item) => item.side === 'player'))
    post(unit, { x: keeps.player.x - 20, z: 20 });
  for (const other of fort.towers) if (other !== tower) other.hp = 0;
  const batter = raise(year, 'enemy', 'levy');
  post(batter, { x: tower.x + 1, z: tower.z });
  batter.hp = 5000;
  batter.stance = 'press';
  for (let i = 0; i < 200 && tower.hp > 0; i++) {
    batter.fired = year.tick - 2;
    batter.hp = 5000;
    batter.goal = point(tower);
    post(batter, { x: tower.x + 1, z: tower.z });
    stepYear(year);
  }
  expect(tower.hp).toBe(0);
  expect(year.news.some((item) => item.text.includes('tower falls'))).toBe(true);

  year.units = year.units.filter((unit) => unit.side === 'player' || gap(unit, tower) > 22);
  stock(year, 'player');
  expect(issue(year, 'player', { type: 'siege', action: 'rebuild', tower: tower.id })).toBeNull();
  stepYear(year, siegeRules.rebuildSeconds);
  expect(tower.hp).toBe(siegeRules.towerHealth);
});

test('gate resists all but rams; keep is safe until the gate falls or a ladder climbs', () => {
  const year = war(500);
  const levy = raise(year, 'enemy', 'levy');
  const keep = year.keeps.player;
  const gate = year.siege!.forts.player.gate.hp;
  post(levy, point(year.siege!.forts.player.gate));
  levy.stance = 'press';
  for (let i = 0; i < 10; i++) {
    levy.fired = year.tick - 2;
    stepYear(year);
  }
  expect(year.keeps.player).toBe(keep);
  expect(year.siege!.forts.player.gate.hp).toBeLessThan(gate);
  expect(year.siege!.forts.player.gate.hp).toBeGreaterThan(gate - 8);

  for (const tower of year.siege!.forts.player.towers) tower.hp = 0;
  const engine = raise(year, 'enemy', 'ram');
  const beforeGate = year.siege!.forts.player.gate.hp;
  post(engine, point(year.siege!.forts.player.gate));
  engine.stance = 'press';
  engine.hp = 5000;
  for (let i = 0; i < 12; i++) {
    engine.fired = year.tick - 2;
    engine.hp = 5000;
    post(engine, point(year.siege!.forts.player.gate));
    stepYear(year);
  }
  expect(year.siege!.forts.player.gate.hp).toBeLessThan(beforeGate - 15);

  year.siege!.forts.player.gate.hp = 0;
  for (const unit of year.units.filter((item) => item.side === 'player'))
    post(unit, { x: keeps.player.x - 25, z: 18 });
  const after = year.keeps.player;
  const ram = year.units.find((unit) => unit.side === 'enemy' && unit.kind === 'ram')!;
  post(ram, { x: keeps.player.x + 2, z: 0 });
  ram.stance = 'press';
  ram.hp = 5000;
  for (let i = 0; i < 8; i++) {
    ram.fired = year.tick - 2;
    ram.hp = 5000;
    post(ram, { x: keeps.player.x + 2, z: 0 });
    stepYear(year);
  }
  expect(year.keeps.player).toBeLessThan(after);
});

test('ladders take timber, climb in 10s, and cap at two on a wall', () => {
  const year = war(500);
  stock(year, 'enemy');
  for (const tower of year.siege!.forts.player.towers) tower.hp = 0;
  const timber = year.realms.enemy.timber!;
  const levies = [raise(year, 'enemy', 'levy', 0), raise(year, 'enemy', 'levy', 1), raise(year, 'enemy', 'levy', 2)];
  for (const [index, unit] of levies.entries()) {
    expect(issue(year, 'enemy', { type: 'siege', action: 'ladder', id: unit.id })).toBeNull();
    post(unit, { x: keeps.player.x + 5, z: index * 3 - 3 });
    unit.hp = 5000;
  }
  expect(year.realms.enemy.timber).toBe(timber - siegeRules.ladderTimber * 3);
  for (let i = 0; i < siegeRules.climbSeconds; i++) {
    for (const [index, unit] of levies.entries()) {
      unit.hp = 5000;
      post(unit, { x: keeps.player.x + 5, z: index * 3 - 3 });
    }
    stepYear(year);
  }
  expect(Object.values(year.siege!.ladders).filter((item) => item.climbed)).toHaveLength(2);

  const wall = year.keeps.player;
  const climber = year.units.find((unit) => year.siege!.ladders[unit.id]?.climbed)!;
  climber.stance = 'press';
  for (let i = 0; i < 4; i++) {
    climber.fired = year.tick - 2;
    stepYear(year);
  }
  expect(year.keeps.player).toBeLessThan(wall);
});

test('a sally opens the gate and closes it again', () => {
  const year = war(50);
  const fort = year.siege!.forts.player;
  expect(issue(year, 'player', { type: 'siege', action: 'sally' })).toBeNull();
  expect(fort.gate.openUntil).toBe(year.tick + siegeRules.sallySeconds);
  expect(year.news.some((item) => item.text.includes('sallies'))).toBe(true);
  stepYear(year, siegeRules.sallySeconds);
  expect(fort.gate.openUntil).toBe(0);
  expect(fort.gate.hp).toBe(siegeRules.gateHealth);
  exact(year);
});

test('a siege camp halves village income; terms are offered, kept and broken', () => {
  const year = war(500);
  for (const site of year.villages!) site.owner = 'neutral';
  const village = year.villages!.find((site) => site.kind === 'wood')!;
  village.owner = 'player';
  for (const tower of year.siege!.forts.player.towers) tower.hp = 0;
  const attackers = year.units.filter((item) => item.side === 'enemy').slice(0, 3);
  for (let i = 0; i < siegeRules.campSeconds; i++) {
    for (const unit of attackers) {
      unit.hp = 5000;
      post(unit, { x: keeps.player.x + 8, z: 0 });
    }
    stepYear(year);
  }
  expect(year.siege!.forts.player.camp).toBeTruthy();
  expect(year.news.some((item) => item.text.includes('Siege camp'))).toBe(true);

  year.realms.player.timber = 0;
  while (year.tick % 15 !== 14) {
    for (const unit of attackers) post(unit, { x: keeps.player.x + 8, z: 0 });
    stepYear(year);
  }
  stepYear(year);
  const half = year.realms.player.timber!;
  year.siege!.forts.player.camp = null;
  year.realms.player.timber = 0;
  while (year.tick % 15 !== 14) stepYear(year);
  stepYear(year);
  const full = year.realms.player.timber!;
  expect(full).toBeGreaterThan(half);
  expect(Math.abs(full - half * 2)).toBeLessThan(0.2);

  year.siege!.forts.player.camp = { since: year.tick, clear: 0 };
  year.realms.player.gold = 80;
  year.parley!.player.next = 0;
  expect(
    issue(year, 'player', {
      type: 'siege',
      action: 'offer',
      pay: { kind: 'gold', amount: siegeRules.termsGold },
    }),
  ).toBeNull();
  expect(issue(year, 'enemy', { type: 'siege', action: 'accept' })).toBeNull();
  expect(year.siege!.peace?.until).toBe(year.tick + siegeRules.termsSeconds);
  expect(year.siege!.forts.player.camp).toBeNull();

  const word = year.realms.enemy.word;
  for (const tower of year.siege!.forts.player.towers) tower.hp = 0;
  const engine = raise(year, 'enemy', 'ram');
  post(engine, point(year.siege!.forts.player.gate));
  engine.stance = 'press';
  engine.hp = 5000;
  for (let i = 0; i < 4; i++) {
    engine.fired = year.tick - 2;
    engine.hp = 5000;
    post(engine, point(year.siege!.forts.player.gate));
    stepYear(year);
  }
  expect(year.realms.enemy.word).toBeLessThan(word);
  expect(year.siege!.stats.termsBroken).toBe(1);
});

test('Veyra and bot styles use walls, camps, sallies, ladders and terms', () => {
  for (const style of styles) {
    const year = war(200);
    stock(year, 'player');
    stock(year, 'enemy');
    year.siege!.forts.enemy.camp = { since: year.tick, clear: 0 };
    year.siege!.forts.enemy.gate.hp = 40;
    const book = memory('enemy', style);
    book.aim = 'keep';
    const plans = think(senses(year, 'enemy'), book);
    playTurn(year, 'enemy', book);
    expect(plans.length + year.journal.length).toBeGreaterThan(0);
  }
  const year = war(400);
  stock(year, 'player');
  stock(year, 'enemy');
  raise(year, 'enemy', 'levy');
  raise(year, 'enemy', 'ram');
  for (const unit of year.units.filter((item) => item.side === 'enemy').slice(0, 5))
    post(unit, { x: keeps.player.x + 9, z: 0 });
  stepYear(year, siegeRules.campSeconds + 2);
  playTurn(year, 'player', memory('player', 'warden'));
  playTurn(year, 'enemy', memory('enemy', 'marshal'));
  expect(
    year.siege!.stats.camps +
      year.siege!.stats.sallies +
      year.siege!.stats.ladderOrders +
      year.siege!.stats.termsOffered,
  ).toBeGreaterThan(0);
});

test('every war replays exactly with siege state', () => {
  const { year } = baseTrial(21);
  exact(year);
});
