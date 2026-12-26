import { expect, it } from 'vitest';
import { harborActions, newHarbor, stepHarbor } from '../src/sim/harbor-operation';
import { newEvidence, discoverEvidence, hasFamilyProof } from '../src/sim/ardea-evidence';
import { newPayroll, intakeCase, stepPayroll, warehouseLoad } from '../src/sim/payroll';
import { merchantHandoff, newRoute, stepRoute, watchFork } from '../src/sim/route-operation';
import {
  bell,
  gate,
  newSignal,
  signalActions,
  signalObjective,
  stepSignal,
  winches,
} from '../src/sim/south-hollow';

function matched(buyer: 'merchant' | 'army' | 'watch' = 'army', gold = 0) {
  const copy = newEvidence();
  discoverEvidence(copy, 'kitchen', 417);
  const street = newPayroll('records', gold, copy);
  stepPayroll(street, intakeCase(street), 0, 'KeyE');
  expect(hasFamilyProof(street.evidence!)).toBe(false);
  stepPayroll(street, intakeCase(street), 0, 'KeyQ');
  expect(street.message).toContain('417');
  expect(hasFamilyProof(copy)).toBe(false);
  expect(hasFamilyProof(street.evidence!)).toBe(true);
  stepPayroll(street, warehouseLoad, 0, 'KeyE');
  stepPayroll(street, warehouseLoad, 0, 'KeyE');
  const route = newRoute(street);
  const end = buyer === 'merchant' ? merchantHandoff : watchFork;
  Object.assign(route, { loaded: true, carrying: true, cargo: { ...end } });
  stepRoute(route, end, 0, buyer === 'watch' ? 'KeyF' : 'KeyE');
  expect(route.result).toBe(buyer);
  return newSignal(route);
}

it('explains 417 and its loss at the bell after an army delivery', () => {
  const s = matched();
  const [alarm, quiet] = signalActions(s, bell);
  expect(alarm.detail).toContain('Lose the 417 exemption');
  expect(quiet.detail).toContain('alone');
  expect(quiet.detail).toContain('Tomas serves in your place');
  expect(quiet.detail).not.toContain('8 gold');
  stepSignal(s, bell, 0, 'KeyE');
  expect(signalActions(s, gate).some((o) => o.key === 'KeyH')).toBe(false);
  stepSignal(s, gate, 2, 'KeyH');
  expect(s.outcome).toBeNull();
  expect(s.route.evidence?.decision).toBeNull();
});

it('keeps the river seal without offering an inferior personal exemption', () => {
  const s = matched('merchant');
  const [alarm, quiet] = signalActions(s, bell);
  expect(alarm.detail).not.toContain('417');
  expect(quiet.detail).toContain('seal already buys passage');
  stepSignal(s, bell, 0, 'KeyF');
  expect(signalActions(s, gate).some((a) => a.key === 'KeyH')).toBe(false);
  stepSignal(s, gate, 0, 'KeyH');
  expect(s.outcome).toBeNull();
  expect(s.route.evidence?.decision).toBeNull();
});

it('offers personal passage without a bribe, family rescue, register or winch', () => {
  const s = matched();
  stepSignal(s, bell, 0, 'KeyF');
  const actions = signalActions(s, gate);
  expect(actions.map((a) => a.outcome)).toEqual(['families', 'proof', 'exemption', 'both']);
  const pass = actions.find((a) => a.key === 'KeyH')!;
  expect(pass.detail).toContain('Tomas, Marcus’s brother');
  expect(pass.detail).toContain('Families stay trapped');
  expect(winches(pass.outcome)).toBe(false);
  stepSignal(s, bell, 0, 'KeyH');
  expect(s.route.evidence?.decision).toBeNull();
  stepSignal(s, gate, 0, 'KeyH');
  expect(s.outcome).toBe('exemption');
  expect(s.lift).toBe(0);
  expect(s.route.evidence?.decision).toBe('exemption');
  expect(s.message).toContain('Tomas must serve');
  expect(signalObjective(s, gate)[0]).toContain('Only you');
  stepSignal(s, gate, 2, 'KeyE');
  expect([s.outcome, s.route.gold]).toEqual(['exemption', 8]);
});

