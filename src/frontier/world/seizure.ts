import { districtX, districtZ } from '../../sim/intake-road';
import { prisonTraffic } from './prisonTraffic';
import { crateDrop, type StreetAid, type StreetEncounter } from '../../sim/street-turn';
import { holdBrake } from './brakeResponse';
import { prisonCage, prisonerChain } from './prisonCage';
import {
  approachElapsed,
  approachSeconds,
  crossingSeconds,
  passageSeconds,
  returnSeconds,
} from '../../sim/ardea';
import { callWitness, answerMarcus, loaderPost } from './marketSignals';
import { bookingTicks, marchTicks, yardLots, type Payroll } from '../../sim/payroll';
import { convoy as convoyClock, grainRun, chasingGuard, escapePosition, yardCrew } from '../../sim/convoy';
import { convoy } from './convoy';
import { castPalm } from './castPalm';
import { streetArmour } from './streetArmour';
import { kitchenFamilyWalkTicks, wagonBrakeCm, wagonDistanceCm } from '../../sim/household';
import { rearOffset } from '../flow/wagon';
import { receivingPosts, riversidePrison } from './riverside';
import { actFaces, copiedExpression, guardGlance, portraitCopies, streetFaces } from './faces';
import { vessel } from './ferries';
import { harness, helm, mantle, brass, steel, type Sculpt } from '../army/sculpt';
import { part, roadKeyBelt, steadyLoaf } from '../ride/actor';
import { gateHalf, guardTrail } from '../ride/solids';
import {
  Mesh,
  Color,
  CubicBezierCurve,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MathUtils,
  MeshStandardMaterial,
  Quaternion,
  type Object3D,
  type SkinnedMesh,
  Vector2,
  Vector3,
} from 'three/webgpu';
import type { FrontierContext } from '../types';
import { Carving, fleetZ, paint } from './paint';
import { flourSeat, pushBar, shaftGrip, wagon } from './handcart';

const { lerp, smoothstep } = MathUtils;
export const beyond = { x: -226, z: -0.98 },
  family = { x: -239.5, z: -2.6 },
  officer = { x: -255, z: 3.65 },
  lane = { x: -235, z: -1.55 },
  post = { x: -229, z: 1.7 };
const keyHook = new Vector3(-0.205, 1.025, -0.185);
export function escortKeySocket(guard: Object3D, out: Vector3) {
  return guard.localToWorld(out.copy(keyHook));
}

export function prisonLockSocket(gate: Object3D, out: Vector3) {
  return gate.localToWorld(out.set(0, -0.504, -0.102));
}

export const homecoming = { x: -232, z: -1.85 };

export const prisonRail = { offset: 0.85, height: 1.21 };

// Both ends of the crate descend together, even after restoring mid-lift.
export function kitchenCrateHeight(progress: number) {
  return lerp(1.04, 0.315, smoothstep(progress, crateDrop.progress, 1));
}

// Keep the turn through the approaching column continuous. Tracking the
// officer from behind Veyra before the cut would spin her back past Marcus.
export function introHeading(t: number) {
  const turn = (a: number, b: number) => smoothstep(t, a, b);
  const greeting = lerp(-0.95, 1.57, turn(8.4, 9.9));
  const flag = lerp(greeting, -1.02, turn(15, 17.1));
  const street = lerp(flag, -1.66, turn(22.85, 23.92));
  const officer = lerp(street, 0.58, turn(25.96, 29.04));
  const door = lerp(officer, -0.29, turn(30, 33));
  return lerp(door, 1.57, turn(38, 40));
}

const iron = 0x46505a,
  gold = 0xf1b448,
  red = 0xb82d1c,
  oak = 0x75412a;
const civilian = new MeshStandardMaterial({
  vertexColors: true,
  side: DoubleSide,
  metalness: 0,
  roughness: 0.96,
});

const homespun = civilian.clone();
homespun.bumpMap = paint.value;
homespun.bumpScale = 0.004;
// Bake wear into a mipmapped colour multiplier. The shared noise map stores
// height, ridges and grain in separate channels, not literal fabric colours.
const fiber = paint.value.image as { width: number; height: number; data: Uint8Array };
const weave = new Uint8Array(fiber.width * fiber.height * 4);
for (let i = 0; i < weave.length; i += 4) {
  const grain = fiber.data[i + 2] - 128;
  // Offset each pick by one thread for a twill diagonal. Keep all of
  // the pattern in the existing mip chain so distant coats stay quiet.
  const x = (i >> 2) % fiber.width;
  const y = Math.floor((i >> 2) / fiber.width);
  const pick = ((x + y) & 3) < 2 ? x : y;
  const thread = (pick & 1 ? 11 : -11) + 6 * Math.sin(pick * 2.13);
  const fleck = Math.min(255, 175 + 0.19 * fiber.data[i] + grain * 0.27 + thread);
  weave[i] = Math.min(255, fleck + 6);
  weave[i + 1] = fleck;
  weave[i + 2] = fleck - 8;
  weave[i + 3] = 255;
}
const yarn = new DataTexture(weave, fiber.width, fiber.height);
yarn.wrapS = yarn.wrapT = paint.value.wrapS;
yarn.minFilter = paint.value.minFilter;
yarn.magFilter = paint.value.magFilter;
yarn.generateMipmaps = yarn.needsUpdate = true;
homespun.map = yarn;
function textureCloth(mesh: ReturnType<typeof part>) {
  const p = mesh.geometry.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = 1.7 * p.getX(i) + 1.3 * p.getZ(i);
    uv[i * 2 + 1] = p.getY(i) * 1.3;
  }
  mesh.geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  mesh.material = homespun;
}

// Gather the fabric into changing folds without adding separate meshes or materials.
function drape(b: Sculpt, tint: number, rows: [number, number, number, number?][], folds: number) {
  const count = folds * 4;
  // Exposed fold edges lose dye, just above the darker sewn return.
  const binding = new Color(tint).lerp(new Color(0xb79c6e), 0.18).getHex();
  for (const [row, [y, w, depth, offset = 0]] of rows.entries()) {
    for (let i = 0; i < count; i++) {
      const a = (i * 2 * Math.PI) / count;
      const bias = 0.5 * Math.sin(a * 3 + 0.53 * row);
      const crease = Math.sin(a * folds + bias + 0.34 * row) * 0.72 + 0.28 * Math.sin(5 * a - row);
      const volume = 1 + 0.078 * crease;
      const seam = Math.abs(Math.sin(a)) ** 14;
      const index = b.point(
        [Math.sin(a) * w * volume, y + w * 0.044 * bias, offset + Math.cos(a) * depth * volume],
        row ? tint : binding,
        (0.89 + 0.34 * crease - 0.24 * seam) * (row === 1 ? 0.76 : 1),
      );
      if (row) {
        const next = i === count - 1 ? index - i : index + 1;
        b.quad(index - count, next - count, next, index);
      }
    }
  }
}

// Short acceleration and braking ramps leave the middle of a walk at a steady pace.
export function pace(age: number, start: number, end: number, ramp = 0.3) {
  const span = end - start;
  const u = MathUtils.clamp(age - start, 0, span);
  if (u < ramp) return (u * u) / (2 * ramp * (span - ramp));
  if (u > span - ramp) return 1 - (span - u) ** 2 / (2 * ramp * (span - ramp));
  return (u - ramp / 2) / (span - ramp);
}

// Pass the driver, round the rear wheel, then face Veyra for the clasp.
type GreetingStop = { at: number; x: number; z: number };
export function marcusApproach(
  t: number,
  stop?: GreetingStop,
): { x: number; z: number; yaw: number; stepping?: boolean } {
  if (stop) {
    const origin = marcusApproach(stop.at);
    const dx = origin.x - stop.x,
      dz = origin.z - stop.z;
    const pose = marcusApproach(t);
    if (dz < 0.4 || Math.abs(dx) > 0.49) return { ...origin, yaw: pose.yaw };
    // Step around a player who reached the rear corner first. Keep the
    // original clasp position when the player stayed at the kitchen.
    const u = smoothstep(t - stop.at, 0, 0.87);
    const angle = lerp(Math.atan2(dx, dz), -0.9, u);
    const radius = lerp(Math.hypot(dx, dz), 0.846, u);
    const target = angle - Math.PI;
    const delta = target - pose.yaw;
    return {
      x: stop.x + radius * Math.sin(angle),
      z: stop.z + radius * Math.cos(angle),
      yaw:
        pose.yaw +
        Math.atan2(Math.sin(delta), Math.cos(delta)) * u * (1 - smoothstep(t, 22.65, 24.4)),
      stepping: u < 1,
    };
  }
  const pass = pace(t, 6.7, 10.32, 0.36);
  const curl = smoothstep(t, 9.64, 10.86);
  const settle = smoothstep(t, 10.51, 11);
  return {
    x: -251 - 4.25 * pass + 0.16 * settle,
    z: 2.83 + 0.42 * smoothstep(t, 7.55, 8.32) - 1.2 * curl,
    yaw: -1.57 - 1.52 * (smoothstep(t, 9.62, 10.35) - settle),
  };
}

// Leave the posted roll in the gap between Marcus and the officer.
export const protestX = -255.61;
// Keep the arrest clear of the bakery’s potted vine and the posted notice.
const protestZ = 4.48;

export function arrestAisle(age: number, prisonerX: number) {
  return {
    x: lerp(protestX - 0.19 * pace(age, 38, 39.45), prisonerX - 1.1, pace(age, 39.75, 41.98, 0.91)),
    z: lerp(protestZ, 0.35, pace(age, 37.78, 40.68, 0.25)),
  };
}
const elbowY = -0.306;

// Bend the existing sleeve across the wool folds. The plates stay rigid, and
// a zero weight restores the original hands for signals and the arrest.
function fitEscortElbow(arm: ReturnType<typeof part>) {
  const g = arm.geometry;
  const { position, normal } = g.attributes;
  const delta = new Float32BufferAttribute(new Float32Array(position.count * 3), 3);
  const normals = new Float32BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let j = 0; j < position.count; j++) {
    const y = position.getY(j) - elbowY;
    if (y >= 0.05) continue;
    const z = position.getZ(j) + 0.022;
    const bend = 0.44 * smoothstep(-y, -0.05, 0.05);
    const s = Math.sin(bend),
      c = Math.cos(bend) - 1;
    delta.setXYZ(j, 0, c * y + s * z, c * z - s * y);
    const ny = normal.getY(j),
      nz = normal.getZ(j);
    normals.setXYZ(j, 0, c * ny + s * nz, c * nz - s * ny);
  }
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [delta];
  g.morphAttributes.normal = [normals];
  arm.updateMorphTargets();
}

