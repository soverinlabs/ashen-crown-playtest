import { expect, test } from 'vitest';
import { advance, beforeWarning, finishRollout, rollout, war } from '../scripts/events-war';
import { bestEvent, candidates, chooseEvent, publicWar } from '../src/brain/events/choose';
import { eventLine, parseEvent } from '../src/brain/events/lang';
import { rolloutScore } from '../src/brain/events/model';
import { scheduleEvent } from '../src/sim/events';
import { issue, newYear, SEASON, season, stepYear, THAW } from '../src/sim/year';

const fair = 'event fair elderfen warn=30 last=60';
const camp = 'event bandits redreach warn=30 last=60';

test('a new kind is worth 20 quiet seconds, but cannot offset excessive reversals', () => {
  expect(rolloutScore(0, true, 0.38)).toBe(rolloutScore(20 / 30, false, 0.38));
  expect(rolloutScore(100, true, 0.381)).toBe(-Infinity);
});

test('the referee and ranking pool agree on cooldown, consecutive kinds and the war cap', () => {
  const year = newYear(1, null, 8, { events: true });
  year.tick = 180;
  expect(scheduleEvent(year, fair)).toBe(true);
  stepYear(year, 179);
  expect(candidates(publicWar(year))).toEqual([]);
  expect(scheduleEvent(year, camp)).toBe(false);
  year.tick++;
  expect(scheduleEvent(year, fair)).toBe(false);
  expect(scheduleEvent(year, camp)).toBe(true);
  year.tick += 180;
  expect(scheduleEvent(year, fair)).toBe(true);
  year.tick += 180;
  expect(scheduleEvent(year, camp)).toBe(true);
  year.tick += 180;
  expect(scheduleEvent(year, fair)).toBe(false);
  const ranked: string[] = [];
  bestEvent(publicWar(year), (event) => {
    ranked.push(event.kind);
    return 1;
  });
  expect(new Set(ranked)).toEqual(new Set(['famine', 'fog', 'deserters']));
});

test('a repaired flood starts the 90 seconds at its actual end', () => {
  const year = newYear(1, null, 8, { events: true });
  year.tick = 180;
  expect(scheduleEvent(year, 'event flood north warn=30 last=60')).toBe(true);
  stepYear(year, 35);
  const patrol = year.units.find((unit) => unit.side === 'player')!;
  Object.assign(patrol, { x: -3, z: -14 });
  expect(issue(year, 'player', { type: 'bridge', crossing: -14, repair: true })).toBeNull();
  year.tick = 304;
  expect(scheduleEvent(year, camp)).toBe(false);
  year.tick++;
  expect(scheduleEvent(year, camp)).toBe(true);
});

test('fog and flood share a season budget by start, not by warning', () => {
  const year = newYear(1, null, 8, { events: true });
  year.tick = 180;
  year.bridge = { crossing: 14, closes: 190, opens: 245 };
  expect(candidates(publicWar(year)).some((event) => event.kind === 'flood')).toBe(false);
  year.bridge = null;
  expect(scheduleEvent(year, 'event flood north warn=30 last=60')).toBe(true);
  stepYear(year, 90);
  year.tick = SEASON - 60;
  const view = publicWar(year);
  const fog = candidates(view).filter((event) => event.kind === 'fog');
  expect(fog.map(eventLine)).toEqual(['event fog everywhere warn=60 last=60']);
  expect(scheduleEvent(year, 'event fog everywhere warn=30 last=60')).toBe(false);
  expect(scheduleEvent(year, eventLine(fog[0]))).toBe(true);
});

test('a close, active summer fight can trigger fog even with two intact keeps', () => {
  const year = newYear();
  year.tick = SEASON;
  expect(parseEvent(chooseEvent(publicWar(year, 5))!)?.kind).toBe('fog');
});

test.each(['rule', 'trained'] as const)('%s varies and spaces events all war', (mode) => {
  const game = war(2, mode);
  advance(game, THAW);
  const history = game.year.events!.history;
  const kinds = history.map((event) => event.kind);
  expect(new Set(kinds).size).toBeGreaterThan(2);
  const weather = new Set<string>();
  for (const [index, event] of history.entries()) {
    expect(kinds.filter((kind) => kind === event.kind).length).toBeLessThanOrEqual(2);
    if (index) {
      expect(event.kind).not.toBe(kinds[index - 1]);
      expect(event.announced - history[index - 1].ended!).toBeGreaterThanOrEqual(90);
    }
    if (event.kind === 'fog' || event.kind === 'flood') {
      expect(weather.has(season(event.start))).toBe(false);
      weather.add(season(event.start));
    }
  }
});

test('training compares alternatives before the flood warning and finishes without new events', () => {
  const game = war(2, 'rule');
  advance(game, 180);
  const original = structuredClone(game);
  expect(original.year.events?.history[0].kind).toBe('flood');
  const decision = beforeWarning(game);
  expect(decision.year.events?.history).toEqual([]);
  expect(decision.year.bridge).toBeNull();
  const branch = rollout(decision, fair);
  expect(branch.year.tick).toBe(300);
  expect(branch.year.events?.history).toHaveLength(1);
  finishRollout(branch);
  expect(branch.year.winner).toBeTruthy();
  expect(branch.year.events).toBeUndefined();
  expect(game).toStrictEqual(original);
});
