import { scree } from '../src/frontier/world/scree';
import { vendorSpot, cityWalks, sideStreet } from '../src/frontier/world/ardea';
import { gallop, migratePoint } from '../src/frontier/world/scale';
import exits from '../src/frontier/world/exits.json';
import { localDress, walkable } from '../src/frontier/world/footpaths';
import { paths, residentsPerSite } from '../src/frontier/world/travel';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { it, expect } from 'vitest';
import { trades } from '../src/sim/trades';
import survey from '../docs/island-routes.json';
import {
  Island,
  habitat,
  woodland,
  tile,
  recoverPosition,
  lots,
  forecourt,
  pavingIndex,
  yards,
  settlements,
  project,
  surfaceGrid,
  streamTile,
} from '../src/frontier/world/island';
import { crossing, landings } from '../src/frontier/world/ferries';

const data = gunzipSync(readFileSync('src/frontier/world/island.bin'));
const field = new Island(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
it('keeps settlement sites on land and rejects ocean and malformed saves', () => {
  const sites = [...survey.centers, ...survey.hamlets].map(project);
  expect(sites.filter(([x, z]) => field.floor(x, z) < 0.2)).toEqual([]);
  for (const x of [NaN, Infinity, 1e6, -1e6]) expect(field.allow(x, 0)).toBe(false);
  expect(field.allow(-9600, -6300)).toBe(false);
});
it('lands within reach of a free return trip at both crossings', () => {
  for (const d of landings) {
    const target = crossing(d.x, d.z)!;
    expect(target).not.toBe(d);
    expect(field.floor(d.x + Math.sin(d.yaw) * 13, d.z + Math.cos(d.yaw) * 13)).toBeLessThan(-0.5);
    expect(crossing(target.x, target.z)).toBe(d);
    expect(field.floor(d.x, d.z)).toBeGreaterThan(0.2);
  }
  expect(crossing(0, 0)).toBeUndefined();
});
it('checks the surface along each surveyed road', () => {
  const failures = [];
  for (const [id, path] of [
    ...survey.roads,
    ...landings.map((d) => [d.town, [d.u, d.v]]),
  ].entries()) {
    let grade = 0,
      low = Infinity;
    for (let i = 1; i < path.length; i++) {
      const [x, z] = project(path[i - 1]),
        [u, v] = project(path[i]);
      const length = Math.hypot(u - x, v - z),
        steps = Math.ceil(length / 1.8);
      let y = field.floor(x, z);
      for (let j = 1; j <= steps; j++) {
        const a = x + ((u - x) * j) / steps,
          b = z + ((v - z) * j) / steps;
        const h = field.floor(a, b);
        grade = Math.max(grade, (Math.abs(h - y) * steps) / length);
        low = Math.min(h, low);
        y = h;
      }
    }
    if (low < 0.2 || grade > 0.12) failures.push([id, +low.toFixed(1), +grade.toFixed(2)]);
  }
  expect(failures).toEqual([]);
});

it('matches the first load to the full terrain without moving feet', () => {
  const bytes = gunzipSync(readFileSync('src/frontier/world/home.bin'));
  const home = new Island(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2));
  for (let x = -1300; x < 1300; x += 97)
    for (let z = -1280; z < 1280; z += 133)
      expect(home.floor(x, z)).toBeCloseTo(field.floor(x, z), 6);
  expect(home.local).toBe(true);
  expect(() => home.expand(new Int16Array(1))).toThrow();
  home.expand(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
  expect(home.local).toBe(false);
  expect(home.floor(4964, -393)).toEqual(field.floor(4964, -393));
});

it('keeps the same tiles on alley reversals without outrunning the full-detail ring', () => {
  for (const edge of [0, -2 * tile, 53 * tile]) {
    for (const direction of [-1, 1]) {
      const entry = streamTile(edge - direction, Infinity);
      for (const distance of [-3, 1, 9, -6, 2, 12])
        expect(streamTile(edge + distance * direction, entry)).toBe(entry);
      expect(streamTile(edge + 16 * direction, entry)).toBe(entry + direction);
      expect(streamTile(edge + 4.2 * tile, entry)).toBe(Math.floor(edge / tile) + 4);
      for (let d = -tile * 2; d < tile * 2; d += 0.5) {
        const x = edge + d;
        const center = streamTile(x, entry);
        expect(Math.abs((center + 0.5) * tile - x)).toBeLessThan(0.65 * tile);
      }
    }
  }
});

it('stitches every level of detail along the same edges without holes', () => {
  for (const n of [16, 32, 64]) {
    const { points, indices } = surfaceGrid(n);
    let area = 0;
    const boundary = new Set<string>();
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = indices.slice(i, i + 3).map((k) => k * 2);
      const cross =
        (points[b + 1] - points[a + 1]) * (points[c] - points[a]) -
        (points[b] - points[a]) * (points[c + 1] - points[a + 1]);
      if (cross <= 0) throw Error('Reversed terrain face');
      area += cross / 2;
      for (const j of [a, b, c]) {
        const x = points[j],
          z = points[j + 1];
        if (!x || !z || x === 1 || z === 1) boundary.add(x + ',' + z);
      }
    }
    expect(area).toBe(1);
    expect(boundary.size).toBe(256);
  }
});
it('places dry building lots clear of each road at every site', () => {
  const counts = settlements.map((site) => lots(field, site, (x, z) => field.floor(x, z)).length);

  expect(counts.flatMap((n, id) => (n < (id < survey.centers.length ? 3 : 1) ? [id] : []))).toEqual(
    [],
  );
});

