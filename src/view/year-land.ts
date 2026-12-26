import { hills, keeps, mills, woods, type Seat } from '../sim/year';
import type { Pos } from '../sim/types';

export type Ink = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;
export const px = (point: Pos) => point.x * 14;
export const py = (point: Pos) => point.z * 12;
export function oval(
  ink: Ink,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string | CanvasGradient,
) {
  ink.fillStyle = color;
  ink.beginPath();
  ink.ellipse(x, y, width, height, 0, 0, TAU);
  ink.fill();
}
export function shape(ink: Ink, color: string, ...points: number[]) {
  ink.fillStyle = color;
  ink.beginPath();
  for (let index = 0; index < points.length; index += 2)
    ink.lineTo(points[index], points[index + 1]);
  ink.fill();
}
export function line(ink: Ink, color: string, width: number, ...points: number[]) {
  ink.strokeStyle = color;
  ink.lineWidth = width;
  ink.beginPath();
  for (let index = 0; index < points.length; index += 2)
    ink.lineTo(points[index], points[index + 1]);
  ink.stroke();
}
export function glow(ink: Ink, x: number, y: number, radius: number, color: string) {
  const shine = ink.createRadialGradient(x, y, 0, x, y, radius);
  shine.addColorStop(0, color);
  shine.addColorStop(1, color.slice(0, 7) + '00');
  oval(ink, x, y, radius, radius, shine);
}
function pine(ink: Ink, x: number, y: number, height: number, winter: boolean) {
  oval(ink, x + height * 0.18, y, height * 0.38, height * 0.12, '#101e25a0');
  line(ink, '#3d3126', 2, x, y, x, y - height * 0.5);
  for (let row = 0; row < 3; row++) {
    const wide = height * (0.29 - row * 0.055),
      base = y - height * (0.16 + row * 0.2);
    shape(
      ink,
      '#102c2b',
      x - wide,
      base,
      x,
      base - height * 0.45,
      x + wide,
      base,
      x + 1,
      base + height * 0.09,
    );
    shape(
      ink,
      winter ? '#9dafac' : '#51704c',
      x - wide,
      base,
      x,
      base - height * 0.45,
      x - 1,
      base - 1,
      x - wide * 0.4,
      base - 2,
    );
    shape(
      ink,
      winter ? '#607f82' : '#2a513d',
      x,
      base - height * 0.45,
      x + wide,
      base,
      x + 2,
      base - 4,
    );
  }
}
function tower(
  ink: Ink,
  x: number,
  y: number,
  width: number,
  height: number,
  roof: string,
  snow: boolean,
) {
  const top = y - height;
  oval(ink, x + 5, y, width * 0.9, 5, '#15242599');
  ink.fillStyle = '#c5ac81';
  ink.fillRect(x - width / 2, top, width, height);
  ink.fillStyle = '#685b4c';
  ink.fillRect(x, top, width / 2, height);
  for (let row = top + 3; row < y; row += 4)
    line(ink, '#3a332844', 0.8, x - width / 2, row, x + width / 2, row);
  line(ink, '#f4dba8', 1, x - width / 2, top, x - width / 2, y);
  line(ink, '#342e28', 3, x - width * 0.65, top, x + width * 0.65, top);
  shape(
    ink,
    snow ? '#e8e9d9' : roof,
    x - width * 0.7,
    top,
    x,
    top - width * 1.15,
    x + width * 0.7,
    top,
  );
  shape(ink, snow ? '#789497' : '#292f37', x, top - width * 1.15, x + width * 0.7, top, x - 1, top);
  line(ink, '#382c2c', 2, x - 2, top + 4, x - 2, top + 9);
  line(ink, '#ffce70', 2, x + 3, top + 4, x + 3, top + 8);
}
function town(ink: Ink, pos: Pos, winter: boolean, keep: boolean, mill: boolean) {
  ink.save();
  ink.translate(px(pos), py(pos));
  if (keep) ink.scale(1.36, 1.36);
  oval(ink, 0, 2, 41, 21, '#25342985');
  oval(ink, 0, -1, 38, 18, winter ? '#bebcb2' : '#a18a60');
  if (mill) {
    tower(ink, 0, 2, 20, 33, '#854930', winter);
    for (let blade = 0; blade < 4; blade++) {
      ink.save();
      ink.translate(-1, -22);
      ink.rotate((blade * Math.PI) / 2 + 0.5);
      line(ink, '#44392e', 2, 0, 0, 0, -26);
      shape(ink, '#e3cfa0', -1, -24, -7, -23, -3, -6, -1, -5);
      ink.restore();
    }
  } else {
    for (const sign of [-1, 1]) {
      tower(ink, sign * 23, -6, 12, 19, '#944831', winter);
      tower(ink, sign * 13, -5, 17, 27, '#596971', winter);
    }
    tower(ink, 0, -3, 21, 39, '#884936', winter);
    ink.fillStyle = '#564d41';
    ink.fillRect(-28, -8, 56, 17);
    for (let index = -5; index <= 5; index++) {
      ink.fillStyle = '#c2ad8a';
      ink.fillRect(index * 5 - 2, -13, 4, 7);
      line(ink, '#95836d', 1, index * 5, -6, index * 5, 7);
    }
    for (const sign of [-1, 1]) tower(ink, sign * 26, 10, 14, 18, '#795244', winter);
    oval(ink, 0, 7, 6, 9, '#201e21');
    line(ink, '#c5ae85', 2, -7, 9, -7, 2, 0, -4, 7, 2, 7, 9);
  }
  ink.restore();
}

