import { Group, type Object3D, MeshLambertNodeMaterial } from 'three/webgpu';
import { positionGeometry } from 'three/tsl';
import type { FrontierContext } from '../types';
import { Carving, type Point, tau } from './paint';

const oak = 0x71412a,
  cut = 0xa76a3b,
  iron = 0x393337;
const bronze = 0xbe7b37,
  gold = 0xf4c869,
  cord = 0xe6c58a;
const axle = 3.28,
  handle = 0.69;

// Blender section, measured down from the axle. Reverse the section so
// Carving winds the outside upward and the darker hollow back down.
function casting() {
  const shell = new Carving();
  const profile: [number, number][] = [
    [-0.07, 0.07],
    [-0.09, 0.18],
    [-0.12, 0.205],
    [-0.14, 0.2],
    [-0.15, 0.22],
    [-0.18, 0.22],
    [-0.19, 0.21],
    [-0.2602, 0.214],
    [-0.324, 0.2205],
    [-0.3819, 0.2297],
    [-0.4343, 0.2415],
    [-0.4817, 0.2561],
    [-0.5247, 0.2736],
    [-0.5637, 0.294],
    [-0.5993, 0.3173],
    [-0.6318, 0.3437],
    [-0.6619, 0.3733],
    [-0.69, 0.406],
    [-0.7, 0.432],
    [-0.726, 0.438],
    [-0.74, 0.417],
    [-0.736, 0.369],
    [-0.67, 0.33],
    [-0.57, 0.26],
    [-0.46, 0.21],
    [-0.22, 0.18],
    [-0.17, 0.13],
    [-0.17, 0],
  ];
  shell.at([0, 0, 0], 0, 1.18);
  for (let i = 1; i < profile.length; i++) {
    const color = i > 21 ? 0x63402a : i >= 18 || i === 5 || i === 15 ? gold : bronze;
    shell.lathe(color, 0, 0, [profile[i], profile[i - 1]], 32);
  }
  // Raised floral bosses between the two mouldings.
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    shell.lathe(
      gold,
      0.232 * Math.sin(a),
      0.232 * Math.cos(a),
      [
        [-0.455, 0],
        [-0.393, 0.034],
        [-0.335, 0],
      ],
      6,
    );
  }
  shell.at([0, 0, 0]);
  shell.block(iron, 0, 0, 0, 0.19, 0.2, 1.1);
  shell.block(cut, 0.29, 0, 0.48, 0.92, 0.113, 0.1);
  for (const x of [0, 0.15, handle]) shell.block(iron, x, 0, 0.48, 0.06, 0.15, 0.135);
  shell.block(gold, 0, 0, 0.57, 0.09, 0.09, 0.04);
  return shell;
}

