import {
  BufferAttribute,
  MathUtils,
  Group,
  Vector3,
  type BufferGeometry,
  Mesh,
  MeshStandardMaterial,
  type Scene,
} from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Eye-centred portrait units. Bake offsets once, then animate only the weights.
const poses = new WeakMap<Group, (t: number, speaking: number) => void>();
const sentryLooks = new WeakMap<Group, { side: number; alert: number }>();
export function guardGlance(head: Group, side: number, alert: number) {
  const reaction = sentryLooks.get(head);
  if (reaction) {
    reaction.side = side;
    reaction.alert = alert;
  }
}
type Role = keyof StreetCast;
// Each exported head has a different mouth seam and upper lid height.
// Lid corrections put the resting upper lid just over the top of the iris.
function landmarks(role: Role) {
  switch (role) {
    case 'helena':
      return { mouth: -0.714, lid: -0.021 };
    case 'marcus':
      return { mouth: -0.77, lid: 0.021 };
    case 'driver':
    case 'guard':
    case 'child':
    case 'baker':
      return { mouth: -0.74, lid: 0.005 };
    case 'puller':
    case 'parent':
    case 'jailer':
    case 'grainDriver':
      return { mouth: -0.667, lid: -0.027 };
    default:
      return { mouth: -0.782, lid: 0.029 };
  }
}

function supportingPose(weights: number[][], role: Role, phase: number, t: number, alarm: number) {
  // Receiver clocks include a signed offset from their position on the road.
  // Vary the second interval without changing the first street beat or
  // introducing a random clock that could diverge after a reload.
  const period = 3.17 + phase * 0.32;
  const time = MathUtils.euclideanModulo(t + phase, 3 * period);
  const later = 2 * period + 0.65 * Math.sin(phase * 4.1);
  const cycle = time >= later ? time - later : time >= period ? time - period : time;
  const { smoothstep } = MathUtils;
  const blink = smoothstep(cycle, 0, 0.071) * (1 - smoothstep(cycle, 0.089, 0.236));
  const brow =
    (role === 'guard' || role === 'escort' ? 0.38 : 0.08) +
    alarm * (0.34 + 0.14 * Math.sin(phase + t * 1.7));
  const smile = (1 - alarm) * (0.21 + 0.17 * Math.sin(phase * 2 + t));
  for (const w of weights) {
    w[0] = 0;
    w[1] = blink;
    w[2] = brow;
    w[3] = smile;
  }
}

// Copies share the baked morph geometry, but each mesh owns its own weights.
// Keep these actors on their local pose clock, outside the opening dialogue.
const copies = new WeakMap<Group, (t: number) => void>();
export function portraitCopies(scene: Scene) {
  const originals = streetFaces(scene);
  let index = 0;
  return (role: Role) => {
    const pivot = originals?.[role]?.clone();
    if (!pivot) return;
    const weights: number[][] = [];
    pivot.traverse((node) => {
      if (node instanceof Mesh && node.morphTargetInfluences?.length === 4)
        weights.push(node.morphTargetInfluences);
    });
    const phase = ++index * 0.337;
    const pose = (t: number) => supportingPose(weights, role, phase, t, 1);
    pose(0);
    copies.set(pivot, pose);
    return pivot;
  };
}

export function copiedExpression(head: Group) {
  return copies.get(head);
}

