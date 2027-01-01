import survey from '../docs/island-routes.json' with { type: 'json' };
import { surveyPoint } from './westGeo.js';
import { sites as surveySites } from './islandSites.js';
import { streetPlanner } from './westTowns.js';

// Keep rural yards outside existing districts and clear of town foundations.
export const hamlets = [];
for (const point of survey.hamlets) {
  const [x, z] = surveyPoint(...point);
  if (x >= -2800 && x <= 250 && z >= -810 && z <= 760) continue;
  if (surveySites.some((s) => Math.hypot(x - s.x, z - s.z) < (s.major ? 200 : 125))) continue;
  if (hamlets.some(([u, v]) => Math.hypot(x - u, z - v) < 80)) continue;
  hamlets.push([x, z]);
}

// All frontages use the fitted building kit. A street is [width, ...local metres].
// Keep two clear aisles across the market court for shoppers and through traffic.
const quay = ['warehouse', 'store', 'home', 'cellar', 'warehouse', 'inn', 'timber'];
const grain = ['loft', 'warehouse', 'store', 'fruit', 'home', 'inn', 'loft'];
const pasture = ['timber', 'loft', 'inn', 'home', 'store', 'saw', 'home'];
const gardens = ['fruit', 'cellar', 'home', 'press', 'store', 'loft', 'inn'];
const ridge = ['saw', 'inn', 'home', 'timber', 'cellar', 'store', 'home'];
const exchange = ['store', 'store', 'inn', 'home', 'warehouse', 'cellar', 'home'];
const abbey = ['loft', 'home', 'timber', 'cellar', 'fruit', 'home', 'inn'];

// Leave a long apron along the western beach. The warehouses face the north
// road and the houses climb inland on shorter lanes behind them.
const fishing = [
  [6, [-49, 0], [42, 0], [83, -16], [124, -14]],
  [6, [-10, -116], [0, -49], [0, 36], [9, 119]],
  [4, [-44, -102], [-47, -31], [-49, 0], [-46, 46], [-32, 103]],
  [4, [-47, -31], [34, -31], [71, -58], [111, -68]],
  [3.6, [-46, 46], [0, 36], [49, 35], [107, 15]],
  [4, [-38, 78], [48, 70], [90, 80]],
  [3.6, [34, -31], [42, 0], [49, 35], [48, 70], [31, 112]],
  [3.5, [71, -58], [83, -16], [86, 23], [90, 80]],
  [3.8, [34, -31], [24, -83], [-10, -116]],
  [3.4, [-45, -78], [24, -83], [85, -93]],
];

// Mining streets follow switchbacks. Short cuts link the weigh house to the yards.
const mining = [
  [5.5, [-124, -28], [-42, 0], [36, 0], [98, -34]],
  [6, [-49, -97], [-11, -58], [0, -22], [0, 27], [31, 74], [76, 96]],
  [4.6, [-124, -28], [-104, -61], [-11, -58], [41, -76], [73, -109]],
  [3.5, [-42, 0], [-60, -61]],
  [4.2, [41, -76], [36, 0], [64, 30], [119, 38]],
  [3.7, [-112, 49], [-56, 36], [0, 27], [64, 30], [98, -34]],
  [3.1, [-42, 0], [-56, 36], [-49, 81], [-78, 99]],
  [4, [119, 38], [93, 70], [31, 74], [-49, 81]],
  [3.1, [-104, -61], [-49, -97], [10, -115], [41, -76]],
  [3.8, [-49, 81], [2, 122], [31, 74]],
];

