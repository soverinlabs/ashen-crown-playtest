import type { Senses } from '../brain';
import { other } from '../sim/data';
import { siegeRules } from '../sim/siege';
import { keeps } from '../sim/year';
import type { Pos } from '../sim/types';
import { glow, line, oval, px, py, shape, type Ink } from './year-land';

type FortView = NonNullable<Senses['siege']>['home'];
const trim = { player: '#72edf0', enemy: '#ff8167' };

function bar(ink: Ink, ratio: number, top: number, color: string) {
  ink.fillStyle = '#12131b';
  ink.fillRect(-17, top, 34, 6);
  ink.fillStyle = ratio < 0.4 ? '#ff935d' : color;
  ink.fillRect(-16, top + 1, 32 * ratio, 4);
}

function cracks(ink: Ink, left: number, top: number) {
  line(ink, '#322a2b', 2.5, left, top, left - 4, top + 8, left + 2, top + 12, left - 3, top + 21);
  line(ink, '#35282a', 1.5, left - 4, top + 8, left - 10, top + 11);
}

function rubble(ink: Ink, left: number, top: number) {
  for (let index = 0; index < 9; index++) {
    const edge = left + ((index * 17) % 33) - 16;
    const base = top + ((index * 7) % 10);
    shape(
      ink,
      '#423b3b',
      edge - 5,
      base,
      edge - 3,
      base - 7,
      edge + 5,
      base - 5,
      edge + 6,
      base + 2,
    );
    shape(
      ink,
      index % 2 ? '#ad9476' : '#867669',
      edge - 5,
      base - 3,
      edge - 3,
      base - 8,
      edge + 5,
      base - 6,
      edge + 3,
      base - 1,
    );
  }
}

function curtain(ink: Ink, from: Pos, to: Pos, damaged: boolean) {
  const across = px(to) - px(from),
    down = py(to) - py(from);
  const span = Math.hypot(across, down);
  ink.save();
  ink.translate(px(from), py(from));
  line(ink, '#191a22a0', 16, 0, 2, across, down + 2);
  shape(ink, '#534a49', 0, 1, across, down + 1, across, down - 22, 0, -22);
  const blocks = Math.ceil(span / 14);
  for (let row = 0; row < 3; row++) {
    const base = -2 - row * 7;
    for (let index = 0; index < blocks; index++) {
      const start = index / blocks,
        end = (index + 0.93) / blocks;
      const left = across * start,
        right = across * end;
      const bottom = down * start + base,
        top = down * end + base;
      shape(
        ink,
        ['#786a5e', '#9c8a74', '#8c7c6e'][(index + row * 2) % 3],
        left,
        bottom,
        right,
        top,
        right,
        top - 6,
        left,
        bottom - 6,
      );
      if (row === 2 && (!damaged || index !== Math.floor(blocks / 2))) {
        line(ink, '#6c5c50', 9, left, bottom - 7, left, bottom - 14);
        line(ink, '#ead2a1', 3, left - 4, bottom - 14, left + 4, bottom - 14);
      }
    }
  }
  line(ink, '#e1c698', 3, 0, -22, across, down - 22);
  if (damaged) {
    cracks(ink, across / 2, down / 2 - 21);
    rubble(ink, across / 2, down / 2);
  }
  ink.restore();
}

