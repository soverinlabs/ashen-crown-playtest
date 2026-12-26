import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { senses, styles } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import {
  breakPact,
  brokenCost,
  effectOf,
  houseRules,
  housesTick,
  houseTraits,
  underPact,
} from '../src/sim/houses';
import {
  issue,
  newYear,
  point,
  recordYear,
  replayYear,
  sides,
  stepYear,
  type Seat,
  type Year,
} from '../src/sim/year';
import type { Side } from '../src/sim/types';

function war(seed = 17) {
  return newYear(seed, null, 9);
}

test('each court starts with two distinct traits and an age from the seed', () => {
  const year = war(42);
  const houses = year.houses!;
  for (const place of Object.keys(houses.courts) as (keyof typeof houses.courts)[]) {
    const house = houses.courts[place];
    expect(house.traits).toHaveLength(2);
    expect(house.traits[0]).not.toBe(house.traits[1]);
    expect(houseTraits).toContain(house.traits[0]);
    expect(houseTraits).toContain(house.traits[1]);
    expect(house.age).toBeGreaterThanOrEqual(houseRules.age.min);
    expect(house.age).toBeLessThan(houseRules.age.min + houseRules.age.span);
  }
  expect(senses(year, 'player').houses?.courts.redreach.traits).toEqual(
    houses.courts.redreach.traits,
  );
});

test('traits change broken-promise costs, feud weight and pact price', () => {
  const year = war();
  const seat = year.seats[0]!;
  year.houses!.courts[seat.id].traits = ['proud', 'vengeful'];
  expect(brokenCost(year, seat, 7)).toBeGreaterThan(7);
  expect(effectOf(['vengeful', 'ambitious']).feud).toBeGreaterThan(
    effectOf(['pious', 'fearful']).feud,
  );
  expect(effectOf(['proud', 'vengeful']).pactWord).toBeGreaterThan(
    effectOf(['generous', 'fearful']).pactWord,
  );
  expect(effectOf(['generous', 'pious']).pactGold).toBeLessThan(
    effectOf(['greedy', 'proud']).pactGold,
  );
});

test('succession halves favor, opens the oath and crowns an heir with new traits', () => {
  const year = war();
  const seat = year.seats[0]!;
  seat.favor = 10;
  seat.oath = 'player';
  seat.willing = 'player';
  const before = [...year.houses!.courts[seat.id].traits];
  for (const place of Object.keys(year.houses!.courts) as (keyof typeof year.houses.courts)[])
    year.houses!.courts[place].age = 120;
  // Age checks land on season boundaries.
  for (let season = 0; season < 12 && !year.houses!.successions; season++) {
    for (const place of Object.keys(year.houses!.courts) as (keyof typeof year.houses.courts)[])
      year.houses!.courts[place].age = 120;
    stepYear(year, houseRules.ageCheck);
  }
  expect(year.houses!.successions).toBeGreaterThan(0);
  const dead = year.seats.find((item) => year.houses!.courts[item.id].mourningUntil > year.tick)!;
  expect(Math.abs(dead.favor)).toBeLessThanOrEqual(8);
  expect(dead.oath).toBe('neutral');
  expect(dead.willing).toBe('neutral');
  expect(year.news.some((line) => line.text.includes('is dead'))).toBe(true);
  expect(year.news.some((line) => line.text.includes('takes the seat'))).toBe(true);
  if (dead.id === seat.id) expect(year.houses!.courts[seat.id].traits).not.toEqual(before);
});

test('taking a town by force can kill the ruler', () => {
  let killed = false;
  for (let seed = 0; seed < 120 && !killed; seed++) {
    const year = war(seed);
    year.tick = houseRules.ageCheck;
    const seat = year.seats[2]!;
    seat.favor = 8;
    seat.oath = 'player';
    year.houses!.courts[seat.id].lastGuard = 'neutral';
    seat.guard = 'enemy';
    housesTick(year, (_state, target, side, amount) => {
      target.favor += side === 'player' ? amount : -amount;
    });
    if (year.news.some((line) => line.text.includes('town taken by force'))) {
      killed = true;
      expect(year.houses!.successions).toBeGreaterThan(0);
    }
  }
  expect(killed).toBe(true);
});

