import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function loadCargo(scene, capacity = 32) {
  const loader = new GLTFLoader();
  const [barrel, crate, bucket] = await Promise.all(
    ['barrel', 'crate', 'bucket'].map(async (name) => {
      const model = await loader.loadAsync('/graphics-art/cargo/' + name + '.glb');
      const { geometry: g, material } = model.scene.getObjectByProperty('isMesh', true);
      g.computeBoundingBox();
      const size = g.boundingBox.getSize(new T.Vector3());
      const center = g.boundingBox.getCenter(new T.Vector3());
      g.translate(-center.x, -g.boundingBox.min.y, -center.z);
      const batch = new T.InstancedMesh(g, material, capacity);
      batch.name = name;
      batch.count = 0;
      batch.castShadow = batch.receiveShadow = true;
      scene.add(batch);
      return (x, y, z, w, h, d, yaw) => {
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
    barrel: (x, z, h) => barrel(x, 0, z, 0.65 * h, h, 0.65 * h, x + z * 3),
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
