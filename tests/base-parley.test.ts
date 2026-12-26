import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { assessOffer, memory, propose, replyToOffer, senses } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { other } from '../src/sim/data';
import type { Terms } from '../src/sim/parley';
import type { Side } from '../src/sim/types';
import {
  issue,
  keeps,
  newYear,
  point,
  recordYear,
  replayYear,
  sides,
  stepYear,
  THAW,
  type Year,
} from '../src/sim/year';

const war = () => newYear(17, null, 9);
const trade = {
  kind: 'trade',
  give: { resource: 'timber', amount: 20 },
  get: { resource: 'gold', amount: 10 },
} as const;
const truce = { kind: 'truce', duration: 60 } as const;
const share = { kind: 'share', mine: 'redreach', yours: 'highmere' } as const;
function send(year: Year, terms: Terms, side: Side = 'player') {
  return issue(year, side, { type: 'parley', terms });
}
function agree(year: Year, terms: Terms, side: Side = 'player') {
  expect(send(year, terms, side)).toBeNull();
  expect(
    issue(year, other(side), { type: 'answer', offer: year.parley!.sequence, accept: true }),
  ).toBeNull();
}

test('malformed terms do not start a cooldown or enter the record', () => {
  const year = war();
  for (const terms of [
    null,
    {},
    { kind: 'alliance' },
    { ...trade, get: trade.give },
    ...[0, -10, 5, 110, NaN, Infinity, 10.5].map((amount) => ({
      ...trade,
      give: { ...trade.give, amount },
    })),
    { ...trade, get: { resource: 'moths', amount: 10 } },
    { ...trade, get: { resource: 'stone', amount: 101 } },
    { ...truce, duration: 90 },
    { ...truce, payment: null },
    { ...truce, payment: { resource: 'gold', amount: 101 } },
    { ...truce, payment: { resource: 'food', amount: -1 } },
    { ...share, yours: share.mine },
    { ...share, mine: 'bogus' },
  ])
    expect(send(year, terms as Terms)).toBeTruthy();
  expect(year.journal).toHaveLength(0);
  expect(year.parley).toEqual(war().parley);
});

test('one open offer per side, opposing answers only, lapse at 20 and cooldown through 44', () => {
  const year = war();
  expect(send(year, trade)).toBeNull();
  expect(send(year, truce)).toMatch(/open/);
  expect(send(year, share, 'enemy')).toBeNull();
  expect(issue(year, 'player', { type: 'answer', offer: 1, accept: true })).toBeTruthy();
  expect(issue(year, 'enemy', { type: 'answer', offer: 1, accept: 'yes' as never })).toBeTruthy();
  expect(issue(year, 'enemy', { type: 'answer', offer: 1, accept: false })).toBeNull();
  expect(issue(year, 'enemy', { type: 'answer', offer: 1, accept: true })).toBeTruthy();
  expect(year.realms.player.timber).toBe(30);
  stepYear(year, 19);
  expect(year.parley!.open.map((item) => item.id)).toEqual([2]);
  stepYear(year);
  expect(year.parley!.open).toHaveLength(0);
  expect(issue(year, 'player', { type: 'answer', offer: 2, accept: true })).toBeTruthy();
  expect(
    year.news
      .filter((line) => line.parley)
      .map((line) => line.text)
      .join(' '),
  ).toMatch(/proposed.*declined.*lapsed/);
  stepYear(year, 24);
  expect(send(year, trade)).toMatch(/1s/);
  stepYear(year);
  expect(send(year, trade)).toBeNull();
});

test.each(sides)('trade from %s is copied, rechecked atomically and paid once', (side) => {
  const year = war();
  const from = year.realms[side],
    to = year.realms[other(side)];
  const offer = structuredClone<Terms>(trade);
  expect(send(year, offer, side)).toBeNull();
  if (offer.kind === 'trade') offer.give.amount = 100;
  const answer = () => issue(year, other(side), { type: 'answer', offer: 1, accept: true });
  from.timber = 19;
  expect(answer()).toMatch(/spare/);
  from.timber = 30;
  to.timber = 281;
  expect(answer()).toMatch(/store/);
  to.timber = 280;
  to.gold = 9;
  expect(answer()).toMatch(/spare/);
  expect(from.gold).toBe(100);
  to.gold = 10;
  expect(answer()).toBeNull();
  expect(answer()).toBeTruthy();
  expect(from).toMatchObject({ timber: 10, gold: 110 });
  expect(to).toMatchObject({ timber: 300, gold: 0 });
  expect(year.parley!.open).toHaveLength(0);
});

