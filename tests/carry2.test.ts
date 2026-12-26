import { expect, test, vi } from 'vitest';
import { memory, playTurn } from '../src/brain';
import { giveWord, startPlan, stepPlan } from '../src/brain/carry2';
import {
  hills,
  issue,
  keeps,
  mills,
  newYear,
  point,
  recordYear,
  replayYear,
  SEASON,
  stepYear,
  THAW,
  type Year,
  type YearOrder,
} from '../src/sim/year';

function run(year: Year, text: string) {
  const plan = startPlan(year, 'player', text);
  stepPlan(year, 'player', plan, issue);
  return plan;
}

const transitions: [string, (year: Year) => void][] = [
  [
    'time:5',
    (year) => {
      year.tick += 5;
    },
  ],
  [
    'gold:180',
    (year) => {
      year.realms.player.gold = 180;
    },
  ],
  [
    'food:190',
    (year) => {
      year.realms.player.food = 190;
    },
  ],
  [
    'oaths:2',
    (year) => {
      year.seats[0].oath = year.seats[1].oath = 'player';
    },
  ],
  [
    'her_oaths:1',
    (year) => {
      year.seats[2].oath = 'enemy';
    },
  ],
  [
    'we_hold:elderfen',
    (year) => {
      year.seats[1].oath = 'player';
    },
  ],
  [
    'she_holds:redreach',
    (year) => {
      year.seats[0].oath = 'enemy';
    },
  ],
  [
    'season:summer',
    (year) => {
      year.tick = SEASON;
    },
  ],
  [
    'season:winter',
    (year) => {
      year.tick = SEASON * 2;
    },
  ],
  [
    'home_attacked',
    (year) => {
      Object.assign(year.units[9], { x: -39, z: 0 });
    },
  ],
  [
    'enemies_at:home',
    (year) => {
      Object.assign(year.units[9], { x: -43, z: 0 });
    },
  ],
  [
    'no_enemies_at:home',
    (year) => {
      Object.assign(year.units[9], keeps.enemy);
    },
  ],
];

test.each(transitions)('%s starts and ends independent steps', (fact, change) => {
  const year = newYear();
  year.tick = 20;
  if (fact.startsWith('no_enemies')) Object.assign(year.units[9], keeps.player);
  const plan = run(
    year,
    `bran hold our_hill start=now until=${fact}\nnessa press redreach start=${fact} until=never`,
  );
  expect(plan.steps.map((step) => step.status)).toEqual(['running', 'waiting']);
  change(year);
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps.map((step) => step.status)).toEqual(['done', 'running']);
  expect(year.journal).toHaveLength(2);
});

test('word is a pulse, next chains in order, and time until starts at activation', () => {
  const year = newYear();
  const plan = run(
    year,
    `nessa hold north_crossing start=my_word until=my_word
bran hold south_crossing start=now until=my_word
tove press glasscourt start=next until=time:2
we recruit moths start=next until=done`,
  );
  stepYear(year, 8);
  giveWord(plan);
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps.map((step) => step.status)).toEqual(['running', 'done', 'running', 'waiting']);
  expect(plan.reports).toContain('Nessa: Holding the north crossing.');
  stepYear(year);
  stepPlan(year, 'player', plan, issue);
  expect(year.journal).toHaveLength(3);
  stepYear(year);
  giveWord(plan);
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps.every((step) => step.status === 'done')).toBe(true);
  expect(year.journal.at(-1)?.command).toEqual({ type: 'raise', army: 0, kind: 'moth' });
});

test('hidden foes do not trigger or block conditions', () => {
  const year = newYear();
  const plan = run(
    year,
    `we buy_grain start=enemies_at:her_keep until=done
bran hold home start=no_enemies_at:her_keep until=done`,
  );
  expect(plan.steps.map((step) => step.status)).toEqual(['waiting', 'running']);
  expect(year.journal).toHaveLength(1);
  Object.assign(year.units[0], keeps.enemy);
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps[0].status).toBe('done');
});