function expression(model: Group, pivot: Group, role: Role, phase = 0) {
  const baker = role === 'helena';
  const reaction = baker ? { side: 0, alert: 0 } : undefined;
  if (reaction) sentryLooks.set(pivot, reaction);
  const friend = role === 'marcus';
  const lidSeam = baker ? -0.033 : -0.016;
  const officer = role === 'captain';
  const { mouth } = landmarks(role);
  const { smoothstep } = MathUtils;
  const weights: number[][] = [];
  let gaze: number[] | undefined;
  model.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    const part = mesh.material.name;
    if (!['skin', 'brows', 'eyes'].includes(part)) return;
    const g = mesh.geometry;
    const p = g.attributes.position;
    const channels = Array.from(
      { length: 4 },
      () => new BufferAttribute(new Float32Array(p.count * 3), 3),
    );
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)),
        y = p.getY(i),
        z = p.getZ(i);
      const front = smoothstep(z, -0.14, 0.11);
      const side = Math.sign(p.getX(i));
      const inner = 1 - smoothstep(x, 0.16, 0.53);
      const brow = (baker ? 0.071 : officer ? -0.036 : -0.048) * inner * (1 + side * 0.16);
      if (part === 'skin') {
        const lip = y - mouth;
        // The closed lip rims overlap in height. Follow their separate atlas
        // islands so the lower rim opens with the jaw instead of stretching.
        const u = g.attributes.uv.getX(i),
          v = g.attributes.uv.getY(i);
        const lower = v > 0.92 ? Number(u > 0.81 && u < 0.877) : smoothstep(u, 0.9115, 0.9144);
        const rim = (1 - smoothstep(x, 0.105, 0.21)) * (1 - smoothstep(Math.abs(lip), 0.04, 0.1));
        const jaw =
          MathUtils.lerp(1 - smoothstep(lip, -0.055, 0.022), lower, rim) *
          (1 - smoothstep(x, 0.12, 0.56)) *
          smoothstep(z, -0.5, 0.1);
        const edge = (1 - smoothstep(Math.abs(lip), 0.04, 0.17)) * front;
        const corner = edge * (1 - smoothstep(Math.abs(x - 0.265), 0.035, 0.185));
        const cheek =
          front *
          (1 - smoothstep(Math.abs(x - 0.415), 0.05, 0.28)) *
          (1 - smoothstep(Math.abs(y + 0.3), 0.03, 0.29));
        // Open around the ear hinge. Keep the upper lip fixed while the lower
        // lip draws inward and the chin sweeps back.
        channels[0].setXYZ(
          i,
          -side * 0.028 * corner,
          -0.082 * jaw,
          jaw * (y + 0.39) * 0.077 + edge * inner * 0.017,
        );
        const lid =
          front *
          (1 - smoothstep(Math.abs(x - 0.31), 0.12, 0.24)) *
          (1 - smoothstep(Math.abs(y), 0.062, 0.155));
        channels[1].setXYZ(i, 0, (lidSeam - y) * lid, 0.018 * lid);
        const forehead = (1 - smoothstep(Math.abs(y - 0.155), 0.03, 0.19)) * front;
        channels[2].setXYZ(
          i,
          -side * 0.024 * inner * forehead,
          brow * forehead - corner * (baker ? 0.031 : 0.028) + cheek * 0.017,
          0.019 * cheek + 0.012 * forehead,
        );
        // A crooked half smile when Marcus asks for credit, then release it
        // before the alarm. Helena's smile reaches both cheekbones.
        const warmth = baker ? 1 : 0.72 + 0.38 * side;
        channels[3].setXYZ(
          i,
          side * 0.033 * corner * warmth,
          warmth * (0.051 * corner + 0.033 * cheek) - 0.13 * (y + 0.01) * lid,
          0.029 * cheek - 0.02 * corner,
        );
      } else if (part === 'eyes') {
        // Rotate each eye around its own socket. The eye mesh has no jaw,
        // so channel zero can track a look independently of speech.
        if (baker || friend) {
          channels[0].setXYZ(i, 0.16 * z, 0, -0.16 * side * (x - 0.313));
          channels[2].setXYZ(i, 0, -0.21 * z, 0.21 * (y + 0.014));
        }
        channels[1].setXYZ(i, 0, lidSeam - y * 0.98, -0.045);
      } else {
        channels[2].setXYZ(i, -side * 0.024 * inner, brow, 0.012);
        channels[3].setY(i, inner * (baker ? 0.015 : 0.027 * (side + 1)));
      }
    }
    g.morphTargetsRelative = true;
    g.morphAttributes.position = channels;
    mesh.updateMorphTargets();
    weights.push(mesh.morphTargetInfluences!);
    if ((baker || friend) && part === 'eyes') gaze = mesh.morphTargetInfluences!;
  });
  poses.set(pivot, (t, speaking) => {
    // Background actors react to the seizure at different times. Their lids
    // and brows move independently even when they wear the same helmet.
    if (phase) {
      const alarm = smoothstep(t - phase * 0.24, 15, 16.3);
      supportingPose(weights, role, phase, t, alarm);
      return;
    }
    // The story clock can hold anywhere in the clasp. Finish the blink
    // before the prompt and settle Marcus's lips at the initial hold.
    const offset = baker ? 1.62 : officer ? 2.74 : friend ? 1.09 : 0.54;
    const beat = (t + offset) % (baker ? 4.9 : officer ? 4.28 : 3.83);
    const pause = friend ? smoothstep(t, 10.85, 11) - smoothstep(t, 11, 11.14) : 0;
    const blink = smoothstep(beat, 0, 0.079) * (1 - smoothstep(beat, 0.09, 0.21));
    const smile = officer
      ? 0
      : smoothstep(t, baker ? 3 : 9.9, baker ? 4.1 : 11.4) * (1 - smoothstep(t, 14.3, 15.35));
    const concern = baker ? smoothstep(t, 3.71, 4.61) - smoothstep(t, 9.8, 11.32) : 0;
    const tension = officer
      ? 0.56
      : 0.53 * concern +
        smoothstep(t, baker ? 15.15 : 16, baker ? 15.85 : 17.2) *
          (0.68 + 0.23 * smoothstep(t, 33.3, 34.5) - 0.26 * smoothstep(t, 43, 45));
    // Glance down before setting the loaf aside, then release the smile.
    // The lids follow the glance. Keep the pupils round until the actual blink.
    // A guard dead ahead stops the downward look just as surely as one to the side.
    const look = reaction?.side ?? 0;
    const alert = reaction ? reaction.alert * (1 - smoothstep(t, 5.21, 6.29)) : 0;
    const bread = baker ? smoothstep(t, 3.66, 3.79) - smoothstep(t, 4.46, 4.56) : 0;
    const hand = friend ? smoothstep(t, 11.02, 11.24) - smoothstep(t, 11.63, 11.95) : 0;
    const down = baker
      ? bread * (1 - alert) + smoothstep(t, 8.35, 8.5) - smoothstep(t, 9.28, 9.55)
      : hand;
    const ease = baker ? 0.175 + 0.18 * down + 0.05 * smile - 0.08 * alert : 0.18 * hand;
    const warmth = baker
      ? 0.59 + 0.14 * smoothstep(t, 5, 5.85) - 0.49 * smoothstep(t, 7.8, 8.7)
      : friend
        ? 0.32 + 0.5 * smoothstep(t, 11.56, 12.03)
        : 1;
    for (const w of weights) {
      w[0] = baker ? 0.77 * speaking : (1 - 0.87 * pause) * speaking;
      w[1] = blink + (1 - blink) * ease;
      w[2] = tension + 0.09 * speaking + (0.9 - tension) * alert;
      w[3] = (1 - alert) * warmth * smile * (0.9 - 0.24 * speaking) * (1 - 0.79 * concern);
    }
    if (gaze) {
      // Helena checks the bread, returns to Veyra, then looks toward Marcus.
      const marcus = 1.1 * (smoothstep(t, 6.29, 6.43) - smoothstep(t, 5.21, 5.32));
      gaze[0] = baker
        ? (marcus * (1 - Math.abs(look)) - 0.75 * bread * (1 - alert) + 1.05 * look) * (1 - blink)
        : 0;
      gaze[1] = blink;
      gaze[2] = down * (1 - blink);
    }
  });
}
export function actFaces(scene: Scene, t: number, line?: [number, number, string, string]) {
  const faces = cast.get(scene);
  if (!faces) return;
  for (const role of supporting) {
    const pivot = faces[role];
    if (pivot) poses.get(pivot)?.(t, 0);
  }
  let speech = 0;
  if (line) {
    const duration = line[1] - line[0],
      elapsed = t - line[0];
    const phase = (elapsed / duration) * line[3].length;
    const stress = (letter = '') =>
      !letter || /[bmp.,!? ]/i.test(letter) ? 0 : /[aeiouy]/i.test(letter) ? 1 : 0.32;
    const i = Math.floor(phase);
    speech =
      MathUtils.lerp(
        0.19 * stress(line[3][i - 1]) + 0.62 * stress(line[3][i]) + 0.19 * stress(line[3][i + 1]),
        0.19 * stress(line[3][i]) + 0.62 * stress(line[3][i + 1]) + 0.19 * stress(line[3][i + 2]),
        MathUtils.smoothstep(phase - i, 0, 1),
      ) *
      MathUtils.smoothstep(elapsed, 0, 0.12) *
      MathUtils.smoothstep(duration - elapsed, 0, 0.085);
  }
  if (faces.helena) poses.get(faces.helena)?.(t, line?.[2].startsWith('Helena') ? speech : 0);
  if (faces.captain) poses.get(faces.captain)?.(t, line?.[2] === 'Officer' ? speech : 0);
  if (faces.marcus) poses.get(faces.marcus)?.(t, line?.[2].startsWith('Marcus') ? speech : 0);
}

