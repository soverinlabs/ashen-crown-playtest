import { expect, test } from 'vitest';
import {
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PerspectiveCamera,
} from 'three/webgpu';
import type { FrontierContext } from '../src/frontier/types';
import { culling } from '../src/frontier/ride/cull';

test('a turn uploads just the visible trees, including newly exposed slots and their tints', () => {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100);
  const mesh = new InstancedMesh(undefined, undefined, 3);
  const root = new InstancedBufferAttribute(new Float32Array([1, 2, 3]), 1);
  const roof = new InstancedBufferAttribute(new Float32Array(12), 4);
  mesh.geometry.setAttribute('root', root);
  mesh.geometry.setAttribute('roof', roof);
  [30, -30, 50].forEach((z, i) => {
    mesh.setMatrixAt(i, new Matrix4().makeTranslation(0, 0, z));
    mesh.setColorAt(i, new Color(i, 0, 0));
    roof.setX(i, i + 10);
  });
  const draw = culling({ camera } as FrontierContext, [mesh]);
  const attributes = [mesh.instanceMatrix, mesh.instanceColor!, root, roof];
  function check(slots: number[]) {
    draw.update();
    expect(mesh.count).toBe(slots.length);
    expect(mesh.visible).toBe(slots.length > 0);
    for (const attr of attributes) {
      expect(attr.updateRanges).toEqual(
        slots.length ? [{ start: 0, count: slots.length * attr.itemSize }] : [],
      );
    }
    slots.forEach((slot, i) => {
      expect(mesh.instanceColor!.getX(i)).toBe(slot);
      expect(root.getX(i)).toBe(slot + 1);
      expect(roof.getX(i)).toBe(slot + 10);
    });
  }
  check([1]);
  const previousRange = mesh.instanceMatrix.updateRanges[0];
  camera.rotation.y = Math.PI;
  check([0, 2]);
  expect(previousRange.count).toBe(32);
  draw.hide(mesh, 0);
  check([2]);
  draw.hide(mesh, 2);
  check([]);
  camera.rotation.y = 0;
  check([1]);
});