test('a stationary enemy concealed in woods is ignored even within normal sight range', () => {
  const year = newYear();
  Object.assign(year.units[0], { x: 0, z: -14 });
  Object.assign(year.units[9], { x: -5, z: -19, moving: false });
  const plan = run(year, 'we buy_grain start=enemies_at:north_crossing until=done');
  expect(year.journal).toEqual([]);
  year.units[9].moving = true;
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps[0].status).toBe('done');
});

test('an accepted deal can meet its own stop condition and release next immediately', () => {
  const year = newYear();
  const plan = run(
    year,
    'we buy_grain start=now until=food:145\ntove recruit moths start=next until=done',
  );
  expect(plan.steps.map((step) => step.status)).toEqual(['done', 'done']);
  expect(year.journal).toHaveLength(2);
});

test('field done requires arriving with no visible foe within six; nearest is fixed at start', () => {
  const year = newYear();
  const plan = run(year, 'bran_kilns hold nearest start=my_word until=done');
  const squad = year.units[0];
  Object.assign(squad, { x: 10, z: -16 });
  year.seats[3].oath = 'player';
  giveWord(plan);
  stepPlan(year, 'player', plan, issue);
  const goal = point(year.seats[2]);
  expect(year.journal[0].command).toEqual({
    type: 'field',
    ids: [squad.id],
    stance: 'hold',
    pos: goal,
  });
  year.seats[2].oath = 'player';
  Object.assign(squad, goal);
  Object.assign(year.units[9], goal);
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps[0].status).toBe('running');
  Object.assign(year.units[9], keeps.enemy);
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps[0].status).toBe('done');
  expect(year.journal).toHaveLength(1);
});

test('missing squad fails only at activation, ask never moves, and all kinds span captains', () => {
  const year = newYear();
  expect(run(year, 'ask Where should Bran go?').ask).toBe('Where should Bran go?');
  const plan = run(
    year,
    'bran_wardens press nearest start=my_word until=done\nlancers hold home start=next until=never',
  );
  expect(year.journal).toEqual([]);
  giveWord(plan);
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps[0].status).toBe('failed');
  expect(year.journal[0].command).toMatchObject({ ids: ['player2', 'player6'] });
});

test('Veyra uses the same executor with mirrored places, armies and visibility', () => {
  const year = newYear();
  const plan = startPlan(
    year,
    'enemy',
    `everyone hold our_hill start=now until=never
nessa hold her_hill start=now until=never
tove hold our_mill start=now until=never
bran press her_keep start=no_enemies_at:her_keep until=never
we recruit lancers start=now until=done`,
  );
  stepPlan(year, 'enemy', plan, issue);
  expect(year.journal.every((row) => row.side === 'enemy')).toBe(true);
  const orders = year.journal.map((row) => row.command);
  expect(orders[0]).toMatchObject({
    pos: hills[1],
    ids: year.units.slice(9, 18).map((unit) => unit.id),
  });
  expect(orders[1]).toMatchObject({ pos: hills[0] });
  expect(orders[2]).toMatchObject({ pos: mills.enemy });
  expect(orders[3]).toMatchObject({ pos: keeps.player });
  expect(orders[4]).toEqual({ type: 'raise', army: 0, kind: 'commander' });
  expect(replayYear(recordYear(year))).toStrictEqual(year);
});

