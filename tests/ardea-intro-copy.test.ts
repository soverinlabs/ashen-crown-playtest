import { expect, it, vi } from 'vitest';
import { storyTime } from '../src/frontier/flow/harbor';
import { campaign } from '../src/frontier/flow/campaign';
import { bind, deploy, resume, unbind } from '../src/frontier/flow/journal';
import {
  canReadKitchenCopy,
  copyCue,
  kitchenCopy,
  pullSeconds,
  readKitchenCopy,
} from '../src/frontier/flow/kitchenCopy';
import { SimBridge } from '../src/frontier/sim';
import { discoverEvidence, hasFamilyProof, serviceNumber } from '../src/sim/ardea-evidence';
import { newPayroll } from '../src/sim/payroll';
import { recordYear, replayYear } from '../src/sim/year';

it('stops between Marcus defending the home and the arrest order, ignoring earlier inputs', () => {
  const record = vi.fn(() => true);
  const paper = kitchenCopy(record);
  paper.hold(true);
  paper.click();
  expect(paper.advance(0, 1)).toBe(1);
  expect(paper.advance(1, 90)).toBe(copyCue);
  expect(storyTime(copyCue)).toBeGreaterThan(37.4);
  expect(storyTime(copyCue)).toBeLessThan(37.7);
  expect(paper.advance(copyCue, 60)).toBe(copyCue);
  expect(paper.waiting).toBe(true);
  expect(paper.progress).toBe(0);
  expect(record).not.toHaveBeenCalled();
});

it('a partial pull and a lost window focus both give the player back control', () => {
  const record = vi.fn(() => true);
  const paper = kitchenCopy(record);
  paper.advance(0, copyCue);
  paper.hold(true);
  paper.advance(copyCue, pullSeconds / 2);
  expect(paper.progress).toBeCloseTo(0.5);
  paper.hold(false);
  paper.advance(copyCue, pullSeconds);
  expect(paper.progress).toBe(0);
  paper.click();
  paper.release();
  paper.advance(copyCue, pullSeconds);
  expect(record).not.toHaveBeenCalled();
  paper.hold(true);
  paper.advance(copyCue, pullSeconds);
  expect(record).toHaveBeenCalledTimes(1);
  expect(paper.advance(copyCue, 1)).toBe(copyCue + 1);
});

it('one click records a single kitchen clue before the route choice and survives replay', () => {
  const sim = new SimBridge(17, true, true);
  deploy(sim, 'Fair', 16, true);
  expect(sim.order({ type: 'household', action: 'day-begin' })).toBeNull();
  const record = vi.fn(() => readKitchenCopy(sim));
  const paper = kitchenCopy(record);
  let time = paper.advance(0, copyCue);
  paper.click();
  for (let i = 0; i < 120; i++) time = paper.advance(time, 1 / 60);
  expect(time).toBeGreaterThan(copyCue);
  expect(paper.taken).toBe(true);
  expect(record).toHaveBeenCalledTimes(1);
  const saved = replayYear(recordYear(sim.year)).household!.day!;
  expect(saved.stage).toBe('choice');
  expect(saved.evidence?.sources).toEqual({ kitchen: serviceNumber });
  expect(hasFamilyProof(saved.evidence!)).toBe(false);
});

it('a rejected order never advances the arrest or repeats without another input', () => {
  const record = vi
    .fn(() => false)
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(true);
  const paper = kitchenCopy(record);
  paper.advance(0, copyCue);
  paper.click();
  paper.advance(copyCue, pullSeconds);
  expect(paper.waiting).toBe(true);
  expect(paper.advance(copyCue, 1)).toBe(copyCue);
  expect(record).toHaveBeenCalledTimes(1);
  paper.click();
  paper.advance(copyCue, pullSeconds);
  expect(paper.taken).toBe(true);
});

it('Continue replays the pull without another order, and retry removes only later evidence', () => {
  const sim = new SimBridge(17, true, true);
  deploy(sim, 'Fair', 16, true);
  expect(sim.order({ type: 'household', action: 'day-begin' })).toBeNull();
  expect(readKitchenCopy(sim)).toBe(true);
  const current = bind(sim.year, {
    lesson: campaign().save(),
    groups: [],
    assigned: [],
    selected: [],
    unpaid: [],
    ordered: false,
  });
  const reload = new SimBridge(17, true, true);
  resume(reload, unbind(current).year);
  const before = recordYear(reload.year);
  const paper = kitchenCopy(() => readKitchenCopy(reload));
  paper.advance(0, copyCue);
  expect(paper.waiting).toBe(true);
  paper.click();
  paper.advance(copyCue, pullSeconds);
  expect(paper.taken).toBe(true);
  expect(recordYear(reload.year)).toEqual(before);
  const evidence = reload.year.household!.day!.evidence!;
  const robbery = newPayroll(undefined, 4, evidence);
  discoverEvidence(robbery.evidence!, 'case', serviceNumber);
  expect(hasFamilyProof(robbery.evidence!)).toBe(true);
  const retry = newPayroll(undefined, 4, evidence);
  expect(retry.evidence?.sources).toEqual({ kitchen: serviceNumber });
  expect(hasFamilyProof(retry.evidence!)).toBe(false);
  for (const action of ['day-home', 'day-deal', 'day-follow'] as const) {
    const street = new SimBridge(17, true, true);
    resume(street, unbind(current).year);
    expect(street.order({ type: 'household', action })).toBeNull();
    expect(street.year.household?.day?.evidence).toEqual(evidence);
  }
});

it('leaves the fleet line intact, then cuts directly to the march before the officer speaks', () => {
  const paper = kitchenCopy(() => true);
  expect(storyTime(paper.advance(28.95, 0.05))).toBeGreaterThan(22.33);
  expect(storyTime(paper.advance(29.08, 0.05))).toBeCloseTo(23.03);
  expect(paper.advance(33, 0.1)).toBeCloseTo(33.1);
});

it('keeps the street readable from both starting marks and requires a return from a detour', () => {
  expect(canReadKitchenCopy(-0.24, 4.017)).toBe(true);
  expect(canReadKitchenCopy(-0.9, 3.43)).toBe(true);
  expect(canReadKitchenCopy(-1.2, -0.9)).toBe(false);
  expect(canReadKitchenCopy(-4, 2.5)).toBe(false);
});
