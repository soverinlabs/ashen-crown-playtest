import { hamletTrades, townPlans, trades } from '../../sim/trades';
import { unit, compression } from '../world/scale';
import { district, distanceTo, type Lane as Segment } from './district';
import { dice, noise } from './paint';
import approaches from './exits.json';
import { Mesh, BufferGeometry, Float32BufferAttribute, type Material } from 'three/webgpu';
import { landings } from './ferries';
import survey from '../../../docs/island-routes.json';
import home from './home.bin?url';
import url from './island.bin?url';
import type { FrontierContext } from '../types';

export const tile = 115.2;
// The innermost ring includes the full adjacent tile, so feet and nearby props
// stay on the same detail level while reversing across the market's z = 0 seam.
export function streamTile(position: number, current: number) {
  const index = position / tile;
  return Math.abs(index - (current + 0.5)) < 0.625 ? current : Math.floor(index);
}
export const valleyX = tile * 4,
  valleyZ = tile * 3;
export const project = ([u, v]: number[]) => [(u - 546) / unit, (v - 363) / unit];
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const axes = (x: number, z: number) => Math.floor(x / tile) * 65536 + Math.floor(z / tile);
export const settlements = [...survey.centers, ...survey.hamlets].map((site, id) => {
  const [x, z] = project(site);
  const span = id >= survey.centers.length ? 1 : 4;
  return district(id, x, z, span);
});

export type HomeDoor = {
  id: string;
  kind: 'home' | 'civic';
  name: string;
  description: string;
  x: number;
  z: number;
  yaw: number;
};
export const privateHome = {
  kind: 'home',
  name: 'Private home',
  description: 'A family lives here.',
} as const;
const civicDoors = [
  ['Church', 'The bell calls the neighborhood to prayer.'],
  ['Church', 'The bell calls the neighborhood to prayer.'],
  ['Town hall', 'Residents meet here to settle disputes.'],
  ['Market hall', 'Traders meet here. Look for open stalls outside.'],
  ['Prayer hall', 'A place for quiet prayer.'],
  ['Warehouse', 'Cargo from the docks is stored here.'],
  ['Keep gate', 'The gates are closed.'],
];
export function doorDetails(civic?: number) {
  if (civic === undefined) return privateHome;
  const [name, description] = civicDoors[civic];
  return { kind: 'civic', name, description } as const;
}

