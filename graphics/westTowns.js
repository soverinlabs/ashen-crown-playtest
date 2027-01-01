import survey from '../docs/island-routes.json' with { type: 'json' };
import { cottages } from './corridor.js';
import { surveyPoint, westLand } from './westGeo.js';

// Local metres, north up. The cross-market at each survey pin reserves a
// 12 × 20 m court for the resident stalls, loading space and through traffic.
const towns = [
  {
    village: 'tarentum',
    at: [294, 496],
    radius: 245,
    frontage: [
      'store',
      'home',
      'inn',
      'store',
      'home',
      'warehouse',
      'store',
      'home',
      'home',
      'store',
      'home',
      'store',
      'home',
    ],
    landmarks: [
      ['hall', -47, -15, 0],
      ['church', -47, 17, Math.PI],
    ],
    // The customs court sits west of the coast road. The long lanes bend
    // towards the beach north of the inlet and fan south to the warehouses.
    streets: [
      [6, [-82, 0], [54, 0]],
      [5, [0, 0], [0, 72], [-7, 126], [-30, 200]],
      [4, [0, 0], [-5, -39], [-44, -41], [-84, -36], [-82, 0], [-84, 42], [-39, 42], [0, 39]],
      [3.4, [-47, -41], [-47, -79], [-83, -124]],
      [4.4, [-181, 48], [-129, 1], [-84, -36], [-8, -104], [33, -162], [54, -212]],
      [3.5, [-183, -8], [-133, -48], [-92, -79], [-25, -139], [14, -197]],
      [3.8, [-178, -57], [-154, -74], [-103, -112], [-45, -181]],
      [3.1, [-142, -105], [-133, -101], [-92, -79], [-47, -41]],
      [3.2, [-179, 90], [-122, 28], [-82, 0]],
      [4.8, [-146, 146], [-110, 79], [-84, 42]],
      [3.3, [-88, 172], [-67, 123], [-39, 76], [0, 39], [45, 14], [54, 7]],
      [3.5, [-133, 11], [-84, 42], [-39, 76], [-1, 104], [31, 136], [69, 168]],
      [3.6, [-39, 42], [-83, 94], [-112, 144]],
      [4.1, [-69, 182], [-26, 131], [-1, 104], [45, 66], [69, 46]],
      [4.2, [12, 0], [30, 30], [45, 66], [65, 99], [103, 132]],
      [3.6, [-15, 152], [31, 136], [65, 99], [106, 94]],
      [3.5, [12, 0], [53, -42], [88, -96], [102, -148]],
      [3.4, [-5, -39], [31, -77], [60, -134], [91, -184]],
      [3.5, [-181, 48], [-183, -8], [-149, -70], [-145, -95], [-142, -105]],
      [3.4, [-179, 90], [-146, 146], [-88, 172], [-69, 182], [-30, 200], [-15, 152]],
      [3.7, [-103, -112], [-75, -139], [-45, -181], [14, -197], [54, -212], [91, -184]],
      [3.2, [18, -143], [60, -134], [88, -96]],
      [3, [-181, 48], [-207, 17], [-197, -29], [-178, -57]],
      [3, [-103, -112], [-94, -149], [-74, -203], [-45, -181]],
      [3.2, [-146, 146], [-119, 185], [-68, 211], [-30, 200]],
      [3.2, [-39, 76], [-26, 131], [-15, 152]],
      [3, [14, -197], [18, -143], [31, -77]],
    ],
  },
  {
    village: 'potters',
    at: [310, 449],
    radius: 83,
    frontage: ['cellar', 'store', 'timber', 'saw', 'store', 'inn', 'cellar', 'home'],
    // Small work yards branch off the old timber track.
    streets: [
      [6, [-43, 0], [35, 0], [55, 15]],
      [4.5, [-61, -24], [-36, -20], [-12, -26], [0, -15], [0, 0], [2, 31], [18, 55]],
      [3.3, [-43, 0], [-44, 27], [-19, 42], [2, 31]],
      [3, [-12, -26], [8, -45], [30, -38], [35, 0]],
      [3.6, [2, 31], [29, 31], [55, 15]],
      [3, [-43, 0], [-64, 17], [-40, 53], [-19, 42]],
    ],
  },
  {
    village: 'grain',
    at: [407, 386],
    radius: 80,
    frontage: ['warehouse', 'store', 'loft', 'inn', 'warehouse', 'home', 'fruit'],
    landmarks: [['hall', 0, -19, 0]],
    // The longer freight yards have two exits for carts.
    streets: [
      [6, [-52, 0], [56, 0]],
      [4.6, [-44, 0], [-30, -32], [16, -36], [50, -30], [49, 0]],
      [4.8, [-49, 0], [-55, 30], [-22, 34], [25, 34], [56, 21], [56, 0]],
      [3.7, [22, -36], [25, 0], [25, 34]],
      [4, [0, 0], [-3, 34], [4, 58]],
      [3.5, [-30, -32], [-25, -59], [13, -61], [50, -30]],
    ],
  },
  {
    village: 'olive',
    at: [491, 419],
    radius: 75,
    frontage: ['press', 'fruit', 'cellar', 'store', 'press', 'inn', 'loft'],
    // Separate hillside press houses from the lower fruit market.
    streets: [
      [6, [-34, 0], [35, 0]],
      [4, [-55, -15], [-34, 0], [-24, 28], [11, 43], [31, 32], [35, 0]],
      [3.5, [-34, 0], [-27, -30], [2, -45], [35, -24], [35, 0]],
      [3.8, [2, -45], [0, 0], [11, 43]],
      [3.1, [-55, -15], [-55, 17], [-26, 49], [11, 43]],
    ],
  },
  {
    village: 'crossing',
    at: [390, 455],
    radius: 61,
    frontage: ['saw', 'store', 'timber', 'inn', 'home', 'loft'],
    streets: [
      [6, [-29, 0], [29, 0]],
      [3.4, [-29, 0], [-20, -28], [15, -31], [29, 0], [18, 24], [-8, 36], [-29, 0]],
      [3.3, [-8, 36], [-13, 12], [-13, 0]],
      [3, [15, -31], [42, -13], [38, 19], [18, 24]],
    ],
  },
  {
    village: 'inlet',
    at: [459, 462],
    radius: 58,
    frontage: ['warehouse', 'store', 'inn', 'home', 'cellar'],
    streets: [
      [6, [-32, 0], [30, 0]],
      [3.6, [-32, 0], [-23, -25], [12, -35], [31, -20], [30, 0]],
      [4.3, [0, 0], [12, -35]],
      [3, [-32, 0], [-23, 23], [11, 28], [30, 0]],
    ],
  },
];

