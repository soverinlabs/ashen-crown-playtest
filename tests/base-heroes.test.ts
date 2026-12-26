import { expect, test } from 'vitest';
import { answerAlarm, memory, resolveTurn, senses, styles } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { lord, veteran } from '../src/sim/captains';
import { other } from '../src/sim/data';
import {
  bannerDown,
  deathChance,
  duelChance,
  heroRules,
  heroTick,
  newHeroes,
} from '../src/sim/heroes';
import type { Pos, Side } from '../src/sim/types';
import {
  issue,
  keeps,
  newYear,
  point,
  recordYear,
  replayYear,
  SEASON,
  sides,
  stepYear,
  THAW,
  type Squad,
  type Year,
} from '../src/sim/year';
import { heroCards, heroCommands, heroHistory, heroKeep, heroTerms } from '../src/ui/year-heroes';

const war = (seed = 17) => newYear(seed, null, 9);
const captain = (year: Year, side: Side = 'player', army = 0) => year.realms[side].captains![army];
const banner = (year: Year, side: Side = 'player', army = 0) =>
  year.units.find((unit) => unit.id === captain(year, side, army).banner)!;
const post = (unit: Squad, place: Pos) => Object.assign(unit, point(place), { goal: point(place) });
function meeting(seed = 17, army = 0) {
  const year = war(seed);
  for (const side of sides)
    post(banner(year, side, army), { x: -18, z: side === 'player' ? 1 : 3 });
  return year;
}
function holdCaptive(year: Year, side: Side, army = 0) {
  const leader = captain(year, side, army);
  leader.banner = null;
  leader.away = { kind: 'captive', rescue: 0, price: 40, since: year.tick };
}
function challenge(year: Year, side: Side = 'player', army = 0) {
  return issue(year, side, { type: 'hero', action: 'challenge', army, rival: army });
}
function fallen(seed: number) {
  const year = meeting(seed);
  const victim = banner(year);
  victim.hp = 1;
  stepYear(year);
  expect(year.units).not.toContain(victim);
  return year;
}

test.each(sides)(
  '%s: a standard adds exactly 10%% and moves only within the army after ten seconds',
  (side) => {
    const year = meeting();
    const standard = banner(year, side);
    const foe = banner(year, other(side));
    standard.kind = foe.kind = 'warden';
    stepYear(year);
    expect(foe.hp).toBeCloseTo(92.3);
    const move = (id: string) => issue(year, side, { type: 'hero', action: 'move', army: 0, id });
    expect(move(foe.id)).toBeTruthy();
    expect(move(banner(year, side, 1).id)).toBeTruthy();
    expect(move(standard.id)).toBeTruthy();
    expect(move(`${side}0`)).toBeNull();
    expect(move(`${side}1`)).toBeTruthy();
    stepYear(year, 9);
    expect(banner(year, side)).toBe(standard);
    stepYear(year);
    expect(banner(year, side).id).toBe(`${side}0`);
    const before = foe.hp;
    stepYear(year, 2);
    expect(before - foe.hp).toBeCloseTo(7);
  },
);

test('a dead destination cancels the transfer; losing the old banner cannot dodge the casualty roll', () => {
  const year = war(0);
  const old = banner(year);
  const move = { type: 'hero', action: 'move', army: 0, id: 'player0' } as const;
  issue(year, 'player', move);
  year.units[0].hp = 0;
  year.units[0].hit = year.tick;
  stepYear(year, 10);
  expect(banner(year)).toBe(old);
  expect(issue(year, 'player', { ...move, id: 'player1' })).toBeNull();
  old.hp = 0;
  old.hit = year.tick;
  stepYear(year, 10);
  expect(captain(year)).toMatchObject({ banner: null, moving: null, away: { kind: 'wounded' } });
});

test('over 6,000 war seeds wounds dominate; capture is real, Bold risks more, Lords risk less', () => {
  const year = meeting();
  const leader = captain(year);
  const unit = banner(year);
  function sample(temper: number, xp: number) {
    const totals = { wounded: 0, captive: 0, fallen: 0 };
    for (let seed = 0; seed < 6000; seed++) {
      year.heroes = newHeroes(seed);
      year.news.length = 0;
      Object.assign(leader, { temper, xp, banner: unit.id, away: null });
      bannerDown(year, unit, true);
      totals[leader.away!.kind]++;
    }
    expect(totals.wounded / 6000).toBeGreaterThan(0.9);
    expect(totals.captive / 6000).toBeCloseTo(heroRules.capture, 1);
    expect(totals.captive).toBeGreaterThan(210);
    expect(Math.abs(totals.fallen / 6000 - deathChance(leader))).toBeLessThan(0.005);
    return totals.fallen;
  }
  const bold = sample(0, 0);
  const careful = sample(1, 0);
  expect(bold).toBeGreaterThan(careful);
  expect(careful).toBeGreaterThan(sample(1, lord));
});

