import { eastRoad } from './islandSites.js';

const [church, cloth, spring] = eastRoad;
const { abs, sin, cos } = Math;

// Survey pins anchor the holdings. Plant in the open ground around each
// settlement, leaving the original stands, market courts and farm tracks clear.
export function eastField(x, z) {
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
