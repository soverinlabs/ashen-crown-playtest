import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicNodeMaterial,
  MeshLambertNodeMaterial,
  IcosahedronGeometry,
  Vector3,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  mix,
  normalWorld,
  positionGeometry,
  positionLocal,
  positionWorld,
  smoothstep,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import type { FrontierContext } from '../types';
import { Carving, clock, dice, paint, type Point, smooth, tau } from './paint';
import { sunward } from './light';

export function curb(walls: Carving, wood: Carving) {
  const wear = dice(592);
  walls.lathe(
    0x656363,
    0,
    0,
    [
      [-0.32, 1.14],
      [0.91, 1.15],
      [0.91, 0.84],
      [0.17, 0.84],
    ],
    24,
  );
  walls.lathe(
    0x08141a,
    0,
    0,
    [
      [0.26, 0.86],
      [0.26, 0],
    ],
    24,
  );
  for (let block = 0; block < 15; block++) {
    const high = 1.12 - wear() * 0.063;
    const profile = [
      [0.82, 1.16],
      [0.94, 1.32],
      [high - 0.031, 1.28],
      [high, 1.17],
      [high - 0.024, 0.91],
      [high - 0.11, 0.82],
      [0.73, 0.82],
    ];
    const edge = (index: number, step: number): Point => {
      const angle = (tau * (block + step)) / 15;
      const [height, radius] = profile[index];
      return [Math.cos(angle) * radius, height, Math.sin(angle) * radius];
    };
    for (let row = 1; row < profile.length; row++)
      walls.face(
        row === 3 ? 0xb8ae93 : row === 4 ? 0x787c77 : 0x5c5850,
        edge(row - 1, 0),
        edge(row, 0),
        edge(row, 0.986),
        edge(row - 1, 0.986),
      );
  }
  for (const side of [-1, 1]) {
    wood.block(0x4a3225, side * 1.11, 1.98, 0, 0.18, 2.49, 0.2);
    wood.beam(0x6c4533, [side * 1.11, 2.27, 0], [side * 0.56, 2.98, 0], 0.14);
    wood.block(0x302b28, side * 1.11, 1.21, 0, 0.23, 0.21, 0.24);
  }
  wood.block(0x775238, 0, 3, 0, 2.85, 0.21, 0.23);
  for (let coil = -3; coil <= 3; coil++)
    wood.block(0xb69664, coil * 0.065, 3, 0, 0.048, 0.27, 0.29);
}

