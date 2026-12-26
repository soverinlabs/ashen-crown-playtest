import { expect, it } from 'vitest';
import { Vector3, BoxGeometry, Mesh } from 'three/webgpu';
import { gateHalf, guardTrail, Solids } from '../src/frontier/ride/solids';
import { vessel } from '../src/frontier/world/ferries';
import { canReadKitchenCopy } from '../src/frontier/flow/kitchenCopy';
import { kitchenSolids } from '../src/frontier/world/kitchen';
import { wagon } from '../src/frontier/world/handcart';
import type { Terrain } from '../src/frontier/types';

const street = () => new Solids({ heightAt: () => 0 } as Terrain);
it('keeps the flour clear of both grips and wheels on the contested kitchen cart', () => {
  const { body } = wagon(false, false, true);
  const sack = body.getObjectByName('KitchenExposedStock');
  expect(sack).toBeInstanceOf(Mesh);
  expect(body.children.filter(child => child !== sack)).toHaveLength(2);
  let top = 0,
    width = 0,
    depth = 0;
  for (const part of [body, sack as Mesh]) {
    const points = part.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const y = points.getY(i) + part.position.y;
      if (y < 0.83) continue;
      top = Math.max(top, y);
      width = Math.max(width, Math.abs(points.getX(i) + part.position.x));
      depth = Math.max(depth, Math.abs(points.getZ(i) + part.position.z));
    }
  }
  expect(top).toBeGreaterThan(1);
  expect(top).toBeLessThan(1.13);
  expect(width).toBeLessThan(0.46);
  expect(depth).toBeLessThan(0.6375);
});
it('matches the full metre roof raster through rotated, overlapping and negative grid edges', () => {
  const grid = street();
  const raster = new Map<string, number>();
  for (const [x, z, w, d, top, yaw] of [
    [-8, -3, 2, 3, 6, 0],
    [0, 0, 6, 6, 4, Math.PI / 2],
    [-5.99, 6.01, 5, 1, 9, -0.59],
    [6.001, -6.001, 1.3, 3.6, 8, Math.PI / 4],
    [6, -6, 0.14, 0.36, 12, 0.37],
  ]) {
    grid.cover(x, z, w, d, top, yaw);
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const dx = Math.abs(w * c) + Math.abs(d * s),
      dz = Math.abs(w * s) + Math.abs(d * c);
    const pad = (Math.abs(c) + Math.abs(s)) / 2;
    for (let i = Math.floor(x - dx); i <= x + dx; i++)
      for (let j = Math.floor(z - dz); j <= z + dz; j++) {
        const u = i + 0.5 - x,
          v = j + 0.5 - z;
        if (Math.abs(u * c - v * s) > w + pad || Math.abs(u * s + v * c) > d + pad) continue;
        const cell = i + ',' + j;
        raster.set(cell, Math.max(top, raster.get(cell) ?? -Infinity));
      }
  }
  for (let i = -14; i <= 14; i++)
    for (let j = -14; j <= 14; j++) {
      const expected = raster.get(i + ',' + j) ?? -Infinity;
      expect(grid.roofAt(i, j)).toBe(expected);
      expect(grid.roofAt(i + 0.999, j + 0.999)).toBe(expected);
    }
});

it('keeps the camera above a roof without blocking the passage underneath', () => {
  const grid = street();
  grid.roof(new Mesh(new BoxGeometry(6, 1, 4).translate(-13, 10, 4)));
  expect(grid.roofAt(-13, 4)).toBe(10.5);
  expect(grid.roofAt(-7, 4)).toBe(-Infinity);
  expect(grid.cameraFloor(-13, 4, 5)).toBeGreaterThan(11);
  expect(grid.cameraFloor(-10, 4, 5)).toBeGreaterThan(11);
  expect(grid.cameraFloor(-7, 4, 5)).toBeGreaterThan(5);
  expect(grid.cameraFloor(0, 4, 5)).toBe(5);
  expect(grid.cameraFloor(-13, 4, 30)).toBe(30);
  expect(grid.free(-13, 4, 0.65, 0)).toBe(true);
});

