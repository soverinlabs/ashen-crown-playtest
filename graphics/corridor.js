// Survey north is -Z. Keep street dimensions unchanged when moving the port.
export const scale = Math.hypot(58, 62) / 700;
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
  // Narrow coastal terraces carry the full depth of the rotated houses.
  7 * smooth(1 - Math.abs(z - (clusters[0] + 11)) / 26) +
  11 * smooth(1 - Math.abs(z - (clusters[1] + 16)) / 28) +
  14 * smooth(1 - Math.abs(z - (clusters[2] + 16)) / 31);
const lane = (z) => axis(z) - 58.738791423 + 11 * pulse(z, 7) - 7 * pulse(z, 4);
export const clusters = [110, 225, 340];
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
    smooth((Math.min(...clusters.map(c => Math.abs(z-c))) - 23) / 24) *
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
// Width and depth describe the walls for rendering, camera, paths and collision.
// Each working lane has a different frontage, even at survey distance.
export const cottages = {
  fruit: {
    w: 8.8,
    d: 6.2,
    rise: 2.45,
    roof: 0x985638,
    wall: 0xefd7a1,
    tint: 0x486849,
    across: true,
    id: 10,
  },
  loft: { w: 7, d: 7.4, rise: 3.25, roof: 0x88442e, wall: 0xf1dfba, tint: 0x748344, id: 11 },
  saw: {
    w: 9.6,
    d: 6.6,
    rise: 3.45,
    roof: 0x564a3c,
    wall: 0xb99a76,
    tint: 0x79462e,
    across: true,
    id: 11,
  },
  timber: { w: 6.8, d: 7.2, rise: 4.1, roof: 0x514739, wall: 0xd9c3a3, tint: 0x475854, id: 10 },
  cellar: {
    w: 9.2,
    d: 6.4,
    rise: 2.15,
    roof: 0x994d39,
    wall: 0xdec7a8,
    tint: 0x465f74,
    across: true,
    id: 12,
  },
  press: { w: 7.4, d: 7.6, rise: 2.85, roof: 0x914536, wall: 0xedd1ab, tint: 0x803e38, id: 11 },
};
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
  const mid = (w + x) / 2;
  function plot(a, b, yaw, type, frontage) {
    const cottage = cottages[type];
    const { w, d } = cottage ?? (type === 'warehouse' ? { w: 10, d: 9 } : { w: 7.8, d: 7 });
    farmPlots.push({
      x: a,
      z: b,
      yaw,
      w,
      d,
      kind: cottage ? 'home' : type,
      cottage: cottage && type,
      frontage,
    });
  }
  // Local frontage follows the bend of the coast. Positive setback is seaward.
  function front(along, setback, turn, type, frontage) {
    plot(
      x + Math.cos(direction) * setback + Math.sin(direction) * along,
      z - Math.sin(direction) * setback + Math.cos(direction) * along,
      direction - (Math.sign(setback) * Math.PI) / 2 + turn,
      type,
      frontage,
    );
  }
  if (i === 0) {
    plot(lane(z - 8) - 17, z - 8, 1.32, 'fruit', 'vines');
    plot(lane(z + 6) - 19, z + 6, 1.92, 'loft', 'garden');
    plot(mid + 1, z - 11, 0.12, 'fruit', 'shade');
    plot(mid - 5, z + 13, 3.36, 'loft', 'shade');
    front(-13, 10, -0.22, 'loft');
    front(-1, 9, 0, 'store');
    front(11, 8.6, 0.05, 'fruit');
    front(-10, -12, 0.42, 'fruit', 'garden');
  } else if (i === 1) {
    plot(lane(z - 8) - 20, z - 8, 1.57, 'saw', 'garden');
    plot(lane(z + 6) - 18, z + 6, 1.12, 'timber', 'garden');
    plot(mid + 4, z - 12, 0, 'warehouse');
    plot(mid - 11, z + 10, Math.PI, 'saw', 'shade');
    front(-14, 10, 0, 'saw');
    front(0, 10, 0, 'inn');
    front(16, 8.4, -0.29, 'timber');
    front(-15, -10, -0.34, 'timber', 'shade');
  } else {
    plot(lane(z - 9) - 14, z - 9, 1.73, 'cellar', 'garden');
    plot(lane(z + 5) - 18, z + 5, 1.21, 'inn');
    plot(mid - 1, z - 13, 0.05, 'press', 'garden');
    plot(mid - 6, z + 8, 3.02, 'cellar', 'shade');
    front(-12, 10, -0.22, 'cellar');
    front(1, 9, 0.06, 'press');
    front(15, 8.7, 0.45, 'cellar', 'vines');
    front(-13, -11, -0.3, 'press', 'shade');
  }
}
