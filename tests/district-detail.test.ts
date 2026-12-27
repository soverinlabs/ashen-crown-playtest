import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Matrix4, Vector3 } from 'three/webgpu';
import { it, expect } from 'vitest';
import { districtDetail, foundry, shipyards } from '../src/frontier/world/district-detail';
import { Island, settlements, lots, yards } from '../src/frontier/world/island';
import { landings } from '../src/frontier/world/ferries';

const data = gunzipSync(readFileSync('src/frontier/world/island.bin'));
const field = new Island(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
const ground = field.floor.bind(field);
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
