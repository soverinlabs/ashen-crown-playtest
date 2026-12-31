import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function loadCargo(scene, capacity = 32) {
  const footprints = [];
  const loader = new GLTFLoader();
  const [barrel, crate, bucket] = await Promise.all(
    ['barrel', 'crate', 'bucket'].map(async (name) => {
      const model = await loader.loadAsync('/graphics-art/cargo/' + name + '.glb');
      const { geometry: g, material } = model.scene.getObjectByProperty('isMesh', true);
      g.computeBoundingBox();
      const size = g.boundingBox.getSize(new T.Vector3());
      const center = g.boundingBox.getCenter(new T.Vector3());
      g.translate(-center.x, -g.boundingBox.min.y, -center.z);
      const batches = new Map();
      return (x, y, z, w, h, d, yaw) => {
        // Keep distant cargo out of street and shadow draws.
        const key = capacity > 32 ? Math.floor(x / 32) + ',' + Math.floor(z / 32) : 0;
        let batch = batches.get(key);
        if (!batch) {
          batch = new T.InstancedMesh(g, material, capacity);
          batch.name = name;
          batch.count = 0;
          batch.castShadow = batch.receiveShadow = true;
          batches.set(key, batch);
          scene.add(batch);
        }
        if (y === 0) footprints.push([x, z, w, d, yaw]);
        const m = new T.Matrix4().makeRotationY(yaw);
        m.scale(new T.Vector3(w / size.x, h / size.y, d / size.z));
        const i = batch.count++;
        if (i >= batch.instanceMatrix.count) throw Error('Cargo capacity exceeded');
        batch.setMatrixAt(i, m.setPosition(x, y, z));
        batch.setColorAt(
          i,
          new T.Color(1, 0.96, 0.91).multiplyScalar(0.92 + 0.18 * Math.sin(x * 31 + z * 5 + y)),
        );
      };
    }),
  );
  return {
    groundContacts(pad) {
      const marks = new T.InstancedMesh(pad.geometry, pad.material, footprints.length);
      const pose = new T.Object3D();
      const { width, height } = pad.geometry.parameters;
      footprints.forEach(([x, z, w, d, yaw], i) => {
        pose.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
        pose.position.set(x, 0.007, z);
        pose.scale.set((1.18 * w + 0.69) / width, (1.18 * d + 0.69) / height, 1);
        pose.updateMatrix();
        marks.setMatrixAt(i, pose.matrix);
      });
      scene.add(marks);
    },
    barrel: (x, z, h, y = 0) => barrel(x, y, z, 0.65 * h, h, 0.65 * h, x + z * 3),
    crate: (x, z, w, y = 0) =>
      crate(
        x,
        y,
        z,
        w,
        w * 0.52,
        w * 0.68,
        (-Math.sign(x) * Math.PI) / 2 + 0.08 * Math.sin(z * 8 + y),
      ),
    bucket: (x, z) => bucket(x, 0, z, 0.38, 0.57, 0.36, x + z),
  };
}
