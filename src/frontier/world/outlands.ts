import {
  cameraPosition,
  mix,
  normalLocal,
  positionGeometry,
  positionWorld,
  smoothstep,
  texture,
  vec2,
} from 'three/tsl';
import { scree } from './scree';
import { houseView } from './house-view';
import { climbers } from './climbers';
import { workshopAid } from './aid';
import { crops, garden, gardenIndex } from './courtyards';
import { trades, workshopOffer } from '../../sim/trades';
import { veraBuildings, veraKey } from './vera-buildings';
import { upperFloors } from './frontage';
import { quarter } from './ardea';
import { canopyWind, flora } from './flora';
import { pasture } from './pasture';
import {
  districtDetail,
  dressShoulders,
  foundry,
  shipyards,
  shoulderBatch,
} from './district-detail';
import { docks } from './ferries';
import { Solids } from '../ride/solids';
import {
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MathUtils,
  MeshLambertNodeMaterial,
  Object3D,
  PlaneGeometry,
  type Texture,
} from 'three/webgpu';
import { Carving, dice, noise } from './paint';
import { fir, foliage } from './growth';
import {
  doorDetails,
  forecourt,
  pavingIndex,
  habitat,
  yards,
  lots,
  settlements,
  streamTile,
  tile,
  woodland,
} from './island';

import type { FrontierContext } from '../types';

import { buildingBatch, buildingIndex, buildingModel, dyeRoof, modelCount } from './buildings';

