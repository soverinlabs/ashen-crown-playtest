import { expect, test } from 'vitest';
import { Mesh, MeshStandardMaterial, Scene } from 'three';
import { stalls } from '../graphics/rounds.js';
import { westernMarkets } from '../graphics/westLife.js';
import { islandMarkets, islandCounters } from '../graphics/islandLife.js';
import { market } from '../graphics/market.js';
import { shelters } from '../graphics/marketRoofs.js';

test('markets differ in layout and built silhouette even without colour or stock labels', () => {
  const layouts = new Set<string>();
  const profiles = new Set<string>();
  const wood = new MeshStandardMaterial();
  const east = islandMarkets.filter((m) => m.shifts);
  const extra = islandCounters(
    east.map((site) => ({ site, x: site.x, z: site.z })),
    stalls,
  );
  const markets = [...westernMarkets, ...east];
  for (const site of markets) {
    const shops = [...stalls, ...extra.stalls].filter((s) => s.village === site.village);
    const positions = shops.map((s) => [Math.round(s.x - site.x), Math.round(s.z - site.z)]);
    layouts.add(JSON.stringify(positions));
    const heights = [];
    for (const shop of shops) {
      // Use the real mesh builder with the five original stock definitions.
      const scene = new Scene();
      const tick = market(scene, { wood }, { barrel() {} }, [...stalls.slice(0, 5), shop]);
      tick(1, { x: shop.x, y: 1, z: shop.z });
      const bins = [0, 0, 0, 0, 0];
      for (const mesh of scene.children as Mesh[]) {
        const g = mesh.geometry;
        g.computeBoundingBox();
        const box = g.boundingBox!;
        if (box.max.x < shop.x - 3 || box.min.x > shop.x + 3) continue;
        const p = g.getAttribute('position');
        // Probe five cross-sections. A long plank can span a whole bin
        // without placing any vertices inside it.
        const indices = g.getIndex()!;
        for (let j = 0; j < indices.count; j += 3) {
          for (let k = 0; k < 3; k++) {
            const a = indices.getX(j + k),
              b = indices.getX(j + ((k + 1) % 3));
            const z0 = p.getZ(a),
              z1 = p.getZ(b);
            if (z0 === z1) continue;
            for (let bin = 0; bin < 5; bin++) {
              const u = (shop.z + (shop.width * (bin - 2)) / 5 - z0) / (z1 - z0);
              if (u >= 0 && u <= 1)
                bins[bin] = Math.max(
                  bins[bin],
                  Math.round(4 * (p.getY(a) * (1 - u) + p.getY(b) * u)),
                );
            }
          }
        }
      }
      expect(Math.min(...bins)).toBeGreaterThan(0);
      expect(Math.max(...bins)).toBeLessThanOrEqual(16);
      heights.push(bins.join(','));
    }
    profiles.add(heights.sort().join('/'));
  }
  expect(layouts.size).toBe(markets.length);
  expect(profiles.size).toBe(markets.length);
});

test('regional stalls use their own shelter independently of stock', () => {
  const profiles = islandMarkets.map(({ id }) => {
    const profile = shelters[id];
    expect(profile, id).toBeDefined();
    return profile.slice(0, 2).join('/');
  });
  expect(new Set(profiles).size).toBe(19);
});
