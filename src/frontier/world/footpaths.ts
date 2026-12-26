import { compression } from '../world/scale';
type Ground = (x: number, z: number) => number;

// Require dry footing across a stride, even when moving along a cliff contour.
export function safeGround(ground: Ground, x: number, z: number, grade = 0.34) {
  const y = ground(x, z);
  if (!(y > 0.42)) return false;
  for (const sign of [-1, 1]) {
    const a = ground(x + sign, z),
      b = ground(x, z + sign);
    if (Math.min(a, b) < 0.35 || Math.hypot(a - y, b - y) > grade) return false;
  }
  return true;
}

export function walkable(ground: Ground, p: { x: number; z: number; yaw: number; radius: number }) {
  const n = Math.ceil((2 * p.radius) / 1.5);
  const dx = Math.sin(p.yaw),
    dz = Math.cos(p.yaw);
  for (let i = 0; i <= n; i++) {
    const s = ((2 * i) / n - 1) * p.radius;
    if (!safeGround(ground, p.x + dx * s, p.z + dz * s)) return false;
  }
  return true;
}

export function localDress(x: number, z: number, y: number) {
  if (y > 95)
    return { pace: 0.82, cloth: [0x765b49, 0x5d5559, 0x8c493b, 0x545d4b], hat: 0.07, pack: 0.46 };
  if (y < 10)
    return { pace: 1, cloth: [0x46787d, 0xe4cfa1, 0x556c83, 0xb77b52], hat: 0.5, pack: 0.38 };
  if (x * compression > 3600 && z * compression > -900)
    return { pace: 1, cloth: [0xeccf96, 0xbc7541, 0xd7b098, 0xb45237], hat: 0.73, pack: 0.2 };
  if (x * compression < -2700)
    return { pace: 1, cloth: [0x657048, 0x4f6357, 0x8e5b43, 0xb59d56], hat: 0.23, pack: 0.33 };
  return {
    pace: 1,
    cloth: [0x886a86, 0x998255, 0xa75341, 0x607785, 0xa6a379],
    hat: 0.32,
    pack: 0.23,
  };
}
