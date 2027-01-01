import { MathUtils } from 'three';

const { smoothstep, damp, clamp } = MathUtils;

// Measure the unmodified path. Facing can point at a counter while feet
// still travel along the street.
export function sidestep(m, route, player, cast, open) {
  const p = m.root.position;
  const { x, z } = p;
  const s = route.pass;
  const dt = route.time - s?.time;
  if (!player || !s || dt < -1e-6 || dt > 0.2) {
    route.pass = { x, z, time: route.time, dx: 0, dz: 0, yaw: 0, extra: 0 };
    return;
  }

  const vx = x - s.x,
    vz = z - s.z;
  const step = Math.hypot(vx, vz);
  s.x = x;
  s.z = z;
  s.time = route.time;
  if (dt > 0 && step > 0.00001 && !m.motion.conversation) {
    const nx = vz / step,
      nz = -vx / step;
    const px = player.position.x - x,
      pz = player.position.z - z;
    const ahead = px * -nz + pz * nx;
    const across = px * nx + pz * nz;
    const current = s.dx * nx + s.dz * nz;
    let target = 0;
    // Keep the chosen shoulder until clear. Try the wider detour when
    // the short one would run into a stall, pier edge or another resident.
    const gap = player.userData?.riding ? 1.32 : 0.85;
    if (ahead > -1.8 && ahead < 3.6 && Math.abs(across) < gap) {
      const first = Math.abs(current) > 0.08 ? Math.sign(current) : -Math.sign(across || 1);
      for (const side of [first, -first]) {
        const offset = across + side * gap;
        const tx = x + nx * offset,
          tz = z + nz * offset;
        if (Math.abs(offset) > gap + 0.4 || !open(tx, tz)) continue;
        if (
          cast.some(
            ({ m: other }) =>
              other !== m &&
              Math.hypot(other.root.position.x - tx, other.root.position.z - tz) < 0.74,
          )
        )
          continue;
        target = offset * smoothstep(ahead, -1.8, -0.45) * (1 - smoothstep(ahead, 0.8, 3.6));
        break;
      }
    }

    // Ease in world space so the offset also clears on bends.
    target *= route.clearance ?? 1;
    const tx = nx * target - s.dx,
      tz = nz * target - s.dz;
    const weight = Math.min(1 - Math.exp(-7 * dt), (1.35 * dt) / (Math.hypot(tx, tz) || 1));
    const dx = tx * weight,
      dz = tz * weight;
    s.dx += dx;
    s.dz += dz;
    s.yaw = damp(s.yaw, clamp(Math.atan2(dx * nx + dz * nz, step), -0.65, 0.65), 9, dt);
    s.extra += Math.hypot(vx + dx, vz + dz) - step;
  }
  p.x += s.dx;
  p.z += s.dz;
  m.root.rotation.y += s.yaw;
  route.gait += (s.extra * m.motion.period) / (m.motion.stride * m.root.scale.z);
}
