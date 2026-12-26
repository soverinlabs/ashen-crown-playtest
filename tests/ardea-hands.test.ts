import { expect, test } from 'vitest';
import { Vector3 } from 'three/webgpu';
import { Sculpt } from '../src/frontier/army/sculpt';
import { castPalm } from '../src/frontier/world/castPalm';

test.each([
  [0, true, false],
  [1, true, false],
  [0, false, false],
  [1, false, true],
] as const)('street hand %i, close %s, staff %s fits the cuff and grip', (side, close, staff) => {
  const sculpt = new Sculpt();
  castPalm(sculpt, side, 0xd5966d, close, staff);
  const mesh = sculpt.finish();
  const index = mesh.index!;
  const p = mesh.attributes.position;
  const point = (i: number) => new Vector3().fromBufferAttribute(p, index.getX(i));
  let smallest = Infinity;
  for (let j = 0; j < index.count; j += 3) {
    const a = point(j);
    smallest = Math.min(
      smallest,
      point(j + 1)
        .sub(a)
        .cross(point(j + 2).sub(a))
        .lengthSq(),
    );
  }
  expect(smallest).toBeGreaterThan(1e-15);
  const wrist = new Vector3(0, -0.523, close ? 0.075 : 0.044);
  let seam = 0,
    contact = Infinity;
  for (let i = 0; i < p.count; i++) {
    const v = new Vector3().fromBufferAttribute(p, i);
    if (v.distanceTo(wrist) < 0.037) seam++;
    if (v.y < -0.555) contact = Math.min(contact, Math.hypot(v.x, v.z - 0.083));
  }
  expect(seam).toBeGreaterThanOrEqual(10);
  if (staff) expect(contact).toBeCloseTo(0.018, 3);
});
