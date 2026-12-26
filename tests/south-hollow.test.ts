import { expect, it } from 'vitest';
import { newPayroll } from '../src/sim/payroll';
import { newRoute, stepRoute, watchFork, merchantHandoff } from '../src/sim/route-operation';
import {
  newSignal,
  stepSignal,
  signalActions,
  signalObjective,
  bell,
  gate,
} from '../src/sim/south-hollow';

function delivered(result: 'watch' | 'army' | 'merchant', signed = false) {
  const route = newRoute({
    ...newPayroll(),
    load: signed ? 'evidence' : 'passage',
    caseOwner: 'player',
    gold: 0,
  });
  const end = result === 'merchant' ? merchantHandoff : watchFork;
  Object.assign(route, { loaded: true, carrying: true, cargo: { ...end } });
  stepRoute(route, end, 0, result === 'watch' ? 'KeyF' : 'KeyE');
  expect(route.result).toBe(result);
  return newSignal(route);
}

it('requires both the delivery and the warning at the right places', () => {
  expect(() => newSignal(newRoute({ ...newPayroll(), load: 'passage' }))).toThrow();
  const s = delivered('army');
  stepSignal(s, gate, 2, 'KeyE');
  stepSignal(s, { x: NaN, z: NaN }, 1, 'KeyF');
  expect(s.alarm).toBeNull();
  expect(signalObjective(s, watchFork)[1]).toBe('East road');
  stepSignal(s, bell, 0, 'KeyF');
  stepSignal(s, bell, 2, 'KeyG');
  expect(s.lift).toBe(0);
  expect(signalObjective(s, bell)[2]).toBe(gate);
});
it.each(['merchant', 'army', 'watch'] as const)(
  'honors the %s pass, including interruption, distance and exactly one charge',
  (result) => {
    const s = delivered(result, result === 'watch');
    stepSignal(s, bell, 0, 'KeyF');
    expect(signalActions(s, gate).map((a) => a.key)).toEqual(
      result === 'watch' ? ['KeyE', 'KeyG'] : ['KeyE', 'KeyF', 'KeyG'],
    );
    const gold = s.route.gold;
    stepSignal(s, gate, 0.7, 'KeyG');
    stepSignal(s, gate, 12);
    stepSignal(s, bell, 12, 'KeyG');
    expect([s.lift, s.route.gold, s.outcome]).toEqual([0.5, gold, null]);
    stepSignal(s, gate, 0.7, 'KeyG');
    stepSignal(s, gate, 2, 'KeyE');
    expect([s.lift, s.route.gold, s.outcome]).toEqual([1, 0, 'both']);
    expect(signalActions(s, gate)).toEqual([]);
  },
);
it('keeps the free lift when the crew can also afford to publish the register', () => {
  const s = delivered('merchant');
  stepSignal(s, bell, 0, 'KeyF');
  expect(signalActions(s, gate).map((a) => a.outcome)).toEqual(['families', 'proof', 'both']);
  expect(s.route.gold).toBe(8);
  stepSignal(s, gate, 1.5, 'KeyE');
  expect([s.route.gold, s.outcome]).toEqual([8, 'families']);
});
it('a river seal without the fee only gets the family or the register', () => {
  const s = delivered('merchant', true);
  stepSignal(s, bell, 0, 'KeyF');
  expect(signalActions(s, gate).map((a) => a.outcome)).toEqual(['families', 'proof']);
  stepSignal(s, gate, 2, 'KeyG');
  expect(s.outcome).toBeNull();
  stepSignal(s, gate, 0, 'KeyF');
  expect([s.lift, s.outcome]).toEqual([0, 'proof']);
});
it('the alarm destroys the register, but an earlier authenticated copy survives', () => {
  const safe = delivered('merchant');
  const signed = delivered('watch', true);
  for (const s of [safe, signed]) {
    stepSignal(s, bell, 0, 'KeyE');
    expect(signalActions(s, gate).map((a) => a.key)).toEqual(['KeyE', 'KeyF']);
    stepSignal(s, gate, 2, 'KeyF');
    stepSignal(s, gate, 2, 'KeyF');
  }
  expect([safe.outcome, safe.lift, safe.route.gold]).toEqual(['sealed', 0, 12]);
  expect([signed.outcome, signed.lift, signed.route.gold]).toEqual(['both', 1, 0]);
});
it('allows a public escape even without any gold or proof', () => {
  const s = delivered('merchant', true);
  stepSignal(s, bell, 0, 'KeyE');
  stepSignal(s, gate, 2, 'KeyE');
  expect(s.outcome).toBe('families');
});

import { newHarbor } from '../src/sim/harbor-operation';
import { registerLane, validRegister } from '../src/sim/register-run';

it('intercepts the original before the fire and keeps the signer out of prison', () => {
  const s = delivered('watch', true);
  stepSignal(s, bell, 0, 'KeyE');
  stepSignal(s, bell, 3);
  const lost = structuredClone(s);
  const returning = { x: registerLane, z: s.register!.z - 1.7 };
  stepSignal(s, { ...returning, z: 66 }, 0, 'KeyG');
  expect(s.register?.phase).toBe('running');
  stepSignal(s, returning, 0, 'KeyG');
  expect(s.register?.phase).toBe('returning');
  expect(validRegister(s.register!)).toBe(true);
  const saved = structuredClone(s);
  stepSignal(saved, gate, 4);
  expect(saved.register?.phase).toBe('secured');
  stepSignal(saved, gate, 0.75, 'KeyG');
  expect(saved.outcome).toBeNull();
  stepSignal(saved, gate, 0.8, 'KeyG');
  expect(saved.register?.phase).toBe('posted');
  expect(newHarbor(saved)).toMatchObject({ proof: true, captive: false, families: true });
  stepSignal(lost, bell, 8);
  expect(lost.register?.phase).toBe('burned');
  stepSignal(lost, gate, 2, 'KeyG');
  expect(lost.outcome).toBeNull();
  stepSignal(lost, gate, 2, 'KeyF');
  expect(newHarbor(lost)).toMatchObject({ proof: true, captive: true, families: true });
});
