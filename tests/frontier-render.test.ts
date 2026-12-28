import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Solids } from '../src/frontier/ride/solids';
import { Island } from '../src/frontier/world/island';
import {
  DirectionalLight,
  Group,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
} from 'three/webgpu';
import { expect, it, vi } from 'vitest';
import type { Frame, FrontierContext } from '../src/frontier/types';
import { ardeaDetail } from '../src/frontier/world/ardea-detail';
import { bands } from '../src/frontier/world/bands';
import { atmosphere, sunward } from '../src/frontier/world/light';

it.each(['high', 'low'])('keeps %s ground shadows aligned when riding and reversing', (quality) => {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const position = new Vector3(-255, 4, 0);
  const island = { altitude: 5 };
  let frame!: Frame;
  const sim = {
    year: { tick: 0, household: {}, seasonSeconds: 480 },
    alpha: 0,
    speed: 1,
    onTick() {},
  };
  const ctx = {
    scene,
    camera,
    quality,
    sim,
    terrain: { island, heightAt: () => 4 },
    commander: { position },
    mode: 'ground',
    on(_: string, setHour: (hour: number) => void) {
      setHour(8);
    },
    frame(fn: Frame) {
      frame = fn;
    },
  } as unknown as FrontierContext;
  atmosphere(ctx);
  const key = scene.children.find((o) => o instanceof DirectionalLight) as DirectionalLight;
  const { shadow } = key;
  let time = 0;
  for (const x of [-255, -222, -144, 5410]) {
    const corner = new Vector3(x, 6, -4);
    let origin: Vector3 | undefined;
    for (const step of [0, 0.008, 0.027, 0.19, 0.36, 1, 0.36, -0.19]) {
      position.set(x + step, 4 + step * 0.11, -step);
      camera.position.copy(position).add(new Vector3(-5, 2 + step * 0.17, 0));
      shadow.needsUpdate = false;
      time += 1 / 120;
      frame(1 / 120, time);
      expect(shadow.needsUpdate).toBe(true);
      expect(shadow.camera.right).toBe(46);
      expect(key.target.position.distanceTo(position.clone().setY(position.y + 3))).toBeLessThan(
        0.04,
      );
      scene.updateMatrixWorld(true);
      shadow.updateMatrices(key);
      const projection = corner.clone().applyMatrix4(shadow.matrix);
      origin ??= projection.clone();
      const delta = projection.sub(origin);
      for (const pixels of [delta.x * shadow.mapSize.x, delta.y * shadow.mapSize.y]) {
        expect(pixels).toBeCloseTo(Math.round(pixels), 6);
      }
    }
  }
  const rider = position.clone();
  ctx.mode = 'cinematic';
  camera.position.set(3, 6, -108);
  frame(1 / 120, (time += 1 / 120));
  expect(key.target.position.distanceTo(new Vector3(0, 4, -69))).toBeLessThan(0.06);
  ctx.mode = 'ground';
  ctx.shadowFocus = new Vector3(-8, 2, -86);
  frame(1 / 120, (time += 1 / 120));
  expect(key.target.position.distanceTo(new Vector3(-8, 5, -86))).toBeLessThan(0.04);
  expect(position.equals(rider)).toBe(true);
  ctx.shadowFocus = undefined;
  frame(1 / 120, (time += 1 / 120));
  expect(key.target.position.distanceTo(rider.setY(rider.y + 3))).toBeLessThan(0.04);
  for (const season of [480, 960]) {
    sim.year.tick = season - 1;
    sim.alpha = 0;
    time += 1 / 120;
    frame(1 / 120, time);
    const start = sunward.value.clone();
    sim.alpha = 0.5;
    time += 1 / 120;
    frame(1 / 120, time);
    const middle = sunward.value.clone();
    sim.year.tick++;
    sim.alpha = 0;
    time += 1 / 120;
    frame(1 / 120, time);
    expect(start.distanceTo(middle)).toBeGreaterThan(0.001);
    expect(start.distanceTo(middle)).toBeCloseTo(middle.distanceTo(sunward.value), 4);
  }
  island.altitude = 200;
  frame(1 / 120, time + 1 / 120);
  expect(shadow.camera.right).toBe(325);
});

