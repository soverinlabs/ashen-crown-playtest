import { expect, test } from 'vitest';
import { Group, Scene, Vector3 } from 'three/webgpu';
import { newPayroll, warehouseApproach, yardTurn } from '../src/sim/payroll';
import { cartStart, loadSeconds, newRoute, stepRoute } from '../src/sim/route-operation';
import { routeCargo } from '../src/frontier/world/route-cargo';
import { Solids } from '../src/frontier/ride/solids';
import type { FrontierContext } from '../src/frontier/types';

function loadedCart() {
  const route = newRoute({ ...newPayroll(), load: 'passage' });
  stepRoute(route, warehouseApproach, loadSeconds, 'KeyE');
  return route;
}

function rig(heightAt = (_x: number, _z: number) => 0) {
  const scene = new Scene(),
    saddle = new Group(),
    crate = new Group();
  saddle.name = 'MareSaddle';
  saddle.position.set(warehouseApproach.x, 0, warehouseApproach.z);
  saddle.rotation.y = Math.PI / 2;
  crate.name = 'WeaponsCrate';
  scene.add(saddle, crate);
  const solids = new Solids({ heightAt });
  const draw = routeCargo({
    scene,
    commander: { position: saddle.position.clone(), mounted: true, heading: saddle.rotation.y },
    terrain: { heightAt, solids },
  } as unknown as FrontierContext);
  const route = loadedCart();
  draw(route, 0);
  const get = (name: string) => scene.getObjectByName(name)!;
  return { route, saddle, draw, get, solids };
}

test.each([20, 30, 60])(
  'a steady 1 m/s walk produces no repeated brake and surge at %i Hz',
  (fps) => {
    const route = loadedCart();
    const p = { ...warehouseApproach };
    for (let i = 0; i < fps; i++) {
      const x = route.cargo.x;
      p.x += 1 / fps;
      stepRoute(route, p, 1 / fps);
      const speed = (route.cargo.x - x) * fps;
      if (i === 0) expect(speed).toBeLessThan(1);
      if (i > fps / 2) expect(speed).toBeCloseTo(1, 2);
    }
    stepRoute(route, p, 0.5);
    expect(route.towSpeed).toBe(0);
    expect(p.x - route.cargo.x).toBeCloseTo(2.8);
  },
);

test.each([30, 60])(
  'backing past the yard exit keeps the load moving toward the mill at %i Hz',
  (fps) => {
    const { route, draw, saddle } = rig();
    const start = 6.498;
    saddle.position.set(-221.098, 0, start);
    saddle.rotation.y = Math.PI;
    route.branch = 'road';
    route.progress = yardTurn.z - start - 2.8;
    route.cargo = { x: yardTurn.x, z: start + 2.8 };
    route.heading = Math.PI;
    for (let i = 1; i <= fps * 5; i++) {
      const before = route.cargo.z;
      saddle.position.z = start + (i * 1.8) / fps;
      stepRoute(route, saddle.position, 1 / fps, undefined, draw.clear);
      if (i > fps) expect((route.cargo.z - before) * fps).toBeGreaterThan(1.6);
    }
    expect(route).toMatchObject({ branch: 'mill', carrying: true });
    stepRoute(route, saddle.position, 0.5, undefined, draw.clear);
    expect(route.cargo.z - saddle.position.z).toBeCloseTo(2.63);
    for (let i = 0; i < 2 * fps; i++) {
      saddle.position.z -= 1.8 / fps;
      stepRoute(route, saddle.position, 1 / fps, undefined, draw.clear);
    }
    expect(route).toMatchObject({ branch: 'road', carrying: true });
    stepRoute(route, saddle.position, 0.5, undefined, draw.clear);
    expect(route.cargo.z - saddle.position.z).toBeCloseTo(2.8);
  },
);

