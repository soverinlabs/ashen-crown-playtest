import * as T from 'three';
import { horseModel } from './residents/work.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { part, brass, iron, oak, walnut, V } from './residents/workGeometry.js';

// Grab3D, Arabian Horse (CC0). Reuse the local rig and maps credited in /ride/CREDITS.txt.
export async function horses(scene, pad) {
  const model = await horseModel();
  const idle = model.animations.find((clip) => clip.name === 'idle');
  return [1, -1].map((side) => {
    const root = new T.Group();
    root.name = side > 0 ? 'Ash' : 'Pearl';
    root.position.set(side * 3.01, 0.105, side > 0 ? 21.26 : 23.84);
    root.rotation.y = Math.PI + side * (side > 0 ? 0.56 : 0.43);
    scene.add(root);

    const horse = clone(model.scene);
    // The idle pose has its hind hooves 7cm higher than the forefeet.
    horse.rotation.x = -0.06;
    horse.position.y = -0.012;
    horse.scale.setScalar(side > 0 ? 1 : 0.934);
    root.add(horse);
    const coat = horse.getObjectByProperty('isSkinnedMesh', true);
    coat.castShadow = coat.receiveShadow = true;
    coat.material = coat.material.clone();
    coat.material.color.setHex(side > 0 ? 0xa0522f : 0xe5dcd0);
    coat.material.metalness = 0;
    coat.material.roughnessMap = null;
    coat.material.roughness = 0.87;
    coat.material.normalScale.setScalar(0.48);

    const neck = horse.getObjectByName('neck_01');
    const poll = horse.getObjectByName('neck2');
    const head = horse.getObjectByName('head');
    const mixer = new T.AnimationMixer(horse);
    const action = mixer.clipAction(idle).play();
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

    // Place the post beyond the outside cheek, leaving the path-side cheek free.
    const post = part(root, 'hitch', ({ box, ring, rod }) => {
      box(0, 0.57, 0, 0.146, 1.18, 0.146, oak);
      for (const y of [0.2, 0.92, 1.116]) box(0, y, 0, 0.156, 0.045, 0.156, iron);
      ring(0, 1.02, -0.098, 0.05, 0.011, brass, 0, Math.PI / 2);
      rod(0, 1.02, -0.12, 0, 1.02, 0, 0.016, iron);
    });
    post.position.set(-side * 0.63, 0, 1.05);
    const lead = part(root, 'hitch line', ({ cord }) => {
      cord(
        [
          [0, 0, 0],
          [0, -0.094, 0.25],
          [0, -0.13, 0.5],
          [0, -0.094, 0.75],
          [0, 0, 1],
        ],
        0.012,
        0xc19b68,
      );
    });
    lead.position.copy(post.position).add(V(0, 1.02, -0.12));
    // Stance stays fixed during idle and tending. Use the street's soft contact marks.
    if (pad) {
      for (const [x, z] of [
        [-0.25, 0.57],
        [0.28, 0.57],
        [-0.34, -0.61],
        [0.33, -0.65],
      ]) {
        const mark = pad.clone();
        mark.position.set(x * horse.scale.x, 0.005, z * horse.scale.z);
        root.add(mark);
      }
      const mark = pad.clone();
      mark.position.set(post.position.x, 0.005, post.position.z);
      root.add(mark);
    }
    const end = V();
    const baseNeck = neck.quaternion.clone(),
      basePoll = poll.quaternion.clone();
    function update(t, pet = 0) {
      const phase = side > 0 ? t : t * 0.91 + 1.15;
      // Three skips writing unchanged tracks, including repeated samples of the same frame.
      neck.quaternion.copy(baseNeck);
      poll.quaternion.copy(basePoll);
      action.time = phase % idle.duration;
      mixer.update(0);
      baseNeck.copy(neck.quaternion);
      basePoll.copy(poll.quaternion);
      neck.rotateY(side * (0.055 * Math.sin(phase * 0.8) + 0.28 * pet));
      neck.rotateX(0.073 + 0.051 * Math.sin(phase * 1.3) + pet * 0.25);
      poll.rotateX(0.06 + 0.046 * Math.sin(phase * 0.88) + pet * (0.18 + 0.062 * Math.sin(t * 4)));
      head.updateWorldMatrix(true, false);
      end.set(-side * 0.081, 0, 0.036).applyMatrix4(head.matrixWorld);
      root.worldToLocal(end).sub(lead.position);
      lead.rotation.set(
        -Math.atan2(end.y, Math.hypot(end.x, end.z)),
        Math.atan2(end.x, end.z),
        0,
        'YXZ',
      );
      lead.scale.z = end.length();
    }
    update(0);
    return { root, name: root.name, update };
  });
}
