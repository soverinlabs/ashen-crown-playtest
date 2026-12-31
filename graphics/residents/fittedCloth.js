import { MathUtils, Vector3 } from 'three';
import { cloth } from '../cloth.js';

// The coat and apron share the pelvis bind frame. A raised heel can reach
// above the knee during a sprint. Sample the actual skinned boots and trousers
// rather than assuming a shin that always points down. Each 5 cm horizontal
// slice collects the four limits of the moving underlayer.
const smooth = MathUtils.smoothstep;
export function fittedCloth(actor, shape) {
  const drape = cloth(actor, shape);
  const long = shape === 'Mara' || shape === 'Elena';
  const mara = shape === 'Mara';
  const short = shape === 'Cassian' || shape === 'Darian';
  const hip = actor.getObjectByName('mixamorigHips');
  const rest = hip.matrixWorld.clone(),
    local = rest.clone();
  const inner = [],
    layers = [];

  const point = new Vector3();
  const ceiling = short ? 1.055 : 0.9;
  actor.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const pos = mesh.geometry.attributes.position;
    if (/boots|pants/.test(mesh.name)) {
      // One witness per 4 cm cell keeps the fit independent of duplicated UV seams.
      const samples = new Map();
      const boot = mesh.name.includes('boots');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i);
        const key = Math.round(x * 25) + 128 * Math.round(y * 25) + 16384 * Math.round(z * 25);
        samples.set(key, i);
      }
      inner.push({ mesh, boot, indices: [...samples.values()] });
    } else if (
      /winter_coat|medieval_dress|male_boho|Apron|WrapTasset|WrapBraid|WrapKey/i.test(mesh.name)
    ) {
      const vertices = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i);
        if (y > ceiling || Math.abs(x) > 0.39 || (y >= 0.76 && Math.abs(x) >= 0.24)) continue;
        vertices.push({
          i,
          x,
          y,
          z,
          side: smooth(x, -0.1, 0.1),
          front: mara ? smooth(z, 0.065, 0.09) : smooth(z, 0.02, 0.072),
          factor: smooth(ceiling - y, 0, short ? 0.22 : 0.15),
        });
      }
      if (vertices.length) layers.push({ pos, vertices });
    }
  });
  const bands = Array.from({ length: 24 }, () => ({ right: 0, left: 0, front: 0, back: 0 }));
  return (t, yaw, seated = 0, crouch = 0, bench = 0) => {
    drape(t, yaw, seated, crouch, bench);
    if (seated || bench || crouch) return;
    local.copy(hip.matrixWorld).invert().premultiply(rest);
    for (const b of bands) b.right = b.left = b.front = b.back = 0;
    let heel = 0;
    for (const { mesh, boot, indices } of inner) {
      for (const i of indices) {
        mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).applyMatrix4(local);
        const { x, y, z } = point;
        if (boot && z < -0.12) heel = Math.max(heel, y * smooth(-z, 0.12, 0.3));
        if (short && boot) continue;
        const reach = 0.06 + Math.max(Math.abs(x), Math.abs(z)) / 1.28;
        const low = Math.max(short ? 12 : long ? 0 : 6, Math.floor((y - reach) * 20));
        const high = Math.min(bands.length, Math.ceil((y + reach) * 20));
        for (let j = low; j < high; j++) {
          const gap = Math.max(0, Math.abs(0.05 * j - y) - 0.06) * 1.28;
          const b = bands[j];
          b.right = Math.max(b.right, x - gap);
          b.left = Math.max(b.left, -x - gap);
          b.front = Math.max(b.front, z - gap);
          b.back = Math.max(b.back, -z - gap);
        }
      }
    }
    // The gown has no slit. Blend contact up the full panel from the
    // ankle so the heel cannot push an isolated shelf out behind her.
    if (mara) {
      for (let j = 16; j >= 0; --j) {
        const a = bands[j],
          b = bands[j + 1];
        a.back = Math.max(a.back, b.back);
        a.front = Math.max(a.front, b.front);
        a.left = Math.max(a.left, b.left);
        a.right = Math.max(a.right, b.right);
      }
      // Hold the hem open on a gradual curve from the belt to each boot.
      for (let j = 1; j < 17; ++j) {
        const a = bands[j],
          b = bands[j - 1],
          taper = (17 - j) / (18 - j);
        a.front = Math.max(a.front, b.front * taper);
        a.back = Math.max(a.back, b.back * taper);
        a.left = Math.max(a.left, b.left * taper);
        a.right = Math.max(a.right, b.right * taper);
      }
    }
    for (const { pos, vertices } of layers) {
      for (const { i, x, y, z, side, front, factor } of vertices) {
        // Lift a tunic clear of a trailing heel. Longer skirts gather around
        // the ankle, so sample their clearance at the lifted hem height.
        const flutter = short
          ? 0.085 * smooth(heel, 0.56, 0.8) * (1 - front) * factor
          : long
            ? smooth(0.72 - y, 0, 0.55) *
              ((mara ? 0.09 : 0.043) + (mara ? 0.105 : 0.055) * smooth(heel, 0.31, 0.57))
            : 0;
        const h = (y + flutter) * 20,
          k = h | 0,
          a = bands[k],
          b = bands[k + 1],
          u = h - k;
        const l = a.left * (1 - u) + b.left * u,
          r = a.right * (1 - u) + b.right * u;
        const f = a.front * (1 - u) + b.front * u,
          d = a.back * (1 - u) + b.back * u;
        // Allow for the width and depth already present in each garment.
        // Mara has a deeper inward fold than Elena below the waist.
        const spread = mara ? 0.133 : short ? 0.17 : long ? 0.155 : 0.183;
        const depth = mara ? 0.075 : short ? 0.15 : long ? 0.125 : 0.12;
        const rear = mara ? -0.031 : short ? 0.11 : long ? 0.012 : 0.043;

        const dx = side * Math.max(0, r - spread) - (1 - side) * Math.max(0, l - spread);
        const round = mara ? 1 - 0.74 * smooth(Math.abs(x), 0.14, 0.275) : 1;
        const dz = round * (front * Math.max(0, f - depth) - (1 - front) * Math.max(0, d - rear));
        const ox = pos.getX(i) - x,
          oz = pos.getZ(i) - z;
        const alpha = factor * (long ? 1 : 0.97);
        pos.setXYZ(
          i,
          x + ox * (1 - alpha) + alpha * (dx + 0.09 * ox),
          y + flutter + (pos.getY(i) - y) * (1 - 0.75 * alpha),
          z + oz * (1 - alpha) + alpha * (dz + 0.08 * oz),
        );
      }
      pos.needsUpdate = true;
    }
  };
}
