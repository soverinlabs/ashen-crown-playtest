import { expect, test } from 'vitest';
import * as T from 'three';
import { blocks, doorOffset } from '../graphics/blocks.js';
import { roofUse } from '../graphics/regionalRoofs.js';
import { sites } from '../graphics/islandSites.js';
import { westernNames } from '../graphics/westGeo.js';

test('regional ridge fittings exclude cottages, the original street and the desert', () => {
  for (const village of [...westernNames, ...sites.map((s) => s.id)]) {
    const plot = { village, kind: 'warehouse', cottage: undefined };
    expect(!!roofUse(plot, 2), village).toBe(village !== 'sabratha');
    expect(roofUse({ ...plot, cottage: 'press' }, 2)).toBe('');
    expect(roofUse(plot, 8)).toBe('');
  }
});

test('ridge variations survive all zoom levels and reuse their geometry without shifting doors', () => {
  const scene = new T.Scene();
  const mats = Object.fromEntries(
    ['plaster', 'wood', 'stone', 'roof'].map((k) => [k, new T.MeshStandardMaterial()]),
  );
  const plots = ['naupactos', 'potters', 'grain', 'tarentum', 'aulon'].map((village) => ({
    village,
    kind: 'warehouse',
    x: 0,
    z: 0,
    w: 10,
    d: 9,
    yaw: 0,
  }));
  blocks(scene, mats, null, plots);
  const [group, ...batches] = scene.children;
  expect(batches.length).toBe(4);
  expect(new Set(plots.map(doorOffset)).size).toBe(1);
  const heights = group.children.map((obj, i) => {
    const [near, far] = obj.children;
    const y = new T.Box3().setFromObject(near).max.y;
    if (i !== 4) expect(Math.abs(y - new T.Box3().setFromObject(far).max.y)).toBeLessThan(0.2);
    if (i < 3) expect(Math.abs(y - new T.Box3().setFromObject(batches[i]).max.y)).toBeLessThan(0.2);
    return y;
  });
  expect(new Set(heights).size).toBe(4);
  expect(heights[0]).toBe(heights[3]);
  expect(Math.min(...heights.slice(0, 3))).toBeGreaterThan(heights[4]);
});