it('keeps the terrain ring inside the home crop until full data arrives', () => {
  const crop = gunzipSync(readFileSync('src/frontier/world/home.bin'));
  const local = new Island(new Int16Array(crop.buffer, crop.byteOffset, crop.byteLength / 2));
  expect(local.allow(-561, 399)).toBe(false);
  const start = local.floor(-256, 2);
  local.expand(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
  expect(local.floor(-256, 2)).toBeCloseTo(start);
  expect(local.allow(-561, 399)).toBe(true);
});

it('gives every town and hamlet local foot traffic and keeps travelers on the surveyed roads', () => {
  const lanes = paths(field, 719);
  expect(lanes).toEqual(paths(field, 719));
  expect(lanes[0]).not.toEqual(paths(field, 907)[0]);
  let index = 0;
  for (const { x, z, span } of settlements) {
    const walkers = lanes.slice(index, index + residentsPerSite(span));
    expect(
      walkers.some(
        (p) => (!p.line || field.streets.has(p.line)) && walkable(field.floor.bind(field), p),
      ),
    ).toBe(true);
    expect(walkers).toHaveLength(residentsPerSite(span));
    expect(walkers.every((p) => Math.hypot(p.x - x, p.z - z) < span * 12)).toBe(true);
    index += residentsPerSite(span);
  }
  const roads = lanes.slice(index);
  expect(roads.length).toBeGreaterThan(100);
  expect(roads.every((p) => field.road(p.x, p.z) < 1.2)).toBe(true);
});

it('reproduces atlas lots and recovers old saves onto dry streets in every district', () => {
  const styles = new Set<number>();
  for (const site of settlements) {
    const homes = lots(field, site, field.floor.bind(field));
    expect(lots(field, site, field.floor.bind(field))).toEqual(homes);
    for (const b of homes) {
      styles.add(b.style);
      expect(field.street(b.u, b.v)).toBeGreaterThanOrEqual(5.7);
      expect(field.road(b.u, b.v)).toBeGreaterThanOrEqual(6.7);
    }
    const p = { x: homes[0].u, y: 0, z: homes[0].v };
    recoverPosition(field, p);
    expect(field.street(p.x, p.z)).toBeLessThan(2);
    expect(p.y).toBeGreaterThan(0.35);
    const safe = { ...p };
    recoverPosition(field, p);
    expect(p).toEqual(safe);
  }
  expect(styles.size).toBe(12);
});

it('keeps shaded beds on dry plots off the lanes across district reloads', () => {
  const ground = field.floor.bind(field);
  let shaded = 0;
  for (const site of settlements) {
    const homes = lots(field, site, ground);
    const plots = yards(field, site.id, homes, ground);
    expect(yards(field, site.id, homes, ground)).toEqual(plots);
    for (const plot of plots) {
      if (!plot.shade) continue;
      shaded++;
      expect(plot.h).toBe(0);
      expect(plot.y).toBeGreaterThanOrEqual(0.8);
      expect(field.street(plot.x, plot.z)).toBeGreaterThanOrEqual(5.1);
    }
  }
  expect(shaded).toBeGreaterThan(0);
});

it('rejects wet paths, steep traverses and cliffs along a route', () => {
  const lane = { x: 0, z: 0, yaw: 0, radius: 12 };
  expect(walkable((x, z) => 6 + 0.1 * z, lane)).toBe(true);
  expect(walkable((x, z) => 6 + 0.56 * x, lane)).toBe(false);
  expect(walkable((x, z) => (Math.abs(z - 6) < 2 ? 0 : 6), lane)).toBe(false);
  expect(walkable((x, z) => 6 + 0.5 * z, lane)).toBe(false);
  expect(localDress(5000, 500, 30).hat).toBeGreaterThan(localDress(5000, 500, 145).hat);
  expect(localDress(-5000, 0, 20).cloth).not.toEqual(localDress(5000, 0, 20).cloth);
});

it('keeps all six capital squares clear of buildings and restores saves outside castle walls', () => {
  const capitals = settlements.filter((s) => s.fort);
  expect(capitals).toHaveLength(6);
  expect(new Set(capitals.map((s) => s.fort!.type)).size).toBe(4);
  for (const site of capitals) {
    const { x, z } = site.fort!;
    const buildings = lots(field, site, field.floor.bind(field));
    expect(buildings.length).toBeGreaterThan(230);
    expect(buildings.filter((b) => b.style >= 9)).toHaveLength(1);
    expect(
      buildings.every((b) => b.style >= 9 || Math.max(Math.abs(x - b.u), Math.abs(z - b.v)) >= 22),
    ).toBe(true);
    expect(field.road(x, z)).toBeGreaterThan(21);
    const p = { x, y: 0, z };
    recoverPosition(field, p);
    expect(p.z).toBe(z + 20);
    expect(field.street(p.x, p.z)).toBeLessThan(1);
    expect(p.y).toBeGreaterThan(0.42);
    for (const a of [-15, 15])
      for (const b of [-15, 15]) expect(field.floor(x + a, z + b)).toBeGreaterThan(0.42);
  }
});

it('keeps regional cover repeatable, clear of lanes and below the tree line', () => {
  const count = (i: number, j: number, y: number) => {
    const plants: number[][] = [];
    woodland(
      field,
      i,
      j,
      [],
      () => y,
      (x, z, h, size, _s, _a, region) => {
        if (field.street(x, z) < 5 || region !== habitat(x, z, h)) throw Error('invalid placement');
        plants.push([x, z, size]);
      },
    );
    return plants;
  };
  const forest = count(-40, -10, 80);
  expect(forest).toEqual(count(-40, -10, 80));
  expect(forest.length).toBeGreaterThan(2 * count(50, 8, 40).length);
  expect(count(3, -17, 320)).toEqual([]);
  expect(habitat(-4500, 2600, 2)).toBe('marsh');
  expect(habitat(5800, 900, 45)).toBe('desert');
  expect(habitat(0, -1800, 270)).toBe('alpine');
});

it('fits civic buildings to street lots and keeps port berths offshore', () => {
  const types = new Set<number>();
  for (const site of settlements) {
    const homes = lots(field, site, field.floor.bind(field));
    const civic = homes.filter((b) => b.civic !== undefined);
    if (site.fort) expect(civic.length).toBeGreaterThanOrEqual(3);
    for (const b of civic) {
      types.add(b.civic!);
      expect(b.style < 3 || b.style === 7 || b.style === 8).toBe(true);
      if (b.civic === 5)
        expect(landings.some((d) => Math.hypot(d.x - site.x, d.z - site.z) < 600)).toBe(true);
    }
  }
  expect(types.size).toBe(6);
  for (const { x, z, yaw } of landings)
    for (const a of [-6.8, -3.6, 3.6, 6.8])
      for (const b of [7.6, 14, 21.4]) {
        expect(
          field.floor(
            x + a * Math.cos(yaw) + b * Math.sin(yaw),
            z + b * Math.cos(yaw) - a * Math.sin(yaw),
          ),
        ).toBeLessThan(-0.55);
      }
});

it('keeps the western warehouses to eastern shore gallop within three to five moving minutes', () => {
  const road = (i: number) => survey.roads[i].map(project);
  const west = [
    ...road(57),
    ...road(1),
    ...road(2),
    ...road(3),
    ...road(4).slice(0, 6),
    ...[...exits[1]].reverse(),
    [-50, -70],
    [50, -70],
    ...exits[3],
    ...road(6).slice(8),
    ...road(50).reverse(),
    [landings[2].x, landings[2].z],
  ];
  const east = [[landings[3].x, landings[3].z], ...road(23), ...road(24), ...road(29)];
  let seconds = 0,
    metres = 0;
  for (const path of [west, east]) {
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [u, v] = path[i];
      const length = Math.hypot(u - x, v - z);
      const steps = Math.ceil(length);
      let y = field.floor(x, z);
      for (let j = 1; j <= steps; j++) {
        const a = x + ((u - x) * j) / steps,
          b = z + ((v - z) * j) / steps;
        const h = field.floor(a, b);
        seconds += (length / steps + Math.max(0, h - y) * 0.85) / gallop(a, b);
        y = h;
      }
      metres += length;
    }
  }
  expect(metres).toBeLessThan(6700);
  expect(seconds).toBeGreaterThanOrEqual(180);
  expect(seconds).toBeLessThanOrEqual(300);
});

