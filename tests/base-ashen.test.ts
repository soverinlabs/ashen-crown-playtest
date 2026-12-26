import { expect, test } from 'vitest';
import { memory, playTurn, replyToOffer, senses, styles, think } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { ashRules, sanctuary } from '../src/sim/ashen';
import type { Pos } from '../src/sim/types';
import {
  issue,
  newYear,
  point,
  recordYear,
  replayYear,
  sides,
  squadEyes,
  stepYear,
  THAW,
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
function agree(year: Year) {
  expect(issue(year, 'player', { type: 'ashen', action: 'offer' })).toBeNull();
  expect(issue(year, 'player', { type: 'ashen', action: 'accept' })).toBeTruthy();
  expect(issue(year, 'enemy', { type: 'ashen', action: 'accept' })).toBeNull();
}

test('mirrored barrows warn at 5:00, wake at 6:00 and announce the nearest healthy target', () => {
  const year = war(299),
    ash = year.ashen!;
  expect(ash.barrows.map(point)).toEqual([
    { x: -16, z: 36 },
    { x: 16, z: -36 },
  ]);
  expect(year.news.some((item) => item.text.includes('barrow'))).toBe(false);
  stepYear(year);
  expect(year.news).toContainEqual({ tick: 300, text: 'The barrows stir.', world: true });
  stepYear(year, 59);
  expect(ash.bands).toHaveLength(0);
  stepYear(year);
  expect(ash.bands.map((band) => band.target)).toEqual(['slateford', 'alderholt']);
  expect(year.news).toContainEqual({
    tick: 360,
    world: true,
    text: 'Ash wraiths leave the south barrow for Slateford · 0:40',
  });
  expect(senses(year, 'player').ashen!.bands).toHaveLength(0);
  expect(senses(year, 'player').ashen!.routes).toHaveLength(2);
  stepYear(year, 89);
  expect(ash.stats.sent).toBe(2);
  stepYear(year);
  expect(ash.bands.slice(2).map((unit) => unit.target)).toEqual(['greycut', 'chalkwell']);
});

test('20 seconds to half yield, 40 more to fall; a fallen village spreads after 120 seconds', () => {
  const year = war(399),
    ash = year.ashen!,
    village = year.villages![3];
  village.owner = 'player';
  expect(ash.bands[0].moving).toBe(true);
  stepYear(year);
  expect(point(ash.bands[0])).toEqual(point(village));
  stepYear(year, 19);
  expect(ash.blight.slateford).toBeUndefined();
  const stone = year.realms.player.stone!;
  stepYear(year);
  expect(ash.blight.slateford.fallen).toBe(false);
  expect(year.realms.player.stone).toBe(stone + 2);
  stepYear(year, 39);
  expect(village.owner).toBe('player');
  const favor = year.seats[1].favor;
  stepYear(year);
  expect(ash.blight.slateford.fallen).toBe(true);
  expect(village.owner).toBe('neutral');
  expect(year.seats[1].favor).toBe(favor - 2);
  const last = year.realms.player.stone;
  stepYear(year, 119);
  expect(year.realms.player.stone).toBe(last);
  const spread = () => year.news.filter((item) => item.text.includes('leave Slateford'));
  expect(spread()).toHaveLength(0);
  stepYear(year);
  expect(spread()).toHaveLength(1);
});

test.each([420, 460])('clear and hold without interruption to cleanse at %i', (tick) => {
  const year = war(tick),
    site = year.villages![3],
    ash = year.ashen!;
  const unit = year.units[0];
  unit.kind = 'kiln';
  post(unit, site);
  if (tick === 420) {
    stepYear(year);
    expect(ash.blight.slateford.seconds).toBe(0);
    while (ash.bands.some((band) => band.target === site.id) && year.tick < 445) stepYear(year);
    expect(ash.blight.slateford.seconds).toBe(1);
  }
  stepYear(year, 5);
  post(unit, { x: -15, z: 22 });
  stepYear(year);
  expect(ash.blight.slateford.seconds).toBe(0);
  post(unit, site);
  stepYear(year, 19);
  expect(ash.blight.slateford.seconds).toBe(19);
  const favor = year.seats[1].favor,
    word = year.realms.player.word;
  stepYear(year);
  expect(ash.blight.slateford).toBeUndefined();
  expect(year.facts!.deeds.at(-1)).toMatchObject({
    text: 'Cleansed Slateford',
    name: 'Bran',
    points: 1,
  });
  expect(year.seats[1].favor).toBe(favor + 2);
  expect(year.realms.player.word).toBe(word + 1);
});

test('a band has 70 health, hurts nearby squads on either side and takes double kiln damage', () => {
  for (const kind of ['warden', 'kiln'] as const) {
    const year = war(360),
      band = year.ashen!.bands[0];
    const unit = year.units[0],
      foe = year.units[9];
    unit.kind = kind;
    foe.kind = 'ram';
    post(unit, { x: band.x - 4, z: band.z });
    post(foe, { x: band.x + 4, z: band.z });
    expect(band.hp).toBe(70);
    stepYear(year);
    expect(band.hp).toBe(70 - (kind === 'kiln' ? 14 : 7));
    expect([unit.hp, foe.hp]).toEqual([98, 98]);
    expect(year.ashen!.stats.fought.player).toBe(true);
  }
});

test('three uninterrupted squads seal for three minutes, three seals close each barrow', () => {
  const year = war(360),
    ash = year.ashen!;
  for (const unit of year.units.slice(0, 3)) post(unit, ash.barrows[0]);
  stepYear(year);
  expect(ash.barrows[0].seconds).toBe(0);
  ash.bands = [];
  stepYear(year, 15);
  post(year.units[2], { x: -33, z: 30 });
  stepYear(year);
  expect(ash.barrows[0].seconds).toBe(0);
  for (const [root, tomb] of ash.barrows.entries())
    for (const unit of year.units.slice(root * 3, root * 3 + 3)) post(unit, tomb);
  for (let seal = 1; seal <= 3; seal++) {
    stepYear(year, 29);
    expect(ash.barrows.map((site) => site.seconds)).toEqual([29, 29]);
    const before = year.seats.map((seat) => seat.favor);
    stepYear(year);
    expect(ash.barrows.map((site) => site.seals)).toEqual([seal, seal]);
    expect(year.seats.map((seat) => seat.favor)).toEqual(before.map((value) => value + 2));
    if (seal === 3) break;
    stepYear(year, 179);
    expect(ash.bands).toHaveLength(0);
    stepYear(year);
    expect(ash.bands).toHaveLength(2);
    while (ash.bands.length && year.tick < 950) stepYear(year);
    expect(ash.bands).toHaveLength(0);
    for (const unit of year.units.slice(0, 6)) unit.hp = 100;
    for (const site of ash.barrows) site.seconds = 0;
  }
  expect(ash.ended).toBe(true);
  stepYear(year, THAW);
  expect(ash.bands).toHaveLength(0);
  expect(ash.blight).toEqual({});
});

test('ordinary field orders can end the Ashen for good in a recorded war', () => {
  const year = war(300);
  for (const [root, side] of sides.entries()) {
    const ids = year.units
      .filter((unit) => unit.side === side && unit.army !== 1)
      .map((unit) => unit.id);
    expect(
      issue(year, side, {
        type: 'field',
        ids,
        stance: 'hold',
        pos: point(year.ashen!.barrows[root]),
      }),
    ).toBeNull();
  }
  stepYear(year, THAW);
  expect(year.ashen!.ended).toBe(true);
  expect(year.ashen!.barrows.map((tomb) => tomb.seals)).toEqual([3, 3]);
  expect(
    year
      .facts!.deeds.filter((item) => item.text.startsWith('Sealed the'))
      .map((item) => item.points),
  ).toEqual([2, 2, 2, 2, 2, 2]);
  expect(year.news.some((item) => item.text.includes('Ash storm'))).toBe(false);
  expect(JSON.stringify(replayYear(JSON.parse(JSON.stringify(recordYear(year)))))).toBe(
    JSON.stringify(year),
  );
});

test('the edge storm warns both sides, halves winter sight and quickens departures', () => {
  const year = war(929);
  stepYear(year);
  expect(
    year.news.some((item) => item.tick === 930 && item.text.includes('Ash storm in 30s')),
  ).toBe(true);
  year.ashen!.bands = [];
  year.ashen!.blight = {};
  stepYear(year, 30);
  expect(year.ashen!.barrows.map((site) => site.next)).toEqual([1020, 1020]);
  for (const side of sides) {
    const unit = year.units.find((squad) => squad.side === side)!;
    post(unit, { x: -38, z: 23 });
    const clear = squadEyes(year, side)[0].radius;
    unit.z = -24;
    expect(squadEyes(year, side)[0].radius).toBe(clear / 2);
  }
  stepYear(year, 60);
  expect(year.ashen!.barrows.map((site) => site.next)).toEqual([1080, 1080]);
});

test('fallen villages share their parent cap, even when several departures are due together', () => {
  const year = war(460),
    ash = year.ashen!;
  for (const site of year.villages!.slice(0, 7))
    ash.blight[site.id] = { root: 0, seconds: 0, by: 'neutral', fallen: true, next: 461 };
  stepYear(year);
  expect(ash.bands.filter((band) => band.root === 0)).toHaveLength(ashRules.cap);
  for (; year.tick < THAW && !year.winner; stepYear(year)) {
    for (const root of [0, 1])
      expect(ash.bands.filter((band) => band.root === root).length).toBeLessThanOrEqual(2);
  }
  expect(['player', 'enemy', 'draw']).toContain(year.winner);
});

test.each([true, false])('a sworn court calls for help; answered: %s', (help) => {
  const year = war(399),
    court = year.seats[1];
  court.oath = court.willing = 'player';
  stepYear(year);
  const plea = senses(year, 'player').ashen!.pleas[0];
  expect(plea).toMatchObject({ name: 'Slateford', expires: 460 });
  expect(senses(year, 'enemy').ashen!.pleas).toHaveLength(0);
  const favor = court.favor;
  if (help) post(year.units[0], plea);
  stepYear(year, help ? 1 : 60);
  expect(year.ashen!.pleas).toHaveLength(0);
  expect(court.favor).toBe(favor + (help ? 1 : -2));
  if (help) expect(year.ashen!.steady[court.id]?.until).toBe(year.tick + 60);
});

test('a 120s truce protects barrows and fallen villages only; pressing there breaks it in public', () => {
  const year = war(460),
    tomb = year.ashen!.barrows[0];
  agree(year);
  expect(year.ashen!.peace).toBe(580);
  expect(sanctuary(year, year.villages![3])).toBe(true);
  expect(sanctuary(year, year.seats[2])).toBe(false);
  for (const index of [0, 9]) post(year.units[index], tomb);
  for (const index of [1, 10]) post(year.units[index], { x: -40, z: -2 });
  stepYear(year);
  expect([year.units[0].hp, year.units[9].hp]).toEqual([98, 98]);
  expect(year.units[1].hp).toBeLessThan(100);
  const before = year.seats.map((seat) => seat.favor);
  year.realms.player.word = 5;
  expect(
    issue(year, 'player', { type: 'field', ids: ['player0'], stance: 'press', pos: point(tomb) }),
  ).toBeNull();
  expect(year.ashen!.peace).toBe(0);
  expect(year.realms.player.word).toBe(2);
  expect(year.seats.map((seat) => seat.favor)).toEqual(before.map((value) => value - 2));
  expect(year.facts!.breaches.at(-1)).toMatchObject({ word: 3, favor: 10 });
  expect(year.news.at(-1)?.text).toContain('broke the truce against the Ashen');
});

test('Ashen truces are four minutes apart and both sides share a three-truce limit', () => {
  const year = war(300);
  for (const tick of [300, 540, 780]) {
    expect(year.tick).toBe(tick);
    agree(year);
    stepYear(year, 239);
    for (const side of sides)
      expect(issue(year, side, { type: 'ashen', action: 'offer' })).toBeTruthy();
    stepYear(year);
  }
  expect(year.ashen!.stats.truces).toBe(3);
  for (const side of sides)
    expect(issue(year, side, { type: 'ashen', action: 'offer' })).toMatch(/Three/);
  expect(replayYear(recordYear(year))).toStrictEqual(year);
});

test('a kept truce expires on time; orders round-trip and older years have no Ashen', () => {
  const year = war(360);
  agree(year);
  stepYear(year, 119);
  expect(year.ashen!.peace).toBe(480);
  stepYear(year);
  expect(year.ashen!.peace).toBe(0);
  expect(replayYear(recordYear(year))).toEqual(year);
  for (const version of [6, 7, 8] as const) {
    const old = stepYear(newYear(17, null, version), THAW);
    expect(old).not.toHaveProperty('ashen');
    expect(senses(old, 'player')).not.toHaveProperty('ashen');
    expect(JSON.stringify(replayYear(recordYear(old)))).toBe(JSON.stringify(old));
  }
});

test.each([...styles, undefined])(
  '%s defends, seals, cleanses and offers terms under shared pressure',
  (style) => {
    const year = war(360),
      book = memory(style, false);
    for (const [index, side] of sides.entries()) year.villages![index ? 7 : 3].owner = side;
    playTurn(year, 'player', book);
    expect(year.ashen!.offer?.side).toBe('player');
    replyToOffer(year, 'enemy', memory(style, false));
    expect(year.ashen!.stats.truces).toBe(1);
    expect(year.units.some((unit) => unit.goal.x === -7 && unit.goal.z === 25)).toBe(true);
    const invaded = war(460);
    const plans = think(senses(invaded, 'player'), memory(style, false));
    expect(plans.some((plan) => plan.pos?.z === 36 && plan.ids?.length === 3)).toBe(true);
    expect(plans.some((plan) => plan.pos?.x === -7 && plan.pos.z === 25)).toBe(true);
    const strong = war(360);
    strong.units.splice(7, 2);
    strong.units[1].kind = 'levy';
    Object.assign(strong.realms.player, { food: 200, gold: 200, stone: 20, timber: 23 });
    strong.realms.player.keep!.built = ['kilnYard', 'market'];
    playTurn(strong, 'player', memory(style, false));
    expect(
      strong.journal.some(({ command }) => command.type === 'raise' && command.kind === 'kiln'),
    ).toBe(true);
  },
);

test.each(styles)('a full %s war fights wraiths on both sides and replays exactly', (style) => {
  const { year } = baseTrial(styles.indexOf(style));
  expect(year.ashen!.stats.fought).toEqual({ player: true, enemy: true });
  expect(replayYear(recordYear(year))).toEqual(year);
});
