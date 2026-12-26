import { expect, test, vi } from 'vitest';
import { senses } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { earn, fieldXP, lord, veteran } from '../src/sim/captains';
import { newYear, recordYear, replayYear, sides, stepYear } from '../src/sim/year';
import { warDate, warLength } from '../src/ui/year-chronicle';
import { ledgerPage } from '../src/ui/year-ledgers';
import { lessonQueue, lessons } from '../src/ui/year-lessons';
import { warReport } from '../src/ui/year-report';

test('a recorded keep victory reproduces every timeline category, both charts and all six fates', () => {
  const { year } = baseTrial(143);
  expect([year.winner, year.end]).toEqual(['enemy', 'keep']);
  const recording = JSON.parse(JSON.stringify(recordYear(year)));
  const report = warReport(year);
  expect(warLength({ legacy: year.bequest! })).toBe('22:34');
  expect(warReport(replayYear(recording))).toEqual(report);
  expect(report.marks.map((mark) => mark.tick)).toEqual(
    report.marks.map((mark) => mark.tick).sort((left, right) => left - right),
  );
  for (const [tick, kind, line] of [
    [1314, 'claim', 'Veyra claimed Fenacre.'],
    [1352, 'raid', 'Veyra raided Ryefold: 14 gold, 10 food. Burned for 60s.'],
    [900, 'building', 'Veyra · Moth loft finished.'],
    [1351, 'oath', 'Elderfen: Veyra → You'],
    [1231, 'bargain', 'Veyra accepted the share. I lead at Redreach. You can keep Highmere.'],
    [1246, 'breach', 'You broke the share at Redreach: −1 Word.'],
    [127, 'rout', 'Valen broke! Falling back for 15s.'],
    [1110, 'spy', 'Veyra · Spy caught. Lost 1 Word and exposed our stores.'],
    [
      1290,
      'world',
      'Caravan: Elderfen → Highmere in 30s. Stay within 6 to escort. Press within 4 for 17s to plunder; guards fight back.',
    ],
    [180, 'hero', 'Nessa refused Rusk’s challenge. −1 Word.'],
    [106, 'deed', 'Valen · Won a duel against Tove · +3 XP'],
    [596, 'deed', 'Nessa · Found the Dawn shard · +3 XP'],
  ] as const)
    expect(report.marks).toContainEqual({ tick, kind, text: line });
  expect(report.villages[0]).toEqual({ tick: 0, player: 0, enemy: 0 });
  expect(report.villages[3]).toEqual({ tick: 45, player: 2, enemy: 2 });
  expect(report.villages.at(-1)).toEqual({ tick: 1354, player: 2, enemy: 6 });
  expect(report.strength[0]).toEqual({ tick: 0, player: 900, enemy: 900 });
  expect(report.strength[2]).toEqual({ tick: 30, player: 1100, enemy: 1100 });
  expect(report.strength.at(-1)).toEqual({
    tick: 1354,
    player: expect.closeTo(726.8, 8),
    enemy: expect.closeTo(825, 8),
  });
  expect(report.decisions).toEqual([
    '9:46 · Oath margin swung 4 toward you in 30s.',
    '17:41 · Near Glasscourt, you lost 4 squads and Veyra lost 1 squad.',
    '20:46 · You broke the share at Redreach: −1 Word.',
  ]);
  expect(report.captains.map((captain) => captain.name)).toEqual([
    'Bran',
    'Nessa',
    'Tove',
    'Rusk',
    'Edda',
    'Valen',
  ]);
  expect(report.captains[0]).toEqual({
    side: 'player',
    name: 'Bran',
    rank: 'Veteran',
    trait: 'Steward',
    loyalty: 6,
    deed: '2:00 · Won the oath of Redreach',
  });
  expect(report.captains[1]).toEqual({
    side: 'player',
    name: 'Nessa',
    rank: 'Veteran',
    trait: 'Steward',
    loyalty: 8,
    deed: '9:46 · Won the oath of Glasscourt',
  });
  expect(report.captains[2]).toEqual({
    side: 'player',
    name: 'Tove',
    rank: 'Captain',
    trait: 'Proud',
    loyalty: 7,
    deed: '8:50 · Found the Dusk shard',
  });
  expect(report.captains[3]).toEqual({
    side: 'enemy',
    name: 'Rusk',
    rank: 'Veteran',
    trait: 'Steward',
    loyalty: 7,
    deed: '2:00 · Won the oath of Highmere',
  });
  expect(report.captains[4]).toEqual({
    side: 'enemy',
    name: 'Edda',
    rank: 'Captain',
    trait: 'Watchful',
    loyalty: 5,
    deed: '10:10 · Found the Night shard',
  });
  expect(report.captains[5]).toEqual({
    side: 'enemy',
    name: 'Valen',
    rank: 'Veteran',
    trait: 'Raider',
    loyalty: 10,
    deed: '1:46 · Won a duel against Tove',
  });
});

