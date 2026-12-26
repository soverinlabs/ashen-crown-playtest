import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { answerAlarm, memory, playTurn, resolveTurn, senses, styles } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { earn, lord, veteran } from '../src/sim/captains';
import { other } from '../src/sim/data';
import { burnVillage } from '../src/sim/holdings';
import type { Pos, Side } from '../src/sim/types';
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
  type Squad,
  type Stance,
  type Year,
} from '../src/sim/year';
import { requests, roster, supplies, villageCard } from '../src/ui/year-cards';

const war = () => newYear(17, null, 9);
const post = (unit: Squad, pos: Pos) => Object.assign(unit, point(pos), { goal: point(pos) });
const order = (year: Year, units: Squad[], stance: Stance, pos?: Pos) =>
  issue(year, units[0].side, { type: 'field', ids: units.map((unit) => unit.id), stance, pos });
const reward = (year: Year, army: number, side: Side = 'player') =>
  issue(year, side, { type: 'reward', army });
const sway = (year: Year, army: number, side: Side = 'player') =>
  issue(year, side, { type: 'sway', army });

function camp(army = 0) {
  const year = war();
  const own = year.units.filter((unit) => unit.side === 'player' && unit.army === army);
  const foes = year.units.filter((unit) => unit.side === 'enemy' && unit.army === 0);
  year.units = [...own, ...foes];
  for (const unit of own) post(unit, { x: -21, z: 1 });
  return { year, own, foes, leader: year.realms.player.captains![army] };
}

test.each(sides)('%s: paid rewards, cooldowns and being passed over twice', (side) => {
  const year = war();
  const realm = year.realms[side];
  const [bold, careful, proud] = realm.captains!;
  expect(realm.captains!.map((person) => person.loyalty)).toEqual([6, 6, 6]);
  expect(reward(year, -1, side)).toBeTruthy();
  expect(reward(year, 0, side)).toBeNull();
  expect(bold.loyalty).toBe(7);
  expect(realm.gold).toBe(70);
  expect(reward(year, 0, side)).toContain('90s');
  expect(reward(year, 1, side)).toBeNull();
  expect(careful.loyalty).toBe(7);
  expect(proud.loyalty).toBe(5);
  expect(reward(year, 2, side)).toBeNull();
  expect(proud.loyalty).toBe(6);
  expect(realm.gold).toBe(10);
  stepYear(year, 89);
  expect(reward(year, 0, side)).toContain('1s');
  stepYear(year);
  realm.gold = 29;
  expect(reward(year, 0, side)).toContain('30 gold');
  realm.gold = 100;
  expect(reward(year, 0, side)).toBeNull();
  expect(proud.loyalty).toBe(6);
  careful.loyalty = 10;
  expect(reward(year, 1, side)).toBeTruthy();
  expect(realm.gold).toBe(70);
});

test('a fight pays once after thirty seconds, and an even exchange pays nothing', () => {
  for (const tied of [true, false]) {
    const { year, own, foes, leader } = camp();
    post(foes[0], own[0]);
    foes[0].hp = 1;
    if (tied) own[0].hp = 1;
    stepYear(year);
    expect(year.realms.enemy.lost).toBe(1);
    expect(year.realms.player.lost).toBe(Number(tied));
    stepYear(year, 29);
    expect(leader.loyalty).toBe(6);
    stepYear(year);
    expect(leader.loyalty).toBe(tied ? 6 : 7);
    stepYear(year, 30);
    expect(leader.loyalty).toBe(tied ? 6 : 7);
  }
});

test('both promotions and holding a newly sworn court count separately and cap at ten', () => {
  const { year, own, leader } = camp();
  for (let index = 0; index < lord; index++) {
    earn(year, 'player', 0, 'kill');
    if (index === veteran - 1) expect(leader.loyalty).toBe(7);
  }
  expect(leader.loyalty).toBe(8);
  const seat = year.seats[0];
  post(own[0], seat);
  seat.guard = 'player';
  stepYear(year, 3);
  expect(seat.oath).toBe('player');
  expect(leader.loyalty).toBe(9);
  expect(year.realms.player.captains![1].loyalty).toBe(6);
  expect(reward(year, 0)).toBeNull();
  seat.oath = 'neutral';
  stepYear(year);
  expect(leader.loyalty).toBe(10);
});

