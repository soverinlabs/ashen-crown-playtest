import { islandMarket, islandResident } from './islandLife.js';
import { freightTrips } from './sabrathaLife.js';
import { sabrathaState } from './sabrathaState.js';
import { localStyle } from './localStyle.js';
import { westPool, assignTrip } from './westRounds.js';
import { elevation as westernElevation } from './westGeo.js';
import * as T from 'three';
import { identity, people } from './residents/people.mjs';
import { make } from './residents/model.js';
import { aerialCrowd } from './residents/aerial.js';
import { compact } from './residents/low.js';
import { neighbours, localJob, countryTrips } from './neighbours.js';
import { market } from './market.js';
import { horses } from './horses.js';
import { place } from './life.js';
import { visits } from './visits.js';
import { exchange } from './exchange.js';
import { handoff } from './handoff.js';
import { reserve, landings, tethers, paths, deliveries } from './rounds.js';
import { district } from './districtVoices.js';

export async function citizens(scene, pad, layout, player, cam, mats, cargo) {
  reserve(layout);
  const elevation = layout.height ?? westernElevation;
  const { stalls, workstations } = layout;
  const awnings = market(scene, mats, cargo, stalls);
  for (const [x, z, w, box] of landings) {
    if (box) {
      cargo.crate(x, z, w);
      if (w > 0.94) cargo.crate(x, z, w * 0.81, w * 0.52);
    } else cargo.barrel(x, z, w);
  }
  const herdPromise = horses(scene, pad);
  const trips = paths.concat(neighbours(layout, paths), countryTrips());
  const port = layout.markets?.find(({ site }) => site.id === 'sabratha');
  if (port) trips.push(...freightTrips(islandMarket(port.site).start, sabrathaState));
  const progress = document.querySelector('progress');
  if (progress) {
    progress.max = trips.length + stalls.length + workstations.length;
    progress.value = 0;
  }
  async function character(id, x, z, yaw, mode, job) {
    people[id] ??= { ...identity(id), job: job ?? Math.floor(id / 3) % district.length };
    // Wharf crews wear their home colours beyond the town's style radius.
    const town = islandResident(id);
    const style = town?.id === 'sabratha' ? localStyle(town.x, town.z) : localStyle(x, z);
    const m = await make(id, job, mode === 'work', style);
    const low = await compact(m.actor, id >= 400 && id < 600 ? m.job : undefined);
    m.dye = new T.Color(m.actor.userData.dye);
    m.hat = m.actor.userData.hat;
    // Hidden groups still recurse through every bone in Three's scene update.
    const updateWorld = m.root.updateMatrixWorld;
    m.root.updateMatrixWorld = function (force) {
      if (this.visible) updateWorld.call(this, force);
    };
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
    return { m, x, z, yaw, mode, low, contacts, offset: (id * 0.618034) % 1 };
  }
  const cast = await Promise.all([
    ...stalls.map(async ({ id, job, x, z, side, shift }) => {
      const citizen = await character(id, x, z, (side * Math.PI) / 2, 'work', job);
      citizen.m.counterSide = side;
      citizen.m.shift = shift;
      return citizen;
    }),
    ...workstations.map(([id, x, z, turn, job]) =>
      character(id, x, z, turn * 2 * Math.PI, 'work', job),
    ),
    ...trips.map(async (trip) => {
      const [id, x, z, u, v, , load, job = localJob(layout, trip)] = trip;
      const yaw = Math.atan2(u - x, v - z);
      const mode = load ?? (id === 10 ? 'carry' : 'walk');
      const citizen = await character(id, x, z, yaw, mode, job);
      assignTrip(citizen, trip);
      citizen.m.delivers = deliveries.has(id);
      return citizen;
    }),
  ]);
  const populate = westPool(layout, cast, trips);
  const aerial = aerialCrowd(scene, cast);
  const view = new T.Frustum(),
    projection = new T.Matrix4(),
    bound = new T.Sphere();
  function inView(position, radius) {
    bound.center.copy(position);
    bound.center.y += 1;
    bound.radius = radius;
    return view.intersectsSphere(bound);
  }
  const survey = () => !!cam.userData.survey;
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
    district,
    stalls,
    () => survey() || player.root.userData.riding,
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
    const remote = survey();
    if (remote) talk.finish();
    else talk.frame(t);
    cam.getWorldDirection(dir);
    const range = remote ? 51 + cam.position.y * 2.4 : 51;
    if (remote)
      view.setFromProjectionMatrix(
        projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
      );
    for (const { root } of herd) {
      const d = point.copy(root.position).sub(cam.position).length();
      root.visible = root.matrixWorldAutoUpdate = remote
        ? d < 180 && inView(root.position, 3)
        : d < 6 || (d < 64 && point.dot(dir) > d * 0.36 - 3);
    }
    awnings(t, cam.position);
    populate(cam.position);
    for (const c of cast) {
      const { m, x, z, yaw, mode, contacts, low } = c;
      // Only the rig is culled. Routes, deliveries and tracked buyers keep moving.
      // Errands use absolute time, so a distant walker can resume on the
      // correct foot as soon as any point on the route comes into range.
      // Run every worker's first placement before culling so a counter
      // detached from its seller inherits the right world transform.
      if (
        m.motion.route &&
        !m.delivers &&
        !m.motion.conversation &&
        Math.max(Math.abs(cam.position.x - x), Math.abs(cam.position.z - z)) >
          range + 1 + (m.errand?.[2] ?? 0)
      ) {
        if (m.root.visible) for (const { mark } of contacts) mark.visible = false;
        m.root.visible = m.root.matrixWorldAutoUpdate = false;
        continue;
      }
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
      m.root.position.y = elevation(m.root.position.x, m.root.position.z);
      const dist = point.copy(m.root.position).sub(cam.position).length();
      const visible =
        dist < 5 ||
        m.motion.conversation ||
        (dist < range &&
          (remote ? inView(m.root.position, 3) : point.dot(dir) > dist * 0.42 - 2) &&
          (dist < 10 || !layout.hiddenByWall(cam.position, m.root.position, dist)));
      // Keep the full horse and cart for longer than a single pedestrian.
      const mounted = mode === 'work' && (m.job === 13 || m.job === 14);
      const distant = remote && dist > (mounted ? 125 : 47 + c.offset * 7);
      if (visible && low.region && c.dressedFor !== m.visitId) {
        c.dressedFor = m.visitId;
        low.region(islandResident(m.visitId)?.id === 'sabratha', m.dye);
      }
      if (visible && distant) aerial.add(c, dist);
      if (!visible || distant) {
        if (m.root.visible) for (const { mark } of contacts) mark.visible = false;
        m.root.visible = m.root.matrixWorldAutoUpdate = false;
        continue;
      }
      const wasVisible = m.root.visible;
      m.root.visible = m.root.matrixWorldAutoUpdate = true;
      const far = dist > 10;
      const rate = dist > 25 ? 24 : 36;
      const tick = Math.floor(t * rate + c.offset);
      if (wasVisible && dist > 15 && c.far && tick === c.tick) continue;
      c.tick = tick;
      c.far = dist > 15;

      low(far);
      talk.pose(m, m.motion.route);
      m.update(time, mode, !far);
      talk.lips(m);
      for (const { b, mark } of contacts) {
        mark.visible = dist < 15;
        if (mark.visible) {
          b.getWorldPosition(point);
          mark.position.set(
            point.x,
            elevation(point.x, point.z) + 0.009,
            point.z + 0.04 * Math.cos(m.root.rotation.y),
          );
        }
      }
    }
    aerial.flush();
    visit(t, dir, conditions);
  }
  return {
    cast,
    update,
    busy,
    paused: () => survey() || busy() || !action.hidden,
    locked: visit.paused,
    approach: (dt, moving) => (survey() ? undefined : talk.approach(dt, moving)),
    restore: talk.restore,
  };
}
