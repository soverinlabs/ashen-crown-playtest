import { DoubleSide, InstancedMesh } from 'three/webgpu';
import { Carving, dice } from './paint';

// One corner of a house. Grow along the side wall and turn onto the gallery
// above the windows. The width stays inside the existing stone footprint.
export function climbers(seed: number, flowers: number, side: 1 | -1) {
  const c = new Carving();
  const random = dice(seed);
  const greens = [0x354323, 0x52682e, 0x718535, 0x546431];
  for (let i = 0; i < 28; i++) {
    const front = i >= 15;
    const u = front ? 3.2 - (i - 15) * 0.19 : 3.71;
    const v = front ? 3.31 : -0.12 + i * 0.216;
    const end = 0.82 + random() * 0.1;
    const bottom = i === 13 ? -0.04 : end - 0.09 - random() * (front ? 0.19 : 0.37);
    // Scale vertical offsets for the normalized wall height. Stagger the
    // trailing tips so adjacent stems don't form a straight hedge.
    const lean = random() * 0.29 - 0.145;
    const stem = (t: number, spread: number): [number, number, number] => [
      u + (front ? lean * t + spread : 0.08),
      end + t * (bottom - end),
      v + (front ? 0.08 : lean * t + spread),
    ];
    c.face(0x403820, stem(0, 0), stem(0, 0.045), stem(1, 0.02));
    for (let j = 0; j < 8; j++) {
      const t = (j + random()) / 8;
      const [x, y, z] = stem(t, 0.02);
      const r = (0.14 + random() * 0.18) * (1 - t * 0.35);
      const a = (j % 2 ? -1 : 1) * r;
      const d = 0.03 + random() * 0.09;
      const drop = r * (0.045 + random() * 0.18);
      const dye = j === 3 && i % 3 === 1 ? flowers : greens[Math.floor(random() * 4)];
      const point = (width: number, height: number, depth: number): [number, number, number] => [
        x + (front ? width : depth),
        y + height,
        z + (front ? depth : width),
      ];
      c.shadedQuad(
        dye,
        [x, y, z],
        point(a * 0.56, r * 0.067, d),
        point(a, -drop, d * 0.73),
        point(a * 0.24, -drop - r * 0.065, d * 0.7),
        0.63,
        1.05,
      );
    }
  }
  const mesh = c.mesh();
  if (side === -1) mesh.geometry.scale(-1, 1, 1).computeVertexNormals();
  mesh.material.side = DoubleSide;
  return new InstancedMesh(mesh.geometry, mesh.material, 1024);
}