export function actor(
  cloth: number,
  skin: number,
  armour = false,
  keys = false,
  role = '',
  head?: Group,
  receiving = false,
) {
  const root = new Group();
  // The raid inherits portraits from the retired opening. Cloned receivers
  // inherit their mesh children too. Refit only the current costume.
  head?.children.find((m) => m.name === 'StreetHeadwear')?.removeFromParent();
  const animateCopy = head && copiedExpression(head);
  const escort = role === 'escort' || role === 'key-escort';
  const soldier = armour && role !== 'marcus';
  const painter = role === 'officer';
  const captain = painter || role === 'captain';
  const baker = role === 'helena';
  const carrier = role === 'grain';
  const marcus = role === 'marcus';
  const linen = baker ? 0xdac29a : 0xffdfa1,
    hide = 0x492c20;
  // Keep hand and hip pivots stable so carried props follow every gesture.
  const torso = part(root, (b) => {
    if (soldier) {
      harness(b, false, false, true, captain || keys);
      if (head) {
        // Leave an open visor for the fitted portrait. The coif stays on the
        // shoulders while the helmet and cheek guards turn with the wearer.
        b.loft(iron, 16, [
          [1.44, 0.189, 0.152],
          [1.485, 0.151, 0.137],
          [1.538, 0.112, 0.094],
          [1.615, 0.087, 0.073, -0.019],
        ]);
        b.loft(captain ? brass : steel, 16, [
          [1.478, 0.162, 0.142],
          [1.491, 0.155, 0.139],
        ]);
        const helmet = part(
          head,
          (cap) => {
            const trim = captain || keys ? brass : 0x87714e;
            cap.loft(escort ? iron : steel, 20, [
              [1.677, 0.139, 0.166, 0.005],
              [1.722, 0.134, 0.157],
              [1.768, 0.115, 0.133, -0.007],
              [1.803, 0.076, 0.094, -0.012],
              [1.821, 0.036, 0.044, -0.016],
              [1.824, 0.001, 0.001, -0.016],
            ]);
            cap.loft(trim, 20, [
              [1.673, 0.147, 0.19, 0.012],
              [1.69, 0.144, 0.186, 0.011],
              [1.702, 0.135, 0.161],
            ]);
            for (const side of [-1, 1]) {
              cap.loft(iron, 8, [
                [1.521, 0.009, 0.03, 0.062, side * 0.101],
                [1.552, 0.016, 0.064, 0.053, side * 0.105],
                [1.611, 0.019, 0.077, 0.035, side * 0.116],
                [1.683, 0.021, 0.068, 0.018, side * 0.122],
              ]);
              cap.rod(
                trim,
                [side * 0.126, 1.654, 0.044],
                [side * 0.147, 1.654, 0.044],
                0.012,
                0.009,
                8,
              );
              cap.rod(trim, [side * 0.11, 1.611, 0.111], [side * 0.1, 1.523, 0.095], 0.006, 0.004);
              for (let j = 0; j < 4; j++) {
                const a = 0.2 + j * 0.35;
                const x = side * 0.143 * Math.sin(a);
                const z = 0.012 + 0.186 * Math.cos(a);
                cap.rod(brass, [x, 1.683, z], [x * 1.075, 1.683, z * 1.075], 0.005, 0.004, 6);
              }
            }
            if (captain) {
              cap.rod(brass, [0, 1.805, 0], [0, 1.91, -0.025], 0.029, 0.018);
              cap.rod(red, [0, 1.895, -0.015], [0, 1.964, -0.14], 0.023, 0.047);
              cap.rod(red, [0, 1.964, -0.14], [0, 1.918, -0.242], 0.047, 0.04);
              cap.rod(red, [0, 1.918, -0.242], [0, 1.729, -0.327], 0.04, 0.004);
            }
          },
          0,
          -head.position.y,
          0,
        );
        helmet.name = 'StreetHeadwear';
      } else {
        // The fallback portrait only fills the open visor. Continue the coif
        // behind the cheeks and up inside the rim even before faces load.
        b.loft(iron, 16, [
          [1.539, 0.096, 0.1],
          [1.587, 0.103, 0.113, -0.006],
          [1.632, 0.111, 0.128, 0.002],
          [1.685, 0.118, 0.137, 0.004],
          [1.71, 0.1, 0.116],
        ]);
        helm(b, false, true, captain, false, escort);
      }
      mantle(b, true, !captain, role === 'key-escort' ? 'left' : !captain);
      if (keys)
        for (let i = 0; i < 3; i++) {
          const x = 0.109 + i * 0.043,
            end = 0.778 + i * 0.032;
          b.rod(gold, [x, 1.04, 0.15], [x, end, 0.207], 0.012);
          b.rod(gold, [x, end, 0.207], [x + 0.031, end, 0.21], 0.014);
        }
      return;
    }
    const hem = armour || carrier ? 0.61 : baker ? 0.14 : 0.24;
    if (baker)
      drape(
        b,
        cloth,
        [
          [hem, 0.31, 0.26],
          [hem + 0.052, 0.308, 0.257],
          [hem + 0.135, 0.298, 0.24],
          [0.86, 0.203, 0.163],
          [0.965, 0.187, 0.145],
          [1.011, 0.181, 0.141],
        ],
        13,
      );
    else
      drape(
        b,
        cloth,
        [
          [hem, marcus ? 0.255 : 0.31, marcus ? 0.202 : 0.26],
          [hem + 0.052, marcus ? 0.252 : 0.308, marcus ? 0.197 : 0.257],
          [hem + 0.135, marcus ? 0.241 : 0.298, marcus ? 0.192 : 0.24],
          [0.86, 0.203, 0.163],
          [0.965, 0.187, 0.145],
          [1.011, 0.181, 0.141],
          [1.044, 0.207, 0.163],
          [1.093, 0.198, 0.152],
          [1.23, 0.229, 0.178],
          [1.3, 0.24, 0.181],
          [1.398, 0.221, 0.125],
          [1.45, 0.107, 0.103],
          [1.451, 0.075, 0.073],
        ],
        13,
      );
    if (!marcus && !baker)
      b.loft(linen, 18, [
        [hem + 0.055, 0.311, 0.259],
        [hem + 0.079, 0.307, 0.255],
      ]);
    b.loft(hide, 12, [
      [0.938, 0.205, 0.166],
      [1.017, 0.191, 0.15],
    ]);
    if (!baker) b.rod(brass, [0, 0.977, 0.148], [0, 0.977, 0.18], 0.042, 0.037, 8);
    if (head && !baker) {
      drape(
        b,
        0x192538,
        [
          [1.42, 0.164, 0.124],
          [1.45, 0.111, 0.109],
          [1.468, 0.094, 0.094],
          [1.473, 0.076, 0.074],
        ],
        10,
      );
      b.loft(skin, 18, [
        [1.38, 0.083, 0.078],
        [1.464, 0.077, 0.079, -0.006],
        marcus ? [1.488, 0.061, 0.072, -0.004] : [1.488, 0.068, 0.074, -0.002],
        marcus ? [1.513, 0.053, 0.068, -0.004] : [1.52, 0.07, 0.076, 0.006],
        // Tuck the neck under the jaw as Marcus bows.
        marcus ? [1.557, 0.049, 0.045, 0.028] : [1.56, 0.078, 0.082, 0.009],
      ]);
    } else if (!head) {
      b.loft(skin, 16, [
        [1.39, 0.084, 0.087],
        [1.5, 0.073, 0.102, 0.015],
        [1.54, 0.096, 0.112, 0.034],
        [1.618, 0.11, 0.119, 0.031],
        [1.7, 0.109, 0.114, 0.027],
        [1.76, 0.067, 0.1],
      ]);
      b.loft(skin, 7, [
        [1.57, 0.017, 0.02, 0.145],
        [1.586, 0.016, 0.022, 0.15],
        [1.63, 0.009, 0.01, 0.141],
      ]);
      b.rod(0x713a29, [-0.025, 1.548, 0.148], [0.025, 1.548, 0.148], 0.005);
      const hair = baker ? 0x564339 : marcus ? 0x271817 : 0x402318;
      for (const d of [-1, 1]) {
        b.rod(hair, [d * 0.015, 1.643, 0.151], [d * 0.071, 1.651, 0.125], 0.008, 0.005);
        b.rod(0xe2bb95, [d * 0.023, 1.624, 0.15], [d * 0.062, 1.627, 0.134], 0.006);
        b.rod(0x281711, [d * 0.041, 1.62, 0.147], [d * 0.041, 1.63, 0.147], 0.006);
        b.rod(brass, [d * 0.111, 1.58, 0.028], [d * 0.116, 1.545, 0.034], 0.01, 0.015);
      }
      b.loft(hair, 14, [
        [1.505, 0.102, 0.069, -0.067],
        [1.657, 0.139, 0.144, -0.019],
        [1.7, 0.142, 0.16],
        [1.793, 0.063, 0.082],
      ]);
      if (marcus) {
        b.loft(hair, 12, [
          [1.453, 0.04, 0.04, 0.107],
          [1.502, 0.086, 0.087, 0.07],
          [1.54, 0.094, 0.085, 0.068],
        ]);
        // A staggered mass of curls breaks the silhouette from either side.
        for (let i = 0; i < 31; i++) {
          const a = i * 2.4;
          const r = Math.sqrt((i + 0.5) / 31);
          const x = 0.134 * r * Math.sin(a);
          const z = 0.149 * r * Math.cos(a);
          const y = 1.79 - 0.108 * r * r + Math.sin(i * 5) * 0.022;
          const w = 0.041 + Math.sin(i * 7) * 0.009;
          b.loft(i % 3 ? 0x302017 : 0x422a1c, 7, [
            [y - 0.061, 0.012, 0.014, z, x + 0.016],
            [y - 0.032, w, w, z, x],
            [y, w * 1.12, w, z + 0.007, x - 0.01],
            [y + 0.037, 0.013, 0.017, z + 0.011, x + 0.003],
          ]);
        }
      }
    }
    if (marcus && head) {
      // Cover the thin planes of the portrait with irregular swept locks.
      // Each curled strand shares one opaque mesh and the head pivot.
      const curls = part(
        head,
        (cap) => {
          cap.loft(0x211713, 20, [
            [1.625, 0.089, 0.074, -0.049],
            [1.682, 0.106, 0.133, -0.007],
            [1.741, 0.095, 0.117, -0.011],
            [1.788, 0.058, 0.072, -0.016],
          ]);
          // Curl tapered locks along the scalp. Sink both ends into the base
          // so a side view shows a continuous hairline around the temples.
          for (let i = 0; i < 108; i++) {
            const angle = i * 2.39996;
            const side = Math.sin(angle),
              front = Math.cos(angle);
            const arc = Math.acos(1 - ((i + 0.5) / 108) * (1.03 - 0.21 * front));
            const phase = i * 4.26;
            const tint = [0x34241c, 0x291c17, 0x241915, 0x38271d][i % 4];
            for (let j = 0; j <= 8; j++) {
              const t = j / 8;
              const turn = phase + t * 5.1;
              const lift = Math.sin(t * Math.PI);
              const sweep = arc + (t - 0.5) * 0.48 + 0.085 * Math.cos(turn);
              const r = Math.sin(sweep),
                h = Math.cos(sweep);
              for (let k = 0; k < 5; k++) {
                const u = k / 2 - 1;
                const width = u * (0.005 + 0.014 * lift);
                const along = 0.013 * Math.sin(turn) + width;
                const depth = 0.96 + lift * (0.18 - 0.095 * u * u + 0.052 * Math.cos(phase));
                const v = cap.point(
                  [
                    0.104 * depth * r * side + along * front,
                    1.673 + 0.122 * depth * h + lift * 0.008,
                    -0.009 + 0.133 * depth * r * front - along * side,
                  ],
                  tint,
                  0.57 + lift * (0.59 - 0.36 * Math.abs(u)),
                );
                if (j && k) cap.quad(v - 6, v - 1, v, v - 5);
              }
            }
          }
        },
        0,
        -head.position.y,
        0,
      );
      curls.name = 'StreetHeadwear';
      curls.material = civilian;
    }
    if (marcus) {
      drape(
        b,
        0x1d2b43,
        [
          [0.605, 0.255, 0.202],
          [0.616, 0.261, 0.208],
          [0.647, 0.26, 0.207],
          [0.657, 0.248, 0.194],
        ],
        13,
      );
      drape(
        b,
        0x27313b,
        [
          [1.397, 0.17, 0.128],
          [1.423, 0.152, 0.121],
          [1.446, 0.122, 0.105],
          [1.457, 0.088, 0.084],
        ],
        8,
      );
      // Turn the collar back at the jaw. The front opens at the leather ties.
      const collar = [
        [0.123, 1.422, 1.397, 0.57],
        [0.126, 1.455, 1.413, 0.88],
        [0.107, 1.489, 1.451, 0.91],
        [0.099, 1.495, 1.455, 0.98],
        [0.065, 1.483, 1.449, 0.48],
      ];
      for (const [row, [radius, back, front, shade]] of collar.entries()) {
        for (let i = 0; i <= 32; i++) {
          const a = 0.32 + (i / 32) * (2 * Math.PI - 0.64);
          const h = 0.5 + 0.5 * Math.cos(a);
          const fold = Math.sin(a * 6 + 0.39 * row) + 0.63 * Math.sin(a * 4);
          const r = radius + 0.007 * fold;
          const n = b.point(
            [Math.sin(a) * r, lerp(back, front, h * h) + fold * 0.002, r * Math.cos(a) - 0.003],
            row === 3 ? 0x657184 : 0x3c5066,
            shade + fold * 0.16,
          );
          if (row && i) b.quad(n - 34, n - 33, n, n - 1);
        }
      }
      // Folded neckline and crossed leather ties.
      for (const d of [-1, 1]) {
        b.rod(0x18212b, [d * 0.043, 1.438, 0.116], [0, 1.311, 0.19], 0.012, 0.006);
        b.rod(0x966b47, [d * 0.036, 1.418, 0.134], [-d * 0.021, 1.369, 0.166], 0.005);
        b.rod(0x7d5637, [d * 0.021, 1.369, 0.166], [-d * 0.007, 1.342, 0.182], 0.004);
      }
      b.rod(hide, [0.166, 1.41, 0.115], [0.162, 1.416, -0.105], 0.033);
      b.rod(hide, [0.162, 1.416, -0.105], [0.031, 1.27, -0.179], 0.033);
      b.rod(hide, [0.031, 1.27, -0.179], [-0.163, 0.95, -0.104], 0.033);
      b.rod(hide, [-0.163, 0.95, 0.109], [0.037, 1.31, 0.185], 0.033);
      b.rod(hide, [0.037, 1.31, 0.185], [0.166, 1.41, 0.115], 0.034);
    } else if (!baker) {
      b.loft(linen, 16, [
        [1.326, 0.245, 0.194],
        [1.415, 0.231, 0.161],
        [1.472, 0.118, 0.119],
      ]);
      b.loft(brass, 16, [
        [1.344, 0.248, 0.192],
        [1.362, 0.244, 0.188],
      ]);
    }
    if (baker) {
      const wrap = (b: Sculpt) => {
        // Wrap from the nape to just behind the hairline. Stagger the folded
        // edges across the temples, then gather the cloth off-centre at the crown.
        const rows = [
          [1.611, 0.096, 0.129, 0.42],
          [1.615, 0.109, 0.143, 0.91],
          [1.626, 0.113, 0.146, 1.03],
          [1.634, 0.109, 0.143, 0.62],
          [1.643, 0.116, 0.151, 0.97],
          [1.656, 0.114, 0.149, 0.76],
          [1.668, 0.111, 0.147, 0.56],
          [1.674, 0.118, 0.152, 1],
          [1.688, 0.115, 0.149, 0.88],
          [1.7, 0.109, 0.142, 0.66],
          [1.711, 0.113, 0.145, 0.93],
          [1.732, 0.104, 0.136, 0.86],
          [1.751, 0.093, 0.117, 0.82],
          [1.771, 0.076, 0.094, 0.94],
          [1.786, 0.051, 0.064, 0.78],
          [1.794, 0.029, 0.039, 0.84],
          [1.797, 0, 0, 0.81],
        ];
        for (const [row, [y, w, d, shade]] of rows.entries()) {
          const crown = (y - 1.611) / 0.186;
          for (let i = 0; i < 40; i++) {
            const a = (i * Math.PI) / 20;
            const pleat = Math.sin(7 * a + row * 0.21) + 0.5 * Math.sin(11 * a - row * 0.14);
            const fold = 1 + (0.018 + 0.052 * crown) * pleat;
            const bias = 0.013 * Math.sin(2 * a + crown * 3.8) + 0.006 * Math.sin(3 * a - crown);
            const h = y + (0.092 * Math.cos(a - 0.18) + bias) * (1 - crown);
            const n = b.point(
              [Math.sin(a) * w * fold + 0.008 * crown, h, d * Math.cos(a) * fold - 0.018],
              0xc9ae86,
              0.15 + 0.81 * shade + 0.096 * pleat,
            );
            const next = i === 39 ? n - 39 : n + 1;
            if (row) b.quad(n - 40, next - 40, next, n);
          }
        }
        // Small brass hoops hang from the ear lobes and follow her head.
        for (const side of [-1, 1]) {
          const point = (a: number): [number, number, number] => [
            side * (0.101 + Math.sin(a) * 0.009),
            1.57 + Math.cos(a) * 0.016,
            0.018 + Math.sin(a) * 0.005,
          ];
          for (let j = 0; j < 10; j++)
            b.rod(
              brass,
              point((j * Math.PI) / 5),
              point(((j + 1) * Math.PI) / 5),
              0.0025,
              0.0025,
              5,
            );
        }
        b.rod(0x987554, [-0.046, 1.546, -0.137], [0.027, 1.485, -0.166], 0.053, 0.041, 9);
        b.rod(0xb89972, [0.028, 1.515, -0.167], [-0.046, 1.439, -0.191], 0.036, 0.017, 9);
      };
      if (head) {
        const scarf = part(head, wrap, 0, -head.position.y - 0.015, 0);
        scarf.name = 'StreetHeadwear';
        textureCloth(scarf);
      } else wrap(b);
      // Carry the gathered dress over the shoulders into a low square scoop.
      // Rows share their edge all the way from belt to nape so the throat
      // stays joined when the baker drops her chin onto a loaded shoulder.
      const yoke = [
        // height, half-width, depth, front drop, centre, shade, dye
        [0.996, 0.178, 0.139, 0, 0, 0.65, cloth],
        [1.041, 0.205, 0.16, 0.003, 0, 0.85, cloth],
        [1.105, 0.201, 0.153, 0.007, 0.003, 0.83, cloth],
        [1.22, 0.227, 0.174, 0.036, 0.013, 0.94, cloth],
        [1.309, 0.239, 0.18, 0.055, 0.012, 1, cloth],
        [1.345, 0.242, 0.174, 0.068, 0.008, 0.86, cloth],
        [1.381, 0.222, 0.166, 0.082, 0.006, 0.98, cloth],
        [1.404, 0.196, 0.158, 0.093, 0.004, 0.8, cloth],
        [1.41, 0.184, 0.153, 0.094, 0.003, 0.68, 0x7e3921],
        [1.415, 0.18, 0.155, 0.091, 0.003, 1, 0xb66d38],
        [1.418, 0.174, 0.15, 0.089, 0.003, 0.87, 0x873921],
        [1.422, 0.168, 0.149, 0.088, 0.002, 0.52, 0x682c1e],
        [1.427, 0.164, 0.146, 0.083, 0.002, 0.64, linen],
        [1.437, 0.156, 0.149, 0.079, 0.002, 1, linen],
        [1.441, 0.15, 0.143, 0.076, 0.002, 0.71, linen],
        [1.447, 0.143, 0.142, 0.069, 0.002, 0.93, linen],
        [1.451, 0.14, 0.138, 0.067, 0.002, 0.68, linen],
        [1.449, 0.136, 0.133, 0.064, 0.002, 0.54, skin],
        [1.451, 0.129, 0.13, 0.057, 0, 0.83, skin],
        [1.456, 0.117, 0.12, 0.048, -0.001, 0.98, skin],
        [1.461, 0.104, 0.109, 0.037, -0.002, 0.77, skin],
        [1.473, 0.085, 0.092, 0.019, 0, 0.83, skin],
        [1.487, 0.072, 0.082, 0.005, 0.001, 0.75, skin],
        [1.499, 0.067, 0.075, 0.005, 0.002, 0.62, skin],
        [1.508, 0.064, 0.07, 0, 0.003, 0.51, skin],
        [1.518, 0.061, 0.066, 0, 0.004, 0.43, skin],
        [1.528, 0.059, 0.062, 0, 0.005, 0.35, skin],
        [1.538, 0.056, 0.058, 0, 0.006, 0.31, skin],
        [1.55, 0.051, 0.054, 0, 0.007, 0.29, skin],
      ];
      const sides = 48;
      for (const [row, [y, w, depth, drop, centre, shade, tint]] of yoke.entries()) {
        for (let i = 0; i < sides; i++) {
          const a = (i * 2 * Math.PI) / sides;
          const x = Math.sin(a),
            z = Math.cos(a);
          const chest = Math.max(0, z);
          const pleat = 0.58 * Math.cos(13 * a + 5 * y) + 0.42 * Math.cos(8 * a - 6 * y);
          const fold = tint === skin ? 0 : pleat * (row < 8 ? 1 : 0.57);
          const neckline = row >= 17 && row <= 21 ? chest ** 4 : 0;
          const hollow = neckline * Math.exp(-52 * x * x);
          // Dipped shoulder line, asymmetric linen gathers and the shallow
          // groove between the paired neck muscles above the collarbone.
          const drape = smoothstep(y, 1.17, 1.37) * (1 - smoothstep(y, 1.4, 1.52));
          const tendon =
            tint === skin
              ? chest * (1 - smoothstep(Math.abs(Math.abs(x) - 0.33 - (y - 1.42) * 4), 0.02, 0.21))
              : 0;
          const h =
            y -
            drop * chest ** 3 +
            0.003 * x * chest +
            fold * 0.005 -
            drape * (0.014 * x * x + 0.011 * x + 0.009 * Math.sin(a * 2));
          const n = b.point(
            [
              x * w * (1 + 0.032 * fold),
              h,
              z * depth * (1 + 0.042 * fold) + centre - 0.009 * hollow + 0.005 * tendon,
            ],
            tint,
            shade + 0.14 * fold - 0.16 * hollow + 0.085 * tendon,
          );
          const next = i === sides - 1 ? n - i : n + 1;
          if (row) b.quad(n - sides, next - sides, next, n);
        }
      }
      if (!head)
        for (const d of [-1, 1])
          b.rod(skin, [d * 0.11, 1.575, 0.037], [d * 0.113, 1.623, 0.036], 0.015, 0.02, 8);
      // Gathered waist and draped linen, cut as an open panel over the skirt.
      drape(
        b,
        0xb99371,
        [
          [0.926, 0.206, 0.174],
          [0.935, 0.225, 0.182],
          [0.945, 0.217, 0.175],
          [0.978, 0.216, 0.172],
          [0.985, 0.208, 0.168],
          [0.996, 0.212, 0.171],
          [1.011, 0.208, 0.168],
          [1.019, 0.184, 0.144],
        ],
        9,
      );
      // Tie the apron off at the hip, with two unequal ends over the pleats.
      b.rod(0x957154, [-0.167, 0.962, 0.105], [-0.186, 0.934, 0.128], 0.033, 0.027, 9);
      b.rod(0xb99371, [-0.18, 0.945, 0.131], [-0.16, 0.806, 0.172], 0.021, 0.015, 7);
      b.rod(0x997350, [-0.18, 0.945, 0.131], [-0.21, 0.752, 0.129], 0.018, 0.011, 7);
      const rows = [
        [0.31, 0.302, 0.255],
        [0.68, 0.26, 0.215],
        [0.949, 0.222, 0.176],
      ];
      for (const [row, [y, w, depth]] of rows.entries()) {
        for (let i = 0; i <= 32; i++) {
          const a = (i - 16) * 0.06;
          const pleat =
            Math.sin(i * 1.45 + Math.sin(i * 0.54 + row * 0.44)) *
            (0.86 + 0.23 * Math.cos(i * 0.49));
          const n = b.point(
            [
              Math.sin(a) * w,
              y + (2 - row) * 0.005 * pleat,
              Math.cos(a) * depth + 0.01 * pleat + 0.013,
            ],
            0xa88665,
            0.88 + pleat * 0.12,
          );
          if (row && i) b.quad(n - 34, n - 33, n, n - 1);
        }
      }
    }
  });
  // Turn around the same vertical as the loaf before leaning toward Veyra.
  if (baker) torso.rotation.order = 'YXZ';
  if (head) torso.add(head);
  const dye = new Color(cloth);
  const colors = torso.geometry.getAttribute('color'),
    pigment = torso.geometry.getAttribute('pigment');
  for (let i = 0; i < colors.count; i++)
    if (pigment.getW(i) === 1)
      colors.setXYZ(i, dye.r * pigment.getX(i), dye.g * pigment.getY(i), dye.b * pigment.getZ(i));
  if (head && (baker || marcus)) {
    // Fade the exposed neck into the shade of the jaw as each head turns.
    const base = new Color(skin);
    const pos = torso.geometry.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const y = pos.getY(j);
      if (y < 1.46 || Math.abs(colors.getX(j) - base.r) > 0.0001) continue;
      const shade = marcus
        ? 0.87 - 0.19 * smoothstep(y, 1.465, 1.516)
        : 1 - 0.48 * smoothstep(y, 1.478, 1.535);
      colors.setXYZ(j, base.r * shade, base.g * shade, base.b * shade);
    }
  }
  const diner = role === 'parent' || role === 'child';
  const featured = baker || marcus || diner;
  // Keep both arms on the same moving shoulder frame as the chest and head.
  const shoulderWidth = baker ? 0.205 : marcus ? 0.224 : 0.238;
  const toe = baker ? 0.176 : 0.219;
  const heel = baker ? -0.08 : -0.093;
  function calf(b: Sculpt) {
    if (baker) {
      b.loft(hide, 12, [
        [-0.335, 0.049, 0.052],
        [-0.26, 0.055, 0.061],
        [-0.196, 0.049, 0.056],
      ]);
      return;
    }
    b.loft(hide, 12, [
      [-0.335, 0.057, 0.059],
      [-0.264, 0.061, 0.069],
      [-0.155, 0.082, 0.082, -0.009],
      [-0.055, 0.092, 0.089],
      [0, 0.082, 0.091],
    ]);
    b.loft(armour ? brass : 0x815e40, 12, [
      [-0.061, 0.095, 0.092],
      [-0.033, 0.094, 0.093],
    ]);
  }
  function boot(b: Sculpt) {
    const width = baker ? 0.072 : 0.082;
    const depth = (toe - heel) * 0.5;
    const centre = (toe + heel) * 0.5;
    b.loft(0x332218, 16, [
      [-0.08, width, depth, centre],
      [-0.061, width, depth, centre],
    ]);
    b.loft(hide, 16, [
      [-0.061, width * 0.98, depth * 0.99, centre],
      [-0.03, width * 0.97, depth * 0.95, centre],
      [-0.009, width * 0.92, depth * 0.81, centre * 0.73],
      [0.023, width * 0.85, depth * 0.58, centre * 0.31],
      [0.055, width * 0.8, depth * 0.48],
    ]);
  }
  // Rook stows his purse. The officer lifts the brush clear between strokes.
  const freeArm = (receiving || painter) && captain;
  function paintbrush(b: Sculpt) {
    b.rod(oak, [0, -0.54, 0.083], [0, -0.815, 0.083], 0.018);
    b.rod(red, [0, -0.815, 0.083], [0, -0.913, 0.083], 0.029, 0.064, 10);
  }
  function sleeve(b: Sculpt, split: boolean) {
    drape(
      b,
      cloth,
      [
        [-0.51, 0.069, 0.077, 0.018],
        [-0.476, 0.078, 0.085, 0.012],
        [-0.461, 0.073, 0.085, 0.01],
        [-0.448, 0.08, 0.089, 0.006],
        [-0.408, 0.076, 0.086],
        [-0.35, 0.071, 0.082, -0.015],
        [-0.321, 0.074, 0.078, -0.022],
        [-0.312, 0.071, 0.074, -0.022],
        [-0.298, 0.081, 0.088, -0.021],
        [-0.273, 0.08, 0.092, -0.013],
        split ? [-0.248, 0.056, 0.059] : [-0.23, 0.081, 0.089],
        split ? [-0.238, 0.005, 0.005] : [-0.206, 0.077, 0.083],
      ],
      7,
    );
  }
  function cuff(b: Sculpt, i: number) {
    b.loft(armour ? hide : linen, 10, [
      [-0.56, 0.06, 0.069, 0.037],
      [-0.483, 0.076, 0.083, 0.02],
    ]);
    castPalm(b, i, skin, false, captain && i === 1);
  }
  const limbs = [0, 1, 2, 3].map((i) => {
    const arm = i < 2;
    return part(
      featured && arm ? torso : root,
      (b: Sculpt) => {
        if (!arm) {
          // The skirt conceals Helena's knees. Keep the thigh as a pivot only
          // so trousers cannot pierce the cloth when she turns at the oven.
          if (baker) return;
          // Round the knee where the boot rotates away from the trouser leg.
          const thigh: [number, number, number, number?][] = [
            [-0.427, 0.009, 0.011, 0.011],
            [-0.408, 0.053, 0.056, 0.011],
            [-0.375, 0.074, 0.079, 0.01],
            [-0.318, 0.081, 0.086, 0.023],
          ];
          // Taper the trousers under Marcus's short tunic.
          if (marcus)
            thigh.push(
              [-0.216, 0.081, 0.086],
              [-0.126, 0.057, 0.058],
              [-0.067, 0.03, 0.032],
              [-0.024, 0.011, 0.013],
            );
          else thigh.push([-0.216, 0.09, 0.104], [0.094, 0.106, 0.118]);
          b.loft(0x49372f, 10, thigh);
          return;
        }
        if (featured) {
          drape(
            b,
            cloth,
            [
              [-0.322, 0.077, 0.077],
              [-0.291, 0.084, 0.082],
              [-0.246, 0.081, 0.084],
              [-0.233, 0.089, 0.091, -0.005],
              [-0.217, 0.086, 0.09, -0.003],
              [-0.206, 0.094, 0.098, -0.005],
              [-0.172, 0.092, 0.096],
              [-0.132, 0.087, 0.092, 0.003],
              [-0.113, 0.096, 0.099, 0.003],
              [-0.048, 0.096, 0.096],
              [0.016, 0.089, 0.091],
              [0.052, 0.065, 0.074],
              [0.081, 0.026, 0.031],
              [0.085, 0, 0],
            ],
            8,
          );
          drape(
            b,
            baker ? 0x773020 : marcus ? 0x344863 : 0x1d2b43,
            [
              [-0.333, 0.057, 0.056],
              [-0.327, 0.082, 0.084],
              [-0.299, 0.094, 0.096],
              [-0.28, 0.085, 0.088],
              [-0.266, 0.093, 0.095],
              [-0.248, 0.085, 0.087],
              [-0.239, 0.076, 0.084],
            ],
            8,
          );
          if (marcus) {
            // The blue cloth is rolled to the elbow, exposing the faded reverse.
            drape(
              b,
              0x4c5c73,
              [
                [-0.321, 0.075, 0.081],
                [-0.314, 0.093, 0.096],
                [-0.303, 0.097, 0.099],
                [-0.294, 0.096, 0.099],
                [-0.289, 0.087, 0.091],
              ],
              8,
            );
          }
          if (baker) {
            drape(
              b,
              linen,
              [
                [-0.294, 0.089, 0.091],
                [-0.29, 0.095, 0.097],
                [-0.277, 0.096, 0.097],
                [-0.273, 0.09, 0.093],
              ],
              8,
            );
          }
          return;
        } else {
          if (!soldier)
            b.loft(cloth, 12, [
              [-0.533, 0.05, 0.058, 0.02],
              [-0.42, 0.073, 0.082],
              [-0.305, 0.067, 0.073, -0.025],
              [-0.14, 0.091, 0.098],
              [0, 0.103, 0.102],
              [0.062, 0.059, 0.058],
            ]);
          else if (freeArm && i === 1) {
            drape(
              b,
              cloth,
              [
                [-0.368, 0.018, 0.02],
                [-0.344, 0.073, 0.076],
                [-0.298, 0.087, 0.093, -0.021],
                [-0.273, 0.08, 0.092, -0.013],
                [-0.23, 0.081, 0.089],
                [-0.206, 0.077, 0.083],
              ],
              7,
            );
          } else sleeve(b, false);
          if (!freeArm || i !== 1) cuff(b, i);
        }
        if (captain && i === 1 && !freeArm) paintbrush(b);
        if (soldier) {
          // Layer the plates into the arm mesh so they swing with the sleeve.
          const trim = captain || keys ? brass : 0x927451;
          b.loft(iron, 12, [
            [-0.222, 0.094, 0.102],
            [-0.206, 0.105, 0.115],
            [-0.166, 0.096, 0.104],
            [-0.159, 0.111, 0.127],
            [-0.103, 0.103, 0.12],
          ]);
          for (const y of [-0.202, -0.152]) {
            const x = (i ? 1 : -1) * (y < -0.18 ? 0.098 : 0.105);
            b.rod(trim, [x, y, 0], [x * 1.1, y, 0], 0.011, 0.007, 6);
          }
          // Hammered shoulder shell. Turn the outer edge down over the
          // overlapping lames and raise it inside to clear the sword arm.
          const side = i ? 1 : -1;
          const cap = captain ? steel : 0x697078;
          const plates = [
            [-0.124, 0.114, 0.14, iron, 0.54],
            [-0.12, 0.124, 0.149, trim, 0.94],
            [-0.112, 0.126, 0.15, trim, 1.18],
            [-0.107, 0.12, 0.144, iron, 0.56],
            [-0.094, 0.121, 0.145, cap, 0.87],
            [-0.052, 0.12, 0.142, cap, 1],
            [-0.046, 0.117, 0.14, iron, 0.62],
            [-0.042, 0.125, 0.147, trim, 1.02],
            [-0.035, 0.124, 0.146, cap, 0.94],
            [0.002, 0.117, 0.133, cap, 1],
            [0.044, 0.101, 0.113, cap, 0.9],
            [0.069, 0.083, 0.094, cap, 1],
            [0.093, 0.057, 0.062, cap, 1],
            [0.102, 0.028, 0.035, cap, 1],
            [0.105, 0, 0, cap, 1],
          ];
          const sides = 20;
          for (const [row, [y, w, d, tint, shade]] of plates.entries()) {
            for (let k = 0; k < sides; k++) {
              const a = (k * Math.PI * 2) / sides;
              const flare = Math.sin(a) * side;
              const edge = (1 - row / (plates.length - 1)) * 0.034 * flare;
              const ridge = 1 + 0.047 * Math.cos(a * 5) * flare;
              const n = b.point(
                [w * Math.sin(a) * ridge, y - edge, d * Math.cos(a) * ridge],
                tint,
                shade,
              );
              const next = k === sides - 1 ? n - k : n + 1;
              if (row) b.quad(n - sides, next - sides, next, n);
            }
          }
          for (const a of [0.31, 0.94, 1.57, 2.2, 2.83]) {
            const x = side * Math.sin(a),
              z = Math.cos(a),
              y = -0.074 - 0.023 * Math.sin(a);
            b.rod(trim, [x * 0.11, y, z * 0.131], [x * 0.132, y, z * 0.154], 0.009, 0.005, 6);
          }
        }
      },
      (i % 2 ? 1 : -1) * (arm ? shoulderWidth : 0.104),
      arm ? 1.323 : 0.73,
      0,
    );
  });
  const receivingArm = freeArm
    ? part(
        limbs[1],
        (b) => {
          sleeve(b, true);
          cuff(b, 1);
          if (painter) paintbrush(b);
        },
        0,
        elbowY,
        0,
      )
    : undefined;
  receivingArm?.geometry.translate(0, -elbowY, 0);
  if (painter) receivingArm!.name = 'MarkingBrush';
  const legs = limbs.slice(2).map((thigh, i) => {
    if (baker) thigh.layers.disableAll();
    const shin = part(thigh, calf, 0, -0.35, 0);
    const foot = part(shin, boot, 0, -0.3, 0);
    foot.name = i ? 'RightBoot' : 'LeftBoot';
    shin.material = foot.material = civilian;
    return {
      shin,
      foot,
      planted: false,
      anchor: new Vector3(),
      offset: new Vector3(),
      heading: 0,
      twist: 0,
    };
  });
  const elbows = featured
    ? limbs.slice(0, 2).map((upper, i) => {
        const carry: number[] | undefined = baker ? [] : undefined;
        const forearm = part(
          upper,
          (b) => {
            if (marcus) {
              b.loft(hide, 12, [
                [-0.552, 0.038, 0.042, 0.082],
                [-0.492, 0.044, 0.048, 0.063],
              ]);
              b.loft(0x956543, 12, [
                [-0.522, 0.043, 0.046, 0.073],
                [-0.512, 0.044, 0.046, 0.07],
              ]);
            }
            castPalm(b, i, skin, featured, false, carry);
          },
          0,
          elbowY,
          0,
        );
        forearm.geometry.translate(0, -elbowY, 0);
        forearm.material = civilian;
        if (marcus || baker) {
          // Bend from the wrist, then curl the fingers progressively. Keep the
          // cuff and the two-bone solver in the original forearm mesh.
          forearm.name = (baker ? 'Helena' : 'Marcus') + (i ? 'RightForearm' : 'LeftForearm');
          const g = forearm.geometry;
          const p = g.attributes.position;
          if (carry) {
            const color = g.attributes.color;
            const start = p.count - carry.length / 3;
            // Keep the pads warm and shade the side that curls inside the grip.
            for (let j = start; j < p.count; j++) {
              const tip = -(p.getY(j) + elbowY) + 0.055 * smoothstep(p.getZ(j), 0.127, 0.137);
              const pad = smoothstep(tip, 0.651, 0.683);
              const contact = g.attributes.normal.getX(j) * (i ? -1 : 1);
              const light = (1 + 0.08 * pad) * (1 - Math.max(0, contact) * 0.27);
              color.setXYZ(
                j,
                color.getX(j) * light * (1 + 0.07 * pad),
                color.getY(j) * light * (1 - 0.06 * pad),
                color.getZ(j) * light,
              );
            }
          }
          const delta = new Float32Array(p.count * 3);
          for (let j = 0; j < p.count; j++) {
            const below = -(p.getY(j) + elbowY);
            const flex = smoothstep(below, 0.54, 0.608);
            const knuckles = smoothstep(below, 0.62, 0.71);
            const angle = (i ? -1 : 1) * (0.29 * flex + 0.35 * knuckles);
            const radius = below - 0.55 - 0.047 * knuckles;
            const x = p.getX(j);
            delta[3 * j] = (Math.cos(angle) - 1) * x + Math.sin(angle) * radius;
            delta[3 * j + 1] = Math.sin(angle) * x + (1 - Math.cos(angle)) * radius;
          }
          g.morphTargetsRelative = true;
          g.morphAttributes.position = [new Float32BufferAttribute(delta, 3)];
          // The outer fingers curve around the hand. Keep the two center pads
          // off the wrist while the thumb bears down on its opposite side.
          if (marcus && i) {
            const grip = new Float32Array(p.count * 3);
            for (let j = 0; j < p.count; j++) {
              const below = -(p.getY(j) + elbowY);
              if (below < 0.55) continue;
              const z = p.getZ(j);
              if (z > 0.13 || (z > 0.12 && p.getX(j) < -0.033)) {
                const thumb = smoothstep(below, 0.56, 0.626);
                grip[3 * j] = 0.01 * thumb;
                grip[3 * j + 2] = 0.003 * thumb;
                continue;
              }
              // The heel of the palm yields as the fingers close.
              if (below < 0.637) {
                grip[3 * j] =
                  0.006 *
                  smoothstep(below, 0.55, 0.581) *
                  (1 - smoothstep(below, 0.619, 0.64)) *
                  smoothstep(-p.getX(j), 0.004, 0.019);
                continue;
              }
              const little = 1 - smoothstep(z, 0.057, 0.069);
              const index = smoothstep(z, 0.102, 0.11);
              const middle = smoothstep(z, 0.076, 0.095);
              const reach = (below - 0.625 + 0.009 * little) / (0.08 - 0.02 * little);
              const tip = smoothstep(reach, 0.31, 1);
              const curl = 0.001 * little + 0.011 * index + 0.004 * middle - 0.002;
              grip[3 * j] = 0.006 * Math.sin(Math.PI * smoothstep(reach, 0, 0.94)) - curl * tip;
              grip[3 * j + 1] = (0.009 * little + 0.006 * index) * tip;
              grip[3 * j + 2] = (0.011 * little - 0.004 * index) * tip;
            }
            g.morphAttributes.position.push(new Float32BufferAttribute(grip, 3));
          }
          if (carry) {
            const grip = new Float32Array(p.count * 3);
            grip.set(carry, grip.length - carry.length);
            g.morphAttributes.position.push(new Float32BufferAttribute(grip, 3));
            // Scoop under the heel. Most of the load rests on the two small
            // fingers, the thumb checks the roll from the other side.
            const under = new Float32Array(grip.length);
            const side = i ? -1 : 1;
            const start = p.count - carry.length / 3;
            const curl = [0.0075, 0.0098, -0.0003, -0.01, -0.013];
            const support = [0.006, 0.025, 0.025, 0.036, 0.016];
            for (let j = 0; j < p.count; j++) {
              const below = -(p.getY(j) + elbowY);
              const bend = smoothstep(below, 0.41, 0.56);
              const reach = smoothstep(below, 0.609, 0.684);
              const digit = Math.min(4, Math.floor((j - start) / 56));
              const x = digit < 0 ? 0 : curl[digit];
              const drop = digit < 0 ? 0.018 : support[digit];
              const flex = digit === 4 ? smoothstep(below, 0.525, 0.593) : reach;
              under[3 * j] = side * bend * x * flex;
              under[3 * j + 2] = -bend * lerp(0.018, drop, flex);
            }
            g.morphAttributes.position.push(new Float32BufferAttribute(under, 3));
          }
          forearm.updateMorphTargets();
        }
        return forearm;
      })
    : undefined;
  if (!soldier) {
    torso.material = civilian;
    for (const limb of limbs) limb.material = civilian;
    textureCloth(torso);
    if (featured) {
      textureCloth(limbs[0]);
      textureCloth(limbs[1]);
    }
  }
  if (soldier) streetArmour(torso, limbs, head, captain, keys, escort, skin);
  // Each side of Marcus’s tunic rises over the advancing thigh. Keep the
  // belt and sleeves rigid, with a little room for the gathered waist.
  if (marcus) {
    const g = torso.geometry;
    const p = g.attributes.position;
    g.morphTargetsRelative = true;
    g.morphAttributes.position = ['left', 'right', 'seated', 'back'].map((panel) => {
      const fold = new Float32BufferAttribute(new Float32Array(p.count * 3), 3);
      for (let j = 0; j < p.count; j++) {
        const y = p.getY(j);
        if (y >= 0.91) continue;
        if (panel === 'back') {
          const flare = (1 - smoothstep(y, 0.58, 0.9)) * (1 - smoothstep(p.getZ(j), -0.03, 0.12));
          fold.setXYZ(j, 0.02 * p.getX(j) * flare, 0, -0.025 * flare);
          continue;
        }
        if (panel === 'seated') {
          const lap = smoothstep(p.getZ(j), -0.075, 0.08) * (1 - smoothstep(y, 0.702, 0.92));
          fold.setXYZ(j, 0, (0.908 - y) * lap, 0.089 * lap);
          continue;
        }
        const side = panel === 'left' ? -1 : 1;
        const follow = (1 - smoothstep(y, 0.56, 0.91)) * smoothstep(side * p.getX(j), -0.09, 0.09);
        const front = follow * smoothstep(p.getZ(j), -0.105, 0.135);
        fold.setXYZ(j, 0.009 * side * follow, 0.014 * front, 0.085 * front);
      }
      return fold;
    });
    torso.updateMorphTargets();
  }
  const tunic = marcus ? torso.morphTargetInfluences : undefined;
  const variation = (skin % 113) / 113;
  // Metres per pair of steps, scaled to the actor in pose(). Marcus hurries.
  const stride =
    (marcus ? 1.12 : baker ? 1.18 : soldier || carrier ? 1.56 : role === 'child' ? 1.65 : 1.4) +
    variation * (marcus ? 0.1 : 0.08);
  // A load shortens the recovery. The child picks up each heel higher.
  const recovery =
    (baker ? 0.75 : carrier ? 0.85 : role === 'child' ? 1.16 : captain ? 0.94 : 1) +
    0.15 * variation;
  const toeOff = (carrier ? 0.32 : 0.39) + 0.12 * variation;
  const peak = 0.68 + 0.06 * variation;
  const contact = new Vector3(),
    inverse = new Quaternion();
  let gait = 0,
    lastPose = NaN,
    cycle = variation,
    lastX = NaN,
    lastZ = NaN;
  let forward = 1,
    sideways = 0,
    patrol = false;
  return {
    root,
    crown(point: Vector3, height: number) {
      return head
        ? head.localToWorld(point.set(0, height - head.position.y, 0))
        : torso.localToWorld(point.set(0, height, 0));
    },
    // A costume fitted to an empty pivot before the intro can take the
    // original animated portrait once the opening actor leaves the street.
    fitPortrait(portrait: Group) {
      if (!head) return;
      if (head === portrait) {
        // The trade costume can borrow this same pivot, including its hair.
        if (head.parent !== torso) torso.add(head);
        return;
      }
      portrait.children.find((m) => m.name === 'StreetHeadwear')?.removeFromParent();
      const gear = head.children.find((m) => m.name === 'StreetHeadwear');
      if (gear) portrait.add(gear);
      head.removeFromParent();
      torso.add(portrait);
      head = portrait;
    },
    resetStride() {
      gait = sideways = 0;
      lastX = lastZ = lastPose = NaN;
      cycle = variation;
      forward = 1;
    },
    // Payroll patrols keep hand signals and keys in their original sockets.
    // Only fit free arms. Wagon grips and the kitchen use separate solvers.
    patrol() {
      if (patrol || !soldier) return;
      patrol = true;
      fitEscortElbow(limbs[0]);
      fitEscortElbow(limbs[1]);
    },
    receivingArm,
    otherHand: elbows?.[0] ?? limbs[0],
    hand: elbows?.[1] ?? limbs[1],
    eat(age: number, childX: number, childZ: number) {
      if (!elbows || age < 0 || age >= 3) return;
      const adult = role === 'parent';
      const start = adult ? 0.62 : 0;
      const hold = smoothstep(age, 0, 0.36) - smoothstep(age, 2.46, 3);
      const bite =
        smoothstep(age, start, start + 0.54) -
        smoothstep(age, start + 0.73, start + 1) +
        smoothstep(age, 1.73, 2.13) -
        smoothstep(age, 2.45, 2.94);
      // Rotate in the plane from the right shoulder toward the mouth.
      const arm = limbs[1];
      arm.rotation.set(
        lerp(arm.rotation.x, -0.61, hold) - 0.34 * bite,
        -0.36 * hold - 0.44 * bite,
        0,
        'YXZ',
      );
      elbows[1].rotation.set(-0.24 - 0.74 * hold - 0.68 * bite, 0, 0);
      if (head) {
        head.rotation.y *= 1 - bite;
        head.rotation.x = lerp(head.rotation.x, 0.14, hold);
      }
      if (adult) this.watch(childX, childZ, hold * (1 - bite), 0.4);
    },
    detain(hold: number) {
      if (!elbows || !hold) return;
      for (let i = 0; i < 2; i++) {
        const arm = limbs[i].rotation;
        const wrist = elbows[i].rotation;
        arm.set(lerp(arm.x, -0.24, hold), 0, arm.z * (1 - hold));
        wrist.set(
          lerp(wrist.x, -1.52, hold),
          (i ? -1 : 1) * 0.41 * hold,
          wrist.z * (1 - hold),
          'YXZ',
        );
      }
    },
    // Marcus stops under cover. Lead the turn with a glance, shift each
    // boot separately, then crouch low and check the mouth of the lane.
    shelter(age: number) {
      if (!elbows || age <= 0) return;
      const phase = 4 * smoothstep(age, 0.16, 1.26);
      const turn = (2.78 * phase) / 4;
      root.rotation.y += turn;
      const peek = smoothstep(age, 1.62, 1.99) - smoothstep(age, 2.18, 2.63);
      const tuck = smoothstep(age, 0.44, 1.34) - 0.21 * peek;
      const ready = smoothstep(age, 0, 0.44);
      const lead = ready * (1 - smoothstep(age, 0.87, 1.34));
      const lean = 0.77 * tuck;
      const back = 0.105 * tuck;
      const bend = 2.1 * tuck;
      const along = 0.35 + 0.3 * Math.cos(bend);
      const across = 0.3 * Math.sin(bend);
      const reach = Math.hypot(along, across);
      torso.rotation.y += 0.41 * lead;
      torso.rotation.x += lean;
      torso.position.z -= 0.71 * Math.sin(lean) + back;
      torso.position.y +=
        0.71 * (1 - Math.cos(lean)) + Math.sqrt(reach * reach - back * back) - 0.65;
      if (head) {
        head.rotation.x -= 0.95 * lean;
        head.rotation.y = lerp(head.rotation.y, 0.75 * lead - 0.56 * tuck - 0.41 * peek, ready);
      }
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1;
        const arm = limbs[i],
          wrist = elbows[i];
        arm.rotation.x -= ready * (i ? 0.95 : 0.59);
        arm.rotation.z += side * 0.26 * ready;
        wrist.rotation.x -= ready * (i ? 0.93 : 1.62);
        wrist.rotation.z += ready * (i ? -0.29 : 0.4);
        wrist.morphTargetInfluences![0] = ready * (i ? 0.28 : 0.75);
        if (phase <= 0) continue;
        // Solve a short arc about the planted foot. The supporting shin
        // compensates for the pelvis turning above it until toe-off.
        const first = smoothstep(phase, i, i + 1);
        const second = smoothstep(phase, i + 2, i + 3);
        const swing = first - second;
        const lift = 0.061 * Math.sin(Math.PI * swing);
        const twist = 2.78 * ((i ? 0.62 : 0.38) * swing + second) - turn;
        const { shin, foot } = legs[i];
        const leg = shin.parent!;
        const yaw = 0.11 * side;
        const x = side * (0.104 * (Math.cos(twist) - 1) + 0.058 * Math.sin(twist));
        const z = side * (0.058 * (Math.cos(twist) - 1) - 0.104 * Math.sin(twist)) + back;
        const acrossStep = x * Math.cos(yaw) - z * Math.sin(yaw);
        const stride = x * Math.sin(yaw) + z * Math.cos(yaw);
        const h = Math.sqrt(reach * reach - x * x - z * z) - lift;
        const knee = Math.acos(
          MathUtils.clamp((h * h + x * x + z * z - 0.35 ** 2 - 0.3 ** 2) / (2 * 0.35 * 0.3), -1, 1),
        );
        const bank = Math.atan2(acrossStep, h);
        const angle =
          -Math.atan2(stride, Math.hypot(acrossStep, h)) -
          Math.atan2(0.3 * Math.sin(knee), 0.35 + 0.3 * Math.cos(knee));
        leg.position.set(side * 0.104, h + 0.08 + lift, side * 0.058 - back);
        leg.rotation.set(angle, yaw, bank, 'YZX');
        shin.rotation.x = knee;
        foot.rotation.set(-angle - knee, twist, -bank, 'XZY');
        if (tunic) tunic[i] = lerp(tunic[i], 1, tuck);
      }
    },
    // The rear guard holds back the crowd while the nearer one minds the prisoner.
    escort(
      rear: boolean,
      formed: number,
      signal: number,
      free: number,
      search = 0,
      checked = -1,
      blocker?: Vector3,
    ) {
      const recoil = smoothstep(checked, 0, 0.24) - smoothstep(checked, 0.31, 0.74);
      const recover = smoothstep(checked, 0.08, 0.43) - smoothstep(checked, 0.54, 1.1);
      // Give way on the crowded shoulder even before the crossing is decided.
      let close = 0,
        lean = 0;
      if (blocker) {
        const dx = blocker.x - root.position.x,
          dz = blocker.z - root.position.z;
        close = 1 - smoothstep(Math.hypot(dx, dz), 0.67, 0.99);
        const across = dx * Math.cos(root.rotation.y) - dz * Math.sin(root.rotation.y);
        lean = close * MathUtils.clamp(across / 0.67, -1, 1);
      }
      const marching = free * smoothstep(gait, 0, 1) * (1 - signal);
      const turn = rear ? -0.32 : 0.105;
      torso.rotation.y =
        lerp(torso.rotation.y, turn, signal) - 0.53 * search + 0.22 * recover + 0.24 * lean;
      torso.rotation.z = 0.11 * lean;
      torso.position.x += 0.08 * lean;
      // Rock back from the waist, then catch balance without moving the stopped root.
      torso.rotation.x -= 0.21 * recoil;
      torso.position.y -= 0.028 * recoil;
      torso.position.z += 0.71 * 0.21 * recoil;
      for (let i = 0; i < 2; i++) {
        const arm = limbs[i],
          side = i ? 1 : -1;
        const guard = rear ? i === 0 : i === 1;
        const pitch = guard ? (rear ? 1.35 : -0.82) : rear ? -0.25 : 0.18;
        arm.rotation.x = lerp(arm.rotation.x * (1 - (guard ? 0.34 : 0.06) * formed), pitch, signal);
        arm.rotation.z = side * (0.055 * formed + (guard ? (rear ? 0.82 : 0.18) : 0.03) * signal);
        // The forearm trails the upper arm, flexing most on the forward swing.
        // Offset the shoulder so the hand still passes alongside the hip.
        if (arm.morphTargetInfluences) {
          const flex = marching * (0.55 + side * 0.39 * Math.cos(cycle * Math.PI * 2 - 0.48));
          arm.morphTargetInfluences[0] = Math.max(flex * (1 - 0.7 * close), 0.58 * recoil);
          arm.rotation.x += 0.17 * flex;
        }
        // Shorten the reaching swing before the two shoulders meet.
        arm.rotation.x = lerp(arm.rotation.x, 0.07, 0.67 * close) + (i ? 0.58 : 0.12) * recoil;
        const room = 1 - smoothstep(side * lean, 0.14, 0.82);
        arm.rotation.z += side * room * (i ? 0.29 * recoil : 0.82 * recover);
        // Keep the sleeve socket seated on the turning breastplate.
        arm.position.x =
          torso.position.x - 0.145 * lean + side * shoulderWidth * Math.cos(torso.rotation.y);
        arm.position.z =
          torso.position.z +
          1.323 * Math.sin(torso.rotation.x) -
          side * shoulderWidth * Math.sin(torso.rotation.y);
      }
    },
    // Pose resets the neck first. Limit the turn as someone passes behind
    // the shoulders so a target crossing the back never flips the head.
    watch(x: number, z: number, weight: number, pitch = 0) {
      if (!head || weight <= 0) return;
      const angle = Math.atan2(x - root.position.x, z - root.position.z) - root.rotation.y;
      const yaw = Math.atan2(Math.sin(angle), Math.max(0.8, Math.cos(angle)));
      head.rotation.y = lerp(head.rotation.y, yaw - torso.rotation.y, weight);
      head.rotation.x = lerp(head.rotation.x, pitch, weight);
    },
    pose(
      t: number,
      walking: boolean,
      left = 0,
      right = 0,
      seated = 0,
      pace = 1,
      press = 0,
      hips = 0,
      brace = 0,
      plant = false,
    ) {
      // Advance from actual displacement. Hold the pose when the scene is paused.
      const dx = root.position.x - lastX,
        dz = root.position.z - lastZ;
      lastX = root.position.x;
      lastZ = root.position.z;
      const distance = Math.hypot(dx, dz);
      if (walking && distance > 0.000001 && distance < 0.8) {
        cycle = (cycle + distance / (stride * root.scale.x)) % 1;
        const yaw = root.rotation.y;
        forward = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / distance;
        sideways = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance;
      }
      // Ease out of the idle stance and settle back without snapping the
      // airborne foot down when a convoy stops. Repeated frames do not advance.
      const dt = Number.isFinite(lastPose) ? Math.abs(t - lastPose) : 1;
      lastPose = t;
      gait = MathUtils.clamp(gait + ((walking ? 1 : -1) * dt) / 0.16, 0, 1);
      const weight = smoothstep(gait, 0, 1) * (1 - seated) * pace * (1 - brace);
      const phase = cycle * Math.PI * 2;
      const swing =
        Math.cos(phase) * (0.43 + variation * 0.085) * forward * weight +
        Math.sin(t * 2 + variation * 6) * 0.018 * (1 - weight);
      const breathPhase = t * (1.68 + 0.57 * variation) + variation * 6;
      const breath = Math.sin(breathPhase);
      if (head) {
        animateCopy?.(t);
        // Keep the gaze level over each landing. Let a glance settle before
        // moving on instead of continuously panning the head back and forth.
        const glance = smoothstep(Math.sin(breathPhase * 0.58), 0.29, 0.92);
        const dip = Math.cos(2 * phase - 0.6) * weight;
        const tilt = baker ? 0.062 : marcus ? -0.034 : 0;
        head.rotation.set(
          (baker ? 0.085 : -0.026) + 0.025 * breath - 0.018 * dip,
          (baker ? 0.1 : marcus ? -0.12 : 0) +
            (variation > 0.5 ? 0.19 : -0.19) * glance -
            0.08 * swing,
          tilt + 0.019 * Math.sin(breathPhase * 0.77) - 0.022 * Math.sin(phase) * weight,
        );
      }
      if (carrier) {
        torso.rotation.x = 0.14 * weight + 0.15 * press;
        torso.position.z = -0.71 * torso.rotation.x;
      }
      torso.position.x = -0.024 * Math.sin(phase) * weight;
      torso.position.y = -0.024 * Math.cos(phase) ** 2 * weight;
      // The brake catches under load. Bend into a split stance and keep
      // the soles level even if Veyra lets go or takes hold again.
      torso.position.y -= 0.065 * brace;
      // While the arresting escort holds a sleeve, the shoulders face
      // the prisoner but the pelvis and legs turn into the line of travel.
      const hipCos = hips ? Math.cos(hips) : 1,
        hipSin = hips ? Math.sin(hips) : 0;
      const sideStep = sideways * hipCos - forward * hipSin;
      const alongStep = forward * hipCos + sideways * hipSin;
      for (let i = 0; i < 2; i++) {
        const leg = limbs[i + 2],
          side = i ? 1 : -1;
        // Reverse the roll on a backstep. During stance the contact point
        // travels exactly opposite the root, even as the heel lifts.
        const u = (cycle + 0.5 * i) % 1;
        // Match the planted boot-to-ground velocity at both ends of recovery.
        // Starting the return with zero relative speed drags the toe forward.
        const travel = stride * (0.25 - u + smoothstep(u, 0.5, 1));
        const advance = travel * alongStep * weight + side * 0.19 * brace;
        const lift = smoothstep(u, 0.5, peak) * (1 - smoothstep(u, peak, 1));
        const load = smoothstep(u, 0, 0.09) * (1 - smoothstep(u, 0.09, 0.3));
        const bend =
          (0.1 +
            0.21 * load +
            recovery * smoothstep(u, 0.42, peak) * (1 - smoothstep(u, peak, 0.97))) *
            weight +
          0.66 * brace;
        const rollPhase = alongStep < 0 ? (1.5 - u) % 1 : u;
        const roll =
          toeOff * smoothstep(rollPhase, 0.33, 0.56) * (1 - smoothstep(rollPhase, 0.56, 0.85)) -
          0.22 * (1 - smoothstep(rollPhase, 0, 0.12) + smoothstep(rollPhase, 0.86, 1));
        const pitch = roll * weight * Math.abs(alongStep);
        const edge = pitch > 0 ? toe : heel;
        const sin = Math.sin(pitch),
          cos = Math.cos(pitch);
        const ankleY = 0.08 * cos + edge * sin + 0.067 * lift * weight;
        // Let the hip follow the stride a little under the tunic. Solve the
        // two links to reach the ankle without stretching the calf.
        const hip = 0.16 * advance;
        const ankleZ = advance - hip + 0.08 * sin + edge * (1 - cos);
        const along = 0.35 + 0.3 * Math.cos(bend);
        const across = 0.3 * Math.sin(bend);
        const thigh = -Math.asin(ankleZ / Math.hypot(along, across)) - Math.atan2(across, along);
        const { shin, foot } = legs[i];
        shin.rotation.x = bend + 1.61 * seated;
        foot.rotation.x = pitch - thigh - bend;
        leg.rotation.set(thigh - 1.52 * seated, side * lerp(0.11, 0.025, weight), 0, 'YXZ');
        leg.position.x = side * 0.104 + MathUtils.clamp(travel * sideStep, -0.078, 0.078) * weight;
        leg.position.z = hip + (1 - weight - seated) * side * (baker ? 0.041 : 0.058);
        leg.position.y = lerp(
          0.35 * Math.cos(thigh) + 0.3 * Math.cos(thigh + bend) + ankleY,
          0.73,
          seated,
        );
        if (tunic) {
          // The right boot rests ahead of the left when he comes to a stop.
          const rise = smoothstep(-leg.rotation.x + hip * 2.6, 0.07, 0.78);
          tunic[i] = (1 - seated) * rise + (1 - weight - seated) * 0.4 * i;
          // Bank the thigh from the moving pelvis. Counter-rotate at the
          // ankle to retain the previous sole pitch and ground contact.
          const height = leg.position.y - ankleY;
          const hipX = side * 0.104 + torso.position.x;
          const bank = Math.asin((leg.position.x - hipX) / height);
          leg.position.x = hipX;
          leg.position.y -= height * (1 - Math.cos(bank));
          leg.rotation.set(leg.rotation.x, leg.rotation.y, bank, 'YZX');
          foot.rotation.set(-thigh - bend, 0, -bank, 'XZY');
          foot.rotateX(pitch);
        }
        if (hips) {
          leg.rotation.y += hips;
          const { x, z } = leg.position;
          leg.position.x = x * hipCos + z * hipSin;
          leg.position.z = z * hipCos - x * hipSin;
        }
        // Hold the flat sole through changes of direction as the guards part.
        // Ease the hip back into stride once the heel rolls off the ground.
        const step = legs[i];
        const loaded = weight > 0.95 || (plant && step.planted && !walking);
        if ((hips || plant) && dt < 0.1 && loaded && distance < 0.16) {
          const flat = Math.abs(pitch) < 1e-5 && lift < 1e-5;
          if (flat) {
            contact
              .copy(foot.position)
              .applyQuaternion(shin.quaternion)
              .add(shin.position)
              .applyQuaternion(leg.quaternion)
              .add(leg.position)
              .multiply(root.scale)
              .applyQuaternion(root.quaternion)
              .add(root.position);
            if (step.planted) {
              step.offset
                .subVectors(step.anchor, contact)
                .applyQuaternion(inverse.copy(root.quaternion).invert())
                .divide(root.scale)
                .setY(0)
                .clampLength(0, plant ? 0.125 : 0.075);
              if (plant) {
                const turn = step.heading - root.rotation.y - leg.rotation.y;
                step.twist = Math.atan2(Math.sin(turn), Math.cos(turn));
              }
            } else {
              step.anchor.copy(contact);
              step.heading = root.rotation.y + leg.rotation.y;
              step.twist = 0;
              step.offset.set(0, 0, 0);
            }
          } else {
            const ease = Math.max(0, 1 - dt * (plant ? 12 : 18));
            step.offset.multiplyScalar(ease);
            step.twist *= ease;
          }
          if (plant && (step.twist || step.offset.lengthSq())) {
            // Keep the thigh under the tunic as Marcus turns over a planted
            // foot. Resolve the fixed-length links, then unturn the sole.
            const yaw = leg.rotation.y;
            const c = Math.cos(yaw),
              s = Math.sin(yaw);
            const x =
              (leg.position.y - ankleY) * Math.tan(leg.rotation.z) +
              step.offset.x * c -
              step.offset.z * s;
            const z = ankleZ + step.offset.x * s + step.offset.z * c;
            const height = Math.sqrt(Math.max(0, along * along + across * across - x * x - z * z));
            const bank = Math.atan2(x, height);
            const angle = -Math.atan2(z, Math.hypot(x, height)) - Math.atan2(across, along);
            leg.position.y = height + ankleY;
            leg.rotation.set(angle, yaw, bank, 'YZX');
            foot.rotation.set(-angle - bend, step.twist, -bank, 'XZY');
            foot.rotateX(pitch);
          } else leg.position.add(step.offset);
          step.planted = flat;
        } else {
          step.planted = false;
          step.twist = 0;
          step.offset.set(0, 0, 0);
        }
      }
      if (tunic) {
        tunic[2] = seated;
        tunic[3] = weight;
      }
      if (elbows) {
        const reach = Math.min(1, Math.max(left, right));
        // Arms counterbalance the stance leg. Fade the roll when either
        // hand carries something and leave the contact pose intact.
        const free = (1 - reach) * (1 - seated);
        if (baker) {
          // Plant both feet before the loaf meets the counter, regardless of stride phase.
          const sway = 1 - smoothstep(t, 8.67, 9.02) + smoothstep(t, 9.28, 9.68);
          torso.position.x *= sway;
          torso.position.y = lerp(-0.01, torso.position.y, sway);
        }
        const roll = free * (0.027 * Math.sin(phase - 0.23) * weight + 0.009 * breath);
        torso.rotation.z = roll;
        torso.position.x += 0.8 * roll;
        // Tilt from the waist. Keep the lower hem nearly stationary.
        torso.rotation.x =
          0.009 * breath +
          (marcus ? 0.098 * weight * free : 0) +
          (baker ? 0.035 : 0.063) * reach +
          (baker ? 0.24 * (smoothstep(t, 8.2, 9.12) - smoothstep(t, 9.17, 9.86)) : 0) +
          0.11 * seated;
        torso.position.z = -0.71 * torso.rotation.x;
        torso.rotation.y = -swing * 0.24 + (1 - weight) * 0.022 * Math.sin(t * 1.42);
        // Keep both palms square to the loaf until the counter takes its weight.
        if (baker) torso.rotation.y *= smoothstep(t, 9.14, 9.5);
        for (let i = 0; i < 2; i++) {
          const side = i ? 1 : -1;
          elbows[i].morphTargetInfluences?.fill(0);
          // Rest his forearms above his thighs once on the wagon.
          const lift = (i ? right : left) + seated * (i ? 0.65 : 0.59);
          const raised = Math.min(1, lift);
          const bend =
            0.24 +
            (baker ? 0.69 : 0.34) * raised +
            0.045 * breath +
            0.49 * seated +
            free * weight * (0.11 + 0.095 * side * Math.cos(phase - 0.53));
          const pitch = lift ? -lift : -side * swing * 0.73;
          limbs[i].rotation.set(pitch + bend * 0.5, 0, side * (0.085 - raised * 0.057));
          elbows[i].rotation.set(-bend, 0, -side * (0.032 + 0.07 * raised + 0.29 * seated), 'XYZ');
        }
        return;
      }
      // The shoulder over a leading foot trails the hip. Keep both arm
      // sockets on the cuirass, including while the other hand signals.
      const free = 1 - Math.min(1, Math.max(left, right));
      torso.rotation.y = -0.26 * swing * (0.35 + 0.65 * free);
      if (!carrier) {
        torso.rotation.x =
          0.009 * breath + (0.046 + 0.015 * Math.sin(phase * 2)) * weight + 0.15 * press;
        torso.position.z = -0.71 * torso.rotation.x;
      }
      for (let i = 0; i < 2; i++) {
        const arm = limbs[i],
          side = i ? 1 : -1;
        arm.position.x = torso.position.x + side * shoulderWidth * Math.cos(torso.rotation.y);
        arm.position.y = 1.323 + torso.position.y - side * 0.014 * Math.sin(phase) * weight;
        arm.position.z =
          torso.position.z +
          1.323 * Math.sin(torso.rotation.x) -
          side * shoulderWidth * Math.sin(torso.rotation.y);
      }
      limbs[0].rotation.x = left ? -left : swing;
      limbs[1].rotation.x = right ? -right : -swing;
      if (patrol) {
        // The sleeve trails the shoulder on the upswing. Keep the working
        // hand rigid while the other arm passes the hip on its own rhythm.
        for (let i = 0; i < 2; i++) {
          const arm = limbs[i];
          const side = i ? 1 : -1;
          const held = i ? right : left;
          const trail = Math.cos(phase - 0.32 - 0.38 * variation);
          const flex = held ? 0 : 0.26 + weight * (0.29 + side * 0.39 * trail * forward);
          arm.morphTargetInfluences![0] = flex;
          arm.rotation.x += flex * 0.17;
          arm.rotation.z = held ? 0 : side * (0.063 + 0.034 * flex);
        }
      }
    },
  };
}

