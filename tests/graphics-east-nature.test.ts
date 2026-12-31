import * as T from 'three';
import { crownGeometry } from '../graphics/grove.js';
import { expect, test, vi } from 'vitest';
import { height, outer, woodland } from '../graphics/islandGround.js';
import { islandNature } from '../graphics/islandNature.js';
import { eastField } from '../graphics/eastFields.js';
import { clearances, meadow } from '../graphics/westNature.js';
import { sites, arteries } from '../graphics/islandSites.js';
import { islandTowns } from '../graphics/islandTowns.js';
import { region } from '../graphics/region.js';
import { reserve } from '../graphics/rounds.js';

test('east holdings follow the surveyed land and leave roads and work sites open', () => {
  const towns = islandTowns(sites, height, arteries);
  const layout = Object.assign(region(), {
    height,
    outer,
    woodland,
    islandPlots: towns.plots,
    islandRoads: [...arteries, ...towns.roads],
    markets: towns.markets,
  });
  layout.obstacles.push(...towns.plots);
  reserve(layout);
  const clear = clearances({
    roads: [...layout.roads, ...layout.islandRoads],
    obstacles: layout.obstacles,
  });
  const tile = islandNature(layout, clear);
  const counts = new Map<string, number>();
  const original = tile(34, -15);
  for (let i = 3; i < 45; i++) {
    for (let j = -21; j <= 0; j++) {
      const plants = tile(i, j);
      if (plants.length > 64) throw Error('Exceeded canopy budget');
      for (const { x, y, z, kind, h } of plants) {
        if (height(x, z) !== y || clear(x, z) < 0.8)
          throw Error('Unsupported or obstructing plant at ' + [x, z]);
        if (woodland(x, z) >= 0.44 || y < 0) continue;
        const field = eastField(x, z);
        if (!field) continue;
        if (field === 'track' || field === 'flowers' || field === 'grain')
          throw Error('Blocked field at ' + [x, z]);
        if (field === 'orchard' && (kind !== 2 || h >= 8 || clear(x, z) <= 2.6))
          throw Error('Invalid fruit tree');
        counts.set(field, (counts.get(field) ?? 0) + 1);
      }
    }
  }
  expect(counts.get('garden')).toBeGreaterThan(100);
  expect(counts.get('hedge')).toBeGreaterThan(100);
  expect(counts.get('orchard')).toBeGreaterThan(500);
  expect(islandNature(layout, clear)(34, -15)).toEqual(original);
});

test('inland crowns keep the upright silhouette and use only leaves on sloped layers', () => {
  const { position, uv } = crownGeometry(true).attributes;
  for (let i = 8; i < position.count; i++) {
    expect(Math.hypot(position.getX(i), position.getZ(i))).toBeLessThan(0.43);
    if (uv.getY(i) < 1) expect(uv.getY(i)).toBeCloseTo(0.2);
  }
});

test('high-road crops are rooted, clear even under gust and foot bend, and repeat on return', () => {
  const ctx = new Proxy(
    { createLinearGradient: () => ({ addColorStop() {} }) },
    { get: (object, name) => Reflect.get(object, name) ?? (() => {}) },
  );
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  try {
    const scene = new T.Scene();
    const clear = clearances({ roads: arteries, obstacles: [] });
    const update = meadow(scene, { value: 0 }, clear, null, { height, outer, woodland });
    const farm = new T.Vector3(892, height(892, -544) + 2, -544);
    const active = () => scene.children.filter((m) => m.visible) as T.InstancedMesh[];
    // A tile 47 m ahead must already be planted before the fade reaches it.
    const edge = farm.clone();
    edge.x = 889;
    update(edge, null, false);
    expect(active().some((m) => m.boundingSphere!.center.x > 936)).toBe(true);
    expect(scene.children.length).toBeLessThanOrEqual(25);
    update(farm, null, false);
    const matrix = new T.Matrix4();
    let wheat = 0;
    for (const mesh of active()) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const m = matrix.elements;
        const [x, y, z] = m.slice(12);
        if (Math.abs(height(x, z) - y - 0.027) > 0.001) throw Error('Unrooted blade at ' + [x, z]);
        if (0.47 + 0.578 * Math.hypot(m[0], m[2]) > clear(x, z))
          throw Error('Grass on road at ' + [x, z]);
        if (mesh.instanceColor!.getX(i) > 3 / 8) wheat++;
      }
    }
    expect(wheat).toBeGreaterThan(1000);
    const patch = active()[0];
    const points = patch.instanceMatrix.array.slice(0, patch.count * 16);
    const cell = patch.userData.cell;
    update(new T.Vector3(520, 6, -365), null, false);
    expect(patch.userData.cell).not.toBe(cell);
    update(farm, null, false);
    expect(patch.userData.cell).toBe(cell);
    expect(patch.instanceMatrix.array.slice(0, patch.count * 16)).toEqual(points);
    update(farm, null, true);
    expect(active()).toHaveLength(0);
  } finally {
    vi.unstubAllGlobals();
  }
});