export class Island {
  // Metres, facing out from the front door. Keep permanent valley homes separate
  // from lots replaced when crossing a tile. Surveying never changes either list.
  readonly valleyDoors: HomeDoor[] = [];
  readonly doors: HomeDoor[] = [];
  doorGrid?: FrontierContext['terrain']['solids'];
  nearestDoor(x: number, z: number, range = 2.6) {
    const grid = this.doorGrid;
    if (!grid || !(range > 0) || !Number.isFinite(x + z + range)) return;
    let best = range * range;
    let result: HomeDoor | undefined;
    for (const door of this.doors) {
      const dx = x - door.x,
        dz = z - door.z;
      const distance = dx * dx + dz * dz;
      if (distance >= best || dx * Math.sin(door.yaw) + dz * Math.cos(door.yaw) < -0.48) continue;
      // A nearby door beyond a fence or wall is not reachable from this side.
      let blocked = false;
      const steps = Math.ceil(Math.sqrt(distance) / 0.22);
      for (let i = 1; i < steps; i++)
        if (grid.nearest(door.x + (dx * i) / steps, door.z + (dz * i) / steps, 0.16)) {
          blocked = true;
          break;
        }
      if (blocked) continue;
      result = door;
      best = distance;
    }
    return result;
  }
  readonly workshops: {
    x: number;
    z: number;
    id: number;
    yaw: number;
    size: number;
    grip?: { x: number; y: number; z: number };
  }[] = [];
  quarter: ReturnType<typeof lots> = [];
  overviewReady = false;
  view?: { x: number; z: number };
  surveySolids?: FrontierContext['terrain']['solids'];
  uploading = false;
  altitude = 0;
  private blocks = new Map<number, Segment[]>();
  readonly routes: Segment[] = [];
  private lanes = new Map<number, Segment[]>();
  constructor(private samples: Int16Array) {
    if (samples.length !== 3360 * 1920 && samples.length !== 1536 * 1536)
      throw new Error('Incomplete island survey');
    this.indexStreets();
    // Route around the existing market and fort walls before meeting the survey.
    const exits = approaches.map((path) => path.map(([x, z]) => [546 + x * unit, 363 + z * unit]));
    const roads = survey.roads.map((r, i) => {
      if (i === 4) return r.slice(0, 6);
      if (i === 41) return r.slice(0, 3);
      if (i === 48) return r.slice(0, 7);
      if (i === 6) return r.slice(8);
      return r;
    });
    for (const road of [...roads, ...exits, ...landings.map((d) => [d.town, [d.u, d.v]])]) {
      const points = road.map(project);
      for (let i = 1; i < points.length; i++) {
        const [x, z] = points[i - 1],
          [u, v] = points[i],
          dx = u - x,
          dz = v - z;
        const segment = { x, z, dx, dz, length2: dx * dx + dz * dz || 1 };
        this.routes.push(segment);
        for (
          let a = Math.floor((Math.min(x, u) - 24) / tile);
          a <= Math.floor((Math.max(x, u) + 24) / tile);
          a++
        )
          for (
            let b = Math.floor((Math.min(z, v) - 24) / tile);
            b <= Math.floor((Math.max(z, v) + 24) / tile);
            b++
          ) {
            const key = a * 65536 + b;
            if (!this.lanes.has(key)) this.lanes.set(key, []);
            this.lanes.get(key)!.push(segment);
          }
      }
    }
  }
  readonly streets = new Set<Segment>();
  private indexStreets() {
    this.blocks.clear();
    this.streets.clear();
    for (const site of settlements)
      for (const line of site.lanes) {
        const { x, z, dx, dz } = line;
        const a = this.sample(x, z),
          b = this.sample(x + dx, z + dz),
          mid = this.sample(x + dx * 0.5, z + dz * 0.5);
        if (
          Math.min(a, b, mid) < 0.45 ||
          (site.fort &&
            Math.max(
              Math.abs(
                this.sample(x + dx * 0.5 + 2, z + dz * 0.5) -
                  this.sample(x + dx * 0.5 - 2, z + dz * 0.5),
              ),
              Math.abs(
                this.sample(x + dx * 0.5, z + dz * 0.5 + 2) -
                  this.sample(x + dx * 0.5, z + dz * 0.5 - 2),
              ),
            ) > 1.12) ||
          Math.max(Math.abs(mid - a), Math.abs(mid - b)) > Math.sqrt(line.length2) * 0.17
        )
          continue;
        this.streets.add(line);
        for (
          let i = Math.floor((Math.min(x, x + dx) - 9) / 24);
          i <= Math.floor((Math.max(x, x + dx) + 9) / 24);
          i++
        )
          for (
            let j = Math.floor((Math.min(z, z + dz) - 9) / 24);
            j <= Math.floor((Math.max(z, z + dz) + 9) / 24);
            j++
          ) {
            const key = i * 65536 + j;
            if (!this.blocks.has(key)) this.blocks.set(key, []);
            this.blocks.get(key)!.push(line);
          }
      }
  }
  street(x: number, z: number) {
    const lines = this.blocks.get(Math.floor(x / 24) * 65536 + Math.floor(z / 24));
    const road = this.road(x, z);
    return lines ? distanceTo(lines, x, z, road) : road;
  }
  road(x: number, z: number) {
    return distanceTo(this.lanes.get(axes(x, z)), x, z, 24);
  }
  expand(data: Int16Array) {
    if (data.length !== 3360 * 1920) throw new Error('Incomplete island survey');
    this.samples = data;
    this.indexStreets();
  }
  get local() {
    return this.samples.length === 1536 * 1536;
  }
  sample(x: number, z: number) {
    const width = this.local ? 1536 : 3360;
    const u = x * unit * 3 + (this.local ? 768 : 1638),
      v = z * unit * 3 + (this.local ? 768 : 1089);
    if (u < 0 || v < 0 || u >= width - 1 || v >= (this.local ? 1535 : 1919)) return -30;
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      k = j * width + i,
      h = this.samples;
    return (
      ((h[k] * (1 - a) + h[k + 1] * a) * (1 - b) +
        (h[k + width] * (1 - a) + h[k + width + 1] * a) * b) *
      0.1
    );
  }
  allow(x: number, z: number) {
    if (this.local && Math.max(Math.abs(x), Math.abs(z)) > 550) return false;
    return Number.isFinite(x + z) && this.sample(x, z) > -24;
  }
  // Match the diagonal of the active 64-segment tile, including at negative coordinates.
  floor(x: number, z: number) {
    const i = Math.floor(x / 1.8),
      j = Math.floor(z / 1.8),
      a = x / 1.8 - i,
      b = z / 1.8 - j;
    const p = i * 1.8,
      q = j * 1.8;
    const l = this.sample(p, q + 1.8),
      r = this.sample(p + 1.8, q);
    return a + b <= 1
      ? this.sample(p, q) * (1 - a - b) + l * b + r * a
      : this.sample(p + 1.8, q + 1.8) * (a + b - 1) + l * (1 - a) + r * (1 - b);
  }
}
async function download(source: string) {
  const res = await fetch(source, { signal: AbortSignal.timeout(30000) });
  if (!res.ok || !res.body) throw new Error('Could not load island terrain');
  const buffer = await new Response(
    res.body.pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer();
  return new Int16Array(buffer);
}
export async function loadIsland() {
  // Continue can restore a rider or horse anywhere before the first frame.
  let saved = false;
  try {
    saved = !!localStorage.getItem('ashen.frontier.war');
  } catch {
    /* Storage can be disabled. */
  }
  if (saved) return new Island(await download(url));
  const field = new Island(await download(home));
  async function expand() {
    try {
      field.expand(await download(url));
    } catch {
      setTimeout(expand, 10000);
    }
  }
  void expand();
  return field;
}

// All resolutions share 64 edge intervals. Fan only boundary cells to avoid cracks.
export function surfaceGrid(n: number) {
  const points: number[] = [],
    indices: number[] = [];
  function point(x: number, z: number) {
    points.push(x / n, z / n);
    return points.length / 2 - 1;
  }
  for (let z = 0; z <= n; z++) for (let x = 0; x <= n; x++) point(x, z);
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const a = z * (n + 1) + x,
        c = a + n + 1;
      if (n === 64 || (x && z && x < n - 1 && z < n - 1)) {
        indices.push(a, c, a + 1, c, c + 1, a + 1);
        continue;
      }
      const center = point(x + 0.5, z + 0.5),
        ring = [a, c, c + 1, a + 1, a];
      for (let k = 0; k < 4; k++) {
        const from = ring[k],
          to = ring[k + 1];
        const steps = [x === 0, z === n - 1, x === n - 1, z === 0][k] ? 64 / n : 1;
        let previous = from;
        for (let j = 1; j <= steps; j++) {
          const next =
            j === steps
              ? to
              : point(
                  ((points[from * 2] * (steps - j) + points[to * 2] * j) * n) / steps,
                  ((points[from * 2 + 1] * (steps - j) + points[to * 2 + 1] * j) * n) / steps,
                );
          indices.push(center, previous, next);
          previous = next;
        }
      }
    }
  return { points, indices };
}