// The main approaches keep their surveyed bends. Local lanes meet those roads
// rather than crossing every town at the same angle. Coordinates are local metres.
const lodging = ['inn', 'home', 'store', 'inn', 'timber', 'home', 'loft'];
const clothHouses = ['store', 'timber', 'home', 'loft', 'store', 'timber'];
const clothYards = ['warehouse', 'loft', 'store', 'warehouse', 'timber'];
const pressing = ['press', 'cellar', 'fruit', 'press', 'loft', 'cellar', 'home'];
const east = {
  'riverside-church': {
    // Two passages from the Aulon road serve the church and pilgrims’ lodgings.
    // Narrow footpaths descend through the gardens behind the guest houses.
    frontage: (x, z) => (z < 14 ? lodging : abbey),
    landmarks: [['church', -18, -11, 0]],
    streets: [
      [4.5, [-39, -32], [-38, 0], [29, 0], [54, 12]],
      [4.5, [0, -29], [0, 24], [-12, 52]],
      [3.4, [22, -29], [29, 0], [24, 32], [7, 57]],
      [3.2, [-38, 0], [-62, -10], [-58, -42]],
      [3, [-38, 0], [-50, 26], [-12, 52], [7, 57]],
      [3.1, [-50, 26], [0, 24], [24, 32], [54, 12], [55, -40]],
      [3, [-22, -28], [-24, -57], [21, -53], [55, -40]],
    ],
  },
  'cloth-market': {
    // The cloth hall faces the road to the shipyards. Freight yards line that
    // approach and the weavers work along narrower streets behind the hall.
    frontage: (x, z) => (x > 29 ? clothYards : z > 16 || z < -22 ? clothHouses : exchange),
    landmarks: [['hall', 18, 13.5, Math.PI]],
    streets: [
      [5.2, [-36, -5], [-15, 0], [55, 0]],
      [4.4, [-5, -52], [0, -15], [0, 15], [7, 51]],
      [4.2, [-3, 4], [4, -9]],
      [3.3, [-57, -36], [-29, -30], [-5, -52], [30, -33], [56, -27], [55, 0]],
      [3, [-29, -30], [-36, -5], [-42, 19], [-21, 50]],
      [3.4, [-42, 19], [-9, 22], [30, 24], [55, 0]],
      [3.2, [-21, 50], [7, 51], [35, 43], [30, 24], [31, 0], [30, -33]],
    ],
  },
  epidaurus: {
    // Orchard carts arrive from the southwest. Fruit presses and cellars face
    // the loading streets. A second, quieter route runs past the church.
    frontage: (x, z) =>
      x < -22 && z > -22 ? pressing : Math.hypot(x, z) < 48 ? exchange : gardens,
    landmarks: [['church', 12, 21, -Math.PI / 2]],
    streets: [
      [5.2, [-122, 20], [-63, 0], [46, 0], [112, 28]],
      [4.6, [-32, -119], [-27, -70], [0, -30], [0, 40], [26, 111]],
      [4.3, [-121, 64], [-98, 17], [-93, -40], [-68, -86], [-27, -70]],
      [3.5, [-93, -40], [-44, -32], [0, -30], [15, -25], [53, -37], [115, -23]],
      [3.3, [-27, -70], [-44, -32], [-35, 0], [-42, 22], [-30, 76], [-49, 112]],
      [4.1, [-121, 64], [-84, 69], [-30, 76], [13, 77], [65, 66], [112, 28]],
      [3.4, [-84, 69], [-68, 36], [0, 40], [42, 37], [84, 8], [115, -23]],
      [3.2, [65, 66], [42, 37], [46, 0], [53, -37], [38, -94]],
      [3.4, [18, -63], [67, -71], [104, -72], [115, -23]],
      [3, [-68, -86], [-32, -119], [25, -80]],
      [3, [-84, 69], [-49, 112], [26, 111], [65, 66]],
      [4, [-6, 3], [0, 0]],
      [4, [0, -14], [9, -14]],
      [3.3, [-68, -86], [-69, -36], [-63, 0], [-68, 36]],
      [3.1, [67, -71], [78, -32], [84, 8], [97, 39]],
    ],
  },
};

