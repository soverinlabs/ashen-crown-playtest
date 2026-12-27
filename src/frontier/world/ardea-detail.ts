import { DoubleSide, MeshLambertNodeMaterial } from 'three/webgpu';
import { positionWorld, vec3 } from 'three/tsl';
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
    const blades = reeds ? 15 : 7;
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
        const py = ground(px, pz) + 0.019;
        if (random() < 0.11) clump(street, px, pz, 0.065 + random() * 0.17, false);
        else
          street.block(
            pick(dry),
            px,
            py,
            pz,
            0.05 + random() * 0.13,
            0.013,
            random() * 0.065 + 0.012,
            random() * 3.14,
          );
      }
    }
  }
  place(street, 'Market drains');

  const yard = new Carving();
  for (let i = 0; i < 430; i++) {
    const z = 25 + random() * 35;
    const x = -219.3 + (random() < 0.5 ? -1 : 1) * (2.45 + random() * 5.8);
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
  place(yard, 'Mill verges');
}
