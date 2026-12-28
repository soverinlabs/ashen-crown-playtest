import { expect, test, vi, afterEach } from 'vitest';
import {
  Group,
  Mesh,
  DoubleSide,
  Raycaster,
  PerspectiveCamera,
  Scene,
  Vector3,
} from 'three/webgpu';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Island } from '../src/frontier/world/island';
import { valleyGrid, windmills, metres } from '../src/frontier/world/valley';
import { quarter } from '../src/frontier/world/ardea';
import { workRoutes } from '../src/frontier/world/work';
import { Solids } from '../src/frontier/ride/solids';
import { SimBridge } from '../src/frontier/sim';
import type { Frame, FrontierContext, Terrain } from '../src/frontier/types';
import { routeOperationWorld } from '../src/frontier/world/route-operation';
import {
  paths,
  newRoute,
  stepRoute,
  transferring,
  transferSeconds,
  routeActions,
  exchangePost,
  eastBend,
  millPost,
  watchFork,
  merchantHandoff,
} from '../src/sim/route-operation';
import { routeCargo } from '../src/frontier/world/route-cargo';
import { shipmentScene } from '../src/frontier/world/shipment';
import { exposedWheel, sabinaPost, shieldsPack } from '../src/sim/shipment';
import { rig } from '../src/frontier/flow/camera';
import { noise } from '../src/frontier/world/paint';
import { newPayroll, warehouseApproach, yardTurn } from '../src/sim/payroll';

afterEach(() => vi.unstubAllGlobals());

test('mill hoist signal reverses with the load before a river pass is earned', () => {
  const scene = new Scene();
  const position = new Vector3(merchantHandoff.x, 0, merchantHandoff.z);
  const ctx = {
    scene,
    terrain: { heightAt: () => 0 },
    commander: { position },
  } as unknown as FrontierContext;
  const crate = new Group();
  crate.name = 'WeaponsCrate';
  scene.add(crate);
  const cargo = routeCargo(ctx);
  const draw = routeOperationWorld(ctx);
  const route = newRoute({ ...newPayroll('mill'), load: 'passage' });
  Object.assign(route, {
    loaded: true,
    carrying: true,
    grainCrew: 'mill',
    cargo: { ...merchantHandoff },
    branch: 'mill',
  });
  const frame = (dt: number) => {
    cargo(route, dt);
    draw(route, dt, cargo.body);
  };
  frame(0);
  const signal = scene.getObjectByName('MillHoistSignal')!;
  const pass = scene.getObjectByName('merchantPass')!;
  const palm = () => signal.localToWorld(new Vector3(0, -0.319, 0.084)).y;
  const rest = palm();
  stepRoute(route, position, 0.6, 'KeyE');
  frame(0.6);
  expect(palm()).toBeGreaterThan(rest + 0.7);
  expect(pass.visible).toBe(false);
  const held = palm();
  frame(0);
  expect(palm()).toBe(held);
  position.x += 6;
  stepRoute(route, position, 0.5);
  frame(0.5);
  expect(route.ferry).toBeUndefined();
  expect(route.carrying).toBe(false);
  expect(palm()).toBeCloseTo(rest, 1);
  expect(pass.visible).toBe(false);
  position.x -= 6;
  stepRoute(route, position, 0, 'KeyE');
  expect(route.carrying).toBe(true);
  stepRoute(route, position, 4, 'KeyE');
  expect(route.result).toBe('merchant');
  frame(0);
  frame(0.42);
  expect(pass.visible).toBe(true);
});