// Check all four separating axes so that oblique plots can follow a curved
// road without crossing the next building or narrowing a lane at a bend.
function rectangle(x, z, w, d, yaw) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return { x, z, w, d, c, s };
}
function separated(a, b, gap) {
  const x = b.x - a.x,
    z = b.z - a.z,
    c = Math.abs(a.c * b.c + a.s * b.s),
    s = Math.abs(a.c * b.s - a.s * b.c);
  return (
    Math.abs(x * a.c - z * a.s) >= (a.w + b.w * c + b.d * s) / 2 + gap ||
    Math.abs(x * a.s + z * a.c) >= (a.d + b.w * s + b.d * c) / 2 + gap
  );
}
function overlap(a, b, gap) {
  return !separated(a, b, gap) && !separated(b, a, gap);
}
function segments(roads) {
  const result = [];
  for (const { width, points } of roads) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i];
      const length = Math.hypot(u - x, v - z);
      if (length > 0)
        result.push(rectangle((x + u) / 2, (z + v) / 2, length, width, Math.atan2(z - v, u - x)));
    }
  }
  return result;
}

const housing = [
  'home',
  'store',
  'home',
  'home',
  'home',
  'home',
  'loft',
  'home',
  'inn',
  'home',
  'home',
  'store',
  'home',
];
const port = ['warehouse', 'home', 'warehouse', 'store'];
const sizes = [
  [6.2, 6.1],
  [7.8, 7],
  [6.9, 6.8],
  [5.6, 5.8],
];
// Reuse the same roof and facade combinations as the docks road.
const details = {
  fruit: ['vines', 'shade', 'garden', undefined],
  loft: ['garden', 'shade', undefined],
  saw: ['garden', 'shade', undefined],
  timber: ['garden', 'shade', undefined],
  cellar: ['garden', 'vines', undefined],
  press: ['garden', 'shade', undefined],
};

