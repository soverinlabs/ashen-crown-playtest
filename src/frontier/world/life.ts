import { crowdPose, crowdStep, crowdTurns } from './crowdStep';
import { crowdFace } from './crowdFace';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { crowdFrustum, crowdLimit, traffic } from './travel';
import { vendorSpot } from './ardea';
import { dispute, fruitStandCount } from '../../sim/market';
import { shoveAt, cartHandle } from './handcart';
import { dock, toKitchen, toBaker, gaitFor, workRoutes } from './work';
import { farmStop, riverStop } from './dealer';
import { seller, stallYaw } from './dealer';
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Frustum,
  Matrix4,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  InstancedMesh,
  MeshBasicNodeMaterial,
  MeshLambertNodeMaterial,
  Object3D,
  PlaneGeometry,
  Vector3,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cameraWorldMatrix,
  mix,
  positionGeometry,
  positionLocal,
  positionWorld,
  smoothstep,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import { ashRules } from '../../sim/ashen';
import { SCALE, type FrontierContext } from '../types';
import { cartYard, closedFord, metres } from './land';
import { blackout, closing, lit, wetness, whiteout } from './weather';
import { sunward } from './light';
import { crownLight, offering, updraft, wave } from './flare';
import { connect, fittings, fixed, standing } from './sight';
import type { towns } from './towns';
import { derelict, type Witness } from './witness';
import {
  breaths,
  Carving,
  clock,
  dice,
  harvest,
  paint,
  smooth,
  type Point,
  tau,
  winter,
} from './paint';

function motes(ctx: FrontierContext, data: number[], additive = false) {
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', quad.attributes.position);
  geometry.setAttribute('uv', quad.attributes.uv);
  geometry.setIndex(quad.index);
  geometry.instanceCount = data.length / 4;
  const sources = new InstancedBufferAttribute(new Float32Array(data), 4);
  geometry.setAttribute('source', sources);
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  if (additive) material.blending = AdditiveBlending;
  const cloud = new Mesh(geometry, material);
  cloud.frustumCulled = false;
  ctx.scene.add(cloud);
  const source = attribute<'vec4'>('source', 'vec4');
  const screen = cameraWorldMatrix.mul(vec4(positionGeometry.xy, 0, 0)).xyz;
  const radius = uv().sub(0.5).length().mul(2);
  return { material, cloud, sources, origin: source.xyz, phase: source.w, screen, radius };
}

function attach(cloud: ReturnType<typeof motes>, sources: Point[], copies: number, hide = true) {
  const bounds = new InstancedBufferAttribute(new Float32Array(sources.length * copies * 4), 4);
  sources.forEach((source, index) => {
    const bound = fittings.get(source) ?? fixed;
    if (hide) connect(bound, bounds, index * copies, (index + 1) * copies);
    for (let copy = 0; copy < copies; copy++) bounds.setXYZW(index * copies + copy, ...bound);
  });
  cloud.cloud.geometry.setAttribute('roof', bounds);
  cloud.screen = cloud.screen.mul(standing);
}

function smoke(ctx: FrontierContext, { flues, hearths }: Settlement, witness: Witness) {
  const random = dice(2001);
  const villages = witness.villages;
  const data: number[] = [];
  const slices = 15;
  for (const source of flues) {
    for (let index = 0; index < slices; index++) data.push(...source, (index + random()) / slices);
  }
  const chimneys = motes(ctx, data);
  attach(chimneys, flues, slices, false);
  const { material, origin, screen, radius, phase } = chimneys;
  const raid = attribute<'float'>('raid', 'float');
  const heat = new InstancedBufferAttribute(new Float32Array(data.length / 4), 1);
  chimneys.cloud.geometry.setAttribute('raid', heat);
  const changed = villages.map(() => -Infinity);
  const owners = villages.map((site) => site.owner);
  const affected = flues.map((point) => hearths.get(point) ?? -1);
  ctx.sim.onTick(({ tick }) => {
    for (const [index, site] of villages.entries()) {
      if (!witness.continuous) changed[index] = -Infinity;
      else if (site.owner !== owners[index]) changed[index] = tick;
      owners[index] = site.owner;
    }
    for (const [index, village] of affected.entries()) {
      if (village < 0) continue;
      const site = villages[village];
      const intensity = derelict(site)
        ? tick >= site.burnedUntil
          ? -1
          : 0.68 + 0.32 * smooth((site.burnedUntil - tick) / 30)
        : Math.max(
            site.raidSeconds / site.raidLimit,
            0.34 * (1 - (tick - changed[village]) / 15),
            0,
          );
      if (heat.getX(index * slices) === intensity) continue;
      heat.array.fill(intensity, index * slices, (index + 1) * slices);
      const source = flues[index];
      const height = derelict(site) ? ctx.terrain.heightAt(source[0], source[2]) + 0.64 : source[1];
      for (let slice = 0; slice < slices; slice++)
        chimneys.sources.setY(index * slices + slice, height);
      chimneys.sources.needsUpdate = true;
      heat.needsUpdate = true;
    }
  });
  const age = phase.add(clock.mul(0.087), origin.x.mul(0.14)).fract();
  const turbulence = phase.mul(79).add(clock.mul(0.69)).sin().mul(age);
  const bend = age.pow2().mul(9).add(raid.mul(12, age.pow2()), wetness(origin.z).mul(age, 19));
  const lift = age.mul(raid.mul(19).add(13));
  const size = age.mul(7).add(1.32).mul(raid.add(1));
  material.positionNode = origin.add(
    vec3(turbulence, lift, turbulence.mul(0.38)),
    sunward.mul(bend),
    screen.mul(size),
  );
  const curls = paint.sample(uv().mul(0.37).add(phase, clock.mul(0.014))).r;
  material.colorNode = mix(vec3(0.49, 0.435, 0.39), vec3(0.044, 0.039, 0.037), raid);
  material.opacityNode = smoothstep(0.02, 0.92, radius.add(curls.sub(0.5).mul(0.85)))
    .oneMinus()
    .mul(
      age.oneMinus(),
      raid.mul(0.39).add(0.31),
      smoothstep(0, 0.08, age),
      smoothstep(380, 730, origin.distance(cameraPosition)).oneMinus(),
      // Smoke close to the lens can obscure the whole street when turning.
      smoothstep(12, 29, positionWorld.distance(cameraPosition)),
    );
}

function cinders(ctx: FrontierContext, flues: Point[], visible: Set<string>) {
  const random = dice(904);
  const data: number[] = [];
  for (let index = 0; index < 4600; index++)
    data.push(random() * 72, random() * 72, random() * 72, random());
  const { material, origin, screen, radius, phase } = motes(ctx, data);
  const tumble = phase.mul(138).add(clock.mul(1.75)).sin();
  const wind = vec3(
    clock.mul(0.39).add(tumble.mul(0.23)),
    clock.mul(phase.mul(0.47).add(0.22)).negate(),
    clock.mul(0.17).add(tumble.mul(0.31)),
  );
  const rising = sunward
    .mul(2.5)
    .add(vec3(0, 2.1, 0))
    .mul(updraft, phase.add(0.53));
  const offset = origin.add(wind, rising).sub(cameraPosition).div(72).fract().sub(0.5).mul(72);
  material.positionNode = cameraPosition.add(
    offset,
    screen.mul(phase.pow2().mul(0.067).add(0.027), vec3(1, 0.69, 1)),
  );
  material.colorNode = mix(vec3(0.039, 0.033, 0.028), vec3(2.9, 2.14, 1.25), phase.pow2()).mul(
    crownLight.mul(2.7).add(1),
  );
  material.opacityNode = smoothstep(0.49, 1, radius)
    .oneMinus()
    .mul(
      smoothstep(19, 35, offset.length()).oneMinus(),
      smoothstep(3, 9, offset.length()),
      tumble.mul(0.17).add(0.72),
    );
  const sparks = motes(
    ctx,
    flues.flatMap((source) => Array.from({ length: 8 }, () => [...source, random()]).flat()),
    true,
  );
  attach(sparks, flues, 8);
  const rise = sparks.phase.add(clock.mul(0.21)).fract();
  sparks.material.positionNode = sparks.origin.add(
    vec3(rise.mul(4), rise.mul(6), rise.mul(13).sin()),
    sparks.screen.mul(0.057),
  );
  sparks.material.colorNode = vec3(3.5, 1.37, 0.35);
  sparks.material.opacityNode = sparks.radius.oneMinus().max(0).mul(rise.oneMinus());
  const battle = motes(ctx, Array.from({ length: 660 }, () => [0, 0, 0, random()]).flat());
  battle.cloud.visible = false;
  ctx.sim.onTick(({ tick, units }) => {
    const fighting = units.filter(
      (unit) => visible.has(unit.id) && unit.hit > 0 && tick - unit.hit < 5,
    );
    battle.cloud.visible = fighting.length > 0;
    if (!battle.cloud.visible) return;
    for (let index = 0; index < battle.sources.count; index++) {
      const unit = fighting[index % fighting.length];
      const east = unit.x * SCALE + Math.cos(index * 53) * 5;
      const north = unit.z * SCALE + Math.sin(index * 17) * 5;
      battle.sources.setXYZ(index, east, ctx.terrain.heightAt(east, north), north);
    }
    battle.sources.needsUpdate = true;
  });
  const ash = battle.phase.add(clock.mul(0.17)).fract();
  battle.material.positionNode = battle.origin.add(
    vec3(ash.mul(4.7), ash.mul(9), ash.mul(7).sin()),
    battle.screen.mul(0.09),
  );
  battle.material.colorNode = vec3(0.57, 0.48, 0.39);
  battle.material.opacityNode = battle.radius.oneMinus().max(0).mul(ash.oneMinus());
}

function storms(ctx: FrontierContext, witness: Witness) {
  const random = dice(593);
  const drops = motes(
    ctx,
    Array.from({ length: 3900 }, () => [
      random() * 64,
      random() * 53,
      random() * 64,
      random(),
    ]).flat(),
  );
  const { origin, phase, screen, material } = drops;
  const tumble = phase.mul(133).add(clock.mul(1.3)).sin();
  const wind = vec3(
    clock.mul(whiteout.mul(7).add(3.6)),
    clock.mul(whiteout.mul(13).sub(16)),
    clock.mul(2.2),
  ).add(tumble.mul(whiteout));
  const span = vec3(64, 53, 64);
  const offset = origin.add(wind).sub(cameraPosition).div(span).fract().sub(0.5).mul(span);
  const point = cameraPosition.add(offset);
  const rain = wetness(point.z);
  const size = phase.mul(0.53).add(0.47);
  const dash = vec3(
    positionGeometry.y.mul(-0.34).add(screen.x.mul(0.038)),
    positionGeometry.y.mul(1.44),
    screen.z.mul(0.038),
  );
  material.positionNode = point.add(
    mix(dash, screen.mul(0.31), whiteout).mul(size, rain.max(whiteout)),
  );
  material.colorNode = vec3(0.71, 0.83, 0.98);
  material.opacityNode = smoothstep(0.28, 1, drops.radius)
    .oneMinus()
    .mul(
      size,
      whiteout.mul(0.46).add(0.48),
      smoothstep(1.6, 5, offset.length()),
      smoothstep(22, 32, offset.length()).oneMinus(),
    );
  const fumes = motes(
    ctx,
    Array.from({ length: 68 }, (_, index) => [
      index % 2 ? 6 : -6,
      1.9,
      random() * 6 - 3,
      random(),
    ]).flat(),
  );
  const age = fumes.phase.add(clock.mul(0.19)).fract();
  const closingSpan = closing.mul(5);
  const smoke = closedFord
    .abs()
    .greaterThan(0)
    .select(1, smoothstep(1, 10, blackout));
  fumes.material.positionNode = fumes.origin.add(
    vec3(age.pow2().mul(7), age.mul(11), closingSpan),
    fumes.screen.mul(age.mul(4.6).add(1.4), smoke),
  );
  const billow = paint.sample(uv().mul(0.34).add(fumes.phase, clock.mul(0.034))).r;
  fumes.material.colorNode = mix(
    vec3(1.96, 0.38, 0.047),
    vec3(0.044, 0.036, 0.029),
    smoothstep(0, 0.26, age),
  );
  fumes.material.opacityNode = smoothstep(0.03, 1, fumes.radius.add(billow.sub(0.5).mul(0.92)))
    .oneMinus()
    .mul(age.oneMinus(), 0.56);
  ctx.frame(() => {
    drops.cloud.visible = whiteout.value > 0 || !!witness.info.world?.rain;
    fumes.cloud.visible = closing.value !== 0;
  });
}