export function wagonGrip() {
  const gripAim = new Vector3();
  const gripAxis = new Vector3(0, -0.625, 0.084);
  const armLength = gripAxis.length();
  gripAxis.normalize();
  return function holdWagon(
    person: ReturnType<typeof actor>,
    w: ReturnType<typeof wagon>['body'],
    grip: typeof shaftGrip,
  ) {
    const { position, rotation } = person.root;
    const axle =
      (w.position.x - position.x) * Math.sin(rotation.y) +
      (w.position.z - position.z) * Math.cos(rotation.y);
    for (let i = 0; i < 2; i++) {
      const hand = i ? person.hand : person.otherHand;
      gripAim
        .set((i ? 1 : -1) * grip.x, w.position.y - person.root.position.y + grip.y, axle + grip.z)
        .sub(hand.position);
      hand.scale.setScalar(MathUtils.clamp(gripAim.length() / armLength, 0.92, 1.08));
      hand.quaternion.setFromUnitVectors(gripAxis, gripAim.normalize());
    }
  };
}

// The guard walks down the lane, then squares up between the shafts. Only the
// final step follows the board, so a distant turn cannot drag him in an arc.
export function contestWagon(guard: ReturnType<typeof actor>) {
  const root = guard.root;
  const arms = [guard.otherHand, guard.hand];
  const aim = new Vector3();
  const tips = new Vector3(0, -0.708, 0.096);
  const length = tips.length();
  tips.normalize();
  const turn = new Quaternion();
  let stance = 0, lastPress = 0;
  return (
    body: ReturnType<typeof wagon>['body'],
    gap: number,
    elapsed: number,
    floor: (x: number, z: number) => number,
    released = 0,
    braced = false,
  ) => {
    const press = (1 - smoothstep(gap, 1.18, 1.82)) * (1 - smoothstep(released, 0, 0.23));
    const distance = 1.54 + 0.62 * Math.max(0, gap - 1.18);
    const yaw = (body.rotation.y - Math.PI / 2) * (1.54 / distance) ** 2;
    // Let go, back clear of the shafts, then cross ahead of the column.
    // Use distance along each leg so a slanted stop cannot speed up his feet.
    const frontX = body.position.x + distance * Math.cos(yaw);
    const frontZ = body.position.z - distance * Math.sin(yaw);
    const heel = 0.64 + Math.max(0, -256.86 - frontX) / 1.32;
    const curb = heel + (frontZ + 6.05) / 1.72;
    const x = lerp(frontX, -256.86, pace(released, 0.18, heel, 0.17));
    const z = lerp(frontZ, -6.05, pace(released, heel - 0.13, curb));
    const pivot = smoothstep(released, heel - 0.46, heel + 0.29);
    const walking = Math.hypot(x - root.position.x, z - root.position.z) > 0.0001;
    root.position.set(x, floor(x, z), z);
    const cross = lerp(yaw - Math.PI / 2, -Math.PI, pivot);
    root.rotation.y = lerp(cross, -Math.PI * 1.84, smoothstep(released, curb - 0.22, curb + 0.59));
    for (const arm of arms) {
      arm.scale.setScalar(1);
      arm.rotation.set(0, 0, 0);
    }
    // A planted axle takes his full weight. Split his stance and bend
    // at the knees without changing either shaft or the wheel contact.
    const dt = elapsed >= lastPress ? elapsed - lastPress : 1;
    stance = MathUtils.damp(stance, braced ? press : 0, 12, dt);
    lastPress = elapsed;
    guard.pose(elapsed, walking, 0, 0, 0, 1, press + 0.36 * stance, 0, stance);
    if (!press) return;
    for (const arm of arms) {
      const side = arm === guard.hand ? 1 : -1;
      aim.set(side * pushBar.x, body.position.y - root.position.y + pushBar.y, distance - 0.723);
      aim.sub(arm.position);
      arm.scale.setScalar(lerp(1, MathUtils.clamp(aim.length() / length, 0.92, 1.08), press));
      arm.quaternion.slerp(turn.setFromUnitVectors(tips, aim.normalize()), press);
    }
  };
}

// The payroll operation uses the same person, even if it was preloaded
// before the arrest or the household stage was restored from a save.
export const streetHelena = new WeakMap<FrontierContext, ReturnType<typeof actor>>();

// A trade changes who animates custody, not where the escort is standing.
// Keep live transforms so saves made before intake still follow the wagon.
export const streetCustody = new WeakMap<
  FrontierContext,
  { captive: Object3D; guard: Object3D; cart: Object3D }
>();

// The remand range has a locked rear door. Workers enter the grated
// vestibule in front of it from the register lane, never through that door.
const searchSeconds = bookingTicks / 4 / 60;
function holdingLine(ctx: FrontierContext) {
  const grid = ctx.terrain.solids;
  const x = districtX - 212.48, z = districtZ - 15.58;
  const floor = ctx.terrain.heightAt;
  const pen = new Carving(), grille = new Carving();
  const iron = 0x343337, wood = 0x664130;
  function bars(c: Carving, a: number, b: number, side = false) {
    const n = Math.ceil((b - a) / 0.16);
    for (let i = 0; i <= n; i++) {
      const at = lerp(a, b, i / n);
      const size = i && i < n ? 0.039 : 0.073;
      c.block(iron, side ? -3.68 : at, 1.31, side ? at : 0, size, 2.52, size);
    }
    for (const y of [0.14, 1.02, 2.35])
      c.block(y === 1.02 ? wood : iron, side ? -3.68 : (a + b) / 2, y,
        side ? (a + b) / 2 : 0, side ? 0.09 : b - a, 0.093, side ? b - a : 0.09);
  }
  bars(pen, -3.68, -0.62);
  bars(pen, -1.35, 0, true);
  bars(grille, -0.54, 0.54);
  for (const side of [-1, 1]) {
    pen.block(wood, side * 0.62, 1.45, 0, 0.13, 2.9, 0.15);
    pen.block(iron, side * 0.62, 0.97, 0, 0.16, 0.18, 0.18);
  }
  pen.block(wood, -1.5, 2.62, 0, 4.4, 0.17, 0.21);
  grille.block(iron, 0.39, 1.08, 0.06, 0.28, 0.22, 0.055);
  grille.block(0xb3864d, 0.39, 1.08, 0.1, 0.09, 0.095, 0.052);
  const rail = pen.mesh(), door = grille.mesh();
  rail.name = 'RemandHolding';
  door.name = 'RemandGrille';
  rail.position.set(x, floor(x, z), z);
  rail.castShadow = rail.receiveShadow = door.castShadow = door.receiveShadow = true;
  rail.add(door);
  ctx.scene.add(rail);
  grid?.add('stone', x - 3.68, z - 1.35, 0.05, 2.6, x - 3.68, z);
  // The guarded transfer threshold never admits the player.
  grid?.add('stone', x - 3.68, z, 0.05, 2.6, x + 0.69, z);
  const heads = portraitCopies(ctx.scene);
  const queue = [0x8c6336, 0x58605c, 0x723f36].map((coat, i) => {
    const worker = actor(coat, [0x985335, 0xb97a49, 0x875338][i], false, false, 'parent',
      heads(i === 0 ? 'parent' : i === 1 ? 'grainDriver' : 'baker'));
    worker.root.name = 'IntakeWorker' + i;
    worker.root.visible = false;
    ctx.scene.add(worker.root);
    return worker;
  });
  return (now: number, seconds: number | undefined, transfer: number) => {
    let opening = smoothstep(transfer, 5, 5.68) - smoothstep(transfer, 6.94, 7.8);
    for (const [i, worker] of queue.entries()) {
      worker.root.visible = seconds !== undefined;
      if (seconds === undefined) continue;
      const age = seconds - i * searchSeconds;
      let waiting = i;
      // Each search moves the rest of the line up by one pair of steps.
      for (let j = 0; j < i; j++)
        waiting -= pace(seconds - j * searchSeconds, 20.83, 22.14);
      const walk = pace(age, 20, 22.56);
      const settle = pace(age, 22.54, 24.98);
      const across = (3 - i) * 0.985;
      const nextX = x - across * settle;
      const nextZ = z + 2.58 + waiting * 1.02 - 3.27 * walk;
      const yaw = Math.PI - 1.39 * (smoothstep(age, 0, 1.1) - smoothstep(age, 18.7, 20.1)) +
        Math.PI / 2 * (smoothstep(age, 22.19, 22.75) + smoothstep(age, 24.53, 25.12));
      const active = age > 20 && age < 25 || waiting % 1 > 0;
      worker.root.position.set(nextX, floor(nextX, nextZ), nextZ);
      worker.root.rotation.y = yaw;
      worker.pose(now + i * 0.69, active);
      worker.detain(1);
      worker.watch(x + 1.36, z + 2.47, 0.76 * (1 - walk), 0.13);
      grid?.civilians.push(worker.root.position);
      opening += smoothstep(age, 20.42, 21.2) - smoothstep(age, 22.52, 23.48);
    }
    // Slide along the fixed bars, leaving the stone gallery above untouched.
    door.position.set(-1.18 * opening, 0, 0.135);
  };
}

function intakeHouse(ctx: FrontierContext) {
  const grid = ctx.terrain.solids;
  // The register faces across the remand court. The building, ledger and
  // gate duty remain when the travelling street cast retires.
  riversidePrison(ctx);
  const intake = new Group();
  intake.name = 'PrisonIntake';
  const front = districtX - 211.15, middle = districtZ - 12.5;
  intake.position.set(front, ctx.terrain.heightAt(front, middle), middle);
  intake.rotation.y = -Math.PI / 2;
  ctx.scene.add(intake);
  const house = new Carving();
  const oak = 0x513526, iron = 0x29292e, stone = 0x928577;
  const slate = [0x415268, 0x49596c, 0x526377, 0x42556c];
  house.block(stone, 0, 0.03, -1.5, 3.18, 1.72, 3.18);
  house.block(0x655547, 0, 0.89, -1.5, 3.24, 0.12, 3.24);
  house.block(0xbca78a, 0, 1.87, -3, 3, 1.96, 0.16);
  for (const side of [-1, 1]) {
    house.block(0xbca78a, side * 1.5, 1.87, -1.5, 0.16, 1.96, 3);
    house.block(oak, side * 1.5, 2.76, -1.5, 0.24, 0.21, 3.6);
    for (const z of [0, -1.5, -3])
      house.block(oak, side * 1.5, 1.5, z, 0.23, 3.08, 0.22);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4; i++) {
        const offset = (i - 1.5) * 0.78;
        const shade = [0x877b70, 0xaa9886, 0x9e8d7d][(i + row) % 3];
        house.block(shade, side * 1.59, row * 0.29 + 0.13, offset - 1.5, 0.07, 0.275, 0.76);
        house.block(shade, offset, row * 0.29 + 0.13, side * 1.59 - 1.5, 0.76, 0.275, 0.07);
      }
    }
    // A continuous roof under the overlapping courses keeps the rake closed.
    house.beam(oak, [0, 4.18, -1.5], [1.84 * side, 2.71, -1.5], 0.16, 3.8);
    for (let row = 0; row < 8; row++) {
      const x = row * 0.23;
      for (let tile = 0; tile < 10; tile++) {
        const z = 0.21 - tile * 0.38;
        house.beam(slate[(row + tile * 3) % 4],
          [side * x, 4.28 - x * 0.8, z],
          [side * (x + 0.245), 4.12 - x * 0.8, z], 0.07, 0.377);
      }
    }
  }
  house.block(oak, 0, 4.29, -1.5, 0.18, 0.18, 3.94);
  for (const z of [0, -3]) {
    house.face(0xcbb292, [-1.6, 2.78, z], [1.6, 2.78, z], [0, 4.13, z]);
    house.block(oak, 0, 2.76, z, 3.26, 0.2, 0.24);
    house.block(oak, 0, 3.44, z, 0.16, 1.33, 0.18);
    for (const side of [-1, 1])
      house.beam(oak, [0, 2.77, z], [side * 0.87, 3.43, z], 0.1, 0.16);
  }
  // Barred rear light and a locked, iron-strapped door beside the serving hatch.
  house.block(iron, 0, 1.79, -3.1, 1.22, 1.01, 0.08);
  house.block(0xb67e46, 0, 1.79, -3.15, 1.02, 0.81, 0.03);
  for (let i = -2; i <= 2; i++) house.block(iron, i * 0.2, 1.79, -3.2, 0.05, 0.9, 0.05);
  house.block(oak, 0, 1.28, -3.15, 1.4, 0.11, 0.23);
  house.block(oak, 0.16, 1.36, 0, 0.17, 2.76, 0.24);
  house.block(oak, 0, 2.43, 0, 3, 0.54, 0.2);
  for (let i = 0; i < 7; i++)
    house.block(i % 2 ? 0x68432c : 0x795236, 0.32 + i * 0.165, 1.09, 0.12, 0.16, 2.18, 0.12);
  for (const y of [0.29, 1, 1.99]) house.block(iron, 0.82, y, 0.2, 1.18, 0.11, 0.07);
  house.block(iron, 0.84, 1.61, 0.2, 0.77, 0.52, 0.06);
  for (let i = -2; i <= 2; i++) house.block(0x897761, 0.84 + i * 0.14, 1.61, 0.25, 0.04, 0.52, 0.04);
  house.block(0xc39952, 0.34, 0.94, 0.26, 0.16, 0.22, 0.09);
  house.block(iron, 0.34, 0.95, 0.31, 0.04, 0.09, 0.02);
  for (let i = -3; i <= 3; i++) house.block(iron, -0.62 + i * 0.2, 1.75, 0, 0.047, 0.88, 0.05);
  house.block(iron, -0.62, 1.33, 0, 1.52, 0.062, 0.08);
  house.block(0x815639, -0.64, 0.99, -0.08, 1.69, 0.12, 0.91);
  house.block(0x6d2c22, -0.61, 1.07, -0.13, 0.69, 0.05, 0.41);
  for (const x of [-0.77, -0.45]) house.block(0xffe6ab, x, 1.11, -0.13, 0.3, 0.04, 0.38);
  house.block(0xf5b559, -1.47, 1.92, 0.21, 0.18, 0.3, 0.18);
  for (const y of [1.75, 2.09]) house.block(iron, -1.47, y, 0.21, 0.25, 0.065, 0.27);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j <= (i ? 4 : 2); j++)
      house.block(j % 2 ? stone : 0xa79885, 0.36 + 0.48 * j, 0.015, 0.48 + i * 0.52, 0.465, 0.075, 0.5);
  }
  const building = house.mesh();
  building.material.side = DoubleSide;
  building.castShadow = building.receiveShadow = true;
  intake.add(building);
  const warder = actor(0x324a6d, 0xab714c, true, false, '', streetFaces(ctx.scene)?.guard?.clone());
  warder.root.name = 'IntakeWarder';
  warder.root.position.set(-0.61, 0, -0.82);
  intake.add(warder.root);
  // Keep the eaves, solid walls and crew independent of the rotating street cast.
  for (const side of [-1, 1]) {
    const x = front + 1.5 + side * 1.5, z = middle + side * 1.5;
    grid?.add('stone', x, middle - 1.5, 0.19, 3, x, middle + 1.5);
    grid?.add('stone', front, z, 0.15, 3, front + 3, z);
  }
  grid?.cover(front + 1.5, middle, 1.94, 1.84, intake.position.y + 4.38);
  const face = portraitCopies(ctx.scene);
  const watch = receivingPosts.map(([x, z, yaw], i) => {
    const guard = actor(0x324a6d, i ? 0x905436 : 0xaf754c, true, false, '', face(i ? 'escort' : 'guard'));
    guard.root.name = i ? 'ReceivingSentry' : 'RemandSentry';
    guard.root.position.set(x, ctx.terrain.heightAt(x, z), z);
    guard.root.rotation.y = yaw;
    guard.patrol();
    ctx.scene.add(guard.root);
    grid?.add('person', x, z, 0.29, 1.83);
    return guard;
  });
  const loads = ['PrisonCart', 'ServicePrisonWagon'].map(name => ctx.scene.getObjectByName(name));
  return {
    register: intake,
    watch: warder.watch,
    pose(t: number, moving: boolean, left: number, right: number) {
      warder.pose(t, moving, left, right);
      for (const [i, sentry] of watch.entries()) {
        const pos = sentry.root.position;
        const distance = ctx.camera.position.distanceToSquared(pos);
        sentry.root.visible = distance < 95 ** 2;
        if (!sentry.root.visible) continue;
        const rider = ctx.commander.position;
        const load = loads[i];
        const near = pos.distanceToSquared(rider) < 3.7 ** 2;
        const target = near ? rider : load?.visible && pos.distanceToSquared(load.position) < 12 ** 2
          ? load.position : undefined;
        sentry.pose(t + i * 0.71, false);
        if (target) sentry.watch(target.x, target.z, 0.86, near ? 0 : 0.16);
      }
    },
  };
}

