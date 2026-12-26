import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Group, Scene, Vector3 } from 'three/webgpu';
import { it, expect, vi } from 'vitest';
import { Island, lots, settlements } from '../src/frontier/world/island';
import { Solids } from '../src/frontier/ride/solids';
import { SimBridge } from '../src/frontier/sim';
import { valleyGrid, windmills, metres } from '../src/frontier/world/valley';
import { SCALE, type FrontierContext } from '../src/frontier/types';
import { arrivals, shopReachable } from '../src/frontier/flow/arrival';

it('a wall blocks a counter without taking priority over a reachable stall', () => {
  const grid = new Solids({ heightAt: () => 0 });
  const ctx = {
    terrain: { solids: grid },
    commander: { position: new Vector3() },
  } as FrontierContext;
  const shops = [
    { id: 'trade-1', kind: 'shop', x: 0, z: 0.34, name: 'Baker' },
    { id: 'trade-5', kind: 'shop', x: 0.4, z: 0, name: 'Kitchen' },
  ] as const;
  const approach = arrivals([...shops], (site) =>
    shopReachable(ctx, { x: site.x * SCALE, z: site.z * SCALE }),
  );
  const check = () => approach({ x: 0, z: 0 }, 0.05, true, false, true, false, true)?.place.id;
  grid.add('person', 0, 1, 0.3, 1.9);
  expect(check()).toBe('trade-1');
  grid.add('stone', -1, 0.83, 0.05, 3, 1, 0.83);
  expect(check()).toBe('trade-5');
  grid.outside = new Solids(grid.terrain);
  grid.outside.add('stone', 1, -1, 0.1, 4, 1, 1);
  expect(check()).toBeUndefined();
});