it('skips empty terrain draws and restores the same mesh when the camera turns back', () => {
  const mesh = new Mesh(new PlaneGeometry());
  const camera = new PerspectiveCamera();
  const scene = new Scene();
  bands(mesh, 1, () => 0);
  for (const z of [3, -3, 3]) {
    camera.position.z = z;
    camera.updateMatrixWorld();
    mesh.onBeforeRender({} as never, scene, camera, mesh.geometry, mesh.material, new Group());
    expect(mesh.count).toBe(z > 0 ? 1 : 0);
    expect(mesh.geometry.drawRange.count).toBe(z > 0 ? 6 : 0);
  }
});

it('keeps street walls solid through reversals, a tile change and a distant survey', async () => {
  const data = gunzipSync(readFileSync('src/frontier/world/island.bin'));
  const island = new Island(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
  const terrain = { island, heightAt: island.floor.bind(island) };
  const solids = new Solids(terrain);
  const position = new Vector3(-255, 4, -1);
  const frames: Frame[] = [];
  // Only the procedural foliage textures need a canvas.
  const brush = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => brush }) });
  try {
    const { outlands } = await import('../src/frontier/world/outlands');
    outlands({
      sim: { year: { household: {}, seats: [] }, speed: 1 },
      scene: new Scene(),
      commander: { position },
      terrain: { ...terrain, solids },
      frame: (fn: Frame) => frames.push(fn),
      time: 0,
    } as unknown as FrontierContext);
  } finally {
    vi.unstubAllGlobals();
  }
  const initial = solids.outside;
  const homes = island.quarter
    .filter(({ style }) => style < 3)
    .sort((a, b) => Math.abs(a.v) - Math.abs(b.v));
  const { u, v, size, yaw } = homes[0];
  const dx = 4 * size * Math.cos(yaw);
  const dz = -4 * size * Math.sin(yaw);

  const step = (z: number) => {
    position.z = z;
    for (const frame of frames) frame(1 / 60, 0);
    for (const edge of [-1, 1]) {
      expect(solids.nearest(u + edge * dx, v + edge * dz, 0.3)?.kind).toBe('stone');
    }
  };
  for (const z of [0, 1, -1, 1, -2, 13]) {
    step(z);
    expect(solids.outside).toBe(initial);
  }
  step(16);
  expect(solids.outside).not.toBe(initial);
  island.view = { x: 4600, z: 2300 };
  step(16);
  island.view = undefined;
  step(16);
});

it('batches Ardea detail by site and keeps cart and mill lanes clear', () => {
  const scene = new Scene();
  ardeaDetail({ scene, sim: { year: { household: {} } }, terrain: { heightAt: () => 0 } } as FrontierContext);
  expect(scene.children).toHaveLength(3);
  // Flat fixture heights for the buried skirt, wheel groove, shoulder and stone cap.
  const surface = new Set([-0.025, 0.002, 0.003, 0.004].map(Math.fround));
  for (const object of scene.children) {
    const mesh = object as Mesh;
    expect(mesh.castShadow).toBe(false);
    expect(mesh.geometry.index!.count / 3).toBeLessThan(55000);
    const position = mesh.geometry.getAttribute('position');
    expect(position.array.every(Number.isFinite)).toBe(true);
    let clearance = Infinity;
    let laneRelief = -Infinity;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        z = position.getZ(i);
      const gap =
        mesh.name === 'Market drains'
          ? Math.abs(z)
          : mesh.name === 'Mill verges'
            ? Math.abs(x + 219.3)
            : Math.abs(z + 70);
      if (mesh.name === 'Mill verges' && surface.has(position.getY(i))) {
        if (gap <= 2) laneRelief = Math.max(laneRelief, position.getY(i));
      } else clearance = Math.min(clearance, gap);
    }
    if (mesh.name === 'Mill verges') expect(laneRelief).toBe(Math.fround(0.004));
    expect(clearance).toBeGreaterThan(mesh.name === 'Mill verges' ? 2 : 3.4);
  }
});

it('anchors willow forks while the pendant tips sway', async () => {
  const brush = new Proxy({}, { get: () => () => {} });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => brush }) });
  try {
    const { flora } = await import('../src/frontier/world/flora');
    const uv = flora('willow', 1).geometry.getAttribute('uv');
    let forks = 0, tips = 0;
    for (let i = 0; i < uv.count; i++) {
      if (uv.getX(i) === 0.5) {
        forks++;
        expect(uv.getY(i)).toBe(0);
      }
      if (uv.getY(i) === 1) tips++;
    }
    expect(forks).toBe(48);
    expect(tips).toBeGreaterThan(0);
  } finally {
    vi.unstubAllGlobals();
  }
});
