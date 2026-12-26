import { DoubleSide, MeshBasicNodeMaterial, MeshLambertNodeMaterial, Vector3 } from 'three/webgpu';
import { positionLocal, positionWorld, smoothstep, uniform, vec3 } from 'three/tsl';
import type { FrontierContext } from '../types';
import { Carving, clock, paint, type Point } from './paint';
import { standing, type Bound } from './sight';
import { waterBell } from './well';

import { witnessedClaim, type Village, type Witness } from './witness';

export function belfry(ctx: FrontierContext, site: Village, witness: Witness) {
  const base = ctx.toWorld(site);
  // Keep the crossing from Nysa to Kyrene visible from the saddle.
  base.z += ctx.sim.year.household ? -11 : 12;
  base.x += ctx.sim.year.household ? 3 : 14;
  base.y = ctx.terrain.heightAt(base.x, base.z);
  const bound: Bound = [base.x, base.y + 24, base.z, 3.6];
  const oak = 0x583828;
  const iron = 0x292526;
  const gilt = 0xbc864a;
  const frame = new Carving();
  const bell = new Carving();
  const wicks = new Carving();
  const carriage = new Carving();
  const weight = new Carving();
  const flame = new Carving();
  const yaw = 1.28;
  for (const carving of [frame, bell, wicks, carriage, weight, flame]) carving.section(bound);
  frame.at(base.toArray(), yaw);
  wicks.at(base.toArray(), yaw);
  for (const face of [-1, 1]) {
    const edge = face * 1.16;
    for (const side of [-1, 1]) {
      const post = side * 2.36;
      frame.lathe(
        0x706755,
        post * 1.47,
        edge * 1.5,
        [
          [-1, 0.9],
          [1.35, 0.69],
          [1.49, 0],
        ],
        7,
      );
      frame.beam(oak, [post * 1.47, 0.6, edge * 1.5], [post, 9, edge], 0.58);
      frame.beam(oak, [post, 9, edge], [post + 0.56, 19 + side * 0.41, edge], 0.5);
      frame.beam(oak, [post, 8, edge], [0.45, 11.8, edge], 0.37);
      frame.beam(oak, [post, 8, edge], [-post * 1.39, 1.3, edge * 1.4], 0.34);
      frame.beam(oak, [post + 0.31, 15.8, edge], [side * 4 + 0.6, 18.6, edge], 0.4);
      for (const level of [8.6, 11.6, 16.8])
        frame.block(iron, post + (level - 9) * 0.056, level, edge, 0.63, 0.4, 0.69);
      const eave: Point = [side * 4.6 + 0.53, 18.5 + side * 0.34, face * 2.18];
      const hip: Point = [side * 2.18 + 0.68, 19.44, face * 1.98];
      const point: Point = [1.6, 23.45, face * 1.64];
      frame.face(0x38413f, eave, hip, [hip[0], hip[1], 0], [eave[0], eave[1], 0]);
      frame.face(0x4a5450, hip, point, [1.6, 23.45, 0], [hip[0], hip[1], 0]);
      frame.beam(oak, eave, hip, 0.28);
      frame.beam(oak, hip, point, 0.29);
      frame.face(oak, [0.62, 19, edge], [hip[0], 19, edge], [1.6, 23.42, edge]);
    }
    for (const level of [8.8, 11.8, 17.4, 18.5])
      frame.beam(oak, [-3.31, level - 0.16, edge], [4.24, level + 0.18, edge], 0.43);
  }
  frame.block(iron, 0.56, 17.35, 0, 0.43, 0.43, 3.27);
  frame.block(oak, 0.26, 8.93, 0, 6.32, 0.28, 3.63);
  frame.beam(oak, [1.61, 23, -1.79], [1.95, 25.32, -1.79], 0.23);
  frame.lathe(
    gilt,
    1.96,
    -1.79,
    [
      [25, 0.09],
      [25.44, 0.31],
      [25.94, 0],
    ],
    7,
  );
  frame.beam(oak, [3, 16, 1.16], [4.16, 20.58, 1.16], 0.24);
  frame.beam(iron, [4.16, 20.58, 1.16], [3.16, 1, 1.16], 0.07);
  for (const carving of [carriage, weight, flame]) carving.at(base.toArray(), yaw);
  frame.block(oak, -3.18, 17.84, 1.71, 1.51, 0.28, 2.64);
  for (const across of [-3.18, -2.49]) frame.block(iron, across, 9.79, 2.67, 0.079, 16.19, 0.079);
  weight.lathe(
    iron,
    -2.49,
    2.67,
    [
      [14.29, 0.21],
      [14.51, 0.31],
      [15.67, 0.24],
      [15.78, 0.07],
    ],
    7,
  );
  for (let index = 0; index < 3; index++) {
    const across = (index - 1) * 3.18;
    const lift = index === 2 ? 13.53 : 0;
    const casing = index === 0 ? carriage : frame;
    const wick = index === 0 ? flame : wicks;
    if (index === 1) frame.block(oak, across, 1.24, 2.67, 0.17, 2.95, 0.17);
    if (index === 2) frame.block(iron, across, 17.88, 2.67, 0.12, 2.04, 0.12);
    casing.lathe(
      iron,
      across,
      2.67,
      [
        [2.26 + lift, 0.41],
        [2.48 + lift, 0.48],
        [2.55 + lift, 0.18],
        [3.42 + lift, 0.18],
        [3.47 + lift, 0.59],
        [3.95 + lift, 0],
      ],
      6,
    );
    for (const side of [-1, 1])
      casing.block(gilt, across + side * 0.39, 2.94 + lift, 2.67, 0.078, 1.09, 0.1);
    wick.lathe(
      0xff8731,
      across,
      2.67,
      [
        [2.51 + lift, 0.41],
        [3.45 + lift, 0.42],
      ],
      6,
    );
  }
  bell.lathe(
    0x997143,
    0,
    0,
    [
      [-4.45, 1.98],
      [-4.14, 1.87],
      [-3.61, 1.49],
      [-1.49, 1.08],
      [-1.02, 0.72],
      [-0.8, 0.26],
      [-0.03, 0.23],
    ],
    24,
  );
  bell.lathe(
    iron,
    0,
    0,
    [
      [-4.45, 1.98],
      [-4.42, 1.76],
      [-2.61, 0.93],
      [-2.6, 0],
    ],
    24,
  );
  bell.lathe(
    iron,
    0,
    0,
    [
      [-5.1, 0],
      [-4.88, 0.32],
      [-4.56, 0.32],
      [-4.4, 0.11],
      [-2.5, 0.12],
    ],
    9,
  );
  for (const [level, radius] of [
    [-4.36, 2.03],
    [-3.83, 1.71],
    [-1.64, 1.18],
  ])
    bell.lathe(
      gilt,
      0,
      0,
      [
        [level, radius],
        [level + 0.14, radius - 0.04],
      ],
      24,
    );
  const grain = paint.sample(positionWorld.xz.mul(0.41).add(positionWorld.y.mul(0.043))).g;
  const fire = uniform(0);
  const moving = new Vector3(...frame.point([-3.18, 2.98, 2.67]));
  const foot = moving.y;
  const lantern = uniform(moving);
  const far = vec3(...frame.point([3.18, 16.51, 2.67]));
  const answer = smoothstep(0.74, 1, fire);
  const lamp = positionWorld
    .distance(far)
    .lessThan(1.1)
    .select(answer, smoothstep(0, 0.16, fire));
  const timber = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  timber.positionNode = positionLocal.mul(standing);
  timber.colorNode = vec3(grain.mul(1.16).add(0.53));
  Object.assign(timber, {
    emissiveNode: vec3(1.29, 0.31, 0.044).mul(
      positionWorld
        .distance(lantern)
        .mul(-0.86)
        .exp()
        .mul(smoothstep(0, 0.16, fire))
        .add(positionWorld.distance(far).mul(-0.74).exp().mul(answer)),
      clock.mul(7.7).sin().mul(0.09).add(1),
    ),
  });
  const light = new MeshBasicNodeMaterial({ vertexColors: true, side: DoubleSide });
  light.positionNode = positionLocal.mul(standing);
  light.colorNode = vec3(lamp.mul(clock.mul(7).sin().mul(0.6).add(6)).add(0.02));
  const shell = bell.mesh(timber);
  shell.position.set(...frame.point([0.56, 17.35, 0]));
  shell.rotation.y = -yaw;
  const structure = frame.mesh(timber);
  if (ctx.terrain.solids) {
    ctx.terrain.solids.walls(structure);
  }
  structure.castShadow = structure.receiveShadow = shell.castShadow = true;
  const cage = carriage.mesh(timber);
  const wick = flame.mesh(light);
  const fixedWicks = wicks.mesh(light);
  const ballast = weight.mesh(timber);
  ctx.scene.add(structure, shell, fixedWicks, cage, wick, ballast);
  let owner = site.owner;
  const water = waterBell(ctx, site);
  let stroke = -Infinity;
  let age = owner === 'neutral' ? Infinity : 9;
  ctx.sim.onTick(() => {
    if (site.owner === owner) return;
    owner = site.owner;
    stroke = ctx.sim.year.tick;
    age = witnessedClaim(witness, site) ? 0 : 9;
    water(age);
  });
  ctx.frame((dt) => {
    const distance = ctx.camera.position.distanceToSquared(moving);
    ballast.visible = distance < 127 ** 2;
    wick.visible = fixedWicks.visible = owner !== 'neutral';
    cage.visible = wick.visible || ballast.visible;
    if (age > 9) return;
    age = ctx.sim.year.tick - stroke > 3 ? 10 : age + dt;
    water(age);
    fire.value = owner === 'neutral' ? 0 : Math.min(1, age * 0.61);
    const lift = owner === 'neutral' ? 0 : Math.min(1, age * 0.83) * 11.85;
    moving.y = foot + lift;
    cage.position.y = wick.position.y = lift;
    ballast.position.y = -lift;
    cage.updateMatrix();
    wick.updateMatrix();
    ballast.updateMatrix();
    shell.rotation.z = age > 9 ? 0 : Math.sin(age * 3.65) * 0.71 * Math.exp(-age * 0.49);
    shell.updateMatrix();
  });
  base.set(...frame.point([4.12, 0, 1.16]));
  return { base, bound, rise: 18.25 };
}
