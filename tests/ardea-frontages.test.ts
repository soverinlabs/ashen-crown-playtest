import { InstancedBufferAttribute, Matrix4 } from 'three/webgpu';
import { expect, it } from 'vitest';
import {
  buildingBatch,
  buildingIndex,
  buildingModel,
  dyeRoof,
  modelCount,
} from '../src/frontier/world/buildings';
import { noise } from '../src/frontier/world/paint';
import { trades } from '../src/sim/trades';

it('fits different working stock to the eight rear bays without reaching the awning or crossing the pier', () => {
  const prior = [2800, 2422, 2133, 2284, 2992, 2562, 2354, 2256];
  const profiles = new Set<string>();
  for (const index of trades.keys()) {
    const { geometry } = buildingModel(26 + index);
    expect(geometry.index!.count / 3).toBeLessThanOrEqual(prior[index] + 340);
    const p = geometry.attributes.position;
    const goods = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      if (x > 3.6 && y > 1.27 && y < 2.775 && z > -1.66 && z < -0.4) goods.push([x, y, z]);
    }
    expect(goods.length).toBeGreaterThan(20);
    expect(goods.every(([x]) => x <= 3.951)).toBe(true);
    profiles.add(JSON.stringify(goods));
  }
  expect(profiles.size).toBe(trades.length);
});

it('keeps the three market lane shops distinct even when instanced in another order', () => {
  const fronts = [
    [-263.585118, 30.342889],
    [-251.48435, 29.915105],
    [-239.419606, 30.34072],
  ];
  const { geometry } = buildingModel(23);
  const finish = geometry.getAttribute('roofFinish');
  if (!(finish instanceof InstancedBufferAttribute)) throw new Error('Missing house dyes');
  const paint = ([u, v]: number[], index: number) => {
    expect(buildingIndex({ u, v, y: 1, size: 1, yaw: Math.PI, style: 2 }, 0, 0)).toBe(23);
    dyeRoof(finish, index, 2, 'meadow', noise(u * 0.23, v * 0.23));
    return finish.getW(index);
  };
  const colors = fronts.map(paint);
  expect(new Set(colors).size).toBe(3);
  const batches = fronts.map(([u, v]) => buildingBatch(23, noise(u * 0.23, v * 0.23)));
  expect(new Set(batches).size).toBe(3);
  expect(Math.max(...batches)).toBeLessThan(modelCount);
  for (const yaw of [0, 1.25, Math.PI - 0.06]) {
    const pose = new Matrix4().makeRotationY(yaw).setPosition(-251, 1, 29);
    const bounds = batches.map((index) => {
      const { geometry, material } = buildingModel(index);
      expect(geometry.index!.count / 3).toBeLessThanOrEqual(3630);
      expect(material).toHaveProperty('positionNode', null);
      geometry.applyMatrix4(pose);
      geometry.computeBoundingBox();
      return geometry.boundingBox!;
    });
    for (const box of bounds) expect(box.equals(bounds[0])).toBe(true);
  }
  expect(fronts.reverse().map(paint)).toEqual(colors.reverse());
});

it('keeps the folded cloth within the surveyed bounds and the original triangle budget', () => {
  const { geometry } = buildingModel(23);
  expect(geometry.index!.count / 3).toBeLessThanOrEqual(3630);
  const { position, finishMask } = geometry.attributes;
  const hem = new Set<number>(),
    bands = new Set<number>();
  for (let i = 0; i < position.count; i++) {
    const z = Math.abs(position.getZ(i));
    if (z < 4.18) continue;
    hem.add(position.getY(i));
    bands.add(finishMask.getX(i));
    expect(Math.abs(position.getX(i))).toBeLessThanOrEqual(2.881);
    expect(z).toBeLessThanOrEqual(4.246);
  }
  expect(Math.min(...hem)).toBeCloseTo(2.55, 4);
  expect(hem.size).toBeGreaterThan(8);
  expect(bands.size).toBe(3);
});

