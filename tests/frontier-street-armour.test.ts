import { expect, it } from 'vitest';
import { Group } from 'three/webgpu';
import { harness, steel } from '../src/frontier/army/sculpt';
import { part } from '../src/frontier/ride/actor';
import { streetArmour } from '../src/frontier/world/streetArmour';

it('distinguishes street guards without extra meshes or changing arm or head pivots', () => {
  function height(role: string) {
    const group = new Group();
    const torso = part(group, (b) => harness(b, false, false, true, role === 'captain'));
    const head = new Group();
    torso.add(head);
    head.position.y = 1.48;
    const cap = part(
      head,
      (b) =>
        b.loft(steel, 8, [
          [1.677, 0.149, 0.161],
          [1.824, 0.012, 0.012],
        ]),
      0,
      -1.48,
      0,
    );
    const arm = part(group, (b) => b.rod(steel, [0, 0, 0], [0, -0.6, 0], 0.04), 0.238, 1.4, 0);
    const original = arm.geometry.getAttribute('position').array.slice();
    const count = () =>
      torso.geometry.getAttribute('position').count + cap.geometry.getAttribute('position').count;
    const before = count();
    streetArmour(torso, [arm], head, role === 'captain', false, role === 'escort', 0xb67550);
    expect(count() - before).toBeLessThan(1000);
    expect(group.children.length).toBe(2);
    expect(head.children.length).toBe(1);
    expect(torso.children.length).toBe(1);
    expect(arm.geometry.getAttribute('position').array).toEqual(original);
    expect(cap.position.y + head.position.y).toBe(0);
    const color = cap.geometry.getAttribute('color');
    expect(color.count).toBe(cap.geometry.getAttribute('position').count);
    expect(color.getX(0)).toBeGreaterThan(color.getZ(0));
    cap.geometry.computeBoundingBox();
    return cap.geometry.boundingBox!.max.y;
  }
  const escort = height('escort');
  expect(height('captain')).toBeGreaterThan(escort + 0.07);
  expect(height('puller')).toBeLessThan(escort - 0.03);
});