export function landscape(seats: Seat[], stage: number, ground = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 2100;
  canvas.height = 1240;
  const ink = canvas.getContext('2d')!;
  ink.translate(1050, 620);
  const winter = stage === 2;
  let seed = 7183;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  ink.fillStyle = ['#637947', '#e4b948', '#e4f3fc'][stage];
  ink.fillRect(-1050, -620, 2100, 1240);
  for (let index = 0; index < 900; index++) {
    const color = winter
      ? index % 2
        ? '#4387c41a'
        : '#ffffff78'
      : index % 2
        ? '#122e382a'
        : '#e8ca653b';
    glow(ink, random() * 2100 - 1050, random() * 1240 - 620, random() * 140 + 30, color);
  }
  for (let index = 0; index < 32000; index++) {
    const x = random() * 2100 - 1050,
      y = random() * 1240 - 620;
    ink.fillStyle = index % 3 ? '#213a332b' : '#f9e4ab4d';
    ink.fillRect(x, y, random() * 4 + 0.5, random() * 2 + 0.4);
  }
  const farms = [
    ...Object.values(mills),
    { x: -40, z: -22 },
    { x: -24, z: 23 },
    { x: 24, z: -23 },
    { x: 40, z: 22 },
  ];
  for (const mill of farms) {
    ink.save();
    ink.translate(px(mill), py(mill));
    ink.rotate(mill.z > 0 ? -0.35 : 0.35);
    for (let plot = 0; plot < 5; plot++) {
      const left = (plot - 2) * 37;
      ink.fillStyle = winter
        ? '#dce1cd'
        : stage === 1
          ? plot % 2
            ? '#ecac37'
            : '#f8cf61'
          : plot % 2
            ? '#a27c40'
            : '#b7a052';
      ink.fillRect(left - 17, -42, 34, 84);
      for (let row = 0; row < 8; row++)
        line(ink, '#54432560', 1, left - 15 + 4 * row, -41, left - 15 + 4 * row, 41);
      if (stage === 1) {
        for (let row = 0; row < 6; row++) {
          const across = left - 14 + 5 * row;
          for (let depth = -37; depth < 42; depth += 6) {
            const tip = depth + Math.sin(depth + row * 4) * 2;
            line(ink, '#ac602a9c', 1.5, across, tip, across + 2, tip - 4);
            line(ink, '#fff1a0', 2, across + 1, tip - 2, across + 2, tip - 4);
          }
        }
      }
    }
    ink.restore();
  }
  const crossroads = [
    keeps.player,
    seats[0],
    seats[1],
    { x: 0, z: -14 },
    { x: 0, z: 14 },
    seats[2],
    seats[3],
    seats[4],
    keeps.enemy,
    mills.player,
    mills.enemy,
  ];
  for (const [start, end] of [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 6],
    [4, 7],
    [5, 6],
    [5, 7],
    [6, 8],
    [7, 8],
    [9, 0],
    [10, 8],
  ]) {
    const from = crossroads[start],
      to = crossroads[end];
    ink.beginPath();
    ink.moveTo(px(from), py(from));
    ink.quadraticCurveTo(
      (px(from) + px(to)) / 2 + 12,
      (py(from) + py(to)) / 2 + 32,
      px(to),
      py(to),
    );
    for (const [width, color] of [
      [12, '#3a362544'],
      [8, winter ? '#dee1ce' : '#bb9d68'],
      [3, '#77623d36'],
    ] as const) {
      ink.lineWidth = width;
      ink.strokeStyle = color;
      ink.stroke();
    }
  }
  for (const hill of ground ? [] : hills) {
    const x = px(hill),
      y = py(hill);
    for (let layer = 0; layer < 5; layer++) {
      oval(ink, x, y - layer * 6, 96 - layer * 10, 71 - layer * 8, '#433e35');
      oval(
        ink,
        x - 3,
        y - layer * 6 - 6,
        95 - layer * 10,
        69 - layer * 8,
        winter ? '#cad5d3' : '#918660',
      );
    }
    glow(ink, x - 15, y - 33, 71, '#fff3bb77');
    for (let index = 0; index < 3; index++)
      line(
        ink,
        '#473c2ddd',
        3,
        x - 11,
        y - 20 - index * 9,
        x,
        y - 27 - index * 9,
        x + 11,
        y - 20 - index * 9,
      );
  }
  for (let y = -620; y < 620; y++) {
    const wave = Math.sin(y / 32) * 3 + Math.sin(y / 9) * 2;
    const edge = (stage === 1 ? 19 : 35) + wave + random() * 3;
    for (const [width, color] of [
      [edge + 9, winter ? '#8bacc8' : '#4d5140'],
      [edge + 5, winter ? '#f5fcff' : '#b5aa7e'],
      [edge, winter ? '#c3f7ff' : '#6da9a0'],
      [edge - 3, winter ? '#b5e5f4' : '#327b83'],
      [edge - 11, winter ? '#93cde0' : '#215867'],
    ] as const) {
      ink.fillStyle = color;
      ink.fillRect(-width, y, 2 * width, 1);
    }
    if (y % 3 === 0) line(ink, '#ddfff65a', 1, wave + edge - 3, y, wave + edge - 2, y + 4);
  }
  if (winter) {
    for (let top = -610; top < 620; top += 30 + random() * 55) {
      const sign = random() > 0.5 ? 1 : -1;
      const split = random() * 26 - 13;
      const depth = top + random() * 38 - 19;
      const end = depth + random() * 33 - 13;
      const edge = [
        32 * sign,
        top,
        split,
        depth,
        -19 * sign,
        end,
        -32 * sign,
        end + random() * 18 - 9,
      ];
      shape(ink, '#ffffff45', ...edge, -26 * sign, end + 11, split, depth + 8);
      line(ink, '#3970989c', 2.8, ...edge);
      line(ink, '#ffffffee', 1.8, ...edge.map((value, index) => (index % 2 ? value - 2 : value)));
      line(
        ink,
        '#ecffffe6',
        1.4,
        split,
        depth,
        split - 6 * sign,
        depth + 10,
        split + 4 * sign,
        depth + 22,
      );
      glow(ink, split, depth, 18, '#eaffff9b');
    }
  }
  for (const y of [-168, 168]) {
    for (let index = -10; index <= 10; index++) {
      const x = index * 5;
      ink.fillStyle = index % 2 ? '#846044' : '#996f4c';
      ink.fillRect(x, y - 17, 4.7, 34);
      if (index % 3 === 0) for (const sign of [-1, 1]) oval(ink, x, y + sign * 17, 3, 4, '#3c3024');
    }
    for (const sign of [-1, 1]) line(ink, '#d0a775', 2, -50, y + sign * 14, 50, y + sign * 14);
  }
  if (ground) {
    for (const site of [...seats, ...Object.values(keeps), ...Object.values(mills)]) {
      if (winter) {
        ink.save();
        ink.translate(px(site), py(site));
        ink.rotate(-0.49);
        oval(ink, 45, 0, 94, 30, '#4171a453');
        oval(ink, 22, 2, 73, 38, '#477ba42e');
        ink.restore();
      }
      glow(ink, px(site) + 12, py(site) - 9, 82, '#16261dcc');
      oval(ink, px(site) + 9, py(site) - 6, 52, 38, '#1c251f45');
    }
    return canvas;
  }
  const trees: number[][] = [];
  for (const wood of woods)
    for (let index = 0; index < 95; index++) {
      const angle = random() * TAU,
        radius = Math.sqrt(random()) * 6;
      trees.push([
        px(wood) + Math.cos(angle) * radius * 14,
        py(wood) + Math.sin(angle) * radius * 12,
        18 + random() * 29,
      ]);
    }
  for (let index = 0; index < 1800; index++) {
    const x = random() * 2100 - 1050,
      y = random() * 1240 - 620;
    if (Math.abs(x) > 825 || (Math.abs(y) > 354 && Math.abs(x) > 44))
      trees.push([x, y, 26 + random() * 55]);
  }
  trees.sort((first, second) => first[1] - second[1]);
  for (const [x, y, height] of trees) pine(ink, x, y, height, winter);
  for (const seat of seats) town(ink, seat, winter, false, false);
  for (const keep of Object.values(keeps)) town(ink, keep, winter, true, false);
  for (const mill of Object.values(mills)) town(ink, mill, winter, false, true);
  return canvas;
}
