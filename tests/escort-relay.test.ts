import { Scene, Vector3 } from 'three/webgpu';
import { test, expect } from 'vitest';
import type { FrontierContext } from '../src/frontier/types';
import { hollowGate } from '../src/frontier/world/hollow-gate';
import { prepareHarbor, harborOperation } from '../src/frontier/world/harbor-operation';
import { newPayroll } from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';
import { newSignal, stepSignal, bell, gate } from '../src/sim/south-hollow';
import { newHarbor, stepHarbor } from '../src/sim/harbor-operation';

test('the gate escort reaches the signal, covers the rescue and returns to Hollow on replay', () => {
  const scene = new Scene();
  const commander = { position: new Vector3(bell.x, 0, bell.z), mounted: true };
  const ctx = { scene, terrain: { heightAt: () => 0 }, commander } as unknown as FrontierContext;
  prepareHarbor(ctx);
  const draw = harborOperation(ctx);
  const showGate = hollowGate(ctx);
  const guard = scene.getObjectByName('HollowWatchEscort')!;
  const parent = scene.getObjectByName('HollowParent')!;
  const child = scene.getObjectByName('HollowChild')!;
  const post = guard.parent;
  const route = newRoute({ ...newPayroll(undefined, 0), load: 'evidence', caseOwner: 'player' });
  route.result = 'watch';
  route.pass = 'escort';
  route.witness = 'Tomas';
  for (const signed of [true, false]) {
    if (!signed) delete route.witness;
    const signal = newSignal(route);
    showGate(0, null, 0, signal);
    stepSignal(signal, bell, 0, signed ? 'Digit1' : 'KeyF');
    for (let i = 0; i < 180; i++) showGate(0, null, 1 / 30, signal);
    expect(signal.escortOrder).toBe(signed ? 'signal' : 'gate');
    stepSignal(signal, gate, 2, 'KeyG');
    const harbor = newHarbor(signal);
    draw(harbor, 0);
    expect(scene.getObjectByName('HarborParent')).toBe(parent);
    expect(scene.getObjectByName('HarborChild')).toBe(child);
    expect(child.scale.x).toBe(0.66);
    const understudy = scene.getObjectByName('WatchUnit3')!;
    expect(guard.parent === post).toBe(!signed);
    expect(understudy.visible).toBe(!signed);
    const start = guard.position.clone();
    stepHarbor(harbor, 5, 'KeyF');
    draw(harbor, 5);
    const signalPos = guard.position.clone();
    if (signed) {
      expect(signalPos.z).toBeLessThan(-89);
      expect(signalPos.distanceTo(start)).toBeGreaterThan(6);
    } else expect(signalPos).toEqual(start);
    stepHarbor(harbor, 20, 'KeyE');
    draw(harbor, 5);
    expect(harbor.secured).toBe(signed ? 'signal' : null);
    expect(guard.position).toEqual(signalPos);
    draw(undefined, 0);
    expect(scene.getObjectByName('HollowParent')).toBe(parent);
    expect(scene.getObjectByName('HollowChild')).toBe(child);
    expect(guard.parent).toBe(post);
  }
});

test('same bell order releases the standard bearer only after the public register is secured', () => {
  const scene = new Scene();
  const ctx = { scene, terrain: { heightAt: () => 0 } } as unknown as FrontierContext;
  const draw = harborOperation(ctx);
  const showGate = hollowGate(ctx);
  const guard = scene.getObjectByName('HollowWatchEscort')!;
  const flag = scene.getObjectByName('WatchRoadStandard')!;
  const home = guard.parent;
  for (const saved of [true, false]) {
    const route = newRoute({ ...newPayroll(undefined, 0), load: 'evidence', caseOwner: 'player' });
    route.result = 'watch';
    route.pass = 'escort';
    if (saved) route.witness = 'Tomas';
    const s = newSignal(route);
    stepSignal(s, bell, 0, 'Digit1');
    showGate(0, null, 0, s);
    const start = guard.position.clone();
    showGate(0, null, 6, s);
    expect(guard.position).toEqual(start);
    stepSignal(s, gate, 1.5, saved ? 'KeyG' : 'KeyE');
    expect(s.outcome).toBe(saved ? 'both' : 'families');
    for (let frame = 0; frame < 78; frame++) showGate(1, s.outcome, 1 / 30, s);
    if (saved) expect(guard.position.z).toBeLessThan(start.z - 2);
    else expect(guard.position).toEqual(start);
    const h = newHarbor(s);
    draw(h, 0);
    expect(guard.parent === home).toBe(!saved);
    expect(guard.getObjectByName('WatchRoadStandard')).toBe(flag);
    draw(undefined, 0);
    expect(guard.parent).toBe(home);
  }
});
