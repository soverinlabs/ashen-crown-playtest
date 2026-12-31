import { Vector3, Matrix4, MathUtils } from 'three';
const clamp = (x) => Math.max(0, Math.min(1, x));
const blend = (a, b, k) => a + (b - a) * clamp(k);
export function cloth(actor, name) {
  if (name === 'Dock') return () => {};
  const short = name === 'Darian' || name === 'Cassian';
  const waist = name === 'Darian' ? 1.066 : name === 'Cassian' ? 1.125 : 0.906;
  const length = short ? 0.21 : name === 'Iria' ? 0.5 : 0.78;
  const layers = [],
    j = {};
  actor.updateMatrixWorld(true);
  actor.traverse((m) => {
    if (m.isBone) j[m.name.replace(/^mixamorig:?/, '')] = m;
    if (
      !m.isSkinnedMesh ||
      !/winter_coat|medieval_dress|male_boho|Apron|WrapTasset|WrapBraid|WrapKey/i.test(m.name)
    )
      return;
    const pos = m.geometry.attributes.position,
      pts = [],
      f = m.matrixWorld.clone(),
      inv = f.clone().invert();
    for (let i = 0; i < pos.count; i++) {
      const p = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(f);
      if (p.y < waist && (p.y < 0.76 || Math.abs(p.x) < 0.24))
        pts.push({ i, x: p.x, y: p.y, z: p.z });
    }
    if (pts.length) layers.push({ m, pos, pts, inv });
  });
  const hips = j.Hips.matrixWorld.clone(),
    local = new Matrix4(),
    v = new Vector3();
  const legs = ['Left', 'Right'].map((s) =>
    ['UpLeg', 'Leg', 'Foot'].map((k) => ({ bone: j[s + k], p: new Vector3() })),
  );
  let prev = -1,
    swing = 0,
    speed = 0,
    heading = 0,
    trail = 0,
    rate = 0;
  return (t, yaw, seated = 0, crouch = 0, bench = 0) => {
    local.copy(j.Hips.matrixWorld).invert().premultiply(hips);
    for (const chain of legs)
      for (const n of chain) n.p.setFromMatrixPosition(n.bone.matrixWorld).applyMatrix4(local);
    // Let the cloth trail the alternating knees and settle after a stop.
    const lead = legs[0][1].p.z - legs[1][1].p.z;
    // A bent thigh pushes both the front and the side seam out below the belt.
    const brace = short
      ? legs.map(([a, b]) => MathUtils.smoothstep(b.p.z - a.p.z, 0.115, 0.33))
      : null;
    // Follow a wide step on the loaded side without widening a walking stride.
    const wide =
      name === 'Iria' &&
      !seated &&
      Math.max(
        MathUtils.smoothstep(crouch, 0, 0.05),
        MathUtils.smoothstep(Math.abs(legs[0][2].p.x - legs[1][2].p.x), 0.24, 0.275),
      );
    yaw += actor.userData.heading ?? 0;
    const walking = actor.userData.locomotion ?? 0;
    // A long skirt must clear the raised heel, not just the shin. Spread
    // contact over the back panel so individual pleats remain intact.
    const longSkirt = walking && !short && name !== 'Iria';
    const dt = t - prev;
    if (dt <= 0 || dt > 0.12) {
      speed = swing = rate = 0;
      trail = lead;
    } else {
      const steps = Math.ceil(dt * 90),
        step = dt / steps;
      for (let i = 0; i < steps; i++) {
        rate += ((lead - trail) * (short ? 170 : 95) - rate * (short ? 20 : 13)) * step;
        trail += rate * step;
      }
      speed +=
        (-90 * swing - 11 * speed) * dt -
        2.5 * Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading));
      swing = MathUtils.clamp(swing + speed * dt, -0.26, 0.26);
    }
    prev = t;
    heading = yaw;
    for (const { m, pos, pts, inv } of layers) {
      for (const { i, x, y, z } of pts) {
        const factor = clamp((waist - y) / (short ? 0.2 : 0.27));
        let front = 0,
          back = 0;
        for (const [a, b, c] of legs) {
          const across = clamp(1 - Math.max(0, Math.abs(x - b.p.x) - 0.06) / 0.26);
          // A rising heel disappears under the hem. Keep the drape near
          // the knee rather than pulling the whole panel back onto the boot.
          const heel = blend(c.p.y, Math.min(c.p.y, 0.09), walking);
          const depth =
            blend(b.p.z, a.p.z, MathUtils.smoothstep(y, b.p.y, a.p.y)) +
            blend(0, c.p.z - b.p.z, MathUtils.smoothstep(-y, -b.p.y, -heel));
          const offset = depth - 0.04;
          front = Math.max(
            front,
            (offset * (0.87 + 0.19 * MathUtils.smoothstep(-y, -0.56, -0.2)) + 0.022) * across,
          );
          let rear = offset;
          if (longSkirt && c.p.z < b.p.z) {
            const rise = MathUtils.smoothstep(-y, -b.p.y, -c.p.y - 0.055);
            const heelDepth = blend(b.p.z, c.p.z, rise) - 0.04;
            rear = blend(offset, Math.min(offset, heelDepth), walking);
          }
          back = Math.min(back, (rear * 1.04 + 0.009) * across);
        }
        const w = MathUtils.smoothstep(z, -0.084, 0.105);
        const tension = short
          ? blend(
              brace[1],
              brace[0],
              MathUtils.smoothstep(x * Math.sign(legs[0][0].p.x), -0.09, 0.09),
            ) *
            MathUtils.smoothstep(waist - y, 0.065, 0.28) *
            MathUtils.smoothstep(z, -0.11, 0.06)
          : 0;
        const dz = blend(back, front, w) * factor * (short ? 0.62 : 1) + 0.088 * tension;
        const loose = clamp((waist - y) / length);
        const twist = loose * loose * ((short ? 0.26 : 1) * swing - (short ? 0.14 : 0.24) * trail);
        const lift = (dz * dz * 0.32) / Math.max(0.25, waist + 0.034 - y);
        v.set(
          x * (1 + 0.32 * tension) + (z + dz) * twist,
          y + lift,
          z +
            dz -
            x * twist +
            loose *
              loose *
              (0.002 + 0.002 * Math.min(3, Math.abs(rate))) *
              Math.sin(4 * t + 15 * x + 6 * y),
        );
        if (walking && !short) {
          const hem = walking * loose ** 2;
          const pleat = Math.sin(50 * x + 6 * y + 3 * trail);
          // Hold the side seam clear when a boot swings out under the knee.
          const forward = MathUtils.smoothstep(dz, 0.02, 0.21);
          v.x += hem * forward * x * 0.17;
          v.z += hem * (0.009 * pleat + (w - 0.55) * 0.055 + 0.043 * forward - 0.12 * dz);
          v.y += hem * (0.005 * pleat - 0.68 * lift);
        }
        if (wide) {
          const side = Math.sign(x);
          const [, knee, foot] = legs[side * legs[0][0].p.x > 0 ? 0 : 1];
          const spread = Math.max(0, side * foot.p.x - 0.14, side * knee.p.x - 0.13);
          const seam = MathUtils.smoothstep(Math.abs(x), 0.04, 0.18);
          v.x += wide * side * spread * seam * MathUtils.smoothstep(waist - y, 0.1, 0.45) * 0.78;
          if (crouch) {
            const fold = crouch * MathUtils.smoothstep(waist - y, 0.03, 0.24);
            const panel = MathUtils.smoothstep(z, -0.095, 0.06);
            // Drape between the knees, then gather the hem against the shins.
            const hem = MathUtils.smoothstep(waist - y, 0.32, 0.54);
            const pleat = Math.cos(45 * x + 3 * y);
            v.x += side * (0.085 - crouch * (0.033 + 0.06 * hem)) * fold * seam;
            v.z += (0.078 - 0.035 * hem + 0.016 * pleat) * fold * panel;
            v.y += fold * (0.052 + panel * (0.015 + 0.04 * seam + 0.012 * pleat) - 0.46 * lift);
          }
        }
        if (short && crouch) {
          const fold =
            crouch *
            MathUtils.smoothstep(waist - y, 0.01, 0.17) *
            MathUtils.smoothstep(z, -0.115, 0.04);
          v.x *= 1 + 0.32 * fold;
          v.z += 0.032 * fold;
          v.y += 0.035 * fold;
        }
        if (bench) {
          // Draw the hanging rear panel forward over the seat lip.
          const fold = MathUtils.smoothstep(0.788 - v.y, 0, 0.158);
          v.z = blend(v.z, Math.max(v.z, 0.215 + 0.012 * Math.cos(x * 25)), bench * fold);
        }
        if (seated) {
          // Gather the back on the bench and take the front over the driver's knees.
          const fold = clamp((waist - y) / 0.32),
            frontPanel = MathUtils.smoothstep(z, -0.115, 0.11);
          v.z = blend(v.z, z + fold * (0.25 + 0.135 * frontPanel), seated);
          v.y = blend(
            v.y,
            y +
              fold * (0.32 + 0.1 * frontPanel) -
              0.108 * MathUtils.smoothstep(waist - y, 0.34, 0.53) * frontPanel,
            seated,
          );
        }
        v.applyMatrix4(inv);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
    }
  };
}
