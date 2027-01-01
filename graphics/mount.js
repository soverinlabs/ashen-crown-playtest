import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { horseModel } from './residents/work.js';
import { part, walnut, brass, red, V } from './residents/workGeometry.js';
import { MareGait } from '../src/frontier/ride/gait.ts';
import { closeStride } from '../src/frontier/ride/stride.ts';
import { footing } from '../src/frontier/ride/footing.ts';

// Use the campaign saddle dimensions from ride/actor.ts. This scene uses
// WebGL materials and the traveller's own rig instead of the campaign rider.
function tack(body, height) {
  const low = 0.79 + Math.max(0, (1.89 - height) * 0.8);
  const leather = 0x321e1d;
  const saddle = part(body, 'riding saddle ' + low, ({ add, rod, ball, cord }) => {
    // The curved pad spans both flanks, with brass binding at both ends.
    const arc = (u, z) => [
      0.37 * Math.sin(u * 1.48),
      1.54 - 0.43 * (1 - Math.cos(u * 1.48)) + 0.19 * z * z,
      z,
    ];
    const pad = new T.PlaneGeometry(2, 0.86, 20, 8);
    const points = pad.attributes.position;
    for (let i = 0; i < points.count; i++)
      points.setXYZ(i, ...arc(points.getX(i), -0.13 - points.getY(i)));
    pad.computeVertexNormals();
    add(pad, red, 0, 0, 0);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 10; j++)
        for (const z of [-0.56, 0.3])
          rod(...arc((side * j) / 10, z), ...arc((side * (j + 1)) / 10, z), 0.014, brass);
      rod(...arc(side, -0.56), ...arc(side, 0.3), 0.016, brass);
      for (const z of [-0.37, 0.14]) {
        cord(
          [0.33, 0.5, 0.67, 0.84, 1].map((u) => arc(side * u, z)),
          0.038,
          leather,
        );
        rod(...arc(side, z), side * 0.18, 0.87, z, 0.033, leather);
      }
      cord(
        [
          arc(side * 0.4, 0),
          arc(side * 0.63, 0.02),
          [side * 0.39, 1.24, 0.06],
          [side * 0.43, low + 0.12, 0.12],
        ],
        0.025,
        leather,
      );
      for (const z of [0.03, 0.21])
        rod(side * 0.43, low + 0.12, 0.12, side * 0.43, low, z, 0.014, brass);
      rod(side * 0.43, low, 0.03, side * 0.43, low, 0.21, 0.018, brass);
    }
    ball(0, 1.54, -0.1, 0.28, 0.06, 0.38, leather);
    for (const z of [-0.41, 0.2]) rod(-0.18, 1.59, z, 0.18, 1.59, z, 0.067, leather);
  });
  saddle.name = 'MareSaddle';
  return saddle;
}

function bridle(head, body) {
  part(head, 'halter', ({ cord, ring }) => {
    const band = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i * Math.PI) / 8;
      const y = 0.089 * Math.sin(a) - 0.016;
      band.push([0.076 * Math.cos(a) - 0.005, y, 0.037 + 0.43 * y]);
    }
    cord(band, 0.011, walnut);
    for (const s of [-1, 1]) {
      cord(
        [
          [s * 0.074, 0, 0.037],
          [s * 0.104, 0.027, -0.019],
          [s * 0.127, 0.067, -0.089],
          [s * 0.12, 0.16, -0.2],
          [s * 0.099, 0.304, -0.23],
          [0, 0.35, -0.236],
        ],
        0.012,
        walnut,
      );
      ring(s * 0.081, 0, 0.036, 0.021, 0.005, brass, 0, Math.PI / 2);
    }
  });
  const strap = () => part(body, 'saddle rein', ({ rod }) => rod(0, 0, 0, 0, 1, 0, 0.009, walnut));
  const lines = [1, -1].map((side) => ({ side, front: strap(), back: strap() }));
  const inv = new T.Matrix4(),
    bit = V(),
    grip = V(),
    bend = V(),
    delta = V(),
    up = V(0, 1, 0);
  function span(line, a, b) {
    line.position.copy(a);
    line.scale.y = delta.subVectors(b, a).length();
    line.quaternion.setFromUnitVectors(up, delta.normalize());
  }
  return (player, offset, weight = 1) => {
    head.updateWorldMatrix(true, false);
    inv.copy(body.matrixWorld).invert();
    for (const item of lines) {
      const { side, front, back } = item;
      grip.set(side * 0.18, 1.6 + offset, 0.2);
      if (player && weight > 0) {
        item.finger ??= player.actor.getObjectByName(
          'mixamorig' + (side > 0 ? 'Left' : 'Right') + 'HandMiddle1',
        );
        grip.lerp(item.finger.getWorldPosition(delta).applyMatrix4(inv), weight);
      }
      bit
        .set(side * 0.081, 0, 0.036)
        .applyMatrix4(head.matrixWorld)
        .applyMatrix4(inv);
      // Clear the neck and let the leather slacken when laid over the pommel.
      bend.lerpVectors(bit, grip, 0.56);
      bend.x += side * 0.115;
      bend.y -= player ? 0.1 - 0.06 * weight : 0.1;
      span(front, bit, bend);
      span(back, bend, grip);
    }
  };
}

