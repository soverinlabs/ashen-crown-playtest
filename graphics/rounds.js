// Each stall faces a specific side of the street, independent of world origin.
// id, work animation, x, z, facing, awning width
export const stalls = [
  [30, 10, 36, -48, 1, 3.8],
  [31, 12, 36, -39.8, 1, 3.3],
  [28, 9, 48, -39.8, -1, 3.1],
  [34, 11, -64.5, 80.2, 1, 3.65],
  [32, 19, -58, 86.68, -1, 4.04],
  [107, 10, -47.2, 74, 1, 3.8],
  [115, 12, -39, 78, -1, 3.3],
  [102, 11, 48, -48, -1, 3.65],
].map(([id, job, x, z, side, width]) => ({ id, job, x, z, side, width }));

export const tethers = [
  [51, -49],
  [-69, 88],
];

// Opposite ends of each trip are a workplace and a delivery or watch point.
// Each person follows their own clock. Never route through a newly placed obstacle.
export const paths = [
  // Aulon market, hall, church and gate
  [7, 46, -41.5, 46, -56, 1],
  [62, 39, -37, 39, -51, -1],
  [5, 41, -26, 41, -62, -1],
  [51, 43, -52, 43, -23, 1],
  [26, 30, -45, 54, -45, -1],
  [37, 19, -43, 37, -43, -1],
  [29, 47, -43, 73, -43, 1],
  [56, 34, -51, 34, -39, -1],
  [6, 52, -69, 39, -69, 1],
  [55, 43, -55, 43, -85, -1],
  [48, 66, -27, 66, -86, 1],
  [57, 68, -58, 68, -35, -1],
  [53, 12, -67, 63, -67, -1],
  [69, 11, -33, 11, -72, -1],
  [38, 25, -66, 25, -48, -1],
  [59, 14, -32, 26, -32, -1],
  [42, 55, -47, 55, -60, -1],
  [27, 64, -85, 15, -85, 1],
  [49, 78, -45, 88, -45, -1],
  [19, 86, -40, 86, -64, -1],
  [23, 69, -55.5, 87, -55.5, 1],
  [45, -24, -45, -15, -45, -1],
  [8, 54, -24, 43, -20, -1],
  // Traders between the city and the docks
  [39, 40, -19, 24, -19, 1],
  [74, 22, -8, 16, 12, 1],
  [0, 2, 22, -12, 39, -1],
  [46, -14, 41, -25, 50, -1],
  [35, -27, 51, -43, 59, 1],
  [70, 5, -6, 20, -6, 1],
  [72, -21, 5, -28, 8, -1],
  [1, -54, 17.6, -35, 29.4, -1],
  [40, -56, 18, -73, 43, 1],
  [44, -74, 45, -78, 67, -1],
  [47, -6, -22, 8, -22, 1],
  [73, -65, -103, -49, -72, 1],
  // South Docks, warehouses and pier
  [10, -35, 84.4, -17, 84.4, -1],
  [11, -64, 83, -38, 83, -1, 'carry'],
  [20, -38, 85.6, -55, 85.6, 1],
  [14, -35, 69, -21, 69, 1],
  [15, -43, 64, -43, 97, -1],
  [25, -45, 98, -45, 61, 1],
  [16, -95, 83, -67, 83, 1],
  [43, -67, 85, -96, 85, -1],
  [21, -81, 98.4, -48, 98.4, 1],
  [61, -91, 98, -96, 86, 1],
  [13, -86, 100, -61, 100, 1],
  [67, -75, 69, -49, 69, 1],
  [33, -63, 70, -63, 77, 1],
  [41, -119, 73, -111, 78, -1],
  [65, -72, 45.7, -55, 52, -1],
  [17, -41, 98, -25, 98, 1],
  [50, -48, 67.5, -29, 67.5, -1],
  [52, 83, -61, 103, -61, 1, 'carry'],
  // Market deliveries from the outer wards and north harbour
  [60, 13, -31, 13, -55, 1],
  [85, 87, -42, 100, -42, -1, 'carry'],
  [103, 26, -33, 26, -51, -1],
  [144, 55.5, -26, 55.5, -41.6, 1, 'carry'],
  [129, 41, -72, 41, -100, -1],
  [111, 74, -69, 54, -69, 1, 'carry'],
  // Food and supplies along the shore. Leave room for the opposite lane.
  [106, 27, -7, 41, -17, -1, 'carry'],
  [126, 17.3, 12, 23.4, -5, 1],
  [109, 16, 13, 4, 21, 1, 'carry'],
  [121, -12, 40.3, 3, 22.5, -1],
  [77, -44, 58.5, -27, 50, -1, 'carry'],
  // Farm lanes and the western approaches
  [75, -54, 16, -29, 7, -1, 'carry'],
  [148, -24, -43, -8, -23, -1],
  [122, -45, -60, -24, -44, -1],
  [147, -21, 6, 1, -5, 1],
  [114, -54, 52, -54, 68, 1],
  // Wharf stores, timber yard and doorstep deliveries
  [100, -71, 86.5, -71, 97.3, 1, 'carry'],
  [97, -112, 84.6, -98, 84.6, -1, 'carry'],
  [117, -60, 67, -76, 67, 1],
  [90, -90, 100, -107, 113, -1],
  // Fresh produce, flour and cargo between the quayside counters and pier.
  [84, -41.4, 73, -41.4, 82, 1, 'carry'],
  [87, -37.1, 72, -37.1, 82, -1],
  [101, -46.4, 70.8, -46.4, 61, 1],
  [89, -46.2, 81.6, -61, 81.6, -1, 'carry'],
  // The uphill lane and the return trip along the water.
  [113, -15, 40, -24.5, 49.5, 1, 'carry'],
  [91, -36, 57.4, -24, 51.8, -1],
  // Aulon market buyers and the grain run from the hall.
  [104, 40, -40, 40, -51, 1],
  [116, 44.5, -54, 44.5, -47, -1, 'carry'],
  [133, 49.8, -40, 49.8, -50, 1],
];

