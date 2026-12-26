import { type Node } from 'three/webgpu';
import { smoothstep, uniform } from 'three/tsl';
import { flooded, landRules } from '../../sim/land';
import { inRain, rainCenter, worldRules } from '../../sim/world';
import { SCALE, type FrontierContext } from '../types';
import { clamp } from './paint';
import type { Witness } from './witness';

export const flood = uniform(0);
export const driftwood = uniform(0);
export const front = uniform(2000);
export const sleet = uniform(0);
export const whiteout = uniform(0);
export const fissure = uniform(1000);
export const warning = uniform(0);
export const closing = uniform(0);
export const blackout = uniform(0);
const width = (worldRules.rain.width * SCALE) / 2;
export const wetness = (north: Node<'float'>) =>
  smoothstep(width - 9, width, north.sub(front).abs()).oneMinus();
export function lit(east: Node<'float'>, north: Node<'float'>) {
  const delay = east.sign().mul(east.abs().lessThan(11.5).select(1, 3)).add(3).mul(1.15);
  return closing
    .mul(north)
    .greaterThan(0)
    .select(smoothstep(0.1, 1.39, blackout.sub(delay)).oneMinus(), 1);
}
export function weather(ctx: FrontierContext, witness: Witness) {
  ctx.frame(() => {
    const { tick, land, bridge, world } = witness.info;
    const now = tick + ctx.sim.alpha;
    const rain = world?.rain;
    front.value = rain ? rainCenter(rain, now) * SCALE : 2000;
    sleet.value = Number(inRain(rain, ctx.toSim(ctx.camera.position), now));
    whiteout.value = Number(
      !!world?.blizzard && now >= world.blizzard.start && now < world.blizzard.end,
    );
    flood.value = Number(land && flooded(land, tick));
    const next = land?.floods[0];
    driftwood.value = next ? clamp(1 - (next.start - now) / landRules.floodDelay) : 0;
    const crack = land?.crack;
    fissure.value = crack ? crack.z * SCALE : 1000;
    warning.value =
      crack && tick < crack.start
        ? 0.25 + 0.75 * clamp(1 - (crack.start - now) / landRules.warning)
        : 0;
    closing.value = bridge?.crossing ?? 0;
    blackout.value = bridge ? Math.min(10, now - bridge.closes + 10) : 0;
  });
}
