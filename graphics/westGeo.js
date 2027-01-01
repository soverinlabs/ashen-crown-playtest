import field from './westField.json' with { type: 'json' };
import routes from '../docs/island-routes.json' with { type: 'json' };
import { scale, west, zMax, dx, dz, elevation as valley } from './corridor.js';

export const surveyPoint = (u, v) => [42 + (u - 602) / scale, -44 + (v - 434) / scale];
export const westernNames = ['olive', 'grain', 'potters', 'tarentum', 'crossing', 'inlet'];
const towns = [
  ['Olive Groves', 491, 419, 78],
  ['Grain Exchange', 407, 386, 83],
  ['Potters’ Quarter', 310, 449, 88],
  ['Tarentum', 294, 496, 250],
  ['Crossing', 390, 455, 65],
  ['Inlet', 459, 462, 62],
];
export const westSites = towns.map(([name, u, v]) => [name, ...surveyPoint(u, v)]);
export const westRoads = [17, 19, 20, 21, 30, 40, 51, 55].map((id) => {
  const points = routes.roads[id].map(([u, v]) => surveyPoint(u, v));
  // Join the original road to the rebuilt west entrance of South Docks.
  if (id === 21)
    points.splice(-3, 3, [dx - 152, dz + 106], [dx - 135, dz + 80], [dx - 119, dz + 72]);
  return { id, width: id === 55 ? 4.2 : 5.1, points, western: true };
});
const data = Uint8Array.from(atob(field), (c) => c.charCodeAt(0));
function sample(x, z, channel) {
  const a = Math.max(0, Math.min(718, 704 + 2 * scale * (x - 42)));
  const b = Math.max(0, Math.min(398, 168 + 2 * scale * (z + 44)));
  const i = Math.floor(a),
    j = Math.floor(b),
    n = 2 * (720 * j + i) + channel;
  const t = a - i,
    s = b - j;
  return (
    (1 - s) * ((1 - t) * data[n] + t * data[n + 2]) +
    s * ((1 - t) * data[n + 1440] + t * data[n + 1442])
  );
}
export const woodDensity = (x, z) => sample(x, z, 1) / 255;
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export function westDepth(x, z) {
  // The rebuilt port occupies the eastern end of the survey beach.
  return (
    (sample(x, z, 0) - 128) / (12 * scale) +
    65 * smooth((x - dx + 330) / 145) * smooth((dz + 225 - z) / 100)
  );
}
export const westBounds = { left: -2752, top: -608, bottom: 740 };
export function westLand(x, z) {
  return (
    x <= west(z) &&
    x >= westBounds.left &&
    z >= westBounds.top &&
    z <= westBounds.bottom &&
    westDepth(x, z) > 3
  );
}
// Index the building terraces once so a woodland sample only visits nearby yards.
export const cityTerraces = {
  Aulon: [-158, -40, 72],
  'South Docks': [dx - 165, dz + 86, 57],
};
const pads = new Map();
for (const [x, z, r] of [
  // Flat building terraces under the western lanes and harbour approaches.
  ...Object.values(cityTerraces),
  ...[
    ...towns.map(([, u, v, r]) => [u, v, r]),
    ...routes.hamlets.filter(([a, b]) => a < 540 && b > 362).map(([u, v]) => [u, v, 36]),
  ].map(([u, v, r]) => [...surveyPoint(u, v), r]),
]) {
  for (let a = Math.floor((x - r - 120) / 128); a <= (x + r + 120) / 128; a++)
    for (let b = Math.floor((z - r - 120) / 128); b <= (z + r + 120) / 128; b++) {
      const k = a * 100 + b;
      if (!pads.has(k)) pads.set(k, []);
      pads.get(k).push([x, z, r]);
    }
}
export function westHeight(x, z) {
  const edge = west(z) - x;
  // The overlap under the port must sink below the sea past the last quay.
  if (edge <= 0 && z <= zMax) return valley(x, z);
  const d = westDepth(x, z);
  if (d < 0) return Math.max(-6, d * 0.42);
  if (edge <= 0) return valley(x, z);
  let land = smooth(d / 95);
  const nearby = pads.get(Math.floor(x / 128) * 100 + Math.floor(z / 128));
  if (nearby)
    for (const [a, b, r] of nearby)
      land = Math.min(land, smooth((Math.hypot(x - a, z - b) - r - 6) / 105));
  const relief =
    11 +
    5 * Math.sin(x * 0.013 + z * 0.009) +
    4 * Math.cos(z * 0.021 - x * 0.006) +
    1.35 * Math.cos(x * 0.049) * Math.sin(z * 0.038);
  const blend = smooth(edge / 80);
  return relief * land * blend + (1 - blend) * valley(x, z);
}
export const elevation = westHeight;
