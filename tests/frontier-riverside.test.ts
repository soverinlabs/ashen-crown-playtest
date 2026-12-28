import { Box3, Mesh, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three/webgpu';
import { beforeAll, expect, test } from 'vitest';
import { Solids } from '../src/frontier/ride/solids';
import type { FrontierContext, Terrain } from '../src/frontier/types';
import { quarter } from '../src/frontier/world/ardea';
import { wagon } from '../src/frontier/world/handcart';
import { Island } from '../src/frontier/world/island';
import { prisonCage } from '../src/frontier/world/prisonCage';
import { prisonPaving } from '../src/frontier/world/riverside';
import { seizure } from '../src/frontier/world/seizure';
import { valleyGrid } from '../src/frontier/world/valley';
import { workRoutes } from '../src/frontier/world/work';
import { intakeRoad } from '../src/sim/intake-road';

const scene = new Scene();
const island = new Island(new Int16Array(1536 * 1536));
const terrain = { heightAt: valleyGrid(undefined).heightAt, island } as Terrain;
const grid = (terrain.solids = new Solids(terrain));
beforeAll(() => {
  const ctx = {
    scene,
    terrain,
    camera: new PerspectiveCamera(),
    frame: () => () => {},
    sim: { year: { tick: 20, household: { day: { stage: 'follow', began: 20 } } }, alpha: 0 },
    commander: { position: new Vector3(-190, 14, -147), mounted: false },
    renderer: { compileAsync: async () => {} },
  } as unknown as FrontierContext;
  quarter(ctx);
  seizure(ctx);
});

function path(x0: number, z0: number, x1: number, z1: number, r: number) {
  const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 10);
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps,
      z = z0 + ((z1 - z0) * i) / steps;
    expect(grid.nearest(x, z, r), 'obstruction at ' + x + ',' + z).toBeUndefined();
  }
}

test('the loaded prison wagon, puller and trailing escort can enter and back out', () => {
  const { body } = wagon(true);
  prisonCage(body);
  const box = new Box3().setFromObject(body, true);
  const size = box.getSize(new Vector3());
  if (process.env.RIVERSIDE_AUDIT)
    console.log('Caged load in metres', box.min.toArray(), box.max.toArray(), size.toArray());
  expect(size.x).toBeLessThan(1.56);
  expect(size.z).toBeLessThan(2.6);
  expect(box.max.y + 0.5).toBeLessThan(2.8);
  for (let i = 0; i <= 1513; i++) {
    const p = intakeRoad(-194 + i * 0.1);
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    for (const z of [box.min.z, 0, box.max.z, 1.35, -2.13, -3.2]) {
      const radius = z < -2 ? 0.39 : 0.81;
      const x = p.x + s * z,
        b = p.z + c * z;
      expect(grid.nearest(x, b, radius), 'at ' + x + ',' + b).toBeUndefined();
    }
  }
  path(-190, -143, -190, -149, 2.45);
  expect(grid.nearest(-191.58, -151.58, 0.1)).toBeDefined();
  path(-191.58, -145, -191.58, -151.0, 0.47);
  path(-191.58, -151.0, -190, -151.0, 0.47);
  path(-188.45, -145, -188.45, -149.2, 0.47);
  path(-188.45, -149.2, -187.78, -149.2, 0.34);
});

test('service wagon and its accompanying people retain a separate route', () => {
  path(-178.1, -141.1, -178.46, -151.95, 0.82);
  path(-177.08, -139.18, -177.43, -148.6, 0.39);
  path(-178.12, -139.39, -178.37, -148.85, 0.39);
  path(-178.5, -146.8, -178.5, -150, 2.25);
});

test('the two public streets under transfer galleries remain open for mounted travel', () => {
  path(-205, -159.25, -177, -161, 1.58);
  path(-204, -178.6, -190, -176, 1.58);
  path(-190, -176, -183, -201, 1.58);
  const [x, z, u, v] = workRoutes[1];
  path(x, z, u, v, 0.32);
});

test('the holding doors, walls and posts stay solid without a wagon', () => {
  for (const [x, z] of [
    [-200, -140.9],
    [-193.26, -103],
    [-194.28, -149],
    [-190, -153.25],
    [-178.5, -154],
    [-184.5, -164.1],
    [-196.8, -182],
    [-191.28, -193],
    [-196.8, -198],
    [-181.75, -150.5],
    [-193.25, -143.15],
  ]) {
    expect(grid.free(x, z, 0.32, 0), 'at ' + x + ',' + z).toBe(false);
  }
  expect(grid.roofAt(-190, -155) - terrain.heightAt(-190, -155)).toBeGreaterThan(10);
  const batches = scene.children.filter((o) => o.name.startsWith('Riverside ·')) as Mesh[];
  expect(batches).toHaveLength(4);
  const counts = batches.map((m) => m.geometry.index!.count / 3);
  if (process.env.RIVERSIDE_AUDIT)
    console.log(
      'Riverside triangles by batch',
      counts,
      'total',
      counts.reduce((a, b) => a + b),
    );
  expect(counts.reduce((a, b) => a + b)).toBeLessThan(85000);
  for (const mesh of batches) {
    mesh.geometry.computeBoundingSphere();
    expect(Number.isFinite(mesh.geometry.boundingSphere!.radius)).toBe(true);
  }
});