test('only the killing side with a living squad in reach can capture, and both hear the name', () => {
  const year = fallen(25);
  expect(captain(year).away).toMatchObject({ kind: 'captive', price: 40 });
  for (const side of sides)
    expect(senses(year, side).news.some((line) => line.text.includes('captured Bran'))).toBe(true);
  for (const cause of ['remote', 'neutral', 'simultaneous']) {
    const otherWar = meeting(25);
    if (cause === 'remote') post(banner(otherWar, 'enemy'), keeps.enemy);
    if (cause === 'simultaneous') banner(otherWar, 'enemy').hp = 0;
    bannerDown(otherWar, banner(otherWar), cause !== 'neutral');
    expect(captain(otherWar).away?.kind).toBe('wounded');
  }
});

test('the litter, healer and unaided recovery; leaderless orders add two seconds, even to wavering', () => {
  for (const treated of [false, true]) {
    const year = fallen(0);
    const leader = captain(year);
    expect(leader.away).toMatchObject({ kind: 'wounded', until: 91 });
    expect(heroKeep(senses(year, 'player'))).toContain('Cut to 45s');
    const heal = () => issue(year, 'player', { type: 'hero', action: 'heal', army: 0 });
    if (treated) {
      year.realms.player.gold = 24;
      expect(heal()).toBeTruthy();
      year.realms.player.gold++;
      expect(heal()).toBeNull();
      expect(year.realms.player.gold).toBe(0);
      expect(heal()).toBeTruthy();
    }
    const own = year.units[0];
    const send = () => issue(year, 'player', { type: 'field', stance: 'press', ids: [own.id] });
    expect(send()).toBeNull();
    expect(own.pending![0].due).toBe(year.tick + 2);
    leader.loyalty = 3;
    expect(send()).toBeNull();
    expect(own.pending![1].due).toBe(year.tick + 5);
    stepYear(year, treated ? 44 : 89);
    expect(leader.banner).toBeNull();
    stepYear(year);
    expect(leader.away).toBeNull();
    expect(banner(year).army).toBe(0);
  }
});

test.each([0, veteran, lord])(
  'ransom at %i XP transfers the fixed price once, directly or through parley',
  (xp) => {
    for (const offer of [false, true]) {
      const year = meeting(25);
      captain(year).xp = xp;
      banner(year).hp = 1;
      stepYear(year);
      const price = xp >= lord ? 80 : xp >= veteran ? 60 : 40;
      const { player, enemy } = year.realms;
      expect(heroCards(senses(year, 'player'))).toContain(`Ransom · ${price} gold`);
      const pay = () => issue(year, 'player', { type: 'hero', action: 'pay', army: 0 });
      player.gold = price - 1;
      expect(pay()).toBeTruthy();
      player.gold++;
      if (offer) {
        expect(issue(year, 'player', { type: 'hero', action: 'offer', army: 0 })).toBeNull();
        expect(player.gold).toBe(price);
        expect(issue(year, 'player', { type: 'hero', action: 'agree', army: 0 })).toBeTruthy();
        expect(issue(year, 'enemy', { type: 'hero', action: 'agree', army: 0 })).toBeNull();
      } else expect(pay()).toBeNull();
      expect(pay()).toBeTruthy();
      expect([player.gold, enemy.gold, enemy.word]).toEqual([0, 100 + price, 3]);
      expect(year.news.at(-1)?.text).toContain('Bran returned for a ransom');
      expect(banner(year)).toBeDefined();
    }
  },
);

