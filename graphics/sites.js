import * as T from 'three';
import { createActions } from './actions.js';

export function sites(scene, player, touch, wave) {
  const button = document.querySelector('#site');
  const action = document.querySelector('#action');
  const reply = document.querySelector('#reply');
  const pose = createActions(player);
  const root = player.root,
    p = root.position;
  const hand = player.actor.getObjectByName('mixamorigRightHand');
  let finger;
  player.actor.traverse((b) => {
    if (b.isBone && /RightHandMiddle1$/.test(b.name)) finger = b;
  });
  const stone = new T.Mesh(
    new T.DodecahedronGeometry(0.045),
    new T.MeshStandardMaterial({ color: 0xd4b183 }),
  );
  const ring = new T.Mesh(
    new T.RingGeometry(0.948, 1, 44),
    new T.MeshBasicMaterial({ color: 0xe7f8fa, transparent: true, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  scene.add(stone, ring);
  stone.visible = ring.visible = false;
  const start = new T.Vector3(),
    end = new T.Vector3();
  let label = '',
    state = '',
    now = 0,
    began = 0,
    yaw = 0,
    heading = 0,
    released = false,
    sea = false;
  const reset = () => {
    state = '';
    stone.visible = ring.visible = false;
  };
  function use() {
    if (button.hidden) return;
    if (state === 'sit') {
      state = 'rise';
      began = now;
      return;
    }
    if (state) return;
    began = now;
    yaw = root.rotation.y;
    if (label === 'Sit down') {
      state = 'approach';
      return;
    }
    sea = p.x > 14;
    end.set(sea ? p.x - 0.86 : -0.68, sea ? -1.2 : 0.59, sea ? 25 : -46.69);
    heading = Math.atan2(end.x - p.x, end.z - p.z);
    if (!sea) end.addScaledVector(new T.Vector3(Math.sin(heading), 0, Math.cos(heading)), -0.78);
    state = 'throw';
    released = false;
  }
  button.onclick = use;
  addEventListener('blur', reset);
  document.querySelector('#moves').addEventListener('click', reset);
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'KeyE') use();
    if (['Escape', 'KeyJ', 'KeyB', 'KeyC', 'KeyG'].includes(e.code)) reset();
  });
  function approach(dt, moving) {
    if (moving && !(state === 'throw' && released)) reset();
    if (state === 'approach') {
      if (p.z < 27.52) return { x: 0, z: Math.min(dt * 1.1, 27.55 - p.z) };
      state = 'sit';
      began = now;
      yaw = root.rotation.y;
    }
  }
  function frame(t, dir, busy) {
    now = t;
    const age = t - began;
    const ease = (a, b) => T.MathUtils.smoothstep(age, a, b);
    function face(angle, w) {
      root.rotation.y = yaw + Math.atan2(Math.sin(angle - yaw), Math.cos(angle - yaw)) * w;
    }
    if (busy || !root.visible) reset();
    if (state === 'sit') {
      face(Math.PI, ease(0, 0.61));
      pose('sit', age, ease(0.48, 1.05));
    }
    if (state === 'rise') {
      pose('sit', age, 1 - ease(0, 0.54));
      if (age >= 0.54) reset();
    }
    if (state === 'throw') {
      if (age < 1.02) {
        face(heading, ease(0, 0.3));
        pose('toss', age, ease(0, 0.21) - ease(0.78, 1.02));
      }
      const flight = age - 0.45,
        duration = sea ? 0.97 : 0.56;
      if (!released) {
        (finger || hand).getWorldPosition(start);
        released = flight >= 0;
      }
      stone.visible = flight < duration;
      stone.position.copy(start);
      if (released) {
        stone.position.lerp(end, flight / duration);
        stone.position.y += 4.905 * flight * (duration - flight);
      }
      const impact = flight - duration;
      ring.visible = impact >= 0;
      if (ring.visible) {
        ring.position.copy(end);
        ring.position.y += 0.025 + (sea ? wave(end.x, end.z, t) : 0);
        ring.scale.setScalar(0.08 + impact * (sea ? 1.2 : 0.61));
        ring.material.opacity = 0.94 * (1 - impact / 0.86);
        if (impact >= 0.86) reset();
      }
    }
    const x = -0.68 - p.x,
      z = -46.69 - p.z,
      d = Math.hypot(x, z);
    const water =
      (d < 3.2 && dir.x * x + dir.z * z > 0.6 * d) ||
      (p.x > 14.8 && p.x < 17.2 && p.z > 18.3 && dir.z > 0.7);
    label =
      state === 'sit'
        ? 'Stand up'
        : state
          ? ''
          : water
            ? 'Toss a pebble'
            : Math.abs(p.x) < 1.45 && p.z > 25.6 && dir.z > 0.4
              ? 'Sit down'
              : '';
    button.hidden = busy || !root.visible || !action.hidden || !reply.hidden || !label;
    const text = (touch ? '' : 'E · ') + label;
    if (!button.hidden && button.textContent !== text) button.textContent = text;
  }
  return { frame, approach };
}
