import { Color, DoubleSide } from 'three/webgpu';
import type { FrontierContext } from '../types';
import { Carving, tau, type Point } from './paint';
import { dispute } from '../../sim/market';

export const cartHandle = { x: -259.65, z: -3.72 };
// Sim seconds keep the guard, cart and witnesses in sync through pauses and reloads.
export const marketOpens = 16;
export const shoveAt = marketOpens + 1.05;
// The prison wagon is pulled between two raised grips. Distances are from
// the axle in wagon-local coordinates, shared with the driver's hand targets.
export const shaftGrip = { x: 0.42, y: 0.26, z: 1.16 };
// Rear handle centre relative to the supply wagon axle.
export const pushBar = { x: 0.238, y: 0.68, z: -0.77 };
// Livia's rear brace rotates with the axle. Both the wrist solver and the
// visible wood sample this same curve, including a dropped load on release.
export const liftDuration = 1.72;
export const liftingStance = { x: cartHandle.x + 0.2, z: cartHandle.z + 0.34 };
export function liftTime(action: string, elapsed: number) {
  return Math.max(0, action === 'lower-cart' ? -elapsed * 2.5 : elapsed);
}
export function cartTilt(seconds: number) {
  const t = Math.min(1, Math.max(0, (seconds - 0.35) / 1.16));
  return 0.5 + 0.5 * Math.cos(t * Math.PI);
}
const axleHeight = (tilt: number) => 0.54 + 0.22 * tilt + 0.11 * Math.sin(Math.PI * tilt);
const braceHeight = 0.38;
export function cartGrip(sign: number, seconds: number) {
  const tilt = cartTilt(seconds);
  const angle = tilt * 1.36;
  const side = -sign * 0.17;
  return {
    x: cartHandle.x + side * Math.cos(angle) + braceHeight * Math.sin(angle),
    y: axleHeight(tilt) + braceHeight * Math.cos(angle) - side * Math.sin(angle),
    z: cartHandle.z,
  };
}
export function flourSack(b: Carving, x: number, z: number, h: number, lean: number) {
  // Pinch the neck off centre and gather the linen into irregular folds.
  const ring = (y: number, r: number, offset: number, fold: number): Point[] =>
    Array.from({ length: 16 }, (_, i) => {
      const a = (i * tau) / 16,
        width = r * (1 + fold * Math.cos(a * 7));
      return [
        x + offset + width * Math.cos(a),
        y + fold * 0.066 * Math.sin(3 * a),
        z + 0.945 * width * Math.sin(a),
      ];
    });
  b.mantle(z === 0 ? 0xc49f66 : 0xdfc48a, [
    ring(0.244, 0.183, 0, 0.02),
    ring(0.45, 0.224, 0, 0.024),
    ring(0.752, 0.217, 0, 0.056),
    ring(h - 0.215, 0.194, lean * 0.58, 0.07),
    ring(h - 0.098, 0.064, lean, 0.16),
    ring(h, 0.102, lean, 0.28),
    ring(h - 0.012, 0.061, lean, 0.13),
    ring(h - 0.081, 0.008, lean, 0),
  ]);
  b.lathe(
    0x714027,
    x + lean,
    z,
    [
      [h - 0.118, 0.095],
      [h - 0.1, 0.092],
      [h - 0.082, 0.084],
    ],
    12,
  );
  b.beam(0x8e572a, [x + lean, h - 0.1, z + 0.083], [x + lean - 0.07, h - 0.187, z + 0.176], 0.015);
}

