import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Matrix4, Vector3 } from 'three/webgpu';
import { it, expect } from 'vitest';
import {
  districtDetail,
  dressShoulders,
  foundry,
  shipyards,
  shoulderBatch,
} from '../src/frontier/world/district-detail';
import { Island, settlements, lots, yards, tile } from '../src/frontier/world/island';
import { sideStreet } from '../src/frontier/world/ardea';
import { prisonPaving } from '../src/frontier/world/riverside';
import { valleyGrid } from '../src/frontier/world/valley';
import { landings } from '../src/frontier/world/ferries';

const data = gunzipSync(readFileSync('src/frontier/world/island.bin'));
const field = new Island(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
const ground = field.floor.bind(field);
it('fits low shoulders to the active road network without exceeding one fixed batch', () => {
  const mesh = shoulderBatch();
  const matrix = new Matrix4();
  const blank = () => false;
  let minDistance = Infinity,
    maxError = 0,
    special = Infinity;
  const seen = new Set<number>();
  for (const site of settlements) {
    const cx = Math.floor(site.x / tile),
      cz = Math.floor(site.z / tile);
    dressShoulders(mesh, field, cx, cz, ground, blank);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const [x, y, z] = matrix.elements.slice(12);
      if (Math.hypot(x - site.x, z - site.z) < 60) seen.add(site.id);
      maxError = Math.max(maxError, Math.abs(y - ground(x, z)));
      minDistance = Math.min(minDistance, field.street(x, z), sideStreet(x, z));
      for (const id of [shipyards, foundry])
        special = Math.min(special, Math.hypot(x - settlements[id].x, z - settlements[id].z));
    }
  }
  expect(settlements.filter((site) => !seen.has(site.id)).map((site) => site.id)).toEqual([
    foundry,
    shipyards,
  ]);
  expect(minDistance).toBeGreaterThan(3.65);
  expect(special).toBeGreaterThan(71.99);
  expect(maxError).toBeLessThan(0.001);
  expect(mesh.geometry.index!.count / 3).toBeLessThan(45);
});

it('keeps the intake bend fixed across the market seam and rejects occupied, submerged or steep ground', () => {
  const mesh = shoulderBatch(),
    matrix = new Matrix4();
  const { floor } = valleyGrid(field);
  const bend = (cz: number) => {
    dressShoulders(mesh, field, -2, cz, floor, () => false);
    const samples = [];
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const [x, , z] = matrix.elements.slice(12);
      expect(prisonPaving(x, z)).toBe(false);
      expect(x > -206 && x < -174 && z >= -16 && z < 6).toBe(false);
      if (x > -211 && x < -184 && z > -45 && z < 6) samples.push(matrix.elements.slice());
    }
    return samples;
  };
  const before = bend(0);
  expect(before.length).toBeGreaterThan(8);
  expect(bend(-1)).toEqual(before);
  dressShoulders(mesh, field, -2, 0, ground, () => true);
  expect(mesh.count).toBe(0);
  dressShoulders(
    mesh,
    field,
    -2,
    0,
    () => -1,
    () => false,
  );
  expect(mesh.count).toBe(0);
  dressShoulders(
    mesh,
    field,
    -2,
    0,
    (x) => 1000 + x,
    () => false,
  );
  expect(mesh.count).toBe(0);
});

it('leaves batch headroom even without the live district blockers on every tile', () => {
  const mesh = shoulderBatch();
  const { floor } = valleyGrid(field);
  let peak = 0,
    filled = 0;
  for (let cx = -29; cx <= 29; cx++)
    for (let cz = -19; cz <= 14; cz++) {
      dressShoulders(mesh, field, cx, cz, floor, () => false);
      if (mesh.count > 0) filled++;
      peak = Math.max(peak, mesh.count);
    }
  expect(peak).toBeLessThan(mesh.instanceMatrix.count * 0.9);
  expect(filled).toBeGreaterThan(700);
});
it.each([shipyards, foundry])('keeps district %i repeatable and away from working lanes', (id) => {
  const homes = lots(field, settlements[id], ground);
  const plots = yards(field, id, homes, ground);
  const before = JSON.stringify([homes, plots]);
  const models = districtDetail(field, id, homes, plots);
  const reload = districtDetail(field, id, homes, plots);
  expect(JSON.stringify([homes, plots])).toBe(before);
  expect(models.length).toBe(id === shipyards ? 4 : 3);
  const matrix = new Matrix4(),
    position = new Vector3();
  for (const [index, m] of models.entries()) {
    expect(m.count).toBeGreaterThan(0);
    expect(m.instanceMatrix.array).toEqual(reload[index].instanceMatrix.array);
    m.computeBoundingSphere();
    expect(Number.isFinite(m.boundingSphere?.radius)).toBe(true);
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, matrix);
      position.setFromMatrixPosition(matrix);
      const { x, z } = position;
      expect(field.street(x, z)).toBeGreaterThan(3.44);
      if (id === shipyards && index === 1)
        expect(Math.abs(x - landings[1].x)).toBeGreaterThan(8.99);
    }
  }
});