export function stream(ctx: FrontierContext, material: Material) {
  const field = ctx.terrain.island!;
  const grids = new Map([16, 32, 64].map((n) => [n, surfaceGrid(n)]));
  const meshes = new Map<number, { n: number; mesh: Mesh<BufferGeometry> }>();
  let lastX = Infinity,
    lastZ = Infinity;
  let jobs: { i: number; j: number; n: number; key: number }[] = [];
  function build(i: number, j: number, n: number) {
    const { points, indices } = grids.get(n)!;
    const geo = new BufferGeometry();
    const roads = new Float32Array(points.length / 2);
    const paving = new Float32Array(roads.length);
    const towns = settlements.filter(
      ({ x, z, span }) =>
        span > 1 &&
        Math.max(Math.abs(x - (i + 0.5) * tile), Math.abs(z - (j + 0.5) * tile)) <=
          tile / 2 + span * 14,
    );
    const pos = new Float32BufferAttribute(new Float32Array(roads.length * 3), 3);
    for (let k = 0; k < roads.length; k++) {
      const x = (i + points[k * 2]) * tile,
        z = (j + points[k * 2 + 1]) * tile;
      pos.setXYZ(k, x, field.sample(x, z), z);
      roads[k] = field.street(x, z);
      for (const town of towns) {
        const r = town.span * 14;
        const edge = (r - Math.hypot(town.x - x, town.z - z)) / (0.35 * r);
        paving[k] = Math.max(paving[k], clamp(edge));
      }
    }
    geo.setAttribute('townPaving', new Float32BufferAttribute(paving, 1));
    geo.setAttribute('position', pos);
    geo.setIndex(indices);
    geo.setAttribute('laneDistance', new Float32BufferAttribute(roads, 1));
    geo.computeVertexNormals();
    const mesh = new Mesh(geo, material);
    mesh.receiveShadow = true;
    ctx.scene.add(mesh);
    return mesh;
  }
  function remove(key: number) {
    const entry = meshes.get(key);
    if (!entry) return;
    ctx.scene.remove(entry.mesh);
    entry.mesh.geometry.dispose();
    meshes.delete(key);
  }
  // Keep the rider's tiles resident for an immediate return from a distant survey.
  let home: Set<number> | undefined;
  function update() {
    const changed = !!field.view !== !!home;
    if (changed) home = field.view ? new Set(meshes.keys()) : undefined;
    const { x, z } = field.view ?? ctx.commander.position;
    const cx = streamTile(x, lastX),
      cz = streamTile(z, lastZ);
    const jump = Math.max(Math.abs(cx - lastX), Math.abs(cz - lastZ)) > 1;
    if (changed || cx !== lastX || cz !== lastZ) {
      lastX = cx;
      lastZ = cz;
      jobs = [];
      const keep = new Set<number>();
      for (let a = -7; a <= 7; a++)
        for (let b = -7; b <= 7; b++) {
          const i = cx + a,
            j = cz + b;
          if (i >= -4 && i < 4 && j >= -3 && j < 3) continue;
          const d = Math.max(Math.abs(a), Math.abs(b));
          const n = d <= 1 ? 64 : d <= 3 ? 32 : 16;
          const key = i * 65536 + j;
          keep.add(key);
          if (meshes.get(key)?.n !== n) jobs.push({ i, j, n, key });
        }
      const distance = ({ i, j }: (typeof jobs)[number]) => (i - cx) ** 2 + (j - cz) ** 2;
      jobs.sort((a, b) => distance(b) - distance(a));
      for (const [key, entry] of meshes) {
        entry.mesh.visible = keep.has(key);
        if (!entry.mesh.visible && !home?.has(key)) remove(key);
      }
    }
    // Upload distant tiles in small groups under the opaque overview before the crossfade.
    field.uploading = !!home && jobs.length > 0 && field.altitude <= 2800;
    if (home && !field.uploading) return;
    const start = performance.now();
    let budget = home && field.altitude > 445 ? 12 : Infinity;
    while (jobs.length && budget-- > 0) {
      const { i, j, n, key } = jobs.pop()!;
      remove(key);
      meshes.set(key, { n, mesh: build(i, j, n) });
      if (home ? performance.now() - start > 2 : !jump && performance.now() - start > 1) break;
    }
  }
  update();
  ctx.frame(update);
}

