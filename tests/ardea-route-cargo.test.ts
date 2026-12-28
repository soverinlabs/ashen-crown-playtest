import {routeOperationWorld} from '../src/frontier/world/route-operation';
import {dispatchCase,advanceCase,handcart} from '../src/sim/split-shipment';
import { expect, test } from 'vitest';
import { Box3, Mesh, Scene, Vector3 } from 'three/webgpu';
import { newPayroll, warehouseApproach, warehouseLoad, yardTurn } from '../src/sim/payroll';
import {
  cartStart,
  loadSeconds,
  merchantHandoff,
  newRoute,
  paths,
  stepRoute,
  transferring,
  transferSeconds,
  type RouteOperation,
} from '../src/sim/route-operation';
import { payrollScene } from '../src/frontier/world/payroll';
import { routeCargo } from '../src/frontier/world/route-cargo';
import type { FrontierContext } from '../src/frontier/types';
import { Solids } from '../src/frontier/ride/solids';

function setup(heightAt = (_x: number, _z: number) => 0) {
  const scene = new Scene(),
    position = new Vector3(warehouseApproach.x, 0, warehouseApproach.z);
  const solids = new Solids({ heightAt });
  const ctx = {
    scene,
    commander: { position, mounted: true, heading: Math.PI / 2 },
    terrain: { heightAt, solids },
  } as unknown as FrontierContext;
  const payroll = newPayroll();
  payroll.load = 'passage';
  const route = newRoute(payroll);
  const draw = payrollScene(ctx),
    cargo = routeCargo(ctx);
  function frame(s: RouteOperation | undefined, dt = 0, key?: string) {
    solids.civilians.length = 0;
    if (s) stepRoute(s, position, dt, key);
    draw(payroll, dt, s?.loaded);
    cargo(s, dt);
    scene.updateMatrixWorld();
  }
  frame(undefined);
  const get = (name: string) => scene.getObjectByName(name)!;
  return {
    context:ctx,
    cargo,
    position,
    route,
    frame,
    get,
    solids,
    scene,
    crate: get('WeaponsCrate'),
    cart: get('ShipmentCart'),
  };
}

test('hoist lifts the inspected shipment itself, pauses and seats it inside the wagon before towing', () => {
  const { route, frame, get, crate, cart, scene } = setup();
  const start = crate.position.clone();
  expect(start.x).toBe(warehouseLoad.x);
  frame(route, 0, 'KeyE');
  expect(crate.position.distanceTo(start)).toBeLessThan(1e-6);
  frame(route, 0.45);
  expect(get('CargoSling').visible).toBe(true);
  expect(get('CargoTies').visible).toBe(false);
  expect(get('CargoHarness').visible).toBe(false);
  expect(crate.position.x).toBeGreaterThan(cartStart.x);
  expect(crate.position.x).toBeLessThan(start.x);
  expect(crate.position.y).toBeGreaterThan(1.4);
  expect(get('CargoPulley').position.x).toBeCloseTo(crate.position.x);
  const mid = crate.position.clone();
  frame(route);
  expect(crate.position.equals(mid)).toBe(true);
  frame(route, loadSeconds - 0.45);
  expect(get('CargoHarness').visible).toBe(true);
  expect(get('CargoSling').visible).toBe(false);
  expect(get('CargoTies').visible).toBe(true);
  const chest = new Box3().setFromObject(crate, true);
  expect(chest.min.y).toBeCloseTo(0.745);
  expect(chest.max.y).toBeLessThan(1.7);
  expect(crate.position.distanceTo(cart.localToWorld(new Vector3(0, 0.23, 0)))).toBeLessThan(1e-6);
  expect(scene.getObjectsByProperty('name', 'WeaponsCrate')).toEqual([crate]);
  frame(undefined);
  expect(crate.position.equals(start)).toBe(true);
  expect(get('CargoHarness').visible).toBe(false);
});

test('wheels, hitch and contact follow the axle through towing, release, recovery and turn', () => {
  const { route, frame, get, position, cart, crate, solids } = setup(
    (x) => 0.05 * (x - cartStart.x),
  );
  frame(route, loadSeconds, 'KeyE');
  position.x += 1.8;
  frame(route, 0.5);
  expect(cart.position.x).toBeCloseTo(cartStart.x + 1.8);
  expect(cart.children[0].rotation.x).toBeCloseTo(3.6);
  const harness = get('CargoHarness');
  const first = harness.children[0];
  expect(
    first.position.distanceTo(cart.localToWorld(new Vector3(-0.42, 0.12, 1.49 * 1.14))),
  ).toBeLessThan(1e-6);
  frame(route, 0, 'KeyQ');
  expect(harness.visible).toBe(false);
  const parked = crate.position.clone();
  position.x += 1;
  frame(route, 0.5);
  expect(crate.position.equals(parked)).toBe(true);
  position.x -= 1;
  frame(route, 0, 'KeyE');
  expect(harness.visible).toBe(true);
  route.heading = 0;
  frame(route);
  expect(cart.rotation.z).toBeCloseTo(Math.atan(0.05));
  const axle = solids.civilians.at(-1)!;
  expect(axle.x).toBeCloseTo(cart.position.x + 0.38);
  expect(axle.z).toBeCloseTo(cart.position.z + 1.12 * 1.14);
  expect(crate.position.distanceTo(cart.localToWorld(new Vector3(0, 0.23, 0)))).toBeLessThan(1e-6);
  frame(undefined);
  expect(cart.children[0].rotation.x).toBe(0);
});

