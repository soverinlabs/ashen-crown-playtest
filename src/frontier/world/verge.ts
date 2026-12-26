import { distanceTo } from './district';
import { habitat, settlements, type Island } from './island';
import { dice, noise } from './paint';

export const patchSize = 20;

// Keep the authored valley intact. Its north/south grid starts at -192.
export function verge(
  field: Pick<Island, 'street'>,
  height: (x: number, z: number) => number,
  east: number,
  north: number,
  budget: number,
  plant: (x: number, y: number, z: number, h: number, yaw: number, shade: number) => void,
) {
  const sites = settlements.filter(
    (s) => Math.abs(s.x - east - 10) < 155 && Math.abs(s.z - north - 10) < 155,
  );
  // Follow actual frontages and yards instead of clearing a disc around every town.
  const lanes = sites
    .flatMap((s) => s.lanes)
    .filter((l) => distanceTo([l], east + 10, north + 10, 32) < 31);
  const random = dice(Math.imul(east, 78217) ^ Math.imul(north, 13997) ^ 0x36c7);
  for (let i = 0; i < budget; i++) {
    const x = east + random() * patchSize,
      z = north + random() * patchSize;
    if (Math.abs(x) < 320 && z >= -192 && z < 208) continue;
    if (
      distanceTo(lanes, x, z, 17) < 16 ||
      sites.some(
        (s) =>
          (s.x - x) ** 2 + (s.z - z) ** 2 < 15 ** 2 ||
          (s.fort && Math.max(Math.abs(s.fort.x - x), Math.abs(s.fort.z - z)) < 23),
      )
    )
      continue;
    const y = height(x, z);
    if (y < 0.6 || y >= 213 || field.street(x, z) < 5.4) continue;
    const region = habitat(x, z, y);
    const growth = noise(x * 0.23, z * 0.23);
    const dry = region === 'desert';
    if (
      growth < (dry ? 0.71 : 0.25) ||
      Math.abs(height(x + 0.48, z) - y) > 0.3 ||
      Math.abs(height(x, z + 0.48) - y) > 0.3
    )
      continue;
    const h = (dry ? 0.46 : 1) * (0.17 + growth * growth * 1.1) * (0.74 + random() * 0.55);
    plant(x, y, z, h, random() * 6.28, 0.54 + random() * 0.6);
  }
}
