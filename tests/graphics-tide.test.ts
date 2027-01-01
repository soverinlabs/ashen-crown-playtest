import { expect, test } from 'vitest';
import { Group, Mesh, PlaneGeometry, Scene } from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { end, move } from '../graphics/corridor.js';
import { tide } from '../graphics/tide.js';

test('both ports stay sheltered and the western coast receives a surf band', () => {
  const sea = new Water(new PlaneGeometry(256, 256, 4, 4));
  sea.position.y = -1.2;
  sea.onBeforeRender = () => {};
  tide(sea, true);
  const scene = new Scene();
  const piers = new Group();
  piers.name = 'Regional piers';
  scene.add(piers);
  // One boat beyond Aulon’s last pier and another in South Docks.
  // The vertical test planes intersect mean water level along their centres.
  const docks = move(-20, 105);
  for (const [x, z] of [docks, [46, 41]]) {
    const boat = new Group();
    boat.name = 'Coastal merchant';
    boat.position.set(x, sea.position.y, z);
    boat.add(new Mesh(new PlaneGeometry(8, 6)));
    scene.add(boat);
  }
  const coast = new Mesh(new PlaneGeometry(12, 9));
  coast.name = 'Western highlands';
  coast.position.set(-2100, 0, 400);
  scene.add(coast);
  const island = coast.clone();
  island.name = 'Ardea survey';
  island.position.set(-4000, 0, -2000);
  scene.add(island);
  scene.updateMatrixWorld(true);
  sea.onBeforeRender(null, scene, {});

  const { uniforms, fragmentShader } = sea.material;
  expect(fragmentShader).toContain(`q.y>=${end}`);
  const shelf = uniforms.shelfMap.value.image;
  const sample = (x: number, z: number, channel: number) =>
    shelf.data[
      2 * (Math.floor((z + 3968) / 4) * shelf.width + Math.floor((x + 5248) / 4)) + channel
    ];
  expect(sample(-4000, -2000, 0)).toBe(0);
  expect(sample(-2100, 400, 0)).toBe(0);
  expect((sample(120, 400, 0) * 4) / 3).toBeGreaterThan(170);
  expect(sample(840, 400, 0)).toBe(255);
  expect(sample(120, 400, 1)).toBe(255);
  for (const [x, z] of [docks, [46, 41]]) {
    expect(sample(x, z, 1)).toBe(0);
    // All 15.3 m of the merchant must fit inside the 13 m calm radius.
    for (const offset of [-7.65, 7.65]) expect((sample(x, z + offset, 1) * 4) / 3).toBeLessThan(13);
  }
  const atlas = uniforms.shoreMap.value.image;
  const hull = (x: number, z: number) =>
    atlas.data[2 * ((z + 128) * 8 * atlas.width + (x + 128) * 8) + 1];
  expect(hull(-20, 105)).toBe(0);
  expect(hull(46, 41)).toBe(0);
});
