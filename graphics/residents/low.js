import { caravanDyes } from '../sabrathaLife.js';
import * as T from 'three';
import { MeshoptSimplifier as simplify } from 'three/addons/libs/meshopt_simplifier.module.js';
const pixels = new WeakMap(),
  reduced = new WeakMap();
const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, side: T.DoubleSide });
function read(tex) {
  if (!tex) return;
  if (!pixels.has(tex.image)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(tex.image, 0, 0, 128, 128);
    pixels.set(tex.image, ctx.getImageData(0, 0, 128, 128).data);
  }
  return pixels.get(tex.image);
}
// The western pool reuses the same fitted rig for different street residents.
// Record only fabric spans, never the face, metalwork or leather. Returning to
// the original route restores the original RGBs exactly, without another rig.
const courtDyes = {
  ...caravanDyes,
  9: ['793753', 'da9753'],
  13: ['c39056', '33505e'],
  15: ['2f5160', 'c4834e'],
  17: ['ac5237', 'e7c182'],
  23: ['245e65', 'd89d5a'],
};
export async function compact(actor, pooledJob) {
  await simplify.ready;
  const parts = [],
    index = [],
    color = [],
    position = [],
    normal = [],
    skinIndex = [],
    skinWeight = [];
  const c = new T.Color(),
    uv = new T.Vector2();
  actor.traverse((m) => {
    if (m.isSkinnedMesh) parts.push(m);
  });
  const palette = courtDyes[pooledJob]?.map((hex) => {
    // Keep different dye lots within a trade. A given rig always returns
    // with the same colours, even after a change of route or camera.
    const v = (((actor.userData.faceId + 37) * 73) % 103) / 103 - 0.5;
    return new T.Color('#' + hex).offsetHSL(0.052 * v, 0, 0.096 * v);
  });
  const fabric = [];
  const ref = parts[0];
  for (const m of parts) {
    if (
      m.skeleton.bones.some((b, i) => b !== ref.skeleton.bones[i]) ||
      !m.bindMatrix.equals(ref.bindMatrix)
    )
      throw Error(m.name + ' skeleton mismatch');
    if (m.skeleton.boneInverses.every((v, i) => v.equals(ref.skeleton.boneInverses[i])))
      m.skeleton = ref.skeleton;
    if (/brows|eyes|lashes|thread|clasp|cuff|hairline/i.test(m.name)) continue;
    const g = m.geometry,
      a = g.attributes,
      tex = m.material.map,
      img = read(tex);
    if (!reduced.has(g.index)) {
      const src = g.index.array;
      const [idx] = simplify.simplify(
        src,
        a.position.array,
        3,
        3 * Math.floor(src.length * 0.052),
        0.045,
        ['Prune'],
      );
      reduced.set(g.index, idx);
    }
    const start = color.length;
    const map = new Map();
    tex?.updateMatrix();
    for (const i of reduced.get(g.index)) {
      if (!map.has(i)) {
        map.set(i, position.length / 3);
        for (const [key, arr] of [
          ['position', position],
          ['normal', normal],
          ['skinIndex', skinIndex],
          ['skinWeight', skinWeight],
        ]) {
          const v = a[key];
          for (let j = 0; j < v.itemSize; j++) arr.push(v.getComponent(i, j));
        }
        c.copy(m.material.color);
        if (img && a.uv) {
          tex.transformUv(uv.fromBufferAttribute(a.uv, i));
          const p =
            4 *
            (T.MathUtils.clamp(Math.floor(uv.x * 128), 0, 127) +
              128 * T.MathUtils.clamp(Math.floor(uv.y * 128), 0, 127));
          if (img[p + 3] <= 10) c.setHex(0x513c30);
          else
            c.setRGB(img[p] / 255, img[p + 1] / 255, img[p + 2] / 255, T.SRGBColorSpace).multiply(
              m.material.color,
            );
        }
        if (m.material.vertexColors && a.color)
          c.multiply(new T.Color().fromBufferAttribute(a.color, i));
        color.push(c.r, c.g, c.b);
      }
      index.push(map.get(i));
    }
    if (palette && /coat$|tunic$|linen$/.test(m.material.name)) {
      const trim = m.material.name.endsWith('linen');
      const local = palette[trim ? 1 : 0].clone().multiplyScalar(trim ? 1.29 : 1.62 * 1.08);
      const home = m.material.color.clone();
      const src = new Float32Array(color.slice(start));
      const dst = src.slice();
      for (let i = 0; i < dst.length; i += 3) {
        dst[i] *= local.r / home.r;
        dst[i + 1] *= local.g / home.g;
        dst[i + 2] *= local.b / home.b;
      }
      fabric.push({ start, src, dst, home, local, mat: m.material });
    }
  }
  const g = new T.BufferGeometry();
  for (const [key, arr] of Object.entries({ position, normal, skinIndex, skinWeight, color })) {
    const A = arr === skinIndex ? T.Uint16BufferAttribute : T.Float32BufferAttribute;
    g.setAttribute(key, new A(arr, key.startsWith('skin') ? 4 : 3));
  }
  g.setIndex(index);
  const low = new T.SkinnedMesh(g, mat);
  low.castShadow = low.receiveShadow = true;
  ref.parent.add(low);
  low.bind(ref.skeleton, ref.bindMatrix);
  // The rig is in metres. Keep hands and the full stride inside the bound,
  // without reskinning vertices for every camera and shadow cascade.
  for (const mesh of [...parts, low]) {
    // The face, sleeve and coat already cast the silhouette of these details.
    if (/brows|eyes|lashes|thread|clasp|cuff|hairline|jewel|WrapBand/i.test(mesh.name))
      mesh.castShadow = false;
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.94, 0), 1.85);
    mesh.frustumCulled = true;
  }
  low.visible = false;
  const show = (far) => {
    for (const m of parts) m.visible = !far;
    low.visible = far;
  };
  if (fabric.length) {
    let active = false;
    const home = new T.Color(actor.userData.dye);
    const local = palette[0];
    show.region = (here, dye) => {
      if (active === here) return;
      active = here;
      dye.copy(here ? local : home);
      for (const f of fabric) {
        f.mat.color.copy(here ? f.local : f.home);
        g.attributes.color.array.set(here ? f.dst : f.src, f.start);
      }
      g.attributes.color.needsUpdate = true;
    };
  }
  return show;
}
