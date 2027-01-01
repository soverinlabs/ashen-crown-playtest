import { elevation as westElevation } from './westGeo.js';
import { boarding } from './boarding.js';
import { districtBoom, distance as streetDistance, clearance, eyeHeight } from './boom.js';
import sprint from './motion/veyra.json';
import { actionMenu } from './menu.js';
import * as T from 'three';

import { open as streetOpen } from './terrain.js';
export { streetOpen as open };

export async function traveller(m, cast, cam, contacts, region) {
  const elevation = (x, z) => (region?.height ?? westElevation)(x, z);
  const p = m.root.position;
  const open = region
    ? (x, z) => {
        if (step.ride?.parked(x, z)) return false;
        const height = boarding(x, z);
        // A pier and deck overlap the sloping ramp. Don't step through its handrail.
        if (Math.abs((height ?? elevation(x, z)) - p.y) > 0.17) return false;
        return height !== undefined || region.open(x, z);
      }
    : streetOpen;
  const act = actionMenu(m);
  p.set(0, 0, 9);
  m.root.name = 'Traveller';
  m.root.rotation.y = Math.PI - 0.49;
  const point = new T.Vector3();
  let gait = m.motion.period * 0.25,
    rest = 1,
    blend = 0,
    settle = 0,
    speed = 0,
    turn = 0,
    pace = 0,
    arm = cam.userData.rtsPreview ? streetDistance : 3.65,
    zoom = arm;
  if (region) {
    document.querySelector('canvas').addEventListener(
      'wheel',
      (event) => {
        const next = T.MathUtils.clamp(zoom + event.deltaY * 0.008, 3.65, streetDistance);
        cam.rotation.x -= (next - zoom) * 0.069;
        zoom = next;
      },
      { passive: true },
    );
  }
  const obstruction = region && (await districtBoom(region));
  // Static obstacles sampled from the same triangle export as the daylight bake.
  let voxels;
  if (!region) {
    const image = new Image();
    image.src = '/graphics-art/maps/clearance.png';
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    voxels = new Uint8Array(36 * 320 * 800);
    for (let i = 0; i < 36; i++) {
      const data = ctx.getImageData((i % 6) * 320, Math.floor(i / 6) * 800, 320, 800).data;
      for (let j = 0; j < 256000; j++) voxels[i * 256000 + j] = data[j * 4];
    }
    canvas.width = canvas.height = 1;
  }
  function blocked(x, y, z) {
    if (region) return obstruction(x, y, z);
    const ix = Math.floor((x + 8) * 10),
      iz = Math.floor((z + 50) * 10),
      iy = Math.floor((y - 1) * 10);
    return (
      ix < 0 || ix >= 320 || iz < 0 || iz >= 800 || iy >= 36 || voxels[iy * 256000 + iz * 320 + ix]
    );
  }
  function step(dt, time, dx, dz) {
    const ride = step.ride;
    const seated = ride?.active();
    ride?.frame(dt, time, dx, dz);
    if (!seated) {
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
        const cross = region ? Math.abs(dx) > Math.abs(dz) : p.x > 1.55;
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
      // Raised stone curb inside the two stable openings.
      const stable =
        !region && ((p.x > 0 && p.z >= 19.5 && p.z < 20.8) || (p.x < 0 && p.z >= 22 && p.z < 23.5));
      p.y = region
        ? (boarding(p.x, p.z) ?? elevation(p.x, p.z))
        : stable
          ? 0.105 * T.MathUtils.smoothstep(Math.abs(p.x), 1.75, 2.02)
          : 0;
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
      pace = T.MathUtils.damp(pace, T.MathUtils.smoothstep(velocity, 1.57, 3.65), 14, dt);
      // Set the player's cadence from leg scale. The resident profile was
      // authored for a much slower job route (it produced 198 steps/min here).
      // Match Veyra's cycle duration at top speed and shorten steps around corners.
      const runningStride = (velocity * sprint.period) / m.root.scale.z;
      const stride =
        T.MathUtils.lerp(
          m.person.height * 0.89,
          Math.max(m.person.height * 0.89, runningStride),
          pace,
        ) *
        (1 - 0.18 * Math.abs(turn));
      if (rest > 0.35) gait = m.motion.period * 0.25;
      rest = distance > 0.0001 ? 0 : rest + dt;
      gait += (distance * m.motion.period) / (stride * m.root.scale.z);
      blend = T.MathUtils.damp(blend, Math.min(1, velocity / 1.08), velocity > 0 ? 21 : 13, dt);
      if (!rest) settle = blend;
      m.actor.userData.heading = m.root.rotation.y;
      m.actor.userData.locomotion = blend;
      m.update(gait, 'walk', true, undefined, {
        strideWeight: blend,
        settle,
        rest,
        time,
        gait,
        stride,
        turn,
        pace,
      });
      act(dt, requested > 0);
    } else {
      speed = blend = pace = 0;
      rest = 1;
    }
    const lift = ride?.lift() ?? 0;
    const base = p.y + lift;
    const yaw = cam.rotation.y,
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    cam.rotation.x = T.MathUtils.clamp(cam.rotation.x, -0.93, 0.18);
    const rise = Math.max(0.14, -Math.tan(cam.rotation.x));
    const underCover =
      region &&
      (blocked(p.x, base + eyeHeight(0, rise), p.z) ||
        blocked(p.x + 0.12 * s, base + eyeHeight(0.12, rise), p.z + 0.12 * c));
    let reach = 3.65;
    if (region)
      reach = Math.min(
        zoom + lift * 4,
        clearance(blocked, p.x, p.z, s, c, rise, cam.aspect, underCover, base),
      );
    else
      for (let i = 0.24; i < reach; i += 0.06) {
        if (blocked(p.x + i * s, 1.22 + i * rise, p.z + i * c)) reach = i - 0.08;
      }
    arm = Math.min(reach, region ? T.MathUtils.damp(arm, reach, 5, dt) : arm + dt * 4);
    // Under a low canopy the lens can come inside the actor's head.
    m.root.visible = !region || !underCover || arm > (m.root.visible ? 0.43 : 0.55);
    cam.position.set(
      p.x + arm * s,
      region
        ? base + eyeHeight(arm, rise, underCover)
        : 1.22 + arm * rise + Math.max(0, 1.65 - arm) * 0.59,
      p.z + arm * c,
    );
    for (const { b, mark } of contacts) {
      mark.visible = m.root.visible && !lift;
      b.getWorldPosition(point);
      mark.position.set(point.x, p.y + 0.009, point.z);
    }
  }
  step.blocked = blocked;
  step.atLimit = () => zoom >= streetDistance;
  return step;
}
