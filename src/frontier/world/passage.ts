import { DataTexture, LinearFilter, RedFormat } from 'three/webgpu';
import { float, positionLocal, texture, vec2, vec3 } from 'three/tsl';
import { SCALE, type FrontierContext } from '../types';
import { smooth } from './paint';

export function passage(ctx: FrontierContext, visible: Set<string>) {
  const width = 384;
  const depth = 256;
  const spacing = 1.75;
  const field = new Uint8Array(width * depth);
  const map = new DataTexture(field, width, depth, RedFormat);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  const active: number[] = [];
  const point = { x: 0, z: 0 };
  let last = -Infinity;
  ctx.frame(() => {
    const ride = ctx.terrain.solids;
    const now = ride ? ctx.time : ctx.sim.year.tick + ctx.sim.alpha;
    if (now - last < 0.12) return;
    const decay = Math.round(36 * (now - last));
    last = now;
    const old = active.length;
    let remaining = 0;
    for (const cell of active) {
      field[cell] = Math.max(0, field[cell] - decay);
      if (field[cell]) active[remaining++] = cell;
    }
    active.length = remaining;
    function press(x: number, z: number, foot = false) {
      const east = x / spacing + width / 2 - 0.5;
      const north = z / spacing + depth / 2 - 0.5;
      for (let row = Math.ceil(north - 3); row <= north + 3; row++) {
        for (let col = Math.ceil(east - 3); col <= east + 3; col++) {
          const distance = (row - north) ** 2 + (col - east) ** 2;
          const weight = Math.round(
            255 * smooth(foot ? (1.45 - distance) / 1.3 : (9 - distance) / 7),
          );
          if (!weight || row < 0 || row >= depth || col < 0 || col >= width) continue;
          const cell = row * width + col;
          if (!field[cell]) active.push(cell);
          field[cell] = Math.max(field[cell], weight);
        }
      }
    }
    if (ride) press(ctx.commander.position.x, ctx.commander.position.z, true);
    for (const unit of ctx.sim.year.units) {
      if (!visible.has(unit.id) || unit.hp <= 0) continue;
      ctx.sim.at(unit, point);
      press(point.x * SCALE, point.z * SCALE);
    }
    if (old || active.length) map.needsUpdate = true;
  });
  const imprint = texture(
    map,
    positionLocal.xz.div(vec2(width * spacing, depth * spacing)).add(0.5),
  ).level(float(0)).r;
  return vec3(0.61, -0.82, -0.19).mul(imprint);
}