export function waterBell(ctx: FrontierContext, site: { x: number; z: number }) {
  const base = ctx.toWorld(site);
  const rope = new Carving();
  rope.lathe(
    0xb49969,
    0,
    0,
    [
      [-2.81, 0.034],
      [0, 0.029],
    ],
    6,
  );
  rope.lathe(
    0x624331,
    0,
    0,
    [
      [-2.79, 0.22],
      [-2.43, 0.29],
      [-2.39, 0.25],
      [-2.39, 0],
    ],
    10,
  );
  for (const level of [-2.74, -2.49])
    rope.lathe(
      0x292625,
      0,
      0,
      [
        [level, 0.28],
        [level + 0.045, 0.28],
      ],
      10,
    );
  const line = rope.mesh(new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide }));
  line.position.copy(base).add(new Vector3(0, 3, 0));
  const age = uniform(0);
  const swell = uniform(0);
  const glass = new Carving();
  glass.mantle(
    0xffffff,
    [
      [0, 0.42],
      [0.62, 0.53],
      [1.24, 0.64],
      [1.75, 0.94],
      [2.04, 1.23],
      [2.61, 1.49],
      [3.49, 1.61],
      [4.23, 1.8],
      [4.81, 2.12],
      [5.19, 2.58],
      [5.28, 2.75],
      [5.37, 2.68],
      [5.27, 2.44],
    ].map(([level, radius]) =>
      Array.from({ length: 72 }, (_, index): Point => {
        const angle = (index * tau) / 72;
        return [radius * Math.cos(angle), level, radius * Math.sin(angle)];
      }),
    ),
  );
  const skin = new MeshBasicNodeMaterial({
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    forceSinglePass: false,
  });
  const local = positionLocal;
  const high = local.y.div(5.37);
  const tear = smoothstep(1.68, 2.63, age);
  const flute = local.x.mul(5.2).add(local.z.mul(7.3), age.mul(4)).sin().mul(0.064);
  const crest = local.x.mul(7).sub(local.z.mul(3.4), age.mul(5)).cos();
  skin.positionNode = local
    .mul(vec3(swell, swell, swell))
    .add(vec3(flute, crest.mul(high.pow(4), tear.mul(0.69).add(0.082)), flute));
  const ray = positionWorld.sub(cameraPosition).normalize();
  const relative = positionWorld.sub(vec3(...base.toArray()));
  const run = paint.sample(relative.xz.mul(0.21).add(relative.y.mul(0.031), clock.mul(0.024)));
  const sheen = ray.dot(normalWorld).abs().oneMinus().pow(2);
  const glint = smoothstep(0.54, 0.85, run.g.add(run.r.mul(0.19)));
  const across = ray.z.mul(relative.x).sub(ray.x.mul(relative.z));
  const front = smoothstep(-0.38, 0.37, relative.xz.dot(ray.xz)).oneMinus();
  const sun = vec2(across.sub(sunward.z.mul(1.4), 0.34), relative.y.sub(3.79).mul(1.19))
    .length()
    .add(run.r.sub(0.5).mul(0.47));
  const corona = sun.sub(0.87).abs().mul(-18).exp().mul(3.8, front, run.g.mul(1.79));
  const current = paint.sample(
    vec2(across.mul(0.57), relative.y.mul(0.095).sub(age.mul(0.14))).add(run.r.mul(0.093)),
  );
  const veins = smoothstep(0.65, 0.92, current.g.add(run.g.mul(0.26))).pow2();
  const sky = mix(
    vec3(0.004, 0.022, 0.038),
    vec3(0.34, 0.51, 0.59),
    run.r.mul(current.r, 0.72).add(sheen.mul(0.61), veins),
  );
  const eclipse = smoothstep(0.74, 0.88, sun).oneMinus().mul(front);
  skin.colorNode = mix(sky, vec3(0.002, 0.006, 0.012), eclipse).add(
    vec3(1, 0.77, 0.46).mul(corona),
    vec3(0.71, 0.89, 1).mul(sheen, glint, 1.36),
  );
  const holes = smoothstep(
    0.08,
    0.31,
    run.g.add(0.81).sub(tear.mul(relative.y.mul(0.28).add(0.77))),
  );
  skin.opacityNode = holes.mul(
    sheen.mul(0.29).add(0.39, corona, eclipse, veins.mul(0.27)).min(1),
    swell,
    front.mul(0.83).add(0.17),
  );
  const bell = glass.mesh(skin);
  bell.position.copy(base).y += 0.64;
  const scatter = dice(645);
  const spray = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const drops = new InstancedMesh(new IcosahedronGeometry(1, 1), spray, 378);
  const seeds = new InstancedBufferAttribute(new Float32Array(drops.count * 4), 4);
  for (let index = 0; index < drops.count; index++) {
    const angle = scatter() * tau;
    seeds.setXYZW(index, Math.cos(angle), Math.sin(angle), scatter(), scatter());
  }
  drops.geometry.setAttribute('drop', seeds);
  const seed = attribute<'vec4'>('drop', 'vec4');
  const flight = age.sub(1.64).sub(seed.z.mul(0.69));
  const arc = flight.mul(0.97).clamp();
  const radius = arc.pow2().oneMinus().mul(seed.w.mul(0.65).add(2.17), arc.mul(0.54).add(1));
  const falling = arc.mul(seed.w.mul(2.25).add(0.39)).sub(arc.pow2().mul(7.79)).add(5.71).max(0);
  const size = seed.w
    .pow(3)
    .mul(0.029)
    .add(0.011)
    .mul(smoothstep(0, 0.12, flight), smoothstep(0.17, 1, falling));
  spray.positionNode = vec3(seed.x.mul(radius), falling, seed.y.mul(radius)).add(
    positionGeometry.mul(size, vec3(1, arc.mul(4).add(1.31), 1)),
  );
  spray.colorNode = vec3(0.76, 0.91, 1).mul(
    normalWorld.y.abs().pow(4).mul(3).add(seed.w.mul(0.57), 0.14),
  );
  spray.opacityNode = seed.w.mul(0.37).add(0.52);
  drops.position.copy(base);
  drops.frustumCulled = false;
  bell.frustumCulled = false;
  ctx.scene.add(line, bell, drops);
  const warm = ctx.frame(() => {
    if (ctx.time === 0) return;
    if (!age.value) drops.visible = bell.visible = false;
    warm();
  });
  return (elapsed: number) => {
    bell.visible = elapsed < 2.88;
    drops.visible = elapsed > 1.63 && elapsed < 3.48;
    age.value = elapsed;
    swell.value = smooth(elapsed / 0.92) * (1 - smooth((elapsed - 2.03) / 0.85));
    line.rotation.z =
      elapsed >= 9 ? 0 : Math.sin(elapsed * 4.91) * Math.exp(-elapsed * 0.43) * 0.39;
    line.updateMatrix();
  };
}