test('either side may propose a specific exchange; refusal and expiry invalidate offers', () => {
  for (const side of sides) {
    const year = war();
    holdCaptive(year, side, 1);
    holdCaptive(year, other(side), 2);
    const offer = () => issue(year, side, { type: 'hero', action: 'exchange', army: 1, rival: 2 });
    const accept = () => issue(year, other(side), { type: 'hero', action: 'agree', army: 1 });
    expect(offer()).toBeNull();
    expect(heroTerms(senses(year, 'player'))).toContain(' for ');
    expect(issue(year, other(side), { type: 'hero', action: 'decline', army: 1 })).toBeNull();
    expect(accept()).toBeTruthy();
    expect(offer()).toBeNull();
    stepYear(year, 20);
    expect(accept()).toBeTruthy();
    expect(offer()).toBeNull();
    expect(accept()).toBeNull();
    expect(captain(year, side, 1).away).toBeNull();
    expect(captain(year, other(side), 2).away).toBeNull();
    expect(heroHistory(year)).toContain('exchange');
  }
});

test('rescue needs an uninterrupted twenty seconds at an uncontested gate; the thaw releases the rest', () => {
  const year = war();
  holdCaptive(year, 'player');
  for (const unit of year.units.filter((unit) => unit.side === 'enemy'))
    post(unit, { x: 30, z: 19 });
  const rescuer = year.units[0];
  post(rescuer, keeps.enemy);
  const guard = banner(year, 'enemy');
  for (let tick = 1; tick <= 40; tick++) {
    year.tick = tick;
    if (tick === 20) post(guard, keeps.enemy);
    if (tick === 21) post(guard, { x: 30, z: 19 });
    heroTick(year);
    if (tick < 40) expect(captain(year).away?.kind).toBe('captive');
  }
  expect(captain(year).away).toBeNull();
  expect(year.news.at(-1)?.text).toContain('Bran was rescued');
  holdCaptive(year, 'enemy');
  year.tick = THAW - 1;
  stepYear(year);
  expect(captain(year, 'enemy').away).toBeNull();
  expect(year.bequest!.lines.join(' ')).toContain('Rusk was released at the thaw');
});

test('a relief party can actually rescue a prisoner under keep fire', () => {
  const year = war();
  holdCaptive(year, 'player');
  for (const unit of year.units.filter((unit) => unit.side === 'enemy'))
    post(unit, { x: 24, z: 22 });
  const relief = year.units.slice(0, 3);
  for (const unit of relief) post(unit, keeps.enemy);
  stepYear(year, 19);
  expect(captain(year).away).toMatchObject({ rescue: 19 });
  stepYear(year);
  expect(captain(year).away).toBeNull();
  expect(year.news.some((item) => item.text.includes('Bran was rescued'))).toBe(true);
});

test.each(sides)(
  '%s: execution is public, breaks the exchange and costs three favor everywhere',
  (side) => {
    const year = war();
    const victim = other(side);
    holdCaptive(year, side, 1);
    holdCaptive(year, victim);
    issue(year, side, { type: 'hero', action: 'exchange', army: 1, rival: 0 });
    const execute = () => issue(year, side, { type: 'hero', action: 'execute', army: 0 });
    expect(execute()).toBeNull();
    expect(execute()).toBeTruthy();
    expect(year.heroes!.offer).toBeNull();
    expect(year.seats.map((seat) => seat.favor)).toEqual(Array(5).fill(side === 'player' ? -3 : 3));
    expect(year.realms[victim].captains!.map((leader) => leader.loyalty)).toEqual([5, 5, 5]);
    expect(year.news.at(-1)?.text).toContain(`executed ${captain(year, victim).name}`);
    expect(captain(year, victim).away?.kind).toBe('fallen');
  },
);

test('death leaves a cairn, a single half-price reward, two minutes of grief and a seeded heir', () => {
  const year = meeting(27);
  const leader = captain(year);
  leader.xp = leader.earned.Hunter = 15;
  const place = point(banner(year));
  banner(year).hp = 1;
  stepYear(year);
  expect(leader.away?.kind).toBe('fallen');
  if (leader.away?.kind !== 'fallen') throw Error('No heir.');
  const { heir } = leader.away;
  expect(heir.name).not.toBe(leader.name);
  expect(year.heroes!.cairns).toContainEqual({ ...place, name: 'Bran', side: 'player' });
  const realm = year.realms.player;
  expect(realm.captains!.map((person) => person.loyalty)).toEqual([6, 7, 7]);
  expect(issue(year, 'player', { type: 'reward', army: 0 })).toBeTruthy();
  expect(issue(year, 'player', { type: 'reward', army: 1 })).toBeNull();
  expect(realm.gold).toBe(85);
  expect(issue(year, 'player', { type: 'reward', army: 2 })).toBeNull();
  expect(realm.gold).toBe(55);
  stepYear(year, 59);
  expect(captain(year).name).toBe('Bran');
  stepYear(year);
  expect(captain(year)).toMatchObject({ ...heir, xp: 7 });
  expect(banner(year).army).toBe(0);
  stepYear(year, 59);
  expect(captain(year, 'player', 1).loyalty).toBe(8);
  stepYear(year);
  expect(captain(year, 'player', 1).loyalty).toBe(7);
  year.keeps.enemy = 0;
  stepYear(year);
  const next = newYear(17, null, 9, { legacy: year.bequest });
  expect(captain(next)).toMatchObject({ name: heir.name, temper: heir.temper });
  expect(year.bequest!.lines.join(' ')).toContain('Bran was killed');
  expect(year.bequest!.lines.join(' ')).toContain(`${heir.name}, heir to Bran`);
});

