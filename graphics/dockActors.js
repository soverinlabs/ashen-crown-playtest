import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { make } from './residents/model.js';
import { compact } from './residents/low.js';
import { identity, people } from './residents/people.mjs';
import { part, brass, flax, walnut, sack } from './residents/workGeometry.js';
import { itemPose } from './itemPose.js';

const { smoothstep, damp, clamp } = T.MathUtils;
const colors = { one: 0x25598e, two: 0x297263, patrol: 0x912a26 };
const hilts = new Map();
// Keep the existing forged, brushed blade. Batch the wire, grip, guard and
// pommel into one static mesh per variant. The hand socket still drives both.
function kit(m, id, key) {
  const color = new T.Color(colors[key]);
  m.actor.traverse((o) => {
    if (o.isSkinnedMesh && /coat$|tunic$/.test(o.material.name)) o.material.color.lerp(color, 0.86);
  });
  const carry = m.work.carry;
  const shield = carry.getObjectByName('Work shield');
  const hide = shield.children.at(-1);
  hide.geometry = hide.geometry.clone();
  const a = hide.geometry.attributes.color;
  for (let i = 0; i < a.count; i++) a.setXYZ(i, color.r, color.g, color.b);
  const sword = carry.getObjectByName('Soldier sword');
  const fittings = sword.children.slice(1);
  if (!hilts.has(id % 3)) {
    const pieces = fittings.map((p) => {
      p.updateMatrix();
      const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
      g.applyMatrix4(p.matrix);
      const c = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
      for (let i = 0; i < c.count; i++) c.setXYZ(i, ...p.material.color);
      g.setAttribute('color', c);
      return g;
    });
    const h = new T.Mesh(
      mergeGeometries(pieces),
      new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.58, roughness: 0.43 }),
    );
    h.castShadow = h.receiveShadow = true;
    hilts.set(id % 3, h);
  }
  sword.remove(...fittings);
  sword.add(hilts.get(id % 3).clone());
}
function wages() {
  return part(new T.Group(), 'dock wages', ({ ball, rod, ring, cord }) => {
    ball(0, -0.04, 0, 0.43, 0.39, 0.36, walnut);
    rod(0, 0.09, 0, 0, 0.38, 0, 0.38, walnut, 0.15);
    rod(0, 0.32, 0, 0, 0.51, 0, 0.14, walnut, 0.23);
    for (const y of [0.307, 0.348]) ring(0, y, 0, 0.173, 0.028, flax);
    for (const sign of [-1, 1])
      cord(
        [
          [0, 0.34, 0.17],
          [0.17 * sign, 0.26, 0.18],
          [0.24 * sign, 0.09, 0.28],
          [0.23 * sign, -0.08, 0.34],
        ],
        0.021,
        flax,
      );
    ball(0, -0.05, 0.35, 0.113, 0.113, 0.031, brass);
  });
}