export function lots(
  field: Island,
  site: (typeof settlements)[number],
  heightAt: (x: number, z: number) => number,
) {
  const { id, span, lanes } = site;
  const buildings: {
    u: number;
    v: number;
    y: number;
    size: number;
    style: number;
    civic?: number;
    trade?: number;
    infill?: boolean;
    porch?: { x: number; y: number; z: number };
    yaw: number;
  }[] = [];
  const random = dice(id * 4973 + 385);
  const fort = site.fort;
  function frontages(infill: boolean) {
    for (const line of lanes) {
      if (!field.streets.has(line)) continue;
      const length = Math.sqrt(line.length2);
      const dx = line.dx / length,
        dz = line.dz / length;
      for (const side of [-1, 1]) {
        const n = Math.max(1, Math.round(length / (infill ? 4 : 9)));
        for (let i = 0; i < n; i++) {
          const t = (i + 0.4 + random() * 0.2) / n;
          const depth = side * (6.15 + random() * 0.9);
          const u = line.x + t * line.dx - dz * depth,
            v = line.z + t * line.dz + dx * depth;
          const size = infill ? 0.73 + random() * 0.09 : 0.85 + random() * 0.16;
          if (infill && Math.hypot(u - site.x, v - site.z) > span * 10) continue;
          if (
            (fort && Math.max(Math.abs(u - fort.x), Math.abs(v - fort.z)) < 22) ||
            field.road(u, v) < 6.7 ||
            field.street(u, v) < 5.7 ||
            buildings.some(
              (b) =>
                (b.u - u) ** 2 + (b.v - v) ** 2 < ((infill ? 5.23 : 4.64) * (b.size + size)) ** 2,
            )
          )
            continue;
          const y = heightAt(u, v);
          if (y < 1) continue;
          let safe = true;
          for (const a of [-3.6, 3.6])
            for (const b of [-3.1, 3.1]) {
              const ground = heightAt(u + (a * dx - b * dz) * size, v + (a * dz + b * dx) * size);
              if (ground < 0.35 || Math.abs(ground - y) > 1.45) safe = false;
            }
          if (!safe) continue;
          const style = infill
            ? townPlans[id][noise(u * 0.04, v * 0.04) < 0.63 ? 0 : 1]
            : fort && random() < 0.7
              ? [1, 0, 7, 8][fort.type]
              : random() < 0.53
                ? site.kind
                : Math.floor(random() * 3);
          buildings.push({
            u,
            v,
            y,
            size,
            style,
            ...(infill && { infill }),
            yaw: Math.atan2(-dz, dx) + (side > 0 ? Math.PI : 0),
          });
        }
      }
    }
  }
  frontages(false);
  if (fort)
    buildings.push({
      u: fort.x,
      v: fort.z,
      y: heightAt(fort.x, fort.z),
      yaw: 0,
      size: 1,
      style: 9 + fort.type,
    });
  else if (buildings.length) {
    const score = (b: (typeof buildings)[number]) => (b.u - site.x) ** 2 + (b.v - site.z) ** 2;
    const landmark = buildings.reduce((a, b) => (score(a) < score(b) ? a : b));
    if (span > 1) landmark.style = 3 + site.kind;
    else landmark.trade = trades.indexOf(hamletTrades[id - townPlans.length]);
  }
  // Reuse surveyed street lots so landmarks inherit road access and save recovery.
  if (span > 1) {
    const choices = buildings.filter((b) => b.style < 3 || b.style === 7 || b.style === 8);
    const port = landings.find((d) => Math.hypot(d.x - site.x, d.z - site.z) < 600 / compression);
    const dry = habitat(site.x, site.z, heightAt(site.x, site.z)) === 'desert';
    const seed = dice(1 + 15731 * id);
    const used: typeof choices = [];
    function place(civic: number, x: number, z: number) {
      let best = Infinity,
        pick;
      for (const b of choices) {
        if (used.some((q) => Math.hypot(q.u - b.u, q.v - b.v) < (fort ? 42 : 19))) continue;
        const score = Math.hypot(b.u - x, b.v - z) + seed() * 6;
        if (score < best) {
          best = score;
          pick = b;
        }
      }
      if (pick) {
        pick.civic = civic;
        used.push(pick);
      }
    }
    if (port) place(5, port.x, port.z);
    place(dry ? 4 : site.z * compression < -1000 ? 1 : 0, site.x, site.z);
    const angle = seed() * Math.PI * 2;
    place(dry ? 3 : 2, site.x + span * 8 * Math.cos(angle), site.z + span * 8 * Math.sin(angle));
    if (fort) place(3, site.x - span * 9 * Math.cos(angle), site.z - span * 9 * Math.sin(angle));
    // Keep the original lot RNG intact. Cluster roof materials by block after civic reservations.
    const [primary, secondary, local, other] = townPlans[id];
    let shop = 0;
    for (const b of choices) {
      if (b.civic !== undefined) continue;
      const block = noise(b.u * 0.024 + id, b.v * 0.024);
      if (noise(b.v, b.u + 13) < 0.88) b.style = block < 0.62 ? primary : secondary;
      if (shop % 5 === 0) b.trade = trades.indexOf(shop % 15 === 5 ? other : local);
      shop++;
    }
    // Only fill unused plots after assigning shops. A new house cannot renumber an existing trade.
    if (fort) frontages(true);
  }
  return buildings;
}

// Keep the bands in land.ts and the distant atlas aligned with these seed rules.
export function habitat(x: number, z: number, y: number) {
  x *= compression;
  z *= compression;
  if (y > 213) return 'alpine';
  if (y < 11 && x < -2600 && z > 1670) return 'marsh';
  if (
    x > 3700 &&
    z > -1100 &&
    clamp((x - 3700) / 1500) * clamp((z + 1100) / 1100) > 0.36 + 0.27 * noise(x * 0.006, z * 0.006)
  )
    return 'desert';
  if (x < -1650 && z < 1650 && y < 190) return 'forest';
  return 'meadow';
}
type Plant = (
  x: number,
  z: number,
  y: number,
  scale: number,
  shade: number,
  yaw: number,
  region: ReturnType<typeof habitat>,
) => void;
export function woodland(
  field: Island,
  i: number,
  j: number,
  nearby: { x: number; z: number; r: number }[],
  heightAt: (x: number, z: number) => number,
  tree: Plant,
  shrub?: Plant,
) {
  if (i >= -3 && i < 3 && j >= -2 && j < 2) return;
  const random = dice(Math.imul(i, 382717) ^ Math.imul(j, 37139));
  // Keep understory on its own seed so adding detail cannot move a trunk or change the atlas.
  const drift = dice(Math.imul(i, 73693) ^ Math.imul(j, 28151) ^ 0xa18b7);
  let remaining = 20;
  const samples = i * tile * compression < -1650 ? 132 : 78;
  for (let t = 0; t < samples; t++) {
    const x = (i + random()) * tile,
      z = (j + random()) * tile;
    const scale = 5 + random() * 12,
      shade = 0.55 + random() * 0.56,
      yaw = random() * 6.28;
    const lane = field.street(x, z);
    if ((Math.abs(x) < 385 && Math.abs(z) < 280) || lane < 5) continue;
    const y = heightAt(x, z);
    if (y < -0.32 || y > 276) continue;
    const region = habitat(x, z, y);
    const wet = region === 'marsh',
      forest = region === 'forest',
      dry = region === 'desert';
    if (t >= 78 && !forest && !wet) continue;
    const cover = noise(x * 0.014, z * 0.014);
    const edge = wet
      ? 0.7
      : dry
        ? 0.85
        : forest
          ? 0.29
          : region === 'alpine'
            ? 0.49 + (y - 213) / 105
            : 0.43;
    const canopy =
      y > (wet ? 0.16 : 1.6) &&
      cover > edge &&
      !nearby.some((site) => (site.x - x) ** 2 + (site.z - z) ** 2 < (site.r + 10) ** 2);
    if (canopy) {
      tree(x, z, y, scale, shade, yaw, region);
    } else if (
      shrub &&
      (wet ||
        (t < 48 &&
          y > 0.38 &&
          y < 213 &&
          (y < 5 || noise(0.047 * x, 0.047 * z) > (dry ? 0.62 : 0.45))))
    ) {
      shrub(x, z, y, scale, shade, yaw, region);
    }
    // Broken hedges at the road verge, small fans under tree crowns, sparse yucca on sand.
    // Reeds already densely occupy wet ground. Leave snow, beach and tilled plots open.
    // At most 10 extra yuccas per tile, even on mixed terrain. 49 * (48 + 10) fits 3,072.
    const reserve = dry ? 10 : 0;
    if (!shrub || remaining <= reserve || wet || y < 3.6 || y >= 213) continue;
    const verge = lane < 14;
    if (drift() > (verge ? 0.52 : dry ? 0.042 : canopy ? 0.098 : 0.067)) continue;
    if (nearby.some((site) => (site.x - x) ** 2 + (site.z - z) ** 2 < (site.r + 17) ** 2)) continue;
    const count = (dry ? 2 : 3) + Math.floor(drift() * 3);
    const a = Math.cos(yaw),
      b = Math.sin(yaw);
    for (let k = 0; k < count && remaining > reserve; k++) {
      const along = (k - (count - 1) / 2) * (1.15 + drift() * 0.65);
      const offset = (canopy ? 1.3 : -0.8) + drift() * 1.6;
      const u = x + a * along - b * offset,
        v = z + b * along + a * offset;
      if ((Math.abs(u) < 385 && Math.abs(v) < 280) || field.street(u, v) < 5.4) continue;
      const h = heightAt(u, v);
      if (
        h < 3.6 ||
        h >= 213 ||
        Math.abs(h - y) > 0.56 * Math.hypot(along, offset) ||
        habitat(u, v, h) !== region
      )
        continue;
      const size = (dry ? 4 : 6) + drift() * 8 - Math.abs(along);
      shrub(u, v, h, size, 0.58 + drift() * 0.43, drift() * 6.28, region);
      remaining--;
    }
  }
  if (shrub && Math.abs(heightAt((i + 0.5) * tile, (j + 0.5) * tile)) < 28)
    shoreline(field, i, j, heightAt, shrub);
}

