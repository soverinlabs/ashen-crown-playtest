// Veyra's closest street zoom uses a 4.5 m eye at 32 degrees.
// Look two degrees farther down the street than her normal walking view.
export const distance = 4.5 / Math.tan((32 * Math.PI) / 180);
export const pitch = (-(32 - 5.5 - 2) * Math.PI) / 180 + 0.052;
const focus = 4.5 + distance * Math.tan(pitch);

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
    const layer = Math.floor(y * 2);
    if (layer >= 2 && layer < 24 && Math.abs(x) < 128 && Math.abs(z) < 128) {
      const pixel = (Math.floor(1024 + z * 8) * 2048 + Math.floor(1024 + x * 8)) * 4;
      if (pixels[pixel + (layer >> 3)] & (1 << (layer % 8))) return true;
    }
    return region.blocked(x, z, y);
  };
}

// A player can fit beneath a shop canopy that intersects the raised camera.
export function eyeHeight(arm, rise, underCover = false) {
  if (underCover) return 1.68 + arm * rise;
  return focus + arm * rise + Math.max(0, 1.65 - arm) * 0.28;
}

// Trace the centre and edges of the near plane. Pull in immediately on
// obstruction. A damped return avoids snapping back out around a corner.
export function clearance(blocked, x, z, s, c, rise, aspect, underCover = false) {
  const radius = Math.min(0.45, 0.125 * aspect + 0.04);
  for (let i = 0.12; i < distance + 0.12; i += 0.06) {
    const u = x + i * s,
      v = z + i * c,
      y = eyeHeight(i, rise, underCover);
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