test('assassins cost gold, can kill, and being caught hurts favor and Word', () => {
  const year = war(99);
  year.realms.player.gold = 200;
  year.realms.player.word = 5;
  const place = year.seats[1]!.id;
  expect(issue(year, 'player', { type: 'court', place, deal: 'assassinate' })).toBeNull();
  expect(year.realms.player.gold).toBe(200 - houseRules.assassin.gold);
  expect(year.houses!.assassin?.place).toBe(place);
  stepYear(year, houseRules.assassin.travel);
  expect(year.houses!.assassin).toBeNull();
  expect(year.houses!.assassins.sent).toBe(1);
  expect(year.houses!.assassins.caught + year.houses!.assassins.killed).toBe(1);
  if (year.houses!.assassins.caught) {
    expect(year.realms.player.word).toBeLessThan(5);
    expect(year.news.some((line) => line.text.includes('Assassin caught'))).toBe(true);
  } else {
    expect(year.houses!.successions).toBeGreaterThan(0);
  }
});

test('rival courts announce a feud ahead and never run two at once', () => {
  const year = war(17);
  stepYear(year, houseRules.feud.first);
  expect(year.houses!.feud).toBeTruthy();
  expect(year.houses!.feudsBegun).toBe(1);
  const feud = year.houses!.feud!;
  expect(feud.start - feud.announce).toBe(houseRules.feud.notice);
  expect(year.news.some((line) => line.text.includes('Feud declared'))).toBe(true);
  stepYear(year, 5);
  expect(year.houses!.feudsBegun).toBe(1);
  stepYear(year, feud.end - year.tick + 1);
  expect(year.houses!.feud === null || year.houses!.seizure).toBeTruthy();
  stepYear(year, 1440);
  expect(year.houses!.feudsBegun).toBe(2);
});

test('sides can join a feud and call banners from a sworn court', () => {
  const year = war(3);
  expect(
    issue(year, 'player', {
      type: 'field',
      ids: ['player0', 'player1', 'player2'],
      stance: 'hold',
      pos: point(year.seats[0]),
    }),
  ).toBeNull();
  stepYear(year, houseRules.feud.first + 2);
  const feud = year.houses!.feud!;
  expect(issue(year, 'player', { type: 'court', place: feud.a, deal: 'join_feud' })).toBeNull();
  expect(year.houses!.feud!.helpers.player).toBe(feud.a);
  const seat = year.seats.find((item) => item.id === feud.a)!;
  expect(seat.oath).toBe('player');
  const before = year.units.length;
  expect(issue(year, 'player', { type: 'court', place: feud.a, deal: 'call_banners' })).toBeNull();
  expect(year.units.length).toBeGreaterThan(before);
  expect(year.units.some((unit) => unit.house === feud.a)).toBe(true);
  expect(year.houses!.banners.player).toBe(1);
  expect(year.houses!.courts[feud.a].bannersReady).toBe(960);
  stepYear(year, houseRules.banners.seconds + 1);
  expect(year.units.some((unit) => unit.house === feud.a)).toBe(false);
});