// These MakeHuman meshes have eye-centred origins. Regalia is added only by the portrait viewer.
type StreetCast = Partial<
  Record<
    | 'helena'
    | 'marcus'
    | 'captain'
    | 'grainDriver'
    | 'driver'
    | 'puller'
    | 'guard'
    | 'escort'
    | 'jailer'
    | 'collector'
    | 'parent'
    | 'child'
    | 'porter'
    | 'baker',
    Group
  >
>;
const cast = new WeakMap<Scene, StreetCast>();
// Jaw breadth and cheek projection are independent of the head's overall size.
const sculpt = {
  helena: [-0.034, 0.041],
  marcus: [-0.016, 0.041],
  captain: [0.037, 0.04],
  driver: [0.07, 0.019],
  puller: [-0.062, 0.046],
  guard: [-0.048, 0.06],
  escort: [-0.047, 0.022],
  jailer: [0.085, 0.026],
  collector: [0.014, 0.009],
  parent: [-0.042, 0.029],
  child: [-0.11, 0.074],
  porter: [0.074, 0.058],
  baker: [-0.026, 0.031],
  grainDriver: [0.012, 0.062],
} satisfies Record<Role, number[]>;
const supporting: Role[] = (Object.keys(sculpt) as Role[]).filter(
  (role) => role !== 'helena' && role !== 'marcus' && role !== 'captain',
);

