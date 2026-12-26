import { describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three/webgpu';
import { harborFlight, storyTime } from '../src/frontier/flow/harbor';

describe('Ardea harbor', () => {
  it('keeps both street scenes and the choice on their story beats', () => {
    expect([1, 8, 25, 27, 33, 55].map(storyTime)).toEqual([1, 3, 20, 22, 23, 45]);
    for (let frame = 1; frame <= 3300; frame++) {
      const step = storyTime(frame / 60) - storyTime((frame - 1) / 60);
      if (step <= 0 || step > 0.01667) throw Error('Story clock jump at frame ' + frame);
    }
  });

  it.each([
    [1, 8, -252.32, 9, -5.3, -259.12, 4.9, 5.5],
    [27, 33, -259.2, 6, -5.55, -260.3, 2.6, 2.25],
  ])('lands smoothly from %is', (start, end, x, y, z, tx, ty, tz) => {
    const street = new PerspectiveCamera(49);
    street.rotation.order = 'YXZ';
    street.position.set(x, y, z);
    street.lookAt(tx, ty, tz);
    const camera = street.clone();
    for (let frame = start * 60; frame <= end * 60; frame++) {
      const p = camera.position.clone(),
        q = camera.quaternion.clone();
      camera.copy(street);
      harborFlight(camera, frame / 60);
      if (frame > start * 60) {
        expect(camera.position.distanceTo(p)).toBeLessThan(1.25);
        expect(camera.quaternion.angleTo(q)).toBeLessThan(0.04);
      }
    }
    expect(camera.position.distanceTo(street.position)).toBeLessThan(0.0001);
    expect(camera.quaternion.angleTo(street.quaternion)).toBeLessThan(0.0001);
    expect(camera.fov).toBe(49);
  });
});
