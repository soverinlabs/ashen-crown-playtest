import { expect, it } from 'vitest';
import { Sculpt, helm, mantle } from '../src/frontier/army/sculpt';

function head(close: boolean, masked: boolean) {
  const mesh = new Sculpt();
  mesh.joint = 1;
  helm(mesh, false, close, false, false, masked);
  expect(mesh.openJoints).toBe(false);
  return mesh.finish();
}

it('retains recessed eyes, a projected nose and a curved jaw on the articulated head', () => {
  const { attributes: a } = head(true, false);
  const p = a.position;
  const surface = (x: number, y: number) => {
    for (let i = 0; i < p.count; i++) {
      if (
        a.rig.getW(i) !== -1 ||
        Math.round(p.getX(i) * 1000) !== x ||
        Math.round(p.getY(i) * 1000) !== y
      )
        continue;
      expect(a.joint.getX(i)).toBe(1);
      expect(a.normal.getZ(i)).toBeGreaterThan(0);
      return p.getZ(i);
    }
    throw new Error(`Missing skin vertex at ${x}, ${y} mm`);
  };
  for (const side of [-1, 1]) {
    const x = 33 * side;
    const socket = surface(x, 1655);
    expect(socket).toBeLessThan(surface(x, 1666));
    expect(socket).toBeLessThan(surface(x, 1644));
    expect(surface(0, 1635)).toBeGreaterThan(surface(x, 1635) + 0.02);
    expect(surface(0, 1583)).toBeGreaterThan(surface(46 * side, 1583));
  }
});

it('stays within existing head budgets and leaves the mantle independent', () => {
  for (const masked of [false, true]) {
    expect(head(true, masked).index!.count / 3).toBeLessThanOrEqual(masked ? 756 : 652);
    expect(head(false, masked).index!.count / 3).toBeLessThanOrEqual(masked ? 236 : 164);
    const mesh = new Sculpt();
    helm(mesh, false, true, false, false, masked);
    mantle(mesh, true, false, false);
    const g = mesh.finish();
    expect(g.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
    expect(Math.max(...g.index!.array)).toBeLessThan(g.getAttribute('position').count);
  }
});