it('takes the tallest roof and nearest boundary across district seams', () => {
  const grid = street();
  const district = (grid.outside = street());
  district.cover(0, 0, 1, 1, 11);
  grid.cover(0, 0, 1, 1, 4);
  expect(grid.roofAt(0, 0)).toBe(11);
  expect(grid.cameraFloor(0, 0, 7)).toBeCloseTo(12.4);
  expect(grid.obstruction(0, 0, 1.2, 5)).toBeGreaterThan(0.5);
  const near = district.add('stone', 0, 0.2, 0.05, 6);
  const far = grid.add('stone', 0, 0.45, 0.05, 6);
  expect(grid.nearest(0, 0, 0.65)).toBe(near);
  expect(grid.nearest(0, 0.4, 0.65)).toBe(far);
});

it.each([0.32, 0.65])('stops at an unindexed thin wall and backs away cleanly (radius %s)', (r) => {
  const grid = street();
  grid.walls(new Mesh(new BoxGeometry(6, 5, 0.08).translate(0, 2.5, 0).toNonIndexed()));
  const p = new Vector3(0, 0, -4);
  grid.move(p, 0, 10, r, 0);
  expect(p.z).toBeLessThanOrEqual(-r - 0.08);
  expect(p.z).toBeGreaterThan(-r - 0.25);
  expect(grid.move(p, Math.PI, 2, r, 0)).toBeCloseTo(2);
});

it('keeps the mare clear while riding, turning and backing against walls', () => {
  const grid = street();
  grid.add('stone', -5, 4, 0.05, 6, 5, 4);
  const p = (grid.player = new Vector3());
  grid.move(p, 0, 12, 0.65, 0);
  expect(p.z).toBeLessThanOrEqual(4 - 1.62 - 0.05);
  expect(p.z).toBeGreaterThan(2);
  expect(grid.move(p, Math.PI, 2, 0.65, 0)).toBeCloseTo(2);
  p.set(0, 0, 3.18);
  expect(grid.canTurn(p, Math.PI / 2, 0, 0)).toBe(false);
  expect(grid.canTurn(p, Math.PI / 2, Math.PI, 0)).toBe(false);
  expect(grid.move(p, Math.PI / 2, 2, 0.65, 0)).toBeCloseTo(2);
  expect(grid.canTurn(p, 0, Math.PI / 2, 0)).toBe(true);
  p.z = 2.7;
  expect(grid.canTurn(p, 0, Math.PI / 2, 0)).toBe(true);
  expect(grid.move(p, Math.PI, 1, 0.65, 0)).toBeCloseTo(1);
});

for (const kind of ['civilians', 'soldiers'] as const)
  it('blocks galloping through ' + kind + ' without trapping a player after contact', () => {
    const grid = street(),
      rider = (grid.player = new Vector3(0, 0, -3)),
      person = new Vector3();
    grid[kind].push(person);
    grid.move(rider, 0, 7, 0.65, 0);
    expect(rider.z).toBeLessThanOrEqual(-1);
    person.z = rider.z + 0.3;
    expect(grid.move(rider, Math.PI, 1, 0.65, 0)).toBeCloseTo(1);
    grid[kind].length = 0;
    expect(grid.move(rider, 0, 6, 0.65, 0)).toBeCloseTo(6);
  });
it('allows rolling roads but stops horses before steep slopes and walkers before cliffs', () => {
  const travel = (grade: number, r: number) => {
    const grid = new Solids({
      heightAt: (x: number, z: number) => 10 + z * grade,
      island: { allow: () => true },
    } as unknown as Terrain);
    return grid.move(new Vector3(700, 10, 0), 0, 2, r, 0);
  };
  expect(travel(0.12, 0.65)).toBeCloseTo(2);
  expect(travel(0.53, 0.65)).toBe(0);
  expect(travel(0.53, 0.32)).toBeCloseTo(2);
  expect(travel(0.8, 0.32)).toBe(0);
});

it('keeps the view clear beside angled eaves and preserves taller overlaps', () => {
  const grid = street();
  grid.cover(0, 0, 4, 1, 8, Math.PI / 4);
  grid.cover(0, 0, 1, 1, 5);
  expect(grid.roofAt(2, -2)).toBe(8);
  expect(grid.roofAt(0, 0)).toBe(8);
  expect(grid.roofAt(2, 2)).toBe(-Infinity);
});

