import { expect, test } from 'vitest';
import { doorOffset } from '../graphics/blocks.js';
import { cottages } from '../graphics/corridor.js';
import { sites, arteries } from '../graphics/islandSites.js';
import { hamlets, islandTowns } from '../graphics/islandTowns.js';
import { height } from '../graphics/islandGround.js';
import { inside } from '../graphics/region.js';

const { plots, roads, markets } = islandTowns(sites, height, arteries);

test('all surveyed markets have distinct street plans and supported trade frontages', () => {
  expect(markets.map((m) => m.site)).toEqual(sites);
  const plans = new Set();
  for (const { id, x, z, major, name } of sites) {
    const local = plots.filter((p) => p.village === id);
    const lanes = roads.filter((r) => r.village === id);
    plans.add(
      JSON.stringify(
        lanes.map((r) => r.points.map(([u, v]) => [Math.round(u - x), Math.round(v - z)])),
      ),
    );
    expect(local.length, name).toBeGreaterThan(major ? 150 : 40);
    expect(new Set(local.map((p) => p.cottage || p.kind)).size, name).toBeGreaterThanOrEqual(5);
    if (major || /church|abbey/i.test(name))
      expect(
        local.filter((p) => p.kind === 'church' || p.kind === 'hall'),
        name,
      ).toHaveLength(1);
    expect(
      lanes.some((r) => r.width === 16),
      name,
    ).toBe(true);
    for (const p of local) {
      if (Math.hypot(p.x - x, p.z - z) + Math.hypot(p.w, p.d) / 2 > (major ? 155 : 84))
        throw Error('Outside foundation pad at ' + name);
      if (
        p.cottage
          ? !cottages[p.cottage]
          : !['home', 'warehouse', 'inn', 'store', 'hall', 'church'].includes(p.kind)
      )
        throw Error('Unknown building at ' + name);
    }
  }
  expect(plans.size).toBe(sites.length);
});

test('market pads, all lane centres and door approaches remain clear', () => {
  for (const { id, x, z, name } of sites) {
    const local = plots.filter((p) => p.village === id);
    const check = (u: number, v: number, skip?: (typeof local)[number]) => {
      if (local.some((p) => p !== skip && inside(p, u, v, 0.3)))
        throw Error('Blocked at ' + [name, u, v]);
    };
    for (let u = -8; u <= 8; u++) for (let v = -12; v <= 12; v++) check(x + u, z + v);
    for (const { points } of roads.filter((r) => r.village === id)) {
      for (let i = 1; i < points.length; i++) {
        const [a, b] = points[i - 1],
          [c, d] = points[i],
          steps = Math.ceil(Math.hypot(c - a, d - b) * 4);
        for (let j = 0; j <= steps; j++)
          check(a + ((c - a) * j) / steps, b + ((d - b) * j) / steps);
      }
    }
    for (const p of local) {
      const c = Math.cos(p.yaw),
        s = Math.sin(p.yaw);
      const a = doorOffset(p),
        b = p.d / 2 + 1.2;
      check(p.x + c * a + s * b, p.z - s * a + c * b, p);
      for (const u of [-p.w / 2, p.w / 2])
        for (const v of [-p.d / 2, p.d / 2]) check(p.x + c * u + s * v, p.z - s * u + c * v, p);
    }
  }
});

test('roadside holdings stay small and reject unlevel ground', () => {
  const rural = plots.filter((p) => p.village === 'hamlet');
  expect(rural.length).toBeGreaterThan(hamlets.length * 2);
  for (const [x, z] of hamlets) {
    const count = rural.filter((p) => Math.hypot(p.x - x, p.z - z) < 36).length;
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(6);
  }
  for (const p of plots) {
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    for (const u of [-p.w / 2, p.w / 2])
      for (const v of [-p.d / 2, p.d / 2]) {
        if (Math.abs(height(p.x + c * u + s * v, p.z - s * u + c * v)) > 0.001)
          throw Error('Unlevel foundation at ' + [p.x, p.z]);
      }
  }
  expect(islandTowns(sites, () => 3, arteries).plots).toHaveLength(0);
});

test('the outer lanes support occupied plots on multiple sides of each market', () => {
  for (const { id, x, z, major, name } of sites) {
    const outer = plots.filter(
      (p) => p.village === id && Math.hypot(p.x - x, p.z - z) > (major ? 100 : 55),
    );
    expect(outer.length, name).toBeGreaterThanOrEqual(major ? 85 : 15);
    const quarters = new Set(outer.map((p) => Number(p.x > x) + 2 * Number(p.z > z)));
    expect(quarters.size, name).toBeGreaterThanOrEqual(3);
  }
});

test('market approaches with shared outer junctions bend or fork before the square and differ between towns', () => {
  const approaches = new Set<string>();
  for (const { id, x, z, major, name } of sites) {
    if (major || id === 'riverside-church' || id === 'cloth-market') continue;
    const nearby = roads
      .filter((r) => r.village === id && r.width < 16)
      .map((r) => r.points.map(([u, v]) => [Math.round(u - x), Math.round(v - z)]))
      .filter((line) => line.some(([u, v]) => Math.hypot(u, v) <= 22));
    const bends = nearby.flat().filter(([u, v]) => u && v && Math.hypot(u, v) <= 32);
    expect(bends.length, name).toBeGreaterThan(0);
    const plan = JSON.stringify(nearby);
    expect(approaches.has(plan), name).toBe(false);
    approaches.add(plan);
  }
});

test('each trade court retains its centre and fits the reserved road footprint', () => {
  const yards = roads.filter((road) => road.yard);
  expect(yards).toHaveLength(sites.length);
  for (const { village, points, width, yard } of yards) {
    const { x, z } = sites.find((s) => s.id === village)!;
    expect(points).toEqual([[x, z - 5], [x, z + 5]]);
    expect(width).toBe(16);
    for (const depth of yard.slice(1)) {
      expect(depth).toBeGreaterThanOrEqual(7);
      expect(Math.hypot(5, depth - 5)).toBeLessThanOrEqual(width / 2);
    }
  }
});
