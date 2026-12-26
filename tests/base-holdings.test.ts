import { expect, test } from 'vitest';
import { memory, senses, styles, think } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { distance } from '../src/sim/data';
import { villages } from '../src/sim/holdings';
import { commands, villageCard } from '../src/ui/year-cards';
import {
  BASE_VERSION,
  issue,
  keeps,
  march,
  newYear,
  point,
  recordYear,
  replayYear,
  river,
  SEASON,
  sides,
  stepYear,
  YEAR_VERSION,
} from '../src/sim/year';

function camp() {
  const year = newYear(17, null, BASE_VERSION);
  const site = year.villages![0];
  const [ours, theirs] = [year.units[0], year.units[9]];
  Object.assign(ours, point(site), { goal: point(site) });
  year.units = [ours];
  const build = { type: 'build', work: 'improve', place: site.id } as const;
  return { year, site, ours, theirs, realm: year.realms.player, build };
}

test('ten separated villages have foot routes from both keeps and mirrored distances', () => {
  const { year, ours } = camp();
  expect(villages).toHaveLength(10);
  expect(new Set(villages.map((site) => site.id)).size).toBe(10);
  for (const seat of year.seats)
    expect(villages.filter((site) => site.region === seat.id)).toHaveLength(2);
  for (const kind of ['farm', 'wood', 'quarry'])
    expect(villages.filter((site) => site.kind === kind)).toHaveLength(kind === 'farm' ? 4 : 3);
  for (const site of villages) {
    expect(river(site)).toBe(false);
    expect(villages.some((other) => other.x === -site.x && other.z === -site.z)).toBe(true);
    for (const other of [...villages, ...year.seats, ...Object.values(keeps)])
      if (other !== site) expect(distance(site, other)).toBeGreaterThanOrEqual(8);
    for (const side of sides) {
      const walker = { ...ours, ...keeps[side], side };
      for (let tick = 1; tick < SEASON && distance(walker, site); tick++)
        Object.assign(walker, march(walker, site, tick, BASE_VERSION));
      expect(point(walker)).toEqual(point(site));
    }
  }
});

test('only a continuous, uncontested 15s within 4.5 claims a neutral village', () => {
  const { year, site, ours, theirs } = camp();
  ours.x = ours.goal.x = site.x + 4.51;
  stepYear(year);
  expect(site.seconds).toBe(0);
  ours.x = ours.goal.x = site.x + 4.5;
  stepYear(year, 14);
  expect(site).toMatchObject({ taking: 'player', owner: 'neutral', seconds: 14 });
  Object.assign(theirs, point(site), { goal: point(site) });
  year.units.push(theirs);
  stepYear(year);
  expect(site).toMatchObject({ taking: 'neutral', seconds: 0 });
  year.units.pop();
  stepYear(year, 14);
  expect(site.owner).toBe('neutral');
  stepYear(year);
  expect(site).toMatchObject({ owner: 'player', taking: 'neutral', seconds: 0 });
  expect(year.news.at(-1)?.text).toContain(`claimed ${site.name}`);
});

test('hold an enemy village for 25 seconds to take it intact', () => {
  const { year, site } = camp();
  site.owner = 'enemy';
  stepYear(year, 24);
  expect(site).toMatchObject({ owner: 'enemy', seconds: 24 });
  stepYear(year);
  expect(site).toMatchObject({ owner: 'player', burnedUntil: 0 });
  expect(year.news.at(-1)?.text).toContain('Veyra lost');
});