function barrows(ctx: FrontierContext) {
  const earth = new Carving();
  const seams = new Carving();
  for (const [root, site] of ctx.sim.year.ashen!.barrows.entries()) {
    const base = ctx.toWorld(site);
    const direction = -Math.sign(base.z);
    earth.at(base.toArray());
    for (let index = 0; index < 13; index++) {
      const angle = (index * tau) / 13;
      const east = Math.cos(angle) * (9.6 + Math.sin(index * 34));
      const north = Math.sin(angle) * (8.7 + Math.cos(index * 17));
      if (Math.abs(east) < 4.6 && north * direction > 0) continue;
      const tall = 3.7 + Math.sin(angle * 3 + root * 5) * 1.83;
      const fracture = Math.cos(index * 17);
      earth.at(
        [base.x + east, ctx.terrain.heightAt(base.x + east, base.z + north), base.z + north],
        angle - Math.PI / 2,
      );
      earth.lathe(
        0x596064,
        0,
        0,
        [
          [-8, 2.13, 1.26, -fracture, 0.29],
          [tall - 2.12, 1.64, 0.88],
          [tall - 2.05, 1.43, 0.79],
          [tall - 1.66, 1.48, 0.82],
          [tall - 1.61, 1.69, 0.93],
          [tall - 0.65, 1.59, 0.91, fracture * 0.15],
          [tall + 0.18, 0.87, 0.79, fracture * 0.64],
          [tall + 0.58 + fracture * 0.46, 0, 0, fracture * 0.78],
        ],
        4,
        Math.PI / 4,
      );
      earth.block(0x94835d, 0, tall - 1.86, 0, 2.18, 0.14, 1.25);
      for (const side of [-1, 1]) {
        earth.beam(0x9c8965, [0, tall - 2.18, 0.66], [side * 0.49, tall - 2.94, 0.7], 0.09);
        earth.beam(0x9c8965, [0, tall - 3.91, 0.74], [side * 0.49, tall - 2.94, 0.7], 0.09);
      }
    }
    const sill: Point = [
      base.x,
      ctx.terrain.heightAt(base.x, base.z + direction * 8.5),
      base.z + direction * 8.5,
    ];
    earth.at(sill);
    seams.at(sill);
    earth.block(0x182124, 0, 0.86, 0, 4.52, 3.44, 1.16);
    earth.lathe(
      0x696b60,
      0,
      0,
      [
        [2.29, 4.6, 1.83],
        [3.48, 4.24, 1.62, -0.24],
        [3.82, 3.1, 1.3],
        [3.89, 0],
      ],
      7,
    );
    seams.block(0x83b3be, 0, 1.92, direction * 0.74, 4.17, 0.105, 0.22);
    for (let slab = -3; slab <= 3; slab++) {
      const edge = slab * 0.58;
      earth.block(
        slab % 2 ? 0x232e32 : 0x303735,
        edge,
        0.56,
        direction * 0.64,
        0.55,
        2.59 + 0.08 * Math.sin(slab * 3.7),
        0.14,
      );
      earth.beam(
        0x908067,
        [edge - 0.28, 3.01, direction * 1.62],
        [edge, 2.63, direction * 1.66],
        0.087,
      );
      earth.beam(
        0x908067,
        [edge + 0.28, 3.01, direction * 1.62],
        [edge, 2.63, direction * 1.66],
        0.087,
      );
    }
    for (const side of [-1, 1]) {
      earth.lathe(
        0x4b5251,
        side * 2.65,
        0,
        [
          [-2, 1.42],
          [1.21, 1.06],
          [2.68, 0.91, 0.94, -side * 0.33],
        ],
        6,
      );
      for (let fork = 0; fork < 4; fork++) {
        const rings: Point[][] = [];
        for (let joint = 0; joint <= 18; joint++) {
          const travel = joint / 18;
          const along =
            direction *
            (4.7 + fork * 1.19 + travel * (4.9 - fork * 2.35) + 0.81 * Math.sin(travel * 8 + fork));
          const across = side * (13.82 - travel * (9.2 + fork * 0.62));
          const level = ctx.terrain.heightAt(base.x + across, sill[2] + along) - sill[1];
          const radius = (1 - travel) * (0.62 + Math.sin(joint * 0.88 + fork) * 0.19);
          rings.push(
            Array.from({ length: 6 }, (_, edge): Point => [
              across,
              level + Math.cos((edge * tau) / 6) * radius + 0.086,
              along + Math.sin((edge * tau) / 6) * radius,
            ]),
          );
        }
        earth.mantle(fork % 2 ? 0x46372a : 0x584435, rings);
      }
    }
    const wake = breaths[root];
    let next = site.next;
    let released = -Infinity;
    ctx.sim.onTick(({ tick, ashen }) => {
      if (site.next !== next && tick >= ashRules.wake && tick >= next) released = tick;
      if (site.until > tick || site.seals >= 3 || ashen?.ended) released = -Infinity;
      next = site.next;
    });
    const breath = motes(
      ctx,
      Array.from({ length: 76 }, (_, index) => [...sill, index / 76]).flat(),
    );
    ctx.frame(() => {
      const elapsed = ctx.sim.year.tick + ctx.sim.alpha - released;
      wake.value = smooth(elapsed / 3) * smooth((18 - elapsed) / 9);
      breath.cloud.visible = wake.value > 0;
      if (!breath.cloud.visible) return;
      for (let index = 0; index < breath.sources.count; index++) {
        const phase = index / breath.sources.count;
        const travel = (elapsed - phase * 9) / 8.9;
        const branch = index % 2 ? -1 : 1;
        const spread = smooth(travel / 0.48);
        const east =
          base.x +
          branch * (1.48 + spread * 5.8 + Math.sin(phase * 122 + travel * 6) * (1 + spread * 2.6));
        const north =
          sill[2] +
          direction *
            (1.07 + travel * (15 + 5 * Math.sin(phase * 24) + 1.8 * Math.cos(phase * 111)));
        const height =
          ctx.terrain.heightAt(east, north) + 0.52 + 0.47 * Math.cos(phase * 89 + travel * 9);
        breath.sources.setXYZW(index, east, height, north, Math.max(0, Math.min(1, travel)));
      }
      breath.sources.needsUpdate = true;
    });
    const age = breath.phase;
    const billow = age.mul(Math.PI).sin().max(0);
    breath.material.positionNode = breath.origin.add(
      breath.screen.mul(vec3(8.6, 3.3, 8.6), billow.mul(0.65).add(0.55)),
    );
    breath.material.colorNode = vec3(0.39, 0.64, 0.69);
    const vapor = paint.sample(uv().mul(0.31).add(breath.phase, clock.mul(0.025))).r;
    const roots = paint.sample(positionWorld.xz.mul(0.057)).r;
    breath.material.opacityNode = smoothstep(0.03, 0.97, breath.radius)
      .oneMinus()
      .mul(billow, vapor.pow2(), wake, 0.49, smoothstep(0.24, 0.57, roots));
  }
  ctx.scene.add(seams.mesh(new MeshBasicNodeMaterial({ vertexColors: true })));
  const granite = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  const stains = paint.sample(positionWorld.xz.add(positionWorld.y.mul(0.4)).mul(0.15));
  granite.colorNode = vec3(stains.g.add(0.43).mul(stains.r.add(0.58)));
  const tomb = earth.mesh(granite);
  tomb.castShadow = tomb.receiveShadow = true;
  ctx.scene.add(tomb);
}

function ravens(ctx: FrontierContext, visible: Set<string>) {
  const flock = new Carving();
  const random = dice(706);
  const seeds: number[] = [];
  const wings: number[] = [];
  const centers: number[] = [];
  for (let index = 0; index < 116; index++) {
    const turn = index % 6;
    const height = (turn >= 4 ? 120 : 28) + 21 * random() + 8 * turn;
    const center = [
      [-155, 30],
      [-77, -84],
      [44, 72],
      [101, -100],
      [388, -255],
      [366, 287],
    ][turn];
    const seed = turn * 173 + random() * 0.67;
    const x = center[0] + random() * 23,
      z = center[1] + random() * 30;
    flock.at([0, height, 0], 0, turn >= 4 ? 2.42 : 1.13);
    for (const side of [-1, 1]) {
      flock.face(0x14191c, [-0.19, 0, 0], [-0.08, 0.093, side * 0.41], [0.09, 0, 0], [0.28, 0, 0]);
      flock.face(0x151719, [-0.08, 0.093, 0.41 * side], [-0.18, 0.025, 0.79 * side], [0.09, 0, 0]);
      wings.push(0, 0.17, 0, 0, 0.17, 0.4, 0);
    }
    flock.face(0x171a21, [-0.36, 0.038, -0.13], [-0.36, 0.038, 0.13], [0.16, 0, 0]);
    wings.push(0, 0, 0);
    while (seeds.length < wings.length) {
      seeds.push(seed);
      centers.push(x, z);
    }
  }
  const material = new MeshBasicNodeMaterial({ vertexColors: true, side: DoubleSide });
  const birds = flock.mesh(material);
  birds.geometry.setAttribute('phase', new Float32BufferAttribute(seeds, 1));
  birds.geometry.setAttribute('flightCenter', new Float32BufferAttribute(centers, 2));
  const center = attribute<'vec2'>('flightCenter', 'vec2');
  birds.geometry.setAttribute('wing', new Float32BufferAttribute(wings, 1));
  const seed = attribute<'float'>('phase', 'float');
  const scatter = uniform(0);
  let alarm = -Infinity;
  ctx.sim.onTick(({ units, tick }) => {
    if (units.some((unit) => visible.has(unit.id) && unit.hit > 0 && tick - unit.hit < 3))
      alarm = ctx.time;
  });
  ctx.frame((dt, time) => {
    scatter.value += ((time - alarm < 7 ? 1 : 0) - scatter.value) * dt * 0.83;
  });
  const passage = wave.sub(center.distance(vec3(offering).xz), seed.mul(31).sin().mul(18));
  const fright = smoothstep(-24, 102, passage).mul(smoothstep(210, 640, passage).oneMinus());
  const angle = clock.mul(0.18).add(seed, scatter.add(fright).mul(seed.sin()));
  const flap = seed
    .mul(41)
    .add(clock.mul(13))
    .sin()
    .mul(attribute<'float'>('wing', 'float'), angle.sin().mul(0.4).add(0.65));
  // Align each silhouette with the tangent of its orbit. Bank harder
  // at the tight ends of the ellipse, including while the flock glides.
  const forward = vec3(angle.cos().mul(62), 0, angle.sin().mul(-33)).normalize();
  const bank = angle.sin().mul(angle.sin(), 0.23).add(0.09);
  const wing = positionGeometry.z;
  const body = positionGeometry.x;
  material.positionNode = vec3(
    center.x.add(angle.sin().mul(62), forward.x.mul(body)).sub(forward.z.mul(wing)),
    positionGeometry.y.add(
      angle.mul(3).sin().mul(4),
      wing.mul(bank),
      flap,
      scatter.mul(19),
      fright.mul(seed.mul(37).sin().mul(22).add(84)),
    ),
    center.y.add(angle.cos().mul(33), forward.z.mul(body), forward.x.mul(wing)),
  );
  birds.frustumCulled = false;
  ctx.scene.add(birds);
}