test.each(['mill', 'road'] as const)(
  'rider and cart clear each other up to the %s handover',
  (branch) => {
    const { route, frame, get, position, cart, crate, solids } = setup();
    frame(route, loadSeconds, 'KeyE');
    let closest = Infinity;
    for (const to of [yardTurn, ...paths[branch].map((e) => e.b)]) {
      const dx = to.x - position.x,
        dz = to.z - position.z;
      const steps = Math.ceil(Math.hypot(dx, dz) / 0.15);
      for (let i = 0; i < steps; i++) {
        position.x += dx / steps;
        position.z += dz / steps;
        frame(route, 1 / 30);
        if (transferring(route)) frame(route, transferSeconds);
        for (const q of solids.civilians.slice(-8))
          closest = Math.min(closest, Math.hypot(q.x - position.x, q.z - position.z));
      }
    }
    expect(closest).toBeGreaterThan(1);
    expect(route.carrying).toBe(true);
    frame(route, 0, 'KeyE');
    expect(route.result).toBe(branch === 'mill' ? 'merchant' : 'army');
    expect(get('CargoHarness').visible).toBe(false);
    const parked = crate.position.clone();
    position.z += 8;
    frame(route, 1);
    if (branch === 'road') expect(parked.equals(crate.position)).toBe(true);
    else expect(crate.position.distanceTo(parked)).toBeGreaterThan(2);
    expect(crate.visible).toBe(true);
    expect(cart.position.x).toBe(route.cargo.x);
    expect(cart.position.z).toBe(route.cargo.z);
  },
);

test.each([2.8, 4.49, 0.3])('mill takes one crate from a wagon stopped %sm short', (stop) => {
  const { route, frame, get, crate, cart, scene, solids } = setup(
    (x, z) => 0.075 * (x - merchantHandoff.x) + 0.045 * (z - merchantHandoff.z),
  );
  const { dx, dz } = paths.mill.at(-1)!;
  route.loaded = route.carrying = true;
  route.heading = Math.atan2(dx, dz);
  route.cargo.x = merchantHandoff.x - dx * stop;
  route.cargo.z = merchantHandoff.z - dz * stop;
  frame(route);
  const start = crate.position.clone();
  const skid = get('MillReceivingSkid'),
    line = get('MillHoistLine'),
    sling = get('MillSling');
  const ties = get('CargoTies');
  const seat = skid.position.clone().add(new Vector3(0, 0.345, 0));
  expect(solids.free(skid.position.x, skid.position.z, 0.32, 0)).toBe(false);
  expect(solids.free(merchantHandoff.x, merchantHandoff.z, 0.65, 0)).toBe(true);
  // Hold the result fixed as the scene advances, as on a paused or restored route.
  route.result = 'merchant';
  route.carrying = false;
  const saved = structuredClone(route);
  frame(route, 0.2);
  expect(crate.position.distanceTo(start)).toBeLessThan(1e-6);
  expect(ties.visible).toBe(true);
  const parked = cart.position.clone();
  for (let i = 1; i <= 62; i++) {
    const before = crate.position.clone();
    frame(route, 0.02);
    expect(ties.visible).toBe(false);
    expect(cart.position.equals(parked)).toBe(true);
    expect(crate.position.distanceTo(before)).toBeLessThan(0.22);
    expect(sling.position.distanceTo(crate.position)).toBeLessThan(1e-6);
    const end = line.localToWorld(new Vector3(0, -1, 0));
    const hook = sling.localToWorld(new Vector3(0, 1.46, 0));
    expect(end.distanceTo(hook)).toBeLessThan(1e-5);
    if (i === 24) {
      const hold = crate.position.clone();
      frame(route);
      expect(crate.position.equals(hold)).toBe(true);
      expect(new Box3().setFromObject(crate, true).min.y).toBeGreaterThan(
        new Box3().setFromObject(cart, true).max.y,
      );
    }
  }
  expect(crate.position.distanceTo(seat)).toBeLessThan(1e-6);
  expect(new Box3().setFromObject(crate, true).min.y).toBeCloseTo(skid.position.y + 0.36);
  frame(route, 0.5);
  expect(sling.position.y).toBeGreaterThan(crate.position.y + 1.5);
  expect(scene.getObjectsByProperty('name', 'WeaponsCrate')).toEqual([crate]);
  expect(route).toEqual(saved);
  frame(saved);
  expect(crate.position.distanceTo(seat)).toBeLessThan(1e-6);
  expect(ties.visible).toBe(false);
  frame(undefined);
  expect(crate.position.x).toBe(warehouseLoad.x);
  expect(crate.position.z).toBe(warehouseLoad.z);
});