// UV seams duplicate vertices along the skull, causing hard lines when
// recomputing normals. Average across each seam without touching the UVs.
// Relax broad planes along their normals only, preserving the eye and lip rims.
function softenSkin(g: BufferGeometry) {
  const p = g.attributes.position;
  const faces = g.index;
  if (!faces) return;
  const weld = new Map<string, number>();
  const ids = new Uint32Array(p.count);
  const normals: Vector3[] = [];
  const centres: Vector3[] = [];
  const counts = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].join(',');
    let id = weld.get(key);
    if (id === undefined) {
      id = weld.size;
      weld.set(key, id);
      normals.push(new Vector3());
      centres.push(new Vector3());
    }
    ids[i] = id;
  }
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  function accumulate(first: boolean) {
    for (const normal of normals) normal.setScalar(0);
    for (let i = 0; i < faces!.count; i += 3) {
      const u = faces!.getX(i),
        v = faces!.getX(i + 1),
        w = faces!.getX(i + 2);
      a.fromBufferAttribute(p, u);
      b.fromBufferAttribute(p, v);
      c.fromBufferAttribute(p, w);
      if (first) {
        centres[ids[u]].add(b).add(c);
        centres[ids[v]].add(a).add(c);
        centres[ids[w]].add(a).add(b);
        counts[ids[u]] += 2;
        counts[ids[v]] += 2;
        counts[ids[w]] += 2;
      }
      const n = b.sub(a).cross(c.sub(a));
      normals[ids[u]].add(n);
      normals[ids[v]].add(n);
      normals[ids[w]].add(n);
    }
    for (const n of normals) n.normalize();
  }
  accumulate(true);
  for (let i = 0; i < p.count; i++) {
    const id = ids[i];
    if (!counts[id]) continue;
    a.fromBufferAttribute(p, i);
    const amount = Math.max(
      MathUtils.smoothstep(Math.abs(a.x), 0.37, 0.63),
      MathUtils.smoothstep(a.y, 0.15, 0.4),
      MathUtils.smoothstep(-a.y, 0.94, 1.15),
    );
    const d = b.copy(centres[id]).divideScalar(counts[id]).sub(a).dot(normals[id]);
    a.addScaledVector(normals[id], MathUtils.clamp(d, -0.03, 0.03) * amount * 0.61);
    p.setXYZ(i, a.x, a.y, a.z);
  }
  accumulate(false);
  for (let i = 0; i < p.count; i++) {
    const n = normals[ids[i]];
    if (n.lengthSq()) g.attributes.normal.setXYZ(i, n.x, n.y, n.z);
  }
}

