import { expect, test } from 'vitest';
import * as T from 'three';
import { blocks, doorOffset } from '../graphics/blocks.js';
import { height } from '../graphics/islandGround.js';
import { sites, arteries } from '../graphics/islandSites.js';
import { islandTowns } from '../graphics/islandTowns.js';

const town = sites.find((s) => s.id === 'sabratha')!;
const { plots, roads } = islandTowns(sites, height, arteries);
const local = plots.filter((p) => p.village === town.id);

test('the freight lane and exchange sustain separate trades', () => {
  const north = local.filter((p) => p.z < town.z - 100 && p.x < town.x - 28);
  const centre = local.filter((p) => Math.hypot(p.x - town.x, p.z - town.z) < 50);
  expect(north.filter((p) => p.kind === 'warehouse').length).toBeGreaterThanOrEqual(3);
  expect(
    centre.filter((p) => p.kind === 'store' || p.kind === 'inn').length,
  ).toBeGreaterThanOrEqual(20);
  expect(local.length).toBeGreaterThanOrEqual(250);
  expect(local.every((p) => !p.cottage && doorOffset(p) === 0)).toBe(true);
  expect(
    roads.filter((r) => r.village === town.id && r.width <= 3.4).length,
  ).toBeGreaterThanOrEqual(10);
});

test('Sabratha keeps its roofline at street, tactical and island distances with shared meshes', () => {
  const scene = new T.Scene();
  const mats = Object.fromEntries(
    ['plaster', 'wood', 'stone', 'roof'].map((k) => [k, new T.MeshStandardMaterial()]),
  );
  const update = blocks(scene, mats, null, local);
  const group = scene.children[0];
  expect(group.children.length).toBe(local.length);
  const hall = group.children[local.findIndex((p) => p.kind === 'hall')];
  const [near, far] = hall.children;
  const summit = (obj: T.Object3D) => new T.Box3().setFromObject(obj).max.y;
  update({ ...hall.position, y: 3 });
  expect(near.visible).toBe(true);
  expect(summit(near)).toBeGreaterThan(16);
  update({ ...hall.position, y: 85 });
  expect(far.visible).toBe(true);
  expect(summit(far)).toBeGreaterThan(16);
  // Only the brass finial on the hall loses its tip with distance.
  // The paired storage vaults are 2.5 m high above the lowest 4.7 m shell.
  const inspected = new Set<T.BufferGeometry>();
  for (const [i, building] of group.children.entries()) {
    const [street, tactical] = building.children;
    const geometry = (tactical as T.Mesh).geometry;
    if (inspected.has(geometry)) continue;
    inspected.add(geometry);
    const kind = local[i].kind;
    expect(Math.abs(summit(street) - summit(tactical))).toBeLessThan(kind === 'hall' ? 0.16 : 0.01);
    if (kind === 'warehouse') expect(summit(tactical) - building.position.y).toBeGreaterThan(7.19);
    if (kind === 'inn') {
      // Look straight up from under the entrance canopy. Single-sided
      // distant surfaces need an underside, even though the cloth is two-sided.
      const below = tactical.localToWorld(new T.Vector3(0, 3, 4.25));
      const ray = new T.Raycaster(below, new T.Vector3(0, 1, 0), 0.4, 1.4);
      expect(ray.intersectObject(tactical, false).length).toBeGreaterThan(0);
    }
  }
  update({ ...hall.position, y: 400 });
  const batches = scene.children.filter(
    (m): m is T.InstancedMesh => m instanceof T.InstancedMesh && m.visible,
  );
  expect(batches.length).toBeLessThanOrEqual(19);
  expect(batches.length).toBe(inspected.size);
  const triangles = batches.reduce((n, m) => n + (m.geometry.index!.count / 3) * m.count, 0);
  expect(triangles / local.length).toBeLessThan(500);
  expect(batches.reduce((n, m) => n + m.count, 0)).toBe(local.length);
  expect(Math.max(...batches.map(summit))).toBeGreaterThan(16);
});
