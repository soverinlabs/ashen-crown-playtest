// Ground plan follows the survey north-up. East is +X, south is +Z.
// The quays project out of the shoreline. The same footprints drive collision and the map.
export const shore = [
  [-160, 126],
  [-97, 106],
  [-73, 91],
  [-26, 91],
  [-23, 80],
  [-20, 54],
  [-14, 39],
  [-4, 31],
  [13, 26],
  [23, 15],
  [26, 4],
  [38, -5],
  [47, -9],
  [60, -36],
  [102, -36],
  [115, -47],
  [145, -69],
];
export function coast(z) {
  for (let i = 1; i < shore.length; i++) {
    const [v, x] = shore[i],
      [u, a] = shore[i - 1];
    if (z <= v) return a + ((x - a) * (z - u)) / (v - u);
  }
  return -69;
}
export const piers = [
  [91, -61, 14, 5],
  [91, -42, 11, 4],
  [-36, 69, 18, 5],
  [-36, 84, 22, 6],
  [-36, 98, 13, 4],
];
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
  const road = (width, ...points) => roads.push({ width, points });
  const lot = (x, z, yaw, kind = 'home', w = 7, d = 7) => {
    const p = { x, z, yaw, w, d, kind };
    plots.push(p);
    if (kind === 'gate') {
      for (const dir of [-1, 1]) obstacles.push({ ...p, x: x + dir * 5.1, w: 5.8 });
    } else obstacles.push(p);
  };
  const S = 0,
    W = -Math.PI / 2,
    N = Math.PI,
    E = Math.PI / 2;
  // Aulon. Bridge market, civic square, church close and the landing.
  road(
    7,
    [42, -106],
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
  road(6, [-25, -44], [89, -44]);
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
  road(4, [12, -86], [67, -86]);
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
  row([3, 20, 32, 51, 60, 75], -94, S);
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

  // Aulon’s north row backs onto the edge of town. The inner lane links
  // both ends to the church road without cutting through the grain fields.
  road(3, [12, -86], [12, -99.5], [79, -99.5], [83, -94], [84, -87]);
  road(3, [67, -92], [67, -99.5]);
  row([6, 15, 24, 33, 51, 61, 71], -105, S);
  road(3, [-29, -72], [-29, -99.5], [12, -99.5]);
  row([-32, -22, -13, -4], -105, S);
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
  function land(x, z) {
    return (
      x >= -125 &&
      z >= -110 &&
      z <= 122 &&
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
    return land(x, z) && !nearby(x, z)?.some((o) => inside(o, x, z, o.kind ? 0.56 : 0.31));
  }
  function blocked(x, z, y) {
    return nearby(x, z)?.some((o) => (o.kind || y < 2.8) && inside(o, x, z, 0.16)) ?? false;
  }
  return { plots, roads, obstacles, open, coast, land, blocked, index };
}
