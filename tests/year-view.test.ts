import { expect, test } from 'vitest';
import { OrthographicCamera, Vector3 } from 'three';
import { senses } from '../src/brain';
import {
  finalCouncil,
  issue,
  newYear,
  recallYear,
  recordYear,
  replayYear,
  stepYear,
  THAW,
  WALL,
} from '../src/sim/year';
import {
  fieldAdvice,
  fightReport,
  springAdvice,
  townProgress,
  travel,
  veyraLine,
  voteNews,
} from '../src/ui/year-advice';
import { ceremony, commands, requests } from '../src/ui/year-cards';
import { height, pickGround, project, spreadRanks } from '../src/view/year-camera';

test('crowded formations separate on screen without moving referee positions', () => {
  const anchors = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 200, y: 150 },
  ];
  const original = structuredClone(anchors);
  const close = spreadRanks(anchors, true);
  expect(anchors).toEqual(original);
  expect(close[2]).toEqual(anchors[2]);
  expect(close[1].x - close[0].x).toBeGreaterThanOrEqual(46);
  expect(spreadRanks(anchors, false)[1].x).toBeLessThan(close[1].x);
  expect(spreadRanks(anchors, true)).toEqual(close);
});

test('twelve ranks sharing one gate have room for their silhouettes and health bars', () => {
  const ranks = spreadRanks(Array(12).fill({ x: 0, y: 0 }), true);
  for (const [index, rank] of ranks.entries()) {
    expect(Math.hypot(rank.x, rank.y)).toBeLessThanOrEqual(81);
    for (const other of ranks.slice(index + 1))
      expect(Math.hypot(rank.x - other.x, rank.y - other.y)).toBeGreaterThan(40);
  }
});

test('the fight button and the hint follow the same threatened squad, using only visible foes', () => {
  const year = newYear(0);
  const view = () => senses(year, 'player');
  expect(fightReport(view(), [])).toBeUndefined();
  const tove = year.units[6];
  const selected = [tove.id];
  year.units[0].hit = tove.hit = year.tick;
  const hidden = year.units[9];
  hidden.kind = 'commander';
  const quiet = fightReport(view(), selected)!;
  expect(quiet.pos).toMatchObject({ id: tove.id });
  expect(quiet.text).not.toContain('Lancers');
  hidden.x -= 6;
  expect(fightReport(view(), selected)).toEqual(quiet);
  hidden.x = tove.x + 4;
  hidden.z = tove.z;
  const fight = fightReport(view(), selected)!;
  expect(fight.text).toContain('Their Lancers beat our Moths');
  expect(fight.label).toMatch(/Tove .*against 1 in sight/);
  expect(requests(view(), fight)).toContain(fight.label);
  tove.hp = 32;
  expect(fightReport(view(), selected)?.text).toContain('Press F twice');
  expect(issue(year, 'player', { type: 'field', ids: selected, stance: 'back' })).toBeNull();
  expect(fightReport(view(), selected)?.text).toContain('Press F to fall back');
  expect(issue(year, 'player', { type: 'field', ids: selected, stance: 'back' })).toBeNull();
  expect(fightReport(view(), selected)?.text).toContain('fighting their way home');
});

test('a full store warns before accepting aid, and Veyra knows how many towns hold out', () => {
  const before = senses(newYear(), 'player');
  const after = structuredClone(before);
  after.tick = 480;
  after.fear = 'player';
  after.realm.aid = 'redreach';
  for (const seat of after.seats.slice(1)) seat.oath = 'enemy';
  expect(veyraLine(before, after, 420)).toContain('Four stand with me. Only Redreach');
  after.seats[0].oath = 'enemy';
  expect(veyraLine(before, after, 420)).toContain('All five');
  after.realm.food = 400;
  after.realm.gold = 500;
  expect(requests(after, undefined)).toContain('make room');
  expect(fieldAdvice(after).text).toContain('recruit');
  after.realm.gold -= 55;
  after.realm.food -= 55;
  expect(requests(after, undefined)).not.toContain('make room');
  const gates = structuredClone(before);
  gates.rivalKeep = WALL;
  const damage = structuredClone(gates);
  damage.rivalKeep = WALL - 1;
  expect(veyraLine(gates, damage, -60)).toContain('walls');
  damage.rivalKeep = null;
  expect(veyraLine(gates, damage, -60)).toBe('');
});

