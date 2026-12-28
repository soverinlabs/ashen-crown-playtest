import { Group, Scene, Vector3 } from 'three/webgpu';
import { test, expect } from 'vitest';
import { Solids } from '../src/frontier/ride/solids';
import type { Terrain, FrontierContext } from '../src/frontier/types';
import { newPayroll } from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';
import { bell, gate as gatePoint, newSignal, stepSignal, watchPost } from '../src/sim/south-hollow';
import { signalRoad } from '../src/frontier/world/signal-road';
import { hollowGate } from '../src/frontier/world/hollow-gate';
import { handcart, path, type Split } from '../src/sim/split-shipment';

test('the lookout guides a moving cart, breaks off on retreat and stays by the received case', () => {
  const scene = new Scene();
  const draw = hollowGate({ scene, terrain: { heightAt: () => 0 } } as unknown as FrontierContext);
  const split: Split = {
    rack: { x: -233.5, z: 17.95 },
    lane: 'trees',
    lift: 2.2,
    distance: 0,
    phase: 'moving',
    withdraw: false,
    seen: false,
    diverted: false,
  };
  draw(0, null, 0, undefined, split);
  const person = scene.getObjectByName('HollowWatchLookout')!;
  const arm = scene.getObjectByName('WatchReceivingArm')!;
  const stationed = person.position.clone();
  const palm = () => arm.localToWorld(new Vector3(0, -0.625, 0.084)).y;
  const rest = palm();
  const road = path(split.rack, split.lane);
  split.distance =
    road.slice(1).reduce((d, p, i) => d + Math.hypot(p.x - road[i].x, p.z - road[i].z), 0) - 1;
  draw(0, null, 0.5, undefined, split);
  expect(palm()).toBeGreaterThan(rest + 0.7);
  const raised = palm();
  draw(0, null, 0, undefined, split);
  expect(palm()).toBe(raised);
  split.phase = 'retreat';
  draw(0, null, 0.5, undefined, split);
  expect(palm()).toBeCloseTo(rest, 1);
  split.phase = 'received';
  split.distance += 1;
  draw(0, null, 0, undefined, structuredClone(split));
  const cart = handcart(split);
  expect(person.position).toEqual(stationed);
  expect(person.rotation.y).toBeCloseTo(Math.atan2(cart.x - watchPost.x, cart.z - watchPost.z), 4);
  expect(palm()).toBeLessThan(rest + 0.4);
});

test.each(['barricade', 'escort'] as const)(
  'the %s operator holds the crank through a pause and the clerk posts public proof by hand',
  (entry) => {
    const terrain: Terrain = { heightAt: (x, z) => (x + 135) * 0.035 + (z - 74) * 0.043 };
    const solids = (terrain.solids = new Solids(terrain));
    const scene = new Scene();
    const draw = hollowGate({ scene, terrain } as FrontierContext);
    const get = (name: string) => scene.getObjectByName(name)!;
    const route = newRoute({ ...newPayroll(entry), load: 'passage' });
    route.pass = 'river';
    route.result = 'merchant';
    const s = newSignal(route);
    stepSignal(s, bell, 0, 'KeyF');
    const palm = (name: string) => get(name).localToWorld(new Vector3(0, -0.319, 0.084));
    const world = (name: string) => get(name).getWorldPosition(new Vector3());
    draw(0, null, 0, s);
    const actor = get(entry === 'barricade' ? 'HollowNeighbor' : 'HollowGateWorker');
    const planted = actor.position.clone();
    const hand = 'HollowWinchForearm';
    const start = palm(hand);
    let stopped = start;
    for (let i = 0; i < 150; i++) {
      if (i < 42 || i >= 76) stepSignal(s, gatePoint, 1 / 60, 'KeyE');
      solids.civilians.length = 0;
      draw(s.lift, s.outcome, 1 / 60, s);
      expect(actor.position).toEqual(planted);
      expect(palm(hand).distanceTo(world('HollowHandle'))).toBeLessThan(0.012);
      if (i === 41) stopped = palm(hand);
      if (i >= 42 && i < 76) expect(palm(hand).distanceTo(stopped)).toBeLessThan(0.012);
    }
    expect(stopped.distanceTo(start)).toBeGreaterThan(0.42);
    expect(s.outcome).toBe('families');
    expect(get('HollowRegister').visible).toBe(false);
    draw(0, null, 0);
    const page = get('HollowRegister');
    const posted = page.position.clone();
    let previous: Vector3 | undefined;
    for (let i = 0; i < 154; i++) {
      solids.civilians.length = 0;
      const busy = draw(0, 'proof', 1 / 60, s);
      expect(busy).toBe(i < 78);
      expect(page.visible).toBe(true);
      if (i < 59)
        expect(palm('HollowClerkForearm').distanceTo(world('HollowPostingGrip'))).toBeLessThan(
          0.012,
        );
      if (previous) expect(previous.distanceTo(page.position)).toBeLessThan(0.09);
      if (i > 56) expect(page.position).toEqual(posted);
      previous = page.position.clone();
      expect(get('HollowBarrier').rotation.z).toBe(0);
    }
    expect(get('HollowParent').position.z).toBe(77);
  },
);