// One remaining load. The two madder stripes stay visible above the boards
// and travel with the sack, including when it is seen from the far side.
export const flourSeat = { x: 0, y: 0.65, z: 0.36 };
function packedFlour(b: Carving) {
  const h = 1.095, knotX = 0.055, knotZ = -0.028;
  const shade = new Color(0xf5e3b6), stripe = new Color(0xa1321c);
  const folds: number[] = [];
  function ring(y: number, r: number, pinch: number, gather: number, light: number): Point[] {
    return Array.from({ length: 16 }, (_, i) => {
      const a = (tau * i) / 16,
        seam = a + pinch * 0.29,
        crease = Math.cos(5 * seam) * 0.67 + Math.sin(3 * seam) * 0.33,
        width = r * (1 + gather * crease);
      folds.push(light * (1 + Math.min(0.55, gather * 3.2) * crease));
      const dx = width * Math.cos(a) + knotX * pinch,
        dz = width * Math.sin(a) + knotZ * pinch;
      return [
        1.26 * dx,
        y + gather * 0.055 * Math.sin(3 * seam),
        dz,
      ];
    });
  }
  const linen = new Color();
  const cloth = [
    ring(0.244, 0, 0, 0, 0.28),
    ring(0.244, 0.19, 0, 0, 0.42),
    ring(0.31, 0.229, 0, 0.034, 0.54),
    ring(0.54, 0.238, 0, 0.034, 0.68),
    ring(0.77, 0.237, 0.1, 0.066, 0.78),
    ring(0.781, 0.236, 0.1, 0.066, 0.8),
    ring(0.804, 0.235, 0.1, 0.066, 0.8),
    ring(0.814, 0.234, 0.1, 0.066, 0.81),
    ring(0.84, 0.227, 0.15, 0.081, 0.83),
    ring(0.85, 0.222, 0.18, 0.084, 0.84),
    ring(0.9, 0.199, 0.39, 0.12, 0.92),
    ring(0.91, 0.19, 0.43, 0.124, 0.94),
    ring(h - 0.16, 0.163, 0.55, 0.141, 1),
    ring(h - 0.09, 0.056, 1, 0.139, 0.42),
    ring(h, 0.106, 1.27, 0.34, 1.04),
    ring(h - 0.014, 0.071, 1.27, 0.28, 0.54),
    ring(h - 0.078, 0.008, 1, 0, 0.16),
  ];
  b.mantle(0xffffff, cloth, (row, i) => {
    const dyed = row === 5 || row === 6 || row === 9 || row === 10;
    return linen.copy(dyed ? stripe : shade).multiplyScalar(folds[row * 16 + i]);
  });
  const tx = 1.26 * knotX, tz = knotZ;
  b.lathe(
    0x684227,
    tx,
    tz,
    [
      [h - 0.11, 0.104],
      [h - 0.094, 0.089],
      [h - 0.077, 0.09],
    ],
    12,
  );
  const tail = cloth[12][1];
  b.beam(
    0x875125,
    [tx + 0.074, h - 0.094, tz],
    [tail[0] + 0.012, tail[1], tail[2]],
    0.022,
  );
}