test('route stations keep the loaded cart lane clear', async () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  vi.stubGlobal('localStorage', { getItem: () => '7', setItem: () => {} });
  const canvas = { clientHeight: 900, addEventListener() {} };
  vi.stubGlobal('window', canvas);
  const sim = new SimBridge(17, true, true);
  sim.speed = 0;
  const { towns } = await import('../src/frontier/world/towns');
  const { witness } = await import('../src/frontier/world/witness');
  const data = gunzipSync(readFileSync('src/frontier/world/island.bin'));
  const island = new Island(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
  const { year } = sim;
  const { floor: ground } = valleyGrid(
    island,
    [...year.seats, ...year.villages].map(metres).concat(windmills),
    year.ashen?.barrows.map(metres) ?? [],
  );
  const terrain: Terrain = { heightAt: ground, island };
  const grid = (terrain.solids = new Solids(terrain));
  const position = new Vector3(-254, 4, 0);
  const frames: Frame[] = [];
  const ctx = {
    sim,
    scene: new Scene(),
    camera: new PerspectiveCamera(42, 16 / 9, 0.1, 3000),
    canvas,
    on() {},
    emit() {},
    terrain,
    commander: { position, mounted: true },
    frame: (frame: Frame) => frames.push(frame),
    toWorld: ({ x, z }: Vector3, lift = 0, out = new Vector3()) =>
      out.set(x * 5, ground(x * 5, z * 5) + lift, z * 5),
  } as unknown as FrontierContext;
  const watchers = witness(ctx);
  const settlement = towns(ctx, watchers, new Group());
  const crowns = quarter(ctx);
  // The loading apron and the mill turn are clear even with every tree
  // drawn. The former blockers still have live trunks on the verges.
  const transplanted = crowns.filter(
    (t) =>
      (t.x === -241 && t.z === 10) ||
      (t.x >= -214 && t.x < -212.5 && (t.z === 23.6 || t.z === 31.5)),
  );
  expect(transplanted).toHaveLength(3);
  for (const tree of transplanted) {
    expect(tree.y).toBe(ground(tree.x, tree.z));
    expect(grid.nearest(tree.x, tree.z, 0.1)?.kind).toBe('trunk');
    expect(grid.roofAt(tree.x, tree.z)).toBeLessThan(tree.y + 0.6);
  }
  const { life } = await import('../src/frontier/world/life');
  frames.length = 0;
  life(ctx, settlement, watchers);
  for (const run of frames) run(0.1, 0);
  const draw = routeOperationWorld(ctx);
  const payroll = newPayroll();
  payroll.load = 'passage';
  const route = newRoute(payroll);
  draw(route, 0);
  for (const points of Object.values(paths))
    for (const e of points) {
      for (let i = 0; i <= 100; i++) {
        const x = e.a.x + ((e.b.x - e.a.x) * i) / 100,
          z = e.a.z + ((e.b.z - e.a.z) * i) / 100;
        for (const t of crowns) {
          if (Math.hypot(x - t.x, z - t.z) < 1.15 + t.h * 0.25)
            throw Error(JSON.stringify({ x, z, t }));
        }
        const hit = grid.nearest(x, z, 0.92);
        if (hit) throw Error(JSON.stringify({ x, z, hit }));
      }
    }
  // Raycast even through transparent texels. A clear result cannot depend
  // on a cutout, dithering, or an absent street-tree instance.
  const { fir } = await import('../src/frontier/world/growth');
  const geometry = fir();
  const firs = crowns.map(({ x, y, z, h }) => {
    const mesh = new Mesh(geometry);
    mesh.material.side = DoubleSide;
    const width = (h > 6.4 ? h * 0.89 : 4.2) + 1.6 * noise(z, x);
    mesh.scale.set(width, h, width);
    mesh.position.set(x, y, z);
    mesh.rotation.y = x + z;
    mesh.updateMatrixWorld();
    return mesh;
  });
  const chest = new Group();
  chest.name = 'WeaponsCrate';
  ctx.scene.add(chest);
  const cargo = routeCargo(ctx);
  for (const lane of [paths.road, paths.mill]) {
    const load = newRoute(payroll);
    const rider = ctx.commander;
    position.set(
      warehouseApproach.x,
      ground(warehouseApproach.x, warehouseApproach.z),
      warehouseApproach.z,
    );
    rider.heading = Math.PI / 2;
    rider.speed = 0;
    const camera = rig(ctx);
    camera.center(true, true);
    camera.update(2, 0);
    stepRoute(load, position, 1, 'KeyE', cargo.clear);
    let frame = 0;
    for (const target of [yardTurn, ...lane.map((e) => e.b)]) {
      const { x, z } = position;
      const n = Math.ceil((60 * Math.hypot(target.x - x, target.z - z)) / 5);
      rider.heading = Math.atan2(target.x - x, target.z - z);
      rider.speed = 5;
      for (let i = 1; i <= n; i++) {
        position.x = x + ((target.x - x) * i) / n;
        position.z = z + ((target.z - z) * i) / n;
        position.y = ground(position.x, position.z);
        stepRoute(load, position, 1 / 60, undefined, cargo.clear);
        if (transferring(load)) stepRoute(load, position, transferSeconds, undefined, cargo.clear);
        if (!load.carrying) throw Error(JSON.stringify(load));
        camera.update(1 / 60, ++frame / 60);
        for (const height of [1, 2.5]) {
          const delta = position.clone().sub(ctx.camera.position);
          delta.y += height;
          const ray = new Raycaster(
            ctx.camera.position,
            delta.clone().normalize(),
            0,
            delta.length(),
          );
          const hit = ray.intersectObjects(firs)[0];
          if (hit)
            throw Error(
              JSON.stringify({ position, tree: hit.object.position, camera: ctx.camera.position }),
            );
        }
      }
    }
    stepRoute(load, position, 0, 'KeyE', cargo.clear);
    expect(load.result).toBe(lane === paths.road ? 'army' : 'merchant');
  }
  const get = (name: string) => ctx.scene.getObjectByName(name)!;
  const unattended = newRoute(payroll);
  stepRoute(unattended, warehouseApproach, 1);
  const pass = { x: yardTurn.x, z: 24 };
  for (let i = 0; i < 60 * 30; i++) {
    stepRoute(unattended, pass, 1 / 30, undefined, cargo.clear);
    if (i % 5 === 0) {
      grid.civilians.length = 0;
      cargo(unattended, 1 / 6);
      draw(unattended, 1 / 6, cargo.body);
      const d = get('ArmyCartDriver');
      expect(d.visible).toBe(true);
      if (unattended.towSpeed > 0 && i > 60) {
        for (const side of [-1, 1]) {
          const hand = get(side === 1 ? 'DriverRight' : 'DriverLeft');
          const palm = hand.localToWorld(new Vector3(0, -0.625, 0.084));
          const target = cargo.body.localToWorld(new Vector3(side * 0.31, 0.7, -0.65));
          expect(palm.distanceTo(target)).toBeLessThan(0.13);
        }
      }
      if (!grid.free(d.position.x, d.position.z, 0.31, 0))
        throw Error(JSON.stringify({ d: d.position, unattended }));
    }
  }
  expect(unattended.convoy?.phase, JSON.stringify(unattended)).toBe('unloading');
  const ammo = get('AmmunitionCase');
  expect(get('ArmyCartDriver').position.distanceTo(ammo.position)).toBeLessThan(1.41);
  grid.civilians.length = 0;
  draw(route, 0);
  const posts = get('RouteStations');
  const markers = [
    [eastBend.x, eastBend.z + 2.2],
    [millPost.x + 2.2, millPost.z],
    ...['army', 'merchant', 'watch'].map((id) => {
      const flag = get(id + 'Standard');
      const person = get(id + 'Receiver');
      expect(flag).toBeInstanceOf(Mesh);
      expect(flag.castShadow && flag.receiveShadow).toBe(true);
      expect(grid.civilians).toContain(person.position);
      expect(grid.nearest(person.position.x, person.position.z, 0.5)).toBeUndefined();
      for (const side of ['LeftBoot', 'RightBoot']) {
        const boot = person.getObjectByName(side)!;
        const sole = boot.localToWorld(new Vector3(0, -0.08, 0.063));
        expect(sole.y).toBeCloseTo(ground(sole.x, sole.z), 5);
      }
      return [flag.position.x, flag.position.z];
    }),
  ];
  for (const [x, z] of markers) expect(grid.nearest(x, z, 0.23)).toBeDefined();
  // Probe the saddle and nose at the location where the porter used to
  // block the eastern road. The road itself is free of static obstacles.
  expect(grid.nearest(-196.3175, -4.06981, 1.1)).toBeUndefined();
  expect(grid.nearest(-195.1875, -4.06981, 0.5)).toBeUndefined();
  const forks = ['watch', 'army', 'merchant'].map((id) => get(id + 'Receiver').position);
  let nearest = Infinity;
  let clearance = Infinity;
  for (const goal of [watchFork, merchantHandoff]) {
    position.set(goal.x, 0, goal.z);
    ctx.camera.position.copy(position);
    for (let i = 0; i < 400; ++i) {
      ctx.payrollTime = (ctx.payrollTime ?? 0) + 0.1;
      for (const run of frames) run(0.1, 0);
      for (const q of grid.civilians) {
        if (q.x > eastBend.x && q.x < -191)
          clearance = Math.min(clearance, Math.abs(q.z - (-3.7 - (0.3 * (q.x - eastBend.x)) / 19)));
      }
      for (const q of grid.civilians)
        for (const p of forks) nearest = Math.min(nearest, Math.hypot(q.x - p.x, q.z - p.z));
    }
  }
  expect(clearance).toBeGreaterThan(1.25);
  expect(nearest).toBeGreaterThan(1.7);
  expect(grid.nearest(-193.5, -7.25, 1)).toBeUndefined();
  const renderShipment = shipmentScene(ctx);
  const sale = newRoute({ ...newPayroll(), forkClaim: true, freed: true });
  function present(s: typeof sale | undefined, dt: number) {
    grid.civilians.length = 0;
    cargo(s, dt, !s);
    draw(s, dt, cargo.body, !s);
    renderShipment(s, dt, cargo.body, !s);
  }
  // Street20 Home. The horse is through the fork, the load is still behind it.
  const delivered = newRoute({ ...newPayroll('watch'), load: 'passage' });
  Object.assign(delivered, {
    loaded: true,
    carrying: true,
    branch: 'road',
    inspection: 'cleared',
    cargo: { x: -188.7644998368049, z: -6.794375203993862 },
    heading: 2.41752636,
  });
  position.set(-186.88, ground(-186.88, -8.93), -8.93);
  present(delivered, 0);
  const blueGuard = get('watchReceiver');
  const stationed = blueGuard.position.clone();
  const prior = stationed.clone();
  const loadPosition = cargo.body.position.clone();
  stepRoute(delivered, position, 0, 'KeyF');
  expect(delivered.result).toBe('watch');
  for (let i = 0; i < 180; i++) {
    present(delivered, 1 / 60);
    expect(blueGuard.position.distanceTo(prior)).toBeLessThan(0.04);
    expect(grid.nearest(blueGuard.position.x, blueGuard.position.z, 0.31)).toBeUndefined();
    expect(grid.civilians.filter((p) => p === blueGuard.position)).toHaveLength(1);
    expect(blueGuard.position.distanceTo(position)).toBeGreaterThan(1.2);
    expect(blueGuard.position.distanceTo(loadPosition)).toBeGreaterThan(1);
    expect(cargo.body.position).toEqual(loadPosition);
    prior.copy(blueGuard.position);
  }
  expect(blueGuard.position.distanceTo(stationed)).toBeGreaterThan(2.2);
  for (const state of [delivered, structuredClone(delivered)]) {
    present(state, 0);
    expect(get('watchReceiver')).toBe(blueGuard);
    expect(blueGuard.position.distanceTo(prior)).toBeLessThan(0.001);
    for (const sign of [1, -1]) {
      const hand = get(sign === 1 ? 'WatchCargoGrip' : 'WatchCargoBrace');
      const grip = hand.localToWorld(new Vector3(0, -0.625, 0.084));
      const pin = cargo.body.localToWorld(new Vector3(0.57, 0.67, 0.34 * sign));
      expect(grip.distanceTo(pin)).toBeLessThan(0.03);
      if (sign === 1) expect(get('WatchCartPennant').position.distanceTo(pin)).toBeLessThan(0.03);
    }
  }
  const alerted = newRoute(
    { ...newPayroll('trade'), freed: true, load: 'passage' },
    { stage: 'lead', began: 0, blockedAt: 7, resolved: 12, clearedAt: 14, leadSource: 'marcus' },
  );
  stepRoute(alerted, warehouseApproach, 1, 'KeyF');
  present(alerted, 0);
  const detail = get('MillGuard');
  expect(detail.visible).toBe(true);
  const verge = detail.position.x;
  let guardTravel = 0;
  const location = { ...warehouseApproach };
  let touch = 0;
  function haul(dest: { x: number; z: number }) {
    const { x, z } = location;
    const frames = Math.ceil(Math.hypot(dest.x - x, dest.z - z) * 15);
    for (let i = 1; i <= frames; i++) {
      location.x = x + ((dest.x - x) * i) / frames;
      location.z = z + ((dest.z - z) * i) / frames;
      do {
        stepRoute(alerted, location, 1 / 60, undefined, cargo.clear);
        present(alerted, 1 / 60);
        if (detail.visible) guardTravel = Math.max(guardTravel, verge - detail.position.x);
        const hit = grid.nearest(detail.position.x, detail.position.z, 0.34);
        if (hit) throw Error(JSON.stringify({ guard: detail.position, hit }));
        if (alerted.inspection === 'seized' && alerted.inspectionTime >= 0.22) {
          for (const side of [-1, 1]) {
            const arm = get(side === 1 ? 'MillGuardRight' : 'MillGuardLeft');
            const palm = arm.localToWorld(new Vector3(0, -0.625, 0.084));
            const handle = ammo.localToWorld(new Vector3(0.26 * side, 0, 0));
            touch = Math.max(touch, handle.distanceTo(palm));
          }
        }
      } while (transferring(alerted));
    }
  }
  haul(yardTurn);
  for (const e of paths.mill) {
    haul(e.b);
    if (e.b !== millPost) continue;
    const seized = structuredClone(alerted);
    const back = alerted;
    back.gold = 4;
    stepRoute(back, location, 0, 'KeyG');
    expect(back.millGuard?.action).toBe('buyback');
    const prior = ammo.position.clone();
    for (let frame = 0; frame < 125 && transferring(back); frame++) {
      stepRoute(back, location, 1 / 60, undefined, cargo.clear);
      present(back, 1 / 60);
      expect(ammo.position.distanceTo(prior)).toBeLessThan(0.075);
      prior.copy(ammo.position);
      if (back.inspection === 'returned' && back.inspectionTime > 0.45) continue;
      for (const side of [-1, 1]) {
        const arm = get(side === 1 ? 'MillGuardRight' : 'MillGuardLeft');
        const palm = arm.localToWorld(new Vector3(0, -0.625, 0.084));
        const handle = ammo.localToWorld(new Vector3(0.26 * side, 0, 0));
        expect(palm.distanceTo(handle)).toBeLessThan(0.15);
      }
    }
    expect(back.millGuard?.action).toBe('yield');
    expect(back.inspection).toBe('returned');
    Object.assign(alerted, seized);
    present(alerted, 0);
  }
  expect(alerted.millGuard?.action).toBe('seized');
  expect(guardTravel).toBeGreaterThan(1.2);
  expect(detail.position.x).toBeCloseTo(verge);
  expect(touch).toBeLessThan(0.15);
  expect(grid.free(-217.97, 26.2, 0.65, 0)).toBe(true);
  const loose = newRoute({ ...newPayroll(), load: 'passage' });
  stepRoute(loose, warehouseApproach, 1, 'KeyF');
  stepRoute(loose, warehouseApproach, 0, 'KeyQ');
  const offRoad = { x: -219, z: 22 };
  for (let i = 0; i < 2000 && loose.cargo.x < -216; i++)
    stepRoute(loose, offRoad, 1 / 30, undefined, cargo.clear);
  expect(loose.convoy?.phase).toBe('hauling');
  present(loose, 0);
  const sailor = get('SabinaCrew');
  const guardActor = get('RoadInspector');
  const blade = get('CrewBarrier');
  const bend = { x: -210.4, z: -3.56 };
  for (const save of [false, true]) {
    const attempt = structuredClone(loose);
    present(attempt, 0);
    for (let i = 0; i < 60 * 7; i++) {
      const p = save && i > 170 ? bend : offRoad;
      const previous = sailor.position.clone();
      stepRoute(
        attempt,
        p,
        1 / 60,
        i === 0 ? 'Digit2' : save && i === 175 ? 'KeyG' : undefined,
        cargo.clear,
      );
      present(attempt, 1 / 60);
      if (sailor.position.distanceTo(previous) > 0.1) throw Error('Oarsman position jump');
      for (const a of [sailor, guardActor]) {
        const hit = grid.nearest(a.position.x, a.position.z, 0.34);
        if (hit) throw Error(JSON.stringify({ actor: a.name, point: a.position, hit }));
        if (a.position.distanceTo(get('Sabina').position) < 0.68)
          throw Error('Intersects captain ' + a.name);
      }
      if (sailor.position.distanceTo(guardActor.position) < 0.75)
        throw Error(
          JSON.stringify({ save, i, sailor: sailor.position, guard: guardActor.position }),
        );
      if (i === 170) {
        expect(blade.rotation.z).toBeCloseTo(0);
        expect(attempt.towSpeed).toBe(0);
        expect(grid.free(bend.x, bend.z, 0.65, 0)).toBe(true);
      }
    }
    expect(attempt.shipment?.screen?.action).toBe(save ? 'safe' : 'held');
    expect(attempt.convoy?.phase).toBe(save ? 'stopped' : 'hauling');
    expect(blade.rotation.z).toBeCloseTo(Math.PI / 2);
  }
  // Approach the exposed wheel behind the Watch receiver using the same
  // mounted collisions as play. Stop the moving driver without touching the buyer.
  const catchup = structuredClone(loose);
  for (let i = 0; i < 200 && catchup.cargo.x < -191.5; i++)
    stepRoute(catchup, offRoad, 0.1, undefined, cargo.clear);
  const driver = get('ArmyCartDriver');
  const before = position.clone();
  grid.player = position;
  position.set(-193.2, ground(-193.2, -9), -9);
  present(catchup, 0);
  for (let i = 0; i < 200 && !shieldsPack(catchup, position); i++) {
    const dx = exposedWheel.x - position.x,
      dz = exposedWheel.z - position.z;
    if (Math.hypot(dx, dz) > 0.1) grid.move(position, Math.atan2(dx, dz), 0.13, 0.65, 0);
    stepRoute(catchup, position, 1 / 30, undefined, cargo.clear);
    present(catchup, 1 / 30);
  }
  expect(shieldsPack(catchup, position), JSON.stringify({ position, catchup })).toBe(true);
  const heldDriver = driver.position.clone();
  const packAtWheel = ammo.position.clone();
  stepRoute(catchup, position, 1);
  present(structuredClone(catchup), 0);
  expect(driver.position.distanceTo(heldDriver)).toBeLessThan(0.01);
  expect(ammo.position.distanceTo(packAtWheel)).toBeLessThan(0.01);
  stepRoute(catchup, position, 0, 'KeyG');
  expect(catchup.convoy?.phase).toBe('stopped');
  for (let i = 0; i < 45; i++) {
    const prev = driver.position.clone();
    stepRoute(catchup, position, 1 / 30, undefined, cargo.clear);
    present(catchup, 1 / 30);
    expect(driver.position.distanceTo(prev)).toBeLessThan(0.11);
    expect(grid.free(driver.position.x, driver.position.z, 0.32, 0)).toBe(true);
    expect(driver.position.distanceTo(get('armyReceiver').position)).toBeGreaterThan(0.7);
  }
  expect(driver.position.distanceTo(heldDriver)).toBeGreaterThan(1.5);
  stepRoute(catchup, position, 0, 'KeyE');
  expect(catchup.carrying).toBe(true);
  for (const [x, z] of [
    [-192.6, -9],
    [-193.6, -4],
    [-198, -4],
  ]) {
    for (let i = 0; i < 60 && Math.hypot(x - position.x, z - position.z) > 0.15; i++) {
      grid.move(position, Math.atan2(x - position.x, z - position.z), 0.12, 0.65, 0);
      stepRoute(catchup, position, 1 / 30, undefined, cargo.clear);
      present(catchup, 1 / 30);
    }
  }
  expect(catchup.carrying, JSON.stringify({ position, catchup })).toBe(true);
  expect(catchup.cargo.x, JSON.stringify({ position, catchup })).toBeLessThan(-194);
  grid.player = undefined;
  position.copy(before);
  const pursuit = newRoute(payroll);
  Object.assign(pursuit, {
    loaded: true,
    carrying: true,
    branch: 'road',
    inspection: 'seized',
    inspectionTime: 1,
    inspector: { x: -209.5, z: -4.908 },
    cargo: { x: -209.5, z: -3.708 },
    heading: Math.PI / 2,
  });
  position.set(-207, 0, -3.7);
  present(pursuit, 0);
  stepRoute(pursuit, position, 0, 'KeyQ');
  const pack = get('AmmunitionCase');
  const inspector = get('RoadInspector');
  let jump = 0,
    separation = Infinity,
    error = 0,
    intercept = false;
  grid.player = position;
  for (let i = 0; i < 650; i++) {
    const before = pack.position.clone();
    const [xGoal, zGoal] = position.x < -191.5 ? [-191.3, -3.35] : [-187.5, -8.35];
    if (i > 48 && Math.hypot(xGoal - position.x, zGoal - position.z) > 0.05)
      grid.move(position, Math.atan2(xGoal - position.x, zGoal - position.z), 2.68 / 60, 0.65, 0);
    stepRoute(pursuit, position, 1 / 60);
    present(pursuit, 1 / 60);
    intercept ||= routeActions(pursuit, position).some(
      (a) => a.key === 'KeyG' && pursuit.sale === 'chase',
    );
    jump = Math.max(jump, before.distanceTo(pack.position));
    const { x, z } = pursuit.inspector;
    const hit = grid.nearest(x, z, 0.36);
    if (hit) throw Error(JSON.stringify({ x, z, hit }));
    const captain = get('Sabina').position;
    if (grid.nearest(captain.x, captain.z, 0.36)) throw Error(JSON.stringify(captain));
    for (const q of grid.civilians)
      if (q !== inspector.position) separation = Math.min(separation, Math.hypot(q.x - x, q.z - z));
    if (
      pursuit.sale === 'witnessed' ||
      (pursuit.sale === 'exchange' && pursuit.inspectionTime >= 1.02)
    ) {
      const hand = get('ArmyBuyerLeft').localToWorld(new Vector3(0, -0.625, 0.084));
      error = Math.max(error, hand.distanceTo(pack.localToWorld(new Vector3(0.26, 0, 0))));
    }
  }
  expect(pursuit.inspector).toEqual(exchangePost);
  expect(intercept).toBe(true);
  expect(pursuit.sale).toBe('witnessed');
  expect(jump).toBeLessThan(0.15);
  expect(error).toBeLessThan(0.05);
  expect(separation).toBeGreaterThan(0.77);
  const atBuyer = pack.position.clone();
  present(structuredClone(pursuit), 0);
  expect(pack.position.distanceTo(atBuyer)).toBeLessThan(0.01);
  expect(ctx.scene.getObjectsByProperty('name', 'AmmunitionCase')).toHaveLength(1);
  expect(routeActions(pursuit, position).find((a) => a.key === 'KeyG')?.label).toContain('quay');
  stepRoute(pursuit, position, 0, 'KeyG');
  for (const [tx, tz] of [
    [-191.7, -3.35],
    [-206.6, -3.65],
  ]) {
    for (let i = 0; i < 300 && Math.hypot(tx - position.x, tz - position.z) > 0.08; i++)
      grid.move(position, Math.atan2(tx - position.x, tz - position.z), 0.085, 0.65, 0);
  }
  expect(routeActions(pursuit, position).some((a) => a.key === 'KeyE')).toBe(true);
  grid.player = undefined;
  present(undefined, 0);
  const cart = cargo.body.position.clone();
  const crate = get('WeaponsCrate').position.clone();
  expect(cart).toMatchObject(watchFork);
  expect(get('SabinaFreight').visible).toBe(true);
  const buyer = get('armyReceiver').position.clone();
  expect(posts.visible).toBe(true);
  expect(grid.civilians).toContain(get('armyReceiver').position);
  expect(grid.civilians).not.toContain(get('RoadInspector').position);
  grid.player = position;
  position.set(-191.7839, ground(-191.7839, -4.33758), -4.33758);
  const start = position.clone();
  const gap = () => Math.hypot(position.x - watchFork.x, position.z - watchFork.z);
  // The mare must stop short when ridden nose-first between the two shafts.
  for (let i = 0; i < 55; i++) grid.move(position, 2.32705, 0.1, 0.65, 0);
  expect(gap()).toBeGreaterThan(3);
  // Approach the same cargo from the open side, with the same travel budget.
  position.copy(start);
  const bearing = 2.55;
  for (let i = 0; i < 55 && gap() > 2.5; i++) grid.move(position, bearing, 0.1, 0.65, 0);
  expect(gap()).toBeLessThanOrEqual(2.5);
  present(sale, 0);
  expect(get('armyReceiver').position).toEqual(buyer);
  expect(cargo.body.position).toEqual(cart);
  expect(get('WeaponsCrate').position).toEqual(crate);
  const approach = { x: position.x, z: position.z };
  stepRoute(sale, approach, 0, 'KeyE');
  expect(sale.carrying).toBe(true);
  stepRoute(sale, approach, 0.4, 'KeyE');
  expect(sale.shipment?.status).toBe('running');
  const stopped = structuredClone(sale);
  const runner = stopped.shipment!.runner;
  for (let i = 0; i < 48 && Math.hypot(position.x - runner.x, position.z - runner.z) > 2; i++) {
    // Pull alongside. A nose-first chase stalls behind the runner.
    const aim = Math.atan2(runner.x - 0.5 - position.x, runner.z - 1 - position.z);
    grid.move(position, aim, 0.13, 0.65, 0);
    stepRoute(stopped, position, 1 / 60);
    present(stopped, 1 / 60);
  }
  stepRoute(stopped, position, 0, 'KeyG');
  expect(stopped.shipment?.status).toBe('stopped');
  const caughtAt = runner.z;
  for (let i = 0; i < 120; i++) {
    const aim = Math.atan2(-196.5 - position.x, -3 - position.z);
    if (Math.hypot(-196.5 - position.x, -3 - position.z) > 0.12)
      grid.move(position, aim, 0.12, 0.65, 0);
    stepRoute(stopped, position, 1 / 60);
    present(stopped, 1 / 60);
    expect(grid.nearest(runner.x, runner.z, 0.38)).toBeUndefined();
    expect(get('ShipmentWitness').position).toMatchObject(runner);
  }
  expect(runner.z).toBeLessThan(caughtAt);
  expect(position.x).toBeLessThan(-196);
  // The former stalled westbound turn on the approach from the army buyer.
  const westbound = structuredClone(sale);
  stepRoute(westbound, approach, 0.94);
  position.set(-193.118039, ground(-193.118039, -4.5454), -4.5454);
  stepRoute(westbound, position, 0, 'KeyG');
  expect(westbound.shipment?.status).toBe('stopped');
  for (let i = 0; i < 100; i++) {
    stepRoute(westbound, position, 1 / 60);
    present(westbound, 1 / 60);
    grid.move(position, 4.65866, 0.083, 0.65, 0);
  }
  expect(position.x).toBeLessThan(-198);
  const oar = get('CrewBarrier');
  for (let i = 0; i < 70; i++) {
    stepRoute(sale, approach, 0.1);
    present(sale, 0.1);
    const runner = get('ShipmentWitness').position;
    expect(runner).toMatchObject(sale.shipment!.runner);
    expect(grid.nearest(runner.x, runner.z, 0.34)).toBeUndefined();
    expect(runner.distanceTo(get('RoadInspector').position)).toBeGreaterThan(0.77);
    if (sale.shipment?.status === 'running') expect(oar.rotation.z).toBeCloseTo(Math.PI / 2);
  }
  const audience = { x: sabinaPost.x + 1.7, z: sabinaPost.z + 0.9 };
  present(sale, 0.25);
  const guard = get('SabinaCrew').position.clone();
  expect(get('ShipmentWitness').position.z).toBeLessThan(get('Sabina').position.z - 1.1);
  expect(guard.z).toBeGreaterThan(get('Sabina').position.z + 1.1);
  expect(oar.localToWorld(new Vector3(2.2, 0, 0)).z).toBeLessThan(-5.3);
  expect(oar.rotation.z).toBe(0);
  expect(get('FamilyBerth').visible).toBe(false);
  const towardSabina = () => {
    position.set(audience.x, ground(audience.x, audience.z), audience.z);
    return grid.move(position, -Math.PI / 2, 1, 0.65, 0, undefined, false);
  };
  const rejected = towardSabina();
  stepRoute(sale, audience, 0, 'KeyF');
  present(sale, 1 / 60);
  expect(get('SabinaCrew').position.distanceTo(guard)).toBeLessThan(0.06);
  present(sale, 1.1);
  expect(get('SabinaCrew').position.distanceTo(guard)).toBeGreaterThan(1.5);
  expect(get('FamilyBerth').visible).toBe(true);
  expect(towardSabina()).toBeGreaterThan(rejected + 0.1);
  present(stopped, 0);
  expect(oar.rotation.z).toBeCloseTo(Math.PI / 2);
  expect(get('FamilyBerth').visible).toBe(false);
  expect(towardSabina()).toBeGreaterThan(rejected + 0.1);
  stepRoute(stopped, audience, 0, 'KeyE');
  present(stopped, 0.7);
  expect(get('FamilyBerth').visible).toBe(true);
  // At the trellis the porter can pause at either end. A horse riding back
  // from Sabina must be able to pass him on both observed approach lines.
  const [startX, startZ, endX, endZ] = workRoutes.find(([, , x]) => x === -195.2)!;
  const porter = new Vector3();
  grid.civilians.push(porter);
  for (let i = 0; i <= 32; i++) {
    const x = startX + ((endX - startX) * i) / 32;
    const z = startZ + ((endZ - startZ) * i) / 32;
    porter.set(x, ground(x, z), z);
    expect(grid.free(x, z, 0.38, 0)).toBe(true);
    expect(porter.distanceTo(get('SabinaCrew').position)).toBeGreaterThan(0.95);
    for (const [px, pz, heading] of [
      [-197.7851, -2.74461, 7.87053],
      [-197.8619, -2.71251, 7.86818],
    ]) {
      position.set(px, ground(px, pz), pz);
      for (let j = 0; j < 138; j++) grid.move(position, heading, 0.083, 0.65, 0);
      expect(position.x).toBeGreaterThan(-187);
    }
  }
  for (const [x, z] of [
    [-207.857, -4.278],
    [-207.148, -4.142],
    [-206.3, -4.5],
    [-206.5, -5.4],
  ]) {
    position.set(x, ground(x, z), z);
    for (const [tx, tz] of [
      [-184, -3],
      [-162, -16],
    ]) {
      const bearing = Math.atan2(tx - position.x, tz - position.z);
      const distance = () => Math.hypot(tx - position.x, tz - position.z);
      for (let j = 0; j < 330 && distance() > 0.2; j++)
        grid.move(position, bearing, 0.083, 0.65, 0);
      expect(distance()).toBeLessThanOrEqual(0.2);
    }
  }
  grid.civilians.pop();
  const southRoad = (await import('../src/frontier/world/signal-road')).signalRoad(ctx);
  const { hollowGate } = await import('../src/frontier/world/hollow-gate');
  const { newSignal, signalActions, stepSignal } = await import('../src/sim/south-hollow');
  const gateView = hollowGate(ctx);
  const roadRun = newSignal({ ...route, pass: 'escort', result: 'watch' });
  grid.player = position;
  position.set(-155, 0, -3);
  let first = false,
    second = false;
  let gripGap = 0,
    jitter = 0;
  gateView(0, null, 0, roadRun);
  const paper = get('WatchOrders');
  const citizen = get('HollowCourier');
  const spotter = get('HollowScout');
  for (let i = 0; i < 1380; i++) {
    const old = paper.position.clone();
    if (i < 395 || (i > 550 && position.z > 0))
      grid.move(position, i < 395 ? 0 : Math.PI, 4.7 / 60, 0.65, 0);
    stepSignal(roadRun, position, 1 / 60);
    grid.civilians.length = 0;
    gateView(0, null, 1 / 60, roadRun);
    const c = roadRun.courier!;
    if (signalActions(roadRun, position).some((a) => a.key === 'KeyG')) {
      first ||= c.stage === 'pursuit';
      second ||= c.stage === 'escaping';
    }
    for (const person of [citizen, spotter]) {
      const { x, y, z } = person.position;
      if (grid.nearest(x, z, 0.37) || y !== ground(x, z))
        throw Error('courier path obstruction ' + JSON.stringify({ x, z }));
    }
    const messenger = get('CourierWrist').localToWorld(new Vector3(0, -0.319, 0.084));
    const scout = get('ScoutArm').localToWorld(new Vector3(0, -0.625, 0.084));
    jitter = Math.max(jitter, paper.position.distanceTo(old));
    if (c.grip >= 0.4 && c.grip <= 0.62) gripGap = Math.max(gripGap, messenger.distanceTo(scout));
  }
  expect(roadRun.courier!.stage).toBe('reported');
  expect(first).toBe(true);
  expect(second).toBe(true);
  expect(gripGap).toBeLessThan(0.12);
  expect(jitter).toBeLessThan(0.19);
  const registerRunner = get('RegistryRunner'),
    registerBook = get('SealedRegister'),
    registryArm = get('RegistryArm');
  const registryAlarm = newSignal({ ...route, pass: 'escort', result: 'watch' });
  position.set(-132.4, 0, 43);
  stepSignal(registryAlarm, position, 0, 'KeyE');
  for (let i = 0; i < 500; i++) {
    grid.civilians.length = 0;
    stepSignal(registryAlarm, position, 1 / 60);
    gateView(0, null, 1 / 60, registryAlarm);
    if (registryAlarm.register?.phase === 'running') {
      const { x, y, z } = registerRunner.position;
      if (grid.nearest(x, z, 0.35) || y !== ground(x, z))
        throw Error('register road obstruction ' + JSON.stringify({ x, z }));
      expect(
        registerBook.position.distanceTo(registryArm.localToWorld(new Vector3(0, -0.625, 0.084))),
      ).toBeLessThan(0.01);
    }
  }
  expect(registryAlarm.register?.phase).toBe('burned');
  expect(registerBook.visible).toBe(false);
  grid.player = undefined;
  southRoad.visible = false;
  draw(undefined, 0);
  expect(posts.visible).toBe(false);
  for (const [x, z] of markers) expect(grid.nearest(x, z, 0.23)).toBeUndefined();
}, 15000);

