import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import { sideStreet } from '../src/frontier/world/ardea';
import { perimeterTimber } from '../src/frontier/world/growth';
import { Island, lots, settlements, valleyX, valleyZ, yards } from '../src/frontier/world/island';
import { valleyGrid } from '../src/frontier/world/valley';

// The renderer builds the king relief canvas when land loads. Tree placement
// itself only needs the terrain grid and the survey.
vi.mock('../src/frontier/world/land', () => ({}));

function survey(name: string) {
  const bytes = gunzipSync(readFileSync('src/frontier/world/' + name + '.bin'));
  return new Island(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2));
}

const field = survey('island');
const { floor } = valleyGrid(field);
const dry = (x: number, z: number) => floor(x, z) >= 0.46;

it('relocates live valley conflicts identically on first load and continue, preserving inner groves', () => {
  const first = perimeterTimber(survey('home'), dry);
  const restored = perimeterTimber(field, dry);
  // Prior intersections at dwellings, village lanes and a vineyard.
  for (const [x, z] of [
    [367.1, -221.38],
    [381.91, -89.12],
    [400.6, -93.51],
    [-363.8, 307.34],
    [273.99, 287.05],
    [-274.51, 75.39],
  ]) {
    const tree = first(x, z);
    expect(tree).toBeDefined();
    expect(tree).toEqual(restored(x, z));
    expect(field.street(tree!.x, tree!.z)).toBeGreaterThanOrEqual(5);
    expect(sideStreet(tree!.x, tree!.z)).toBeGreaterThanOrEqual(3.1);
    expect(Math.abs(tree!.x) > 254 || Math.abs(tree!.z) > 164).toBe(true);
    expect(restored(tree!.x, tree!.z)).toBeUndefined();
  }
  for (const [x, z] of [
    [-104.6, -64.78],
    [-174, -53],
    [194, 33],
    [-190, 0],
    [-289.4, 72.65], // Ardea's original planted verges protect the saved cottage layout.
    [-274.09, -81.6],
  ])
    expect(restored(x, z)).toBeUndefined();
});

it('protects actual perimeter homes and plots on both sides of the valley', () => {
  const sites = new Set<number>();
  for (const site of settlements) {
    if (
      Math.abs(site.x) > valleyX + site.span * 15 + 36 ||
      Math.abs(site.z) > valleyZ + site.span * 15 + 36
    )
      continue;
    const homes = lots(field, site, floor);
    const plots = yards(field, site.id, homes, floor);
    const move = perimeterTimber(field, dry);
    const check = (x: number, z: number) => {
      if (Math.abs(x) > 424 || Math.abs(z) > 340) return;
      sites.add(site.id);
      expect(move(x, z), site.id + ' @ ' + x + ', ' + z).toBeDefined();
    };
    for (const { u, v } of homes) check(u, v);
    for (const { x, z } of plots) check(x, z);
  }
  expect([...sites]).toEqual([8, 9, 36, 38, 162]);
});
