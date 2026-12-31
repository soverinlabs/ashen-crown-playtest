import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AnimationMixer, Vector3 } from 'three';
import { readFileSync } from 'node:fs';
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({});
const { scene, animations } = await new GLTFLoader().parseAsync(
  readFileSync('public/ride/veyra.glb').buffer,
  '',
);
const mixer = new AnimationMixer(scene);
const clip = animations.find((a) => a.name === 'run');
mixer.clipAction(clip).play();
const p = (name) => scene.getObjectByName(name).getWorldPosition(new Vector3());
// Bake only the run channels shared by the five rigs. No extra model download.
const direction = (a, b) => p(b).sub(p(a)).normalize();
const toeAngle = (side) => {
  const v = direction(side + 'Foot', side + 'ToeBase');
  return Math.atan2(-v.y, v.z);
};
const sides = ['Left', 'Right'];
const neutral = sides.map(toeAngle);
const frames = [];
for (let i = 0; i < 30; i++) {
  // Left contact begins four frames into the 24 Hz source.
  mixer.setTime((clip.duration * ((i + 8) % 30)) / 30);
  const hips = p('Hips');
  frames.push(
    [
      hips.y,
      ...sides.flatMap((s, j) => [
        ...direction(s + 'Arm', s + 'ForeArm').toArray(),
        ...direction(s + 'ForeArm', s + 'Hand').toArray(),
        ...direction(s + 'UpLeg', s + 'Leg').toArray(),
        ...direction(s + 'Leg', s + 'Foot').toArray(),
        ((toeAngle(s) - neutral[j] + Math.PI * 3) % (2 * Math.PI)) - Math.PI,
        p(s + 'Foot').y,
      ]),
    ].map((x) => +x.toFixed(5)),
  );
}
if (clip.duration !== 0.625 || frames.some((f) => f.length !== 29 || !f.every(Number.isFinite)))
  throw Error('Unexpected Veyra rig');
console.log(JSON.stringify({ period: clip.duration, frames }));
