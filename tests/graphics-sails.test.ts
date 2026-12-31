import { expect, test } from 'vitest';
import { Color, Mesh, MeshStandardMaterial, Scene, Vector3 } from 'three';
import { port } from '../graphics/port.js';

test.each(['Coastal merchant', 'Lugger'])('%s sail panels share normals across seams', (name) => {
  const scene = new Scene();
  const wood = new MeshStandardMaterial();
  port(scene, { wood, stone: wood }, {}, undefined, ({ vessel }) => {
    vessel(87, -5, 15.3, 2.28, 0, true);
    vessel(78, 6, 10.4, 1.6, 1.57, true, 0xb65636);
  });

  // Cloth shares a batch with hard-edged fittings. Include the coloured hems.
  const dyes = new Set([0xd9c5a1, 0xb9aa8a, 0x88432c, 0xb65636, 0x875438]);
  const seams = new Map<string, Vector3>();
  let worst = 0;
  let matches = 0;
  for (const mesh of scene.getObjectByName(name)!.children as Mesh[]) {
    const { position, color, normal } = mesh.geometry.attributes;
    if (!color) continue;
    for (let i = 0; i < position.count; i++) {
      if (!dyes.has(new Color().fromBufferAttribute(color, i).getHex())) continue;
      const key = [position.getX(i), position.getY(i), position.getZ(i)].join(',');
      const n = new Vector3().fromBufferAttribute(normal, i);
      const first = seams.get(key);
      worst = Math.max(worst, Math.abs(n.length() - 1));
      if (first) {
        matches++;
        worst = Math.max(worst, first.distanceTo(n));
      } else seams.set(key, n);
    }
  }
  expect(matches).toBeGreaterThan(0);
  expect(seams.size).toBeGreaterThan(100);
  expect(worst).toBeLessThan(1e-5);
});