test.each(['watch', 'army', 'merchant'] as const)(
  'only the chosen %s station raises its standard after a handoff',
  (id) => {
    const scene = new Scene(),
      position = new Vector3();
    const draw = routeOperationWorld({
      scene,
      commander: { position, mounted: true },
      terrain: { heightAt: () => 0 },
    } as unknown as FrontierContext);
    const payroll = newPayroll();
    payroll.load = 'passage';
    const s = newRoute(payroll);
    s.carrying = s.loaded = true;
    s.gold = 4;
    const flag = (who: string) => scene.getObjectByName(who + 'Standard')!.position.y;
    draw(s, 0);
    const low = flag('watch');
    if (id === 'watch') {
      s.cargo = { ...eastBend };
      stepRoute(s, eastBend, 0, 'KeyE');
      expect(s.order).toBe('forgery');
      draw(s, 1);
      expect(flag('watch')).toBeGreaterThan(low + 1);
    }
    const goal = id === 'merchant' ? merchantHandoff : watchFork;
    position.set(goal.x, 0, goal.z);
    s.cargo = { ...goal };
    if (id === 'watch') {
      // One arm at a time, and the two captains must not hail in lockstep.
      const raised = (side: string) =>
        scene.getObjectByName(side + 'Receiver')!.children.filter((arm) => arm.rotation.x < -0.25)
          .length;
      const boot = scene.getObjectByName('watchReceiver')!.getObjectByName('RightBoot')!;
      const start = boot.getWorldPosition(new Vector3());
      draw(s, 0);
      for (let i = 0; i < 24; i++) draw(s, 1 / 60);
      expect(raised('army')).toBe(1);
      expect(raised('watch')).toBe(0);
      for (let i = 0; i < 30; i++) draw(s, 1 / 60);
      expect(raised('watch')).toBe(1);
      expect(boot.getWorldPosition(new Vector3()).distanceTo(start)).toBeLessThan(0.001);
    }
    const before = flag(id);
    stepRoute(s, goal, 0, id === 'watch' ? 'KeyF' : 'KeyE');
    expect(s.result).toBe(id);
    draw(s, 0);
    expect(flag(id)).toBe(before);
    const pass = scene.getObjectByName(id + 'Pass')!;
    for (let i = 0; i < 30; i++) draw(s, 1 / 60);
    expect(pass.visible).toBe(true);
    expect(pass.scale.x).toBe(1);
    for (let i = 0; i < 30; i++) draw(s, 1 / 60);
    expect(flag(id)).toBeGreaterThan(before + 0.8);
    for (const other of ['army', 'watch', 'merchant'])
      if (other !== id) expect(flag(other)).toBeCloseTo(low, 2);
    const raised = flag(id);
    draw(structuredClone(s), 0);
    expect(flag(id)).toBeCloseTo(raised, 2);
    expect(pass.visible).toBe(false);
    scene.updateMatrixWorld();
    scene.traverse((node) => expect(node.matrixWorld.elements.every(Number.isFinite)).toBe(true));
  },
);

