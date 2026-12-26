import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SimBridge } from '../src/frontier/sim';
import { valleyGrid, windmills, metres } from '../src/frontier/world/valley';
import { afterEach, expect, it, vi } from 'vitest';
import {
  BoxGeometry,
  Group,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector3,
} from 'three/webgpu';
import { rig } from '../src/frontier/flow/camera';
import { Solids } from '../src/frontier/ride/solids';
import { transfer } from '../src/frontier/ride/transfer';
import { SCALE, type Terrain, type FrontierContext } from '../src/frontier/types';
import { Island, project } from '../src/frontier/world/island';

afterEach(() => vi.unstubAllGlobals());

it('keeps a mounted exchange in view after giving orders and respects explicit zoom', () => {
  const canvas = { clientHeight: 900, addEventListener() {} };
  vi.stubGlobal('window', canvas);
  const camera = new PerspectiveCamera(42, 1.6, 0.1, 3000);
  const island = { overviewReady: true, altitude: 0 };
  const terrain = { island, heightAt: () => 0 } as unknown as Terrain;
  terrain.solids = new Solids(terrain);
  const position = new Vector3(-238, 0, -1);
  const commander = { position, speed: 0, heading: 1.57, mounted: true, reversing: false };
  const controls = rig({
    camera, canvas, terrain, scene: new Scene(), on() {}, emit() {},
    sim: { year: { seats: [], villages: [], openCampaign: true, household: { day: { arrestSeen: true } } } },
    commander, toWorld: () => new Vector3(),
  } as unknown as FrontierContext);
  controls.center(true);
  const settle = () => {
    for (let i = 0; i < 120; i++) controls.update(1 / 60, i / 60, position);
    return island.altitude;
  };
  const close = settle();
  expect(close).toBeLessThan(10);
  controls.orders(true);
  expect(settle()).toBeGreaterThan(19);
  controls.orders(false);
  expect(settle()).toBeCloseTo(close, 1);
  commander.speed = 8;
  expect(settle()).toBeGreaterThan(15);
  controls.scale(2);
  controls.orders(true);
  controls.orders(false);
  expect(settle()).toBeCloseTo(44);
});

it('inspects remote streets without moving the rider and restores follow on movement', () => {
  const canvas = { clientHeight: 900, addEventListener() {} };
  vi.stubGlobal('window', canvas);
  vi.stubGlobal('innerWidth', 1440);
  vi.stubGlobal('innerHeight', 900);
  const camera = new PerspectiveCamera(55, 1.6, 0.1, 3000);
  const island = { overviewReady: true, view: undefined as { x: number; z: number } | undefined };
  const position = new Vector3(-250, 0, 12);
  const controls = rig({
    camera,
    canvas,
    scene: new Scene(),
    on() {},
    emit() {},
    sim: { year: { seats: [], villages: [], openCampaign: true } },
    commander: { position, speed: 0, heading: 0 },
    terrain: { island, heightAt: () => 0, solids: new Solids({ heightAt: () => 0 } as Terrain) },
    toWorld: () => new Vector3(),
    toSim: (p: Vector3) => ({ x: p.x / SCALE, z: p.z / SCALE }),
  } as unknown as FrontierContext);
  function settle() {
    for (let i = 0; i < 120; i++) controls.update(1 / 60, i / 60);
  }
  function scroll(deltaY: number, clientX = 720, clientY = 450) {
    for (let i = 0; i < 18; i++)
      controls.zoom({ deltaY, clientX, clientY, preventDefault() {} } as WheelEvent);
    settle();
  }
  controls.center(true);
  scroll(160);
  for (const corner of [
    [0, 0],
    [1120, 640],
  ]) {
    const [x, z] = project(corner);
    const point = new Vector3(x, 0, z).project(camera);
    expect(Math.max(Math.abs(point.x), Math.abs(point.y))).toBeLessThan(1);
  }
  for (const town of [
    [824, 341],
    [249.67, 341.33],
  ]) {
    const [x, z] = project(town);
    const point = new Vector3(x, 0, z).project(camera);
    scroll(-160, (1 + point.x) * 720, (1 - point.y) * 450);
    expect(Math.abs(island.view!.x - x)).toBeLessThan(1);
    expect(Math.abs(island.view!.z - z)).toBeLessThan(1);
    expect(controls.followingQueen()).toBe(false);
    controls.pan(-180, 0);
    settle();
    expect(island.view!.x).toBeGreaterThan(x + 5);
    scroll(160);
    expect(island.view).toBeUndefined();
    scroll(-160, (1 + point.x) * 720, (1 - point.y) * 450);
    expect(controls.surveying()).toBe(true);
    controls.trackMovement();
    settle();
    expect(island.view).toBeUndefined();
    expect(controls.followingQueen()).toBe(true);
    expect(position.toArray()).toEqual([-250, 0, 12]);
    expect(camera.position.distanceTo(position)).toBeLessThan(30);
    scroll(160);
  }
});

