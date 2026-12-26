import {
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MeshLambertNodeMaterial,
  Vector4,
} from 'three/webgpu';
import { attribute, mix, positionLocal, smoothstep, uniformArray, vec3 } from 'three/tsl';
import type { FrontierContext } from '../types';
import { Carving, clock, dice, paint, type Point, tau } from './paint';
import { archRadius, standing, type Bound } from './sight';

const stone = 0x80786b;
const lime = 0xb4a385;
const iron = 0x25262b;
const oak = 0x493126;
const gold = 0xb79758;

export function courts(
  ctx: FrontierContext,
  walls: Carving,
  terraces: Carving,
  timber: Carving,
  roofs: Carving,
  windows: Carving,
  place: (point: Point, yaw: number) => void,
  section: (roof: Bound) => void,
  brazier: (east: number, height: number, north: number, scale: number) => void,
) {
  let hearth: Point = [0, 0, 0];
  const silk = new Carving();
  const threads: number[] = [];
  const oaths: Vector4[] = [];
  const houses: Color[] = [];
  const brass = 0xe5c27b;
  const stroke = (north: number, width: number, ...path: [number, number][]) => {
    for (let step = 1; step < path.length; step++) {
      const from = path[step - 1];
      const to = path[step];
      timber.beam(iron, [...from, north], [...to, north], width * 1.66, 0.19);
      walls.beam(brass, [...from, north], [...to, north], width, 0.26);
    }
  };
  const gable = (
    east: number,
    north: number,
    width: number,
    depth: number,
    eaves: number,
    ridge: number,
    dye: number,
  ) => {
    for (const side of [-1, 1]) {
      const end = north + side * depth;
      walls.face(lime, [east - width, eaves, end], [east + width, eaves, end], [east, ridge, end]);
      const lip = east + side * (width + 0.68);
      const slope = (face: number, rise: number): Point => [
        lip + (east - lip) * rise,
        eaves - 0.6 + (ridge - eaves + 0.64) * rise,
        north + face * (depth + 0.72),
      ];
      roofs.face(dye, slope(-1, 0), slope(1, 0), slope(1, 1), slope(-1, 1));
      for (const face of [-1, 1]) {
        timber.beam(oak, slope(face, 0), slope(face, 1), 0.29);
        timber.beam(
          oak,
          [east, eaves, north + face * (depth + 0.16)],
          [
            east + side * width * 0.59,
            eaves + (ridge - eaves) * 0.39,
            north + face * (depth + 0.16),
          ],
          0.22,
        );
      }
      timber.block(oak, east, eaves, end, width * 2 + 0.4, 0.42, 0.47);
      timber.block(oak, east, (eaves + ridge) / 2, end, 0.33, ridge - eaves, 0.52);
    }
    roofs.block(gold, east, ridge, north, 0.41, 0.33, depth * 2 + 2);
  };

  const arcade = (
    east: number,
    north: number,
    half: number,
    spring: number,
    rise: number,
    depth: number,
    hue: number,
  ) => {
    const curve = (step: number, rim: number): Point => {
      const angle = (Math.PI * step) / 15;
      return [
        east + Math.cos(angle) * (half + rim),
        spring + Math.sin(angle) * (rise + rim),
        north,
      ];
    };
    for (let step = 0; step < 15; step++) {
      const block = step === 7 ? gold : step % 2 ? hue : lime;
      const start = curve(step, 0);
      const end = curve(step + 1, 0);
      const width = step === 7 ? 1.06 : 0.69;
      walls.face(block, start, end, curve(step + 1, width), curve(step, width));
      walls.face(
        stone,
        start,
        end,
        [end[0], end[1], north - depth],
        [start[0], start[1], north - depth],
      );
      walls.face(
        hue,
        start,
        end,
        [end[0], spring + rise + 1, north - 0.05],
        [start[0], spring + rise + 1, north - 0.05],
      );
    }
  };

  for (const seat of ctx.sim.year.seats) {
    const origin = ctx.toWorld(seat).toArray();
    const banner = (east: number, height: number, north: number, dye: number, scale: number) => {
      const foot = walls.point([east, height, north]);
      const staff = scale * 6.7;
      timber.lathe(
        oak,
        east,
        north,
        [
          [-0.5 + height, 0.18],
          [height + staff, 0.092],
        ],
        7,
      );
      roofs.lathe(
        gold,
        east,
        north,
        [
          [height + staff - 0.25, 0.12],
          [height + staff, 0.34],
          [height + staff + 0.9, 0],
        ],
        7,
      );
      const slot = oaths.length;
      oaths.push(new Vector4());
      houses.push(new Color(dye));
      silk.section([...foot, 4]);
      silk.at(foot);
      const weave = (col: number, row: number): Point => {
        const along = col / 24;
        const drop = row / 8;
        threads.push(along, drop, slot, scale);
        return [along * 0.35, staff - drop, 0];
      };
      for (let col = 0; col < 24; col++)
        for (let row = 0; row < 8; row++)
          silk.face(
            0xffffff,
            weave(col, row),
            weave(col + 1, row),
            weave(col + 1, row + 1),
            weave(col, row + 1),
          );
    };
    const begin = (yaw: number, height: number, depth: number) => {
      place(origin, yaw);
      section([...walls.point([0, height, depth]), 12]);
    };
    if (seat.id === 'redreach') {
      begin(1.06, 22, 0);
      const red = 0x99664c;
      const ruin = dice(318);
      for (const side of [-1, 1]) {
        const pier = side * 7.3;
        walls.block(red, pier, 7.8, 0, 6.1, 20, 7.7);
        for (let step = 0; step < 7; step++) {
          const reach = 10.84 + step * 1.08;
          const courses = Math.ceil(10 * Math.exp(-step * 0.61) + ruin() * 2.3);
          for (let course = -2; course < courses; course++) {
            const offset = ruin() * 0.32;
            const width = 1.15 + ruin() * 0.49;
            for (const flank of [-1, 1]) {
              const broken = course === courses - 1;
              const across = side * (reach + offset + (course % 2) * 0.32);
              const along = side * step * 0.21 + flank * (0.91 + ruin() * 0.17);
              const level = course * 0.54;
              if (broken) {
                const ring = (lift: number, span: number): Point[] =>
                  Array.from({ length: 6 }, (_, index) => {
                    const angle = (tau * index) / 6 + 0.27;
                    return [
                      across + Math.cos(angle) * width * span,
                      level + lift + ruin() * 0.28,
                      along + Math.sin(angle) * span * 1.82,
                    ];
                  });
                walls.mantle(ruin() > 0.5 ? 0x97836e : 0x6d5d4c, [
                  ring(-0.62, 0.58),
                  ring(-0.05, 0.67),
                  ring(ruin() * 0.69, 0.39),
                  ring(0.28, 0),
                ]);
              } else
                walls.block(
                  ruin() > 0.5 ? 0x795642 : 0x906a52,
                  across,
                  level,
                  along,
                  width,
                  0.55,
                  2.12 + ruin() * 0.27 - course * 0.048,
                  side * (ruin() * 0.38 - 0.14),
                );
            }
          }
          for (const edge of [-1, 1]) {
            const along = side * step * 0.21 + edge * (2.13 + ruin() * 0.96);
            const anchor = walls.point([side * reach, 0, along]);
            walls.lathe(
              0x84715c,
              side * reach,
              along,
              [
                [-1.9, 1.2],
                [ctx.terrain.heightAt(anchor[0], anchor[2]) - origin[1] + ruin() * 0.61, 0.73],
                [ctx.terrain.heightAt(anchor[0], anchor[2]) - origin[1] + 0.52, 0],
              ],
              5,
              ruin() * tau,
            );
          }
        }
        for (const flank of [-1, 1]) {
          const corner = side * 10.09;
          walls.block(0x614538, corner, 7.6, flank * 3.62, 1.17, 17.84, 1.39);
          walls.block(stone, corner, 15.87, flank * 3.62, 1.28, 0.63, 1.66);
          walls.block(stone, corner, 3.6, flank * 3.62, 1.62, 0.45, 1.91);
          walls.block(red, corner, 1.31, flank * 3.62, 1.48, 4.19, 1.78);
        }
        for (const level of [1.2, 15.7, 18]) walls.block(stone, pier, level, 0, 6.68, 0.63, 8.25);
        for (let tooth = -1; tooth <= 1; tooth++) {
          for (const ledge of [-3.34, 3.34]) {
            walls.block(red, pier + tooth * 2.25, 19, ledge, 1.43, 1.72, 1.42);
            walls.block(stone, pier + tooth * 2.25, 19.9, ledge, 1.58, 0.22, 1.59);
          }
          walls.block(red, side * 9.92, 19, tooth * 2, 1.24, 1.74, 1.19);
        }
        for (const face of [-1, 1]) {
          const front = face * 4.16;
          for (const rib of [-1, 1]) {
            const shaft = pier + rib * 1.83;
            walls.lathe(
              0xa87b5d,
              shaft,
              front * 0.94,
              [
                [-1, 1.12],
                [1.54, 1.02],
                [2.03, 0.79],
                [6.29, 0.64],
                [6.54, 0.78],
                [6.93, 0.58],
                [14.38, 0.48],
                [15.38, 0.87],
                [15.67, 0.88],
              ],
              8,
            );
            for (const level of [1.43, 6.42, 14.62])
              walls.block(0xae9577, shaft, level, front * 0.94, 1.68, 0.26, 1.63);
          }
          const niche = front * 0.943;
          timber.block(0x352d26, pier, 9.98, niche, 1.64, 6.1, 0.29);
          walls.face(
            0x302b28,
            [pier - 0.83, 13, niche],
            [pier, 14.56, niche],
            [pier + 0.83, 13, niche],
          );
          for (const rib of [-1, 1]) {
            walls.beam(0xb59b75, [pier + rib * 0.92, 12.95, front], [pier, 14.61, front], 0.23);
            walls.block(0x88735b, pier + rib * 0.82, 9.92, front, 0.31, 6.29, 0.46);
          }
          walls.block(stone, pier, 6.79, front, 2.79, 0.42, 0.85);
          for (let course = 0; course < 7; course++)
            walls.block(
              course % 3 ? 0x94694e : stone,
              side * 4.71,
              0.48 + course * 0.9,
              front,
              0.88,
              0.86,
              0.61,
            );
          timber.block(iron, side * 5.24, 7.24, front + face * 0.63, 0.34, 0.24, 1.41);
          windows.lathe(
            0xff7224,
            side * 5.24,
            front + face * 1.21,
            [
              [7.41, 0.32],
              [8.14, 0.29],
            ],
            6,
          );
          timber.lathe(
            iron,
            side * 5.24,
            front + face * 1.21,
            [
              [8.1, 0.43],
              [8.57, 0.05],
            ],
            6,
          );
          if (side === 1) {
            section([...walls.point([0, 16, 0]), archRadius]);
            arcade(0, front, 4.31, 6.36, 2.25, front, red);
            section([...walls.point([0, 22, 0]), 12]);
          }
        }
      }
      section([...walls.point([0, 16, 0]), archRadius]);
      walls.block(red, 0, 11.85, 0, 9.1, 5.36, 7.68);
      for (const face of [-1, 1]) {
        const front = 4.26 * face;
        timber.block(iron, 0, 12.14, front, 4.26, 4.52, 0.32);
        for (const side of [-1, 1]) {
          stroke(
            front + face * 0.19,
            0.31,
            [side * 1.55, 10.39],
            [side * 1.1, 10.8],
            [side * 1.1, 12.67],
            [side * 1.54, 13.11],
            [side * 1.54, 13.89],
            [side * 1.02, 13.89],
            [side * 1.02, 13.3],
            [side * 0.29, 13.3],
            [side * 0.29, 13.89],
            [0, 13.89],
          );
          stroke(
            front + face * 0.19,
            0.24,
            [side * 1.55, 10.39],
            [side * 0.36, 10.39],
            [side * 0.36, 11.34],
            [0, 11.65],
          );
        }
      }
      for (const level of [9.63, 14.61]) timber.block(iron, 0, level, 0, 11.36, 0.54, 8.53);
      for (let tooth = -2; tooth <= 2; tooth++)
        walls.block(stone, tooth * 1.88, 15.5, 0, 1, 1.47, 7.78);
      banner(-7.3, 19.6, 0, 0x965944, 1.51);
    } else if (seat.id === 'glasscourt') {
      begin(Math.PI / 2, 30, -9);
      // Draw and walk the same treads. Sink the foundations below both ends of the bank.
      const half = 11.75;
      let front = 8.6;
      for (let step = 0; step <= 25; step++) {
        const top = -3.9 + step * 0.2;
        // Rise faster than the bank, then cross its crest on a level landing.
        const depth = step < 20 ? 0.25 : step === 20 ? 3.4 : step === 25 ? 6 : 0.4;
        const center = front - depth / 2;
        front -= depth;
        const edge = (x: number) => terraces.point([x, top, center]);
        ctx.terrain.solids?.tread(edge(-half), edge(half), depth + 0.002);
        terraces.block(
          step % 4 ? stone : 0x938875,
          0,
          top / 2 - 4,
          center,
          half * 2,
          top + 8,
          depth,
        );
        for (const side of [-1, 1])
          walls.block(lime, side * half, top / 2 - 3.45, center, 0.54, top + 9.1, depth);
      }
      for (let nave = -1; nave <= 1; nave++) {
        const east = nave * 6.52;
        const tall = nave ? 14 : 21;
        const front = nave ? -5 : -3.4;
        walls.block(stone, east, tall / 2 - 1.6, front - 5, 6.4, tall + 3, 10);
        const peak = tall + 6.4;
        for (const side of [-1, 1]) {
          const foot = east + side * 3.3;
          roofs.face(
            0x344952,
            [foot, tall - 0.36, front + 0.52],
            [foot, tall - 0.36, front - 10],
            [east, peak, front - 10],
            [east, peak, front + 0.52],
          );
          walls.face(
            0x635f55,
            [foot, tall - 0.36, front + 0.49],
            [east, tall - 0.36, front + 0.49],
            [east, peak, front + 0.49],
          );
          walls.beam(lime, [foot, tall - 0.36, front + 0.56], [east, peak, front + 0.56], 0.34);
          walls.beam(
            gold,
            [foot, tall - 3.52, front + 0.54],
            [east, tall + 2.86, front + 0.54],
            0.19,
          );
          timber.block(gold, east + side * 1.39, tall / 2, front + 0.44, 0.13, tall - 1.86, 0.18);
        }
        walls.block(stone, east, tall - 0.31, front - 4.94, 6.58, 0.41, 10.89);
        for (let facet = 0; facet < 16; facet++) {
          const edge = (step: number): Point => [
            east + Math.sin((step * tau) / 16) * 1.27,
            tall + 1.87 + Math.cos((step * tau) / 16) * 1.27,
            front + 0.72,
          ];
          timber.face(
            facet % 2 ? 0x4c6d74 : 0x324952,
            [east, tall + 1.87, front + 0.71],
            edge(facet),
            edge(facet + 1),
          );
          walls.beam(gold, edge(facet), edge(facet + 1), 0.14);
        }
        for (let pane = -2; pane <= 2; pane++) {
          const center = east + pane * 1.07;
          const height = tall - 4.2 - Math.abs(pane) * 0.98;
          timber.block(0x355467, center, 3.3 + height / 2, front + 0.12, 1.05, height, 0.24);
          timber.block(iron, center - 0.52, 3.3 + height / 2, front + 0.29, 0.122, height, 0.17);
          for (let row = 3.5; row < height + 2.4; row += 2) {
            for (const sign of [-1, 1])
              timber.beam(
                iron,
                [center - sign * 0.49, row, front + 0.29],
                [center + sign * 0.49, row + 1.98, front + 0.29],
                0.062,
              );
          }
          if (!nave && pane === -1)
            windows.face(
              0xffc678,
              [center - 0.48, 16, front + 0.26],
              [center + 0.38, 9, front + 0.26],
              [center + 0.42, 17.3, front + 0.26],
            );
        }
        for (const side of [-1, 1]) {
          const pier = east + side * 3;
          walls.block(lime, pier, tall / 2, front + 0.16, 0.74, tall + 1, 1.68);
          roofs.lathe(
            gold,
            pier,
            front,
            [
              [tall, 0.74],
              [tall + 3.76, 0],
            ],
            5,
          );
        }
        timber.block(oak, east, 1.6, front + 0.23, 3.2, 3.2, 0.58);
      }
      for (const radius of [1.1, 2.18])
        stroke(
          -2.58,
          0.21,
          [0, 12 + radius * 1.84],
          [radius, 12],
          [0, 12 - radius * 1.84],
          [-radius, 12],
          [0, 12 + radius * 1.84],
        );
      banner(0, 27.3, -9, 0x48727e, 1.37);
    } else if (seat.id === 'saltmere') {
      begin(1.22, 15, -8);
      for (let bay = -2; bay <= 2; bay++) arcade(bay * 4.8, -5.6, 1.97, 3.41, 2.2, 5.4, stone);
      for (let pier = -3; pier < 3; pier++) {
        const east = pier * 4.8 + 2.4;
        walls.block(lime, east, 2.9, -8.46, 0.99, 7.5, 5.63);
        walls.block(stone, east, 3.44, -8.46, 1.51, 0.41, 6.08);
      }
      walls.block(stone, 0, 3.3, -11, 25, 7.2, 1.3);
      for (const side of [-1, 1]) {
        roofs.face(
          0x434c51,
          [-13, 6.52, -8.4 + side * 3.86],
          [13, 6.52, -8.4 + side * 3.86],
          [11, 9.6, -8.4],
          [-11, 9.6, -8.4],
        );
        const east = side * 11.94;
        walls.block(stone, east, 0.3, 1, 1.2, 2, 14);
        for (const depth of [-4, 7]) {
          walls.block(lime, east, 3.6, depth, 2.3, 8.9, 2.5);
          walls.block(stone, east, 8.2, depth, 2.87, 0.56, 2.88);
          roofs.lathe(
            0x485258,
            east,
            depth,
            [
              [8.5, 1.87],
              [10.84, 0.3],
            ],
            4,
            tau / 8,
          );
        }
        for (let rack = 0; rack < 6; rack++)
          timber.beam(
            oak,
            [east, 0, rack * 1.24 - 2],
            [east - side * 0.97, 3.74, rack * 1.24 - 2],
            0.16,
          );
      }
      for (const side of [-1, 1]) {
        const pier = side * 11.94;
        for (const face of [-1, 1]) {
          const front = 7 + face * 1.41;
          stroke(front, 0.22, [pier, 6.92], [pier, 4.17]);
          stroke(front, 0.17, [pier - 0.54, 6.24], [pier + 0.54, 6.24]);
          for (const hook of [-1, 1])
            stroke(
              front,
              0.18,
              [pier, 4.17],
              [pier + hook * 0.64, 4.62],
              [pier + hook * 0.87, 5.4],
              [pier + hook * 0.45, 5.07],
            );
        }
      }
      banner(-11.94, 10.5, 7, 0x477174, 1.51);
    } else {
      const grain = seat.id === 'elderfen';
      begin(grain ? -1.8 : -2.12, 23, -10);
      for (const side of [-1, 1]) {
        const east = side * 5.08;
        const tall = grain ? 9 : 11;
        walls.block(stone, east, 0.8, -11, 9.4, 5.4, 10);
        if (!grain) {
          const audience = side === -1;
          const back = audience ? -10.48 : -6;
          timber.block(
            audience ? 0x241815 : 0x946746,
            east,
            7.19,
            (back - 16) / 2,
            9.48,
            7.61,
            back + 16,
          );
          gable(
            east,
            -11,
            4.76,
            5.13,
            tall,
            audience ? 19.54 : 22.5,
            audience ? 0x514941 : 0x774732,
          );
          for (const edge of [-1, 1]) {
            const post = east + edge * 4.19;
            timber.block(oak, post, 7.11, -6.03, 0.52, 8.12, 0.66);
            walls.block(stone, post, 3.74, -6.03, 0.89, 1.27, 0.95);
            timber.beam(oak, [post, 8.02, -5.76], [post - edge * 2.46, 10.88, -5.76], 0.41);
            if (audience) {
              timber.block(0x553a2d, post, 7.23, -8.35, 0.41, 7.8, 4.61);
              timber.block(oak, post - edge * 1.22, 6.89, -6.31, 0.37, 7.21, 0.41);
              windows.lathe(
                0xff7e24,
                east + edge * 2.43,
                -6.49,
                [
                  [6.86, 0.22],
                  [7.71, 0.32],
                ],
                7,
              );
              timber.block(iron, east + edge * 2.43, 9.11, -6.49, 0.067, 2.97, 0.067);
              timber.block(iron, east + edge * 2.43, 7.78, -6.49, 0.81, 0.16, 0.81);
            } else {
              const window = east + edge * 2.41;
              timber.block(iron, window, 7.45, -5.97, 2.44, 3.69, 0.3);
              windows.block(0xb96826, window, 7.45, -5.77, 1.87, 2.99, 0.11);
              for (let shutter = -3; shutter <= 3; shutter++)
                timber.block(
                  shutter % 2 ? oak : 0x65442e,
                  window + shutter * 0.31,
                  7.45,
                  -5.63,
                  0.284,
                  3.31,
                  0.23,
                );
              for (const level of [6.16, 8.64])
                timber.block(0x896141, window, level, -5.38, 2.29, 0.24, 0.29);
            }
          }
          if (audience) {
            hearth = walls.point([east, 4.67, -9.38]);
            timber.block(0x1d1410, east, 5.28, -10.01, 3.39, 3.79, 0.31);
            walls.block(stone, east, 7.09, -9.84, 4.57, 0.51, 1.05);
            walls.block(iron, east, 3.66, -9.37, 3.28, 0.47, 1.31);
            for (const edge of [-1, 1]) {
              walls.block(stone, east + edge * 1.84, 5.12, -9.86, 0.45, 3.77, 0.81);
              timber.beam(
                0x39261f,
                [east + edge * 1.51, 3.92, -9.07],
                [east - edge * 0.68, 4.26, -9.4],
                0.24,
              );
              brazier(east + edge * 0.82, 3.91, -9.37, 0.77);
            }
            brazier(east, 3.95, -9.41, 1.16);
            timber.block(oak, east, 4.35, -7.26, 4.39, 0.31, 0.76);
            for (const leg of [-1, 1])
              timber.block(oak, east + leg * 1.7, 3.87, -7.26, 0.34, 0.92, 0.63);
          } else timber.block(oak, east, 5.61, -5.77, 2.11, 4.45, 0.54);
          continue;
        }
        timber.block(0x79553a, east, tall / 2 + 1.6, -11, 9.5, tall - 3.2, 10.02);
        for (let board = 0; board < 14; board++)
          timber.block(
            board % 2 ? oak : 0x61452e,
            east - 4.52 + board * 0.7,
            6.14,
            -5.91,
            0.18,
            5.9,
            0.26,
          );
        timber.block(iron, east, 2.37, -5.79, 3.83, 4.9, 0.51);
        for (const level of [1.2, 3.8]) timber.block(oak, east, level, -5.43, 3.9, 0.24, 0.29);
      }
      if (grain) {
        gable(0, -10, 10.2, 7.4, 9, 14, 0x485342);
        timber.block(oak, 0, 4.75, -4.34, 20.7, 0.42, 3.4);
        for (let post = -3; post <= 3; post++) {
          timber.block(oak, post * 3.24, 4, -2.84, 0.38, 10.4, 0.39);
          for (const side of [-1, 1])
            timber.beam(
              oak,
              [post * 3.24, 7.2, -2.84],
              [post * 3.24 + side * 1.58, 9, -2.84],
              0.27,
            );
        }
        for (const level of [5.42, 6.12]) timber.block(0x886344, 0, level, -2.84, 20.5, 0.19, 0.23);
        stroke(-2.17, 0.19, [0, 9.39], [0, 11.84]);
        for (const side of [-1, 1])
          stroke(
            -2.17,
            0.16,
            [0, 10.3],
            [side * 1.18, 10.53],
            [side * 1.64, 11.51],
            [side * 0.51, 11.12],
            [0, 10.3],
            [side * 0.42, 11.74],
            [0, 12.6],
          );
      } else {
        for (let step = 0; step < 13; step++)
          walls.block(
            step % 2 ? stone : 0x968978,
            0,
            1.58 - step * 0.14,
            -5.77 + step * 0.41,
            15.3 - step * 0.75,
            3.82 - step * 0.27,
            0.67,
          );
        const peak = 5.08;
        stroke(
          -5.42,
          0.29,
          [peak - 2.64, 12.68],
          [peak - 1.34, 15.67],
          [peak - 0.84, 14.72],
          [peak, 17.61],
          [peak + 0.84, 14.72],
          [peak + 1.34, 15.67],
          [peak + 2.64, 12.68],
        );
      }
      banner(grain ? 0 : 5.08, grain ? 14 : 22.5, -10, grain ? 0x375b45 : 0x936243, 1.36);
    }
  }
  const refresh = () => {
    for (const [index, seat] of ctx.sim.year.seats.entries()) {
      const side = seat.oath;
      const dye =
        side === 'neutral' ? houses[index] : new Color(side === 'player' ? 0x1656ad : 0xb91323);
      oaths[index].set(
        dye.r,
        dye.g,
        dye.b,
        side === 'neutral' ? 0 : (side === 'player' ? 1 : -1) * (seat.guard === 'neutral' ? 1 : 2),
      );
    }
  };
  refresh();
  ctx.sim.onTick(refresh);
  const wool = new MeshLambertNodeMaterial({ side: DoubleSide });
  const standards = silk.mesh(wool);
  standards.geometry.setAttribute('thread', new Float32BufferAttribute(threads, 4));
  const thread = attribute<'vec4'>('thread', 'vec4');
  const oath = uniformArray<'vec4'>(oaths, 'vec4').element(thread.z.toInt());
  const bound = oath.w.abs().greaterThan(1.5);
  const house = oath.w.equal(0);
  const blue = oath.w.greaterThan(0);
  const along = thread.x;
  const drop = thread.y;
  const notch = drop.sub(0.5).abs().mul(2);
  const tip = house.select(
    notch.mul(-1.93),
    blue.select(notch.oneMinus().mul(-1.59), notch.mul(-1.39)),
  );
  const reach = bound
    .select(1.58, house.select(3.29, 5.22))
    .add(tip.mul(along.pow(3), bound.select(0.28, 1)))
    .mul(along, thread.w);
  const fold = along.mul(8.3).sub(clock.mul(3.2)).add(drop.mul(0.97), thread.z).sin();
  const lift = bound
    .select(-2.89, house.select(-1.2, -0.22))
    .sub(drop.mul(bound.select(2.02, house.select(1.68, 2.44))));
  wool.positionNode = positionLocal
    .add(
      vec3(
        reach.mul(0.23).sub(along.mul(0.35)),
        lift.mul(thread.w).add(drop, reach.mul(fold.mul(0.038).sub(0.088))),
        reach.mul(0.97).add(fold.mul(reach, bound.select(0.063, 0.15))),
      ),
    )
    .mul(standing);
  const trim = smoothstep(0.035, 0.058, drop.min(drop.oneMinus())).oneMinus();
  const chevron = smoothstep(0.03, 0.058, along.sub(notch.mul(0.19)).sub(0.24).abs()).oneMinus();
  const binding = smoothstep(0.046, 0.074, drop.add(along.mul(0.21)).sub(0.61).abs()).oneMinus();
  const embroidery = house.select(
    trim.mul(0.41),
    bound.select(binding.max(trim), chevron.max(trim)),
  );
  const dye = mix(
    oath.rgb,
    blue.select(
      vec3(0.97, 0.88, 0.68),
      house.select(vec3(0.76, 0.55, 0.26), vec3(0.009, 0.005, 0.008)),
    ),
    embroidery,
  );
  const weave = paint.sample(thread.xy.mul(0.93)).g.mul(0.34).add(0.78);
  const crease = fold.mul(0.41).add(0.93).mul(weave);
  wool.colorNode = dye.mul(crease);
  Object.assign(wool, { emissiveNode: dye.mul(crease, house.select(0.09, 0.37)) });
  standards.frustumCulled = false;
  ctx.scene.add(standards);
  return hearth;
}