// A broken fringe along the high water line. Trace the contour rather than planting
// a straight row across it. Use low growth only, so no new collision or atlas trees.
function shoreline(
  field: Island,
  i: number,
  j: number,
  heightAt: (x: number, z: number) => number,
  plant: Plant,
) {
  const random = dice(Math.imul(i, 30469) ^ Math.imul(j, 85999) ^ 0x1904);
  let budget = 32;
  for (let k = 0; k < 144 && budget; k++) {
    const x = tile * (i + ((k % 12) + random()) / 12);
    const z = tile * (j + (Math.floor(k / 12) + random()) / 12);
    const y = heightAt(x, z);
    if (y < 0.32 || y > 3.3 || field.street(x, z) < 13) continue;
    const w = heightAt(x - 11, z),
      e = heightAt(x + 11, z),
      n = heightAt(x, z - 11),
      s = heightAt(x, z + 11);
    if (Math.min(w, e, n, s) > 0 || Math.max(w, e, n, s) > 9) continue;
    const yaw = Math.atan2(e - w, n - s);
    const a = Math.cos(yaw),
      b = Math.sin(yaw);
    const size = 4 + random() * 6;
    const span = 2 + Math.floor(random() * 4);
    for (let t = -span; t <= span && budget; t++) {
      const along = t * 0.96 + random() * 0.45;
      const across = (random() - 0.5) * 2.5;
      const u = x + along * a - across * b;
      const v = z + along * b + across * a;
      const h = heightAt(u, v);
      // Keep the complete frontage clear, including gardens behind waterfront cottages.
      if (
        h < 0.26 ||
        h > 3.6 ||
        Math.abs(h - y) > 0.55 ||
        field.street(u, v) < 16.5 ||
        (Math.abs(u) < 385 && Math.abs(v) < 280) ||
        landings.some((p) => (p.x - u) ** 2 + (p.z - v) ** 2 < 12 ** 2)
      )
        continue;
      const region = habitat(u, v, h);
      if (region === 'desert' || region === 'marsh') continue;
      plant(
        u,
        v,
        h,
        size * (1 - (0.45 * Math.abs(t)) / span) + random() * 2,
        0.84 + random() * 0.38,
        random() * 6.28,
        region,
      );
      budget--;
    }
  }
}

// Old saves can land inside a new building after a district layout changes.
export function recoverPosition(
  field: Island,
  p: { x: number; y: number; z: number },
  ground = field.floor.bind(field),
) {
  // An older save may place the rider or horse inside a newly occupied lot.
  for (const h of field.quarter) {
    if (!h.porch) continue;
    const c = Math.cos(h.yaw),
      s = Math.sin(h.yaw),
      dx = p.x - h.u,
      dz = p.z - h.v;
    if (
      Math.abs(dx * c - dz * s) <= 4 * h.size + 0.75 &&
      Math.abs(dx * s + dz * c) <= 3.58 * h.size + 0.75
    ) {
      Object.assign(p, h.porch);
      return;
    }
  }
  for (const site of settlements) {
    if (Math.hypot(site.x - p.x, site.z - p.z) > site.span * 18 + 55) continue;
    for (const b of lots(field, site, ground)) {
      if (b.style >= 9) {
        if (Math.max(Math.abs(p.x - b.u), Math.abs(p.z - b.v)) <= 15.75) {
          const z = b.v + 20;
          Object.assign(p, { x: b.u, y: ground(b.u, z), z });
          return;
        }
        continue;
      }
      const c = Math.cos(b.yaw),
        s = Math.sin(b.yaw);
      const dx = p.x - b.u,
        dz = p.z - b.v;
      if (
        Math.abs(dx * c - dz * s) > (b.style >= 3 && b.style <= 5 ? 3.05 : 4) * b.size + 0.75 ||
        Math.abs(dx * s + dz * c) > (b.style >= 3 && b.style <= 5 ? 3 : 3.5) * b.size + 0.75
      )
        continue;
      const x = b.u + s * 6.4,
        z = b.v + c * 6.4;
      const y = ground(x, z);
      if (y > 0.35 && field.street(x, z) < 2) Object.assign(p, { x, y, z });
      return;
    }
  }
}

