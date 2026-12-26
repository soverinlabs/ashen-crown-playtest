import { expect, test, vi } from 'vitest';
import { senses } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { regions } from '../src/sim/courts';
import { villages } from '../src/sim/holdings';
import { describe as describeOffer } from '../src/sim/parley';
import { finalCouncil, newYear, recordYear, replayYear, SEASON, type Year } from '../src/sim/year';
import { fieldAdvice, fightReport, springAdvice, townProgress } from '../src/ui/year-advice';
import {
  audience,
  ceremony,
  commands,
  guide,
  oaths,
  requests,
  roster,
  supplies,
  villageCard,
  worldLine,
} from '../src/ui/year-cards';
import { knowledgePanel } from '../src/ui/year-intelligence';
import { keepPanel } from '../src/ui/year-keep';
import { ledgerPage, ledgers } from '../src/ui/year-ledgers';
import { lessonQueue, lessons } from '../src/ui/year-lessons';
import { openingBeats } from '../src/ui/year-opening';
import { reportPage, warReport } from '../src/ui/year-report';

test('one lesson at a time, in opening order, measured in play seconds', ({ onTestFinished }) => {
  vi.stubGlobal('localStorage', undefined);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const queue = lessonQueue();
  const info = senses(newYear(17, null, 9), 'player');
  queue.observe(info, '', -1, false);
  expect(queue.update(0, true)).toBeUndefined();
  expect(queue.update(0, false)).toBe('captain');
  queue.observe(info, '', 0, false);
  expect(queue.update(0, false)).toBe('villages');
  expect(queue.update(19, false)).toBe('villages');
  expect(queue.update(20, false)).toBe('courts');
  queue.observe(info, 'redreach', 0, false);
  expect(queue.update(21, false)).toBe('troops');
  queue.order({ type: 'raise', army: 0, kind: 'levy' });
  expect(queue.update(21, false)).toBe('keep');
  queue.order({ type: 'build', place: 'keep', work: 'market' });
  queue.observe(info, 'keep', 0, false);
  expect(queue.update(21, false)).toBe('materials');
  queue.offer('market');
  queue.offer('hunger');
  queue.offer('ranks');
  queue.offer('loyalty');
  for (const boundary of [SEASON, SEASON * 2]) {
    const previous = queue.update(boundary - 1, false);
    expect(previous).toBeDefined();
    expect(queue.update(boundary, false)).not.toBe(previous);
  }
  const claim = lessonQueue();
  claim.observe(info, '', 1, false);
  expect(claim.update(0, false)).toBe('villages');
  info.villages![0].owner = 'player';
  claim.observe(info, '', 1, false);
  expect(claim.update(15, false)).toBe('courts');
});

test('Patient starts at two minutes, plans each minute and replays exactly', () => {
  const fair = baseTrial(0);
  const patient = baseTrial(0, undefined, undefined, undefined, 'Patient');
  const firstMarch = (year: Year) =>
    year.journal.find(
      ({ side, command }) => side === 'enemy' && command.type === 'field' && command.pos,
    )!.tick;
  expect(fair.year.pace).toBe('Fair');
  const original = JSON.parse(JSON.stringify(recordYear(fair.year)));
  delete original.options.pace;
  expect(replayYear(original)).toEqual(fair.year);
  expect(firstMarch(patient.year)).toBe(firstMarch(fair.year) + 120);
  expect(patient.year.journal.find((entry) => entry.side === 'enemy')!.tick).toBe(120);
  expect(fair.rivalDecisions).toBe(Math.ceil(fair.year.tick / 15));
  expect(patient.rivalDecisions).toBe(Math.ceil((patient.year.tick - 120) / 60));
  expect(patient.rivalDecisions / fair.rivalDecisions).toBeCloseTo(22 / 96, 2);
  const saved = JSON.parse(JSON.stringify(recordYear(patient.year)));
  expect(saved.options.pace).toBe('Patient');
  const replay = replayYear(saved);
  expect(replay.pace).toBe('Patient');
  expect(warReport(replay)).toEqual(warReport(patient.year));
  expect(reportPage(replay, finalCouncil(replay))).toBe(
    reportPage(patient.year, finalCouncil(patient.year)),
  );
  for (const version of [6, 7, 8] as const) {
    const old = newYear(17, null, version, { pace: 'Patient' });
    expect(old).not.toHaveProperty('pace');
    expect(recordYear(old).options).not.toHaveProperty('pace');
  }
});

