import * as T from 'three';
import { identity, people } from './residents/people.mjs';
import { make } from './residents/model.js';
import { compact } from './residents/low.js';
import { market } from './market.js';
import { horses } from './horses.js';
import { place } from './life.js';
import { visits } from './visits.js';
import { exchange } from './exchange.js';
import { handoff } from './handoff.js';
import { reserve, stalls, landings, tethers, paths, deliveries, workstations } from './rounds.js';
import { district } from './districtVoices.js';

export async function citizens(scene, pad, layout, player, cam, mats, cargo) {
  reserve(layout);
  const awnings = market(scene, mats, cargo, stalls);
  for (const [x, z, w, box] of landings) {
    if (box) {
      cargo.crate(x, z, w);
      if (w > 0.94) cargo.crate(x, z, w * 0.81, w * 0.52);
    } else cargo.barrel(x, z, w);
  }
  const herdPromise = horses(scene, pad);
  const progress = document.querySelector('progress');
  if (progress) {
    progress.max = paths.length + stalls.length + workstations.length;
    progress.value = 0;
  }
  async function character(id, x, z, yaw, mode, job) {
    // Each additional group of three shares an occupation, never a face,
    // gait or dialogue history. The second roster uses already loaded rigs.
    people[id] ??= { ...identity(id), job: Math.floor(id / 3) % district.length };
    const m = await make(id, job, mode === 'work');
    const low = await compact(m.actor);
    m.root.position.set(x, 0, z);
    m.root.rotation.y = yaw;
    const contacts = [];
    m.actor.traverse((b) => {
      if (b.isBone && /(Left|Right)Foot$/.test(b.name)) {
        const mark = pad.clone();
        mark.scale.set(1.25, 1.14, 1);
        mark.visible = false;
        contacts.push({ b, mark });
        scene.add(mark);
      }
    });
    scene.add(m.root);
    if (progress) progress.value++;
    return { m, x, z, yaw, mode, low, contacts, prev: -Infinity };
  }
  const cast = await Promise.all([
    ...stalls.map(async ({ id, job, x, z, side }) => {
      const citizen = await character(id, x, z, (side * Math.PI) / 2, 'work', job);
      citizen.m.counterSide = side;
      return citizen;
    }),
    ...workstations.map(([id, x, z, turn, job]) =>
      character(id, x, z, turn * 2 * Math.PI, 'work', job),
    ),
    ...paths.map(async ([id, x, z, u, v, side, load]) => {
      const yaw = Math.atan2(u - x, v - z);
      const mode = load ?? (id === 10 ? 'carry' : 'walk');
      const citizen = await character(id, x, z, yaw, mode);
      const { m } = citizen;
      const length = Math.hypot(u - x, v - z);
      const wait = 3.8 + 2.5 * m.person.phase;
      const duration = length / (mode === 'carry' ? 0.83 : 0.93 + 0.23 * m.person.phase) + 0.42;
      m.errand = [
        x,
        z,
        length,
        duration,
        wait,
        ((id * 0.618034) % 1) * 2 * (duration + wait),
        yaw,
        yaw + (side * Math.PI) / 2,
      ];
      m.errandMode = mode;
      m.delivers = deliveries.has(id);
      return citizen;
    }),
  ]);
  const herd = await herdPromise;
  herd.forEach((h, i) => {
    const [x, z] = tethers[i];
    h.root.position.set(x, 0, z);
    h.goal = new T.Vector3(x + (i ? 0.95 : -0.95), 0, z - 1.08);
  });
  const params = new URLSearchParams(location.search);
  const seed = params.has('seed')
    ? Number(params.get('seed')) >>> 0
    : crypto.getRandomValues(new Uint32Array(1))[0];
  const talk = exchange(player, cam, (x, y, z) => !layout.open(x, z));
  const transfer = handoff(cam, scene, player);
  const visit = visits(
    player.root,
    cast,
    herd,
    matchMedia('(pointer:coarse)').matches,
    talk,
    transfer,
    seed,
    // Dialogue looks up each group of three by its resident IDs.
    district,
    stalls,
  );
  const action = document.querySelector('#action');
  const busy = () => !!(visit.paused() || talk.active);
  const dir = new T.Vector3(),
    point = new T.Vector3();
  function update(t, dt, conditions = 'day') {
    const waiting = visit.waiting();
    if (waiting) waiting.motion.delay = (waiting.motion.delay ?? 0) + dt;
    visit.setTime(t);
    transfer.frame(dt);
    talk.frame(t);
    cam.getWorldDirection(dir);
    for (const { root } of herd) {
      const d = point.copy(root.position).sub(cam.position).length();
      root.visible = root.matrixWorldAutoUpdate =
        d < 6 || (d < 64 && point.dot(dir) > d * 0.36 - 3);
    }
    awnings(t, cam.position);
    for (const c of cast) {
      const { m, x, z, yaw, mode, contacts, low } = c;
      // Only the rig is culled. Routes, deliveries and tracked buyers keep moving.
      const time = place(
        m,
        x,
        z,
        yaw,
        mode,
        t + m.person.phase * 2 - (m.motion.delay || 0),
        player.root,
        cast,
        layout.open,
      );
      const dist = point.copy(m.root.position).sub(cam.position).length();
      const visible =
        dist < 5 || m.motion.conversation || (dist < 51 &&
          point.dot(dir) > dist * 0.42 - 2 &&
          (dist < 10 || !layout.hiddenByWall(cam.position, m.root.position, dist)));
      if (!visible) {
        if (m.root.visible) for (const { mark } of contacts) mark.visible = false;
        m.root.visible = m.root.matrixWorldAutoUpdate = false;
        continue;
      }
      const wasVisible = m.root.visible;
      m.root.visible = m.root.matrixWorldAutoUpdate = true;
      const far = dist > 10;
      if (wasVisible && far && t - c.prev < (dist > 25 ? 0.064 : 0.032) && t >= c.prev) continue;
      c.prev = t;
      low(far);
      talk.pose(m, m.motion.route);
      m.update(time, mode, !far);
      talk.lips(m);
      for (const { b, mark } of contacts) {
        mark.visible = dist < 15;
        if (mark.visible) {
          b.getWorldPosition(point);
          mark.position.set(point.x, 0.009, point.z + 0.04 * Math.cos(m.root.rotation.y));
        }
      }
    }
    visit(t, dir, conditions);
  }
  return {
    cast,
    update,
    busy,
    paused: () => busy() || !action.hidden,
    locked: visit.paused,
    approach: talk.approach,
    restore: talk.restore,
  };
}