// The caravan terminus has two wide freight lanes joined by loading courts.
// Lodging and workshops sit in narrower alleys off those courts.
// The northwest road carries hides and salt. Its large storage doors give
// way to the cloth shops on the main crossing, then private terrace lanes.
const freight = ['warehouse', 'home', 'warehouse', 'store', 'warehouse', 'inn'];
const merchant = ['inn', 'store', 'store', 'home', 'store', 'inn', 'store'];
const quarter = ['home', 'home', 'inn', 'home', 'store', 'home'];
function caravanTrade(x, z) {
  if (z < -52 || (x < -68 && z < 30)) return freight;
  return Math.abs(x) < 13 || Math.abs(z) < 12 || Math.hypot(x, z) < 42 ? merchant : quarter;
}
const caravan = [
  [7, [-125, -7], [-67, 0], [60, 0], [121, -31]],
  [6, [13, -121], [0, -45], [0, 52], [44, 117]],
  [6.5, [-99, -68], [-67, -46], [0, -45], [66, -43], [121, -31]],
  [5, [-67, -46], [-67, 0], [-54, 46], [0, 52], [64, 46], [114, 36]],
  [4.6, [66, -43], [60, 0], [64, 46], [87, 85]],
  [3.5, [-54, 46], [-44, 91], [30, 96], [87, 85]],
  [3.2, [-67, -46], [-39, -99], [9, -92], [85, -84]],
  [3.3, [-54, 46], [-104, 45], [-125, -7]],
  [3.2, [114, 36], [91, -16], [85, -84]],
  [3.4, [-104, 45], [-44, 91]],
  [3, [-99, -68], [-103, -32], [-92, -3], [-86, 24], [-54, 46]],
  [3.6, [-39, -99], [-30, -45], [-35, 0], [-25, 49], [-30, 92]],
  [3.1, [-67, 0], [-54, 22], [0, 25], [34, 22], [64, 46]],
  [3, [9, -92], [46, -65], [37, -44], [29, 0], [34, 22], [25, 49], [30, 96]],
  [3.1, [46, -65], [85, -84], [105, -58], [121, -31]],
  [3, [64, 46], [74, 15], [114, 36]],
  [3.2, [0, 52], [13, 71], [65, 66], [87, 85]],
  [3, [-54, 46], [-15, 71], [13, 71]],
  [3, [13, -121], [56, -113], [85, -84]],
];

const ports = [
  [4.7, [-47, 0], [-47, -35], [0, -39], [42, -35], [47, 0]],
  [3.5, [-47, 0], [-39, 37], [0, 39], [41, 35], [47, 0]],
  [4, [21, -37], [22, 0], [22, 37]],
];
const slope = [
  [3.6, [-47, 0], [-32, 38], [0, 39], [39, 25], [47, 0]],
  [4, [-30, 0], [-47, -28], [0, -39], [29, -56]],
  [3.1, [26, 0], [41, -31], [29, -56]],
];
const farm = [
  [3.8, [0, 39], [32, 47], [47, 0], [39, -39], [0, -39]],
  [3.4, [-47, 0], [-29, -42], [0, -39]],
  [3.1, [-47, 0], [-54, 25], [-19, 46], [0, 39]],
];
const courts = [
  [4, [-47, 0], [-51, -35], [0, -39], [34, -45], [47, 0]],
  [3.2, [-47, 0], [-29, 32], [0, 39], [46, 30], [47, 0]],
  [3.2, [-29, 32], [-23, 0], [-25, -37]],
];
const profiles = {
  Naupactos: [quay, fishing, 'hall'],
  Orestis: [ridge, mining, 'hall'],
  Sabratha: [caravanTrade, caravan, 'hall'],
  'Salt pans': [quay, farm],
  'Grain market': [grain, courts, 'hall'],
  'North pass': [ridge, slope],
  'Beacon hill': [ridge, courts, 'church'],
  'West landing': [quay, ports],
  'Hill church': [abbey, slope, 'church'],
  'Parish farms': [gardens, farm],
  Shipyards: [['timber', 'warehouse', 'saw', 'store', 'inn'], ports],
  'Horse market': [
    pasture,
    [
      [5, [-47, 0], [-49, 32], [0, 39], [46, 30], [47, 0]],
      [4, [-47, 0], [-23, -51], [0, -39], [21, -47], [47, 0]],
      [3.6, [21, -47], [25, 0], [25, 33]],
    ],
  ],
  'Ferry port': [quay, ports, 'hall'],
  'Sheep market': [pasture, slope],
  'Salt warehouses': [
    quay,
    [
      [5, [-47, 0], [-52, 34], [0, 39], [46, 41], [47, 0]],
      [5, [-47, 0], [-34, -32], [0, -39], [42, -39], [47, 0]],
      [4, [42, -39], [24, 0], [24, 40]],
    ],
  ],
  'Abbey fields': [abbey, farm, 'church'],
};