// Refine only the long edges on exposed skin. The midpoint follows the
// endpoint tangent planes, so a new vertex actually rounds the silhouette.
// Adjacent triangles share each split even if only one side needs refinement.
function roundContour(g: BufferGeometry) {
  const index = g.index;
  if (!index) return;
  const { position, normal, uv, color } = g.attributes;
  const positions = Array.from(position.array);
  const normals = Array.from(normal.array);
  const uvs = Array.from(uv.array);
  const colors = Array.from(color.array);
  const triangles: number[] = [];
  const split = new Map<number, number>();
  const a = new Vector3(),
    b = new Vector3(),
    n = new Vector3(),
    m = new Vector3();
  function midpoint(i: number, j: number) {
    const key = Math.min(i, j) * position.count + Math.max(i, j);
    const existing = split.get(key);
    if (existing !== undefined) return existing;
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, j);
    if (Math.max(a.z, b.z) < -0.63 || a.distanceToSquared(b) < 0.13 ** 2) return -1;
    n.fromBufferAttribute(normal, i);
    m.fromBufferAttribute(normal, j);
    if (n.dot(m) < 0.52) return -1;
    const id = positions.length / 3;
    split.set(key, id);
    b.sub(a);
    a.addScaledVector(b, 0.5)
      .addScaledVector(n, -b.dot(n) / 8)
      .addScaledVector(m, b.dot(m) / 8);
    n.add(m).normalize();
    positions.push(a.x, a.y, a.z);
    normals.push(n.x, n.y, n.z);
    uvs.push((uv.getX(i) + uv.getX(j)) * 0.5, (uv.getY(i) + uv.getY(j)) * 0.5);
    for (let k = 0; k < 3; k++)
      colors.push((color.getComponent(i, k) + color.getComponent(j, k)) * 0.5);
    return id;
  }
  function divide(i: number, j: number, k: number, ij: number, jk: number, ki: number) {
    if (ij < 0 && jk < 0 && ki < 0) {
      triangles.push(i, j, k);
      return;
    }
    if (ij >= 0 && jk >= 0 && ki >= 0) {
      triangles.push(i, ij, ki, ij, j, jk, ki, jk, k, ij, jk, ki);
    } else if (ij >= 0 && ki < 0) {
      triangles.push(i, ij, k);
      if (jk >= 0) triangles.push(ij, j, jk, ij, jk, k);
      else triangles.push(ij, j, k);
    } else divide(j, k, i, jk, ki, ij);
  }
  for (let f = 0; f < index.count; f += 3) {
    const i = index.getX(f),
      j = index.getX(f + 1),
      k = index.getX(f + 2);
    divide(i, j, k, midpoint(i, j), midpoint(j, k), midpoint(k, i));
  }
  // The portraits have no back wall inside the mouth. A curved inner
  // surface catches sight lines between the moving lips, in the skin draw.
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(uv.getX(i) - 0.9102) > 0.0001 || Math.abs(uv.getY(i) - 0.5101) > 0.0001) continue;
    for (let j = -3; j <= 3; j++) {
      const x = j * 0.085;
      const z = position.getZ(i) - 0.064 - x * x * 1.8;
      const k = positions.length / 3;
      positions.push(x, position.getY(i) + 0.09, z, x, position.getY(i) - 0.12, z);
      normals.push(0, 0, 1, 0, 0, 1);
      uvs.push(0.905, 0.51, 0.921, 0.51);
      colors.push(0.052, 0.016, 0.018, 0.13, 0.033, 0.032);
      if (j > -3) triangles.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    break;
  }
  g.setIndex(triangles);
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

