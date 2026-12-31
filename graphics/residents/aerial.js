import * as T from 'three';

// At rooftop scale a shoulder spans only a few pixels. Draw the cast as a
// single batch, still using the live route, body proportions and fitted dye.
export function aerialCrowd(scene, cast) {
  const mesh = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ roughness: 0.94 }),
    cast.length * 8,
  );
  mesh.name = 'Distant residents';
  mesh.frustumCulled = false; // Each resident is tested before joining the batch.
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.setColorAt(0, new T.Color());
  mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  mesh.visible = false;
  scene.add(mesh);
  const body = new T.Object3D(),
    part = new T.Object3D();
  const boots = new T.Color(0x382b25),
    hair = new T.Color(0x523827);
  const crate = new T.Color(0x976538);
  for (const { m } of cast) {
    const locks = m.actor.getObjectByName('Hair');
    m.hair = hair.clone();
    if (locks) m.hair.multiply(locks.material.color);
  }
  let count = 0;
  function shape(x, y, z, w, h, d, angle, color) {
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    part.rotation.x = angle;
    part.updateMatrix();
    part.matrix.premultiply(body.matrix);
    mesh.setMatrixAt(count, part.matrix);
    mesh.setColorAt(count++, color);
  }
  function add(c, distance) {
    const { m, mode } = c;
    const { root, motion, height } = m;
    body.position.copy(root.position);
    body.rotation.y = root.rotation.y;
    body.scale.setScalar(height / 1.72);
    body.scale.x *= m.person.width;
    body.updateMatrix();
    const dye = m.dye;
    // At regional scale the moving silhouette is smaller than a few pixels.
    if (distance > 250 + 100 * c.offset) {
      shape(0, 0.88, 0, 0.29, 0.9, 0.21, 0, dye);
      return;
    }
    const r = motion.route;
    const swing =
      r.gait == null ? 0 : Math.sin((2 * Math.PI * r.gait) / motion.period) * r.strideWeight;
    const load = mode === 'carry' ? (r.grip ?? 1) : 0;
    const reach =
      mode === 'work' ? (0.23 + 0.12 * Math.sin(r.time * m.person.tempo * 3)) * (r.work ?? 1) : 0;
    const lift = 0.024 * swing * swing;
    shape(0, 1.05 + lift, 0, 0.254, 0.54, 0.19, reach * 0.38, dye);
    shape(0, 1.58 + lift, reach * 0.2, 0.148, 0.168, 0.153, 0, m.hair);
    if (m.hat) {
      const { radius, height: crown, color } = m.hat;
      // Undo the batch's height normalization. The fitted crown uses bind-pose metres.
      const unit = 1.72 / m.person.height;
      const radiusXZ = radius * unit;
      shape(
        0,
        1.61 + lift + (crown * unit) / 2,
        reach * 0.2,
        radiusXZ,
        (crown * unit) / 2,
        radiusXZ,
        0,
        color,
      );
    }
    for (const s of [-1, 1]) {
      const step = s * swing;
      const arm = (1 - load) * (0.26 * step + reach) + load * 0.92;
      shape(s * 0.094, 0.433, step * 0.121, 0.093, 0.47, 0.098, -step * 0.32, boots);
      shape(s * 0.224, 1.1 + lift, 0.31 * Math.sin(arm), 0.091, 0.34, 0.101, -arm, dye);
    }
    if (load > 0.5) shape(0, 0.995 + lift, 0.33, 0.3, 0.195, 0.21, 0, crate);
  }
  function flush() {
    mesh.visible = count > 0;
    mesh.count = count;
    if (count) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
    count = 0;
  }
  return { add, flush };
}