it.each(['stone', 'fence'] as const)(
  'slides along diagonal %s without overriding steering',
  (kind) => {
    const grid = street();
    grid.add(kind, -8, -8, 0.1, 6, 8, 8);
    for (const r of [0.32, 0.65]) {
      const p = new Vector3(0, 0, -(0.101 + r) * Math.SQRT2);
      expect(grid.steer(p, 0)).toBe(0);
      grid.move(p, 0, 2, r, 0);
      expect(p.x).toBeCloseTo(1);
      expect(grid.free(p.x, p.z, r, 0)).toBe(true);
      expect(grid.move(p, Math.PI, 2, r, 0)).toBeCloseTo(2);
    }
  },
);

it('keeps the kitchen counter, walls and roof solid with a walkable doorstep', () => {
  const grid = street();
  kitchenSolids(grid, 0);
  expect(grid.floor(-256.54, 5.52)).toBeCloseTo(0.2);
  expect(grid.free(-262.54, 5.43, 0.32, 0)).toBe(false);
  expect(grid.free(-256.54, 5.5, 0.32, 0)).toBe(true);
  expect(grid.free(-259, 4.82, 0.32, 0)).toBe(false);
  expect(grid.roofAt(-259, 8)).toBeGreaterThanOrEqual(7.5);
  expect(grid.roofAt(-259, 4.8)).toBeGreaterThan(2.5);
  for (const [x, z, yaw] of [
    [-256.54, 3, 0],
    [-259, 14, Math.PI],
    [-265, 8, Math.PI / 2],
    [-253, 8, -Math.PI / 2],
  ]) {
    const player = new Vector3(x, 0, z);
    grid.move(player, yaw, 6, 0.35, 0);
    expect(player.x < -262.7 || player.x > -255.3 || player.z < 6 || player.z > 11).toBe(true);
  }
});

it('batches each opening crew into one hull with an independently moving sail', () => {
  for (const length of [5.6, 4.4]) {
    const { boat, sail } = vessel(length, 0xb82d1c);
    expect(boat.children).toHaveLength(1);
    expect(sail.parent).toBe(boat);
    for (const { geometry } of [boat, sail]) {
      const positions = geometry.getAttribute('position');
      expect(geometry.getAttribute('color').count).toBe(positions.count);
      expect(positions.array.every(Number.isFinite)).toBe(true);
      expect(geometry.index?.array.every((i) => i < positions.count)).toBe(true);
    }
  }
});

it('a summons cannot send the riderless horse through civilians or soldiers', () => {
  for (const kind of ['civilians', 'soldiers'] as const) {
    const grid = street();
    const horse = new Vector3(-3, 0, 0);
    grid[kind].push(new Vector3());
    grid.move(horse, Math.PI / 2, 6, 0.65, 0, undefined, false);
    expect(horse.x).toBeLessThanOrEqual(-1);
    expect(horse.x).toBeGreaterThan(-1.18);
  }
});

it('checks the full opening approach while preserving normal mount reach', () => {
  const grid = street();
  const player = new Vector3(-5.5, 0, 0);
  const mare = new Vector3();
  expect(grid.canMount(player, mare)).toBe(false);
  expect(grid.canMount(player, mare, 5.5)).toBe(true);
  grid.add('stone', -3.025, -2, 0.05, 3, -3.025, 2);
  expect(grid.canMount(player, mare, 5.5)).toBe(false);
});

it('the saddle approach checks the offset stirrup and both directions', () => {
  const grid = street();
  const player = new Vector3(0, 0, 2.6);
  const horse = new Vector3();
  const stirrup = new Vector3(0.76, 0, 0);
  const post = grid.add('stone', 0.58, 0.6, 0.07, 2);
  expect(grid.canMount(player, horse)).toBe(true);
  expect(grid.canTransfer(player, stirrup, horse)).toBe(false);
  post.active = false;
  expect(grid.canTransfer(player, stirrup, horse)).toBe(true);
  grid.civilians.push(new Vector3(1.38, 0, 0));
  expect(grid.canTransfer(horse, stirrup, new Vector3(1.38, 0, 0))).toBe(false);
  expect(horse.length()).toBe(0);
  expect(player.z).toBe(2.6);
});

