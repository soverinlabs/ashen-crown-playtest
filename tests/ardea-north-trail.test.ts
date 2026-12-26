import { expect, it } from 'vitest';
import { Solids } from '../src/frontier/ride/solids';
import { northTrail } from '../src/frontier/world/northTrail';
import { Carving } from '../src/frontier/world/paint';

const heightAt = (x: number, z: number) => 10 + 0.12 * x + 0.07 * z;
it('keeps both fork boards solid and the mounted line clear through the northern cut', () => {
  const solids = new Solids({ heightAt }),
    rails = new Carving();
  northTrail(rails, { heightAt, solids });
  expect(rails.indexCount / 3).toBeLessThan(4000);
  const plots = rails.mesh();
  expect(plots.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
  solids.walls(plots, 'fence');
  for (const [x, z] of [
    [-181, -80],
    [-114, -32.7],
    [-88, -59.7],
    [-73, -86.5],
    [-48, -110],
  ]) {
    expect(solids.nearest(x, z, 0.1, 1)?.kind).toBe('fence');
  }
  for (const [x, z] of [
    [-113.4, -33.2],
    [-72.2, -87.05],
  ]) {
    expect(solids.nearest(x, z, 0.1, 2)?.kind).toBe('fence');
  }
  const path = [
    [-115, -26],
    [-81, -60],
    [-81, -66],
    [-74, -73],
    [-74, -76],
    [-70, -81],
    [-65, -86],
    [-64, -89],
    [-52, -101],
    [-52, -105],
    [-50, -107],
    [-48, -108],
  ];
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1],
      [u, v] = path[i];
    const steps = Math.ceil(Math.hypot(u - x, v - z) * 4);
    for (let k = 0; k <= steps; k++)
      expect(solids.free(x + ((u - x) * k) / steps, z + ((v - z) * k) / steps, 1.63, 0)).toBe(true);
  }
});
it('skips the marker where an existing tree occupies its verge', () => {
  const solids = new Solids({ heightAt });
  solids.add('pine', -73, -86.5, 0.36, 12);
  northTrail(new Carving(), { heightAt, solids });
  expect(solids.nearest(-73, -86.5, 1, 0, undefined, undefined, true)).toBeUndefined();
});
