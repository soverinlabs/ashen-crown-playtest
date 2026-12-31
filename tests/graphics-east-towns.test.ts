import { expect, test } from 'vitest';
import { entrance } from '../graphics/districtMenu.js';
import { height, outer } from '../graphics/islandGround.js';
import { sites, arteries, eastRoad } from '../graphics/islandSites.js';
import { islandTowns } from '../graphics/islandTowns.js';
import { region } from '../graphics/region.js';
import { reserve } from '../graphics/rounds.js';

const towns = islandTowns(sites, height, arteries);
const layout = Object.assign(region(), {
  height,
  outer,
  islandRoads: [...arteries, ...towns.roads],
  islandPlots: towns.plots,
  markets: towns.markets,
});
layout.obstacles.push(...towns.plots);
reserve(layout);
layout.index();

test.each(eastRoad)(
  '$id keeps the trade frontage and a clear lane past the staffed counters',
  ({ id, x, z }) => {
    const plots = towns.plots.filter((p) => p.village === id);
    const landmark = id === 'cloth-market' ? 'hall' : 'church';
    const doors = plots.filter((p) => p.kind === landmark).map(entrance);
    expect(doors).toHaveLength(1);
    expect(layout.open(doors[0].x, doors[0].z)).toBe(true);
    const trade = plots.filter((p) => {
      if (id === 'riverside-church') return p.kind === 'inn' && p.z < z;
      if (id === 'cloth-market') return p.kind === 'warehouse' && p.x > x + 22;
      return p.cottage === 'press' && p.x < x && p.z > z;
    });
    expect(trade.length).toBeGreaterThan(2);

    for (const lane of towns.roads.filter((r) => r.village === id)) {
      for (let i = 1; i < lane.points.length; i++) {
        const [a, b] = lane.points[i - 1];
        const [u, v] = lane.points[i];
        const steps = Math.ceil(Math.hypot(u - a, v - b) * 4);
        for (let j = 0; j <= steps; j++) {
          const px = a + ((u - a) * j) / steps;
          const pz = b + ((v - b) * j) / steps;
          if (!layout.open(px, pz)) throw Error('Blocked lane at ' + [px, pz]);
        }
      }
    }
  },
);

test.each(eastRoad)('$id keeps a busy centre at its own settlement scale', ({ id, x, z }) => {
  const plots = towns.plots.filter((p) => p.village === id);
  const distance = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z);
  expect(plots.filter((p) => distance(p) < 50).length).toBeGreaterThanOrEqual(40);
  if (id === 'epidaurus') {
    expect(plots.filter((p) => distance(p) > 80).length).toBeGreaterThan(100);
  } else {
    expect(plots.length).toBeGreaterThanOrEqual(70);
    expect(plots.every((p) => distance(p) < 80)).toBe(true);
  }
});