test('a long paid truce protects squads, keep, mill and held villages but not neutral claims or court duty', () => {
  const year = war();
  const [held, neutral] = year.villages!;
  held.owner = 'enemy';
  const [ram, raider, settler, guard, fighter, mill] = year.units;
  const defender = year.units.find((unit) => unit.side === 'enemy')!;
  year.units = [ram, raider, settler, guard, fighter, mill, defender];
  ram.kind = 'ram';
  raider.stance = fighter.stance = 'press';
  for (const [unit, pos] of [
    [ram, keeps.enemy],
    [raider, held],
    [settler, neutral],
    [guard, year.seats[1]],
    [fighter, keeps.enemy],
    [mill, { x: 42, z: -11 }],
    [defender, keeps.enemy],
  ] as const)
    Object.assign(unit, point(pos), { goal: point(pos) });
  const keep = year.keeps.enemy;
  agree(year, { kind: 'truce', duration: 120, payment: { resource: 'gold', amount: 100 } });
  expect([year.realms.player.gold, year.realms.enemy.gold]).toEqual([0, 200]);
  expect(send(year, truce, 'enemy')).toMatch(/already/);
  stepYear(year, 30);
  expect(year.keeps.enemy).toBe(keep);
  expect(year.realms.enemy.mill).toBe(100);
  expect(year.units.every((unit) => unit.hp === 100)).toBe(true);
  expect(held).toMatchObject({ owner: 'enemy', seconds: 0, raidSeconds: 0 });
  expect(neutral.owner).toBe('player');
  expect(year.seats[1].seconds).toBe(30);
  expect(year.parley!.truce!.until).toBe(120);
});

test.each(sides)('%s can order an attack, paying Word and favor exactly once', (side) => {
  const year = war();
  const unit = year.units.find((item) => item.side === side)!;
  const rival = year.units.find((item) => item.side !== side)!;
  year.units = [unit, rival];
  for (const squad of year.units)
    Object.assign(squad, { x: 20, z: 0, goal: { x: 20, z: 0 }, kind: 'warden' });
  year.realms[side].word = 5;
  agree(year, truce);
  stepYear(year);
  expect(rival.hp).toBe(100);
  expect(issue(year, side, { type: 'field', stance: 'press', ids: [rival.id] })).toBeTruthy();
  expect(year.parley!.truce).toBeTruthy();
  for (let repeat = 0; repeat < 2; repeat++)
    expect(issue(year, side, { type: 'field', stance: 'press', ids: [unit.id] })).toBeNull();
  expect(year.parley!.truce).toBeNull();
  expect(year.realms[side].word).toBe(2);
  expect(year.parley![side]).toMatchObject({ broken: 1, trucesBroken: 1, lost: 3 });
  for (const seat of year.seats) {
    expect(seat.favor).toBe(side === 'player' ? -2 : 2);
    expect(year.politics!.memory[seat.id]).toEqual([{ tick: 1, side, deed: 'broken truce' }]);
  }
  stepYear(year);
  expect(rival.hp).toBeLessThan(100);
  expect(year.news.some((line) => line.parley && line.text.includes('broke the truce'))).toBe(true);
});

test.each(sides)('share from %s protects the correct ring, including the boundary', (side) => {
  const year = war();
  const unit = year.units.find((item) => item.side === side)!;
  const court = year.seats.find((seat) => seat.id === share.yours)!;
  const edge = { x: court.x - 12, z: court.z };
  Object.assign(unit, edge, { goal: edge });
  expect(send(year, share, side)).toMatch(/ring/);
  unit.x -= 0.1;
  agree(year, share, side);
  expect(year.parley!.share!.courts[other(side)]).toBe(court.id);
  expect(send(year, share, other(side))).toMatch(/already/);
  stepYear(year);
  expect(year.parley!.share).toBeTruthy();
  expect(
    issue(year, side, { type: 'field', ids: [unit.id], stance: 'hold', pos: edge }),
  ).toBeNull();
  stepYear(year);
  expect(year.parley!.share).toBeNull();
  expect(year.realms[side].word).toBe(1);
  expect(court.favor).toBe(side === 'player' ? -2 : 2);
  for (const seat of year.seats) {
    if (seat !== court) expect(seat.favor).toBe(0);
    expect(year.politics!.memory[seat.id]?.at(-1)).toMatchObject({ side, deed: 'broken share' });
  }
});