test('a death less than a minute before victory still passes the army to the heir', () => {
  const year = fallen(27);
  const away = captain(year).away;
  if (away?.kind !== 'fallen') throw Error('Expected a death.');
  year.keeps.enemy = 0;
  stepYear(year);
  expect(captain(newYear(8, null, 9, { legacy: year.bequest })).name).toBe(away.heir.name);
});

test('challenge range, sight, explicit and timed refusal, Proud shame, and a season reset', () => {
  const year = war();
  expect(challenge(year)).toBeTruthy();
  expect(senses(year, 'player').heroes).not.toHaveProperty('state');
  const pair = meeting(17, 2);
  expect(heroCommands(senses(pair, 'player'), 2, [])).toContain('Challenge Valen');
  expect(challenge(pair, 'player', 2)).toBeNull();
  expect(heroCards(senses(pair, 'player'))).toContain('Awaiting reply');
  expect(issue(pair, 'enemy', { type: 'hero', action: 'refuse', army: 2 })).toBeNull();
  expect(pair.realms.enemy.word).toBe(1);
  expect(captain(pair, 'enemy', 2).loyalty).toBe(5);
  expect(challenge(pair, 'enemy', 2)).toBeTruthy();
  pair.tick = SEASON;
  expect(challenge(pair, 'enemy', 2)).toBeNull();
  expect(heroCards(senses(pair, 'player'))).toContain('Accept');
  stepYear(pair, 9);
  expect(pair.realms.player.word).toBe(2);
  stepYear(pair);
  expect(pair.realms.player.word).toBe(1);
  expect(captain(pair, 'player', 2).loyalty).toBe(5);
  expect(pair.heroes!.challenges).toHaveLength(0);
});

test('a banner slipping away cancels the challenge; the thaw cannot force an early refusal', () => {
  const year = meeting();
  expect(challenge(year)).toBeNull();
  post(banner(year, 'enemy'), keeps.enemy);
  stepYear(year);
  expect(year.heroes!.challenges).toHaveLength(0);
  expect(year.realms.enemy.word).toBe(2);
  const late = meeting();
  late.tick = THAW - 24;
  expect(challenge(late)).toMatch(/thaw/);
});

test('a duel holds both whole armies for 15s, then the winner earns XP and loyalty', () => {
  const year = meeting();
  for (const side of sides) {
    const guard = year.units.find(
      (unit) => unit.side === side && unit.army === 0 && unit.id !== banner(year, side).id,
    )!;
    post(guard, banner(year, side));
    guard.goal = point(keeps[side]);
  }
  expect(challenge(year)).toBeNull();
  expect(issue(year, 'enemy', { type: 'hero', action: 'accept', army: 0 })).toBeNull();
  expect(issue(year, 'player', { type: 'field', ids: ['player0'], stance: 'press' })).toContain(
    'dueling',
  );
  const positions = year.units.map(point);
  stepYear(year, 14);
  expect(year.units.map(point)).toEqual(positions);
  expect(year.units.every((unit) => unit.hp === 100)).toBe(true);
  expect(captain(year).fighting).toBe(true);
  stepYear(year);
  const pair = sides.map((side) => captain(year, side));
  expect(pair.find((person) => !person.away)).toMatchObject({ xp: 3, loyalty: 7, fighting: false });
  expect(pair.find((person) => person.away)?.away?.kind).toBe('wounded');
  expect(year.heroes!.challenges).toHaveLength(0);
  expect(heroHistory(year)).toMatch(/Bran.*Rusk/);
});