test('South Hollow barrier, register and family follow separate decisions and reset', () => {
  const terrain: Terrain = { heightAt: (x, z) => x * 0.035 + z * 0.22 };
  const grid = (terrain.solids = new Solids(terrain));
  const scene = new Scene();
  const gate = hollowGate({ scene, terrain } as FrontierContext);
  const bar = scene.getObjectByName('HollowBarrier')!;
  const page = scene.getObjectByName('HollowRegister')!;
  const parent = scene.getObjectByName('HollowParent')!;
  const blocked = () => !!grid.nearest(-135, 74, 0.42);
  expect(blocked()).toBe(false);
  gate(0.5, null, 0);
  expect(blocked()).toBe(true);
  expect(bar.rotation.z).toBeGreaterThan(0);
  expect(scene.getObjectByName('HollowWinch')!.rotation.z).toBeGreaterThan(bar.rotation.z);
  gate(0.999, null, 1);
  expect(blocked()).toBe(true);
  gate(1, 'sealed', 1);
  expect(bar.rotation.z).toBe(0);
  expect(page.visible).toBe(false);
  gate(0, 'proof', 2);
  expect(page.visible).toBe(true);
  expect(parent.position.z).toBe(77);
  for (const outcome of ['families', 'both'] as const) {
    expect(gate(1, outcome, 0)).toBe(true);
    for (let i = 0; i < 540; i++) {
      grid.civilians.length = 0;
      gate(1, outcome, 1 / 60);
      for (const { x, y, z } of grid.civilians) {
        if (grid.nearest(x, z, 0.38) || y !== terrain.heightAt(x, z))
          throw Error('family obstructed or off ground');
      }
    }
    expect(grid.civilians.length).toBe(2);
    expect(blocked()).toBe(false);
    expect(parent.position.z).toBe(67);
    expect(gate(1, outcome, 0)).toBe(false);
    expect(page.visible).toBe(outcome === 'both');
    gate(0, null, 0);
    expect(parent.position.z).toBe(77);
    expect(page.visible).toBe(false);
    expect(blocked()).toBe(true);
  }
  gate.show(false);
  expect(blocked()).toBe(false);
  expect(grid.nearest(-137.4, 74, 0.1)).toBeUndefined();
});

test.each([true, false])(
  'private paper passes hand to hand without raising the bar (mounted %s)',
  (mounted) => {
    const terrain: Terrain = { heightAt: (x, z) => (x + 135) * 0.02 + (z - 71) * 0.01 };
    const grid = (terrain.solids = new Solids(terrain));
    const scene = new Scene();
    const commander = { mounted, position: new Vector3(-135, 0, 71), heading: 0 };
    const palm = new Group();
    palm.scale.setScalar(0.01);
    palm.position.set(-134.62, mounted ? 1.78 : 0.92, 71.12);
    const rider = Object.assign(new Group(), {
      skeleton: { getBoneByName: (name: string) => (name === 'LeftHand' ? palm : undefined) },
    });
    rider.name = 'char1';
    scene.add(rider, palm);
    const gate = hollowGate({ scene, terrain, commander } as FrontierContext);
    const node = (name: string) => scene.getObjectByName(name)!;
    const clerk = node('HollowClerk'),
      writ = node('HollowExemption');
    gate(0, null, 0);
    const start = clerk.position.clone();
    expect(writ.visible).toBe(false);
    expect(grid.nearest(start.x, start.z, 0.1)).toBeDefined();
    let finished = false;
    let previous: Vector3 | undefined;
    for (let i = 0; i < 240; i++) {
      grid.civilians.length = 0;
      const was = clerk.position.clone();
      finished = !gate(0, 'exemption', 1 / 60);
      expect(clerk.position.distanceTo(was)).toBeLessThan(0.033);
      expect(clerk.position.y).toBeCloseTo(terrain.heightAt(clerk.position.x, clerk.position.z));
      expect(node('HollowRegister').visible).toBe(false);
      expect(node('HollowBarrier').rotation.z).toBe(0);
      expect(node('HollowParent').position.z).toBe(77);
      expect(node('HollowChild').position.z).toBeCloseTo(77.43);
      expect(grid.nearest(-135, 74, 0.42)).toBeDefined();
      if (writ.visible) {
        if (!previous) expect(writ.position.distanceTo(palm.position)).toBeLessThan(0.25);
        else expect(writ.position.distanceTo(previous)).toBeLessThan(0.1);
        previous = writ.position.clone();
      }
      if (finished) break;
    }
    expect(finished).toBe(true);
    expect(writ.visible).toBe(true);
    const grip = node('HollowClerkForearm').localToWorld(new Vector3(0, -0.32, 0.085));
    expect(writ.position.distanceTo(grip)).toBeLessThan(0.15);
    expect(grid.nearest(start.x, start.z, 0.1)).toBeUndefined();
    gate(0, null, 0);
    expect(writ.visible).toBe(false);
    expect(clerk.position).toEqual(start);
  },
);

