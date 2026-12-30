import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

let shared;
function materials() {
  // Fine pores, grain following two knots, dark growth rings and rubbed edges.
  // The timber tint and grain offset vary per board, even after merging.
  const W = 512,
    H = 256,
    data = new Uint8ClampedArray(W * H * 4);
  let seed = 3847;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const u = i / W,
        v = j / H,
        a = u * 2 * Math.PI,
        b = v * 2 * Math.PI;
      const k = (u - 0.34) ** 2 * 220 + (v - 0.52) ** 2 * 128;
      const l = (u - 0.8) ** 2 * 380 + (v - 0.26) ** 2 * 270;
      const swirl = 9 * (v - 0.52) * Math.exp(-k) + 12 * (v - 0.26) * Math.exp(-l);
      const grain =
        b +
        swirl +
        0.026 * Math.sin(a + b * 2) +
        0.009 * Math.cos(2 * a - b * 7) +
        0.002 * Math.sin(a * 7 + b * 15);
      const rings = Math.cos(grain * 19 + 1.72 * Math.sin(7 * grain));
      const line = Math.sin(grain * 74 + 0.6 * Math.cos(19 * grain) + Math.sin(a * 2) * 0.34);
      const pit = rand() < 0.023 ? -67 : 0;
      const dark = 50 * Math.exp(-11 * k) + 41 * Math.exp(-8 * l) + 51 * Math.max(0, rings) ** 8;
      const shade = 175 + 14 * Math.cos(grain * 4) + 13 * line + pit + 29 * (rand() - 0.5) - dark;
      const n = (j * W + i) * 4;
      data[n] = shade + 8;
      data[n + 1] = shade;
      data[n + 2] = shade - 5;
      data[n + 3] = 255;
    }
  const grain = new T.DataTexture(new Uint8Array(data.buffer), W, H);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.generateMipmaps = true;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.magFilter = T.LinearFilter;
  grain.anisotropy = 4;
  grain.needsUpdate = true;
  return [
    new T.MeshStandardMaterial({
      map: grain,
      bumpMap: grain,
      bumpScale: 0.0013,
      vertexColors: true,
      roughness: 0.79,
    }),
    new T.MeshStandardMaterial({ metalness: 0.42, vertexColors: true, roughness: 0.49 }),
  ];
}