export function wagon(pulling: boolean | 'payroll' = false, brace = false, steering = false) {
  const cart = new Carving();
  const near = new Carving(),
    far = steering ? new Carving() : near;
  const oak = 0x895033,
    iron = 0x302928;
  const radius = 0.5;
  const worked = steering || pulling === 'payroll';
  for (const side of [-1, 1]) {
    // Build the spokes in XY (Carving.beam's extrusion plane), then rotate
    // the finished pair onto the axle. A continuous rim hides the spoke ends.
    const wheels = side < 0 ? near : far;
    const depth = -side * 0.65;
    const rim = (i: number, r: number, d = 0): Point => [
      r * Math.sin((i * tau) / 30),
      r * Math.cos((i * tau) / 30),
      depth + d,
    ];
    for (let i = 0; i < 30; i++) {
      const band = (
        color: number,
        inner: number,
        outer: number,
        d1: number,
        d2: number,
        step = 1,
      ) =>
        wheels.face(
          color,
          rim(i, inner, d1),
          rim(i + step, inner, d1),
          rim(i + step, outer, d2),
          rim(i, outer, d2),
        );
      const wood = i % 6 < 3 ? oak : 0x734126;
      if (worked) {
        // Thirty tyre facets, ten mortises. The shoe stands proud of the felloe.
        band(0x494245, radius, radius, -0.046, 0.046);
        band(0x593823, 0.409, 0.409, -0.024, 0.024);
        for (const f of [-1, 1]) {
          band(0x292427, 0.472, radius, f * 0.036, f * 0.046);
          band(wood, 0.421, 0.472, f * 0.036, f * 0.036);
          band(0x9c693f, 0.409, 0.421, f * 0.024, f * 0.036);
        }
        if (i % 3) continue;
        // Recessed timber hub under an outer iron collar and peened pin.
        band(0x5c3a27, 0.093, 0.093, -0.078, 0.078, 3);
        for (const f of [-1, 1]) {
          band(0x534942, 0.084, 0.093, f * 0.089, f * 0.078, 3);
          band(0x805336, 0.043, 0.084, f * 0.076, f * 0.089, 3);
          band(iron, 0.033, 0.043, f * 0.094, f * 0.076, 3);
          wheels.face(
            0xae945e,
            rim(i, 0.033, f * 0.094),
            rim(i + 3, 0.033, f * 0.094),
            rim(i, 0, f * 0.094),
          );
        }
        // Taper toward the rim. Keep both ends buried inside the joint.
        const ring = (r: number, w: number, d: number): Point[] => {
          const [x, y] = rim(i, r);
          return [
            [-1, 0],
            [-0.61, 1],
            [0.61, 1],
            [1, 0],
            [0.61, -1],
            [-0.61, -1],
          ].map(([u, v]) => [x + (y / r) * w * u, y - (x / r) * w * u, depth + v * d]);
        };
        const foot = ring(0.079, 0.027, 0.034),
          tip = ring(0.422, 0.016, 0.021);
        for (let j = 0; j < 6; j++) {
          const k = (j + 1) % 6;
          wheels.shadedQuad(
            j % 3 === 1 ? wood : 0x9b6c43,
            foot[j],
            tip[j],
            tip[k],
            foot[k],
            0.45,
            1.16,
            0.85,
            0.7,
          );
        }
        continue;
      }
      band(iron, radius, radius, -0.046, 0.046);
      band(wood, 0.409, 0.409, -0.036, 0.036);
      band(oak, 0.093, 0.093, -0.087, 0.087);
      for (const face of [-1, 1]) {
        band(iron, 0.472, radius, face * 0.036, face * 0.046);
        band(wood, 0.409, 0.472, face * 0.036, face * 0.036);
        band(iron, 0.048, 0.093, face * 0.094, face * 0.087);
        wheels.face(
          0x9f7345,
          rim(i, 0.048, face * 0.094),
          rim(i + 1, 0.048, face * 0.094),
          rim(i, 0, face * 0.094),
        );
      }
      if (i % 3 === 0) wheels.beam(wood, rim(i, 0.08), rim(i, 0.42), 0.04, 0.05);
    }
    if (steering) {
      const x = side * pushBar.x;
      cart.block(iron, x, pushBar.y, pushBar.z, 0.24, 0.07, 0.065);
      for (const end of [-1, 1])
        cart.block(iron, x + end * 0.105, pushBar.y, -0.734, 0.03, 0.06, 0.078);
    }
    if (pulling) {
      const { x, y, z } = shaftGrip;
      for (const end of [-1, 1])
        cart.block(iron, side * x, 0.215, z + end * 0.144, 0.04, 0.132, 0.037);
      cart.block(0x58311c, side * x, y, z, 0.049, 0.051, 0.34);
    }
    if (worked) {
      // A recessed iron ferrule protects the end beyond the grip.
      cart.plank(0x865537, side * 0.42, 0.12, 0.31, 0.1, 0.12, 2.29, side);
      cart.block(0x48403e, side * 0.42, 0.12, 1.495, 0.088, 0.106, 0.08);
    } else cart.block(oak, side * 0.42, 0.12, 0.35, 0.1, 0.12, 2.37);
    for (const end of [-1, 1]) cart.block(iron, side * 0.52, 0.48, end * 0.62, 0.08, 0.68, 0.08);
    if (steering) {
      cart.block(iron, side * 0.42, 0.05, 0, 0.137, 0.186, 0.156);
      for (const end of [-1, 1]) {
        cart.block(iron, side * 0.397, 0.471, end * 0.729, 0.056, 0.598, 0.022);
        for (const y of [0.3, 0.49, 0.68]) {
          cart.block(0xa98553, side * 0.397, y, end * 0.745, 0.029, 0.028, 0.013);
          cart.block(0xa98553, side * 0.566, y, end * 0.62, 0.014, 0.036, 0.035);
        }
      }
    }
    for (let j = 0; j < 3; j++) {
      if (worked) {
        cart.plank(
          j === 1 ? 0x784927 : 0x704126,
          side * 0.5,
          0.3 + j * 0.19,
          0,
          0.08,
          0.16,
          1.42,
          j + 3 * side,
        );
        cart.plank(0x754228, 0, 0.3 + j * 0.19, side * 0.68, 0.95, 0.16, 0.085, j + 7 * side);
        continue;
      }
      cart.block(j === 1 ? 0x915932 : oak, side * 0.5, 0.3 + j * 0.19, 0, 0.08, 0.16, 1.42);
      cart.block(oak, 0, 0.3 + j * 0.19, side * 0.68, 0.95, 0.16, 0.085);
    }
  }
  if (brace) {
    for (const side of [-1, 1]) cart.block(iron, side * 0.42, 0.25, 1.4, 0.066, 0.29, 0.072);
    cart.block(oak, 0, braceHeight, 1.4, 0.92, 0.066, 0.072);
  }
  cart.block(iron, 0, 0, 0, 1.36, 0.105, 0.105);
  if (steering) {
    // Expose the scuffed skid boards and tied roll of canvas when emptied.
    for (let i = -2; i <= 2; i++)
      cart.plank(i % 2 ? oak : 0x70452e, 0.2 * i, 0.2, 0, 0.198, 0.09, 1.38, i);
    const roll = (x: number, r: number): Point[] => Array.from({ length: 12 }, (_, i) =>
      [x, 0.36 - r * Math.cos(i * tau / 12), -0.455 + r * Math.sin(i * tau / 12)]);
    cart.mantle(0x54645a, [roll(-0.395, 0), roll(-0.395, 0.12), roll(0.395, 0.115), roll(0.395, 0)]);
    for (const x of [-0.245, 0.245])
      cart.mantle(0xb18c5c, [roll(x, 0.122), roll(x + 0.03, 0.122)]);
  } else cart.block(oak, 0, 0.2, 0, 1, 0.09, 1.38);
  const body = cart.mesh();
  function fit(wheels: Carving) {
    const wheel = wheels.mesh();
    wheel.material.side = DoubleSide;
    wheel.geometry.rotateY(-Math.PI / 2);
    body.add(wheel);
    return wheel;
  }
  const left = fit(near),
    right = steering ? fit(far) : undefined;
  if (right) {
    // The collector can lift the exposed sack straight out of the load.
    const stock = new Carving();
    packedFlour(stock);
    const sack = stock.mesh();
    sack.name = 'KitchenExposedStock';
    sack.position.copy(flourSeat);
    sack.geometry.translate(0, -flourSeat.y, 0);
    sack.castShadow = sack.receiveShadow = true;
    body.add(sack);
    // Only the contested kitchen cart has independently steered wheels.
    for (const mesh of [body, left, right]) mesh.castShadow = mesh.receiveShadow = true;
  }
  // Reconstruct rotation from distance, even after a skip or save reload.
  return {
    body,
    roll(distance: number, yaw = 0) {
      // The inner wheel travels less along a turn. Use absolute yaw so reversing
      // a pivot or restoring the cart cannot accumulate an extra revolution.
      left.rotation.x = (distance + (right ? 0.65 * yaw : 0)) / radius;
      if (right) right.rotation.x = (distance - 0.65 * yaw) / radius;
    },
  };
}
export function handcart(ctx: FrontierContext) {
  const spill = new Carving();
  for (let i = 0; i < 9; i++) {
    const x = 0.64 + (i % 3) * 0.39,
      z = -0.65 + Math.floor(i / 3) * 0.48 + Math.sin(i) * 0.09;
    spill.beam(i % 2 ? 0x97b1be : 0x627884, [x, 0.065, z], [x + 0.16, 0.068, z + 0.31], 0.085);
    spill.face(
      0xb1bfbb,
      [x + 0.14, 0.065, z + 0.26],
      [x + 0.12, 0.08, z + 0.43],
      [x + 0.3, 0.08, z + 0.37],
    );
  }
  const { body } = wagon(false, true),
    fish = spill.mesh();
  const x = cartHandle.x,
    z = cartHandle.z - 1.4,
    y = ctx.terrain.heightAt(x, z);
  body.name = 'LiviaFishCart';
  fish.position.set(x, y + 0.01, z);
  ctx.scene.add(body, fish);
  ctx.terrain.solids?.add('stone', x, z - 0.43, 0.78, 1.25, x, z + 0.65);
  let tilt = 0;
  let first = true;
  ctx.frame((dt) => {
    const h = ctx.sim.year.household;
    const tipped =
      (h?.day?.stage === 'choice' && h.day.arrestSeen) ||
      dispute(ctx.sim.year) ||
      h?.cart === 'cart-steal';
    const elapsed = ctx.sim.year.tick + ctx.sim.alpha - shoveAt;
    const impact = Math.min(1, Math.max(0, elapsed / 0.55));
    const lifting =
      ctx.handling?.action === 'cart-lift'
        ? Math.min(1, Math.max(0, (ctx.time - ctx.handling.start - 0.34) / 0.62))
        : 1;
    if (ctx.handling?.action === 'right-cart' || ctx.handling?.action === 'lower-cart') {
      tilt = cartTilt(liftTime(ctx.handling.action, ctx.time - ctx.handling.start));
    } else if (tipped) {
      tilt =
        impact ** 2 +
        (impact === 1
          ? 0.13 * Math.sin((elapsed - 0.55) * 17) * Math.exp(-7 * (elapsed - 0.55))
          : 0);
    } else if (lifting < 1) tilt = 0.5 + 0.5 * Math.cos(lifting * Math.PI);
    else tilt = first ? 0 : Math.max(0, tilt - dt * ctx.sim.speed);
    first = false;
    body.rotation.z = -tilt * 1.36;
    body.position.set(x, y + axleHeight(tilt), z);
    body.updateMatrix();
    fish.visible = tilt > 0.12;
    if (fish.visible) {
      const scatter = Math.min(1, Math.max(0, (elapsed - 0.23) / 0.66));
      fish.position.set(x - 0.5 * (1 - scatter) ** 2, y + 0.01 + (1 - scatter ** 2) * 0.78, z);
      fish.scale.setScalar(Math.min(1, tilt * 3));
      fish.updateMatrix();
    }
  });
}