// Rear lanes meet the ends of the surveyed streets, before the lots are fitted.
// Long service lanes behind the market plots follow Wigan's Mather map.
// Sabratha uses the branching residential alleys of the Tunis medina instead.
const backLanes = {
  naupactos: [
    [3.6, [-44, -102], [-74, -86], [-83, -34], [-81, 8], [-70, 61], [-32, 103]],
    [3, [-47, -31], [-83, -34], [-113, -23]],
    [3.1, [-49, 0], [-81, 8], [-108, 19], [-101, 48], [-70, 61], [-46, 46]],
    [3.2, [-32, 103], [9, 119], [31, 112], [90, 80]],
    [3, [111, -68], [124, -14], [107, 15]],
  ],
  orestis: [
    [3.3, [-112, 49], [-119, 15], [-85, 21], [-42, 0]],
    [3.1, [-78, 99], [-101, 72], [-83, 42], [-112, 49]],
    [3.2, [73, -109], [86, -75], [63, -43], [36, 0]],
    [3.5, [41, -76], [86, -75], [98, -34], [125, -12], [119, 38]],
    [3, [-11, -58], [6, -82], [41, -76]],
  ],
  epidaurus: [
    [3, [-32, -119], [16, -125], [58, -107], [67, -71]],
    [3.1, [18, -63], [16, -125]],
    [3.2, [-121, 64], [-129, 10], [-115, -59], [-68, -86]],
    [3, [112, 28], [98, 73], [56, 105], [26, 111]],
    [2.9, [-30, 76], [-4, 103], [26, 111]],
  ],
  sabratha: [
    [3.1, [114, 36], [128, 11], [121, -31]],
    [2.7, [114, 36], [102, 59], [78, 57]],
    [3, [-44, 91], [-37, 115], [-8, 126], [44, 117]],
    [2.8, [-8, 126], [2, 108], [-14, 105]],
    [2.9, [-104, 45], [-94, 76], [-63, 103], [-44, 91]],
    [2.8, [13, -121], [-24, -128], [-39, -99]],
    [2.8, [87, 85], [61, 108], [44, 117]],
  ],
  'salt-pans': [
    [3.7, [47, 0], [65, -13], [59, -35], [21, -59], [0, -39]],
    [3.5, [-47, 0], [-64, 19], [-35, 56], [0, 39]],
  ],
  'grain-market': [[3.9, [-47, 0], [-62, 26], [-24, 57], [14, 62], [47, 38], [47, 0]]],
  'north-pass': [[3, [0, 39], [-16, 64], [-47, 42], [-62, 14], [-47, 0]]],
  'beacon-hill': [
    [3.1, [0, -39], [-21, -62], [-54, -37], [-61, -7], [-47, 0]],
    [3, [47, 0], [65, 13], [42, 49], [0, 39]],
  ],
  'west-landing': [
    [3.4, [-47, 0], [-61, -24], [-28, -60], [11, -63], [0, -39]],
    [3, [-47, 0], [-64, 21], [-32, 54], [-7, 59], [0, 39]],
  ],
  'hill-church': [
    [2.9, [0, -39], [8, -63], [45, -48], [64, -16], [47, 0]],
    [2.8, [-47, 0], [-65, -11], [-47, -46], [0, -39]],
  ],
  'parish-farms': [[3.3, [0, 39], [13, 63], [46, 43], [63, 10], [47, 0]]],
  'cloth-market': [
    [3, [-57, -36], [-24, -58], [11, -66], [43, -50], [56, -27]],
    [3.2, [-57, -36], [-65, 12], [-40, 49], [-21, 50]],
  ],
  shipyards: [[4, [0, 39], [19, 64], [53, 41], [66, 9], [47, 0]]],
  'horse-market': [[3.3, [-47, 0], [-65, 9], [-49, 45], [0, 63], [0, 39]]],
  'ferry-port': [[3.6, [0, -39], [12, -64], [46, -48], [66, -12], [47, 0]]],
  'riverside-church': [
    [2.9, [-58, -42], [-24, -57]],
    [3, [7, 57], [43, 47], [54, 12]],
  ],
  'sheep-market': [[3, [47, 0], [61, 21], [32, 58], [-7, 64], [0, 39]]],
  'salt-warehouses': [[3.8, [0, 39], [-23, 58], [-58, 29], [-64, -14], [-47, 0]]],
  'abbey-fields': [
    [3, [-47, 0], [-59, -22], [-35, -54], [-4, -66], [0, -39]],
    [3.1, [47, 0], [61, -29], [35, -50], [0, -39]],
  ],
};

