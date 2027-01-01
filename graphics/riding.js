import { MathUtils as M, Vector3 } from 'three';
import { boarding } from './boarding.js';
import { mount } from './mount.js';
import { riderPose } from './riderPose.js';

// Campaign riding speeds, turn braking and grade resistance (frontier/ride).
// Sweep the whole horse in short steps even when a frame takes 50 ms.
export async function riding(scene, player, region, cast, cam, area, blocked) {
  const horse = await mount(scene, region.height, player.height);
  const pose = riderPose(player);
  const body = horse.root,
    p = player.root.position,
    q = body.position;
  body.visible = false;
  const button = document.createElement('button');
  button.id = 'ride';
  const moves = document.querySelector('#moves');
  document.querySelector('#district-controls').append(button);
  const side = new Vector3(),
    origin = new Vector3();
  let mode = 'away',
    progress = 0,
    speed = 0,
    reverse = false,
    turn = 0,
    timer;
  const active = () => mode !== 'away' && mode !== 'waiting';
  function label(text) {
    clearTimeout(timer);
    button.textContent =
      text ||
      (mode === 'riding' ? 'Dismount' : mode === 'waiting' ? 'Remount' : 'Call horse') +
        (matchMedia('(pointer:coarse)').matches ? '' : ' · H');
    if (text && !button.disabled) timer = setTimeout(() => label(), 1600);
  }
  label();
  function space(x, z, y) {
    return (
      boarding(x, z) === undefined &&
      region.open(x, z) &&
      Math.abs(region.height(x, z) - y) < 0.34 &&
      !blocked(x, y + 2.45, z)
    );
  }
  function fits(x, z, yaw) {
    const a = Math.sin(yaw),
      b = Math.cos(yaw),
      y = region.height(x, z);
    return (
      space(x, z, y) &&
      space(x + a * 1.05, z + b * 1.05, y) &&
      space(x - a * 0.94, z - b * 0.94, y) &&
      space(x + b * 0.32, z - a * 0.32, y) &&
      space(x - b * 0.32, z + a * 0.32, y)
    );
  }
  function clear(x, z, radius) {
    for (const { m } of cast) {
      const v = m.root.position;
      if ((x - v.x) ** 2 + (z - v.z) ** 2 < radius * radius) return false;
    }
    return true;
  }
  function toggle() {
    if (
      cam.userData.survey ||
      area.crowd.busy() ||
      area.crowd.locked() ||
      document.querySelector('dialog[open], #load') ||
      button.disabled
    )
      return;
    const yaw = player.root.rotation.y,
      a = Math.sin(yaw),
      b = Math.cos(yaw);
    if (mode === 'riding') {
      let found = false;
      for (const k of [-1, 1]) {
        side.set(p.x + k * b, 0, p.z - k * a);
        side.y = region.height(side.x, side.z);
        if (space(side.x, side.z, p.y) && clear(side.x, side.z, 0.8)) {
          found = true;
          break;
        }
      }
      if (!found) return label('Find room beside you');
      mode = 'down';
    } else {
      if (boarding(p.x, p.z) !== undefined) return label('Return to land');
      let best = -1;
      for (const k of [-1, 1]) {
        const x = p.x + b * k,
          z = p.z - a * k;
        if (!fits(x, z, yaw) || !clear(x, z, 1.2) || Math.abs(region.height(x, z) - p.y) > 0.2)
          continue;
        let length = 0;
        for (let i = 1; i <= 16; i++) {
          const u = x - a * i * 0.3,
            v = z - b * i * 0.3;
          if (!fits(u, v, yaw) || !clear(u, v, 1.1)) break;
          length = i * 0.3;
        }
        if (length <= best) continue;
        best = length;
        origin.set(x, region.height(x, z), z);
      }
      if (best < 0) return label('Find a wider spot');
      side.copy(p);
      body.rotation.y = yaw;
      if (mode === 'waiting' && p.distanceTo(q) < 1.35 && fits(q.x, q.z, yaw)) {
        origin.copy(q);
        best = 0;
      }
      q.copy(origin);
      q.x -= a * best;
      q.z -= b * best;
      q.y = region.height(q.x, q.z);
      mode = 'call';
      body.visible = true;
    }
    reverse = false;
    speed = turn = 0;
    player.root.userData.riding = true;
    moves.hidden = true;
    button.disabled = true;
    label(mode === 'call' ? 'Coming…' : 'Dismounting…');
  }
  button.onclick = toggle;
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggle();
  });
  function drive(dt, dx, dz) {
    const yaw = body.rotation.y,
      amount = Math.hypot(dx, dz);
    const delta = amount ? Math.atan2(dx, dz) - yaw : 0;
    const backing = amount > 0 && Math.cos(delta) < -0.92;
    if (backing !== reverse) speed = 0;
    reverse = backing;
    const change = reverse
      ? 0
      : M.clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -3.4 * dt, 3.4 * dt);
    turn = 0;
    if (change && fits(q.x, q.z, yaw + change)) {
      body.rotation.y += change;
      turn = change / Math.max(dt, 0.001);
    }
    const direction = reverse ? -1 : 1,
      a = Math.sin(body.rotation.y) * direction,
      b = Math.cos(body.rotation.y) * direction;
    const grade = region.height(q.x + a, q.z + b) - q.y;
    speed = amount
      ? M.damp(
          speed,
          (reverse
            ? Math.min(1.85, amount / Math.max(dt, 0.001))
            : (amount / Math.max(dt, 0.001)) * Math.max(0, Math.cos(delta))) /
            (1 + Math.max(0, grade) * 0.85),
          6,
          dt,
        )
      : 0;
    const startX = q.x,
      startZ = q.z;
    for (let left = speed * dt; left > 0; left -= 0.16) {
      const step = Math.min(left, 0.16),
        x = q.x + a * step,
        z = q.z + b * step;
      if (
        !fits(x, z, body.rotation.y) ||
        !clear(x + a * 0.87, z + b * 0.87, 0.92) ||
        !clear(x, z, 0.82)
      ) {
        speed = 0;
        break;
      }
      q.set(x, region.height(x, z), z);
    }
    speed = Math.hypot(q.x - startX, q.z - startZ) / Math.max(dt, 0.001);
    p.copy(q);
    player.root.rotation.y = body.rotation.y;
  }
  function frame(dt, time, dx = 0, dz = 0) {
    if (mode === 'away') return;
    if (mode === 'waiting') {
      if (q.distanceTo(p) > 18) {
        mode = 'away';
        body.visible = false;
        label();
      } else horse.update(dt, 0, 0);
      return;
    }
    if (mode === 'call') {
      const dist = Math.hypot(origin.x - q.x, origin.z - q.z);
      speed = Math.min(3.6, Math.sqrt(12 * dist));
      if (dist < 0.03) {
        mode = 'up';
        q.copy(origin);
        speed = 0;
        label('Mounting…');
      } else {
        q.lerp(origin, Math.min(1, (speed * dt) / dist));
        q.y = region.height(q.x, q.z);
      }
    }
    if (mode === 'riding') drive(dt, dx, dz);
    else if (mode !== 'call') {
      progress = M.clamp(progress + ((mode === 'up' ? 1 : -1) * dt) / 0.85, 0, 1);
      p.lerpVectors(side, q, M.smoothstep(progress, 0.16, 1));
      if (progress === 1 || progress === 0) {
        mode = progress ? 'riding' : 'waiting';
        player.root.userData.riding = !!progress;
        moves.hidden = !!progress;
        button.disabled = false;
        label();
      }
    }
    const { offset, phase } = horse.update(dt, speed, turn, reverse);
    player.update(time, 'idle', true);
    pose(offset, speed, phase, M.smoothstep(progress, 0, 0.86));
    horse.reins(player, M.smoothstep(progress, 0.45, 0.95));
  }
  return {
    frame,
    active,
    lift: () => M.smoothstep(progress, 0, 1) * 0.6,
    parked: (x, z) => mode === 'waiting' && Math.hypot(q.x - x, q.z - z) < 0.69,
  };
}