test('rank, nature and wounds move real duel odds; both sides win and deaths stay rare across 2,000 seeds', () => {
  const year = meeting();
  const ours = captain(year);
  const theirs = captain(year, 'enemy');
  expect(duelChance(ours, theirs)).toBe(50);
  theirs.temper = 1;
  expect(duelChance(ours, theirs)).toBeGreaterThan(50);
  ours.wounds = 2;
  expect(duelChance(ours, theirs)).toBeLessThan(50);
  ours.xp = lord;
  const chance = duelChance(ours, theirs);
  let wins = 0,
    deaths = 0;
  for (let seed = 0; seed < 2000; seed++) {
    const duel = meeting(seed);
    Object.assign(captain(duel), { xp: lord, wounds: 2 });
    captain(duel, 'enemy').temper = 1;
    challenge(duel);
    issue(duel, 'enemy', { type: 'hero', action: 'accept', army: 0 });
    duel.tick = 15;
    heroTick(duel);
    wins += Number(!captain(duel).away);
    deaths += duel.heroes!.cairns.length;
  }
  expect(Math.abs(wins / 20 - chance)).toBeLessThan(3);
  expect(deaths).toBeGreaterThan(0);
  expect(deaths).toBeLessThan(55);
});

test.each([undefined, ...styles])(
  '%s protects, transfers, treats, challenges, answers, ransoms, rescues, swaps and spares',
  (style) => {
    const side = style ? 'player' : 'enemy';
    const rival = other(side);
    const turn = (year: Year) => resolveTurn(year, side, [], memory(style, false));
    const alarm = (year: Year) => answerAlarm(year, side, memory(style, false));
    const hurt = war();
    const guard = banner(hurt, side);
    guard.hp = 25;
    turn(hurt);
    expect(guard.stance).toBe('back');
    expect(captain(hurt, side).moving).toBeTruthy();
    const patient = war(0);
    bannerDown(patient, banner(patient, side), false);
    turn(patient);
    expect(captain(patient, side).away).toMatchObject({ until: 45 });
    const bold = meeting();
    captain(bold, side).xp = lord;
    turn(bold);
    expect(bold.heroes!.challenges[0]?.by).toBe(side);
    const mismatch = meeting();
    captain(mismatch, rival).xp = lord;
    expect(challenge(mismatch, rival)).toBeNull();
    alarm(mismatch);
    expect(mismatch.realms[side].word).toBe(1);
    const fair = meeting();
    expect(challenge(fair, rival)).toBeNull();
    alarm(fair);
    expect(captain(fair, side).fighting).toBe(true);
    const rich = war();
    holdCaptive(rich, side);
    turn(rich);
    expect(captain(rich, side).away).toBeNull();
    expect(rich.realms[rival].word).toBe(3);
    const poor = war();
    poor.realms[side].gold = 0;
    holdCaptive(poor, side);
    turn(poor);
    expect(
      poor.journal.some(
        (item) => item.command.type === 'field' && item.command.pos?.x === keeps[rival].x,
      ),
    ).toBe(true);
    const swap = war();
    for (const owner of sides) holdCaptive(swap, owner);
    turn(swap);
    expect(swap.heroes!.offer).toMatchObject({ by: side, swap: 0 });
    answerAlarm(swap, rival, memory(undefined, false));
    expect(sides.every((owner) => !captain(swap, owner).away)).toBe(true);
    const prisoner = war();
    holdCaptive(prisoner, rival);
    turn(prisoner);
    expect(captain(prisoner, rival).away?.kind).toBe('captive');
    prisoner.keeps[side] = 45;
    captain(prisoner, rival).away = { kind: 'captive', price: 80, since: 0, rescue: 18 };
    turn(prisoner);
    expect(captain(prisoner, rival).away?.kind).toBe('fallen');
  },
);

test.each(styles)('a full %s war, hero orders and legacy replay byte for byte', (style) => {
  const { year } = baseTrial(styles.indexOf(style));
  expect(year.journal.some((row) => row.command.type === 'hero')).toBe(true);
  expect(year.bequest!.lines.some((line) => line.includes('wounded'))).toBe(true);
  const replay = replayYear(JSON.parse(JSON.stringify(recordYear(year))));
  expect(JSON.stringify(replay)).toBe(JSON.stringify(year));
});

test.each([6, 7, 8] as const)('format %i has no hero state or orders', (version) => {
  const year = newYear(17, null, version);
  expect(challenge(year)).toBeTruthy();
  stepYear(year, 90);
  expect(JSON.stringify(year)).not.toMatch(/heroes|banner|cairns|wounds/);
  expect(replayYear(recordYear(year))).toEqual(year);
});