test('every fifteenth second pays the seasonal yield plus exactly half at level two', () => {
  for (const [tick, farm] of [
    [15, 6],
    [SEASON, 10],
    [2 * SEASON, 3],
  ]) {
    for (const level of [1, 2] as const) {
      const { year, realm } = camp();
      year.units = [];
      year.tick = tick - 2;
      realm.mill = 0;
      for (const site of year.villages!.slice(0, 3)) {
        site.owner = 'player';
        site.level = level;
      }
      stepYear(year);
      expect(realm).toMatchObject({ food: 110, timber: 30, stone: 20 });
      stepYear(year);
      const multiplier = level === 1 ? 1 : 1.5;
      expect(realm).toMatchObject({
        food: 110 + farm * multiplier,
        timber: 30 + 5 * multiplier,
        stone: 20 + 4 * multiplier,
      });
      Object.assign(realm, { food: 399, timber: 299, stone: 299 });
      stepYear(year, 15);
      expect(realm).toMatchObject({ food: 400, timber: 300, stone: 300 });
    }
  }
});

test('Press needs ten uninterrupted seconds without defenders; a raid locks out both sides for a minute', () => {
  const { year, site, ours, theirs, realm, build } = camp();
  site.owner = 'enemy';
  ours.stance = 'press';
  stepYear(year, 9);
  expect(site.raidSeconds).toBe(9);
  Object.assign(theirs, point(site), { goal: point(site) });
  year.units.push(theirs);
  stepYear(year);
  expect(site).toMatchObject({ seconds: 0, raidSeconds: 0 });
  year.units.pop();
  stepYear(year, 9);
  expect(site.owner).toBe('enemy');
  const victim = year.realms.enemy;
  expect(victim.timber).toBe(35);
  stepYear(year);
  expect(site).toMatchObject({ owner: 'neutral', burnedUntil: 80, seconds: 0 });
  expect(realm).toMatchObject({ gold: 148, timber: 40 });
  expect(victim).toMatchObject({ gold: 108, timber: 25 });
  for (const side of sides)
    expect(senses(year, side).news.at(-1)?.text).toContain(`raided ${site.name}`);
  expect(issue(year, 'player', build)).toMatch(/Burned/);
  stepYear(year, 30);
  year.units = [theirs];
  stepYear(year, 30);
  expect(site).toMatchObject({ owner: 'neutral', seconds: 0 });
  expect(victim.timber).toBe(25);
  expect(realm.timber).toBe(40);
  stepYear(year, 15);
  expect(site.owner).toBe('enemy');
});

test('switching off Press loses raid progress and loot cannot create supplies or overfill stores', () => {
  const { year, site, ours, realm } = camp();
  site.owner = 'enemy';
  ours.stance = 'press';
  stepYear(year, 5);
  ours.stance = 'hold';
  stepYear(year);
  expect(site.raidSeconds).toBe(0);
  ours.stance = 'press';
  stepYear(year, 9);
  Object.assign(year.realms.enemy, { gold: 3, timber: 8 });
  realm.timber = 298;
  stepYear(year);
  expect(realm).toMatchObject({ gold: 124, timber: 300 });
  expect(year.realms.enemy).toMatchObject({ gold: 0, timber: 6 });
});

test('build is validated before charging and a village can be improved only once', () => {
  const { year, site, realm, build } = camp();
  expect(issue(year, 'player', build)).toBeTruthy();
  expect(issue(year, 'player', { ...build, place: 'redreach' })).toBeTruthy();
  site.owner = 'player';
  expect(issue(year, 'enemy', build)).toBeTruthy();
  realm.stone = 14;
  expect(issue(year, 'player', build)).toMatch(/stone/);
  expect(realm.timber).toBe(30);
  Object.assign(realm, { timber: 29, stone: 20 });
  expect(issue(year, 'player', build)).toMatch(/timber/);
  expect(year.journal).toHaveLength(0);
  realm.timber = 30;
  expect(issue(year, 'player', build)).toBeNull();
  expect(site.level).toBe(2);
  expect(realm).toMatchObject({ timber: 0, stone: 5 });
  expect(issue(year, 'player', build)).toMatch(/Already/);
  expect(year.journal).toHaveLength(1);
});