type Yard = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  h: number;
  tint: number;
  shade: boolean;
  work?: 'dyer' | 'wheat';
  cluster?: 'square' | 'street';
};
// In the live world, loaded lots and heightAt stay stable across streaming tile boundaries.
const yardCache = new WeakMap<
  ReturnType<typeof lots>,
  { field: Island; id: number; ground: (x: number, z: number) => number; sites: Yard[] }
>();

// Share the placement sequence between the live districts and the distant survey.
export function yards(
  field: Island,
  id: number,
  homes: ReturnType<typeof lots>,
  heightAt: (x: number, z: number) => number,
) {
  const rng = dice(48299 + id * 529);
  const cached = yardCache.get(homes);
  if (cached && cached.ground === heightAt && cached.field === field && cached.id === id)
    return cached.sites;
  const sites: Yard[] = [];
  if (!field.local) yardCache.set(homes, { field, id, ground: heightAt, sites });

  const fort = settlements[id]?.fort;
  for (const { u, v, yaw, style } of homes) {
    if (style >= 9) continue;
    // A rear kitchen plot fits even where neighbours share both side walls.
    for (const sign of [-1, 1, 0]) {
      const depth = sign ? 1.6 : 6.3;
      const x = u + sign * 5.9 * Math.cos(yaw) - depth * Math.sin(yaw),
        z = v - sign * 5.9 * Math.sin(yaw) - depth * Math.cos(yaw);
      if (
        (fort && Math.max(Math.abs(x - fort.x), Math.abs(z - fort.z)) < 19) ||
        field.street(x, z) < 5.1 ||
        homes.some((b) => (b.u - x) ** 2 + (b.v - z) ** 2 < 32) ||
        sites.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < 16)
      )
        continue;
      const y = heightAt(x, z);
      if (y < 0.8) continue;
      const garden =
        rng() < (sign ? 0.34 : 0.6) &&
        Math.abs(heightAt(x + 1, z + 1) - y) < 0.2 &&
        Math.abs(heightAt(x - 1, z - 1) - y) < 0.2;
      const h = garden ? 0 : 5 + rng() * 6;
      const tint = garden ? 1 : 0.72 + rng() * 0.56;
      sites.push({ x, y, z, yaw, h, tint, shade: garden && noise(z, x) < 0.54 });
    }
  }
  const site = settlements[id];
  if (!site) return sites;
  const base = sites.length;
  const cap = base + (fort ? 88 : site.span === 1 ? 8 : 20);
  const doors = homes
    .filter((b) => b.trade !== undefined)
    .map((b) => ({
      trade: trades[b.trade!],
      x: b.u + Math.sin(b.yaw) * 5 * b.size,
      z: b.v + Math.cos(b.yaw) * 5 * b.size,
    }));

  // Each module faces the lane. Clip the template to the site rather than moving any old lots.
  function place(
    x: number,
    z: number,
    yaw: number,
    kind: 'tree' | 'shade' | 'bed',
    cluster: 'street' | 'square',
  ) {
    const tree = kind === 'tree';
    const lane = tree ? 3.05 : kind === 'shade' ? 5.1 : 4.7;
    if (
      sites.length >= cap ||
      field.street(x, z) < lane ||
      (fort && Math.max(Math.abs(x - fort.x), Math.abs(z - fort.z)) < (tree ? 16.8 : 18.5)) ||
      doors.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < (tree ? 16 : 29)) ||
      homes.some((b) => (b.u - x) ** 2 + (b.v - z) ** 2 < (tree ? 36 : 60)) ||
      sites.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < (tree ? 16 : 22))
    )
      return;
    const y = heightAt(x, z);
    if (y < 0.8) return;
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    const a = tree ? 0.45 : 1.4,
      d = tree ? 0.45 : 1.8;
    for (const u of [-a, a])
      for (const v of [-d, d]) {
        const ground = heightAt(x + c * u + s * v, z - s * u + c * v);
        if (ground < 0.45 || Math.abs(ground - y) > 0.2) return;
      }
    sites.push({
      x,
      y,
      z,
      yaw,
      h: tree ? 5.2 + noise(x, z) * 3.2 : 0,
      tint: tree ? 0.83 + 0.3 * noise(z, x) : 1,
      shade: kind === 'shade',
      cluster,
    });
    return true;
  }

  // Put work along the approach to the counter without changing its saved position.
  if (site.span === 1) {
    const shop = homes.find((b) => b.trade !== undefined);
    if (!shop) return sites;
    const kind = trades[shop.trade!];
    const work = kind === 'grain' ? 'wheat' : kind === 'cloth' ? 'dyer' : undefined;
    const { u, v, yaw } = shop;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    let stations = 0;
    if (work) {
      // Reuse kitchen plots before taking extra ground away from walkers.
      const near = sites
        .filter((p) => !p.h && Math.hypot(p.x - u, p.z - v) < 16)
        .sort((a, b) => Math.hypot(a.x - u, a.z - v) - Math.hypot(b.x - u, b.z - v));
      for (const p of near.slice(0, 2)) {
        stations++;
        p.work = work;
        p.shade = true;
      }
    }
    for (const depth of [0, 13, -5, 18, -10]) {
      for (const offset of [0, 8, -8, 13, -13]) {
        const x = u + c * offset + s * depth,
          z = v - s * offset + c * depth;
        // Break up long kitchen-garden rows without replacing a work station.
        if (
          !work &&
          sites.length > base &&
          (sites.length - base) % 3 === 1 &&
          place(x, z, yaw, 'tree', 'street')
        )
          continue;
        if (work && stations < 3 && place(x, z, yaw, 'shade', 'street')) {
          sites[sites.length - 1].work = work;
          stations++;
        } else if (!place(x, z, yaw, 'bed', 'street')) place(x, z, yaw, 'tree', 'street');
      }
      if (sites.length >= cap) break;
    }
    // Use the remaining hamlet budget for shade on the public side of homes.
    // Alternate corners and protect both doors, the work entrance and all roads.
    for (const sign of [-1, 1]) {
      for (const house of homes) {
        if (sites.length >= cap) break;
        if (house.trade !== undefined || house.style >= 3) continue;
        const side = sign * (noise(house.u, house.v) < 0.5 ? 1 : -1);
        const sin = Math.sin(house.yaw),
          cos = Math.cos(house.yaw);
        for (const [a, b] of [
          [5.8, 5],
          [6.7, 3],
          [4.5, 6.8],
        ]) {
          const x = house.u + a * side * cos + b * sin;
          const z = house.v - a * side * sin + b * cos;
          if (Math.hypot(x - u, z - v) < 16) continue;
          if (
            homes.some((h) => {
              const dx = x - h.u,
                dz = z - h.v;
              return (
                Math.abs(dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw)) < 2.7 &&
                Math.hypot(dx, dz) < 9
              );
            })
          )
            continue;
          if (place(x, z, house.yaw, 'tree', 'street')) break;
        }
      }
    }
    return sites;
  }

  // Leave a clear gate and a continuous walk around all four curtain walls.
  if (fort) {
    for (let side = 0; side < 4; side++) {
      const yaw = (side * Math.PI) / 2,
        s = Math.sin(yaw),
        c = Math.cos(yaw);
      for (const sign of [-1, 1]) {
        for (const t of [6, 11])
          place(
            fort.x + c * t * sign + s * 16.9,
            fort.z - s * t * sign + c * 16.9,
            yaw,
            'tree',
            'square',
          );
        for (const t of [5, 10, 15, 20]) {
          const x = fort.x + c * t * sign + s * 25.4,
            z = fort.z - s * t * sign + c * 25.4;
          if (!place(x, z, yaw, t === 5 || t === 20 ? 'shade' : 'bed', 'square'))
            place(x - s * 2, z - c * 2, yaw, 'tree', 'square');
        }
      }
    }
  }

  // Pair street gardens and awnings with trees at the ends of the row.
  // Reserve part of the budget for the square. Interleave remaining lanes across the district.
  const blocks: Segment[][] = [[], []];
  for (const line of site.lanes) {
    const x = line.x + line.dx / 2,
      z = line.z + line.dz / 2;
    const square = Math.hypot(x - (fort?.x ?? site.x), z - (fort?.z ?? site.z)) < (fort ? 40 : 25);
    if (field.streets.has(line)) blocks[square ? 0 : 1].push(line);
  }
  for (const [index, lines] of blocks.entries()) {
    const square = index === 0;
    const target = square ? base + (fort ? 42 : 9) : cap;
    const random = dice(id * 12345 + index);
    for (let i = 0; i < lines.length && sites.length < target; i++) {
      const pick = i + Math.floor(random() * (lines.length - i));
      const line = lines[pick];
      lines[pick] = lines[i];
      const x = line.x + line.dx / 2,
        z = line.z + line.dz / 2;
      const cluster = square ? 'square' : 'street';
      const angle = Math.atan2(-line.dz, line.dx);
      for (const sign of [-1, 1]) {
        const yaw = angle + (sign === 1 ? Math.PI : 0),
          s = Math.sin(yaw),
          c = Math.cos(yaw);
        for (const t of [-5, 0, 5]) {
          const u = x + c * t,
            v = z - s * t;
          const shade = t === 0 || (square && site.kind === 1);
          const depth = shade ? 5.3 : 4.8;
          if (!place(u - s * depth, v - c * depth, yaw, shade ? 'shade' : 'bed', cluster))
            place(u - s * 3.7, v - c * 3.7, yaw, 'tree', cluster);
        }
      }
    }
  }
  // Extend the last row of homes into small holdings. Keep the front street and
  // the route to every counter intact. The atlas reads these same positions.
  const random = dice(0x7e06 + id * 891);
  const limit = sites.length + (fort ? 64 : 36);
  const radius = site.span * 15;
  const neighbours = settlements.filter(
    (other) =>
      other !== site &&
      (other.x - site.x) ** 2 + (other.z - site.z) ** 2 < (radius + other.span * 15 + 68) ** 2,
  );
  const edge = homes.filter(
    (b) => (b.u - site.x) ** 2 + (b.v - site.z) ** 2 > (radius * 0.68) ** 2,
  );
  for (let i = 0; i < Math.min(edge.length, 40) && sites.length < limit; i++) {
    const k = i + Math.floor(random() * (edge.length - i));
    const b = edge[k];
    edge[k] = edge[i];
    const yaw = Math.atan2(site.x - b.u, site.z - b.v) + (random() - 0.5) * 0.22;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const side = random() < 0.5 ? 1 : -1;
    const depth = 9.6 + random() * 1.6;
    const vine = random() < 0.26;
    for (let j = 0; j < 7 && sites.length < limit; j++) {
      const tree = j >= 4;
      const along = ((j % 4) - 1.5) * 4.25 * side;
      const back = tree ? depth + 4.7 + random() * 2.9 : depth;
      const x = b.u + c * along - s * back,
        z = b.v - s * along - c * back;
      const distance = (site.x - x) ** 2 + (site.z - z) ** 2;
      if (
        distance < (radius * 0.68) ** 2 ||
        distance > (radius + 18) ** 2 ||
        (Math.abs(x) < 385 && Math.abs(z) < 280) ||
        neighbours.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.span * 15 + 36) ** 2)
      )
        continue;
      const lane = field.street(x, z);
      const y = heightAt(x, z);
      // Leave the shoreline's low growth beyond the plots and the woodland outside town.
      if (
        lane < 6.25 ||
        y < 1.45 ||
        y > 190 ||
        (lane > 13 && y < 5) ||
        landings.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 17 ** 2) ||
        doors.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 7 ** 2) ||
        homes.some((p) => (p.u - x) ** 2 + (p.v - z) ** 2 < (p.style >= 9 ? 25 : 8) ** 2) ||
        sites.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 4.2 ** 2)
      )
        continue;
      const a = tree ? 0.5 : 1.4,
        d = tree ? 0.5 : 1.8;
      let flat = true;
      for (const u of [-a, a])
        for (const v of [-d, d])
          if (Math.abs(heightAt(x + c * u + s * v, z - s * u + c * v) - y) > 0.18) flat = false;
      if (!flat) continue;
      const h = tree ? 5 + random() * 5.5 : 0;
      sites.push({ x, y, z, h, yaw, shade: !tree && vine, tint: 0.85 + random() * 0.48 });
    }
  }
  // The drying racks fit the same covered plots as vines. Keep access and collisions unchanged.
  for (const door of doors) {
    if (door.trade !== 'cloth') continue;
    let nearest: Yard | undefined;
    let best = 16 ** 2;
    for (const p of sites) {
      if (!p.shade || p.work || p.h) continue;
      const d = (p.x - door.x) ** 2 + (p.z - door.z) ** 2;
      if (d < best) {
        best = d;
        nearest = p;
      }
    }
    if (nearest) nearest.work = 'dyer';
  }
  return sites;
}

