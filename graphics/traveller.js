import { actionMenu } from './menu.js';
import * as T from 'three';

// Walkable centres leave room for shoulders beside counters, moorings and walls.
export function open(x, z) {
  if (z < -44.9 || z > 26) return false;
  if (Math.abs(x) <= 1.55 - 0.63 * T.MathUtils.smoothstep(-z, 38, 41)) return true;
  if (x < 0) return false;
  if (z >= -26.45 && z <= -21.35) return x <= 17.55;
  if (z >= 18.09 && (Math.abs(x - 2.65) < 0.62 || Math.abs(x - 17.85) < 0.62)) return false;
  if (x > 5.86 && x < 10) return z >= 17.08 && z <= 18.78;
  if (z >= 16.95 && z <= 18.95) return x <= 19.15;
  return x >= 17.15 && x <= 19.15 && z >= 15.4 && z <= 20.5;
}

export async function traveller(m, cast, cam, contacts) {
  const p = m.root.position;
  const act = actionMenu(m);
  p.set(0, 0, 9);
  m.root.name = 'Traveller';
  m.root.rotation.y = Math.PI - 0.49;
  const point = new T.Vector3();
  let gait = 0,
    blend = 0,
    speed = 0,
    turn = 0,
    pace = 0,
    arm = 3.65;
  // Static obstacles sampled from the same triangle export as the daylight bake.
  const image = new Image();
  image.src = '/graphics-art/maps/clearance.png';
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const voxels = new Uint8Array(36 * 320 * 800);
  for (let i = 0; i < 36; i++) {
    const data = ctx.getImageData((i % 6) * 320, Math.floor(i / 6) * 800, 320, 800).data;
    for (let j = 0; j < 256000; j++) voxels[i * 256000 + j] = data[j * 4];
  }
  canvas.width = canvas.height = 1;
  function blocked(x, y, z) {
    const ix = Math.floor((x + 8) * 10),
      iz = Math.floor((z + 50) * 10),
      iy = Math.floor((y - 1) * 10);
    return iy >= 36 || voxels[iy * 256000 + iz * 320 + ix];
  }
  function step(dt, time, dx, dz) {
    const x0 = p.x,
      z0 = p.z;
    const requested = Math.hypot(dx, dz) / Math.max(dt, 0.001);
    // Ease into the step. Release and focus loss still stop translation immediately.
    speed = requested ? T.MathUtils.damp(speed, requested, 11, dt) : 0;
    const phase = (gait * Math.PI * 2) / m.motion.period;
    const push = 1 - 0.046 * Math.cos(2 * phase) + 0.012 * Math.sin(phase);
    if (requested) {
      const angle = Math.atan2(dx, dz) - m.root.rotation.y;
      const rate = (speed * push * (0.56 + 0.44 * Math.cos(angle))) / requested;
      dx *= rate;
      dz *= rate;
    }
    if (open(p.x + dx, p.z)) p.x += dx;
    if (open(p.x, p.z + dz)) p.z += dz;
    for (const { m: other } of cast) {
      const a = other.root.position;
      const x = p.x - a.x,
        z = p.z - a.z,
        d = Math.hypot(x, z);
      if (d >= 0.61) continue;
      // Give way across the lane when walking directly into a porter.
      const cross = p.x > 1.55;
      const side = cross ? z : x;
      const along = cross ? x : z;
      const gap = Math.sqrt(Math.max(0, 0.61 ** 2 - along ** 2));
      const push = Math.sign(side || 1) * Math.min(dt * 2.6, gap - Math.abs(side));
      const nx = p.x + (cross ? 0 : push),
        nz = p.z + (cross ? push : 0);
      if (open(nx, nz)) {
        p.x = nx;
        p.z = nz;
      } else {
        p.x = x0;
        p.z = z0;
      }
    }
    const distance = Math.hypot(p.x - x0, p.z - z0);
    let steering = 0;
    if (distance > 0.0001) {
      const angle = Math.atan2(p.x - x0, p.z - z0) - m.root.rotation.y;
      const delta = Math.atan2(Math.sin(angle), Math.cos(angle));
      steering = T.MathUtils.clamp(delta, -1, 1);
      m.root.rotation.y += T.MathUtils.clamp(delta * (1 - Math.exp(-14 * dt)), -dt * 9, dt * 9);
    }
    const velocity = distance / Math.max(dt, 0.001);
    turn = T.MathUtils.damp(turn, steering, 14, dt);
    pace = T.MathUtils.damp(pace, T.MathUtils.smoothstep(velocity, 1.57, 2.12), 8, dt);
    const stride = m.motion.stride * (1 + 0.12 * pace - 0.16 * Math.abs(turn));
    gait += (distance * m.motion.period) / (stride * m.root.scale.z);
    blend = T.MathUtils.damp(blend, Math.min(1, velocity / 1.08), velocity > 0 ? 21 : 13, dt);
    m.update(gait, 'walk', true, undefined, {
      strideWeight: blend,
      time,
      gait,
      stride,
      turn,
      pace,
    });
    act(dt, requested > 0);
    const yaw = cam.rotation.y,
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    cam.rotation.x = T.MathUtils.clamp(cam.rotation.x, -0.93, 0.18);
    const rise = Math.max(0.14, -Math.tan(cam.rotation.x));
    let reach = 3.65;
    for (let i = 0.24; i < reach; i += 0.06) {
      if (blocked(p.x + i * s, 1.22 + i * rise, p.z + i * c)) reach = i - 0.08;
    }
    arm = Math.min(reach, arm + dt * 4);
    m.root.visible = true;
    cam.position.set(
      p.x + arm * s,
      1.22 + arm * rise + Math.max(0, 1.65 - arm) * 0.59,
      p.z + arm * c,
    );
    for (const { b, mark } of contacts) {
      mark.visible = m.root.visible;
      b.getWorldPosition(point);
      mark.position.set(point.x, 0.009, point.z);
    }
  }
  step.blocked = blocked;
  return step;
}
