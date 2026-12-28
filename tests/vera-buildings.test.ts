import { Matrix4, Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import { buildingIndex, buildingModel } from '../src/frontier/world/buildings';
import { Carving, noise } from '../src/frontier/world/paint';
import { veraBuildings, veraFlue, veraKey, veraWindow } from '../src/frontier/world/vera-buildings';

// One surveyed family per cut, including both ends of the quarter and the
// standalone tower. Keep full coordinates because the hip choice uses noise.
const survey = [
  [-256, -16, 14.100000381469728, 0, 0, 0.72, 21], // Q000
  [
    -269.7582900057507, -33.7950399930162, 14.100000381469727, -1.4026093940989925, 0,
    1.01489273408195, 0,
  ], // Q001
  [
    -295.7882499988191, -75.36003239791502, 13.980898744882229, 1.6009383547727505, 1,
    1.0296048627025447, 22,
  ], // Q003
  [
    -294.2485836800188, -128.3090710499959, 14.03750319861832, 1.4930082477771234, 2,
    0.9517873913049697, 2,
  ], // Q008
  [-299.4255281277001, -148.05137230002492, 12.799940993354001, 1.5707963267948966, 0, 0.76, 6], // Q009
  [-267.55964597687125, -97.28710105548274, 13.21954547532595, -1.5707963267948966, 1, 0.76, 1], // Q014
  [
    -273.9416774949059, -117.40301226849499, 13.555303436202266, -1.4968035547204803, 2,
    0.9470225788233801, 23,
  ], // Q016
  [-287.00093908444336, 88.8189665145486, 13.720020479207264, 2.976443976175166, 1, 0.76, 7], // Q042
  [
    -264.91805713493625, 121.01445960885854, 12.194806767109469, -2.9334324257741238, 2,
    0.8779862046940252, 8,
  ], // Q053
  [-166.77418949881965, -62.35936682108756, 9.669359836624649, 0.6000502134017536, 8, 0.76, 34], // Q063
  [-152.65627415313105, -61.16244350762651, 9.858335261319093, 1.0074800653029286, 7, 0.76, 9], // Q064
  [-129.5699426416919, -81.2845509552647, 9.275521601587867, -0.7354397676755055, 7, 0.76, 35], // Q067
  [-140.18602542051158, -90.08760170919452, 9.011274708859695, -0.7354397676755055, 8, 0.76, 10], // Q068
  [-179.35784270020966, -102.99764315452313, 11.585080754525713, 0.24497866312686414, 3, 0.76, 3], // Q072
];
const homes = survey.map(([u, v, y, yaw, style, size]) => ({ u, v, y, yaw, style, size }));
const material = buildingModel(3).material;

it('shares the mapped house families without dressing the tower or changing the survey', () => {
  const before = structuredClone(homes);
  const batches = veraBuildings(homes, material);
  const reversed = veraBuildings([...homes].reverse(), material);
  expect(homes).toEqual(before);
  expect(batches.size).toBe(7);
  expect([...batches.values()].reduce((n, b) => n + b.count, 0)).toBe(homes.length - 1);
  for (const [key, mesh] of batches) {
    expect(mesh.material).toBe(material);
    expect(mesh.geometry.index!.count / 3).toBeLessThanOrEqual(400);
    for (const attr of ['position', 'normal', 'color']) {
      const buffer = mesh.geometry.getAttribute(attr).array;
      expect(buffer.every(Number.isFinite)).toBe(true);
      expect(buffer).toEqual(reversed.get(key)!.geometry.getAttribute(attr).array);
    }
  }
  expect(veraBuildings([], material).size).toBe(0);
});

it('keeps the fittings inside the surveyed roofs and only braces existing canvas', () => {
  const batches = veraBuildings(homes, material);
  for (const [i, b] of homes.entries()) {
    const index = buildingIndex(b, -1, 0);
    expect(index).toBe(survey[i][6]);
    const mesh = batches.get(veraKey(b, index));
    if (index === 3) {
      expect(mesh).toBeUndefined();
      continue;
    }
    const shell = buildingModel(index).geometry;
    shell.computeBoundingBox();
    const pos = mesh!.geometry.getAttribute('position');
    const rise = b.style >= 7 ? 0.82 + 0.46 * noise(b.u, b.v) : 0.87 + 0.3 * noise(b.u, b.v);
    const pose = new Matrix4()
      .makeRotationY(b.yaw)
      .scale(new Vector3(b.size, b.size * rise, b.size))
      .setPosition(b.u, b.y, b.v);
    const bounds = shell.boundingBox!.clone().applyMatrix4(pose).expandByScalar(0.001);
    const point = new Vector3();
    const braces = new Set<number>();
    let outside = 0;
    for (let j = 0; j < pos.count; j++) {
      point.fromBufferAttribute(pos, j);
      if (Math.abs(point.z) > 3.95) braces.add(Math.sign(point.z));
      if (!bounds.containsPoint(point.applyMatrix4(pose))) outside++;
    }
    expect(outside, 'outside shell of model ' + index).toBe(0);
    expect(braces.size).toBe(b.style === 2 ? 2 : 0);
  }
});

it('keeps road sills inside the crossbar depth and the clay flue within the old cap', () => {
  for (const side of [-1, 1]) {
    const c = new Carving();
    veraWindow(c, side, 3, 1.59);
    const g = c.mesh().geometry;
    g.computeBoundingBox();
    expect(g.boundingBox!.max.x).toBeLessThanOrEqual(3.25);
    expect(g.boundingBox!.min.x).toBeGreaterThanOrEqual(-3.25);
    expect(g.boundingBox!.min.z).toBeGreaterThan(0);
  }
  const c = new Carving();
  veraFlue(c, 0xffffff, 1, 7, -2);
  const g = c.mesh().geometry;
  g.computeBoundingBox();
  expect(g.boundingBox!.max.y).toBeCloseTo(7.225);
  expect(g.boundingBox!.min.y).toBeCloseTo(6.865);
});