it('retains home saves and projects existing remote riders onto the smaller island', () => {
  expect(migratePoint(-256, 2)).toEqual([-256, 2]);
  expect(migratePoint(6000, -3000)).toEqual([2000, -1000]);
  expect(gallop(-256, 2)).toBe(14);
});

it('keeps walkers on the new side roads and off the market stalls', () => {
  const lanes = cityWalks();
  expect(lanes.filter((p) => Math.hypot(p.x + 256, p.z) < 15).length).toBeGreaterThanOrEqual(4);
  for (const z of [-22, 21, -44]) {
    const nearby = lanes.filter((p) => Math.abs(p.z - z) < 3 && p.x > -270 && p.x < -222);
    expect(nearby.length).toBeGreaterThanOrEqual(2);
    for (const p of nearby) expect(sideStreet(p.x, p.z)).toBeLessThan(1.1);
  }
  const east = lanes.filter((p) => p.x > -190 && p.z < -32);
  expect(east.length).toBeGreaterThanOrEqual(12);
  for (const p of east) expect(sideStreet(p.x, p.z)).toBeLessThan(1.1);
  const south = lanes.filter((p) => p.z > 70 && p.x > -290);
  expect(south.length).toBeGreaterThanOrEqual(8);
  for (const p of south) expect(sideStreet(p.x, p.z)).toBeLessThan(1.1);
  expect(sideStreet(-255, -5)).toBeGreaterThan(10);
});

