import { eastRoad, sites, arteries } from './islandSites.js';

const [church, cloth, spring] = eastRoad;
const { abs, sin, cos } = Math;

// Follow the nearest surveyed road at each farm. Resolve its heading once,
// never during grass placement or a terrain rebuild.
function holding(id, reach, depth, width, crops) {
  const { x, z } = sites.find((s) => s.id === id);
  let dx,
    dz,
    nearest = Infinity;
  for (const { points } of arteries)
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        u = points[i][0] - a,
        v = points[i][1] - b;
      const length = Math.hypot(u, v);
      if (!length) continue;
      const along = Math.max(0, Math.min(length, ((x - a) * u + (z - b) * v) / length));
      const distance = Math.hypot(x - a - (u * along) / length, z - b - (v * along) / length);
      if (distance < nearest) {
        nearest = distance;
        dx = u / length;
        dz = v / length;
      }
    }
  return { x, z, dx, dz, reach, depth, width, crops };
}
const farms = [
  holding('grain-market', 306, 193, 49, ['grain', 'grain', null, 'grain', 'garden']),
  holding('parish-farms', 269, 166, 42, ['garden', 'grain', 'orchard', null]),
  holding('abbey-fields', 222, 149, 61, ['orchard', 'garden', 'grain', 'flowers']),
  holding('hill-church', 166, 116, 45, ['garden', null, 'orchard']),
  holding('sheep-market', 242, 177, 92, [null, null, 'grain', null]),
];

function farmField(x, z) {
  let owner,
    best = Infinity;
  for (const f of farms) {
    const u = x - f.x,
      v = z - f.z;
    if (abs(u) > f.reach + 12 || abs(v) > f.reach + 12) continue;
    const d = u * u + v * v;
    if (d < 60 * 60) return;
    if (d < best) {
      owner = f;
      best = d;
    }
  }
  if (!owner) return;
  const { x: a, z: b, dx, dz, reach, depth, width, crops } = owner;
  const along = (x - a) * dx + (z - b) * dz;
  const across = (z - b) * dx - (x - a) * dz;
  if (
    (along / reach) ** 2 + (across / depth) ** 2 >
    1 + 0.073 * sin(along * 0.08) + 0.06 * cos(across * 0.12)
  )
    return;
  // Long field strips open onto the road. Break the hedges at the cart tracks.
  const s = along + 4 * sin(across * 0.035) + 2 * cos(along * 0.041);
  const row = Math.floor(s / width);
  const edge = s - row * width;
  if (abs(across) < 8 || abs(across + sin(s * 0.048) * 3) % 107 < 6) return 'track';
  if (edge < 7) return 'hedge';
  return (
    crops[(((row + (across > 0 ? 1 : 0)) % crops.length) + crops.length) % crops.length] ??
    undefined
  );
}

// Survey pins anchor the holdings. Plant in the open ground around each
// settlement, leaving the original stands, market courts and farm tracks clear.
export function eastField(x, z) {
  if (x < -1500 && z < -640) return farmField(x, z);
  if (x < 160 || x > spring.x + 265 || z > 0 || z < spring.z - 195) return;
  const dx = x - spring.x,
    dz = z - spring.z;
  if (abs(dx) < 390 && abs(dz) < 195) {
    const a = dx - 0.37 * dz,
      b = dz + 0.37 * dx;
    if (
      (a / (a < 0 ? 375 : 245)) ** 2 + (b / 170) ** 2 < 1 + 0.09 * cos(a * 0.07) &&
      dx * dx + dz * dz > 74 ** 2
    ) {
      // Each orchard has a cart path and a break between rows for picking.
      if (abs(a) % 76 < 9 || abs(b) % 55 < 6) return 'track';
      return 'orchard';
    }
  }
  const u = x - cloth.x,
    v = z - cloth.z;
  if (abs(u) < 290 && abs(v) < 160 && u * u + v * v > 60 ** 2) {
    const a = u - 0.31 * v,
      b = v + 0.31 * u;
    if ((a / 290) ** 2 + (b / 112) ** 2 < 1 + 0.12 * sin(a * 0.09)) {
      if (abs(a) % 74 < 6 || abs(b) % 43 < 5) return 'hedge';
      return 'flowers';
    }
  }
  const a = x - church.x,
    b = z - church.z;
  if (abs(a) < 146 && abs(b) < 106 && a * a + b * b > 52 ** 2 && b > -75) {
    if (abs(a + b * 0.17) % 56 < 6 || abs(b - a * 0.17) % 38 < 6) return 'hedge';
    return 'garden';
  }
  // The small farms along the high road supply the pilgrimage route.
  if (x > 430 && x < 934 && z < -165 && abs(z + Math.min(540, 255 + (x - 476) * 0.91)) < 76) {
    if (abs(z + x * 0.41) % 56 < 7 || (x - z * 0.4) % 86 < 10) return 'hedge';
    return 'grain';
  }
}

// RGB channels blend grain, dye beds and orchards with the surrounding
// pasture. Sample the same plots for the terrain and the near grass cards.
export const planting = {
  grain: [255, 0, 0],
  flowers: [0, 255, 0],
  garden: [0, 170, 65],
  hedge: [0, 0, 225],
  orchard: [0, 0, 155],
};