test('a kept truce and share expire independently and reward both sides once', () => {
  const year = war();
  agree(year, truce);
  agree(year, share, 'enemy');
  stepYear(year, 59);
  expect(year.realms.player.word).toBe(2);
  stepYear(year);
  expect(year.parley!.truce).toBeNull();
  expect(year.parley!.share).toBeTruthy();
  expect(year.realms.enemy.word).toBe(3);
  stepYear(year, 61);
  expect(year.parley!.share).toBeNull();
  for (const side of sides) expect(year.realms[side].word).toBe(4);
  expect(year.news.filter((line) => line.text.includes('Both kept'))).toHaveLength(2);
});

test('an old march and a guarded new order stop outside a shared ring; a fresh crossing can break it', () => {
  const year = war();
  const unit = year.units[0];
  const court = year.seats[4];
  const order = { type: 'field', ids: [unit.id], pos: point(court), stance: 'hold' } as const;
  Object.assign(unit, { x: court.x - 13, z: court.z, goal: point(court) });
  agree(year, share);
  stepYear(year, 3);
  expect(court.x - unit.x).toBeGreaterThan(12);
  expect(unit.goal).toEqual(point(unit));
  expect(issue(year, 'player', { ...order, ids: [unit.id], avoidRing: true })).toBeNull();
  stepYear(year);
  expect(year.parley!.share).toBeTruthy();
  expect(issue(year, 'player', { ...order, ids: [unit.id] })).toBeNull();
  stepYear(year);
  expect(year.parley!.share).toBeNull();
  const payment = { resource: 'gold', amount: 39 } as const;
  expect(assessOffer(senses(year, 'enemy'), { ...truce, payment }).reason).toMatch(/double/);
});

test('acceptance rechecks payment and both rings without charging a failed bargain', () => {
  const year = war();
  const pay = { resource: 'food', amount: 99 } as const;
  expect(send(year, { ...truce, payment: pay })).toBeNull();
  year.realms.player.food = 98;
  const answer = { type: 'answer', offer: 1, accept: true } as const;
  expect(issue(year, 'enemy', answer)).toMatch(/spare/);
  expect(year.realms.enemy.food).toBe(110);
  expect(year.parley!.truce).toBeNull();
  year.realms.player.food = 99;
  expect(issue(year, 'enemy', answer)).toBeNull();
  expect(year.realms.player.keep!.hungry).toBe(true);
  expect(year.realms.enemy.food).toBe(209);
  expect(send(year, share, 'enemy')).toBeNull();
  Object.assign(year.units[0], point(year.seats[0]));
  expect(issue(year, 'player', { ...answer, offer: 2 })).toMatch(/ring/);
  expect(year.parley!.share).toBeNull();
});

test('Veyra uses need, the ten percent margin and only available market prices', () => {
  const year = war();
  const answer = (terms: Terms) => assessOffer(senses(year, 'enemy'), terms);
  expect(answer(trade)).toMatchObject({ accept: true, reason: expect.stringMatching(/timber/) });
  const even = { ...trade, give: { ...trade.give, amount: 10 } };
  year.prices!.timber = 1.1;
  expect(answer(even)).toEqual({ accept: false, reason: expect.stringMatching(/1 timber short/) });
  year.realms.enemy.keep!.built.push('market');
  expect(answer(even).accept).toBe(true);
  year.realms.enemy.timber = 100;
  expect(answer(trade)).toMatchObject({
    accept: false,
    reason: expect.stringMatching(/enough timber/),
  });
});