function tower(ink: Ink, stone: FortView['towers'][number], color: string) {
  oval(ink, 2, 3, 22, 10, '#191920af');
  if (!stone.hp) {
    rubble(ink, 0, -5);
    if (stone.rebuild !== null) {
      line(ink, '#b08b57', 4, -13, 0, -13, -32, 13, -32, 13, 0);
      line(ink, '#e1b775', 3, 13, -4, -13, -29);
    }
    return;
  }
  shape(ink, '#554847', -19, 0, -15, -38, 15, -38, 19, 0, 0, 6);
  shape(ink, '#ac9678', -19, 0, -15, -38, 3, -34, 4, 5);
  for (const top of [-5, -25, -34]) line(ink, '#d2b88f', 3, -17, top, 3, top + 4, 17, top);
  for (const left of [-7, 10]) {
    oval(ink, left, -16, 3, 7, '#2b2326');
    line(ink, '#ffd589', 2, left, -18, left, -12);
  }
  oval(ink, 0, -37, 19, 8, '#403c40');
  for (const left of [-16, -6, 5, 15]) {
    ink.fillStyle = '#957e68';
    const top = Math.abs(left) > 10 ? -45 : -41;
    ink.fillRect(left - 4, top, 8, 12);
    ink.fillStyle = '#efd7ab';
    ink.fillRect(left - 4, top, 8, 3);
  }
  line(ink, '#5b3923', 3, 0, -38, 0, -63);
  shape(ink, color, 1, -62, 22, -58, 15, -54, 19, -49, 1, -51);
  if (stone.hp < stone.max) cracks(ink, -3, -29);
  if (stone.hp < stone.max / 2) rubble(ink, 3, 4);
  bar(ink, stone.hp / stone.max, 12, color);
}

function gatehouse(ink: Ink, fort: FortView, tick: number, color: string) {
  const gate = fort.gate;
  const broken = gate.hp <= 0;
  const left = gate.openUntil - tick;
  const swing = broken
    ? 1
    : Math.max(0, Math.min(1, left / 3, (siegeRules.sallySeconds + 1 - left) / 3));
  oval(ink, 0, 3, 34, 11, '#15141bba');
  shape(ink, '#19171c', -25, 0, -24, -37, 24, -37, 25, 0);
  shape(ink, '#b39a78', -28, -29, -28, -43, 28, -43, 28, -29, 15, -21, 0, -32, -15, -21);
  shape(ink, '#413e48', -32, -42, -16, -58, 16, -58, 32, -42);
  line(ink, '#ecce95', 3, -32, -42, 32, -42);
  shape(ink, color, -6, -45, 6, -45, 6, -33, 0, -28, -6, -33);
  if (swing) glow(ink, 0, -10, 24, broken ? '#fd5c3244' : '#ffd96899');
  for (const sign of [-1, 1]) {
    ink.save();
    ink.scale(sign, 1);
    shape(ink, '#7f6b5a', 14, 2, 15, -34, 27, -34, 30, 2);
    line(ink, '#e7cea2', 4, 15, 1, 15, -22, 4, -30);
    if (gate.hp < gate.max * 0.7) cracks(ink, 24, -29);
    ink.translate(14, -2);
    ink.rotate(broken ? (sign > 0 ? 0.52 : -0.36) : 0);
    const edge = -14 + swing * 24;
    const drop = swing * (broken ? 16 : 9);
    shape(ink, '#955632', 0, 0, edge, drop, edge, drop - 26, 0, -19);
    for (const top of [-3, -15]) line(ink, '#392c27', 3, 0, top, edge, top + drop);
    if (!swing && gate.hp < gate.max) cracks(ink, -4, -20);
    ink.restore();
  }
  if (broken) rubble(ink, 0, 5);
  bar(ink, gate.hp / gate.max, 20, color);
}

function camp(ink: Ink, time: number, color: string) {
  oval(ink, 0, 7, 50, 23, '#2b1d19aa');
  for (const [left, base] of [
    [-18, -6],
    [18, -3],
    [-29, 17],
  ]) {
    shape(
      ink,
      '#896543',
      left - 18,
      base,
      left - 4,
      base - 25,
      left + 9,
      base - 22,
      left + 21,
      base + 4,
    );
    shape(ink, '#ebcd9b', left - 18, base, left - 4, base - 25, left + 9, base + 4);
    shape(ink, '#3b2a21', left - 10, base + 1, left - 4, base - 16, left + 2, base + 3);
    line(ink, '#533322', 2, left - 4, base - 24, left - 4, base - 39);
    shape(ink, color, left - 4, base - 39, left + 13, base - 35, left - 4, base - 31);
  }
  for (const left of [0, 30]) {
    glow(ink, left, 10, 26 + Math.sin(time * 7) * 3, '#ff7624cf');
    for (const tip of [-5, 0, 5])
      shape(
        ink,
        tip ? '#ff882f' : '#ffe691',
        left + tip - 5,
        18,
        left + tip + 3,
        -1 + Math.sin(time * 8 + tip) * 5,
        left + tip + 5,
        18,
      );
  }
}

