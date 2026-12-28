import { safeGround } from './footpaths';
import {
  Color,
  DoubleSide,
  InstancedMesh,
  MeshLambertNodeMaterial,
  Object3D,
  Vector3,
} from 'three/webgpu';
import { Carving, dice, smooth, tau, type Point } from './paint';
import type { FrontierContext } from '../types';
import { habitat, streamTile, tile } from './island';

export function pasture(ctx: FrontierContext) {
  const wool = new Carving(),
    leg = new Carving(),
    face = new Carving();
  // Scallop individual locks along the lower fleece, where the long fibres
  // collect dust. A shared indexed skin keeps both the colour and normal
  // gradients intact when grazing groups overlap on the skyline.
  const fleece = new Color();
  const locks = [
    [0.28, 0, 0, 0.62],
    [0.345, 0.19, 0.375, 0.7],
    [0.4, 0.24, 0.43, 0.94],
    [0.49, 0.255, 0.46, 0.84],
    [0.58, 0.267, 0.48, 1],
    [0.71, 0.247, 0.44, 1.04],
    [0.8, 0.15, 0.33, 1.08],
    [0.83, 0, 0, 1],
  ];
  wool.mantle(
    0xe0d5b8,
    locks.map(([y, width, depth], row) =>
      Array.from({ length: 24 }, (_, i): Point => {
        const a = (i * tau) / 24;
        const lock = Math.sin(9 * a + row * 0.63) * (row < 4 ? 0.07 : 0.035);
        return [
          width * Math.cos(a) * (1 + lock),
          y - (width ? lock * 0.35 : 0),
          depth * Math.sin(a) * (1 + lock * 0.5),
        ];
      }),
    ),
    (row, i) =>
      fleece.setHex(0xe0d5b8).multiplyScalar(locks[row][3] + 0.055 * Math.sin(6 * i + row)),
  );

  leg.beam(0x69513c, [0, -0.399, 0], [0, -0.17, -0.015], 0.061);
  leg.beam(0xc5b596, [0, -0.225, -0.012], [0, 0.04, 0], 0.105);
  leg.block(0x382b23, 0, -0.403, 0.012, 0.077, 0.054, 0.096);
  for (const side of [-1, 1]) {
    face.beam(0x493629, [side * 0.08, 0.14, 0.12], [side * 0.235, 0.1, 0.06], 0.054, 0.082);
    face.block(0x261c17, side * 0.038, -0.064, 0.377, 0.029, 0.022, 0.018);
    face.block(0x1e1714, side * 0.11, 0.105, 0.188, 0.022, 0.04, 0.035);
  }
  wool.beam(0xd1c5ae, [0, 0.64, -0.43], [0, 0.48, -0.5], 0.101);
  face.lathe(
    0x594434,
    0,
    0.1,
    [
      [-0.118, 0.04, 0.04, 0, 0.18],
      [-0.06, 0.084, 0.132, 0, 0.13],
      [0.14, 0.125, 0.156],
      [0.2, 0.086, 0.114],
    ],
    10,
  );
  face.lathe(
    0xe5d5b6,
    0,
    0.08,
    [
      [0.14, 0.132, 0.174],
      [0.215, 0.112, 0.153],
      [0.238, 0.04, 0.084],
    ],
    9,
  );
  face.lathe(
    0xc5b596,
    0,
    0,
    [
      [-0.12, 0.124, 0.116, 0, -0.07],
      [0.04, 0.139, 0.136],
      [0.12, 0.114, 0.121, 0, 0.07],
    ],
    9,
  );
  const mat = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  const buck = new Carving(),
    horns = new Carving(),
    hoof = new Carving();
  // Carve along the spine. A high rounded rump narrows into the flank,
  // then opens to a deeper brisket where the forelegs meet the shoulder.
  const profile = [
    [-0.486, 0.775, 0, 0],
    [-0.449, 0.78, 0.102, 0.139],
    [-0.343, 0.764, 0.166, 0.221],
    [-0.253, 0.766, 0.173, 0.224],
    [-0.126, 0.786, 0.141, 0.176],
    [0.028, 0.762, 0.152, 0.192],
    [0.199, 0.742, 0.182, 0.224],
    [0.282, 0.755, 0.173, 0.234],
    [0.398, 0.795, 0.131, 0.193],
    [0.464, 0.811, 0.069, 0.108],
    [0.486, 0.826, 0, 0],
  ];
  const hide = new Color();
  buck.mantle(
    0xc98541,
    profile.map(([z, height, width, depth]) =>
      Array.from({ length: 16 }, (_, i): Point => {
        const a = (i * tau) / 16;
        return [width * Math.cos(a), height - depth * Math.sin(a), z];
      }),
    ),
    (row, i) => {
      const underside = Math.sin((i * tau) / 16);
      const stripe = underside > 0.3 && row > 1 && row < 9;
      const colour = underside > 0.65 ? 0xf1dab0 : stripe ? 0x59382a : 0xc98541;
      return hide.setHex(colour).multiplyScalar(1 - 0.21 * underside);
    },
  );
  buck.beam(0x412d24, [0, 0.89, -0.43], [0, 0.68, -0.56], 0.048);
  // Narrow the cannon below the joint and flare the hoof, all in the
  // existing leg instance. Keep the toe on the sampled support plane.
  const hock = [
    [-0.69, 0.034, 0.047, 0.014],
    [-0.648, 0.031, 0.036, 0.008],
    [-0.62, 0.023, 0.027, 0],
    [-0.575, 0.026, 0.03, -0.006],
    [-0.332, 0.021, 0.024, -0.021],
    [-0.294, 0.031, 0.038, -0.028],
    [-0.247, 0.029, 0.032, -0.024],
    [-0.131, 0.042, 0.054, -0.006],
    [0.041, 0.065, 0.094, 0.006],
    [0.118, 0.038, 0.063, 0],
  ];
  hoof.mantle(
    0xb3753c,
    hock.map(([y, width, depth, dz]) =>
      Array.from({ length: 6 }, (_, i): Point => {
        const a = (i * tau) / 6;
        return [width * Math.cos(a), y, dz + depth * Math.sin(a)];
      }),
    ),
    (row) => hide.setHex(row < 2 ? 0x33251e : row < 6 ? 0x935830 : 0xbd7b41),
  );
  horns.lathe(
    0xcd9357,
    0,
    0,
    [
      [-0.11, 0.128, 0.135, 0, -0.025],
      [0.09, 0.115, 0.138, 0, 0.02],
      [0.34, 0.082, 0.089, 0, 0.14],
      [0.47, 0.072, 0.067, 0, 0.21],
    ],
    9,
  );
  horns.lathe(
    0xb47d47,
    0,
    0.24,
    [
      [0.31, 0.045, 0.073, 0, 0.14],
      [0.363, 0.067, 0.118, 0, 0.115],
      [0.412, 0.093, 0.164, 0, 0.055],
      [0.54, 0.108, 0.12],
      [0.58, 0.05, 0.07],
    ],
    10,
  );
  horns.beam(0x39281e, [0, 0.33, 0.425], [0, 0.37, 0.465], 0.069);
  for (const d of [-1, 1]) {
    horns.beam(0x33261c, [d * 0.053, 0.53, 0.21], [d * 0.127, 0.79, 0.062], 0.034);
    horns.beam(0x33261c, [d * 0.127, 0.79, 0.062], [d * 0.14, 0.93, 0.09], 0.019);
    horns.beam(0xdaae74, [d * 0.042, 0.52, 0.22], [d * 0.23, 0.6, 0.135], 0.076);
    horns.block(0x251b12, d * 0.09, 0.47, 0.31, 0.032, 0.049, 0.05);
  }
  function herd(torso: Carving, head: Carving, limb: Carving) {
    return {
      body: new InstancedMesh(torso.mesh(mat).geometry, mat, 96),
      heads: new InstancedMesh(head.mesh(mat).geometry, mat, 96),
      legs: new InstancedMesh(limb.mesh(mat).geometry, mat, 384),
      count: 0,
    };
  }
  const sheep = herd(wool, face, leg),
    gazelles = herd(buck, horns, hoof);
  sheep.body.name = 'Grazing flock';
  gazelles.body.name = 'Desert gazelles';
  const herds = [sheep, gazelles];
  for (const { body, heads, legs } of herds)
    for (const mesh of [body, heads, legs]) {
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      ctx.scene.add(mesh);
    }
  const pose = new Object3D(),
    tint = new Color(),
    bodyPose = pose.matrix.clone();
  let cx = Infinity,
    cz = Infinity;
  type Animal = {
    desert: boolean;
    p: Vector3;
    origin: Vector3;
    yaw: number;
    gait: number;
    size: number;
    phase: number;
    shade: number;
    pace: number;
    motion: number;
    trot: number;
  };
  const flock: Animal[] = [];
  let sites = new Map<number, Animal[]>();
  let time = 0;
  let local = false;
  // Prime both instancing variants before the first distant flock enters view.
  let warm = false;
  ctx.frame((dt) => {
    if (!warm) {
      warm = true;
      pose.position.set(0, -1000, 0);
      pose.updateMatrix();
      for (const { body, heads, legs } of herds) {
        body.setColorAt(0, tint);
        for (const mesh of [body, heads, legs]) {
          mesh.count = 1;
          mesh.setMatrixAt(0, pose.matrix);
        }
      }
      return;
    }
    const { heightAt, island } = ctx.terrain;
    const field = island!;
    const grid = field.surveySolids ?? ctx.terrain.solids!,
      hero = ctx.commander.position,
      focus = field.view ?? hero;
    const step = Math.min(dt * ctx.sim.speed, 0.06);
    time += step;
    function available(x: number, z: number, y: number, desert: boolean) {
      const region = habitat(x, z, y);
      return (
        y > 1 &&
        region !== 'marsh' &&
        region !== 'alpine' &&
        (region === 'desert') === desert &&
        (Math.abs(x) >= 340 || Math.abs(z) >= 214) &&
        field.street(x, z) >= 5 &&
        safeGround(heightAt, x, z, 0.28) &&
        grid.roofAt(x, z) <= y &&
        grid.free(x, z, 0.86, 0)
      );
    }
    // Keep the whole group together. A blocked verge gets a few alternate clearings.
    function seed(a: number, b: number): Animal[] {
      const random = dice(Math.imul(a, 678733) ^ Math.imul(b, 451937) ^ 0xf0a);
      if (random() < 0.4) return [];
      const candidates = Array.from({ length: 4 }, () => {
        const x = (a + 0.16 + random() * 0.68) * tile,
          z = (b + 0.16 + random() * 0.68) * tile;
        return { x, z, score: Math.abs(field.street(x, z) - 16) };
      });
      for (const { x, z } of candidates.sort((a, b) => a.score - b.score)) {
        const y = heightAt(x, z),
          desert = habitat(x, z, y) === 'desert';
        if (!available(x, z, y, desert)) continue;
        const group: Animal[] = [];
        const n = 3 + Math.floor(random() * 3);
        for (let k = 0; k < n * 2 && group.length < n; k++) {
          const u = x + random() * 16 - 8,
            v = z + random() * 14 - 7,
            h = heightAt(u, v);
          if (
            !available(u, v, h, desert) ||
            group.some((q) => (q.p.x - u) ** 2 + (q.p.z - v) ** 2 < 5)
          )
            continue;
          const p = new Vector3(u, h, v);
          group.push({
            desert,
            p,
            origin: p.clone(),
            yaw: random() * 6.28,
            gait: 0,
            size: 0.72 + random() * 0.5,
            phase: random() * 20,
            shade: random() > 0.83 ? 0.32 : 0.71 + random() * 0.35,
            pace: (desert ? 0.85 : 0.52) * (0.78 + random() * 0.55),
            motion: 0,
            trot: 0,
          });
        }
        if (group.length >= 3) return group;
      }
      return [];
    }
    const i = streamTile(focus.x, cx),
      j = streamTile(focus.z, cz);
    if (cx !== i || cz !== j || local !== field.local) {
      const expanded = local && !field.local;
      local = field.local;
      cx = i;
      cz = j;
      const previous = sites;
      sites = new Map();
      flock.length = 0;
      for (let a = i - 2; a <= i + 2; a++)
        for (let b = j - 2; b <= j + 2; b++) {
          const key = a * 65536 + b;
          const saved = previous.get(key);
          // Empty sites on the outer edge of the starter survey may now have terrain.
          const group = saved && (saved.length || !expanded) ? saved : seed(a, b);
          sites.set(key, group);
          flock.push(...group);
        }
    }
    for (const group of herds) group.count = 0;
    for (const animal of flock) {
      const { p, origin, size, phase, shade } = animal;
      const group = animal.desert ? gazelles : sheep;
      const { body, heads, legs, count } = group;
      let yaw = animal.yaw;
      const d = p.distanceTo(hero);
      const range = Math.hypot(p.x - focus.x, p.z - focus.z);
      if (range >= 166 || count >= 96) continue;
      if (d < 12 && focus === hero) grid.civilians.push(p);
      const t = time;
      let travelled = 0;
      const flee = d < (animal.desert ? 10 : 5) + size && focus === hero;
      const cycle = t * (0.32 + animal.pace * 0.14) + phase;
      const returning = p.distanceToSquared(origin) > 16;
      if (step > 0 && (flee || returning || Math.sin(cycle) > 0.34)) {
        const angle = phase + Math.floor(cycle / (2 * Math.PI)) * 2.4;
        const targetX = flee ? p.x - hero.x : origin.x + Math.cos(angle) * 2.4 - p.x;
        const targetZ = flee ? p.z - hero.z : origin.z + Math.sin(angle) * 2.4 - p.z;
        const delta = Math.atan2(targetX, targetZ) - yaw;

        yaw += Math.min(1, step * 5) * Math.atan2(Math.sin(delta), Math.cos(delta));
        animal.yaw = yaw;
        const stride = step * (flee ? (animal.desert ? 5.6 : 2.8) : animal.pace);
        const x = p.x + stride * Math.sin(yaw),
          z = p.z + stride * Math.cos(yaw);
        if (
          Math.cos(delta) > 0.5 &&
          Math.hypot(targetX, targetZ) > 0.22 &&
          (x - origin.x) ** 2 + (z - origin.z) ** 2 < 18 ** 2 &&
          available(x, z, heightAt(x, z), animal.desert) &&
          !flock.some((q) => q !== animal && (q.p.x - x) ** 2 + (q.p.z - z) ** 2 < 1.15)
        ) {
          p.set(x, ctx.terrain.heightAt(x, z), z);
          travelled = stride;
        }
      }
      animal.motion += (Number(travelled > 0) - animal.motion) * Math.min(1, step * 8);
      animal.trot += (Number(travelled > 0 && flee) - animal.trot) * Math.min(1, step * 7);
      const cycleLength = animal.desert ? 0.94 + animal.trot * 0.99 : 0.69 + animal.trot * 0.55;
      animal.gait = (animal.gait + travelled / (cycleLength * size)) % 1;
      const graze =
        (1 - animal.motion) *
        smooth((d - 3) / 6) *
        smooth(0.84 + Math.sin(phase + t * (0.51 + size * 0.13)));
      pose.position.copy(p);
      const toward = Math.atan2(hero.x - p.x, hero.z - p.z) - yaw;
      const glance = smooth((9 - d) / 6) * Math.atan2(Math.sin(toward), Math.cos(toward));
      pose.rotation.set(0, yaw, 0);
      const scale = size * smooth((166 - range) / 22);
      pose.scale.setScalar(scale);
      pose.updateMatrix();
      body.setMatrixAt(count, pose.matrix);
      body.setColorAt(count, tint.setScalar(animal.desert ? 0.72 + shade * 0.33 : shade));
      bodyPose.copy(pose.matrix);
      // Walk in four beats, bringing diagonal pairs together as the animal
      // bolts. During support the hoof retreats by the travelled distance.
      const stance = 0.59 - animal.trot * 0.23;
      const stride = cycleLength * animal.motion;
      const hip = animal.desert ? 0.685 : 0.45;
      const legLength = animal.desert ? 0.69 : 0.43;
      const close = smooth((42 - range) / 12);
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw);
      for (let k = 0; k < 4; k++) {
        const side = k < 2 ? -1 : 1,
          end = k % 2 ? -1 : 1;
        const beat =
          (animal.gait + phase + (side > 0 ? 0.5 : 0) + (end > 0 ? 0.25 + animal.trot * 0.25 : 0)) %
          1;
        const swing = Math.max(0, (beat - stance) / (1 - stance));
        const reach = stride * (stance / 2 - beat + smooth(swing));
        const lift = stride * 0.13 * Math.sin(Math.PI * swing) ** 2;
        pose.position
          .set((animal.desert ? 0.098 : 0.135) * side, hip, 0.26 * end)
          .applyMatrix4(bodyPose);
        const floor = close
          ? heightAt(pose.position.x + sin * reach * scale, pose.position.z + cos * reach * scale)
          : p.y;
        const grade = Math.max(-0.15, Math.min(0.15, ((floor - p.y) * close) / scale));
        const down = hip - lift - grade;
        pose.rotation.set(Math.atan2(-reach, down), yaw, 0, 'YXZ');
        pose.scale.y = (scale * Math.hypot(down, reach)) / legLength;
        pose.updateMatrix();
        legs.setMatrixAt(4 * count + k, pose.matrix);
      }
      pose.scale.y = scale;
      const nod = animal.motion * Math.sin(animal.gait * 2 * tau) * (0.03 + 0.04 * animal.trot);
      pose.position
        .set(
          0,
          animal.desert ? 0.79 - 0.21 * graze : 0.65 - 0.24 * graze,
          animal.desert ? 0.36 : 0.33,
        )
        .applyMatrix4(bodyPose);
      pose.rotation.set(
        0.14 + graze * (animal.desert ? 1.9 : 1.01) + nod,
        yaw + Math.max(-1, Math.min(1, glance)) + 0.21 * Math.sin(t + phase),
        0,
        'YXZ',
      );
      pose.updateMatrix();
      heads.setMatrixAt(group.count++, pose.matrix);
    }
    for (const { body, heads, legs, count } of herds) {
      for (const mesh of [body, heads, legs]) {
        mesh.visible = count > 0;
        mesh.count = mesh === legs ? count * 4 : count;
        mesh.instanceMatrix.needsUpdate = count > 0;
      }
      if (body.instanceColor) body.instanceColor.needsUpdate = true;
    }
  });
}
