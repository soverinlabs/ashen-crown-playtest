import { move } from './corridor.js';
// South Docks. Both merchants tie up port side to, with a gate amidships.
export const berths = [
  [-11, 84, 0, 4.45],
  [-26.65, 76.35, -Math.PI / 2, 5.55],
].map(([x, z, a, l]) => [...move(x, z), a, l]);
export function deckHeight(z) {
  const t = z / 15.3 + 0.5;
  return (1.84 + 0.72 * (2 * t - 1) ** 4 + 0.29 * t) * 0.83 - 1.19 * 0.17 - 1.2;
}
function level(u, length) {
  return u < -2.3
    ? (0.84 * (u + length)) / (length - 2.3)
    : deckHeight(0) + ((0.84 - deckHeight(0)) * (-u - 1)) / 1.3;
}
export function boarding(x, z) {
  for (const [a, b, angle, length] of berths) {
    const u = angle ? z - b : x - a,
      v = angle ? a - x : z - b;
    if (u < -length || u > 1.55 || v < -4.8 || v > 4.48) continue;
    if (u < -1 && Math.abs(v) < 0.54) return level(u, length);
    if (Math.abs(u) > 1.42 || (v < 0 && Math.abs(u) > 1.42 + 0.155 * v)) continue;
    if (Math.abs(u) < 0.51 && (Math.abs(v + 3.29) < 0.5 || Math.abs(v - 1.56) < 0.5)) continue;
    if ((Math.abs(v + 1.2) < 0.6 || v > 3.2) && u > -1.33 && u < 1.14) continue;
    return deckHeight(v);
  }
}
export function gangways({ bar, quad, wood, iron, hemp, flat }) {
  for (const [x, z, angle, len] of berths) {
    const point = (u, v, h = 0) => [
      angle ? x - v : x + u,
      level(u, len) + h,
      angle ? z + u : z + v,
    ];
    for (const [a, b] of [
      [-len, -2.3],
      [-2.3, -1],
    ]) {
      for (let i = 0; i < 8; i++) {
        const v = -0.8 + i * 0.2;
        quad(
          wood,
          i % 2 ? 0xb59068 : 0x9e7756,
          point(a, v),
          point(a, v + 0.194),
          point(b, v + 0.194),
          point(b, v),
          0.2,
          b - a,
        );
      }
      for (const side of [-0.76, 0.76]) {
        bar(point(a, side, -0.045), point(b, side, -0.045), 0.074, 0x785838, wood, 6);
        bar(point(a, side, 0.82), point(b, side, 0.82), 0.027, hemp, flat, 6);
        for (const u of a === -len ? [a, b] : [b]) {
          bar(point(u, side), point(u, side, 0.91), 0.052, 0x875938, wood, 6);
          bar(point(u, side, 0.76), point(u, side, 0.87), 0.059, iron, flat, 8);
        }
      }
      for (let u = a + 0.16; u < b; u += 0.36)
        bar(point(u, -0.73, 0.01), point(u, 0.73, 0.01), 0.022, 0x785838, wood, 5);
    }
  }
}