function portraitDetail(mesh: Mesh, role: Role, model: Group) {
  const baker = role === 'helena';
  const { smoothstep } = MathUtils;
  const g = mesh.geometry;
  const p = g.attributes.position;
  const mat = mesh.material;
  // Match the hair cards and baked brow shadow at the same resting angle.
  const relaxBrow = (x: number) => (baker ? 0.023 - 0.036 * smoothstep(x, 0.14, 0.44) : 0);
  if (!(mat instanceof MeshStandardMaterial)) return;
  if (mat.name === 'brows') {
    if (baker)
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + relaxBrow(Math.abs(p.getX(i))));
    // A brow projects to one or two rows of pixels in the kitchen. Keep
    // fine hairs through the lower mip levels, backed by the skin tone below.
    mat.alphaTest = 0.075;
    mesh.castShadow = false;
    return;
  }
  if (mat.name === 'eyes') {
    mat.roughness = 0.29;
    mat.metalness = 0;
    // The imported cornea samples the transparent disc in the lower right
    // of the atlas. In profile the actual iris behind it is hidden by the
    // lids. Project the matching iris onto that surface for street distance.
    const tones = new BufferAttribute(new Float32Array(p.count * 3), 3);
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i) + 0.014;
      const dx = x - Math.sign(x) * 0.313;
      if (uv.getX(i) > 0.86 && uv.getY(i) > 0.86) {
        const u = x > 0 ? 0.291 : 0.705;
        const v = x > 0 ? 0.708 : 0.297;
        const scale = baker ? 1.66 : 1.92;
        uv.setXY(i, u + scale * dx, v - scale * y);
      }
      const offset = Math.abs(dx);
      const edge = smoothstep(offset, 0.05, 0.15);
      const lid = smoothstep(y + 0.04 * edge, -0.034, 0.068);
      const iris = 1 - smoothstep(Math.hypot(dx, y), 0.038, 0.07);
      const light =
        (baker ? 0.65 - 0.31 * lid : 1.32 - 0.36 * lid) * (1 - 0.21 * edge) * (1 - 0.62 * iris);
      tones.setXYZ(i, light, light * (1 - 0.12 * edge), light * (1 - 0.17 * edge));
    }
    g.setAttribute('color', tones);
    mat.vertexColors = true;
    mesh.castShadow = false;
    return;
  }
  if (mat.name !== 'skin') return;
  const [jawWidth, fullness] = sculpt[role];
  const { mouth, lid } = landmarks(role);
  const stubble =
    role === 'marcus' ? 0.84 : role === 'captain' ? 0.64 : role === 'jailer' ? 0.41 : 0;
  const maturity = baker ? 1 : role === 'captain' || role === 'parent' ? 0.65 : 0;
  const tones = new BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)),
      y = p.getY(i),
      z = p.getZ(i);
    const eye =
      (1 - smoothstep(Math.abs(y), 0.035, 0.2)) *
      (1 - smoothstep(Math.abs(x - 0.31), 0.11, 0.28)) *
      smoothstep(z, -0.14, 0.1);
    const crease =
      (1 - smoothstep(Math.abs(y - mouth + 0.1), 0.03, 0.15)) * smoothstep(z, 0.08, 0.25);
    const cheekShadow =
      smoothstep(x, 0.33, 0.67) *
      smoothstep(-y, 0.32, 0.69) *
      (1 - smoothstep(-y, 0.7, 1.03)) *
      smoothstep(z, -0.54, -0.08);
    // Carve a plane below the cheekbone and a fold from nose to mouth.
    // Bake in rest space so the vertex colour stays registered as the lips move.
    const front = smoothstep(z, -0.2, 0.12);
    const arch = Math.abs(x - 0.31);
    const browHeight =
      0.104 + relaxBrow(x) + 0.063 * smoothstep(x, 0.14, 0.43) - 0.054 * smoothstep(x, 0.42, 0.59);
    const brow =
      front *
      smoothstep(x, 0.09, 0.19) *
      (1 - smoothstep(x, 0.42, 0.6)) *
      (1 - smoothstep(Math.abs(y - browHeight), 0.016, 0.075));
    const opening =
      front * (1 - smoothstep(arch, 0.079, 0.166)) * (1 - smoothstep(Math.abs(y), 0.045, 0.129));
    const lowerLid =
      maturity *
      front *
      (1 - smoothstep(arch, 0.08, 0.24)) *
      (1 - smoothstep(Math.abs(y + 0.13 - 1.8 * arch * arch), 0.012, 0.05));
    const temple = baker
      ? front *
        smoothstep(x, 0.41, 0.52) *
        (1 - smoothstep(x, 0.54, 0.69)) *
        (1 - smoothstep(Math.abs(y + 0.02 + 0.52 * (x - 0.45)), 0.006, 0.038))
      : 0;
    const malar =
      front *
      (1 - smoothstep(Math.abs(x - 0.43), 0.07, 0.26)) *
      (1 - smoothstep(Math.abs(y + 0.25), 0.075, 0.27));
    const fold =
      front *
      smoothstep(-y, 0.37, 0.54) *
      (1 - smoothstep(-y, 0.73, 0.88)) *
      (1 - smoothstep(Math.abs(x - 0.165 + 0.5 * (y + 0.42)), 0.009, 0.057));
    const contour =
      smoothstep(x, 0.26, 0.55) *
      (1 - smoothstep(-y, 0.82, 1.35)) *
      smoothstep(-y, 0.1, 0.51) *
      smoothstep(z, -0.69, -0.23);
    const lips =
      front * (1 - smoothstep(x, 0.16, 0.31)) * (1 - smoothstep(Math.abs(y - mouth), 0.023, 0.093));
    const seam = lips * (1 - smoothstep(Math.abs(y - mouth), 0.009, 0.041));
    const chin = role === 'child' ? smoothstep(-y, 0.25, 1.18) : 0;
    p.setXYZ(
      i,
      p.getX(i) * (1 + jawWidth * contour),
      y +
        0.118 * chin +
        (0.16 * (y + 0.014) + lid) * opening -
        (baker ? 0.37 * (y - mouth) * lips : 0),
      z -
        0.051 * chin +
        fullness * malar -
        0.028 * cheekShadow -
        (0.013 + maturity * (baker ? 0.03 : 0.018)) * fold -
        (baker ? 0.019 : 0.009) * lowerLid,
    );
    // The exported portraits include the top of a second pair of shoulders.
    // Bring the rear cut edge inside the actor's neck in physical units. The
    // jaw in front must remain free to open when the head turns.
    const nape = smoothstep(-y, 0.78, 1.26) * smoothstep(-z, 0.41, 0.68);
    if (nape) {
      const dx = p.getX(i) * model.scale.x;
      const dz = p.getZ(i) * model.scale.z + model.position.z;
      const radius = Math.hypot(dx, dz);
      const limit = baker ? 0.047 : 0.054;
      if (radius > limit) {
        const taper = 1 - nape * (1 - limit / radius);
        p.setX(i, p.getX(i) * taper);
        p.setZ(i, (dz * taper - model.position.z) / model.scale.z);
      }
    }
    const shade =
      (1 - (baker ? 0.63 : 0.8) * brow) *
      (1 - (baker ? 0.39 : 0.58) * seam) *
      (1 -
        (baker ? 0.2 : 0.14) * eye -
        (baker ? 0.42 : 0.14) * lowerLid -
        0.3 * temple -
        0.17 * nape -
        (baker ? 0.23 : 0.12) * crease -
        0.16 * cheekShadow -
        (role === 'child' ? 0.05 : 0.16 + maturity * 0.11) * fold);
    let beard = 0;
    if (stubble) {
      const cheek = smoothstep(x, 0.19, 0.73);
      const jaw = smoothstep(-y + 0.58 * cheek, 0.85, 0.99);
      const lip =
        (1 - smoothstep(Math.abs(y - mouth - 0.09 + x * 0.2), 0.035, 0.104)) *
        (1 - smoothstep(x, 0.27, 0.39));
      const grain = Math.sin(69 * x + 18 * y) * Math.cos(38 * z - 24 * y);
      beard = Math.max(jaw, lip) * smoothstep(z, -0.79, -0.39) * stubble * (1 + 0.12 * grain);
    }
    const ear = smoothstep(x, 0.61, 0.77) * (1 - smoothstep(Math.abs(y + 0.17), 0.15, 0.44));
    const nose =
      front * (1 - smoothstep(x, 0.065, 0.18)) * (1 - smoothstep(Math.abs(y + 0.38), 0.056, 0.19));
    const flush = 0.11 * ear + 0.065 * nose;
    tones.setXYZ(
      i,
      shade * (1 - beard + 0.08 * malar + flush),
      shade * (1 - beard * 0.96) * (1 - 0.09 * malar - 0.37 * lips - 0.48 * flush),
      shade * (1 - beard * 0.89) * (1 - 0.06 * malar - 0.25 * lips - 0.63 * flush),
    );
  }
  softenSkin(g);
  g.setAttribute('color', tones);
  roundContour(g);
  mat.vertexColors = true;
}

