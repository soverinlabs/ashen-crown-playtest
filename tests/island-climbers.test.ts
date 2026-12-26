import { expect, it } from 'vitest';
import { climbers } from '../src/frontier/world/climbers';

it('keeps both plants clear of the entrance and inside the eaves', () => {
  for (const side of [-1, 1] as const) {
    const { geometry } = climbers(side === -1 ? 91 : 302, 0xee7193, side);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const normals = geometry.attributes.normal.array.slice();
    geometry.computeVertexNormals();
    expect(geometry.attributes.normal.array).toEqual(normals);
    expect(Math.max(Math.abs(min.x), Math.abs(max.x))).toBeLessThan(4);
    expect(side === 1 ? min.x : -max.x).toBeGreaterThan(0.54);
    expect(max.z).toBeLessThan(3.58);
    expect(max.y).toBeLessThan(1);
    expect((geometry.index ?? geometry.attributes.position).count / 3).toBeLessThan(500);
  }
});