test('marriage pacts lock an oath and breaking them costs three times a promise', () => {
  const year = war();
  const seat = year.seats[0]!;
  seat.favor = 12;
  year.realms.player.word = 6;
  year.realms.player.gold = 200;
  year.houses!.courts[seat.id].traits = ['generous', 'pious'];
  expect(issue(year, 'player', { type: 'court', place: seat.id, deal: 'marriage' })).toBeNull();
  expect(underPact(year, seat, 'player')).toBe(true);
  expect(year.houses!.pactsMade).toBe(1);
  expect(seat.oath).toBe('player');
  seat.willing = 'enemy';
  seat.guard = 'enemy';
  stepYear(year, 1);
  expect(seat.oath).toBe('player');
  expect(issue(year, 'enemy', { type: 'court', place: seat.id, deal: 'lie' })).toMatch(/pact/i);
  const word = year.realms.player.word;
  breakPact(year, 'player', (_state: Year, target: Seat, who: Side, amount: number) => {
    target.favor += who === 'player' ? amount : -amount;
  });
  expect(year.realms.player.word).toBe(Math.max(0, word - houseRules.pact.breakWord));
  expect(houseRules.pact.breakWord).toBe(4 * 3);
  expect(houseRules.pact.breakFavor).toBe(7 * 3);
  expect(issue(year, 'player', { type: 'court', place: seat.id, deal: 'marriage' })).toMatch(
    /already married/,
  );
  expect(year.houses!.pactsMade).toBe(1);
});

test.each(styles)('Veyra and %s issue house orders under the same rules', (style) => {
  const { year } = baseTrial(styles.indexOf(style));
  for (const side of sides) {
    const deals = year.journal
      .filter((row) => row.side === side && row.command.type === 'court')
      .map((row) => (row.command.type === 'court' ? row.command.deal : ''));
    expect(deals).toContain('call_banners');
    expect(deals).toContain('marriage');
  }
});

test('every war with houses replays exactly', () => {
  const year = war(77);
  stepYear(year, houseRules.feud.first + 2);
  expect(year.houses!.feud).toBeTruthy();
  const feud = year.houses!.feud!;
  expect(issue(year, 'player', { type: 'court', place: feud.a, deal: 'join_feud' })).toBeNull();
  expect(issue(year, 'player', { type: 'court', place: 'redreach', deal: 'bread' })).toBeNull();
  stepYear(year, 90);
  const recorded = recordYear(year);
  const replayed = replayYear(recorded);
  expect(createHash('sha256').update(JSON.stringify(replayed.journal)).digest('hex')).toBe(
    createHash('sha256').update(JSON.stringify(year.journal)).digest('hex'),
  );
  expect(replayed.houses!.successions).toBe(year.houses!.successions);
  expect(replayed.houses!.feudsBegun).toBe(year.houses!.feudsBegun);
  expect(replayed.houses!.state).toBe(year.houses!.state);
  expect(replayed.seats.map((seat) => [seat.favor, seat.oath, seat.ruler])).toEqual(
    year.seats.map((seat) => [seat.favor, seat.oath, seat.ruler]),
  );
  expect(replayed.units.map((unit) => [unit.id, unit.hp, unit.x, unit.z])).toEqual(
    year.units.map((unit) => [unit.id, unit.hp, unit.x, unit.z]),
  );
});

test('formats 6–8 gain no houses field and still replay', () => {
  for (const version of [6, 7, 8] as const) {
    const year = newYear(11, null, version);
    expect(year.houses).toBeUndefined();
    stepYear(year, 30);
    const recorded = recordYear(year);
    expect('houses' in recorded).toBe(false);
    expect(replayYear(recorded).tick).toBe(year.tick);
  }
});

test('effect table covers all eight traits', () => {
  for (const trait of houseTraits) expect(effectOf([trait, trait]).gift).toBeGreaterThan(0);
});

test('base wars include houses state for both sides', () => {
  const year = war(19);
  expect(year.houses).toBeTruthy();
  for (const side of sides) expect(senses(year, side).houses?.courts).toBeTruthy();
});

test.each(sides)(
  '%s senses expose house traits without private assassin side leaks beyond news',
  (side) => {
    const year = war();
    year.realms[side].gold = 200;
    issue(year, side, { type: 'court', place: 'redreach', deal: 'assassinate' });
    const view = senses(year, side);
    expect(view.houses?.courts.redreach.traits).toHaveLength(2);
    expect(view.houses?.assassin?.place).toBe('redreach');
  },
);