it('places sellers beside rotated counters without filling a blocked approach', () => {
  expect(vendorSpot(3, 5, Math.PI / 2, (_, z) => z < 4)?.z).toBeCloseTo(2.77);
  expect(vendorSpot(3, 5, 0, () => false)).toBeUndefined();
});

it('moves older saves out of new Ardea homes and leaves passing riders alone', () => {
  const town = Object.create(field) as Island;
  const porch = { x: -215.5, y: 11, z: -50 };
  town.quarter = [{ u: -220, v: -50, y: 10, size: 0.83, style: 0, yaw: Math.PI / 2, porch }];
  const rider = { x: -220, y: 10, z: -46.1 };
  recoverPosition(town, rider);
  expect(rider).toEqual(porch);
  const passer = { x: -216, y: 10, z: -50 };
  recoverPosition(town, passer);
  expect(passer).toEqual({ x: -216, y: 10, z: -50 });
});

it('connects the north road to the residential loop and its pedestrians', () => {
  for (const [x, z] of [
    [-284, -77],
    [-240, -78],
    [-239, -121],
    [-216, -121],
    [-215, -92],
  ]) {
    expect(sideStreet(x, z)).toBeLessThan(0.01);
    expect(cityWalks().some((p) => Math.hypot(p.x - x, p.z - z) < 13)).toBe(true);
  }
});

