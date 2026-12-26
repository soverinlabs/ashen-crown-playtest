import { expect, it } from 'vitest';
import {
  closeHarbor,
  harborActions,
  harborObjective,
  harborSites,
  newHarbor,
  stepHarbor,
  type Harbor,
} from '../src/sim/harbor-operation';
import { newPayroll } from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';
import { gate, newSignal, signalActions, stepSignal, type Signal } from '../src/sim/south-hollow';

const E = 'KeyE',
  F = 'KeyF';
function from(cargo: Harbor['cargo'], outcome: Signal['outcome'], gold = 4) {
  const route = newRoute({ ...newPayroll('expose', gold), load: 'evidence' });
  route.result = cargo;
  route.pass = cargo === 'army' ? 'army' : cargo === 'watch' ? 'escort' : 'river';
  return { ...newSignal(route), outcome };
}
function play(h: Harbor, ...orders: string[]) {
  for (const key of orders) {
    expect(harborActions(h).map((a) => a.key)).toEqual([E, F]);
    stepHarbor(h, 20, key);
  }
}
it('shows the pilot escape at a poor gate and keeps the prisoner warning', () => {
  const s = from('army', null, 0);
  s.alarm = false;
  const hint = signalActions(s, gate).find((a) => a.key === E)!.detail;
  expect(hint).toContain('Marcus');
  expect(hint).toContain('Escort the pilot');
  stepSignal(s, gate, 2, E);
  const h = newHarbor(s);
  stepHarbor(h, 0.8, F);
  stepHarbor(h, 6, 'KeyG');
  stepHarbor(h, 0, E);
  expect(h).toMatchObject({ gold: 0, boarded: true, captive: true, city: 'Army' });
});
it('waits indefinitely for a real command, then follows the first feint without warping', () => {
  const h = newHarbor(from('merchant', 'families'));
  const start = structuredClone(h);
  stepHarbor(h, 200, 'KeyR');
  expect(h).toEqual(start);
  stepHarbor(h, 0.75, E);
  expect(h.ally.moving && h.enemy.moving).toBe(true);
  expect(h.ally.x).toBeGreaterThan(harborSites.road.x);
  const pos = { ...h.ally };
  stepHarbor(h, 0, F);
  expect(h.ally).toMatchObject({ x: pos.x, z: pos.z, target: 'signal' });
  expect(h.enemy.target).toBe('quay');
  stepHarbor(h, 9);
  expect(h.secured).toBe('signal');
  const waiting = structuredClone(h);
  stepHarbor(h, 200);
  expect(h).toEqual(waiting);
});
it('ties the relief force to contact, preserving Rook and gold through a counter feint', () => {
  const s = from('merchant', 'proof', 12);
  const h = newHarbor(s, true);
  play(h, E);
  // Outnumbered if not already entrenched.
  const unarmed = newHarbor(from('merchant', 'families', 12), true);
  play(unarmed, E);
  expect(harborActions(unarmed)[1].label).toContain('Rook');
  stepHarbor(unarmed, 0.5, F);
  expect(unarmed.enemy.target).toBe('lane');
  expect(unarmed.rook).toBe(true);
  play(unarmed, E, E);
  expect(unarmed).toMatchObject({
    gold: 12,
    rook: true,
    captive: false,
    rescued: true,
    city: 'Army',
    sail: true,
    boarded: false,
  });
  expect(h.secured).toBe('quay');
  play(h, F, E);
  expect(h).toMatchObject({ city: 'Watch', sail: true, boarded: false, gold: 12, rook: true });
});
it('cannot reuse Rook after a road order, bills once and supports clean replays', () => {
  const s = from('merchant', 'families', 12);
  s.route.order = 'rook';
  const h = newHarbor(s, true);
  expect(h.rook).toBe(false);
  play(h, E, F, E);
  expect(h).toMatchObject({ city: 'Merchants', gold: 4, sail: true, boarded: true, captive: true });
  const final = structuredClone(h);
  expect(harborActions(h)).toEqual([]);
  stepHarbor(h, 60, F);
  expect(h).toEqual(final);
  expect(newHarbor(s, true)).toMatchObject({
    phase: 'deploy',
    gold: 12,
    boarded: false,
    captive: true,
  });
});
it('allows a held quay to free Marcus at the cost of city control and passenger seats', () => {
  const h = newHarbor(from('watch', 'both'));
  play(h, E, F);
  expect(harborActions(h)[1].label).toContain('Trade');
  const civil = structuredClone(h);
  play(h, F);
  play(civil, E);
  expect(h).toMatchObject({ city: 'Army', captive: false, sail: false, boarded: false });
  expect(civil).toMatchObject({ city: 'Watch', captive: true, sail: true, boarded: true });
});
it('never sells a lost berth or seats passengers on a skiff', () => {
  for (const gold of [0, 8]) {
    const h = newHarbor(from('army', 'families', gold));
    play(h, F, E);
    expect(harborActions(h)[1].label).toBe('Join the occupation');
    play(h, E);
    expect(h).toMatchObject({
      city: 'Army',
      gold: 0,
      sail: gold > 0,
      boarded: false,
      captive: false,
    });
  }
});
it('offers a pilot fare instead of unwinnable combat when the army is too strong', () => {
  const h = newHarbor(from('army', 'families', 0));
  play(h, F);
  expect(harborActions(h)[1].label).toContain('earn 8 gold');
  expect(harborObjective(h)[0]).toContain('sell their route');
  expect(h.message).not.toContain('Counterattack');
  stepHarbor(h, 0.3, F);
  expect(h.gold).toBe(0);
  play(h, F);
  expect(h.gold).toBe(8);
  play(h, E);
  expect(h).toMatchObject({
    city: 'Army',
    gold: 0,
    sail: true,
    boarded: false,
    captive: true,
    rescued: false,
  });
});
it('lets a stolen register save Marcus while the crew defends the port, at the cost of the families', () => {
  const h = newHarbor(from('watch', 'proof'));
  play(h, E);
  expect(harborActions(h)[1].detail).toContain('Marcus');
  const column = structuredClone(h);
  play(h, F, E);
  expect(h).toMatchObject({ city: 'Watch', captive: false, rescued: false, boarded: false });
  play(column, E, E);
  expect(column).toMatchObject({ city: 'Army', captive: false, rescued: true });
  const loss = newHarbor(from('army', 'proof', 0));
  play(loss, E, F, E);
  expect(loss).toMatchObject({ city: 'Army', captive: true });
});