it.each([false, true])(
  'steps clear of a rolling wagon without being carried (mounted %s)',
  (mounted) => {
    const radius = mounted ? 0.65 : 0.32;
    for (const start of [0, 0.35, -0.35]) {
      for (const wall of [0, 1, -1]) {
        const grid = street();
        const hero = (grid.player = new Vector3(0, 0, start));
        const contacts = Array.from({ length: 8 }, () => new Vector3());
        // A forward wall catches a rider who is pushed east. A side wall forces
        // a choice of the opposite shoulder before reaching the shafts.
        grid.add('stone', 2, -4, 0.05, 6, 2, 4);
        if (wall) grid.add('stone', -4, wall * 1.35, 0.05, 6, 4, wall * 1.35);
        let closest = Infinity;
        let longestStep = 0;
        for (let frame = 0; frame <= 180; frame++) {
          const previous = hero.z;
          grid.civilians.length = 0;
          grid.wagon(new Vector3(-3 + frame / 30, 0, 0), contacts, mounted);
          longestStep = Math.max(longestStep, Math.abs(hero.z - previous));
          for (const c of contacts) closest = Math.min(closest, hero.distanceTo(c));
        }
        expect(closest).toBeGreaterThanOrEqual(radius + 0.35);
        expect(longestStep).toBeLessThan(0.08);
        expect(hero.x).toBeCloseTo(0);
        if (wall) expect(Math.sign(hero.z)).toBe(-wall);
        expect(grid.move(hero, hero.z > 0 ? Math.PI : 0, 1, radius, 0)).toBeCloseTo(1);
      }
    }
  },
);

it('lets the prison cart pass without taking Veyra through the checkpoint', () => {
  for (const mounted of [false, true]) {
    const grid = street();
    const hero = (grid.player = new Vector3(-249, 0, 0.35));
    const contacts = Array.from({ length: 8 }, () => new Vector3());
    grid.add('stone', -235, -1.55, 0.67, 1.6);
    const rail = grid.add('stone', -230, gateHalf, 0.12, 1.6, -230, -gateHalf);
    for (let frame = 0; frame < 36 * 60; frame++) {
      const t = frame / 60;
      rail.active = t < 10.73 || t > 15.27;
      grid.civilians.length = 0;
      grid.wagon(new Vector3(-252 + t * 1.76, 0, 0), contacts, mounted);
    }
    expect(hero.x).toBeCloseTo(-249);
    expect(hero.z).toBeGreaterThan(1);
    expect(hero.z).toBeLessThan(1.4);
  }
});

it('does not push someone standing clear of a parked wagon’s rear wheels', () => {
  const grid = street();
  const hero = (grid.player = new Vector3(-1.1, 0, 0));
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  grid.wagon(new Vector3(), contacts, false);
  expect(hero.z).toBe(0);
});

it.each([-1, 1])('walks around the rear wheel without pinning the player (side %s)', (side) => {
  const grid = street();
  const hero = (grid.player = new Vector3(-0.859, 0, side * 0.873));
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  for (let i = 0; i < 20; i++) {
    grid.civilians.length = 0;
    grid.move(hero, Math.PI / 2, 0.042, 0.32, 0);
    grid.wagon(new Vector3(), contacts, false);
    for (const contact of contacts) expect(hero.distanceTo(contact)).toBeGreaterThanOrEqual(0.67);
  }
  expect(hero.x).toBeGreaterThan(-0.18);
  expect(hero.z * side).toBeGreaterThan(1);
});

it('eases a walker out of a parked rear corner without throwing them sideways', () => {
  const grid = street();
  const hero = (grid.player = new Vector3(-255.08, 0, 2.003));
  const start = hero.clone();
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  grid.wagon(new Vector3(-254, 0, 1.8), contacts, false);
  expect(hero.distanceTo(start)).toBeLessThan(0.04);
  expect(hero.distanceTo(contacts[1])).toBeGreaterThanOrEqual(0.67);
});