it('gives every surveyed town its own roof and trade mix and every capital a distinct skyline', async () => {
  const { buildingIndex, buildingModel, modelCount } =
    await import('../src/frontier/world/buildings');
  const { townPlans, trades, workshopOffer } = await import('../src/sim/trades');
  expect(new Set(townPlans.map((p) => p.join('/'))).size).toBe(survey.centers.length);
  const terraces = new Set<number>();
  const forts = new Set<number>(),
    shops = new Set<number>();
  for (const site of settlements) {
    if (site.span === 1) continue;
    const plan = lots(field, site, field.floor.bind(field));
    const local = plan.filter((b) => b.trade !== undefined);
    expect([...new Set(local.map((b) => trades[b.trade!]))], 'town ' + site.id).toEqual(
      townPlans[site.id].slice(2),
    );
    for (const b of plan) {
      const index = buildingIndex(b, site.id, site.span);
      expect(index).toBeLessThan(modelCount);
      if (b.style >= 9) forts.add(index);
      if ((b.style === 7 || b.style === 8) && b.trade === undefined && b.civic === undefined) {
        expect(buildingIndex({ ...b }, site.id, site.span)).toBe(index);
        terraces.add(index);
      }
      if (b.trade !== undefined) {
        expect(workshopOffer(site.id * trades.length + b.trade)).toBeDefined();
        expect(b.civic).toBeUndefined();
        expect([0, 1, 2, 7, 8]).toContain(b.style);
        shops.add(index);
      }
    }
  }
  expect(forts.size).toBe(6);
  expect(terraces.size).toBe(4);
  for (const index of terraces) {
    const { geometry } = buildingModel(index);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(Math.max(-min.x, max.x)).toBeLessThanOrEqual(4);
    expect(Math.max(-min.z, max.z)).toBeLessThanOrEqual(3.5);
  }
  expect(shops.size).toBe(trades.length);
  for (const index of shops) {
    const { geometry } = buildingModel(index);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(Math.max(-min.x, max.x)).toBeLessThanOrEqual(4);
    expect(Math.max(-min.z, max.z)).toBeLessThanOrEqual(3.58);
    expect(max.y).toBeLessThanOrEqual(11);
  }
});

it('gives each hamlet one reachable counter and rejects every other trade ID', async () => {
  const { hamletTrades, trades, workshopOffer } = await import('../src/sim/trades');
  const { safeGround } = await import('../src/frontier/world/footpaths');
  const ground = field.floor.bind(field);
  expect(hamletTrades).toHaveLength(survey.hamlets.length);
  for (const site of settlements.filter((s) => s.span === 1)) {
    const shops = lots(field, site, ground).filter((b) => b.trade !== undefined);
    expect(shops, 'hamlet ' + site.id).toHaveLength(1);
    const b = shops[0];
    const x = b.u + Math.sin(b.yaw) * 5 * b.size;
    const z = b.v + Math.cos(b.yaw) * 5 * b.size;
    expect(safeGround(ground, x, z), 'counter ' + site.id).toBe(true);
    expect(field.street(x, z)).toBeLessThan(3);
    expect(trades[b.trade!]).not.toBe('nets');
    for (let i = 0; i < trades.length; i++) {
      expect(!!workshopOffer(site.id * trades.length + i)).toBe(i === b.trade);
    }
  }
  for (const invalid of [-1, 1.5, NaN, Infinity, settlements.length * trades.length + 3])
    expect(workshopOffer(invalid)).toBeUndefined();
});

it('replays a hamlet trade once and keeps its receipt separate from town purchases', async () => {
  const { SimBridge } = await import('../src/frontier/sim');
  const { deploy, resume } = await import('../src/frontier/flow/journal');
  const { recordYear, replayYear } = await import('../src/sim/year');
  const s = new SimBridge(17, true, true);
  deploy(s, 'Fair', 16, true);
  const gold = s.year.realms.player.gold;
  const timber = s.year.realms.player.timber ?? 0;
  const buy = { type: 'household', action: 'workshop-323' } as const;
  expect(s.order({ type: 'household', action: 'workshop-320' })).toBeTruthy();
  expect(s.order(buy)).toBeNull();
  expect(s.order(buy)).toBeTruthy();
  expect(s.order({ type: 'household', action: 'workshop-14' })).toBeNull();
  const copy = new SimBridge();
  resume(copy, replayYear(recordYear(s.year)));
  expect(copy.order(buy)).toBeTruthy();
  expect(copy.year.household?.workshops).toEqual([323, 14]);
  expect(copy.year.realms.player).toMatchObject({ gold: gold - 4, timber: timber + 2 });
});

