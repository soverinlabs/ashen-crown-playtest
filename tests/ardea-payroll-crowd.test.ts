import { expect, test, vi, afterEach } from 'vitest';
import { Group, InstancedMesh, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three/webgpu';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Island } from '../src/frontier/world/island';
import { valleyGrid, windmills, metres } from '../src/frontier/world/valley';
import { quarter } from '../src/frontier/world/ardea';
import { Solids } from '../src/frontier/ride/solids';
import { SimBridge } from '../src/frontier/sim';
import type { Frame, FrontierContext, Terrain } from '../src/frontier/types';
import { payrollScene } from '../src/frontier/world/payroll';
import { rig } from '../src/frontier/flow/camera';
import {
  newPayroll,
  payOffice,
  stepPayroll,
  payrollObjective,
  warehouseTarget,
  payrollActions,
  warehouseApproach,
  serviceSlip,
  witnessPost,
  yardLots,
  yardTurn,
} from '../src/sim/payroll';
import { newEvidence, serviceNumber } from '../src/sim/ardea-evidence';

afterEach(() => vi.unstubAllGlobals());

test('the raid keeps market traffic walking on the shoulders with the campaign stopped', async () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  vi.stubGlobal('localStorage', { getItem: () => '7', setItem: () => {} });
  const { life } = await import('../src/frontier/world/life');
  const sim = new SimBridge(17, true, true);
  sim.speed = 0;
  const frames: Frame[] = [];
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
  const ctx = {
    sim,
    scene: new Scene(),
    camera: new PerspectiveCamera(42, 16 / 9, 0.1, 3000),
    canvas: { clientHeight: 900, addEventListener() {} },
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
  quarter(ctx);
  frames.length = 0;
  life(ctx, settlement, watchers);
  const run = () => {
    for (const frame of frames) frame(1 / 30, 0);
  };
  run();
  const draw = payrollScene(ctx);
  const state = newPayroll();
  run();
  const locals = grid.civilians.filter((p) => p.x > -260 && p.x < -220 && Math.abs(p.z) < 6);
  expect(locals.length).toBeGreaterThan(6);
  const initial = locals.map((p) => p.clone());
  let closest = Infinity,
    jump = 0;
  const last = locals.map((p) => p.clone());
  for (let i = 0; i < 300; i++) {
    draw(state, 1 / 30);
    position.x += 0.1;
    run();
    for (const p of grid.civilians) {
      if (p.x > -260 && p.x < -220) closest = Math.min(closest, Math.abs(p.z));
      // A returning patrol and a shopper used to pinch the horse between
      // them at (-250.02, 3.85). Check the full diagonal out of the hitch.
      const dx = p.x + 252.25,
        dz = p.z - 4.65;
      const along = dx * Math.sin(1.8726) + dz * Math.cos(1.8726);
      if (along >= 0 && along <= 11) {
        const clearance = Math.abs(dx * Math.cos(1.8726) - dz * Math.sin(1.8726));
        expect(clearance).toBeGreaterThan(1);
      }
    }
    locals.forEach((p, j) => {
      jump = Math.max(jump, p.distanceTo(last[j]));
      last[j].copy(p);
    });
  }
  expect(closest).toBeGreaterThan(2.9);
  expect(jump).toBeLessThan(0.1);
  expect(locals.filter((p, i) => p.distanceTo(initial[i]) > 0.5).length).toBeGreaterThan(4);
  expect(sim.year.tick).toBe(0);
  for (let i = 0; i < 30; i++) run();
  expect(locals).toEqual(last);

  // Reach the intake register from the center line with both wagons and
  // Tomas present. A valid prompt inside a solid rail is not enough.
  const arrival = newPayroll();
  arrival.prison.x = -223;
  arrival.tomas = { x: -223.42, z: 1.36 };
  arrival.caseOwner = 'tomas';
  arrival.readCase = true;
  arrival.covered = true;
  arrival.impounded = true;
  arrival.wagon = { x: payOffice.x, z: payOffice.z + 0.86 };
  grid.player = position;
  position.set(-225.81, ground(-225.81, -1.7), -1.7);
  draw(arrival, 1 / 30);
  const lane = payrollObjective(arrival, position)[2]!;
  const east = Math.PI / 2;
  grid.move(position, -east, 4, 0.65, 0);
  expect(position.x).toBeCloseTo(-229.81);
  const angle = Math.atan2(3.9, 1.7);
  expect(grid.canTurn(position, east, angle, 0)).toBe(true);
  grid.move(position, angle, Math.hypot(3.9, 1.7), 0.65, 0);
  expect(grid.canTurn(position, angle, east, 0)).toBe(true);
  grid.move(position, Math.PI / 2, lane.x - position.x, 0.65, 0);
  expect(position.x).toBeCloseTo(lane.x);
  expect(position.z).toBeCloseTo(lane.z);
  expect(payrollActions(arrival, position)[0].label).toContain('Challenge');

  // Probe the actual collision field with the market populated, the pay wagon
  // at intake and the interactive crate in the loading bay.
  const rear = { x: -233, z: 0 };
  stepPayroll(state, rear, 0, 'KeyE');
  stepPayroll(state, rear, 1, undefined, true);
  expect(state.freed).toBe(true);
  stepPayroll(state, rear, 7);
  const freed = { x: -238, z: 0 };
  stepPayroll(state, freed, 0, 'KeyE');
  const driver = ctx.scene.getObjectByName('PayDriver')!;
  for (let i = 0; i < 1500; i++) {
    stepPayroll(state, freed, 1 / 30);
    if (state.wagon.x < -232 || state.impounded) continue;
    run();
    draw(state, 1 / 30);
    const { x, z } = driver.position;
    expect(grid.nearest(x, z, 0.32), JSON.stringify({ x, z })).toBeUndefined();
    expect(grid.nearest(state.wagon.x, state.wagon.z, 0.68)).toBeUndefined();
    expect(Math.hypot(x - state.wagon.x, z - state.wagon.z)).toBeCloseTo(1.35);
  }
  expect(state.informed).toBe(true);
  grid.player = position;
  // Ride both sides of the street slot that pinched the mare at intake.
  // Use the real carts, shafts, carriers and market traffic after confiscation.
  expect(state.impounded).toBe(true);
  state.evidence = newEvidence();
  state.evidence.sources.kitchen = serviceNumber;
  position.set(serviceSlip.x, 0, 0);
  run();
  draw(state, 1 / 30);
  expect(ctx.scene.getObjectByName('IntakeLedger')!.visible).toBe(true);
  for (let i = 0; i < 25; i++) grid.move(position, Math.PI, 0.14, 0.65, 0);
  expect(position.z).toBeGreaterThan(serviceSlip.z + 0.9);
  expect(payrollActions(state, position).find((a) => a.key === 'KeyG')?.target).toBe(serviceSlip);
  for (const z of [0.04, 0.5824, 0.96]) {
    position.set(-229, ground(-229, z), z);
    run();
    draw(state, 1 / 30);
    for (let i = 0; i < 47; i++) {
      grid.move(position, Math.PI / 2, 0.15, 0.65, 0);
    }
    expect(position.x, JSON.stringify({ z, position })).toBeGreaterThan(-222);
    expect(position.z).toBeCloseTo(z);
  }
  position.set(-238, 0, 0);
  draw(state, 0);
  ctx.scene.updateMatrixWorld(true);
  // Check the search row with the actual market, steps, awnings and collision
  // grid present. The front stroke must be visible below every awning.
  for (const [i, { x, z }] of yardLots.entries()) {
    expect(grid.nearest(x, z, 0.32)?.kind).toBe('crate');
    expect(grid.nearest(x, warehouseApproach.z, 0.65)).toBeFalsy();
    const foot = new Vector3(x, ground(x, z) + 1.55, warehouseApproach.z);
    const mark = new Vector3(x + [0, 0.16, 0.12][i], ground(x, z) + 0.407, z + 0.414);
    const ray = new Raycaster(foot, mark.sub(foot).normalize(), 0, 2);
    const first = ray.intersectObject(ctx.scene)[0];
    expect(first?.object.name, 'lot ' + i).toBe('LotStamp');
  }
  // The warehouse roofs still cover the lid stamps from the saddle. Check
  // the matching sorting marks in the street from the normal riding camera.
  vi.stubGlobal('window', ctx.canvas);
  const camera = rig(ctx);
  ctx.commander.heading = -Math.PI / 2;
  ctx.commander.speed = 0;
  for (const [i, { x, z }] of yardLots.entries()) {
    position.set(x + 3, ground(x + 3, 16.8), 16.8);
    camera.center(true, true);
    camera.update(2, 0);
    ctx.camera.updateMatrixWorld();
    for (const sign of [-1, 1]) {
      const mark = new Vector3(x + sign * 0.28, ground(x, z + 1.75) + 0.03, z + 1.75);
      const screen = mark.clone().project(ctx.camera);
      expect(Math.max(Math.abs(screen.x), Math.abs(screen.y))).toBeLessThan(0.98);
      const ray = new Raycaster(ctx.camera.position, mark.sub(ctx.camera.position).normalize());
      const hit = ray.intersectObject(ctx.scene)[0];
      expect(hit?.object.name, 'mat ' + i + ' ' + sign).toBe('SortingMat');
    }
  }
  position.set(-238, 0, 0);
  function followGuide(stop?: { x: number; z: number }) {
    // A shopper can cross the approach. Give them time to pass.
    for (let i = 0; i < 620; i++) {
      run();
      draw(state, 1 / 30);
      const target = warehouseTarget(state, position) ?? stop;
      if (stop && Math.hypot(stop.x - position.x, stop.z - position.z) < 0.15) return;
      if (!stop && payrollActions(state, position).some((a) => a.key === 'KeyE')) return;
      if (!target) throw Error('Lost the public lane outside the search area');
      const dx = target.x - position.x,
        dz = target.z - position.z;
      grid.move(position, Math.atan2(dx, dz), 0.14, 0.65, 0);
      stepPayroll(state, position, 1 / 30);
    }
    throw Error(JSON.stringify({ position, target: warehouseTarget(state, position) }));
  }
  // Guidance ends at the yard. Turn down the lane, inspect both decoys
  // without breaking the wax, then open the crossed stamp.
  followGuide(yardTurn);
  for (const i of [2, 1, 0]) {
    followGuide({ x: yardLots[i].x, z: warehouseApproach.z });
    expect(warehouseTarget(state, position)).toBeUndefined();
    stepPayroll(state, position, 0, 'KeyQ');
    expect(state.inspectedLots! & (1 << i)).toBe(1 << i);
    expect(state.identified === true).toBe(i === 0);
    expect(state.yardAlarm).toBeFalsy();
  }
  stepPayroll(state, position, 0, 'KeyE');
  expect(state.load).toBe('open');
  stepPayroll(state, position, 0, 'KeyE');
  expect(state.load).toBe('evidence');
  followGuide();
  stepPayroll(state, position, 0, 'KeyE');
  expect(state.caseOwner).toBe('player');
  expect(state.goal).toContain('verified');

  // Match the mounted rescue. The same carrier must clear the gateway on
  // foot, keep the case and present it next to the open crate.
  const carrierState = newPayroll();
  Object.assign(carrierState, {
    freed: true,
    job: 'return',
    covered: true,
    favor: 'tomas',
    readCase: true,
    caseOwner: 'tomas',
    tomas: { x: -225.2, z: 1.36 },
    prison: { x: -224.2, z: -1.5 },
    wagon: { x: -233.9, z: 1.8 },
    clerk: { x: -223, z: -2.65 },
  });
  position.set(-225.3, 0, 0.2);
  draw(carrierState, 0);
  const carrier = ctx.scene.getObjectByName('Tomas')!;
  const original = ctx.scene.getObjectByName('SignedOrders')!;
  const register = ctx.scene.getObjectByName('TomasRegister')!;
  const previous = carrier.position.clone();
  for (let i = 0; i < 600; i++) {
    if (i === 300) {
      position.set(-238, 0, 0);
      stepPayroll(carrierState, position, 0, 'KeyE');
    }
    if (i === 420) position.set(warehouseApproach.x, 0, warehouseApproach.z);
    stepPayroll(carrierState, position, 1 / 30);
    run();
    draw(carrierState, 1 / 30);
    const { x, z } = carrier.position;
    expect(Math.hypot(x - previous.x, z - previous.z)).toBeLessThan(0.063);
    expect(grid.nearest(x, z, 0.34), JSON.stringify({ x, z })).toBeFalsy();
    expect(Math.hypot(x - carrierState.wagon.x, z - carrierState.wagon.z)).toBeGreaterThan(1.6);
    expect(Math.hypot(original.position.x - x, original.position.z - z)).toBeLessThan(1);
    previous.copy(carrier.position);
  }
  expect(carrierState.tomas).toEqual(witnessPost);
  expect(register.visible).toBe(false);
  stepPayroll(carrierState, position, 0, 'KeyE');
  expect(carrierState.load).toBe('open');
  draw(carrierState, 0.5);
  expect(register.visible).toBe(true);
  expect(ctx.scene.getObjectByName('Tomas')).toBe(carrier);
  expect(ctx.scene.getObjectByName('SignedOrders')).toBe(original);
  stepPayroll(carrierState, position, 0, 'KeyE');
  draw(carrierState, 0.75, true);
  expect(register.visible).toBe(false);
  draw(carrierState, 0.4, true, 'tomas');
  expect(register.visible).toBe(true);
  draw(carrierState, 2, true, 'tomas');
  expect(register.visible).toBe(false);

  // A long replay used to rewind the street clock and overflow the exponential
  // walk blend, sending nonfinite transforms to the crowd and its foot shadows.
  position.set(-254, 4, 0);
  ctx.camera.position.copy(position);
  for (let i = 0; i < 450; i++) {
    draw(state, 0.2);
    run();
  }
  draw(newPayroll(), 1 / 30);
  run();
  let pedestrians = 0;
  ctx.scene.traverse((mesh) => {
    if (!(mesh instanceof InstancedMesh) || !mesh.count) return;
    if (mesh.geometry.hasAttribute('fabric')) pedestrians += mesh.count;
    const active = mesh.instanceMatrix.array.subarray(0, mesh.count * 16);
    expect(active.every(Number.isFinite), mesh.name).toBe(true);
  });
  expect(pedestrians).toBeGreaterThan(0);

  // Turn away from the market, then back. A camera change must only remove
  // offscreen draws, never the people in the collision grid.
  const market = locals[0];
  const drawsResident = () => {
    const crowd = ctx.scene.children.find(
      (mesh): mesh is InstancedMesh =>
        mesh instanceof InstancedMesh && mesh.geometry.hasAttribute('fabric'),
    )!;
    const matrices = crowd.instanceMatrix.array;
    for (let i = 0; i < crowd.count; i++) {
      const x = matrices[i * 16 + 12],
        z = matrices[i * 16 + 14];
      if (Math.hypot(x - market.x, z - market.z) < 0.01) return true;
    }
    return false;
  };
  ctx.camera.position.copy(market);
  ctx.camera.position.z += 60;
  for (const toward of [true, false, true]) {
    ctx.camera.lookAt(market.x, market.y, market.z + (toward ? 0 : 120));
    run();
    expect(grid.civilians).toContain(market);
    expect(drawsResident()).toBe(toward);
  }
});
