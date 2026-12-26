import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { MeshLambertNodeMaterial, Vector3 } from 'three/webgpu';
import { it, expect } from 'vitest';
import { Solids } from '../src/frontier/ride/solids';
import { Island } from '../src/frontier/world/island';
import { millCart } from '../src/frontier/world/millCart';
import { valleyGrid, windmills } from '../src/frontier/world/valley';

it('rests on both wheel rims and parking feet while leaving the straight mill path clear', () => {
  const data = gunzipSync(readFileSync('src/frontier/world/island.bin'));
  const island = new Island(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
  const { floor: heightAt } = valleyGrid(island);
  const solids = new Solids({ island, heightAt });
  const cart = millCart({ island, heightAt, solids }, new MeshLambertNodeMaterial());
  const p = cart.geometry.getAttribute('position');
  const contacts = new Set<string>();
  let lowest = Infinity;
  const at = new Vector3();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    cart.localToWorld(at.fromBufferAttribute(p, i));
    const h = at.y - heightAt(at.x, at.z);
    lowest = Math.min(lowest, h);
    if (h < 0.009) contacts.add((x < 0 ? 'left' : 'right') + (z > 0.75 ? ' prop' : ' wheel'));
  }
  expect(lowest).toBeGreaterThan(-0.009);
  expect([...contacts].sort()).toEqual(['left prop', 'left wheel', 'right prop', 'right wheel']);
  for (const x of [-0.42, 0.42]) {
    const grip = cart.localToWorld(new Vector3(x, 0.26, 1.16));
    expect(solids.free(grip.x, grip.z, 0.08, 0)).toBe(false);
  }
  const towardMill = Math.PI * 0.36;
  const visitor = (solids.player = new Vector3(
    windmills[0].x - Math.sin(towardMill) * 10,
    0,
    windmills[0].z - Math.cos(towardMill) * 10,
  ));
  expect(solids.move(visitor, towardMill, 3.4, 0.65, 0)).toBeCloseTo(3.4, 5);
  expect(solids.move(visitor, towardMill, 1.56, 0.32, 0)).toBeCloseTo(1.56, 5);
});