it('frames capital gates and town streets without occupying roads, workshop doors or other lots', () => {
  const ground = field.floor.bind(field);
  for (const site of settlements) {
    const homes = lots(field, site, ground);
    const plots = yards(field, site.id, homes, ground);
    const added = plots.filter((p) => p.cluster);
    if (site.span === 1) {
      expect(added.length).toBeLessThanOrEqual(8);
      const shop = homes.find((b) => b.trade !== undefined)!;
      const kind = trades[shop.trade!];
      if (kind === 'grain' || kind === 'cloth')
        expect(
          plots.some((p) => p.work === (kind === 'grain' ? 'wheat' : 'dyer')),
          String(site.id),
        ).toBe(true);
      for (const p of plots.filter((p) => p.work)) {
        expect(p.shade && !p.h).toBe(true);
        expect(
          Math.hypot(
            p.x - shop.u - Math.sin(shop.yaw) * 5 * shop.size,
            p.z - shop.v - Math.cos(shop.yaw) * 5 * shop.size,
          ),
        ).toBeGreaterThan(3);
      }
    } else {
      expect(added.length).toBeLessThanOrEqual(site.fort ? 88 : 20);
      expect(added.some((p) => p.cluster === 'street')).toBe(true);
      expect(added.some((p) => p.cluster === 'square')).toBe(true);
      expect(added.some((p) => !p.h)).toBe(true);
    }
    const fort = site.fort;
    if (fort) {
      const walls = added.filter(
        (p) => Math.max(Math.abs(p.x - fort.x), Math.abs(p.z - fort.z)) < 18,
      );
      expect(walls.length).toBeGreaterThanOrEqual(8);
      expect(
        walls.every((p) => p.h && Math.abs(p.x - fort.x) > 4 && Math.abs(p.z - fort.z) > 4),
      ).toBe(true);
    }
    const counters = homes
      .filter((b) => b.trade !== undefined)
      .map((b) => ({
        x: b.u + Math.sin(b.yaw) * 5 * b.size,
        z: b.v + Math.cos(b.yaw) * 5 * b.size,
      }));
    for (const p of added) {
      const { x, y, z, yaw, h } = p;
      expect(field.street(x, z)).toBeGreaterThanOrEqual(h ? 3 : 4.7);
      expect(plots.some((q) => p !== q && (q.x - x) ** 2 + (q.z - z) ** 2 < 16)).toBe(false);
      expect(counters.some((q) => Math.hypot(q.x - x, q.z - z) < (h ? 4 : 5.3))).toBe(false);
      const a = h ? 0.45 : 1.4,
        d = h ? 0.45 : 1.8,
        s = Math.sin(yaw),
        c = Math.cos(yaw);
      for (const u of [-a, a])
        for (const v of [-d, d]) {
          expect(Math.abs(ground(x + c * u + s * v, z - s * u + c * v) - y)).toBeLessThanOrEqual(
            0.2,
          );
        }
    }
    // A separately loaded plan must agree with both the resident and atlas copies.
    expect(yards(field, site.id, homes, ground)).toBe(plots);
    expect(yards(field, site.id, lots(field, site, ground), ground)).toEqual(plots);
  }
});

