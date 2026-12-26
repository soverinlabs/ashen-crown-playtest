import { hills } from '../sim/year';
import type { Pos } from '../sim/types';

export const eye = { x: 19, y: 50, z: 50 };
const ground = Math.hypot(eye.x, eye.z);
const length = Math.hypot(ground, eye.y);
const across = eye.z / ground;
const along = eye.x / ground;
const pitch = eye.y / length;
const lift = ground / length;

export function height(left: number, depth: number) {
  let rise = 0;
  for (const hill of hills) {
    const radius = Math.hypot(left - hill.x, depth - hill.z);
    rise += 3.8 * Math.max(0, 1 - (radius / 8) ** 2) ** 2;
  }
  return rise;
}

export function project(pos: Pos, board = false, elevation = 0) {
  if (board) return { x: pos.x * 14, y: pos.z * 12 };
  return {
    x: 14 * (across * pos.x - along * pos.z),
    y: 14 * (pitch * (along * pos.x + across * pos.z) - lift * elevation),
  };
}

export function groundDelta(left: number, top: number, board = false) {
  if (board) return { x: left / 14, z: top / 12 };
  return {
    x: (across * left + (along * top) / pitch) / 14,
    z: ((across * top) / pitch - along * left) / 14,
  };
}

export function pickGround(left: number, top: number, board: boolean) {
  let pos = groundDelta(left, top, board);
  if (!board && height(pos.x, pos.z)) {
    let low = 0,
      high = 3.8;
    for (let pass = 0; pass < 14; pass++) {
      const rise = (low + high) / 2;
      pos = groundDelta(left, top + 14 * lift * rise);
      if (height(pos.x, pos.z) > rise) low = rise;
      else high = rise;
    }
  }
  return pos;
}

export const tiltedPlane = [
  across,
  pitch * along,
  (-along * 14) / 12,
  (pitch * across * 14) / 12,
  0,
  0,
] as const;

export function spreadRanks(anchors: { x: number; y: number }[], close: boolean) {
  const width = close ? 52 : 36;
  const depth = close ? 42 : 30;
  const ranks = anchors.map((anchor, index) => {
    const same = anchors.findIndex((other) => other.x === anchor.x && other.y === anchor.y);
    if (same === index) return { ...anchor };
    const angle = (index - same - 1) * 2.4;
    return { x: anchor.x + Math.cos(angle), y: anchor.y + Math.sin(angle) };
  });
  for (let pass = 0; pass < 8; pass++) {
    let crowded = false;
    for (const [index, rank] of ranks.entries()) {
      for (let other = 0; other < index; other++) {
        const neighbor = ranks[other];
        const across = (rank.x - neighbor.x) / width;
        const down = (rank.y - neighbor.y) / depth;
        const squared = across * across + down * down;
        if (squared >= 1) continue;
        crowded = true;
        const gap = Math.sqrt(squared);
        const push = (1 - gap) / 2;
        const dx = width * push * (gap ? across / gap : 1);
        const dy = depth * push * (gap ? down / gap : 0);
        rank.x += dx;
        rank.y += dy;
        neighbor.x -= dx;
        neighbor.y -= dy;
      }
    }
    if (!crowded) break;
    ranks.forEach((rank, index) => {
      const anchor = anchors[index];
      const offset = Math.hypot(rank.x - anchor.x, rank.y - anchor.y);
      const limit = width * 1.55;
      if (offset <= limit) return;
      rank.x = anchor.x + ((rank.x - anchor.x) * limit) / offset;
      rank.y = anchor.y + ((rank.y - anchor.y) * limit) / offset;
    });
  }
  return ranks;
}