test('truce reasons reflect visible fights, low food before winter, payment and broken terms', () => {
  const year = war();
  const answer = (amount = 0) =>
    assessOffer(
      senses(year, 'enemy'),
      amount ? { ...truce, payment: { resource: 'gold', amount } } : truce,
    );
  expect(answer()).toMatchObject({ accept: false, reason: expect.stringMatching(/gold/) });
  expect(answer(20).accept).toBe(true);
  year.tick = 900;
  year.realms.enemy.food = 20;
  expect(answer()).toMatchObject({ accept: true, reason: expect.stringMatching(/Winter/) });
  year.tick = 0;
  const [first, second] = year.units;
  const rival = year.units.find((unit) => unit.side === 'enemy')!;
  year.units = [first, second, rival];
  Object.assign(rival, { x: 20, z: 0 });
  expect(answer().accept).toBe(false);
  Object.assign(first, { x: 21, z: 0, hp: 10 });
  expect(answer()).toMatchObject({ accept: false, reason: expect.stringMatching(/winning/) });
  Object.assign(second, { x: 22, z: 0 });
  expect(answer()).toMatchObject({ accept: true, reason: expect.stringMatching(/losing/) });
  agree(year, truce);
  expect(issue(year, 'player', { type: 'field', stance: 'press', ids: [first.id] })).toBeNull();
  expect(answer(39)).toMatchObject({ accept: false, reason: expect.stringMatching(/double/) });
  expect(answer(40).accept).toBe(true);
});

test('Veyra wants the court she leads, cedes one she trails and sends a public reason', () => {
  const year = war();
  const answer = () => assessOffer(senses(year, 'enemy'), share);
  expect(answer().reason).toMatch(/do not lead/);
  year.seats[4].favor = -1;
  expect(answer().reason).toMatch(/not give up/);
  year.seats[0].favor = 1;
  expect(answer()).toMatchObject({ accept: true, reason: expect.stringMatching(/Highmere/) });
  expect(send(year, share)).toBeNull();
  replyToOffer(year, 'enemy', memory(undefined, false));
  for (const side of sides)
    expect(senses(year, side).news.at(-1)?.text).toMatch(/accepted.*Highmere/);
});

test('Veyra seeks supplies, split courts and a respite, never within 120s of her proposal', () => {
  const year = war();
  const book = memory(undefined, false);
  const offer = () => propose(senses(year, 'enemy'), book);
  year.tick = 15;
  expect(offer()?.kind).toBe('trade');
  expect(send(year, offer()!, 'enemy')).toBeNull();
  stepYear(year, 119);
  expect(offer()).toBeUndefined();
  stepYear(year);
  year.seats[0].favor = 1;
  year.seats[4].favor = -1;
  book.lastOffer = 'trade';
  expect(offer()).toMatchObject({ kind: 'share', mine: 'highmere', yours: 'redreach' });
  const rival = year.units.find((unit) => unit.side === 'enemy')!;
  Object.assign(rival, point(year.units[0]), { hp: 1 });
  expect(offer()?.kind).toBe('truce');
});

test.each([2, 17, 31])('format 9 bargains replay byte for byte in trial %i', (index) => {
  const { year } = baseTrial(index);
  const proposals = year.journal.filter(
    (row) => row.side === 'enemy' && row.command.type === 'parley',
  );
  expect(proposals.length).toBeGreaterThan(0);
  expect(proposals.slice(1).every((item, slot) => item.tick - proposals[slot].tick >= 120)).toBe(
    true,
  );
  expect(year.journal.some((row) => row.command.type === 'answer')).toBe(true);
  expect(JSON.stringify(replayYear(JSON.parse(JSON.stringify(recordYear(year)))))).toBe(
    JSON.stringify(year),
  );
});

test.each([
  [6, '7038abe964b6251baef4400a81e0de424e72837563f20600d3a10ed2872adec1'],
  [7, 'e81a4ace09b7c1f00d495f4c5cad007bf7c40b67c497fd40d481fb1fc41de7f4'],
  [8, '269db59f4772510fdc26c255a4f7ec86c38121ccb840cc4af5fd4147e4eb106e'],
] as const)('format %i cannot negotiate and retains its original JSON', (version, digest) => {
  const year = newYear(411, null, version);
  expect(send(year, trade)).toBeTruthy();
  expect(issue(year, 'enemy', { type: 'answer', offer: 1, accept: true })).toBeTruthy();
  stepYear(year, THAW);
  expect(createHash('sha256').update(JSON.stringify(year)).digest('hex')).toBe(digest);
  expect(JSON.stringify([recordYear(year), senses(year, 'enemy')])).not.toContain('parley');
  expect(JSON.stringify(replayYear(recordYear(year)))).toBe(JSON.stringify(year));
});