test('a post stops a reverse at the fork and backing cannot turn sideways into the yard', () => {
  const { route, draw, solids, saddle } = rig();
  route.branch = 'road';
  route.progress = 0.2;
  route.cargo = { x: yardTurn.x, z: yardTurn.z - route.progress };
  route.heading = Math.PI;
  const stop = solids.add('trunk', yardTurn.x + 0.34, yardTurn.z + 1.05, 0.13, 1);
  saddle.position.set(yardTurn.x, 0, yardTurn.z - 2.1);
  stepRoute(route, saddle.position, 0.5, undefined, draw.clear);
  expect(route.branch).toBe('road');
  expect(route.towSpeed).toBe(0);
  const parked = { ...route.cargo };
  stop.active = false;
  saddle.position.set(yardTurn.x - 1.8, 0, yardTurn.z);
  stepRoute(route, saddle.position, 0.5, undefined, draw.clear);
  expect(route.cargo).toEqual(parked);
  saddle.position.set(yardTurn.x, 0, yardTurn.z - 2.1);
  stepRoute(route, saddle.position, 0.5, undefined, draw.clear);
  expect(route.branch).toBe('mill');
  expect(route.cargo.z).toBeGreaterThan(yardTurn.z + 0.5);
});

test('both wheels roll back on reversing and follow distinct arcs over sloped ground', () => {
  const { route, draw, get, saddle } = rig(
    (x, z) => 0.06 * (x - cartStart.x) + 0.04 * (z - cartStart.z),
  );
  const cart = get('ShipmentCart'),
    left = get('CargoLeftWheel'),
    right = get('CargoRightWheel');
  expect(cart.rotation.x).toBeCloseTo(-Math.atan(0.06));
  expect(cart.rotation.z).toBeCloseTo(-Math.atan(0.04));
  saddle.position.x += 1.8;
  stepRoute(route, saddle.position, 0.5);
  draw(route, 0.5);
  const angle = left.rotation.x;
  expect(angle).toBeCloseTo((1.8 * Math.hypot(1, 0.06)) / 0.5);
  saddle.position.x -= 0.75;
  stepRoute(route, saddle.position, 0.5);
  draw(route, 0.5);
  expect(saddle.position.x - route.cargo.x).toBeCloseTo(2.63);
  expect(left.rotation.x).toBeLessThan(angle);
  expect(right.rotation.x).toBeCloseTo(left.rotation.x);
  route.heading += 0.35;
  draw(route, 1 / 30);
  expect(left.rotation.x - right.rotation.x).toBeCloseTo((0.35 * 1.3) / 0.5);
});

test('shaft contact arrests a loaded cart and it resumes from that contact after clearance', () => {
  const { route, draw, solids, saddle } = rig();
  const trunk = solids.add('trunk', cartStart.x + 2.25, cartStart.z + 0.42, 0.13, 1);
  saddle.position.x += 1.8;
  stepRoute(route, saddle.position, 0.5, undefined, draw.clear);
  expect(route.towSpeed).toBe(0);
  expect(route.cargo.x).toBeGreaterThan(cartStart.x);
  expect(route.cargo.x).toBeLessThan(cartStart.x + 0.55);
  const parked = { ...route.cargo };
  stepRoute(route, saddle.position, 0.5, undefined, draw.clear);
  expect(route.cargo).toEqual(parked);
  trunk.active = false;
  stepRoute(route, saddle.position, 0.5, undefined, draw.clear);
  expect(route.cargo.x).toBeCloseTo(cartStart.x + 1.8);
});

test('both articulated traces follow the animated girth and slacken with a shorter span', () => {
  const { get, draw, saddle } = rig();
  const links = get('CargoHarness').children;
  function sag(side: number) {
    const half = side < 0 ? links.slice(0, 6) : links.slice(6);
    const target = saddle.localToWorld(new Vector3(side * 0.37, 1.175, -0.37));
    for (const [index, segment] of half.entries()) {
      const end = segment.localToWorld(new Vector3(0, 0, 1));
      expect(end.distanceTo(half[index + 1]?.position ?? target)).toBeLessThan(1e-6);
    }
    return (half[0].position.y + target.y) / 2 - half[3].position.y;
  }
  saddle.position.x += 0.3;
  saddle.position.y += 0.08;
  draw.hitch();
  for (const side of [-1, 1]) expect(sag(side)).toBeLessThan(0.05);
  const taut = links.map(link => link.position.clone());
  draw.hitch();
  expect(links.map(link => link.position)).toEqual(taut);
  saddle.position.x -= 0.45;
  draw.hitch();
  for (const side of [-1, 1]) expect(sag(side)).toBeGreaterThan(0.15);
});
