import { ardeaDetail } from './ardea-detail';
import { prepareFaces } from './faces';
import type { FrontierContext } from '../types';
import { loadIsland } from './island';
import { landscape, loadMarketPaving } from './land';
import { loadKitchen } from './kitchen';
import { atmosphere } from './light';
import { penitents } from './kings';
import { wilds } from './growth';
import { towns } from './towns';
import { life } from './life';
import { visibility } from './sight';
import { procession } from './flare';
import { witness } from './witness';
import { moments } from './moments';
import { ruins } from './ruins';
import { works } from './craft';
import { weather } from './weather';

export async function mount(ctx: FrontierContext) {
  const faces = ctx.sim.year.household ? prepareFaces(ctx.scene) : undefined;
  const kitchen = ctx.sim.year.household ? loadKitchen() : undefined;
  const paving = ctx.sim.year.household ? loadMarketPaving() : undefined;
  const turf = ctx.sim.year.household
    ? loadMarketPaving('/materials/aerial_grass_rock.webp')
    : undefined;
  const stone =
    ctx.terrain.solids && ctx.sim.year.household
      ? loadMarketPaving('/materials/medieval_blocks_03.webp')
      : undefined;
  if (ctx.terrain.solids && ctx.sim.year.household) {
    ctx.terrain.island = await loadIsland();
  }
  ctx.emit('replace', 'sky');
  ctx.emit('replace', 'ground');
  const state = witness(ctx);
  ctx.frame(state.refresh);
  weather(ctx, state);
  const flare = procession(ctx, state);
  atmosphere(ctx);
  const firstMesh = ctx.scene.children.length;
  const lane = landscape(ctx, state, await paving, await turf);
  if (ctx.terrain.island && ctx.sim.year.household) ardeaDetail(ctx);
  ruins(ctx, state);
  penitents(ctx);
  const settlement = towns(ctx, state, await kitchen);
  works(ctx, state, settlement.stone);
  wilds(ctx, lane, state.visible, settlement.shelter.threshold);
  await faces;
  life(ctx, settlement, state);
  for (const root of ctx.scene.children.slice(firstMesh)) {
    root.traverse((mesh) => {
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
    });
  }
  const api = visibility(ctx);
  if (ctx.terrain.island) (await import('./outlands')).outlands(ctx, await stone, lane.lane);
  moments(ctx, settlement.shelter.threshold);

  const shot = (
    name: string,
    hours: number,
    fov: number,
    eye: [number, number, number],
    look: [number, number, number],
    stage?: () => void,
  ) => {
    ctx.moment(name, () => {
      ctx.emit('replace', 'camera');
      ctx.emit('time', hours);
      stage?.();
      ctx.mode = name === 'aerial' ? 'table' : 'cinematic';
      ctx.camera.fov = fov;
      ctx.camera.position.set(...eye);
      ctx.camera.lookAt(...look);
      ctx.camera.updateProjectionMatrix();
    });
  };
  shot('vista', 6.4, 49, [-391, 73, 116], [-174, 54, -5]);
  shot('crown-flare', 6.6, 50, [-157, 108, 116], [116, 69, -73], flare);
  for (const [name, offset] of [
    ['broken-rain', -6.6],
    ['returning-rain', 1.3],
    ['falling-rain', 4.69],
  ] as const)
    shot(name, 6.6, 40, [247, 167, -151], [433, 172, -266], () => flare(offset));
  shot('passing-light', 6.6, 50, [-109, 45, 7], [-15, 11, -56], () => flare(3));
  shot('river', 18.2, 55, [-10.2, 1.82, -98], [9, 4.1, -70]);
  for (const [name, east] of [
    ['near-shingle', 8.3],
    ['clear-water', 1.1],
  ] as const)
    shot(name, 18.2, 58, [east, 1.75, -104], [17, 4, -72]);
  shot('wheel-track', 17.86, 59, [-31, 7, -70], [19, 2.4, -70], () => {
    ctx.frame((_, time) => {
      const east = Math.min(32, time * 5.5 - 32);
      ctx.camera.position.set(east, ctx.terrain.heightAt(east, -70) + 1.72, -70.52);
      ctx.camera.lookAt(east + 24, ctx.terrain.heightAt(east + 24, -70) + 1.3, -70);
    });
  });
  shot('east-bank', 18.2, 58, [1.2, 1.75, -104], [15, 4, -72], () => {
    ctx.frame((_, time) => {
      ctx.camera.position.x = 4.7 + Math.sin(time * 0.31 - 1.4) * 3.6;
      ctx.camera.lookAt(17, 4, -72);
    });
  });
  for (const [name, tick] of [
    ['unbroken', 8],
    ['underfoot', 15],
    ['springback', 19],
    ['last-hoof', 28],
  ] as const) {
    const ground = ctx.terrain.heightAt(-195, 37);
    shot(name, 7.3, 47, [-195, ground + 3.7, 27], [-195, ground + 0.9, 38], () => {
      const refusal = ctx.sim.order({
        type: 'field',
        ids: ['player6'],
        stance: 'press',
        pos: { x: -10, z: 10 },
      });
      if (refusal) throw new Error(refusal);
      ctx.sim.skip(tick);
    });
  }
  for (const [name, tick] of [
    ['bound', 127],
    ['released', 151],
    ['turned-staff', 477],
  ] as const) {
    const [gate] = ctx.sim.year.seats;
    const center = ctx.toWorld(gate);
    shot(name, 7.4, 53, [-198, center.y + 16, -106], [center.x, center.y + 12, center.z], () => {
      const ids = ctx.sim
        .senses()
        .own.filter((unit) => unit.army === 0)
        .map((unit) => unit.id);
      const march = (x: number, z: number) => {
        const refusal = ctx.sim.order({ type: 'field', ids, stance: 'hold', pos: { x, z } });
        if (refusal) throw new Error(refusal);
      };
      march(gate.x, gate.z);
      ctx.sim.skip(Math.min(147, tick));
      if (tick > 147) {
        march(-44, -14);
        ctx.sim.skip(tick - 147);
      }
    });
  }
  shot('village', 7.7, 51, [-74, ctx.terrain.heightAt(-74, -54) + 1.82, -54], [-34, 10.9, -45]);
  shot('aerial', 7.7, 51, [-47, 461, 227], [0, 0, 0]);
  shot('sightline', 7, 51, [-336, 39, -44], [-260, 16, 0], () => {
    ctx.sim.speed = 0;
    api.fadeAround({ x: -260, y: 16, z: 0 }, 25);
  });
  shot('restored', 7, 51, [-336, 39, -44], [-260, 16, 0], () => {
    ctx.sim.speed = 0;
    api.fadeAround({ x: -260, y: 16, z: 0 }, 25);
    const stop = ctx.frame((_, time) => {
      if (time < 3) return;
      api.fadeAround(null);
      stop();
    });
  });
  shot('dusk-keep', 17.6, 50, [198, 23, 41], [292, 30, 0]);
  shot('afterglow', 18.2, 53, [-152, 127, 32], [9, 2, 118], () => ctx.sim.skip(400));
  shot('reaping', 16, 49, [-93, 29, -19], [-57, 6, -43], () => ctx.sim.skip(840));
  for (const [name, tick] of [
    ['swath', 835],
    ['unloaded', 850],
  ] as const)
    shot(name, 16, 39, [-70, 12, -56], [-58, 7.4, -39], () => ctx.sim.skip(tick));
  shot('winter', 8.2, 53, [-105, 35, -13], [-30, 5, -65], () => ctx.sim.skip(1000));
  for (const [moment, tick] of [
    ['alarm', 845],
    ['doorlight', 852],
    ['side-door', 852],
    ['shelter', 852],
    ['homecoming', 852],
  ] as const) {
    shot(moment, 16, 38, [-57, 10, -45], [-47, 6.8, -31], () => {
      ctx.sim.skip(805);
      const rider = ctx.sim.senses().own.find((unit) => unit.kind === 'commander')!;
      const send = (east: number) => {
        const refusal = ctx.sim.order({
          type: 'field',
          ids: [rider.id],
          stance: 'hold',
          pos: { x: east, z: -9 },
        });
        if (refusal) throw new Error(refusal);
      };
      send(-7);
      ctx.sim.skip(tick - 805);
      if (moment === 'doorlight') ctx.sim.speed = 0.66;
      if (moment === 'side-door') ctx.sim.speed = 0.704;
      if (moment === 'homecoming') {
        send(-42);
        ctx.sim.speed = 1.21;
      }
      const watcher = ctx.frame(() => {
        const travel = Math.min(
          1,
          Math.max(0, (ctx.time - (moment === 'alarm' ? 6.45 : 0.4)) / 4.8),
        );
        const [east, base, north] = settlement.shelter.threshold;
        if (moment === 'side-door') {
          ctx.camera.position.set(east + 0.38, base + 1.72, north - 6.49);
          ctx.camera.lookAt(east, base + 0.94, north - 0.24);
          watcher();
          return;
        }
        ctx.camera.position.set(-65 + travel * 10, 10 + travel * 1.4, -50 + travel * 21);
        ctx.camera.lookAt(
          -52 + (east + 52) * travel,
          7 + (base - 6) * travel,
          -42 + (north + 42) * travel,
        );
        if (travel === 1) watcher();
      });
    });
  }
  for (const [name, tick] of [
    ['sleeping', 320],
    ['waking', 360],
    ['still', 392],
  ] as const)
    shot(name, 17.8, 46, [-107, 17, 142], [-79, 10, 177], () => ctx.sim.skip(tick));
  shot('red-lantern', 17.7, 48, [-66, 14, -27], [-22, 16, -34], () => ctx.sim.skip(840));
  for (const [name, speed] of [
    ['red-water', 0.91],
    ['torn-water', 1.08],
  ] as const)
    shot(name, 17.7, 43, [-48, 10.6, -42], [-35, 9.7, -45], () => {
      const refusal = ctx.sim.order({
        type: 'field',
        ids: ['player1'],
        stance: 'hold',
        pos: { x: -15, z: -9 },
      });
      if (refusal) throw new Error(refusal);
      ctx.sim.skip(151);
      ctx.sim.speed = speed;
    });
  shot('windmill', 7.2, 45, [-184, 18, 85], [-210, 19, 55]);
}
