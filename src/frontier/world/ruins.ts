import { DoubleSide, MeshBasicNodeMaterial, MeshLambertNodeMaterial } from 'three/webgpu';
import {
  mix,
  normalWorld,
  positionGeometry,
  positionWorld,
  smoothstep,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import type { FrontierContext } from '../types';
import { Carving, clock, dice, paint, tau, winter, type Point } from './paint';
import { shards } from './flare';
import type { Witness } from './witness';

const bones = [0x797369, 0x9a8970, 0x6c6862, 0xa1937e, 0x787a78];
const gilding = 0xb79454;
const iron = 0x383434;

function relic(kind: number) {
  const stone = new Carving();
  const roll = dice(912 + kind);
  const shade = () => bones[Math.floor(roll() * bones.length)];
  function wheel(east: number, height: number, north: number, radius: number, rays: number) {
    const rim = (step: number, scale = 1): Point => [
      east + Math.cos((step * tau) / 24) * radius * scale,
      height + Math.sin((step * tau) / 24) * radius * scale,
      north,
    ];
    for (let step = 0; step < 24; step++) {
      stone.beam(step % 5 ? gilding : iron, rim(step), rim(step + 1), 0.081);
      if (step % (24 / rays) === 0) stone.beam(0x886237, rim(step, 0.26), rim(step, 1.24), 0.073);
    }
  }
  const pier = (east: number, north: number, radius: number, height: number, lean: number) => {
    stone.lathe(
      shade(),
      east,
      north,
      [
        [-3, radius * 1.29],
        [0.6, radius * 1.27],
        [1, radius],
        [height * 0.87, radius * 0.76, radius, lean],
        [height, radius * 0.53, radius * 0.74, lean + 0.17],
        [height + 0.32, 0, 0, lean],
      ],
      6,
      0.28,
    );
  };
  const arch = (north: number, rise: number, width: number) => {
    for (const side of [-1, 1]) {
      const rib = (step: number, thickness: number): Point => {
        const ratio = step / 9;
        return [
          side * (width + thickness) * Math.cos(ratio * 1.57),
          rise + (width * 0.89 + thickness) * Math.sin(ratio * 1.23) + ratio * width * 0.4,
          north,
        ];
      };
      for (let step = 0; step < 9; step++) {
        stone.beam(shade(), rib(step, 0), rib(step + 1, 0), 0.86, 1.08);
        stone.beam(
          step % 3 ? 0xb9a787 : gilding,
          rib(step, -0.43),
          rib(step + 1, -0.43),
          0.13,
          1.18,
        );
      }
      pier(side * width, north, 0.71, rise + 0.14, 0);
      for (const level of [0.88, rise - 0.38, rise - 0.19])
        stone.lathe(
          level < 1 ? 0x574c43 : gilding,
          side * width,
          north,
          [
            [level, 0.77],
            [level + 0.12, 0.83],
            [level + 0.19, 0.54],
          ],
          8,
        );
    }
  };
  if (kind === 0) {
    const radial = (angle: number, radius: number, height: number): Point => [
      -5 + Math.cos(angle) * radius,
      height,
      Math.sin(angle) * radius,
    ];
    for (let course = 0; course < 20; course++) {
      for (let bay = 0; bay < 32; bay++) {
        const angle = ((bay + 0.5 * (course % 2)) * tau) / 32;
        const height = course * 0.64;
        if (
          height >
          4.55 -
            Math.cos(angle + 0.38) * 6 +
            Math.sin(5 * angle) * 1.27 +
            Math.sin(9 * angle) * 0.44
        )
          continue;
        if (course > 9 && course < 15 && (bay === 14 || bay === 19)) continue;
        const rim = 7.1 + 0.15 * roll() + (course === 7 ? 0.39 : 0) - height * 0.042;
        const top = height + 0.65 + roll() * 0.041;
        const foot = course ? height - 0.06 : -3;
        const end = angle + tau / 32;
        const wedge = (level: number, chip = 0) => [
          radial(angle + chip * 0.11, rim - chip, level),
          radial(end - chip * 0.19, rim - chip * 0.53, level - chip * 0.26),
          radial(end - chip * 0.24, rim - 1.43 + chip, level + chip * 0.32),
          radial(angle + chip * 0.09, rim - 1.43 + chip * 0.74, level),
        ];
        const bevel = 0.038 + roll() ** 3 * 0.23;
        const upper = wedge(top, bevel),
          lower = wedge(foot);
        stone.mantle(shade(), [lower, wedge(top - bevel), upper]);
        stone.face(0x554c43, ...lower);
        if (course === 7 || course === 15) {
          const middle = (angle + end) / 2;
          const radius = rim - 1.47;
          stone.block(
            0x655343,
            ...radial(middle, radius * Math.cos(tau / 64), top - 0.22),
            0.14,
            0.14,
            2 * radius * Math.sin(tau / 64),
            middle,
          );
          for (let tendril = 0; tendril < 4; tendril++) {
            const start = angle + tendril * 0.041;
            const length = Math.floor(roll() * 13);
            for (let leaf = 0; leaf < length; leaf++) {
              const root = start + 0.017 * Math.sin(leaf * 0.92);
              const level = top - leaf * 0.19;
              const tip = root + (leaf % 2 ? -0.044 : 0.053);
              stone.face(
                leaf % 3 ? 0x47503a : 0x293824,
                radial(root, rim - 1.54, level),
                radial(tip, rim - 1.72, level - 0.12),
                radial(tip, rim - 1.78, level - 0.4),
                radial(root - 0.011, rim - 1.57, level - 0.23),
              );
            }
          }
        }
        stone.face(0xac9e88, ...upper.reverse());
      }
    }
    for (let step = 0; step < 22; step++) {
      const angle = 0.49 + step * 0.132;
      const base = radial(angle, 4.58, step * 0.31);
      stone.at(base, angle);
      stone.block(shade(), 0, 0, 0, 2.47, 0.44, 0.78);
      stone.block(0xb3a48c, 0, 0.15, -0.32, 2.51, 0.16, 0.14);
      if (step % 4 === 0) stone.block(iron, -1.04, 0.7, 0, 0.19, 1.2, 0.18);
      if (step < 16) stone.beam(0x644e38, [-1.04, 1.26, 0], [-1.11, 1.57, 0.49], 0.12);
    }
    stone.at([-9, 8.3, -4], 0.38);
    stone.beam(0x453329, [0, -2, 0], [1.1, 6.7, 0], 0.37);
    for (const level of [0, 0.37, 4.88, 6.41])
      stone.block(iron, (level + 2) * 0.126, level, 0, 0.44, 0.18, 0.44);
    stone.lathe(
      gilding,
      1.1,
      0,
      [
        [6.55, 0.19],
        [6.93, 0.21],
        [7.44, 0],
      ],
      6,
    );
    for (let strip = 0; strip < 4; strip++) {
      const level = 6.4 - strip * 0.34;
      stone.face(
        0x57544d,
        [1, level, 0],
        [4 + roll(), level - 0.43, 0.6],
        [2.8, level - 0.52, 0.48],
        [1, level - 0.35, 0],
      );
    }
  } else if (kind === 1) {
    arch(-6, 6.6, 4.2);
    arch(-1, 4.2, 4.2);
    wheel(0, 6.46, -5.93, 1.82, 8);
    stone.beam(iron, [0, 8.26, -6], [0, 11.76, -6], 0.14);
    for (const side of [-1, 1]) {
      for (let bay = 0; bay < 5; bay++)
        pier(side * 4.2, 2 + bay * 1.5, 0.87, 1 + roll() * 2, side * 0.54);
      stone.beam(shade(), [side * 4.2, 6.6, -6], [side * 6.6, -1, -6], 1.1, 1.87);
      stone.beam(gilding, [0, 9, -6], [side * 2.4, 6, -6], 0.18);
      stone.beam(gilding, [0, 4.5, -6], [side * 2.4, 6, -6], 0.18);
    }
    for (let ring = 0; ring < 3; ring++)
      stone.lathe(
        0x354848,
        0,
        1,
        [
          [0.07 + ring * 0.05, 3.8 - ring * 0.27, 6.4 - ring * 0.41],
          [0.12 + ring * 0.05, 0],
        ],
        13,
      );
  } else if (kind === 2) {
    for (let post = 0; post < 11; post++) {
      const angle = (post * tau) / 11;
      const height = post % 4 === 0 ? 1.24 : 5 + roll() * 6;
      stone.at([Math.cos(angle) * 8, 0, Math.sin(angle) * 8], angle);
      pier(0, 0, 1.03, height, 0.32);
      if (height < 3) continue;
      for (const level of [1.09, height * 0.64, height * 0.66]) {
        const span = level < 2 ? 1.044 : 0.91;
        stone.lathe(
          level < 2 ? iron : gilding,
          0,
          0,
          [
            [level, span, 1.06, level < 2 ? 0 : 0.22],
            [level + 0.083, span, 1.06, level < 2 ? 0 : 0.22],
          ],
          6,
          0.28,
        );
      }
      for (const face of [-1, 1]) {
        const middle = height * 0.44;
        const edge = face * 0.92 + 0.15;
        for (const direction of [-1, 1]) {
          stone.beam(gilding, [edge, middle + 0.72, 0], [edge, middle, 0.39 * direction], 0.068);
          stone.beam(gilding, [edge, middle - 0.72, 0], [edge, middle, 0.39 * direction], 0.068);
        }
      }
    }
  } else if (kind === 3) {
    for (let block = 0; block < 24; block++) {
      const east = roll() * 18 - 9;
      pier(
        east,
        -7 - roll() * 4,
        1.7 + roll() * 2,
        10 - Math.abs(east) * 0.86 + roll() * 2,
        -east * 0.26,
      );
    }
    arch(-3.7, 3.7, 3.1);
    for (let board = -4; board <= 4; board++)
      stone.block(
        board % 2 ? 0x3a3332 : 0x493e37,
        board * 0.66,
        2.4,
        -3.94,
        0.64,
        9 - Math.abs(board) * 0.86,
        0.31,
      );
    for (const side of [-1, 1])
      stone.beam(iron, [-3, 3 + side * 2.3, -3.46], [3, 3 - side * 2.3, -3.46], 0.36);
    for (const side of [-1, 1])
      for (const height of [1.32, 4.74]) {
        stone.block(iron, side * 1.71, height, -3.64, 2.78, 0.21, 0.22);
        for (let stud = 0; stud < 5; stud++)
          stone.block(gilding, side * (0.51 + stud * 0.56), height, -3.48, 0.11, 0.12, 0.13);
      }
    stone.block(iron, 0, 3, -3.28, 0.91, 1.24, 0.26);
    wheel(0, 3, -3.08, 0.88, 12);
    wheel(0, 3, -3.03, 0.34, 4);
  } else {
    for (let grave = 0; grave < 27; grave++) {
      const east = roll() * 18 - 9;
      stone.at([east, 0, roll() * 14 - 7], roll() * tau);
      const high = grave % 7 === 0 ? 5.8 + roll() * 2 : 1.6 + roll() * 1.2;
      const lean = roll() * 1.9 - 0.95;
      stone.beam(iron, [0, -2, 0], [lean, high, 0], 0.18, 0.14);
      stone.beam(gilding, [lean - 0.62, high - 0.61, 0], [lean + 0.62, high - 0.46, 0], 0.15);
      stone.face(
        grave % 3 ? 0x544d45 : 0x68625c,
        [-0.58, 1, 0.16],
        [0, 1.2, 0.2],
        [0.58, 1, 0.16],
        [0.45, 0.29, 0.4],
        [0, -0.25, 0.63],
        [-0.45, 0.29, 0.4],
      );
      if (high > 4)
        for (const side of [-1, 1])
          stone.face(
            0x786451,
            [lean, high, 0],
            [lean + 1.9, high - 0.32, 0.36],
            [lean + 2.7, high - 0.82 + side * 0.55, 0.61],
            [lean, high - 1.4, 0],
          );
    }
  }
  stone.at([0, 0, 0]);
  for (let chunk = 0; chunk < 30; chunk++) {
    const angle = roll() * tau;
    const radius = 4 + roll() * 7;
    stone.at([Math.cos(angle) * radius, 0, Math.sin(angle) * radius], angle + roll());
    stone.lathe(
      shade(),
      0,
      0,
      [
        [-1, 1.1, 0.72],
        [roll() * 0.8, 0.91, 0.59],
        [0.26 + roll() * 0.93, 0.3, 0.32, 0.26],
        [0.65, 0],
      ],
      5,
    );
  }
  return stone;
}

export function ruins(
  ctx: Pick<FrontierContext, 'sim' | 'scene' | 'toWorld'> &
    Partial<Pick<FrontierContext, 'terrain'>>,
  witness: Witness,
) {
  const material = new MeshLambertNodeMaterial({ side: DoubleSide, vertexColors: true });
  const cliff = positionWorld.xz.add(positionWorld.y.mul(vec2(0.52, -1.6)));
  const grain = paint.sample(cliff.mul(0.71));
  const grit = paint.sample(cliff.mul(0.084).add(grain.rg.mul(0.058)));
  const moss = smoothstep(0.68, 0.94, grit.r.add(normalWorld.y.mul(0.16), grain.r.mul(0.13)));
  material.colorNode = mix(
    vec3(1),
    mix(vec3(0.3, 0.42, 0.26), vec3(1.7, 1.93, 2.1), winter),
    moss,
  ).mul(grit.g.mul(0.75).add(grain.r.mul(0.38), 0.27));
  const fabric = Array.from({ length: 5 }, (_, kind) => relic(kind));
  const sites = witness.info.relics?.sites ?? [];
  for (const bank of [-1, 1]) {
    const stones = new Carving();
    for (const site of sites) {
      if (site.x * bank <= 0) continue;
      stones.at(
        ctx.toWorld(site).toArray(),
        (site.x > 0 ? Math.PI : 0) + (site.kind === 0 ? 2.32 : 0),
      );
      stones.stamp(fabric[site.kind]);
    }
    if (!stones.indexCount) continue;
    const landmark = stones.mesh(material);
    ctx.terrain?.solids?.walls(landmark);
    landmark.castShadow = landmark.receiveShadow = true;
    ctx.scene.add(landmark);
  }
  const dust = new Carving();
  const roll = dice(47);
  for (let flake = 0; flake < 128; flake++) {
    const east = (roll() - 0.5) * 4,
      north = roll() - 0.5;
    dust.face(
      Math.floor(roll() * 255) << 16,
      [east, 0, north],
      [east + 0.037, 0.11, north + 0.024],
      [east - 0.038, 0.09, north + 0.04],
    );
  }
  const gritLight = new MeshBasicNodeMaterial({ side: DoubleSide });
  const local = positionGeometry;
  const falling = vertexColor().r.sub(clock.mul(0.28)).fract().mul(5);
  gritLight.positionNode = vec3(
    local.x.add(falling.mul(0.087)),
    falling.add(local.y),
    local.z.mul(falling.mul(0.34).add(0.19)),
  );
  gritLight.colorNode = vec3(2.7, 1.73, 0.7).mul(
    smoothstep(0.03, 0.6, falling),
    smoothstep(2, 5, falling).oneMinus(),
  );
  const dustCloud = dust.mesh(gritLight);
  const cleft = new Carving();
  const cut = (step: number, width: number): Point => [
    step * 0.39,
    0.069 - Math.abs(width) * 0.12,
    Math.sin(step * 1.92) * 0.14 + (1 - (step * step) / 36) * width,
  ];
  for (let step = -6; step < 6; step++)
    for (const sign of [-1, 1]) {
      for (const [inside, outside, tint] of [
        [0, 0.088, 0xffedb8],
        [0.088, 0.19, 0xe6a45b],
        [0.19, 0.48, 0x231e1e],
      ]) {
        cleft.face(
          tint,
          cut(step, inside * sign),
          cut(step + 1, inside * sign),
          cut(step + 1, outside * sign),
          cut(step, outside * sign),
        );
      }
    }
  const slit = cleft.mesh(new MeshBasicNodeMaterial({ side: DoubleSide, vertexColors: true }));
  sites.forEach((site, index) => {
    const ground = ctx.toWorld(site);
    const seam = slit.clone(),
      draught = dustCloud.clone();
    seam.position.copy(ground);
    seam.position.y += 0.29;
    draught.position.copy(seam.position);
    seam.visible = draught.visible = false;
    ctx.scene.add(seam, draught);
    ctx.sim.onTick(() => {
      const progress = witness.info.relics?.sites[index].search?.progress ?? 0;
      seam.visible = draught.visible = progress > 0;
      if (!progress) return;
      seam.scale.z = 0.24 + progress * 0.07;
      draught.scale.y = 0.36 + progress * 0.04;
      seam.updateMatrix();
      draught.updateMatrix();
    });
  });
  const splinter = new Carving();
  splinter.lathe(
    0xd89344,
    0,
    0,
    [
      [0, 0],
      [0.42, 0.19],
      [1.29, 0.29, 0.12, 0.06],
      [2.23, 0, 0, 0.19],
    ],
    5,
  );
  for (const side of [-1, 1]) {
    splinter.beam(0xffe4a7, [0, 0.22, 0], [side * 0.55, 1.34, 0], 0.092);
    splinter.beam(0xa26130, [side * 0.55, 1.34, 0], [side * 0.49, 1.71, 0], 0.063);
    splinter.lathe(
      0xfff1ba,
      0,
      side * 0.19,
      [
        [0.55, 0],
        [1.09, 0.13],
        [1.54, 0],
      ],
      4,
    );
  }
  const relicLight = new MeshBasicNodeMaterial({ side: DoubleSide });
  relicLight.colorNode = vertexColor().rgb.mul(
    normalWorld.x.abs().pow2().mul(3.2).add(0.58),
    clock.mul(2).sin().mul(0.49).add(1.79),
  );
  for (const id of shards) {
    const piece = splinter.mesh(relicLight);
    piece.visible = false;
    ctx.scene.add(piece);
    ctx.sim.onTick(() => {
      const item = witness.info.relics?.items.find((entry) => entry.id === id);
      piece.visible = !!item?.drop;
      if (!item?.drop) return;
      ctx.toWorld(item.drop, 0.1 + (item.pickup?.progress ?? 0) * 0.22, piece.position);
      piece.rotation.z = -0.37;
      piece.updateMatrix();
    });
  }
}
