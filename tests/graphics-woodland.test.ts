import { expect, test, vi } from 'vitest';
import * as T from 'three';
import { crownGeometry } from '../graphics/grove.js';
import { landscape } from '../graphics/landscape.js';
import { region } from '../graphics/region.js';
import { west, zMin, zMax } from '../graphics/corridor.js';

test('distant crowns have projected leaf area overhead and from both street axes', () => {
  const g = crownGeometry();
  g.computeBoundingBox();
  expect(g.boundingBox.min.y).toBe(0);
  expect(g.boundingBox.max.y).toBe(1);
  // Integrate each triangle separately. A flat diagonal sheet can have a
  // large bounding box even when it disappears from the overhead camera.
  const area = new T.Vector3();
  const point = (n: number) =>
    new T.Vector3().fromBufferAttribute(g.attributes.position, g.index.getX(n));
  for (let i = 0; i < g.index.count; i += 3) {
    const a = point(i);
    const n = point(i + 1)
      .sub(a)
      .cross(point(i + 2).sub(a));
    area.addScaledVector(new T.Vector3(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)), 0.5);
  }
  expect(Math.min(area.x, area.y, area.z)).toBeGreaterThan(0.65);
});

test('both coastal towns keep low relief and tall inland woodland in survey view', () => {
  // Generate the actual survey and instance transforms. Skip only image I/O
  // and raster work that needs a browser.
  const gradient = () => ({ addColorStop() {} });
  const ctx = new Proxy(
    { createLinearGradient: gradient, createRadialGradient: gradient },
    {
      get: (target, key) => Reflect.get(target, key) ?? (() => {}),
    },
  );
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  const loader = vi
    .spyOn(T.TextureLoader.prototype, 'load')
    .mockImplementation(() => new T.Texture());
  try {
    const world = region();
    world.index();
    const scene = new T.Scene();
    const mat = new T.MeshStandardMaterial();
    const update = landscape(scene, { stone: mat, wood: mat, street: mat }, null, world);
    update(new T.Vector3(0, 80, 0), 0, new T.Vector3());
    const headlands = scene.getObjectsByProperty('name', 'Coastal woodland') as T.Mesh[];
    expect(headlands).toHaveLength(2);
    for (const headland of headlands) {
      headland.geometry.computeBoundingBox();
      expect(headland.geometry.boundingBox!.max.y).toBeLessThan(6);
      const town = headland.parent!;
      const heights: number[] = [];
      let clearance = Infinity;
      const northVerge = new Set<number>();
      const m = new T.Matrix4();
      for (const trees of town.children) {
        if (
          !(trees instanceof T.InstancedMesh) ||
          !(trees.material instanceof T.MeshBasicMaterial) ||
          !trees.material.alphaTest
        )
          continue;
        for (let i = 0; i < trees.count; i++) {
          trees.getMatrixAt(i, m);
          const x = town.position.x + m.elements[12],
            z = town.position.z + m.elements[14];
          if (z >= zMin && z <= zMax) continue;
          if (z < zMin && z > zMin - 10) northVerge.add(Math.floor(x / 20));
          heights.push(m.elements[5]);
          clearance = Math.min(clearance, world.coast(z) - x);
        }
      }
      expect(heights.length).toBeGreaterThan(50);
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(8);
      expect(clearance).toBeGreaterThanOrEqual(2.99);
      if (town.position.z === 0) {
        // Keep patches close to the north houses rather than starting all
        // the trees in a line after a strip of empty grass.
        expect(northVerge.size).toBeGreaterThanOrEqual(6);
        const ray = new T.Raycaster();
        for (let z = zMin - 8; z >= zMin - 120; z -= 8) {
          ray.set(new T.Vector3(west(z) + 1, 10, z), new T.Vector3(0, -1, 0));
          expect(ray.intersectObject(headland)[0]?.point.y, 'west bank at ' + z).toBeGreaterThan(0);
        }
      }
    }
  } finally {
    loader.mockRestore();
    vi.unstubAllGlobals();
  }
});

test('the port tile overlap stays below the water beyond the southern headland', async () => {
  const { westHeight, westDepth } = await import('../graphics/westGeo.js');
  for (let z = zMax + 110; z < 730; z += 4) {
    for (let i = -8; i <= 8; i += 2) {
      const x = west(z) + i;
      expect(westDepth(x, z)).toBeLessThan(-5);
      expect(westHeight(x, z)).toBeLessThan(-1.8);
    }
  }
});
