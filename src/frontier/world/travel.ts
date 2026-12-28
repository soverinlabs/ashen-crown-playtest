import { cityWalks } from './ardea';
import { localDress, safeGround, walkable } from './footpaths';
import { Color, Vector3, type Frustum, type Matrix4 } from 'three/webgpu';
import { habitat, settlements, streamTile, tile, type Island } from './island';
import { dice, smooth } from './paint';
import type { FrontierContext } from '../types';

// Test one footpoint per actor. Expand each camera plane by enough for a
// loaded walker, then include the part of a shadow travelling into that plane.
// Capping the sum at the old all-directions radius retains the broad rejection.
export function crowdFrustum(
  view: Frustum,
  projection: Matrix4,
  camera: FrontierContext['camera'],
  sun: Vector3,
) {
  camera.updateMatrixWorld();
  projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  view.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
  const reach = Math.max(10, 3 / Math.max(0.1, sun.y));
  for (const plane of view.planes) {
    const sweep = Math.max(0, -plane.normal.dot(sun)) * reach;
    plane.constant += Math.min(reach, 4 + sweep);
  }
}

export const crowdLimit = 144;
export const residentsPerSite = (span: number) => (span >= 10 ? span * span * 2 : span * 6);
export function paths(field: Island, seed: number) {
  const random = dice(seed);
  const lanes = [];
  for (const { x, z, span, lanes: streets } of settlements) {
    const close = streets.filter(
      (l) => Math.hypot(l.x + l.dx / 2 - x, l.z + l.dz / 2 - z) < span * 12 - 1.5,
    );
    for (let i = 0; i < residentsPerSite(span); i++) {
      // Deal streets without replacement before assigning a second walker.
      const slot = i % close.length,
        pick = slot + Math.floor(random() * (close.length - slot));
      const line = close[pick];
      close[pick] = close[slot];
      close[slot] = line;
      const length = Math.sqrt(line.length2),
        side = ((random() - 0.5) * 2.4) / length;
      lanes.push({
        x: line.x + line.dx * 0.5 + line.dz * side,
        z: line.z + line.dz * 0.5 - line.dx * side,
        yaw: Math.atan2(line.dx, line.dz),
        line,
        radius: length * (0.38 + random() * 0.11),
      });
    }
  }
  for (const { x, z, dx, dz, length2 } of field.routes) {
    const length = Math.sqrt(length2);
    if (length < 32) continue;
    const n = Math.ceil(length / 128);
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n,
        side = ((random() - 0.5) * 2.3) / length;
      lanes.push({
        x: x + dx * f + dz * side,
        z: z + dz * f - dx * side,
        yaw: Math.atan2(dx, dz),
        radius: (length * 0.46) / n,
      });
    }
  }
  return lanes;
}

// Pick one continuous run before drawing a lane. Crossing a fence between
// samples must not make a resident blink out and reappear on the other side.
export function trimLane(
  p: { x: number; z: number; yaw: number; radius: number },
  grid: NonNullable<FrontierContext['terrain']['solids']>,
) {
  const dx = Math.sin(p.yaw),
    dz = Math.cos(p.yaw);
  const n = Math.ceil((2 * p.radius) / 0.48);
  let first = 0,
    start = 0,
    end = -1;
  for (let i = 0; i <= n; i++) {
    const d = ((2 * i) / n - 1) * p.radius;
    if (!grid.free(p.x + dx * d, p.z + dz * d, 0.41, 0)) {
      first = i + 1;
    } else if (i - first > end - start) {
      start = first;
      end = i;
    }
  }
  if (end === n && start === 0) return true;
  const r = ((end - start) * p.radius) / n;
  if (r < 1.1) return false;
  const mid = ((start + end) / n - 1) * p.radius;
  p.x += dx * mid;
  p.z += dz * mid;
  p.radius = r;
  return true;
}

function clearance(
  contacts: readonly { x: number; z: number }[],
  hero: { x: number; z: number },
  r: number,
  x: number,
  z: number,
) {
  if ((x - hero.x) ** 2 + (z - hero.z) ** 2 < (r - 0.001) ** 2) return false;
  for (const q of contacts) if ((x - q.x) ** 2 + (z - q.z) ** 2 < 0.71 ** 2) return false;
  return true;
}