test('no battle or breach produces no invented turning points', () => {
  const year = newYear(17, null, 9);
  year.keeps.enemy = 0;
  const report = warReport(stepYear(year));
  expect(report.marks).toEqual([]);
  expect(report.decisions.every((line) => line.startsWith('No '))).toBe(true);
  expect(report.captains.every((leader) => leader.deed === 'No deed recorded')).toBe(true);
});

test('all fifteen lessons wait through the crossing, show once and stay dismissed across wars', () => {
  const device = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => device.get(key),
    setItem: (key: string, value: string) => device.set(key, value),
  });
  try {
    const queue = lessonQueue();
    const topics = Object.keys(lessons) as (keyof typeof lessons)[];
    expect(topics).toHaveLength(15);
    for (const topic of topics) {
      queue.offer(topic);
      queue.offer(topic);
      expect(queue.next(true)).toBeUndefined();
    }
    expect(device.size).toBe(0);
    for (const topic of topics) {
      expect(queue.next(false)).toBe(topic);
      expect(lessons[topic]).toHaveLength(2);
      queue.offer(topic);
    }
    expect(queue.next(false)).toBeUndefined();
    const later = lessonQueue();
    for (const topic of topics) later.offer(topic);
    expect(later.next(false)).toBeUndefined();
    expect(device.size).toBe(15);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('ledger receipts roll off after a minute, and the date uses local time', () => {
  const year = newYear(17, null, 9);
  stepYear(year, 60);
  const page = () => ledgerPage('Realm', senses(year, 'player'), year.facts!);
  expect(page()).toContain('+84');
  expect(page()).toContain('-108');
  stepYear(year, 5);
  expect(page()).toContain('+84');
  expect(warDate(new Date(2026, 11, 17, 20, 41, 27).toISOString())).toBe('Thu 17 Dec · 8:41 pm');
});

test('matching court memories merge, zero changes vanish, and Lord benefits and succession need fresh XP', () => {
  const year = newYear(17, null, 9);
  for (const side of sides) for (let index = 0; index < lord; index++) earn(year, side, 0, 'kill');
  year.keeps.enemy = 0;
  const legacy = stepYear(year).bequest!;
  for (const court of Object.values(legacy.courts)) court.enemy.tribute = 1;
  legacy.courts.elderfen.player.defended = 1;
  legacy.courts.saltmere.player.defended = 1;
  const returning = newYear(17, null, 9, { legacy });
  expect(returning.news[0].text).toMatch(/Elderfen and Saltmere.*defended a village \(\+1\)/);
  expect(returning.news.some((line) => line.text.includes('tribute'))).toBe(false);
  for (const side of sides) {
    const leader = returning.realms[side].captains![0];
    expect(leader.xp).toBe(lord);
    expect(fieldXP(leader)).toBe(0);
    const army = returning.units.filter((unit) => unit.side === side && unit.army === 0);
    for (const unit of army) Object.assign(unit, { x: side === 'player' ? -20 : 20, z: 0 });
    army[0].hp = army[1].hp = 0;
  }
  stepYear(returning);
  for (const side of sides) expect(returning.realms[side].captains![0].routed).toBe(1);
  for (let index = 0; index < lord; index++) earn(returning, 'player', 0, 'kill');
  returning.keeps.enemy = 0;
  const successor = newYear(17, null, 9, { legacy: stepYear(returning).bequest });
  expect(successor.realms.player.captains![0].xp).toBe(lord);
  expect(successor.realms.enemy.captains![0].xp).toBe(veteran);
});
