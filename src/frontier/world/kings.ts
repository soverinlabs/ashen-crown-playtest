import {
  CanvasTexture,
  type BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  PlaneGeometry,
} from 'three/webgpu';
import {
  attribute,
  cameraWorldMatrix,
  mix,
  normalWorld,
  positionGeometry,
  positionWorld,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { FrontierContext } from '../types';
import {
  collapse,
  crownLight,
  edges,
  fallTime,
  flinch,
  joined,
  repair,
  reversal,
  offering as source,
} from './flare';
import { Carving, clock, dice, noise, paint, type Point, smooth, tau } from './paint';

const stone = 0x657074;
const shale = 0x374046;
const bronze = 0x997545;
const recess = 0x171e24;
type Section = [number, number, number, number, number?];

const profile = document.createElement('canvas');
profile.width = profile.height = 384;
const imprint = new CanvasTexture(profile);
export const drowned = texture(imprint);

function silhouette(geometry: BufferGeometry, start: number) {
  const ink = profile.getContext('2d')!;
  const { position, color } = geometry.attributes;
  const indices = geometry.index!;
  ink.clearRect(0, 0, 384, 384);
  for (let index = start; index < indices.count; index += 3) {
    const first = indices.getX(index);
    ink.fillStyle = ink.strokeStyle = color.getX(first) > color.getZ(first) ? '#ff0000' : '#000000';
    ink.beginPath();
    for (let corner = 0; corner < 3; corner++) {
      const vertex = indices.getX(index + corner);
      const across = (position.getZ(vertex) - 336) * 0.75 - (position.getX(vertex) - 479) * 0.66;
      ink.lineTo(192 + across * 3, 192 - (position.getY(vertex) - 213) * 3);
    }
    ink.closePath();
    ink.fill();
    ink.stroke();
  }
  imprint.needsUpdate = true;
}

export function penitents(ctx: FrontierContext) {
  const random = dice(8602);
  const kings = new Carving();
  let headStart = 0;
  const arms: [number, number, number, number][] = [];
  const lips: number[] = [];
  const pools: number[] = [];
  const shards: number[] = [];
  const rainSeed = dice(742);
  const spray = dice(272);
  const identity = (point: Point) => point;

  function sweep(color: number, guides: Section[], sides = 18, transform = identity) {
    const divisions = sides >= 12 ? (sides === 28 ? 8 : 3) : sides > 4 ? 2 : 1;
    const path = Array.from({ length: (guides.length - 1) * divisions + 1 }, (_, sample) => {
      const index = Math.floor(sample / divisions);
      const fraction = sample / divisions - index;
      return Array.from({ length: 5 }, (_, axis) => {
        const at = (offset: number) => {
          const section = guides[Math.max(0, Math.min(guides.length - 1, index + offset))];
          return section[axis] ?? section[3];
        };
        const start = at(0);
        const end = at(1);
        const tangent = (end - at(-1)) * 0.5;
        const exit = (at(2) - start) * 0.5;
        return (
          start +
          fraction *
            (tangent +
              fraction *
                (3 * (end - start) -
                  2 * tangent -
                  exit +
                  fraction * (2 * (start - end) + tangent + exit)))
        );
      });
    });
    const rings = path.map(([east, height, north, width, depth = width], index) => {
      const before = path[Math.max(0, index - 1)];
      const after = path[Math.min(index + 1, path.length - 1)];
      const angle = Math.atan2(after[2] - before[2], after[1] - before[1]);
      return Array.from({ length: sides }, (_, step) => {
        const phase = (step * tau) / sides;
        const chip = Math.max(0, noise(step * 0.83, index * 0.53 + north) - 0.69);
        const wear = 1 - chip * 0.34;
        const radius = Math.sin(phase) * depth * wear;
        return transform([
          east + Math.cos(phase) * width * wear,
          height - Math.sin(angle) * radius,
          north + Math.cos(angle) * radius,
        ]);
      });
    });
    kings.mantle(color, rings);
  }

  function crown(transform: typeof identity, broken: boolean) {
    const count = broken ? 9 : 8;
    const point = (step: number, height: number, radius: number): Point => {
      const phase = (step * tau) / count;
      return transform([radius * Math.sin(phase), height, radius * Math.cos(phase)]);
    };
    for (let index = 0; index < count; index++) {
      if (broken && index === 6) continue;
      const band = [
        [0, 34],
        [0, 37],
        [1, 38.4],
        [2.4, 38.4],
        [3, 37],
        [8, 37],
        [8.7, 38.6],
        [10, 38.6],
        [11, 34],
        [0, 34],
      ];
      for (let segment = 0; segment < 10; segment++) {
        const rim = (step: number, level: number) => {
          const [height, radius] = band[level];
          const fracture = broken && index === 5 && step === 10 ? noise(level, 38) * 0.25 : 0;
          return point(index + step / 10 - fracture, height, radius);
        };
        for (let level = 1; level < band.length; level++)
          kings.face(
            level === 5 || level === 9 ? shale : bronze,
            rim(segment, level - 1),
            rim(segment + 1, level - 1),
            rim(segment + 1, level),
            rim(segment, level),
          );
      }
      const tip = broken && index === 5 ? 14 : index % 2 ? 27 : 41;
      const edge = (step: number, height: number, radius: number) =>
        point(index + step, height, radius);
      for (const side of [-1, 1]) {
        const prong = [
          [0.5, 0],
          [0.31, 0.09],
          [0.195, 0.23],
          [0.088, 0.61],
          [0.105, 0.72],
          [0.012, 1],
        ];
        const tine = (row: number, across: number) => {
          const [width, fraction] = prong[row];
          return edge(
            side * width * across,
            9 + (tip - 9) * fraction,
            37 + fraction * 6 + (1 - across) * 2.8,
          );
        };
        for (let row = 1; row < prong.length; row++) {
          for (const [inner, outer, metal] of [
            [0, 0.19, bronze],
            [0.19, 0.8, stone],
            [0.8, 1, bronze],
          ])
            kings.face(
              metal,
              tine(row - 1, inner),
              tine(row - 1, outer),
              tine(row, outer),
              tine(row, inner),
            );
        }
      }
      kings.face(recess, edge(-0.11, 7, 39), edge(0, 3, 39), edge(0.11, 7, 39), edge(0, 14, 41));
    }
  }

  function king(base: Point, yaw: number, offering: boolean) {
    const scale = offering ? 1 : 0.89;
    kings.at(base, yaw, scale);
    const near = offering ? -1 : 1;
    const reach = offering ? 170 : 127;
    const lift = offering ? 175 : 135;
    kings.lathe(
      shale,
      0,
      -34,
      [
        [-16, 70, 76],
        [72, 57, 60],
        [148, 49, 35, 0, 9],
      ],
      18,
    );
    kings.lathe(
      shale,
      0,
      -29,
      [
        [-18, 100, 88],
        [56, 82, 60],
        [113, 70, 47, 0, 6],
        [169, 65, 38, 0, 21],
        [194, 56, 27, 0, 27],
      ],
      18,
    );
    sweep(
      shale,
      [
        [0, 31, -27, 29],
        [0, 90, -19, 53, 41],
        [0, 138, -13, 47, 35],
        [0, 186, 0, 70, 46],
        [0, 205, 7, 62, 39],
        [0, 223, 20, 29, 22],
        [0, 233, 43, 16],
      ],
      24,
    );
    for (let fold = 0; fold < 22; fold++) {
      const angle = ((fold + 0.5) * Math.PI) / 22;
      const across = Math.cos(angle);
      const back = -Math.sin(angle);
      const length = 83 + random() * 42;
      sweep(
        fold % 3 ? shale : stone,
        [
          [across * 92, -17, -64 + back * length, 20],
          [across * 58, 88, -42 + back * 53, 12],
          [across * 59, 159, -9 + back * 52, 10],
          [across * 48, 207, 3 + back * 37, 9],
          [across * 23, 219, 14 + back * 22, 4],
        ],
        10,
      );
    }
    sweep(stone, [
      [near * 39, 91, -28, 14],
      [near * 43, 82, 3, 32, 34],
      [near * 48, 52, 38, 27],
      [near * 51, 23, 62, 26],
      [near * 51, 0, 65, 20],
    ]);
    sweep(shale, [
      [near * 51, 16, 78, 18],
      [near * 52, 17, 38, 26],
      [near * 51, 19, -49, 18],
      [near * 51, 24, -88, 11],
    ]);
    sweep(stone, [
      [-near * 30, 87, -33, 15],
      [-near * 40, 89, 3, 35],
      [-near * 48, 92, 81, 28],
      [-near * 48, 86, 111, 26],
      [-near * 48, 74, 117, 24],
      [-near * 48, 60, 117, 19],
    ]);
    for (let fold = 0; fold < 3; fold++) {
      const fall = fold * 16;
      const hem = -near * (21 - fold * 0.8);
      sweep(
        fold % 3 ? 0x515b61 : shale,
        [
          [-near * 31, 102, 18 + fall, 6],
          [hem, 87, 36 + fall, 9, 5],
          [hem + near * 2, 64 - fall * 0.48, 53 + fall, 8, 6],
          [hem, 62 - fall * 0.34, 75 + fall, 7, 5],
          [-near * 24, 98 - fall * 0.46, 101 + fall * 0.62, 6, 5],
          [-near * 43, 110 - fall * 0.56, 110 + fall * 0.7, 5],
        ],
        10,
      );
    }
    sweep(shale, [
      [-near * 48, -14, 123, 26],
      [-near * 48, 30, 116, 19],
      [-near * 48, 74, 110, 24],
      [-near * 48, 98, 109, 23],
      [-near * 48, 111, 102, 0],
    ]);
    for (const side of [-1, 1]) {
      const elbow = side === near ? 122 : 139;
      for (let pleat = 0; pleat < 3; pleat++) {
        const across = side * (54 + pleat * 11);
        const fold = pleat * 19;
        sweep(
          pleat % 3 ? shale : stone,
          [
            [across * 1.21, -7, -82 + fold, 13],
            [across * 1.03, 55, -68 + fold, 11],
            [across, 95 + fold * 0.31, -48 + fold, 8],
            [side * 87, 127 + fold * 0.52, -18 + fold, 14],
            [side * 83, 174, 28 + fold * 0.45, 10],
          ],
          9,
        );
      }
      sweep(shale, [
        [side * 70, elbow - 12, 65, 8],
        [side * 71, elbow, 53, 23],
        [side * 73, 169, 22, 21, 26],
        [side * 62, 201, 6, 26],
        [side * 58, 213, 4, 4],
      ]);
      for (let plate = 0; plate < 3; plate++) {
        const level = 162 + plate * 13;
        const size = 34 - plate * 2;
        kings.lathe(
          plate === 2 ? stone : shale,
          side * (72 - plate * 4),
          20 - plate * 6,
          [
            [level, size, size + 8],
            [level + 5, size + 1, size + 9],
            [level + 21, size - 4, size],
            [level + 32, size - 15, size - 14, -side * 6],
            [level + 35, 0, 0, -side * 9],
          ],
          36,
        );
        kings.lathe(
          bronze,
          side * (72 - plate * 4),
          20 - plate * 6,
          [
            [level, size + 0.5, size + 8.5],
            [level + 2, size + 1, size + 9],
          ],
          36,
        );
      }
      const hand = lift + (offering ? 0 : side * 9);
      const wrist = side * (offering ? 31 : 9);
      const armStart = kings.indexCount;
      sweep(
        stone,
        [
          [side * 71, elbow, 42, 13],
          [side * 69, elbow, 60, 22],
          [side * 60, elbow + (hand - elbow) * 0.37, reach * 0.56, 21],
          [wrist, hand - 6, reach - 17, 13],
          [wrist, hand, reach, 14, 10],
          [wrist, hand + 4, reach + 15, 12, 6],
          [wrist, hand + 5, reach + 19, 5, 2],
        ],
        28,
        ([east, level, north]) => {
          const fault = north - 101 + (level - elbow - 19) * 0.43 + noise(east, level) * 4;
          const depth = Math.max(0, 1 - Math.abs(fault) / 7) * Math.max(0, Math.abs(east) - 53);
          return [east - side * depth * 0.47, level, north];
        },
      );
      if (offering) {
        for (let ledge = 0; ledge < 13; ledge++) {
          const across = side * (60 + rainSeed() * 6);
          const along = 85 + ledge * 2.5;
          const level = elbow + 33 + ledge * 1.21 + rainSeed() * 3;
          kings.lathe(
            ledge % 3 ? shale : 0x515c49,
            across,
            along,
            [
              [level - 14, 4, 4, -side * 6],
              [level - 3, 6, 5],
              [level, 4, 3],
              [level + 1, 0],
            ],
            6,
            ledge,
          );
          const tall = 4 + rainSeed() ** 2 * 12;
          const stem = (rise: number): Point => [
            across - rise * 0.18,
            level + rise,
            along + rise * 0.29,
          ];
          sweep(
            recess,
            [
              [...stem(-1), 0.42],
              [...stem(tall), 0.06],
            ],
            5,
          );
          for (let twig = 0; twig < 25; twig++) {
            const rise = (0.29 + rainSeed() * 0.71) * tall;
            const span = (tall - rise) * 0.4;
            const root = stem(rise);
            kings.face(twig % 2 ? 0x182d29 : 0x324139, stem(rise + span * 0.72), stem(rise - 0.6), [
              root[0] + span * Math.sin(twig * 2.4),
              root[1] - span * 0.26,
              root[2] + span * (0.55 + Math.cos(twig * 2.4)),
            ]);
          }
        }
      }
      if (offering) {
        const cuff = (shift: number, size: number): Section => [
          side * (39 - shift * 0.52),
          hand - 12 + shift * 0.45,
          reach - 31 + shift,
          size,
        ];
        sweep(shale, [cuff(-1, 13), cuff(1, 17.8), cuff(7, 17.1), cuff(10, 12)], 32);
        for (const shift of [0, 7]) {
          sweep(
            bronze,
            [
              cuff(shift - 0.6, 13),
              cuff(shift, 18.5),
              cuff(shift + 1.3, 18.5),
              cuff(shift + 2, 12),
            ],
            32,
          );
        }
        const erosion = dice(743 + side);
        for (const flank of [-1, 1]) {
          for (let drop = erosion() * 5; drop < 24; drop += 2.8 + erosion() * 5) {
            const level = elbow + 35 - drop;
            const along = 92 + drop * 0.43 + flank * (3.4 + erosion() * 3);
            const ridge = 69 + Math.sin(drop * 0.1) * 8 + erosion() * 3 - flank * 2;
            const tilt = erosion() * 1.6 - 0.8;
            const height = 3.2 + erosion() * 5;
            const shelf = (offset: number, span: number, depth: number): Point[] =>
              Array.from({ length: 6 }, (_, corner) => {
                const angle = (corner * tau) / 6 + drop;
                const run = Math.sin(angle) * span;
                return [
                  side * (ridge + Math.cos(angle) * span + depth),
                  level + offset + run * tilt + erosion() * 1.6,
                  along + run - offset * 0.38,
                ];
              });
            kings.mantle(erosion() < 0.45 ? shale : 0x495456, [
              shelf(-height, 2.6, -8),
              shelf(-1, 3.7, -1),
              shelf(height * 0.48, 2.5, -0.4),
              shelf(height, 1, -8),
            ]);
          }
        }
      }
      const knuckles = kings.indexCount;
      for (let finger = 0; finger < 4; finger++) {
        const across = wrist + side * (finger - 1.5) * 6.8;
        if (!offering) {
          const level = hand + finger * 4.8 - 7;
          sweep(
            stone,
            [
              [wrist, level, reach + 7, 4],
              [wrist, level, reach + 15, 3.8],
              [0, level - 1, reach + 17, 3.6],
              [-wrist, level - 3, reach + 13, 2.6],
            ],
            7,
          );
          continue;
        }
        const length = [1, 3, 1, -4][finger];
        sweep(
          stone,
          [
            [across, hand + 2, reach + 7, 4.1],
            [across, hand + 3, reach + 16, 3.7],
            [across - side, hand + 5, reach + 22 + length, 3],
            [across - side * 2, hand + 7, reach + 25 + length, 3.3],
            [across - side * 4, hand + 12, reach + 28 + length, 2.65],
            [across - side * 5, hand + 15, reach + 28 + length, 2.85],
            [across - side * 8, hand + 20 + length, reach + 25 + length, 2.2],
            [across - side * 9, hand + 21 + length, reach + 24 + length, 0],
          ],
          12,
        );
      }
      sweep(
        shale,
        [
          [wrist, hand + 2, reach - 12, 6],
          [wrist - side * 12, hand + 8, reach - 6, 5],
          [wrist - side * 18, hand + 16, reach, 3],
        ],
        8,
      );
      if (offering) arms.push([armStart, knuckles, kings.indexCount, side]);
      if (side === near) {
        for (let shelf = 0; shelf < 13; shelf++) {
          const angle = -1.23 + shelf * 0.19;
          const across = side * (64 + Math.cos(angle) * 30.5);
          const along = 8 + Math.sin(angle) * 39.5;
          const top = 193 + noise(shelf * 0.38, 1) * 5;
          kings.lathe(
            0xa9bdc5,
            across,
            along,
            [
              [top - 4 - noise(shelf, 4) * 4, 1.7, 2.8],
              [top - 1, 6, 7],
              [top, 5, 6],
              [top + 1, 0, 0, -side * 5],
            ],
            7,
            angle,
          );
        }
      }
      for (const fraction of [0.43, 0.49]) {
        const along = 60 + (reach - 77) * fraction;
        const across = side * (70 - (70 - Math.abs(wrist)) * fraction);
        const level = elbow + (hand - elbow - 6) * fraction;
        const lip: Point = [offering ? side * 82 : across + side * 22, level - 6, along];
        kings.lathe(
          shale,
          lip[0] - side * 3,
          along,
          [
            [level - 13, 0.6, 1, -side * 7],
            [level - 7, 5.7, 4.9],
            [level - 5, 4.1, 3.7],
            [level - 4.8, 0],
          ],
          6,
          fraction * 12,
        );
        const knee = side !== near;
        for (let drop = 0; drop < (fraction < 0.45 ? 1024 : 484); drop++) {
          const seed = spray();
          const band = rainSeed() < 0.36;
          const ratio = rainSeed();
          const spread = (rainSeed() - 0.5) * (0.04 + (1 - ratio) ** 3 * 0.94);
          const angle = ((6 + (band ? ratio : spread)) * tau) / 9;
          const radius = 36.6 + (band ? 0 : ratio * 6) + rainSeed() * 1.8;
          const depth = Math.cos(angle) * radius;
          const high = band ? 1 + rainSeed() * 9 : 9 + ratio * 32;
          shards.push(
            ...kings.point([
              Math.sin(angle) * radius,
              lift + 10 + high * 1.13 + depth * 0.12,
              reach + depth,
            ]),
            rainSeed(),
          );
          lips.push(
            ...kings.point([
              lip[0] + side * spray() * 1.8,
              lip[1] + spray(),
              lip[2] + (spray() - 0.5) * 4,
            ]),
            spray(),
          );
          pools.push(
            ...kings.point([knee ? side * 69 : lip[0] + side * 11, knee ? 85 : 31, along + 14]),
            seed,
          );
        }
      }
    }
    if (offering) {
      crown(
        ([east, height, north]) => [east, lift + 10 + height * 1.13 + north * 0.12, reach + north],
        true,
      );
    } else {
      kings.lathe(
        stone,
        0,
        reach,
        [
          [-12, 11, 5],
          [104, 13, 6],
          [110, 17, 6],
          [116, 7, 4],
          [155, 5],
          [163, 9],
          [173, 0],
        ],
        8,
      );
      kings.block(bronze, 0, 112, reach, 86, 7, 11);
    }
    if (!offering) headStart = kings.indexCount;
    const tilt = offering ? 0.54 : 0.69;
    const head = ([east, height, north]: Point): Point => [
      east,
      245 + height * Math.cos(tilt) - north * Math.sin(tilt),
      58 + north * Math.cos(tilt) + height * Math.sin(tilt),
    ];
    sweep(
      stone,
      [
        [0, -37, 11, 12, 16],
        [0, -28, 6, 23, 24],
        [0, -9, 1, 30, 32],
        [0, 9, 0, 32, 34],
        [0, 29, -2, 30, 30],
        [0, 41, -3, 18, 17],
        [0, 45, -3, 0],
      ],
      18,
      head,
    );
    sweep(
      shale,
      [
        [0, -13, 39, 0],
        [0, -10, 41, 6.2, 9.5],
        [0, -6, 41, 5, 8],
        [0, 9, 36, 4, 6],
        [0, 17, 31, 0],
      ],
      7,
      head,
    );
    sweep(
      shale,
      [
        [0, -38, 24, 4, 5],
        [0, -31, 24, 14, 11],
        [0, -20, 23, 19, 13],
        [0, -8, 23, 23, 13],
        [0, 4, 20, 24, 14],
        [0, 12, 17, 22, 13],
      ],
      16,
      head,
    );
    for (const side of [-1, 1]) {
      const contour = (color: number, ...points: Point[]) => kings.face(color, ...points.map(head));
      const carved = side === near;
      const ridge = (tint: number, ...courses: Point[][]) => {
        const edge = ([across, high, deep]: Point): Point => [
          side * across,
          high,
          deep -
            (carved ? 0 : Math.min(across * 0.32, 4.8)) -
            Math.max(0, 1 - Math.abs(high + 20) / 7) * Math.max(0, 1 - across / 13) * 1.84,
        ];
        for (let row = 1; row < courses.length; row++) {
          const upper = courses[row - 1];
          const lower = courses[row];
          for (let col = 1; col < upper.length; col++)
            contour(
              carved ? tint : shale,
              edge(upper[col - 1]),
              edge(upper[col]),
              edge(lower[col]),
              edge(lower[col - 1]),
            );
        }
      };
      const brow: Point[] = [
        [2, 8, 42],
        [9, 8, 43],
        [17, 6, 40],
        [24, 5, 34],
        [31, 4, 19],
      ];
      const lid: Point[] = [
        [3, 2, 39],
        [8, 2, 39.5],
        [15, 2.7, 37.8],
        [22, 2.9, 33],
        [28, 4, 24],
      ];
      const lash: Point[] = [
        [4, -1, 39],
        [9, -2, 39.5],
        [15, -1, 38.5],
        [21, 1, 34],
        [28, 4, 24],
      ];
      const cheek: Point[] = [
        [4, -4, 37],
        [9, -6, 38],
        [16, -5, 37],
        [23, -2, 34],
        [30, 1, 22],
      ];
      ridge(
        0x909694,
        [
          [0, 16, 34],
          [9, 15, 33],
          [18, 15, 30],
          [24, 13, 26],
          [30, 12, 14],
        ],
        brow,
      );
      ridge(recess, brow, lid);
      ridge(0x7f8989, lid, lash);
      ridge(
        0x10171c,
        lash,
        lash.map(([across, high, deep]) => [across, high - 1.55, deep - 0.65]),
        cheek,
      );
      ridge(0x899291, cheek, [
        [5, -10, 37],
        [10, -10, 35],
        [16, -8, 37],
        [24, -6, 33],
        [30, -5, 21],
      ]);
      ridge(
        0x49545a,
        [
          [5, -10, 37],
          [10, -10, 35],
          [16, -8, 37],
          [24, -6, 33],
          [30, -5, 21],
        ],
        [
          [5, -15, 37],
          [12, -18, 34],
          [17, -21, 31],
          [24, -16, 26],
          [27, -14, 19],
        ],
        [
          [0, -34, 34],
          [10, -34, 32],
          [16, -30, 29],
          [21, -26, 24],
          [25, -22, 15],
        ],
      );
      ridge(
        stone,
        [
          [0, -11, 42],
          [6, -9, 41],
          [10, -14, 35],
          [16, -13, 32],
        ],
        [
          [0, -16, 39],
          [5, -15, 39],
          [10, -17, 37],
          [15, -21, 33],
        ],
      );
      const mouth: Point[] = [
        [0, -18, 41],
        [4, -17.6, 41],
        [9, -18.4, 39],
        [15, -21, 33],
      ];
      ridge(
        0x74797a,
        [
          [0, -16, 39],
          [5, -15, 39],
          [10, -17, 37],
          [15, -21, 33],
        ],
        mouth,
      );
      const lower: Point[] = [
        [0, -19.6, 40],
        [5, -19.3, 40],
        [10, -20, 38],
        [15, -21, 33],
      ];
      ridge(recess, mouth, lower);
      ridge(0x858989, lower, [
        [0, -21, 42],
        [5, -21, 41.5],
        [10, -21.5, 39],
        [15, -21, 33],
      ]);
      ridge(
        shale,
        [
          [0, -21, 42],
          [5, -21, 41.5],
          [10, -21.5, 39],
          [15, -21, 33],
        ],
        [
          [0, -24, 37],
          [6, -24, 37],
          [12, -23, 35],
          [17, -22, 30],
        ],
      );
      ridge(
        0x687479,
        [
          [0, -24, 37],
          [6, -24, 37],
          [12, -23, 35],
          [17, -22, 30],
        ],
        [
          [0, -28, 41],
          [8, -28, 40],
          [15, -27, 35],
          [23, -21, 25],
        ],
        [
          [0, -37, 37],
          [9, -36, 35],
          [16, -32, 29],
          [23, -25, 21],
        ],
        [
          [0, -39, 26],
          [9, -38, 23],
          [16, -31, 18],
          [24, -21, 11],
        ],
      );
      if (carved)
        ridge(
          recess,
          [
            [9, -17, 39],
            [9.3, -17, 39],
          ],
          [
            [7, -22, 42],
            [8.2, -22, 42],
          ],
          [
            [9, -24, 38],
            [10, -24, 38],
          ],
          [
            [6, -28, 41.2],
            [8, -28, 41.2],
          ],
          [
            [7, -36, 36.3],
            [9.5, -36, 36.3],
          ],
          [
            [4, -39, 26],
            [9, -39, 26],
          ],
        );
      contour(
        shale,
        [side * 25, 16, 25],
        [side * 36, 11, 6],
        [side * 32, -34, 13],
        [side * 27, -22, 22],
      );
      contour(
        0x41494c,
        [side * 36, 11, 6],
        [side * 23, 11, -27],
        [side * 27, -39, -10],
        [side * 32, -34, 13],
      );
      contour(recess, [side * 31, 5, 16], [side * 34, -17, 15], [side * 33, -7, 14]);
    }
    crown(([east, height, north]) => head([east, height + 10, north]), false);
  }
  king([414, 3, -397], -0.29, true);
  king([466, -5, 386], Math.PI + 0.25, false);
  const material = new MeshStandardNodeMaterial({
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.86,
  });
  const rock = positionWorld.xz.add(positionWorld.y.mul(vec2(0.79, 0.43)));
  const grain = paint.sample(rock.mul(0.028));
  const strata = paint.sample(
    positionWorld.zy.add(positionWorld.x.mul(vec2(0.36, -0.11))).mul(vec2(0.013, 0.025)),
  );
  const cracks = paint.sample(rock.mul(0.007).add(grain.r.mul(0.027))).g.max(strata.g.mul(0.92));
  const scar = smoothstep(0.76, 0.93, cracks).mul(-0.87).add(1);
  const edge = normalWorld
    .dot(vec3(-0.39, 0.53, 0.75))
    .max(0)
    .pow(2);
  const patina = paint.sample(rock.mul(0.018)).r.mul(0.94).add(strata.r.mul(1.04), 0.03);
  const moss = smoothstep(0.91, 1.36, grain.r.add(strata.g.mul(0.34), normalWorld.y.mul(0.39)));
  const channel = positionWorld.z
    .add(397)
    .mul(Math.cos(0.29))
    .add(positionWorld.x.sub(414).mul(Math.sin(0.29)));
  const fracture = channel.sub(99).add(positionWorld.y.sub(144).mul(0.43), grain.g.sub(0.5).mul(7));
  const fault = smoothstep(2.6, 8.5, fracture.abs())
    .oneMinus()
    .mul(
      smoothstep(17, 25, positionWorld.y.sub(144).abs()).oneMinus(),
      smoothstep(24, 39, positionWorld.x.sub(369).abs()).oneMinus(),
    );
  const runoff = fault.mul(smoothstep(-18, 18, positionWorld.y.sub(144)).oneMinus());
  material.roughnessNode = runoff.mul(-0.64).add(0.98);
  material.colorNode = mix(vec3(1.06, 1.04, 1), vec3(0.53, 0.62, 0.4), moss).mul(
    patina.mul(0.67).add(0.33),
    fault.mul(-0.89).add(1),
    scar,
    normalWorld.y.mul(0.43).add(0.93),
    edge.mul(2.1).add(0.62),
  );
  const inlay = smoothstep(0.045, 0.19, vertexColor().r.sub(vertexColor().b));
  const fire = smoothstep(42, 68, positionWorld.distance(vec3(source)))
    .oneMinus()
    .mul(crownLight, smoothstep(182, 192, positionWorld.y));
  material.emissiveNode = vec3(0.06, 0.079, 0.087)
    .mul(edge, patina, scar, fault.mul(-0.91).add(1), smoothstep(0.01, 0.12, vertexColor().g))
    .add(
      vec3(0.29, 0.134, 0.035).mul(inlay, patina, scar),
      vec3(1, 0.51, 0.118).mul(fire, inlay.mul(1.42).add(0.053)),
    );
  const stoneKings = kings.mesh(material);
  silhouette(stoneKings.geometry, headStart);
  const { position } = stoneKings.geometry.attributes;
  const index = stoneKings.geometry.index!;
  const motion = new Float32BufferAttribute(new Float32Array(position.count * 4), 4);
  for (let offset = headStart; offset < index.count; offset++) {
    const vertex = index.getX(offset);
    const forward = 386 - position.getZ(vertex);
    const level = position.getY(vertex) - 182;
    const pitch = 0.34 * smooth((level + 19) / 33);
    const turn = forward * (Math.cos(pitch) - 1) - level * Math.sin(pitch);
    motion.setXYZW(
      vertex,
      turn * 0.25,
      forward * Math.sin(pitch) + level * (Math.cos(pitch) - 1),
      -turn,
      1,
    );
  }
  for (const [start, knuckles, end, side] of arms) {
    for (let offset = start; offset < end; offset++) {
      const vertex = index.getX(offset);
      const reach =
        (position.getZ(vertex) + 397) * Math.cos(0.29) +
        (position.getX(vertex) - 414) * Math.sin(0.29);
      const palm = smooth((reach - 114) / 66);
      const spread = offset < knuckles ? 0 : smooth((position.getY(vertex) - 183) / 22);
      motion.setXYZW(
        vertex,
        side * palm,
        side * palm * (position.getX(vertex) - source.x) * 0.12,
        palm,
        spread,
      );
    }
  }
  stoneKings.geometry.setAttribute('motion', motion);
  const motionNode = attribute<'vec4'>('motion', 'vec4');
  const roll = edges[2].add(joined.mul(0.62)).sub(flinch.mul(2.8));
  const open = motionNode.w.mul(edges[1].sub(flinch.mul(1.65)));
  const wrist = motionNode.xyz
    .mul(vec3(roll.mul(5).add(open.mul(15)), roll, roll.mul(3).add(open.mul(11))))
    .sub(vec3(0, open.mul(8), 0));
  material.positionNode = positionGeometry.add(
    positionGeometry.z.greaterThan(0).select(motionNode.xyz.mul(edges[0]), wrist),
  );
  ctx.scene.add(stoneKings);
  const veil = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const quad = new PlaneGeometry(1, 1);
  const rain = new InstancedBufferGeometry();
  rain.setIndex(quad.index);
  rain.setAttribute('position', quad.attributes.position);
  rain.setAttribute('uv', quad.attributes.uv);
  rain.setAttribute('lip', new InstancedBufferAttribute(new Float32Array(lips), 4));
  rain.setAttribute('pool', new InstancedBufferAttribute(new Float32Array(pools), 4));
  rain.setAttribute('shard', new InstancedBufferAttribute(new Float32Array(shards), 4));
  rain.instanceCount = lips.length / 4;
  const lip = attribute<'vec4'>('lip', 'vec4');
  const pool = attribute<'vec4'>('pool', 'vec4');
  const shard = attribute<'vec4'>('shard', 'vec4');
  const seed = pool.w;
  const offering = lip.z.lessThan(0);
  const time = offering.select(fallTime, clock.mul(0.178));
  const age = lip.w.add(time.mul(seed.mul(0.46).add(0.81))).fract();
  const drop = age.sub(0.39).div(0.61).clamp();
  const rise = age.div(0.39).oneMinus().clamp();
  const foam = smoothstep(0.63, 0.97, drop);
  const curl = seed.mul(183).add(drop.mul(3.8), clock.mul(0.66));
  const drift = seed.pow(3).mul(drop.add(0.12), 21);
  const burst = foam.mul(11).add(drop.mul(3.7), rise.mul(4), drift.mul(0.48));
  const fall = lip.xyz.add(pool.xyz.sub(lip.xyz).mul(vec3(drop, drop.pow2(), drop)));
  const gather = offering.select(
    smoothstep(shard.w.mul(0.32), shard.w.mul(0.26).add(0.74), repair),
    0,
  );
  const rope = seed.mul(5).floor();
  const fringe = seed.mul(5).fract();
  const sink = collapse.sub(rope.mul(0.022), fringe.mul(0.48), shard.w.mul(0.13)).max(0);
  const wind = rope.mul(1.9).add(clock.mul(0.76), sink.mul(4)).sin();
  const fingertip = vec3(source).add(vec3(rope.mul(2.6).sub(34), -19, rope.mul(5.2).sub(5)));
  const tooth = mix(shard.xyz, fingertip, smoothstep(0.02, 0.26, sink).mul(0.93)).add(
    vec3(
      wind.mul(sink, 9).add(curl.sin().mul(sink.mul(4).add(0.24))),
      sink
        .pow2()
        .mul(-185)
        .add(fringe.mul(6), wind.mul(2))
        .mul(smoothstep(0, 0.18, sink)),
      sink.mul(rope.mul(4).add(23), sink.add(0.23)).add(shard.w.sub(0.5).mul(sink.pow2(), 9)),
    ),
  );
  const fingers = vec3(source).add(vec3(seed.mul(18).sub(35), -27, shard.w.mul(13).add(19)));
  const path = mix(
    fall.add(vec3(curl.cos().mul(burst), foam.mul(seed, 8), curl.sin().mul(burst).add(drift))),
    tooth,
    gather.pow2(),
  ).add(fingers.sub(fall).mul(gather.mul(gather.oneMinus(), 2)));
  const light = offering.select(reversal, 0);
  const width = mix(
    seed.pow2().mul(1.1).add(0.46, foam.mul(seed, 1.4)),
    fringe.mul(0.39).add(0.16),
    gather,
  );
  const streak = width.add(
    drop.mul(foam.oneMinus(), 3.8, gather.oneMinus()),
    seed.mul(0.46),
    sink.mul(gather, fringe.mul(11).add(4)),
  );
  const size = smoothstep(0, 0.13, age)
    .mul(smoothstep(0.87, 1, age).oneMinus(), smoothstep(0.36, 0.41, age))
    .max(gather);
  const along = vec3(wind.mul(-0.065), 1, rope.mul(0.019).add(0.067).negate());
  const streakAxis = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz;
  veil.positionNode = path.add(
    streakAxis.mul(positionGeometry.x, width, size),
    along.mul(positionGeometry.y, streak, size),
  );
  veil.colorNode = vec3(0.41, 0.57, 0.64).add(
    vec3(1.42, 0.97, 0.46).mul(light, seed.pow(5)),
    vec3(0.04, 0.33, 0.51).mul(gather),
  );
  veil.opacityNode = smoothstep(0.01, 0.5, uv().sub(0.5).length())
    .oneMinus()
    .mul(gather.mul(0.29).add(0.29), seed.mul(0.52).add(0.48));
  const falls = new Mesh(rain, veil);
  falls.frustumCulled = false;
  ctx.scene.add(falls);
  // The old river backdrop occupies Aulon and the north road on the expanded island.
  if (ctx.terrain.island)
    ctx.frame(() => {
      stoneKings.visible = falls.visible = ctx.mode === 'cinematic';
    });
}
