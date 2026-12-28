import { districtX, districtZ } from '../../sim/intake-road';
import { prisonPaving } from './riverside';
import { DoubleSide, MeshLambertNodeMaterial } from 'three/webgpu';
import { positionWorld, vec3 } from 'three/tsl';
import { warehouseGate, yardTurn } from '../../sim/payroll';
import { cartStart, merchantHandoff, millPost } from '../../sim/route-operation';
import { path, post } from '../../sim/split-shipment';
import type { FrontierContext } from '../types';
import { Carving, dice, noise, paint, type Point } from './paint';
import { bank, fordDistance } from './valley';

// Small, walkable details only. Group by site for frustum culling and bake
// the contact shade into the stones and plants rather than casting tiny shadows.
export function ardeaDetail(ctx: FrontierContext) {
  const ground = ctx.terrain.heightAt;
  const random = dice(87411);
  const pick = (colors: number[]) => colors[Math.floor(random() * colors.length)];
  const slate = [0x635d52, 0x867764, 0x736858, 0x625f50, 0x514d43];
  const limestone = [0xa7987c, 0x95836a, 0x9b907b, 0xa49783, 0x837865];
  const wet = [0x454027, 0x566130, 0x626e34, 0x7c753f];
  const dry = [0x78703c, 0xaf944c, 0x7f853a, 0x777439];
  const material = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  const grit = paint.sample(positionWorld.xz.mul(0.83)).g;
  const stain = paint.sample(positionWorld.xz.mul(0.17)).r;
  material.colorNode = vec3(grit.mul(0.83).add(stain.mul(0.49), 0.28));
  function place(c: Carving, name: string) {
    const mesh = c.mesh(material);
    mesh.name = name;
    mesh.receiveShadow = true;
    ctx.scene.add(mesh);
  }
  function clump(c: Carving, x: number, z: number, h: number, reeds: boolean) {
    const y = ground(x, z);
    const color = pick(reeds ? wet : dry);
    const blades = reeds && h > 0.32 ? 15 : 7;
    for (let i = 0; i < blades; i++) {
      const a = random() * 6.283;
      const u = Math.cos(a),
        v = Math.sin(a);
      const w = h * (0.012 + random() * 0.038);
      const r = random() * h * 0.4;
      const stem = h * (0.48 + random() * 0.56);
      const foot = (s: number): Point => [
        x + u * r + s * w * v,
        y - h * 0.18,
        z + v * r - s * w * u,
      ];
      const tip: Point = [x + u * (r + h * 0.32) + h * 0.16, y + stem, z + v * (r + h * 0.32)];
      c.shadedQuad(
        color,
        foot(-1),
        tip,
        [tip[0] + w * v, tip[1] - stem * 0.14, tip[2] - w * u],
        foot(1),
        0.22,
        1.55,
      );
    }
  }

  // Draw only the exposed cap and sloping edges. Sample each corner so the
  // stone beds into the actual grade, even on the steep Watch approach.
  function sett(c: Carving, x: number, z: number, w: number, d: number, h: number, color: number) {
    const corner = (u: number, v: number, lift: number): Point => {
      const a = x + w * u,
        b = z + d * v;
      return [a, ground(a, b) + lift, b];
    };
    const rim = [
      [-0.5, -0.5],
      [-0.5, 0.5],
      [0.5, 0.5],
      [0.5, -0.5],
    ];
    const top = rim.map(([u, v]) => corner(u * 0.8, v * 0.8, h));
    c.shadedQuad(color, top[0], top[1], top[2], top[3], 0.83, 1.12);
    const foot = rim.map(([u, v]) => corner(u, v, -0.025));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      c.shadedQuad(color, foot[i], top[i], top[j], foot[j], 0.32, 0.8);
    }
  }

  const river = new Carving();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 340; i++) {
      const z = -102 + random() * 77;
      if (fordDistance(z) < 5.4) continue;
      const verge = random() ** 2 * 10;
      const x = side * (bank(z, side) + verge - 0.5);
      const y = ground(x, z);
      if (y < -0.23) continue;
      const patch = noise(z * 0.26, x * 0.32);
      if (patch > 0.44 && y > -0.08) {
        const height = (0.4 + random() * 0.7) * (verge < 2 ? 0.99 : 0.72);
        for (let j = 0; j < 4; j++)
          clump(river, x + random() * 0.94 - 0.47, z + random() * 1.4 - 0.7, height, verge < 3);
      } else if (verge < 3.8) {
        const r = 0.14 + random() ** 2 * 0.81;
        river.lathe(
          pick(slate),
          x,
          z,
          [
            [y - r, r, r * 1.28],
            [y + r * 0.18, r * 0.82, r * 1.19],
            [y + r * 0.49, r * 0.45, r * 0.72, r * 0.15],
            [y + r * 0.51, 0],
          ],
          5,
          random() * 3,
        );
      }
    }
  }
  // Broken revetment either side of the west landing. Keep the deck,
  // gangway, sailing channel and shallow ford free of stone.
  for (let z = -102; z < -26; z += 0.41) {
    if ((z > -94.5 && z < -78.5) || fordDistance(z) < 6) continue;
    const patch = noise(z * 0.36, 7);
    const x = -bank(z, -1) - patch * 0.54;
    const y = ground(x, z);
    if (patch < 0.34 || y < -0.09 || y > 0.28) continue;
    sett(
      river,
      x,
      z,
      0.44 + patch * 0.4,
      0.38,
      0.12 + patch * 0.16,
      y < 0.09 ? 0x4a4939 : 0x736958,
    );
  }
  place(river, 'Ardea river shallows');

  const street = new Carving();
  // Low drainage channels on both sides of the cartway. Blocks stop short
  // of the crossing lanes. The dark bed also shows through the iron gratings.
  for (const side of [-1, 1]) {
    for (let x = -273; x < -206;) {
      const length = 0.31 + random() * 0.32;
      const middle = x + length / 2;
      x += length;
      if (Math.abs(middle + 221) < 2.15 || Math.abs(middle + 242) < 1.55) continue;
      const z = side * (3.98 + 0.26 * (noise(middle * 0.4, side) - 0.5));
      if (noise(middle * 0.67, side * 3) < 0.29) continue;
      const y = ground(middle, z);
      street.block(0x4a4036, middle, y - 0.08, z, length, 0.176, 0.28);
      for (const dir of [-1, 1]) {
        street.block(
          pick(random() < 0.55 ? slate : limestone),
          middle,
          y - 0.064,
          z + dir * (0.15 + random() * 0.045),
          length - 0.022,
          0.16 + random() * 0.09,
          0.093 + random() * 0.067,
          (random() - 0.5) * 0.14,
        );
      }
      if (random() < 0.095) {
        for (let k = 0; k < 7; k++)
          street.block(0x322e2b, middle + (length * (k - 3)) / 7, y + 0.029, z, 0.035, 0.032, 0.25);
      } else {
        for (let k = 0; k < 3; k++)
          street.block(
            pick(slate),
            middle + (length * (k - 1)) / 3,
            y - 0.051 + random() * 0.017,
            z,
            length / 3 - 0.013,
            0.12,
            0.19,
            random() * 0.24,
          );
      }
      // Broken straw, fallen leaves and weeds accumulate against the outer lip.
      for (let j = 0; j < 5; j++) {
        const px = middle + (random() - 0.5) * length,
          pz = z + side * (0.21 + random() ** 2 * 0.46);
        if (random() < 0.11) clump(street, px, pz, 0.065 + random() * 0.17, false);
        else {
          // The curled tip and the crease read from above. A closed box
          // spent twelve triangles per straw, including an invisible base.
          const color = pick(dry),
            length = 0.05 + random() * 0.13;
          const w = random() * 0.065 + 0.012,
            angle = random() * 3.14;
          const leaf = (u: number, v: number, h: number): Point => {
            const a = px + Math.cos(angle) * u - Math.sin(angle) * v;
            const b = pz + Math.sin(angle) * u + Math.cos(angle) * v;
            return [a, ground(a, b) + h, b];
          };
          street.shadedQuad(
            color,
            leaf(-length / 2, 0, 0.01),
            leaf(0, w / 2, 0.004),
            leaf(length / 2, 0, 0.022),
            leaf(0, -w / 2, 0.005),
            0.65,
            1,
            1.32,
            0.83,
          );
        }
      }
    }
  }
  // Carry the gutter past the paired gateposts. Leave both crossings open.
  for (const side of [-1, 1]) {
    for (let z = warehouseGate.z + 0.74; z < yardTurn.z - 2; z += 0.42) {
      const x = warehouseGate.x + side * 1.58;
      sett(street, x, z, 0.28, 0.41, 0.018, 0x554936);
      if (noise(z * 0.7, side) > 0.23)
        sett(street, x + side * 0.22, z, 0.16, 0.39, 0.057, 0x897962);
    }
  }

  const yard = new Carving();
  for (let i = 0; i < 430; i++) {
    const z = 25 + random() * 35;
    const x = -219.3 + (random() < 0.5 ? -1 : 1) * (2.45 + random() * 5.8);
    if (x > -217 && Math.abs(z - 43) < 1.45) continue;
    if (Math.hypot(x + 210, z - 55) < 4.65 || noise(x * 0.5, z * 0.35) < 0.41) continue;
    clump(yard, x, z, 0.11 + random() * 0.37, false);
    const r = 0.04 + random() * 0.12;
    yard.lathe(
      pick(limestone),
      x,
      z,
      [
        [ground(x, z) - r, r],
        [ground(x, z) + r * 0.55, 0],
      ],
      5,
    );
  }
  // Follow the dispatch lanes, including the shared eastbound leg only once.
  // At the split the wheels are 0.43 m off centre (split-cart.ts). Vary the
  // crumbling shoulders, keeping the compressed soil beneath each wheel.
  const rack = { x: cartStart.x, z: cartStart.z + 1.55 };
  const [start, fork, open, roadEnd, merge, bend, unload] = path(rack, 'road');
  const [, , trees, woodEnd] = path(rack, 'trees');
  function wear(a: typeof fork, b: typeof fork, wooded = false) {
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    const dx = (b.x - a.x) / span,
      dz = (b.z - a.z) / span;
    const steps = Math.ceil(span / 0.32);
    for (const side of [-1, 1]) {
      let last: Point[] | undefined;
      for (let i = 0; i <= steps; i++) {
        const t = (span * i) / steps;
        const x = a.x + dx * t,
          z = a.z + dz * t;
        const patch = noise(x * 0.73, z * 0.73 + side);
        const width = 0.11 + patch * 0.23;
        const at = (offset: number, lift: number): Point => {
          const u = x + dz * offset,
            v = z - dx * offset;
          return [u, ground(u, v) + lift, v];
        };
        const track = side * 0.43;
        const row = [
          at(track - width * (0.71 + random()), 0.003),
          at(track + (random() - 0.5) * 0.08, 0.002),
          at(track + width * (0.71 + random()), 0.003),
        ];
        if (last && patch > 0.19) {
          const soil = wooded ? 0x846746 : 0xb28c62;
          const groove = 0.44 + 0.28 * patch;
          yard.shadedQuad(soil, last[0], row[0], row[1], last[1], 1.15, 1.15, groove, groove);
          yard.shadedQuad(soil, last[1], row[1], row[2], last[2], groove, groove, 1.08, 1.08);
        }
        last = row;
      }
    }
  }
  wear(start, fork);
  wear(fork, trees, true);
  wear(trees, woodEnd, true);
  wear(woodEnd, merge, true);
  wear(fork, open);
  wear(open, roadEnd);
  wear(roadEnd, merge);
  wear(merge, bend);
  wear(bend, unload);
  // The wagon keeps going to the mill after the handcart turns east.
  const millTurn = (merge.z - millPost.z) / (merchantHandoff.z - millPost.z);
  wear(
    { x: millPost.x + (merchantHandoff.x - millPost.x) * millTurn, z: merge.z },
    merchantHandoff,
  );

  // Low duff and broken grass on the shaded side, crushed chalk by the
  // patrol. Keep the middle clear for the wagon that continues to the mill.
  for (let z = trees.z + 0.8; z < woodEnd.z; z += 0.24) {
    const x = trees.x - 1.85 - random() * 0.65;
    if (noise(x, z * 0.34) > 0.36) {
      clump(yard, x, z, 0.08 + random() * 0.23, true);
      for (let j = 0; j < 5; j++) {
        const u = x + random() * 0.63,
          v = z + random() * 0.34;
        yard.face(
          pick(dry),
          [u, ground(u, v) + 0.016, v],
          [u + 0.064, ground(u + 0.064, v + 0.1) + 0.034, v + 0.1],
          [u + 0.14, ground(u + 0.14, v) + 0.016, v],
        );
      }
    }
    if (noise(z * 0.61, 12) > 0.47)
      sett(
        yard,
        open.x + 1 + random() * 0.6,
        z,
        0.11 + random() * 0.21,
        0.15,
        0.05,
        pick(limestone),
      );
  }

  // Worn stone fans out under the mill handoff and the Watch receiver.
  for (const site of [merchantHandoff, post]) {
    for (let row = -4; row <= 4; row++) {
      for (let column = -4; column <= 4; column++) {
        if (Math.hypot(row, column) > 3.3 + random() * 1.5) continue;
        const x = site.x + (column + (row % 2) * 0.5) * 0.52;
        const z = site.z + row * 0.34;
        sett(yard, x, z, 0.51, 0.33, 0.004, pick(site === post ? limestone : slate));
      }
    }
  }
  // Broken banks of displaced stone follow the intake road. Keep crossings
  // and the receiving apron free, even where the road turns into the court.
  if (ctx.sim?.year.household) {
    for (const side of [-1, 1]) {
      for (let v = -9; v < 130; v += 0.55 + random() * 1.3) {
        const width = 2.86 + noise(v * 0.17, side) * 0.89;
        const count = 2 + Math.floor(random() * 6);
        for (let i = 0; i < count; i++) {
          const x = districtX - 214 + side * (width + random() * 0.82);
          const z = districtZ + v + random() * 1.16;
          if (prisonPaving(x, z) || Math.abs(v - 16.4) < 3.8) continue;
          if (random() < 0.32) clump(street, x, z, 0.09 + random() * 0.21, false);
          else {
            const size = 0.045 + random() ** 2 * 0.26;
            sett(street, x, z, size, size * (0.5 + random()), size * 0.18, pick(limestone));
          }
        }
      }
    }
  }
  place(street, 'Market drains');
  place(yard, 'Mill verges');
}