it('plots the same buildings, trade counters and courts as the campaign across the valley blend', async () => {
  const { valleyGrid, metres, windmills } = await import('../src/frontier/world/valley');
  const { SimBridge } = await import('../src/frontier/sim');
  const { deploy } = await import('../src/frontier/flow/journal');
  const sim = new SimBridge(17, true, true);
  deploy(sim, 'Fair', 16, true);
  const { seats, villages, ashen } = sim.year;
  const live = valleyGrid(
    field,
    [...seats, ...villages!].map(metres).concat(windmills),
    ashen?.barrows.map(metres),
  );
  const atlas = valleyGrid(field);
  for (const site of settlements) {
    const expected = lots(field, site, live.floor);
    const plotted = lots(field, site, atlas.floor);
    expect(plotted, 'site ' + site.id).toEqual(expected);
    expect(yards(field, site.id, plotted, atlas.floor)).toEqual(
      yards(field, site.id, expected, live.floor),
    );
    if ([8, 38, 162].includes(site.id)) {
      expect(plotted.length).toBe(site.id === 8 ? 42 : site.id === 38 ? 45 : 4);
    }
  }
  const mesh = live.geometry.attributes.position;
  for (let i = 0; i < mesh.count; i += 997) {
    const x = mesh.getX(i),
      z = mesh.getZ(i);
    if (!live.outside(x, z)) expect(live.floor(x, z)).toBeCloseTo(mesh.getY(i), 3);
  }
});

it('groups understory off the roads without moving the atlas canopy or exhausting plant batches', () => {
  const sample = (i: number, j: number, y: number, withShrubs = true) => {
    const trees: number[] = [];
    const plants: number[][] = [];
    woodland(
      field,
      i,
      j,
      [],
      () => y,
      (x, z) => trees.push(x, z),
      withShrubs
        ? (x, z, h, scale, shade, yaw, region) => {
            if (field.street(x, z) < 5 || region !== habitat(x, z, h) || scale <= 0)
              throw Error('unsafe understory');
            plants.push([x, z, scale, shade, yaw]);
          }
        : undefined,
    );
    return { trees, plants };
  };
  const forest = sample(-40, -10, 80);
  expect(forest).toEqual(sample(-40, -10, 80));
  expect(forest.trees).toEqual(sample(-40, -10, 80, false).trees);
  const grouped = forest.plants.filter(([x, z]) =>
    forest.plants.some(([u, v]) => x !== u && Math.hypot(x - u, z - v) < 2.8),
  );
  expect(grouped.length).toBeGreaterThan(6);
  expect(sample(3, -17, 235).plants).toEqual([]);
  expect(sample(3, -17, 0.25).plants).toEqual([]);

  // A dry 7 by 7 window must fit the yucca batch even before shore culling.
  let yucca = 0,
    woodlandPlants = 0;
  for (let i = 40; i < 47; i++)
    for (let j = 5; j < 12; j++) {
      yucca += sample(i, j, 40).plants.length;
      woodlandPlants += sample(-i, -j, 80).plants.length;
    }
  expect(yucca).toBeLessThan(woodlandPlants);
  expect(yucca).toBeLessThan(3072);
});
it('fills capital streets without adding or renumbering trade counters', () => {
  for (const site of settlements.filter((s) => s.fort)) {
    const plan = lots(field, site, field.floor.bind(field));
    const added = plan.filter((b) => b.infill);
    expect(added.length).toBeGreaterThan(10);
    for (const b of added) {
      const rider = { x: b.u, y: b.y, z: b.v };
      recoverPosition(field, rider);
      expect(field.street(rider.x, rider.z)).toBeLessThan(2);
      expect(rider.y).toBeGreaterThan(0.35);
    }
    expect(added.every((b) => b.trade === undefined && b.civic === undefined)).toBe(true);
  }
});

it('limits coastal ground cover to the bank and keeps waterfront frontages open', () => {
  for (const [x, z] of [
    [1301, 536],
    [1186, 781],
  ]) {
    const sample = (dry: boolean) => {
      const plants = new Map<string, number[]>();
      const floor = (u: number, v: number) =>
        dry ? Math.max(0.01, field.floor(u, v)) : field.floor(u, v);
      const i = Math.floor(x / tile),
        j = Math.floor(z / tile);
      for (let a = i - 1; a <= i + 1; a++)
        for (let b = j - 1; b <= j + 1; b++) {
          woodland(
            field,
            a,
            b,
            [],
            floor,
            () => {},
            (u, v, h, size) => {
              if (Math.hypot(u - x, v - z) < 35) plants.set(u + ',' + v, [u, v, h, size]);
            },
          );
        }
      return plants;
    };
    const base = sample(true);
    const coast = sample(false);
    expect(coast).toEqual(sample(false));
    const bank = [...coast].filter(([id]) => !base.has(id));
    expect(bank.length).toBeGreaterThan(4);
    for (const [, [u, v, h, size]] of bank) {
      expect(field.street(u, v)).toBeGreaterThanOrEqual(16.5);
      expect(h).toBeCloseTo(field.floor(u, v));
      expect(h >= 0.26 && h <= 3.6 && size > 0).toBe(true);
    }
  }
});

