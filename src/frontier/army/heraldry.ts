import { CanvasTexture } from 'three/webgpu';
import { devices } from '../flow/muster';
import type { Troop } from '../../sim/troops';

const kinds = Object.keys(devices) as Troop[];
export const dies = kinds.length;
export const die = (kind: Troop) => kinds.indexOf(kind);

export function cuts() {
  const canvas = document.createElement('canvas');
  canvas.width = 256 * kinds.length;
  canvas.height = 256;
  const ink = canvas.getContext('2d')!;
  ink.lineJoin = 'round';
  ink.fillStyle = ink.strokeStyle = 'white';
  for (const [index, kind] of kinds.entries()) {
    ink.setTransform(9.6, 0, 0, 9.6, index * 256 + 128, 128);
    const path = new Path2D(devices[kind]);
    ink.fill(path, 'evenodd');
    ink.lineWidth = kind === 'commander' ? 1.65 : 0.66;
    ink.stroke(path);
  }
  const map = new CanvasTexture(canvas);
  map.anisotropy = 4;
  return map;
}
