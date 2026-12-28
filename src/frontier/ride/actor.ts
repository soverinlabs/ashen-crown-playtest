import { rearOffset } from '../flow/wagon';
import { cartGrip, cartTilt, liftDuration, liftTime, pushBar } from '../world/handcart';
import type { MareGait } from './gait';
import { closeStride } from './stride';
import { trades, workshopOffer } from '../../sim/trades';
import { bread, handoff as passGoods, masonry, timber, type Exchange, type Palm } from './handoff';
import { isFruit } from '../../sim/market';
import { dyes, metals, shields, type Gear } from './gear';
import {
  Bone,
  Color,
  Matrix4,
  Skeleton,
  CustomBlending,
  FrontSide,
  GreaterDepth,
  PlaneGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  SkinnedMesh,
  Source,
  MeshStandardMaterial,
  Group,
  Object3D,
} from 'three/webgpu';
import { blade, type Move, type transfer } from './transfer';
import { Sculpt, brass, iron, edge } from '../army/sculpt';
import { AnimationMixer, Vector3, Quaternion, MathUtils, LoopOnce } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const caseGrip = new WeakMap<Object3D, (point: Vector3, weight: number) => void>();
export const steadyLoaf = new WeakMap<Object3D, (loaf: Object3D, weight: number) => void>();

const paint = [0xffffff, 0xb51330, 0xffc862, 0x563126].map((c) => new Color(c));
const metal = new MeshStandardMaterial({
  vertexColors: true,
  side: DoubleSide,
  metalness: 0.32,
  roughness: 0.48,
});
// Socket coordinates on Veyra's centimetre-scale Hips bone.
export const roadKeyBelt = new Vector3(-16, 8, 14);

const leather = 0x321e1d;
export function part(parent: Object3D, draw: (s: Sculpt) => void, x = 0, y = 0, z = 0) {
  const body = new Sculpt();
  draw(body);
  const geo = body.finish(),
    t = geo.getAttribute('pigment');
  const colors = new Float32Array(t.count * 3);
  for (let i = 0; i < t.count; i++) {
    const c = paint[t.getW(i)];
    colors.set([t.getX(i) * c.r, t.getY(i) * c.g, t.getZ(i) * c.b], i * 3);
  }
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const mesh = new Mesh(geo, metal);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const loader = new GLTFLoader();
async function rig(root: Group, name: string) {
  const { scene, animations } = await loader.loadAsync('/ride/' + name + '.glb');
  root.add(scene);
  scene.traverse((m) => {
    if (m instanceof Mesh || 'isMesh' in m) {
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      const mat = (m as Mesh).material as MeshStandardMaterial;
      mat.metalness = 0;
      mat.roughness = 0.92;
      mat.normalScale.setScalar(name === 'mare' ? 0.36 : 0.63);
      if (name === 'mare') {
        mat.color.setHex(0xe4ceae);
        mat.roughnessMap = null;
      }
    }
  });
  const mixer = new AnimationMixer(scene);
  const actions = Object.fromEntries(
    animations.map((clip) => {
      const a = mixer.clipAction(closeStride(clip, name)).setEffectiveWeight(0).play();
      return [clip.name, a];
    }),
  );
  const bone = (id: string) => scene.getObjectByName(id)!;
  return { bone, mixer, actions, scene };
}

// The silhouette must test the world's depth before any rider, tack or horse writes it.
function orderActor(root: Group) {
  root.traverse((part) => {
    if ('isMesh' in part) part.renderOrder = 3;
  });
}

export async function mare(root: Group, gait: MareGait) {
  const { bone, mixer, actions, scene } = await rig(root, 'mare');
  const { walk, idle, run, canter, jump } = actions;
  jump.setLoop(LoopOnce, 1);
  jump.clampWhenFinished = true;
  const back = bone('spine_03'),
    spine = new Vector3(),
    inv = new Quaternion();
  const saddle = part(root, (s) => {
    // A curved wool pad with bound edges, raised cantle and stirrup irons.
    for (const side of [-1, 1]) {
      const arc = (u: number, z: number): [number, number, number] => [
        side * 0.37 * Math.sin(u * 1.48),
        1.54 - 0.43 * (1 - Math.cos(u * 1.48)) + 0.19 * z * z,
        z,
      ];
      for (let j = 0; j < 10; j++) {
        const a = j / 10,
          b = (j + 1) / 10;
        const start = s.point(arc(a, -0.56), 0x75192a);
        s.point(arc(b, -0.56), 0x75192a);
        s.point(arc(b, 0.3), 0x75192a);
        s.point(arc(a, 0.3), 0x75192a);
        s.quad(start, start + 1, start + 2, start + 3);
        for (const z of [-0.56, 0.3]) s.rod(brass, arc(a, z), arc(b, z), 0.014);
      }
      s.rod(brass, arc(1, -0.56), arc(1, 0.3), 0.016);
      for (const z of [-0.37, 0.14]) {
        s.rod(leather, arc(0.38, z), arc(1, z), 0.038);
        s.rod(leather, arc(1, z), [side * 0.18, 0.87, z], 0.033);
      }
      s.rod(leather, arc(0.56, 0), [side * 0.43, 0.91, 0.12], 0.025);
      for (const z of [0.03, 0.21])
        s.rod(brass, [side * 0.43, 0.91, 0.12], [side * 0.43, 0.79, z], 0.014);
      s.rod(brass, [side * 0.43, 0.79, 0.03], [side * 0.43, 0.79, 0.21], 0.018);
    }
    s.loft(leather, 24, [
      [1.48, 0.28, 0.38, -0.1],
      [1.58, 0.22, 0.35, -0.1],
      [1.6, 0.19, 0.29, -0.1],
    ]);
    for (const z of [-0.41, 0.2]) s.rod(leather, [-0.18, 1.59, z], [0.18, 1.59, z], 0.067);
  });
  saddle.name = 'MareSaddle';
  orderActor(root);
  const hip = bone('root');
  const neck = bone('neck_01');
  const poll = bone('neck_06');
  const neckClip = neck.quaternion.clone();
  const pollClip = poll.quaternion.clone();
  const flex = new Quaternion();
  const vertical = new Vector3(0, 1, 0);
  let airborne = false;
  return (dt: number, speed: number, air: number, reverse = false, yawRate = 0) => {
    speed = gait.advance(dt, speed, reverse, yawRate);
    const moving = MathUtils.smoothstep(speed, 0, 1.35),
      fast = gait.trot,
      gallop = MathUtils.smoothstep(speed, 8, 13);
    if (air && !airborne) jump.reset().play();
    airborne = air > 0;
    jump.timeScale = 0.8;
    const weight = Math.min(1, air * 2);
    jump.weight = weight;
    idle.weight = (1 - moving) * (1 - weight);
    walk.weight = (moving - fast) * (1 - weight);
    canter.weight = (fast - gallop) * (1 - weight);
    run.weight = gallop * (1 - weight);
    walk.timeScale = canter.timeScale = 0;
    walk.time = gait.phase * walk.getClip().duration;
    canter.time = gait.phase * canter.getClip().duration;
    run.timeScale =
      MathUtils.clamp(speed / 10, 0.7, 1.4) + MathUtils.smoothstep(speed, 14, 29) * 0.42;
    // The mixer skips unchanged tracks. Restore the raw sample before
    // adding rein pressure or a held pose accumulates a twist every frame.
    neck.quaternion.copy(neckClip);
    poll.quaternion.copy(pollClip);
    mixer.update(dt);
    neckClip.copy(neck.quaternion);
    pollClip.copy(poll.quaternion);
    const bend = gait.bend * (1 - weight);
    neck.quaternion.premultiply(flex.setFromAxisAngle(vertical, bend * 0.64));
    poll.quaternion.premultiply(flex.setFromAxisAngle(vertical, bend * 0.36));
    // Keep the saddle over the spine. The walk clip swings the pelvis
    // through twelve degrees and carries that yaw all the way to the head.
    hip.rotation.y *= 1 - 0.74 * gait.weight;
    hip.position.x *= 1 - 0.6 * gait.weight;
    // Let the planted legs carry the saddle through each weight transfer.
    const rise = -Math.cos(4 * Math.PI * (gait.phase + 0.03));
    hip.position.y = MathUtils.lerp(
      hip.position.y,
      1.3 + rise * (0.013 + gait.trot * 0.028),
      gait.weight,
    );
    hip.position.z = -0.408;
    if (air) hip.position.y = Math.min(1.42, hip.position.y);
    scene.updateMatrixWorld(true);
    back.getWorldPosition(spine).sub(scene.getWorldPosition(saddle.position));
    spine.applyQuaternion(scene.getWorldQuaternion(inv).invert());
    const offset = MathUtils.clamp(spine.y - 1.32, -0.14, 0.23);
    saddle.position.set(0, offset, 0);
    return offset;
  };
}

// Anchor the pleats at the collar. Wind and stride reach the hem later.
function mantle(root: Group, collar: Object3D) {
  const geometry = new PlaneGeometry(1, 1, 20, 24);
  const vertices = geometry.attributes.position;
  const colors = new Float32Array(vertices.count * 3);
  const gold = new Color(0xffc968),
    velvet = new Color(0xbd102a);
  for (let i = 0; i < vertices.count; i++) {
    const x = Math.abs((i % 21) - 10),
      row = Math.floor(i / 21);
    const trim = x === 9 || row === 23 || (row === 21 && x < 9);
    const sun = x + Math.abs(row - 9) === 4 || (x === 0 && row > 2 && row < 16);
    (trim || sun ? gold : velvet).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const cloth = new Mesh(
    geometry,
    new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.94 }),
  );
  cloth.frustumCulled = false;
  cloth.castShadow = cloth.receiveShadow = true;
  root.add(cloth);
  let wind = 0,
    worn = -1;
  return (
    dt: number,
    t: number,
    pace: number,
    seat: number,
    air: number,
    attack: number,
    outfit: number,
  ) => {
    cloth.visible = outfit > 0;
    if (!cloth.visible) return;
    if (worn !== outfit) {
      worn = outfit;
      cloth.scale.y = outfit === 1 ? 0.58 : 1;
      const paint = geometry.attributes.color;
      const wool = new Color(outfit === 1 ? 0x65432b : 0x1e4066);
      for (let i = 0; i < paint.count; i++) {
        const color = outfit === 3 ? velvet : wool;
        const trim = outfit >= 2 && colors[i * 3] === 1;
        const c = trim ? gold : color;
        const u = ((i % 21) - 10) / 10;
        const v = Math.floor(i / 21) / 24;
        const collarShadow = 0.23 * (1 - MathUtils.smoothstep(v, 0, 0.29));
        const pleat = 0.084 * Math.cos(u * 12);
        const dust = MathUtils.smoothstep(v, 0.8, 1) * (0.06 + 0.025 * Math.sin(18 * u));
        const shade = 0.94 - collarShadow - pleat;
        paint.setXYZ(i, c.r * shade + dust, c.g * shade + dust * 0.64, c.b * shade + dust * 0.39);
      }
      paint.needsUpdate = true;
    }
    wind = MathUtils.damp(wind, Math.max(pace, air * 0.75), 6, dt);
    root.worldToLocal(collar.getWorldPosition(cloth.position));
    cloth.position.z -= 0.16;
    cloth.rotation.y = 0.22 * Math.sin(2 * Math.PI * attack);
    for (let i = 0; i < vertices.count; i++) {
      const u = ((i % 21) - 10) / 10,
        v = Math.floor(i / 21) / 24;
      const wave = Math.sin(t * 5 - v * 6 + u * 2);
      const fold = Math.cos(u * 12 + 0.6 * wave * v);
      const trail = 0.18 + 0.68 * seat + 0.4 * wind;
      vertices.setXYZ(
        i,
        u * (0.255 + 0.23 * v) + v * v * (0.07 + 0.1 * wind) * wave,
        -0.03 -
          v * (1.21 - 0.83 * seat - 0.14 * wind) +
          0.16 * seat * Math.sin(v * 2.35) +
          0.065 * u * u * v +
          0.06 * v * wind * wave,
        -0.08 * Math.sin(v * Math.PI) - trail * v + 0.045 * fold + 0.055 * v * wave,
      );
    }
    vertices.needsUpdate = true;
    geometry.computeVertexNormals();
  };
}