const counterSides = [-1.58, 1.58, -2.09, 2.09, -2.43, 2.43];

function freight(x: number, z: number, y: number) {
  const zone = habitat(x, z, y);
  if (zone === 'desert') return 'water' as const;
  if (zone === 'marsh' || y < 10) return 'fish' as const;
  if (zone === 'forest' || zone === 'alpine') return 'wood' as const;
  return 'grain' as const;
}

function stopTurn(rest: number, pause: number) {
  return pause > 2
    ? 0.5 * (smooth(rest / 0.78) + smooth((rest - pause + 0.78) / 0.78))
    : smooth(rest / pause);
}

export function traffic(ctx: FrontierContext, seed: number) {
  const field = ctx.terrain.island!;
  const random = dice(seed ^ 0x9757);
  const lanes = paths(field, seed);
  const start = lanes.length;
  lanes.push(...cityWalks());
  type Shop = Island['workshops'][number];
  const person = (lane: (typeof lanes)[number], i: number, random: () => number) => ({
    city: i >= start,
    ...lane,
    anchor: lane,
    phase: random() * 800,
    rate: 0.85 + random() * 0.76,
    pause: 1 + random() * 6,
    w: 0.84 + random() * 0.4,
    h: 0.88 + random() * 0.25,
    load: random(),
    dye: random(),
    shade: 0.75 + 0.55 * random(),
    brim: random(),
    pack: false,
    hat: false,
    safe: undefined as boolean | undefined,
    tint: new Color(),
    pos: new Vector3(),
    delay: 0,
    task: 0,
    glance: 0,
    step: 4.9,
    seen: false,
    shop: undefined as Shop | undefined,
    bend: 0,
    cargo: undefined as ReturnType<typeof freight> | undefined,
    carry: 0,
    homeX: 0,
    homeZ: 0,
    steps: 0,
    heading: NaN,
    response: 0,
  });
  const people = lanes.map((lane, i) => person(lane, i, random));
  const staff = new WeakMap<Shop, ReturnType<typeof person>>();
  let lastX = Infinity,
    lastZ = Infinity;
  let local: typeof people = [];
  return (
    dt: number,
    draw: (person: (typeof people)[number], yaw: number, beat: number, pace: number) => void,
  ) => {
    const raid = ctx.payrollTime !== undefined;
    const now = ctx.payrollTime ?? ctx.sim.year.tick + ctx.sim.alpha;
    const focus = field.view ?? ctx.commander.position,
      grid = field.view ? field.surveySolids : ctx.terrain.solids;
    const hero = ctx.commander.position;
    if (grid && field.view) grid.civilians.length = 0;
    if (!grid) return;
    const x = streamTile(focus.x, lastX),
      z = streamTile(focus.z, lastZ);
    if (lastX !== x || lastZ !== z) {
      lastX = x;
      lastZ = z;
      local = people.filter(
        (p) =>
          Math.abs(p.anchor.x - (x + 0.5) * tile) < 260 + p.anchor.radius &&
          Math.abs(p.anchor.z - (z + 0.5) * tile) < 260 + p.anchor.radius,
      );
      const distance = (p: (typeof people)[number]) =>
        (p.anchor.x - (x + 0.5) * tile) ** 2 + (p.anchor.z - (z + 0.5) * tile) ** 2;
      local.sort((a, b) => distance(a) - distance(b));
    }
    let count = 0;
    // Keep the actual counter worker in the crowd budget before filling side
    // streets. The survey has its own collision grid and no interactive doors.
    if (!field.view)
      for (const shop of field.workshops) {
        if ((shop.x - focus.x) ** 2 + (shop.z - focus.z) ** 2 > 115 ** 2) {
          shop.grip = undefined;
          continue;
        }
        let p = staff.get(shop);
        if (!p) {
          // Several doors can share one trading account. Keep each face stable
          // by address even when another district was visited first.
          const rng = dice(
            seed ^
              Math.imul(Math.round(shop.x * 100), 1597334677) ^
              Math.imul(Math.round(shop.z * 100), 3812015801),
          );
          p = person({ x: shop.x, z: shop.z, yaw: shop.yaw, radius: 0 }, -1, rng);
          p.shop = shop;
          const dress = localDress(shop.x, shop.z, ctx.terrain.heightAt(shop.x, shop.z));
          p.hat = p.brim < dress.hat;
          p.tint
            .setHex(dress.cloth[Math.floor(p.dye * dress.cloth.length)])
            .convertLinearToSRGB()
            .multiplyScalar(p.shade);
          staff.set(shop, p);
        }
        const c = Math.cos(shop.yaw),
          s = Math.sin(shop.yaw);
        const r = ctx.commander.mounted ? 1.34 : 0.86;
        if (
          !p.seen ||
          // Match the player capsule plus 0.35m. A wider check here makes staff
          // teleport across the counter before normal player collision engages.
          !clearance(grid.civilians, hero, ctx.commander.mounted ? 1 : 0.67, p.pos.x, p.pos.z) ||
          !grid.free(p.pos.x, p.pos.z, 0.37, 0)
        ) {
          p.seen = false;
          for (const side of counterSides) {
            const x = shop.x + c * side,
              z = shop.z - s * side;
            if (
              !clearance(grid.civilians, hero, r, x, z) ||
              !grid.free(x, z, 0.39, 0) ||
              !safeGround(ctx.terrain.heightAt, x, z)
            )
              continue;
            p.pos.set(x, ctx.terrain.heightAt(x, z), z);
            p.homeX = x;
            p.homeZ = z;
            p.seen = true;
            break;
          }
        }
        if (!p.seen) {
          shop.grip = undefined;
          continue;
        }

        const h = ctx.sim.year.household;
        const aided = h?.aided?.includes(shop.id);
        const paid = h?.workshops?.includes(shop.id);
        const action = ctx.handling?.workshop;
        const elapsed =
          action && action.id === shop.id && action.x === shop.x && action.z === shop.z
            ? ctx.time - ctx.handling!.start
            : Infinity;
        const serving = !ctx.commander.mounted && (ctx.customerAt === shop || elapsed < 0.98);
        const tx = (serving ? hero.x : p.homeX) - p.pos.x;
        const tz = (serving ? hero.z : p.homeZ) - p.pos.z;
        const distance = Math.hypot(tx, tz);
        const stride = Math.min(dt * 1.8, 0.14, distance - (serving ? 0.88 : 0));
        let walking = false;
        if (stride > 0.001 && distance < 5.5) {
          const x = p.pos.x + (tx * stride) / distance;
          const z = p.pos.z + (tz * stride) / distance;
          if (
            clearance(grid.civilians, hero, r, x, z) &&
            grid.free(x, z, 0.39, 0) &&
            safeGround(ctx.terrain.heightAt, x, z)
          ) {
            p.pos.set(x, ctx.terrain.heightAt(x, z), z);
            p.steps += stride;
            walking = true;
          }
        }
        const dx = hero.x - p.pos.x,
          dz = hero.z - p.pos.z;
        const reach = smooth(elapsed / 0.35) * smooth((0.94 - elapsed) / 0.24);
        const wave = Math.sin(now * (1.65 + p.load) + p.phase);
        const near = smooth((5.5 - Math.hypot(dx, dz)) / 2);
        const work = shop.yaw + Math.PI + 0.33 * wave;
        const target =
          walking && !serving
            ? Math.atan2(tx, tz)
            : near > 0 || serving
              ? Math.atan2(dx, dz) + 0.6 * reach
              : work;
        if (!Number.isFinite(p.heading)) p.heading = target;
        const delta = target - p.heading;
        p.heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 9));
        const blend = 1 - Math.exp(-dt * 8);
        const sort = (paid ? 0.15 : 0.42) + 0.14 * wave;
        const greet = aided ? 0.88 : paid ? 0.22 : 0.68;
        p.response += (sort + (greet - sort) * near - p.response) * blend;
        p.task = p.response + (1 - p.response) * reach;
        p.glance = 0.32 * Math.sin(target - p.heading) + 0.13 * wave;
        p.bend =
          (1 - reach) *
          ((1 - near) * 0.12 * sort + (aided ? 0.14 : 0) * near * (0.65 + 0.35 * wave));
        shop.grip ??= { x: 0, y: 0, z: 0 };
        grid.civilians.push(p.pos);
        draw(p, p.heading, p.steps * p.step, Number(walking));
        if (++count === crowdLimit) return;
      }
    for (const p of local) {
      if (p.line && !field.streets.has(p.line)) continue;
      if (p.safe === undefined) {
        const ground = ctx.terrain.heightAt;
        p.safe = walkable(ground, p) && (p.city || trimLane(p, grid));
        // Reject blocked routes before a walker can disappear into a wall mid-stride.
        if (p.city && p.safe) {
          for (let t = -p.radius; t <= p.radius; t += 0.45) {
            if (
              ctx.terrain.solids!.nearest(
                p.x + Math.sin(p.yaw) * t,
                p.z + Math.cos(p.yaw) * t,
                0.42,
              )
            ) {
              p.safe = false;
              break;
            }
          }
        }
        const dress = localDress(p.x, p.z, ground(p.x, p.z));
        p.hat = p.brim < dress.hat;
        p.pack = p.load < dress.pack;
        p.tint
          .setHex(dress.cloth[Math.floor(p.dye * dress.cloth.length)])
          .convertLinearToSRGB()
          .multiplyScalar(p.shade);
        p.rate *= dress.pace;
        if (!p.city) {
          p.pack = p.load < Math.max(0.4, dress.pack);
          if (p.pack) {
            p.cargo = freight(p.x, p.z, ground(p.x, p.z));
            p.rate *= p.cargo === 'wood' ? 0.81 : p.cargo === 'grain' ? 0.95 : 0.88;
          }
          p.step = (4.9 / p.h) * (p.pack ? 1.08 : 1);
        }
      }
      if (!p.safe) continue;
      const leg = (2 * p.radius) / p.rate,
        pauseOut = p.city ? p.pause : 2.8 + p.pause * 0.66,
        pauseHome = p.city ? p.pause : 2.6 + 3.1 * p.brim,
        half = leg + pauseOut;
      const t = (now + p.phase - p.delay) % (half + leg + pauseHome);
      const sign = t < half ? 1 : -1;
      const u = sign > 0 ? t : t - half;
      const pause = sign > 0 ? pauseOut : pauseHome;
      const dist = sign * (Math.min(leg, u) * p.rate - p.radius);
      let a = p.x + Math.sin(p.yaw) * dist,
        b = p.z + Math.cos(p.yaw) * dist;
      if (
        (a - focus.x) ** 2 + (b - focus.z) ** 2 > 165 ** 2 ||
        (!p.city && Math.abs(a) < 305 && Math.abs(b) < 180)
      ) {
        p.seen = false;
        continue;
      }
      // Reserve both cart tracks and the prison escort's outside shoulder. Keep
      // the same route, schedule and contact point when avoiding another walker.
      const byConvoy = raid && p.city && a >= -260 && a <= -220;
      if (byConvoy && Math.abs(b) < 3) b = b < 0 ? -3 : 3;
      const blocked = ctx.terrain.heightAt(a, b) < 0.35 || !grid.free(a, b, 0.33, 0);
      if (blocked) {
        if (!p.seen || !grid.free(p.pos.x, p.pos.z, 0.33, 0)) continue;
        a = p.pos.x;
        b = p.pos.z;
      }
      // Face a frontage, settle, then turn back. The return stop is shorter
      // for some people and longer for others, independent of the frame rate.
      const rest = u - leg;
      const turn = stopTurn(rest, pause);
      const yaw = p.yaw + (sign < 0 ? Math.PI : 0) + Math.PI * turn;
      const settled = p.city || blocked ? 0 : smooth((Math.min(rest, pause - rest) - 0.54) / 0.5);
      p.task = settled * (0.68 + 0.32 * Math.cos(rest * (3 + p.load * 2)));
      if (p.cargo === 'wood') p.bend = 0.05 + 0.08 * p.task;
      else if (p.cargo === 'water' || p.cargo === 'fish') {
        const water = p.cargo === 'water';
        p.carry = 0.12 + settled * (water ? 0.88 : 0.65 * (0.8 + 0.2 * Math.cos(4 * rest)));
        p.bend = water ? 0.02 + 0.03 * settled : 0.11 * settled;
      }
      const dx = a - hero.x,
        dz = b - hero.z;
      const r = ctx.commander.mounted ? 1.34 : 0.86;
      const d = Math.hypot(dx, dz);
      const stop = d < r + 0.5 && dx * Math.sin(yaw) + dz * Math.cos(yaw) < 0;
      // Step around the player without permanently shifting the saved schedule.
      let yieldToHero = stop;
      if (!p.city && d < r * 2) {
        const nx = Math.cos(p.yaw),
          nz = -Math.sin(p.yaw);
        const lateral = dx * nx + dz * nz;
        const along = dx * -nz + dz * nx;
        const offset =
          (Math.sign(lateral) || 1) *
          Math.max(0, r - Math.abs(lateral)) *
          smooth(2 - Math.abs(along) / r);
        const x = a + nx * offset,
          z = b + nz * offset;
        if (
          grid.free(x, z, 0.33, 0) &&
          safeGround(ctx.terrain.heightAt, x, z) &&
          field.street(x, z) <= 2.6
        ) {
          a = x;
          b = z;
          yieldToHero = false;
        }
      }
      if (blocked || yieldToHero) p.delay += raid ? dt : dt * ctx.sim.speed;
      const gap = Math.hypot(a - hero.x, b - hero.z);
      const push = gap < r ? (r - gap) / (gap || 1) : 0;
      let px = a + (a - hero.x) * push,
        pz = b + (b - hero.z) * push;
      let shifted = false;
      for (const q of grid.civilians) {
        const x = px - q.x,
          z = pz - q.z;
        if (x * x + z * z >= 0.72 * 0.72) continue;
        shifted = true;
        const lateral = x * Math.cos(yaw) - z * Math.sin(yaw);
        const along = x * Math.sin(yaw) + z * Math.cos(yaw);
        const side = Math.sign(lateral) || 1;
        const step = Math.sqrt(Math.max(0, 0.72 ** 2 - along ** 2)) - Math.abs(lateral);
        px += Math.cos(yaw) * step * side;
        pz -= Math.sin(yaw) * step * side;
      }
      if (byConvoy && Math.abs(pz) < 3) pz = b < 0 ? -3 : 3;
      if (
        (px !== a || pz !== b) &&
        (!grid.free(px, pz, 0.33, 0) ||
          !safeGround(ctx.terrain.heightAt, px, pz) ||
          (!p.city && field.street(px, pz) > 2.6))
      ) {
        px = a;
        pz = b;
      }
      // A shoulder correction can push someone into the next pedestrian or rider.
      // Only search nearby clear ground if the first correction was insufficient.
      if (!p.city && (shifted || d < r) && !clearance(grid.civilians, hero, r, px, pz)) {
        for (let i = 0; i < 24; i++) {
          const angle = p.yaw + (i * Math.PI) / 4;
          const offset = 0.38 * (1 + Math.floor(i / 8));
          const x = px + Math.cos(angle) * offset,
            z = pz + Math.sin(angle) * offset;
          if (
            clearance(grid.civilians, hero, r, x, z) &&
            grid.free(x, z, 0.33, 0) &&
            field.street(x, z) <= 2.6 &&
            safeGround(ctx.terrain.heightAt, x, z)
          ) {
            px = x;
            pz = z;
            break;
          }
        }
      }
      // Look into each turn just before the feet pivot. A close pass
      // takes priority over the job, without changing the route clock.
      const lead = blocked ? 0 : 3.4 * (stopTurn(rest + 0.26, pause) - turn);
      const taskLook = settled * Math.sin(2.4 * rest + p.phase);
      const attention = smooth((2.6 + r - gap) / 1.4);
      const toHero = (hero.x - px) * Math.cos(yaw) - (hero.z - pz) * Math.sin(yaw);
      p.glance =
        (1 - attention) * Math.max(-1, Math.min(1, lead + taskLook)) +
        attention * Math.tanh(toHero * 2);
      p.pos.set(px, ctx.terrain.heightAt(px, pz), pz);
      grid.civilians.push(p.pos);
      p.seen = true;
      draw(
        p,
        yaw,
        u * p.rate * p.step,
        blocked || yieldToHero ? 0 : smooth(Math.min(u, leg - u) * 3),
      );
      if (++count === crowdLimit) break;
    }
  };
}
