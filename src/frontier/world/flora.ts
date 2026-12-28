import {
  CanvasTexture,
  Float32BufferAttribute,
  DoubleSide,
  InstancedMesh,
  MeshLambertNodeMaterial,
} from 'three/webgpu';
import {
  cameraPosition,
  positionWorld,
  materialColor,
  positionGeometry,
  positionLocal,
  smoothstep,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import { sunward, nightfall } from './light';
import { Carving, clock, dice, gustFront, type Point } from './paint';

const sway = { pine: 0.16, shrub: 0.065, reed: 0.14, willow: 0.19, palm: 0.12, yucca: 0.023 };

// Sample the same moving front as the valley. Height comes from the unscaled
// template, so a tall stand and a short one both stay rooted at the soil.
export function canopyWind(mat: MeshLambertNodeMaterial, kind: keyof typeof sway) {
  const p = positionLocal;
  const phase = p.x.mul(0.19).add(p.z.mul(0.28), clock.mul(1.73));
  const height = positionGeometry.y.clamp();
  const blade = kind === 'palm' || kind === 'willow' ? uv().y : height.pow2();
  const bend = phase.sin().mul(gustFront.mul(0.39).add(0.61));
  const flutter = phase.mul(2.1).add(p.z.mul(1.4)).sin();
  mat.positionNode = p.add(vec3(bend, flutter.mul(0.12), flutter.mul(0.23)).mul(blade, sway[kind]));
  // Keep the texture alpha on cutout crowns. Warm the outer growth and
  // deepen clustered stems without a second transparent layer.
  const light = smoothstep(0.04, 0.94, height);
  const tint = vec3(0.62, 0.68, 0.65).add(vec3(0.54, 0.41, 0.29).mul(light));
  if (kind === 'palm' || kind === 'willow' || kind === 'reed') {
    // Thin tips transmit a little warm light when seen into the sun.
    const ray = positionWorld.sub(cameraPosition).normalize();
    const through = smoothstep(0.56, 0.99, ray.dot(sunward)).mul(blade, nightfall.oneMinus());
    mat.colorNode = materialColor.mul(vec4(tint.add(vec3(0.37, 0.28, 0.07).mul(through)), 1));
  } else mat.colorNode = materialColor.mul(vec4(tint, 1));
}

function canopy(palm: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const brush = canvas.getContext('2d')!,
    random = dice(114);
  brush.fillStyle = '#fff';
  // With full-width UVs the painted gaps survive mipmapping. Keep the
  // central rib solid so branches can share this texture.
  brush.fillRect(palm ? 123 : 125, 0, palm ? 10 : 6, 256);
  brush.lineCap = 'round';
  if (palm) {
    for (let i = 0; i < 50; i++) {
      const t = i / 50,
        y = 250 - t * 230;
      const s = i % 2 ? 1 : -1;
      const span = (86 + random() * 38) * Math.sin((t + 0.07) * 2.88) ** 0.64;
      const fall = 18 + 14 * random() + 17 * t;
      brush.fillStyle = random() < 0.45 ? '#dadada' : '#fff';
      brush.beginPath();
      brush.moveTo(128, y + 6);
      brush.quadraticCurveTo(128 + s * span * 0.75, y - 7, 128 + s * span, y - fall);
      brush.quadraticCurveTo(128 + s * span * 0.74, y - 16, 128, y - 6);
      brush.fill();
    }
  } else {
    // Leave open sky between pendant twigs even after the first two mip levels.
    // Bake the darker interior into the leaf tint rather than a second canopy.
    for (const spread of [-109, -78, -37, -6, 31, 63, 106]) {
      const length = 239 - random() * 62 - Math.abs(spread) * 0.38;
      const x = (t: number) => 128 + spread * (1 - (1 - t) ** 5) + 7 * Math.sin(spread + t * 6) * t;
      brush.strokeStyle = '#898678';
      brush.lineWidth = 2.5;
      brush.beginPath();
      brush.moveTo(128, 256);
      for (let j = 1; j <= 12; j++) brush.lineTo(x(j / 12), 256 - (j * length) / 12);
      brush.stroke();
      const exposure = 0.62 + random() * 0.38;
      for (let j = 1; j <= 22; j++) {
        const t = (j - random() * 0.6) / 22;
        const side = j % 2 ? 1 : -1;
        const light = Math.floor((132 + random() * 125) * exposure * (1 - t * 0.28));
        brush.fillStyle = `rgb(${light},${light},${light})`;
        brush.beginPath();
        brush.ellipse(
          x(t) + side * 5,
          250 - t * length,
          3 + random() * 2.7,
          9 + random() * 7,
          -side * (0.35 + random() * 0.55),
          0,
          2 * Math.PI,
        );
        brush.fill();
      }
    }
  }
  return new CanvasTexture(canvas);
}
export function flora(kind: 'reed' | 'yucca' | 'palm' | 'willow', capacity: number) {
  const uv: number[] = [],
    joins: number[] = [];
  const c = new Carving(),
    random = dice(728);
  const radial = (a: number, r: number, h: number): Point => [Math.cos(a) * r, h, Math.sin(a) * r];
  if (kind === 'reed') {
    for (let k = 0; k < 56; k++) {
      const a = k * 2.4,
        r = random() * 1.04,
        h = 0.59 + random() * 0.85;
      c.face(
        k % 3 ? 0x829047 : 0xc8ae5f,
        radial(a - 0.13, r, 0),
        radial(a + 0.13, r, 0),
        radial(a, r + 0.13, h),
      );
      if (k % 9 === 0)
        c.beam(0x744425, radial(a, r + 0.13, h - 0.04), radial(a, r + 0.15, h + 0.12), 0.032);
    }
  } else if (kind === 'palm' || kind === 'willow') {
    // Use continuous curved strips instead of pinching each leaf into
    // a diamond. Shared edge indices give the bend a smooth normal.
    const strip = (color: number, angle: number, rows: [Point, number, number][]) => {
      const start = uv.length / 2;
      let lastV = 0;
      let previous: [Point, Point] | undefined;
      const twist = kind === 'willow' ? Math.sin(angle * 11) * 0.68 : 0;
      for (const [center, width, v] of rows) {
        const turn = angle + twist * v;
        const side = (s: number): Point => [
          center[0] - s * width * Math.sin(turn),
          center[1] + s * width * 0.16,
          center[2] + s * width * Math.cos(turn),
        ];
        const edge: [Point, Point] = [side(-1), side(1)];
        if (previous) {
          const base = uv.length / 2;
          c.face(color, previous[0], previous[1], edge[1], edge[0]);
          uv.push(0, lastV, 1, lastV, 1, v, 0, v);
          if (base > start) joins.push(base);
        }
        previous = edge;
        lastV = v;
      }
    };
    if (kind === 'palm') {
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4 + random() * 0.24;
        const age = i / 14,
          reach = 0.18 + 0.102 * Math.sin(age * 2.5) + random() * 0.055;
        const lift = 0.32 - age * 0.24,
          drop = 0.14 + age * 0.17 + random() * 0.032;
        const width = 0.044 + random() * 0.017;
        strip(
          [0x9ead50, 0x82954b, 0x527643, 0x426348, 0x65713e][Math.floor(i / 3)],
          a,
          [0, 0.25, 0.5, 0.75, 1].map((t) => [
            radial(a + 0.11 * t, reach * t, 0.96 + lift * t - drop * t * t),
            width * (0.58 + 0.42 * Math.sin(t * Math.PI)),
            t,
          ]),
        );
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4,
          r = 0.125 + random() * 0.087,
          h = 0.71 + random() * 0.15;
        const [x, , z] = radial(a, r, h);
        for (const angle of [a, a + Math.PI / 2]) {
          c.face(
            0x59432c,
            radial(angle, 0.024, 0.34),
            radial(angle, -0.024, 0.34),
            [x - Math.cos(angle) * 0.013, h, z - Math.sin(angle) * 0.013],
            [x + Math.cos(angle) * 0.013, h, z + Math.sin(angle) * 0.013],
          );
          // Anchor both ends of the branch to the zero-bend root of its leaves.
          uv.push(0.5, 0, 0.5, 0, 0.5, 0, 0.5, 0);
        }
        for (let j = 0; j < 4; j++) {
          const b = a + (j * Math.PI) / 2 + random() * 0.35;
          const reach = 0.11 + random() * 0.067,
            width = 0.071 + random() * 0.032;
          const tip = h - 0.28 - random() * 0.29;
          const point = (t: number, y: number): Point => [
            x + Math.cos(b) * reach * t,
            y,
            z + Math.sin(b) * reach * t,
          ];
          // Inward branches stay in the shadow of the outer crown.
          const tint = [0x829c51, 0x557447, 0x36533b, 0x688649][j];
          strip(tint, b, [
            [point(0, h), width * 0.32, 0],
            [point(0.57, h + 0.023 * Math.sin(7 * b)), width, 0.22],
            [point(0.96, h - 0.112), width * 1.09, 0.43],
            [point(1.08, tip), width * (0.64 + 0.2 * Math.cos(b)), 1],
          ]);
        }
      }
    }
  } else {
    for (let k = 0; k < 29; k++) {
      const a = k * 2.4,
        r = 0.16 + random() * 0.52;
      const root = radial(a, 0, 0),
        top = 0.5 + random() * 0.54;
      const tip = radial(a, r, top),
        center = radial(a, r * 0.46, top * 0.61);
      for (const s of [-1, 1]) {
        const edge = radial(a + s * 0.37, r * 0.48, center[1] - 0.08);
        const col = k % 4 ? 0x889655 : 0xc49848;
        c.face(col, root, center, edge);
        c.face(col, edge, center, tip);
      }
    }
  }
  const mat = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  const m = c.mesh(mat);
  if (uv.length) {
    const index = m.geometry.index!;
    for (const base of joins) {
      const offset = (base / 4) * 6;
      index.setX(offset, base - 1);
      index.setX(offset + 1, base - 2);
      index.setX(offset + 3, base - 1);
    }
    m.geometry.computeVertexNormals();
    m.geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    mat.map = canopy(kind === 'palm');
    mat.alphaTest = 0.36;
    mat.alphaToCoverage = true;
  }
  canopyWind(mat, kind);
  return new InstancedMesh(m.geometry, m.material, capacity);
}