// A workshop's worn apron turns along the facade to meet a working bed.
// Paths test each flag against possible obstacles. Index the largest clearance
// each obstacle needs, then keep the exact distance tests for individual flags.
export function pavingIndex(homes: ReturnType<typeof lots>, plots: Yard[]) {
  type Block = { homes: typeof homes; plots: Yard[] };
  const blocks = new Map<number, Block>();
  const empty: Block = { homes: [], plots: [] };
  const cell = (x: number) => Math.floor(x / 16);
  function insert(x: number, z: number, radius: number, add: (block: Block) => void) {
    for (let i = cell(x - radius); i <= cell(x + radius); i++)
      for (let j = cell(z - radius); j <= cell(z + radius); j++) {
        const k = i * 65536 + j;
        let block = blocks.get(k);
        if (!block) blocks.set(k, (block = { homes: [], plots: [] }));
        add(block);
      }
  }
  for (const b of homes)
    insert(b.u, b.v, (b.style >= 9 ? 22 : 5.45) * b.size + 0.5, (block) => block.homes.push(b));
  for (const p of plots) insert(p.x, p.z, Math.sqrt(5), (block) => block.plots.push(p));
  return (x: number, z: number) => blocks.get(cell(x) * 65536 + cell(z)) ?? empty;
}

