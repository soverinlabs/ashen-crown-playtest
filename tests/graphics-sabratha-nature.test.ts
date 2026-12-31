import { expect, test } from 'vitest';
import * as T from 'three';
import { aridity, irrigated, datePalm, palmKind } from '../graphics/desert.js';
import { height, outer, woodland } from '../graphics/islandGround.js';
import { sites, arteries } from '../graphics/islandSites.js';
import { islandNature } from '../graphics/islandNature.js';
import { islandTowns } from '../graphics/islandTowns.js';
import { region } from '../graphics/region.js';
import { wharf } from '../graphics/sabrathaPort.js';
import { reserve } from '../graphics/rounds.js';
import { clearances } from '../graphics/westNature.js';

test('Sabratha has gradual dry approaches and distinct date gardens', () => {
  expect(aridity(2334, -300)).toBe(1);
  expect(aridity(1872, -812)).toBe(0);
  expect(aridity(2216, -555)).toBe(1);
  for (let x = 1752; x < 2334; x++) {
    expect(Math.abs(aridity(x, -350) - aridity(x + 1, -350))).toBeLessThan(0.015);
  }
  expect(irrigated(2334, -300)).toBe(0);
  for (const [x, z] of [
    [2170, -262],
    [2407, -458],
    [2425, -157],
    [2263, -492],
  ])
    expect(irrigated(x, z)).toBeGreaterThan(0.9);
});

test('the shaded courtyards and planted rows avoid structures, freight routes and the pier', () => {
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
  let palms = 0,
    gardens = 0,
    courts = 0,
    windbreak = 0;
  for (let i = 36; i < 62; i++)
    for (let j = -20; j < 8; j++)
      for (const { x, y, z, h, kind } of tile(i, j)) {
        if (z <= wharf.z && Math.abs(x - wharf.x) <= 25) throw Error('Pier obstruction');
        const approach = z > wharf.z && z < wharf.z + 64 && Math.abs(x - wharf.x) < 42;
        if (approach && kind < 4) throw Error('Cold-climate trees at the wharf');
        if (approach && kind === palmKind) windbreak++;
        if (kind !== palmKind) continue;
        if (height(x, z) !== y || y < 0 || clear(x, z) < h / 3.1 - 0.0001)
          throw Error('Unsupported or obstructing palm');
        if (!layout.forestBlocked(x, z, y)) throw Error('Missing trunk collision');
        palms++;
        if (irrigated(x, z) > 0.2) gardens++;
        if (Math.hypot(x - 2334, z + 300) < 111) courts++;
      }
  expect(windbreak).toBeGreaterThan(15);
  expect(gardens).toBeGreaterThan(135);
  expect(courts).toBeGreaterThan(2);
  expect(palms).toBeLessThan(500);
  expect(tile(45, -6)).toEqual(islandNature(layout, clear)(45, -6));
});

test('palms have full crowns, rooted trunks and matching wind in the shadow pass', () => {
  const clock = { value: 3 };
  const mesh = datePalm(clock);
  const bounds = new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
  const size = bounds.getSize(new T.Vector3());
  expect(Math.min(size.x, size.z)).toBeGreaterThan(0.6);
  expect(bounds.min.y).toBeLessThan(0);
  expect(size.y).toBeGreaterThan(1);
  expect(mesh.geometry.index!.count / 3).toBeLessThan(1300);
  expect(mesh.material.map).toBe(mesh.customDepthMaterial.map);
  expect(mesh.material.alphaTest).toBe(mesh.customDepthMaterial.alphaTest);
  for (const material of [mesh.material, mesh.customDepthMaterial]) {
    const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>' };
    material.onBeforeCompile(shader);
    expect(shader.uniforms).toHaveProperty('groveTime', clock);
    expect(shader.vertexShader).toContain('transformed.xy');
  }
});
