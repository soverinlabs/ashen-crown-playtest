import { expect, test } from 'vitest';
import { Group } from 'three';
import { clotheslines } from '../graphics/lines.js';
import { region } from '../graphics/region.js';
import { height, outer } from '../graphics/islandGround.js';
import { sites, arteries, eastRoad } from '../graphics/islandSites.js';
import { islandTowns } from '../graphics/islandTowns.js';
import { reserve } from '../graphics/rounds.js';
import { navigation } from '../graphics/districtMenu.js';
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

test('the east road is continuous and signed in either direction', () => {
  expect(arteries.find((r) => r.id === 7).points.at(-1)).toEqual(
    arteries.find((r) => r.id === 8).points[0],
  );
  const nav = navigation(layout);
  const stops = [{ x: 42, z: -44 }, ...eastRoad];
  for (const order of [stops, [...stops].reverse()]) {
    for (let i = 1; i < order.length; i++) {
      const goal = order[i];
      nav.mark(goal);
      const end = nav.path(order[i - 1]).at(-1);
      expect(Math.hypot(end.x - goal.x, end.z - goal.z)).toBeLessThan(1.5);
    }
  }
});

test('drying cloth clears people in the weaving lanes', () => {
  const scene = new Group();
  clotheslines(
    scene,
    towns.plots.filter((p) => p.village === 'cloth-market'),
  );
  expect(scene.children).toHaveLength(2);
  for (const mesh of scene.children) {
    mesh.geometry.computeBoundingBox();
    expect(mesh.geometry.boundingBox.min.y).toBeGreaterThan(2.35);
  }
});
