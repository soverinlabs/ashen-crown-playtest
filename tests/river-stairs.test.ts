import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Group, Scene, Vector3 } from 'three/webgpu';
import { it, expect, vi } from 'vitest';
import { Island, lots, settlements } from '../src/frontier/world/island';
import { Solids } from '../src/frontier/ride/solids';
import { SimBridge } from '../src/frontier/sim';
import { valleyGrid, windmills, metres } from '../src/frontier/world/valley';
import { SCALE } from '../src/frontier/types';
import { buildingIndex, buildingModel } from '../src/frontier/world/buildings';
import { noise } from '../src/frontier/world/paint';

const data = gunzipSync(readFileSync('src/frontier/world/island.bin'));
const field = new Island(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
const sim = new SimBridge();
const { year } = sim;
const { floor: ground } = valleyGrid(
  field,
  [...year.seats, ...year.villages].map(metres).concat(windmills),
  year.ashen?.barrows.map(metres) ?? [],
);

it('keeps dry street entrances and no stair collision hanging over the river', async () => {
  vi.stubGlobal('document', { createElement: () => ({}) });
  try {
    const { towns } = await import('../src/frontier/world/towns');
    const { witness } = await import('../src/frontier/world/witness');
    const terrain = { heightAt: ground, island: field };
    const solids = new Solids(terrain);
    const ctx = {
      sim,
      scene: new Scene(),
      frame: () => () => {},
      terrain: { ...terrain, solids },
      toWorld(p: { x: number; z: number }, l = 0, out = new Vector3()) {
        const x = p.x * SCALE,
          z = p.z * SCALE;
        return out.set(x, ground(x, z) + l, z);
      },
    } as unknown as Parameters<typeof towns>[0];
    const { doors } = towns(ctx, witness(ctx), new Group());
    for (const [x, z, u, v] of [
      [-32.16, -9.73, -22.68, -12.84],
      [27.71, 42.18, 21.11, 34.87],
      [30.34, -121.99, 19.14, -123.47],
      [-26.67, 114.02, -23.42, 123.95],
      [-27.76, -27.36, -25.28, -15.97],
    ]) {
      expect(doors.some(([a, , b]) => Math.hypot(a - x, b - z) < 0.02)).toBe(true);
      expect(doors.some(([a, , b]) => Math.hypot(a - u, b - v) < 0.02)).toBe(false);
      const angle = Math.atan2(u - x, v - z);
      const p = new Vector3(x - 1.5 * Math.sin(angle), 0, z - 1.5 * Math.cos(angle));
      expect(solids.move(p, angle, 1.5, 0.32, 0, undefined, false)).toBeCloseTo(1.5);
      expect(solids.move(p, angle + Math.PI, 1.5, 0.32, 0, undefined, false)).toBeCloseTo(1.5);
      for (let d = 1; d < 5; d += 0.2) {
        const a = u + d * Math.sin(angle),
          b = v + d * Math.cos(angle);
        expect(solids.floor(a, b)).toBeCloseTo(ground(a, b));
      }
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it('buries both edges of each outer door sill without extending past the solid footprint', () => {
  const feet = new Map<number, number[][]>();
  let faces = 0;
  for (const site of [...settlements, { id: -1, span: 0 }]) {
    for (const b of site.id === -1 ? field.quarter : lots(field, site, ground)) {
      const index = buildingIndex(b, site.id, site.span);
      if (index > 8 || (index >= 3 && index < 6)) continue;
      if (!feet.has(index)) {
        const { geometry } = buildingModel(index);
        const p = geometry.attributes.position;
        const corners = new Map<string, number[]>();
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i),
            y = p.getY(i),
            z = p.getZ(i);
          if (Math.abs(z) > 3.3 && y < -0.5) corners.set([x, z].join(), [x, y, z]);
        }
        // Two sill corners and two planter base corners on each facade.
        expect(corners.size).toBe(8);
        expect([...corners.values()].filter(([x]) => Math.abs(x) < 1.1)).toHaveLength(4);
        feet.set(index, [...corners.values()]);
        geometry.dispose();
      }
      const { u, v, y, yaw, size } = b,
        c = Math.cos(yaw),
        s = Math.sin(yaw);
      for (const [east, h, north] of feet.get(index)!) {
        expect(Math.abs(north)).toBeLessThanOrEqual(3.5);
        const floor = ground(u + (c * east + s * north) * size, v + (c * north - s * east) * size);
        expect(y + h * size * (0.87 + 0.3 * noise(u, v))).toBeLessThan(floor);
      }
      faces += 2;
    }
  }
  expect(faces).toBeGreaterThan(3000);
});