type Settlement = ReturnType<typeof towns>;

function gleaners(ctx: FrontierContext, witness: Witness, { doors, shelter }: Settlement) {
  const { visible } = witness;
  const shape = new Carving();
  // Pleat the actual skirt and shoulders. These rings are shared by every
  // instance, and the existing hem and arm weights still drive the movement.
  const rings = [
    [0.32, 0.32, 0.235, -0.042],
    [0.36, 0.314, 0.23, -0.041],
    [0.58, 0.26, 0.21, -0.016],
    [0.79, 0.21, 0.163, 0],
    [0.87, 0.18, 0.14, 0],
    [1.02, 0.193, 0.153, 0],
    [1.07, 0.204, 0.155, 0],
    [1.18, 0.23, 0.176, 0],
    [1.26, 0.235, 0.18, 0],
    [1.32, 0.224, 0.164, 0],
    [1.375, 0.134, 0.117, 0],
    [1.39, 0.074, 0.075, 0],
  ];
  const clothRings = rings.map(([y, w, d, offset]) =>
    Array.from({ length: 32 }, (_, i): Point => {
      const a = (i * tau) / 32;
      const fold = Math.sin(9 * a + y) * 0.049 + Math.cos(4 * a - 3 * y) * 0.024;
      return [
        Math.cos(a) * w * (1 + fold),
        y + fold * 0.083,
        Math.sin(a) * d * (1 + fold) + offset,
      ];
    }),
  );
  shape.mantle(0x87472e, clothRings);
  shape.lathe(
    0x372c27,
    0,
    0,
    [
      [0.87, 0.2, 0.16],
      [0.97, 0.2, 0.16],
    ],
    16,
  );
  const face = ctx.sim.year.household && crowdFace(ctx.scene);
  if (face) {
    shape.lathe(
      0xa07956,
      0,
      0,
      [
        [1.27, 0.076],
        [1.39, 0.067],
        [1.46, 0.074],
      ],
      12,
    );
  } else
    shape.lathe(
      0xa07956,
      0,
      0.046,
      [
        [1.28, 0.081],
        [1.36, 0.072, 0.12],
        [1.405, 0.098, 0.134],
        [1.475, 0.119, 0.146],
        [1.6, 0.125],
      ],
      14,
    );
  shape.lathe(
    0xc2ab83,
    0,
    -0.069,
    [
      [1.18, 0.21, 0.16],
      [1.35, 0.23, 0.17],
      [1.56, 0.16, 0.16],
      [1.626, 0.135, 0.141],
      [1.68, 0.094, 0.098],
      [1.709, 0.05],
      [1.72, 0],
    ],
    16,
  );
  // Keep the hairline above the eyes even from the elevated saddle camera.
  // A side part rises above the brow and tapers back into the crown.
  const fringe = [
    [1.55, 0.122, 0.048, 0.094],
    [1.583, 0.137, 0.076, 0.083],
    [1.629, 0.129, 0.086, 0.067],
    [1.679, 0.104, 0.079, 0.035],
    [1.706, 0.064, 0.065, -0.01],
    [1.717, 0.012, 0.012, -0.064],
  ];
  shape.mantle(
    0xc5ac7d,
    fringe.map(([y, w, d, center], row) =>
      Array.from({ length: 24 }, (_, i): Point => {
        const angle = (i * tau) / 24;
        const side = Math.cos(angle);
        const front = Math.sin(angle);
        const sweep = Math.max(0, front) * Math.max(0, 1 - row / 4);
        const lock = Math.sin(8 * angle + row * 0.65);
        return [
          w * side,
          y + sweep * (0.026 + 0.017 * side + 0.006 * lock),
          center + d * front + sweep * 0.005 * lock,
        ];
      }),
    ),
  );
  // Wrap the apron around the hips instead of suspending a flat rectangle
  // in front of the legs. A separate belt holds its upper edge.
  for (let i = -8; i < 8; i++) {
    const pleat = (n: number, y: number, width: number, depth: number): Point => {
      const a = n * 0.114;
      const crease = 0.009 * Math.sin(n * 2.16 + y);
      return [Math.sin(a) * width, y + crease * 0.5, Math.cos(a) * depth + crease + 0.012];
    };
    shape.face(
      0xab946f,
      pleat(i, 0.399, 0.319, 0.23),
      pleat(i + 1, 0.399, 0.319, 0.23),
      pleat(i + 1, 0.9, 0.2, 0.167),
      pleat(i, 0.9, 0.2, 0.167),
    );
  }
  shape.lathe(
    0x885738,
    0,
    0,
    [
      [0.886, 0.21, 0.18],
      [0.926, 0.209, 0.181],
    ],
    16,
  );
  shape.lathe(
    0xb1864e,
    0,
    0.18,
    [
      [0.881, 0.034, 0.01],
      [0.908, 0.049, 0.013],
      [0.935, 0.034, 0.01],
    ],
    8,
  );
  if (!face)
    shape.lathe(
      0xb37e54,
      0,
      0.181,
      [
        [1.441, 0.022, 0.037],
        [1.472, 0.026, 0.046],
        [1.52, 0.009, 0.014],
      ],
      5,
    );
  if (!face) shape.beam(0x63382d, [-0.034, 1.414, 0.181], [0.034, 1.414, 0.181], 0.012);
  for (let fold = -3; fold <= 3; fold++) {
    const angle = fold * 0.44;
    const across = Math.sin(angle);
    const along = -Math.cos(angle);
    shape.face(
      fold % 2 ? 0x743722 : 0x994f2e,
      [across * 0.325 - 0.038, 0.327, along * 0.235 - 0.063],
      [across * 0.32 + 0.034, 0.344, along * 0.24 - 0.063],
      [across * 0.189, 0.88, along * 0.151],
    );
  }
  shape.beam(0x967954, [0, 1.63, -0.186], [0.021, 1.34, -0.246], 0.023);
  for (const side of [-1, 1]) {
    shape.beam(0xac916a, [side * 0.185, 1.32, -0.164], [0, 1.36, -0.247], 0.043);
    shape.face(
      0xd1b889,
      [side * 0.048, 1.367, -0.24],
      [0, 1.37, -0.254],
      [side * 0.089, 1.144, -0.241],
    );
    shape.beam(0x513420, [side * 0.15, 0.91, -0.107], [side * 0.01, 0.925, -0.17], 0.052);
    if (!face)
      shape.beam(0x512e22, [side * 0.023, 1.53, 0.185], [side * 0.082, 1.541, 0.15], 0.012, 0.016);
    if (!face)
      shape.beam(
        0x36251d,
        [side * 0.029, 1.503, 0.185],
        [side * 0.079, 1.515, 0.154],
        0.012,
        0.018,
      );
    shape.lathe(
      0xe0c69a,
      side * 0.129,
      0.065,
      [
        [1.305, 0.012, 0.013, side * 0.023, -0.017],
        [1.369, 0.048, 0.054, side * 0.02, -0.007],
        [1.463, 0.039, 0.066, side * 0.009],
        [1.556, 0.033, 0.067],
        [1.607, 0.034, 0.055, -side * 0.031],
      ],
      12,
    );
    shape.beam(0xdab988, [side * 0.189, 1.32, 0.123], [0, 1.22, 0.186], 0.069, 0.066);
    shape.beam(0x674135, [side * 0.145, 0.87, 0.138], [side * 0.235, 0.412, 0.175], 0.018);
    shape.lathe(
      0x342a23,
      side * 0.113,
      0,
      [
        [0.008, 0.074, 0.151, 0, 0.054],
        [0.036, 0.079, 0.158, 0, 0.054],
        [0.079, 0.075, 0.139, 0, 0.043],
        [0.125, 0.065, 0.086],
        [0.17, 0.058, 0.07],
        [0.296, 0.079, 0.092, 0, -0.015],
        [0.36, 0.078, 0.086],
        [0.433, 0.069, 0.077, 0, 0.018],
        [0.47, 0.075, 0.086, 0, 0.022],
        [0.54, 0.084, 0.091],
        [0.74, 0.096, 0.106],
      ],
      12,
    );
    shape.lathe(
      0x968164,
      side * 0.22,
      0,
      [
        [0.89, 0.048, 0.052, side * 0.11, 0.23],
        [0.916, 0.05, 0.054, side * 0.109, 0.212],
        [0.931, 0.062, 0.071, side * 0.108, 0.193],
        [0.963, 0.069, 0.077, side * 0.102, 0.128],
        [1.01, 0.079, 0.084, side * 0.094, 0.052],
        [1.043, 0.072, 0.073, side * 0.088, 0.029],
        [1.066, 0.082, 0.084, side * 0.078, 0.026],
        [1.1, 0.077, 0.075, side * 0.066, 0.034],
        [1.216, 0.096, 0.097, side * 0.014, 0.008],
        [1.28, 0.082],
        [1.314, 0.054],
        [1.33, 0],
      ],
      12,
    );
    // Cuff, palm and curled fingers share the freight pivot at y = 0.86.
    shape.lathe(0x774027, side * 0.33, 0.23, [
      [0.887, 0.051, 0.056],
      [0.901, 0.053, 0.059, 0, -0.008],
      [0.919, 0.051, 0.056, 0, -0.018],
    ]);
    shape.lathe(
      0xc09968,
      side * 0.33,
      0.25,
      [
        [0.828, 0.025, 0.041],
        [0.847, 0.036, 0.053],
        [0.877, 0.035, 0.045, 0, -0.006],
        [0.912, 0.031, 0.037, 0, -0.019],
      ],
      10,
    );
    for (let i = 0; i < 4; i++) {
      const knuckle = 0.801 + Math.abs(i - 2) * 0.006;
      shape.lathe(
        0xc09968,
        side * 0.345,
        0.218 + i * 0.021,
        [
          [knuckle - 0.005, 0, 0, -side * 0.03],
          [knuckle, 0.017, 0.009, -side * 0.018],
          [0.83, 0.016, 0.012],
          [0.858, 0.012, 0.01],
        ],
        6,
      );
    }
    shape.lathe(
      0xc09968,
      side * 0.304,
      0.278,
      [
        [0.825, 0.003, 0.005],
        [0.839, 0.014, 0.016],
        [0.872, 0.018, 0.021, side * 0.008],
      ],
      6,
    );
    // A welt and boot tops make the knee break visible from the street.
    shape.lathe(0x573723, side * 0.113, 0, [
      [0.29, 0.082, 0.094, 0, -0.015],
      [0.316, 0.086, 0.096, 0, -0.01],
      [0.329, 0.079, 0.089, 0, -0.007],
    ]);
    shape.lathe(0x231c18, side * 0.113, 0.054, [
      [0.007, 0.076, 0.153],
      [0.025, 0.081, 0.161],
    ]);
  }
  const material = new MeshLambertNodeMaterial({ vertexColors: true });
  // Weld matching cloth panels before lighting. Different dyes keep their seams.
  const panels = shape.mesh(material).geometry;
  panels.deleteAttribute('normal');
  let geometry = mergeVertices(panels);
  geometry.computeVertexNormals();
  // Mark the shared carving once. Fabric, hair and skin must stay independent
  // even when the same work clothes are worn by different people.
  const pigment = geometry.getAttribute('color');
  const clothPoint = geometry.getAttribute('position');
  const clothNormal = geometry.getAttribute('normal');
  const zones = new Float32BufferAttribute(new Float32Array(pigment.count * 3), 3);
  const hair = new Set([0xc2ab83, 0xc5ac7d, 0x967954, 0xac916a, 0xd1b889, 0xe0c69a]);
  const skin = new Set([0xa07956, 0xb37e54, 0xc09968]);
  const wool = new Set([0x87472e, 0x743722, 0x994f2e]);
  const sample = new Color();
  for (let i = 0; i < pigment.count; i++) {
    const id = sample.fromBufferAttribute(pigment, i).getHex();
    const tailored = wool.has(id) ? 1 : id === 0xab946f || id === 0x674135 ? 0.5 : 0;
    // Reserve the negative half of this channel for the complete sleeve.
    // A width mask used to drag the edge of the coat with the wrist.
    const arm = id === 0x968164 || id === 0x774027 || id === 0xc09968;
    zones.setXYZ(i, Number(hair.has(id)), Number(skin.has(id)), arm ? -1 : tailored);
    // Dye undyed wool, not rust-red wool. Preserve the fold shading and keep
    // leather, linen, skin and hair on their original material colours.
    if (wool.has(id)) {
      const value = id === 0x743722 ? 0.26 : id === 0x994f2e ? 0.47 : 0.38;
      sample.setRGB(value, value * 0.94, value * 0.85);
    }
    const boot = id === 0x342a23 || id === 0x573723;
    if (tailored || boot || id === 0x968164 || id === 0x774027) {
      // Bake contact shade before instancing. Seams and dust travel with
      // the cloth instead of sliding across it as people turn.
      const x = clothPoint.getX(i),
        y = clothPoint.getY(i),
        z = clothPoint.getZ(i);
      const shadow = 0.24 * smooth(-clothNormal.getY(i));
      const belt = tailored ? 0.22 * smooth(1 - Math.abs(y - 0.92) * 8) : 0;
      const fray = 0.06 * Math.sin(65 * y + 34 * z + 93 * x);
      sample.multiplyScalar(1 + fray - shadow - belt);
      if (boot || (tailored && y < 0.42)) {
        const dust = (boot ? 0.024 : 0.044) * smooth((0.42 - y) * 10);
        sample.r += dust;
        sample.g += dust * 0.68;
        sample.b += dust * 0.4;
      }
      pigment.setXYZ(i, sample.r, sample.g, sample.b);
    }
  }
  geometry.setAttribute('tailoring', zones);
  if (face) geometry = mergeGeometries([geometry, face]);
  const villagers = witness.villages.flatMap((village, index) =>
    [-1, 1].map((side) => {
      const site = metres(village);
      const angle = village.id === 'fenacre' ? -0.2 : index * 2.4;
      const cart = new Object3D();
      const { x: east, z: north, yaw } = cartYard(site, angle);
      cart.position.set(east, ctx.terrain.heightAt(east, north) + 2.07, north);
      cart.rotation.set(1.46, -yaw, 0, 'YXZ');
      cart.scale.setScalar(1.31);
      cart.updateMatrix();
      const start = site.x + Math.sign(site.x) * 18.5;
      const distance = ([east, , north]: Point) =>
        Math.hypot(east - start, north - site.z - side * 8);
      const keeper = village.id === 'fenacre' && side === 1;
      const refuge = keeper
        ? shelter.threshold
        : doors.reduce((best, next) => (distance(next) < distance(best) ? next : best));
      return {
        village,
        contact: new Vector3(),
        heading: NaN,
        stridePhase: site.z * 0.31 + side * 1.63,
        pace: 0,
        nearby: false,
        reaction: 0,
        keeper,
        site,
        cart,
        reaper: village.kind === 'farm' && side === 1,
        delivered: false,
        carrying: false,
        side,
        start,
        refuge,
        fleeing: false,
        safe: 0,
        interrupted: -1,
        timeAway: 0,
        dropped: false,
        travel: 0,
        phase: site.z * 0.31 + side * 1.63,
      };
    }),
  );
  const stall = ctx.sim.year.breakfast ? ctx.toWorld(seller) : null;
  // Cosmetic seed stays local. Replays and combat keep their original simulation seed.
  let citySeed = ctx.sim.year.seed;
  if (ctx.sim.year.household) {
    try {
      const key = 'ashen.ardea.crowd';
      const seed =
        Number(localStorage.getItem(key)) >>> 0 ||
        crypto.getRandomValues(new Uint32Array(1))[0] ||
        1;
      localStorage.setItem(key, String(seed));
      citySeed ^= seed;
    } catch {
      /* Storage disabled. Use the campaign seed. */
    }
  }
  // Leave the cart road, kitchen queue and the two family escape paths clear.
  // Locals keep walking along the shopfronts throughout the handoff to play.
  const frontages = [
    [-272, -2.98],
    [-271, -1.91],
    [-270, 1.94],
    [-271.4, 3.02],
    [-259, -5.47],
    [-252, -5.6],
    [-247.3, 5.24], // Stay on the shop side of the hitch exit to Rook.
    [-248.6, -4.21],
    [-243.6, -5.45],
    [-239.8, -4.27],
    [-238.15, 6.35],
    [-236.5, 5.3],
  ];
  let marketLanes = false;
  const residents = Array.from({ length: ctx.sim.year.household ? 13 : 0 }, (_, i) => {
    const lane = (i - 1) % 4;
    const home =
      i === 0
        ? -264
        : -266 +
          Math.floor((i - 1) / 4) * 10 +
          [-2, 2.4, -0.4, 3.8, 1, 0, 2.9, 1.5, 3, -1.8, 0.8, -3][i - 1];
    return {
      home,
      // Keep the through lane clear for both cart teams, even while walkers wait.
      pos: new Vector3(home, 0, i === 0 ? -5 : [-2.98, -1.91, 1.94, 3.02][lane]),
      heading: i ? Math.PI / 2 : 0,
      sign: i % 2 ? 1 : -1,
      wait: (i * 1.73) % 2.9,
      ...gaitFor(i),
      turns: 0,
      blocked: 0,
      hasLoad: true,
      pace: 0,
    };
  });
  const marketCount = residents.length;
  const firstExtra = marketCount + 4 + workRoutes.length;
  const vendors = new Map<number, { x: number; z: number; yaw: number; id: string; lot: number }>();
  if (residents.length) {
    const y = ctx.sim.year;
    const farm = farmStop(y.villages!.find((v) => v.id === 'fenacre')!);
    const landing = riverStop(y.seats.find((s) => s.id === 'glasscourt')!);
    for (const site of [farm, landing]) {
      const pos = ctx.toWorld(site);
      pos.x += 0.95;
      residents.push({ ...residents[0], home: pos.x, pos });
    }
    for (const [x, z, heading] of [
      [-226.45, -9.25, 0],
      [-246.65, 4.65, Math.PI],
    ]) {
      residents.push({ ...residents[0], home: x, heading, pos: new Vector3(x, 0, z) });
    }
    for (const [x, z, u, v, t] of workRoutes) {
      const id = residents.length;
      const sign = id % 3 === 0 ? -1 : 1;
      residents.push({
        ...residents[0],
        ...gaitFor(id),
        sign,
        heading: Math.atan2(sign * (u - x), sign * (v - z)),
        pos: new Vector3(x + (u - x) * t, 0, z + (v - z) * t),
      });
    }
    if (ctx.terrain.island)
      for (let i = 1; i < fruitStandCount; i++)
        residents.push({ ...residents[0], pos: new Vector3() });
    residents.push({ ...residents[0], pos: new Vector3(dock[0], 0, dock[1]) });
  }
  const firstRoute = marketCount + 4;
  const streetView = new Frustum();
  const projection = new Matrix4();
  const travelers = ctx.terrain.island ? traffic(ctx, citySeed) : undefined;
  function inStreetView(position: Vector3) {
    return !travelers || streetView.containsPoint(position);
  }
  const capacity =
    villagers.length + Number(!!stall) + residents.length + (travelers ? crowdLimit : 0);
  const group = new InstancedMesh(geometry, material, capacity);
  const shade = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    color: 0x1c1512,
  });
  shade.opacityNode = smoothstep(0.065, 0.49, uv().sub(0.5).length()).oneMinus().mul(0.89);
  const contact = new InstancedMesh(
    new PlaneGeometry(0.71, 1.04).rotateX(-Math.PI / 2),
    shade,
    capacity * 2,
  );
  contact.frustumCulled = false;
  ctx.scene.add(contact);
  const sole = new Object3D();
  const load = new Carving();
  for (let stalk = 0; stalk < 17; stalk++) {
    const angle = (stalk * tau) / 17;
    const across = Math.cos(angle) * 0.21;
    const along = Math.sin(angle) * 0.21;
    load.beam(
      stalk % 2 ? 0xbe9856 : 0x937337,
      [across, -0.63, along],
      [across * 0.56, 0, along * 0.56],
      0.076,
    );
    load.beam(
      0xcaab68,
      [across * 0.56, 0, along * 0.56],
      [across * 1.2, 0.51 + 0.13 * Math.sin(stalk * 14), along * 1.16],
      0.077,
    );
  }
  load.lathe(
    0x523b22,
    0,
    0,
    [
      [-0.087, 0.177],
      [0.03, 0.168],
    ],
    9,
  );
  const sacks = new InstancedMesh(
    load.mesh(material).geometry,
    new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide }),
    capacity * 2,
  );
  sacks.frustumCulled = false;
  sacks.castShadow = sacks.receiveShadow = true;
  const bundle = new Object3D();
  // Suspended loads pivot at the same grip used for workshop exchanges.
  const urn = new Carving(),
    basket = new Carving(),
    timber = new Carving();
  urn.lathe(0xb95a31, 0, 0, [
    [-0.56, 0],
    [-0.56, 0.09],
    [-0.4, 0.16],
    [-0.31, 0.166],
    [-0.23, 0.09],
    [-0.145, 0.062],
    [-0.13, 0.077],
    [-0.118, 0.074],
    [-0.118, 0.05],
  ]);
  urn.lathe(0xefbc72, 0, 0, [
    [-0.38, 0.164],
    [-0.325, 0.169],
  ]);
  urn.lathe(0x246767, 0, 0, [
    [-0.36, 0.168],
    [-0.34, 0.169],
  ]);
  basket.lathe(0x975224, 0, 0, [
    [-0.46, 0],
    [-0.46, 0.115, 0.18],
    [-0.22, 0.16, 0.26],
    [-0.21, 0.135, 0.23],
  ]);
  for (let i = 0; i < 5; i++)
    basket.lathe(0xd9a359, 0, 0, [
      [-0.43 + i * 0.05, 0.125 + i * 0.01, 0.195 + i * 0.017],
      [-0.414 + i * 0.05, 0.128 + i * 0.01, 0.2 + i * 0.017],
    ]);
  for (const side of [-1, 1]) {
    urn.beam(0x76361e, [0, -0.225, side * 0.09], [0, 0, side * 0.045], 0.032);
    basket.beam(0x683f24, [0, -0.23, side * 0.24], [0, 0, side * 0.04], 0.028);
    basket.lathe(
      0x86b3c1,
      side * 0.058,
      side * 0.06,
      [
        [-0.25, 0],
        [-0.21, 0.056, 0.21],
        [-0.16, 0.04, 0.145],
        [-0.15, 0],
      ],
      8,
    );
  }
  for (const body of [urn, basket])
    body.beam(0x63341c, [-0.018, 0, 0], [0.018, 0, 0], 0.033, 0.119);
  for (const x of [-0.076, 0.076])
    for (const z of [-0.076, 0.076]) {
      const end = 0.64 + x - z * 0.4;
      timber.lathe(
        x * z > 0 ? 0x65422b : 0x886142,
        x,
        z,
        [
          [-end, 0.077],
          [end, 0.075],
        ],
        7,
      );
      for (const side of [-1, 1])
        timber.lathe(
          0xe6b678,
          x,
          z,
          [
            [side * end, 0.075],
            [side * end, 0],
          ],
          7,
        );
    }
  for (const y of [-0.34, 0.34])
    timber.lathe(
      0xaa7d45,
      0,
      0,
      [
        [y, 0.186],
        [y + 0.055, 0.186],
      ],
      8,
    );
  function batch(shape: Carving) {
    const m = new InstancedMesh(shape.mesh(sacks.material).geometry, sacks.material, crowdLimit);
    m.frustumCulled = false;
    m.castShadow = m.receiveShadow = true;
    m.visible = false;
    if (travelers) ctx.scene.add(m);
    return m;
  }
  const freight = { water: batch(urn), fish: batch(basket), wood: batch(timber) };
  const cargoBatches = Object.values(freight);
  const straw = new Carving();
  straw.lathe(
    0xc9944c,
    0,
    0,
    [
      [-0.025, 0.34],
      [0.018, 0.325],
      [0.045, 0.191],
      [0.137, 0.154],
      [0.166, 0.127],
      [0.177, 0.081],
      [0.175, 0],
    ],
    24,
  );
  straw.lathe(
    0x6e3921,
    0,
    0,
    [
      [0.045, 0.196],
      [0.078, 0.179],
    ],
    24,
  );
  const hats = new InstancedMesh(straw.mesh(material).geometry, sacks.material, capacity);
  hats.frustumCulled = false;
  hats.castShadow = hats.receiveShadow = true;
  const brim = new Object3D();
  let covered = 0;
  function hat(seed: number, gaze: number) {
    if (seed % 3 >= 1) return;
    brim.position.set(0.015 * Math.sin(gaze), 1.599, 0.015 * Math.cos(gaze));
    brim.rotation.set(0.1 * Math.sin(seed), gaze, 0, 'YXZ');
    const span = 0.77 + 0.26 * (seed % 1);
    brim.scale.set(span, 1.15 - (seed % 1) * 0.23, 0.5 + 0.5 * span);
    brim.updateMatrix();
    hats.setMatrixAt(covered++, brim.matrix.premultiply(person.matrix));
  }
  ctx.scene.add(sacks, hats, group);
  // One instance buffer for the crowd so vertex bindings fit WebGPU's baseline limit.
  const people = new InstancedInterleavedBuffer(new Float32Array(capacity * 19), 19);
  const portraits = new InterleavedBufferAttribute(people, 4, 0);
  geometry.setAttribute('portrait', portraits);
  // Stable identity survives sorting, crowd culling and revisits.
  function portrait(slot: number, id: number) {
    let n = Math.imul(id ^ citySeed, 0x7feb352d);
    n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
    portraits.setXYZW(
      slot,
      (n & 255) / 255,
      ((n >>> 8) & 255) / 255,
      ((n >>> 16) & 255) / 255,
      (n >>> 24) / 255,
    );
  }
  const traits = attribute<'vec4'>('portrait', 'vec4');
  const zone = attribute<'vec3'>('tailoring', 'vec3');
  const stride = new InterleavedBufferAttribute(people, 4, 4);
  geometry.setAttribute('stride', stride);
  const movement = new InterleavedBufferAttribute(people, 4, 8);
  geometry.setAttribute('movement', movement);
  const motion = attribute<'vec4'>('movement', 'vec4');
  const apron = smoothstep(0.18, 0.24, positionGeometry.z).mul(
    zone.z.mul(2).clamp(),
    smoothstep(0.38, 0.81, positionGeometry.y).oneMinus(),
  );
  const glance = smoothstep(1.29, 1.45, positionGeometry.y).mul(motion.w);
  const head = smoothstep(1.31, 1.44, positionGeometry.y);
  const jaw = head.mul(smoothstep(1.36, 1.52, positionGeometry.y).oneMinus(), zone.y);
  const width = head.mul(traits.z.sub(0.5), 0.21).add(jaw.mul(traits.w.sub(0.5), 0.32));
  const trim = zone.x.mul(smoothstep(1.15, 1.57, positionGeometry.y).oneMinus(), traits.z);
  const hemLift = zone.z
    .mul(2)
    .clamp()
    .mul(smoothstep(0.39, 0.87, positionGeometry.y).oneMinus(), traits.w.mul(0.72).add(0.28));
  const turnX = positionGeometry.x
    .mul(glance.cos().mul(width.add(1)).sub(1))
    .add(positionGeometry.z.mul(glance.sin()))
    .sub(positionGeometry.x.mul(hemLift, 0.23), positionGeometry.x.mul(trim, 0.35));
  const turnZ = positionGeometry.z
    .mul(glance.cos().sub(1))
    .sub(positionGeometry.x.mul(glance.sin()))
    .add(apron.mul(motion.z), trim.mul(0.061));
  const gait = attribute<'vec4'>('stride', 'vec4');
  const side = smoothstep(-0.03, 0.03, positionGeometry.x).mul(2).sub(1);
  const articulation = new InterleavedBufferAttribute(people, 4, 15);
  geometry.setAttribute('articulation', articulation);
  const joints = attribute<'vec4'>('articulation', 'vec4');
  const y = positionGeometry.y;
  const z = positionGeometry.z;
  // Two segments from ankle to hip. The robe follows the knee above the
  // ankle, but the boot rolls around its own pivot below the shin.
  const ankle = y.sub(0.125).div(0.335).clamp().oneMinus();
  const thigh = y.sub(0.46).div(0.34).clamp().oneMinus();
  const knee = thigh.sub(ankle);
  const leg = ankle.add(knee.mul(0.5));
  const lift = side.mul(gait.w).max(0);
  const bend = mix(joints.x, joints.y, side.mul(0.5).add(0.5));
  const pitch = joints.z.mul(side.mul(gait.w).greaterThan(0).select(1, 0));
  const boot = smoothstep(0.125, 0.215, y).oneMinus();
  const pivot = y.sub(0.105);
  const rockerZ = boot.mul(pivot.add(z.mul(pitch, 0.5)), pitch).negate();
  // Remove the instance's forward lean from the sole, even during a handoff.
  const rockerY = boot.mul(z.mul(pitch.sub(joints.w)).sub(pivot.mul(pitch, pitch, 0.5)));
  // Negative brace values use the same arm for the workshop handoff.
  const sleeve = zone.z.negate().max(0);
  const left = sleeve.mul(side.negate().max(0));
  const forearm = smoothstep(0.92, 1.046, y).oneMinus();
  const upper = smoothstep(0.916, 1.31, y).oneMinus();
  const holding = left.mul(gait.z.abs().min(1));
  const brace = holding.mul(upper);
  const reach = left.mul(upper, gait.z.negate().max(0));
  // A free forearm hangs near the hip. Its elbow leads the hand forward.
  // Blend back to the original grip when lifting a pack or making a sale.
  const free = sleeve.sub(holding);
  const swing = gait.x.sub(gait.y).mul(side, traits.w.mul(0.09).add(0.3));
  const arm = free.mul(upper);
  const drop = free.mul(forearm, traits.w.mul(0.052).add(0.14));
  const footZ = mix(gait.x, gait.y, side.mul(0.5).add(0.5));
  // Roll through the shoulders as the weight transfers. The head counters
  // the roll, the hips stay planted and a carrying hand keeps its grip.
  const chest = smoothstep(0.94, 1.26, positionGeometry.y).mul(head.oneMinus());
  const counter = chest.mul(gait.x.sub(gait.y), positionGeometry.x, 0.31);
  const roll = chest.mul(gait.w, 0.27);
  const forward = turnZ.add(
    leg.mul(footZ),
    knee.mul(bend),
    rockerZ,
    arm.mul(swing).sub(drop),
    reach.mul(0.21),
    counter,
  );
  const vertical = leg
    .mul(lift.sub(gait.w.abs().mul(0.24)))
    .add(rockerY, knee.mul(bend, footZ, 1.48), brace.mul(0.52), arm.mul(swing, swing.add(0.058)))
    .sub(reach.mul(0.21), drop.mul(0.46));
  material.positionNode = positionLocal.add(
    vec3(
      turnX.add(roll).mul(motion.y).add(forward.mul(motion.x)),
      apron.mul(motion.z.abs(), 0.34).add(trim.mul(0.29), hemLift.mul(0.284), vertical),
      forward.mul(motion.y).sub(turnX.add(roll).mul(motion.x)),
    ),
  );
  const welcome = positionWorld.sub(vec3(...shelter.threshold)).sub(vec3(0, 1, 0));
  Object.assign(material, {
    emissiveNode: vec3(0.147, 0.038, 0.009).mul(
      welcome.length().mul(-0.92).exp(),
      shelter.door.sin().abs(),
    ),
  });
  group.castShadow = group.receiveShadow = true;
  group.frustumCulled = false;
  const person = new Object3D();
  ctx.sim.onTick(({ units, tick }) => {
    for (const walker of villagers) {
      const danger = units.some(
        (unit) =>
          visible.has(unit.id) &&
          unit.hp > 0 &&
          (unit.x * SCALE - walker.site.x) ** 2 + (unit.z * SCALE - walker.site.z) ** 2 <
            (unit.kind === 'commander' || unit.kind === 'scout' ? 49 : 32) ** 2,
      );
      if (danger) walker.safe = tick + 4;
      walker.fleeing = tick < walker.safe;
    }
  });
  const tints = [0xffdf86, 0x679ec4, 0xf2aa98, 0x639879, 0x856379, 0xe2dbc1, 0x895437].map(
    (c) => new Color(c),
  );
  const styles = residents.map((resident, i) => {
    const rand = dice(citySeed ^ Math.imul(i + 1, 0x9e3779b1));
    Object.assign(resident, gaitFor(Math.floor(rand() * 100000)));
    // Cycle through neighbouring shopfronts without dressing a whole row alike.
    const tint = tints[(i * 3 + (citySeed >>> 0)) % tints.length]
      .clone()
      .offsetHSL((rand() - 0.5) * 0.065, 0, rand() * 0.18 - 0.09);
    if (i === residents.length - 1 || workRoutes[i - firstRoute]?.[6] === 'foreman')
      tint.setHex(0xffbc27);
    return { tint, width: 0.86 + rand() * 0.27, height: 0.93 + rand() * 0.16 };
  });
  const dyes = new InterleavedBufferAttribute(people, 3, 12);
  geometry.setAttribute('fabric', dyes);
  const fabric = attribute<'vec3'>('fabric', 'vec3');
  // Dye only wool. A position mask painted boots, belts and linen with the
  // tunic colour and left a pale band around the hem of every wide skirt.
  const cloth = smoothstep(0.5, 1, zone.z);
  const complexion = mix(vec3(0.48, 0.34, 0.31), vec3(1.63, 1.42, 1.31), traits.x);
  const locks = mix(vec3(0.053, 0.045, 0.042), vec3(0.53, 0.4, 0.33), traits.y.mul(traits.y));
  const covering = mix(locks, fabric, smoothstep(0.72, 0.77, traits.w));
  material.colorNode = mix(mix(mix(vec3(1), fabric, cloth), complexion, zone.y), covering, zone.x);
  const feet = crowdPose();
  const pivotStep = crowdTurns();
  function walkCycle(
    slot: number,
    phase: number,
    stepLength: number,
    pace: number,
    id: number,
    walker: object,
    heading: number,
    now: number,
    width = 1,
  ) {
    crowdStep(feet, phase, stepLength, pace, id ^ citySeed);
    pivotStep(feet, walker, heading, now, pace, width);
    articulation.setXYZ(slot, feet.leftBend, feet.rightBend, feet.pitch);
  }
  const detours = [0, 0.52, -0.52, 1.04, -1.04, 1.59, -1.59];
  let sellerReaction = 0;
  let lastPayrollTime = 0;
  ctx.frame((dt) => {
    const payroll = ctx.payrollTime;
    if (payroll !== undefined) {
      dt = payroll - lastPayrollTime;
      lastPayrollTime = payroll;
    }
    const speed = payroll === undefined ? ctx.sim.speed : 1;
    const grid = ctx.terrain.solids,
      hero = ctx.commander.position;
    grid?.beginCrowd();
    const blend = 1 - Math.exp(-10 * dt);
    let count = 0;
    let loads = 0;
    for (const m of cargoBatches) m.count = 0;
    covered = 0;
    const eye = ctx.camera.position;
    const now = payroll ?? ctx.sim.year.tick + ctx.sim.alpha;
    if (travelers) crowdFrustum(streetView, projection, ctx.camera, sunward.value);
    for (let index = 0; index < villagers.length; index++) {
      const walker = villagers[index];
      const { site, side, start, refuge, fleeing, phase, cart } = walker;
      if (winter.value > 0.42 || derelict(walker.village)) {
        if (walker.keeper) shelter.hand.value = shelter.door.value = shelter.shutter.value = 0;
        continue;
      }
      const harvestRun = walker.reaper && harvest.value > 0.78;
      if (fleeing && walker.interrupted < 0) {
        walker.interrupted = now;
        walker.dropped = harvestRun && (now - walker.timeAway) % 28 < 13.61;
      }
      const workTime = (walker.interrupted >= 0 ? walker.interrupted : now) - walker.timeAway;
      const trip = workTime % 28;
      const outward = smooth((trip - 0.9) / 11.1);
      const unload = smooth((trip - 12.1) / 1.51);
      const progress = outward - smooth((trip - 14.1) / 12.8);
      if (harvestRun && !fleeing && walker.travel === 0) {
        if (unload === 1 && walker.carrying) walker.delivered = true;
        walker.carrying = unload < 1;
      } else walker.carrying = false;
      if (walker.delivered) sacks.setMatrixAt(loads++, cart.matrix);
      const run = fleeing ? 1 : -1;
      walker.travel = Math.max(
        0,
        Math.min(1, walker.travel + dt * speed * run * (fleeing ? 0.204 : 0.096)),
      );
      if (walker.keeper) {
        shelter.hand.value =
          smooth((walker.travel - 0.77) / 0.076) * (1 - smooth((walker.travel - 0.879) / 0.085));
        shelter.door.value =
          -1.57 *
          smooth((walker.travel - (fleeing ? 0.71 : 0.79)) / (fleeing ? 0.13 : 0.083)) *
          (1 - smooth((walker.travel - 0.963) / 0.037));
        shelter.shutter.value = 2.81 * (1 - smooth((walker.travel - 0.96) / 0.04));
      }
      if (!walker.travel && !fleeing && walker.interrupted >= 0) {
        walker.timeAway += now - walker.interrupted;
        walker.interrupted = -1;
        walker.dropped = false;
        walker.carrying = harvestRun && unload < 1;
      }
      if (
        (walker.travel === 1 && !walker.dropped) ||
        (eye.x - start) ** 2 + (eye.z - site.z) ** 2 + eye.y ** 2 > 172 ** 2
      )
        continue;
      const flinch = fleeing ? Math.sin(Math.PI * Math.min(1, walker.travel / 0.17)) : 0;
      const cycle = phase + workTime * 0.135;
      const origin = site.x + 31 * Math.sign(site.x);
      const field = harvestRun ? origin + (cart.position.x - origin - 1.39) * progress : start;
      const along = harvestRun
        ? site.z + 12 + (cart.position.z - site.z - 11.1) * progress + Math.sin(progress * 7) * 0.62
        : site.z + side * (8 + Math.sin(cycle) * 5.2);
      const travel = Math.min(
        1,
        Math.max(0, (walker.travel - 0.13) / (walker.keeper ? 0.765 : 0.84)),
      );
      const inside = walker.keeper ? smooth((walker.travel - 0.895) / 0.079) : 0;
      const bend = walker.keeper ? Math.sin(travel * Math.PI) * 1.15 : 0;
      let east =
        field + (refuge[0] - field) * travel - bend - Math.sin(shelter.yaw) * inside * 1.38;
      let north =
        along + (refuge[2] - along) * travel + bend + Math.cos(shelter.yaw) * inside * 1.38;
      const distance = Math.hypot(east - hero.x, north - hero.z);
      const radius = ctx.commander.mounted ? 1.06 : 0.72;
      walker.reaction += (1 - smooth((distance - radius) / 0.55) - walker.reaction) * blend;
      const nearby = distance < 6 && walker.travel < 0.974;
      if (grid && nearby) {
        if (distance < radius) {
          const angle = Math.atan2(east - hero.x, north - hero.z);
          for (const delta of [0, 0.45, -0.45, 0.9, -0.9, 1.57, -1.57]) {
            const x = hero.x + radius * Math.sin(angle + delta),
              z = hero.z + radius * Math.cos(angle + delta);
            if (grid.free(x, z, 0.32, 0)) {
              east = x;
              north = z;
              break;
            }
          }
        }
        // Keep the previous side of contact when a patrol route crosses a stopped rider.
        if (walker.nearby) {
          const dx = east - walker.contact.x,
            dz = north - walker.contact.z;
          const t = Math.min(1, Math.max(0.001, dt * 5) / (Math.hypot(dx, dz) || 1));
          const x = walker.contact.x + dx * t,
            z = walker.contact.z + dz * t;
          if (Math.hypot(x - hero.x, z - hero.z) < radius) {
            const angle = Math.atan2(x - hero.x, z - hero.z);
            const side = Math.sign(Math.sin(angle) * dz - Math.cos(angle) * dx) || walker.side;
            const turn =
              Math.atan2(walker.contact.x - hero.x, walker.contact.z - hero.z) - side * dt * 2.5;
            const u = hero.x + radius * Math.sin(turn),
              v = hero.z + radius * Math.cos(turn);
            east = walker.contact.x;
            north = walker.contact.z;
            if (grid.free(u, v, 0.32, 0)) {
              east = u;
              north = v;
            }
          } else {
            east = x;
            north = z;
          }
        }
      }
      walker.nearby = nearby;
      // Use resolved displacement so a stopped worker rests both feet, even when yielding.
      const elapsed = dt * speed;
      const walked = Math.hypot(east - walker.contact.x, north - walker.contact.z);
      const reach = 0.21 + 0.02 * Math.sin(phase);
      if (elapsed > 0 && Number.isFinite(walker.heading)) {
        const stride = Math.min(walked, elapsed * 3.6);
        walker.stridePhase += (stride * Math.PI) / (2.7 * reach);
        walker.pace += (Math.min(1, stride / elapsed) - walker.pace) * blend;
      }
      walker.contact.set(east, 0, north);
      const beat = walker.stridePhase;
      const level = Math.max(
        ctx.terrain.heightAt(east, north),
        refuge[1] -
          Math.max(0, Math.hypot(east - refuge[0], north - refuge[2]) - inside * 1.38 - 0.41) *
            0.44,
      );
      if (
        ctx.sim.year.household?.day?.stage === 'choice' &&
        east > -262 &&
        east < -250 &&
        north > -3 &&
        north < 4
      )
        continue;
      if (nearby) grid?.civilians.push(walker.contact);
      const targetBearing =
        walker.travel > 0
          ? Math.atan2(run * (refuge[0] - field), run * (refuge[2] - along))
          : harvestRun
            ? 2.19 + Math.PI * (smooth((trip - 13.6) / 0.87) - smooth((trip - 26.7) / 1.2))
            : Math.atan2(0, side * Math.cos(cycle));
      if (!Number.isFinite(walker.heading)) walker.heading = targetBearing;
      const pivot = targetBearing - walker.heading;
      walker.heading += Math.atan2(Math.sin(pivot), Math.cos(pivot)) * (1 - Math.exp(-elapsed * 8));
      const bearing = walker.heading;
      walkCycle(
        count,
        beat,
        2.7 * reach,
        walker.pace * (1 - inside),
        -index - 1,
        walker,
        bearing,
        now,
      );
      person.position.set(east, level + Math.abs(feet.lift) * 0.24, north);
      const lift = harvestRun ? smooth(trip / 1.15) : 1;
      person.rotation.set(
        0.08 - walker.reaction * 0.15 + flinch * 0.44 + 0.36 * (1 - lift) * (1 - travel),
        bearing,
        feet.lift * 0.21,
        'YXZ',
      );
      person.scale.set(1, 1 - flinch * 0.22, 1);
      person.updateMatrix();
      bundle.position.set(-0.405, 0.43 + lift * 1.04, 0.27 - lift * 0.34);
      bundle.rotation.set(0.4 + lift * 0.94, 0, 0.14, 'YXZ');
      const drop = smooth(walker.travel / 0.125);
      if (harvestRun && unload < 1 && (walker.carrying || walker.dropped)) {
        bundle.position.applyMatrix4(person.matrix).lerp(cart.position, unload);
        bundle.position.y += Math.sin(unload * Math.PI) * 0.67;
        bundle.position.x += (field - bundle.position.x) * drop;
        bundle.position.z += (along - 0.57 - bundle.position.z) * drop;
        bundle.position.y +=
          (ctx.terrain.heightAt(field, along - 0.57) + 0.24 - bundle.position.y) * drop;
        bundle.rotation.y =
          (bearing * (1 - unload) + cart.rotation.y * unload) * (1 - drop) + 1.89 * drop;
        bundle.rotation.x += (1.57 - bundle.rotation.x) * drop;
        bundle.scale.setScalar(1.01 + unload * 0.3);
        bundle.updateMatrix();
        sacks.setMatrixAt(loads++, bundle.matrix);
      }
      if (walker.travel >= 0.974) continue;
      // Dropped loads can remain in view long after their carriers leave.
      if (!inStreetView(person.position)) continue;
      const recoil =
        smooth((walker.travel - 0.843) / 0.056) * (1 - smooth((walker.travel - 0.91) / 0.064));
      const turn =
        walker.keeper && !fleeing
          ? smooth((walker.travel - 0.82) / 0.074) * (1 - smooth((walker.travel - 0.95) / 0.024))
          : 0;
      movement.setXYZW(
        count,
        Math.sin(bearing),
        Math.cos(bearing),
        Math.cos(beat) * 0.074 * walker.pace + recoil * 0.17,
        turn * 1.34 +
          walker.reaction * Math.sin(Math.atan2(hero.x - east, hero.z - north) - bearing),
      );
      const surface = ctx.terrain.heightAt;
      const slopeX = surface(east + 0.5, north) - surface(east - 0.5, north);
      const slopeZ = surface(east, north + 0.5) - surface(east, north - 0.5);
      for (const foot of [-1, 1]) {
        const offset = foot > 0 ? feet.right : feet.left;
        const dx = foot * 0.113 * Math.cos(bearing) + offset * Math.sin(bearing);
        const dz = offset * Math.cos(bearing) - foot * 0.113 * Math.sin(bearing);
        sole.position.set(
          east + dx,
          Math.max(level + slopeX * dx + slopeZ * dz, surface(east + dx, north + dz)) + 0.043,
          north + dz,
        );
        sole.rotation.y = bearing;
        sole.scale.setScalar(1 - Math.max(0, foot * feet.lift) * 5);
        sole.updateMatrix();
        const matrix = sole.matrix.elements;
        matrix[1] = matrix[0] * slopeX + matrix[2] * slopeZ;
        matrix[9] = matrix[8] * slopeX + matrix[10] * slopeZ;
        contact.setMatrixAt(count * 2 + (foot > 0 ? 1 : 0), sole.matrix);
      }
      group.setMatrixAt(count, person.matrix);
      articulation.setW(count, person.matrix.elements[9]);
      portrait(count, -index - 1);
      const tint = tints[(index + (citySeed >>> 0)) % tints.length];
      dyes.setXYZ(count, tint.r, tint.g, tint.b);
      stride.setXYZW(
        count++,
        feet.left,
        feet.right,
        harvestRun ? (1 - unload) * (1 - drop) : 0,
        feet.lift,
      );
    }
    const sinceShove = ctx.sim.year.tick + ctx.sim.alpha - shoveAt;
    const commotion = stall && sinceShove < 4 && dispute(ctx.sim.year) ? sinceShove : -2;
    if (stall && eye.distanceToSquared(stall) < 180 * 180) {
      const { x, z } = stall;
      const sway = Math.sin(now * 1.6);
      person.position.set(x, ctx.terrain.heightAt(x, z), z);
      const distance = Math.hypot(hero.x - x, hero.z - z);
      const proximity = 1 - smooth((distance - (ctx.commander.mounted ? 1.1 : 0.8)) / 0.65);
      const attention = commotion > -1.1 ? 1 : 1 - smooth((distance - 4.2) / 2);
      sellerReaction += (attention - sellerReaction) * blend;
      const gesture = ctx.handling;
      const response =
        gesture &&
        ['cart-lift', 'cart-steal', 'cart-pay', 'invest', 'partner'].includes(gesture.action)
          ? Math.sin(Math.PI * smooth((ctx.time - gesture.start - 0.28) / 1.55))
          : 0;
      const alarm =
        gesture?.action === 'cart-steal' ? response : Math.sin(Math.PI * smooth(commotion / 1.4));
      const yaw = 0.18 * sway - stallYaw + 0.66;
      const turn =
        (commotion > -1.1
          ? Math.atan2(cartHandle.x - 1 - x, cartHandle.z - 1.4 - z)
          : Math.atan2(hero.x - x, hero.z - z)) - yaw;
      person.rotation.set(
        0.07 + 0.025 * sway - 0.18 * proximity + 0.15 * response - 0.39 * alarm,
        yaw + sellerReaction * Math.atan2(Math.sin(turn), Math.cos(turn)),
        0,
        'YXZ',
      );
      person.scale.setScalar(1);
      person.updateMatrix();
      group.setMatrixAt(count, person.matrix);
      articulation.setW(count, person.matrix.elements[9]);
      portrait(count, -10001);
      dyes.setXYZ(count, 1, 1, 1);
      movement.setXYZW(
        count,
        0,
        1,
        0.01 * sway,
        0.22 * Math.sin(now * 0.9) + alarm * Math.sin(now * 14) * 0.5,
      );
      stride.setXYZW(count, 0, 0, response, 0);
      articulation.setXYZ(count, 0, 0, 0);
      for (const foot of [-1, 1]) {
        sole.position.copy(person.position);
        sole.position.x += foot * 0.113;
        sole.position.y += 0.043;
        sole.rotation.y = person.rotation.y;
        sole.scale.setScalar(1);
        sole.updateMatrix();
        contact.setMatrixAt(count * 2 + Number(foot > 0), sole.matrix);
      }
      count++;
    }
    if (residents.length) {
      const delta = Math.min(dt * speed, 0.08);
      // Both title choices cut to the street. The standalone raid has no household day.
      if (!marketLanes && (payroll !== undefined || ctx.sim.year.household?.day)) {
        marketLanes = true;
        frontages.forEach(([x, z], index) => {
          const local = residents[index + 1];
          local.home = x;
          local.pos.set(x, 0, z);
        });
      }
      // Outlands registers the counters after this crowd has been allocated.
      if (grid && ctx.terrain.island && !vendors.size) {
        let n = 0;
        for (const shop of ctx.shops ?? []) {
          if (shop.counterYaw === undefined) continue;
          const index = n === 0 ? 0 : firstExtra + n - 1;
          n++;
          const x = shop.x * 5,
            z = shop.z * 5,
            y = grid.floor(x, z);
          const spot = vendorSpot(
            x,
            z,
            shop.counterYaw,
            (u, v) =>
              grid.free(u, v, 0.4, 0) &&
              Math.abs(grid.floor(u, v) - y) < 0.32 &&
              Array.from(vendors.values()).every((p) => Math.hypot(p.x - u, p.z - v) > 1),
          );
          if (!spot) continue;
          vendors.set(index, { ...spot, id: shop.id, lot: Number(shop.id.slice(6)) });
          residents[index].pos.set(spot.x, grid.floor(spot.x, spot.z), spot.z);
          residents[index].heading = spot.yaw;
        }
      }
      for (const [i, a] of residents.entries()) {
        const merchant = vendors.get(i);
        if (
          !merchant &&
          ctx.terrain.island &&
          (i === 0 || (i >= firstExtra && i < residents.length - 1))
        )
          continue;
        const p = a.pos;
        const h = ctx.sim.year.household;
        const runner = i === residents.length - 1;
        const kitchenRun = h?.baked || h?.day?.shipment === 'crew';
        const path = kitchenRun ? toKitchen : toBaker;
        if (runner) {
          if (!h?.porter) ctx.porter = undefined;
          else if (!ctx.porter) {
            const start = h.porter === 'arrived' ? path.length - 1 : 0;
            ctx.porter = { x: path[start][0], z: path[start][1], stop: Math.max(1, start) };
          }
          p.x = ctx.porter?.x ?? dock[0];
          p.z = ctx.porter?.z ?? dock[1];
        }
        const trip = runner ? ctx.porter : undefined;
        const walking = trip && h?.porter === 'walking';
        const dx = hero.x - p.x,
          dz = hero.z - p.z;
        const route = workRoutes[i - firstRoute];
        const miner = route?.[6] === 'miner';
        const foreman = route?.[6] === 'foreman';
        const vendor = !!merchant || foreman || i === firstRoute - 2 || i === firstRoute - 1;
        const near = Math.hypot(dx, dz) < (vendor ? 3.5 : ctx.commander.mounted ? 2.05 : 1.5);
        const lunchAt = ctx.sim.year.household?.lunchAt;
        const onBreak =
          route?.[6] === 'kitchen' && lunchAt !== undefined && now - lunchAt < 26 + (i % 5);
        if (onBreak) a.sign = -1;
        const atTable = onBreak && Math.hypot(route[0] - p.x, route[1] - p.z) < 0.05;
        const idle = miner && h?.quarry !== 'backed';
        if (idle) a.sign = h?.quarry === 'seized' || h?.done?.includes('collector') ? 1 : -1;
        const mobile = (i > 0 && i < marketCount) || (!!route && !foreman);
        const porter = route?.[5] && !idle;
        a.wait = Math.max(0, a.wait - delta);
        const handling = porter && a.hasLoad ? smooth((a.wait - 0.55) / 0.8) : 0;
        const carrying = runner
          ? Number(h?.restock === 'promised' && !!trip)
          : porter
            ? !a.hasLoad
              ? 0
              : a.sign > 0
                ? 1 - handling
                : handling
            : Number(!idle && mobile && route?.[6] !== 'kitchen' && i % 3 === 0);
        const stop = path[Math.min(trip?.stop ?? 0, path.length - 1)];
        const destX = runner
          ? stop[0]
          : route
            ? marketLanes && i === firstRoute && a.sign < 0
              ? -232.5 // Helena waits at -234 on this shoulder.
              : route[a.sign > 0 ? 2 : 0]
            : a.home + a.sign * (marketLanes ? 2.65 : 3.92);
        const destZ = runner ? stop[1] : route ? route[a.sign > 0 ? 3 : 1] : p.z;
        const ux = destX - p.x,
          uz = destZ - p.z;
        const distance = Math.hypot(ux, uz);
        const facing = Math.atan2(ux, uz);
        const witness =
          i < marketCount &&
          commotion > 0.14 + (i % 4) * 0.13 &&
          commotion < 1.8 + a.reach * 3 &&
          !near &&
          Math.abs(p.x - cartHandle.x) < 7.5;
        const look = merchant
          ? near
            ? Math.atan2(dx, dz)
            : merchant.yaw + 0.16 * Math.sin(now * a.breath + i)
          : idle && distance < 0.06
            ? Math.atan2(dx, dz)
            : walking
              ? facing
              : runner && trip && !near
                ? kitchenRun
                  ? Math.PI
                  : 0
                : atTable
                  ? near && ctx.sim.year.household?.sharedMeal
                    ? Math.atan2(dx, dz)
                    : Math.PI
                  : witness
                    ? Math.atan2(cartHandle.x - p.x, cartHandle.z - p.z)
                    : mobile
                      ? facing
                      : near
                        ? Math.atan2(dx, dz)
                        : vendor
                          ? a.pos.z > 0
                            ? Math.PI
                            : 0
                          : 0.4;
        const yielding =
          near &&
          ux * dx + uz * dz > 0 &&
          Math.hypot(dx, dz) < (ctx.commander.mounted ? 1.8 : 1.12);
        const turn = look - a.heading;
        a.heading +=
          Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-delta * 6)) * (1 - handling);
        let walked = 0;
        if (walking && delta && !ctx.sim.year.winner) {
          // The referee records arrival, so replay never depends on rendered frames.
          const last = trip.stop >= path.length - 1;
          const occupied = (x: number, z: number) =>
            Math.hypot(hero.x - x, hero.z - z) < (ctx.commander.mounted ? 1.45 : 0.89) ||
            residents.some((b) => b !== a && (b.pos.x - x) ** 2 + (b.pos.z - z) ** 2 < 0.88 ** 2) ||
            grid?.soldiers.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 1.15 ** 2);
          // Someone standing on the stop can receive the load at arm’s length.
          if (distance < (last ? 0.65 : 0.24) || (distance < 1.6 && occupied(destX, destZ))) {
            if (last) ctx.sim.order({ type: 'household', action: 'unload' });
            else trip.stop++;
            a.blocked = 0;
          } else {
            const step = Math.min(distance, delta * 1.42 * (0.55 + 0.45 * a.pace));
            for (const angle of detours) {
              const x = p.x + Math.sin(facing + angle) * step;
              const z = p.z + Math.cos(facing + angle) * step;
              if (!grid?.free(x, z, 0.36, 0) || occupied(x, z)) continue;
              p.x = trip.x = x;
              p.z = trip.z = z;
              walked = step;
              break;
            }
          }
        } else if (
          mobile &&
          !(idle && distance < 0.06) &&
          !atTable &&
          !witness &&
          !a.wait &&
          delta
        ) {
          const step = Math.min(
            distance,
            delta * a.speed * (1 - 0.19 * carrying) * (0.44 + 0.56 * a.pace),
          );
          const x = p.x + (ux * step) / (distance || 1),
            z = p.z + (uz * step) / (distance || 1);
          // Keep the path from Veyra's doorstep to the courier open.
          const end =
            distance < 0.025 ||
            (!route && Math.abs(x - (-264 + ((z + 5) * 7.7) / 7.05)) <= 1.45) ||
            (grid && !grid.free(x, z, 0.36, 0));
          if (end || (a.blocked > 0.35 * a.pause && !porter)) {
            if (porter && a.sign < 0 && grid) {
              const [x, z, u, v] = route;
              const length = Math.hypot(u - x, v - z);
              a.hasLoad =
                miner ||
                grid.nearest(x - (u - x) / length, z - (v - z) / length, 0.1)?.kind === 'crate';
            }
            a.sign *= -1;
            a.wait = end ? a.pause + 0.42 * Math.sin(++a.turns * 2.4 + i) : 0.16;
            a.blocked = 0;
          } else if (
            yielding ||
            residents.some((b) => b !== a && (b.pos.x - x) ** 2 + (b.pos.z - z) ** 2 < 0.88 ** 2) ||
            grid?.soldiers.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 1.15 ** 2)
          ) {
            a.blocked += delta;
          } else if (Math.cos(facing - a.heading) > 0.85) {
            a.blocked = 0;
            p.x = x;
            p.z = z;
            walked = step;
          }
        }
        a.pace += (Number(walked > 0) - a.pace) * (1 - Math.exp(-delta * 10));
        a.phase += (walked * Math.PI) / (2.7 * a.reach);
        p.y = grid?.floor(p.x, p.z) ?? ctx.terrain.heightAt(p.x, p.z);
        if (h?.day?.stage === 'choice' && p.x > -262 && p.x < -250 && p.z > -3 && p.z < 4) continue;
        grid?.civilians.push(p);
        if (eye.distanceToSquared(p) > 180 * 180) continue;
        walkCycle(count, a.phase, 2.7 * a.reach, a.pace, i + 1, a, a.heading, now, styles[i].width);
        // Keep offscreen collisions and foot timing alive. Only skip the render work.
        if (!inStreetView(p)) continue;
        const sway = Math.sin(now * a.breath + i);
        const exchange =
          merchant && ctx.handling?.action === merchant.id
            ? Math.sin(Math.PI * smooth((ctx.time - ctx.handling.start) / 0.88))
            : 0;
        const sorting =
          merchant && !near && !h?.traded?.includes(merchant.lot)
            ? Math.max(0, Math.sin(now * a.breath * 0.67 + i * 2.4)) ** 6
            : 0;
        // Give a stopped worker a brief, individual beat between tasks. Leave
        // the carrying hand and every scripted handoff entirely under job control.
        const resting = !merchant && !carrying && !handling && !witness && !yielding && !walking;
        const gesture =
          resting && (atTable || foreman || idle || a.wait > 0)
            ? (1 - a.pace) *
              Math.max(0, Math.sin(now * a.breath * (atTable ? 1.25 : 0.71) + i * 2.39)) ** 4
            : 0;
        const liftHand = gesture * (atTable ? 0.91 : foreman ? 0.72 : idle ? 0.54 : 0.36);
        const bend =
          handling * (1 - handling) * 4 +
          exchange * 0.65 +
          sorting * 0.74 +
          gesture * (atTable ? 0.45 : idle ? 0.33 : 0.12);
        person.position.copy(p);
        person.position.y += Math.abs(feet.lift) * 0.24;
        person.rotation.set(
          0.035 + 0.017 * sway + 0.23 * bend + 0.04 * carrying,
          a.heading,
          feet.lift * 0.21,
          'YXZ',
        );
        person.scale.set(styles[i].width, styles[i].height, 1);
        person.updateMatrix();
        group.setMatrixAt(count, person.matrix);
        articulation.setW(count, person.matrix.elements[9]);
        portrait(count, i + 1);
        const dye = styles[i].tint;
        dyes.setXYZ(count, dye.r, dye.g, dye.b);
        const s = Math.sin(a.heading),
          c = Math.cos(a.heading);
        const glance = near && mobile ? 0.43 * Math.tanh(dx * c - dz * s) : 0;
        const scan = (i % 2 ? 1 : -1) * gesture * (foreman ? 0.53 : 0.29);
        // Eyes lead the shoulders. A worker looks up between tasks and
        // holds that sightline briefly, without disturbing either grip.
        const lookUp = resting ? 0.22 * smooth((sway - 0.14) / 0.61) * (i % 2 ? 1 : -1) : 0;
        const lead = 0.45 * Math.sin(look - a.heading) * (1 - handling);
        const gaze = Math.max(-0.74, Math.min(0.74, lead + (near ? glance : scan + lookUp)));
        movement.setXYZW(count, s, c, 0.014 * sway, gaze);
        hat(i * 1.71 + 1, gaze);
        if (carrying) {
          bundle.position
            .set(-0.405, 1.32 - 0.42 * bend, -0.05 + 0.42 * bend)
            .applyMatrix4(person.matrix);
          bundle.rotation.set(1.34, a.heading, 0.14, 'YXZ');
          bundle.scale.setScalar(0.85 * smooth(carrying * 3));
          bundle.updateMatrix();
          sacks.setMatrixAt(loads++, bundle.matrix);
        }
        stride.setXYZW(
          count,
          feet.left,
          feet.right,
          merchant
            ? exchange + sorting * 0.65
            : vendor &&
                near &&
                ctx.handling &&
                (foreman
                  ? ctx.handling.action === 'deliver'
                  : ctx.handling.action.startsWith('trade-'))
              ? Math.sin(Math.PI * smooth((ctx.time - ctx.handling.start) / 0.8))
              : Number(carrying) + liftHand,
          feet.lift,
        );
        for (const foot of [-1, 1]) {
          const offset = foot > 0 ? feet.right : feet.left;
          const side = foot * 0.113 * styles[i].width;
          sole.position.set(p.x + side * c + s * offset, p.y + 0.045, p.z - side * s + c * offset);
          sole.rotation.y = a.heading;
          sole.scale.setScalar(1 - Math.max(0, foot * feet.lift) * 5);
          sole.updateMatrix();
          contact.setMatrixAt(count * 2 + Number(foot > 0), sole.matrix);
        }
        count++;
      }
    }
    travelers?.(dt, (a, yaw, beat, pace) => {
      // Traffic and collisions already advanced. Preserve every counter's hand target.
      const submit = inStreetView(a.pos);
      if (!submit && !a.shop) return;
      const s = Math.sin(yaw),
        c = Math.cos(yaw);
      const identity = 10000 + Math.floor(a.phase * 65536);
      walkCycle(count, beat, Math.PI / a.step, pace, identity, a, yaw, now, a.w);
      // Settle the load against the shoulder, or lift a hand to greet a neighbour.
      const lower = a.pack ? a.task * 0.35 : 0;
      const greet = a.pack ? 0 : a.task * (a.hat ? 0.86 : 0.64);
      person.position.copy(a.pos);
      person.position.y += Math.abs(feet.lift) * 0.24;
      person.rotation.set(
        0.022 + 0.04 * pace + 0.21 * lower + 0.075 * greet + a.bend,
        yaw,
        feet.lift * 0.21 - lower * 0.12,
        'YXZ',
      );
      person.scale.set(a.w, a.h, a.w);
      person.updateMatrix();
      portrait(count, identity);
      if (a.shop?.grip) {
        const grip = a.shop.grip;
        const m = person.matrix.elements;
        const drop = (1 - a.task) * (0.14 + 0.052 * portraits.getW(count));
        const y = 0.86 + 0.31 * a.task - drop * 0.46,
          z = 0.25 + 0.21 * a.task - drop;
        grip.x = m[12] - 0.33 * m[0] + y * m[4] + z * m[8];
        grip.y = m[13] - 0.33 * m[1] + y * m[5] + z * m[9];
        grip.z = m[14] - 0.33 * m[2] + y * m[6] + z * m[10];
      }
      if (!submit) return;
      group.setMatrixAt(count, person.matrix);
      articulation.setW(count, person.matrix.elements[9]);
      const survey = smooth((Math.sin(now * 0.84 + a.phase) - 0.19) / 0.56);
      const gaze = 0.39 * a.glance + (identity % 2 ? 0.2 : -0.2) * survey * (1 - a.task);
      if (a.hat) hat(a.phase % 1, gaze);
      dyes.setXYZ(count, a.tint.r, a.tint.g, a.tint.b);
      movement.setXYZW(count, s, c, feet.lift * 0.21, gaze);
      stride.setXYZW(
        count,
        feet.left,
        feet.right,
        a.shop ? -a.task : a.carry ? -a.carry : a.pack ? 1 - lower : greet,
        feet.lift,
      );
      if (a.cargo === 'water' || a.cargo === 'fish') {
        const m = freight[a.cargo];
        // Match the weighted hand's remaining arm swing in the vertex shader.
        const style = portraits.getW(count);
        const swing = (feet.right - feet.left) * (0.3 + 0.09 * style);
        const drop = (1 - a.carry) * (0.14 + 0.052 * style);
        const forward = 0.21 * a.carry + (1 - a.carry) * swing - drop;
        bundle.position.set(-0.33, 0.86, 0.25).applyMatrix4(person.matrix);
        bundle.position.x += s * forward;
        bundle.position.z += c * forward;
        bundle.position.y += 0.31 * a.carry + (1 - a.carry) * swing * (swing + 0.058) - drop * 0.46;
        bundle.rotation.set(Math.sin(beat) * pace * 0.1, yaw, 0.08 * a.task, 'YXZ');
        bundle.scale.setScalar(a.h);
        bundle.updateMatrix();
        m.setMatrixAt(m.count++, bundle.matrix);
      } else if (a.pack) {
        bundle.position.set(-0.405, 1.31 - 0.52 * lower, -0.05).applyMatrix4(person.matrix);
        bundle.rotation.set(1.34, yaw, 0.14, 'YXZ');
        bundle.scale.setScalar(0.78 * a.h);
        bundle.updateMatrix();
        if (a.cargo === 'wood') freight.wood.setMatrixAt(freight.wood.count++, bundle.matrix);
        else sacks.setMatrixAt(loads++, bundle.matrix);
      }
      for (const foot of [-1, 1]) {
        const offset = foot > 0 ? feet.right : feet.left;
        const side = foot * 0.113 * a.w;
        sole.position.set(
          a.pos.x + side * c + s * offset,
          a.pos.y + 0.045,
          a.pos.z - side * s + c * offset,
        );
        sole.rotation.y = yaw;
        sole.scale.setScalar(1 - Math.max(0, foot * feet.lift) * 5);
        sole.updateMatrix();
        contact.setMatrixAt(count * 2 + Number(foot > 0), sole.matrix);
      }
      count++;
    });
    hats.count = covered;
    for (const m of cargoBatches) m.visible = m.instanceMatrix.needsUpdate = m.count > 0;
    hats.visible = hats.instanceMatrix.needsUpdate = covered > 0;
    sacks.count = loads;
    sacks.visible = loads > 0;
    sacks.instanceMatrix.needsUpdate = loads > 0;
    contact.count = count * 2;
    contact.visible = count > 0;
    contact.instanceMatrix.needsUpdate = count > 0;
    group.count = count;
    group.visible = count > 0;
    if (!count) return;
    people.needsUpdate = group.instanceMatrix.needsUpdate = true;
  });
}

export function life(ctx: FrontierContext, settlement: Settlement, witness: Witness) {
  const { visible } = witness;
  const { flues, lights: lamps } = settlement;
  smoke(ctx, settlement, witness);
  storms(ctx, witness);
  cinders(ctx, flues, visible);
  barrows(ctx);
  ravens(ctx, visible);
  gleaners(ctx, witness, settlement);
  const glow = motes(
    ctx,
    lamps.flatMap((point) => [
      ...point,
      Math.abs(point[0]) <= 16 && Math.abs(Math.abs(point[2]) - 70) < 4 ? Math.sign(point[2]) : 0,
    ]),
    true,
  );
  const burning = lit(glow.origin.x, glow.phase);
  attach(glow, lamps, 1);
  glow.material.positionNode = glow.origin.add(glow.screen.mul(4.1, burning));
  glow.material.colorNode = vec3(1.29, 0.38, 0.043);
  glow.material.opacityNode = glow.radius
    .oneMinus()
    .max(0)
    .pow(4)
    .mul(clock.mul(4.7).add(glow.origin.x).sin().mul(0.06).add(0.48));
}
