import { expect, it } from 'vitest';
import { Matrix4 } from 'three/webgpu';
import { workshopAid } from '../src/frontier/world/aid';

it('shows completed work only at helped counters on arrival, aid, reload and departure', () => {
  const counters = [0, 10, 29, 7, 16].map((id) => ({
    id,
    trade: id % 8,
    matrix: new Matrix4().makeTranslation(id, 0, 0),
  }));
  const aid = workshopAid();
  const ids: number[] = [];
  aid.update(counters, ids);
  expect(aid.batches.some((m) => m.visible)).toBe(false);
  ids.push(16);
  aid.update(counters, ids);
  expect(aid.batches.map((m) => m.count)).toEqual([1, 0, 0, 0]);
  const out = new Matrix4();
  aid.batches[0].getMatrixAt(0, out);
  expect(out.elements[12]).toBe(16);
  ids.push(10, 29, 7);
  const reload = workshopAid();
  reload.update(counters, JSON.parse(JSON.stringify(ids)));
  expect(reload.batches.map((m) => m.count)).toEqual([1, 1, 1, 1]);
  for (const m of reload.batches) {
    m.geometry.computeBoundingBox();
    expect(m.geometry.boundingBox!.min.y).toBeGreaterThan(2.8);
    expect(m.geometry.boundingBox!.max.z).toBeLessThan(4.7);
  }
  reload.update([], ids);
  expect(reload.batches.some((m) => m.visible)).toBe(false);
});

it('puts the visible changes on the original roof footprint, without extra draw batches', () => {
  const { batches, update } = workshopAid();
  expect(batches).toHaveLength(4);
  const ids = [16, 10, 29, 7];
  const counters = ids.map((id, i) => ({
    id,
    trade: id % 8,
    matrix: new Matrix4().makeRotationY(i * 1.4).setPosition(900 * i, 0, -800 * i),
  }));
  update(counters, ids);
  for (const [i, m] of batches.entries()) {
    const pos = m.geometry.getAttribute('position');
    const roof = [];
    for (let j = 0; j < pos.count; j++) {
      if (pos.getY(j) > 6.3) {
        expect(Math.abs(pos.getZ(j))).toBeLessThan(3.5);
        roof.push(pos.getX(j));
      }
    }
    expect(Math.min(...roof)).toBeGreaterThan(-3.5);
    expect(Math.max(...roof)).toBeLessThan(3.5);
    expect(Math.max(...roof) - Math.min(...roof)).toBeGreaterThan(5);
    expect(m.geometry.index!.count / 3).toBeLessThan(1800);
    expect(
      m.boundingSphere!.center.distanceTo(
        m.geometry.boundingSphere!.center.clone().applyMatrix4(counters[i].matrix),
      ),
    ).toBeLessThan(0.001);
  }
  update([], ids);
  update(counters, JSON.parse(JSON.stringify(ids)));
  expect(batches.map((m) => m.count)).toEqual([1, 1, 1, 1]);
  update(counters);
  expect(batches.every((m) => m.count === 0 && !m.visible)).toBe(true);
});
