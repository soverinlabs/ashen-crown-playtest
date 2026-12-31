import { expect, test } from 'vitest';
import { Color, Group, InstancedMesh, Scene } from 'three';
import { aerialCrowd } from '../graphics/residents/aerial.js';

test('a carrier keeps the fitted headwear and parcel in one rooftop batch', () => {
  const scene = new Scene();
  const hat = { color: new Color(0x457e92), height: 0.16, radius: 0.13 };
  const carrier = {
    offset: 0,
    mode: 'carry',
    m: {
      actor: new Group(),
      root: new Group(),
      height: 1.72,
      person: { width: 1, height: 1.72 },
      motion: { route: { grip: 1 } },
      dye: new Color(0x336644),
      hat,
    },
  };
  const crowd = aerialCrowd(scene, [carrier]);
  crowd.add(carrier, 80);
  crowd.flush();
  const batch = scene.children[0] as InstancedMesh;
  expect(batch.count).toBe(8);
  const color = new Color();
  batch.getColorAt(2, color);
  expect(color.getHex()).toBe(hat.color.getHex());
  crowd.add(carrier, 380);
  crowd.flush();
  expect(batch.count).toBe(1);
  batch.getColorAt(0, color);
  expect(color.getHex()).toBe(carrier.m.dye.getHex());
  crowd.flush();
  expect(batch.visible).toBe(false);
});
