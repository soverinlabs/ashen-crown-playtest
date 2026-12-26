import type { trades } from '../../sim/trades';
import type { Carving } from './paint';

// A gilded trade mark hangs from the lintel, inside the gallery's collision plane.
// The window stock and finished-work rack below it stay unobstructed.
export function workshopSign(c: Carving, kind: (typeof trades)[number]) {
  const gilt = 0xffcb68,
    ivory = 0xffe9ac;
  c.at([0, 5.45, 3.37]);
  for (const x of [-0.59, 0.59]) c.block(0x513121, x, 0.71, -0.08, 0.095, 0.29, 0.23);
  c.block(0x683922, 0, 0, 0, 1.85, 1.28, 0.16);
  c.block(0xcd8835, 0, 0, 0.086, 1.78, 1.21, 0.026);
  c.block(0x202c30, 0, 0, 0.102, 1.67, 1.1, 0.02);
  const line = (a: number, b: number, d: number, e: number, w: number, ink = gilt) => {
    const k = (w * 0.5) / Math.hypot(a - d, b - e),
      x = (b - e) * k,
      y = (d - a) * k;
    const z = ink === gilt ? 0.13 : 0.15;
    c.face(ink, [a - x, b - y, z], [d - x, e - y, z], [d + x, e + y, z], [a + x, b + y, z]);
  };
  switch (kind) {
    case 'nets':
      c.face(
        gilt,
        [-0.41, -0.41, 0.13],
        [0.38, -0.41, 0.13],
        [0.69, -0.1, 0.13],
        [-0.69, -0.1, 0.13],
      );
      c.face(ivory, [-0.45, -0.02, 0.15], [0.05, -0.02, 0.15], [0.05, 0.47, 0.15]);
      c.face(gilt, [0.13, -0.02, 0.13], [0.53, -0.02, 0.13], [0.13, 0.39, 0.13]);
      break;
    case 'kiln':
      for (const y of [-0.29, 0.29])
        for (const x of [-0.33, 0.33]) line(x - 0.29, y, x + 0.29, y, 0.21);
      for (const x of [-0.46, 0, 0.46]) line(x - 0.19, 0, x + 0.19, 0, 0.2, ivory);
      break;
    case 'forge':
      line(-0.39, -0.4, 0.21, 0.28, 0.14);
      line(-0.02, 0.42, 0.5, -0.02, 0.31, ivory);
      break;
    case 'hoist':
      for (const y of [-0.28, 0, 0.28]) line(-0.64, y, 0.64, y, 0.19);
      for (const x of [-0.39, 0.39]) line(x, -0.43, x, 0.43, 0.1, ivory);
      break;
    case 'vine':
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 3 - j; i++) {
          const x = (i - 1 + j / 2) * 0.29,
            y = 0.13 - j * 0.24;
          line(x - 0.08, y - 0.08, x + 0.08, y + 0.08, 0.2);
        }
      line(-0.36, 0.41, -0.05, 0.33, 0.14, ivory);
      line(0.06, 0.33, 0.37, 0.41, 0.14, ivory);
      break;
    case 'cloth':
      for (const y of [-0.36, 0.36]) line(-0.47, y, 0.47, y, 0.11, ivory);
      for (let i = -1; i <= 1; i++) line(-0.33, i * 0.175 - 0.06, 0.33, i * 0.175 + 0.06, 0.127);
      break;
    case 'grain':
      line(0, -0.47, 0, 0.34, 0.07, ivory);
      for (const s of [-1, 1])
        for (const y of [-0.24, 0, 0.24]) line(0.06 * s, y, 0.34 * s, y + 0.17, 0.135);
      break;
    case 'salt':
      for (const s of [-1, 1]) {
        line(s * 0.42, -0.09, s * 0.57, 0.27, 0.2, ivory);
        line(0, -0.45, s * 0.69, -0.32, 0.11);
      }
      line(0, -0.15, 0, 0.43, 0.33, ivory);
  }
  c.at([0, 0, 0]);
}