test.each([
  ['warden', 0, 8],
  ['kiln', 10, 4],
  ['moth', 12, 0],
  ['commander', 0, 0],
] as const)('%s recruitment requires the whole price', (kind, timber, stone) => {
  const { year, realm } = camp();
  const order = { type: 'raise', kind, army: 0 } as const;
  if (kind === 'kiln') realm.keep!.built.push('kilnYard');
  if (kind === 'moth') realm.keep!.built.push('mothLoft');
  for (const resource of ['stone', 'timber'] as const) {
    const cost = resource === 'stone' ? stone : timber;
    if (!cost) continue;
    const before = realm[resource];
    realm[resource] = cost - 1;
    expect(issue(year, 'player', order)).toContain(resource);
    realm[resource] = before;
  }
  expect(issue(year, 'player', order)).toBeNull();
  expect(realm).toMatchObject({ gold: 60, food: 90, timber: 30 - timber, stone: 20 - stone });
});

test('both policies see public ownership but not a hidden approach', () => {
  for (const side of sides) {
    const year = newYear(17, null, BASE_VERSION);
    const site = year.villages![side === 'player' ? 8 : 0];
    const before = senses(year, side);
    site.taking = side === 'player' ? 'enemy' : 'player';
    site.seconds = 8;
    const after = senses(year, side);
    expect(after).toEqual(before);
    expect(think(after, memory())).toEqual(think(before, memory()));
  }
});

test('the card explains blocked improvements and the recruit menu shows material prices', () => {
  const { year, site, realm } = camp();
  site.owner = 'player';
  realm.timber = 5;
  const info = senses(year, 'player');
  const card = villageCard(info, info.villages![0], []);
  expect(card).toContain('data-act="improve" disabled');
  expect(card).toContain('You need 30 timber.');
  const menu = commands(info, 0, [], true);
  expect(menu).toContain('10 timber + 4 stone');
  expect(menu).toContain('8 stone');
  expect(menu).toContain('12 timber');
  expect(menu).toContain('data-raise="moth" disabled');
});

test('Veyra and each persona guard a threatened farm and Press an exposed wood', () => {
  const year = newYear(17, null, BASE_VERSION);
  year.tick = 300;
  const sites = year.villages!;
  const farm = sites.find((site) => site.id === 'goldwold')!;
  const wood = sites.find((site) => site.id === 'alderholt')!;
  for (const site of sites) site.burnedUntil = 350;
  farm.burnedUntil = wood.burnedUntil = 0;
  farm.owner = 'enemy';
  wood.owner = 'player';
  Object.assign(year.units[0], point(farm));
  Object.assign(year.units[9], { x: farm.x + 6, z: farm.z });
  for (const style of [undefined, ...styles]) {
    const plans = think(senses(year, 'enemy'), memory(style, false));
    expect(plans).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ do: 'hold', place: farm.id }),
        expect.objectContaining({ do: 'improve', place: farm.id }),
        expect.objectContaining({ do: 'attack', place: wood.id }),
      ]),
    );
  }
});

test('five format 9 persona wars replay exactly from JSON, including builds', () => {
  for (let index = 0; index < 5; index++) {
    const { year } = baseTrial(index);
    expect(year.version).toBe(9);
    expect(year.winner).toBeTruthy();
    expect(year.journal.some(({ command }) => command.type === 'build')).toBe(true);
    expect(replayYear(JSON.parse(JSON.stringify(recordYear(year))))).toStrictEqual(year);
  }
}, 20000);

test('format 8 remains the default with no village or material fields', () => {
  const year = newYear();
  expect(YEAR_VERSION).toBe(8);
  expect(year).toStrictEqual(newYear(17, null, 8));
  expect(
    issue(year, 'player', { type: 'build', work: 'improve', place: villages[0].id }),
  ).toBeTruthy();
  expect(issue(year, 'player', { type: 'raise', army: 0, kind: 'kiln' })).toBeNull();
  stepYear(year, 90);
  expect(JSON.stringify([year, recordYear(year), senses(year, 'enemy')])).not.toMatch(
    /"(villages|builds|timber|stone|burnedUntil|raidSeconds)":/,
  );
});
