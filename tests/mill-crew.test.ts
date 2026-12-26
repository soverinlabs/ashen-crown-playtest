import { Scene, Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import { restoreOperation } from '../src/frontier/flow/operation-save';
import type { FrontierContext } from '../src/frontier/types';
import { harborOperation } from '../src/frontier/world/harbor-operation';
import { routeOperationWorld } from '../src/frontier/world/route-operation';
import { harborActions, millHands, newHarbor, stepHarbor } from '../src/sim/harbor-operation';
import { pledge } from '../src/sim/shipment';
import { newPayroll } from '../src/sim/payroll';
import { merchantHandoff, newRoute, stepRoute, watchFork } from '../src/sim/route-operation';
import { newSignal, stepSignal, gate, bell } from '../src/sim/south-hollow';

function pending(entry: 'mill' | 'watch' = 'mill', proof = true, short = false, pledged = false) {
  const state = {
    ...newPayroll(entry, 2),
    load: 'evidence' as const,
    caseOwner: 'player' as const,
  };
  const route = newRoute(state);
  Object.assign(route, {
    loaded: true,
    carrying: true,
    branch: 'mill',
    cargo: { ...merchantHandoff },
  });
  if (pledged) route.shipment = pledge('verify');
  if (short) Object.assign(route, { inspection: 'seized', inspectionTime: 1 });
  stepRoute(route, merchantHandoff, 0, 'KeyE');
  const signal = newSignal(route);
  stepSignal(signal, bell, 0, 'KeyF');
  stepSignal(signal, gate, 2, proof ? 'KeyG' : 'KeyE');
  const harbor = newHarbor(signal);
  stepHarbor(harbor, 0.85, 'KeyF');
  stepHarbor(harbor, 10, 'KeyE');
  expect(harbor.secured).toBe('quay');
  const start = {
    ...gate,
    hx: gate.x,
    hz: gate.z,
    facing: 0,
    horseHeading: 0,
    mounted: true,
    woods: {},
  };
  const save = () =>
    restoreOperation(
      JSON.parse(
        JSON.stringify({
          state,
          route,
          signal,
          harbor,
          start,
          started: true,
          takeOnArrival: false,
        }),
      ),
      start,
    ).harbor!;
  return { harbor, save };
}
it('uses the same two fed ferry hands for a rescue with real contact, or keeps their family seats', () => {
  const { harbor: h, save } = pending();
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  draw(h, 0);
  const men = [0, 1].map((i) => scene.getObjectByName('Dockhand' + i)!);
  const jailer = scene.getObjectByName('HarborJailer')!;
  expect(harborActions(h).find((a) => a.key === 'KeyG')?.detail).toContain('Families stay ashore');
  const post = { ...h.ally };
  let separation = Infinity;
  let resumed;
  for (let i = 0; i < 180 && h.phase === 'counter'; i++) {
    const prev = men[1].position.clone();
    stepHarbor(h, 1 / 30, i === 0 ? 'KeyG' : undefined);
    if (i === 19) resumed = save();
    draw(h, 1 / 30);
    expect(men[1].position.distanceTo(prev)).toBeLessThan(0.1);
    expect(h.ally.x).toBeCloseTo(post.x);
    expect(h.ally.z).toBeCloseTo(post.z);
    if (h.dockhands?.moving) expect(h.captive).toBe(true);
    for (const m of men) {
      for (const group of ['ArmyUnit', 'WatchUnit']) {
        for (let j = 0; j < 4; j++) {
          const other = scene.getObjectByName(group + j)!;
          if (other.visible)
            separation = Math.min(separation, m.position.distanceTo(other.position));
        }
      }
    }
  }
  expect(men[1].position.distanceTo(jailer.position)).toBeLessThan(1.2);
  expect(h).toMatchObject({
    phase: 'settle',
    rescued: true,
    captive: false,
    secured: 'quay',
    gold: 10,
  });
  stepHarbor(resumed!, 10);
  expect(resumed!).toMatchObject({
    phase: 'settle',
    rescued: true,
    captive: false,
    secured: 'quay',
    gold: 10,
  });
  stepHarbor(h, 0, 'KeyE');
  expect(h.boarded).toBe(false);
  expect(separation).toBeGreaterThan(0.65);
});
it('keeps Sabina’s berth after a rescue only for the price of giving up the port', () => {
  const { harbor: h } = pending('mill', true, false, true);
  stepHarbor(h, 10, 'KeyG');
  expect(h).toMatchObject({ rescued: true, sabinaBerth: true });
  const keep = structuredClone(h);
  stepHarbor(keep, 0, 'KeyE');
  stepHarbor(h, 0, 'KeyG');
  expect(keep).toMatchObject({ boarded: false, city: 'Watch' });
  expect(h).toMatchObject({ boarded: true, city: 'Merchants' });
});
it('recalls the crew before the jailer yields and lets the families board instead', () => {
  const { harbor: h } = pending();
  stepHarbor(h, 1.5, 'KeyG');
  stepHarbor(h, 0.2, 'KeyF');
  expect(h.dockhands?.moving).toBe(true);
  stepHarbor(h, 12);
  expect(h.dockhands).toMatchObject({ ...millHands, target: 'quay', moving: false });
  stepHarbor(h, 0, 'KeyE');
  expect(h).toMatchObject({ boarded: true, rescued: false, captive: true, gold: 10 });
});
it('loses the quay to a larger force and never grants the same crew without grain or ammunition', () => {
  const { harbor: h } = pending('mill', false);
  stepHarbor(h, 10, 'KeyG');
  expect(h).toMatchObject({ rescued: true, secured: null });
  for (const { harbor, save } of [pending('watch', false), pending('mill', true, true)]) {
    expect(harborActions(harbor).some((a) => a.key === 'KeyG')).toBe(false);
    harbor.fedMill = true;
    expect(save).toThrow('Invalid operation checkpoint');
  }
});
it.each(['watch', 'mill'] as const)(
  'the captain denied grain by supplying %s turns away and lowers the flag before delivery',
  (entry) => {
    const scene = new Scene();
    const position = new Vector3();
    const draw = routeOperationWorld({
      scene,
      commander: { position, mounted: true },
      terrain: { heightAt: () => 0 },
    } as unknown as FrontierContext);
    const station = entry === 'watch' ? 'merchant' : 'watch';
    const dest = entry === 'watch' ? merchantHandoff : watchFork;
    const s = newRoute({ ...newPayroll(entry, 2), load: 'evidence', caseOwner: 'player' });
    Object.assign(s, { loaded: true, carrying: true, cargo: { ...dest } });
    position.set(dest.x, 0, dest.z);
    draw(s, 0);
    const captain = scene.getObjectByName(station + 'Receiver')!;
    const flag = scene.getObjectByName(station + 'Standard')!;
    const yaw = captain.rotation.y;
    for (let frame = 0; frame < 30; frame++) draw(s, 1 / 30);
    expect(captain.rotation.y - yaw).toBeGreaterThan(1);
    expect(flag.position.y).toBeLessThan(2);
    stepRoute(s, dest, 0, station === 'watch' ? 'KeyF' : 'KeyE');
    for (let frame = 0; frame < 30; frame++) draw(s, 1 / 30);
    expect(captain.rotation.y).toBeCloseTo(yaw, 1);
    expect(flag.position.y).toBeGreaterThan(3.8);
  },
);