function gatehouse(ctx: FrontierContext, site: Object3D, x: number, y: number, z: number) {
  const c = new Carving();
  for (const side of [-1, 1]) {
    const u = 1.01 * side;
    const foot = ctx.terrain.heightAt(x, z + u) - y;
    const post = ctx.terrain.solids?.add('stone', x, z + u, 0.32, 4 - foot);
    if (post && site !== ctx.scene)
      Object.defineProperty(post, 'active', { get: () => site.parent === ctx.scene });
    c.lathe(
      0x887767,
      u,
      0,
      [
        [foot - 0.32, 0.32],
        [foot + 0.21, 0.32],
        [foot + 0.32, 0.25],
        [foot + 0.44, 0.24],
        [foot + 0.46, 0],
      ],
      8,
    );
    c.block(oak, u, 2 + foot / 2, 0, 0.27, 4 - foot, 0.29);
    // Narrow facets and ferrules carry through both sides of the gate.
    for (const face of [-1, 1]) {
      c.block(cut, u - 0.08 * side, 2.16, face * 0.145, 0.041, 3.36, 0.01);
      c.beam(oak, [u, 3.18, face * 0.08], [side * 0.35, 3.86, face * 0.08], 0.135, 0.14);
    }
    for (const h of [foot + 0.48, foot + 0.66, 2.48, 3.19, 3.75]) {
      c.block(iron, u, h, 0, 0.31, 0.105, 0.325);
      for (const face of [-1, 1]) c.block(bronze, u, h, face * 0.168, 0.057, 0.057, 0.025);
    }
    c.block(0x952e26, u, 1.95, 0, 0.28, 0.74, 0.303);
    for (const h of [1.6, 2.3]) c.block(gold, u, h, 0, 0.29, 0.045, 0.315);
    // Alternating overlaps on each pitch, with a projecting verge.
    const point = (t: number, d: number, lift: number): Point => [
      side * 1.49 * t,
      4.62 - 0.68 * t + lift,
      d,
    ];
    for (const face of [-1, 1]) {
      c.beam(oak, [0, 4.52, face * 0.57], [1.52 * side, 3.83, face * 0.57], 0.13, 0.12);
      c.beam(cut, [0, 4.54, face * 0.636], [1.52 * side, 3.85, face * 0.636], 0.052, 0.025);
    }
    for (let i = 0; i < 7; i++) {
      const start = i / 7,
        end = (i + 1.1) / 7;
      for (let j = 0; j < 7; j++) {
        const a = (j - 3.5) * 0.19,
          b = a + 0.189;
        const p = point(start, a, 0),
          q = point(start, b, 0),
          r = point(end, b, 0.032),
          s = point(end, a, 0.032);
        const tint = [0x884334, 0xa8543e, 0x9b4936, 0xb76346][(i + 3 * j) % 4];
        c.face(tint, ...(side > 0 ? [p, q, r, s] : [s, r, q, p]));
        const low = point(end, a, -0.023),
          high = point(end, b, -0.023);
        c.face(0x723526, ...(side > 0 ? [s, r, high, low] : [low, high, r, s]));
      }
    }
  }
  c.block(oak, 0, 3.83, 0, 2.7, 0.2, 0.43);
  c.block(iron, 0, 3.58, 0, 0.16, 0.55, 0.13);
  c.block(cut, 0, 4.62, 0, 0.18, 0.1, 1.42);
  for (const face of [-1, 1]) {
    c.block(oak, 0, 3.6, face * 0.46, 0.15, 0.69, 0.13);
    c.block(iron, 0, 3.37, face * 0.46, 0.21, 0.18, 0.16);
    c.beam(oak, [0, 3.83, face * 0.46], [0, 3.83, 0], 0.14);
  }
  return c;
}

export function warningBell(ctx: FrontierContext, site: Object3D = ctx.scene) {
  const x = -132.4,
    z = 43,
    y = ctx.terrain.heightAt(x, z);
  const stage = new Group();
  stage.name = 'WarningBell';
  stage.position.set(x, y, z);
  stage.rotation.y = -Math.PI / 2;
  site.add(stage);
  const material = new MeshLambertNodeMaterial({ vertexColors: true });
  material.positionNode = positionGeometry;
  function part(name: string, shape: Carving) {
    const mesh = shape.mesh(material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    stage.add(mesh);
    return mesh;
  }
  part('BellPosts', gatehouse(ctx, site, x, y, z));
  const shell = part('BellShell', casting());
  shell.position.y = axle;
  const weight = new Carving();
  weight.lathe(
    iron,
    0,
    0,
    [
      [-0.82, 0],
      [-0.8, 0.038],
      [-0.7, 0.037],
      [-0.66, 0.103],
      [-0.59, 0.103],
      [-0.54, 0.03],
      [0, 0.025],
    ],
    12,
  );
  const clapper = part('BellClapper', weight);
  shell.add(clapper);
  clapper.position.y = -0.2;
  const pull = new Carving();
  pull.lathe(
    cord,
    0,
    0,
    [
      [-1.96, 0.038],
      [-1.92, 0.06],
      [-1.86, 0.056],
      [-1.82, 0.026],
      [0, 0.026],
    ],
    8,
  );
  pull.block(cut, 0, -1.85, 0, 0.33, 0.058, 0.06);
  for (let i = 0; i < 5; i++)
    pull.block(i % 2 ? 0x982c21 : gold, 0, -1.75 + i * 0.06, 0, 0.079, 0.061, 0.079);
  const rope = part('BellRope', pull);
  let elapsed = 0;
  function swing(ringing: boolean, dt: number) {
    elapsed = ringing ? elapsed + dt : 0;
    const phase = elapsed * 4.3;
    const angle = -0.34 * Math.sin(phase);
    shell.rotation.z = angle;
    // The clapper catches each shoulder at 0.405 radians from the shell.
    // Hold contact at the turnaround, then let the head fall back through.
    clapper.rotation.z = Math.max(-0.405, Math.min(0.405, 0.46 * Math.sin(phase)));
    rope.position.set(handle * Math.cos(angle), axle + handle * Math.sin(angle), 0.48);
    rope.rotation.z = 0.038 * Math.sin(phase);
  }
  swing(false, 0);
  return swing;
}
