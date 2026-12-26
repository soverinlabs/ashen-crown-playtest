import { CatmullRomCurve3, Vector3, type Group, type Mesh } from 'three/webgpu';
import { convoy as schedule, grainArrival, grainStart } from '../../sim/convoy';
import type { Household } from '../../sim/household';
import { gateHalf } from '../ride/solids';
import type { FrontierContext } from '../types';
import { wagon } from './handcart';
import { Carving, smooth } from './paint';

// The kitchen's carrier approaches against the escort. Keep the far wheel off
// the gatepost, then merge behind the last guard before the parked supply cart.
const route = new CatmullRomCurve3(
  [
    [-226, -1.55],
    [-226.8, -1.55],
    [-229, -1.16],
    [-230.4, -1.03],
    [-233.7, -0.04],
    [-235, 0],
    [-246, 0],
    [-251, 0],
    [-253, 0.18],
    [-256.8, 2.85],
    [-258.2, 3.1],
    [-259, 3.1],
  ].map(([x, z]) => new Vector3(x, 0, z)),
);
route.arcLengthDivisions = 2048;
const length = route.getLength();
// Short acceleration and braking ramps keep both wheels and stride moving
// even through the kitchen turn. Distance is recoverable from a single tick.
const start = grainStart,
  arrival = grainArrival,
  ramp = 0.065;
function travel(age: number) {
  const u = Math.max(0, Math.min(1, (age - start) / (arrival - start)));

  if (u < ramp) return (u * u) / (2 * ramp * (1 - ramp));
  if (u > 1 - ramp) return 1 - (1 - u) ** 2 / (2 * ramp * (1 - ramp));
  return (u - ramp / 2) / (1 - ramp);
}

// Brake for the Watch porter, then recover the lost distance on the long
// straight. The kitchen arrival tick stays identical to the convoy clock.
const dock = 4.5;
function watchTravel(age: number) {
  if (age < dock - 0.25) return age;
  if (age < dock + 0.25) return dock - (dock + 0.25 - age) ** 2;
  if (age < dock + 1.15) return dock;
  if (age < dock + 1.65) return dock + (age - dock - 1.15) ** 2;
  return age - 1.4 * (1 - smooth((age - dock - 1.65) / 9));
}

function flourSacks() {
  const stack = new Carving(),
    single = new Carving();
  for (const x of [-0.22, 0.22]) {
    for (const z of [-0.39, 0, 0.39]) {
      const load = x > 0 && z < 0 ? single : stack;
      const h = 1.02 + 0.09 * Math.sin(x * 8 + z * 5);
      const cloth = z ? 0xc49c63 : 0xe2bc80;
      if (z !== 0) {
        // The four outside sacks are corded shut around a gathered cloth neck.
        const lean = x * 0.26;
        load.lathe(
          cloth,
          x,
          z,
          [
            [0.245, 0.16, 0.15],
            [0.54, 0.218, 0.19],
            [h - 0.14, 0.214, 0.186],
            [h - 0.05, 0.185, 0.16, lean * 0.3],
            [h + 0.07, 0.055, 0.05, lean],
            [h + 0.14, 0.104, 0.091, lean * 1.33],
            [h + 0.117, 0.0, 0, lean],
          ],
          9,
        );
        load.lathe(0x8a3923, x, z, [
          [h + 0.04, 0.097, 0.091, lean],
          [h + 0.08, 0.069, 0.064, lean],
        ]);
        continue;
      }
      load.lathe(cloth, x, z, [
        [0.245, 0.16, 0.15],
        [0.4, 0.218, 0.19],
        [0.73, 0.221, 0.195],
        [h - 0.09, 0.18, 0.159, x * 0.04],
        [h, 0.161, 0.15, x * 0.08],
        [h + 0.02, 0.146, 0.14, x * 0.08],
        [h - 0.029, 0.132, 0.13, x * 0.08],
      ]);
      load.lathe(0x98462c, x, z, [
        [h - 0.066, 0.184, 0.163, x * 0.05],
        [h - 0.033, 0.177, 0.16, x * 0.06],
      ]);
      load.lathe(0xe3a642, x, z, [
        [h - 0.025, 0.14, 0.134, x * 0.08],
        [h + 0.012, 0.081, 0.08],
        [h + 0.038, 0, 0, -0.022],
      ]);
    }
  }
  const sack = single.mesh();
  sack.geometry.translate(-0.22, -0.7, 0.39);
  sack.name = 'GrainIssue';
  return { sacks: stack.mesh(), sack };
}