const deals: [string, YearOrder][] = [
  ['give bread elderfen', { type: 'court', place: 'elderfen', deal: 'bread' }],
  ['give gold glasscourt', { type: 'court', place: 'glasscourt', deal: 'gift' }],
  ['give feast redreach', { type: 'court', place: 'redreach', deal: 'feast' }],
  ['promise_grain saltmere', { type: 'court', place: 'saltmere', deal: 'pledge' }],
  ['lie highmere', { type: 'court', place: 'highmere', deal: 'lie' }],
  ['send_food redreach', { type: 'court', place: 'redreach', deal: 'relief' }],
  ['answer saltmere', { type: 'court', place: 'saltmere', deal: 'answer', call: 2 }],
  ['take_aid highmere', { type: 'court', place: 'highmere', deal: 'aid' }],
  ['build_tower redreach', { type: 'court', place: 'redreach', deal: 'tower' }],
  ['buy_grain', { type: 'court', place: 'redreach', deal: 'grain' }],
  ['store_food', { type: 'court', place: 'highmere', deal: 'store' }],
  ['repair_mill', { type: 'court', place: 'elderfen', deal: 'mill' }],
  ['close north_crossing', { type: 'bridge', crossing: -14, repair: false }],
  ['repair south_crossing', { type: 'bridge', crossing: 14, repair: true }],
];

test.each(deals)('%s goes through the real referee exactly once', (words, expected) => {
  const year = newYear();
  Object.assign(year.realms.player, { word: 4, aid: 'highmere', mill: 50 });
  Object.assign(year.units[0], point(year.seats[0]));
  Object.assign(year.units[1], { x: 0, z: -14 });
  Object.assign(year.units[2], { x: 0, z: 14 });
  if (words.startsWith('repair ')) year.bridge = { crossing: 14, closes: 10, opens: 70 };
  year.calls.player = [2, 3].map((id) => ({ id, need: 'gold', place: 'saltmere', expires: 30 }));
  const plan = run(year, `we ${words} start=now until=done`);
  stepYear(year);
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps[0].status).toBe('done');
  expect(year.journal.map((row) => row.command)).toEqual([expected]);
});

test('we recruit rebalances each repeat, and a named captain gets her own squads', () => {
  const year = newYear();
  year.realms.player.gold = 200;
  const plan = run(
    year,
    'nessa recruit wardens start=now until=done\nwe recruit kilns start=next until=time:2',
  );
  for (let tick = 1; tick <= 2; tick++) {
    stepYear(year);
    stepPlan(year, 'player', plan, issue);
  }
  expect(year.journal.map((row) => row.command)).toEqual([
    { type: 'raise', army: 1, kind: 'warden' },
    { type: 'raise', army: 0, kind: 'kiln' },
    { type: 'raise', army: 2, kind: 'kiln' },
  ]);
  expect(plan.steps[1].status).toBe('done');
});

test('refusal reports once, retries every second, then skips and releases next after 30 seconds', () => {
  const year = newYear();
  const plan = startPlan(
    year,
    'player',
    'we close north_crossing start=now until=done\nwe buy_grain start=next until=done',
  );
  const send = vi.fn(issue);
  for (let tick = 0; tick < 30; tick++) {
    stepPlan(year, 'player', plan, send);
    stepYear(year);
  }
  expect(send).toHaveBeenCalledTimes(30);
  expect(plan.reports.filter((line) => line.includes('Bring a squad'))).toHaveLength(1);
  expect(year.journal).toEqual([]);
  stepPlan(year, 'player', plan, send);
  expect(plan.steps.map((step) => step.status)).toEqual(['skipped', 'done']);
  expect(plan.reports.join(' ')).toContain('Giving up after 30 seconds. Bring a squad');
  expect(year.journal[0].tick).toBe(30);
});

test('reserves wait without timing out and account for earlier spending this second', () => {
  const year = newYear();
  const plan = run(
    year,
    `always keep_gold 80
always keep_food 100
we give gold elderfen start=now until=done
we recruit moths start=now until=done
we store_food start=now until=done`,
  );
  expect(year.journal).toEqual([]);
  year.tick = 40;
  year.realms.player.gold = 110;
  year.realms.player.food = 120;
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps.map((step) => step.status)).toEqual(['done', 'saving', 'saving']);
  expect(year.realms.player.gold).toBe(80);
  year.realms.player.gold = 120;
  stepPlan(year, 'player', plan, issue);
  expect(year.realms.player.food).toBe(100);
});

