import { dx, dz } from './corridor.js';
import { cityTerraces, westLand, westRoads } from './westGeo.js';
import { streetPlanner } from './westTowns.js';

// The city and the harbour meet different road networks. Fit their lots against
// the actual roads, keeping the old yards on the city side of the survey seam.
export function cityEdges() {
  const roads = [],
    plots = [];
  function district(name, x, z, lanes, frontage, trunks = []) {
    const streets = lanes.map(([width, ...points]) => ({
      district: name,
      width,
      points: points.map(([u, v]) => [x + u, z + v]),
    }));
    const plan = streetPlanner([...streets, ...trunks], (u, v) => u < x - 126 && westLand(u, v));
    const [a, b, radius] = cityTerraces[name];
    plan.build({ island: true, at: [a, b], radius, frontage });
    roads.push(...streets);
    for (const p of plan.plots) plots.push({ ...p, district: name });
  }

  // York's Micklegate. Bend the main frontage with the approach road and
  // return from the workshops and gardens on narrower rear lanes.
  district(
    'Aulon',
    0,
    0,
    [
      [4.8, [-111, -39.25], [-134, -38], [-158, -49], [-182, -52], [-196, -68]],
      [3.5, [-109.5, -78], [-135, -80], [-151, -75], [-182, -52]],
      [3.1, [-135, -80], [-134, -38], [-139, -16], [-119, -15], [-108, -15.36]],
      [3.6, [-158, -49], [-168, -21], [-159, -3], [-139, -16]],
      [2.9, [-139, -16], [-133, 7], [-119, 8], [-101, 0]],
      [3, [-168, -21], [-189, -14], [-197, 7]],
    ],
    (u, v) =>
      u < -15 || v > 23
        ? ['fruit', 'home', 'press', 'cellar', 'home', 'timber']
        : ['store', 'loft', 'home', 'inn', 'store', 'home', 'saw'],
  );

  // Bryggen. Long rows with shared passages between work yards. Route 21
  // remains a through route, with access at both ends of the warehouse row.
  district(
    'South Docks',
    dx,
    dz,
    [
      [4.6, [-118, 55], [-149, 57], [-184, 68], [-200, 77]],
      [3.7, [-135, 80], [-166, 90], [-195, 100]],
      [4.1, [-200, 77], [-195, 100], [-210, 128]],
      [3.2, [-184, 68], [-166, 90], [-152, 106]],
      [3.1, [-149, 57], [-135, 80]],
      [3.6, [-152, 106], [-135, 113], [-110, 114]],
    ],
    (u, v) =>
      v < -18
        ? ['home', 'saw', 'home', 'timber', 'loft']
        : ['warehouse', 'store', 'warehouse', 'loft', 'inn', 'warehouse', 'home'],
    westRoads.filter((r) => r.id === 21),
  );
  return { roads, plots };
}