// The simulation owns positions, access and transfers. This projection never
// moves a strategic piece, spends money or schedules a gameplay event.
export async function dockActors({ scene, layout, cam, pad, features, walkers }) {
  const detail = features.has('motion');
  const entries = [
    ['collector', 19, 2019],
    ['clerk', 18, 2020],
    ['guard', 15, 2021],
    ['loan', 15, 2023],
    ['cart', 13, 2043],
    ...[10, 7, 23].map((job, i) => ['families', job, 2024 + i, i]),
    ...['one', 'two', 'patrol'].flatMap((key, i) =>
      [0, 1, 2].map((rank) => [key, 16, 2027 + i * 6 + rank * 2, rank]),
    ),
  ];
  const cast = await Promise.all(
    entries.map(async ([key, job, id, rank = 0]) => {
      people[id] ??= { ...identity(id), job };
      const armed = job === 16;
      const m = await make(id, job, armed || job === 15 || job === 13);
      if (armed) kit(m, id, key);
      if (job === 13) {
        const bed = m.work.station;
        part(bed, 'grain rack', ({ box }) => {
          box(0, 0.46, -0.698, 0.76, 0.074, 0.55, walnut);
          box(0, 0.552, -0.967, 0.77, 0.16, 0.04, walnut);
          for (const side of [-1, 1]) box(side * 0.37, 0.552, -0.698, 0.04, 0.16, 0.55, walnut);
        });
        for (const side of [-1, 1]) sack(bed).position.set(side * 0.172, 0.495, -0.702);
      }
      const low = await compact(m.actor);
      const contacts = [];
      if (pad)
        m.actor.traverse((b) => {
          if (b.isBone && /(Left|Right)Foot$/.test(b.name)) {
            const mark = pad.clone();
            mark.scale.set(1.25, 1.14, 1);
            mark.visible = false;
            scene.add(mark);
            contacts.push({ mark, b });
          }
        });
      m.root.visible = false;
      m.root.name = 'Docks ' + key + ' ' + rank;
      return {
        key,
        rank,
        armed,
        m,
        low,
        contacts,
        phase: m.person.phase,
        gait: m.person.phase,
        rest: 1,
        blend: 0,
        settle: 0,
        turn: 0,
        brace: 0,
        halt: 1,
        drive: 0,
      };
    }),
  );
  for (const { m } of cast) scene.add(m.root);
  const bag = wages(),
    give = itemPose(cast[0].m, cast[1].m, bag, 'a cup', false, false);
  bag.name = 'Dock wages';
  const view = new T.Frustum(),
    projection = new T.Matrix4(),
    bound = new T.Sphere(new T.Vector3(), 2),
    point = new T.Vector3();
  let paidAt = -1,
    offer = 0,
    last = -1;
  // The island's foot and horse controllers share this list. Append only
  // present actors, even when they are outside the camera frustum.
  const residents = walkers.length;
  return (t, dt, state) => {
    walkers.length = residents;
    if (!state) return;
    cam.updateMatrixWorld();
    view.setFromProjectionMatrix(
      projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    );
    const time = state.time;
    const reset = time < last;

    if (reset || !state.paid) paidAt = -1;
    if (state.paid && paidAt === -1) paidAt = last < 0 ? time - 2 : time;
    // Reverse the reach on cancellation instead of making the bag vanish.
    offer = state.handoff || reset || state.paid ? state.handoff : Math.max(0, offer - dt * 3);
    last = time;
    const pass = state.paid ? 1.04 + (time - paidAt) : offer * 1.04;
    const exchange = pass > 0 && pass < 2.58;
    const nearExchange =
      exchange &&
      cam.position.distanceToSquared(bound.center.set(state.clerk.x, 1, state.clerk.z)) <
        190 ** 2 &&
      view.intersectsSphere(bound);
    for (const c of cast) {
      const { key, rank, m, contacts, armed, phase } = c;
      const p = key === 'families' ? state.families[rank] : state[key];
      const pair = key === 'collector' || key === 'clerk';
      const root = m.root,
        pos = root.position;
      const seen = root.visible && !reset;
      root.visible = false;
      for (const { mark } of contacts) mark.visible = false;
      if (!p || p.visible === false) continue;
      const company = key === 'one' ? 0 : key === 'two' ? 1 : -1;
      if (company >= 0 && rank >= state.strength[company]) continue;
      walkers.push(c);
      const facing = p.yaw ?? 0;
      const angle = facing - root.rotation.y;
      const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
      root.rotation.y = seen
        ? root.rotation.y + clamp(turn * (1 - Math.exp(-11 * dt)), -dt * 6, dt * 6)
        : facing;
      const heading = root.rotation.y;
      let x = p.x,
        z = p.z;
      // Separate columns before they meet. Hold the formation together when
      // turning past another company instead of sliding through the other line.
      if (company >= 0 && (state.one.moving || state.two.moving)) {
        const d = Math.hypot(state.one.x - state.two.x, state.one.z - state.two.z);
        const shift = (company ? 1 : -1) * (1 - smoothstep(d, 1, 4)) * 1.2;
        const axis = state.one.yaw;
        const dx = Math.cos(axis) * shift,
          dz = -Math.sin(axis) * shift;
        if (!layout.open || layout.open(x + dx, z + dz)) {
          x += dx;
          z += dz;
        }
      }
      if (armed && rank) {
        const side = rank === 1 ? -0.83 : 0.83;
        const back = 1.24 + 0.2 * phase;
        const left = Math.cos(heading) * side,
          up = -Math.sin(heading) * side;
        x += left - back * Math.sin(heading);
        z += up - back * Math.cos(heading);
        if (layout.open && !layout.open(x, z)) {
          x = p.x - back * rank * Math.sin(heading);
          z = p.z - back * rank * Math.cos(heading);
        }
      }
      // A 30 Hz simulation can be presented faster. Smooth only the render
      // transform and drive foot phase from the actual displayed distance.
      if (seen) {
        const d = Math.hypot(x - pos.x, z - pos.z);
        const step = Math.min(
          1,
          1 - Math.exp(-(armed && rank ? 13 : 21) * dt),
          (dt * 3.65) / Math.max(0.001, d),
        );
        x = pos.x + (x - pos.x) * step;
        z = pos.z + (z - pos.z) * step;
      }
      const distance = seen ? Math.hypot(x - pos.x, z - pos.z) : 0;
      pos.set(x, layout.height(x, z), z);
      c.drive += distance;
      const dist = cam.position.distanceTo(pos);
      bound.radius = key === 'cart' ? 4 : 2;
      bound.center.copy(pos);
      bound.center.y++;
      if (!(pair && nearExchange) && (dist > 190 || !view.intersectsSphere(bound))) continue;
      root.visible = true;
      const speed = distance / Math.max(0.001, dt);
      const stride = m.person.height * 0.84;
      c.gait += (distance * m.motion.period) / (stride * root.scale.z);
      c.turn = damp(c.turn, clamp(turn, -1, 1), 15, dt);
      c.blend = damp(c.blend, Math.min(1, speed / 1.06), speed > 0 ? 21 : 13, dt);
      c.rest = distance > 0.0001 ? 0 : c.rest + dt;
      if (!c.rest) c.settle = c.blend;
      const far = dist > 11;
      const tick = Math.floor(t * (dist > 45 ? 15 : 28) + phase);
      if (seen && dist > 20 && tick === c.tick && !(pair && nearExchange)) continue;
      c.tick = tick;
      c.low(far);
      const movingTime = t * m.person.tempo + phase * 4;
      const route = {
        time: movingTime,
        gait: c.gait,
        stride,
        strideWeight: c.blend,
        settle: c.settle,
        rest: c.rest,
        turn: c.turn,
        pace: smoothstep(speed, 1.7, 3.6),
      };
      m.actor.userData.heading = heading;
      m.actor.userData.locomotion = c.blend;
      m.update(movingTime, key === 'cart' ? 'idle' : 'walk', !far && !m.work, undefined, route);
      if (m.work) {
        const fighting =
          state.clash && (key === 'patrol' || key === (state.clash === 1 ? 'one' : 'two'));
        c.brace = damp(c.brace, fighting ? 1 : 0, 7, dt);
        const beat = Math.sin(time * 4 + phase * 3 + (key === 'patrol' ? Math.PI : 0));
        const guard = key === 'guard' && !state.admitted && !state.paid && !p.moving;
        c.halt = damp(c.halt, guard ? 1 : 0, 5, dt);
        const toolTime = armed
          ? 0.31 + 0.1 * Math.sin(movingTime) + c.brace * (1.18 + beat * 0.78)
          : key === 'guard'
            ? 4 - c.halt * (2.3 + 0.6 * Math.sin(movingTime))
            : movingTime + 4;
        m.work(toolTime, 1, 0, 0, c.drive, speed);
        if (!far) m.clothPose(movingTime, 0, 0);
      }
      if (!far && key !== 'cart')
        for (const { mark, b } of contacts) {
          b.getWorldPosition(point);
          mark.position.set(
            point.x,
            layout.height(point.x, point.z) + 0.009,
            point.z + 0.04 * Math.cos(heading),
          );
          mark.visible = true;
        }
    }
    bag.visible = false;
    if (nearExchange && cast[0].m.root.visible && cast[1].m.root.visible) {
      if (detail) give(pass);
      else {
        // Control uses the same purse and timeline with a direct carry between anchors.
        bag.position.lerpVectors(
          cast[0].m.root.position,
          cast[1].m.root.position,
          0.25 + 0.5 * smoothstep(pass, 0.65, 1.43),
        );
        bag.position.y += 1.11;
        bag.scale.setScalar(0.185 * (smoothstep(pass, 0.12, 0.35) - smoothstep(pass, 1.98, 2.23)));
        bag.visible = bag.scale.x > 0.001;
      }
    }
  };
}
