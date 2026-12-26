import {
  AdditiveBlending,
  DoubleSide,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Vector3,
} from 'three/webgpu';
import {
  cameraWorldMatrix,
  positionGeometry,
  positionWorld,
  smoothstep,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import type { FrontierContext } from '../types';
import type { Witness } from './witness';
import { clock, paint, smooth } from './paint';

export const offering = new Vector3(414 + 170 * Math.sin(0.29), 204, -397 + 170 * Math.cos(0.29));
export const crownLight = uniform(0);
export const wave = uniform(-500);
export const updraft = uniform(0);
export const fallTime = uniform(0);
export const reversal = uniform(0);
export const repair = uniform(0);
export const collapse = uniform(0);
const ringLight = uniform(0);
export const shards = ['dawn', 'night', 'dusk'] as const;
export const edges = shards.map(() => uniform(0));
export const joined = uniform(0);
export const flinch = uniform(0);
export const claimant = uniform(0);
const facets = shards.map(() => uniform(new Vector3(0, 0, -1000)));
const resting = shards.map(() => uniform(0));
const hues = [vec3(1, 0.56, 0.19), vec3(0.42, 0.8, 1), vec3(1, 0.31, 0.116)];
const center = vec3(offering);
const amber = vec3(1, 0.502, 0.137);

export function illumination() {
  const cloud = paint.sample(positionWorld.xz.mul(0.0031)).rg;
  const distance = positionWorld.xz.distance(center.xz).sub(wave).add(cloud.x.sub(0.5).mul(83));
  const wash = smoothstep(0, 109, distance.abs()).oneMinus();
  let light = amber.mul(wash, cloud.y.pow2().add(0.073), ringLight, 1.4);
  for (const [index, front] of facets.entries()) {
    const radius = positionWorld.xz.sub(front.xy).length();
    const ridge = radius.sub(front.z).add(cloud.x.sub(0.5).mul(74));
    const crest = smoothstep(0, 53, ridge.abs()).oneMinus().pow2();
    const glimmer = radius.mul(-0.87).exp().mul(resting[index], 1.9);
    light = light.add(hues[index].mul(crest.mul(cloud.y.add(0.08), 1.4).add(glimmer)));
  }
  return light;
}

export function procession(
  ctx: Pick<FrontierContext, 'sim' | 'scene' | 'frame' | 'time'>,
  witness: Witness,
) {
  const veil = () =>
    new MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      forceSinglePass: true,
    });
  const radiance = veil();
  const aureole = new Mesh(new PlaneGeometry(1, 1), radiance);
  aureole.position.copy(offering);
  aureole.frustumCulled = false;
  radiance.positionNode = cameraWorldMatrix.mul(vec4(positionGeometry.xy.mul(324), 0, 0)).xyz;
  const offset = uv().sub(0.5).mul(2);
  const distance = offset.length();
  const spokes = paint.sample(offset.normalize().mul(0.37).add(clock.mul(0.012))).r;
  radiance.colorNode = amber.mul(distance.mul(-7.6).exp(), spokes.pow2().mul(1.1).add(0.24));
  radiance.opacityNode = smoothstep(0.65, 1, distance).oneMinus().mul(crownLight);

  ctx.scene.add(aureole);
  let epoch: number | undefined;
  const strikes = shards.map(() => ({
    at: -Infinity,
    first: -Infinity,
    known: false,
    dropped: false,
  }));
  let broken = -Infinity;
  let torn = 0;
  let previousStart: number | undefined;
  ctx.sim.onTick(({ tick }) => {
    const relics = witness.info.relics;
    if (!relics) return;
    shards.forEach((id, index) => {
      const item = relics.items.find((entry) => entry.id === id);
      if (!item) return;
      const state = strikes[index];
      const found =
        !!(item.holder || item.drop) &&
        item.origin !== undefined &&
        !!relics.sites[item.origin]?.found;
      const dropped = !!item.drop;
      if (!witness.continuous) {
        state.at = state.first = broken = -Infinity;
        if (item.drop) facets[index].value.set(item.drop.x * 5, item.drop.z * 5, -1000);
      }
      if (witness.continuous && found && (!state.known || dropped !== state.dropped)) {
        const source = item.drop ?? (state.known ? undefined : relics.sites[item.origin!]);
        if (source) facets[index].value.set(source.x * 5, source.z * 5, 0);
        if (dropped) {
          broken = tick;
          torn = previousStart === undefined ? 0 : Math.min(1, (tick - previousStart) / 60);
        }
        if (!state.known && item.holder) state.first = tick;
        state.at = tick;
      }
      state.known = found;
      state.dropped = dropped;
      resting[index].value = Number(dropped);
    });
    previousStart = relics.crown?.start;
  });
  ctx.frame((dt, time) => {
    if (epoch === undefined) {
      const { tick, relics, winner, end } = witness.info;
      const now = tick + (winner ? 0 : ctx.sim.alpha);
      const crown = relics?.crown;
      const won = !!crown && end === 'crown' && winner === crown.side;
      claimant.value = crown?.side === 'enemy' ? 1 : 0;
      joined.value = won ? 1 : crown ? Math.min(0.995, (now - crown.start) / 60) : 0;
      const loss = now - broken;
      flinch.value = smooth(loss / 0.45) * (1 - smooth((loss - 0.45) / 3.1));
      let peak = 0;
      for (const [index, state] of strikes.entries()) {
        const age = now - state.at;
        edges[index].value = state.known
          ? (state.dropped ? 0.36 : 1) * smooth((now - state.first) / 3.5)
          : 0;
        facets[index].value.z = age < 12 ? 58 * age : -1000;
        peak = Math.max(peak, smooth(age / 1.3) * (1 - smooth((age - 2) / 7)));
      }
      crownLight.value = Math.max(peak, joined.value, flinch.value * 0.65);
      reversal.value = edges[2].value * (1 - flinch.value);
      repair.value = Math.max(joined.value, torn * (1 - smooth((loss - 1) / 2)));
      collapse.value = smooth(loss / 2) * (1 - smooth((loss - 2) / 2));
      fallTime.value += dt * (0.178 - 0.302 * reversal.value);
      updraft.value += dt * peak;
      aureole.visible = crownLight.value > 0;
      return;
    }
    const age = time - epoch;
    crownLight.value = smooth(age / 3.6) * smooth((13.5 - age) / 7);
    wave.value = (age - 2.1) * 76;
    ringLight.value = smooth((age - 2.1) / 1.2) * smooth((16 - age) / 3.6);
    updraft.value += dt * smooth((age - 1.7) / 3) * smooth((16 - age) / 5);
    const halt = smooth((age - 0.7) / 1.2) * smooth((14.2 - age) / 1.6);
    reversal.value = smooth((age - 2.7) / 1.7) * smooth((12.5 - age) / 2.2);
    repair.value = smooth((age - 3.1) / 3.4) * smooth((12.1 - age) / 1.4);
    collapse.value = smooth((age - 8.6) / 3.25) * smooth((13.8 - age) / 1.5);
    fallTime.value += dt * (0.178 * (1 - halt) - 0.124 * reversal.value);
    aureole.visible = crownLight.value > 0;
  });
  return (offset = 2.7) => {
    epoch = ctx.time - offset;
  };
}
