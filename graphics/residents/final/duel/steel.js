import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export function forge(sword, id) {
  const trim = [0xc8984f, 0xe9d3aa, 0xf0ba51][id],
    leather = [0x202940, 0x52271d, 0x1e362b][id];
  const mat = (color, metalness = 0.78, roughness = 0.31) =>
    new T.MeshStandardMaterial({ color, roughness, metalness });
  const gilt = mat(trim),
    grip = mat(leather, 0.14, 0.75),
    dark = mat(0x353941),
    wire = mat(0x92673d);
  function mesh(g, m, x = 0, y = 0, z = 0) {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    sword.add(o);
    return o;
  }
  const profile = [
    [-1, 0],
    [-0.78, 0.61],
    [-0.32, 1],
    [-0.22, 0.64],
    [0, 0.52],
    [0.22, 0.64],
    [0.32, 1],
    [0.78, 0.61],
    [1, 0],
  ];
  const rows = [
    [0.13, 0.034, 0.009],
    [0.198, 0.033, 0.009],
    [0.23, 0.031, 0.008],
    [0.64, 0.025, 0.007],
    [0.76, 0.022, 0.006],
    [0.86, 0.018, 0.005],
    [0.98, 0.0001, 0.0001],
  ];
  const g = new T.BufferGeometry(),
    v = [],
    uv = [],
    colors = [];
  for (const sign of [-1, 1])
    for (let j = 1; j < rows.length; j++)
      for (let i = 1; i < profile.length; i++) {
        const edge = i === 1 || i === 8,
          core = i > 2 && i < 7 && j < 5;
        const shade = new T.Color(edge ? 0xffffff : core ? 0x697889 : 0xc2d2df);
        for (const [a, b] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
          [1, 1],
          [0, 1],
        ]) {
          const [x, h] = profile[i - 1 + a],
            [y, w, d] = rows[j - 1 + b];
          v.push(x * w * sign, y, sign * d * (j + b > 5 ? 1 - Math.abs(x) * 0.5 : h));
          uv.push(x * 0.5 + 0.5, y);
          colors.push(...shade);
        }
      }
  for (const [k, p, n] of [
    ['position', v, 3],
    ['uv', uv, 2],
    ['color', colors, 3],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(p, n));
  g.computeVertexNormals();
  const pixels = new Uint8Array(128 * 256 * 4);
  for (let j = 0; j < 256; j++)
    for (let i = 0; i < 128; i++) {
      const a = 178 + 30 * Math.sin(i * 32.54) + 18 * Math.sin(i * 21.2 + j * 0.13);
      pixels.set([a, a, a, 255], 4 * (128 * j + i));
    }
  const map = new T.DataTexture(pixels, 128, 256);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  mesh(
    g,
    new T.MeshPhysicalMaterial({
      vertexColors: true,
      metalness: 0.77,
      roughness: 0.46,
      roughnessMap: map,
      anisotropy: 0.56,
      anisotropyRotation: Math.PI / 2,
      emissive: 0x0b1016,
      side: T.DoubleSide,
    }),
  );
  const band = (r, y, len, m) => mesh(new T.CylinderGeometry(r, r, len, 24), m, 0, y);
  band(0.017, -0.016, 0.24, grip);
  for (let j = 0; j < 16; j++)
    band(0.018, -0.129 + 0.015 * j, 0.003, j % 4 ? wire : gilt).rotation.z = 0.16;
  for (const y of [-0.136, 0.088]) band(0.026, y, 0.012, gilt);
  mesh(new RoundedBoxGeometry(0.305, 0.031, 0.033, 3, 0.007), gilt, 0, 0.117);
  for (let s of [-1, 1]) {
    mesh(new RoundedBoxGeometry(0.089, 0.028, 0.032, 3, 0.007), gilt, 0.149 * s, 0.107).rotation.z =
      -s * 0.28;
    mesh(new T.IcosahedronGeometry(0.025, 1), dark, 0.186 * s, 0.095);
    mesh(new T.OctahedronGeometry(0.027), grip, 0, 0.125, s * 0.028).scale.z = 0.46;
    mesh(new T.TorusGeometry(0.025, 0.004, 8, 20), gilt, 0, 0.125, s * 0.028);
    mesh(new T.CylinderGeometry(0.037, 0.037, 0.012, 24), gilt, 0, -0.175, s * 0.026).rotation.x =
      Math.PI / 2;
    mesh(new T.OctahedronGeometry(0.026), grip, 0, -0.175, s * 0.034).scale.z = 0.43;
  }
  mesh(new T.SphereGeometry(0.047, 24, 16), dark, 0, -0.175).scale.z = 0.65;
}

// Center the shaft inside the curved fingers. Keep the handle clear of
// each middle joint, even when a bent wrist turns the little finger inward.
export function socket(
  l,
  axis,
  radius,
  at = (b) => new T.Vector3().setFromMatrixPosition(b.matrixWorld),
) {
  const joints = l.fingers.slice(0, 4).map((f) => at(f[1]));
  const center = joints[1].clone().lerp(joints[2], 0.5);
  const toward = at(l.wrist).sub(center);
  toward.addScaledVector(axis, -axis.dot(toward)).normalize();
  const shift = Math.max(...joints.map((p) => p.sub(center).dot(toward)));
  return center.addScaledVector(toward, radius + shift);
}
