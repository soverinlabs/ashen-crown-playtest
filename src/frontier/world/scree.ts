import { dice, noise, tau } from './paint';
import { habitat, settlements, tile, type Island } from './island';

// Flush chips share a local fracture direction. Separate them from shore
// boulders, whose count and order are part of the collision grid.
export function scree(
  field: Island,
  i: number,
  j: number,
  place: (x: number, y: number, z: number, yaw: number, r: number, cold: boolean) => void,
) {
  const middle = field.sample((i + 0.5) * tile, (j + 0.5) * tile);
  if (middle < -5 || (middle < 125 && i < 10)) return;
  const random = dice(Math.imul(i, 72703) ^ Math.imul(j, 13171));
  for (let k = 0; k < 9; k++) {
    const u = (i + random()) * tile,
      v = (j + random()) * tile;
    const height = field.floor(u, v);
    const region = habitat(u, v, height);
    if (height < 2 || (region !== 'alpine' && region !== 'desert') || field.street(u, v) < 10)
      continue;
    if (
      settlements.some((site) => (u - site.x) ** 2 + (v - site.z) ** 2 < (site.span * 14 + 14) ** 2)
    )
      continue;
    const yaw = noise(u * 0.012, v * 0.012) * tau,
      cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    for (let chip = 0; chip < 5; chip++) {
      const r = (0.46 + random() * 0.48) / (1 + chip * 0.64);
      const x = u + cos * chip * 0.88 + random() * 0.76,
        z = v + sin * chip * 0.88 + random() * 0.76;
      const y = field.floor(x, z);
      if (field.street(x, z) < 6 || y < 1) continue;
      if (
        Math.abs(y - field.floor(x + r, z)) > r * 0.29 ||
        Math.abs(y - field.floor(x - r, z)) > r * 0.29 ||
        Math.abs(y - field.floor(x, z + r)) > r * 0.29 ||
        Math.abs(y - field.floor(x, z - r)) > r * 0.29
      )
        continue;
      place(x, y - 0.035 * r, z, yaw + random() * 0.61, r, region === 'alpine');
    }
  }
}
