import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { Solids } from '../src/frontier/ride/solids';
import type { FrontierContext } from '../src/frontier/types';
import { Island, lots, settlements } from '../src/frontier/world/island';
import { traffic, crowdLimit } from '../src/frontier/world/travel';

const bytes = gunzipSync(readFileSync('src/frontier/world/island.bin'));

type Shop = Island['workshops'][number];
function setup() {
  const island = new Island(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2));
  const hero = { x: 20000, z: 20000 };
  const h = { workshops: [] as number[], aided: [] as number[] };
  const terrain = { island, heightAt: island.floor.bind(island) } as FrontierContext['terrain'];
  const grid = (terrain.solids = new Solids(terrain));
  const ctx = {
    terrain,
    commander: { position: hero },
    sim: { year: { tick: 1, household: h }, alpha: 0, speed: 1 },
    time: 0,
  } as unknown as FrontierContext;
  const draw = traffic(ctx, 719);
  function frame() {
    grid.civilians.length = 0;
    const staff = new Map<
      Shop,
      { x: number; z: number; task: number; phase: number; bend: number; yaw: number }
    >();
    draw(1 / 60, (p, yaw) => {
      if (p.shop)
        staff.set(p.shop, {
          x: p.pos.x,
          z: p.pos.z,
          task: p.task,
          phase: p.phase,
          bend: p.bend,
          yaw,
        });
    });
    return staff;
  }
  return { hero, h, grid, terrain, ctx, frame, island };
}
it('keeps every surveyed workshop staffed without blocking approach or exceeding crowd limit', () => {
  const { hero, frame, terrain, grid, island } = setup();
  let total = 0,
    missing = 0;
  for (const site of settlements) {
    island.workshops.length = 0;
    const homes = lots(island, site, terrain.heightAt);
    for (const { u, v, yaw, size, trade } of homes) {
      // Same front and side capsules as outlands.ts for ordinary storefronts.
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      for (const side of [-1, 1]) {
        const x = side * c * size * 4,
          z = -side * s * size * 4;
        const a = side * s * size * 3.58,
          b = side * c * size * 3.58;
        grid.add('stone', u + x + a, v + z + b, 0.1, 8, u - x + a, v - z + b);
        grid.add('stone', u + x + a, v + z + b, 0.1, 8, u + x - a, v + z - b);
      }
      if (trade === undefined) continue;
      island.workshops.push({
        id: site.id * 8 + trade,
        x: u + Math.sin(yaw) * 5 * size,
        z: v + Math.cos(yaw) * 5 * size,
        yaw,
        size,
      });
    }
    for (const shop of island.workshops) {
      hero.x = shop.x;
      hero.z = shop.z;
      const workers = frame();
      const p = workers.get(shop);
      total++;
      if (!p) {
        missing++;
        continue;
      }
      expect(grid.free(p.x, p.z, 0.33, 0)).toBe(true);
      expect(Math.hypot(p.x - shop.x, p.z - shop.z)).toBeGreaterThan(1.5);
      expect(grid.civilians.length).toBeLessThanOrEqual(crowdLimit);
    }
  }

  expect(total).toBeGreaterThan(180);
  expect(missing).toBe(0);
});
it('handles a blocked side, tracks the customer, and responds only at the correct handoff', () => {
  const { hero, frame, terrain, grid, h, ctx, island } = setup();
  terrain.heightAt = () => 4;
  island.allow = () => true;
  const shop = { ...hero, yaw: 0, size: 1, id: 0 };
  const other = { ...shop, x: shop.x + 15 };
  island.workshops.push(shop, other);
  grid.add('stone', shop.x - 1.58, shop.z, 0.5, 5);
  let workers = frame();
  const p = workers.get(shop)!;
  expect(p.x).toBeCloseTo(shop.x + 1.58);
  expect(p.phase).not.toBe(workers.get(other)?.phase);
  expect(p.yaw).toBeCloseTo(-Math.PI / 2);
  hero.x = p.x - 0.68;
  expect(frame().get(shop)?.x).toBe(p.x);
  ctx.handling = { start: 0, action: 'aid-0', workshop: { ...shop, kind: 'aid' } };
  ctx.time = 0.49;
  workers = frame();
  expect(workers.get(shop)?.task).toBe(1);
  expect(workers.get(other)?.task).toBeLessThan(1);
  ctx.time = 1.2;
  h.workshops.push(shop.id);
  for (let i = 0; i < 60; i++) workers = frame();
  expect(workers.get(shop)?.task).toBeCloseTo(0.22);
  h.aided.push(shop.id);
  for (let i = 0; i < 60; i++) workers = frame();
  expect(workers.get(shop)?.task).toBeCloseTo(0.88);
  expect(workers.get(shop)?.bend).toBeGreaterThan(0);
  island.workshops[0] = { ...shop };
  expect(frame().get(island.workshops[0])?.phase).toBe(p.phase);
  hero.x += 200;
  expect(frame().size).toBe(0);
});

it('approaches the open counter on foot, returns on cancel and respects obstacles', () => {
  const { hero, frame, terrain, grid, ctx, island } = setup();
  terrain.heightAt = () => 4;
  island.allow = () => true;
  const shop = { ...hero, yaw: 0, size: 1, id: 0 };
  island.workshops.push(shop);
  const home = frame().get(shop)!;
  function settle() {
    for (let i = 0; i < 90; i++) frame();
    return Math.abs(frame().get(shop)!.x - hero.x);
  }
  ctx.customerAt = shop;
  expect(settle()).toBeCloseTo(0.88);
  ctx.customerAt = undefined;
  expect(settle()).toBeCloseTo(Math.abs(home.x - hero.x));
  grid.add('stone', hero.x + Math.sign(home.x - hero.x) * 1.02, hero.z, 0.1, 5);
  ctx.customerAt = shop;
  expect(settle()).toBeGreaterThan(1.45);
});
