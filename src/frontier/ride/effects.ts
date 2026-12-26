import {
  BoxGeometry,
  Color,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  Vector3,
  type Scene,
} from 'three/webgpu';
export function effects(scene: Scene, ground: (x: number, z: number) => number) {
  const pool = new InstancedMesh(new BoxGeometry(), new MeshLambertMaterial(), 180);
  pool.frustumCulled = false;
  scene.add(pool);
  const bits = Array.from({ length: 180 }, () => ({
    p: new Object3D(),
    v: new Vector3(),
    life: 0,
    color: new Color(),
    size: 0,
  }));
  let slot = 0;
  function burst(
    x: number,
    y: number,
    z: number,
    kind: 'wood' | 'stone' | 'leaf' | 'dust' | 'water',
    amount: number,
  ) {
    for (let i = 0; i < amount; i++) {
      const b = bits[slot++ % bits.length],
        dust = kind === 'dust',
        spark = kind === 'stone';
      b.life = dust ? 0.32 : 0.6 + Math.random() * 0.63;
      b.size = (spark ? 0.015 : dust ? 0.033 : 0.047) * (0.38 + Math.random());
      b.p.position.set(x, y, z);
      b.v
        .set(Math.random() - 0.5, Math.random(), Math.random() - 0.5)
        .multiplyScalar(dust ? 1.8 : spark ? 7 : 4);
      b.color.setHex(
        {
          wood: i % 2 ? 0xdfb270 : 0x8b5a33,
          stone: 0xffdc84,
          leaf: 0x507132,
          dust: 0x977951,
          water: 0x9ec1cc,
        }[kind],
      );
      if (spark) b.color.multiplyScalar(5);
    }
  }
  function update(dt: number) {
    let n = 0;
    for (const b of bits) {
      if ((b.life -= dt) <= 0) continue;
      const p = b.p;
      p.position.addScaledVector(b.v, dt);
      b.v.y -= 10 * dt;
      const y = Math.max(0, ground(p.position.x, p.position.z));
      if (p.position.y < y) {
        p.position.y = y + 0.01;
        b.v.set(0, 0, 0);
      } else {
        p.rotation.x += dt * 8;
        p.rotation.z += dt * 6;
      }
      p.scale.set(0.46, 2.6, 0.78).multiplyScalar(b.size * Math.min(1, b.life * 5));
      p.updateMatrix();
      pool.setMatrixAt(n, p.matrix);
      pool.setColorAt(n++, b.color);
    }
    pool.count = n;
    pool.visible = n > 0;
    if (n) {
      pool.instanceMatrix.needsUpdate = true;
      pool.instanceColor!.needsUpdate = true;
    }
  }
  // Compile the instanced impact material during loading, before the first gallop.
  burst(0, 0, 0, 'dust', 1);
  bits[0].size = 0.00001;
  return { burst, update };
}