test('Veyra reacts to a public broken promise, a surprise and the seasons, never twice a minute', () => {
  const year = newYear();
  const view = () => senses(year, 'player');
  expect(issue(year, 'player', { type: 'court', place: 'redreach', deal: 'pledge' })).toBeNull();
  year.realms.player.food = 0;
  stepYear(year, 29);
  const promised = view();
  stepYear(year);
  expect(senses(year, 'enemy').news.some((item) => item.text.includes('Redreach'))).toBe(true);
  expect(veyraLine(promised, view(), -60)).toContain('Redreach');
  stepYear(year, 449);
  const spring = view();
  stepYear(year);
  expect(veyraLine(spring, view(), 420)).toContain('flood');
  expect(veyraLine(spring, view(), 421)).toBe('');
  stepYear(year, 479);
  const summer = view();
  stepYear(year);
  expect(veyraLine(summer, view(), 480)).toContain('ice');
  const before = view();
  const after = view();
  before.seats[2].oath = 'enemy';
  after.seats[2].oath = 'player';
  after.tick++;
  expect(veyraLine(before, after, 900)).toContain('Glasscourt');
  after.fear = 'player';
  expect(veyraLine(before, after, 900)).toContain('Three');
});

test('a hearing without a deed and a first rival pledge leave dated memories', () => {
  const year = newYear();
  stepYear(year, 12);
  expect(issue(year, 'player', { type: 'court', place: 'redreach', deal: 'gift' })).toBeNull();
  expect(issue(year, 'enemy', { type: 'court', place: 'glasscourt', deal: 'pledge' })).toBeNull();
  stepYear(year, THAW);
  const council = finalCouncil(year);
  expect(council.speeches[0]).toContain('0:12 I heard you in Redreach');
  expect(council.speeches[0]).toContain('patrol');
  expect(council.offers[0].text).toContain('Redreach heard you at 0:12');
  expect(council.offers[1].text).toContain('Tove finished with 3 squads');
  expect(council.offers[2].text).toContain('0:12 Veyra first pledged grain to Glasscourt');
  expect(finalCouncil(replayYear(recordYear(year)))).toStrictEqual(council);
});

test('hill and town picking invert the title camera as well as the painted map', () => {
  const camera = new OrthographicCamera(-50, 50, 35, -35, 0.1, 250);
  camera.position.set(19, 50, 50);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  for (const position of [
    ...newYear().seats,
    { x: -23, z: -5 },
    { x: 21, z: 7 },
    { x: 0, z: 14 },
  ]) {
    const rise = height(position.x, position.z);
    const pixel = new Vector3(position.x, rise, position.z).project(camera);
    for (const board of [false, true]) {
      const screen = project(position, board, rise);
      if (!board) {
        expect(screen.x).toBeCloseTo(pixel.x * 700, 6);
        expect(screen.y).toBeCloseTo(-pixel.y * 490, 6);
      }
      const hit = pickGround(screen.x, screen.y, board);
      expect(hit.x).toBeCloseTo(position.x, 3);
      expect(hit.z).toBeCloseTo(position.z, 3);
    }
  }
});

test('spring directions track deeds and simultaneous judgments, not just elapsed time', () => {
  const year = newYear();
  const view = () => senses(year, 'player');
  expect(travel(59)).toBe('about a minute');
  expect(springAdvice(view(), -1, '', false).text).toContain('Bran');
  expect(springAdvice(view(), 0, '', false).text).toContain('Redreach');
  const ids = year.units.slice(0, 3).map((unit) => unit.id);
  expect(
    issue(year, 'player', { type: 'field', stance: 'hold', ids, pos: year.seats[0] }),
  ).toBeNull();
  stepYear(year, 38);
  expect(townProgress(view(), view().seats[0])).toContain('Patrol');
  expect(commands(view(), 0, ids, false)).toContain('Leave one guard');
  stepYear(year, 7);
  expect(townProgress(view(), view().seats[0])).toBe('Vote 2:00');
  expect(springAdvice(view(), 0, '', true).text).toContain('Elderfen');
  const before = view();
  stepYear(year, 75);
  const after = view();
  after.seats[4].oath = 'enemy';
  expect(voteNews(before, after)).toMatch(/Redreach chose you freely.*Highmere chose Veyra/);
  expect(veyraLine(before, after, 60)).toContain('oath');
  expect(veyraLine(before, after, 61)).toBe('');
});

