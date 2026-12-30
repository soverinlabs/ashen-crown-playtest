import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export const V = (...a) => new T.Vector3(...a);
export const oak = 0x885431,
  pine = 0xb67843,
  walnut = 0x542e1e,
  iron = 0x554f4a,
  steel = 0x94999a,
  brass = 0xd7a855,
  flax = 0xd6ac70,
  red = 0x892c21,
  paper = 0xead5a6;
const shared = new Map(),
  materials = [];
function material(kind) {
  if (materials[kind]) return materials[kind];
  const n = 512,
    b = new Uint8ClampedArray(n * n * 4);
  let seed = 119;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const lattice = Float32Array.from({ length: 65536 }, random);
  function noise(x, y, w, h) {
    x *= w;
    y *= h;
    const a = Math.floor(x),
      c = Math.floor(y);
    const u = x - a,
      v = y - c;
    const col = (i, j) => lattice[((j + h) % h) * 256 + ((i + w) % w)];
    return (
      (1 - v) * ((1 - u) * col(a, c) + u * col(a + 1, c)) +
      v * ((1 - u) * col(a, c + 1) + u * col(a + 1, c + 1))
    );
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4,
        u = x / n,
        v = y / n;
      const patch = noise(u, v, 5, 6),
        fuzz = random() - 0.5;
      let l;
      if (kind === 0) {
        const knot = Math.exp(-(((u - 0.63) * 13) ** 2 + ((v - 0.48) * 21) ** 2));
        const t = v + 0.039 * noise(u, v, 3, 4) + 0.009 * noise(u, v, 7, 18) + 0.048 * knot;
        const grain = noise(u, t, 3, 46),
          scar = noise(u, t, 7, 198);
        const pores = noise(u, t, 14, 99);
        l =
          69 +
          77 * grain +
          94 * scar +
          54 * patch +
          43 * fuzz -
          115 * knot -
          75 * (pores < 0.17) -
          75 * (scar < 0.25);
      } else if (kind === 2) {
        const weave = ((x & 3) + (y & 3)) % 4;
        l = 126 + 98 * patch + 73 * fuzz + 23 * weave + 31 * (noise(u, v, 22, 58) - 0.5);
      } else l = 133 + 97 * patch + 90 * fuzz - 91 * (noise(u, v, 112, 39) < 0.067);
      b[i] = b[i + 1] = b[i + 2] = l;
      b[i + 3] = 255;
    }
  const map = new T.DataTexture(new Uint8Array(b.buffer), n, n);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return (materials[kind] = new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    bumpMap: map,
    bumpScale: kind === 1 ? 0.0005 : 0.0018,
    metalness: kind === 1 ? 0.63 : 0,
    roughness: kind === 1 ? 0.49 : 0.86,
  }));
}
// Cache every static assembly per trade. Articulated parts remain separate.
export function part(parent, key, build) {
  if (!shared.has(key)) {
    const layers = [[], [], []];
    function add(g, c, x, y, z, axis) {
      let geometry = g.index ? g.toNonIndexed() : g;
      geometry.translate(x, y, z);
      const tint = new T.Color(c),
        p = geometry.attributes.position,
        uv = geometry.attributes.uv;
      const col = new T.Float32BufferAttribute(new Float32Array(p.count * 3), 3);
      for (let i = 0; i < p.count; i++) {
        const k = 0.99 + 0.045 * Math.sin(87 * p.getX(i) + 32 * p.getY(i) + 153 * p.getZ(i));
        col.setXYZ(i, tint.r * k, tint.g * k, tint.b * k);
        if (axis) {
          const a = axis === 1 ? p.getY(i) : p.getX(i),
            b = axis === 1 ? p.getX(i) : p.getY(i);
          uv.setXY(i, a * 1.29 + p.getZ(i) * 0.89 + y * 5, b * 2.17 + p.getZ(i) * 2.19 + x * 5);
        }
      }
      geometry.setAttribute('color', col);
      layers[
        [iron, steel, brass].includes(c)
          ? 1
          : key === 'sack' || [red, paper, flax].includes(c)
            ? 2
            : 0
      ].push(geometry);
    }
    const box = (x, y, z, w, h, d, c, rx = 0, ry = 0, rz = 0) => {
      const g =
        Math.min(w, h, d) > 0.014
          ? new RoundedBoxGeometry(w, h, d, 1, 0.003)
          : new T.BoxGeometry(w, h, d);
      add(g.rotateX(rx).rotateY(ry).rotateZ(rz), c, x, y, z, h > w ? 1 : 2);
    };
    const ball = (x, y, z, a, b, d, c) =>
      add(new T.SphereGeometry(1, 12, 8).scale(a, b, d), c, x, y, z);
    const rod = (x, y, z, a, b, d, r, c, r2 = r) => {
      const u = V(a - x, b - y, d - z);
      const g = new T.CylinderGeometry(r2, r, u.length(), 12).applyQuaternion(
        new T.Quaternion().setFromUnitVectors(V(0, 1, 0), u.normalize()),
      );
      add(g, c, (x + a) * 0.5, (y + b) * 0.5, (z + d) * 0.5);
    };
    const ring = (x, y, z, r, t, c, rx = Math.PI * 0.5, ry = 0) =>
      add(new T.TorusGeometry(r, t, 6, 24).rotateX(rx).rotateY(ry), c, x, y, z);
    const cord = (points, r, c) =>
      add(
        new T.TubeGeometry(
          new T.CatmullRomCurve3(points.map((a) => V(...a))),
          points.length * 4,
          r,
          6,
          false,
        ),
        c,
        0,
        0,
        0,
      );
    build({ box, ball, rod, ring, cord, add });
    shared.set(
      key,
      layers.map((parts) => (parts.length ? mergeGeometries(parts) : null)),
    );
  }
  const node = new T.Group();
  node.name = 'Work ' + key;
  shared.get(key).forEach((g, i) => {
    if (g) {
      const mesh = new T.Mesh(g, material(i));
      mesh.castShadow = mesh.receiveShadow = true;
      node.add(mesh);
    }
  });
  parent.add(node);
  return node;
}
export function bench(parent, h = 0.97, z = 0.565, w = 0.79) {
  const node = part(parent, 'bench', ({ box, rod, ball }) => {
    for (let i = 0; i < 4; i++)
      box(0, -0.029, i * 0.13 - 0.195, 0.79, 0.058, 0.128, [oak, pine, 0xa76838, 0x9d623b][i]);
    for (const s of [-1, 1]) {
      box(0, -0.115, s * 0.181, 0.69, 0.106, 0.048, walnut);
      for (const a of [-1, 1]) {
        box(s * 0.319, -0.515, a * 0.195, 0.066, 0.96, 0.066, oak);
        box(s * 0.319, -0.876, a * 0.195, 0.073, 0.054, 0.073, iron);
        ball(s * 0.319, 0, a * 0.195, 0.009, 0.003, 0.009, iron);
      }
      rod(s * 0.32, -0.39, -0.196, s * 0.094, -0.102, -0.196, 0.025, oak);
      box(s * 0.319, -0.697, 0, 0.047, 0.07, 0.39, walnut);
    }
    box(0, -0.649, 0, 0.667, 0.057, 0.039, oak);
  });
  node.position.set(0, h, z);
  node.scale.set(w / 0.79, h, 1);
  return node;
}
export function sack(node) {
  return part(node, 'sack', ({ add, ball, rod, ring, cord }) => {
    const g = new T.CylinderGeometry(1, 1, 1, 64, 22, true),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 0.5,
        a = Math.atan2(p.getX(i), p.getZ(i));
      const fold = 0.007 * Math.sin(8 * a + y * 1.7) + 0.004 * Math.sin(14 * a - y * 2.7);
      const r =
        0.123 +
        0.052 * Math.sin(3.22 * y) +
        fold * (0.49 + 1.4 * y * y) +
        0.007 * Math.cos(31 * y + a) * Math.sin(y * 3) -
        0.031 * Math.exp(-((y - 0.832) ** 2) * 135);
      p.setXYZ(i, r * Math.sin(a), 0.34 * y + fold * y * y, r * Math.cos(a));
    }
    g.computeVertexNormals();
    add(g, 0xb58a59, 0, 0, 0);
    for (const a of [0.2, 1.6, 3.3, 4.4]) {
      cord(
        [
          [0.126, 0.007, 0],
          [0.161, 0.081, 0],
          [0.175, 0.157, 0],
          [0.158, 0.225, 0],
          [0.107, 0.278, 0],
          [0.114, 0.335, 0],
        ].map(([r, h]) => [r * Math.sin(a), h, r * Math.cos(a)]),
        0.0027,
        0xa58152,
      );
    }
    ring(0, 0.283, 0, 0.112, 0.011, 0x725031);
    ring(0, 0.299, 0, 0.112, 0.008, flax);
    ring(0, 0.075, 0, 0.156, 0.005, red);
    ring(0, 0.093, 0, 0.163, 0.005, red);
    ball(0, 0.285, 0, 0.109, 0.026, 0.108, 0x63482b);
  });
}
export function hammer(node, metal) {
  return part(node, 'hammer' + metal, ({ box, rod, ring }) => {
    rod(0, 0, -0.095, 0, 0, 0.236, 0.019, oak, 0.015);
    for (let i = 0; i < 7; i++)
      rod(0, 0, -0.068 + i * 0.019, 0, 0, -0.055 + i * 0.019, 0.02, walnut);
    box(0, 0.008, 0.212, 0.077, 0.151, 0.07, metal ? iron : pine);
    for (const s of [-1, 1])
      box(0, 0.008 + s * 0.07, 0.212, 0.082, 0.025, 0.075, metal ? steel : iron);
  });
}
export function book(node) {
  return part(node, 'register', ({ box, rod }) => {
    box(0, 0, 0, 0.39, 0.019, 0.24, red);
    rod(0, 0.013, -0.117, 0, 0.013, 0.117, 0.018, walnut);
    for (const s of [-1, 1]) {
      box(0.095 * s, 0.023, 0, 0.177, 0.033, 0.226, paper);
      for (let i = 0; i < 9; i++)
        box(0.097 * s, 0.04, i * 0.019 - 0.081, 0.129 - (i % 4) * 0.009, 0.0008, 0.0023, walnut);
      for (const a of [-1, 1]) box(0.182 * s, 0.011, a * 0.108, 0.026, 0.008, 0.025, brass);
    }
    box(0.052, 0.042, 0.046, 0.009, 0.002, 0.18, red);
  });
}