function ladder(ink: Ink, progress: number, color: string, time: number) {
  for (const left of [-6, 6]) {
    line(ink, '#40271c', 5, left + 9, 14, left, -39);
    line(ink, '#d39b54', 2, left + 9, 14, left, -39);
  }
  for (let step = 0; step < 8; step++)
    line(ink, '#e6bd7d', 2.5, step - 6, step * 7 - 36, step + 6, step * 7 - 36);
  for (const height of [progress, progress - 0.42]) {
    if (height < 0) continue;
    const left = 8 * (1 - height),
      top = 4 - height * 40;
    const reach = Math.sin(time * 9 + height) * 4;
    line(ink, '#292128', 4, left - 4, top + 9, left, top, left + 4, top + 8);
    line(ink, '#d4b487', 3, left - 6, top - 6 + reach, left, top, left + 6, top - 6 - reach);
    oval(ink, left, top, 4, 6, color);
    oval(ink, left, top - 7, 5, 4, '#32313b');
    oval(ink, left, top - 9, 4, 2, '#efe5c9');
  }
}

export function drawSiege(ink: Ink, info: Senses, upright: (pos: Pos) => Pos, time: number) {
  const siege = info.siege;
  if (!siege) return;
  for (const side of [info.side, other(info.side)]) {
    const fort = side === info.side ? siege.home : siege.rival;
    const home = keeps[side];
    const sign = side === 'player' ? 1 : -1;
    const at = (pos: Pos, draw: () => void) => {
      const spot = upright(pos);
      ink.save();
      ink.translate(px(spot), py(spot));
      draw();
      ink.restore();
    };
    const corners = fort.towers.flatMap((tower, index) => {
      const angle = (index * Math.PI) / 2;
      const radius = sign * siegeRules.wallRadius;
      return [
        upright({ x: home.x + radius * Math.cos(angle), z: home.z + radius * Math.sin(angle) }),
        upright(tower),
      ];
    });
    for (const [index, corner] of corners.entries()) {
      const damaged =
        index === 0 || index === 7
          ? fort.gate.hp < fort.gate.max / 2
          : fort.towers[Math.floor(index / 2)].hp < 50;
      curtain(ink, corner, corners[(index + 1) % corners.length], damaged);
    }
    for (const stone of fort.towers) at(stone, () => tower(ink, stone, trim[side]));
    at(fort.gate, () => gatehouse(ink, fort, info.tick, trim[side]));
    if (fort.camp)
      at({ x: home.x + sign * 12, z: home.z - sign * 7 }, () => camp(ink, time, trim[other(side)]));
    const climbing = siege.ladders.filter(
      (item) => item.side !== side && item.seconds && !item.climbed,
    );
    for (const [index, item] of climbing.entries()) {
      const stone = fort.towers[index === 0 ? 0 : 3];
      at({ x: (stone.x + fort.gate.x) / 2, z: (stone.z + fort.gate.z) / 2 }, () =>
        ladder(ink, item.seconds / siegeRules.climbSeconds, trim[item.side], time),
      );
    }
  }
}

export function siegeCaption(info: Senses) {
  const siege = info.siege;
  if (!siege) return '';
  const gate = Math.ceil((siege.home.gate.hp / siege.home.gate.max) * 100);
  const towers = siege.home.towers.filter((tower) => tower.hp > 0).length;
  const camp = siege.home.camp ? ' · Camp' : '';
  const sally = siege.home.sallyUntil > info.tick ? ' · Sally' : '';
  return `Gate ${gate}% · Towers ${towers}/4${camp}${sally}`;
}
