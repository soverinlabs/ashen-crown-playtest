import { DoubleSide, MeshLambertNodeMaterial } from 'three/webgpu';
import {
  normalWorld,
  positionLocal,
  positionWorld,
  smoothstep,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { design, type Building } from '../../sim/keep';
import type { FrontierContext } from '../types';
import { Carving, clock, dice, paint, type Point, tau } from './paint';
import { standing, type Bound } from './sight';
import { derelict, type Village, type Witness } from './witness';

const oak = 0x745038,
  end = 0xb18a56,
  pine = 0x48362c,
  stone = 0xa59a86,
  iron = 0x302d2b;
const sides = [-1, 1];

function finish() {
  const surface = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  const fibre = paint.sample(
    positionWorld.xz.mul(0.36).add(positionWorld.y.mul(vec2(0.055, 0.59))),
  );
  surface.colorNode = vec3(fibre.g.mul(1.16).add(fibre.r.mul(0.48), 0.18));
  const white = smoothstep(0.67, 0.83, vertexColor().b);
  const coal = smoothstep(0.7, 0.91, vertexColor().r).mul(
    smoothstep(0.12, 0.26, vertexColor().g).oneMinus(),
  );
  const flicker = clock.mul(8.3).add(positionLocal.x.mul(1.72), positionLocal.z.mul(2.32)).sin();
  const flame = vertexColor().g.mul(9).clamp();
  const heat = paint.sample(
    positionWorld.xz.mul(0.73).add(vec2(0, positionWorld.y.mul(0.61).sub(clock.mul(1.7)))),
  ).g;
  surface.positionNode = positionLocal
    .add(vec3(white.mul(flicker, 0.075).add(coal.mul(flicker, 0.11)), coal.mul(flicker, 0.21), 0))
    .mul(standing);
  Object.assign(surface, {
    emissiveNode: vec3(1, 0.21, 0.022)
      .mul(coal, heat.pow2().mul(6).add(0.47), flame.add(0.21))
      .add(vec3(0.65, 0.77, 0.87).mul(white, normalWorld.y.abs().add(0.38))),
  });
  return surface;
}

const surface = finish();

function tackle(wood: Carving, high: number) {
  for (const side of sides) {
    wood.beam(oak, [-1 + side * 2.9, 0, 0], [-1, high, 0], 0.38);
    wood.beam(pine, [-1 + side * 2.9, 0, 0], [-1, high, 1.7], 0.29);
  }
  wood.beam(pine, [-4.9, high - 2.9, 0], [5.9, high + 1.8, 0], 0.48);
  wood.beam(end, [-4.9, high - 2.9, 0], [-0.83, high + 1.7, 0], 0.13);
  wood.beam(end, [-0.83, high + 1.7, 0], [5.9, high + 1.8, 0], 0.13);
  for (const side of sides) {
    wood.block(iron, 5.53, high + 1.61, side * 0.25, 0.64, 0.78, 0.11);
    wood.block(end, 5.53, high + 1.61, side * 0.33, 0.2, 0.2, 0.1);
    wood.beam(pine, [-1 + side * 2.9, 0, 0], [-1, 2.9, 1.6], 0.28);
  }
  wood.block(iron, -1, 2.9, 1.05, 0.46, 0.46, 2.28);
  for (let spoke = 0; spoke < 14; spoke++) {
    const rim = (angle: number): Point => [
      -1 + Math.cos((angle * tau) / 14) * 1.85,
      2.9 + Math.sin((angle * tau) / 14) * 1.85,
      1.6,
    ];
    wood.beam(oak, rim(spoke), rim(spoke + 1), 0.27, 0.58);
    if (spoke % 2 === 0) wood.beam(end, [-1, 2.9, 1.6], rim(spoke), 0.14);
  }
}

function frame(wood: Carving, tall: number, depth: number) {
  for (const sign of sides)
    for (const foot of sides) {
      const east = 3.94 * sign,
        north = foot * depth;
      wood.block(stone, east, -0.17, north, 0.84, 1.57, 0.84);
      wood.block(pine, east, tall / 2, north, 0.37, tall, 0.41);
      wood.beam(oak, [east, tall - 1.56, north], [east - sign * 1.56, tall, north], 0.25);
      wood.block(iron, east, tall - 1.54, north, 0.42, 0.23, 0.44);
    }
  for (const side of sides) wood.block(end, 0, tall, side * depth, 8.83, 0.34, 0.47);
}

function canopy(wood: Carving, tall: number, depth: number, cloth = false) {
  const roll = dice(851);
  const slate = [0x434b4c, 0x373f44, 0x454d50, 0x3f4448];
  wood.block(pine, 0, tall + (cloth ? 1.93 : 3.7), 0, 0.26, 0.2, depth * 2 + 2.53);
  for (const side of sides) {
    const tip = tall + (cloth ? 1.93 : 3.7);
    const edge = side * 5;
    for (const face of sides)
      wood.beam(pine, [edge, tall - 0.26, face * depth], [0, tip, face * depth], 0.31);
    for (let bay = 0; bay < 9; bay++) {
      const low = (depth + 1) * (bay / 4.5 - 1),
        high = low + (depth + 1) / 4.5;
      const hue = cloth ? (bay % 2 ? 0x97623c : 0xdebf87) : bay % 2 ? 0x4c5657 : 0x424749;
      const sag = cloth ? 0.63 : 0.16;
      const point = (ratio: number, north: number, lift = 0): Point => [
        edge * ratio,
        tip + (tall - tip) * ratio - 4 * ratio * (1 - ratio) * sag + lift,
        north,
      ];
      const rows = cloth ? 4 : 12;
      for (let row = 0; row < rows; row++) {
        const start = row / rows;
        const lip = (row + 1) / rows + (cloth ? 0 : 0.014);
        wood.face(
          cloth ? hue : slate[Math.floor(roll() * slate.length)],
          point(start, low),
          point(start, high),
          point(lip, high, cloth ? 0 : 0.072),
          point(lip, low, cloth ? 0 : 0.072),
        );
        if (!cloth)
          wood.face(
            0x262628,
            point(lip, low),
            point(lip, high),
            point(lip, high, 0.072),
            point(lip, low, 0.072),
          );
      }
      wood.face(hue, point(1, low), point(1, high), [
        edge,
        tall - (cloth ? 0.74 : 0.18),
        (low + high) / 2,
      ]);
    }
    wood.block(pine, edge, tall - 0.07, 0, 0.13, 0.22, depth * 2 + 2);
  }
}

function bow(wood: Carving, east: number, level: number, north: number, size: number) {
  const bend = (step: number): Point => [
    east + size * (1 - step * step) * 0.42,
    level + step * size,
    north,
  ];
  for (let step = -4; step < 4; step++)
    wood.beam(step % 3 ? end : oak, bend(step / 4), bend((step + 1) / 4), size * 0.085);
  wood.beam(0xd2c5a9, bend(-1), bend(1), 0.024);
}

function workshop(id: Building, wood: Carving, tool: Carving) {
  const height = id === 'mothLoft' ? 10 : id === 'granary' ? 7 : 4.9;
  if (id === 'walls') {
    const courses = [];
    for (let row = 0; row < 4; row++) {
      for (const sign of sides)
        for (let block = 0; block < 9; block++) {
          if (row === 3 && block % 2 === 1) continue;
          const center = (10 + block * 3.8) * sign;
          const [east, level, north] = wood.point([center, 7.18, 0]);
          wood.section([east, level, north, 2.28]);
          wood.block(
            row === 0 ? 0x79766d : 0x968f7e,
            center,
            0.8 + row * 1.69,
            0,
            row === 3 ? 2.54 : 3.8,
            1.7,
            2.43,
          );
          if (row === 0) wood.block(0x71685a, center, -0.25, 0, 3.8, 1.94, 3.12);
          if (row < 3 && block % 2 === 0) {
            wood.block(0x847d6e, center, row * 1.69 + 0.76, 0, 1.57, 1.72, 4.42 - row * 0.54);
            wood.block(stone, center, row * 1.69 + 1.54, 0, 1.8, 0.27, 4.53 - row * 0.54);
          }
          if (row === 2) wood.block(stone, center, 5.02, 0, 3.8, 0.28, 2.79);
          if (row === 3) wood.block(stone, center, 6.82, 0, 2.86, 0.37, 2.76);
        }
      courses.push(wood.indexCount);
    }
    return courses;
  }
  frame(wood, height, 2.83);
  const trestle = wood.indexCount;
  for (const side of sides) {
    wood.block(pine, side * 3.94, height, 0, 0.36, 0.42, 6.53);
    wood.beam(oak, [side * 3.94, 0, -2.81], [0, height, -2.81], 0.32);
  }
  if (id === 'kilnYard') {
    for (let tier = 0; tier < 10; tier++) {
      const width = 3.33 - Math.min(tier, 6) * 0.34;
      wood.lathe(
        tier % 2 ? 0x925f42 : 0x7e513e,
        0,
        0,
        [
          [tier - 0.5, width],
          [tier + 0.5, tier < 6 ? width - 0.34 : width],
        ],
        10,
      );
    }
    for (const level of [6.2, 8.7, 9.48])
      wood.lathe(
        iron,
        0,
        0,
        [
          [level - 0.19, 1.37],
          [level, 1.41],
          [level, 1.07],
        ],
        10,
      );
    wood.block(iron, 0, 1.1, 3.04, 2.42, 2.13, 0.47);
    for (let bar = -3; bar <= 3; bar++) wood.block(iron, bar * 0.31, 0.86, 3.54, 0.078, 1.98, 0.12);
    for (const side of sides) {
      wood.beam(pine, [side * 3.94, 4.9, 2.83], [side * 1.1, 5.8, 0.62], 0.27);
      wood.beam(iron, [side * 1.31, 1.69, 3.17], [0, 2.74, 3.17], 0.3, 0.4);
    }
    for (let coal = -4; coal <= 4; coal++)
      tool.lathe(
        0xff5711,
        coal * 0.21,
        3.35,
        [
          [0.29, 0.14],
          [1.68 - Math.abs(coal) * 0.12, 0, 0, 0.24],
        ],
        5,
      );
    for (let spark = 0; spark < 13; spark++)
      tool.lathe(
        0xff5114,
        Math.sin(spark) * 0.86,
        Math.cos(spark) * 0.86,
        [
          [9.5, 0.14],
          [10 + spark * 0.14, 0, 0, 0.35],
        ],
        4,
      );
  } else if (id === 'siegeYard') {
    tackle(wood, 10);
    for (const side of sides) wood.block(oak, 0, 0.85, side * 2.45, 10, 0.51, 0.74);
  } else if (id === 'fletcher') {
    wood.block(oak, 0, 1.19, 2.3, 7.9, 0.36, 1.3);
    for (const sign of sides) wood.block(pine, sign * 3, 0.6, 2.3, 0.37, 1.3, 1.2);
    for (let pin = -5; pin <= 5; pin++) {
      const east = pin * 0.59,
        bend = 1.51 + 0.59 * (1 - (pin * pin) / 25);
      wood.block(iron, east, bend - 0.15, 2.71, 0.12, 0.19, 0.64);
      if (pin < 5)
        wood.beam(
          end,
          [east, bend, 2.96],
          [east + 0.59, 2.1 - (0.59 * (pin + 1) ** 2) / 25, 2.96],
          0.13,
        );
    }
    for (const sign of sides) {
      wood.beam(pine, [sign * 2.7, 0.07, 2.81], [sign * 1.57, 1.07, 2.81], 0.21);
      for (let stave = 0; stave < 7; stave++)
        wood.beam(
          stave % 2 ? oak : end,
          [sign * (4.51 + stave * 0.12), -0.37, 1.6],
          [sign * 3.97, 2.8 + Math.cos(stave * 2.3) * 0.47, 1.25 + stave * 0.13],
          0.13,
        );
    }
  } else if (id !== 'market') {
    for (const side of sides)
      for (let plank = -6; plank <= 6; plank++) {
        wood.block(
          plank % 2 ? oak : 0x886444,
          plank * 0.58,
          height - 1.91,
          side * 2.84,
          0.56,
          3.7,
          0.27,
        );
        if (Math.abs(plank) < 5 && plank % 2 === 0)
          wood.block(iron, plank * 0.58, height - 1.35, side * 3.03, 0.78, 1.17, 0.17);
      }
    wood.block(pine, 0, height - 3.86, 0, 8.9, 0.47, 6.49);
    for (const sign of sides) {
      wood.block(oak, sign * 3.87, height - 1.94, 0, 0.24, 3.91, 5.64);
      wood.block(end, 0, height - 2.03, sign * 3.08, 8.3, 0.21, 0.52);
      for (const foot of sides) {
        wood.beam(
          pine,
          [sign * 4.05, height - 3.71, foot * 2.81],
          [sign * 4.05, height, -foot * 2.81],
          0.22,
        );
        wood.beam(
          oak,
          [sign * 3.94, height - 5.97, foot * 2.81],
          [sign * 1.87, height - 3.86, foot * 2.81],
          0.27,
        );
      }
    }
  }
  const bench = wood.indexCount;
  if (id !== 'kilnYard' && id !== 'siegeYard') canopy(wood, height, 2.83, id === 'market');
  if (id === 'fletcher') {
    for (let plank = -8; plank <= 8; plank++) {
      const length = 3.55 - Math.abs(plank) * 0.39;
      wood.block(
        plank % 2 ? oak : pine,
        plank * 0.54,
        4.95 + length / 2,
        3.33,
        0.528,
        length,
        0.19,
      );
    }
    wood.block(pine, 0, 4.92, 3.54, 9.48, 0.34, 0.37);
    wood.block(iron, 0, 6.38, 3.55, 0.19, 3.02, 0.16);
    wood.lathe(
      iron,
      0,
      3.76,
      [
        [4.06, 0.26],
        [4.19, 0.29],
        [4.72, 0.29],
        [4.91, 0.11],
      ],
      6,
    );
    tool.lathe(
      0xff5511,
      0,
      3.76,
      [
        [4.18, 0.31],
        [4.64, 0.31],
      ],
      6,
    );
    for (let stave = -3; stave <= 3; stave++) bow(tool, stave * 0.95 - 0.21, 3.32, 2.67, 1.28);
    for (const sign of sides) {
      wood.beam(end, [sign * 4.91, 4.83, 3.82], [0, 8.55, 3.82], 0.24);
      bow(wood, sign * 0.96, 6.31, 3.78, 1.4);
      wood.lathe(
        0x593023,
        sign * 3.7,
        3.43,
        [
          [0.12, 0.23],
          [1.36, 0.38],
          [1.72, 0.44],
        ],
        8,
      );
      for (const level of [0.33, 1.46])
        wood.lathe(
          iron,
          sign * 3.7,
          3.43,
          [
            [level, level < 1 ? 0.28 : 0.44],
            [level + 0.14, level < 1 ? 0.29 : 0.45],
          ],
          8,
        );
      for (let arrow = 0; arrow < 8; arrow++) {
        const start: Point = [sign * 3.7, 1.2, 3.43];
        const tip: Point = [
          sign * (3.7 + arrow * 0.28),
          4.5 + Math.sin(arrow * 3.7) * 0.46,
          3.53 + arrow * 0.11,
        ];
        tool.beam(end, start, tip, 0.059);
        for (const vane of sides)
          tool.face(
            0xfff9e9,
            tip,
            [tip[0] + vane * 0.13, tip[1] + 0.21, tip[2]],
            [tip[0] + vane * 0.1, tip[1] - 0.29, tip[2]],
            [tip[0], tip[1] - 0.66, tip[2]],
          );
      }
    }
  } else if (id === 'market') {
    wood.block(oak, 0, 1.17, 2.92, 8.31, 0.21, 1.44);
    const produce = [0x955337, 0x989348, 0xc59c50, 0x704632];
    for (const side of sides) {
      wood.block(pine, side * 3.36, 0.57, 2.92, 0.34, 1.19, 1.23);
      wood.beam(end, [side * 3.36, 0.26, 3.21], [side * 2.37, 1.21, 3.21], 0.16);
    }
    for (let basket = -3; basket <= 3; basket++) {
      tool.lathe(
        basket % 2 ? end : oak,
        basket,
        3.04,
        [
          [1.26, 0.31],
          [1.71, 0.48],
          [1.81, 0.51],
          [1.77, 0.37],
          [1.74, 0],
        ],
        9,
      );
      for (let apple = 0; apple < 8; apple++) {
        const angle = (apple * tau) / 7;
        const radius = apple === 7 ? 0 : 0.271;
        const level = apple === 7 ? 1.95 : 1.82;
        tool.lathe(
          produce[(basket + 3) % 4],
          basket + Math.sin(angle) * radius,
          3.04 + Math.cos(angle) * radius,
          [
            [level - 0.14, 0.09],
            [level, 0.153],
            [level + 0.15, 0.06],
          ],
          5,
        );
      }
      const point = (slot: number): Point => [slot * 1.11, 3.93 + slot * slot * 0.09, 3.17];
      const [east, high, north] = point(basket);
      if (basket < 3) wood.beam(end, point(basket), point(basket + 1), 0.061);
      tool.face(
        basket % 2 ? 0xb78344 : 0x82432e,
        [east - 0.39, high, north],
        [east + 0.39, high, north],
        [east + 0.19, high - 0.91, north + 0.23],
      );
    }
  } else if (id === 'mothLoft') {
    for (let gap = -2; gap <= 2; gap++) {
      tool.block(end, gap * 1.17, height - 1.36, 3.39, 0.83, 1.31, 0.093, 0.75);
      for (const side of sides)
        tool.block(iron, gap * 1.17, height - 1.36 + side * 0.46, 3.45, 0.86, 0.106, 0.1, 0.75);
    }
    for (const sign of sides) {
      wood.beam(end, [0, height + 2.9, 0], [sign * 2.5, height + 5.4, 0], 0.18);
      tool.face(
        0xe7e2cf,
        [0, height + 3.31, 0],
        [sign * 2.5, height + 5.4, 0],
        [sign * 2.94, height + 4.59, 0.28],
        [sign * 1.52, height + 3.56, 0.46],
      );
      for (let stripe = 0; stripe < 3; stripe++)
        wood.beam(
          pine,
          [sign * 3.72, height, 3.22],
          [sign * (0.3 + stripe * 0.89), height + 2.91 - stripe * 0.71, 3.22],
          0.12,
        );
    }
  } else if (id === 'granary' || id === 'siegeYard') {
    const east = id === 'granary' ? 0 : 5.4,
      north = id === 'granary' ? 4.42 : 0;
    if (id === 'granary') {
      wood.block(oak, 0, 8, 3.3, 0.36, 0.29, 3.6);
      wood.beam(pine, [0, 6.1, 2.93], [0, 8, 4.17], 0.24);
      wood.block(iron, 0, 7.82, north, 0.59, 0.72, 0.59);
    }
    const top = id === 'granary' ? 8 : 11.6;
    wood.block(end, east, top / 2 + 1.02, north, 0.1, top - 2.04, 0.1);
    for (const side of sides)
      tool.beam(pine, [east, 3.78, north], [east + side * 0.85, 2.18, north], 0.13);
    tool.lathe(
      oak,
      east,
      north,
      [
        [1.35, 0.86],
        [2.73, 0.94],
        [2.85, 0],
      ],
      8,
    );
    tool.lathe(
      iron,
      east,
      north,
      [
        [1.63, 0.88],
        [1.77, 0.91],
      ],
      8,
    );
  }
  return [trestle, bench, wood.indexCount];
}

export function works(
  ctx: Pick<FrontierContext, 'scene' | 'terrain' | 'frame'>,
  witness: Witness,
  masonry: MeshLambertNodeMaterial,
) {
  const animate: ((time: number) => void)[] = [];
  const plots: [Building, number, number][] = [
    ['fletcher', 263, 18],
    ['mothLoft', 275, -33],
    ['kilnYard', 275, 33],
    ['siegeYard', 264, -18],
    ['granary', 251, -33],
    ['market', 251, 33],
    ['walls', 281, 0],
  ];
  for (const sign of sides)
    for (const [id, east, north] of plots) {
      const wood = new Carving(),
        working = new Carving();
      const origin: Point = [
        east * sign,
        ctx.terrain.heightAt(east * sign, -north * sign),
        -north * sign,
      ];
      const bound: Bound = [origin[0], origin[1] + (id === 'mothLoft' ? 15.4 : 12), origin[2], 6];
      for (const batch of [wood, working]) {
        batch.at(origin, (sign * Math.PI) / 2);
        batch.section(bound);
      }
      const stages = workshop(id, wood, working);
      const building = wood.mesh(id === 'walls' ? masonry : surface),
        tool = working.indexCount ? working.mesh(surface) : null;
      for (const mesh of [building, tool])
        if (mesh) {
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.visible = false;
          ctx.scene.add(mesh);
        }
      const seconds = design(id).seconds;
      let previous = -1;
      witness.changed((info) => {
        const keep = info.realm.keep!;
        const work = sign < 0 ? keep.work : info.rivalWork;
        const report = info.knowledge?.facts.keep;
        const open =
          sign < 0
            ? keep.built.includes(id)
            : keep.seen[id]?.complete || (report?.type === 'keep' && report.built.includes(id));
        const progress = work?.id === id ? 1 - (work.finish - info.tick) / seconds : -1;
        const stage = open
          ? stages.length
          : progress < 0
            ? 0
            : Math.min(stages.length - 1, 1 + Math.floor(progress * stages.length));
        if (stage !== previous) {
          previous = stage;
          building.visible = stage > 0;
          building.geometry.setDrawRange(0, stages[stage - 1] ?? 0);
          if (tool) tool.visible = !!open;
        }
      });
      if (tool)
        animate.push((time) => {
          if (!tool.visible) return;
          if (id === 'granary' || id === 'siegeYard')
            tool.position.y = 0.72 * Math.sin(time * 0.81);
          else if (id === 'mothLoft') tool.position.x = 0.17 * Math.sin(time * 1.68);
          else if (id === 'fletcher') tool.position.y = 0.045 * Math.sin(time * 2.63);
          else return;
          tool.updateMatrix();
        });
    }
  ctx.frame((_, time) => {
    for (const move of animate) move(time);
  });
}

export function homestead(ctx: FrontierContext, site: Village, witness: Witness) {
  const shell = new Carving(),
    beam = new Carving(),
    trade = new Carving(),
    scorch = new Carving(),
    lantern = new Carving();
  const random = dice(374);
  function cottage(
    origin: Point,
    yaw: number,
    across: number,
    depth: number,
    high: number,
    bound: Bound,
    primary: boolean,
  ) {
    const door = -across * 0.45;
    for (const batch of [shell, beam, trade, scorch, lantern]) {
      batch.at(origin, yaw);
      batch.section([...bound]);
    }
    const soot = 0x282326;
    shell.block(0x48413c, 0, -0.91, 0, across * 2 + 0.42, 2.5, depth * 2 + 0.41);
    shell.block(0x201c19, 0, 0.34, 0, across * 2, 0.077, depth * 2);
    for (const sign of sides) {
      beam.block(soot, door, 2.63, sign * (depth + 0.63), 2.46, 0.32, 0.46);
      beam.block(iron, door + 0.71, 2.63, sign * (depth + 0.63), 0.21, 0.39, 0.51);
      for (const jamb of sides)
        shell.block(0x332d29, door + jamb * 0.88, 1.47, sign * (depth + 0.6), 0.28, 2.95, 0.31);
      for (let post = -2; post <= 2; post++) {
        const height = high * (0.46 + random() * 0.74),
          along = post * depth * 0.5;
        const joint: Point = [sign * (across + random() * 0.28), height, along];
        shell.beam(soot, [sign * across, 0, along], joint, 0.34);
        if (post % 2 === 0) {
          const length = 0.74 + random() * 1.12;
          const tip: Point = [sign * (across - length), height + random() * length, along];
          shell.beam(0x49362b, joint, tip, 0.27);
          shell.block(iron, joint[0], height - 0.13, along, 0.41, 0.32, 0.42);
          for (let chip = 0; chip < 4; chip++)
            shell.beam(
              chip % 2 ? soot : 0x684534,
              tip,
              [
                tip[0] - sign * random() * 0.39,
                tip[1] + random() * 0.44,
                along + random() * 0.2 - 0.1,
              ],
              0.069,
            );
        }
        shell.beam(
          soot,
          [sign * across, 0.64, along],
          [sign * 0.49, 0.83 + random(), along + random() * 1.46],
          0.31,
        );
      }
      shell.beam(
        0x474038,
        [sign * across, high * 0.77, -depth],
        [sign * across, high * 0.66, depth],
        0.26,
      );
    }
    for (let stone = 0; stone < 21; stone++) {
      const east = (random() - 0.5) * across * 2,
        north = (random() - 0.5) * depth * 2;
      shell.lathe(
        stone % 3 ? 0x574d44 : 0x353130,
        east,
        north,
        [
          [0, 0.76],
          [0.61, 0.51],
          [0.76 + random() * 0.56, 0, 0, 0.34],
        ],
        5,
      );
      shell.block(
        stone % 2 ? 0x474142 : 0x625748,
        east,
        0.51 + random() * 0.3,
        north,
        0.84,
        0.14,
        1.59,
        random() * tau,
      );
      const height = 0.57 + random() * 1.71;
      scorch.lathe(
        0xff6311,
        east,
        north,
        [
          [0.45, 0.34],
          [0.57 + height * 0.16, 0.26, 0.33, 0.11],
          [0.61 + height * 0.34, 0.17, 0.21, -0.06],
        ],
        5,
      );
      scorch.lathe(
        0xf3240b,
        east,
        north,
        [
          [0.61 + height * 0.34, 0.17, 0.21, -0.06],
          [0.61 + height * 0.57, 0.096, 0.12, 0.12],
          [0.61 + height, 0, 0, 0.33],
        ],
        5,
      );
      scorch.lathe(
        0xff5811,
        east + 0.26,
        north + 0.21,
        [
          [0.42, 0.14],
          [0.72 + height * 0.48, 0, 0, 0.18],
        ],
        4,
      );
    }
    if (!primary) return;
    lantern.block(pine, door + 1.44, 1.8, -depth - 1, 0.16, 3.6, 0.16);
    lantern.lathe(
      iron,
      door + 1.44,
      -depth - 1,
      [
        [3.28, 0.11],
        [3.63, 0.31],
        [3.75, 0.28],
      ],
      6,
    );
    lantern.lathe(
      0xff6412,
      door + 1.44,
      -depth - 1,
      [
        [3.68, 0.19],
        [3.96, 0.11, 0.11, 0.06],
        [4.29, 0, 0, 0.21],
      ],
      6,
    );
    trade.at(origin, yaw);
    if (site.kind === 'farm') {
      const rail = depth + 2.29;
      for (const side of sides) {
        trade.block(oak, side * across, 1.93, -rail, 0.28, 4.66, 0.29);
        trade.beam(oak, [side * across, 3.89, -rail], [side * across, 4.91, -depth], 0.25);
        trade.block(pine, side * across, 2.83, -rail + 1.07, 0.24, 0.31, 2.36);
      }
      trade.block(oak, 0, 3.03, -rail, across * 2.3, 0.24, 0.31);
      for (let bundle = -6; bundle <= 6; bundle++) {
        const east = (bundle * across) / 6;
        trade.block(end, east, 2.99, -rail + 1.02, across / 3 - 0.02, 0.14, 2.47);
        const lean = random() * 0.31 - 0.15,
          height = 3.81 + random() * 0.32;
        trade.lathe(
          bundle % 2 ? 0xd6b165 : 0xa27e47,
          east,
          -rail,
          [
            [3.11, 0.23],
            [3.54, 0.096],
            [height, 0.18, 0.18, lean],
            [height + 0.23, 0, 0, lean],
          ],
          6,
        );
        trade.lathe(
          pine,
          east,
          -rail,
          [
            [3.49, 0.13],
            [3.59, 0.13],
          ],
          6,
        );
        for (const stalk of sides)
          trade.beam(
            0xdcb973,
            [east, 3.54, -rail - 0.08],
            [east + lean + stalk * 0.18, height + random() * 0.35, -rail - 0.14],
            0.037,
          );
      }
      trade.face(
        0x675442,
        [-across - 0.6, 5.23, -depth],
        [across + 0.6, 5.23, -depth],
        [across + 0.6, 4.36, -rail - 0.6],
        [-across - 0.6, 4.36, -rail - 0.6],
      );
    } else {
      trade.at(trade.point([0, 0, -depth - 3]), yaw);
      if (site.kind === 'quarry') {
        tackle(trade, 8.7);
        trade.block(end, 5.5, 6.3, 0, 0.085, 7.92, 0.085);
        trade.block(stone, 5.5, 2.33, 0, 2.3, 1.51, 1.8);
        for (const side of sides) trade.beam(iron, [5.5, 3.8, 0], [5.5 + side, 1.62, 0], 0.13);
      } else {
        trade.block(0x2f2821, 0, 0.07, 0, 7, 0.12, 2.6);
        for (const side of sides) {
          for (const edge of sides)
            trade.beam(oak, [side * 2.86 + edge * 0.82, 0, 0], [side * 2.86, 1.89, 0], 0.29, 1.2);
          trade.block(pine, 0, 1.87, side * 0.41, 9, 0.76, 0.78);
          trade.block(end, side * 1.41, 3.03, 0, 0.17, 4.38, 0.19);
        }
        trade.block(end, 0, 5.01, 0, 3.5, 0.17, 0.17);
        trade.block(0xa7a7a1, 0, 3.1, 0, 0.27, 3.75, 0.13);
        for (let tooth = 0; tooth < 12; tooth++)
          trade.face(
            0x9d9b92,
            [0, 1.4 + tooth * 0.3, 0],
            [0.39, 1.41 + tooth * 0.3, 0],
            [0, 1.67 + tooth * 0.3, 0],
          );
      }
    }
  }
  function mount() {
    const [frame, lintel, annex, fire, light] = [shell, beam, trade, scorch, lantern].map(
      (batch) => {
        const mesh = batch.mesh(surface);
        mesh.castShadow = mesh.receiveShadow = batch !== scorch && batch !== lantern;
        mesh.visible = false;
        ctx.scene.add(mesh);
        return mesh;
      },
    );
    witness.changed(({ tick }) => {
      const empty = derelict(site);
      frame.visible = empty;
      lintel.visible = site.burnedUntil > 0;
      annex.visible = site.level === 2 && !empty;
      fire.visible = empty && tick < site.burnedUntil;
      if (fire.visible)
        fire.geometry.setDrawRange(
          0,
          Math.ceil((scorch.indexCount / 3) * Math.min(1, (site.burnedUntil - tick) / 43)) * 3,
        );
      light.visible = site.taking !== 'neutral' || site.raidSeconds > 0;
      light.position.y = site.raidSeconds
        ? (site.raidSeconds / site.raidLimit) * 2
        : site.seconds * 0.06;
      light.updateMatrix();
    });
  }
  return { cottage, mount };
}