export async function mount(scene, ground, height = 1.89) {
  const model = await horseModel();
  const horse = clone(model.scene);
  const root = new T.Group(),
    body = new T.Group();
  root.name = 'Riding mare';
  root.add(body);
  body.add(horse);
  horse.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.material = m.material.clone();
    m.material.metalness = 0;
    m.material.roughness = 0.92;
    m.material.normalScale?.setScalar(0.36);
    m.material.color.setHex(0xe4ceae);
    m.material.roughnessMap = null;
  });
  const bone = (name) => horse.getObjectByName(name);
  const saddle = tack(body, height);
  const align = bridle(bone('head'), body);
  const mixer = new T.AnimationMixer(horse);
  // closeStride edits its input. Never retime the idle horses or cart drivers.
  const action = (name) =>
    mixer
      .clipAction(closeStride(model.animations.find((a) => a.name === name).clone(), 'mare'))
      .play();
  const walk = action('walk'),
    idle = action('idle'),
    canter = action('canter'),
    run = action('run');
  walk.timeScale = canter.timeScale = 0;
  const gait = new MareGait();
  const shoes = footing(
    body,
    ['frontToeL', 'frontToeR', 'rearToeL', 'rearToeR'].map(bone),
    ground ?? (() => root.position.y),
    gait,
  );
  const hip = bone('root'),
    neck = bone('neck_01'),
    poll = bone('neck_06'),
    back = bone('spine_03');
  const neckClip = neck.quaternion.clone(),
    pollClip = poll.quaternion.clone(),
    hipClip = hip.quaternion.clone(),
    hipPos = hip.position.clone();
  const vertical = V(0, 1, 0),
    flex = new T.Quaternion(),
    spine = V();
  const state = { offset: 0, phase: 0 };
  function update(dt, speed, yawRate = 0, reverse = false) {
    shoes.reset();
    const pace = gait.advance(dt, speed, reverse, yawRate);
    const moving = T.MathUtils.smoothstep(pace, 0, 1.35);
    const gallop = T.MathUtils.smoothstep(pace, 8, 13);
    idle.weight = 1 - moving;
    walk.weight = moving - gait.trot;
    canter.weight = gait.trot - gallop;
    run.weight = gallop;
    walk.time = gait.phase * walk.getClip().duration;
    canter.time = gait.phase * canter.getClip().duration;
    run.timeScale = T.MathUtils.clamp(pace / 10, 0.7, 1.4);
    // Restore the unmodified sample before Three skips unchanged tracks.
    neck.quaternion.copy(neckClip);
    poll.quaternion.copy(pollClip);
    hip.quaternion.copy(hipClip);
    hip.position.copy(hipPos);
    mixer.update(dt);
    neckClip.copy(neck.quaternion);
    pollClip.copy(poll.quaternion);
    hipClip.copy(hip.quaternion);
    hipPos.copy(hip.position);
    neck.quaternion.premultiply(flex.setFromAxisAngle(vertical, gait.bend * 0.64));
    poll.quaternion.premultiply(flex.setFromAxisAngle(vertical, gait.bend * 0.36));
    hip.rotation.y *= 1 - 0.74 * gait.weight;
    hip.position.x *= 1 - 0.6 * gait.weight;
    const rise = -Math.cos(4 * Math.PI * (gait.phase + 0.03));
    hip.position.y = T.MathUtils.lerp(
      hip.position.y,
      1.3 + rise * (0.013 + gait.trot * 0.028),
      gait.weight,
    );
    hip.position.z = -0.408;
    body.worldToLocal(back.getWorldPosition(spine));
    saddle.position.y = T.MathUtils.clamp(spine.y - 1.32, -0.14, 0.23);
    // Only the child drops during hoof placement. Keep the caller's world
    // transform untouched and return the exact saddle motion to the rider.
    const drop = shoes.plant(dt, true, 0.055 + 0.12 * gallop);
    align(null, saddle.position.y);
    state.offset = saddle.position.y + drop;
    state.phase = gait.phase;
    return state;
  }
  scene.add(root);
  return { root, update, reins: (player, weight) => align(player, saddle.position.y, weight) };
}
