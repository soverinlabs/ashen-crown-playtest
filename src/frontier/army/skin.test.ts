import { it, expect } from 'vitest';
import { soldier } from './sculpt';

it('keeps exposed faces separate from cloth dye and metal at every distance', () => {
  for (const detail of [0, 1, 2, 3])
    for (const alternate of [true, false]) {
      const shape = soldier('levy', detail, alternate);
      const { rig, pigment } = shape.attributes;
      let skin = 0;
      for (let i = 0; i < rig.count; i++) {
        if (rig.getW(i) >= 0) continue;
        skin++;
        expect(pigment.getW(i)).toBe(0);
        expect(pigment.getX(i)).toBeGreaterThan(pigment.getY(i));
        expect(pigment.getY(i)).toBeGreaterThan(pigment.getZ(i));
      }
      expect(skin).toBeGreaterThan(0);
      shape.dispose();
    }
});