test('a burned village hurts the claimant, even after they have left', () => {
  const { year, own, leader } = camp(2);
  const site = year.villages![0];
  post(own[0], site);
  stepYear(year, 15);
  expect(site.owner).toBe('player');
  post(own[0], keeps.player);
  burnVillage(year, site);
  expect(leader.loyalty).toBe(5);
  expect(leader.reason).toContain(site.name);
  expect(year.realms.player.captains![0].loyalty).toBe(6);
});

test('hunger needs consecutive seconds, repeats and bottoms out at zero', () => {
  const year = war();
  const realm = year.realms.player;
  realm.mill = realm.food = 0;
  stepYear(year, 29);
  realm.food = 100;
  stepYear(year);
  realm.food = 0;
  stepYear(year, 29);
  expect(realm.captains![0].loyalty).toBe(6);
  stepYear(year, 31);
  expect(realm.captains!.map((person) => person.loyalty)).toEqual([4, 4, 4]);
  realm.captains![1].loyalty = 0;
  stepYear(year, 30);
  expect(realm.captains![1].loyalty).toBe(0);
  expect(year.realms.enemy.captains![0].loyalty).toBe(6);
});

test('Bold needs ninety continuous seconds of Hold with a rival in sight', () => {
  const { year, own, foes, leader } = camp();
  post(foes[0], { x: -8, z: 1 });
  stepYear(year, 45);
  post(foes[0], keeps.enemy);
  stepYear(year);
  post(foes[0], { x: -8, z: 1 });
  stepYear(year, 89);
  expect(leader.loyalty).toBe(6);
  stepYear(year);
  expect(leader.loyalty).toBe(5);
  expect(order(year, own, 'back')).toBeNull();
  stepYear(year);
  expect(leader.holding).toBe(0);
});

test('Careful only objects once per Press order, and only when visibly outnumbered', () => {
  const { year, own, foes, leader } = camp(1);
  year.units = [own[0], own[1], ...foes];
  post(foes[0], own[0]);
  post(foes[1], own[0]);
  post(foes[2], { x: -27, z: 11 });
  expect(order(year, own.slice(0, 2), 'press')).toBeNull();
  expect(leader.loyalty).toBe(6);
  foes[2].moving = true;
  expect(order(year, own.slice(0, 2), 'hold')).toBeNull();
  expect(leader.loyalty).toBe(6);
  expect(order(year, own.slice(0, 2), 'press')).toBeNull();
  expect(leader.loyalty).toBe(5);
});

test('mixed orders delay only wavering squads; refusal is atomic and a reward unlocks Press', () => {
  const year = war();
  const leader = year.realms.player.captains![0];
  const [bold, careful] = [year.units[0], year.units[3]];
  leader.loyalty = 3;
  const pos = { x: -19, z: -4 };
  expect(order(year, [bold, careful], 'press', pos)).toBeNull();
  expect(careful.stance).toBe('press');
  expect(year.news.at(-1)).toMatchObject({
    side: 'player',
    text: expect.stringMatching(/Bran.*3s/),
  });
  pos.x = 7;
  stepYear(year, 2);
  expect(bold.stance).toBe('hold');
  stepYear(year);
  expect(bold.stance).toBe('press');
  expect(bold.goal.x).toBe(-19);
  leader.loyalty = 0;
  const before = structuredClone(year);
  expect(order(year, [careful, bold], 'press')).toMatch(/refuse/);
  expect(year).toStrictEqual(before);
  expect(order(year, [bold], 'hold')).toBeNull();
  stepYear(year, 3);
  expect(bold.stance).toBe('hold');
  expect(reward(year, 0)).toBeNull();
  expect(order(year, [bold], 'press')).toBeNull();
  stepYear(year, 3);
  expect(bold.stance).toBe('press');
});

test.each([19, 21, 59, 61])(
  'losses separated by %i seconds use distinct rolling windows',
  (gap) => {
    const { year, own, leader } = camp();
    const site = year.villages![2];
    year.units.push({ ...own[2], id: 'reinforcement' });
    site.owner = 'player';
    own[0].hp = 0;
    stepYear(year, gap);
    expect(leader.loyalty).toBe(6);
    own[1].hp = 0;
    stepYear(year);
    expect(leader.loyalty).toBe(gap <= 60 ? 5 : 6);
    expect(leader.routed).toBe(gap <= 20 ? 1 : 0);
    if (gap > 20) return;
    expect(own[2].goal).toEqual(point(site));
    expect(own[2].stance).toBe('back');
    for (const side of sides)
      expect(senses(year, side).news.some((item) => /Bran broke/.test(item.text))).toBe(true);
    const before = own[2].x;
    stepYear(year, 14);
    expect(own[2].x).toBeLessThan(before);
    expect(order(year, [own[2]], 'hold')).toContain('fleeing');
    stepYear(year);
    expect(order(year, [own[2]], 'hold')).toBeNull();
  },
);