it.each([false, true])(
  'tracks both ways through a narrow diagonal alley without pumping (mounted %s)',
  (mounted) => {
    const canvas = { clientHeight: 900, addEventListener() {} };
    vi.stubGlobal('window', canvas);
    const camera = new PerspectiveCamera(42, 1.6, 0.1, 3000);
    const terrain = { island: { overviewReady: true }, heightAt: () => 0 } as unknown as Terrain;
    const grid = (terrain.solids = new Solids(terrain));
    const heading = Math.PI / 6;
    const axis = new Vector3(Math.sin(heading), 0, Math.cos(heading));
    const position = new Vector3();
    const commander = { position, speed: 4, heading, mounted, reversing: false };
    // A rendered roof on one side and a streamed house across a 2.3 m lane.
    const offset = 4 + 1.15;
    grid.roof(
      new Mesh(
        new BoxGeometry(8, 1, 70)
          .rotateY(heading)
          .translate(offset * axis.z, 7.5, -offset * axis.x),
      ),
    );
    grid.cover(-offset * axis.z, offset * axis.x, 4, 35, 8, heading);
    const controls = rig({
      camera,
      canvas,
      terrain,
      scene: new Scene(),
      on() {},
      emit() {},
      sim: { year: { seats: [], villages: [], openCampaign: true } },
      commander,
      toWorld: () => new Vector3(),
    } as unknown as FrontierContext);
    controls.center(true);
    controls.update(2, 0);
    for (const direction of [1, -1]) {
      commander.reversing = direction < 0;
      const angles = [],
        heights = [],
        distances = [];
      for (let i = 0; i < 180; i++) {
        position.addScaledVector(axis, (direction * 4) / 60);
        controls.update(1 / 60, i / 60);
        angles.push(camera.rotation.x);
        heights.push(camera.position.y);
        // Allow the lead to settle from forward travel to reverse.
        if (i >= 90) distances.push(camera.position.distanceTo(position));
      }
      const range = (a: number[]) => Math.max(...a) - Math.min(...a);
      expect(range(angles)).toBeLessThan(1e-4);
      expect(range(heights)).toBeLessThan(0.001);
      expect(range(distances)).toBeLessThan(0.01);
    }
    // A real roof arriving beneath the lens still clears immediately.
    grid.cover(camera.position.x, camera.position.z, 3, 3, 28);
    controls.update(1 / 60, 6);
    expect(camera.position.y).toBeGreaterThan(29);
  },
);

