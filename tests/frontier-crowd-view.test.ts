import { expect, test } from 'vitest';
import {
  Frustum,
  Matrix4,
  PerspectiveCamera,
  Vector3,
  WebGLCoordinateSystem,
  WebGPUCoordinateSystem,
} from 'three/webgpu';
import { crowdFrustum } from '../src/frontier/world/travel';

test.each([WebGLCoordinateSystem, WebGPUCoordinateSystem] as const)(
  'crowd culling retains edge loads and only rejects shadows facing away on %i',
  (coordinateSystem) => {
    const camera = new PerspectiveCamera(90, 1, 0.1, 100);
    camera.coordinateSystem = coordinateSystem;
    camera.updateProjectionMatrix();
    const view = new Frustum(),
      matrix = new Matrix4();
    const sun = new Vector3(1, 0.2, 0).normalize();
    crowdFrustum(view, matrix, camera, sun);
    // At depth 10 the horizontal edges are ±10. The caster at x=20
    // shadows the street towards x=8. Its mirror casts away from the view.
    expect(view.containsPoint(new Vector3(20, 0, -10))).toBe(true);
    expect(view.containsPoint(new Vector3(-20, 0, -10))).toBe(false);
    expect(view.containsPoint(new Vector3(-14, 0, -10))).toBe(true);
    sun.x *= -1;
    crowdFrustum(view, matrix, camera, sun);
    expect(view.containsPoint(new Vector3(-20, 0, -10))).toBe(true);
    expect(view.containsPoint(new Vector3(20, 0, -10))).toBe(false);
    camera.rotation.y = Math.PI;
    crowdFrustum(view, matrix, camera, sun);
    expect(view.containsPoint(new Vector3(0, 0, -10))).toBe(false);
    expect(view.containsPoint(new Vector3(0, 0, 10))).toBe(true);
  },
);

test('a low sun retains offscreen walkers when their shadow reaches a visible point', () => {
  const camera = new PerspectiveCamera(53, 1.6, 0.75, 3000);
  const view = new Frustum(),
    matrix = new Matrix4();
  camera.position.set(420, 55, 540);
  camera.lookAt(420, 2, 485);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const sun = new Vector3(Math.sin(a), 0.1, Math.cos(a)).normalize();
    crowdFrustum(view, matrix, camera, sun);
    for (const x of [-1, 0, 1])
      for (const y of [-1, 0, 1]) {
        const receiver = new Vector3(x, y, 0.98).unproject(camera);
        const caster = receiver.clone().addScaledVector(sun, 24);
        caster.y -= 2.4;
        expect(view.containsPoint(caster)).toBe(true);
      }
  }
});