it('places the same market paving as testing every house and plot for each flag', () => {
  const ground = field.floor.bind(field);
  for (const id of [12, 21, 54, 175]) {
    const homes = lots(field, settlements[id], ground);
    const plots = yards(field, id, homes, ground);
    const nearby = pavingIndex(homes, plots);
    const all = () => ({ homes, plots });
    for (const shop of homes.filter((b) => b.trade !== undefined))
      expect(forecourt(field, homes, plots, shop, ground, nearby)).toEqual(
        forecourt(field, homes, plots, shop, ground, all),
      );
  }
});

it('links the Granary and Weaving house to the road and matching work bed', async () => {
  const { valleyGrid } = await import('../src/frontier/world/valley');
  const ground = valleyGrid(field).floor;
  for (const [id, account, crop] of [
    [54, 438, 'wheat'],
    [175, 1405, 'dyer'],
  ] as const) {
    const homes = lots(field, settlements[id], ground);
    const beds = yards(field, id, homes, ground);
    const shop = homes.find(
      (h) => h.trade !== undefined && id * trades.length + h.trade === account,
    )!;
    expect(beds.filter((p) => p.cluster && p.h).length).toBeGreaterThanOrEqual(7);
    const { flags, bed } = forecourt(field, homes, beds, shop, ground)!;
    expect(bed?.work).toBe(crop);
    expect(flags.some(({ x, z }) => field.street(x, z) <= 2.85)).toBe(true);
    const end = flags[flags.length - 1];
    const clearance = Math.hypot(end.x - bed!.x, end.z - bed!.z);
    expect(clearance).toBeGreaterThan(1.8 + 0.32);
    expect(clearance).toBeLessThan(3);
    // A flooded approach must leave the old routing decision intact.
    expect(forecourt(field, homes, beds, shop, () => 0)).toBeUndefined();
  }
});

it('mixes three regional materials on one roof shape along the west street at 54', async () => {
  const { InstancedBufferAttribute } = await import('three/webgpu');
  const { dyeRoof, roofVariant } = await import('../src/frontier/world/buildings');
  const { noise } = await import('../src/frontier/world/paint');
  const site = settlements[54];
  const finishes = lots(field, site, field.floor.bind(field))
    .filter((b) => b.u < site.x)
    .map(({ u, v }) => noise(u * 0.23, v * 0.23));
  expect(new Set(finishes.map(roofVariant)).size).toBe(3);
  const red = (zone: 'meadow' | 'alpine') => {
    const attr = new InstancedBufferAttribute(new Float32Array(finishes.length * 3), 3);
    finishes.forEach((finish, i) => dyeRoof(attr, i, 0, zone, finish));
    return finishes.map((_, i) => attr.getX(i));
  };
  const material = red('meadow');
  expect(new Set(material).size).toBe(3);
  expect(Math.max(...material) - Math.min(...material)).toBeGreaterThan(0.8);
  expect(red('meadow')).toEqual(material);
  expect(red('alpine')).not.toEqual(material);
});

it('beds low scree clear of every road and stays within the pooled tile allowance', () => {
  const counts = [0, 0];
  let bad = 0,
    most = 0;
  for (let i = -29; i <= 29; i++)
    for (let j = -19; j <= 14; j++) {
      let n = 0;
      scree(field, i, j, (x, y, z, yaw, r, cold) => {
        counts[Number(cold)]++;
        n++;
        if (
          !Number.isFinite(yaw + y + r) ||
          field.street(x, z) < 6 ||
          y >= field.floor(x, z) ||
          y + 0.81 * r * 0.27 > field.floor(x, z) + 0.18
        )
          bad++;
      });
      most = Math.max(n, most);
    }
  expect(bad).toBe(0);
  expect(most).toBeLessThanOrEqual(45);
  expect(Math.min(...counts)).toBeGreaterThan(0);
});