test('the most casualties on both sides decide the fight, including one-sided losses', () => {
  const year = newYear(17, null, 9);
  const fight = () => warReport(year).decisions[1];
  expect(fight()).toBe('No fight cost a squad.');
  const losses = year.facts!.losses;
  losses.push({ ...year.seats[3], tick: 5, side: 'enemy' });
  expect(fight()).toBe('0:05 · Near Saltmere, Veyra lost 1 squad and you lost none.');
  for (const tick of [40, 45]) losses.push({ ...year.seats[0], tick, side: 'player' });
  expect(fight()).toBe('0:40 · Near Redreach, you lost 2 squads and Veyra lost none.');
  for (const side of ['enemy', 'player', 'enemy'] as const)
    losses.push({ ...year.seats[1], tick: 70, side });
  expect(fight()).toBe('1:10 · Near Elderfen, you lost 1 squad and Veyra lost 2 squads.');
});

const raw = [...regions, ...villages.map((site) => site.id), 'kilnYard', 'mothLoft', 'siegeYard'];
const broken = new RegExp(`undefined|NaN|null|  |\\b(?:${raw.join('|')})\\b|\\w+_\\w+|\\d+\\.\\d+`);

test.each([0, 7, 19])(
  'player-facing text through recorded war %i and its successor',
  (seed) => {
    const errors = new Set<string>();
    function check(...pages: string[]) {
      for (const page of pages) {
        const labels = Array.from(
          page.matchAll(/(?:aria-label|title)="([^"]*)"/g),
          (match) => match[1],
        );
        const lines = page.replace(/<[^>]+>/g, '\n').split('\n');
        for (const line of [...lines, ...labels])
          if (broken.test(line.trim())) errors.add(line.trim());
      }
    }
    check(...Object.values(lessons).flat(), guide(true, true));
    function panels(year: Year) {
      const info = senses(year, 'player');
      const ids = info.own.filter((unit) => unit.army === 0).map((unit) => unit.id);
      const fight = fightReport(info, ids);
      check(
        worldLine(info),
        oaths(info, year.pace),
        requests(info, fight),
        fight?.text ?? '',
        roster(info, 0, ids),
        commands(info, 0, ids, false),
        commands(info, 0, ids, true),
        supplies(info, ''),
        keepPanel(info, false),
        keepPanel(info, true),
        knowledgePanel(info),
        fieldAdvice(info).text,
        ...Object.values(ledgers).map((name) => ledgerPage(name, info, year.facts!, year.legacy)),
        ...info.villages!.map((site) => villageCard(info, site, ids, 0)),
        ...info.parley!.open.map((offer) => describeOffer(offer.terms, offer.side === 'enemy')),
        info.parley!.player.reply,
      );
      for (const seat of info.seats) {
        check(audience(info, seat, ids), townProgress(info, seat));
        if (year.tick < 300) check(springAdvice(info, 0, seat.id, true).text);
      }
    }
    const run = baseTrial(seed, panels, undefined, undefined, seed === 19 ? 'Patient' : 'Fair');
    const year = replayYear(JSON.parse(JSON.stringify(recordYear(run.year))));
    const council = finalCouncil(year);
    const info = senses(year, 'player');
    check(...year.news.map((item) => item.text), ...year.bequest!.lines, reportPage(year, council));
    for (let stage = 0; stage <= year.seats.length; stage++)
      check(ceremony(info, stage, null, council));
    const successor = newYear(seed, null, 9, { legacy: year.bequest });
    panels(successor);
    check(
      ...successor.news.map((item) => item.text),
      ...openingBeats(senses(successor, 'player')).flatMap((beat) => [beat.title, beat.line]),
    );
    expect([...errors]).toEqual([]);
  },
  15000,
);