export function outlands(
  ctx: FrontierContext,
  stoneMap?: Texture,
  lane?: (x: number, z: number, onlyRoad: boolean) => number,
) {
  docks(ctx, new Carving());
  const field = ctx.terrain.island!,
    grid = ctx.terrain.solids!;

  const houses = Array.from({ length: modelCount }, (_, style) => {
    const m = buildingModel(style);
    // Local projection follows each rotated lot. Use a single weathered
    // stone course at the base and let limewash obscure the upper joints.
    if (stoneMap && m.material instanceof MeshLambertNodeMaterial && m.material.colorNode) {
      const p = positionGeometry;
      const u = mix(p.x, p.z, normalLocal.x.abs());
      const face = texture(stoneMap, vec2(u, p.y).mul(0.245)).g;
      const close = smoothstep(42, 95, cameraPosition.distance(positionWorld)).oneMinus();
      const wall = smoothstep(0.05, 0.32, normalLocal.y.abs()).oneMinus();
      const exposure = smoothstep(0.85, 2.35, p.y).mul(-0.52).add(0.85);
      const relief = face.mul(3.4).add(0.29).clamp(0.32, 1.36);
      m.material.colorNode = m.material.colorNode.mul(mix(1, relief, wall.mul(close, exposure)));
    }
    return new InstancedMesh(
      m.geometry,
      m.material,
      style === 24 || style === 25
        ? 1
        : style >= 21
          ? 1024
          : style >= 15
            ? 64
            : style >= 11
              ? 2
              : 1024,
    );
  });
  const trees = new InstancedMesh(
    fir(true),
    new MeshLambertNodeMaterial({
      map: foliage('pine'),
      side: DoubleSide,
      alphaTest: 0.32,
      alphaToCoverage: true,
    }),
    8192,
  );
  // Keep denser, layered boughs on street trees only. Reuse the woodland texture.
  const firs = new InstancedMesh(fir(), trees.material, 4096);
  const trunks = new InstancedMesh(
    new CylinderGeometry(0.085, 0.24, 1, 6).translate(0, 0.5, 0),
    new MeshLambertNodeMaterial({ color: 0x4b392a }),
    8192,
  );
  const shrubs = new InstancedMesh(
    new PlaneGeometry(1.8, 1).translate(0, 0.5, 0),
    new MeshLambertNodeMaterial({
      map: foliage('shrub'),
      side: DoubleSide,
      alphaTest: 0.35,
      alphaToCoverage: true,
    }),
    40960,
  );
  canopyWind(trees.material, 'pine');
  canopyWind(shrubs.material, 'shrub');
  const courts = crops.map((kind) => {
    const model = garden(kind);
    return new InstancedMesh(model.geometry, model.material, 1024);
  });
  const stone = new Carving();
  stone.lathe(
    0x8b8273,
    0,
    0,
    [
      [-0.75, 1, 0.85],
      [0.18, 1, 0.81],
      [0.64, 0.67, 0.53, 0.12, 0.1],
      [0.81, 0.04, 0.05, 0.35, 0.13],
    ],
    7,
  );
  const shingle = new InstancedMesh(stone.mesh().geometry, courts[0].material, 2048);
  const chips = new InstancedMesh(shingle.geometry,shingle.material,25*9*5);
  // Short runs of worn flags, bedded into the ground. One batch for every street.
  const flags = new Carving();
  flags.lathe(
    0xbfa37c,
    -0.23,
    0,
    [
      [-0.17, 0.49, 0.43],
      [0.035, 0.45, 0.4],
      [0.054, 0, 0],
    ],
    7,
    0.1,
  );
  flags.lathe(
    0xa99476,
    0.4,
    -0.06,
    [
      [-0.17, 0.32, 0.37],
      [0.046, 0.29, 0.34],
      [0.06, 0, 0],
    ],
    6,
    0.4,
  );
  const paths = new InstancedMesh(flags.mesh().geometry, courts[0].material, 4096);
  const shoulders = shoulderBatch();
  shoulders.name = 'Road shoulders';
  const reeds = flora('reed', 6656),
    palms = flora('palm', 2048),
    yucca = flora('yucca', 3072),
    willows = flora('willow', 4096);
  const plants = [trees, firs, shrubs, reeds, palms, yucca, willows];
  // A folded canopy means the town's order has been filled at every matching counter.
  const cloth = new Carving();
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.66 - 0.33,
      b = a + 0.66,
      dye = i % 2 ? 0x744336 : 0xffffff;
    cloth.face(dye, [a, 3.68, 3.42], [a, 3.13, 4.7], [b, 3.13, 4.7], [b, 3.68, 3.42]);
    cloth.block(i % 2 ? 0x6b462c : 0xffffff, i * 0.66, 3.01, 4.7, 0.66, 0.24, 0.05);
  }
  const canopy = cloth.mesh();
  canopy.material.side = DoubleSide;
  const awnings = new InstancedMesh(canopy.geometry, canopy.material, 1024);
  const dyes = [0x64c2c3, 0xde7344, 0xce4930, 0xd09946, 0xac6688, 0x819edf, 0xffca58, 0x9fd6cf];
  // Keep the trade's accent but weave it with a local dye. Bake the tint on tile load.
  const districtDyes = {
    alpine: new Color(0xb3b7ea),
    desert: new Color(0xf7984d),
    forest: new Color(0x639871),
    marsh: new Color(0x4fbabf),
    meadow: new Color(0xf5cc80),
  };
  const aid = workshopAid();
  const vines = [climbers(91, 0xee7193, -1), climbers(302, 0xffca66, 1)];
  const vinePose = new Matrix4();
  const batches = [
    ...vines,
    awnings,
    ...aid.batches,
    ...houses,
    ...plants,
    trunks,
    ...courts,
    shingle,
    chips,
    paths,
    shoulders,
  ];
  for (const m of batches) {
    m.castShadow = m.receiveShadow = true;
    ctx.scene.add(m);
  }
  paths.castShadow = chips.castShadow = shoulders.castShadow = false;
  for (const vine of vines) vine.castShadow = false;
  const pose = new Object3D(),
    tint = new Color();
  let lastX = Infinity,
    lastZ = Infinity;
  let inspecting = false;
  let lastSales: number[] | undefined,
    lastCount = 0,
    lastAid: number[] | undefined,
    lastAidCount = 0;
  const counters: { id: number; matrix: typeof pose.matrix; trade: number; dye: number }[] = [];
  const fold = new Matrix4();
  const foldedPose = new Matrix4();
  const raised = new Set<number>();
  function rollCloth(index: number, matrix: Matrix4, t: number) {
    fold.makeScale(1, 1 - t, 1 - t).setPosition(0, 3.68 * t, 3.42 * t);
    awnings.setMatrixAt(index, foldedPose.multiplyMatrices(matrix, fold));
    awnings.instanceMatrix.needsUpdate = true;
  }
  // Raise the shade as someone walks under its edge. Keep the street passable.
  function shade(matrix: Matrix4) {
    if (inspecting) return 0;
    const m = matrix.elements;
    const dx = ctx.commander.position.x - m[12],
      dz = ctx.commander.position.z - m[14];
    if (Math.abs(dx) > 10 || Math.abs(dz) > 10) return 0;
    const scaleSq = m[0] ** 2 + m[2] ** 2;
    const side = Math.abs(dx * m[0] + dz * m[2]) / scaleSq;
    const depth = (dx * m[8] + dz * m[10]) / scaleSq;
    if (depth < 0) return 0;
    return 0.94 * (1 - MathUtils.smoothstep(Math.max(side + 1.5, depth), 4.65, 6.25));
  }
  function openCounters(sales: number[] | undefined, aided: number[] | undefined) {
    lastAid = aided;
    lastAidCount = aided?.length ?? 0;
    aid.update(counters, aided);
    lastSales = sales;
    lastCount = sales?.length ?? 0;
    raised.clear();
    awnings.count = 0;
    for (const { id, matrix, dye } of counters) {
      if (sales?.includes(id)) continue;
      awnings.setColorAt(awnings.count, tint.setHex(dye));
      awnings.setMatrixAt(awnings.count++, matrix);
    }
    awnings.instanceMatrix.needsUpdate = true;
    if (awnings.instanceColor) awnings.instanceColor.needsUpdate = true;
    awnings.computeBoundingSphere();
    awnings.visible = awnings.count > 0;
  }
  const detailed = new Map<number, ReturnType<typeof districtDetail>>();
  const plans = new Map<number, ReturnType<typeof lots>>();
  const walks = new WeakMap<ReturnType<typeof lots>, (typeof pose.matrix)[]>();
  function connect(homes: ReturnType<typeof lots>, plots: ReturnType<typeof yards>) {
    const cached = walks.get(homes);
    if (cached) return cached;
    const steps: (typeof pose.matrix)[] = [];
    const ground = ctx.terrain.heightAt;
    const nearby = pavingIndex(homes, plots);
    function lead(x: number, z: number, yaw: number, plot?: (typeof plots)[number]) {
      const start = steps.length;
      // Workshop doors face out. A work bed can be approached from either side.
      for (const turn of plot ? [0, 4, 2, -2, 1, -1, 3, -3] : [0]) {
        const angle = yaw + (turn * Math.PI) / 4;
        const s = Math.sin(angle),
          c = Math.cos(angle);
        let last = ground(x, z);
        for (let i = 0; i < 16; i++) {
          const d = (plot ? 1.92 : 0.42) + i * 0.76;
          const u = x + s * d,
            v = z + c * d;
          const y = ground(u, v);
          if (y < 0.45 || Math.abs(y - last) > (plot && !i ? 0.26 : 0.12)) break;
          const block = nearby(u, v);
          if (
            block.plots.some((p) => p !== plot && (p.x - u) ** 2 + (p.z - v) ** 2 < (p.h ? 1 : 5))
          )
            break;
          if (
            plot &&
            block.homes.some(
              (b) =>
                (b.u - u) ** 2 + (b.v - v) ** 2 < ((b.style >= 9 ? 22 : 5.45) * b.size + 0.5) ** 2,
            )
          )
            break;
          const n = noise(u, v);
          pose.position.set(u, y, v);
          pose.rotation.set(
            -Math.atan(
              (ground(u + s * 0.38, v + c * 0.38) - ground(u - s * 0.38, v - c * 0.38)) / 0.76,
            ),
            angle + (i % 2) * Math.PI + (n - 0.5) * 0.21,
            0,
            'YXZ',
          );
          if (i % 2) pose.rotation.x *= -1;
          pose.scale.set((plot ? 0.92 : 1.36) + n * 0.18, 1, 1);
          pose.updateMatrix();
          steps.push(pose.matrix.clone());
          if (field.street(u, v) <= 2.85) return;
          last = y;
        }
        steps.length = start;
      }
    }
    const connected = new Set<(typeof plots)[number]>();
    for (const b of homes)
      if (b.trade !== undefined) {
        const apron = forecourt(field, homes, plots, b, ground, nearby);
        if (apron) {
          const s = Math.sin(b.yaw),
            c = Math.cos(b.yaw);
          for (const { x, y, z, width } of apron.flags) {
            const n = noise(x, z);
            const along = ground(x + s * 0.38, z + c * 0.38) - ground(x - s * 0.38, z - c * 0.38);
            const across = ground(x + c * 0.64, z - s * 0.64) - ground(x - c * 0.64, z + s * 0.64);
            pose.position.set(x, y, z);
            pose.rotation.set(-Math.atan(along / 0.76), b.yaw, Math.atan(across / 1.28), 'YXZ');
            pose.rotateY((n > 0.5 ? Math.PI : 0) + (n - 0.5) * 0.08);
            pose.scale.set(width * (0.95 + n * 0.08), 0.86 + n * 0.2, 1);
            pose.updateMatrix();
            steps.push(pose.matrix.clone());
          }
          if (apron.bed) connected.add(apron.bed);
          continue;
        }
        lead(b.u + Math.sin(b.yaw) * 3.58 * b.size, b.v + Math.cos(b.yaw) * 3.58 * b.size, b.yaw);
      }
    for (const p of plots)
      if (!p.h && !connected.has(p) && (p.work || p.cluster === 'street')) lead(p.x, p.z, p.yaw, p);
    // Keep business routes first. Lay a shorter walk from homes only where
    // the front door has a clear line to the street.
    for (const b of homes) {
      if (b.style >= 3 || b.civic !== undefined || b.trade !== undefined) continue;
      const x = b.u + Math.sin(b.yaw) * 3.5 * b.size;
      const z = b.v + Math.cos(b.yaw) * 3.5 * b.size;
      if (field.street(x, z) > 3.2 && field.street(x, z) < 10) lead(x, z, b.yaw);
    }
    pose.rotation.set(0, 0, 0, 'XYZ');
    if (!field.local) walks.set(homes, steps);
    return steps;
  }
  const evergreens = quarter(ctx);
  const entrances: typeof field.doors = [];
  field.doorGrid = grid;
  const district = field.quarter;
  const fittings = veraBuildings(ctx.sim.year.household ? district : [], houses[3].material);
  for (const mesh of fittings.values()) {
    batches.push(mesh);
    ctx.scene.add(mesh);
  }
  const sites = [{ x: -238, z: 0, id: -1, span: 0 }, ...settlements];
  let nextSite = 0;
  function prepareDistrict(cx: number, cz: number) {
    // The local height map is incomplete. Once expanded, prepare at most one
    // district per steady frame, including the next strip in any direction.
    if (field.local) return;
    while (nextSite < settlements.length) {
      const site = settlements[nextSite++];
      if (plans.has(site.id)) continue;
      if (Math.abs(site.x / tile - cx - 0.5) > 6 || Math.abs(site.z / tile - cz - 0.5) > 6)
        continue;
      const homes = lots(field, site, ctx.terrain.heightAt);
      connect(homes, yards(field, site.id, homes, ctx.terrain.heightAt));
      plans.set(site.id, homes);
      return;
    }
  }
  const refreshHouses = houseView(ctx.scene, ctx.camera, houses);
  function update() {
    const p = field.view ?? ctx.commander.position;
    const cx = streamTile(p.x, lastX),
      cz = streamTile(p.z, lastZ);
    const sales = ctx.sim.year.household?.workshops;
    const aided = ctx.sim.year.household?.aided;
    if (cx === lastX && cz === lastZ && inspecting === !!field.view) {
      // Roll the cloth back to its fixed top rail before showing the finished work.
      const exchange = ctx.handling?.workshop;
      if (exchange && sales?.includes(exchange.id) && sales.length === lastCount + 1) {
        const age = ctx.time - ctx.handling!.start;
        if (age < 0.34) return;
        if (age < 0.89) {
          const t = MathUtils.smoothstep(age, 0.34, 0.9);

          let index = 0;
          for (const { id, matrix } of counters) {
            if (id === exchange.id) rollCloth(index, matrix, MathUtils.lerp(shade(matrix), 1, t));
            else if (sales.includes(id)) continue;
            index++;
          }
          awnings.instanceMatrix.needsUpdate = true;
          return;
        }
      }
      if (
        lastSales !== sales ||
        lastCount !== (sales?.length ?? 0) ||
        lastAid !== aided ||
        lastAidCount !== (aided?.length ?? 0)
      )
        openCounters(sales, aided);
      if (!inspecting) {
        prepareDistrict(cx, cz);
        let i = 0;
        for (const { id, matrix } of counters) {
          if (sales?.includes(id)) continue;
          const t = shade(matrix);
          if (t > 0) {
            raised.add(i);
            rollCloth(i, matrix, t);
          } else if (raised.delete(i)) rollCloth(i, matrix, 0);
          i++;
        }
      }
      return;
    }
    counters.length = 0;
    inspecting = !!field.view;
    lastX = cx;
    lastZ = cz;
    // Looking elsewhere must never remove collisions around the rider.
    const solids = new Solids(ctx.terrain);
    field.surveySolids = inspecting ? solids : undefined;
    if (!inspecting) {
      nextSite = 0;
      grid.outside = solids;
      field.workshops.length = 0;
      entrances.length = 0;
      entrances.push(...field.valleyDoors);
    }
    for (const m of batches) m.count = 0;
    // Quantised metres are conservative at angled doors. Only index the
    // nearby pavement, and discard it after this strip has been dressed.
    const paving = new Set<number>();
    function protect(x: number, z: number) {
      if (Math.abs(x / tile - cx - 0.5) > 1.55 || Math.abs(z / tile - cz - 0.5) > 1.55) return;
      for (let i = Math.floor(x - 1.45); i <= x + 1.45; i++)
        for (let j = Math.floor(z - 1.45); j <= z + 1.45; j++) paving.add(i * 65536 + j);
    }
    for (const door of field.valleyDoors) protect(door.x, door.z);
    for (const group of detailed.values()) for (const m of group) m.visible = false;
    const nearby = [];
    for (const site of sites) {
      const { x, z, span } = site;
      if (Math.abs(x / tile - cx - 0.5) > 5 || Math.abs(z / tile - cz - 0.5) > 5) continue;
      nearby.push({ x, z, r: span * 15 + 12 });
      const homes =
        'lanes' in site
          ? (plans.get(site.id) ?? lots(field, site, ctx.terrain.heightAt))
          : district;
      if (!field.local) plans.set(site.id, homes);
      if (homes === district) {
        for (const { x, y, z, h } of evergreens) {
          pose.position.set(x, y, z);
          pose.rotation.y = x + z;
          const width = (h > 6.4 ? h * 0.89 : 4.2) + 1.6 * noise(z, x);
          pose.scale.set(width, h, width);
          pose.updateMatrix();
          firs.setColorAt(firs.count, tint.setHex(0xb2c68c));
          firs.setMatrixAt(firs.count++, pose.matrix);
        }
      }
      if (homes !== district) {
        const plots = yards(field, site.id, homes, ctx.terrain.heightAt);
        if (!field.local && (site.id === shipyards || site.id === foundry)) {
          let group = detailed.get(site.id);
          if (!group) {
            group = districtDetail(field, site.id, homes, plots);
            ctx.scene.add(...group);
            detailed.set(site.id, group);
          }
          for (const m of group) m.visible = true;
        }
        for (const matrix of connect(homes, plots)) {
          if (paths.count >= paths.instanceMatrix.count) break;
          protect(matrix.elements[12], matrix.elements[14]);
          paths.setMatrixAt(paths.count++, matrix);
        }
        for (const { x, y, z, yaw, h, tint: light, shade, cluster, work } of plots) {
          pose.rotation.y = yaw;
          if (!h) {
            pose.position.set(x, y, z);
            pose.scale.setScalar(0.9);
            pose.updateMatrix();
            const bed =
              courts[work ? crops.indexOf(work) : gardenIndex(habitat(x, z, y), x, z, !!shade)];
            bed.setMatrixAt(bed.count++, pose.matrix);
            // Low herbs along the sides leave both ends open for harvest.
            const biome = habitat(x, z, y);
            const dryBed = biome === 'desert';
            for (const edge of [-1, 1]) {
              const density = noise(z + edge, x);
              const count = dryBed ? 2 : biome === 'forest' || biome === 'marsh' ? 5 : 3;
              for (let i = 0; i < count && shrubs.count < shrubs.instanceMatrix.count; i++) {
                // The outer bed rail is 1.27 m from centre. Align the herb
                // cards along it and keep their tips off the crop.
                const across = edge * (1.47 + noise(x + i, z) * 0.13);
                const along = (i / (count - 1) - 0.5) * 2.48;
                const east = x + across * Math.cos(yaw) + along * Math.sin(yaw);
                const north = z - across * Math.sin(yaw) + along * Math.cos(yaw);
                const floor = ctx.terrain.heightAt(east, north);
                if (Math.abs(floor - y) > 0.35 || field.street(east, north) < 2.6) continue;
                pose.position.set(east, floor - 0.06, north);
                pose.rotation.y = yaw + Math.PI / 2 + (i % 2 ? 0.24 : -0.24);
                const scale = 0.31 + density * 0.32 + noise(east, north) * 0.21;
                // Keep the same regional species on both sides of the town boundary.
                const plant = dryBed ? yucca : biome === 'marsh' ? reeds : undefined;
                if (plant && plant.count < plant.instanceMatrix.count) {
                  pose.scale.setScalar(scale * (dryBed ? 0.39 : 0.64));
                  pose.updateMatrix();
                  plant.setColorAt(plant.count, tint.setScalar(0.68 + density * 0.38));
                  plant.setMatrixAt(plant.count++, pose.matrix);
                  continue;
                }
                pose.scale.set(scale, scale * (biome === 'forest' ? 0.68 : 0.55), scale);
                pose.updateMatrix();
                shrubs.setColorAt(
                  shrubs.count,
                  tint.setHex(dryBed ? 0xd6a868 : i % 2 ? 0x9fa542 : 0x779044),
                );
                shrubs.setMatrixAt(shrubs.count++, pose.matrix);
              }
            }
            if (shade) solids.cover(x, z, 1.4, 1.8, y + 3.04, yaw);
            solids.add(
              'stone',
              x - Math.sin(yaw) * 0.55,
              z - Math.cos(yaw) * 0.55,
              1.25,
              shade ? 2.8 : 0.52,
              x + Math.sin(yaw) * 0.55,
              z + Math.cos(yaw) * 0.55,
            );
          } else {
            pose.position.set(x, y - 0.15, z);
            const region = habitat(x, z, y);
            const variety = noise(x, z);
            const crown =
              region === 'desert'
                ? palms
                : region === 'marsh' ||
                    (region === 'forest' && variety > 0.68) ||
                    (region === 'meadow' && variety > 0.78)
                  ? willows
                  : firs;
            const width = crown === firs ? Math.min(9.6, h * (variety < 0.22 ? 0.84 : 1.36)) : h;
            pose.rotation.y += variety * 6;
            pose.scale.set(width, h, width);
            pose.updateMatrix();
            if (crown === firs) {
              // Pine needles already carry dark pigment. Tint in linear light.
              if (variety < 0.22) tint.setRGB(1.2, 1.42, 1.1);
              else if (variety < 0.4) tint.setRGB(3.4, 1.28, 0.66);
              else tint.setRGB(1.86, 1.9, 1.42);
            } else tint.setScalar(1.07);
            crown.setColorAt(crown.count, tint.multiplyScalar(light));
            crown.setMatrixAt(crown.count++, pose.matrix);
            pose.scale.set(0.7, h * (crown === palms ? 0.98 : crown === firs ? 0.8 : 0.61), 0.7);
            pose.updateMatrix();
            trunks.setMatrixAt(trunks.count++, pose.matrix);
            // Soft growth around the trunk breaks up the hard paving without narrowing the lane.
            if (cluster && shrubs.count + 3 <= shrubs.instanceMatrix.count) {
              pose.position.y = y - 0.06;
              pose.scale.setScalar(0.65 + variety * 0.6);
              for (let leaf = 0; leaf < 3; leaf++) {
                pose.rotation.y += Math.PI / 3;
                pose.updateMatrix();
                shrubs.setColorAt(
                  shrubs.count,
                  tint.setHex(region === 'desert' ? 0xe8ae57 : 0xbab653),
                );
                shrubs.setMatrixAt(shrubs.count++, pose.matrix);
              }
            }
            solids.add('trunk', x, z, 0.16, h);
          }
        }
      }
      for (const b of homes) {
        const { u, v, y, size, style, yaw, civic, trade } = b;
        const index = buildingIndex(b, site.id, span);
        const urban = index >= 21 && index < 24;
        const finish = noise(u * 0.23, v * 0.23);
        const mesh = houses[buildingBatch(index, finish)];
        pose.position.set(u, y, v);
        const rise =
          trade !== undefined
            ? 1
            : civic !== undefined
              ? 0.95 + 0.14 * noise(u, v)
              : style === 7 || style === 8
                ? 0.82 + 0.46 * noise(u, v)
                : style >= 3
                  ? 1
                  : 0.87 + 0.3 * noise(u, v);
        pose.scale.set(size, size * rise, size);
        pose.rotation.y = yaw;
        pose.updateMatrix();
        const finishBuffer = mesh.geometry.getAttribute('roofFinish');
        if (finishBuffer instanceof InstancedBufferAttribute)
          dyeRoof(finishBuffer, mesh.count, style, habitat(u, v, y), finish);
        mesh.setColorAt(
          mesh.count,
          tint.setRGB(0.78 + finish * 0.38, 0.8 + finish * 0.26, 1.05 - finish * 0.28),
        );
        mesh.setMatrixAt(mesh.count++, pose.matrix);
        if (homes === district) {
          const frame = fittings.get(veraKey(b, index));
          if (frame) {
            frame.setColorAt(frame.count, tint);
            frame.setMatrixAt(frame.count++, pose.matrix);
          }
        }
        if (homes !== district && (trade !== undefined || (style < 3 && civic === undefined))) {
          const region = habitat(u, v, y);
          const cover = region === 'desert' ? 0.22 : region === 'meadow' ? 0.6 : 0.82;
          if (region !== 'alpine' && (trade !== undefined || noise(v, u) < cover)) {
            const vine = vines[finish < 0.5 ? 0 : 1];
            const eave =
              trade !== undefined ? 6.3 : urban ? upperFloors[style] : [4, 6.7, 4.4][style];
            vinePose.makeScale(1, eave * (0.87 + 0.12 * finish), 1).premultiply(pose.matrix);
            if (vine.count < vine.instanceMatrix.count) vine.setMatrixAt(vine.count++, vinePose);
          }
        }
        // Keep the rider clear of overhanging eaves when the camera is steep.
        const fort = style >= 9,
          tower = style >= 3 && style <= 5;
        const w = (fort ? 15.25 : tower ? 3.05 : 4) * size,
          d = (fort ? 15.5 : tower ? 3 : urban || trade !== undefined ? 3.58 : 3.5) * size,
          h =
            (trade !== undefined
              ? 11
              : urban
                ? upperFloors[style] + (style === 0 ? 5.8 : 3.5)
                : civic !== undefined
                  ? [16, 18, 12, 10, 14, 12][civic]
                  : [7, 9.65, 7.4, 19.1, 22.8, 19.8, 0, 8.32, 10.1, 29, 27, 28, 30][style]) *
            size *
            rise;
        const c = Math.cos(yaw),
          s = Math.sin(yaw);
        if (!tower) {
          const front = trade !== undefined ? 5 * size : d + 0.52;
          protect(u + s * front, v + c * front);
          protect(u - s * (d + 0.52), v - c * (d + 0.52));
        }
        if (trade !== undefined) {
          const id = site.id * trades.length + trade;
          const dye = tint
            .setHex(dyes[trade])
            .lerp(districtDyes[habitat(u, v, y)], 0.26 + finish * 0.19)
            .getHex();
          counters.push({ id, trade, dye, matrix: pose.matrix.clone() });
          if (!inspecting) {
            field.workshops.push({ id, yaw, size, x: u + s * 5 * size, z: v + c * 5 * size });
            // The rear gallery has a door but no second counter or receipt.
            entrances.push({
              id: 'workshop-back-' + id,
              kind: 'civic',
              name: workshopOffer(id)?.name ?? 'Workshop',
              get description() {
                return ctx.sim.year.household?.workshops?.includes(id)
                  ? 'Trade is finished for today.'
                  : 'Walk around to the front counter to trade.';
              },
              x: u - s * (d + 0.52),
              z: v - c * (d + 0.52),
              yaw: yaw + Math.PI,
            });
          }
        }
        // The two modeled entrances share an address. Workshops keep their existing
        // trade links, and standalone towers have no residential frontage.
        if (!inspecting && trade === undefined && !tower) {
          const details = doorDetails(fort ? 6 : civic);
          const id = 'house-' + site.id + '-' + Math.round(u * 10) + '-' + Math.round(v * 10);
          for (const side of [1, -1])
            entrances.push({
              ...details,
              id,
              x: u + side * s * (d + 0.52),
              z: v + side * c * (d + 0.52),
              yaw: side === 1 ? yaw : yaw + Math.PI,
            });
        }
        for (const sign of [-1, 1]) {
          const a = sign * w * c,
            b = -sign * w * s,
            e = sign * d * s,
            f = sign * d * c;
          solids.add('stone', u + a + e, v + b + f, 0.1, h, u - a + e, v - b + f);
          solids.add('stone', u + a + e, v + b + f, 0.1, h, u + a - e, v + b - f);
        }
        const trim = style >= 3 ? 0.55 : 0.08;
        if (fort) {
          // Keep the view low beside the curtain wall. Only the hall and turrets reach full height.
          solids.cover(u, v, w + trim, d + trim, y + 11.3 * size, yaw);
          solids.cover(u, v, 9 * size, 9 * size, y + 31 * size, yaw);
          for (const a of [-11.8, 11.8])
            for (const b of [-11.8, 11.8])
              solids.cover(
                u + (a * c + b * s) * size,
                v + (b * c - a * s) * size,
                4 * size,
                4 * size,
                y + 27.5 * size,
                yaw,
              );
        } else solids.cover(u, v, w + trim, d + trim, y + h, yaw);

        // Let soft growth collect at sheltered corners, inside the existing
        // eaves. Keep both approaches to every door clear, even on slopes.
        if (homes !== district && !fort && !tower && civic === undefined && trade === undefined) {
          const climate = habitat(u, v, y);
          const dry = climate === 'desert' || climate === 'alpine';
          // Low, broken hedges follow a property boundary. Never bridge a doorway.
          const edge = noise(v + 12, u) > 0.5 ? 1 : -1;
          const run = dry ? 4 : 7 + Math.floor(noise(u, v) * 5);
          for (let k = 0; k < run && shrubs.count + 2 <= shrubs.instanceMatrix.count; k++) {
            const n = noise(u + k, v);
            const a = edge * (w + 0.64 + n * 0.68);
            const b = d + 2.1 - k * (dry ? 2.1 : 0.96);
            const x = u + a * c + b * s,
              z = v + b * c - a * s;
            const floor = ctx.terrain.heightAt(x, z);
            if (floor < 0.4 || field.street(x, z) < 3.8 || Math.abs(floor - y) > 0.88) continue;
            pose.position.set(x, floor - 0.07, z);
            pose.scale.set(1.25 + n * 0.55, (dry ? 0.55 : 0.96) + n * 0.63, 1);
            for (const angle of [0.92, 2.07]) {
              pose.rotation.y = yaw + angle + n * 0.34;
              pose.updateMatrix();
              shrubs.setColorAt(
                shrubs.count,
                tint.setHex(dry ? 0xb0a15d : n > 0.75 ? 0xc0ad45 : 0x78923b),
              );
              shrubs.setMatrixAt(shrubs.count++, pose.matrix);
            }
          }
          for (const side of [-1, 1]) {
            const seed = noise(u * 2 + side, v);
            if (seed < (dry ? 0.56 : 0.18)) continue;
            const x = (seed > 0.69 ? -1 : 1) * (w - 0.93 * size);
            for (let k = 0; k < 3 && shrubs.count + 2 <= shrubs.instanceMatrix.count; k++) {
              const a = x * (1 - k * 0.21);
              const b = side * (d + size * (0.26 + k * 0.04));
              const east = u + a * c + b * s,
                north = v + b * c - a * s;
              const floor = ctx.terrain.heightAt(east, north);
              if (floor < 0.3 || Math.abs(floor - y) > 0.77) continue;
              const scale = (1.65 - k * 0.32) * size * (dry ? 0.68 : 1);
              pose.position.set(east, floor - 0.09, north);
              pose.scale.set(scale, scale * (0.68 + 0.47 * seed), scale);
              for (const angle of [-0.51, 0.51]) {
                pose.rotation.y = yaw + angle + k * 0.13;
                pose.updateMatrix();
                shrubs.setColorAt(
                  shrubs.count,
                  tint.setHex(dry ? 0xd5a35c : seed > 0.7 ? 0xb3be69 : 0x88ae63),
                );
                shrubs.setMatrixAt(shrubs.count++, pose.matrix);
              }
            }
          }
        }
      }
    }
    for (let i = cx - 3; i <= cx + 3; i++)
      for (let j = cz - 3; j <= cz + 3; j++) {
        if(Math.max(Math.abs(i-cx), Math.abs(j-cz))<=2)
          scree(field,i,j,(x,y,z,yaw,r,cold)=>{
            pose.position.set(x,y,z);
            pose.rotation.y=yaw;
            pose.scale.set(r,r*.27,r*.63);
            pose.updateMatrix();
            chips.setColorAt(chips.count,tint.setHex(cold?0xb9cde2:0xffd393));
            chips.setMatrixAt(chips.count++,pose.matrix);
          });
        // Only sample the shoreline where terrain crosses sea level.
        if (
          Math.abs(field.sample((i + 0.5) * tile, (j + 0.5) * tile)) < 28 &&
          (Math.abs(i) > 3 || Math.abs(j) > 3)
        ) {
          const random = dice(Math.imul(i, 62701) ^ Math.imul(j, 21767));
          for (let k = 0; k < 115 && shingle.count < 2048; k++) {
            const x = (i + random()) * tile,
              z = (j + random()) * tile;
            const y = field.floor(x, z);
            if (
              y < -0.78 ||
              y > 0.94 ||
              field.street(x, z) < 6 ||
              noise(x * 0.018, z * 0.018) < 0.45
            )
              continue;
            const size = 0.38 + noise(x, z) * 1.28;
            pose.position.set(x, y - 0.09, z);
            pose.scale.set(size, size * 0.88, size);
            pose.rotation.y = noise(z, x) * 6.28;
            pose.updateMatrix();
            shingle.setMatrixAt(shingle.count++, pose.matrix);
            solids.add('stone', x, z, size * 0.91, size * 0.7);
          }
        }
        woodland(
          field,
          i,
          j,
          nearby,
          ctx.terrain.heightAt,
          (x, z, y, scale, shade, yaw, region) => {
            pose.position.set(x, y - 0.23, z);
            pose.rotation.y = yaw;
            const crown =
              region === 'desert'
                ? palms
                : region === 'marsh' || (region === 'forest' && shade > 0.96)
                  ? willows
                  : trees;
            const width = scale * ((y > 95 ? 0.72 : 0.9) + 0.39 * noise(x, z));
            pose.scale.set(width, scale, width);
            pose.updateMatrix();
            crown.setColorAt(
              crown.count,
              tint
                .setRGB(1, 1, y > 95 ? 1.26 : 0.95)
                .multiplyScalar(shade)
                .addScalar(region === 'alpine' ? Math.min(0.78, (y - 213) / 50) : 0),
            );
            crown.setMatrixAt(crown.count++, pose.matrix);
            pose.scale.set(1, scale * (crown === palms ? 0.98 : crown === trees ? 0.8 : 0.61), 1);
            pose.updateMatrix();
            trunks.setMatrixAt(trunks.count++, pose.matrix);
            solids.add('trunk', x, z, 0.22, scale);
            // Tie the understorey to standing timber. Never scatter a second set of trunks.
            const grove = settlements[foundry];
            if (Math.abs(x - grove.x) < 134 && Math.abs(z - grove.z) < 134) {
              for (let i = 0; i < 5 && shrubs.count + 2 <= shrubs.instanceMatrix.count; i++) {
                const a = yaw + i * 2.4,
                  r = 0.55 + i * 0.3;
                const east = x + Math.cos(a) * r,
                  north = z + Math.sin(a) * r;
                const floor = field.floor(east, north);
                if (Math.abs(floor - y) > 0.54 || field.street(east, north) < 3.5) continue;
                const t = noise(east, north);
                pose.position.set(east, floor - 0.09, north);
                pose.scale.set(1.22 + t, 0.58 + 1.12 * t, 1);
                for (const turn of [0, Math.PI / 2]) {
                  pose.rotation.y = a + turn;
                  pose.updateMatrix();
                  shrubs.setColorAt(
                    shrubs.count,
                    tint.setHex(i % 3 ? 0x7e9c42 : 0xb7b354).multiplyScalar(shade),
                  );
                  shrubs.setMatrixAt(shrubs.count++, pose.matrix);
                }
              }
            }
          },
          (x, z, y, scale, shade, yaw, region) => {
            if (region === 'desert' || region === 'marsh') {
              const plant = region === 'marsh' ? reeds : yucca;
              if (plant.count >= plant.instanceMatrix.count) return;
              pose.position.set(x, y - 0.09, z);
              pose.rotation.y = yaw;
              pose.scale.setScalar((plant === reeds ? 0.132 : 0.074) * scale);
              pose.updateMatrix();
              plant.setColorAt(plant.count, tint.setScalar(shade));
              plant.setMatrixAt(plant.count++, pose.matrix);
              return;
            }
            const h = 0.24 + scale * 0.066;
            pose.position.set(x, y - 0.09, z);
            pose.scale.setScalar(h);
            for (let k = 0; k < 3 && shrubs.count < shrubs.instanceMatrix.count; k++) {
              pose.rotation.y = yaw + (k * Math.PI) / 3;
              pose.updateMatrix();
              shrubs.setColorAt(
                shrubs.count,
                tint.setHex(y < 5 ? 0x93cd74 : 0xf0d691).multiplyScalar(shade),
              );
              shrubs.setMatrixAt(shrubs.count++, pose.matrix);
            }
          },
        );
      }
    if (!inspecting) {
      // Check after the tile's houses, street furniture and trees all exist.
      field.doors.length = 0;
      // A passing pedestrian should not disable an address for the lifetime of a tile.
      const clear = (x: number, z: number) => {
        const obstacle = grid.nearest(x, z, 0.34);
        return !obstacle || obstacle.kind === 'person';
      };
      for (const door of entrances) {
        const { x, z, yaw } = door;
        if (!field.allow(x, z) || ctx.terrain.heightAt(x, z) < 0.35 || !clear(x, z)) continue;
        const dx = 0.62 * Math.sin(yaw),
          dz = 0.62 * Math.cos(yaw);
        const y = grid.floor(x, z);
        const step = (a: number, b: number) =>
          clear(a, b) && Math.abs(grid.floor(a, b) - y) <= 0.44;
        // In narrow lanes people reach a threshold from the side.
        if (step(x + dx, z + dz) || step(x + dz, z - dx) || step(x - dz, z + dx))
          field.doors.push(door);
      }
    }
    dressShoulders(
      shoulders,
      field,
      cx,
      cz,
      ctx.terrain.heightAt,
      (x, z) =>
        paving.has(Math.floor(x) * 65536 + Math.floor(z)) ||
        (lane?.(x, z, true) ?? 0) > 12 ||
        grid.roofAt(x, z) > -Infinity ||
        !!grid.nearest(x, z, 0.96, 0, undefined, 0.38, 'mounted') ||
        (inspecting && (solids.roofAt(x, z) > -Infinity || !!solids.nearest(x, z, 0.96))),
    );
    openCounters(sales, aided);
    for (const m of batches) {
      if (m === awnings || aid.batches.includes(m)) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      const finishBuffer = m.geometry.getAttribute('roofFinish');
      if (finishBuffer) finishBuffer.needsUpdate = true;
      m.computeBoundingSphere();
      m.visible = m.count > 0;
    }
    refreshHouses();
  }
  update();
  // Include every district material in the hidden loading frames, even when the
  // starting street has no towers. Keep dummy instances below the terrain.
  const hidden = batches.filter((m) => !m.count);
  pose.position.set(0, -1000, 0);
  pose.updateMatrix();
  for (const m of hidden) {
    if (m === awnings || m === shoulders || m === chips || houses.includes(m) || plants.includes(m))
      m.setColorAt(0, tint);
    m.setMatrixAt(0, pose.matrix);
    m.count = 1;
    m.visible = true;
    m.frustumCulled = false;
  }
  let cold = true;
  ctx.frame(() => {
    if (cold) {
      cold = false;
      return;
    }
    for (const m of hidden) {
      m.frustumCulled = true;
      m.visible = false;
      m.count = 0;
    }
    hidden.length = 0;
    update();
  });
  pasture(ctx);
}
