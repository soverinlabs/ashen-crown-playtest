import { Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createMotion } from './motion/motion.js';
import { fittedCloth } from './residents/fittedCloth.js';
import { identity } from './residents/people.mjs';
import { notice } from './residents/final/notice.js';

const heights = { Elena: 1.65, Darian: 1.78, Cassian: 1.89, Mara: 1.6, Iria: 1.691 };
// Dance profiles use even rig numbers for skirts and odd ones for short coats.
const danceProfiles = { Elena: 0, Darian: 1, Cassian: 5, Mara: 2, Iria: 4 };
export async function lead(params) {
  const chosen = params.get('as');
  const name = Object.hasOwn(heights, chosen) ? chosen : 'Elena';
  const height = heights[name];
  const { scene: actor } = await new GLTFLoader().loadAsync('/graphics-art/leads/' + name + '.glb');
  const root = new Group(),
    travel = new Group();
  root.add(travel);
  travel.add(actor);
  actor.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
    }
  });
  const motion = await createMotion(actor, name);
  const profile = identity(danceProfiles[name]);
  const clothPose = fittedCloth(actor, name);
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Restart walk as');
  select.title = 'Restart walk as';
  for (const role of Object.keys(heights)) select.add(new Option(role, role, false, role === name));
  select.onchange = () => {
    const next = new URL(location.href);
    next.searchParams.set('as', select.value);
    location.assign(next);
  };
  document.querySelector('#moves').prepend(select);
  return {
    root,
    travel,
    actor,
    motion,
    person: { ...profile, height, style: motion.style ?? profile.style },
    height,
    notice: notice(actor),
    clothPose,
    update(t, mode, fine, floor, route) {
      root.updateMatrixWorld(true);
      const pose = motion.pose(route?.time ?? t, mode, floor, route);
      clothPose(route?.time ?? t, pose.yaw);
    },
  };
}