// A shared address has two doors but only one lunch service.
export function lunchTable(ctx: FrontierContext) {
  marketTable(ctx, -223.6, -9.4, false);
  marketTable(ctx, -244.4, 4.75, true);
}
function marketTable(ctx: FrontierContext, x: number, z: number, bakery: boolean) {
  const table = new Carving(),
    meal = new Carving();
  const y = ctx.terrain.heightAt(x, z);
  for (const end of [-1, 1]) {
    for (const side of [-1, 1]) table.block(0x693e22, end * 0.81, 0.4, side * 0.32, 0.1, 0.8, 0.1);
    table.block(0x96633a, end * 0.83, 0.66, 0, 0.13, 0.16, 0.92);
  }
  for (let i = -1; i <= 1; i++)
    table.block(i ? 0xb57943 : 0x945b30, 0, 0.82, i * 0.31, 2.04, 0.085, 0.3);
  table.block(bakery ? 0xa94829 : 0x657b4f, 0, 0.875, 0, 0.78, 0.02, 0.95);
  table.block(bakery ? 0xa94829 : 0x657b4f, 0, 0.6, bakery ? -0.47 : 0.47, 0.78, 0.56, 0.025);
  for (let i = 0; i < 6; i++) {
    const u = ((i % 3) - 1) * 0.57,
      v = i < 3 ? -0.21 : 0.21;
    const rim = (j: number, r: number, h: number): Point => [
      u + Math.cos((tau * j) / 12) * r,
      h,
      v + Math.sin((tau * j) / 12) * r,
    ];
    for (let j = 0; j < 12; j++) {
      if (bakery) {
        meal.face(
          0xbc5b1c,
          rim(j, 0.17, 0.89),
          rim(j, 0.2, 1.04),
          rim(j + 1, 0.2, 1.04),
          rim(j + 1, 0.17, 0.89),
        );
        meal.face(0xf3ae47, [u, 1.11, v], rim(j + 1, 0.2, 1.04), rim(j, 0.2, 1.04));
        continue;
      }
      table.face(
        0xb45a33,
        rim(j, 0.1, 0.89),
        rim(j, 0.18, 1.01),
        rim(j + 1, 0.18, 1.01),
        rim(j + 1, 0.1, 0.89),
      );
      table.face(0x693514, [u, 0.9, v], rim(j + 1, 0.1, 0.9), rim(j, 0.1, 0.9));
      meal.face(0xf2b241, [u, 1.04, v], rim(j + 1, 0.17, 1.01), rim(j, 0.17, 1.01));
    }
    if (bakery) {
      for (const d of [-1, 1]) meal.block(0xffda86, u + d * 0.05, 1.097, v, 0.035, 0.025, 0.18);
      continue;
    }
    meal.block(0x6e8437, u - 0.05, 1.045, v, 0.08, 0.04, 0.06);
    meal.block(0xffdc9c, u + 0.06, 1.04, v + 0.03, 0.09, 0.055, 0.08);
  }
  const furniture = table.mesh(),
    servings = meal.mesh();
  for (const mesh of [furniture, servings]) {
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.updateMatrix();
    ctx.scene.add(mesh);
  }
  ctx.terrain.solids?.add('stone', x - 0.6, z, 0.48, 1, x + 0.6, z);
  ctx.frame(() => {
    const action = ctx.handling?.action;
    const h = ctx.sim.year.household;
    const serving = bakery
      ? action === 'trade-bake'
      : action === 'trade-meal' || action === 'trade-sale';
    servings.visible =
      ((h?.restock === 'delivered' &&
        (!h.day?.shipment || bakery === (h.day.shipment === 'baker'))) ||
        (bakery ? !!h?.baked : !h?.baked && !!h?.traded?.includes(5))) &&
      (!serving || ctx.time - ctx.handling!.start > 0.55);
  });
}