export function seizure(ctx: FrontierContext) {
  const group = new Group();
  const fleet = [vessel(5.6, red), vessel(4.4, red)];
  group.add(...fleet.map((v) => v.boat));
  // lastDay.prepare draws both ships with the cast on the covered third frame.
  const brushRest = new Vector3(0, -0.913, 0.083);
  const brushStart = new Vector3();
  const brushAxis = new Vector3(0, -0.913 - elbowY, 0.083);
  const brushLength = brushAxis.length();
  brushAxis.normalize();
  const brushRotation = new Quaternion();
  const leftPalm = new Vector3();
  const clasp = new Vector3();
  const palmAxis = new Vector3(0, -0.32, 0.084).normalize();
  const claspRotation = new Quaternion();
  const upperAxis = new Vector3(0, -1, 0);
  const elbowTarget = new Vector3();
  const down = new Vector3(0, -1, 0);
  function findHand() {
    if (veyraHand) return;
    const rider = ctx.scene.getObjectByName('char1') as SkinnedMesh | undefined;
    veyraHand = rider?.skeleton?.getBoneByName('RightHand');
  }
  let veyraHand: ReturnType<typeof ctx.scene.getObjectByName>;
  const stroke = new Vector3();
  const faces = streetFaces(ctx.scene);
  const puller = actor(0x78402e, 0xae6c4a, true, false, 'escort', faces?.puller);
  const grainDriver = actor(0x607043, 0xb47451, false, false, 'grain', faces?.grainDriver);
  const witness = actor(0x257862, 0xaa6945, false, false, 'parent', faces?.baker?.clone());
  witness.root.name = 'YardWitness';
  witness.root.visible = false;
  const receivers = {
    watch: actor(0x234985, 0x965332, true, false, '', faces?.guard?.clone()),
    mill: actor(0xb67736, 0xd79658, false, false, 'grain', faces?.baker?.clone()),
  };
  receivers.watch.root.name = 'WatchQuartermaster';
  receivers.mill.root.name = 'MillPorter';
  // The quartermaster slings the Watch shield to free both hands.
  part(
    receivers.watch.root,
    (b) => {
      b.rod(brass, [0, 0, 0], [0, 0, -0.09], 0.36, 0.36, 28);
      b.rod(0x234985, [0, 0, -0.09], [0, 0, -0.12], 0.33, 0.33, 28);
      for (let i = 0; i < 8; i++) {
        const yaw = (i * Math.PI) / 4;
        b.rod(
          brass,
          [0, 0, -0.12],
          [0.26 * Math.sin(yaw), 0.26 * Math.cos(yaw), -0.12],
          0.064,
          0.01,
          7,
        );
      }
    },
    0,
    1.11,
    -0.21,
  );
  const sackPalm = new Vector3(),
    otherPalm = new Vector3();
  const driver = actor(0x815037, 0xab6243, true, false, '', faces?.driver);
  const helena = actor(0x953a29, 0xc08259, false, false, 'helena', faces?.helena),
    marcus = actor(0x293d5a, 0xb97448, true, false, 'marcus', faces?.marcus),
    captain = actor(red, 0xaa6945, true, false, 'officer', faces?.captain),
    guards = [
      actor(0x653447, 0x97512d, true, false, 'key-escort', faces?.escort),
      actor(0x653447, 0xd9a475, true, false, '', faces?.guard),
    ],
    jailer = actor(0xe6a533, 0x9d6042, true, true, '', faces?.jailer),
    parent = actor(0x687c46, 0xa06740, false, false, 'parent', faces?.parent),
    child = actor(0xc78c37, 0xbf8457, false, false, 'child', faces?.child);
  child.root.scale.setScalar(0.63);
  // The cuffs are already part of the forearms. Join them in chest space once
  // the wrists meet, so the restraint follows every turn and the climb aboard.
  const upperArm = marcus.hand.parent!;
  // The pay chest has a square iron key. The escort keeps the brass shackle key.
  const payKey = part(marcus.otherHand, (b) => {
    b.rod(iron, [0, 0, 0], [0, -0.18, 0], 0.014);
    for (const y of [-0.14, -0.17]) b.rod(brass, [0, y, 0], [0.057, y, 0], 0.012);
    for (const sign of [-1, 1]) {
      b.rod(brass, [sign * 0.04, -0.04, 0], [sign * 0.04, 0.04, 0], 0.011);
      b.rod(brass, [-0.04, sign * 0.04, 0], [0.04, sign * 0.04, 0], 0.011);
    }
  });
  payKey.name = 'MarcusPayKey';
  payKey.position.set(0, -0.625 - elbowY, 0.084);
  payKey.visible = false;
  const introduction = { loaf: 0, passedHand: false };
  const shoulder = new Vector3();
  const shoulderRotation = new Quaternion();
  const restraint = part(upperArm.parent!, (b) => {
    b.rod(iron, [-1, 0, 0], [1, 0, 0], 0.023);
    for (const x of [-0.76, 0.76]) b.rod(brass, [x - 0.17, 0, 0], [x + 0.17, 0, 0], 0.046);
  });
  restraint.visible = false;
  const { body: cart, roll: rollCart } = wagon(true),
    { body: supply, roll: rollSupply } = wagon();
  const bars = new Group();
  cart.add(bars);
  // Bolted to the cage, clear of the rotating wheel. The palm uses the same seat.
  const sideRails = part(bars, (b) => {
    const { offset, height } = prisonRail;
    const y = height - 0.5;
    for (const sign of [-1, 1]) {
      const x = sign * offset;
      for (const z of [-0.42, 0.42]) {
        b.rod(0x453933, [sign * 0.48, 0.792, z], [x, y, z], 0.033);
        b.rod(0xb98950, [x, y, z - 0.045], [x, y, z + 0.045], 0.058);
      }
      b.rod(0x966338, [x, y, -0.46], [x, y, 0.46], 0.044);
    }
  });
  const cage = prisonCage(bars);
  const wristLink = prisonerChain(group);
  // One brass key changes sockets. The guard keeps it when Veyra breaks off a reach.
  part(guards[0].root, (b) => {
    b.rod(0x4d2b1c, [-0.103, 1.023, -0.09], [-0.201, 1.055, -0.154], 0.032, 0.023, 8);
    b.rod(brass, [-0.201, 1.055, -0.154], [-0.205, 1.055, -0.205], 0.014, 0.014, 8);
  });
  const roadKey = part(guards[0].root, (b) => {
    const rim = (i: number): [number, number, number] => [
      0.054 * Math.cos((i * Math.PI) / 8),
      0.054 * Math.sin((i * Math.PI) / 8),
      0,
    ];
    for (let i = 0; i < 16; i++) b.rod(gold, rim(i), rim(i + 1), 0.012, 0.012, 7);
    b.rod(gold, [0, -0.05, 0], [0, -0.225, 0], 0.016, 0.013, 9);
    b.rod(brass, [0, -0.076, 0], [0, -0.098, 0], 0.023, 0.023, 10);
    for (const y of [-0.17, -0.21]) b.rod(gold, [0, y, 0], [0.054, y, 0], 0.014, 0.014, 7);
  });
  roadKey.name = 'GrainRoadKey';
  roadKey.position.copy(keyHook);
  const keySource = new Quaternion();
  const inverseHand = new Quaternion();
  const beltTurn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -0.5);
  let carrier: SkinnedMesh | undefined;
  function carryKey(taken: boolean, spent: boolean) {
    roadKey.visible = !spent;
    if (spent) return;
    if (!taken) {
      if (roadKey.parent !== guards[0].root) {
        guards[0].root.add(roadKey);
        roadKey.position.copy(keyHook);
        roadKey.rotation.set(0, 0, 0);
        roadKey.scale.setScalar(1);
      }
      return;
    }
    carrier ??= ctx.scene.getObjectByName('char1') as SkinnedMesh | undefined;
    const lift = ctx.handling?.action === 'snatch-key' ? ctx.time - ctx.handling.start : Infinity;
    const hand = carrier?.skeleton?.getBoneByName('RightHand');
    const pitch = hand?.userData.keyPitch;
    const held = lift < 0.82 || pitch !== undefined;
    const hips = carrier?.skeleton?.getBoneByName('Hips');
    const socket = held ? hand : hips;
    roadKey.visible = !!socket;
    if (held && hand) {
      // Keep the teeth aligned with the hook at contact, and with the belt
      // during stow and draw. Rewinding the wrist reverses the same arc.
      roadKey.rotation.set(pitch ?? -Math.PI / 2, 0, 0);
      const hook = lift < 0.58;
      const anchor = hook ? guards[0].root : hips;
      const contact = hook
        ? 1 - smoothstep(lift, 0.36, 0.58)
        : pitch === undefined
          ? smoothstep(lift, 0.6, 0.81)
          : 1 - smoothstep(-pitch, Math.PI / 2, Math.PI * 0.68);
      if (anchor && contact > 0) {
        anchor.getWorldQuaternion(keySource);
        if (!hook) keySource.multiply(beltTurn);
        keySource.premultiply(hand.getWorldQuaternion(inverseHand).invert());
        roadKey.quaternion.slerp(keySource, contact);
      }
    }
    if (!socket || roadKey.parent === socket) return;
    socket.add(roadKey);
    roadKey.scale.setScalar(100);
    if (held) {
      roadKey.position.set(0, 8, 0);
    } else {
      roadKey.position.copy(roadKeyBelt);
      roadKey.quaternion.copy(beltTurn);
    }
  }
  const linkEnd = new Vector3(),
    linkForward = new Vector3(0, 0, 1);
  // Brass collars and short grips line up with the palms on the rear board.
  const tackle = new Carving();
  for (const side of [-1, 1]) {
    const x = side * pushBar.x;
    tackle.block(iron, x, pushBar.y, pushBar.z, 0.24, 0.07, 0.065);
    for (const end of [-1, 1])
      tackle.block(gold, x + end * 0.105, 0.68, -0.744, 0.038, 0.082, 0.123);
  }
  // A folded army blanket cinched to the crate.
  tackle.block(0x842922, 0, 0.948, 0, 0.556, 0.11, 0.65);
  tackle.block(red, 0, 1.03, 0, 0.526, 0.065, 0.63);
  for (const z of [-0.215, 0.215]) {
    tackle.block(0x4d301c, 0, 0.967, z, 0.58, 0.203, 0.052);
    tackle.block(gold, 0.116, 1.072, z, 0.072, 0.018, 0.065);
  }
  supply.add(tackle.mesh());
  // Rear brake shoes share a shaft. Their front faces touch the 0.5 m rims
  // when vertical. Raising the striped levers swings both shoes clear.
  const brake = part(
    supply,
    (b) => {
      b.rod(iron, [-0.7, 0, 0], [0.7, 0, 0], 0.035);
      // When the axle catches, the linked thumb catches rise to both handgrips.
      for (const x of [-pushBar.x, pushBar.x]) {
        b.rod(iron, [x, 0, 0], [x, 0.09, -0.19], 0.029);
        b.rod(red, [x - 0.078, 0.09, -0.19], [x + 0.078, 0.09, -0.19], 0.027);
      }
      for (const x of [-0.65, 0.65]) {
        b.rod(iron, [x, -0.54, 0.03], [x, 0.24, 0], 0.034);
        // The flat wear face sits 80 mm ahead of the shaft at tyre height.
        // The iron heel and painted bevel swing back together on release.
        const shoe = x + Math.sign(x) * 0.02;
        const lip = (
          back: number,
          toe: number,
          heel: number,
          front: number,
          width: number,
          tint: number,
        ) => {
          const face = b.point([shoe - width, heel, back], tint);
          b.point([shoe - width, front, toe], tint);
          b.point([shoe + width, front, toe], tint);
          b.point([shoe + width, heel, back], tint);
          return face;
        };
        const sole = lip(-0.048, 0.055, -0.738, -0.738, 0.068, iron);
        lip(-0.13, 0.08, -0.54, -0.54, 0.09, 0x693820);
        lip(-0.16, 0.074, -0.46, -0.46, 0.092, iron);
        const brow = lip(-0.25, 0.045, -0.405, -0.35, 0.096, iron);
        for (let row = sole; row < brow; row += 4) {
          for (let i = 0; i < 4; i++) {
            const a = row + i;
            const n = row + ((i + 1) % 4);
            b.quad(a, n, n + 4, a + 4);
          }
        }
        b.quad(sole + 3, sole + 2, sole + 1, sole);
        const top = lip(-0.25, 0.045, -0.405, -0.35, 0.096, 0xf0aa30);
        b.quad(top, top + 1, top + 2, top + 3);
        b.rod(red, [x, 0.14, 0], [x, 0.35, 0], 0.054);
        b.rod(gold, [x, 0.2, 0], [x, 0.286, 0], 0.059);
      }
    },
    0,
    0.54,
    -0.58,
  );
  brake.name = 'SupplyBrake';
  // The linked sliding sleeves bottom against the lower stops on a jam.
  // The driver's palm follows the same collar as it springs back up.
  const collars = part(
    brake,
    (b) => {
      for (const x of [-0.65, 0.65]) {
        b.rod(red, [x, 0.31, 0], [x, 0.58, 0], 0.061);
        b.rod(gold, [x, 0.47, 0], [x, 0.556, 0], 0.067);
      }
    },
    0,
    0,
    0,
  );
  collars.name = 'SupplyBrakeCollars';
  const bread = new Carving(),
    strokes = [-1, 1].map(() => new Carving()),
    notice = new Carving(),
    cancel = new Carving(),
    flag = new Carving(),
    crate = new Carving(),
    bar = new Carving();
  for (const [row, hue] of [0x765236, 0x986d47, 0x875e3c, 0x765135].entries())
    bread.plank(hue, 0, 0.82, (row - 1.5) * 0.19, 1.74, 0.08, 0.184);
  // Pegged trestles. The long stretcher is wedged through each cross member.
  bread.plank(0x533921, 0, 0.31, 0, 1.49, 0.08, 0.09);
  for (const s of [-1, 1]) {
    for (const side of [-1, 1]) {
      const x = 0.66 * s,
        z = 0.26 * side;
      bread.lathe(
        0x604028,
        x,
        z,
        [
          [0, 0.051],
          [0.087, 0.041],
          [0.27, 0.051],
          [0.41, 0.051],
          [0.78, 0.049],
        ],
        8,
        Math.PI / 8,
      );
      bread.lathe(
        0x5b3923,
        x,
        z,
        [
          [0.44, 0.065, 0.04],
          [0.672, 0.065, 0.04, -0.2 * s],
        ],
        4,
        Math.PI / 4,
      );
      bread.block(0x392619, x, 0.7, z * 1.19, 0.033, 0.033, 0.02);
    }
    bread.plank(0x583923, 0, 0.7, 0.26 * s, 1.52, 0.14, 0.067);
    bread.block(oak, s * 0.66, 0.31, 0, 0.088, 0.086, 0.54);
    bread.block(0x432714, 0.721 * s, 0.313, 0, 0.024, 0.152, 0.043);
    strokes[(s + 1) / 2].beam(red, [0, 0, 0], [-s * 0.92, -1.24, 0], 0.14);
  }
  const rack = new Carving(),
    warm = new Carving();
  const portion = new Carving();
  portion.lathe(
    0xe9983b,
    0,
    0,
    [
      [-0.16, 0.09, 0.07],
      [0, 0.13, 0.1],
      [0.16, 0.09, 0.07],
    ],
    9,
  );
  const roll = portion.mesh(),
    rolls = [roll, roll.clone()];
  for (const [i, p] of [parent, child].entries()) {
    rolls[i].position.set(0, -0.655 - elbowY, 0.16);
    rolls[i].name = i ? 'ChildBread' : 'ParentBread';
    p.root.name = i ? 'StreetChild' : 'StreetParent';
    p.hand.add(rolls[i]);
  }
  const cloth = new Carving();
  cloth.block(0xf4d7a1, 0, 0, 0, 0.49, 0.32, 0.38);
  for (const x of [-0.15, 0.15]) {
    cloth.block(oak, x, 0, 0, 0.032, 0.33, 0.39);
    cloth.lathe(
      0xe9983b,
      x,
      0,
      [
        [0.14, 0.103],
        [0.23, 0.11],
        [0.26, 0.073],
      ],
      8,
    );
  }
  const bundle = cloth.mesh();
  bundle.position.set(-0.19, -0.65 - elbowY, 0.1);
  helena.hand.add(bundle);
  // Keep the contents upright while the guard lowers his hands.
  const provisions = bundle.clone();
  jailer.root.add(provisions);
  const leather = new Carving();
  leather.lathe(0x8a461f, 0, 0, [
    [-0.16, 0.045],
    [-0.13, 0.11],
    [-0.05, 0.12],
    [0.035, 0.052],
    [0.082, 0.081],
  ]);
  leather.lathe(gold, 0, 0, [
    [0.024, 0.068],
    [0.048, 0.065],
  ]);
  for (const x of [-0.035, 0.024]) {
    leather.lathe(
      gold,
      x,
      0,
      [
        [0.07, 0.038],
        [x < 0 ? 0.09 : 0.112, 0.038],
      ],
      10,
    );
  }
  const purse = leather.mesh();
  captain.root.add(purse);
  const belt = new Vector3(-0.235, 0.94, 0.173);
  const palm = new Vector3();
  function handPoint(arm: typeof captain.hand, target: Vector3) {
    return target.set(0, -0.625, 0.084).applyQuaternion(arm.quaternion).add(arm.position);
  }
  // Turn by the short arc, including across the -pi/pi boundary.
  function turnTo(from: number, to: number, amount: number) {
    const delta = to - from;
    return from + Math.atan2(Math.sin(delta), Math.cos(delta)) * amount;
  }
  for (let i = 0; i < 6; i++) {
    const batch = i === 2 ? warm : rack;
    const x = i === 2 ? 0 : (i % 3) * 0.49 - 0.49 + 0.021 * Math.sin(i * 7);
    const z = i === 2 ? 0 : (i < 3 ? -0.17 : 0.17) + 0.015 * Math.cos(i * 4);
    const width = 0.202 + 0.013 * Math.sin(i * 5);
    // Bake the scored crust into the same two meshes as the hand-off and table.
    const crust = [0x91461b, 0x773614, 0xaf5d1f, 0x98491c, 0xa45918, 0x783718][i];
    // Use continuous rings at the heel and shoulder to soften the silhouette.
    type Crumb = [number, number, number];
    const oval = (y: number, rx: number, rz: number) =>
      Array.from({ length: 36 }, (_, j): Crumb => {
        const theta = (j * Math.PI) / 18;
        return [x + rx * Math.cos(theta), y, z + rz * Math.sin(theta)];
      });
    const sole = oval(0.86, 0.15, 0.096);
    for (const [j, point] of sole.entries())
      batch.face(0x783316, [x, 0.86, z], point, sole[(j + 1) % 36]);
    const rings = [
      sole,
      oval(0.87, width * 0.94, 0.13),
      oval(0.896, width, 0.14),
      oval(0.93, width, 0.142),
      oval(0.96, width * 0.96, 0.136),
    ];
    const surface = (col: number, band: number): Crumb => {
      const a = (col * Math.PI) / 18,
        b = (band * Math.PI) / 18;
      const u = Math.cos(b) * Math.cos(a),
        v = Math.cos(b) * Math.sin(a);
      const score = Math.cos((u - v * 0.31) * 15);
      const cut = Math.max(0, score - 0.25) * Math.sin(b) ** 4;
      return [x + u * width * 0.96, 0.96 + 0.095 * Math.sin(b) - 0.021 * cut, z + v * 0.136];
    };
    // Share the crown with the shoulder so light rolls across the crust.
    // Only the split dough inside each score catches the flour.
    for (let row = 1; row <= 8; row++)
      rings.push(Array.from({ length: 36 }, (_, col) => surface(col, row)));
    const baked = new Color(crust),
      flour = new Color(0xe7aa60),
      tone = new Color();
    batch.mantle(crust, rings, (row, col) => {
      const [u, , v] = rings[row][col];
      const cut = Math.cos(((u - x) / (width * 0.96) - (v - z) * 2.28) * 15);
      const split = smoothstep(cut, 0.32, 0.97) * smoothstep(row, 7, 11);
      // A toasted heel and irregular flour on the crown make the warm loaf
      // recognizable from the side as Helena lowers it among darker batches.
      const speck = Math.sin((col * 37 + row * 53 + i * 97) ** 2);
      const bake = Math.cos((col * Math.PI) / 6 + row * 0.26 + i * 5);
      const band = row + speck * 0.49 + bake * 0.31;
      const heat = (0.41 + 0.56 * smoothstep(band, 1, 4)) * (0.89 + 0.25 * speck + 0.09 * bake);
      const dust = smoothstep(band, 3, 8) * (i === 2 ? 0.38 : 0.13) * (0.58 + 0.42 * speck);
      return tone
        .copy(baked)
        .multiplyScalar(heat)
        .lerp(flour, split + (1 - split) * dust);
    });
    const rim = rings[12];
    for (let j = 0; j < rim.length; j++)
      batch.face(0xe7aa60, rim[j], surface(0, 9), rim[(j + 1) % rim.length]);
  }
  // Both strokes cross the posted roll. The scraped entry stays anonymous.
  notice.block(0xe0ba7d, 0, 0, 0, 0.46, 0.59, 0.012);
  for (const side of [-1, 1]) notice.block(iron, side * 0.19, 0.26, -0.011, 0.023, 0.025, 0.012);
  for (const [i, width] of [0.21, 0.36, 0.33, 0.17, 0.35, 0.3].entries())
    notice.block(
      i === 3 ? 0xbd8b52 : 0x573825,
      (width - 0.36) * 0.5,
      0.19 - i * 0.069,
      -0.008,
      width,
      i ? 0.011 : 0.027,
      0.005,
    );
  cancel.block(0xffeaba, 0, 1.25, -0.065, 0.38, 0.48, 0.035);
  cancel.block(gold, 0, 1.14, -0.1, 0.11, 0.11, 0.04);
  // Each arm pivots on the balcony fascia. Keep the cord below the brass
  // sheave at the free end while the standard descends.
  const brackets = new Carving();
  const building = ctx.scene.getObjectByName('HelenaKitchen');
  const detailed = !!building;
  const armReach = detailed ? 1 : 1.69;
  brackets.block(oak, 0, 0, -armReach / 2, 0.074, 0.09, armReach);
  brackets.block(iron, 0, 0, 0, 0.097, 0.103, 0.123);
  brackets.block(brass, 0, 0, -armReach, 0.094, 0.105, 0.113);
  brackets.block(iron, 0, 0, -armReach + 0.11, 0.082, 0.099, 0.057);
  const cords = new Carving();
  for (const x of [-0.49, 0.49]) cords.block(0xb9945e, x, -0.5, 0, 0.022, 1, 0.022);
  flag.block(oak, 0, 0, 0, 1.34, 0.064, 0.064);
  for (let i = -6; i <= 6; i++) {
    const pleat = Math.sin(i * 2) * 0.02;
    flag.block(i % 3 ? 0x842922 : 0x67201b, i * 0.088, -1.05, pleat, 0.09, 2.1, 0.045);
  }
  flag.block(gold, 0, -0.91, -0.034, 0.14, 1.18, 0.03);
  flag.block(gold, 0, -0.9, -0.034, 0.72, 0.14, 0.03);
  // Keep the porters' hand planes and iron bands flush. The boards recess
  // under the straps so the lid can be read from above during the push.
  crate.block(0x2f1f16, 0, -0.018, 0, 0.745, 0.56, 0.56);
  for (const [i, hue] of [0x50311f, 0x865631, 0x724222, 0x815233].entries())
    crate.block(hue, 0, (i - 1.5) * 0.14 - 0.018, 0, 0.76, 0.13, 0.58);
  for (const [i, hue] of [0x9a6841, 0x744728, 0x935f36].entries())
    crate.plank(hue, 0, 0.28, (i - 1) * 0.194, 0.76, 0.036, 0.192);
  crate.block(iron, 0, 0.07, -0.3, 0.09, 0.15, 0.03);
  for (const x of [-0.29, 0.29]) {
    crate.block(0x332e2c, x, -0.004, 0, 0.055, 0.622, 0.62);
    for (const z of [-0.22, 0.22]) crate.block(0xb58d5a, x, 0.311, z, 0.025, 0.008, 0.025);
  }
  const span = gateHalf * 2 - 0.1;
  // Leave timber either side of the pivot. The tip seats on the far shoe.
  bar.plank(0xb7824d, 0, 0, (0.075 - span) / 2, 0.16, 0.15, span + 0.075);
  for (let i = 0; i < 8; i++) bar.block(red, 0, 0, -((i + 0.5) * span) / 8, 0.17, 0.16, 0.22);
  // The east grip rotates with the beam, opposite the road-side latch.
  bar.block(iron, 0.16, 0, -0.34, 0.32, 0.066, 0.066);
  bar.block(gold, 0.315, 0, -0.34, 0.17, 0.086, 0.086);
  const gripAxis = new Vector3(0, -0.625, 0.084);
  const gripLength = gripAxis.length();
  gripAxis.normalize();
  const gripTarget = new Vector3();
  const gripRotation = new Quaternion();
  function gripBrake(person: typeof driver, hold: number, rim = false) {
    const hand = rim ? person.hand : person.otherHand;
    if (rim) supply.localToWorld(gripTarget.set(0.65, 0.535, -0.09));
    else collars.localToWorld(gripTarget.set(0.65, 0.47, 0));
    person.root.worldToLocal(gripTarget).sub(hand.position);
    hand.scale.setScalar(
      lerp(1, MathUtils.clamp(gripTarget.length() / gripLength, 0.92, 1.08), hold),
    );
    gripRotation.setFromUnitVectors(gripAxis, gripTarget.normalize());
    hand.quaternion.slerp(gripRotation, hold);
  }
  const supports = new Carving();
  for (const z of [-gateHalf, gateHalf]) {
    // The fork clears the 170 mm striped rail on both faces. Its pivot
    // needs room to turn, while the opposite shoe meets the lowered beam.
    const hinge = z > 0;
    const seat = hinge ? 0.91 : 0.975;
    supports.block(oak, 0, seat / 2, z, 0.26, seat, 0.26);
    supports.block(0x83736a, 0, 0.102, z, 0.29, 0.204, 0.29);
    supports.block(0x302e2d, 0, seat - 0.085, z, 0.28, 0.088, 0.28);
    for (const side of [-1, 1]) {
      supports.block(iron, 0.111 * side, 1.035, z, 0.042, 0.37, 0.234);
      supports.block(0x9b7d50, 0.114 * side, 1.191, z, 0.05, 0.052, 0.248);
    }
  }
  supports.block(0x302e2d, 0, 1.05, gateHalf, 0.27, 0.079, 0.079);
  for (const side of [-1, 1])
    supports.block(0xd4a454, 0.139 * side, 1.05, gateHalf, 0.012, 0.105, 0.105);
  const posts = supports.mesh();
  group.add(posts);
  posts.position.set(-230, ctx.terrain.heightAt(-230, 0), 0);
  const table = bread.mesh(),
    marks = strokes.map((stroke) => stroke.mesh()),
    postedRoll = notice.mesh(),
    strike = cancel.mesh(),
    banner = flag.mesh(),
    goods = crate.mesh(),
    gate = bar.mesh();
  for (const mark of marks) mark.material.side = DoubleSide;
  const porters = [
    actor(0x916332, 0xa56036, false, false, '', faces?.porter),
    actor(0x395e60, 0xd89b63, false, false, '', faces?.baker),
  ];
  porters[1].root.scale.setScalar(0.92);
  const meals = porters.map((p) => {
    const meal = roll.clone();
    meal.name = '';
    meal.position.y = -0.655;
    p.hand.add(meal);
    meal.visible = false;
    return meal;
  });
  const seized = crate.mesh();
  const secondLoad = crate.mesh();
  // Only the two-person load needs lifting cleats. Keep the grips in the
  // existing carving so they follow the crate all the way to the floor.
  for (const side of [-1, 1]) {
    crate.block(iron, side * 0.385, 0.034, -0.048, 0.012, 0.095, 0.26);
    crate.block(0xaa7543, side * 0.414, 0.025, -0.048, 0.074, 0.048, 0.25);
    for (const z of [-0.15, 0.054]) crate.block(iron, side * 0.452, 0.025, z, 0.008, 0.02, 0.02);
  }
  const loads = [crate.mesh(), secondLoad];
  loads[0].name = 'KitchenPorterCrate';
  porters[0].hand.name = 'KitchenPorterTapArm';
  porters[0].otherHand.name = 'KitchenPorterSupportArm';
  const collector = actor(0x653447, 0xac6e51, true, false, '', faces?.collector);
  group.add(collector.root, seized);
  group.add(...loads, ...porters.map((p) => p.root));
  // A guard who is still at the wagon can interrupt the offer. Track the
  // visible actor, including changes of side, until she checks Marcus.
  let sentry: ReturnType<typeof ctx.scene.getObjectByName>;
  let observedAt = -1;
  let lastLook = -1;
  let strength = 0;
  let searchAfter = 0;
  const focus = new Vector3();
  const sight = new Vector3();
  function noticeGuard(t: number, x: number, z: number) {
    if (t < lastLook || t < 3.38 || t >= 8.55) {
      lastLook = observedAt = -1;
      searchAfter = strength = 0;
      return 0;
    }
    const dt = lastLook < 0 ? 0 : Math.min(0.08, t - lastLook);
    lastLook = t;
    if (t >= searchAfter && !sentry?.parent) {
      sentry = ctx.scene.getObjectByName('TurnGuard');
      searchAfter = t + 0.25;
    }
    let seen = false;
    if (sentry) {
      let ancestor = sentry;
      while (ancestor.visible && ancestor.parent) ancestor = ancestor.parent;
      if (!ancestor.parent && ancestor !== ctx.scene) sentry = undefined;
      else if (ancestor === ctx.scene && ancestor.visible) {
        sentry.getWorldPosition(sight);
        const dx = sight.x - x,
          dz = sight.z - z;
        const distance = Math.hypot(dx, dz);
        seen =
          distance > 0.5 &&
          distance < 10.25 &&
          dx * Math.sin(helena.root.rotation.y) + dz * Math.cos(helena.root.rotation.y) > 0;
      }
    }
    if (seen) {
      if (observedAt < 0) {
        observedAt = t;
        focus.copy(sight);
      }
      focus.lerp(sight, 1 - Math.exp(-dt * 15));
    }
    strength += ((seen ? 1 : 0) - strength) * (1 - Math.exp(-dt * (seen ? 12 : 5.5)));
    if (!seen && strength < 0.01) observedAt = -1;
    return observedAt < 0 ? 0 : strength * (1 - smoothstep(t, 7.85, 8.55));
  }
  const cast = [driver, puller, helena, marcus, captain, ...guards, jailer, parent, child];
  group.add(
    ...cast.map((a) => a.root),
    cart,
    supply,
    table,
    ...marks,
    postedRoll,
    strike,
    goods,
    gate,
  );
  helena.root.name = 'Helena';
  streetHelena.set(ctx, helena);
  captain.root.name = 'Officer';
  driver.root.name = 'SupplyDriver';
  driver.hand.name = 'SupplyRightArm';
  driver.otherHand.name = 'SupplyLeftArm';
  jailer.hand.name = 'GateSignalArm';
  jailer.root.name = 'GateGuard';
  supply.name = 'SupplyWagon';
  collector.root.name = 'Collector';
  porters.forEach((actor, i) => (actor.root.name = 'Porter' + i));
  grainDriver.root.name = 'GrainCarrier';
  grainDriver.otherHand.name = 'GrainBrakeArm';
  grainDriver.hand.name = 'GrainBraceArm';
  cart.name = 'PrisonCart';
  puller.root.name = 'PrisonCarrier';
  guards.forEach((actor, i) => {
    actor.root.name = 'PrisonEscort' + i;
    fitEscortElbow(actor.otherHand);
    fitEscortElbow(actor.hand);
  });
  marcus.root.name = 'Marcus';
  gate.name = 'CrossingBarrier';
  group.add(grainDriver.root, receivers.watch.root, receivers.mill.root, witness.root);
  ctx.scene.add(group);
  const floor = ctx.terrain.heightAt;
  function put(m: typeof group | typeof cart, x: number, z: number, angle = 0, h = 0) {
    m.position.set(x, floor(x, z) + h, z);
    m.rotation.y = angle;
  }
  // Project the axle onto the carrier’s heading so palms stay on the grips through bends.
  const rearGrip = { ...pushBar, z: pushBar.z + 0.04 };
  const holdWagon = wagonGrip();
  // Eastbound tangents at both ends. The axle steers between the gateposts
  // and clears Helena on the far side. Cache distances for the wheel roll.
  const bend = new CubicBezierCurve(
    new Vector2(0, 0),
    new Vector2(2, 0),
    new Vector2(4, 2.02),
    new Vector2(6, 2.02),
  );
  const path = bend.getLengths(60);
  const axle = new Vector2();
  const grid = ctx.terrain.solids;
  const latchClearance = new Vector3();
  const cartContacts = Array.from({ length: 8 }, () => new Vector3());
  const supplyContacts = Array.from({ length: 8 }, () => new Vector3());
  const block = (x: number, z: number, r: number, u = x, v = z) =>
    grid?.add('stone', x, z, r, 1.6, u, v);
  const postsAtGate = [-gateHalf, gateHalf].map((z) => block(-230, z, 0.15));
  const warder = intakeHouse(ctx);
  // The square key shown at breakfast finishes on the open register.
  const seizedKey = payKey.clone();
  seizedKey.name = 'ConfiscatedPayKey';
  seizedKey.position.set(-0.77, 1.146, -0.03);
  seizedKey.rotation.x = Math.PI / 2;
  warder.register.add(seizedKey);
  const line = holdingLine(ctx);
  const arrive = prisonTraffic(ctx, group, actor, wagonGrip);
  let arrivalAt: number | undefined;
  const rail = block(-230, gateHalf, 0.12, -230, -gateHalf),
    counter = block(-260, 4.13, 0.38, -258.65, 4.13),
    load = block(lane.x, lane.z, 0.67);
  const pins = [officer, post, { x: -258.15, z: 3.3 }].map((p) =>
    grid?.add('person', p.x, p.z, 0.26, 1.7),
  );
  put(table, -259.33, 4.13);
  const loaves = rack.mesh();
  const warmLoaf = warm.mesh();
  warmLoaf.name = 'HelenaWarmLoaf';
  warmLoaf.geometry.translate(0, -0.955, 0);
  warmLoaf.castShadow = warmLoaf.receiveShadow = true;
  loaves.add(warmLoaf);
  const breadSpot = new Vector3(0.49, 0.955, -0.17);
  table.add(loaves);
  table.castShadow = table.receiveShadow = loaves.castShadow = loaves.receiveShadow = true;

  const stock = building?.getObjectByName('Bread');
  const hoist = new Group();
  const leftArm = brackets.mesh();
  const rightArm = leftArm.clone();
  leftArm.name = 'KitchenFlagLeftArm';
  rightArm.name = 'KitchenFlagRightArm';
  leftArm.position.set(-0.49, 0, armReach);
  rightArm.position.set(0.49, 0, armReach);
  hoist.add(leftArm, rightArm);
  const lines = cords.mesh();
  hoist.name = 'KitchenFlagHoist';
  lines.name = 'KitchenFlagCords';
  banner.name = 'KitchenFlag';
  const yard = building?.position.y ?? floor(-262, 0);
  hoist.position.set(-259.5, yard + 5.61, detailed ? 3.96 : 5.06);
  hoist.add(lines, banner);
  group.add(hoist);
  const doorX = detailed ? -256.54 : -257.2;
  const doorZ = detailed ? 6.067 : 5.48;
  postedRoll.name = 'KitchenRoll';
  put(postedRoll, doorX, doorZ + 0.033, 0, 1.26);
  put(strike, doorX, doorZ);
  put(gate, -230, gateHalf, 0, 1.05);
  const bay = new Carving();
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      for (const backing of [true, false]) {
        const width = backing ? 0.22 : 0.135;
        const color = backing ? 0x422a1a : 0xffcb46;
        const h = backing ? 0 : 0.012;
        bay.block(color, x * 0.83, h, z * 0.68, width, 0.012, 0.44 + width);
        bay.block(color, x * 0.61, h, z * 0.9, 0.44 + width, 0.012, width);
      }
    }
  }
  const stopMark = bay.mesh();
  stopMark.name = 'SupplyStop';
  stopMark.visible = false;
  group.add(stopMark);
  put(stopMark, lane.x + wagonDistanceCm / 100, lane.z, 0, 0.03);
  const markHeight = stopMark.position.y;
  const crossingScene = convoy(ctx, group);
  const prisoner = { x: -252, z: 0 };
  const crown = new Vector3();
  const friend = { ...homecoming };
  // Orders save whole seconds. A late-tick payment must still show the reach
  // before the purse is stowed. Only visual poses use this subsecond offset.
  const paymentEnd = 3.67;
  let parkedOffset: number | undefined;
  let paidOffset: number | undefined;
  let releaseOffset: number | undefined;
  let captainZ = officer.z;
  let officerLane: 'early' | 'late' | 'near' | undefined;
  let lastPaidAge: number | undefined;
  let greetingStop: GreetingStop | undefined;
  let armyBlocked = false;
  let holdOpen: boolean | undefined;
  function deliver(t: number, now: number, refuse: number) {
    const day = ctx.sim.year.household!.day!;
    crossingScene.draw(t, day, now);
    const grain = crossingScene.grain;
    grainDriver.root.visible = grain.visible;
    if (grain.visible) {
      const yaw = grain.rotation.y;
      put(
        grainDriver.root,
        grain.position.x + 1.35 * Math.sin(yaw),
        grain.position.z + 1.35 * Math.cos(yaw),
        yaw,
      );
      grainDriver.pose(now, crossingScene.moving, 0, 0, 0, crossingScene.pace);
      holdWagon(grainDriver, grain, shaftGrip);
      if (refuse) grainDriver.watch(post.x, post.z, refuse);
      grid?.civilians.push(grainDriver.root.position);
    }
    return grain;
  }
  let retained = false;
  let crew: Payroll | undefined;
  let traded = false;
  let refusedAt = -Infinity;
  let roadTime = 0;
  // Clamp a walk to the first point of contact. A player can stand between
  // the workers and the bar, then move away after the street has changed hands.
  function crossingWalk(x: number, z: number, dx: number, dz: number) {
    const length = Math.hypot(dx, dz);
    let progress = 0;
    let last = -Infinity;
    function limit(p: Vector3, radius: number) {
      const side = ((p.x - x) * dz - (p.z - z) * dx) / length;
      const along = ((p.x - x) * dx + (p.z - z) * dz) / length;
      if (Math.abs(side) >= radius || along <= progress * length) return 1;
      return (along - Math.sqrt(radius * radius - side * side)) / length;
    }
    return {
      moving: false,
      step(goal: number, now: number) {
        if (!goal || now < last) progress = 0;
        const start = progress;
        if (goal > start) {
          const room = limit(ctx.commander.position, ctx.commander.mounted ? 1.01 : 0.68);
          const mare = grid?.mare ? limit(grid.mare, 1.01) : 1;
          progress = Math.max(
            start,
            Math.min(goal, room, mare, start + (1.65 * (now - last)) / length),
          );
        }
        last = now;
        this.moving = progress > start && progress < 1;
        return progress;
      },
      x: () => x + dx * progress,
      z: () => z + dz * progress,
    };
  }
  const backStep = crossingWalk(-233.085, -2.772, 0, -0.87);
  const brakeWalk = crossingWalk(-232.08, -4.7, 0, 1.94);
  const porterWalk = crossingWalk(post.x, -4.18, 0, 2.87);
  const guardWalk = crossingWalk(post.x, post.z, 1.58, 0.45);
  // A hand on the side board follows its actual pitch and yaw, even when
  // Veyra lets the cart run backwards. Keep both bone lengths fixed.
  function railGrip(person: typeof marcus, body: Object3D, side: number, weight: number, tap = 0, signal = 0) {
    if (!weight) return;
    for (const sign of [-1, 1]) {
      const strength = sign > 0 ? weight * (1 - signal) : weight;
      const palm = sign > 0 ? person.hand : person.otherHand;
      body.localToWorld(clasp.set(side * 0.535, 0.747 + (sign > 0 ? tap : 0), -0.2 + side * sign * 0.24));
      bendTo(palm, strength);
    }
  }
  function bendTo(palm: typeof marcus.hand, strength: number) {
      const shoulder = palm.parent!;
      shoulder.parent!.worldToLocal(clasp);
      clasp.sub(shoulder.position);
      const distance = clasp.length();
      const reach = MathUtils.clamp(distance, 0.15, 0.636);
      const along = (reach * reach + elbowY * elbowY - 0.33 * 0.33) / (2 * reach);
      const drop = Math.sqrt(Math.max(0, elbowY * elbowY - along * along));
      clasp.normalize();
      elbowTarget.copy(down).addScaledVector(clasp, clasp.y).normalize()
        .multiplyScalar(drop).addScaledVector(clasp, along);
      shoulder.quaternion.slerp(claspRotation.setFromUnitVectors(upperAxis, elbowTarget.normalize()), strength);
      clasp.multiplyScalar(distance).applyQuaternion(claspRotation.copy(shoulder.quaternion).invert()).sub(palm.position);
      palm.quaternion.slerp(claspRotation.setFromUnitVectors(palmAxis, clasp.normalize()), strength);
  }
  const board = new Vector3();
  const last = new Map<Group, Vector3>();
  function step(person: typeof marcus, x: number, z: number, yaw: number, left = 0, right = 0, load = 0, sit = 0, brace = 0) {
    const root = person.root;
    root.visible = true;
    put(root, x, z, yaw);
    const prior = last.get(root);
    const walking = !!prior && prior.distanceToSquared(root.position) > 0.0000001;
    person.pose(ctx.time, walking, left, right, sit, 1, load, 0, brace);
    if (prior) prior.copy(root.position);
    else last.set(root, root.position.clone());
  }
  // The decision can stay open after the last push. Reuse the same bodies
  // and final rail/escort positions while Veyra is still on this street.
  const settled: StreetAid = {
    phase: 'done', age: 0, support: 0, worker: 1, reaction: 0,
    restraint: 1, helper: 0, released: false, pushReady: true,
  };
  type StreetPoint = StreetEncounter['player'];
  function facing(p: StreetPoint, target: StreetPoint) {
    return Math.atan2(target.x - p.x, target.z - p.z);
  }
  function distance(p: StreetPoint, target: StreetPoint) {
    return Math.hypot(p.x - target.x, p.z - target.z);
  }
  function strideYaw(actor: typeof marcus, p: StreetPoint, fallback: number) {
    const old = last.get(actor.root);
    return old && distance(old, p) > 0.0001 ? facing(old, p) : fallback;
  }
  function aimArm(hand: typeof marcus.hand, weight: number) {
    hand.parent!.worldToLocal(gripTarget).sub(hand.position);
    hand.scale.setScalar(lerp(1, MathUtils.clamp(gripTarget.length() / gripLength, 0.92, 1.08), weight));
    hand.quaternion.slerp(gripRotation.setFromUnitVectors(gripAxis, gripTarget.normalize()), weight);
  }
  const collectionPost = { x: -255.4, z: 3.25 };
  // Preview uses the same linen and the collector's original reach. Only
  // the household order changes custody. No intermediate pose is saved.
  const flourRelease = 0.62;
  let flourBody: Object3D | undefined;
  let flourPull = 0;
  function flourPreview(amount: number, start?: Vector3, end?: Vector3) {
    const day = ctx.sim.year.household?.day;
    const sack = flourBody?.getObjectByName('KitchenExposedStock');
    if (!flourBody?.visible || !sack?.visible || day?.stage !== 'choice' || !day.street?.flour) {
      flourPull = 0;
      return false;
    }
    flourPull = MathUtils.clamp(amount, 0, 1);
    if (start) sack.localToWorld(start.set(0, 0.16, 0));
    // The collector stands between the shafts, 1.54 m ahead of the axle.
    if (end) flourBody.localToWorld(end.set(0, 1.28, 1.54));
    return true;
  }
  function seatFlour(body: Object3D) {
    const sack = body.getObjectByName('KitchenExposedStock');
    if (sack) {
      sack.position.copy(flourSeat);
      sack.rotation.set(0, 0, 0);
    }
    return sack;
  }
  function holdFlour(sack: Object3D, carrier: typeof marcus, weight: number, lift = 0, cradle = 0) {
    if (!weight) return;
    const yaw = carrier.root.rotation.y;
    for (const hand of [carrier.hand, carrier.otherHand]) {
      // Aim the palm centre outside the linen so its inner fingers take
      // the weight. The two folds have slightly different radii.
      const open = (1 - weight) * 0.15;
      const side = hand === carrier.hand ? 0.352 + lift * 0.003 + open : -0.357 - lift * 0.01 - open;
      sack.getWorldPosition(gripTarget);
      // As the guard settles the sack against his chest, cup the taper
      // below its widest seam instead of leaving daylight at the fingertips.
      const tucked = side - (side > 0 ? 0.018 : -0.012) * cradle;
      gripTarget.x += tucked * Math.cos(yaw);
      gripTarget.y -= 0.135 + 0.022 * cradle;
      gripTarget.z -= tucked * Math.sin(yaw);
      if (carrier === marcus) {
        clasp.copy(gripTarget);
        bendTo(hand, weight);
      } else aimArm(hand, weight);
    }
  }
  // Negative age is the reach. Get a foot between the shafts and grip
  // both sides before lifting vertically past the front board. Only then
  // turn the hips and lower the load against the chest for the walk out.
  function takeFlour(
    body: Object3D, guard: typeof marcus, x: number, z: number, age: number,
    meet = 0, recover = 0, back = 0, returnAge = 0,
  ) {
    const front = body.rotation.y;
    const plant = smoothstep(age, -0.9, -0.13);
    const crouch = plant * (1 - smoothstep(age, 0, 0.45));
    const inset = 0.48 * plant * (1 - smoothstep(age, 0.27, 0.71));
    const reach = smoothstep(age, -0.7, -0.04) * (1 - recover);
    const rise = smoothstep(age, 0, 0.38);
    const lower = smoothstep(age, 0.63, 1.14);
    const pivot = smoothstep(age, 0.54, 1.12);
    const dx = collectionPost.x - x, dz = collectionPost.z - z;
    const rest = 1 - smoothstep(Math.hypot(dx, dz), 0.02, 0.87);
    const heading = turnTo(Math.atan2(dx, dz), -Math.PI / 2, rest);
    const yaw = turnTo(front - Math.PI, heading, pivot);
    const handoff = Math.atan2(marcus.root.position.x - x, marcus.root.position.z - z);
    for (const arm of [guard.hand, guard.otherHand]) {
      arm.rotation.set(0, 0, 0);
      arm.scale.setScalar(1);
    }
    step(guard, x - inset * Math.sin(front) + back * 0.56, z - inset * Math.cos(front),
      turnTo(yaw, handoff, meet), reach * 1.19, reach * 1.19, 0.65 * reach + 0.62 * crouch, 0, crouch);
    guard.watch(body.position.x, body.position.z, plant * (1 - pivot), 0.43 * (1 - rise));
    const sack = seatFlour(body);
    if (!sack) return;
    if (rise) {
      const stride = (guard.hand.position.y + guard.otherHand.position.y) / 2 - 1.323;
      guard.root.localToWorld(board.set(0, 1.756 - 0.58 * lower + stride, 0.657));
      const lift = smoothstep(returnAge, 2.4, 3.12);
      const deposit = smoothstep(returnAge, 3.28, 4.02);
      if (recover)
        board.lerp(marcus.root.localToWorld(gripTarget.set(0, 1.18 + lift * 0.54, 0.5 + lift * 0.17)), recover);
      sack.position.lerp(body.worldToLocal(board), rise * (1 - deposit));
      const carryYaw = turnTo(guard.root.rotation.y + Math.PI, marcus.root.rotation.y, recover);
      if (deposit < 1)
        sack.rotation.set(-0.12 * lower * (1 - deposit), turnTo(carryYaw - front, 0, deposit), 0, 'YXZ');
    }
    holdFlour(sack, guard, reach, rise * (1 - lower), lower * (1 - recover));
    holdFlour(sack, marcus, meet);
  }
  let porterCallAt: number | undefined;
  function streetCrew(e: StreetEncounter, body: Object3D, a: StreetAid, thief?: typeof marcus, costAge = 0) {
    const { player, marcus: m, worker: w, holder, lead } = e;
    const yaw = body.rotation.y - Math.PI / 2;
    const time = e.phase === 'lift' ? 0 : e.phase === 'contest' ? e.age : 6;
    const held = e.custody === 'held';
    const bound = e.custody === 'bound';
    const aboard = e.custody === 'aboard';
    const freed = e.custody === 'escaped';
    const lifting = e.phase === 'lift';
    const helping = e.follow === 'push';
    const cross = e.crossing;
    body.localToWorld(board.set(-1.025, 0, -0.2));
    // Helena leaves the board to shield the worker only once the sack is lost.
    const removed = e.stock === 'taken' || e.follow === 'cross';
    const nearCollector = e.follow === 'cross' ? 1 - smoothstep(distance(m, e.thief), 0.95, 1.46) : 0;
    const returnAge = e.follow === 'cross' && e.stock === 'safe' ? costAge : 0;
    const meet = smoothstep(cross, 0.48, 0.78) * nearCollector * (1 - smoothstep(returnAge, 4.02, 4.31));
    const recover = smoothstep(cross, 0.72, 0.87);
    const away = removed ? smoothstep(e.stockAge, 0.24, 1.26) : 0;
    const signal = away || (smoothstep(a.worker, 0, 0.22) - smoothstep(a.worker, 0.66, 0.95));
    const hx = board.x - away * 0.61 + cross * 1.81;
    // Make room between the rail and the counter for the passing load.
    const hz = lerp(board.z - (e.duty ? 0.27 : 0), 3.14, away);
    step(helena, hx, hz, turnTo(yaw + Math.PI, Math.PI / 2, away),
      1.15, 1.18 + signal * 0.61, (a.released ? 0.92 : 0.45) * (1 - away));
    railGrip(helena, body, -1, 1 - away, 0, signal);
    helena.watch(w.x, w.z, 0.86);

    body.localToWorld(board.set(1.04, 0, -0.2));
    const assist = lifting || (helping && freed) || (time < 0.5 && e.phase === 'contest')
      ? 1 - smoothstep(distance(m, board), 0.04, 0.42) : 0;
    const ask = smoothstep(time, 0.25, 0.74) - smoothstep(time, 1.25, 1.73);
    const angle = strideYaw(marcus, m, freed ? facing(m, player) : Math.PI / 2);
    // Clear the rear sill, fold his knees under the hoops and sit against
    // the front grille. Use distance to the axle, including after Continue.
    const rear = e.cage.x - m.x;
    const climb = aboard ? 1 : bound ? 1 - smoothstep(rear, 0.45, 1.32) : 0;
    const sit = aboard ? 1 : bound ? 1 - smoothstep(rear, 0.16, 1.04) : 0;
    let look = turnTo(turnTo(angle, yaw, assist), facing(m, e.thief), nearCollector);
    let mx = m.x, mz = m.z;
    if (returnAge) {
      // Walk the recovered sack around the player, clear the rim, then
      // return to the saved position before the kitchen takes over.
      body.localToWorld(board.set(0, 0, 1.03));
      const there = pace(returnAge, 0.52, 3.32) - pace(returnAge, 4.4, 6.32);
      const heading = facing(m, board);
      mx = lerp(m.x, board.x, there);
      mz = lerp(m.z, board.z, there) - 0.46 * Math.sin(there * Math.PI);
      look = turnTo(look, heading, smoothstep(returnAge, 0, 0.73));
      look = turnTo(look, body.rotation.y - Math.PI, smoothstep(returnAge, 2.55, 3.25));
      look = turnTo(look, heading + Math.PI, smoothstep(returnAge, 4.16, 4.68));
    }
    step(marcus, mx, mz, look, 1.18 * assist + e.pull + meet,
      1.15 * assist + ask * 1.45 + meet, assist * 0.72 + meet * 0.52, sit);
    marcus.root.position.y += 0.43 * climb + 0.055 * Math.sin(climb * Math.PI);
    const tap = lifting ? e.age : time;
    railGrip(marcus, body, 1, assist, tap < 0.52 ? 0.13 * Math.sin(tap * Math.PI / 0.26) ** 2 : 0);
    marcus.watch(player.x, player.z, 0.86 * Math.max(assist, Number(held)));
    marcus.detain(bound || aboard ? 1 : held ? smoothstep(e.held, 0, 0.58) : 0);

    const worker = porters[0];
    const duty = e.duty;
    const carrying = duty && duty.progress < 1;
    const lower = duty ? smoothstep(duty.progress, crateDrop.progress, 1) : 0;
    const crate = loads[0];
    crate.visible = !!duty;
    if (duty) {
      // Leave the load at the kitchen when the porter goes back to the cart.
      const x = carrying ? w.x : crateDrop.x;
      put(crate, x - 0.625, crateDrop.z, -Math.PI / 2, kitchenCrateHeight(duty.progress));
    }
    const support = helping && !freed ? 1 - smoothstep(distance(w, board), 0.03, 0.46) : 0;
    const direction = carrying ? -Math.PI / 2 : turnTo(strideYaw(worker, w, facing(w, e.cart)), yaw, support);
    const reach = carrying ? 1.18 - lower * 0.72 : support;
    // Before control passes to Veyra, the porter meets her eyes and taps
    // the lid twice. The other palm never releases its corner of the load.
    if (carrying && !duty.shared && !duty.released && duty.stage === 'work')
      porterCallAt ??= ctx.time;
    else porterCallAt = undefined;
    const call = porterCallAt === undefined ? 0 : ctx.time - porterCallAt;
    const askHand = smoothstep(call, 0.45, 1.06) - smoothstep(call, 2.88, 3.54);
    const pat = smoothstep(call, 1.06, 1.51) - smoothstep(call, 1.51, 1.83)
      + smoothstep(call, 1.92, 2.41) - smoothstep(call, 2.41, 2.72);
    step(worker, w.x, w.z, direction, reach, reach,
      carrying ? (duty.shared ? 0.52 : 1.02) + lower * 1.42 : support * 0.84,
      0, carrying ? Math.max(askHand * 0.64, lower) : 0);
    for (const hand of [worker.hand, worker.otherHand]) {
      const side = hand === worker.hand ? 1 : -1;
      const tap = side > 0 ? askHand : 0;
      // Slip the tapping hand around the cleat before crossing the lid.
      // The opposite palm remains planted under its cleat on both beats.
      const lid = smoothstep(tap, 0.73, 1);
      const lift = smoothstep(tap, 0.12, 0.79);
      const out = smoothstep(tap, 0, 0.2) * (1 - lid)
        + smoothstep(lower, 0, 0.2) - smoothstep(lower, 0.2, 0.56);
      if (carrying) crate.localToWorld(gripTarget.set(
        side * (0.417 + out * 0.075 - lid * 0.135),
        -0.045 + lower * 0.325 + lift * 0.39 + tap * pat * 0.108,
        -0.048 + lift * 0.11,
      ));
      else body.localToWorld(gripTarget.set(0.535, 0.747, -0.2 + side * 0.24));
      aimArm(hand, carrying ? 1 : support);
    }
    if (carrying) worker.watch(player.x, player.z, duty.shared ? 0.84 : 0.54 + askHand * 0.46,
      lower * 0.52 + askHand * 0.43 - pat * 0.39);
    else worker.watch(hx, hz, 0.72 * (1 - support));

    if (thief && (removed || (e.stock === 'exposed' && e.seize > 0.45)))
      takeFlour(body, thief, e.thief.x, e.thief.z, removed ? e.stockAge : e.seize - 1.35,
        meet, recover, smoothstep(cross, 0.8, 1), returnAge);
    else seatFlour(body);

    const watch = receivers.watch;
    if (duty && duty.stage !== 'done') {
      watch.root.visible = captain.root.visible = false;
      for (const guard of guards) guard.root.visible = false;
      return;
    }
    const claim = smoothstep(time, 0.66, 1.36) - smoothstep(time, 2.03, 2.8);
    const deny = smoothstep(time, 1.22, 1.62) - smoothstep(time, 2.47, 2.95);
    const order = smoothstep(time, 0, 0.38) - smoothstep(time, 0.77, 1.22);
    const wx = e.pay.x - 0.26 - 0.32 * (1 - claim);
    step(watch, wx, e.pay.z + 1.36 - 0.52 * claim + 0.21 * deny,
      turnTo(-1.59, -2.96, claim), 1.84 * deny, claim * 1.76);
    watch.watch(hx, hz, 1 - claim);
    step(captain, e.pay.x + 0.8 - 0.4 * deny, e.pay.z + 1.16 - 0.25 * deny,
      -1.97 + 0.41 * deny, 1.75 * deny, 1.88 * order + 1.51 * deny);
    captain.watch(m.x, m.z, order);

    for (const [i, guard] of guards.entries()) {
      const p = i ? holder : lead;
      const push = e.follow === 'wheel' ? (i ? 0 : Math.max(e.shield, e.recoil)) : i ? e.recoil : e.shield;
      const reach = (1 - smoothstep(distance(p, m), 0.74, 1.09)) * (1 - push) *
        (aboard || freed || e.phase === 'run' ? 0 : 1 - (i ? smoothstep(e.pull, 0.6, 1) : 0));
      const rest = !i && e.follow === 'wheel' ? -Math.PI / 2 : aboard ? Math.PI / 2 : facing(p, m);
      const turn = turnTo(strideYaw(guard, p, rest), facing(p, m), reach);
      const oppose = Math.max(push, i ? e.pull : 0);
      // The captured arm comes away from Marcus with the pull, then settles on release.
      const yieldStep = i ? 0.38 * smoothstep(e.pull, 0.32, 1) : 0;
      step(guard, p.x + yieldStep, p.z, turnTo(turn, facing(p, player), oppose),
        1.23 * reach + 1.59 * push, 1.47 * oppose, 0.68 * oppose);
      guard.watch(player.x, player.z, oppose);
      const hand = i ? guard.hand : guard.otherHand;
      const sleeve = (i ? marcus.otherHand : marcus.hand).parent!;
      sleeve.localToWorld(gripTarget.set(i ? -0.075 : 0.075, -0.147, -0.025));
      aimArm(hand, reach);
      const brace = oppose * (1 - smoothstep(distance(p, player), 0.78, 1.16));
      if (brace > 0) {
        gripTarget.set(player.x, guard.root.position.y + 1.32, player.z);
        aimArm(i ? guard.otherHand : guard.hand, brace);
      }
    }
  }
  function kitchenCrew(a: StreetAid, body: Object3D) {
    const lift = a.phase === 'lift';
    const contest = lift ? 0 : a.phase === 'contest' ? a.age : 11;
    const r = a.restraint;
    const request = smoothstep(contest, 0.4, 1.4) - smoothstep(contest, 3.2, 4);
    const signal = smoothstep(a.worker, 0.23, 0.49) - smoothstep(a.worker, 0.71, 0.98);
    const hero = ctx.commander.position;
    const yaw = body.rotation.y - Math.PI / 2;
    body.localToWorld(board.set(-1.025, 0, -0.2));
    step(helena, board.x, board.z, yaw + Math.PI, 1.14, 1.18 + signal, a.released ? 0.95 : 0.42);
    railGrip(helena, body, -1, 1 - signal);
    helena.watch(hero.x, hero.z, a.released ? 0.93 : 0.33);
    body.localToWorld(board.set(1.04, 0, -0.2));
    const out = pace(contest, 0.36, 2.3);
    const advance = pace(r, 0.15, 0.82);
    const mx = lerp(lerp(board.x - (lift ? 0.63 * (1 - a.support) : 0), -257.35, out), prisoner.x - 1.1, advance);
    const mz = lerp(lerp(board.z, -0.59, out), 0.35, smoothstep(r, 0.39, 0.76));
    const secure = smoothstep(r, 0, 0.17);
    const pull = a.reaction * (1 - secure);
    step(marcus, mx, mz, turnTo(yaw, Math.PI / 2, smoothstep(contest, 0.2, 1.2)),
      1.16 * a.support + 1.24 * pull, 1.12 * a.support + 1.44 * request, 0.59 * a.support);
    const tap = (time: number) => time < 0.56 ? 0.11 * Math.sin(time * Math.PI / 0.28) ** 2 : 0;
    railGrip(marcus, body, 1, smoothstep(a.support, 0.28, 0.82), tap(lift ? Math.max(0, a.age - 1.04) : contest));
    marcus.watch(hero.x, hero.z, 0.91 * a.support);
    marcus.detain(secure);

    // The porter carries his own crate to the verge, puts it down and
    // doubles back to the very board Marcus has vacated if the load held.
    const worker = porters[0];
    const safe = smoothstep(a.worker, 0.44, 1);
    const drop = smoothstep(a.helper, 0, 0.24);
    const back = smoothstep(a.helper, 0.25, 1);
    const wx = lerp(-255.68 - 4.89 * a.worker, board.x, back);
    const wz = lerp(-2.48 + 0.93 * Math.sin(Math.PI * a.worker), board.z, back);
    const carry = (1 - drop) * 1.18;
    step(worker, wx, wz, turnTo(-Math.PI / 2, yaw, back), carry + back, carry + back, back * 0.51);
    loads[0].visible = true;
    put(loads[0], -256.29 - 4.89 * a.worker, -2.48 + 0.93 * Math.sin(Math.PI * a.worker),
      -Math.PI / 2, 1.08 - 0.77 * drop);
    worker.watch(mx, mz, 0.65 * (1 - safe));

    const watch = receivers.watch;
    const check = smoothstep(contest, 0.4, 1.32) - smoothstep(contest, 1.93, 2.64);
    step(watch, -255.82 + check * 0.65, 2.56, -1.58 + 2.99 * request, 0, request * 1.47);
    watch.watch(helena.root.position.x, helena.root.position.z, 0.85 * (1 - request));
    const block = smoothstep(contest, 0.94, 1.48) - smoothstep(contest, 2.26, 2.79);
    const order = smoothstep(contest, 2.09, 2.56) - smoothstep(contest, 4.02, 4.61);
    step(captain, -255.12, 3.55 - 0.64 * block, -2.7 + 0.58 * order,
      1.42 * block, 1.6 * order);
    captain.watch(mx, mz, order);
    const close = pace(contest, 1.65, 5.36);
    const returnToPost = smoothstep(r, 0.52, 0.96);
    for (const [i, guard] of guards.entries()) {
      const side = i ? 1 : -1;
      const split = i ? 0 : a.reaction;
      const x = lerp(lerp(-254.94 - i * 0.44, mx - 0.17, close), prisoner.x - guardTrail[i], returnToPost);
      const z = lerp(lerp(i ? 0.69 : -1.05, mz + side * 0.76, close), 0, returnToPost);
      const gx = lerp(x, -257.1, split);
      const gz = lerp(z, -2.18, split);
      const turn = Math.atan2(hero.x - gx, hero.z - gz);
      const grip = smoothstep(contest, 4.45, 5.21) * (1 - returnToPost);
      const face = turnTo(-Math.PI / 2, i ? -Math.PI : 0, close);
      const angle = turnTo(face, Math.PI / 2, returnToPost);
      step(guard, gx, gz, turnTo(angle, turn, split),
        lerp(1.22 * grip, 1.48, split), lerp(1.35 * grip, 1.26, split), split * 0.51);
      guard.watch(lerp(mx, hero.x, split), lerp(mz, hero.z, split), 0.88);
    }
  }
  return {
    group,
    introduction,
    introContact(kind: 'loaf' | 'clasp' | 'copy', out: Vector3) {
      if (kind === 'loaf') return warmLoaf.getWorldPosition(out);
      if (kind === 'clasp') return marcus.hand.localToWorld(out.set(0, -0.625 - elbowY, 0.084));
      return postedRoll.localToWorld(out.set(-0.195, -0.25, -0.012));
    },
    flourPreview,
    get paymentComplete() {
      return lastPaidAge !== undefined && lastPaidAge >= paymentEnd;
    },
    get helenaThrough() {
      return helena.root.position.x > gate.position.x + 0.5;
    },
    get armyAtGate() {
      return supply.position.x >= gate.position.x;
    },
    get armyThrough() {
      // The axle crosses first. Keep the handoff live until the driver follows.
      return driver.root.position.x >= gate.position.x + 0.6;
    },
    get armyBlocked() {
      return armyBlocked;
    },
    get retained() {
      return retained;
    },
    refuseGrab() {
      refusedAt = ctx.sim.year.tick + ctx.sim.alpha + roadTime;
    },
    crossing(dt: number, current?: Payroll, body?: Object3D, thief?: typeof marcus) {
      if (!retained) return;
      crew = current;
      // The operation pauses the household clock. Keep this street on its
      // original timeline while the player can still see or touch the crossing.
      roadTime += dt;
      const hero = ctx.commander.position;
      const day = ctx.sim.year.household?.day;
      const escort = day?.street && convoyClock(day, ctx.sim.year.tick + ctx.sim.alpha + roadTime).precinct;
      if (Math.hypot(hero.x - post.x, hero.z - post.z) > 60 &&
          Math.hypot(hero.x - (districtX - 214), hero.z - (districtZ - 13)) > 60 &&
          (!escort || Math.hypot(hero.x - escort.x, hero.z - escort.z) > 60)) return;
      this.draw(45, true, undefined, body, undefined, thief);
    },
    streetElapsed() {
      if (!retained) return;
      // Keep the fractional tick when the operation takes over from the household.
      return roadTime + ctx.sim.year.tick + ctx.sim.alpha - ctx.sim.year.household!.day!.resolved!;
    },
    retire(savedElapsed?: number, trade = false) {
      streetCustody.delete(ctx);
      traded = trade;
      const day = ctx.sim.year.household?.day;
      if (
        day?.resolved !== undefined &&
        (day.stage === 'lead' ||
          (day.stage === 'passage' && day.wagonBrake) ||
          (day.stage === 'safe' && day.grainOrder))
      ) {
        retained = true;
        if (traded) streetCustody.set(ctx, { captive: marcus.root, guard: guards[0].root, cart });
        if (savedElapsed !== undefined && Number.isFinite(savedElapsed) && savedElapsed >= 0) {
          roadTime = savedElapsed + day.resolved - ctx.sim.year.tick - ctx.sim.alpha;
          parkedOffset = 0;
        }
        // Keep the moving escort, gate and both carts together. Loading
        // a checkpoint must restore the same positions before the next input.
        if (traded || savedElapsed !== undefined) this.draw(45);
        return;
      } else if (day?.stage === 'choice' && day.arrestSeen) {
        ctx.scene.add(helena.root);
        put(helena.root, -258.15, 3.3, 2.23);
        helena.pose(45, false);
      }
      // The title prewarms this scene even when the player chooses a different opening.
      roadKey.removeFromParent();
      group.removeFromParent();
      for (const prop of [...postsAtGate, rail, counter, load, ...pins])
        if (prop) prop.active = false;
    },
    prisoner,
    keyGuard: guards[0].root,
    offerSlip(to: StreetPoint, tension: number, out: Vector3) {
      const arm = guards[0].otherHand;
      const shoulder = arm.getWorldPosition(out);
      // Set the paper beside the reader when she steps inside a full arm’s reach.
      const bearing = distance(shoulder, to) < 1.02
        ? (to.x < shoulder.x ? 0.28 : -0.96)
        : Math.atan2(to.x - shoulder.x, to.z - shoulder.z);
      gripTarget.set(shoulder.x + Math.sin(bearing) * 0.58, shoulder.y - 0.18 + tension * 0.14, shoulder.z + Math.cos(bearing) * 0.58);
      aimArm(arm, 1);
      return arm.localToWorld(out.set(0, -0.625, 0.084));
    },
    prisonGate: cage.gate,
    // Use the moving portrait, including the seated lean, rather than the axle.
    marcusPosition: marcus.root.position,
    get marcusHead() {
      return marcus.crown(crown, 1.82);
    },
    helena: helena.root.position,
    friend,
    draw(t: number, walkable = t === 45, aid?: StreetAid, body?: Object3D, street?: StreetEncounter, thief?: typeof marcus, costAge = 0) {
      // Use the stationary street for the whole interactive turn. Only the crew
      // moves until Marcus reaches the rear post and custody passes to pursuit.
      const working = !!street?.duty && street.duty.stage !== 'done';
      if (street) aid ??= settled;
      if (aid) t = 45;
      group.visible = true;
      fleetZ.value = t >= 20 && t < 23 ? -83 - (t - 20) * 2 : -10000;
      for (const [i, { boat, sail }] of fleet.entries()) {
        boat.visible = t >= 20 && t < 23;
        if (!boat.visible) continue;
        // Keep both tall masts south of the low bridge at z = -70.
        boat.position.set(i ? 4 : -3, -0.33 + 0.055 * Math.sin(t * 2 + i), fleetZ.value + i * 3);
        boat.rotation.set(0.02 * Math.cos(t + i), Math.PI + 0.08, 0.04 * Math.sin(t * 2 + i));
        sail.scale.z = 1 + 0.15 * Math.sin(t * 4 + i);
      }
      const y = ctx.sim.year,
        day = y.household!.day!;
      if (!aid && body && day.stage === 'choice' && day.turn?.aid) {
        settled.released = day.turn.aid === 'cover';
        settled.reaction = settled.released ? 1 : 0;
        settled.helper = 1 - settled.reaction;
        aid = settled;
      }
      carryKey(day.keyTakenAt !== undefined, day.unlockedAt !== undefined);
      const now = y.tick + ctx.sim.alpha + roadTime;
      warder.pose(now, false, 1.29, 1.32 + 0.052 * Math.sin(now * 4));
      warder.watch(-0.61, 0, 0.8, 0.37);
      const elapsed = day.stage === 'choice' && !day.street ? 0 : now - day.began;
      // Dialogue drives the opening. Once control returns, keep the same
      // faces live on the simulation clock during pursuit and recovery.
      if (t >= 45 && !retained) actFaces(ctx.scene, t + elapsed);
      const since = day.resolved === undefined ? 0 : now - day.resolved;
      const saved = day.stage === 'safe',
        passing = day.stage === 'passage',
        leaving = day.stage === 'follow' || day.stage === 'lead';
      const traffic = convoyClock(day, now);
      const intake = crew?.booking ? crew.booking.ticks / 60
        : traffic.precinct && walkable && day.unlockedAt === undefined ? traffic.intakeTicks : undefined;
      const transfer = intake !== undefined && intake >= bookingTicks / 60 && !crew?.freed
        ? crew?.booking ? (crew.booking.postTicks ?? marchTicks) / 60 : intake - bookingTicks / 60
        : -1;
      seizedKey.visible = transfer >= 0;
      // Winning freezes Marcus's booking. The other workers finish their
      // searches on the same retained road clock, including after Continue.
      const queueTime = crew?.freed && intake !== undefined
        ? Math.max(intake, traffic.intakeTicks) : intake;
      line(now, queueTime, transfer);
      // The service detail is independent of Marcus. Trigger at the first sightline,
      // even if the player has already missed his wagon.
      const observer = ctx.commander.position;
      if (walkable && Math.abs(observer.x + 190) < 25 && observer.z < districtZ + 20) arrivalAt ??= now;
      arrive(arrivalAt === undefined ? 0 : Math.max(0, now - arrivalAt), walkable);
      const hero = ctx.commander.position;
      const familyTime = passing ? since - 12 : now - (day.toldHelenaAt ?? Infinity);
      const released = now - (day.releasedAt ?? Infinity);
      if (!saved) paidOffset = undefined;
      else paidOffset ??= since < 1 ? since : 0;
      if (released < 0) releaseOffset = undefined;
      else releaseOffset ??= released < 1 ? released : 0;
      const paidAge = since - (paidOffset ?? 0);
      const releaseAge = released - (releaseOffset ?? 0);
      // While Veyra works, Helena walks the same street up to the near side.
      // Both phases use the saved simulation clock, even when the push ends mid-stride.
      const headingToGate = passing || day.stage === 'move';
      const approachTime = headingToGate ? approachElapsed(day, now) : 0;
      const waiting = !passing && approachTime >= approachSeconds;
      const leave = leaving ? elapsed : Math.max(0, approachTime + (passing ? since : 0) - 1);
      const move = (a: number, b: number) => smoothstep(t, a, b);
      // The market empties before the column reaches the house.
      for (const [i, p] of porters.entries()) {
        meals[i].visible = false;
        if (saved && y.household!.done?.includes('protector')) {
          const served = day.workersFedAt;
          const reach =
            served === undefined
              ? 0
              : smoothstep(y.tick + ctx.sim.alpha - served, i * 0.6, i * 0.6 + 1.1);
          const x = -256.5 + i * 1.12;
          p.root.visible = true;
          loads[i].visible = true;
          put(p.root, x, 1.84 + i * 0.14, -0.87 - i * 0.39);
          put(
            loads[i],
            x - 0.47,
            2.32 + i * 0.14,
            -0.87 - i * 0.39,
            lerp(1.03 - i * 0.09, 0.31, reach),
          );
          if (reach > 0.5) grid?.civilians.push(loads[i].position);
          meals[i].visible = reach > 0.45;
          p.pose(
            since + i * 2.3,
            false,
            1.18 * (1 - reach),
            1.18 + reach * (0.32 + Math.sin(since * 2 + i) * 0.19),
          );
          grid?.civilians.push(p.root.position);
          continue;
        }
        const u = MathUtils.clamp((t + 2.5 - i * 1.2) / 12, 0, 1);
        p.root.visible = loads[i].visible = u < 1;
        if (u === 1) continue;
        const x = -248 - 18 * u,
          z = -1.24 - i * 0.83;
        put(p.root, x, z, -Math.PI / 2);
        p.pose(t + i * 0.6, true, 1.18, 1.18);
        put(
          loads[i],
          x - 0.61,
          z,
          -Math.PI / 2,
          1.08 - i * 0.09 + Math.abs(Math.sin(t * 8 + i * 4.8)) * 0.04,
        );
      }
      const mealAge =
        saved && day.bread === 'share'
          ? now - (day.servedAt ?? Infinity) - 1.2
          : now - (day.familyAt ?? Infinity);
      for (const [i, p] of [parent, child].entries()) {
        const fed = mealAge - i * 0.23;
        const eat = smoothstep(fed, 0, 0.45) - smoothstep(fed, 2.55, 3);
        const first = i ? 0.54 : 1.16;
        rolls[i].visible = fed >= 0 && fed < 2.45;
        if (rolls[i].visible)
          rolls[i].scale.setScalar(
            1 - 0.42 * smoothstep(fed, first, first + 0.19) - 0.58 * smoothstep(fed, 2.18, 2.45),
          );
        // The family keeps to the market shoulder, clear of the supply wagon.
        if (!saved && familyTime >= 0) {
          const travel = pace(familyTime, 0, 6);
          const shelter = pace(fed, 3, 7);
          const x = lerp(-247.5, family.x, travel) - i * 0.91 + 3.38 * shelter;
          const z = family.z - i * 0.32 - 0.52 * (1 - travel) - 1.51 * smoothstep(shelter, 0, 0.7);
          const facing = Math.atan2(hero.x - x, hero.z - z);
          const turn = smoothstep(travel, 0.92, 1) * (1 - smoothstep(fed, 2.8, 3.3));
          put(
            p.root,
            x,
            z,
            lerp(lerp(1.57, facing, turn), -0.62 + i * 2.3, smoothstep(shelter, 0.86, 1)),
          );
          p.root.visible = true;
          p.pose(
            now + i * 0.67,
            travel < 1 || (shelter > 0 && shelter < 1),
            0.74 * eat,
            0.52 * eat,
          );
          grid?.civilians.push(p.root.position);
          continue;
        }
        // Queue on the street side of the stall. Keep the counter and oven clear.
        if (saved) {
          const after = day.servedAt === undefined ? 0 : y.tick + ctx.sim.alpha - day.servedAt;
          const arriving = pace(since, 0, 4.4);
          const sharing = day.bread === 'share';
          const reaching = sharing ? smoothstep(after, 0.08 * i, 1.5 + 0.08 * i) : 0;
          const departing = day.bread === 'take' ? pace(after, 0.6, kitchenFamilyWalkTicks) : 0;
          const queue = arriving * (1 - departing);
          p.root.visible = true;
          const bend = Math.min(1, queue * 2);
          const stall = Math.max(0, queue * 2 - 1);
          const x = -264.98 + 0.8 * bend + 2.82 * stall + i * 0.92 + reaching * 1.18;
          const z = 6.5 - 2.93 * bend - 1.25 * stall - i * 0.22 + reaching * 0.72;
          const turn = day.bread === 'take' ? smoothstep(after, 0.15, 0.86) : 0;
          const heading = lerp(Math.PI, 1.17, smoothstep(queue, 0.3, 0.67));
          const yaw = heading - (0.64 + i * 0.52) * reaching - Math.PI * turn;
          put(
            p.root,
            x,
            z,
            turnTo(yaw, Math.atan2(hero.x - x, hero.z - z), smoothstep(departing, 0.92, 1)),
          );
          const carry = reaching * (1 - smoothstep(fed, 0, 0.5));
          p.pose(
            (since + i) * (1 + i * 0.19),
            (queue > 0 && queue < 1) || (reaching > 0 && reaching < 1),
            0.72 * carry + 0.74 * eat,
            0.52 * eat + carry,
          );
          grid?.civilians.push(p.root.position);
          continue;
        }
        rolls[i].visible = false;
        // Pass the loaded side, then turn up the alley behind the handles.
        // A broad wedge changes the street shoulder for both walkers.
        const across = day.turn?.across ?? 0;
        const outer = 1.85 - across - 1.31 - 1.55 * Math.abs(Math.sin(day.turn?.yaw ?? 0));
        const shoulderZ = Math.min(-1.15, outer);
        const browse = pace(t, 3 + i, 11 + i);
        const x0 = -252.7 + i - 5.8 * browse;
        const shoulder = smoothstep(-x0, 252.7, 255.9);
        const past = pace(t, 15.2, 18.66 + i * 0.63, 0.42);
        const run = pace(t, 17.98 + i * 0.63, 21.86 + i * 0.86, 0.42);
        const x = lerp(x0, -263.48, past);
        const z = lerp(lerp(0.45 - i * 0.7, shoulderZ, shoulder), 4.1, run);
        const heading =
          -1.57 -
          0.67 * Math.sin(Math.PI * shoulder) +
          1.12 * (move(10.6 + i, 11.2 + i) - move(14.83, 15.56)) +
          1.57 * move(17.98 + i * 0.63, 18.66 + i * 0.63);
        put(p.root, x, z, heading);
        p.root.visible = run < 1;
        p.pose(
          t * (i ? 1.15 : 0.97) + i * 0.43,
          (browse > 0 && browse < 1) || past > 0,
          0,
          i ? 0 : 1.25 * move(14.9, 15.5) * (1 - run),
        );
      }
      // Use both actors' current positions even on the first frame after reload.
      if (mealAge >= 0 && mealAge < 3.23) {
        parent.eat(mealAge, child.root.position.x, child.root.position.z);
        child.eat(mealAge - 0.23, child.root.position.x, child.root.position.z);
      }
      // Carry the neighbor's goods out through the alley before the officer reaches Helena.
      const haul = pace(t, 27.35, 33);
      const lift = move(23.1, 24.1);
      const heading = Math.PI - 1.57 * move(27.1, 27.9);
      collector.root.visible = seized.visible = t >= 20 && t < 33;
      if (seized.visible) {
        const x = -264.1 + 8.5 * haul,
          z = 4.5 - 5.65 * pace(t, 24, 27.65);
        put(collector.root, x, z, heading);
        collector.pose(t, t > 24 && t < 33, 1.17 * lift, 1.17 * lift);
        put(
          seized,
          x + 0.61 * Math.sin(heading),
          z + 0.61 * Math.cos(heading),
          heading,
          0.31 + 0.76 * lift,
        );
      }
      // The lowered standard stays intact until the cut to the fleet.
      lines.visible = banner.visible = t < 20;
      const fold = detailed ? move(20.15, 22.68) * (Math.PI / 2) : 0;
      leftArm.rotation.y = fold;
      rightArm.rotation.y = -fold;
      if (banner.visible) {
        lines.scale.y = 0.11 + 1.2 * move(15.4, 19.5);
        banner.position.y = -lines.scale.y;
        banner.rotation.x = 0.052 + 0.035 * Math.sin(t * 3);
      }
      // Keep the seizure visible until the officer acknowledges the payment.
      const clearance = saved ? smoothstep(paidAge, 1.79, 2.21) : 0;
      for (const [i, mark] of marks.entries()) {
        const paint = i ? move(34.46, 35.13) : move(33.25, 33.92);
        mark.visible = !working && paint > 0 && clearance < 1;
        put(mark, doorX + (i ? 0.46 : -0.46), doorZ - i * 0.01, 0, 1.88);
        mark.scale.setScalar(Math.max(0.01, paint * (1 - clearance)));
      }
      loaves.visible = !day.bread;
      postedRoll.visible = !working && clearance < 1;
      strike.visible = clearance > 0;
      strike.scale.y = clearance;
      strike.position.y = floor(doorX, doorZ) + 1.49 * (1 - clearance);
      table.visible = !leaving && !headingToGate;
      if (stock) stock.visible = table.visible && loaves.visible;

      if (counter) counter.active = table.visible;
      const wagonX = ctx.wagonPush
        ? ctx.wagonPush.x + rearOffset
        : lane.x + (day.wagonCm ?? 0) / 100;
      if (!passing) parkedOffset = undefined;
      else parkedOffset ??= since < 1 ? since : 0;
      const parked = passing ? since - (parkedOffset ?? 0) : -Infinity;
      const clear = passing ? since - crossingSeconds(day) : -Infinity;
      const haulTime = Math.max(0, clear - 0.86);
      const jammed = day.wagonBrake === 'jam';
      // Only drop the arm behind Helena if the entire span is unoccupied.
      // Reserve the sweep from first movement, including the time above head height.
      if (!jammed) holdOpen = undefined;
      if (jammed && haulTime >= 0.5 && haulTime < 3.18 && holdOpen === undefined) {
        const under = (p: Vector3, radius: number) =>
          Math.abs(p.x - gate.position.x) < radius && Math.abs(p.z) < gateHalf + radius;
        const occupied =
          under(hero, ctx.commander.mounted ? 1.84 : 0.62) ||
          !!(grid?.mare && under(grid.mare, 1.84)) ||
          !!grid?.civilians.some((p) => under(p, 0.62));
        if (occupied || haulTime >= 0.72) holdOpen = occupied;
      }
      const shut =
        jammed && !holdOpen
          ? smoothstep(haulTime, 0.72, 1.34) - smoothstep(haulTime, 2.56, 3.18)
          : 0;
      const barGrip =
        jammed && !holdOpen
          ? smoothstep(haulTime, 0.5, 0.72) -
            smoothstep(haulTime, 1.34, 1.6) +
            smoothstep(haulTime, 2.34, 2.56) -
            smoothstep(haulTime, 3.18, 3.5)
          : 0;
      stopMark.visible = day.stage === 'move' || (passing && parked < 1.5);
      stopMark.position.y = markHeight - 0.055 * smoothstep(parked, 1.16, 1.5);
      // Keep the beam up for the rear escort and westbound grain wheels. If
      // the axle parks during closure, finish lowering before lifting again.
      const close = leaving ? 19.5 : 15;
      // Presenting the permit must not drop the beam through Marcus's escort.
      // The second lift follows the carrier's own release clock.
      const age = traffic.age;
      const watchAge = traffic.watchAge;
      const watchLift = smoothstep(watchAge, 0.2, 1.2) - smoothstep(watchAge, 9.5, 10.5);
      const watchGrip =
        smoothstep(watchAge, 0, 0.2) -
        smoothstep(watchAge, 1.2, 1.52) +
        smoothstep(watchAge, 9.28, 9.5) -
        smoothstep(watchAge, 10.5, 10.82);
      const parkedBeforeClose = passing && age - parked <= close;
      const lower = parkedBeforeClose ? 0 : smoothstep(age, close, close + 1);
      const firstLift = parkedBeforeClose ? Math.max(parked, age - 9.8) : age - 9.8;
      const secondLift = passing && !parkedBeforeClose ? Math.min(parked, age - close - 1) : -1;
      const open = Math.max(
        watchLift,
        smoothstep(firstLift, 0.2, 1.2) * (1 - lower),
        smoothstep(secondLift, 0.2, 1.2),
        smoothstep(released, 0, 1),
      );
      const lowerGrip = parkedBeforeClose
        ? 0
        : smoothstep(age, close - 0.22, close) - smoothstep(age, close + 1, close + 1.32);
      const grasp =
        headingToGate || day.arrestSeen
          ? Math.min(
              1,
              barGrip +
                watchGrip +
                smoothstep(firstLift, 0, 0.2) -
                smoothstep(firstLift, 1.2, 1.52) +
                lowerGrip +
                smoothstep(secondLift, 0, 0.2) -
                smoothstep(secondLift, 1.2, 1.52),
            )
          : 0;
      gate.rotation.x = open * (1 - shut) * 1.51;
      if (rail) rail.active = open < 0.8 || shut > 0;
      if (load) load.active = !passing && day.stage !== 'move';
      // While he backs away from the door, the officer is not yet at his post.
      const atDoor = walkable && t < 43;
      if (pins[0]) pins[0].active = !saved && !atDoor;
      if (pins[2]) pins[2].active = leave === 0;
      const walk = pace(leave, 0, headingToGate ? passageSeconds - 1 : 16.5);
      const handed = now - (day.rationsAt ?? Infinity);
      const give = smoothstep(handed, 0, 0.31);
      const offer = smoothstep(familyTime, -0.25, 0.32) * (1 - smoothstep(handed, 0.35, 0.79));
      bundle.visible = offer > 0 && handed < 0.47;
      bundle.scale.setScalar(smoothstep(offer, 0, 0.8) * (1 - smoothstep(handed, 0.3, 0.47)));
      const serve = move(3, 5) - move(7.15, 8.8);
      const returnBread = move(7, 9.1) - move(10.1, 12.3);
      const stepAway = move(9.3, 9.91) - move(10.63, 12.3);
      const hx = lerp(
        -258.15 + 1.055 * serve - 0.276 * returnBread,
        headingToGate ? beyond.x : -234,
        walk,
      );
      const hz = headingToGate
        ? lerp(3.3, 2.4, Math.min(1, walk * 10)) -
          2.03 * smoothstep(hx, -253.5, -248) +
          (beyond.z - 0.37) * smoothstep(hx, -230, beyond.x)
        : lerp(3.3 - 0.59 * serve + 0.243 * returnBread - 0.365 * stepAway, 2.8, Math.min(1, walk * 5.8));
      put(
        helena.root,
        hx,
        hz,
        saved
          ? 2.23 - 3.47 * smoothstep(paidAge, 1.58, 3.25)
          : walk > 0
            ? turnTo(
                lerp(2.23, 1.59, smoothstep(leave, 0, 0.45)),
                Math.atan2(hero.x - hx, hero.z - hz),
                smoothstep(walk, 0.965, 1),
              )
            : 2.23 + (Math.PI * 1.75 - 2.23) * returnBread,
      );
      const alarm = noticeGuard(t, hx, hz);
      const noticeAge = t - observedAt;
      const guardSide = alarm
        ? Math.sin(Math.atan2(focus.x - hx, focus.z - hz) - helena.root.rotation.y)
        : 0;
      // Eyes catch the guard first. Turn to check, cover the bread, and only
      // then let her shoulders settle back toward Veyra. Avoid a second
      // reach if the guard arrives while the loaf is already tucked in.
      const glance = alarm * (smoothstep(noticeAge, 0, 0.08) - smoothstep(noticeAge, 0.61, 0.88));
      const check =
        alarm * (smoothstep(noticeAge, 0.095, 0.45) - smoothstep(noticeAge, 0.79, 1.35));
      const cover = alarm * (smoothstep(noticeAge, 0.22, 0.68) - smoothstep(noticeAge, 1.03, 1.75));
      if (faces?.helena) guardGlance(faces.helena, glance * guardSide, alarm);
      const holding = 1 - move(9.72, 10.33);
      const carryBread = holding * (0.88 + 0.23 * serve + 0.133 * move(8.0, 9.05));
      // Helena turns back and signals Veyra from the far side, before the army moves in.
      const wave = smoothstep(clear, -0.25, 0.42) - smoothstep(clear, 1.05, 1.67);
      const relief = jammed
        ? smoothstep(haulTime, 1.28, 1.78) - smoothstep(haulTime, 2.58, 3.34)
        : 0;
      if (!aid) helena.pose(
        t + elapsed,
        (!waiting && walk > 0 && walk < 1) ||
          (serve > 0 && serve < 1) ||
          (returnBread > 0 && returnBread < 1),
        saved
          ? 1.78 * (smoothstep(paidAge, 1.31, 1.94) - smoothstep(paidAge, 2.18, 2.93)) +
              0.78 * smoothstep(paidAge, 3.01, paymentEnd)
          : wave > 0 || relief > 0
            ? wave * (2.28 + 0.19 * Math.sin(clear * 9)) + relief * 2.45
            : offer
              ? offer * (1.04 + 0.44 * give)
              : carryBread,
        !saved && !walk
          ? carryBread + 1.64 * move(34, 35) * (1 - move(38, 40))
          : relief * 2.45 + offer * (1.04 + 0.44 * give),
      );
      // Keep the sixth loaf between both palms until it rests on the counter.
      if (t < 10.2) {
        // On "our flour" she folds the elbows and draws the loaf to her
        // apron. Keep the grip on both sides until she sets it down.
        const cradle = lerp(0.45 * (move(4.53, 5.28) - move(6.91, 7.89)), 0.45, cover);
        const turn = -0.16 * (move(5.46, 5.95) - move(6.56, 7.24)) - guardSide * 0.22 * cover;
        helena.hand.parent!.parent!.rotation.y += turn;
        if (cradle > 0) {
          helena.hand.parent!.rotation.x += cradle * 0.5;
          helena.otherHand.parent!.rotation.x += cradle * 0.5;
          helena.hand.rotation.x -= cradle;
          helena.otherHand.rotation.x -= cradle;
        }
        const setDown = move(9.07, 9.43);
        const spread =
          0.084 + 0.026 * cradle + 0.013 * serve + 0.027 * move(8.12, 8.98) + 0.11 * setDown;
        helena.hand.rotation.z += spread * (1 - move(9.58, 10.2));
        helena.otherHand.rotation.z -= spread * (1 - move(9.58, 10.2));
        helena.hand.morphTargetInfluences![1] = helena.otherHand.morphTargetInfluences![1] =
          1 - setDown;
        helena.hand.morphTargetInfluences![2] = helena.otherHand.morphTargetInfluences![2] =
          1 - move(7.83, 8.95);
        // They steady the loaf together. Helena keeps it for the counter.
        const reach = introduction.loaf * (1 - move(7.15, 7.7));
        for (const palm of [helena.hand, helena.otherHand]) {
          palm.parent!.rotation.x -= reach * 0.22;
          palm.rotation.x += reach * 0.32;
        }
        leftPalm.set(0, -0.63 - elbowY, 0.123);
        warmLoaf.position.copy(leftPalm);
        helena.otherHand.localToWorld(leftPalm);
        helena.hand.localToWorld(warmLoaf.position);
        warmLoaf.position.lerp(leftPalm, 0.5);
        table.worldToLocal(warmLoaf.position);
        warmLoaf.position.lerp(breadSpot, move(9.02, 9.1));
        warmLoaf.rotation.set(
          cradle * 0.5,
          t < 9.1 ? helena.root.rotation.y + turn - Math.PI : Math.PI * 0.75,
          0,
          'YXZ',
        );
        if (reach > 0) {
          findHand();
          if (veyraHand) steadyLoaf.get(veyraHand)?.(warmLoaf, smoothstep(reach, 0, 0.92));
        }
      } else {
        warmLoaf.position.copy(breadSpot);
        warmLoaf.rotation.set(0, Math.PI * 0.75, 0);
      }
      // The driver takes the handles first. Ease into motion around clear + 1,
      // keeping the same crossing time and reconstructing the turn on Continue.
      const driverTravel = 1.5 * (haulTime < 0.28 ? haulTime ** 2 / 0.56 : haulTime - 0.14);
      // The first pull seats a jammed ratchet. Let the driver fight it,
      // then show his empty hands before handing off to the warehouse.
      const advance = jammed
        ? Math.min(driverTravel, 0.43) - 0.17 * smoothstep(haulTime, 0.43, 0.69)
        : driverTravel;
      const protest = jammed
        ? smoothstep(haulTime, 0.72, 1.05) - smoothstep(haulTime, 2.63, 3.5)
        : 0;
      // Release the rail before stepping out from behind the load. Keep the
      // driver on the verge facing the guard, away from Veyra's return path.
      const stepOut = jammed ? pace(haulTime, 1.05, 1.95, 0.19) : 0;
      const withdraw = backStep.step(jammed ? pace(haulTime, 1.94, 2.68, 0.16) : 0, now);
      armyBlocked = jammed && haulTime >= 2;
      const progress = wagonX - lane.x;
      const seat = wagonBrakeCm / 100;
      const catchBrake =
        smoothstep(progress, seat - 0.26, seat) * (1 - smoothstep(progress, seat, seat + 0.23));
      brake.visible = !!(day.wagonLatched || day.wagonBrake);
      collars.position.y = jammed
        ? -0.24 * (1 - smoothstep(progress, seat + 0.08, seat + 0.45))
        : 0;
      // Spring travel takes up the remaining clearance as the wheel recoils.
      const bite = jammed
        ? smoothstep(advance, 0, 0.26) * (0.86 + 0.14 * smoothstep(haulTime, 0.27, 0.69))
        : 0;
      brake.rotation.x = 0.73 * (1 - Math.max(catchBrake, bite));
      const u = Math.min(1, advance / 6);
      bend.getPoint(u, axle);
      const yaw = Math.atan2(1, 2.02 * u * (1 - u));
      const sample = Math.min(59, Math.floor(u * 60));
      const arc = lerp(path[sample], path[sample + 1], u * 60 - sample);
      supply.visible = driver.root.visible = jammed || haulTime < 27;
      const previousX = supply.position.x;
      put(supply, wagonX + advance, lane.z + axle.y, yaw, 0.5);
      rollSupply(wagonX - lane.x + arc + Math.max(0, advance - 6));

      // Walk back along the outside of the parked cart, then face the
      // handles before the guard waves us on. Keep both hands on the turn.
      const aside = day.stage === 'move' || (passing && day.wagonCm !== undefined);
      const shift = aside ? Math.min(now - (day.acceptedAt ?? day.began), 0.45 - clear) : 0;
      const side = pace(shift, 0, 1.25, 0.18);
      const front = pace(shift, 1.25, 3.4, 0.18);
      const marching = Math.abs(supply.position.x - previousX) > 0.0001;
      const returning = aside && clear > -3.3 && clear <= 0.86;
      // The driver races to keep his brake open. Walk beside the near wheel
      // and reach the striped lever exactly where the player's handles stick.
      const contest = brake.visible
        ? front * smoothstep(progress, 0, seat) * (1 - smoothstep(progress, seat, 3))
        : 0;
      const face = returning
        ? turnTo(
            turnTo(0, -Math.PI / 2, smoothstep(shift, 1, 1.5) * (1 - smoothstep(shift, 3, 3.75))),
            yaw,
            1 - smoothstep(shift, 0, 0.37),
          )
        : yaw +
          (Math.PI / 2) * smoothstep(shift, 0, 0.32) * (1 - smoothstep(shift, 1, 1.5)) -
          (Math.PI / 2) * smoothstep(shift, 3, 3.4);
      // Brace on the near rim as the shoe bites. Drive the pose from the
      // axle, not the input, so releasing the handles never resets the man.
      const urge = brake.visible
        ? smoothstep(progress, 0.82, seat) * (1 - smoothstep(progress, seat, seat + 0.43)) * front
        : 0;
      const plant = smoothstep(urge, 0.4, 1);
      const shove = jammed
        ? smoothstep(clear, 0.58, 0.86) * (1 - smoothstep(haulTime, 0.35, 0.61))
        : 0;
      const recoil = jammed
        ? smoothstep(haulTime, 0.43, 0.7) * (1 - smoothstep(haulTime, 0.72, 1.05))
        : 0;
      put(
        driver.root,
        supply.position.x -
          rearOffset * Math.sin(yaw) +
          front * (rearOffset + 1) -
          1.34 * contest +
          (seat - progress) * plant,
        supply.position.z -
          rearOffset * Math.cos(yaw) -
          1.59 * side -
          1.12 * stepOut -
          0.87 * withdraw +
          0.38 * contest -
          0.17 * plant,
        face - 0.89 * stepOut + 0.055 * withdraw,
      );
      const regrip = returning ? 1 - smoothstep(shift, 0, 0.34) : 0;
      for (const arm of [driver.hand, driver.otherHand]) {
        arm.rotation.set(0, 0, 0);
        arm.scale.setScalar(1);
      }
      driver.pose(
        t + elapsed,
        marching || backStep.moving || (shift > 0 && shift < 3.4) || (stepOut > 0 && stepOut < 1),
        1.26 * regrip + urge * 1.42,
        1.26 * regrip + urge * 1.14,
        0,
        1,
        1.55 * plant + 0.17 * shove - 0.84 * recoil,
        0,
        plant + 0.38 * shove,
        !!stepOut,
      );
      if (urge) {
        driver.watch(supply.position.x - 0.58, supply.position.z - 0.65, urge, 0.34);
        gripBrake(driver, urge);
        gripBrake(driver, plant, true);
      }
      if (side === 0 && !stepOut && protest < 1) holdWagon(driver, supply, rearGrip);
      if (protest) {
        driver.otherHand.rotation.x = lerp(
          driver.otherHand.rotation.x,
          -2.52 - 0.31 * stepOut,
          protest,
        );
        driver.hand.rotation.x = lerp(driver.hand.rotation.x, -1.38 + 0.86 * stepOut, protest);
        driver.otherHand.rotation.z -= 0.68 * protest;
        driver.hand.rotation.z += (0.68 - 0.38 * stepOut) * protest;
        driver.watch(post.x, post.z, protest);
      }
      if (walkable && driver.root.visible)
        grid?.supplyDriver(driver.root.position, ctx.commander.mounted, returning);
      // Keep moving beyond the checkpoint. Derive departure from the saved clock on reload.
      const departing = !traffic.parked;
      prisoner.x = street?.cage.x ?? traffic.prisonX;
      const spur = !street && traffic.precinct;
      prisoner.z = street?.cage.z ?? (spur ? spur.z : 0);
      // Rotate the seated prisoner and escort in the same frame as the axle.
      function roundGate(root: typeof cart | Group) {
        if (!spur || spur.z === 0) return;
        const angle = spur.yaw - Math.PI / 2;
        const dx = root.position.x - prisoner.x, dz = root.position.z;
        put(root, prisoner.x + dx * Math.cos(angle) + dz * Math.sin(angle),
          spur.z + dz * Math.cos(angle) - dx * Math.sin(angle), root.rotation.y + angle);
      }
      const refuse = smoothstep(traffic.millAge, 0, 0.33) - smoothstep(traffic.millAge, 1.18, 1.69);
      const grain = deliver(t, now, refuse);
      // The same outer sack leaves the cart on opposite sides of the bar.
      // Keep the pickup on the saved road clock, including after control returns.
      for (const order of ['watch', 'mill'] as const) {
        const porter = receivers[order];
        porter.root.visible = saved && grain.visible;
        if (!porter.root.visible) continue;
        const west = order === 'watch';
        const age = west ? traffic.watchAge - 4.75 : traffic.millAge - 5;
        const near = smoothstep(age, -1.9, 0);
        const away = smoothstep(age, 1.15, 3.65);
        const lift = smoothstep(age, 0, 0.64);
        const grip = smoothstep(age, -0.43, 0);
        const face = west ? Math.PI + 0.303 : 0;
        const yaw = turnTo(face, west ? -0.68 : -2.5, smoothstep(age, 0.56, 1.59));
        put(
          porter.root,
          west ? -232.1 + 0.397 * near - 1.7 * away : -224.09 - 1.65 * away,
          west ? 2.36 - 2.085 * near + 2.44 * away : -4.25 + 1.84 * near - 2.25 * away,
          yaw,
        );
        // Bend to take the weight, straighten before turning, then carry it close.
        const brace = grip * (1 - smoothstep(age, 0.04, 0.68));
        const settle = smoothstep(age, 0.48, 0.72) - smoothstep(age, 0.72, 1.13);
        const reach = grip * (1.23 + 0.52 * lift - 0.13 * settle);
        porter.root.rotation.order = 'YXZ';
        porter.root.rotation.x = 0.19 * brace + 0.065 * lift;
        porter.root.position.y -= 0.095 * brace;
        porter.pose(now, (near > 0 && near < 1) || (away > 0 && away < 1), reach, reach);
        grid?.civilians.push(porter.root.position);
        if (lift > 0) {
          const { sack } = crossingScene;
          handPoint(porter.hand, sackPalm).lerp(handPoint(porter.otherHand, otherPalm), 0.5);
          porter.root.localToWorld(sackPalm);
          sack.position.lerp(grain.worldToLocal(sackPalm), lift);
          sack.rotation.y = turnTo(0, yaw - grain.rotation.y, lift);
        }
      }
      // The two mill workers are here instead of making the kitchen delivery.
      // One holds the brake against the driver. The other claims the far side
      // of the bar, leaving the middle of the road open to Veyra.
      const standDown = guardWalk.step(jammed ? pace(haulTime, 3.5, 4.91, 0.18) : 0, now);
      if (headingToGate && !grain.visible) {
        // Come in behind the returning driver. Catch the lever while the
        // wheels are still moving, before the ratchet kicks the load back.
        const flank = brakeWalk.step(jammed ? pace(clear, -0.56, 0.9, 0.18) : 0, now);
        grainDriver.root.visible = true;
        put(grainDriver.root, brakeWalk.x(), brakeWalk.z(), 0);
        const hand = grainDriver.otherHand;
        hand.rotation.set(0, 0, 0);
        hand.scale.setScalar(1);
        holdBrake(grainDriver, now, brakeWalk.moving, flank, haulTime, advance, gripBrake);
        grainDriver.watch(driver.root.position.x, driver.root.position.z, flank);
        const porter = receivers.mill;
        porter.root.visible = true;
        porterWalk.step(jammed ? pace(haulTime, 0.3, 2.47, 0.23) : 0, now);
        const demand = jammed
          ? smoothstep(haulTime, 1.61, 2.16) - smoothstep(haulTime, 3.88, 4.71)
          : 0;
        put(porter.root, porterWalk.x(), porterWalk.z(), -1.6 * standDown);
        porter.pose(now + 0.58, porterWalk.moving, 2.38 * demand, 1.25 * demand);
        grid?.civilians.push(grainDriver.root.position, porter.root.position);
      }
      // Settle the crew into a standing pose at the brake, including on Continue.
      // A release order commits on the next whole tick, not the click frame.
      const waited = elapsed - traffic.age;
      const rest = smoothstep(waited, 0, 0.23) * (1 - smoothstep(traffic.age, 10, 10.23));
      const prisonAxle = prisoner.x - 16.2 * (1 - pace(t, 30.75, 40.8, 0.6));
      // Follow the free side of the street until the shafts clear the wedged cart.
      const clearanceZ = day.turn
        ? Math.max(0, day.turn.across + Math.abs(Math.sin(day.turn.yaw)) * 1.52 - 0.12)
        : 0;
      const detour = (x: number) =>
        -clearanceZ * (smoothstep(x, -268.2, -264) - smoothstep(x, -256, -252));
      const prisonHeading = street ? Math.PI / 2 : spur ? spur.yaw : Math.atan2(0.1, detour(prisonAxle + 0.05) - detour(prisonAxle - 0.05));
      // Close the grille before fastening the wrist chain to the rear bolt.
      // Pre-turn saves carry Marcus seated on the open rail.
      const chained = !!day.turn || !!aid;
      bars.visible = chained;
      sideRails.visible = !!street;
      const loading = street
        ? street.custody === 'bound'
          ? 1 - smoothstep(prisonAxle - street.marcus.x, 1.7, 2.6)
          : street.custody === 'aboard' && street.phase === 'follow'
            ? 1 - smoothstep(street.age, 0, 0.36)
            : 0
        : aid
        ? smoothstep(aid.restraint, 0.35, 0.56) - smoothstep(aid.restraint, 0.82, 0.97)
        : move(37, 38.1) - move(40, 41);
      cage.gate.rotation.x = -1.48 * loading;
      const unlocked = now - (day.unlockedAt ?? Infinity);
      const freed = day.unlockedAt !== undefined,
        stolen = now - (day.keyTakenAt ?? Infinity);
      const unbolt = smoothstep(unlocked, 0, 0.21);
      // Draw the bars straight up outside the rear posts, clear of both heads.
      cage.gate.position.y = 1.51 + 0.88 * smoothstep(unlocked, 0.22, 0.9);
      cage.bolt.position.x = -0.31 * (loading + unbolt);
      // Roll the existing handle home without moving the chain anchor.
      const securing = chained && !traded && released < 0;
      cage.bolt.rotation.x = securing ? -0.46 * (move(42, 42.13) - move(42.16, 42.32)) : 0;
      put(cart, prisonAxle, spur ? spur.z : street?.cage.z ?? detour(prisonAxle), prisonHeading, 0.5);
      marcus.root.visible = !traded;
      rollCart((spur ? spur.rolled : cart.position.x) + 268.2);
      put(
        puller.root,
        prisonAxle + 1.35 * Math.sin(prisonHeading),
        cart.position.z + 1.35 * Math.cos(prisonHeading),
        prisonHeading,
      );
      if (street) step(puller, puller.root.position.x, puller.root.position.z, prisonHeading);
      else puller.pose(t + elapsed, (t > 30.75 && t < 40.8) || (departing && elapsed > 0), 0, 0, 0, 1 - rest);
      puller.watch(-230, gateHalf, rest);
      holdWagon(puller, cart, shaftGrip);
      cart.visible = puller.root.visible = !working;
      if (walkable && !working) {
        grid?.civilians.push(puller.root.position);
        grid?.wagon(cart.position, cartContacts, ctx.commander.mounted, cart.rotation.y);
      }
      if (grid && walkable && securing && t >= 41.69 && t < 43.18) {
        // Cover the bolt during the reach and withdraw with the hand. Otherwise the gap
        // behind the wheel admits Veyra between the glove and the bolt.
        const cover = move(41.69, 42.12) - move(42.45, 43.18);
        cart.localToWorld(latchClearance.set(0.34, 0.78, -0.45 - 0.49 * cover));
        const dx = hero.x - latchClearance.x;
        const dz = hero.z - latchClearance.z;
        const gap = Math.hypot(dx, dz);
        if (gap < 0.67 && grid.player)
          grid.move(grid.player, Math.atan2(dx, dz), 0.671 - gap, 0.32, 0);
        grid.civilians.push(latchClearance);
      }
      const listed = now - (day.listedAt ?? Infinity);
      const receive = smoothstep(releaseAge, 0, 0.43);
      const signal = smoothstep(releaseAge, 1.46, 2.07) - smoothstep(releaseAge, 2.51, 3.2);
      const buyer = Math.atan2(hero.x - post.x, hero.z - post.z);
      const collect = receive - smoothstep(releaseAge, 0.83, 1.48);
      // The guard follows Helena through, then turns back and waves the supply wagon on.
      const follow = smoothstep(clear, -4.1, -2.7) - smoothstep(clear, -1.18, 0.14);
      const halt = smoothstep(clear, -4.3, -3.6) - smoothstep(clear, -0.54, 0.12);
      const beckon = smoothstep(clear, 0, 0.46) - smoothstep(clear, 0.64, 1.23);
      const refuseWagon = jammed
        ? smoothstep(haulTime, 1.02, 1.45) - smoothstep(haulTime, 2.17, 2.59)
        : 0;
      const watch = turnTo(turnTo(-2.1, -Math.PI, follow), buyer, collect);
      const outbound = Math.atan2(grain.position.x - post.x, grain.position.z - post.z);
      const faceCart = turnTo(turnTo(watch, 2.49, signal), outbound, refuse);
      const run = saved ? grainRun(day, now) : undefined;
      const guardApproach = run ? smoothstep(run.age, 2.6, 6.6) : 0;
      // Protection can resolve on either tick 5 or 6. Never jump into a retreat
      // that was already half over when the player arrived.
      const guardRecoil = run?.phase === 'protected' ? smoothstep(run.age, 6.1, 8.35) : 0;
      const guardSignal = run ? smoothstep(run.age, 3.7, 5.3) * (1 - smoothstep(run.age, 6.25, 7.6)) : 0;
      const escort = run ? smoothstep(run.age, 6.8, 9.65) : 0;
      const advanceGuard = guardApproach * (1-guardRecoil);
      const postX = guardWalk.x(), postZ = guardWalk.z();
      const goalX = run ? lerp(run.cover.x, run.landing.x + .83, escort) : postX;
      const goalZ = run ? lerp(run.cover.z, run.landing.z, escort) : postZ;
      if (pins[1]) pins[1].active = !standDown && !advanceGuard;
      put(
        jailer.root,
        lerp(postX, goalX, advanceGuard),
        lerp(postZ, goalZ, advanceGuard),
        turnTo(turnTo(turnTo(faceCart, -2.1, grasp), -2.52, standDown),
          Math.atan2(goalX-postX,goalZ-postZ), guardApproach),
      );
      if (standDown || advanceGuard) grid?.civilians.push(jailer.root.position);
      jailer.hand.rotation.set(0, 0, 0);
      jailer.hand.scale.setScalar(1);
      const checking = smoothstep(listed, 0, 0.42) - smoothstep(listed, 1.7, 2.1);
      jailer.pose(
        elapsed,
        guardWalk.moving || (advanceGuard > 0 && (guardApproach < 1 || guardRecoil > 0 || (escort > 0 && escort < 1))),
        1.1 + 0.34 * collect + 0.79 * halt + 0.92 * Math.sin(Math.PI * standDown),
        1.8 * guardSignal +
          1.55 * checking * (1 - receive) +
          1.44 * collect +
          2.04 * signal +
          2.49 * beckon +
          2.5 * refuse +
          2.28 * refuseWagon,
      );
      if (grasp > 0) {
        gate.localToWorld(gripTarget.set(0.315, 0, -0.34));
        jailer.root.worldToLocal(gripTarget).sub(jailer.hand.position);
        const reach = MathUtils.clamp(gripTarget.length() / gripLength, 0.92, 1.08);
        jailer.hand.scale.setScalar(lerp(1, reach, grasp));
        gripRotation.setFromUnitVectors(gripAxis, gripTarget.normalize());
        jailer.hand.quaternion.slerp(gripRotation, grasp);
      }
      if (guardSignal) jailer.watch(hero.x, hero.z, guardSignal);
      if (refuse) jailer.watch(grain.position.x, grain.position.z, refuse * (1 - grasp));
      if (follow > 0) jailer.watch(hx, hz, follow * (1 - grasp));
      if (beckon > 0 || refuseWagon > 0)
        jailer.watch(supply.position.x, supply.position.z, beckon + refuseWagon);
      provisions.visible = releaseAge >= 0.26 && releaseAge < 1.64;
      if (provisions.visible) {
        const tuck = smoothstep(releaseAge, 0.84, 1.64);
        handPoint(jailer.otherHand, provisions.position).lerp(
          handPoint(jailer.hand, palm),
          0.5 * (1 - tuck),
        );
        provisions.position.y += 0.09;
        provisions.position.lerp(belt, tuck);
        provisions.scale.setScalar(smoothstep(releaseAge, 0.26, 0.48) * (1 - tuck));
      }
      const march = pace(t, 22, 29),
        approach = move(30, 33),
        back = move(39.7, 43);
      const reach = approach - back;
      // Track the growing stroke with the brush tip, then clear the escort's path.
      const first = move(33.25, 33.92);
      const second = move(34.46, 35.13);
      const retreat = move(35.13, 36.5);
      const clearStep = move(35.95, 36.99);
      const paintX = doorX - 0.46 + (first - second) * 0.92;
      const paintY = 1.88 - 1.24 * (first - move(33.92, 34.46) + second);
      // Step beside the warning so the stroke stays on the street-facing side.
      const stanceX = Math.max(
        doorX - 0.55,
        paintX - 0.238 + 0.23 - 0.46 * (first - second) - 0.24 * (1 - retreat),
      );
      const across = stanceX + 0.238 - paintX;
      // Flex at mid-stroke instead of stepping back at full reach.
      const flex = 0.4 * (1.88 - paintY) * (paintY - 0.64);
      const depth = Math.sqrt(0.917 ** 2 - (paintY - 1.323) ** 2 - across ** 2 - flex);
      // Cross the street before reaching the shafts, passing inside Helena's shoulder.
      const wedgeCart = day.turn;
      const angle = Math.sin(wedgeCart?.yaw ?? 0);
      const axleZ = 1.85 - (wedgeCart?.across ?? 0);
      const width = 0.58 * Math.cos(wedgeCart?.yaw ?? 0);
      const top = axleZ + width + Math.max(1.55 * angle, -0.7 * angle);
      const bottom = axleZ - width - Math.max(-1.55 * angle, 0.7 * angle);
      const outside = !!wedgeCart && top > 2.17;
      if (t < 22 || t >= 29) officerLane = undefined;
      else
        officerLane ??=
          hero.x < -261.15 && wedgeCart && wedgeCart.travel > 1.41 && top < 1.61
            ? 'late'
            : hero.x > -261.15 && hero.x < -256.2 && hero.z > 2.21
              ? 'near'
              : 'early';
      const near = !outside && officerLane === 'near';
      const sideZ = outside
        ? Math.min(bottom - 0.4, 0.74)
        : near
          ? Math.max(1.95, top + 0.41)
          : 2.56;
      const angled = outside ? pace(t, 26.22, 29.4, 0.2) : pace(t, 26.99, 29, 0.22);
      const pathX = outside
        ? -265 + 7.41 * pace(t, 22, 26.42, 0.2) + 2.59 * angled
        : lerp(-265, officer.x, march);
      const strideStart = !outside && officerLane === 'late' ? 23.91 : 22;
      const strideEnd = outside
        ? angle > 0
          ? 24.74
          : 24.15
        : officerLane === 'late'
          ? 25.57
          : 23.97;
      const moveAside = pace(t, strideStart, strideEnd, outside ? 0.3 : 0.18);
      const approachZ = !wedgeCart
        ? lerp(1.05, officer.z, pace(t, 24.5, 28.5))
        : lerp(1.05, sideZ, moveAside) + (officer.z - sideZ) * angled;
      // Lead each change of direction with the shoulders. Face the family only after braking.
      const firstTurn = Math.atan2(sideZ - 1.05, 1.6 * (strideEnd - strideStart - 0.23));
      const secondTurn = Math.atan2(officer.z - sideZ, outside ? 2.59 : 2.65);
      const sidestep = !wedgeCart
        ? 0
        : firstTurn *
            (move(strideStart - 0.22, strideStart + 0.27) -
              move(strideEnd - 0.34, strideEnd + 0.17)) +
          secondTurn * (outside ? move(25.97, 26.52) : move(26.67, 27.23));
      const faceHouse = !wedgeCart
        ? move(27, 29)
        : outside
          ? move(29.14, 29.92)
          : move(28.63, 29.51);
      put(
        captain.root,
        lerp(pathX, stanceX - clearStep * 0.98, reach),
        lerp(approachZ, doorZ - depth - 0.01 * move(33.92, 34.46) - 1.14 * retreat, reach),
        lerp(Math.PI / 2 - sidestep, Math.PI, faceHouse) -
          Math.PI * reach +
          1.31 * clearStep * reach,
      );
      captain.hand.rotation.set(0, 0, 0);
      // Receive the wages with the free hand, stow them, then point the
      // brush at the kitchen. The saved tick also reconstructs the belt pouch.
      purse.visible = saved && !day.street?.traded && paidAge >= 0.24;
      if (!saved) {
        if (atDoor) grid?.civilians.push(captain.root.position);
        captainZ = officer.z;
        lastPaidAge = undefined;
        if (!aid) captain.pose(
          t,
          (march > 0 && t < (outside ? 29.4 : 29)) ||
            (reach > 0 && reach < 1) ||
            (retreat > 0 && clearStep < 1),
        );
      } else {
        const accept = smoothstep(paidAge, 0, 0.46) - smoothstep(paidAge, 0.84, 1.31);
        const order = smoothstep(paidAge, 1.31, 1.96) - smoothstep(paidAge, 2.2, 3.03);
        const face = Math.atan2(hero.x - officer.x, hero.z - officer.z);
        const door = Math.atan2(doorX - officer.x, doorZ - officer.z);
        const address = turnTo(Math.PI, face, accept);
        // Back up toward the chest to clear Helena's lane. Wait if the
        // player paid from behind, then finish the step at walking speed.
        const target = officer.z + 0.78 * smoothstep(paidAge, 2.25, 3.2);
        const dt = lastPaidAge === undefined ? Infinity : paidAge - lastPaidAge;
        const oldZ = captainZ;
        const span = (ctx.commander.mounted ? 1 : 0.67) ** 2 - (hero.x - officer.x) ** 2;
        // On Continue the player may already occupy the vacated spot.
        const restored = lastPaidAge === undefined && (target - hero.z) ** 2 >= span;
        const limit = !restored && span > 0 && hero.z > oldZ ? hero.z - Math.sqrt(span) : Infinity;
        captainZ = Math.max(oldZ, Math.min(target, limit, oldZ + dt * 1.3));
        lastPaidAge = paidAge;
        put(captain.root, officer.x, captainZ, turnTo(address, door, order));
        captain.pose(elapsed, captainZ > oldZ, accept * 1.52, order * 1.55);
        grid?.civilians.push(captain.root.position);
        if (purse.visible) {
          handPoint(captain.otherHand, purse.position).lerp(belt, smoothstep(paidAge, 0.87, 1.32));
          purse.scale.setScalar(smoothstep(paidAge, 0.24, 0.43));
        }
      }
      const painting = move(32.4, 33.25) - move(35.13, 35.55);
      const brush = captain.receivingArm!;
      brush.quaternion.identity();
      if (painting) {
        const hand = captain.hand;
        const turn = move(33.92, 34.46);
        // Lead with the elbow. Draw the wet bristles back before lifting them
        // across the door for the second cut, then let the wrist fall.
        stroke.set(
          paintX,
          floor(doorX, doorZ) + paintY,
          doorZ - 0.01 * turn - 0.56 * turn * (1 - turn),
        );
        captain.root.worldToLocal(stroke);
        brushStart.copy(brushRest).applyQuaternion(hand.quaternion);
        stroke.sub(hand.position);
        // A raked brush first meets the door on the outside rim.
        stroke.z -=
          0.068 * Math.hypot(stroke.x, stroke.y) - 0.05 * Math.max(0, 0.917 - stroke.length());
        stroke.lerp(brushStart, 1 - painting);
        const arc = 4 * painting * (1 - painting);
        stroke.x += 0.27 * arc;
        stroke.z += 0.09 * arc;
        const distance = stroke.length();
        const along =
          (distance * distance + elbowY * elbowY - brushLength * brushLength) / (2 * distance);
        const bend = Math.sqrt(Math.max(0, elbowY * elbowY - along * along));
        stroke.normalize();
        // Start perpendicular to the lowered brush and swing the elbow out.
        const lift = smoothstep(painting, 0, 0.4);
        elbowTarget.set(0, -0.083, -0.913).applyQuaternion(hand.quaternion);
        elbowTarget.x += lift;
        elbowTarget.y -= 0.36 * lift;
        elbowTarget.z += 0.75 * lift;
        elbowTarget
          .addScaledVector(stroke, -elbowTarget.dot(stroke))
          .normalize()
          .multiplyScalar(bend)
          .addScaledVector(stroke, along);
        hand.quaternion.setFromUnitVectors(upperAxis, elbowTarget.normalize());
        stroke
          .multiplyScalar(distance)
          .applyQuaternion(brushRotation.copy(hand.quaternion).invert())
          .sub(brush.position);
        brush.quaternion.setFromUnitVectors(brushAxis, stroke.normalize());
      }
      // Veyra can leave the kitchen early. Stop at her shoulder if she
      // already occupies the greeting spot against the payroll wagon.
      if (t < 9.64 || t >= 34.6) greetingStop = undefined;
      const greetingPath = marcusApproach(t);
      if (
        walkable &&
        t >= 9.64 &&
        t < 11 &&
        greetingStop === undefined &&
        Math.hypot(greetingPath.x - hero.x, greetingPath.z - hero.z) < 0.76
      )
        greetingStop = { at: t, x: hero.x, z: hero.z };
      const greet = greetingStop === undefined ? greetingPath : marcusApproach(t, greetingStop),
        stop = move(33.12, 34.6),
        arrest = move(38, 42),
        sit = move(41, 42);
      // Marcus sees the approaching officer first, raises a warning hand,
      // then turns his shoulders and feet to follow him to the kitchen.
      const warn = move(23.54, 24.36) - move(26.46, 27.55);
      const pivot = 0.64 * move(26.47, 29.31) + 0.44 * move(30.05, 32.89);
      // Walk west of the parked wages before turning toward the prison rail.
      const taking = securing && t >= 37.78 && t < 42;
      const aislePoint = taking ? arrestAisle(t, prisoner.x) : undefined;
      const mx = lerp(lerp(greet.x, protestX, stop), prisoner.x, move(38, 41));
      const mz = lerp(lerp(greet.z, protestZ, stop), 0, arrest);
      // The same rear post and wrist chain carry through into payroll.
      put(
        marcus.root,
        aislePoint ? aislePoint.x : mx - 1.2 * move(38, 41) + (chained ? 0.1 : 0.52) * sit,
        aislePoint
          ? aislePoint.z
          : mz + (chained ? 0.35 * sit : -0.3 * (move(39, 40.96) - move(40.96, 42))),
        greet.yaw +
          pivot +
          2.8 * move(36.78, 37.91) +
          (taking
            ? 0.72 * move(39.32, 39.87) - 1.46 * move(40.07, 40.81)
            : (Math.PI * (chained ? 0.5 : 1.5) - 2.31) * move(39.9, 41)),
        chained ? 0 : 0.64 * move(40.89, 41.75),
      );
      const guideAge = (crew?.crewTicks ?? 0) / 60;
      const marketCrew =
        crew && freed && day.coveredAt !== undefined ? yardCrew(guideAge) : undefined;
      const runner =
        marketCrew && crew?.crewTicks !== undefined
          ? marketCrew.marcus
          : freed
            ? escapePosition(day, now)
            : undefined;
      witness.root.visible = !!marketCrew;
      const lot = crew?.coverLot === undefined ? undefined : yardLots[crew.coverLot];
      const damage = lot && loaderPost(lot);
      const damageAge = (crew?.coverTicks ?? 0) / 60;
      if (marketCrew && runner) {
        const worker = marketCrew.porter;
        const halted = crew?.crewStopped;
        const restAngle = Math.atan2(worker.x - runner.x, worker.z - runner.z);
        const ready = smoothstep(unlocked, 10.39, 11.02) * (1 - smoothstep(guideAge, 0.48, 0.87));
        runner.yaw = turnTo(runner.yaw, restAngle, ready);
        runner.yaw = turnTo(runner.yaw, Math.PI, smoothstep(guideAge, 14.02, 14.71));
        let angle = turnTo(worker.yaw, restAngle + Math.PI, 1 - smoothstep(guideAge, 0.78, 1.43));
        angle = turnTo(angle, Math.PI, smoothstep(guideAge, 14.36, 14.96));
        if (halted) runner.walking = false;
        put(witness.root, worker.x, worker.z, angle);
        witness.pose(now, worker.walking && !halted, 0, 0, 0, 1, 0, 0, 0, true);
        answerMarcus(witness, damage ? damageAge : guideAge, damage ?? runner, !!damage);
        if (walkable) grid?.civilians.push(witness.root.position);
      }
      if (runner) {
        marcus.root.visible = true;
        put(
          marcus.root,
          runner.x,
          runner.z,
          turnTo(Math.PI / 2, runner.yaw, smoothstep(unlocked, 0.4, 0.9)),
        );
      } else if (stolen >= 0) {
        const ease =
          smoothstep(stolen, 0, 0.35) *
          (1 - smoothstep(now - (day.clearedAt ?? Infinity), 0, 0.75));
        const p = marcus.root.position;
        if (ease > 0)
          put(
            marcus.root,
            p.x - 0.1 * ease,
            p.z + 0.23 * ease,
            turnTo(marcus.root.rotation.y, Math.PI / 2, ease),
          );
      }
      if (!aid && released < 0 && transfer < 0)
        marcus.pose(
          t + elapsed,
          runner
            ? runner.walking
            : !!greet.stepping ||
                (t > 6.7 && t < 11 && greetingStop === undefined) ||
                (stop > 0 && stop < 1) ||
                taking ||
                (arrest > 0 && arrest < 1) ||
                (chained && t >= 45 && elapsed > 0 && departing && rest < 1),
          0.98 * warn + 1.74 * (move(34.4, 35.3) - move(37, 38)),
          greetingStop ? 0 : 0.84 * (move(10.5, 11) - move(11, 11.58)) +
            (introduction.passedHand ? 0 : 1.46 * (move(11, 11.58) - move(13.25, 13.94))),
          chained ? 0 : sit,
          1,
          0,
          securing && t >= 37.53 && t <= 39.95
            ? turnTo(0, Math.PI - marcus.root.rotation.y, move(37.53, 37.95) - move(39.55, 39.95))
            : 0,
          0,
          !!runner,
        );
      const hold = released < 0 ? move(37.05, 37.88) * (1 - smoothstep(unlocked, 0.19, 0.52)) : 0;
      if (!aid) marcus.detain(hold);
      if (marketCrew)
        callWitness(marcus, damage ? damageAge : guideAge, damage ?? marketCrew.porter, !!damage);
      if (runner && !runner.walking && day.coveredAt === undefined && released < 0)
        marcus.shelter(unlocked - 10.42);
      if (chained && released < 0 && (stolen >= 0 || rest > 0) && unlocked < 1.62) {
        // Draw both cuffs in while Veyra works the bolt. His hands stay
        // together until the chain comes away, then his elbows split.
        const ready = Math.max(rest, smoothstep(stolen, 0, 0.35));
        const pull = ready * (1 - smoothstep(unlocked, 0.19, 0.49));
        const part = smoothstep(unlocked, 0.19, 0.47) - smoothstep(unlocked, 0.54, 0.94);
        const drive = smoothstep(unlocked, 0.48, 0.9) - smoothstep(unlocked, 0.96, 1.62);
        const chest = upperArm.parent!;
        const lean = 0.24 * drive - 0.054 * pull;
        chest.rotation.x += lean;
        chest.position.z -= 0.71 * lean;
        chest.rotation.y -= 0.22 * part;
        const far = marcus.otherHand;
        upperArm.rotation.x += 0.34 * pull + 0.34 * part + 0.41 * drive;
        far.parent!.rotation.x += 0.34 * pull - 0.3 * part - 0.24 * drive;
        upperArm.rotation.z += 0.22 * part;
        far.parent!.rotation.z -= 0.18 * part;
        marcus.hand.rotation.x -= 0.54 * pull + 0.61 * part + 0.74 * drive;
        far.rotation.x -= 0.54 * pull + 0.94 * part + 0.85 * drive;
        marcus.hand.morphTargetInfluences![0] = 0.76 * pull + 0.55 * drive;
        far.morphTargetInfluences![0] = 0.76 * pull + 0.55 * drive;
      }
      flourBody = !aid && thief && day.street?.flour && day.stage === 'choice' ? body : undefined;
      if (!flourBody) flourPull = 0;
      if (aid && body) {
        if (street) streetCrew(street, body, aid, thief, costAge);
        else kitchenCrew(aid, body);
        if (walkable && grid) {
          for (const person of [helena, porters[0], receivers.watch])
            if (person.root.visible) grid.civilians.push(person.root.position);
        }
      } else if (body && thief && day.street) {
        // A trade is a second, deliberate handoff. A seizure already
        // happened during play, so restore the guard at his collection
        // post with the sack in his hands instead of replaying the lift.
        body.localToWorld(board.set(0, 0, 1.54));
        // First engage both hands, then clear the rim. At release continue
        // from that exact lift instead of returning the sack to the seat.
        const age = day.street.flour
          ? flourPull < 0.34
            ? lerp(-1.35, 0, flourPull / 0.34)
            : lerp(0, flourRelease, (flourPull - 0.34) / 0.66)
          : day.street.traded ? paidAge + flourRelease : 12;
        const walk = pace(age, 0.64, 0.94 + distance(board, collectionPost) / 1.18, 0.15);
        takeFlour(body, thief, lerp(board.x, collectionPost.x, walk),
          lerp(board.z, collectionPost.z, walk), age);
        if (age < -0.9) thief.watch(helena.root.position.x, helena.root.position.z, 0.84);
      }
      // The hidden street rig still supplies the wrist position to the payroll handoff.
      if ((securing || traded) && !runner) roundGate(marcus.root);
      wristLink.visible = street ? street.custody === 'aboard' : aid ? aid.restraint >= 0.97 : chained && marcus.root.visible && hold === 1 && sit > 0;
      if (wristLink.visible) {
        marcus.hand.localToWorld(wristLink.position.set(0, -0.22, 0.072));
        cart.localToWorld(linkEnd.set(cage.bolt.position.x, 0.787, -0.815)).sub(wristLink.position);
        wristLink.scale.z = linkEnd.length() * sit;
        wristLink.quaternion.setFromUnitVectors(linkForward, linkEnd.normalize());
      }
      restraint.visible = street ? street.custody === 'bound' || street.custody === 'aboard' : aid ? aid.restraint >= 0.17 : hold === 1;
      if (restraint.visible) {
        restraint.position
          .set(0, -0.517 - elbowY, 0.072)
          .applyQuaternion(marcus.hand.quaternion)
          .add(marcus.hand.position)
          .applyQuaternion(upperArm.quaternion)
          .add(upperArm.position);
        restraint.scale.x = restraint.position.x;
        restraint.position.x = 0;
      }
      // Lead the action with the eyes, then follow the prisoner as he is led away.
      if (t < 45) {
        const prisonerPos = marcus.root.position;
        const captainPos = captain.root.position;
        const turn = move(33.8, 35.2);
        // Lift her gaze from the loaf to Veyra as she offers it. A small
        // nod lands on Marcus's name before she looks back to set it down.
        const meet = move(3.05, 4.05) - move(7.12, 8.06);
        const nod = move(5.92, 6.2) - move(6.2, 6.62);
        const pitch = 0.4 * holding - 0.425 * meet + 0.064 * nod;
        helena.watch(hero.x, hero.z, (0.86 + 0.12 * meet) * (1 - move(9, 11)), pitch);
        // The eyes move first. Look at Marcus on his name, then back at
        // Veyra before she answers.
        const warn = move(5.33, 5.79) - move(6.42, 6.96);
        helena.watch(prisonerPos.x, prisonerPos.z, 0.76 * warn, pitch);
        if (check > 0) helena.watch(focus.x, focus.z, 0.91 * check, 0.014);
        if (t > 9.5 && t < 13.5) {
          // Look over the shoulder before pivoting. The empty hand trails behind.
          const lead = move(9.67, 10.64) - move(11.28, 12.56);
          const trail = move(10.08, 11.24) - move(11.35, 12.95);
          const left = helena.otherHand;
          left.parent!.parent!.rotation.y -= 0.22 * lead;
          left.parent!.rotation.x -= 0.21 * trail;
          left.rotation.x -= 0.32 * trail;
          left.morphTargetInfluences![0] = 0.64 * (move(9.5, 10.24) - move(11.79, 13.29));
          if (faces?.helena) faces.helena.rotation.y -= 0.41 * lead;
        }
        if (t > 15 && t < 25) {
          // Helena sees the flag first. She draws one hand to her collar,
          // then looks back down at the others while the hand drops.
          const flag = move(15.19, 15.88) - move(18.17, 19.31);
          const shock = move(15.48, 16.38) - move(19.51, 21.22);
          const arm = helena.hand;
          arm.parent!.parent!.rotation.y += 0.41 * (move(15.42, 16.27) - move(18.5, 19.65));
          arm.parent!.rotation.x -= 0.16 * shock;
          arm.rotation.set(
            lerp(arm.rotation.x, -2.03, shock),
            -0.52 * shock,
            arm.rotation.z,
            'YXZ',
          );
          arm.morphTargetInfluences![0] = 0.58 * (move(15.87, 16.66) - move(20.18, 21.47));
          if (faces?.helena) {
            faces.helena.rotation.x -= 0.36 * flag;
            faces.helena.rotation.y += 0.86 * flag;
          }
          // Marcus follows her gaze, braces his arms, then calls out.
          const look = move(18.42, 19.17) - move(22.43, 23.15);
          const brace = move(19.13, 19.79) - move(21.41, 23.41);
          marcus.watch(hoist.position.x, hoist.position.z, look, -0.32);
          upperArm.parent!.rotation.y -= 0.28 * brace;
          upperArm.rotation.z += 0.19 * brace;
          marcus.hand.rotation.x -= 0.45 * brace;
          marcus.otherHand.parent!.rotation.z -= 0.14 * brace;
          marcus.otherHand.rotation.x -= 0.27 * brace;
          marcus.hand.morphTargetInfluences![0] = 0.82 * (move(19.52, 20.32) - move(22.06, 23.93));
        }
        helena.watch(captainPos.x, captainPos.z, 0.87 * (move(24, 26) - turn));
        helena.watch(prisonerPos.x, prisonerPos.z, 0.9 * (turn - move(43, 45)), -0.15 * sit);
        if (t > 35 && t < 43) {
          // The guard steps between them. Pull back from his shoulder before
          // the notice pause, then recoil as he takes Marcus by the arm.
          const drawBack = move(35.24, 36.92) - move(37.3, 38.14);
          const flinch = move(37.5, 37.83) - move(37.83, 38.52);
          const catchBreath = move(37.55, 38.19) - move(39.85, 41.64);
          const arm = helena.hand;
          const shoulder = arm.parent!;
          const chest = shoulder.parent!;
          chest.rotation.x -= 0.1 * flinch;
          chest.position.z += 0.071 * flinch;
          shoulder.rotation.set(
            lerp(shoulder.rotation.x + 0.47 * drawBack, -0.59, catchBreath),
            0,
            lerp(shoulder.rotation.z + 0.18 * drawBack, 0.278, catchBreath),
          );
          arm.rotation.set(
            lerp(arm.rotation.x - 0.29 * drawBack, -1.71, catchBreath),
            -0.74 * catchBreath,
            lerp(arm.rotation.z, -0.102, catchBreath),
            'YXZ',
          );
          arm.morphTargetInfluences![0] = 0.24 * drawBack + 0.49 * catchBreath;
          helena.watch(hero.x, hero.z, 0.97 * (move(39.11, 39.73) - move(40.64, 41.45)));
        }

        const claspDip = move(11.1, 11.37) - move(11.7, 12.08);
        marcus.watch(hero.x, hero.z, 0.88 * (move(8, 9) - move(14, 15)), 0.23 * claspDip);
        upperArm.parent!.rotation.y += 0.34 * (move(26.15, 28.85) - move(30, 32.5));
        marcus.watch(captainPos.x, captainPos.z, 0.95 * (move(22.84, 23.56) - move(37, 38)));
        captain.watch(prisonerPos.x, prisonerPos.z, 0.82 * (move(35, 36) - move(41, 44)));
      }
      if (released < 0 && sit > 0) {
        const warned = smoothstep(stolen, 0, 0.24);
        const glance = smoothstep(unlocked, 0.03, 0.72);
        marcus.watch(hx, hz, 0.8 * sit * (1 - warned), 0.18);
        marcus.watch(
          hero.x,
          hero.z,
          lerp(rest, 1, warned) * (1 - smoothstep(unlocked, 0.73, 0.86)),
          lerp(0.02, 0.29, warned),
        );
        if (glance > 0 && unlocked < 1.13) {
          // Look down the open side before the first running step.
          const p = marcus.root.position;
          marcus.watch(p.x, p.z + 1, glance * (1 - smoothstep(unlocked, 0.86, 1.13)), -0.14);
        }
      }
      payKey.visible = t >= 12.1 && t < 14.77;
      if (t >= 11.7 && t < 15.4) {
        const hide = move(13.83, 14.8);
        marcus.root.localToWorld(clasp.set(-0.15 + 0.13 * hide, 1.26 - 0.15 * hide, 0.46 - 0.3 * hide));
        bendTo(marcus.otherHand, move(11.7, 12.4) - move(14.83, 15.4));
        marcus.otherHand.getWorldQuaternion(payKey.quaternion).invert();
        payKey.rotateY(0.5);
      }
      // Follow the animated wrist through the brief handshake, retaining the
      // authored gesture when the player rig is unavailable or out of reach.
      if (!greetingStop && !introduction.passedHand && t > 11.32 && t < 13.57) {
        findHand();
        if (veyraHand) {
          veyraHand.getWorldPosition(clasp);
          // Aim for the far side of the palm. The bone origin is in Veyra's wrist.
          clasp.x += 0.012;
          const roll: number = veyraHand.userData.claspRoll ?? 0;
          const sin = Math.sin(roll);
          // Turn the offset about her wrist too. His thumb clears the heel
          // of her palm, then settles back against it as he takes the weight.
          const pad = 0.04 - (0.02 - 0.006 * move(12.2, 12.48)) * sin;
          const cos = Math.cos(roll);
          clasp.y += 0.016 * cos - pad * sin;
          clasp.z += pad * cos + 0.016 * sin;
          const forearm = marcus.hand;
          const upper = forearm.parent!;
          // Solve the elbow in shoulder space. Bend down towards the ground,
          // then aim the palm at Veyra without stretching either segment.
          upper.parent!.worldToLocal(clasp);
          clasp.sub(upper.position);
          const distance = clasp.length();
          if (distance > 0.18 && distance < 0.88) {
            const blend =
              (move(11.32, 11.66) - move(13.18, 13.57)) * (1 - smoothstep(distance, 0.76, 0.88));
            const reach = Math.min(distance, 0.642);
            const along = (reach * reach + elbowY * elbowY - 0.34 * 0.34) / (2 * reach);
            const drop = Math.sqrt(Math.max(0, elbowY * elbowY - along * along));
            clasp.normalize();
            elbowTarget
              .copy(down)
              .addScaledVector(clasp, clasp.y)
              .normalize()
              .multiplyScalar(drop)
              .addScaledVector(clasp, along);
            upper.quaternion.slerp(
              claspRotation.setFromUnitVectors(upperAxis, elbowTarget.normalize()),
              blend,
            );
            clasp
              .multiplyScalar(distance)
              .applyQuaternion(claspRotation.copy(upper.quaternion).invert())
              .sub(forearm.position);
            forearm.quaternion.slerp(
              claspRotation.setFromUnitVectors(palmAxis, clasp.normalize()),
              blend,
            );
            forearm.rotateOnAxis(palmAxis, -roll * blend);
            // Clear her fingers on approach and as he lets go.
            forearm.rotateZ(
              0.061 * (move(11.32, 11.44) - move(11.46, 11.6)) +
                0.015 * (move(13.19, 13.35) - move(13.43, 13.57)),
            );
          }
        }
      }
      if (!greetingStop && t > 10.5 && t < 15.18) {
        // Pivot around the reaching shoulder after solving the clasp. Undo the
        // same turn at the upper arm so the full hand transform stays fixed.
        const chest = upperArm.parent!;
        const lean = move(10.5, 11.6) - move(13.05, 14.24);
        const nod = move(11.14, 11.59) - move(11.59, 12.26);
        const settle = move(11.68, 12.54) - move(13.74, 15.18);
        shoulder.copy(upperArm.position).applyQuaternion(chest.quaternion);
        shoulderRotation.copy(chest.quaternion);
        chest.rotation.y -= 0.17 * lean;
        chest.rotation.z -= 0.058 * lean;
        chest.position.add(shoulder);
        chest.position.sub(shoulder.copy(upperArm.position).applyQuaternion(chest.quaternion));
        shoulderRotation.premultiply(claspRotation.copy(chest.quaternion).invert());
        upperArm.quaternion.premultiply(shoulderRotation);
        if (faces?.marcus) {
          faces.marcus.rotation.y += 0.13 * lean;
          faces.marcus.rotation.x += 0.15 * nod - 0.055 * settle;
        }
        // Catch the weight with the free arm, then soften the fingers as
        // the forearm comes back. Each joint follows the shoulder in turn.
        const free = marcus.otherHand;
        const sweep = move(10.61, 11.42) - move(12.78, 13.87);
        const bend = move(10.86, 11.84) - move(13.26, 14.42);
        free.parent!.rotation.x += 0.36 * sweep;
        free.parent!.rotation.z -= 0.095 * sweep;
        free.rotation.x -= 0.42 * bend;
        free.morphTargetInfluences![0] = 0.74 * (move(11.1, 12.02) - move(13.59, 14.77));
        // Spread for the catch, close from the knuckles, then release
        // before drawing the forearm back.
        const take = move(11.54, 11.86) - move(13.03, 13.36);
        const open = move(11.16, 11.39) - move(13.46, 13.72);
        marcus.hand.morphTargetInfluences![1] = take;
        marcus.hand.morphTargetInfluences![0] =
          -0.74 * open +
          0.48 * take -
          0.27 * (move(13.21, 13.38) - move(13.46, 13.59)) +
          0.64 * (move(13.57, 13.98) - move(14, 14.79));
      }
      // Release is possible only after the prison cart has cleared the street.
      if (released >= 0) {
        const progress = Math.min(1, released / returnSeconds);
        if (day.street?.free) {
          // He left on the kitchen side. Take the outside lane past the wagons.
          friend.x = lerp(-256.25, homecoming.x, Math.min(1, progress / 0.8));
          friend.z = lerp(3, 4.32, smoothstep(progress, 0, 0.08))
            + (homecoming.z - 4.32) * smoothstep(progress, 0.8, 1);
        } else {
          friend.x = lerp(traffic.prisonX - 1.1, homecoming.x, progress);
          friend.z = lerp(-0.86, homecoming.z, smoothstep(progress, 0.974, 1));
        }
        const arrived = released - returnSeconds;
        if (day.street?.free) marcus.detain(0);
        const wave = smoothstep(arrived, -0.2, 0.33) - smoothstep(arrived, 1.67, 2.03);
        const look = Math.atan2(hero.x - friend.x, hero.z - friend.z);
        marcus.root.visible = true;
        const thanks = smoothstep(arrived, 2.03, 2.6) - smoothstep(arrived, 3.7, 4.42);
        put(marcus.root, friend.x, friend.z, turnTo(day.street?.free ? (progress < 0.8 ? 1.57 : Math.PI) : -1.57, look, smoothstep(arrived, -0.25, 0.25)));
        marcus.pose(
          now * 1.33,
          progress < 1,
          0,
          wave * (2.55 + 0.36 * Math.sin(arrived * 10)) + 1.42 * thanks,
        );
        grid?.civilians.push(marcus.root.position);
      }
      if (!aid) for (const [i, g] of guards.entries()) {
        g.root.visible = !traded || i !== 0;
        const intercept = pace(t, 32.9 + i * 0.25, 37.8),
          s = i * 2 - 1;
        const column = pace(t, 23.5 + i * 0.6, 31.5);
        // The rear escort answers the kitchen whistle. If he is already
        // alongside the family, clear their feet before changing lanes.
        const whistle = i === 1 ? day.decoyAt : undefined;
        const age = t - (whistle ?? Infinity);
        const answer = smoothstep(age, 0, 0.24) * (1 - smoothstep(age, 1.12, 1.75));
        const laneChange =
          whistle === undefined
            ? 0
            : whistle <= 28.3
              ? pace(age, 0, 1.34, 0.2)
              : pace(t, 31.24, 33.05);
        const diverted = laneChange * (1 - smoothstep(intercept, 0, 0.85));
        // Pass inside Helena's shoulder before rounding the family.
        const lateral = 1.4 + 0.5 * smoothstep(-266 + 11.5 * column, -258.5, -257.35);
        const cross =
          whistle !== undefined && whistle > 28.3 ? move(31.2, 31.61) - move(32.75, 33.21) : 0;
        const grip = move(37.49, 37.96) - move(39.1, 39.36);
        // File behind the axle before control returns, leaving both shoulders
        // clear of the player and the supply wagon all the way through the gate.
        const board = pace(t, 38 + i * 0.24, 42 + i * 0.24);
        const fallBack = pace(t, 42 + i * 0.24, i ? 44.35 : 44.9);
        const trail = i ? 0.94 : 1.46;
        const turnBack = move(41.4, 42.2) - move(43.6, 45);
        // The first escort closes the window on the side where Veyra was
        // spotted. File in at the parked supply cart and before oncoming grain.
        const flank =
          whistle !== undefined
            ? 1
            : !i && leaving && day.decoyAt === undefined
              ? (day.guardedSide ?? 0)
              : 0;
        const spotted = now - (day.trailedAt ?? Infinity);
        const standDown =
          smoothstep(now - (day.blockedAt ?? Infinity), 0, 0.8) -
          smoothstep(now - (day.clearedAt ?? Infinity), 0, 0.8);
        const onFlank = whistle !== undefined ? pace(t, 42.3, 45) : smoothstep(spotted, 1, 2.2);
        const screen =
          flank * onFlank * (1 - standDown) * (1 - smoothstep(traffic.age, 14.1, 15.15));
        const shoulder =
          flank < 0
            ? 1 - 0.62 * (smoothstep(traffic.age, 8.25, 9.55) - smoothstep(traffic.age, 11.6, 12.7))
            : 1;
        // Challenge the rider at arm’s length. The escort must not step
        // through a player already occupying the guarded wheel.
        const keep = ctx.commander.mounted ? 1 : 0.67;
        const beside = 1 - smoothstep(Math.abs(hero.x - prisoner.x + guardTrail[i]), 1.75, 3.15);
        const room =
          Math.max(0, flank * hero.z - keep) / 1.05 + smoothstep(-flank * hero.z, 0, keep);
        const stepOut = screen * Math.min(shoulder, lerp(1, Math.min(1, room), beside));
        put(
          g.root,
          lerp(-266 + 11.5 * column, protestX, intercept) +
            (i ? 1.1 : 0.13) * Math.sin(Math.PI * intercept) +
            (prisoner.x - protestX - trail) * board -
            (guardTrail[i] - trail) * fallBack +
            (i ? 0.44 * diverted : 0.72 * Math.abs(stepOut)),
          detour(-266 + 11.5 * column) * (1 - intercept) +
            lerp(0.54 + s * 0.46, protestZ + s * 0.81, intercept) -
            (protestZ - s * 0.34) * board -
            s * 1.15 * pace(t, 42.85, 45) +
            stepOut * 1.05 +
            lateral * diverted,
          Math.PI / 2 +
            s * (1.35 * (move(35, 37.7) - move(39, 42)) + Math.PI * turnBack) -
            0.67 * screen -
            Math.max(0.93 * answer, 1.33 * cross),
        );
        // Split at the parked payroll wagon. The west guard must not sweep
        // Veyra out of the space at its rear while closing on Marcus.
        const rounding = securing && t > 28.4 && t < 37.86;
        if (rounding) {
          const blend = move(28.4, 29.94);
          const eastSide = i && whistle === undefined;
          const turn = eastSide ? 32.96 : i ? 30.8 : 30.25;
          const across = pace(t, turn - 0.41, eastSide ? 35.89 : 35.55);
          const startX = eastSide ? -252.03 : i ? -256.08 : -256.52;
          const startZ = eastSide ? -0.04 : i ? 0.17 + lateral * laneChange : -0.75;
          const endZ = i ? 5.29 : 4.09;
          const x =
            lerp(-266, startX, pace(t, 23.5 + i * 0.6, turn)) +
            (i ? (-255.28 - startX) * pace(t, eastSide ? 35.52 : 35.17, 37.86) : 0);
          const z = lerp(startZ, endZ, across);
          const yaw =
            (Math.PI / 2) *
            (1 - move(turn - 0.5, turn + 0.18) + (i ? (eastSide ? -1 : 1) * move(35.36, 36.1) : 0));
          put(
            g.root,
            lerp(g.root.position.x, x, blend),
            lerp(g.root.position.z, z, blend),
            turnTo(g.root.rotation.y, yaw, blend),
          );
        }
        // Close on the sleeves, then part at the wagon without overtaking
        // Marcus while his wrists are still in the guards' reach.
        const joining = move(securing ? 37.15 : 34.92, 37.86);
        const fasten = !i && securing && hold === 1;
        const latchX = prisoner.x - 1.13,
          latchZ = -1.02;
        const separate = 39.1,
          arrive = 42 + i * 0.24;
        if (joining > 0 && t < arrive) {
          const heading = 2.31;
          const startPoint =
            securing && t >= separate ? arrestAisle(separate, prisoner.x) : undefined;
          const side = -s * 0.821,
            behind = 0.313;
          const leave = pace(separate, separate - 0.3, arrive);
          const aisle = Math.max(0, pace(t, separate - 0.3, arrive) - leave) / (1 - leave);
          const x =
            t < separate
              ? marcus.root.position.x
              : startPoint
                ? startPoint.x
                : lerp(protestX, prisoner.x - 1.2, smoothstep(separate, 38, 41));
          const z =
            t < separate
              ? marcus.root.position.z
              : startPoint
                ? startPoint.z
                : protestZ * (1 - smoothstep(separate, 38, 42));
          const pickupX = x + side * Math.cos(heading) - behind * Math.sin(heading);
          const pickupZ = z - side * Math.sin(heading) - behind * Math.cos(heading);
          if (securing && t >= separate) {
            if (i) {
              g.root.position.x = lerp(
                lerp(pickupX, -255.86, pace(t, separate, 40.16)),
                prisoner.x - guardTrail[i],
                pace(t, 41.03, arrive),
              );
              g.root.position.z = lerp(pickupZ, 0.1, pace(t, separate, arrive));
            } else {
              // Curve around the rear rail, leaving room for a player caught
              // between Marcus and the wagon before stepping up to the bolt.
              // Blend the velocities of both legs over the corner.
              const ramp = 0.13;
              const start = separate - ramp;
              const left = pace(separate, start, arrive, ramp);
              const u = (pace(t, start, arrive, ramp) - left) / (1 - left);
              const bend = (Math.max(0, u - 0.31) ** 2 - Math.max(0, u - 0.59) ** 2) / 0.56;
              const before = (u - bend) / 0.45;
              const after = bend / 0.55;
              g.root.position.x = lerp(pickupX, -255.9, before) + (latchX + 255.9) * after;
              g.root.position.z = lerp(pickupZ, -0.09, before) + (latchZ + 0.09) * after;
            }
          } else {
            g.root.position.x = lerp(
              g.root.position.x,
              lerp(pickupX, prisoner.x - trail, aisle),
              joining,
            );
            g.root.position.z = lerp(g.root.position.z, lerp(pickupZ, s * 1.15, aisle), joining);
          }
          g.root.position.y = floor(g.root.position.x, g.root.position.z);
          g.root.rotation.y = turnTo(
            g.root.rotation.y,
            heading + s * 0.94,
            joining - move(separate, 41.4),
          );
        }
        if (i && securing && t >= arrive && t < 45) {
          const p = g.root.position;
          p.x = prisoner.x - guardTrail[i];
          p.z = 0.1 * (1 - fallBack);
          p.y = floor(p.x, p.z);
        }
        // Step in to seat Marcus's chain on the existing brass latch, then
        // withdraw the hand before turning back to the street.
        const fastening = fasten && t > 40.52 && t < 43.14;
        const reachBolt = fastening ? move(41.51, 42) - move(42.34, 42.82) : 0;
        const planted = fastening ? move(41.8, 42) - move(42.35, 43.11) : 0;
        if (fastening) {
          if (t >= arrive) {
            const p = g.root.position;
            p.x = lerp(p.x, latchX, planted);
            p.z = lerp(p.z, latchZ, planted);
            p.y = floor(p.x, p.z);
          }
          g.root.rotation.y = turnTo(
            g.root.rotation.y,
            2.01,
            move(40.75, 41.85) - move(42.34, 43.14),
          );
        }
        // The rear scout steps down the empty side to check the blocked grain lane.
        // The guard at the hook turns away only after the key has left his belt.
        let roadStride: boolean | undefined;
        if (
          day.turn &&
          (day.stage === 'lead' || day.stage === 'follow') &&
          day.blockedAt !== undefined
        ) {
          const part =
            smoothstep(now - day.began, 10, 10.9) *
            (1 - smoothstep(now - (day.clearedAt ?? Infinity), 0, 0.85));
          if (i && part > 0) {
            const p = g.root.position;
            put(g.root, p.x, p.z - 1.36 * part, turnTo(g.root.rotation.y, 2.5, part));
            roadStride = part < 1;
          } else if (!i && freed) {
            const chase = chasingGuard(day, now);
            put(
              g.root,
              chase.x,
              chase.z,
              turnTo(Math.PI / 2, chase.yaw, smoothstep(unlocked, 0.1, 0.68)),
            );
            g.root.visible = true;
            roadStride = chase.walking;
          } else if (!i && part > 0) {
            const back = part * smoothstep(stolen, 0.5, 1.14);
            const p = g.root.position;
            put(
              g.root,
              p.x - 0.51 * back,
              p.z - 0.52 * back,
              turnTo(g.root.rotation.y, Math.PI / 2, part),
            );
            roadStride = back > 0 && back < 1;
          }
        }
        if (!freed) roundGate(g.root);
        // Escort moves to the seal handoff on the west side as the van parks.
        if (!i && spur && !freed && traffic.untilIntake < 3) {
          const post = smoothstep(3 - traffic.untilIntake, 0, 3);
          const p = g.root.position;
          put(
            g.root,
            lerp(p.x, districtX - 215.15, post),
            lerp(p.z, districtZ - 12 + traffic.untilIntake * 1.76, post),
            turnTo(g.root.rotation.y, Math.PI / 2, post),
          );
        }
        g.pose(
          t + elapsed + i * 0.35,
          roadStride ??
            (rounding ||
              (column > 0 && column < 1) ||
              (laneChange > 0 && laneChange < 1) ||
              (intercept > 0 && intercept < 1) ||
              taking ||
              (arrest > 0 && arrest < 1) ||
              (t >= 42 && t < 45) ||
              (elapsed > 0 && departing)),
          0,
          0,
          0,
          (roadStride || (!i && freed) ? 1 : 1 - rest) * (1 - planted),
          0,
          securing && t >= 37.53 && t <= 42.87
            ? turnTo(
                0,
                (i ? 3.1 : 2.94 - 1.05 * move(39.86, 40.89)) - g.root.rotation.y,
                move(37.53, 37.95) - (i ? move(41.98, 42.87) : move(41, 41.57)),
              )
            : 0,
          0,
          !i && freed,
        );
        const formed = move(i ? 43.95 : 44.35, 45);
        const signal = formed * (1 - smoothstep(elapsed, i ? 0.16 : 0.05, i ? 0.96 : 0.55));
        // Ease into the original arrest pose before reaching for the prisoner.
        const free = 1 - move(36.1, 36.6) + move(42, 42.5);
        // The guard misses the runner and searches the last open corner.
        // Never keep tracking Marcus through the wall or after a screen.
        const lost = !i && runner && day.coveredAt === undefined;
        const search = lost
          ? smoothstep(unlocked, 3.75, 4.56) - smoothstep(unlocked, 8.2, 9.03)
          : 0;
        const checked = !i && runner && day.coveredAt !== undefined ? now - day.coveredAt : -1;
        g.escort(
          i === 1,
          formed,
          signal,
          free * (1 - rest),
          search,
          checked,
          !i && runner ? hero : undefined,
        );
        const hand = i ? g.hand : g.otherHand;
        hand.rotation.y = 0;
        if (grip > 0) {
          // Let the moving shoulder follow the sleeve, keeping the arm rigid in length.
          const sleeve = (i ? marcus.otherHand : marcus.hand).parent!;
          sleeve.localToWorld(gripTarget.set(-s * 0.133, -0.147, -0.025));
          g.root.worldToLocal(gripTarget).sub(hand.position);
          const reach = gripTarget.length() - gripLength;
          hand.position.addScaledVector(
            gripTarget.normalize(),
            MathUtils.clamp(reach, -0.043, 0.049) * grip,
          );
          gripRotation.setFromUnitVectors(gripAxis, gripTarget);
          hand.quaternion.slerp(gripRotation, grip);
        }
        if (fastening && t < 42) {
          const swing = 1 - move(40.9, 41.35);
          hand.rotation.x *= swing;
          hand.rotation.z *= swing;
        }
        if (reachBolt > 0) {
          cage.bolt.localToWorld(gripTarget.set(0.21, 0.08, 0));
          g.watch(gripTarget.x, gripTarget.z, reachBolt, 0.16);
          const lift = 1 - move(41.7, 42);
          gripTarget.z -= 0.5 * lift;
          gripTarget.y -= 0.68 * lift;
          g.root.worldToLocal(gripTarget).sub(hand.position);
          const reach = gripTarget.length() - gripLength;
          hand.position.addScaledVector(
            gripTarget.normalize(),
            MathUtils.clamp(reach, -0.043, 0.043) * reachBolt,
          );
          gripRotation.setFromUnitVectors(gripAxis, gripTarget);
          hand.quaternion.slerp(gripRotation, reachBolt);
          if (hand.morphTargetInfluences) hand.morphTargetInfluences[0] *= 1 - reachBolt;
        }
        if (answer) {
          g.hand.rotation.x = lerp(g.hand.rotation.x, -2.42, answer);
          g.hand.rotation.z += 0.44 * answer;
          g.watch(doorX, doorZ, answer);
        }
        g.watch(hero.x, hero.z, i ? formed * 0.9 : rest * 0.86);
        if (!i) g.watch(mx, mz, formed * (1 - rest), -0.13);
        if (lost) {
          const reach = smoothstep(unlocked, 3.75, 4.26) - smoothstep(unlocked, 4.74, 5.34);
          hand.rotation.z -= 0.95 * reach;
          hand.rotation.x = lerp(hand.rotation.x, -1.3, reach);
          const scan = smoothstep(unlocked, 7.24, 7.72) - smoothstep(unlocked, 7.85, 8.48);
          g.watch(
            runner.x,
            Math.min(4.05, runner.z),
            smoothstep(unlocked, 3.62, 4.22) - smoothstep(unlocked, 8.39, 9.12),
            0.12 * scan,
          );
        }
        if (screen) {
          const arm = screen > 0 ? g.hand : g.otherHand;
          arm.rotation.x = lerp(arm.rotation.x, -1.32, Math.abs(screen));
          g.watch(hero.x, hero.z, Math.abs(screen));
        }
        // Ward off a frontal reach with the free arm. The belt and the
        // escort's stance stay put so Veyra can still circle behind him.
        const refusal = now - refusedAt;
        if (!i && !traded && stolen < 0 && refusal >= 0 && refusal < 0.94) {
          const ward = smoothstep(refusal, 0, 0.16) - smoothstep(refusal, 0.38, 0.79);
          g.hand.rotation.x = lerp(g.hand.rotation.x, -1.52, ward);
          if (g.hand.morphTargetInfluences)
            g.hand.morphTargetInfluences[0] = lerp(g.hand.morphTargetInfluences[0], 0.28, ward);
          g.watch(hero.x, hero.z, smoothstep(refusal, 0, 0.1) - smoothstep(refusal, 0.52, 0.94));
        }
        g.watch(mx, mz, 0.76 * (move(33 + i * 0.4, 36) - move(38, 40)));
      }
      if (transfer >= 0) {
        // After the fourth search there is no release window. Open the rear
        // grille, step off its sill, round the axle and follow the last worker.
        const open = smoothstep(transfer, 0.12, 0.86) - smoothstep(transfer, 2.25, 3.02);
        cage.gate.position.y = 1.51 + 0.88 * open;
        cage.bolt.position.x = -0.31 * (smoothstep(transfer, 0, 0.14) - smoothstep(transfer, 3, 3.16));
        wristLink.visible = false;
        const descend = smoothstep(transfer, 0.76, 1.63);
        const out = pace(transfer, 0.81, 1.85);
        const east = pace(transfer, 1.73, 2.93);
        const march = pace(transfer, 2.8, 6.88);
        const x = lerp(marcus.root.position.x, districtX - 212.48, east);
        const z = lerp(lerp(marcus.root.position.z, districtZ - 11.12, out), districtZ - 16.27, march);
        const yaw = turnTo(marcus.root.rotation.y, 0, smoothstep(transfer, 0.38, 1.21)) +
          Math.PI / 2 * (smoothstep(transfer, 1.49, 2.02) + smoothstep(transfer, 2.59, 3.14)) +
          Math.PI * smoothstep(transfer, 6.75, 7.87);
        // Payroll hides its captive when booking closes. Reclaim his live
        // portrait even if Continue starts partway through the march.
        if (traded && faces?.marcus) marcus.fitPortrait(faces.marcus);
        marcus.root.visible = true;
        marcus.root.position.set(x, lerp(marcus.root.position.y, floor(x, z), descend), z);
        marcus.root.rotation.y = yaw;
        marcus.pose(t + elapsed, transfer > 0.81 && transfer < 6.88, 0, 0, chained ? 0 : 1 - descend);
        marcus.detain(1);
        if (!securing) grid?.civilians.push(marcus.root.position);
      }
      if (walkable && grid) {
        if (t < 45 && departing && !traded) {
          grid.civilians.push(marcus.root.position);
          for (const guard of [captain, marcus, ...guards]) {
            const dx = hero.x - guard.root.position.x;
            const dz = hero.z - guard.root.position.z;
            const gap = Math.hypot(dx, dz);
            if (gap < 0.67 && grid.player)
              grid.move(grid.player, Math.atan2(dx, dz), 0.671 - gap, 0.32, 0);
          }
        }
        for (const guard of guards)
          if (guard.root.visible) grid.civilians.push(guard.root.position);
        if (
          marcus.root.visible &&
          ((traffic.parked && securing) ||
            (now - day.began >= 10 && traffic.blocked && day.turn) ||
            freed)
        )
          grid.civilians.push(marcus.root.position);
        if (walk > 0) grid.civilians.push(helena.root.position);
        if ((passing || day.stage === 'move') && supply.visible)
          grid.wagon(supply.position, supplyContacts, ctx.commander.mounted, supply.rotation.y);
      }
      put(goods, supply.position.x, supply.position.z, 0, 1.08);
      goods.visible = supply.visible;
    },
  };
}