// Purely surface detail: never reorder beds, modify solids or add a simulation lane.
export function forecourt(
  field: Island,
  homes: ReturnType<typeof lots>,
  plots: Yard[],
  shop: (typeof homes)[number],
  ground: (x: number, z: number) => number,
  nearby = pavingIndex(homes, plots),
) {
  const { u, v, yaw, size } = shop;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const trade = trades[shop.trade!];
  const kind = trade === 'grain' ? 'wheat' : trade === 'cloth' ? 'dyer' : undefined;
  const depth = 5 * size;
  const x = u + depth * s,
    z = v + depth * c;
  const distance = (p: Yard) => Math.hypot(p.x - x, p.z - z);
  const beds = kind
    ? plots
        .filter((p) => p.work === kind && distance(p) < 15)
        .sort((a, b) => distance(a) - distance(b))
    : [];
  const flags: { x: number; z: number; y: number; width: number }[] = [];
  function lay(a: number, d: number, last: number, width: number) {
    const x = u + a * c + d * s,
      z = v - a * s + d * c;
    const y = ground(x, z);
    const block = nearby(x, z);
    if (
      y < 0.45 ||
      Math.abs(last - y) > 0.15 ||
      block.plots.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.h ? 1.6 : 4.4)) ||
      block.homes.some(
        (b) =>
          b !== shop &&
          (b.u - x) ** 2 + (b.v - z) ** 2 < ((b.style >= 9 ? 22 : 5.45) * b.size + 0.45) ** 2,
      )
    )
      return;
    flags.push({ x, z, y, width });
    return y;
  }
  // First prove an uninterrupted way out to the road, or keep the original walk.
  let previous = ground(x, z);
  for (let row = 0; row < 16; row++) {
    const d = 3.58 * size + 0.42 + row * 0.76;
    const y = lay(0, d, previous, 1);
    if (y === undefined) return;
    previous = y;
    if (field.street(u + d * s, v + d * c) <= 2.85 && row >= 2) break;
    if (row === 15) return;
  }
  const rows = flags.length;
  const run = 3.58 * size + 1.18;
  const side = 1.38;
  for (const sign of [-1, 1]) {
    for (let row = 0; row < Math.min(rows, 5); row++) {
      const n = noise(u + row, v + sign);
      if (row > 2 && n < 0.45) break;
      lay(sign * side, run + (row - 1) * 0.76, flags[row].y, 0.78 + n * 0.21);
    }
  }
  const apron = flags.length;
  for (const bed of beds) {
    flags.length = apron;
    const a = (bed.x - u) * c - (bed.z - v) * s;
    const d = (bed.x - u) * s + (bed.z - v) * c;
    const sign = Math.sign(a);
    if (Math.abs(a) < 2 * side || (Math.abs(a) < 4 * size + 0.65 && d < run)) continue;
    const count = Math.round(Math.abs(a) / side);
    const turn = Math.abs(a) / count;
    const first = flags
      .slice(rows)
      .find(
        (f) =>
          Math.abs((f.x - u) * c - (f.z - v) * s - sign * side) < 0.01 &&
          Math.abs((f.x - u) * s + (f.z - v) * c - run) < 0.01,
      );
    if (!first) continue;
    let last: number | undefined = first.y;
    for (let col = 2; col <= count && last !== undefined; col++) {
      last = lay(sign * turn * col, run, last, turn / side);
    }
    if (last === undefined) continue;
    for (let j = 1; j * 0.76 < Math.abs(d - run) - 2.13 && last !== undefined; j++) {
      last = lay(a, run + Math.sign(d - run) * j * 0.76, last, 0.87);
    }
    if (last !== undefined) return { flags, bed };
  }
  flags.length = apron;
  return { flags, bed: undefined };
}