export function convoy(ctx: FrontierContext, group: Group) {
  const { body: grain } = wagon(true);
  // The mill turn pivots about the axle. The two wheels roll opposite ways.
  const left = grain.children[0] as Mesh;
  const right = left.clone();
  const half = left.geometry.index!.count / 2;
  right.geometry = left.geometry.clone();
  left.geometry.setDrawRange(0, half);
  right.geometry.setDrawRange(half, half);
  grain.add(right);
  const { sacks, sack } = flourSacks();
  grain.name = 'KitchenGrainCart';
  grain.rotation.y = -Math.PI / 2;
  grain.visible = false;
  grain.add(sacks, sack);
  const latch = new Carving();
  latch.block(0x373538, 0, 0, 0, 0.37, 0.105, 0.105);
  latch.block(0xa47638, -0.16, 0.19, 0, 0.052, 0.47, 0.07);
  latch.block(0xb73520, -0.16, 0.4, 0, 0.088, 0.22, 0.107);
  for (const y of [0.29, 0.51]) latch.block(0xe3b558, -0.16, y, 0, 0.096, 0.038, 0.117);
  const lever = latch.mesh();
  lever.name = 'CrossingLatch';
  lever.position.set(-230, ctx.terrain.heightAt(-230, gateHalf) + 1.05, gateHalf);
  group.add(grain, lever);
  for (const part of [lever, grain, sacks, sack]) part.castShadow = part.receiveShadow = true;
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  const grid = ctx.terrain.solids;
  const probe = new Vector3();
  const tangent = new Vector3();
  const west = new Vector3(-1, 0, 0);
  return {
    grain,
    sack,
    moving: false,
    pace: 0,
    draw(t: number, day: NonNullable<Household['day']>, now: number) {
      grain.visible =
        day.stage === 'follow' ||
        day.stage === 'lead' ||
        (day.stage === 'safe' && !!day.arrestSeen);
      const road = schedule(day, now);
      const lock = smooth((now - (day.blockedAt ?? Infinity)) / 0.45);
      const unlock = smooth((now - (day.clearedAt ?? Infinity)) / 0.45);
      const permit = smooth(road.watchAge / 0.45);
      lever.rotation.x = -1.39 * (lock - unlock + permit);
      this.moving = false;
      this.pace = 0;
      if (!grain.visible) return;
      sack.position.set(0.22, 0.7, -0.39);
      sack.rotation.y = 0;
      const u = travel(road.watchAge ? start + watchTravel(road.watchAge) : road.grainAge);
      this.pace = Math.min(
        1,
        Math.max(
          0,
          Math.min(road.grainAge - start, arrival - road.grainAge) / ((arrival - start) * ramp),
        ),
      );
      this.moving = u > 0 && !road.grainDelivered;
      // The shoulder north of the gate is clear of the prison escort.
      const turn = Math.PI * smooth((road.millAge - 0.25) / 3);
      const retreat = 2.3 * smooth((road.millAge - 3.25) / 1.75);
      const previous = grain.position.x;
      if (u === 1) grain.position.copy(route.points[route.points.length - 1]);
      else route.getPointAt(u, grain.position);
      grain.position.x += retreat;
      const { x, z } = grain.position;
      grain.position.y = ctx.terrain.heightAt(x, z) + 0.5;
      // Span the cart length so the carrier eases through the kitchen turn.
      route.getPointAt(Math.min(1, u + 1.36 / length), tangent);
      route.getPointAt(Math.max(0, u - 1.36 / length), probe);
      tangent.sub(probe).normalize();
      tangent.lerp(west, 1 - this.pace);
      if (road.watchAge > 0) {
        this.pace *= Math.min(
          1,
          Math.max(0, (dock + 0.25 - road.watchAge) * 2, (road.watchAge - dock - 1.15) * 2),
        );
        this.moving &&= this.pace > 0;
      }
      if (turn > 0) {
        tangent.set(-Math.cos(turn), 0, -Math.sin(turn));
        this.moving = retreat < 2.3;
        this.pace = smooth((road.millAge - 0.25) / 0.5) * smooth((5 - road.millAge) / 0.5);
      }
      grain.rotation.y = Math.atan2(tangent.x, tangent.z);
      left.rotation.x = (length * u + retreat - 0.65 * turn) / 0.5;
      right.rotation.x = (length * u + retreat + 0.65 * turn) / 0.5;
      if (!grid || t !== 45) return;
      // Solids.wagon assumes an eastbound team. Mirror its shaft contacts,
      // checking the rider's escape path before moving them aside.
      for (let i = 0; i < contacts.length; i++) {
        const dx = i >= 6 ? 1.12 : ((i >> 1) - 1) * 0.45;
        const dz = (i % 2 ? 1 : -1) * (i < 6 ? 0.34 : 0.38);
        contacts[i].set(
          x + dx * tangent.x + dz * tangent.z,
          grain.position.y,
          z + dx * tangent.z - dz * tangent.x,
        );
      }
      const rider = grid.player;
      const radius = ctx.commander.mounted ? 0.65 : 0.32;
      const reach = radius + 0.35;
      // Yield before the porter's chest reaches the rider. Reserve the full
      // sideways path first, but step aside only as the cart advances.
      if (rider && Math.abs(rider.x - x) < 3.8 + reach) {
        const carrierX = x + 1.35 * tangent.x;
        const carrierZ = z + 1.35 * tangent.z;
        const ahead = carrierX - rider.x - reach - 0.36;
        const advance = Math.min(1.6, Math.max(0, previous - x));
        const approaching = advance > 0 && ahead > 0 && ahead < 1.6;
        const overlap =
          Math.hypot(carrierX - rider.x, carrierZ - rider.z) < reach ||
          contacts.some((p) => Math.hypot(p.x - rider.x, p.z - rider.z) < reach);
        if (approaching || overlap) {
          // Reserve the lane where the wagon will pass the rider. Looking only
          // at its current heading can choose the wrong side on the last bend.
          const i = route.points.findIndex((p) => p.x < rider.x);
          const a = route.points[i < 0 ? route.points.length - 1 : Math.max(0, i - 1)];
          const b = i < 0 ? a : route.points[i];
          const slope = b === a ? 0 : (b.z - a.z) / (b.x - a.x);
          const center = a.z + slope * (rider.x - a.x);
          const preferred = rider.z < center ? -1 : 1;
          for (const side of [preferred, -preferred]) {
            let step = (reach + 0.42) * Math.hypot(1, slope) - side * (rider.z - center);
            for (const p of contacts) {
              const dx = p.x - rider.x;
              if (Math.abs(dx) < reach)
                step = Math.max(
                  step,
                  Math.sqrt(reach ** 2 - dx ** 2) + 0.001 - side * (rider.z - p.z),
                );
            }
            if (step <= 0) break;
            probe.copy(rider);
            if (
              grid.move(probe, side > 0 ? 0 : Math.PI, step, radius, 0, undefined, false) <
              step - 1e-5
            )
              continue;
            rider.z += side * step * (approaching && !overlap ? advance / (advance + ahead) : 1);
            break;
          }
        }
      }
      grid.civilians.push(...contacts);
    },
  };
}