// Seconds from reaching for the pay wagon. The arm, loop and gold receipt share this clock.
export const purseTake = { catch: 0.34, lift: 0.46, receive: 0.86, stow: 1.13 };

// This villager's atlas paints the smile across both cheeks. Relax the mouth
// in bind space so the existing lips, beard, hairline and skin weights agree.
function relaxFace(point: Vector3) {
  const { smoothstep } = MathUtils;
  const { y, z } = point;
  const x = Math.abs(point.x);
  const lip =
    smoothstep(z, 0.041, 0.094) *
    (1 - smoothstep(Math.abs(y - 1.534), 0.014, 0.05)) *
    (1 - smoothstep(x, 0.06, 0.081));
  const tip =
    smoothstep(z, 0.11, 0.161) *
    smoothstep(y, 1.503, 1.557) *
    (1 - smoothstep(y, 1.566, 1.611)) *
    (1 - smoothstep(x, 0.012, 0.053));
  const bridge =
    smoothstep(z, 0.096, 0.14) * smoothstep(y, 1.544, 1.56) * (1 - smoothstep(y, 1.566, 1.6));
  const brow =
    smoothstep(z, 0.074, 0.112) * smoothstep(y, 1.599, 1.612) * (1 - smoothstep(y, 1.624, 1.642));
  const lids =
    smoothstep(z, 0.065, 0.096) *
    (1 - smoothstep(Math.abs(y - 1.591), 0.01, 0.023)) *
    smoothstep(x, 0.008, 0.021) *
    (1 - smoothstep(x, 0.051, 0.067));
  point.x *= (1 - lip * 0.16) * (1 - bridge * 0.06);
  point.z -= tip * 0.016 + lip * 0.004;
  point.y -= lip * Math.min(x * x * 6.6, 0.015);
  point.y += brow * ((x - 0.031) * 0.1 + (1.615 - y) * 0.27 - 0.003) + lids * (1.591 - y) * 0.14;
  // Keep each temple under the swept hair, rounding the outer ear and
  // seating it higher against the skull. Carry the jaw into the neck.
  const ear =
    smoothstep(x, 0.051, 0.086) *
    (1 - smoothstep(Math.abs(y - 1.561), 0.016, 0.044)) *
    (1 - smoothstep(Math.abs(z - 0.029), 0.022, 0.052));
  point.x *= 1 - 0.092 * ear;
  point.y += ear * (0.003 + 0.15 * (1.56 - y));
  point.z += ear * (-0.005 + 0.15 * (0.032 - z));
  const jaw =
    smoothstep(y, 1.421, 1.473) *
    (1 - smoothstep(y, 1.48, 1.555)) *
    smoothstep(z, 0.006, 0.095) *
    (1 - smoothstep(x, 0.054, 0.077));
  point.y += 0.009 * jaw;
  point.z -= 0.0065 * jaw;

  const neck = smoothstep(y, 1.404, 1.445) * (1 - smoothstep(y, 1.503, 1.579));
  point.x *= 1 + 0.046 * neck;
  point.z -= 0.004 * neck;
  const hair =
    smoothstep(y, 1.534, 1.603) * Math.max(smoothstep(x, 0.078, 0.122), smoothstep(y, 1.622, 1.67));
  point.x *= 1 - hair * 0.045;
  point.y -= hair * 0.005 * smoothstep(y, 1.68, 1.75);
  point.z -= hair * 0.007 * smoothstep(z, 0.085, 0.153);
  return point;
}

// Fit folds into the sleeve and the loose leather above the belt. Sample
// them only for the surface normal to avoid moving seams and held grips.
function foldCloth(point: Vector3) {
  const k = 0.46;
  const { x, y, z } = point,
    side = Math.sign(x);
  const { smoothstep } = MathUtils;
  const chest =
    smoothstep(y, 1.036, 1.084) *
    (1 - smoothstep(y, 1.16, 1.21)) *
    (1 - smoothstep(Math.abs(x), 0.14, 0.19)) *
    (1 - smoothstep(-z, 0.1, 0.14));
  if (chest > 0) {
    const ripple =
      86 * y + 32 * x + 1.34 * Math.sin(26 * x + 7 * y) + 0.73 * Math.sin(39 * x + 3 * z);
    const tuck = k * chest * (0.089 * Math.sin(ripple) + 0.044 * Math.cos(103 * y - 20 * x));
    point.x += tuck * x;
    point.z += tuck * (z - 0.025);
  }
  // Resolve each sleeve along and across its elbow in the bind pose.
  const d = Math.abs(x) - 0.314,
    h = y - 1.135;
  const along = 0.6 * d - 0.8 * h + 0.08 * z;
  const w =
    MathUtils.smoothstep(Math.abs(x), 0.224, 0.272) *
    (1 - MathUtils.smoothstep(Math.abs(along - 0.035), 0.09, 0.16));
  if (!w) return;
  const edge = 0.8 * d + 0.6 * h;
  const ridge = along + 0.31 * z + 0.009 * Math.sin(45 * z + 13 * edge);
  const fold =
    k *
    w *
    (0.111 * Math.sin(108 * ridge + 0.24 * side) + 0.059 * Math.cos(76 * along - 30 * z) + 0.03);
  point.x += 0.8 * side * edge * fold;
  point.y += 0.6 * edge * fold;
  point.z += (z + 0.012 - Math.max(0, along) * 0.29) * fold;
}

function fitProfile({ geometry }: SkinnedMesh) {
  if (geometry.userData.veyraProfile) return;
  const { position, normal } = geometry.attributes;
  const p = new Vector3(),
    n = new Vector3(),
    u = new Vector3(),
    v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const face = p.y > 1.404;
    if (!face && (p.y < 0.92 || p.y > 1.37)) continue;
    // Transform two skin tangents along with the vertex to preserve authored
    // normals across UV seams without rebuilding the whole character mesh.
    n.fromBufferAttribute(normal, i);
    u.set(0, 1, 0);
    if (Math.abs(n.y) > 0.9) u.set(1, 0, 0);
    u.cross(n).setLength(0.0001);
    v.crossVectors(n, u);
    const adjust = face ? relaxFace : foldCloth;
    adjust(u.add(p));
    adjust(v.add(p));
    adjust(p);
    n.crossVectors(u.sub(p), v.sub(p)).normalize();
    if (face) position.setXYZ(i, p.x, p.y, p.z);
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  geometry.userData.veyraProfile = true;
}