it('makes the patrol respond to movement, not two commands in one frame', () => {
  const early = newHarbor(from('merchant', 'families'));
  const drawn = structuredClone(early);
  stepHarbor(early, 0, E);
  stepHarbor(early, 0, F);
  expect(early.enemy.target).toBe('signal');
  stepHarbor(early, 10);
  expect(early.secured).toBeNull();
  stepHarbor(drawn, 0.75, E);
  expect(drawn.message).toContain('committed');
  play(drawn, F);
  expect(drawn.secured).toBe('signal');
});

it('can use the barricade to stop reinforcements only if neighbors escaped and see the signal', () => {
  const s = from('merchant', 'families');
  s.route.entry = 'barricade';
  const held = newHarbor(s);
  const quay = structuredClone(held);
  const lost = newHarbor({ ...s, outcome: 'proof' });
  expect(harborActions(held)[1].detail).toContain('neighbors');
  stepHarbor(held, 0.75, E);
  stepHarbor(quay, 0.75, F);
  play(held, F);
  play(quay, E);
  play(lost, F);
  expect([held.enemy.strength, quay.enemy.strength, lost.enemy.strength]).toEqual([3, 4, 4]);
  expect(harborActions(held)[1].label).toContain('Send the crew');
  expect(harborActions(quay)[1].label).toContain('Trade the prison route');
  play(held, F, E);
  play(quay, F, E);
  expect(held).toMatchObject({ boarded: true, city: 'Merchants' });
  expect(quay).toMatchObject({ boarded: true, city: 'Army' });
});

it('puts Marcus in the column when his stolen docket goes public, but not with quiet proof', () => {
  const s = from('watch', 'both');
  s.route.entry = undefined;
  const posted = newHarbor({ ...s, alarm: true });
  const hidden = newHarbor({ ...s, alarm: true, outcome: 'families' });
  const quiet = newHarbor({ ...s, alarm: false });
  expect([posted.captive, hidden.captive, quiet.captive]).toEqual([true, false, false]);
  play(posted, E);
  expect(harborActions(posted)[0].label).toContain('Marcus');
  const rescue = structuredClone(posted);
  play(rescue, E, E);
  play(posted, F, E);
  expect([rescue.captive, rescue.boarded, posted.captive, posted.boarded]).toEqual([
    false,
    false,
    true,
    true,
  ]);
});

it('tells a strong crew to hold the signal when their neighbors can block the lane', () => {
  const s = from('watch', 'families');
  s.route.entry = 'barricade';
  const h = newHarbor(s);
  stepHarbor(h, 0.8, F);
  expect(h.message).toContain('Hold the signal');
  stepHarbor(h, 10);
  expect(h.secured).toBe('signal');
  expect(h.enemy.strength).toBe(3);
});

it('lets unlisted families conceal Marcus only at a held quay', () => {
  const s = from('watch', 'families', 12);
  s.alarm = false;
  const hidden = newHarbor(s);
  const signal = structuredClone(hidden);
  const publicList = newHarbor({ ...s, outcome: 'both' });
  expect(harborActions(hidden)[0].detail).toContain('smuggle');
  expect(publicList.ally.strength).toBe(hidden.ally.strength + 1);
  play(hidden, E, F, E);
  play(signal, F, F, E);
  play(publicList, E, F, E);
  expect(hidden).toMatchObject({ boarded: true, captive: false });
  expect(signal).toMatchObject({ boarded: true, captive: true });
  expect(publicList).toMatchObject({ boarded: true, captive: true });
});

