import { cityEdges } from './cityEdges.js';
import { westRoads, westLand } from './westGeo.js';
import { westTowns } from './westTowns.js';
import {
  dx,
  dz,
  start,
  end,
  zMin,
  zMax,
  west,
  move,
  coastX,
  countryRoads,
  farmPlots,
  cottages,
} from './corridor.js';
// Ground plan follows the survey north-up. East is +X, south is +Z.
// The quays project out of the shoreline. The same footprints drive collision and the map.
// Joined market courts follow the built frontage. The orchard lanes stay
// unpaved. The verge scatter uses this same boundary to keep the courts open.
export const aulonPaving = [
  [
    [-30, -62],
    [-13, -73],
    [6, -72],
    [9, -86],
    [28, -88],
    [41, -96],
    [58, -90],
    [68, -82],
    [82, -76],
    [90, -69],
    [91, -40],
    [72, -39],
    [66, -26],
    [54, -22],
    [43, -19],
    [24, -24],
    [11, -32],
    [-4, -29],
    [-24, -39],
  ],
];
export const shore = [
  [-160, 126],
  [-97, 106],
  [-73, 91],
  [-26, 91],
  [-23, 80],
  [-20, 54],
  [-16, 52],
  [-8, 51],
  [-4, 50],
  [6, 48],
  [13, 42],
  [22, 37],
  [28, 33],
  [29, 17],
  [start, coastX(start)],
  ...countryRoads[0].points.slice(1, -1).map(([, z]) => [z, coastX(z)]),
  [end, coastX(end)],
  ...[
    [38, 16],
    [45, 11],
    [48, -1],
    [54, -10],
    [55, -23],
    [60, -36],
    [102, -36],
    [115, -47],
    [145, -69],
  ].map(([z, x]) => [z + dz, x + dx]),
];
export function coast(z) {
  if (z > start && z < end) {
    const points = countryRoads[0].points,
      i = Math.floor((z - start) / 2),
      a = points[i][1],
      b = points[i + 1][1];
    return coastX(a) + ((coastX(b) - coastX(a)) * (z - a)) / (b - a);
  }
  for (let i = z >= end ? shore.length - 9 : 1; i < shore.length; i++) {
    const [v, x] = shore[i],
      [u, a] = shore[i - 1];
    if (z <= v) return a + ((x - a) * (z - u)) / (v - u);
  }
  return dx - 69;
}
export const piers = [
  [91, -61, 14, 5],
  [91, -42, 11, 4],
  [-36, 69, 18, 5],
  [-36, 84, 22, 6],
  [-36, 98, 13, 4],
].map(([x, z, w, d]) => [...move(x, z), w, d]);
export function inside(p, x, z, pad = 0) {
  const dx = x - p.x,
    dz = z - p.z,
    c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  return Math.abs(c * dx - s * dz) < p.w * 0.5 + pad && Math.abs(s * dx + c * dz) < p.d * 0.5 + pad;
}
export function region() {
  const plots = [],
    roads = [],
    obstacles = [];
  const road = (width, ...points) =>
    roads.push({ width: width >= 5 ? width - 0.5 : width - 0.4, points });
  // Bring these frontages out to the lane while keeping rear walls and through routes fixed.
  const frontages = new Map();
  for (const [x, z] of [
    [3, -94],
    [20, -94],
    [32, -94],
    [76, -77],
    [-10, -66],
    [-77, 92],
    [4, 4],
    [-42, 5],
    [-30, -33],
    [-74, -1],
    [-87, 18],
    [-103, 48],
    [-99, -55],
    [-111, 61],
    [-102, 61],
    [-118, 91],
    [-111, 47],
    [-120, 46],
    [-118, 101],
    [-64, -79.5],
    [-55, -57.5],
    [-33, -62],
    [-66.5, -25],
    [-80.5, -18.5],
    [32, 4.5],
    [-90, 0.5],
  ])
    frontages.set(x + ',' + z, 1.25);
  for (const [x, z] of [
    [3, -61],
    [74, -27],
    [-60, 39],
    [-85, 56],
    [7, -13],
    [-94, 117],
    [-84, 117],
    [-75, 117],
    [-66, 117],
    [-50, 40],
    [1, 38],
    [-85.5, 32.5],
  ])
    frontages.set(x + ',' + z, 0.75);
  for (const [x, z] of [
    [3, -51],
    [-22, -65],
    [-22, -56],
    [-44, -77.5],
    [-47.5, -94.5],
    [-81, -102.5],
    [35.5, -81],
    [8, 32],
    [-43, -9.5],
    [-73.5, 31],
    [-87.5, 40.5],
  ])
    frontages.set(x + ',' + z, 0.5);
  const lot = (x, z, yaw, kind = 'home', w = 7, d = 7) => {
    const extension = frontages.get(x + ',' + z) ?? 0;
    x += (Math.sin(yaw) * extension) / 2;
    z += (Math.cos(yaw) * extension) / 2;
    d += extension;
    const p = { x, z, yaw, w, d, kind };
    plots.push(p);
    if (kind === 'gate') {
      for (const dir of [-1, 1]) obstacles.push({ ...p, x: x + dir * 5.1, w: 5.8 });
    } else obstacles.push(p);
    return p;
  };
  const S = 0,
    W = -Math.PI / 2,
    N = Math.PI,
    E = Math.PI / 2;
  // Aulon. Bridge market, civic square, church close and the landing.
  road(
    7,
    [40, -106],
    [42, -89],
    [42, -19],
    [26, -8],
    [15, 13],
    [3, 21],
    [-13, 40],
    [-26, 51],
    [-44, 60],
    [-44, 100],
    [-50, 108],
  );
  road(6, [-25, -44], [-17, -45.2], [-5, -44.8], [8, -44], [89, -44]);
  road(5, [2, -68], [87, -68], [87, -38]);
  road(
    5,
    [12, -87],
    [12, -31],
    [25, -22],
    [42, -19],
    [54, -23],
    [67, -24],
    [67, -44],
    [87, -44],
    [87, -38],
  );
  road(5, [67, -92], [67, -26]);
  road(4, [25, -68], [25, -44], [27, -32], [14, -32]);
  road(4, [55, -66], [55, -44], [55, -25]);
  road(4, [67, -56], [89, -56]);
  road(4, [12, -86], [26, -85.5], [42, -86], [55, -87.6], [67, -86]);
  road(4, [82, -68], [84, -87], [93, -94]);
  road(5, [22, -6], [3, -6], [-22, 7], [-55, 17], [-74, 44], [-78, 68], [-78, 84]);
  road(5, [12, -43], [11, -23], [-5, -22], [-22, 7]);
  road(4, [-55, 17], [-34, 30], [-13, 40]);
  road(4, [-74, 44], [-54, 52], [-44, 60]);
  road(4, [-54, 52], [-53, 68], [-62, 69]);
  road(5, [-119, 72], [-111, 84], [-36, 84]);
  road(5, [-96, 84], [-90, 99], [-44, 99]);
  road(4, [-78, 68], [-44, 68]);
  road(4, [-63, 69], [-63, 77]);
  road(4, [-70, 84], [-70, 99]);
  road(4, [-90, 99], [-110, 114]);
  road(4, [-68, -107], [-49, -72], [-46, -60], [-25, -44], [-17, -28], [-5, -22]);
  lot(42, -27, 0, 'gate', 16, 5);
  lot(33, -59, S, 'hall', 14, 12);
  lot(55, -77, S, 'church', 14, 12);
  lot(-86, 76, S, 'hall', 14, 12);
  const row = (xs, z, yaw, kind = 'home', w = 7, d = 7) =>
    xs.forEach((x, i) => lot(x, z, yaw, i % 3 ? kind : kind === 'home' ? 'inn' : kind, w, d));
  lot(3, -94, S + 0.13, 'inn');
  lot(20, -94, S - 0.14);
  lot(32, -94, W + 0.12);
  lot(51, -94, S - 0.13, 'inn');
  lot(60, -93, S + 0.14);
  lot(75, -92.5, W - 0.25);
  row([4, 76], -77, S);
  row([20, 29], -74, N);
  row([3, 20, 49, 60, 77], -61, S, 'store');
  row([3, 20, 60, 77], -51, S, 'store');
  row([3, 20, 61, 76], -37, N, 'store');
  row([3, 60], -29, S);
  row([19], -14, N);
  row([14], 1, N);
  row([74], -27, N);
  for (const z of [-66, -58, -50, -36]) lot(-10, z, E);
  row([-104, -72, -54], 76, S, 'warehouse', 10, 9);
  row([-85, -77, -62, -53], 92, N, 'store');
  row([-83, -72, -61], 106, N);
  row([-70, -59], 61, S);
  for (const [x, z, yaw, k] of [
    [4, 4, N, 'inn'],
    [-3, -12, E],
    [-21, -11, E],
    [-33, 18, N],
    [-53, 8, S, 'inn'],
    [-72, 24, E],
    [-42, 5, W],
    [-60, 39, E],
    [-33, 41, S],
    [-19, 30, W],
    [-5, 20, W, 'inn'],
    [-103, 98, E],
    [-85, 56, E],
    [-30, -33, E],
    [-44, -49, E],
    [-40, -64, W],
    [-74, -1, S],
    [-87, 18, E],
    [-103, 48, E],
    [-65, -34, S],
    [-99, -55, E],
    [-58, 114, W],
  ])
    lot(x, z, yaw, k);

  // Break the old boundary row into church courts and a lane returning
  // past the grain yard. Gaps between the courts admit the wooded verge.
  road(
    3,
    [12, -86],
    [12, -100],
    [24, -100],
    [40, -101.5],
    [57, -100.5],
    [67, -99.5],
    [77, -98],
    [83, -94],
    [84, -87],
  );
  road(3, [67, -92], [67, -99.5]);
  road(3, [-29, -72], [-29, -99.5], [-17, -102.5], [-9, -103], [2, -100], [12, -100]);
  lot(7, -105.5, S - 0.15, 'home', 6, 6);
  lot(16, -105, S + 0.09, 'inn', 6.4, 6);
  lot(25, -105.5, S - 0.15, 'store', 6, 6);
  lot(69, -105, S - 0.21, 'home', 6, 6);
  lot(-31, -105, S + 0.16, 'home', 6, 6);
  // The west market has two parallel lanes with a shared rear court.
  road(4, [-16, -44], [-16, -72], [2, -72], [2, -68]);
  road(3, [-3.5, -72], [-3.5, -44]);
  road(3, [-29, -47], [-29, -72], [-16, -72]);
  for (const z of [-65, -56]) lot(-22, z, E, 'store');
  lot(-34, -73, E);
  lot(7, -13, S, 'store');

  // The freight road continues beyond Customs to a second yard and a
  // narrower lane behind the warehouses. The shore road stays open.
  road(4, [-119, 72], [-111, 68], [-78, 68]);
  road(4, [-111, 68], [-111, 84], [-111, 98], [-103, 109]);
  road(3, [-96, 68], [-96, 84]);
  road(4, [-96, 68], [-96, 51], [-78, 44], [-74, 44]);
  row([-111, -102], 61, S);
  lot(-118, 91, E);
  road(3, [-118, 71], [-118, 55], [-96, 55]);
  lot(-111, 47, S);
  lot(-120, 46, S);
  lot(-95, 40, S);
  road(3, [-90, 99], [-89, 111], [-67, 111], [-67, 99]);
  row([-94, -84, -75, -66], 117, N);
  lot(-118, 101, E);
  road(3, [-54, 52], [-50, 46], [-36, 46], [-26, 51]);
  lot(-50, 40, S);
  lot(-42, 40, S);

  // Narrow urban lanes connect courts behind the market and both approaches to the port.
  road(3, [-29, -72], [-29, -89], [-48, -89], [-60, -91]);
  road(3, [-29, -55], [-37, -55], [-46, -60]);
  road(3, [-25, -44], [-37, -41], [-37, -26], [-29, -22], [-14, -25]);
  road(3, [-37, -41], [-55, -41], [-55, -21], [-37, -21], [-37, -26]);
  road(3, [-37, -21], [-37, -6], [-26, -1], [-22, 7]);
  road(3, [-55, -21], [-55, -1], [-44, -1], [-37, -6]);
  road(3, [-55, -1], [-61, 13], [-55, 17]);
  road(3, [-22, 7], [-11, 12], [6, 12], [15, 13]);
  road(3, [-55, 17], [-70, 12], [-80, 17], [-80, 30], [-74, 44]);
  road(3, [-49, 32], [-40, 26]);
  road(3, [-74, 44], [-63, 30], [-49, 32]);
  road(3, [-26, 51], [-25, 37], [-20, 36]);
  road(3, [42, -19], [48, -13], [44, 5], [30, 19], [15, 13]);
  road(3, [-29, -99.5], [-53, -99.5], [-61, -92]);
  road(3, [-65, -103], [-76, -91], [-76, -65], [-54, -62]);
  road(3, [-55, -21], [-67, -16], [-67, 4], [-70, 12]);
  road(3, [-67, -16], [-82, -7], [-80, 17]);

  // Plot centres, frontage direction, trade and footprint. Keep through streets clear.
  for (const [x, z, yaw, kind, size] of [
    // Aulon north and west
    [6.5, -85, E, 'store', 5.6],
    [74.5, -85, W, 'store', 5.6],
    [89, -80.5, W, 'store', 5.6],
    [-64.5, -86.5, E, 'inn', 5.6],
    [-64, -79.5, E, 'store', 5.6],
    [-48, -84.5, W, 'home', 5.6],
    [-60, -72.5, E, 'inn', 5.6],
    [-44, -77.5, W, 'store', 5.6],
    [-55, -57.5, E, 'home', 5.6],
    [-24.5, -76.5, W, 'store', 5.6],
    [-33.5, -80.5, E, 'home', 5.6],
    [-24.5, -83.5, W, 'inn', 5.6],
    [-24.5, -90.5, W, 'store', 5.6],
    [-33.5, -93.5, E, 'home', 5.6],
    [-17.5, -95, N, 'inn', 5.6],
    [-10.5, -95, N, 'store', 5.6],
    [-16, -77, S, 'home', 5.6],
    [-9, -77, S, 'inn', 5.6],
    [-40.5, -84.5, N, 'home', 5.6],
    [-40.5, -93.5, S, 'inn', 5.6],
    [-47.5, -94.5, S, 'store', 5.6],
    [-39.5, -104, S, 'store', 5.6],
    [-57, -104, S + 0.47, 'inn', 5.6],
    [-73, -105, E - 0.44, 'store', 5.6],
    [-81, -102.5, E, 'home', 5.6],
    [-81, -91, E, 'inn', 5.6],
    [-71.5, -86.5, W, 'store', 5.6],
    [-80.5, -84, E, 'home', 5.6],
    [-71.5, -79.5, W, 'inn', 5.6],
    [-82.5, -77, E, 'store', 5.6],
    [-71.5, -72.5, W, 'home', 5.6],
    [-80.5, -70, E, 'inn', 5.6],
    [-76.5, -60, N, 'store', 5.6],
    [-69.5, -59, N, 'home', 5.6],
    [-62.5, -58, N, 'inn', 5.6],
    [35.5, -81, E, 'store', 5],
    [21.5, -81, W, 'store', 5],
    [-43, -71, W, 'store', 5],
    [-53.5, -67, E, 'home', 5],
    [-4, -90.5, N, 'store', 5],
    [36, -75, E, 'store', 4.6],
    [-33, -62, S, 'home', 4.6],
    // Civic streets and market courts
    [50, -34, W, 'store', 5.6],
    [-15.5, -19, E, 'inn', 5.6],
    [-41.5, -36.5, E, 'home', 5.6],
    [-41.5, -29.5, E, 'inn', 5.6],
    [-32.5, -17.5, N, 'store', 5.6],
    [-48.5, -36.5, N, 'home', 5.6],
    [-51.5, -45.5, S, 'inn', 5.6],
    [-59.5, -26.5, E, 'store', 5.6],
    [-50.5, -16.5, N, 'home', 5.6],
    [-43.5, -16.5, N, 'inn', 5.6],
    [-32.5, -10.5, W, 'store', 5.6],
    [-59.5, -12.5, E, 'inn', 5.6],
    [-66.5, -25, S, 'store', 5.6],
    [-73.5, -22.5, S, 'home', 5.6],
    [-80.5, -18.5, S, 'inn', 5.6],
    [33.5, -34, E, 'store', 5],
    [-4, -28.5, S, 'inn', 5],
    [-24.5, -18, N, 'inn', 5],
    [-59.5, -41, E, 'store', 5],
    [30, -27, S, 'store', 4.6],
    // Coast road and inland lanes
    [41, -7.5, N, 'store', 5.6],
    [34, -2.5, N, 'store', 5.6],
    [32, 4.5, W, 'store', 5.6],
    [28.5, 11.5, W, 'store', 5.6],
    [20.5, 21.5, N, 'store', 5.6],
    [13, 25, N, 'store', 5.6],
    [8, 32, W, 'store', 5.6],
    [1, 38, W, 'store', 5.6],
    [-3.5, 6, N, 'store', 5.6],
    [-17.5, 15.5, N, 'home', 5.6],
    [-24.5, 15, N, 'inn', 5.6],
    [-32.5, 2.5, S, 'store', 5.6],
    [-28, 25.5, S, 'store', 5.6],
    [-43, -9.5, E, 'home', 5.6],
    [-50.5, -9.5, W, 'store', 5.6],
    [-59.5, -5.5, E, 'home', 5.6],
    [-75.5, 8, S, 'inn', 5.6],
    [-84.5, 25.5, E, 'store', 5.6],
    [-85.5, 32.5, E, 'home', 5.6],
    [28, 23.5, N, 'store', 5.6],
    [-86.5, -6.5, E, 'store', 5.6],
    [-90, 0.5, E, 'home', 5.6],
    [-88, 7.5, E, 'inn', 5.6],
    [-52, 26.5, N, 'store', 5],
    [-40, 19, N, 'home', 4.6],
    [-65, 19, E, 'inn', 4.6],
    [-73.5, 31, E, 'store', 4.6],
    [40.5, -1, E, 'store', 4.6],
    // Customs and freight approaches
    [-44.5, 50.5, S, 'store', 5.6],
    [-69, 53, W, 'home', 5.6],
    [-121, 82.5, E, 'home', 5.6],
    [-106, 89.5, N, 'inn', 5.6],
    [-101.5, 116.5, N, 'store', 5.6],
    [-114, 108.5, S, 'home', 5.6],
    [-87.5, 40.5, S, 'store', 5.6],
    [-83.5, 63, E, 'home', 5],
    [-91, 63, S, 'home', 5],
    [-5.5, 44, W, 'store', 4.6],
  ])
    lot(x, z, yaw, kind, size, size);

  // The west road forks around the inn yard and rejoins the uphill market.
  road(4, [-76, -65], [-84, -53], [-83, -39], [-72, -26], [-67, -16]);
  road(3, [-84, -53], [-71, -48], [-55, -41]);
  road(3, [-83, -39], [-94, -45], [-94, -60], [-76, -65]);
  road(3, [-72, -26], [-70, -26], [-70, -18], [-59.6, -18], [-59.6, -21.4], [-55, -21]);
  for (const [x, z, yaw, kind] of [
    [-100, -62, E, 'store'],
    [-89, -56, E, 'home'],
    [-89, -49, E, 'home'],
    [-77, -42, W, 'inn'],
    [-71, -41, N, 'store'],
    [-63, -51, S - 0.34, 'home'],
    [-86, -34, E - 0.68, 'home'],
    [-83, -25.7, E - 0.4, 'home'],
    [-98, -31, N - 0.28, 'home'],
    [-96, -39, S + 0.46, 'warehouse'],
    [-100, -48, E, 'home'],
  ])
    lot(x, z, yaw, kind, 5.4, 5.2);
  // The orchard road links the grain yard, the timber court and the
  // hillside gardens to the south road. Houses face their local bend.
  road(
    3.6,
    [-76, -91],
    [-76, -95.5],
    [-84, -97],
    [-97, -95],
    [-108, -86],
    [-111, -70],
    [-107, -60],
    [-107, -48],
    [-110, -41],
    [-114, -34],
    [-110, -19],
    [-104.5, -9],
    [-98, 8],
    [-92, 12],
    [-80, 13],
  );
  road(3, [-107, -60], [-104, -67], [-94, -69], [-85, -65.5], [-76, -65]);
  road(3, [-110, -41], [-102, -43], [-97, -43.4], [-94, -45]);
  road(3, [-110, -19], [-99, -22], [-91, -17], [-85, -12], [-82, -12]);
  const yard = (x, z, yaw, cottage, frontage) => {
    const { w, d } = cottages[cottage];
    Object.assign(lot(x, z, yaw, 'home', w, d), { cottage, frontage });
  };
  yard(-90, -103, S + 0.18, 'loft', 'garden');
  lot(-91, -90, N + 0.2, 'store', 6.4, 6);
  lot(-99, -85, N - 0.52, 'inn', 6.6, 6.4);
  yard(-115, -86, E - 0.36, 'saw', 'garden');
  yard(-103, -76, W + 0.21, 'timber', 'shade');
  lot(-92, -76, S - 0.17, 'home');
  lot(-117, -69, E + 0.26, 'store', 6.5, 6.7);
  yard(-114, -57, E + 0.09, 'fruit', 'vines');
  yard(-116, -47, E - 0.39, 'loft', 'shade');
  lot(-106, -33, W - 0.25, 'home', 5.8, 6);
  yard(-119, -24, E + 0.25, 'cellar', 'garden');
  lot(-99, -15, N - 0.33, 'inn', 6, 6);
  yard(-111, -3, E + 0.45, 'press', 'garden');
  yard(-105, 8, E + 0.32, 'loft', 'garden');
  yard(-99, 19, N + 0.5, 'fruit', 'shade');
  // Shipwrights reach the outer fish quay through a dogleg behind the stores.
  road(3, [-70, 99], [-59, 100], [-49, 105], [-50, 112], [-61, 121]);
  road(3, [-119, 72], [-115.7, 79], [-115.7, 84], [-111, 84]);
  lot(-102, 40, S, 'store', 4.5, 5.2);
  // Split any road crossing the old edge into two approaches. Join the
  // two through roads with the actual valley tracks, never a straight chord.
  for (const o of new Set([...plots, ...obstacles])) [o.x, o.z] = move(o.x, o.z);
  for (const road of roads.slice()) {
    const points = road.points;
    let part = (road.points = []);
    for (let i = 0; i < points.length; i++) {
      const [x, z] = points[i];
      if (i) {
        const [a, b] = points[i - 1];
        if (z >= start !== b >= start) {
          const at = a + ((x - a) * (start - b)) / (z - b);
          part.push(b >= start ? [at + dx, end] : [at, start]);
          roads.push({
            width: road.width,
            points: (part = [z >= start ? [at + dx, end] : [at, start]]),
          });
        }
      }
      part.push(move(x, z));
    }
  }
  roads.push(...countryRoads);
  for (const plot of farmPlots) {
    const p = { ...plot };
    plots.push(p);
    obstacles.push(p);
  }
  const towns = westTowns(westRoads);
  roads.push(...westRoads, ...towns.roads);
  plots.push(...towns.plots);
  obstacles.push(...towns.plots);
  const edges = cityEdges();
  roads.push(...edges.roads);
  plots.push(...edges.plots);
  obstacles.push(...edges.plots);
  function land(x, z) {
    if (layout.outer?.(x, z)) return layout.height(x, z) > -0.36;
    if (x < west(z)) return layout.height ? layout.height(x, z) > -0.36 : westLand(x, z);
    return (
      x >= west(z) &&
      z >= zMin &&
      z <= zMax &&
      (x < coast(z) - 0.42 ||
        piers.some(
          ([u, v, w, d]) => x >= u - 1 && x < u + w - 0.35 && Math.abs(z - v) < d / 2 - 0.36,
        ))
    );
  }

  let cells;
  function index() {
    cells = new Map();
    for (const o of obstacles) {
      const r = Math.hypot(o.w, o.d) / 2 + 1;
      for (let x = Math.floor((o.x - r) / 8); x <= (o.x + r) / 8; x++)
        for (let z = Math.floor((o.z - r) / 8); z <= (o.z + r) / 8; z++) {
          const key = x * 1000 + z;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(o);
        }
    }
  }
  const nearby = (x, z) =>
    cells ? cells.get(Math.floor(x / 8) * 1000 + Math.floor(z / 8)) : obstacles;
  function open(x, z) {
    return (
      land(x, z) &&
      !layout.forestBlocked?.(x, z) &&
      !nearby(x, z)?.some((o) => inside(o, x, z, o.kind ? 0.56 : 0.31))
    );
  }
  function blocked(x, z, y) {
    if (layout.forestBlocked?.(x, z, y)) return true;
    return (
      nearby(x, z)?.some(
        (o) => (o.kind || o.tree || y < (o.height ?? 2.8)) && inside(o, x, z, 0.16),
      ) ?? false
    );
  }
  // Only the solid interior of a building can hide a walker. Leave room
  // for arms and carried loads at corners, including both sides of the gate.
  function hiddenByWall(eye, target, distance) {
    if (eye.y > 4) return false;
    for (let i = 3; i < distance - 2; i += 2) {
      const x = eye.x + (target.x - eye.x) * (i / distance);
      const z = eye.z + (target.z - eye.z) * (i / distance);
      if (nearby(x, z)?.some((o) => o.kind && inside(o, x, z, -1.1))) return true;
    }
    return false;
  }
  const layout = { hiddenByWall, plots, roads, obstacles, open, coast, land, blocked, index };
  return layout;
}
