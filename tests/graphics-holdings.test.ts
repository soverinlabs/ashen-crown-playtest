import { expect, test } from 'vitest';
import * as T from 'three';
import { eastField } from '../graphics/eastFields.js';
import { sites, arteries } from '../graphics/islandSites.js';
import { height, woodland, outer } from '../graphics/islandGround.js';
import { canopy, islandNature } from '../graphics/islandNature.js';
import { clearances } from '../graphics/westNature.js';

test('local holdings distinguish crops, leave market centres open and keep the lanes clear', () => {
  const clear = clearances({ roads: arteries, obstacles: [] });
  const tile = islandNature({ height, woodland, outer }, clear);
  for (const [id, crop] of [
    ['abbey-fields', 'flowers'],
    ['grain-market', 'grain'],
    ['parish-farms', 'orchard'],
    ['hill-church', 'garden'],
    ['sheep-market', 'grain'],
  ]) {
    const { x, z } = sites.find((s) => s.id === id)!;
    const planted = new Map<string, number>();
    for (let u = -145; u <= 145; u += 5)
      for (let v = -145; v <= 145; v += 5) {
        const f = eastField(x + u, z + v);
        if (!f) continue;
        if (u * u + v * v < 3600) throw Error('Planted inside ' + id);
        if (height(x + u, z + v) >= 0 && woodland(x + u, z + v) < 0.44)
          planted.set(f, 1 + (planted.get(f) ?? 0));
      }
    for (const f of [crop, 'track', 'hedge'])
      expect(planted.get(f), id + ' ' + f).toBeGreaterThan(10);
    for (let i = Math.floor(x / 48) - 3; i <= Math.floor(x / 48) + 3; i++)
      for (let j = Math.floor(z / 48) - 3; j <= Math.floor(z / 48) + 3; j++) {
        for (const p of tile(i, j)) {
          if (clear(p.x, p.z) < 0.8) throw Error('Blocked road near ' + id);
          if (p.y >= 0 && woodland(p.x, p.z) < 0.44 && eastField(p.x, p.z) === 'track')
            throw Error('Blocked cart track near ' + id);
        }
      }
  }
});

test('a return from the full map restores the exact same hedgerow transforms within the crown budget', () => {
  const scene = new T.Scene();
  const material = new T.MeshBasicMaterial();
  const tile = islandNature(
    { height, woodland, outer },
    clearances({ roads: arteries, obstacles: [] }),
  );
  const update = canopy(
    scene,
    Array.from({ length: 4 }, () => ({ material })),
    tile,
    { value: 0 },
  );
  const { x, z } = sites.find((s) => s.id === 'parish-farms')!;
  const camera = new T.Vector3(x, 58, z);
  const groups = scene.getObjectsByProperty('name', 'Island canopies') as T.InstancedMesh[];
  const snapshot = () => groups.map((m) => m.instanceMatrix.array.slice(0, m.count * 16));
  update(camera);
  expect(groups).toHaveLength(4);
  const original = snapshot();
  expect(groups.every((m) => m.count <= m.instanceMatrix.count)).toBe(true);
  expect(original[0].some((v, i) => i % 16 === 5 && v > 0 && v < 2.1)).toBe(true);
  update(new T.Vector3(0, 6000, 0));
  expect(groups.every((m) => !m.visible && m.count === 0)).toBe(true);
  update(camera);
  expect(snapshot()).toEqual(original);
});