test('the porter and the original ammunition case leave the wagon together',()=>{
 const {context,scene,route,get,cart}=setup();
 const draw=routeOperationWorld(context);
 Object.assign(route,{entry:'mill',grainCrew:'mill',millGuard:{x:-216.1,z:28,action:'watch'},
  loaded:true,carrying:true,cargo:{x:-233.36,z:16.4},convoy:{phase:'waiting',driver:{x:-234.68,z:16.4}}});
 dispatchCase(route,'trees',false);
 const rider={x:-230.56,z:16.4};
 for(let i=0;i<480;i++)advanceCase(route,rider,1/60);
 draw(route,1/60,cart);
 scene.updateMatrixWorld();
 const hand=handcart(route.split!);
 expect(get('PorterHandcart').visible).toBe(true);
 expect(get('AmmunitionCase').position.x).toBeCloseTo(hand.x,3);
 expect(get('WarehousePorter').position.distanceTo(get('PorterHandcart').position)).toBeCloseTo(1.43,2);
 expect(scene.getObjectsByProperty('name','WarehousePorter')).toHaveLength(1);
 expect(scene.getObjectsByProperty('name','AmmunitionCase')).toHaveLength(1);
});

test.each([30, 60, 120])('traces sag, lag behind the girth and settle at %i Hz', (hz) => {
  const { route, position, frame, cargo, get } = setup();
  frame(route, loadSeconds, 'KeyE');
  const links = get('CargoHarness').children;
  const midpoint = links[3].position;
  const tip = () => links[5].localToWorld(new Vector3(0, 0, 1));
  const saved = structuredClone(route);
  for (let i = 0; i < hz; i++) cargo(route, 1 / hz);
  expect(midpoint.y).toBeLessThan((links[0].position.y + tip().y) / 2 - 0.05);
  const initial = midpoint.z;
  position.z += 0.15;
  cargo(route, 1 / hz);
  expect(Math.abs(midpoint.z - initial)).toBeLessThan(0.07);
  const paused = midpoint.clone();
  cargo.hitch();
  expect(midpoint.equals(paused)).toBe(true);
  for (let i = 0; i < hz * 2; i++) cargo(route, 1 / hz);
  expect(midpoint.z - initial).toBeCloseTo(0.075, 1);
  expect(tip().z).toBeCloseTo(position.z + 0.37, 5);
  expect(route).toEqual(saved);
  route.carrying = false;
  cargo(route, 0);
  position.z += 0.7;
  route.carrying = true;
  cargo(route, 0.5);
  expect(midpoint.z).toBeCloseTo((links[0].position.z + tip().z) / 2);
});

test('solid lifting gear stays ashore through ferry, interrupted lift and restore', () => {
  const { route, cargo, get, scene, crate } = setup();
  route.loaded = true;
  route.grainCrew = 'mill';
  route.cargo = { x: merchantHandoff.x, z: merchantHandoff.z + 3.9 };
  const mast = get('MillMast').position.clone();
  for (const name of ['WarehouseRail', 'CargoPulley', 'CargoSling', 'WarehouseHoistLine',
    'MillMast', 'MillJib', 'MillPulley', 'MillSling', 'MillHoistLine']) {
    const mesh = get(name) as Mesh;
    expect(mesh.material).toMatchObject({ transparent: false, opacity: 1, depthWrite: true });
  }
  for (const ferry of [0, 0.62, 1.13, 0.45, 0, 1, 1.44, 1.8, 2.6, 3.6]) {
    route.ferry = ferry;
    cargo(structuredClone(route), 1 / 60);
    expect(get('MillMast').position.equals(mast)).toBe(true);
    expect(scene.getObjectsByProperty('name', 'WeaponsCrate')).toEqual([crate]);
    expect(crate.visible).toBe(true);
    const hook = get('MillSling').localToWorld(new Vector3(0, 1.46, 0));
    const end = get('MillHoistLine').localToWorld(new Vector3(0, -1, 0));
    expect(hook.distanceTo(end)).toBeLessThan(1e-6);
    if (ferry >= 0.21 && ferry <= 1.44) {
      expect(get('MillSling').position.distanceTo(crate.position)).toBeLessThan(1e-6);
    }
  }
  expect(get('MillReceivingSkid').position.z).toBeCloseTo(mast.z - 4);
});