test.each(['lord', 'keep'])('no rout under the protection of a %s', (protection) => {
  const { year, own, leader } = camp();
  if (protection === 'lord') leader.xp = lord;
  else for (const unit of own) post(unit, { x: keeps.player.x + 9, z: 0 });
  own[0].hp = own[1].hp = 0;
  stepYear(year);
  expect(leader.loyalty).toBe(5);
  expect(leader.routed).toBe(0);
  expect(own[2].stance).toBe('hold');
});

test.each(sides)('%s sees no private mood data, pays only for a visible wavering rival', (side) => {
  const year = war();
  const rival = other(side);
  const realm = year.realms[side];
  const leader = year.realms[rival].captains![0];
  const group = year.units.filter((unit) => unit.side === rival && unit.army === 0);
  const visible = () => senses(year, side).foes[0]?.captain;
  expect(visible()).toBeUndefined();
  expect(sway(year, 0, side)).toContain('sight');
  post(group[0], keeps[side]);
  expect(visible()?.mood).toBe('steady');
  expect(sway(year, 0, side)).toContain('steady');
  leader.loyalty = 0;
  expect(visible()?.mood).toBe('wavering');
  expect(visible()).not.toHaveProperty('loyalty');
  expect(visible()).not.toHaveProperty('reason');
  expect(realm).toMatchObject({ gold: 100, word: 2 });
  for (const [gold, word] of [
    [79, 2],
    [80, 1],
  ]) {
    Object.assign(realm, { gold, word });
    expect(sway(year, 0, side)).toContain('80 gold');
    expect(realm).toMatchObject({ gold, word });
  }
  Object.assign(realm, { gold: 180, word: 4 });
  expect(order(year, group, 'hold')).toBeNull();
  expect(sway(year, 0, side)).toBeNull();
  expect(sway(year, 0, side)).toContain('Already');
  expect(realm).toMatchObject({ gold: 100, word: 2 });
  expect(group.every((unit) => unit.stance === 'back' && !unit.pending)).toBe(true);
  expect(group[0].goal).toEqual(keeps[rival]);
  for (const viewer of sides) expect(senses(year, viewer).news.at(-1)?.text).toContain('swayed');
  expect(reward(year, 0, rival)).toContain('aside');
  expect(issue(year, rival, { type: 'raise', kind: 'levy', army: 0 })).toContain('aside');
  stepYear(year, 119);
  expect(visible()).toBeUndefined();
  expect(order(year, [group[1]], 'hold')).toContain('aside');
  stepYear(year);
  expect(leader.loyalty).toBe(5);
  expect(order(year, [group[1]], 'press')).toBeNull();
});

test.each([undefined, ...styles])(
  '%s rewards before wavering and pays to sway through the referee',
  (style) => {
    const year = war();
    const side = style ? 'player' : 'enemy';
    const rival = other(side);
    const realm = year.realms[side];
    realm.gold = 110;
    realm.captains![1].loyalty = 4;
    year.realms[rival].captains![2].loyalty = 3;
    post(
      year.units.find((unit) => unit.side === rival && unit.army === 2)!,
      keeps[side],
    );
    resolveTurn(year, side, [], memory(style, false));
    expect(year.journal.slice(0, 2).map((row) => row.command)).toEqual([
      { type: 'sway', army: 2 },
      { type: 'reward', army: 1 },
    ]);
    expect(realm).toMatchObject({ gold: 0, word: 0 });
    expect(year.realms[rival].captains![2].asideUntil).toBe(120);
  },
);