it('warns before a private lift when a perfect diversion still cannot hold the quay', () => {
  const s = from('merchant', null, 4);
  s.route.entry = 'barricade';
  s.alarm = false;
  expect(signalActions(s, gate)[0].detail).toContain('8 gold');
  s.outcome = 'families';
  const h = newHarbor(s);
  expect(harborActions(h)[0].detail).toContain('8 gold');
  expect(harborActions(h)[1].detail).toContain('Marcus stays captive');
  expect(harborActions(newHarbor(s, true))[0].detail).toContain('smuggle');
  expect(harborObjective(h)[0]).toContain('quay first');
  const wrong = structuredClone(h);
  stepHarbor(wrong, 0.8, F);
  expect(wrong.message).toContain('intercept');
  stepHarbor(wrong, 0.1, E);
  expect(wrong.message).toContain('intercept');
  const signal = structuredClone(h);
  for (const [state, first, second] of [
    [h, F, E],
    [signal, E, F],
  ] as const) {
    stepHarbor(state, 0.8, first);
    if (first === E) expect(state.message).toContain('Switch to the signal');
    play(state, second, F, E);
  }
  expect(h).toMatchObject({ boarded: true, captive: true, city: 'Army' });
  expect(signal).toMatchObject({ boarded: true, captive: true, city: 'Merchants' });
});

it('uses published proof to block reinforcements only after drawing the patrol to the quay', () => {
  const s = from('army', null, 12);
  s.alarm = false;
  const enough = structuredClone(s);
  enough.route.gold = 16;
  expect(signalActions(s, gate).find((a) => a.key === 'KeyG')?.detail).toContain('luring');
  expect(signalActions(enough, gate).find((a) => a.key === 'KeyG')?.detail).not.toContain('luring');
  stepSignal(enough, gate, 2, 'KeyG');
  const funded = newHarbor(enough);
  expect(harborActions(funded)[1].detail).toContain('free');
  stepHarbor(funded, 0.8, E);
  stepHarbor(funded, 0.3, F);
  expect(funded.message).toContain('proof');
  stepHarbor(funded, 10);
  play(funded, F, E);
  expect(funded).toMatchObject({ city: 'Watch', gold: 8, boarded: true });
  stepSignal(s, gate, 2, 'KeyG');
  const h = newHarbor(s);
  expect(harborObjective(h)[0]).toContain('quay first');
  expect(harborActions(h)[1].detail).toContain('quay first');
  const charter = structuredClone(h);
  stepHarbor(charter, 0.8, E);
  expect(harborActions(charter).find((a) => a.key === 'KeyG')?.detail).toContain(
    'turn the families back',
  );
  stepHarbor(charter, 10, 'KeyG');
  expect(charter.message).toContain('turn the families back');
  stepHarbor(charter, 10, E);
  expect(charter.message).toContain('turn the families back');
  const direct = structuredClone(h);
  const reverse = structuredClone(h);
  const early = structuredClone(h);
  stepHarbor(h, 0.8, E);
  expect(h.message).toContain('Switch to the signal');
  stepHarbor(h, 0.3, F);
  expect(h.message).toContain('proof');
  stepHarbor(h, 10);
  expect(h.message).toContain('blocked reinforcements');
  expect(h.enemy.strength).toBe(4);
  expect(harborActions(h)[1].label).toContain('Send the crew');
  play(h, F, E);
  expect(h).toMatchObject({ city: 'Watch', gold: 4, boarded: true, captive: true });
  stepHarbor(reverse, 0.8, F);
  stepHarbor(early, 0.2, E);
  for (const missed of [direct, reverse, early]) {
    if (missed === reverse) {
      expect(harborActions(missed).map((a) => a.key)).toEqual([E, F, 'KeyG']);
      stepHarbor(missed, 20, E);
    } else play(missed, F);
    expect(missed.enemy.strength).toBe(5);
    expect(harborActions(missed)[1].label).toContain('Sell');
    play(missed, E, E);
    expect(missed).toMatchObject({ city: 'Army', rescued: true, boarded: false });
  }
});

it('at close, only an occupied post counts and the player never buys a crossing by default', () => {
  const h = newHarbor(from('watch', 'both', 12));
  stepHarbor(h, 0.25, E);
  const late = structuredClone(h);
  closeHarbor(late);
  expect(late).toMatchObject({
    city: 'Army',
    gold: 12,
    captive: true,
    sail: false,
    boarded: false,
  });
  expect(harborActions(late)).toEqual([]);
  stepHarbor(h, 20, F);
  expect(h.secured).toBeTruthy();
  closeHarbor(h);
  expect(h).toMatchObject({ city: 'Watch', sail: false });
  const saved = structuredClone(h);
  closeHarbor(h);
  expect(h).toEqual(saved);
});
