import { expect, test } from 'vitest';
import { Group, MeshStandardMaterial } from 'three';
import { region } from '../graphics/region.js';
import { height, outer } from '../graphics/islandGround.js';
import { sites, arteries } from '../graphics/islandSites.js';
import { islandTowns } from '../graphics/islandTowns.js';
import { navigation } from '../graphics/districtMenu.js';
import { reserve } from '../graphics/rounds.js';
import { port } from '../graphics/port.js';
import { wharf, sabrathaPort, pierHeight } from '../graphics/sabrathaPort.js';
import { accounts } from '../graphics/sabrathaState.js';

test('Sabratha has a continuous road, walkable freight deck and deep berths', () => {
  const town = sites.find((s) => s.id === 'sabratha')!;
  const towns = islandTowns(sites, height, arteries);
  const layout = Object.assign(region(), {
    height: (x, z) => pierHeight(x, z) ?? height(x, z),
    outer,
    islandRoads: [...arteries, ...towns.roads],
    islandPlots: towns.plots,
    markets: towns.markets,
  });
  layout.obstacles.push(...towns.plots);
  layout.index();
  reserve(layout);
  const scene = new Group();
  const mats = { wood: new MeshStandardMaterial(), stone: new MeshStandardMaterial() };
  const cargo = { barrel() {}, crate() {}, bucket() {} };
  port(
    scene,
    mats,
    cargo,
    () => 0,
    (tools) => sabrathaPort(tools, layout),
  );
  layout.index();
  const nav = navigation(layout);
  for (const [a, b] of [
    [town, wharf],
    [wharf, town],
  ]) {
    nav.mark(b);
    const path = nav.path(a);
    expect(Math.hypot(path.at(-1).x - b.x, path.at(-1).z - b.z)).toBeLessThan(1.5);
    expect(path.length).toBeGreaterThan(2);
  }
  for (let z = -553; z >= -617.8; z -= 0.25) {
    for (const x of [2214.95, 2216, 2217.05]) {
      expect(layout.open(x, z), x + ',' + z).toBe(true);
      expect(Math.abs(layout.height(x, z) - layout.height(x, z + 0.25))).toBeLessThan(0.17);
    }
  }
  for (const boat of scene.children.filter((c) =>
    ['Tender', 'Coastal merchant', 'Lugger'].includes(c.name),
  )) {
    const { x, z } = boat.position;
    expect(height(x, z)).toBeLessThan(-2.5);
    expect(layout.open(x, z)).toBe(false);
  }
  expect(scene.getObjectByName('Sabratha freight pier')).toBeTruthy();
});
test('Darian can keep the grain route open or risk a strike, then pay the crews', () => {
  const next = (state) => accounts[state].choices.map(([, s]) => s);
  expect(next('prosperous')).toEqual(['crisis', 'recovery']);
  expect(next('crisis')).toEqual(['recovery']);
  expect(next('recovery')).toEqual(['prosperous']);
});