// Both surveys use the same roof clearance, doorway checks and fitted frontage.
export function streetPlanner(arteries, land) {
  const plots = [],
    roads = [],
    trunks = segments(arteries);
  function build({ village, at, radius, streets = [], frontage, landmarks = [], island = false, yard }) {
    const [x, z] = island ? at : surveyPoint(...at);
    const lanes = streets.map(([width, ...points]) => ({
      western: true,
      village,
      width,
      points: points.map(([u, v]) => [u + x, v + z]),
    }));
    if (lanes.length)
      lanes.push({
        western: true,
        village,
        width: island ? 16 : 12,
        yard,
        points: [
          [x, z - 5],
          [x, z + 5],
        ],
      });
    roads.push(...lanes);
    const local = segments(lanes);
    const country = trunks.filter((t) => Math.hypot(x - t.x, z - t.z) <= radius + t.w / 2 + t.d);
    const clear = [...local, ...country],
      lots = [];
    if (lanes.length) clear.push(rectangle(x, z, island ? 16 : 12, island ? 24 : 20, 0));
    function place(type, u, v, yaw, w, d, detail) {
      if (Math.hypot(u - x, v - z) + Math.hypot(w, d) / 2 > radius) return false;
      const box = rectangle(u, v, w, d, yaw);
      if (
        clear.some((b) => overlap(box, b, 0.3)) ||
        lots.some((b) => overlap(box, b, b.w === 14 ? 2 : 1.4))
      )
        return false;
      for (const a of [-w / 2, 0, w / 2])
        for (const b of [-d / 2, 0, d / 2 + 1.5])
          if (!land(u + box.c * a + box.s * b, v - box.s * a + box.c * b)) return false;
      lots.push(box);
      const cottage = cottages[type] && type;
      plots.push({
        x: u,
        z: v,
        yaw,
        w,
        d,
        kind: cottage ? 'home' : type,
        cottage,
        frontage: detail,
        western: true,
        village,
      });
      return true;
    }
    for (const [type, u, v, yaw] of landmarks) {
      if (place(type, x + u, z + v, yaw, 14, 12) && island) break;
    }
    let i = Math.abs(Math.round(at[0] + at[1]));
    for (const t of [...local, ...country]) {
      const mid = (x - t.x) * t.c - (z - t.z) * t.s;
      const startCount = lots.length;
      for (const side of [-1, 1]) {
        let run = Math.max(-t.w / 2, mid - radius);
        const end = Math.min(t.w / 2, mid + radius);
        while (run + 5.6 <= end) {
          if (village === 'hamlet') {
            const capacity = 3 + (Math.abs(Math.floor(at[0])) % 4);
            if (lots.length >= capacity) return;
            if (lots.length - startCount >= capacity / 2 && side === -1) break;
          }
          // Concentrate stores and inns at the markets. Inland lanes
          // turn residential, with warehouses facing the sea channel.
          const outer =
            village === 'tarentum' && Math.hypot(t.x - x + t.c * run, t.z - z - t.s * run) > 78;
          // Use the edge of the available lot to choose a trade before fitting its footprint.
          let row = frontage;
          if (outer) row = t.x + t.c * run > x + 34 ? port : housing;
          else if (typeof frontage === 'function')
            row = frontage(t.x + t.c * run - x, t.z - t.s * run - z);
          const type = row[i++ % row.length],
            cottage = cottages[type];
          const [w, d] = cottage
            ? [cottage.w, cottage.d]
            : type === 'warehouse'
              ? [10, 9]
              : sizes[i % sizes.length];
          const pad = (t.d + d) / 2 + 0.6 + 0.15 * (i % 5);
          const along = run + w / 2;
          const u = t.x + t.c * along + t.s * pad * side,
            v = t.z - t.s * along + t.c * pad * side;
          const yaw = Math.atan2(-t.s * side, -t.c * side);
          const detail = cottage && details[type][i % details[type].length];
          const fitted = run + w <= end && place(type, u, v, yaw, w, d, detail);
          // Break up the outer rows with garden courts and woodland.
          const court =
            (village === 'tarentum' || (island && village !== 'hamlet')) &&
            Math.hypot(u - x, v - z) > (island ? radius * 0.36 : 90) &&
            i % 3 === 0;
          const garden = court ? (Math.hypot(u - x, v - z) > radius * 0.8 ? 13 : 6) : 0;
          run += fitted ? w + 1.55 + (i % 4) * 0.21 + garden : 1.5;
        }
      }
    }
  }
  return { plots, roads, trunks, build };
}

export function westTowns(arteries) {
  const { plots, roads, trunks, build } = streetPlanner(arteries, westLand);
  for (const town of towns) build(town);
  // Small farms and inns along the mapped through roads share the same
  // setbacks and building kits as the larger markets.
  for (const at of survey.hamlets) {
    const [x, z] = surveyPoint(...at);
    if (!westLand(x, z)) continue;
    const close = trunks.some(
      (t) =>
        Math.abs((x - t.x) * t.c - (z - t.z) * t.s) < t.w / 2 + 6 &&
        Math.abs((x - t.x) * t.s + (z - t.z) * t.c) < 15,
    );
    if (close)
      build({
        village: 'hamlet',
        at,
        radius: 33,
        frontage: ['loft', 'saw', 'inn', 'fruit', 'timber', 'press', 'cellar'],
      });
  }
  return { plots, roads };
}