// A roadside holding supplies the closest market, even across a survey boundary.
function ruralFrontage([x, z]) {
  let nearest,
    distance = Infinity;
  for (const site of surveySites) {
    const d = Math.hypot(x - site.x, z - site.z);
    if (d < distance) {
      distance = d;
      nearest = site;
    }
  }
  if (nearest.id === 'sabratha') return quarter;
  if (nearest.id === 'epidaurus') return pressing;
  if (nearest.id === 'cloth-market') return clothHouses;
  return profiles[nearest.name]?.[0] ?? abbey;
}

// Keep the four outer lane junctions connected. Where carts share a road,
// bring the smaller approach into it before the reserved market court.
// A gap across the court is deliberate where traffic changes direction.
const approaches = {
  'salt-pans': [
    [5, [-47, 0], [-21, 9], [0, 0], [27, -9], [47, 0]],
    [3.6, [0, -39], [13, -21], [27, -9]],
    [4, [0, 39], [-9, 23], [-21, 9]],
  ],
  'grain-market': [
    [6.2, [-47, 0], [-16, 0], [23, 0], [47, 0]],
    [4.8, [0, -39], [-14, -26], [-16, 0]],
    [4, [0, 39], [8, 19], [23, 0]],
  ],
  'north-pass': [
    [4.6, [0, -39], [15, -22], [0, 0], [-17, 17], [0, 39]],
    [3.7, [-47, 0], [-26, 0], [-17, 17]],
    [3.7, [47, 0], [30, 0], [15, -22]],
    [3, [-12, 0], [12, 0]],
  ],
  'beacon-hill': [
    [4, [-47, 0], [-23, 0], [0, 0], [20, 14], [47, 0]],
    [3.6, [0, -39], [-8, -18], [0, 0]],
    [3.2, [0, 39], [20, 14]],
  ],
  'west-landing': [
    [6, [-47, 0], [-15, -3], [0, 0], [22, 0], [47, 0]],
    [4, [0, -39], [-15, -3], [0, 39]],
  ],
  'hill-church': [
    [3.7, [-47, 0], [-30, 0], [-12, -17], [0, -39]],
    [4.4, [-12, -17], [0, 0], [26, 0], [47, 0]],
    [3.1, [0, 39], [11, 19], [26, 0]],
  ],
  'parish-farms': [
    [4.4, [0, -39], [0, -12], [0, 13], [14, 29], [0, 39]],
    [3.8, [-47, 0], [-27, -14], [0, -12]],
    [4, [47, 0], [25, 13], [0, 13]],
    [3, [-12, 0], [12, 0]],
  ],
  shipyards: [
    [6, [-47, 0], [-22, 0], [0, 0], [18, -6], [47, 0]],
    [5, [0, -39], [18, -6], [19, 20], [0, 39]],
  ],
  'horse-market': [
    [5.5, [-47, 0], [-25, 0], [12, 0], [24, 9], [47, 0]],
    [4.2, [0, -39], [16, -27], [24, 9], [0, 39]],
  ],
  'ferry-port': [
    [5.5, [-47, 0], [-19, 11], [-12, 0], [22, 0], [47, 0]],
    [4.3, [0, -39], [-13, -21], [0, 0]],
    [3.7, [0, 39], [-19, 11]],
  ],
  'sheep-market': [
    [4.7, [-47, 0], [-30, 0], [-6, 11], [26, 0], [47, 0]],
    [3.5, [0, -39], [-12, -25], [-30, 0]],
    [4, [0, 39], [-6, 11], [0, 0]],
    [3, [-12, 0], [12, 0]],
  ],
  'salt-warehouses': [
    [5.7, [0, -39], [0, -14], [0, 14], [0, 39]],
    [4.8, [-47, 0], [-28, 15], [0, 14]],
    [5, [47, 0], [24, 0], [0, -14]],
    [3, [-12, 0], [12, 0]],
  ],
  'abbey-fields': [
    [3.6, [-47, 0], [-23, -13], [0, 0], [22, -14], [47, 0]],
    [3.1, [0, -39], [22, -14]],
    [4.1, [0, 39], [-11, 26], [0, 0]],
  ],
};

