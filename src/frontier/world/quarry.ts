import type { FrontierContext } from '../types';
import { Carving, tau, type Point } from './paint';

// Tegea's lifting frame sits along the south edge of the square, clear of the well.
export function quarry(ctx: FrontierContext) {
  const x = -37,
    z = 130,
    base = ctx.terrain.heightAt(x, z);
  const frame = new Carving(),
    wheel = new Carving(),
    sling = new Carving(),
    line = new Carving();
  const oak = 0x79472a,
    iron = 0x342e29,
    rope = 0xb79a69;
  for (const side of [-1, 1]) {
    const u = 1.28 * side;
    frame.block(oak, u, 0.12, 0, 0.36, 0.28, 2.1);
    frame.block(oak, u, 2.15, 0, 0.24, 4.3, 0.25);
    for (const s of [-1, 1]) {
      frame.beam(oak, [u, 0.23, s * 0.91], [u, 2.66, 0], 0.14);
      frame.beam(oak, [u, 3.39, 0], [u * 0.36, 4.06, 0], 0.16);
      frame.block(iron, u, s > 0 ? 0.48 : 3.85, 0, 0.28, 0.12, 0.29);
    }
    ctx.terrain.solids?.add('stone', x + u, z - 0.83, 0.25, 4.3, x + u, z + 0.83);
    sling.beam(rope, [0, 1.09, 0], [side * 0.66, -0.06, 0], 0.042);
    sling.block(iron, side * 0.47, 0.21, 0, 0.064, 0.57, 0.94);
  }
  frame.block(oak, 0, 4.1, 0, 3.62, 0.24, 0.26);
  frame.beam(rope, [0, 4.28, 0], [1.48, 4.28, 0], 0.038);
  frame.beam(rope, [1.48, 4.28, 0], [1.48, 1.45, 0], 0.038);
  for (const u of [0, 1.48]) frame.block(iron, u, 4.1, 0, 0.28, 0.38, 0.33);
  for (let i = 0; i < 24; i++) {
    const rim = (n: number): Point => [
      0,
      0.81 * Math.cos((tau * n) / 24),
      0.81 * Math.sin((tau * n) / 24),
    ];
    wheel.beam(i % 3 ? oak : iron, rim(i), rim(i + 1), 0.09);
    if (!(i % 3)) wheel.beam(oak, [0, 0, 0], rim(i), 0.06);
  }
  wheel.beam(iron, [-0.36, 0, 0], [0.15, 0, 0], 0.14);
  sling.block(oak, 0, 0, 0, 1.46, 0.11, 0.93);
  sling.block(0xb4a792, 0, 0.28, 0, 1.27, 0.44, 0.89);
  line.beam(rope, [0, 0, 0], [0, -1, 0], 0.038);
  ctx.terrain.solids?.add('stone', x, z, 0.78, 2.5);
  for (let i = 0; i < 3; i++) {
    frame.block(
      i === 1 ? 0x887e73 : 0xa79d89,
      0,
      0.18 + 0.36 * i,
      1.43,
      2.26 - i * 0.24,
      0.35,
      0.79,
      0.03 * i,
    );
  }
  ctx.terrain.solids?.add('stone', x - 0.9, z + 1.43, 0.49, 1.08, x + 0.9, z + 1.43);
  const mill = wheel.mesh(),
    load = sling.mesh(),
    cable = line.mesh(),
    yard = frame.mesh();
  for (const mesh of [yard, mill, load, cable]) {
    mesh.position.set(x, base, z);
    mesh.castShadow = mesh.receiveShadow = true;
    ctx.scene.add(mesh);
  }
  mill.position.set(x + 1.56, base + 1.45, z);
  cable.position.y += 4.07;
  let lift = 0;
  ctx.frame((dt) => {
    if (ctx.camera.position.distanceToSquared(yard.position) > 180 ** 2) return;
    const h = ctx.sim.year.household;
    const working = h?.quarry === 'backed';
    const target = working ? 0.88 * (1 - Math.cos((ctx.sim.year.tick + ctx.sim.alpha) * 1.1)) : 0;
    lift += Math.max(-dt, Math.min(dt, target - lift));
    load.position.y = base + 0.16 + lift;
    cable.scale.y = 2.82 - lift;
    mill.rotation.x = lift * 5;
  });
}