test.each([undefined, ...styles])(
  '%s protects a wounded army and avoids crossing all three natures',
  (style) => {
    const { year, own, foes, leader } = camp(1);
    year.units = [own[0], own[1], ...foes];
    for (const foe of foes) post(foe, own[0]);
    const leaders = year.realms.player.captains!;
    leaders[2].overlooked = 1;
    leader.loyalty = 4;
    const book = memory(style, false);
    resolveTurn(
      year,
      'player',
      [
        {
          id: 'push',
          who: 'everyone',
          do: 'attack',
          army: 1,
          start: { fact: 'now' },
          until: { fact: 'done' },
          ifFail: 'skip',
          ids: [own[0].id],
          pos: point(foes[0]),
        },
      ],
      book,
    );
    expect(leaders[2].loyalty).toBe(7);
    expect(leader.loyalty).toBe(4);
    expect(own[0].stance).toBe('hold');
    own[0].hp = 10;
    resolveTurn(year, 'player', [], book);
    expect(own[0].stance).toBe('back');
    const bold = camp();
    post(bold.foes[0], { x: -8, z: 1 });
    stepYear(bold.year, 75);
    resolveTurn(bold.year, 'player', [], memory(style, false));
    expect(bold.own[0].stance).toBe('press');
  },
);

test.each([178, 511])(
  'the browser opening earns a visible sway at %is and replays the mixed journal in order',
  (until) => {
    const year = war();
    const book = memory(undefined, false);
    expect(reward(year, 0)).toBeNull();
    for (const army of [0, 2, 1]) {
      const group = year.units.filter((unit) => unit.side === 'player' && unit.army === army);
      expect(order(year, group, 'hold', year.seats[army === 1 ? 2 : 4])).toBeNull();
    }
    for (let tick = 0; tick < until; tick++) {
      if (tick % 15 === 0) playTurn(year, 'enemy', book);
      stepYear(year);
      answerAlarm(year, 'enemy', book);
      if (year.tick === 58)
        expect(senses(year, 'player').foes[0].captain).toMatchObject({
          name: 'Valen',
          mood: 'steady',
        });
    }
    expect(
      senses(year, 'player').foes.find((unit) => unit.captain?.army === 2)?.captain,
    ).toMatchObject({ name: 'Valen', mood: 'wavering', fleeing: false });
    expect(sway(year, 2)).toBeNull();
    stepYear(year, 120);
    expect(year.realms.enemy.captains![2].loyalty).toBe(5);
    expect(JSON.stringify(replayYear(JSON.parse(JSON.stringify(recordYear(year)))))).toBe(
      JSON.stringify(year),
    );
  },
);

test('cards show the last change, cooldown, refusal, sight and whole amounts', () => {
  const { year, foes, leader } = camp();
  reward(year, 0);
  const cards = () => roster(senses(year, 'player'), 0, []);
  expect(cards()).toMatch(/meter.*steady/s);
  expect(cards()).toMatch(/Rewarded.*30 gold · 90s/s);
  leader.loyalty = 0;
  expect(cards()).toContain('refusing');
  year.realms.player.food = 79.9;
  year.villages![0].level = 2;
  const info = senses(year, 'player');
  expect(supplies(info, '')).toContain('Food · 79/');
  expect(villageCard(info, info.villages![0], [], 0)).not.toContain('7.5');
  expect(requests(info, undefined)).not.toContain('Sway');
  year.realms.enemy.captains![0].loyalty = 3;
  post(foes[0], keeps.player);
  expect(requests(senses(year, 'player'), undefined)).toContain('Sway Rusk');
});

test.each([1, 12, 37, 58])('loyalty war %i replays byte for byte', (index) => {
  const { year } = baseTrial(index);
  const record = JSON.parse(JSON.stringify(recordYear(year)));
  expect(JSON.stringify(replayYear(record))).toBe(JSON.stringify(year));
});

test.each([
  [6, 'd8cc18346e206f9aa44ca1f5c1037279ef5385792976d69ae9e404d33667b0e1'],
  [7, '4ed5d18f2ecbb6a8d6da83aab09dfa0c932743cc9bde5a204831d1fa7091828e'],
  [8, '34d9a2097c7931ea254ed0c394724ff7f48c24163e2901e22662a2260ab7462d'],
] as const)('format %i retains its pre-base policy, state, orders and sight', (version, digest) => {
  const year = newYear(47, null, version);
  expect(reward(year, 0)).toBeTruthy();
  expect(sway(year, 0)).toBeTruthy();
  issue(year, 'player', { type: 'raise', kind: 'kiln', army: 1 });
  const book = memory(undefined, false);
  while (!year.winner && year.tick < THAW) {
    playTurn(year, 'enemy', book);
    stepYear(year, 15);
  }
  const json = JSON.stringify([year, recordYear(year), senses(year, 'player')]);
  expect(json).not.toMatch(/loyalty|asideUntil|routUntil|pending/);
  expect(createHash('sha256').update(json).digest('hex')).toBe(digest);
});