// Paving inside the reserved trade strip. Each row gives the four corner
// depths from the centre, clockwise from NW. Leave livestock and farm yards
// as beaten earth, with stone crossings where approach roads overlap.
const yards = {
  naupactos: ['#df0', 8, 11, 8, 9],
  orestis: ['#8f0', 10, 7, 10, 8],
  epidaurus: ['#af0', 8, 9, 7, 11],
  sabratha: ['#ff0', 10, 10, 10, 10],
  'salt-pans': ['#6f0', 7, 10, 9, 8],
  'grain-market': ['#cf0', 11, 8, 8, 10],
  'north-pass': ['#7f0', 8, 10, 7, 9],
  'beacon-hill': ['#6f0', 9, 7, 10, 8],
  'west-landing': ['#cf0', 7, 11, 9, 8],
  'hill-church': ['#ff0', 9, 9, 7, 11],
  'parish-farms': ['#3f0', 7, 9, 8, 10],
  'cloth-market': ['#ff0', 10, 8, 11, 7],
  shipyards: ['#9f0', 11, 8, 9, 9],
  'horse-market': ['#2f0', 8, 8, 11, 9],
  'ferry-port': ['#bf0', 10, 8, 7, 10],
  'riverside-church': ['#ef0', 8, 11, 9, 8],
  'sheep-market': ['#2f0', 10, 8, 8, 10],
  'salt-warehouses': ['#af0', 9, 10, 10, 8],
  'abbey-fields': ['#4f0', 9, 7, 11, 7],
};

export function islandTowns(sites, height, arteries = []) {
  const { plots, roads, build } = streetPlanner(arteries, (x, z) => Math.abs(height(x, z)) < 0.08);
  const markets = [];
  for (const site of sites) {
    const { x, z, name, id, major } = site;
    const [frontage, lanes, landmark] = profiles[name] ?? [exchange, courts];
    const streets = major
      ? lanes
      : [
          ...(approaches[id] ?? []),
          ...lanes.map(([width, ...points]) => [
            width,
            ...points.map(([a, b]) => [
              (Math.round(x) % 2 ? -1 : 1) * a,
              (Math.round(z) % 2 ? -1 : 1) * b,
            ]),
          ]),
        ];
    build({
      village: id,
      yard: yards[id],
      at: [x, z],
      radius: major ? 151 : 80,
      island: true,
      frontage,
      // Prefer the market frontage, then the opposite bank if a trunk road cuts through.
      landmarks: landmark
        ? [18, 28, 41].flatMap((offset) => [
            [landmark, -offset, -11, 0],
            [landmark, offset, 11, Math.PI],
            [landmark, -offset, 11, Math.PI],
            [landmark, offset, -11, 0],
          ])
        : [],
      ...east[id],
      streets: [...(east[id]?.streets ?? streets), ...(backLanes[id] ?? [])],
    });
    markets.push({ x, z, name, site });
  }
  for (const at of hamlets) {
    if (Math.abs(height(...at)) > 0.08) continue;
    build({
      at,
      village: 'hamlet',
      radius: 33,
      island: true,
      frontage: ruralFrontage(at),
    });
  }
  for (const row of [...plots, ...roads]) row.island = true;
  return { plots, roads, markets };
}
