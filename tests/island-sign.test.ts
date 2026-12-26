import { Triangle } from 'three/webgpu';
import { expect, it } from 'vitest';
import { Carving } from '../src/frontier/world/paint';
import { workshopSign } from '../src/frontier/world/shop-sign';
import { trades } from '../src/sim/trades';
import { workshopAid } from '../src/frontier/world/aid';

it('every trade has its own mark supported by the upper lintel, clear of plants, aid racks and lane', () => {
  const signs = new Set<string>();
  // The rack and roof now share a draw batch. Their combined box encloses
  // the sign, so test the actual rack and roof surfaces against its full box.
  const racks = workshopAid().batches.flatMap(({ geometry }) => {
    const pos = geometry.getAttribute('position');
    const triangles: Triangle[] = [];
    const indices = geometry.index!;
    for (let i = 0; i < indices.count; i += 3) {
      const t = new Triangle();
      t.a.fromBufferAttribute(pos, indices.getX(i));
      t.b.fromBufferAttribute(pos, indices.getX(i + 1));
      t.c.fromBufferAttribute(pos, indices.getX(i + 2));
      triangles.push(t);
    }
    return triangles;
  });
  for (const kind of trades) {
    const c = new Carving();
    workshopSign(c, kind);
    const { geometry } = c.mesh();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.min.y).toBeGreaterThan(4.78);
    expect(box.min.z).toBeGreaterThan(3.15);
    expect(box.max.z).toBeLessThan(3.58);
    expect(box.max.x).toBeLessThan(1);
    expect(box.min.x).toBeGreaterThan(-1);
    expect(racks.some((t) => box.intersectsTriangle(t))).toBe(false);
    const positions = geometry.getAttribute('position');
    for (let i = 0; i < 3; i++) {
      const ys = Array.from({ length: 24 }, (_, j) => positions.getY(i * 24 + j));
      const zs = Array.from({ length: 24 }, (_, j) => positions.getZ(i * 24 + j));
      if (i < 2) {
        expect(Math.max(...ys)).toBeGreaterThan(6.16);
        expect(Math.min(...ys)).toBeLessThan(6.09);
        expect(Math.min(...zs)).toBeLessThan(3.35);
        expect(Math.max(...zs)).toBeGreaterThan(3.29);
      } else expect(Math.max(...ys)).toBeCloseTo(6.09);
    }
    expect(geometry.index!.count / 3).toBeLessThan(90);
    signs.add(JSON.stringify(positions.array));
  }
  expect(signs.size).toBe(8);
});

it('keeps bounds finite for level rails along local Z and skips coincident ends', () => {
  const c = new Carving();
  c.beam(0xffffff, [0, 2, 4], [0, 2, 4], 1);
  expect(c.indexCount).toBe(0);
  c.beam(0xffffff, [0, 2, 4], [0, 2, -2], 1, 0.5);
  const { geometry } = c.mesh();
  geometry.computeBoundingBox();
  expect(geometry.boundingBox!.min.toArray()).toEqual([-0.5, 1.75, -2]);
  expect(geometry.boundingBox!.max.toArray()).toEqual([0.5, 2.25, 4]);
});