test('the market approach and both tracks stay clear of tall grass through the turn', () => {
  for (let d = -211; d < -182; d += 0.25) {
    const { x, z, yaw } = intakeRoad(d);
    for (const side of [-2.6, 0, 2.6]) {
      expect(prisonPaving(x + Math.cos(yaw) * side, z - Math.sin(yaw) * side)).toBe(true);
    }
  }
  expect(prisonPaving(-197, 5)).toBe(false);
});

test('the wearing course continues around the turn under both wheels', () => {
  const road = scene.getObjectByName('Riverside · sett courts') as Mesh;
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.3);
  for (let i = 0; i <= 46; i++) {
    const a = intakeRoad(-196 + i * 0.25);
    for (const offset of [-0.65, 0, 0.65]) {
      const x = a.x + Math.cos(a.yaw) * offset,
        z = a.z - Math.sin(a.yaw) * offset;
      ray.ray.origin.set(x, terrain.heightAt(x, z) + 0.2, z);
      expect(ray.intersectObject(road, false)[0]?.distance, 'at ' + x + ',' + z).toBeLessThan(0.2);
    }
  }
});

test('both courts exclude grass and the crossroad covers the eastern join', () => {
  for (const [x, z] of [
    [-190, -149],
    [-178.5, -150],
    [-196.8, -192],
    [-187.8, -136],
  ])
    expect(prisonPaving(x, z)).toBe(true);
  expect(prisonPaving(-184, -142)).toBe(false);
  const road = scene.getObjectByName('Riverside · sett courts') as Mesh;
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.3);
  for (let i = 0; i <= 32; i++) {
    const x = -194 + i * 0.25;
    for (const z of [-136.65, -136, -135.35]) {
      ray.ray.origin.set(x, terrain.heightAt(x, z) + 0.2, z);
      expect(ray.intersectObject(road, false)[0]?.distance, 'at ' + x + ',' + z).toBeLessThan(0.2);
    }
  }
});

test('the built leaves and overhead galleries clear the approach in world space', () => {
  const batches = scene.children.filter((o) => o.name.startsWith('Riverside ·')) as Mesh[];
  scene.updateMatrixWorld(true);
  function clearance(x: number, z: number, h: number, dx: number, dy: number) {
    const from = new Vector3(x, terrain.heightAt(x, z) + h, z);
    const ray = new Raycaster(from, new Vector3(dx, dy, 0), 0, 8);
    const hit = ray.intersectObjects(batches, false)[0];
    expect(hit, 'missing mesh at ' + x + ',' + z).toBeDefined();
    return hit.distance;
  }
  expect(0.25 + clearance(-190, -103, 0.25, 0, 1)).toBeGreaterThan(3.5);
  for (const [x, z, radius] of [
    [-190, -144.05, 2.45],
    [-178.5, -147.52, 2.1], // Crossed keys overhang the service lane by 0.373 m.
  ]) {
    const spans: number[] = [];
    for (const dz of [0.28, 1.07, 1.82]) {
      for (const h of [0.68, 1.55, 2.3]) {
        for (const d of [-1, 1]) spans.push(clearance(x, z - dz, h, d, 0));
      }
    }
    if (process.env.RIVERSIDE_AUDIT)
      console.log('Minimum sampled gate half width', x, Math.min(...spans));
    expect(Math.min(...spans)).toBeGreaterThan(radius);
  }
  for (const [x, z] of [
    [-185.24, -160.48],
    [-189.25, -176],
  ]) {
    const headroom = 0.25 + clearance(x, z, 0.25, 0, 1);
    if (process.env.RIVERSIDE_AUDIT) console.log('Gallery clearance', x, headroom);
    expect(headroom).toBeGreaterThan(4.3);
  }
});

test('patrol surfaces connect both transfer crossings and the back of the exercise yard', () => {
  const road = scene.getObjectByName('Riverside · sett courts') as Mesh;
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.3);
  for (const [x, z] of [
    [-205.5, -144.5],
    [-198, -160],
    [-185.25, -161.5],
    [-196.8, -180],
    [-188, -181],
    [-187.6, -190],
    [-197, -207],
    [-191, -210],
    [-206, -194],
  ]) {
    expect(prisonPaving(x, z)).toBe(true);
    expect(grid.nearest(x, z, 0.5), 'patrol clearance at ' + x + ',' + z).toBeUndefined();
    ray.ray.origin.set(x, terrain.heightAt(x, z) + 0.2, z);
    expect(ray.intersectObject(road, false)[0]?.distance, 'surface at ' + x + ',' + z).toBeLessThan(
      0.2,
    );
  }
});