// On the 1024px Veyra atlas each eye is only ten texels across. The painted
// reflection covers the pupil in profile. Keep one small catchlight high on
// the iris. The two UV islands have different orientations.
function fitEyes({ map }: MeshStandardMaterial) {
  if (!map || map.userData.veyraEyes || typeof document === 'undefined') return;
  const image = map.image as ImageBitmap | HTMLImageElement;
  if (image?.width !== 1024 || image.height !== 1024) return;
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 1024;
  const ctx = atlas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(image, 0, 0);
  for (const [x, y, hx, hy] of [
    [984, 394, 984.5, 392.5],
    [408, 936, 406.5, 934.5],
  ]) {
    const iris = ctx.createRadialGradient(x, y, 1.9, x, y, 4.2);
    iris.addColorStop(0, '#2f1d16');
    iris.addColorStop(0.65, '#573824');
    iris.addColorStop(1, '#57382400');
    ctx.fillStyle = iris;
    ctx.fillRect(x - 5, y - 5, 10, 10);
    const glint = ctx.createRadialGradient(hx, hy, 0.45, hx, hy, 1.45);
    glint.addColorStop(0, '#e8d8ca');
    glint.addColorStop(1, '#e8d8ca00');
    ctx.fillStyle = glint;
    ctx.fillRect(hx - 1.5, hy - 1.5, 3, 3);
    // Cast a narrow shadow just under the upper lashes. The atlas islands
    // face different ways. Convert each texel to mm outward and up from
    // the pupil so the taper at the corners matches on both eyes.
    const { smoothstep } = MathUtils;
    ctx.fillStyle = '#000';
    for (let i = -10; i < 10; i++) {
      for (let j = -10; j < 10; j++) {
        const a = i + 0.5,
          b = j + 0.5;
        const u = x === 984 ? 0.75 * a + 1.06 * b : -1.38 * a + 0.09 * b;
        const v = x === 984 ? 1.3 * a - 0.95 * b : 0.04 * a - 1.55 * b;
        const lid = 4.24 - 0.033 * u * u + 0.045 * u;
        const fade = 1 - smoothstep(Math.abs(u), 8.8, 12.8);
        const crease = 1 - smoothstep(Math.abs(v - lid), 0.72, 2.54);
        const shade = smoothstep(v, -2, 2) * (1 - smoothstep(v, 4.6, 8));
        const loss = fade * (0.21 * shade + 0.59 * crease);
        if (loss > 0) {
          ctx.globalAlpha = loss;
          ctx.fillRect(x + i, y + j, 1, 1);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  map.source = new Source(atlas);
  map.userData.veyraEyes = true;
  map.needsUpdate = true;
}

// Both wrists turn together after their hands meet. Let the grip open
// before the arms separate.
function greetingRoll(elapsed: number) {
  return (
    -0.72 * (MathUtils.smoothstep(elapsed, 0.67, 1.16) - MathUtils.smoothstep(elapsed, 1.51, 1.92))
  );
}

// The original rig ends at the wrist. Add two hinges along the finger pads,
// leaving the thumb and the sleeve attached to their original bones. The
// points below are the two folds of Veyra's right hand in mesh bind space.
function gripControls(mesh: SkinnedMesh) {
  const { skeleton, geometry, bindMatrix } = mesh;
  const { skinIndex, skinWeight, position } = geometry.attributes;
  const wrist = skeleton.getBoneByName('RightHand')!;
  const right = skeleton.bones.indexOf(wrist);
  const toHand = skeleton.boneInverses[right].clone().multiply(bindMatrix);
  const knuckle = new Bone(),
    tip = new Bone();
  const origin = new Vector3(-0.53, 0.84, 0.101),
    hinge = new Vector3(-0.543, 0.793, 0.101),
    axis = new Vector3(0.38, -0.19, 1).normalize();
  knuckle.name = 'RightKnuckle';
  knuckle.position.copy(origin).applyMatrix4(toHand);
  tip.name = 'RightDigits';
  tip.position.copy(hinge).applyMatrix4(toHand).sub(knuckle.position);
  wrist.add(knuckle);
  knuckle.add(tip);
  axis.transformDirection(toHand);
  // Build both inverse binds from the original wrist. At zero flex each
  // digit retains the original wrist transform in any animation.
  const proximal = skeleton.bones.length;
  const inverse = (pivot: Vector3) =>
    new Matrix4()
      .makeTranslation(-pivot.x, -pivot.y, -pivot.z)
      .multiply(skeleton.boneInverses[right]);
  mesh.bind(
    new Skeleton(
      [...skeleton.bones, knuckle, tip],
      [
        ...skeleton.boneInverses,
        inverse(knuckle.position),
        inverse(knuckle.position.clone().add(tip.position)),
      ],
    ),
    bindMatrix,
  );
  const v = new Vector3();
  for (let i = 0; i < skinIndex.count; i++) {
    if (skinIndex.getX(i) !== right || skinWeight.getX(i) < 0.9999) continue;
    v.fromBufferAttribute(position, i);
    const dist = 0.49 * (-v.x - 0.462) - 0.868 * (v.y - 0.958);
    const lateral = 0.868 * (-v.x - 0.462) + 0.49 * (v.y - 0.958);
    const thumb =
      1 -
      MathUtils.smoothstep(-lateral, 0.032, 0.045) * (1 - MathUtils.smoothstep(dist, 0.169, 0.176));
    const a = MathUtils.smoothstep(dist, 0.144, 0.175) * thumb,
      b = MathUtils.smoothstep(dist, 0.168, 0.191) * thumb;
    if (a <= 0) continue;
    skinIndex.setXYZW(i, right, proximal, proximal + 1, 0);
    skinWeight.setXYZW(i, 1 - a, a - b, b, 0);
  }
  let closed = false;
  return (amount: number) => {
    if (!amount && !closed) return;
    closed = amount > 0;
    knuckle.quaternion.setFromAxisAngle(axis, 0.175 * amount);
    tip.quaternion.setFromAxisAngle(axis, 0.49 * amount);
  };
}
export async function rider(root: Group) {
  const { bone, mixer, actions, scene } = await rig(root, 'veyra');
  // Restrict cloth dye to the torso and sleeves. Skin and hair share the texture.
  const villager = bone('char1') as SkinnedMesh;
  fitProfile(villager);
  const flexHand = gripControls(villager);
  fitEyes(villager.material as MeshStandardMaterial);
  const { skinIndex, skinWeight, position, normal } = villager.geometry.attributes;
  const clothBones = villager.skeleton.bones.map((b) => /Spine|Hips|Shoulder|Arm/.test(b.name));
  const tint = new Float32BufferAttribute(new Float32Array(skinIndex.count * 3).fill(1), 3);
  const clothWeight = new Float32Array(skinIndex.count);
  const clothShade = new Float32Array(skinIndex.count);
  // Work in bind space so duplicate vertices on the curls’ UV seams stay together.
  const curlNormal = new Vector3();
  const ramp = (t: number) => MathUtils.clamp(t, 0, 1);
  for (let i = 0; i < skinIndex.count; i++) {
    const y = position.getY(i);
    if (y > 1.505) {
      const x = position.getX(i),
        z = position.getZ(i);
      const hair = Math.max(
        ramp((y - 1.645) / 0.033),
        ramp((-z - 0.026) / 0.044) * ramp((y - 1.505) / 0.039),
        ramp((Math.abs(x) - 0.082) / 0.026) * ramp((y - 1.59) / 0.021),
      );
      if (hair > 0) {
        // Break up broad tube highlights with curled normals, leaving the scalp intact.
        const weight = hair * hair;
        const bend = x * 136 + z * 87;
        const lifted = y + weight * 0.0038 * Math.sin(bend);
        const twist = lifted * 198 - x * 113;
        curlNormal.fromBufferAttribute(normal, i);
        const slope = weight * 0.0038 * Math.cos(bend) * curlNormal.y;
        curlNormal.x -= slope * 136;
        curlNormal.z -= slope * 87;
        const turn = weight * 0.0032 * Math.cos(twist) * curlNormal.z;
        curlNormal.x += turn * 113;
        curlNormal.y -= turn * 198;
        curlNormal.normalize();
        normal.setXYZ(i, curlNormal.x, curlNormal.y, curlNormal.z);
        const tone =
          0.21 + 0.085 * Math.sin(bend + twist) + 0.07 * Math.sin(x * 460 + z * 100 + y * 61);
        tint.setXYZ(
          i,
          1 + hair * (0.78 * tone - 1),
          1 + hair * (1.1 * tone - 1),
          1 + hair * (1.54 * tone - 1),
        );
        continue;
      }
    }
    if (y > 1.41 && y < 1.65 && position.getZ(i) > 0.02) {
      // Keep the brow, lip and underside of the cheek readable in open sun.
      // This is diffuse occlusion only. The sun still shades the moving face.
      const { smoothstep } = MathUtils;
      const x = Math.abs(position.getX(i));
      const front =
        smoothstep(position.getZ(i), 0.02, 0.079) *
        smoothstep(y, 1.41, 1.49) *
        (1 - smoothstep(y, 1.635, 1.65));
      const socket =
        (1 - smoothstep(Math.abs(x - 0.034), 0.014, 0.036)) *
        (1 - smoothstep(Math.abs(y - 1.596), 0.005, 0.023));
      const lip =
        (1 - smoothstep(Math.abs(y - 1.532), 0.004, 0.014)) * (1 - smoothstep(x, 0.028, 0.06));
      const underside = smoothstep(-normal.getY(i), 0.02, 0.58);
      const ambient =
        (1 - front * (0.08 + 0.33 * socket + 0.25 * lip + 0.23 * underside)) *
        (1 - 0.2 * front * socket);
      tint.setXYZ(i, ambient, ambient, ambient);
    }
    for (let j = 0; j < 4; j++) {
      if (clothBones[skinIndex.getComponent(i, j)]) clothWeight[i] += skinWeight.getComponent(i, j);
    }
    if (clothWeight[i] > 0) {
      // Keep the underside of sleeves shaded and wear the elbows lighter.
      // Store the result once in bind space for every equipment dye.
      const { smoothstep } = MathUtils;
      const x = Math.abs(position.getX(i));
      const sleeve = smoothstep(x, 0.15, 0.3);
      const elbow = sleeve * (1 - smoothstep(Math.abs(x - 0.37), 0.02, 0.086));
      const waist = (1 - sleeve) * (1 - smoothstep(Math.abs(y - 0.97), 0.026, 0.11));
      const underarm = sleeve * smoothstep(-normal.getY(i), 0.12, 0.74);
      const fold = Math.sin(position.getZ(i) * 67 + y * 36 + x * 23);
      clothShade[i] = 0.98 - 0.16 * waist - 0.17 * underarm + 0.11 * elbow + 0.044 * fold;
    }
  }
  villager.geometry.setAttribute('color', tint);
  (villager.material as MeshStandardMaterial).vertexColors = true;
  // Show only Veyra's pose behind an obstruction. Leave the scenery and depth buffer intact.
  const hidden = villager.clone(false);
  hidden.name = 'Obscured rider';
  hidden.material = (villager.material as MeshStandardMaterial).clone();
  Object.assign(hidden.material, {
    side: FrontSide,
    // Alpha blend in the opaque queue. A transparent pass runs after Veyra and
    // incorrectly highlights his own overlapping hair, sleeves and boots.
    transparent: false,
    blending: CustomBlending,
    opacity: 0.77,
    emissive: new Color(0xd49856),
    emissiveIntensity: 0.65,
    depthFunc: GreaterDepth,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  hidden.castShadow = false;
  villager.parent!.add(hidden);
  let dyed = -1;
  const fabrics = Object.values(dyes),
    blades = Object.values(metals),
    paints = Object.values(shields);
  const head = bone('head_end');
  const crown = part(root, (s) => {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        b = a + Math.PI / 6;
      const x = 0.15 * Math.cos(a),
        z = 0.15 * Math.sin(a);
      s.rod(brass, [x, 0, z], [0.15 * Math.cos(b), 0, 0.15 * Math.sin(b)], 0.023, 0.023, 8);
      s.rod(brass, [x, 0, z], [x, i % 2 ? 0.056 : 0.098, z], 0.03, 0.005, 6);
    }
  });
  const drape = mantle(root, bone('neck'));
  const sword = part(root, (s) => {
    s.rod(leather, [0, 0, -0.2], [0, 0, 0.14], 0.026, 0.024, 10);
    s.rod(brass, [0, 0, -0.22], [0, 0, -0.16], 0.041, 0.034, 10);
    s.rod(brass, [-0.17, 0, 0.12], [0.17, 0, 0.12], 0.024, 0.024, 8);
    s.rod(edge, [0, 0, 0.12], [0, 0, 1.12], 0.051, 0.021, 4);
    s.rod(edge, [0, 0, 1.12], [0, 0, 1.29], 0.021, 0.001, 4);
  });
  const sheath = part(root, (s) => {
    s.rod(leather, [0, 0, 0.15], [0, 0, 1.31], 0.068, 0.035, 8);
    s.rod(brass, [0, 0, 0.15], [0, 0, 0.2], 0.073, 0.071, 8);
    s.rod(brass, [0, 0, 1.26], [0, 0, 1.34], 0.041, 0.026, 8);
  });
  const shield = part(root, (s) => {
    s.rod(iron, [-0.045, 0, 0], [0.01, 0, 0], 0.275, 0.275, 32);
    s.rod(brass, [0.01, 0, 0], [0.026, 0, 0], 0.28, 0.28, 32);
    s.rod(0xffffff, [0.026, 0, 0], [0.045, 0, 0], 0.26, 0.26, 32);
    s.rod(brass, [0.045, 0, 0], [0.117, 0, 0], 0.098, 0.045, 16);
  });
  sword.material = metal.clone();
  shield.material = metal.clone();
  const v = new Vector3(),
    target = new Vector3(),
    q = new Quaternion(),
    orient = new Quaternion();
  // Aim each segment in rider space. Keep the rig's bind twist and animated gait.
  function limb(id: string, end: string) {
    const joint = bone(id),
      axis = bone(end).position.clone().normalize(),
      rest = joint.quaternion.clone();
    return (x: number, y: number, z: number, w: number) => {
      if (!w) return;
      joint.parent!.getWorldQuaternion(orient).invert().multiply(root.getWorldQuaternion(q));
      target.set(x, y, z).normalize().applyQuaternion(orient);
      q.setFromUnitVectors(v.copy(axis).applyQuaternion(rest), target).multiply(rest);
      joint.quaternion.slerp(q, w);
    };
  }
  const shoulder = new Vector3(),
    elbow = new Vector3(),
    wrist = new Vector3(),
    axis = new Vector3();
  // Fit either pair of segments without changing their lengths or bind twist.
  function reachJoint(
    end: Object3D,
    first: ReturnType<typeof limb>,
    second: ReturnType<typeof limb>,
    weight: number,
    poleX: number,
    poleY: number,
    poleZ: number,
  ) {
    root.worldToLocal(end.parent!.parent!.getWorldPosition(shoulder));
    root.worldToLocal(end.parent!.getWorldPosition(elbow));
    const a = shoulder.distanceTo(elbow);
    const b = elbow.distanceTo(root.worldToLocal(end.getWorldPosition(v)));
    wrist.sub(shoulder);
    const d = Math.max(wrist.length(), 0.001);
    axis.copy(wrist).divideScalar(d);
    const along = (d * d + a * a - b * b) / (2 * d);
    elbow.set(poleX, poleY, poleZ);
    elbow
      .addScaledVector(axis, -elbow.dot(axis))
      .normalize()
      .multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along)))
      .addScaledVector(axis, along);
    wrist.sub(elbow);
    first(elbow.x, elbow.y, elbow.z, weight);
    second(wrist.x, wrist.y, wrist.z, weight);
  }
  function faceJoint(end: Object3D, rotation: Quaternion, weight: number) {
    end.parent!.getWorldQuaternion(orient).invert().multiply(root.getWorldQuaternion(q));
    end.quaternion.slerp(orient.multiply(rotation), weight);
  }
  const limbs = [-1, 1].map((sign) => {
    const s = sign < 0 ? 'Right' : 'Left';
    const hand = bone(s + 'Hand');
    const foot = bone(s + 'Foot');
    const sole = root
      .getWorldQuaternion(new Quaternion())
      .invert()
      .multiply(foot.getWorldQuaternion(q));
    return {
      sign,
      upper: limb(s + 'Arm', s + 'ForeArm'),
      lower: limb(s + 'ForeArm', s + 'Hand'),
      thigh: limb(s + 'UpLeg', s + 'Leg'),
      shin: limb(s + 'Leg', s + 'Foot'),
      hand,
      foot,
      sole,
      plant: new Vector3(),
      sampled: hand.quaternion.clone(),
      // Veyra's local wrist axes are mirrored. Rest fingers down, thumbs forward.
      relaxed: new Quaternion(0.175, -0.46 * sign, 0.28 * sign, 0.82).normalize(),
    };
  });
  // The kitchen solves Helena's offer after the rider pose. Reuse this rig's
  // arm lengths so the reaching palm meets the actual underside of her loaf.
  const right = limbs[0];
  const support = new Quaternion().setFromUnitVectors(
    new Vector3(0, 1, 0),
    new Vector3(0.42, 0.05, 0.91).normalize(),
  );
  steadyLoaf.set(right.hand, (loaf, weight) => {
    loaf.getWorldPosition(wrist);
    wrist.x += 0.14;
    wrist.y -= 0.107;
    wrist.z -= 0.22;
    root.worldToLocal(wrist);
    reachJoint(right.hand, right.upper, right.lower, weight, -0.35, -1, 0);
    faceJoint(right.hand, support, weight);
  });
  const stance = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'].map((name) => {
    const joint = bone(name);
    return { joint, rest: joint.quaternion.clone() };
  });
  const parcel = part(root, (s) => {
    s.loft(0x99522d, 10, [
      [-0.16, 0.16, 0.085],
      [-0.115, 0.234, 0.12],
      [0.082, 0.23, 0.12],
      [0.135, 0.19, 0.09],
    ]);
    s.loft(0x67351c, 10, [
      [0.008, 0.239, 0.126],
      [0.105, 0.241, 0.126],
      [0.14, 0.2, 0.105],
    ]);
    for (const x of [-0.14, 0.14]) s.rod(0xdba555, [x, -0.13, 0.091], [x, 0.135, 0.104], 0.012);
    s.rod(brass, [0, 0.04, 0.113], [0, 0.04, 0.14], 0.037);
    for (let i = -1; i <= 1; i++)
      s.rod(0xe0c595, [-0.15, 0.13, i * 0.043], [0.15, 0.13, i * 0.043], 0.029);
  });
  const makeBasket = (fruit: boolean) =>
    part(root, (s) => {
      s.loft(0x99522d, 12, [
        [-0.18, 0.24, 0.16],
        [0.09, 0.31, 0.21],
      ]);
      for (const y of [-0.11, -0.05, 0.02, 0.09]) {
        const radius = 0.3 + y * 0.25;
        s.loft(0xe2ae63, 12, [
          [y, radius, radius * 0.7],
          [y + 0.02, radius, radius * 0.7],
        ]);
      }
      if (fruit) {
        for (const z of [-0.08, 0.08])
          for (const x of [-0.17, 0, 0.17]) {
            s.loft(x < 0 ? 0xc93425 : x > 0 ? 0x9dbc41 : 0xffab28, 8, [
              [0.06, 0.05, 0.05, z, x],
              [0.14, 0.092, 0.092, z, x],
              [0.21, 0.035, 0.035, z, x],
            ]);
          }
        return;
      }
      for (const z of [-0.1, 0, 0.1]) {
        s.rod(0x99c4cc, [-0.22, 0.12, z], [0.19, 0.14, z], 0.06);
        for (const sign of [-1, 1])
          s.rod(0x708b98, [0.17, 0.14, z], [0.29, 0.15 + sign * 0.05, z], 0.026);
      }
    });
  const basket = makeBasket(false),
    produce = makeBasket(true);
  const boards = part(root, timber),
    bricks = part(root, (s) => masonry(s, true)),
    stone = part(root, (s) => masonry(s, false)),
    loaves = part(root, bread);
  const goods = {
    nets: boards,
    kiln: bricks,
    forge: stone,
    hoist: boards,
    vine: produce,
    cloth: boards,
    grain: loaves,
    salt: loaves,
  };
  let exchanged: Mesh | undefined;
  boards.visible = bricks.visible = stone.visible = loaves.visible = false;
  orderActor(root);
  hidden.renderOrder = 2;
  const spine = bone('Spine'),
    bindSpine = spine.quaternion.clone();
  const hips = bone('Hips'),
    rest = hips.position.clone();
  // Save the underlying clip before applying a loaded pose. The mixer skips
  // unchanged tracks on stops, re-grips and pauses.
  const waist = bone('Spine02'),
    neck = bone('neck');
  const braced = [
    hips,
    waist,
    neck,
    spine,
    ...limbs.flatMap(({ hand, foot }) => [
      hand.parent!.parent!,
      hand.parent!,
      foot.parent!.parent!,
      foot.parent!,
      foot,
    ]),
  ].map((joint) => ({ joint, sampled: new Quaternion() }));
  const hipsSample = new Vector3(),
    rollBoot = new Quaternion();
  const palmForward = new Quaternion(0, Math.cos(0.16), Math.sin(0.16), 0);
  const across = new Vector3(1, 0, 0);
  // Seat the palm after the exchange has turned the visible body for this frame.
  const palmAxis = new Vector3(0, 1, 0);
  const caseRotation = new Quaternion();
  caseGrip.set(right.hand, (point, weight) => {
    root.worldToLocal(wrist.copy(point));
    root.worldToLocal(right.hand.parent!.parent!.getWorldPosition(shoulder));
    axis.subVectors(wrist, shoulder).normalize();
    caseRotation.setFromUnitVectors(palmAxis, axis);
    wrist.addScaledVector(axis, -0.08);
    reachJoint(right.hand, right.upper, right.lower, weight, -0.55, -1, 0);
    faceJoint(right.hand, caseRotation, weight);
    flexHand(weight);
  });
  const ropeGrip = new Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2);
  const ropePoint = new Vector3();
  const keyhole = new Vector3(),
    lockGrip = new Quaternion();
  const previousGrip = new Vector3();
  const stride = new Vector3();
  let steering = false;
  let pivot = 0,
    lastYaw = 0;
  let contact = 0,
    footContact = 0,
    casting = false,
    paying = false,
    greeting = false,
    rescuing = false,
    untying = 0,
    keyLean = 0,
    lockTime = 0,
    signaling = 0,
    effort = 0,
    strain = 0,
    pressure = 0,
    impactTime = 0.4,
    steps = 0.5;
  return (
    dt: number,
    pace: number,
    seat: number,
    air: number,
    attack: number,
    guard: number,
    t: number,
    mount: ReturnType<typeof transfer>,
    side: number,
    move: Move,
    swim: number,
    gear: Gear,
    outfit: number,
    draw: number,
    equip: number,
    reverse: boolean,
    recoil: number,
    handling: string | undefined,
    elapsed: number,
    loaded: boolean,
    fish: boolean,
    exchange?: Exchange,
    seller?: Palm,
    receiver?: Vector3,
    axleRise?: number,
    castSource?: Vector3,
    cartOpposed = false,
  ) => {
    if (dyed !== gear.dye) {
      dyed = gear.dye;
      const c = new Color(fabrics[dyed]);
      clothWeight.forEach((w, i) => {
        if (w <= 0) return;
        const k = w * clothShade[i];
        tint.setXYZ(i, 1 - w + k * c.r, 1 - w + k * c.g, 1 - w + k * c.b);
      });
      tint.needsUpdate = true;
    }
    sword.material.color.setHex(blades[gear.metal]);
    shield.material.color.setHex(paints[gear.shield]);
    const { swing, twist, lean, pitch, yaw, counter } = blade(move, attack);
    const bash = move === 'bash' ? Math.sin(attack * Math.PI) ** 2 : 0;
    const stroke = t * 5;
    sheath.visible = swim < 0.48 && (gear.carry === 1 || gear.carry === 2);
    sword.visible = swim < 0.48 && (draw > 0 || sheath.visible);
    shield.visible = swim < 0.48 && (equip > 0 || gear.carry === 1 || gear.carry === 3);
    // When the guard drives the released handles back at Veyra, keep
    // stepping away from the axle even after both hands have let go.
    const recoilStep = steering && handling === 'return-walk' && reverse;
    const returning = handling === 'return-walk' && !reverse;
    const wasTurning = pivot > 0;
    // A tight corner can turn the body with almost no forward travel.
    // Take short alternating steps until the walk clip can carry the weight.
    if (returning && !steering && pace * 5.6 < 1) {
      const arc = Math.abs(Math.sin(root.rotation.y - lastYaw));
      if (dt > 0 && (arc || pace)) pivot += Math.max(dt * 3.6, arc);
    } else pivot = 0;
    lastYaw = root.rotation.y;
    const pivotLift = pivot
      ? 0.095 * Math.sin(Math.PI * pivot) * (1 - MathUtils.smoothstep(pace * 5.6, 0.46, 1))
      : 0;
    const motion =
        axleRise !== undefined || recoilStep ? 0 : (1 - seat) * (1 - air) * Math.min(1, pace * 5.6),
      run = motion * MathUtils.smoothstep(pace, 0.41, 0.72);
    actions.walk.weight = motion - run;
    actions.run.weight = run;
    actions.walk.timeScale = (reverse ? -1 : 1) * MathUtils.clamp((pace * 5.6) / 1.35, 0.1, 1.6);
    actions.run.timeScale = (reverse ? -1 : 1) * MathUtils.clamp(pace * 1.25, 0.64, 1.25);
    // Three can skip unchanged tracks. Restore the clip before applying any wrist blend.
    if (footContact || casting || paying || greeting || rescuing || wasTurning) {
      hips.position.copy(hipsSample);
      for (const { joint, sampled } of braced) joint.quaternion.copy(sampled);
    }
    for (const { hand, sampled } of limbs) hand.quaternion.copy(sampled);
    // The muted walk clip keeps ticking while pushing. Resume on the
    // matching lead foot, just before heel strike, regardless of wait time.
    if (steering && returning && footContact === 1)
      actions.walk.time = Math.floor(steps) % 2 ? 0.67 : 0.15;
    mixer.update(dt);
    const pushing = handling === 'wagon-push' || handling === 'wagon-strain';
    strain = MathUtils.damp(strain, handling === 'wagon-strain' ? 1 : 0, 9, dt);
    casting = !!handling?.startsWith('purse-take-');
    contact = MathUtils.clamp(contact + (pushing ? dt / 0.24 : -dt / 0.32), 0, 1);
    footContact = MathUtils.clamp(
      footContact + (pushing || recoilStep ? dt / 0.24 : -dt / 0.32),
      0,
      1,
    );
    paying = !!receiver;
    greeting = handling === 'greet' || handling === 'clasp';
    const snatch = handling === 'snatch-key' && castSource;
    const unlocking = handling === 'unlock-marcus' && castSource;
    // A cancelled turn draws the key back along the insertion path. Store the
    // socket relative to Veyra so that she can move away during the recovery.
    if (unlocking) {
      root.worldToLocal(keyhole.copy(unlocking));
      lockTime = Math.max(elapsed, lockTime - 2.25 * dt);
    } else if (lockTime > 0) {
      lockTime = handling || lockTime >= 0.88 ? 0 : Math.max(0, lockTime - 2.25 * dt);
    }
    const clearing = handling === 'clear-wheel';
    rescuing =
      clearing ||
      !!snatch ||
      lockTime > 0 ||
      handling === 'break-hold' ||
      handling === 'untie-tomas' ||
      handling === 'signal-rook' ||
      untying > 0 ||
      signaling > 0;
    if (footContact || casting || paying || greeting || rescuing || pivot) {
      hipsSample.copy(hips.position);
      for (const { joint, sampled } of braced) sampled.copy(joint.quaternion);
    }
    if (footContact) {
      let drive = pace * 5.6;
      if ((pushing && axleRise !== undefined) || recoilStep) {
        // A pivot sweeps the rear handles sideways even with a stopped axle.
        // Measure the displacement here so the planted boot can oppose a turn
        // and the same leg can absorb the guard pushing the load backwards.
        if (!steering) {
          previousGrip.copy(root.position);
          steps = 0.5;
          stride.set(0, 0, 0);
          for (const { sign, plant } of limbs)
            root.localToWorld(plant.set(sign * 0.177, 0, -0.045));
        }
        root.worldToLocal(v.copy(previousGrip)).negate();
        previousGrip.copy(root.position);
        const distance = Math.hypot(v.x, v.z);
        if (distance > 1e-6 && dt > 0) {
          const length = 0.4 - (0.18 * Math.abs(v.x)) / distance;
          stride.set(v.x, 0, v.z).multiplyScalar(length / distance);
          // Cross support changes in short increments. A slow frame can span
          // both the old foot landing and the new foot lifting during a turn.
          const count = Math.min(8, Math.ceil(distance / 0.04));
          const increment = distance / (length * count);
          for (let i = count - 1; i >= 0; i--) {
            steps += increment;
            const swing = Math.floor(steps) % 2 ? 1 : 0;
            const { sign, plant } = limbs[swing];
            const lead = MathUtils.smoothstep(steps % 1, 0, 1);
            const offset = 0.5 * lead - increment * i;
            root.worldToLocal(v.copy(plant));
            target.set(sign * 0.177 + stride.x * offset, v.y, -0.045 + stride.z * offset);
            // A reversal cannot redirect an airborne boot in one frame.
            v.add(
              target
                .sub(v)
                .multiplyScalar(lead)
                .clampLength(0, (distance * 2.55) / count),
            );
            const other = root.worldToLocal(target.copy(limbs[1 - swing].plant));
            v.x = sign * Math.max(sign * v.x, sign * other.x + 0.147);
            root.localToWorld(plant.copy(v));
          }
          drive = distance / dt;
        }
      } else if (pushing) steps += (drive * dt) / 0.48;
      effort = MathUtils.damp(effort, pushing || recoilStep ? Math.min(1, drive) : 0, 12, dt);
    } else {
      steps = 0.5;
      effort = 0;
    }
    steering = pushing ? axleRise !== undefined : steering && footContact > 0;
    // The guard catches the board before the wheels slow. Absorb that first
    // hit once, then press back. Taking a stationary bar again has no impact.
    if (steering) {
      if (cartOpposed && pressure < 0.01 && contact === 1 && pace > 0.025 && !reverse)
        impactTime = 0;
      impactTime = Math.min(0.4, impactTime + dt);
      pressure = MathUtils.damp(pressure, Number(cartOpposed), 11, dt);
    } else {
      impactTime = 0.4;
      pressure = 0;
    }
    const brace = MathUtils.smoothstep(contact, 0, 1);
    const legBrace = MathUtils.smoothstep(footContact, 0, 1);
    const step = Math.floor(steps),
      u = steps - step;
    const support = step % 2 ? -1 : 1;
    const arc = (4 * u * (1 - u)) ** 2 * effort;
    hips.position.z = rest.z;
    if (!motion) {
      hips.position.y = rest.y + 0.48 * Math.sin(2.7 * t);
      for (const { joint, rest } of stance) joint.quaternion.copy(rest);
    }
    scene.rotation.set(pace * (reverse ? -0.09 : 0.09) + air * 0.07, 0, 0);
    spine.quaternion.slerp(bindSpine, 1 - motion);
    spine.rotateY(twist);
    const lifting = handling === 'cart-lift';
    const righting = handling === 'right-cart' || handling === 'lower-cart';
    const held = righting ? liftTime(handling, elapsed) : 0;
    const grasp =
      MathUtils.smoothstep(held, 0, 0.35) * (1 - MathUtils.smoothstep(held, 1.51, liftDuration));
    // Bend the knees under the load. The rig stores hip offsets in centimetres.
    const squat = grasp * (0.18 + 0.13 * cartTilt(held));
    if (squat) hips.position.y -= squat * 100;
    const handoff =
      !loaded &&
      (fish || handling === 'trade-bake' || handling === 'trade-sale' || handling === 'trade-meal');
    const receiving =
      !loaded &&
      !fish &&
      elapsed < 0.98 &&
      handling?.startsWith('trade-') &&
      isFruit(Number(handling.slice(6)));
    loaded ||= fish || !!receiving;
    const giving =
      (handling === 'deliver' ||
        handling === 'workshop' ||
        handling === 'trade-bake' ||
        handling === 'trade-meal' ||
        handling === 'trade-sale') &&
      !loaded;
    const pickup = receiving || ((handling === 'deliver' || lifting) && loaded);
    const phase = MathUtils.clamp(
      righting ? held / liftDuration : elapsed / (lifting ? 1.18 : 0.98),
      0,
      1,
    );
    const free =
      (1 - seat) * (1 - air) * (1 - swim) * (1 - Math.max(draw, equip, guard, Number(attack < 1)));
    // A greeting has a single reaching arm. The pickup bend would otherwise
    // throw the free wrist forward and pull the head down during the clasp.
    const purseSide = handling?.startsWith('purse-') ? (handling.endsWith('right') ? -1 : 1) : 0;
    const pull = casting ? MathUtils.smoothstep(elapsed, purseTake.lift, purseTake.receive) : 0;
    // On the street she approaches the rear board head-on. Turn the reach
    // toward the purse instead of using the lean over the saddle's flank.
    let forwardCast = 0;
    if (casting && castSource) {
      root.worldToLocal(target.copy(castSource));
      forwardCast = MathUtils.smoothstep(target.z, 0, Math.abs(target.x) + 0.25);
    }
    const castDrive = casting
      ? MathUtils.smoothstep(elapsed, 0.08, purseTake.catch) * (1 - pull)
      : 0;
    const purseReach = casting
      ? MathUtils.smoothstep(elapsed, 0, purseTake.catch) *
        (1 - MathUtils.smoothstep(elapsed, purseTake.receive, purseTake.stow))
      : purseSide
        ? MathUtils.smoothstep(elapsed, 0, 0.22) * (1 - MathUtils.smoothstep(elapsed, 0.34, 0.68))
        : 0;
    const freeing = (handling === 'untie-tomas' || handling === 'break-hold') && castSource;
    const calling = handling === 'signal-rook';
    // One hand stays on the reins. Raise the other, then cut outward across the lane.
    const order = clearing
      ? seat *
        MathUtils.smoothstep(elapsed, 0, 0.17) *
        (1 - MathUtils.smoothstep(elapsed, 0.57, 0.88))
      : 0;
    const outward = order ? MathUtils.smoothstep(elapsed, 0.18, 0.48) : 0;
    const pullKey = snatch ? MathUtils.smoothstep(elapsed, 0.36, 0.63) : 0;
    if (freeing) ropePoint.copy(freeing);
    if (lockTime) {
      const lift = MathUtils.smoothstep(lockTime, 0.22, 0.48);
      ropePoint.copy(keyhole);
      ropePoint.z -=
        0.277 -
        0.102 * MathUtils.smoothstep(lockTime, 0.48, 0.6) +
        0.09 * MathUtils.smoothstep(lockTime, 0.88, 1.03);
      ropePoint.lerp(root.worldToLocal(hips.localToWorld(target.copy(roadKeyBelt))), 1 - lift);
      // Clear the belt and elbow out to the side, then guide the teeth
      // straight into the lock. Interruptions unwind along the same arc.
      const sweep = 4 * lift * (1 - lift);
      ropePoint.x -= 0.18 * sweep;
      ropePoint.y += 0.1 * sweep;
      ropePoint.z -= 0.09 * sweep;
      root.localToWorld(ropePoint);
      const roll = 0.63 * MathUtils.smoothstep(lockTime, 0.6, 0.88);
      lockGrip.set(0, 0, Math.sin(roll), Math.cos(roll)).multiply(ropeGrip);
    }
    if (snatch) {
      // Lift the ring off the hook before folding the elbow to tuck it into the belt.
      root.worldToLocal(ropePoint.copy(snatch));
      ropePoint.lerp(target.set(-0.245, 1.267, 0.33), pullKey);
      ropePoint.lerp(
        root.worldToLocal(hips.localToWorld(target.copy(roadKeyBelt))),
        MathUtils.smoothstep(elapsed, 0.61, 0.81),
      );
      root.localToWorld(ropePoint);
    }
    keyLean = Math.max(
      0,
      keyLean - dt * 4.5,
      snatch ? MathUtils.smoothstep(elapsed, 0, 0.29) * (1 - pullKey) : 0,
    );
    // Unwind the same reach when the key is released midway.
    untying = Math.max(
      0,
      untying - dt * (snatch || lockTime ? 12 : 3.8),
      MathUtils.smoothstep(lockTime, 0, 0.18) * (1 - MathUtils.smoothstep(lockTime, 0.89, 1.14)),
      snatch
        ? MathUtils.smoothstep(elapsed, 0.015, 0.29) *
            (1 - MathUtils.smoothstep(elapsed, 0.84, 0.94))
        : 0,
      freeing ? MathUtils.smoothstep(elapsed, 0.21, 0.56) : 0,
    );
    signaling = Math.max(
      0,
      signaling - dt * 4.5,
      calling
        ? MathUtils.smoothstep(elapsed, 0, 0.28) * (1 - MathUtils.smoothstep(elapsed, 0.49, 0.85))
        : 0,
    );
    const clasp = greeting
      ? MathUtils.smoothstep(elapsed, 0, 0.58) * (1 - MathUtils.smoothstep(elapsed, 2.25, 2.94))
      : 0;
    const bend =
      greeting || pushing || purseSide || freeing || snatch || lockTime || calling || clearing
        ? 0
        : righting
          ? grasp * (0.65 + 0.42 * cartTilt(held)) * free
          : Math.sin(phase * Math.PI) ** 2 * free;
    const stow = receiving ? 1 - MathUtils.smoothstep(phase, 0.74, 1) : 1;
    const grip =
      stow *
      free *
      (loaded
        ? pickup
          ? MathUtils.smoothstep(phase, 0.15, 0.55)
          : 1
        : giving
          ? 1 - MathUtils.smoothstep(phase, 0.52, 0.96)
          : 0);
    const reachWeight = exchange
      ? MathUtils.smoothstep(phase, 0, 0.33) * (1 - MathUtils.smoothstep(phase, 0.69, 1)) * free
      : Math.max(bend, grip);
    spine.rotateX(
      0.19 * untying +
        0.44 * keyLean +
        0.046 * clasp +
        bend * (righting ? 0.76 : lifting ? 0.68 : pickup ? 0.46 : 0.24) +
        lean +
        mount.lean -
        swim * 0.32 -
        0.14 * recoil +
        0.35 * forwardCast * castDrive,
    );
    spine.rotateZ(
      -(casting ? (0.99 - 0.92 * pull) * (1 - 0.9 * forwardCast) : 0.78) * purseSide * purseReach +
        0.09 * recoil +
        (move === 'retreat' ? 0.18 : move === 'reverse' ? -0.1 : 0) * swing,
    );
    if (lockTime) {
      const brace =
        MathUtils.smoothstep(lockTime, 0.04, 0.4) *
        (1 - MathUtils.smoothstep(lockTime, 0.87, 1.14));
      spine.rotateZ(-0.16 * brace);
      neck.rotateZ(-0.06 * brace);
    }
    if (keyLean) {
      spine.rotateY(0.33 * keyLean);
      neck.rotateX(0.18 * keyLean);
      neck.rotateY(-0.32 * keyLean);
    }
    if (order) {
      neck.rotateY(-0.28 * order);
      neck.rotateX(0.09 * order);
    }
    if (greeting) {
      const listen =
        MathUtils.smoothstep(elapsed, -0.66, -0.09) - MathUtils.smoothstep(elapsed, 0, 0.38);
      neck.rotateX(-0.05 * listen);
      neck.rotateZ(-0.04 * listen);
    }
    if (clasp) {
      // Look down the reaching arm first. Follow with the shoulder, then
      // meet Marcus's eyes while the hands are still clasped.
      const glance =
        MathUtils.smoothstep(elapsed, 0, 0.39) - MathUtils.smoothstep(elapsed, 0.58, 1.04);
      const press =
        MathUtils.smoothstep(elapsed, 0.12, 0.61) - MathUtils.smoothstep(elapsed, 0.77, 1.58);
      spine.rotateX(0.054 * press);
      spine.rotateY(0.061 * press);
      neck.rotateY(-0.23 * glance - 0.061 * press);
      neck.rotateX(0.33 * glance - 0.052 * press - 0.04 * clasp);
    }
    if (paying) {
      spine.rotateY(0.39 * purseSide * purseReach);
      neck.rotateY(0.53 * purseSide * purseReach);
      neck.rotateX(0.22 * purseReach);
    }
    if (casting) {
      // Leave the seat planted. Turn to the load, then bring the shoulders back
      // before the elbow folds so the purse travels outside the horse's flank.
      spine.rotateY(purseSide * purseReach * (0.4 - 0.55 * pull - 0.63 * forwardCast * castDrive));
      neck.rotateX(0.25 * purseReach - 0.42 * forwardCast * castDrive);
      neck.rotateY((0.56 - 0.33 * forwardCast) * purseSide * purseReach);
      neck.rotateZ(0.34 * purseSide * purseReach * (1 - pull) * (1 - forwardCast));
    }
    // A completed delivery can remain the current action until the next interaction.
    const release = !handling || greeting ? 1 : MathUtils.smoothstep(phase, 0.72, 1);
    const idle =
      loaded || exchange || pushing ? 0 : release * free * (1 - motion) * (1 - mount.step);
    if (legBrace) {
      // Shift weight onto the planted leg. Drive from the waist, then raise
      // the gaze so Veyra looks over the load as the shoulders drop.
      const pushBack = pressure * brace;
      const yieldToGuard =
        MathUtils.smoothstep(impactTime, 0, 0.12) - MathUtils.smoothstep(impactTime, 0.12, 0.4);
      hips.position.lerp(
        target.set(
          support * 3.8 * arc,
          (steering ? 84.5 + 4.8 * (legBrace - brace) : 87.5) -
            4.2 * effort +
            3.4 * arc -
            10 * strain -
            pushBack * (2.8 * (1 - strain) + 5 * yieldToGuard),
          3.8 + 2.5 * arc,
        ),
        legBrace,
      );
      const lean = 0.5 + 0.16 * effort + 0.14 * arc + 0.29 * strain;
      waist.rotateX(lean * brace + pushBack * (0.14 - 0.37 * yieldToGuard));
      waist.rotateY(0.115 * Math.cos(steps * Math.PI) * brace * effort);
      spine.rotateX(-0.09 * brace);
      neck.rotateX(-0.64 * lean * brace + pushBack * (0.58 * yieldToGuard - 0.23));
    }
    for (const {
      sign,
      upper,
      lower,
      thigh,
      shin,
      hand,
      foot,
      sole,
      plant,
      sampled,
      relaxed,
    } of limbs) {
      const swordArm = sign < 0;
      sampled.copy(hand.quaternion);
      if (idle && !(swordArm && sheath.visible)) {
        hand.quaternion.slerp(relaxed, idle * (swordArm ? 1 - clasp : 1));
      }
      const ready = swordArm ? draw : equip;
      const pull = Math.sin(Math.PI * ready);
      const lunge = swordArm ? swing * draw : Math.max(guard, bash);
      const poseWeight = 1 - motion * (1 - lunge) * (1 - 0.58 * ready);
      const lift =
        swordArm && move === 'overhead'
          ? MathUtils.smoothstep(attack, 0, 0.27) * (1 - MathUtils.smoothstep(attack, 0.36, 0.58))
          : 0;
      const reach = swordArm ? (move === 'thrust' ? swing : 0) : bash;
      const near = sign === side;
      const mix = Math.max(swim, seat, near ? mount.reach : mount.swing, air * (1 - seat));
      const sweep = near ? 0 : mount.swing;
      thigh(
        sign * (0.28 * seat + 0.07 + 0.18 * sweep),
        -0.25 + (near ? 0.26 * mount.reach : 0.34 * sweep),
        0.22 - 0.62 * sweep + swim * 0.13 * sign * Math.sin(stroke),
        mix,
      );
      shin(sign * 0.026, -0.37, -0.12 - air * 0.16, mix);
      if (legBrace) {
        // Oppose actual travel throughout stance. Only the recovering knee
        // comes forward, with a lifted heel and a soft landing at contact.
        const swing = sign !== support;
        // The guard can reverse a stalled cart before the next footfall.
        // Clear the toes on that short recovery step, then settle at rest.
        const recovery =
          steering && swing
            ? Math.sin(Math.PI * u) *
              Math.min(1, 3 * effort) *
              (1 - MathUtils.smoothstep(effort, 0.63, 1))
            : 0;
        const lift = swing ? Math.max(arc, recovery) : 0;
        const advance = swing ? 2 * u * u * (3 - 2 * u) - 1 : 0;
        const pitch = (0.53 - 0.71 * u) * lift;
        wrist.set(
          sign * (0.148 + 0.018 * lift),
          0.142 + 0.115 * lift,
          (0.5 - u + advance) * 0.48 - 0.045,
        );
        if (steering) {
          root.worldToLocal(v.copy(plant));
          // Release a stretched boot at the limit of knee reach. Lowering the
          // entire rig here would drive both hands through the fixed handles.
          const fromHip = target.set(sign * 0.09, v.y, 0.04);
          v.sub(fromHip).clampLength(0, 0.38).add(fromHip);
          root.localToWorld(plant.copy(v));
          wrist.x = v.x;
          wrist.z = v.z;
        }
        // Set the free boot down and turn off it before the other leg
        // follows. Rotating both legs toward the clip slides both soles.
        const steppingOff = steering && returning;
        if (steppingOff) {
          if (swing) wrist.y = MathUtils.lerp(0.142, wrist.y, Math.max(0, 4 * footContact - 3));
          const progress = MathUtils.smoothstep(
            1 - footContact,
            swing ? 0.64 : 0.12,
            swing ? 1 : 0.74,
          );
          root.worldToLocal(foot.getWorldPosition(v));
          wrist.lerp(v, progress);
          wrist.y += 0.165 * Math.sin(Math.PI * progress);
        }
        reachJoint(foot, thigh, shin, steppingOff ? 1 : legBrace, sign * 0.065, 0, 1);
        faceJoint(foot, rollBoot.setFromAxisAngle(across, pitch).multiply(sole), legBrace);
      } else if (sign * pivotLift > 0) {
        root.worldToLocal(foot.getWorldPosition(wrist));
        wrist.y += sign * pivotLift;
        root.getWorldQuaternion(rollBoot).invert().multiply(foot.getWorldQuaternion(q));
        reachJoint(foot, thigh, shin, 1, sign * 0.065, 0, 1);
        faceJoint(foot, rollBoot, 1);
      }
      if (squat) {
        const height = 0.71 - squat;
        const knee = (height * height + 0.382 ** 2 - 0.331 ** 2) / (2 * height);
        const forward = Math.sqrt(0.382 ** 2 - knee ** 2);
        const weight = MathUtils.smoothstep(grasp, 0, 0.25);
        thigh(sign * 0.06, -knee, forward, weight);
        shin(-sign * 0.03, knee - height, -forward, weight);
      }
      upper(
        sign * (0.09 + 0.15 * pull + 0.13 * lunge - 0.18 * lift),
        -0.28 + 0.43 * lift + 0.27 * lunge + 0.1 * mount.reach,
        0.045 -
          0.19 * pull +
          (swordArm ? 0 : 0.2 * bash - 0.16 * recoil) +
          0.21 * lunge +
          0.09 * seat +
          0.21 * mount.reach,
        poseWeight,
      );
      lower(
        -sign * 0.04,
        -0.18 + 0.21 * lift + 0.22 * lunge + 0.16 * seat,
        0.035 + 0.175 * ready + 0.12 * pull + 0.12 * reach + 0.1 * lunge,
        poseWeight,
      );
      if (swim > 0) {
        const beat = stroke + (swordArm ? 0 : Math.PI);
        upper(sign * 0.2, 0.42 * Math.cos(beat), 0.36 * Math.sin(beat), swim);
        lower(-sign * 0.05, 0.26 * Math.cos(beat - 0.8), 0.23 * Math.sin(beat - 0.8), swim);
      }
      if (reachWeight > 0) {
        upper(
          sign * 0.07,
          exchange ? -0.18 : -0.29,
          exchange ? 0.3 : 0.15 + 0.13 * bend,
          reachWeight,
        );
        lower(
          -sign * 0.061,
          exchange
            ? -0.05
            : 0.07 - 0.26 * bend + (lifting ? 0.2 * Math.sin(phase * Math.PI * 2 - Math.PI) : 0),
          0.28,
          reachWeight,
        );
      }
      if (grasp > 0) {
        const grip = cartGrip(sign, held);
        root.worldToLocal(wrist.set(grip.x, root.position.y + grip.y, grip.z));
        reachJoint(hand, upper, lower, grasp, sign * 0.66, -1, 0);
      } else if (brace) {
        // Press the palm against the back of the bar. The rear board sits
        // immediately behind it, so fingers point up rather than through it.
        wrist.set(
          sign * pushBar.x,
          0.5 + pushBar.y - 0.1 + (axleRise ?? 0),
          rearOffset + pushBar.z - 0.099 - 0.142 * Math.sin(Math.PI * (steering ? contact : brace)),
        );
        reachJoint(hand, upper, lower, brace, sign * 0.9, -1, 0);
        faceJoint(hand, palmForward, MathUtils.smoothstep(contact, 0, 0.7));
      }
      if (casting && sign === purseSide) {
        const haul = MathUtils.smoothstep(elapsed, 0.57, purseTake.receive);
        const extend = MathUtils.smoothstep(elapsed, 0.14, purseTake.catch);
        const tuck = MathUtils.smoothstep(elapsed, purseTake.receive, purseTake.stow);
        upper(
          sign * (0.36 - 0.16 * haul - (0.21 - 0.12 * haul) * forwardCast),
          -0.08 + forwardCast * (0.15 * castDrive - 0.22),
          -0.08 - 0.13 * haul + forwardCast * (0.14 + 0.27 * castDrive + 0.16 * haul),
          purseReach,
        );
        lower(
          sign * (0.25 - 0.19 * haul - forwardCast * (0.22 - 0.24 * haul)),
          0.21 - 0.31 * extend + 0.21 * haul + 0.27 * tuck + 0.23 * forwardCast,
          0.24 - 0.33 * extend + 0.37 * haul + forwardCast * (0.42 * castDrive - 0.15 * haul),
          purseReach,
        );
      } else if (casting && seat) {
        upper(sign * 0.09, -0.21, 0.19, purseReach * seat);
        lower(-sign * 0.19, -0.09, 0.2, purseReach * seat);
      } else if (purseReach && sign === purseSide) {
        upper(sign * 0.32, -0.16, 0.1, purseReach);
        lower(sign * 0.29, -0.05, 0.14, purseReach);
        if (receiver) {
          root.worldToLocal(wrist.copy(receiver));
          reachJoint(hand, upper, lower, purseReach, sign * 0.45, -1, -0.45);
        }
      }
      if (swordArm) {
        // Take his weight after contact. Open before the arm withdraws.
        const gripRise = greeting
          ? MathUtils.smoothstep(elapsed, 0.6, 0.98) *
            (1 - MathUtils.smoothstep(elapsed, 1.53, 2.17))
          : 0;
        flexHand(Math.max(gripRise, MathUtils.smoothstep(untying, 0.87, 1)));
        // The same grip drives the key's socket through a cancelled reach.
        hand.userData.keyPitch =
          lockTime >= 0.2
            ? (-Math.PI / 2) * (1 + MathUtils.smoothstep(lockTime, 0.25, 0.48))
            : undefined;
        if (untying) {
          // RightHand is the wrist. Seat the center of the palm, 8 cm beyond it.
          root.worldToLocal(wrist.copy(ropePoint));
          wrist.z -= 0.08;
          reachJoint(hand, upper, lower, untying, sign * 0.46, -1, -0.24);
          faceJoint(hand, lockTime ? lockGrip : ropeGrip, untying);
        } else if (order) {
          upper(sign * (0.22 + 0.14 * outward), 0.13 - 0.12 * outward, 0.2 - 0.13 * outward, order);
          lower(sign * (0.04 + 0.31 * outward), 0.31 - 0.31 * outward, 0.08, order);
        } else if (signaling) {
          upper(sign * 0.24, 0.095, 0.2, signaling);
          lower(sign * 0.034, 0.32, 0.13, signaling);
        }
        // Marcus tracks the applied turn, including a held or interrupted gesture.
        const roll = handling === 'clasp' && clasp ? greetingRoll(elapsed) : 0;
        hand.userData.claspRoll = roll;
        if (clasp) {
          upper(0.04, -0.17 + 0.083 * gripRise, 0.28, clasp);
          lower(-0.05, 0.074 + 0.008 * Math.sin(elapsed * 7), 0.34, clasp);
          if (roll) {
            hand.parent!.getWorldQuaternion(orient).invert().multiply(root.getWorldQuaternion(q));
            hand.rotateOnWorldAxis(v.set(0, 0, 1).applyQuaternion(orient), roll);
          }
        }
      } else if (clasp && free && !loaded) {
        upper(0.107, -0.28, 0.007, clasp * free);
        lower(-0.043, -0.18, 0.049, clasp * free);
      }
      const item = swordArm ? sword : shield;
      root.worldToLocal(hand.getWorldPosition(item.position));
    }
    const carried = receiving ? produce : handoff ? basket : parcel;
    produce.visible = basket.visible = parcel.visible = false;
    if (exchanged) {
      exchanged.visible = false;
      exchanged = undefined;
    }
    if (exchange) {
      const item = goods[trades[exchange.id % trades.length]];
      const palm = (exchange.grip ??= new Vector3());
      palm.addVectors(sword.position, shield.position).multiplyScalar(0.5);
      palm.y += 0.07;
      root.localToWorld(palm);
      const size =
        passGoods(
          item.position.copy(palm),
          seller,
          workshopOffer(exchange.id)!.count > 0,
          elapsed,
        ) * free;
      root.worldToLocal(item.position);
      item.scale.setScalar(size);
      item.rotation.x = 0;
      item.visible = size > 0;
      exchanged = item;
    }
    carried.visible = !exchange && !pushing && (loaded || (giving && phase < 0.62));
    if (carried.visible) {
      carried.position.addVectors(sword.position, shield.position).multiplyScalar(0.5);
      carried.position.y += 0.07;
      carried.rotation.x = 0.13 * bend;
      carried.scale.setScalar(
        pickup
          ? stow * MathUtils.smoothstep(phase, 0.32, 0.52)
          : giving
            ? 1 - MathUtils.smoothstep(phase, 0.48, 0.62)
            : 1,
      );
      if (free < 1) carried.position.lerp(target.set(0, 1.02, -0.27), 1 - free);
    }
    sword.rotation.set(
      MathUtils.lerp(pitch + 0.15 * seat * (1 - swing), 1.83, mount.stow),
      yaw - (0.24 * seat + 0.32 * mount.reach) * (1 - swing),
      0.2,
      'YXZ',
    );
    shield.rotation.y = -0.32 - Math.max(guard, bash) * 1.17 + counter + 0.25 * recoil;
    shield.position.x += 0.064 - 0.18 * guard;
    root.worldToLocal(hips.getWorldPosition(v));
    sheath.position.set(v.x - 0.29 - 0.14 * seat, v.y + 0.025, v.z + 0.09);
    sheath.rotation.x = 2.52 + 0.35 * seat;
    sheath.scale.z = 0.81;
    sword.scale.set(1, 1, 0.81 + 0.19 * draw);
    sword.position.lerp(sheath.position, 1 - draw);
    sword.position.y += 0.18 * Math.sin(draw * Math.PI);
    sword.rotation.x = MathUtils.lerp(sheath.rotation.x, sword.rotation.x, draw);
    sword.rotation.z *= draw;
    if (!sheath.visible) sword.scale.multiplyScalar(Math.min(1, draw * 3));
    shield.scale.setScalar(gear.carry === 1 || gear.carry === 3 ? 1 : Math.min(1, equip * 3));
    sword.rotation.y *= draw;
    shield.position.lerp(
      target.set(v.x, v.y + 0.32, v.z - 0.29 - 0.1 * Number(outfit > 0)),
      1 - equip,
    );
    shield.position.x += 0.23 * Math.sin(equip * Math.PI);
    shield.rotation.y = MathUtils.lerp(Math.PI / 2, shield.rotation.y, equip);
    crown.visible = outfit === 3;
    if (crown.visible) {
      root.worldToLocal(head.getWorldPosition(crown.position));
      crown.position.y -= 0.075;
    }
    drape(dt, t, pace, seat, air, attack, outfit);
  };
}