it('keeps fitted doors on both street faces within the original cottage and terrace budgets', () => {
  const budgets = new Map([
    [0, 2416],
    [1, 2882],
    [2, 2370],
    [6, 2212],
    [7, 3208],
    [8, 2276],
    [9, 1434],
    [10, 1536],
    [34, 1650],
    [35, 1332],
  ]);
  for (const [style, limit] of budgets) {
    const { geometry } = buildingModel(style);
    expect(geometry.index!.count / 3).toBeLessThanOrEqual(limit);
    const { position } = geometry.attributes;
    for (const side of [-1, 1]) {
      const edges = new Set<number>();
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i),
          z = position.getZ(i) * side;
        if (Math.abs(x) < 0.78 && position.getY(i) === 0 && z > 3.1 && z < 3.25) edges.add(x);
      }
      expect(edges.size).toBeGreaterThanOrEqual(14);
    }
  }
});

it('recesses all six arches on townhouses and workshops inside the street clearance', () => {
  for (const style of [21, 22, 23, 26, 27, 28, 29, 30, 31, 32, 33, 36, 37]) {
    const { geometry } = buildingModel(style);
    const { position } = geometry.attributes;
    for (const side of [-1, 1]) {
      for (const x of [-2.28, 0, 2.28]) {
        let returns = 0;
        for (let i = 0; i < geometry.index!.count; i += 3) {
          const a = geometry.index!.getX(i),
            b = geometry.index!.getX(i + 1);
          const y = position.getY(a);
          if (y < 1.96 || y > 3.1 || Math.abs(position.getX(a) - x) > 1.14) continue;
          const back = position.getZ(a) * side,
            front = position.getZ(b) * side;
          if (back > 3.3 && back < 3.32 && front > 3.52 && front <= 3.58) returns++;
        }
        expect(returns).toBeGreaterThanOrEqual(18);
      }
    }
  }
});

it('fits the curved tile edges and recessed fanlights to both faces of every cottage', () => {
  for (const style of [0, 1, 2, 6, 7, 8]) {
    const { position, finishMask } = buildingModel(style).geometry.attributes;
    const h = [4, 6.7, 4.4][style % 3];
    for (const side of [-1, 1]) {
      const lips = new Set<number>();
      const arch = new Set<number>();
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i),
          y = position.getY(i),
          z = side * position.getZ(i);
        if (finishMask.getX(i) === 1 && y > h - 0.1 && y < h && z > 3.55) lips.add(x);
        if (Math.abs(x) < 0.95 && y > 2.66 && y < 3.5 && z > 3.21 && z < 3.27) arch.add(y);
      }
      expect(lips.size).toBeGreaterThanOrEqual(14);
      expect(arch.size).toBeGreaterThanOrEqual(8);
    }
  }
});

it('folds terrace shutters within the lintel and keeps both doorways accessible', async () => {
  const { terrace } = await import('../src/frontier/world/citadel');
  for (const kind of ['cloth', 'vine', 'kiln', 'dome'] as const) {
    const p = terrace(kind).geometry.attributes.position;
    for (const side of [-1, 1]) {
      const blades = new Set<number>();
      for (let i = 0; i < p.count; i++) {
        const x = Math.abs(p.getX(i));
        if (x < 1.1 || p.getY(i) < 1.13 || p.getY(i) > 2.3) continue;
        if (p.getZ(i) * side < 3.13) continue;
        const offset = Math.abs(x - 2.32);
        if (![0.26, 0.785].some((c) => Math.abs(Math.abs(offset - c) - 0.252 * 0.94) < 0.001))
          continue;
        expect(p.getZ(i) * side).toBeLessThan(3.35);
        expect(p.getY(i)).toBeGreaterThan(1.13);
        expect(p.getY(i)).toBeLessThan(2.3);
        blades.add(p.getX(i));
      }
      expect(blades.size).toBe(8);
    }
  }
});
