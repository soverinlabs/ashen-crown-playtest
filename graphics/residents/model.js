import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { notice } from './final/notice.js';
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createMotion } from '../motion/motion.js';
import { fittedCloth } from './fittedCloth.js';
import { people } from './people.mjs';

import { dress } from './dress.js';

const cache = new Map(),
  loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const ramp = T.MathUtils.smoothstep;
export async function loadBase(base) {
  const url = '/graphics-art/rigs/R' + String(base).padStart(2, '0') + '.gltf';
  if (!cache.has(url))
    cache.set(
      url,
      loader.loadAsync(url).then((g) => g.scene),
    );
  return cache.get(url);
}
export async function make(id, job = people[id].job, withWork = true, style) {
  const person = people[id],
    { base, scale, width, height, phase, tempo } = person;
  const root = new T.Group(),
    travel = new T.Group(),
    actor = clone(await loadBase(base));
  root.add(travel);
  travel.add(actor);
  (await import('./identity.js')).personalize(actor, id, base);
  await dress(actor, id, base, job, style);
  await (await import('./final/finish.js')).finish(actor, id, base, job);
  actor.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    if (/winter_coat|medieval_dress|male_boho|Apron|WrapTasset|WrapBraid|WrapKey/i.test(m.name))
      m.geometry = m.geometry.clone();
  });
  const male = base % 2,
    shape = male ? 'Darian' : 'Iria';
  const gait = {
    toe: height * 0.121,
    heel: height * (male ? 0.04 : 0.029),
    width: 0.058 * width + (male ? 0.012 : 0),
    arc: 0.22 + 0.1 * phase,
    lead: id % 2 ? 1 : -1,
    skew: 0.007 + 0.008 * phase,
  };
  const motion = await createMotion(actor, shape, { ...person, gait });
  const clothPose = fittedCloth(actor, shape);
  const work = withWork ? await (await import('./work.js')).createWork(actor, id, base, job) : null;
  root.scale.set(width * scale, scale, scale);
  const distance = (t) => motion.distanceAt(Math.max(0, t - 7) * 1.25 + 1.3, 'demo');
  function update(t, mode = 'task', fine = true, floor, route = motion.route) {
    const task = mode === 'task',
      show = task || mode === 'work';
    const leave = task && t >= 5;
    const walk = task && t >= 7;
    const time = show ? (walk ? (t - 7) * 1.25 + 1.3 : leave ? t - 5 : t) : t;
    const style = show ? (walk ? 'demo' : leave ? 'turn' : 'idle') : mode;
    const x = walk ? distance(t) : 0;
    travel.position.x = x;
    travel.rotation.y = walk ? Math.PI / 2 : 0;
    root.updateMatrixWorld(true);
    const m = motion.pose(route?.time ?? time, route?.style ?? style, floor, route);
    if (work) {
      if (show) {
        work.station.visible = work.carry.visible = true;
        work(
          t,
          task ? 1 - ramp(t, 4, 5) : (route?.work ?? 1),
          x,
          walk ? 0 : m.yaw,
          0,
          0,
          route?.check,
        );
      } else {
        work.station.visible = false;
        work.carry.visible = false;
      }
    }
    if (fine && route?.attention)
      acknowledge(route.attention, route.side, !work && mode !== 'carry');
    if (fine)
      clothPose(
        route?.time ?? t,
        m.yaw + travel.rotation.y,
        work && show && job === 13 && !male ? (task ? 1 - ramp(t, 4, 5) : 1) : 0,
      );
    return x * scale * width;
  }
  const acknowledge = notice(actor);
  return {
    notice: acknowledge,
    actor,
    root,
    travel,
    person,
    job,
    work,
    update,
    motion,
    clothPose,
    height: height * scale,
  };
}