it('keeps the reunion and the sharp turn out of the kitchen alley visible over the actual roofs', async () => {
  vi.stubGlobal('document', { createElement: () => ({}) });
  const canvas = { clientHeight: 900, addEventListener() {} };
  vi.stubGlobal('window', canvas);
  const { towns } = await import('../src/frontier/world/towns');
  const { quarter } = await import('../src/frontier/world/ardea');
  const { witness } = await import('../src/frontier/world/witness');
  const { homecoming } = await import('../src/frontier/world/seizure');
  const data = gunzipSync(readFileSync('src/frontier/world/island.bin'));
  const island = new Island(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
  const sim = new SimBridge(17, true, true);
  const { year } = sim;
  year.openCampaign = true;
  const { floor } = valleyGrid(
    island,
    [...year.seats, ...year.villages].map(metres).concat(windmills),
    year.ashen?.barrows.map(metres) ?? [],
  );
  const terrain = { heightAt: floor, island };
  const position = new Vector3();
  const commander = { position, heading: Math.atan2(-5.08, -7.97), speed: 0, mounted: false };
  const camera = new PerspectiveCamera(42, 16 / 9, 0.1, 3000);
  const scene = new Scene();
  const ctx = {
    sim,
    scene,
    commander,
    camera,
    canvas,
    on() {},
    emit() {},
    frame: () => () => {},
    terrain: { ...terrain, solids: new Solids(terrain) },
    toWorld(p: { x: number; z: number }, l = 0, out = new Vector3()) {
      const x = p.x * SCALE,
        z = p.z * SCALE;
      return out.set(x, floor(x, z) + l, z);
    },
  } as unknown as FrontierContext;
  towns(ctx, witness(ctx), new Group());
  quarter(ctx);
  scene.updateMatrixWorld(true);
  const controls = rig(ctx);
  // Verify the rendered triangles independently of the camera's height field.
  function visible({ x, z }: { x: number; z: number }) {
    for (const h of [0.25, 1, 1.75]) {
      const target = new Vector3(x, floor(x, z) + h, z);
      const delta = target.clone().sub(camera.position);
      const ray = new Raycaster(camera.position, delta.clone().normalize(), 0, delta.length());
      expect(ray.intersectObjects(scene.children, true).length, 'blocked at ' + [x, z, h]).toBe(0);
      expect(Math.abs(target.project(camera).y)).toBeLessThan(1);
    }
  }
  position.set(-231.19351, floor(-231.19351, -0.39656), -0.39656);
  controls.center(true);
  controls.update(2, 0);
  visible(position);
  visible(homecoming);

  // Walk through a 76° turn, release the key, then start turning back.
  position.set(-253.25, floor(-253.25, 13.3), 13.3);
  commander.heading = 0;
  controls.center(true);
  controls.update(2, 0);
  let pitch = camera.rotation.x;
  for (let i = 1; i <= 60; i++) {
    const turn = i <= 38 ? -1 : i <= 50 ? 0 : 1;
    commander.heading += (turn * Math.PI) / 90;
    commander.speed = turn ? 2.15 : 0;
    position.x += (Math.sin(commander.heading) * commander.speed) / 60;
    position.z += (Math.cos(commander.heading) * commander.speed) / 60;
    position.y = floor(position.x, position.z);
    controls.update(1 / 60, i / 60);
    expect(Math.abs(camera.rotation.x - pitch)).toBeLessThan(Math.PI / 120);
    pitch = camera.rotation.x;
    if ([25, 38, 50, 60].includes(i)) visible(position);
  }
  // Reversing the turn sweeps the line of sight across the next gable.
  // The rider pauses under it, then walks straight out of the alley.
  let step = 0;
  let tilt = 0;
  const velocity = new Vector3();
  for (let i = 1; i <= 110; i++) {
    const previous = camera.position.clone();
    commander.speed = i <= 32 || i > 44 ? 2.15 : 0;
    if (i <= 32) commander.heading += Math.PI / 90;
    position.x += (Math.sin(commander.heading) * commander.speed) / 60;
    position.z += (Math.cos(commander.heading) * commander.speed) / 60;
    position.y = floor(position.x, position.z);
    controls.update(1 / 60, 1 + i / 60);
    const delta = camera.position.clone().sub(previous);
    step = Math.max(step, delta.length());
    if (i > 1) expect(delta.distanceTo(velocity)).toBeLessThan(0.17);
    velocity.copy(delta);
    tilt = Math.max(tilt, Math.abs(camera.rotation.x - pitch));
    pitch = camera.rotation.x;
    if (i <= 50 || i % 10 === 0) visible(position);
  }
  expect(step).toBeLessThan(0.65);
  expect(tilt).toBeLessThan(Math.PI / 120);

  // From the opening street, mounting redirects steering to the mare as soon
  // as Veyra starts walking. The lens must turn gradually even while stopped.
  position.set(-256.3, floor(-256.3, 2.05), 2.05);
  commander.speed = 0;
  commander.heading = 1.61;
  Object.assign(year, { household: { day: { arrestSeen: true } } });
  const mare = new Vector3(-252.25, floor(-252.25, 4.65), 4.65);
  ctx.terrain.solids!.mare = mare;
  ctx.commander.saddleRise = 0;
  controls.center(true);
  for (let i = 0; i < 120; i++) controls.update(1 / 60, i / 60);
  visible(position);
  visible(mare);
  commander.mounted = true;
  commander.heading = Math.PI * 0.68;
  let seat = 0;
  for (let i = 1; i <= 144; i++) {
    const prior = controls.yaw();
    seat = Math.min(1, seat + 1 / (60 * (seat < 0.35 ? 4.59 : 0.96)));
    const { step: walk, rise, cross } = transfer(seat);
    position.x = -256.3 + 3.64 * walk - 0.08 * Math.sin(Math.PI * walk) + 0.41 * cross;
    position.z = 2.05 + 1.96 * walk + 0.15 * Math.sin(Math.PI * walk) + 0.64 * cross;
    ctx.commander.saddleRise = rise;
    position.y = floor(position.x, position.z);
    controls.update(1 / 60, 3 + i / 60);
    expect(Math.abs(controls.yaw() - prior)).toBeLessThan(1 / 60);
    if (i % 12 === 0 || (i >= 24 && i <= 51 && i % 3 === 0)) {
      visible(position);
      visible(mare);
    }
  }
  expect(controls.yaw()).toBeCloseTo(Math.PI / 2 - commander.heading, 4);

  // At the payroll wagon the camera used to move 0.87m on the first
  // frame of dismount, before Veyra had left the saddle.
  position.set(-254, floor(-254, 0.36), 0.36);
  mare.copy(position);
  commander.heading = Math.PI / 2;
  ctx.commander.saddleRise = 1;
  controls.center(true, true);
  for (let i = 0; i < 120; i++) controls.update(1 / 60, 6 + i / 60);
  commander.mounted = false;
  const mountedView = camera.position.clone();
  for (let i = 1; i <= 90; i++) {
    const { step, rise, cross } = transfer(Math.max(0, 1 - i / (60 * 0.78)));
    ctx.commander.saddleRise = rise;
    position.z = 0.36 - (1.38 - step * 0.62) * (1 - cross);
    const prior = camera.position.clone();
    controls.update(1 / 60, 8 + i / 60);
    if (i <= 3) expect(camera.position.distanceTo(mountedView)).toBeLessThan(0.01);
    expect(camera.position.distanceTo(prior)).toBeLessThan(0.48);
    if (i % 15 === 0) visible(position);
  }
  expect(camera.position.distanceTo(mountedView)).toBeGreaterThan(1);
}, 30000);

it('holds both carts through the Follow release and eases back to the rider on departure', () => {
  const canvas = { clientHeight: 900, addEventListener() {} };
  vi.stubGlobal('window', canvas);
  const camera = new PerspectiveCamera(55, 1.6, 0.1, 3000);
  const day = { stage: 'follow', blockedAt: 5, clearedAt: undefined as number | undefined };
  const sim = {
    year: { tick: 20, seats: [], villages: [], openCampaign: true, household: { day } },
    alpha: 0,
  };
  const position = new Vector3(-230, 0, 2.25);
  const commander = { position, speed: 2, heading: Math.PI / 2 };
  const controls = rig({
    camera,
    canvas,
    scene: new Scene(),
    on() {},
    emit() {},
    sim,
    toWorld: () => new Vector3(),
    toSim: (p: Vector3) => ({ x: p.x / SCALE, z: p.z / SCALE }),
    commander,
    terrain: {
      island: { overviewReady: false },
      heightAt: () => 0,
      solids: new Solids({ heightAt: () => 0 } as Terrain),
    },
  } as unknown as FrontierContext);
  const settle = () => {
    for (let i = 0; i < 90; i++) controls.update(1 / 60, i / 60);
  };
  controls.center(true);
  for (const stage of ['follow', 'lead']) {
    day.stage = stage;
    commander.heading *= -1;
    position.x = stage === 'follow' ? -234 : -230;
    settle();
    expect(controls.yaw()).toBeCloseTo(0);
    for (const point of [
      new Vector3(-234.4, 2.65, 0),
      new Vector3(-226, 0.5, -1.55),
      new Vector3(-230, 1.05, 2.25),
      position.clone(),
    ]) {
      point.project(camera);
      expect(Math.max(Math.abs(point.x), Math.abs(point.y))).toBeLessThan(0.8);
    }
  }
  controls.scale(1);
  settle();
  expect(camera.position.y).toBeCloseTo(20);
  controls.rotate(100);
  settle();
  expect(controls.yaw()).toBeCloseTo(0.6);
  controls.center(true);
  settle();
  day.clearedAt = 20;
  commander.heading = -Math.PI / 2;
  for (let i = 0; i < 190; i++) {
    sim.year.tick = 20 + Math.floor(i / 60);
    sim.alpha = (i % 60) / 60;
    controls.update(1 / 60, i / 60);
    expect(controls.yaw()).toBeCloseTo(0);
    expect(Math.abs(camera.position.y - 10)).toBeLessThan(0.006);
    const head = new Vector3(-235.2 + 1.76 * Math.max(0, i / 60 - 1), 2.45, 0);
    head.project(camera);
    expect(Math.max(Math.abs(head.x), Math.abs(head.y))).toBeLessThan(0.8);
  }
  // Leaving the crossing still steers in the rider's chosen direction.
  for (let i = 190; i < 425; i++) {
    sim.year.tick = 20 + Math.floor(i / 60);
    sim.alpha = (i % 60) / 60;
    const before = controls.yaw();
    controls.update(1 / 60, i / 60);
    expect(Math.abs(controls.yaw() - before)).toBeLessThan(0.037);
  }
  expect(Math.abs(controls.yaw())).toBeCloseTo(Math.PI);
  expect(camera.position.y).toBeCloseTo(14);

  Object.assign(day, { stage: 'safe', arrestSeen: true, grainOrder: 'watch' });
  commander.heading = Math.PI / 2;
  controls.center(true);
  settle();
  for (const [x, z] of [
    [-231.7, 0.27],
    [-224.09, -2.41],
    [-233.4, 2.71],
    [-225.74, -4.66],
  ]) {
    const sack = new Vector3(x, 1.23, z).project(camera);
    expect(Math.max(Math.abs(sack.x), Math.abs(sack.y))).toBeLessThan(0.86);
  }
  controls.scale(1);
  settle();
  expect(camera.position.y).toBeCloseTo(20);
});