// These east–west routes end beside matching loading stands to the south.
export const deliveries = new Set([10, 85, 97, 111]);

export const workstations = [
  // id, x, z, yaw (turns)
  [9, -32, 81.7, 0.5],
  [18, -27, 67.5, 0.5],
  [3, -40, 70.7, 0.5, 3],
  [64, -40, 96, 0],
  [4, 89, -54, -0.25, 3],
  [66, 57, -45.8, -0.25],
  [63, -77, 81.5, 0],
  [71, 17, -42, 0.5],
  [54, 31, -51, 0],
  [22, -56, 97, 0.25],
  [105, 20, 10, -0.25],
  [139, -29, 46.5, 0],
  [112, -53, 13, 0],
  [145, -15, -36.5, -0.25],
  [110, -77, 51, -0.25],
  [99, -68, 94, -0.25],
];

// Goods sit along the sides of the landing. Reserve their actual footprints
// before planting or indexing so the approaches stay open.
export const landings = [
  [-41.35, 70.68, 1.04],
  [-42.07, 70.6, 0.91],
  [-41.68, 71.33, 0.82],
  [-38.53, 70.57, 1.05, true],
  [-37.68, 70.45, 0.86, true],
  [-39.68, 66.01, 0.96, true],
  [-38.9, 66.1, 1.12],
  [-38.19, 66.3, 0.87],
  [-41.47, 96.4, 0.94, true],
  [-42.21, 96.42, 1.06],
  [-38.65, 96, 0.91],
  [-38.04, 95.89, 0.83],
  [-38.26, 96.59, 1.02],
  [-39.77, 100.07, 0.95, true],
  [-38.95, 100.04, 0.95, true],
  [-38.18, 100.12, 0.84],
  [88.9, -55.41, 1.06],
  [89.57, -55.95, 0.85],
  [89.67, -55.19, 1.1],
  [88.84, -52.51, 1.12, true],
  [88.87, -51.49, 0.82],
  [89.69, -52.06, 0.9, true],
  [88.32, -59.56, 0.95, true],
  [89.16, -59.61, 0.98, true],
];
const reserved = new WeakSet();
export function reserve(layout) {
  if (reserved.has(layout)) return;
  reserved.add(layout);
  const solid = (x, z, w, d, yaw = 0) => layout.obstacles.push({ x, z, w, d, yaw });
  for (const { x, z, width, side } of stalls)
    solid(x + side * 0.2, z + side * 0.26, 2.12, width + 0.58);
  for (const [x, z, w, box] of landings) solid(x, z, w * 0.7, box ? w : w * 0.69);
  for (const [x, z] of tethers) solid(x, z, 0.92, 2.47);
  for (const [, x, z, turn] of workstations)
    solid(
      x + 0.33 * Math.sin(turn * Math.PI * 2),
      z + 0.33 * Math.cos(turn * Math.PI * 2),
      1.65,
      1.51,
      turn * Math.PI * 2,
    );
  for (const [id, x, z, u] of paths)
    if (deliveries.has(id)) for (const end of [x, u]) solid(end, z + 0.6, 1.04, 0.5);
}