it.each([false, true])('clears both escorts and the puller at the gate (mounted %s)', (mounted) => {
  for (const x of [-247.0894, -230]) {
    const grid = street();
    const hero = (grid.player = new Vector3(x, 0, 0));
    const contacts = Array.from({ length: 8 }, () => new Vector3());
    for (const z of [-gateHalf, gateHalf]) grid.add('stone', -230, z, 0.15, 1.6);
    grid.add('person', -229, 1.7, 0.26, 1.7);
    let closest = Infinity;
    // At the gate enter just after it opens, while the puller still has space.
    for (let frame = x === -230 ? 656 : 0; frame <= 16 * 60; frame++) {
      const axle = -252 + (frame * 1.76) / 60;
      grid.civilians.length = 0;
      grid.civilians.push(new Vector3(axle + 1.35, 0, 0));
      grid.wagon(new Vector3(axle, 0, 0), contacts, mounted);
      for (const trail of guardTrail) grid.civilians.push(new Vector3(axle - trail, 0, 0));
      for (const p of grid.civilians) closest = Math.min(closest, hero.distanceTo(p));
    }
    expect(closest).toBeGreaterThanOrEqual(mounted ? 1 : 0.67);
    expect(hero.x).toBeCloseTo(x);
  }
});

it.each([false, true])(
  'clears the supply driver during the lateral turn (mounted %s)',
  (mounted) => {
    const grid = street();
    const hero = (grid.player = new Vector3(-236.35, 0, 0.47));
    const contacts = Array.from({ length: 8 }, () => new Vector3());
    let closest = Infinity;
    let longestStep = 0;
    for (let frame = 0; frame <= 240; frame++) {
      const t = frame / 60;
      const u = Math.min(1, t / 2.3);
      const x = -235 + Math.max(0, t - 2.3) * 2;
      const z = -1.55 + 2.02 * u * u * (3 - 2 * u);
      const old = hero.z;
      grid.civilians.length = 0;
      grid.supplyDriver(new Vector3(x - 1.35, 0, z), mounted, t <= 2.3);
      grid.wagon(new Vector3(x, 0, z), contacts, mounted);
      for (const p of grid.civilians) closest = Math.min(closest, hero.distanceTo(p));
      longestStep = Math.max(longestStep, Math.abs(hero.z - old));
    }
    expect(closest).toBeGreaterThanOrEqual(mounted ? 1 : 0.67);
    expect(longestStep).toBeLessThan(0.08);
  },
);

it.each(['trunk', 'pine'] as const)(
  'keeps riding, backing and camera clear of a streamed %s',
  (kind) => {
    const grid = street();
    const district = (grid.outside = street());
    const tree = district.add(kind, 0, 4, 0.26, 9);
    const p = (grid.player = new Vector3());
    grid.move(p, 0, 10, 0.65, 0);
    expect(p.z).toBeLessThanOrEqual(4 - 1.62 - 0.26);
    expect(grid.move(p, Math.PI, 1, 0.65, 0)).toBeCloseTo(1);
    p.z = 2.66;
    expect(grid.canTurn(p, Math.PI / 2, 0, 0)).toBe(false);
    expect(grid.canTurn(p, Math.PI / 2, Math.PI, 0)).toBe(false);
    const edge = grid.obstruction(2, 4, 1, 2);
    expect(edge).toBeGreaterThan(0);
    expect(grid.obstruction(0, 4, 1, 2)).toBeGreaterThan(edge);
    expect(grid.obstruction(3, 4, 1, 2)).toBe(0);
    expect(grid.obstruction(0, 4, 1, 9)).toBe(0);
    tree.active = false;
    expect(grid.obstruction(0, 4, 1, 2)).toBe(0);
    expect(grid.canTurn(p, Math.PI / 2, 0, 0)).toBe(true);
    expect(grid.move(p, 0, 4, 0.65, 0)).toBeCloseTo(4);
  },
);

