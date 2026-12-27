import { DirectionalLight, HemisphereLight, Vector3, type Node } from 'three/webgpu';
import {
  PCFSoftShadowFilter,
  cameraPosition,
  cameraViewMatrix,
  fog,
  mix,
  normalWorld,
  positionWorld,
  positionWorldDirection,
  renderGroup,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { width, depth } from '../ride/solids';
import { span } from '../../sim/year';
import type { FrontierContext } from '../types';
import { clamp, clock, dusk, harvest, paint, smooth, winter } from './paint';
import { claimant, crownLight, edges, flinch, joined } from './flare';
import { sleet, wetness, whiteout } from './weather';

export const sunward = uniform(new Vector3());
export const nightfall = uniform(0);

export function atmosphere(ctx: FrontierContext) {
  const { scene } = ctx;
  const key = new DirectionalLight();
  key.castShadow = true;
  key.shadow.autoUpdate = false;
  key.shadow.mapSize.setScalar(ctx.quality === 'high' ? 3072 : 1536);
  Object.assign(key.shadow.camera, {
    left: -325,
    right: 325,
    top: 140,
    bottom: -100,
    near: 50,
    far: 1100,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = 0.19;
  key.shadow.bias = -0.00012;
  const island = !!ctx.terrain.island;
  const fill = island
    ? new HemisphereLight(0x6f9ff8, 0x625275, 1.6)
    : new HemisphereLight(0xabbfdc, 0x736257, 1.6);
  const campaign = island && !!ctx.sim.year.household;
  // The pale paving immediately outside the door catches the low sun.
  // Use the existing diffuse fill to return light towards the building and
  // the people facing that patch of road, without brightening the ground again.
  const skyIrradiance = uniform(fill.color.clone().multiplyScalar(fill.intensity)).setGroup(
    renderGroup,
  );
  const pavingIrradiance = uniform(new Vector3()).setGroup(renderGroup);
  if (campaign) {
    const paving = vec3(-259.1, 14.05, 1.1).sub(positionWorld);
    const radius2 = paving.dot(paving);
    // A soft lobe over the sunlit patch peaks 3m out and falls to zero
    // with a flat derivative at 8m. No extra light or shadow pass.
    const falloff = radius2
      .mul(-1 / 64)
      .add(1)
      .max(0);
    const weight = normalWorld.dot(paving).max(0).mul(falloff.pow2(), falloff);
    Object.assign(fill, { colorNode: pavingIrradiance.mul(weight).add(skyIrradiance) });
  }
  const right = new Vector3();
  const up = new Vector3();
  const shift = new Vector3();
  const skyFill = fill.color.clone();
  const ground = fill.groundColor.clone();
  const skylight = skyFill.clone().setHex(0x9ab4d2);
  const sandstone = ground.clone().setHex(0x836f5c);
  const coastalHaze = new Vector3(0.89, 0.74, 0.51);
  let previousStreet = 0;
  if (campaign) {
    // Use a texel-aligned filter so camera motion cannot rotate the PCF taps.
    // Three passes the filter a single object despite the positional typings.
    type Samples = { shadowCoord: Node<'vec3'> };
    const filter = PCFSoftShadowFilter as unknown as (samples: Samples) => Node<'float'>;
    Object.assign(key.shadow, {
      filterNode: (samples: Samples) => {
        const edge = samples.shadowCoord.xy.sub(0.5).abs();
        return mix(filter(samples), 1, smoothstep(0.4, 0.5, edge.x.max(edge.y)));
      },
    });
  }
  // Keep the same lighting pipeline through the first transition to the island.
  key.layers.enable(1);
  fill.layers.enable(1);
  scene.add(key, key.target, fill);
  const horizon = uniform(new Vector3());
  const zenith = uniform(new Vector3());
  const air = uniform(new Vector3());
  const fire = uniform(new Vector3());
  let fixedHour: number | undefined;
  const rose = new Vector3(0.86, 0.32, 0.16);
  const day = new Vector3(0.67, 0.85, 0.99);
  const blue = new Vector3(0.106, 0.174, 0.283);
  const moon = new Vector3(0.37, 0.57, 0.88);
  const winterAt = (tick: number) => smooth((tick - 2 * span(ctx.sim.year) + 30) / 60);
  function light() {
    const now = ctx.sim.year.tick + ctx.sim.alpha;
    const hours = fixedHour ?? ((island ? 7.65 : 6.4) + (Math.max(0, now - 16) * 24) / 620) % 24;
    // Keep sunlight continuous across one-second season ticks without
    // invalidating every vegetation batch between ticks.
    const cold = winterAt(now);
    const season = clamp((now - span(ctx.sim.year) + 30) / 60) + cold;
    const noon = smooth((6 - Math.abs(hours - 12)) / 5);
    dusk.value = smooth((hours - 14) / 4) * (1 - smooth((hours - 20) / 4));
    const night = 1 - smooth((Math.min(hours, 24 - hours) - 4) / 2);
    nightfall.value = night;
    const strength = 1 - night * 0.74;
    const daylight = campaign ? (1 - night) * (1 - whiteout.value) * (1 - dusk.value) : 0;
    const sunrise = daylight * (1 - noon);
    const slip = edges[0].value + edges[1].value + edges[2].value;
    const altitude =
      0.205 +
      daylight * 0.21 -
      sunrise * 0.054 +
      noon * 0.2 -
      dusk.value * 0.042 -
      cold * 0.045 +
      (0.025 + 0.047 * cold) * slip;
    const azimuth =
      (island ? -0.54 : -0.23) +
      season * 0.16 +
      daylight * 0.11 +
      sunrise * 0.28 +
      (hours - 6.4) * 0.02 -
      smooth((hours - 19) / 5) * 0.48;
    sunward.value
      .set(1, altitude, azimuth - slip * (0.064 + 0.049 * cold) + joined.value * 0.078)
      .normalize();
    const field = ctx.terrain.island;
    // In the river shot the commander is a quarter kilometre off camera.
    const onRiver =
      campaign &&
      ctx.mode === 'cinematic' &&
      !ctx.shadowFocus &&
      Math.abs(ctx.camera.position.x) < 32 &&
      Math.abs(ctx.camera.position.z + 93) < 32;
    if (campaign && field) {
      // Only zoom changes the projection. Walking, riding and camera bob keep
      // the same texel size and depth bias in every settlement.
      const street = onRiver
        ? 0.94
        : ctx.mode === 'cinematic'
          ? 1 - smooth((ctx.camera.position.distanceTo(ctx.commander.position) - 32) / 60)
          : 1 - smooth((field.altitude - 16) / 58);
      if (street !== previousStreet) {
        const lens = key.shadow.camera;
        lens.right = 325 - 279 * street;
        lens.left = -lens.right;
        lens.top = 140 - 108 * street;
        lens.bottom = -100 + 76 * street;
        lens.updateProjectionMatrix();
        key.shadow.normalBias = 0.19 - 0.155 * street;
        key.shadow.bias = -0.00012 + 0.000102 * street;
        if (Math.abs(previousStreet - street) > 0.2) key.shadow.needsUpdate = true;
        previousStreet = street;
      }
      fill.color.lerpColors(skyFill, skylight, daylight);
      fill.groundColor.lerpColors(ground, sandstone, daylight);
    }
    if (field) {
      const p = onRiver
        ? { x: 0, z: -69 }
        : (ctx.shadowFocus ?? field.view ?? ctx.commander.position);
      const y = onRiver
        ? 1
        : (ctx.shadowFocus?.y ??
          (field.view ? ctx.terrain.heightAt(p.x, p.z) : ctx.commander.position.y));
      // Snap displacement in the light's projection, not world coordinates.
      // A local delta also keeps small sun rotations local far from the origin.
      const lens = key.shadow.camera;
      const dx = (lens.right - lens.left) / key.shadow.mapSize.x;
      const dy = (lens.top - lens.bottom) / key.shadow.mapSize.y;
      right.crossVectors(lens.up, sunward.value).normalize();
      up.crossVectors(sunward.value, right);
      shift.set(p.x, y + 3, p.z).sub(key.target.position);
      const u = shift.dot(right);
      const v = shift.dot(up);
      key.target.position
        .set(p.x, y + 3, p.z)
        .addScaledVector(right, Math.round(u / dx) * dx - u)
        .addScaledVector(up, Math.round(v / dy) * dy - v);
    }
    key.position.copy(sunward.value).multiplyScalar(570).add(key.target.position);
    // Amber light on stone and terracotta. Keep the existing moon and storm colours.
    const amber = island ? (1 - night) * (1 - dusk.value) * (1 - whiteout.value) : 0;
    const morning = hours < 12 ? (1 - noon) * amber : 0;
    key.color.setRGB(
      1,
      (island ? 0.53 : 0.6) - amber * 0.085 - morning * 0.14 + noon * 0.21 - dusk.value * 0.23,
      (island ? 0.21 : 0.285) - amber * 0.073 - morning * 0.09 + noon * 0.3 - dusk.value * 0.14,
    );
    key.color.g += daylight * (0.2 - 0.14 * noon) + morning * 0.155;
    key.color.b += daylight * (0.15 - 0.06 * noon) + morning * 0.042;
    key.color.lerpColors(key.color, silver, night);
    key.intensity =
      ((island ? 12.5 : 10) - amber * 0.55 - morning * 1.6 + 2 * noon - dusk.value * 2.2) *
      (1 - night * 0.59) *
      (1 - daylight * 0.15 + morning * 0.105) *
      (1 - whiteout.value * 0.73);
    fill.intensity =
      ((island ? 1.88 : 1.68) + noon * 0.53 - dusk.value * 0.44) * (1 - night * 0.42);
    if (campaign) {
      fill.intensity *= 1 - sunrise * 0.21;
      skyIrradiance.value.copy(fill.color).multiplyScalar(fill.intensity);
      pavingIrradiance.value
        .set(0.52, 0.43, 0.32)
        .multiplyScalar(daylight * (0.67 + 0.33 * sunrise));
    }
    horizon.value.set(1.12, 0.68, 0.39).lerp(rose, dusk.value).lerp(day, noon).lerp(blue, night);
    fire.value.set(2.7, 1.46 - dusk.value * 0.7, 0.54 - dusk.value * 0.38).lerp(moon, night);
    zenith.value.set(0.027, 0.072, 0.14).multiplyScalar(strength * (1 + noon * 1.8));
    air.value
      .set(island ? 0.065 : 0.155, 0.231, island ? 0.56 : 0.33)
      .multiplyScalar(strength * (1 + noon * 0.4 - dusk.value * 0.32));
    if (campaign) {
      air.value.lerp(coastalHaze, sunrise * 0.85);
      horizon.value.lerp(coastalHaze, sunrise * 0.55);
      zenith.value.multiplyScalar(1 + sunrise * 1.8);
    }
  }
  const silver = key.color.clone().setRGB(0.43, 0.66, 1);
  light();
  ctx.on('time', (detail) => {
    if (typeof detail !== 'number' || !Number.isFinite(detail)) return;
    fixedHour = detail === 6.4 ? undefined : ((detail % 24) + 24) % 24;
  });
  ctx.sim.onTick(({ tick }) => {
    harvest.value = smooth((tick - span(ctx.sim.year) * 1.47) / 110);
    winter.value = winterAt(tick);
  });
  let lastShadow = -Infinity;
  ctx.frame((_, time) => {
    light();
    clock.value = time;
    // Keep the rider and moving cast in step with their shadows, even while story time is paused.
    const interval = campaign ? 0 : 1 / (30 * Math.max(1, ctx.sim.speed));
    if (time - lastShadow >= interval - 0.0005) {
      key.shadow.needsUpdate = true;
      lastShadow = time;
    }
  });

  const ray = positionWorldDirection;
  const radius = ray.distance(sunward);
  const halo = radius.mul(-3.5).exp();
  const high = smoothstep(0, 0.41, ray.y).pow(0.52);
  const atmosphere = mix(horizon, zenith, high).add(fire.mul(halo, high.mul(-0.94).add(1.02)));
  const drift = vec2(clock.mul(0.0014), clock.mul(-0.00032));
  const ceiling = ray.xz.div(ray.y.max(0).add(0.058)).mul(vec2(0.085, 0.21));
  const veil = paint.sample(ceiling.mul(0.55).add(drift)).r;
  const curl = ceiling.add(veil.mul(0.09), drift);
  const density = paint
    .sample(curl)
    .r.mul(0.57)
    .add(veil.mul(0.45), paint.sample(curl.mul(3.3)).g.mul(0.18));
  const storm = smoothstep(0.46, 0.82, density).mul(smoothstep(0.015, 0.14, ray.y));
  const rim = density.sub(0.578).abs().mul(-21).exp();
  const lit = atmosphere.mul(0.32).add(zenith.mul(0.4), vec3(fire).mul(halo, rim, 0.52));
  const stars = paint
    .sample(ray.xy.add(ray.zx.mul(0.55)).mul(1.34))
    .a.pow(2)
    .mul(high, 0.96);
  const sky = mix(atmosphere.add(stars.mul(nightfall.mul(4).add(1))), lit, storm);
  const sun = cameraViewMatrix.mul(vec4(sunward, 0));
  const pixel = cameraViewMatrix.mul(vec4(ray, 0));
  const offset = pixel.xy.div(pixel.z).sub(sun.xy.div(sun.z.min(-0.001)));
  const limb = offset
    .length()
    .sub(0.092)
    .add(smoothstep(-0.1, 0, sun.z));
  const angle = offset.normalize();
  const shimmer = vec2(clock.mul(0.014), clock.mul(0.008).sin());
  const plume = paint
    .sample(angle.mul(0.54).add(shimmer))
    .r.add(paint.sample(angle.mul(2.2).sub(shimmer.mul(2))).r.mul(0.38), 0.37);
  const radiance = limb
    .abs()
    .mul(-54)
    .div(plume)
    .exp()
    .mul(plume, 2.8)
    .add(limb.abs().mul(-510).exp().mul(29), limb.abs().mul(-15).exp().mul(plume.pow(3), 0.23));
  const eclipse = vec3(0.002, 0.003, 0.006).add(limb.abs().mul(-145).exp().mul(0.04));
  const seam = paint.sample(ray.zy.mul(1.8).add(ray.x.mul(0.51))).rg.sub(0.5);
  const opening = joined.oneMinus().add(flinch.mul(0.65));
  const ink = mix(vec3(1, 0.69, 0.32), vec3(1, 0.27, 0.12), claimant);
  let gilt: Node<'vec3'> = vec3(0);
  for (const [index, edge] of edges.entries()) {
    const arc = 0.19 + (index * Math.PI * 2) / 3;
    const axis = vec2(Math.cos(arc), Math.sin(arc));
    const direction = offset.dot(axis);
    const width = offset.dot(vec2(-Math.sin(arc), Math.cos(arc)));
    const thread = width.add(seam.x.mul(0.092), seam.y.mul(0.012)).abs();
    const fissure = thread
      .mul(-530)
      .exp()
      .mul(2.5)
      .add(thread.mul(-62).exp().mul(0.38))
      .mul(
        smoothstep(0.09, 0.13, direction),
        smoothstep(0.16, 0.78, direction).oneMinus(),
        opening,
      );
    const contour = limb
      .sub(opening.mul(width.mul(0.38).add(0.064 + index * 0.013)))
      .add(seam.y.mul(opening, 0.008))
      .abs();
    const lip = contour.mul(-620).exp().mul(4.7).add(contour.mul(-108).exp().mul(0.54));
    const segment = smoothstep(0.45, 0.67, angle.dot(axis));
    const hue = mix(
      index === 1 ? vec3(0.55, 0.85, 1) : index === 0 ? vec3(1, 0.72, 0.28) : vec3(1, 0.32, 0.13),
      ink,
      joined,
    );
    gilt = gilt.add(
      hue.mul(edge, lip.mul(segment).add(fissure), smoothstep(-0.3, 0, sun.z).oneMinus()),
    );
  }
  const prominence = angle.x
    .mul(3)
    .sub(angle.x.pow2().mul(angle.x, 4))
    .mul(0.5)
    .add(0.5)
    .clamp()
    .pow(7);
  const filigree = limb.add(0.007, prominence.mul(0.023), seam.y.mul(0.009)).abs();
  const coronet = ink.mul(
    filigree.mul(-534).exp().mul(2.7).add(filigree.mul(-102).exp().mul(0.34)),
    joined.pow2(),
    plume,
  );
  const vault = mix(
    eclipse.add(coronet),
    sky.add(mix(vec3(1, 0.93, 0.82), vec3(0.51, 0.78, 1), nightfall).mul(radiance), gilt),
    smoothstep(-0.0011, 0.0011, limb),
  );
  scene.backgroundNode = mix(
    mix(vault, vec3(0.14, 0.19, 0.25), sleet.mul(0.56)),
    vec3(0.54, 0.63, 0.69),
    whiteout.mul(0.87),
  );

  const sight = positionWorld.sub(cameraPosition);
  const forward = sight.normalize().dot(sunward).max(0);
  const lightShafts = paint.sample(positionWorld.xz.mul(vec2(0.003, 0.011)).add(drift)).r;
  const hollow = smoothstep(0, 47, positionWorld.y).oneMinus().mul(lightShafts.add(0.38));
  const overhead = smoothstep(90, 330, cameraPosition.y);
  const distance = sight
    .length()
    .sub(cameraPosition.y.max(0).mul(0.81))
    .sub(campaign ? 7 : 15)
    .max(0)
    .mul(overhead.mul(-0.48).add(1));
  // The overview keeps its own unlit atlas.
  // Preserve local silhouettes at water level and leave distant ridges in haze.
  const clarity = campaign
    ? mix(
        smoothstep(34, 130, distance).mul(0.54).add(0.46),
        1,
        smoothstep(
          50,
          85,
          cameraPosition.xz.distance(vec2(0, -89)).min(cameraPosition.xz.distance(vec2(-237, 8))),
        ),
      )
    : 1;
  const mist = distance
    .mul(clarity)
    .mul(hollow.mul(island ? 0.0031 : 0.00138).add(0.00095))
    .add(island ? 0.008 : 0)
    .negate()
    .exp()
    .oneMinus();
  const glow = fire.mul(forward.pow(9), 0.35, hollow.mul(0.69).add(0.31));
  const downpour = wetness(positionWorld.z)
    .max(sleet.mul(0.72))
    .mul(smoothstep(0, 61, distance), 0.64);
  const squall = whiteout.mul(smoothstep(0, 137, distance));
  const vapour = mix(
    mix(air.add(glow, fire.mul(crownLight, hollow, 0.061)), vec3(0.13, 0.19, 0.25), downpour),
    vec3(0.68, 0.74, 0.81),
    squall,
  );
  const margin = positionWorld.x.abs().sub(width).max(positionWorld.z.abs().sub(depth));
  const traveller = uniform(ctx.commander.position);
  const border = ctx.terrain.island
    ? smoothstep(465, 760, sight.length()).mul(smoothstep(135, 365, cameraPosition.y).oneMinus())
    : smoothstep(-10, 8, margin.add(lightShafts.mul(4))).mul(
        // Leave distant peaks and skyline geometry in the normal aerial haze.
        smoothstep(8, 58, margin).oneMinus(),
        smoothstep(12, 48, positionWorld.y).oneMinus(),
        smoothstep(90, 260, cameraPosition.y).oneMinus(),
        mix(0.18, 0.95, smoothstep(1.3, 10, positionWorld.xz.distance(traveller.xz))),
      );
  scene.fogNode = fog(
    mix(vapour, air.mul(1.85), border),
    mist.max(downpour).max(squall.mul(0.96)).max(border),
  );
}