test('a recorded vote remembers the delivery, the lead and three playable legacies', () => {
  const year = newYear();
  expect(() => finalCouncil(year)).toThrow();
  expect(issue(year, 'player', { type: 'court', place: 'elderfen', deal: 'pledge' })).toBeNull();
  stepYear(year, THAW);
  const result = finalCouncil(year);
  expect(result.speeches[1]).toContain('0:30 in Elderfen, you sent me 30 food with 86 left');
  expect(result.moment?.tick).toBe(300);
  expect(recallYear(year, 299).seats[1].oath).toBe('neutral');
  expect(recallYear(year, 300).seats[1].oath).toBe('player');
  const compare = (tick: number) =>
    ceremony(senses(year, 'player'), 5, null, result, senses(recallYear(year, tick), 'player'));
  expect(compare(299)).toContain('No oath · You 0 · Veyra 0');
  expect(compare(300)).toContain('You · By choice · You 1 · Veyra 0');
  expect(year.tick).toBe(THAW);
  expect(finalCouncil(replayYear(recordYear(year)))).toStrictEqual(result);
  expect(result.offers.map((choice) => choice.id)).toEqual(['elderfen', 'training', 'seal']);
  expect(ceremony(senses(year, 'player'), 5, null, result)).toContain('Veyra’s seal');
  for (const { id } of result.offers) {
    const next = newYear(21, id);
    expect(issue(next, 'player', { type: 'field', ids: ['player6'], stance: 'back' })).toBeNull();
    expect(next.units[6].stance).toBe(id === 'training' ? 'back' : 'hold');
    expect(next.seats[1].favor).toBe(id === 'elderfen' ? 3 : 0);
    expect(next.realms.player.word).toBe(id === 'seal' ? 4 : 2);
    expect(replayYear(recordYear(next))).toStrictEqual(next);
  }
});

test('the coronation names the actual tiebreak after Word', () => {
  const year = newYear();
  year.tick = THAW - 1;
  year.keeps.player--;
  stepYear(year);
  expect(year.winner).toBe('enemy');
  expect(finalCouncil(year).cause).toContain('Keep health');
  const equal = newYear();
  stepYear(equal, THAW);
  expect(finalCouncil(equal).cause).toContain('drew lots');
  expect(finalCouncil(equal).moment).toBeNull();
});

test('harvest relief buys favor, not the deed, on both sides', () => {
  for (const side of ['player', 'enemy'] as const) {
    const year = newYear();
    const send = () => issue(year, side, { type: 'court', place: 'elderfen', deal: 'relief' });
    expect(send()).toBeNull();
    expect(year.realms[side].food).toBe(30);
    expect(send()).toBeTruthy();
    expect(year.seats[1].favor).toBe(side === 'player' ? 3 : -3);
    stepYear(year, 300);
    expect(year.seats[1].hearings[side].proof).toBe('');
    expect(year.seats[1].oath).toBe('neutral');
    expect(replayYear(recordYear(year))).toStrictEqual(year);
  }
});

test('late advice protects promised food, checks actual shelter and explains a tied thaw', () => {
  const view = senses(newYear(), 'player');
  view.tick = 600;
  view.seats[0].hearings.player.proof = 'patrol kept the road safe';
  view.seats[0].favor = 2;
  expect(fieldAdvice(view).text).toContain('Redreach needs 2 more favor');
  view.realm.food = 109;
  view.realm.promise = { place: 'elderfen', due: 620 };
  expect(fieldAdvice(view).text).not.toContain('Share the harvest');
  view.realm.promise = null;
  view.tick = 1000;
  const squad = view.own[0];
  squad.hp = 32;
  squad.x = view.seats[0].x;
  squad.z = view.seats[0].z;
  expect(fieldAdvice(view).text).toContain('Bran');
  view.seats[0].oath = 'player';
  expect(fieldAdvice(view).text).not.toContain('cold');
  view.seats[1].oath = 'enemy';
  view.tick = THAW - 15;
  view.word = 5;
  expect(fieldAdvice(view).text).toContain('Veyra leads on Word');
});