function assemble() {
  const mats = (shared ??= materials());
  const timber = [0x936136, 0x87542d, 0xa06e47, 0x93603e, 0xad7544, 0x885933];
  const iron = 0x554638,
    brass = 0xb68b53;
  const batches = [[], []];
  let serial = 0;
  function finish(group) {
    for (const [i, parts] of batches.entries()) {
      if (!parts.length) continue;
      const g = mergeGeometries(parts);
      for (const p of parts) p.dispose();
      parts.length = 0;
      const mesh = new T.Mesh(g, mats[i]);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
  function tint(g, c, metal, longAxis) {
    const geo = g.index ? g.toNonIndexed() : g;
    const color = new T.Color(c);
    const { position: p, normal: n, uv } = geo.attributes;
    const rgb = new T.Float32BufferAttribute(new Float32Array(p.count * 3), 3);
    const offset = ++serial * 0.618;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const u = longAxis === 0 ? x : longAxis === 1 ? y : z;
      const v = longAxis === 0 ? y + z : longAxis === 1 ? x + z : x + y;
      uv.setXY(i, u * 1.9 + offset, v * 2.9 + offset * 0.76);
      const edge = Math.max(0, Math.abs(n.getX(i)) + Math.abs(n.getY(i)) + Math.abs(n.getZ(i)) - 1);
      const tone = 1 + edge * 0.53 + 0.048 * Math.cos(offset * 977 + 87 * x + 29 * y + 151 * z);
      rgb.setXYZ(i, color.r * tone, color.g * tone, color.b * tone);
    }
    geo.setAttribute('color', rgb);
    batches[metal ? 1 : 0].push(geo);
    return geo;
  }
  function plank(x, y, z, w, h, d, c, r = 0.0027, metal = false, tilt = 0) {
    const axis = w > h && w > d ? 0 : h > d ? 1 : 2;
    return tint(new RoundedBoxGeometry(w, h, d, 1, r), c, metal, axis)
      .rotateZ(tilt)
      .translate(x, y, z);
  }
  function rivet(x, y, z, r = 0.004) {
    tint(new T.SphereGeometry(r, 8, 4), brass, true, 0).translate(x, y, z);
  }
  for (let i = 0; i < 6; i++) {
    plank(0, 0.105, i * 0.049 - 0.1225, 0.412, 0.016, 0.048, timber[i]);
    plank(0, -0.104, i * 0.049 - 0.1225, 0.412, 0.016, 0.048, timber[(i + 1) % 6]);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      plank(0, i * 0.054 - 0.081, s * 0.157, 0.414, 0.053, 0.017, timber[i]);
      plank(s * 0.2, i * 0.054 - 0.081, 0, 0.016, 0.053, 0.295, timber[4 - i]);
    }
    for (const e of [-1, 1]) {
      // Riveted corner straps wrap both boards at the corner.
      plank(s * 0.186, 0, e * 0.168, 0.047, 0.228, 0.007, iron, 0.0013, true);
      plank(s * 0.211, 0, e * 0.149, 0.007, 0.228, 0.041, iron, 0.0013, true);
      for (const y of [-0.088, -0.028, 0.028, 0.088]) {
        rivet(s * 0.18, y, e * 0.172);
        rivet(s * 0.215, y, e * 0.141);
      }
      plank(s * 0.211, 0.037 + e * 0.067, 0.002, 0.009, 0.031, 0.048, iron, 0.002, true);
      plank(s * 0.236, 0.037 + e * 0.067, 0.002, 0.061, 0.014, 0.027, iron, 0.002, true);
      for (const z of [-0.013, 0.017]) rivet(s * 0.216, 0.037 + e * 0.067, z, 0.003);
      tint(new T.CylinderGeometry(0.016, 0.016, 0.016, 16), brass, true, 1).translate(
        s * 0.26,
        0.037 + e * 0.067,
        0.002,
      );
    }
    plank(s * 0.186, 0.115, 0, 0.047, 0.006, 0.33, iron, 0.001, true);
    for (const z of [-0.133, -0.064, 0.064, 0.133]) rivet(s * 0.18, 0.119, z, 0.0037);
    tint(new T.CylinderGeometry(0.014, 0.014, 0.129, 16), 0x6d3e25, false, 1).translate(
      s * 0.26,
      0.037,
      0.002,
    );
    for (let i = 0; i < 10; i++) {
      tint(new T.TorusGeometry(0.0136, 0.0014, 4, 12), 0x965e3e, false, 1)
        .rotateX(Math.PI / 2 + 0.125)
        .translate(s * 0.26, -0.017 + i * 0.012, 0.002);
    }
  }
  const crate = finish(new T.Group());
  // Both supports use the same meshes and materials but can sit at different heights.
  for (let i = 0; i < 5; i++) plank(0, 0.712, 0.083 * (i - 2), 0.534, 0.036, 0.081, timber[i]);
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) {
      plank(s * 0.218, 0.347, e * 0.158, 0.046, 0.694, 0.046, timber[0]);
      plank(s * 0.218, 0.03, e * 0.158, 0.051, 0.043, 0.051, iron, 0.0016, true);
      for (const y of [0.19, 0.627]) rivet(s * 0.218, y, e * 0.183, 0.005);
    }
    for (const h of [0.18, 0.63]) {
      plank(s * 0.218, h, 0, 0.032, 0.06, 0.291, timber[1]);
      plank(0, h, s * 0.159, 0.39, 0.06, 0.033, timber[2]);
    }
    plank(0, 0.4, s * 0.143, 0.578, 0.049, 0.023, timber[3], 0.0027, false, 0.82 * s);
  }
  const stand = finish(new T.Group());
  stand.position.x = -0.56;
  stand.rotation.y = -Math.PI / 2;
  const stands = new T.Group();
  stands.add(stand, stand.clone());
  stands.children[1].position.z = 3.6;
  crate.name = 'Carrying box';
  stands.name = 'Loading stands';
  return { crate, stands };
}
let cargo;
export function makeCargo(actor) {
  const model = (cargo ??= assemble());
  const crate = model.crate.clone(),
    stands = model.stands.clone();
  actor.add(crate, stands);
  return { crate, stands };
}