export async function prepareFaces(scene: Scene) {
  const loader = new GLTFLoader();
  async function fit(baker: boolean) {
    try {
      const { scene: model } = await loader.loadAsync(
        baker ? '/rulers/highmere.glb' : '/rulers/saltmere.glb',
      );
      model.scale.setScalar(baker ? 0.119 : 0.122);
      model.position.set(0, baker ? 0.141 : 0.156, 0.097);
      model.traverse((mesh) => {
        if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) return;
        const mat = mesh.material;
        mesh.castShadow = mesh.receiveShadow = true;
        portraitDetail(mesh, baker ? 'helena' : 'marcus', model);
        if (mat.name === 'skin') mat.color.set(baker ? 0xc89574 : 0xdbad8b);
        if (mat.name === 'hair') {
          mat.color.set(baker ? 0x665249 : 0x492f25);
          if (baker) {
            // Gather the long hair under the headscarf at the nape.
            const p = mesh.geometry.attributes.position;
            for (let i = 0; i < p.count; i++) {
              const w = Math.min(1, Math.max(0, -p.getY(i) - 0.55));
              p.setXYZ(
                i,
                p.getX(i) * (1 - 0.65 * w),
                Math.max(-1.46, p.getY(i)),
                p.getZ(i) * (1 - 0.32 * w) +
                  0.34 * (1 - MathUtils.smoothstep(p.getZ(i), -2.34, -1.6)),
              );
            }
          } else {
            // Taper the cropped hair down the centre of Marcus's nape. Keep
            // the hair above the ears and the undercut behind them clear.
            const p = mesh.geometry.attributes.position;
            for (let i = 0; i < p.count; i++) {
              const x = p.getX(i),
                y = p.getY(i),
                z = p.getZ(i);
              const nape =
                MathUtils.smoothstep(-z, 0.96, 1.49) * MathUtils.smoothstep(-y, 0.31, 0.73);
              const drop = nape * (0.115 + 0.03 * Math.sin(27 * x));
              p.setXYZ(i, x * (1 - 0.22 * drop), y - drop, z + 0.45 * drop);
            }
          }
        }
      });
      const pivot = new Group();
      pivot.position.set(0, 1.48, 0);
      pivot.add(model);
      expression(model, pivot, baker ? 'helena' : 'marcus');
      return pivot;
    } catch (error) {
      console.warn('Using sculpted street face', error);
    }
  }
  async function portrait(id: string) {
    try {
      return (await loader.loadAsync('/rulers/' + id + '.glb')).scene;
    } catch (error) {
      console.warn('Using sculpted street faces for ' + id, error);
    }
  }
  const [helena, marcus, east, fen, court] = await Promise.all([
    fit(true),
    fit(false),
    portrait('redreach'),
    portrait('elderfen'),
    portrait('glasscourt'),
  ]);
  // Keep textures and hair shared. Each head gets its own rest pose and expressions.
  function resident(
    role: Role,
    source: Group | undefined,
    skin: number,
    width: number,
    height: number,
    hair?: number,
  ) {
    if (!source) return;
    const model = source.clone();
    const pivot = new Group();
    pivot.position.set(0, 1.48, 0);
    model.scale.set(width, height, hair ? 0.121 : 0.114);
    model.position.set(0, hair ? 0.155 : 0.161, hair ? 0.097 : 0.109);
    model.traverse((mesh) => {
      if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) return;
      mesh.castShadow = mesh.receiveShadow = true;
      const part = mesh.material.name;
      if (part === 'hair' && !hair) {
        mesh.visible = false;
        return;
      }
      if (part === 'skin' || part === 'hair') {
        mesh.material = mesh.material.clone();
        mesh.material.color.set(part === 'skin' ? skin : (hair ?? 0x42291c));
      }
      if (part === 'skin' || part === 'eyes' || part === 'brows') {
        mesh.geometry = mesh.geometry.clone();
        portraitDetail(mesh, role, model);
      }
    });
    pivot.add(model);
    expression(model, pivot, role, (supporting.indexOf(role) + 1) * 0.337);
    return pivot;
  }
  cast.set(scene, {
    helena,
    marcus,
    captain: resident('captain', east, 0xe3b092, 0.116, 0.117),
    driver: resident('driver', fen, 0xe5b593, 0.119, 0.108),
    puller: resident('puller', court, 0xc58e76, 0.112, 0.117),
    guard: resident('guard', fen, 0xffdbb9, 0.107, 0.119),
    escort: resident('escort', east, 0xbc886b, 0.111, 0.109),
    jailer: resident('jailer', court, 0xd6a586, 0.12, 0.11),
    collector: resident('collector', east, 0xedc3a7, 0.12, 0.112),
    parent: resident('parent', court, 0xd2a68c, 0.116, 0.121, 0x36251b),
    child: resident('child', fen, 0xf3ca9b, 0.135, 0.118, 0x5d3c28),
    grainDriver: resident('grainDriver', court, 0xdfaa89, 0.114, 0.119, 0x432b21),
    porter: resident('porter', east, 0xc79070, 0.125, 0.12, 0x2c1c17),
    baker: resident('baker', fen, 0xfad5b1, 0.112, 0.125, 0x876647),
  });
}
export function streetFaces(scene: Scene) {
  return cast.get(scene);
}