test('the inspector takes one real case, keeps it across reload and returns it onto the moving cart rail', () => {
  const scene = new Scene();
  const position = new Vector3(-206.8, 0, -3.77);
  const solids = new Solids({ heightAt: () => 0 });
  const ctx = {
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0, solids },
  } as unknown as FrontierContext;
  const crate = new Group();
  crate.name = 'WeaponsCrate';
  scene.add(crate);
  const cargo = routeCargo(ctx);
  const stations = routeOperationWorld(ctx);
  const draw = (s: ReturnType<typeof newRoute>, dt: number) => {
    cargo(s, dt);
    stations(s, dt, cargo.body);
  };
  const payroll = newPayroll();
  payroll.load = 'passage';
  const s = newRoute(payroll);
  s.gold = 4;
  s.loaded = true;
  s.cargo = { x: -209.5, z: -3.708 };
  s.branch = 'road';
  s.heading = Math.PI / 2 + 0.016;
  s.inspector = { x: -209.5, z: -4.908 };
  s.inspection = 'closing';
  s.inspectionTime = 3;
  draw(s, 0);
  const get = (name: string) => scene.getObjectByName(name)!;
  const pack = get('AmmunitionCase');
  const guard = get('RoadInspector');
  expect(solids.civilians).toContain(guard.position);
  const initial = pack.position.clone();
  const tick = () => {
    stepRoute(s, position, 1 / 60);
    solids.civilians.length = 0;
    draw(s, 1 / 60);
  };
  function grips() {
    for (const side of [-1, 1]) {
      const hand = get(side > 0 ? 'InspectorRight' : 'InspectorLeft');
      const palm = hand.localToWorld(new Vector3(0, -0.625, 0.084));
      const handle = pack.localToWorld(new Vector3(side * 0.26, 0, 0));
      expect(palm.distanceTo(handle)).toBeLessThan(0.045);
    }
  }
  tick();
  expect(s.inspection).toBe('seized');
  expect(pack.position.distanceTo(initial)).toBeLessThan(0.001);
  for (let frame = 0; frame < 45; frame++) {
    tick();
    if (s.inspectionTime >= 0.22) grips();
  }
  const held = pack.position.clone();
  expect(held.distanceTo(initial)).toBeGreaterThan(0.45);
  const carry = guard.worldToLocal(held.clone());
  const departed = structuredClone(s);
  departed.cargo.x += 5;
  draw(departed, 0);
  expect(guard.worldToLocal(pack.position.clone()).distanceTo(carry)).toBeLessThan(0.001);
  grips();
  draw(s, 0);
  stepRoute(s, position, 0, 'KeyE');
  stepRoute(s, position, 0, 'KeyG');
  expect(s.inspection).toBe('returned');
  expect(s.gold).toBe(0);
  for (let frame = 0; frame < 40; frame++) {
    tick();
    if (s.inspectionTime <= 0.45) grips();
  }
  expect(pack.position.distanceTo(initial)).toBeLessThan(0.001);
  expect(scene.getObjectsByProperty('name', 'AmmunitionCase')).toHaveLength(1);

  const lure = newRoute(payroll);
  Object.assign(lure, {
    gold: 4,
    loaded: true,
    cargo: { x: -216, z: -2.0 },
    branch: 'road',
    inspector: { x: -209.5, z: -4.908 },
    inspection: 'closing',
    inspectionTime: 2,
  });
  position.set(-208, 0, -3.4);
  stepRoute(lure, position, 0.1);
  expect(lure.inspectorLead).toBe('pursuit');
  position.set(-201, 0, -4.2);
  stepRoute(lure, position, 4);
  draw(lure, 0);
  const band = get('InspectorBand');
  const y = () => band.localToWorld(new Vector3(0, -0.25, 0)).y;
  const rest = y();
  stepRoute(lure, position, 0.5, 'KeyG');
  draw(lure, 0.5);
  expect(y() - rest).toBeGreaterThan(0.25);
  for (let i = 0; i < 100; i++) stepRoute(lure, position, 1 / 60);
  solids.civilians.length = 0;
  draw(lure, 1);
  position.set(-199.9, 0, -5.6);
  solids.player = position;
  expect(solids.move(position, -Math.PI / 2, 3, 0.65, 0)).toBeCloseTo(3);
});
