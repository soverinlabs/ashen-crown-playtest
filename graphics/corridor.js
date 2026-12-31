// Survey north is -Z. Keep street dimensions unchanged when moving the port.
export const scale = Math.hypot(58, 62) / 1000;
export const dx = 120 - 58 / scale,
  dz = 62 / scale - 128;
export const start = 36,
  end = start + dz,
  zMin = -110,
  zMax = 122 + dz;
export function move(x, z) {
  return z >= start ? [x + dx, z + dz] : [x, z];
}
const t = (z) => Math.min(1, Math.max(0, (z - start) / dz));
const pulse = (z, n) => Math.sin(t(z) * Math.PI * n);
export const axis = (z) =>
  -13 + 64 / 19 + dx * t(z) + 22 * pulse(z, 6) - 13 * pulse(z, 3) + 6 * pulse(z, 13);
export const west = (z) => axis(z) - axis(start) - 125 - 8 * pulse(z, 5);
export const coastX = (z) =>
  axis(z) +
  16.222222222 -
  axis(start) +
  16 * pulse(z, 5) ** 2 +
  7 * pulse(z, 14) +
  9 * smooth(1 - Math.abs(z - 534) / 24);
const lane = (z) => axis(z) - 58.738791423 + 11 * pulse(z, 7) - 7 * pulse(z, 4);
export const clusters = [150, 340, 530];
const smooth = (n) => {
  const s = Math.max(0, Math.min(1, n));
  return s * s * (3 - 2 * s);
};
export function elevation(x, z) {
  if (z <= start || z >= end) return 0;
  const d = axis(z) - x;
  return (
    smooth(Math.min(z - start, end - z) / 30) *
    smooth((Math.abs(d) - 10) / 32) *
    smooth((Math.abs(x - lane(z)) - 9) / 18) *
    smooth((Math.abs(((z + 135) % 190) - 95) - 23) / 24) *
    smooth((coastX(z) - x) / 13) *
    (2.6 + 1.4 * Math.sin(x * 0.081) + 1.2 * Math.cos(z * 0.105))
  );
}
function path(fn, width) {
  const points = [];
  for (let z = start; z < end; z += 2) points.push([fn(z), z]);
  points.push([fn(end), end]);
  return { width, points };
}
export const countryRoads = [path(axis, 6.5), path(lane, 4.6)];
export const farmPlots = [];
for (const [i, z] of clusters.entries()) {
  const x = axis(z),
    w = lane(z),
    direction = Math.atan2(axis(z + 1) - axis(z - 1), 2);
  countryRoads.push({
    width: 4,
    points: [
      [w, z],
      [(w + x) * 0.5, z + 3 - i * 3],
      [x, z],
    ],
  });
  for (const [a, b, side, kind] of [
    [lane(z - 8) - 18, z - 8, 1, 'home'],
    [lane(z + 6) - 18, z + 6, 1, i === 2 ? 'inn' : 'home'],
    [(w + x) / 2, z - 10, 0, i === 1 ? 'warehouse' : 'home'],
    [(w + x) / 2 - 6, z + 10 - i * 3, 2, 'home'],
  ])
    farmPlots.push({ x: a, z: b, yaw: (side * Math.PI) / 2, w: 7, d: 6, kind });
  for (const [s, u, kind] of [
    [1, -13, 'home'],
    [1, 0, ['store', 'inn', 'home'][i]],
    [1, 12, 'home'],
    [-1, -12, 'home'],
  ]) {
    farmPlots.push({
      x: x + Math.cos(direction) * s * 10 + Math.sin(direction) * u,
      z: z - Math.sin(direction) * s * 10 + Math.cos(direction) * u,
      yaw: direction - (s * Math.PI) / 2,
      w: 7,
      d: 6,
      kind,
    });
  }
}