it.each([1, -1])('keeps the moving mare clear of the wagon and permits a retreat (%i)', (sign) => {
  const grid = street();
  const p = (grid.player = new Vector3());
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  grid.wagon(new Vector3(4 * sign, 0, 0), contacts, true);
  grid.move(p, (sign * Math.PI) / 2, 5, 0.65, 0);
  const end = new Vector3(p.x + sign * 1.13, 0, p.z);
  expect(Math.min(...contacts.map((q) => q.distanceTo(end)))).toBeGreaterThanOrEqual(0.84);
  expect(grid.move(p, (-sign * Math.PI) / 2, 0.6, 0.65, 0)).toBeCloseTo(0.6);
});
it('the mare can turn away from a guard beside the reins but cannot sweep through him', () => {
  const grid = street();
  const p = (grid.player = new Vector3());
  grid.soldiers.push(new Vector3(1.35, 0, 0.55));
  expect(grid.canTurn(p, Math.PI / 2, 0, 0)).toBe(false);
  expect(grid.canTurn(p, Math.PI / 2, Math.PI, 0)).toBe(true);
});

it.each([30, 60, 120])(
  'glances around the kitchen brazier on a diagonal approach at %i Hz',
  (hz) => {
    for (const side of [1, -1]) {
      const grid = street();
      grid.add('stone', -261, 4, 0.5, 1);
      if (side === 1) grid.add('stone', -260, 4.13, 0.38, 1.6, -258.65, 4.13);
      const hero = (grid.player = new Vector3(-261 - side * 0.0838609441, 0, 3.1839459084));
      for (let i = 0; i < hz; i++) {
        const distance = grid.move(hero, side * 0.77962131, 2.52 / hz, 0.32, 0);
        expect(distance).toBeLessThanOrEqual(2.52 / hz + 0.000001);
        expect(Math.hypot(hero.x + 261, hero.z - 4)).toBeGreaterThanOrEqual(0.82);
        expect(grid.free(hero.x, hero.z, 0.32, 0)).toBe(true);
      }
      expect((hero.x + 261) * side).toBeGreaterThan(1.25);
      if (side === 1) expect(canReadKitchenCopy(-256.54 - hero.x, 6.067 - hero.z)).toBe(true);
    }
  },
);

it('does not send Veyra across a stationary cart when Marcus blocks the rear corner', () => {
  const grid = street();
  const cart = new Vector3(-254, 0, 1.8);
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  const hero = (grid.player = new Vector3(-255.060854, 0, 2.310196));
  const before = hero.clone();
  const friend = new Vector3(-255.1, 0, 2.98);
  grid.civilians.push(friend);
  grid.wagon(cart, contacts, false);
  expect(hero.distanceTo(before)).toBeLessThan(0.08);
  expect(hero.distanceTo(friend)).toBeGreaterThanOrEqual(0.67);
  for (const wheel of contacts) expect(hero.distanceTo(wheel)).toBeGreaterThanOrEqual(0.67);
});

it.each([-1, 1])(
  'preserves the rear wheel contact when a bystander blocks axial retreat (%s)',
  (side) => {
    const grid = street();
    const contacts = Array.from({ length: 8 }, () => new Vector3());
    const hero = (grid.player = new Vector3(-255.041, 0, 1.8 - side * 0.00253));
    const friend = new Vector3(-255.25, 0, 1.8 + side * 0.611538);
    const before = hero.clone();
    grid.civilians.push(friend);
    grid.move(
      hero,
      Math.atan2(hero.x - friend.x, hero.z - friend.z),
      0.671 - hero.distanceTo(friend),
      0.32,
      0,
    );
    grid.wagon(new Vector3(-254, 0, 1.8), contacts, false);
    expect(hero.distanceTo(before)).toBeLessThan(0.06);
    expect(hero.distanceTo(friend)).toBeGreaterThanOrEqual(0.67);
    for (const wheel of contacts) expect(hero.distanceTo(wheel)).toBeGreaterThanOrEqual(0.67);
  },
);
it.each([1, -1])('stays outside the same wheel when pinned against the pay escort (%i)', (side) => {
  const grid = street();
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  const hero = (grid.player = new Vector3(-253.6, 0, 1.8 + side));
  const guard = new Vector3(-253.1, 0, 1.8 + 1.45 * side);
  grid.civilians.push(guard);
  const before = hero.clone();
  grid.wagon(new Vector3(-254, 0, 1.8), contacts, false);
  expect(hero.distanceTo(before)).toBeLessThan(0.04);
  expect(hero.distanceTo(guard)).toBeGreaterThanOrEqual(0.67);
  for (const point of contacts) expect(hero.distanceTo(point)).toBeGreaterThanOrEqual(0.67);
});