test.each(['Tomas', 'Marcus’s witness'] as const)(
  '%s can sign a pass the clerk raises while the Watch takes the harbor road',
  (witness) => {
    const terrain: Terrain = { heightAt: () => 0 };
    const scene = new Scene();
    const draw = hollowGate({ scene, terrain } as FrontierContext);
    const route = newRoute({ ...newPayroll('watch'), load: 'passage' });
    route.result = 'watch';
    route.pass = 'escort';
    route.witness = witness;
    const s = newSignal(route);
    const pass = scene.getObjectByName('HollowSignedPass')!;
    const palm = () => pass.getWorldPosition(new Vector3());
    stepSignal(s, bell, 0, 'Digit1');
    draw(0, null, 0, s);
    expect(pass.visible).toBe(false);
    stepSignal(s, gatePoint, 1.5, 'KeyG');
    expect(s.outcome).toBe('both');
    draw(s.lift, s.outcome, 0, s);
    const start = palm();
    const giver = scene.getObjectByName('GateSignerHand')!;
    expect(pass.parent).toBe(giver);
    draw(s.lift, s.outcome, 0.45, s);
    const contact = palm();
    draw(s.lift, s.outcome, 0.01, s);
    expect(pass.parent).not.toBe(giver);
    expect(contact.distanceTo(palm())).toBeLessThan(0.04);
    expect(giver.localToWorld(new Vector3(0, -0.319, 0.084)).distanceTo(palm())).toBeLessThan(0.04);
    expect(pass.visible).toBe(true);
    expect(palm().y).toBeGreaterThan(start.y + 0.39);
    expect(scene.getObjectByName('HollowExemption')!.visible).toBe(false);
    expect(scene.getObjectByName('HollowRegister')!.visible).toBe(true);
    draw(s.lift, s.outcome, 3.2, s);
    expect(pass.visible).toBe(true);
    expect(scene.getObjectByName('HollowParent')!.position.z).toBeLessThan(74);
    draw(0, null, 0);
    expect(pass.visible).toBe(false);
    const local = newSignal(route);
    stepSignal(local, bell, 0, 'KeyF');
    stepSignal(local, gatePoint, 1.5, 'KeyG');
    expect(local.outcome).toBe('both');
    draw(local.lift, local.outcome, 0.46, local);
    expect(pass.visible).toBe(false);
  },
);

test('the Watch lookout salutes, walks the ordered road and resets for replay', () => {
  const terrain: Terrain = { heightAt: (x, z) => x * 0.035 + z * 0.025 };
  const solids = (terrain.solids = new Solids(terrain));
  const scene = new Scene();
  const commander = { position: new Vector3(bell.x, 0, bell.z), mounted: true };
  const ctx = { scene, terrain, commander } as FrontierContext;
  scene.add(signalRoad(ctx));
  const draw = hollowGate(ctx);
  const person = scene.getObjectByName('HollowWatchLookout')!;
  const route = newRoute({ ...newPayroll('watch'), load: 'passage' });
  route.pass = 'escort';
  route.result = 'watch';
  for (const order of ['Digit1', 'KeyF']) {
    const s = newSignal(route);
    draw(0, null, 0, s);
    expect(person.visible).toBe(true);
    expect(person.position.x).toBe(watchPost.x);
    expect(person.position.z).toBe(watchPost.z);
    stepSignal(s, bell, 0, order);
    const start = person.position.clone();
    draw(0, null, 0.24, s);
    expect(person.position).toEqual(start);
    let previous = start;
    for (let i = 0; i < 18 * 30; i++) {
      solids.civilians.length = 0;
      draw(0, null, 1 / 30, s);
      const { x, y, z } = person.position;
      if (
        previous.distanceTo(person.position) > 0.06 ||
        solids.nearest(x, z, 0.32) ||
        y !== terrain.heightAt(x, z)
      )
        throw Error('escort left the road');
      previous = person.position.clone();
    }
    if (order === 'Digit1') expect(person.position.x).toBeLessThan(-154);
    else expect(person.position.z).toBeGreaterThan(72);
    solids.civilians.length = 0;
    draw(0, null, 0);
    expect(person.visible).toBe(false);
    expect(solids.civilians).not.toContain(person.position);
  }
});