test('never_near rejects a destination up front and rechecks nearest at activation', () => {
  const year = newYear();
  const plan = startPlan(
    year,
    'player',
    `bran hold elderfen start=my_word until=never
nessa press nearest start=my_word until=never
always never_near elderfen`,
  );
  expect(plan.steps.map((step) => step.status)).toEqual(['failed', 'waiting']);
  expect(plan.reports[0]).toContain('forbid going near Elderfen');
  year.seats[0].oath = 'player';
  giveWord(plan);
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps[1].status).toBe('failed');
  expect(year.journal).toEqual([]);
});

test('food reserves cover pledged grain and an escort costs gold only without a guard', () => {
  const year = newYear();
  year.calls.player.push({ id: 1, place: 'redreach', need: 'escort', expires: 29 });
  const plan = run(
    year,
    `always keep_gold 90
always keep_food 50
we promise_grain elderfen start=now until=done
we store_food start=now until=done
we answer redreach start=now until=done`,
  );
  expect(plan.steps.map((step) => step.status)).toEqual(['done', 'saving', 'saving']);
  Object.assign(year.units[1], point(year.seats[0]));
  stepYear(year);
  stepPlan(year, 'player', plan, issue);
  expect(plan.steps[2].status).toBe('done');
  expect(year.realms.player.gold).toBe(100);
});

test('keep_safe checks kind, proximity and health; retreat_hurt confirms Tove’s retreat', () => {
  const year = newYear();
  year.units[2].hp = 49;
  year.units[1].hp = 49;
  year.units[6].hp = 33;
  const plan = run(year, 'always keep_safe bran_lancers\nalways retreat_hurt');
  expect(year.units[6].stance).toBe('back');
  expect(year.units[2].stance).toBe('hold');
  Object.assign(year.units[9], point(year.units[2]));
  stepPlan(year, 'player', plan, issue);
  expect(year.units[2].stance).toBe('back');
  expect(year.units[1].stance).toBe('hold');
  expect(year.journal).toHaveLength(3);
});

test('dont_chase keeps a hold anchored and does not countermand a retreat', () => {
  const year = newYear();
  const plan = run(year, 'bran_kilns hold home start=now until=never\nalways dont_chase');
  Object.assign(year.units[0], { x: -40, z: 0, goal: point(year.seats[2]) });
  stepPlan(year, 'player', plan, issue);
  expect(year.units[0].goal).toEqual(keeps.player);
  run(year, 'bran_kilns fall_back home start=now until=done');
  stepPlan(year, 'player', plan, issue);
  expect(year.units[0].stance).toBe('back');
});

test('a whole seeded war replays exactly from just accepted orders after a plan round trip', () => {
  const year = newYear(23);
  const book = memory();
  let plan = startPlan(
    year,
    'player',
    `nessa hold north_crossing start=my_word until=done
nessa press redreach start=next until=done
we give gold redreach start=now until=we_hold:redreach
end`,
    {},
  );
  while (!year.winner) {
    if (year.tick === 2) giveWord(plan);
    if (year.tick === 35) plan = JSON.parse(JSON.stringify(plan));
    stepPlan(year, 'player', plan, issue);
    if (year.tick % 15 === 0) playTurn(year, 'enemy', book);
    stepYear(year);
  }
  expect(year.tick).toBe(THAW);
  expect(plan.steps.every((step) => step.status === 'done')).toBe(true);
  expect(year.seats[0].oath).toBe('player');
  const own = year.journal.filter((row) => row.side === 'player');
  const field = own.filter((row) => row.command.type === 'field');
  expect(field[0]).toMatchObject({ tick: 2, command: { stance: 'hold', pos: { x: 0, z: -14 } } });
  expect(field[1]).toMatchObject({ command: { stance: 'press', pos: point(year.seats[0]) } });
  expect(own.filter((row) => row.command.type === 'court').length).toBeGreaterThan(2);
  expect(replayYear(recordYear(year))).toStrictEqual(year);
});