it('distinguishes every quiet outcome and never commits 417 by lifting or paying', () => {
  const s = matched();
  stepSignal(s, bell, 0, 'KeyF');
  const outcomes = signalActions(s, gate).map((a) => a.outcome);
  expect(outcomes).toEqual(['families', 'proof', 'exemption', 'both']);
  for (const action of signalActions(s, gate)) {
    const run = structuredClone(s);
    stepSignal(run, gate, 2, action.key);
    expect(run.outcome).toBe(action.outcome);
    expect(run.route.evidence?.decision).toBe(action.key === 'KeyH' ? 'exemption' : null);
    expect(run.route.gold).toBe(action.key === 'KeyG' ? 0 : 8);
  }
});

it('never offers 417 for a missing match, a prior commitment or a free ally', () => {
  const missing = matched();
  delete missing.route.evidence?.sources.case;
  const used = matched();
  used.route.evidence!.decision = 'conceal';
  const ally = matched('watch', 8);
  const clerk = matched();
  clerk.route.entry = 'escort';
  for (const s of [missing, used, ally, clerk]) {
    expect(signalActions(s, bell).some((o) => o.detail.includes('417'))).toBe(false);
    stepSignal(s, bell, 0, 'KeyF');
    stepSignal(s, gate, 2, 'KeyH');
    expect(s.outcome).toBeNull();
    expect(signalActions(s, gate).some((o) => o.key === 'KeyH')).toBe(false);
  }
  stepSignal(ally, gate, 2, 'KeyG');
  expect([ally.outcome, ally.route.gold]).toEqual(['both', 8]);
});

it('offers 417 only at a lost berth, after the rescue, alongside the pilot and occupation', () => {
  const s = matched('army', 4);
  stepSignal(s, bell, 0, 'KeyF');
  const noPass = structuredClone(s);
  stepSignal(s, gate, 0, 'KeyH');
  stepSignal(noPass, gate, 2, 'KeyE');

  function rejectPass(h: ReturnType<typeof newHarbor>) {
    const before = structuredClone(h);
    expect(harborActions(h).some((a) => a.key === 'KeyG')).toBe(false);
    stepHarbor(h, 0, 'KeyG');
    expect(h).toEqual(before);
  }

  function rescue(signal: typeof s) {
    const h = newHarbor(signal);
    expect(h.captive).toBe(true);
    rejectPass(h);
    stepHarbor(h, 0, 'KeyE');
    for (let i = 0; i < 600 && h.phase === 'deploy'; i++) stepHarbor(h, 1 / 60);
    expect(h.phase).toBe('counter');
    rejectPass(h);
    stepHarbor(h, 0, 'KeyE');
    for (let i = 0; i < 600 && h.phase === 'counter'; i++) stepHarbor(h, 1 / 60);
    expect(h).toMatchObject({
      phase: 'settle',
      secured: null,
      rescued: true,
      captive: false,
      gold: 12,
    });
    return h;
  }

  const held = newHarbor(s);
  stepHarbor(held, 0.75, 'KeyE');
  stepHarbor(held, 10, 'KeyF');
  stepHarbor(held, 10, 'KeyF');
  expect(held).toMatchObject({ phase: 'settle', secured: 'signal', exemption: true });
  rejectPass(held);
  rejectPass(rescue(noPass));
  const alone = rescue(s);
  expect(harborActions(alone).map((a) => a.key)).toEqual(['KeyE', 'KeyF', 'KeyG']);
  const pilot = structuredClone(alone);
  const occupation = structuredClone(alone);
  stepHarbor(alone, 0, 'KeyG');
  stepHarbor(pilot, 0, 'KeyE');
  stepHarbor(occupation, 0, 'KeyF');
  expect(alone).toMatchObject({ sail: true, sailedAlone: true, gold: 12 });
  expect(alone.personal).toContain('Marcus stays in Vera');
  expect(pilot).toMatchObject({ sail: true, sailedAlone: false, gold: 4 });
  expect(pilot.personal).toContain('Marcus sails with you');
  expect(occupation).toMatchObject({ sail: false, sailedAlone: false, gold: 12 });
  for (const h of [alone, pilot, occupation]) {
    expect(h).toMatchObject({ phase: 'done', city: 'Army', captive: false, boarded: false });
    expect(harborActions(h)).toEqual([]);
    rejectPass(h);
  }
});
