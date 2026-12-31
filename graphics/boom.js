import { dx, dz, start, end, west } from './corridor.js';
import { elevation } from './westGeo.js';
// Start at the original waterfront follow distance. Wheel back to the Veyra overview.
export const distance = 4.5 / Math.tan((32 * Math.PI) / 180);
export const pitch = -0.18;
const focus = 1.22;

export async function districtBoom(region) {
  const image = new Image();
  image.src = '/graphics-art/maps/district-camera.png';
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, 2048, 2048).data;
  canvas.width = canvas.height = 1;
  return (x, y, z) => {
    if (region.outer?.(x, z) || x < west(z) || (z > start && z < end))
      return region.blocked(x, z, y) || y < (region.height ?? elevation)(x, z) + 0.25;
    const u = x,
      v = z;
    if (z >= end) {
      x -= dx;
      z -= dz;
    }
    const layer = Math.floor(y * 2);
    if (layer >= 2 && layer < 24 && Math.abs(x) < 128 && Math.abs(z) < 128) {
      const pixel = (Math.floor(1024 + z * 8) * 2048 + Math.floor(1024 + x * 8)) * 4;
      if (pixels[pixel + (layer >> 3)] & (1 << (layer % 8))) return true;
    }
    return region.blocked(u, v, y);
  };
}

// A player can fit beneath a shop canopy that intersects the raised camera.
export function eyeHeight(arm, rise, underCover = false) {
  if (underCover) return 1.14 + arm * rise;
  return focus + arm * rise + Math.max(0, 1.65 - arm) * 0.59;
}

// Trace the centre and edges of the near plane. Pull in immediately on
// obstruction. A damped return avoids snapping back out around a corner.
export function clearance(blocked, x, z, s, c, rise, aspect, underCover = false, base = 0) {
  const radius = Math.min(0.45, 0.125 * aspect + 0.04);
  for (let i = 0.12; i < distance + 0.12; i += 0.06) {
    const u = x + i * s,
      v = z + i * c,
      y = base + eyeHeight(i, rise, underCover);
    if (
      blocked(u, y, v) ||
      blocked(u + radius * c, y, v - radius * s) ||
      blocked(u - radius * c, y, v + radius * s) ||
      blocked(u, y + 0.13, v) ||
      blocked(u, y - 0.13, v)
    )
      return Math.max(0.12, i - 0.15);
  }
  return distance;
}