it('keeps an accessible approach to the real street shops and workshop thresholds', async () => {
  vi.stubGlobal('document', { createElement: () => ({}) });
  try {
    const { towns } = await import('../src/frontier/world/towns');
    const { quarter } = await import('../src/frontier/world/ardea');
    const { witness } = await import('../src/frontier/world/witness');
    const data = gunzipSync(readFileSync('src/frontier/world/island.bin'));
    const field = new Island(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
    const sim = new SimBridge(17, true, true);
    const { year } = sim;
    const { floor: ground } = valleyGrid(
      field,
      [...year.seats, ...year.villages].map(metres).concat(windmills),
      year.ashen?.barrows.map(metres) ?? [],
    );
    const terrain = { heightAt: ground, island: field };
    const solids = new Solids(terrain);
    const position = new Vector3();
    const ctx = {
      sim,
      scene: new Scene(),
      frame: () => () => {},
      commander: { position },
      terrain: { ...terrain, solids },
      toWorld(p: { x: number; z: number }, l = 0, out = new Vector3()) {
        const x = p.x * SCALE,
          z = p.z * SCALE;
        return out.set(x, ground(x, z) + l, z);
      },
    } as unknown as FrontierContext;
    towns(ctx, witness(ctx), new Group());
    quarter(ctx);
    expect(ctx.shops?.length).toBeGreaterThan(100);
    expect(ctx.shops?.some((s) => s.counterYaw !== undefined)).toBe(true);
    const blocked = [];
    for (const shop of ctx.shops!) {
      const door = ctx.toWorld(shop);
      let available = false;
      for (let i = 0; i < 32; i++) {
        position.set(
          door.x + 1.7 * Math.sin((i * Math.PI) / 16),
          0,
          door.z + 1.7 * Math.cos((i * Math.PI) / 16),
        );
        if (solids.free(position.x, position.z, 0.32, 0) && shopReachable(ctx, door)) {
          available = true;
          break;
        }
      }
      if (!available) blocked.push(shop.id);
    }
    expect(blocked).toEqual([]);
    // The merchant lane must admit a rider in both directions, clear a full-width
    // load at the stone posts and keep the rear sawmill counter accessible.
    const lane = [
      [-221.1, 2],
      [-221.1, 15.5],
      [-223, 16.4],
      [-230.75, 16.4],
    ];
    solids.player = position;
    // Leave room for the mare to turn clear of the shafts and hitch from both
    // ends of the approach. The two closest lines used to cross the shafts.
    const { payrollScene } = await import('../src/frontier/world/payroll');
    const { routeCargo } = await import('../src/frontier/world/route-cargo');
    const { newPayroll, warehouseLoad, witnessPost, yardTurn } = await import('../src/sim/payroll');
    const { newRoute, stepRoute } = await import('../src/sim/route-operation');
    const draw = payrollScene(ctx);
    const cargo = routeCargo(ctx);
    ctx.commander.mounted = true;
    for (const [x, z] of [
      [-231.177, 16.059],
      [-230.7, 16.4],
      [-230.15, 16.75],
      [-230.2, 16.7],
      [-229.3, 16.75],
    ]) {
      const payroll = newPayroll('barricade');
      payroll.load = 'evidence';
      payroll.caseOwner = 'player';
      const load = newRoute(payroll);
      position.set(-221.1, ground(-221.1, 16.95), 16.95);
      solids.civilians.length = 0;
      draw(payroll, 0);
      cargo(load, 0);
      expect(solids.nearest(warehouseLoad.x, warehouseLoad.z, 0.2)?.kind).toBe('crate');
      const heading = Math.atan2(x - position.x, z - position.z);
      const distance = Math.hypot(x - position.x, z - position.z);
      const travelled = solids.move(position, heading, distance, 0.65, 0);
      if (x < -230.2) {
        expect(travelled).toBeLessThan(distance);
        expect(position.x).toBeGreaterThan(x);
        continue;
      }
      expect(travelled).toBeCloseTo(distance, 5);
      expect(solids.canTurn(position, heading, Math.PI / 2, 0)).toBe(true);
      ctx.commander.heading = Math.PI / 2;
      stepRoute(load, position, 1, 'KeyE', cargo.clear);
      expect(load.carrying).toBe(true);
      for (let i = 0; position.x < -221.101; i++) {
        solids.civilians.length = 0;
        draw(payroll, i === 0 ? 1 : 1 / 60, load.loaded);
        cargo(load, 1 / 60);
        const step = Math.min(4.5 / 60, -221.1 - position.x);
        expect(
          solids.move(position, Math.PI / 2, step, 0.65, 0),
          'hitch ' + x + ',' + z + ' at ' + position.x,
        ).toBeCloseTo(step, 5);
        stepRoute(load, position, 1 / 60, undefined, cargo.clear);
      }
      expect(load.carrying).toBe(true);
      expect(load.cargo.x).toBeGreaterThan(-225);
    }
    // Both recorded warehouse exits need a full, solid turn with the cast present.
    // The north-facing mare first backs one short step away from the loading wall.
    for (const [x, z, facing, back, reverse = 0] of [
      [-230.343, 16.21, -3.296, 0.3],
      [-230.477, 17.327, Math.PI / 2, 0],
      [-230.644, 17.416, -2.182, 0], // A17 Reserve immediately after Tomas vouched
      [-230.616, 17.424, -2.109, 0],
      [-230.616, 17.424, -2.109, 0, 1.69], // Actual A18 reload before the turn
      [-230.065, 17.27, -2.113, 0],
      [-230.666, 17.401, -2.219, 0], // same lane after backing out of the wall
    ]) {
      const payroll = newPayroll();
      payroll.load = 'evidence';
      payroll.caseOwner = back ? 'player' : 'tomas';
      if (!back) payroll.tomas = { ...witnessPost };
      expect(solids.free(witnessPost.x, witnessPost.z, 0.32, 0)).toBe(true);
      expect(solids.free(warehouseLoad.x + 1.15, warehouseLoad.z + 5.67, 0.32, 0)).toBe(true);
      payroll.booked = !!back;
      payroll.readCase = true;
      payroll.covered = !back;
      const load = newRoute(payroll);
      position.set(x, ground(x, z), z);
      ctx.commander.heading = facing;
      solids.civilians.length = 0;
      stepRoute(load, position, 1, 'KeyE', cargo.clear);
      expect(load.carrying).toBe(true);
      payroll.freed = payroll.informed = true;
      // Leave the merchant and Marcus at the end of their refusal, not its first frame.
      for (let i = 0; i < 4; i++) {
        solids.civilians.length = 0;
        draw(payroll, 1, true, back ? null : 'tomas');
      }
      cargo(load, 1 / 60);
      if (back) expect(solids.move(position, facing + Math.PI, back, 0.65, 0)).toBeCloseTo(back);
      if (reverse) {
        for (let i = 0; i < 60; i++) {
          solids.move(position, facing + Math.PI, reverse / 60, 0.65, 0);
          stepRoute(load, position, 1 / 60, undefined, cargo.clear);
          solids.civilians.length = 0;
          draw(payroll, 1 / 60, true, 'tomas');
          cargo(load, 1 / 60);
        }
        expect(position.z).toBeCloseTo(18.29, 1);
      }
      const goal = reverse
        ? Math.atan2(yardTurn.x - position.x, yardTurn.z - position.z)
        : load.heading;
      const turn = Math.atan2(Math.sin(goal - facing), Math.cos(goal - facing));
      for (let j = 0; j < 60; j++) {
        const from = facing + (turn * j) / 60;
        expect(
          solids.canTurn(position, from, from + turn / 60, 0),
          'from ' + from + ' at ' + JSON.stringify(position),
        ).toBe(true);
      }
      expect(solids.move(position, goal, 4, 0.65, 0)).toBeGreaterThan(3.7);
    }
    solids.civilians.length = 0;
    for (const route of [lane, lane.slice().reverse()]) {
      position.set(route[0][0], 0, route[0][1]);
      for (const [x, z] of route.slice(1)) {
        const dx = x - position.x,
          dz = z - position.z;
        const distance = Math.hypot(dx, dz);
        expect(solids.move(position, Math.atan2(dx, dz), distance, 0.65, 0)).toBeCloseTo(
          distance,
          5,
        );
      }
    }
    for (const x of [-222.2, -221.1, -220]) {
      for (let z = 2; z <= 15.5; z += 0.25) {
        expect(solids.nearest(x, z, 1.04, 0), 'cart clearance ' + x + ',' + z).toBeFalsy();
      }
      for (const direction of [-1, 1]) {
        position.set(x, 0, direction === 1 ? 2 : 15.5);
        expect(solids.move(position, direction === 1 ? 0 : Math.PI, 13.5, 0.65, 0)).toBeCloseTo(
          13.5,
          5,
        );
      }
    }
    for (const side of [-1, 1]) expect(solids.free(-221.1 + side * 2.75, 5.5, 0.32, 0)).toBe(false);
    expect(ctx.shops?.filter((s) => s.id === 'trade-6')).toHaveLength(2);
    // The barracks equipment is solid. Both stair shoulders and the centre
    // still admit a horse as far as the closed inner leaves.
    for (const z of [-6.4, 6.4]) expect(solids.free(-284, z, 0.32, 0)).toBe(false);
    for (const z of [-1.8, 0, 1.8]) {
      position.set(-278, 0, z);
      expect(solids.move(position, -Math.PI / 2, 16, 0.65, 0)).toBeCloseTo(16, 5);
      expect(solids.free(-297, z, 0.65, 0)).toBe(false);
    }
    // A dismounted visitor can walk up to the sill beside the grain sacks.
    const towardMill = Math.PI * 0.36;
    position.set(
      windmills[0].x - Math.sin(towardMill) * 9,
      0,
      windmills[0].z - Math.cos(towardMill) * 9,
    );
    const approach = position.clone();
    expect(solids.move(position, towardMill, 2.55, 0.65, 0)).toBeCloseTo(2.55, 5);
    position.copy(approach);
    expect(solids.move(position, towardMill, 3.96, 0.32, 0)).toBeCloseTo(3.96, 5);
    const sillX = windmills[0].x - Math.sin(towardMill) * 4.68;
    const sillZ = windmills[0].z - Math.cos(towardMill) * 4.68;
    const rise = solids.floor(sillX, sillZ) - ground(sillX, sillZ);
    expect(rise).toBeGreaterThan(0.1);
    expect(rise).toBeLessThan(0.25);
    let workshops = 0;
    for (const site of settlements) {
      for (const b of lots(field, site, ground)) {
        if (b.trade === undefined) continue;
        const { u, v, yaw, size } = b,
          c = Math.cos(yaw),
          s = Math.sin(yaw);
        const door = { x: u + 5 * size * s, z: v + 5 * size * c };
        const x = u + 3.58 * size * s,
          z = v + 3.58 * size * c;
        const walls = new Solids(terrain);
        solids.outside = walls;
        walls.add(
          'stone',
          x - 4 * size * c,
          z + 4 * size * s,
          0.1,
          11,
          x + 4 * size * c,
          z - 4 * size * s,
        );
        position.set(door.x + s, 0, door.z + c);
        expect(shopReachable(ctx, door)).toBe(true);
        position.set(x - 0.5 * s, 0, z - 0.5 * c);
        expect(shopReachable(ctx, door)).toBe(false);
        workshops++;
      }
    }
    expect(workshops).toBeGreaterThan(800);
  } finally {
    vi.unstubAllGlobals();
  }
});
