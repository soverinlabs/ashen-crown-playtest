import { brook, fordDistance, metres, valleyGrid, windmills } from './valley';
export { bank, brook, fordDistance, metres } from './valley';
import { compression } from '../world/scale';
import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshLambertNodeMaterial,
  MeshBasicNodeMaterial,
  type Node,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three/webgpu';
import {
  bumpMap,
  color,
  float,
  mix,
  normalWorld,
  positionGeometry,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  cameraPosition,
} from 'three/tsl';
import { span, keeps, woods, SEASON } from '../../sim/year';
import { districtX, districtZ } from '../../sim/intake-road';
import { landings, moorings } from './ferries';
import { bands } from './bands';
import { landRules } from '../../sim/land';
import { SCALE, type FrontierContext } from '../types';
import { nightfall, sunward } from './light';
import { fissure, flood, lit, warning, wetness } from './weather';
import type { Witness } from './witness';
import { stream, valleyZ } from './island';
import { attribute } from 'three/tsl';
import { ranges } from './ranges';
import { illumination } from './flare';
import { drowned } from './kings';
import { clock, dice, dusk, fleetZ, harvest, noise, paint, smooth, winter } from './paint';

type Site = { x: number; z: number };
export const groves = woods.map(metres);
const castles = Object.values(keeps).map(metres);
export const deck = (east: number) => 2.45 - 0.005 * east * east;
export const closedFord = uniform(0);
export const saddleDistance = (east: number, north: number) =>
  Math.abs(north + east * 0.156 + 52.7);
export function cartYard(site: Site, angle: number) {
  return {
    x: site.x - 16.7 * Math.cos(angle) + 1.4 * Math.sin(angle),
    z: site.z - 16.7 * Math.sin(angle) - 1.4 * Math.cos(angle),
    yaw: angle + 0.44,
  };
}
export function crofts(ctx: FrontierContext) {
  const farms = ctx.sim.year.villages!.filter((site) => site.kind === 'farm').map(metres);
  return [...farms, ...windmills].flatMap((site, index) => {
    const sign = Math.sign(site.x);
    const yaw = -0.24 + Math.sin(index * 4) * 0.38;
    return Array.from({ length: 3 }, (_, strip) => {
      const headland = site.x === -35 && strip === 2 ? 15 : 0;
      return {
        site,
        yaw,
        across: sign * (18 + headland),
        along: -23 + strip * 15,
        width: sign * (26 + strip * 3 + 4 * Math.sin(index + strip) - headland),
        strip,
      };
    });
  });
}

function map(ctx: FrontierContext) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const drawing = canvas.getContext('2d')!;
  drawing.translate(1024, 1024);
  drawing.scale(2.5, 2.5);
  drawing.lineCap = drawing.lineJoin = 'round';
  drawing.globalCompositeOperation = 'lighter';
  for (const { site, yaw, across, along, width, strip } of crofts(ctx)) {
    drawing.save();
    drawing.translate(site.x, site.z);
    drawing.rotate(yaw);
    drawing.fillStyle = `rgb(0,${61 + strip * 17},0)`;
    drawing.fillRect(across, along, width, 13.5);
    drawing.fillStyle = `rgb(0,${83 + strip * 33},0)`;
    for (let row = 0; row < 14; row++) {
      drawing.beginPath();
      for (let step = 0; step <= 26; step++) {
        const travel = step / 26;
        drawing.lineTo(
          across + width * travel,
          along + row * 0.94 + 0.42 + swathBend(travel, strip),
        );
      }
      drawing.lineWidth = 0.49;
      drawing.strokeStyle = drawing.fillStyle;
      drawing.stroke();
    }
    drawing.restore();
  }
  for (const site of groves) {
    const shade = drawing.createRadialGradient(site.x, site.z, 11, site.x, site.z, 34);
    shade.addColorStop(0, '#0000ff');
    shade.addColorStop(1, '#000000');
    drawing.fillStyle = shade;
    drawing.fillRect(site.x - 35, site.z - 35, 70, 70);
  }
  const road = (width: number, ...points: Site[]) => {
    drawing.beginPath();
    drawing.moveTo(points[0].x, points[0].z);
    for (let index = 1; index < points.length; index++) {
      const from = points[index - 1];
      const to = points[index];
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const curve = width === 6.5 ? 0.027 : 0.145;
      drawing.bezierCurveTo(
        from.x + dx * 0.35 + dz * curve,
        from.z + dz * 0.35 - dx * curve,
        to.x - dx * 0.36 - dz * curve,
        to.z - dz * 0.36 + dx * curve,
        to.x,
        to.z,
      );
    }
    for (const [size, red] of [
      [1.49, 18],
      [1.18, 34],
      [0.96, 63],
      [0.72, 31],
      [0.53, 21],
      [0.34, 36],
      [0.23, 18],
    ]) {
      drawing.strokeStyle = `rgb(${red},0,0)`;
      drawing.lineWidth = width * size;
      drawing.stroke();
    }
  };
  const [redreach, elderfen, glasscourt, saltmere, highmere] = ctx.sim.year.seats.map(metres);
  drawing.save();
  drawing.translate(redreach.x, redreach.z);
  drawing.rotate(1.06);
  for (const sign of [-1, 1]) {
    for (let span = 16; span < 55; span++) {
      const depth = span * sign * 0.15 + Math.sin(span / 8);
      drawing.fillStyle = `rgb(${Math.floor(36 + noise(span * 0.27, sign) * 75)},0,0)`;
      drawing.fillRect(sign * span, depth - 1.01, 1.11, 1.35 + noise(span * 0.7, sign));
    }
  }
  drawing.restore();
  for (let span = 0; span < 32; span++) {
    const depth = redreach.z - 16 - span * 0.46 - Math.sin(span / 12) * 3.7;
    drawing.fillStyle = `rgb(${Math.floor(32 + noise(span * 0.41, 6) * 91)},0,0)`;
    drawing.fillRect(redreach.x - 6 + span, depth, 1.2, 1.8 + noise(span * 0.68, 1));
  }
  const [hazel, rye, grey, slate, fen, barley, chalk, alder, thorn, gold] =
    ctx.sim.year.villages!.map(metres);
  const north = { x: 0, z: -70 };
  const south = { x: 0, z: 70 };
  const fork = { x: -187, z: -9 };
  const bend = { x: 187, z: 9 };
  for (const site of castles) road(7.6, { x: site.x + Math.sign(site.x) * 37, z: 0 }, site);
  const saddle = [fork, { x: -145, z: -18 }, { x: -112, z: -26 }, { x: -81, z: -34 }];
  road(6.5, castles[0], ...saddle, fen);
  road(6.5, castles[1], ...saddle.map(({ x, z }) => ({ x: -x, z: -z })), barley);
  road(3.4, { x: -64, z: -37 }, { x: -45, z: -41 }, { x: -28, z: -39 }, { x: -21, z: -33 });
  road(
    5,
    fork,
    hazel,
    redreach,
    rye,
    { x: -68, z: -81 },
    { x: -18, z: -70 },
    north,
    { x: 18, z: -70 },
    saltmere,
    chalk,
    windmills[1],
    castles[1],
  );
  road(
    5,
    bend,
    thorn,
    highmere,
    gold,
    { x: 68, z: 81 },
    { x: 18, z: 70 },
    south,
    { x: -18, z: 70 },
    elderfen,
    grey,
    windmills[0],
    castles[0],
  );
  // Wear runs between the paired stone posts, then bends into the sawmill's loading bay.
  if (ctx.sim.year.household) {
    road(
      2.15,
      { x: -221.1, z: 3.8 },
      { x: -221.1, z: 8 },
      { x: -221, z: 12.9 },
      { x: -221.65, z: 15.42 },
      { x: -223.7, z: 16.2 },
      { x: -227, z: 16.1 },
      { x: -230.7, z: 15.55 },
    );
    // Suppress grass under the working court, keeping its worn shoulders soft.
    road(4.6, { x: -232, z: 15.5 }, { x: -228.5, z: 15.5 }, { x: -225, z: 15.5 });
  }
  road(3.8, rye, grey);
  road(3.8, chalk, gold);
  road(4, slate, elderfen, { x: -72, z: 8 }, fen, { x: -19, z: -70 });
  road(4, alder, saltmere, { x: 20, z: -70 }, glasscourt, barley, { x: 19, z: 70 });
  for (const site of [...ctx.sim.year.villages!, ...ctx.sim.year.seats].map(metres)) {
    const dirt = drawing.createRadialGradient(site.x, site.z, 4, site.x, site.z, 21);
    dirt.addColorStop(0, '#810089');
    dirt.addColorStop(1, '#000000');
    drawing.fillStyle = dirt;
    drawing.fillRect(site.x - 21, site.z - 21, 42, 42);
  }
  road(
    1.94,
    { x: -47.2, z: -34.6 },
    { x: -50.2, z: -35.9 },
    { x: -51, z: -40.4 },
    { x: -51.7, z: -43.2 },
  );
  road(1.61, { x: -51.7, z: -42 }, { x: -49.7, z: -34 }, { x: -48.4, z: -28 }, { x: -43, z: -19 });
  road(1.4, fen, { x: -39, z: -36 }, { x: -42, z: -25 }, { x: -43, z: -19 });
  const cart = cartYard(fen, -0.2);
  for (const side of [-1, 1]) {
    drawing.beginPath();
    drawing.moveTo(cart.x, cart.z + side * 0.93);
    drawing.bezierCurveTo(-57, -44 + side, -59, -36 + side, -68, -34 + side);
    drawing.strokeStyle = '#710000';
    drawing.lineWidth = 0.38;
    drawing.stroke();
  }
  const pixels = new Uint8Array(drawing.getImageData(0, 0, 2048, 2048).data.buffer);
  for (let column = 0; column < 2048; column++) {
    const east = (column - 1024) / 2.5;
    const center = brook(east);
    const breadth = 0.87 + noise(east / 16, 51) * 1.05;
    const source = smooth((357 - Math.abs(east)) / 67);
    for (let row = 0; row < 2048; row++) {
      const index = (row * 2048 + column) * 4;
      const north = (row - 1024) / 2.5;
      const gap = Math.abs(north - center);
      if (pixels[index] > 0) {
        pixels[index + 1] *= 1 - smooth(pixels[index] / 35);
        const muster = smooth((52 - Math.hypot(Math.abs(east) - 248, north)) / 31);
        pixels[index] *= 1 - muster * (0.22 + 0.38 * noise(east * 0.33, north * 0.74));
      }
      pixels[index + 3] =
        Math.abs(east) > 8 && gap < 8 ? 255 * source * smooth(1 - gap / (breadth * 2.8)) : 0;
    }
  }
  const atlas = new DataTexture(pixels, 2048, 2048);
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.magFilter = LinearFilter;
  atlas.generateMipmaps = atlas.needsUpdate = true;
  atlas.anisotropy = 4;
  const lane = (east: number, north: number, onlyRoad = false) => {
    if (Math.max(Math.abs(east), Math.abs(north)) > 400) return 0;
    const index = (Math.floor(1024 + north * 2.5) * 2048 + Math.floor(1024 + east * 2.5)) * 4;
    return onlyRoad ? pixels[index] : Math.max(pixels[index], pixels[index + 1], pixels[index + 3]);
  };
  const litter = (east: number, north: number, radius: number, strength = 1) => {
    const centerX = Math.round(1024 + east * 2.5);
    const centerZ = Math.round(1024 + north * 2.5);
    const extent = Math.ceil(radius * 2.5);
    for (let row = -extent; row <= extent; row++) {
      for (let col = -extent; col <= extent; col++) {
        const weight = 1 - (row * row + col * col) / (extent * extent);
        if (weight <= 0 || centerX + col < 0 || centerX + col >= 2048) continue;
        const index = ((centerZ + row) * 2048 + centerX + col) * 4 + 2;
        pixels[index] = Math.min(255, pixels[index] + weight * weight * 169 * strength);
      }
    }
  };
  // Wear along both service passages beside Helena's kitchen.
  // Soil lives in blue. Leave the lane and field channels untouched so
  // this foot traffic cannot reseed trees or change mounted access.
  if (ctx.sim.year.household) {
    // The intake road and service court use raised stone strips. Stain the
    // shoulders underneath them so grass cannot end in a straight green seam.
    for (const u of [-214, -202.5]) {
      for (const side of [-1, 1]) {
        for (let v = -16; v < (u === -214 ? 133 : 0); v += 1.2) {
          const x = districtX + u + side * (2.3 + noise(u, v * 0.39) * 0.58);
          litter(x, districtZ + v, 0.92 + noise(v * 0.23, x) * 1.44, 0.35);
        }
      }
    }
    for (let u = -235; u <= -197; u += 1.1) {
      litter(districtX + u, districtZ - 2.65, 1 + noise(u, 7) * 1.68, 0.35);
      litter(districtX + u, districtZ + 2.65, 0.72 + noise(u, 16) * 1.34, 0.35);
    }
    for (const [x, z, radius] of [
      [-253.1, 6.5, 1.2],
      [-253.3, 7.3, 1.2],
      [-253.6, 8.1, 1.3],
      [-253.5, 8.8, 0.8],
      [-253.2, 9.5, 1.2],
      [-253.1, 10.2, 1.2],
      [-253.4, 11, 0.8],
      [-253.4, 11.7, 1.2],
      [-253.7, 12.6, 1.2],
      [-253.9, 13.4, 0.8],
      [-264.2, 5.8, 1.2],
      [-264.4, 6.8, 1.3],
      [-264.7, 7.7, 1.2],
      [-264.7, 8.5, 1.1],
      [-264.4, 9.6, 1.3],
      [-264.3, 10.6, 1.2],
      [-264.5, 11.5, 1.1],
      [-264.9, 12.4, 1.2],
      [-265.1, 13.3, 0.9],
      // Heavy wear around the market tubs at the two street corners.
      [-267.2, 6.6, 1.6],
      [-265.8, 6.3, 1.6],
      [-252.4, 5.9, 1.4],
      [-251, 6.1, 1.6],
      [-249.7, 6.1, 1.5],
    ])
      litter(x, z, radius);
    // Keep exposed earth tight against the two angled shop foundations.
    // The kitchen ends first, leaving grass beside the rear garden.
    for (let row = 0; row <= 11; row++) {
      const z = 6.4 + row * 0.6;
      litter(-251.21 + (z - 11) * 0.022, z, 1.3);
      litter(-266.28 - (z - 11) * 0.079, z, 1.2);
      if (z < 11) {
        litter(-255.4, z, 1.2);
        litter(-262.6, z, 1.1);
      }
    }
  }
  return { atlas, lane, litter };
}

function surface(ctx: FrontierContext, witness: Witness) {
  const lots = [...ctx.sim.year.seats, ...ctx.sim.year.villages!].map(metres).concat(windmills);
  const burials = ctx.sim.year.ashen?.barrows.map(metres) ?? [];
  const { geometry, columns, rows, floor, outside, heightAt } = valleyGrid(
    ctx.terrain.island,
    lots,
    burials,
  );
  const frozen = uniform(0);
  const breach = uniform(1000);
  witness.changed(() => {
    const { bridge, tick, land } = witness.info;
    closedFord.value = bridge && bridge.closes <= tick && bridge.opens > tick ? bridge.crossing : 0;
    frozen.value = tick >= 2 * span(ctx.sim.year) ? 1 : 0;
    const crack = land?.crack;
    breach.value = crack && tick >= crack.start && tick < crack.end ? crack.z * SCALE : 1000;
  });
  ctx.terrain.heightAt = (east, north) => {
    const bed = floor(east, north);
    if (outside(east, north)) return bed;
    if (closedFord.value * north <= 0 && Math.abs(east) < 19 && fordDistance(north) < 3.3)
      return Math.max(bed, deck(east));
    return frozen.value &&
      (fordDistance(north) <= 10 || Math.abs(north - breach.value) > (landRules.span * SCALE) / 2)
      ? Math.max(0, bed)
      : bed;
  };
  const depths = new Uint8Array(256 * 1024 * 4);
  for (let row = 0; row < 1024; row++) {
    for (let column = 0; column < 256; column++) {
      const bed = heightAt((column - 127.5) * 0.75, row - 511.5);
      const index = (row * 256 + column) * 4;
      depths[index] = Math.max(0, Math.min(255, 55 - bed * 181));
      depths[index + 1] = Math.max(0, Math.min(255, 128 - bed * 500));
      depths[index + 2] = Math.max(0, Math.min(255, 24 + bed * 32));
    }
  }
  const soundings = new DataTexture(depths, 256, 1024);
  soundings.magFilter = soundings.minFilter = LinearFilter;
  soundings.needsUpdate = true;
  return { geometry, soundings, frozen, breach, columns, rows };
}

export const swathBend = (travel: number, strip: number) =>
  Math.sin(travel * 4.7 + strip) * 0.88 + Math.sin(travel * 9.3) * 0.23;

// One baked sample. Mipmaps keep mortar lines quiet as the camera pulls back.
export async function loadMarketPaving(path = '/ardea/paving.jpg') {
  const map = await new TextureLoader().loadAsync(path).catch(() => undefined);
  if (map) {
    map.colorSpace = SRGBColorSpace;
    map.wrapS = map.wrapT = RepeatWrapping;
    map.anisotropy = 4;
  }
  return map;
}

function marketPavers() {
  const random = dice(3907);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#362c2a';
  g.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 16; row++) {
    const border = row === 0 || row === 15;
    const size = border ? 32 : 64;
    for (let col = 0; col < 512; col += size) {
      const x = col - (border ? 0 : (row % 2) * 32) + 1;
      const y = row * 32 + 1;
      const stone = border
        ? col % 64
          ? '#a85632'
          : '#d9b77d'
        : ['#997860', '#bf996a', '#b49a83', '#b07a59', '#94877c'][Math.floor(random() * 5)];
      const radius = 2 + random() * 5;
      for (const left of x < 0 ? [x, x + 512] : [x]) {
        g.beginPath();
        g.roundRect(left, y, size - 2, 30, radius);
        g.fillStyle = '#e4b981';
        g.fill();
        g.beginPath();
        g.roundRect(left, y + 2, size - 3, 28, radius);
        g.fillStyle = stone;
        g.fill();
      }
    }
  }
  const map = new CanvasTexture(canvas);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.anisotropy = 4;
  return texture(map);
}

function chaff() {
  const random = dice(2398);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const brush = canvas.getContext('2d')!;
  // Red/green hold individual stalks and their contact shade. Blue stores
  // the relief of clustered seed heads and pebbles around the clumps.
  brush.fillStyle = '#000080';
  brush.fillRect(0, 0, 384, 384);
  for (let clump = 0; clump < 49; clump++) {
    const east = 384 * random();
    const north = 384 * random();
    const angle = (random() - 0.49) * 2.8;
    brush.save();
    brush.translate(east, north);
    brush.rotate(angle);
    for (let piece = 0; piece < 13; piece++) {
      const x = (random() - 0.5) * 43;
      const y = (random() - 0.5) * 29;
      const w = 2 + random() * 6;
      brush.fillStyle = '#000016';
      brush.fillRect(x - 1, y + 1, w + 1, w * 0.66);
      brush.fillStyle = '#0000f2';
      brush.fillRect(x, y, w, w * 0.56);
    }
    brush.restore();
    for (let stalk = 0; stalk < 3; stalk++) {
      brush.save();
      brush.translate(east + random() * 26 - 13, north + random() * 28 - 14);
      brush.rotate(angle + random() * 0.8 - 0.4);
      const length = 10 + random() * 48;
      const bend = random() * 8 - 4;
      for (const shade of [true, false]) {
        brush.strokeStyle = shade ? '#00c000' : `rgb(${125 + random() * 130},0,0)`;
        brush.lineWidth = shade ? 3.7 : 1.9;
        brush.beginPath();
        brush.moveTo(-length * 0.6, 0);
        brush.lineTo(0, 0);
        brush.lineTo(length * 0.4, bend);
        brush.stroke();
        brush.translate(0, -1.2);
      }
      brush.restore();
    }
  }
  const map = new CanvasTexture(canvas);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.anisotropy = 4;
  return texture(map);
}

export function landscape(
  ctx: FrontierContext,
  witness: Witness,
  marketMap?: Texture,
  turf?: Texture,
) {
  const { atlas, lane, litter } = map(ctx);
  const { geometry, soundings, frozen, breach, columns, rows } = surface(ctx, witness);
  if (!ctx.terrain.island) ranges(ctx);
  const point = positionWorld.xz;
  const height = positionWorld.y;
  // A camera two metres above a mountain is still a street camera.
  const overhead = smoothstep(59, 256, cameraPosition.y.sub(height.max(0)));
  const fine = smoothstep(29, 112, positionWorld.distance(cameraPosition)).oneMinus();
  const broad = paint.sample(point.mul(0.0047));
  const brush = paint.sample(point.mul(vec2(0.027, 0.044)));
  const fleck = paint.sample(point.mul(0.31));
  const grain = brush.g.sub(0.5).add(fleck.r.sub(0.5).mul(0.77));
  const beaten = point.y.add(point.x.mul(0.156), 52.7, brush.r.sub(0.5).mul(2.5)).abs();
  const column = smoothstep(1.7, 8.8, beaten.add(grain.mul(3.6)))
    .oneMinus()
    .mul(smoothstep(-238, -208, point.x), smoothstep(-106, -74, point.x).oneMinus());
  const mask = texture(atlas, point.add(grain.mul(0.21)).div(819.2).add(0.5));
  const slope = point.add(broad.rg.mul(14), brush.rg.mul(1.3));
  const swath = paint.sample(vec2(slope.x.add(slope.y.mul(0.46)).mul(0.0032), slope.y.mul(0.0091)));
  const meadow = mix(
    color(0x366042),
    color(0xb4aa57),
    smoothstep(0.31, 0.81, broad.r.mul(0.49).add(swath.r.mul(0.48), brush.r.mul(0.16))),
  );
  const hollow = smoothstep(
    1.6,
    5.8,
    height.sub(point.x.abs().mul(0.028)).add(swath.g.sub(0.5).mul(6)),
  ).oneMinus();
  const pasture = mix(meadow, color(0x244a39), hollow.mul(0.84));
  const burn = swath.g.mul(0.46).add(broad.g.mul(0.55), brush.g.mul(0.13), grain.mul(0.078));
  const cinder = mix(
    color(0x382d26),
    color(0x989382),
    smoothstep(0.41, 0.8, brush.r.add(grain.mul(0.27))),
  );
  const fallow = mix(pasture, cinder, smoothstep(0.81, 0.99, burn).mul(0.76));
  const blooms = smoothstep(
    0.811,
    0.94,
    swath.r.mul(0.69).add(brush.g.mul(0.55), grain.mul(0.095)),
  );
  const petals = mix(color(0xdca244), color(0xe4dbc0), smoothstep(0.57, 0.84, broad.g));
  const heads = smoothstep(0.69, 0.96, fleck.g.add(fleck.b.mul(0.13)));
  const drifts = mix(fallow, petals, blooms.mul(heads.mul(0.27).add(0.028), harvest.oneMinus()));
  const crops = mix(color(0x453a25), color(0xc5a161), mask.g.add(grain.mul(0.23))).mul(
    brush.r.mul(0.49).add(0.74),
    harvest.mul(-0.12).add(1),
  );
  const litterBed = mix(color(0x302820), color(0x75603b), brush.r.mul(0.63).add(fleck.g.mul(0.42)));
  const soil = mix(
    mix(drifts, crops, smoothstep(0.03, 0.27, mask.g)),
    litterBed,
    smoothstep(0.05, 0.94, mask.b.add(grain.mul(0.41))),
  ).mul(mask.b.mul(-0.42).add(1));
  // Offset the repeating 1.15 m gravel stamp with the slower, world-locked brush.
  const dust = paint.sample(point.mul(0.87).add(brush.rg.mul(0.75)));
  const gravel = dust.r.add(dust.g.mul(0.61), fleck.g.mul(0.45));
  const chips = paint.sample(point.mul(0.24)).b;
  const track = mix(color(0x59402f), color(0xc2a379), smoothstep(0.51, 1.45, gravel)).mul(
    chips.mul(0.47).add(0.76),
  );
  const cut = mask.r.sub(0.67).add(dust.r.sub(0.5).mul(0.034), grain.mul(0.041));
  const highway = smoothstep(6, 14, point.y.add(point.x.mul(0.23)).abs().sub(52).abs())
    .oneMinus()
    .mul(smoothstep(73, 102, point.x.abs()));
  const riding = smoothstep(3, 12, cameraPosition.y.sub(height)).oneMinus();
  const trackDetail = fine.mul(smoothstep(174, 211, point.x.abs()).oneMinus().max(riding));
  const rut = smoothstep(0.012, 0.049, cut.abs())
    .oneMinus()
    .mul(brush.r.mul(0.49).add(0.55), highway, trackDetail);
  const verge = smoothstep(0.01, 0.21, mask.r).mul(smoothstep(0.2, 0.47, mask.r).oneMinus());
  const wetRut = rut.mul(smoothstep(0.28, 0.74, fleck.g), smoothstep(0.22, 0.61, brush.g));
  const worn = mix(track, color(0x353836), wetRut).mul(
    rut.mul(-0.49).add(0.96, smoothstep(0.022, 0.063, cut).mul(0.12, highway, trackDetail)),
    brush.g.mul(0.46).add(0.81),
    dust.b.mul(0.32).add(0.84),
  );
  const comb = paint.sample(point.mul(vec2(0.37, 1.2)).add(fleck.rg.mul(0.05))).g;
  const scatter = chaff().sample(point.mul(0.35).add(brush.rg.mul(0.29)));
  const relief = scatter.b.sub(0.5).mul(0.92).add(scatter.r.mul(1.3), scatter.g.mul(-0.26));
  const flecks = relief.mul(fine, smoothstep(0.24, 0.7, fleck.r));
  const straw = scatter.rg.mul(
    smoothstep(0.7, 0.79, mask.r),
    highway,
    fine,
    smoothstep(0.23, 0.61, fleck.r),
  );
  const felt = mix(soil, track, column.mul(brush.g.mul(0.48).add(0.37))).mul(
    comb.mul(0.58).add(0.72, flecks),
  );
  const apron = vec2(
    point.x.abs().sub(259).mul(0.27),
    point.y.add(point.x.sign().mul(-1.1)),
  ).length();
  const gate = smoothstep(3.8, 10.7, apron.add(grain.mul(4), brush.g.mul(1.7))).oneMinus();
  const approach = point.x.abs().sub(18);
  const crossing = point.y.abs().sub(70).abs();
  const fan = smoothstep(2.6, 4.4, crossing.add(grain.mul(1.42)).sub(approach.mul(0.16)))
    .oneMinus()
    .mul(smoothstep(-5, -1, approach), smoothstep(4, 18, approach).oneMinus());
  const wheels = smoothstep(0.1, 0.42, crossing.sub(1.14).add(grain.mul(0.32)).abs()).oneMinus();
  const paving = mix(track, color(0xd0bfa0), brush.r.mul(0.77).add(0.19)).mul(
    wheels.mul(fine, -0.45).add(1),
    dust.g.mul(0.45).add(0.81),
  );
  const path = mix(
    felt,
    mix(worn.mul(straw.g.mul(-0.91).add(1)), color(0xffce70), straw.r),
    smoothstep(0.07, 0.66, mask.r.add(grain.mul(0.18)))
      .mul(0.91)
      .max(gate.mul(0.86)),
  ).mul(mask.b.mul(-0.22).add(1), verge.mul(-0.12, fine).add(1));
  const plaza = point.add(vec2(255, 0));
  // Carry the worn kitchen paving through the checkpoint. Keep the west edge and UVs fixed.
  const boulevard = smoothstep(33, 39, plaza.x.sub(14).abs())
    .oneMinus()
    .mul(smoothstep(5.5, 7.1, plaza.y.abs().add(grain)).oneMinus());
  // The loading apron reuses the street paving, with the dirtier border stones.
  const court = point.sub(vec2(-228.5, 15.5)).abs();
  // The two passages beside Helena's kitchen open onto the same stones
  // as the market. Keep the centre worn and let earth cover the outer courses.
  const passage = plaza.x.add(4).abs().sub(5.65).abs().max(plaza.y.sub(8.6).abs().sub(3.65));
  const pavingMask = ctx.sim.year.household
    ? boulevard
        .max(smoothstep(0.72, 1.72, passage.add(grain.mul(0.36))).oneMinus())
        .max(smoothstep(1.65, 2.8, court.x.sub(3.5).max(court.y).add(grain.mul(0.53))).oneMinus())
    : boulevard;
  const market = pavingMask.mul(
    smoothstep(40, 105, positionWorld.distance(cameraPosition)).oneMinus(),
  );
  const stoneUV = plaza.add(fleck.rg.mul(0.055), brush.rg.mul(0.28));
  // The photograph already decodes to linear light. Only the canvas fallback needs correction.
  const baseStone = marketMap
    ? texture(marketMap, stoneUV.div(2.45)).rgb
    : marketPavers().sample(stoneUV.div(6).add(0.5)).rgb.pow(2);
  // Sun-facing edges catch light on the same stones in Vera and the outer towns.
  // Sample across a joint in metres and let mip filtering remove distant relief.
  const bevel = sunward.xz.mul(0.023);
  const slabs = marketMap
    ? baseStone.mul(
        texture(marketMap, stoneUV.sub(bevel).div(2.45))
          .g.sub(texture(marketMap, stoneUV.add(bevel).div(2.45)).g)
          .mul(1.42)
          .clamp(-0.23, 0.2)
          .mul(fine)
          .add(1),
      )
    : baseStone;
  // Broken shoulders collect dirt while wagon wheels wear the centre stones clean.
  // All variation uses existing world-space samples, including the fade to distant roads.
  const marketEdge = smoothstep(2.4, 5.8, plaza.y.abs().add(grain.mul(1.4)));
  const wheelLine = plaza.y.add(brush.r.sub(0.5).mul(0.85)).abs().sub(0.94).abs();
  const polish = smoothstep(0.07, 0.36, wheelLine).oneMinus().mul(fine, fleck.g);
  const grime = marketEdge.mul(smoothstep(0.18, 0.8, brush.g.add(dust.r.sub(0.5).mul(0.6))));
  const cobbles = slabs.mul(
    brush.g.mul(0.42).add(0.72),
    dust.g.mul(0.32).add(0.83),
    grime.mul(-0.36).add(1, polish.mul(0.21)),
  );
  // Contact shade follows the kitchen foundation and the projecting oven.
  const wallDistance = plaza.x.add(4).abs().sub(3.6).max(plaza.y.sub(8.5).abs().sub(2.45));
  const ovenDistance = plaza.x.add(4.6).abs().sub(1.8).max(plaza.y.sub(6).abs().sub(1));
  // The broad house overlooking the checkpoint sits at (-228, 10), yaw 3.28.
  // Include the foundation lip (0.21m) in the same footprint as the mesh.
  const crossingHouse = plaza.sub(vec2(27, 10));
  const crossingDistance = crossingHouse.x
    .mul(0.9904)
    .add(crossingHouse.y.mul(0.138))
    .abs()
    .sub(5.21)
    .max(crossingHouse.y.mul(0.9904).sub(crossingHouse.x.mul(0.138)).abs().sub(3.71));
  const contact = smoothstep(0, 0.95, wallDistance.min(ovenDistance).min(crossingDistance))
    .mul(0.53)
    .add(0.47);
  // Helena's street. Reuse the filtered photograph for cool recessed mortar and
  // sun-worn crowns. Keep the loading yard, outer roads and canvas fallback intact.
  let kitchenStone = cobbles;
  let footings = contact;
  let apronShadow: Node<'float'> | undefined;
  if (marketMap && ctx.sim.year.household) {
    const kitchen = smoothstep(5, 10, plaza.x.add(2).abs()).oneMinus().mul(fine);
    const crown = smoothstep(0.075, 0.2, baseStone.g);
    const wear = mix(vec3(0.51, 0.57, 0.64), vec3(1.13, 1.07, 0.98), crown);
    // Open limestone through the centre. Under the eaves, cool sky fills
    // the worn shoulders except where the projecting oven reflects ochre.
    const forecourt = kitchen.mul(smoothstep(5.8, 7.2, plaza.y.abs()).oneMinus());
    const shoulder = smoothstep(1.25, 4.65, plaza.y.abs().add(grain.mul(1.4)));
    const shelter = smoothstep(
      0.15,
      3.85,
      wallDistance.min(ovenDistance).add(grain.mul(1.6), fleck.g.sub(0.5)),
    )
      .oneMinus()
      .max(shoulder.mul(0.92));
    const openStone = mix(vec3(1.07, 1.05, 1.01), vec3(0.29, 0.4, 0.54), shelter);
    const mouth = plaza.sub(vec2(-3.39, 5.1));
    const returnLight = smoothstep(0.2, 3.6, mouth.dot(mouth)).oneMinus();
    const thresholdStone = mix(openStone, vec3(1.18, 0.78, 0.47), returnLight);
    kitchenStone = cobbles.mul(
      mix(vec3(1), wear, kitchen),
      mix(vec3(1), thresholdStone, forecourt),
    );
    // Traffic polishes the raised centres of stones. Recesses collect dark silt
    // and broken strips of sky in the gutters beneath the eaves.
    const gutter = plaza.y.abs().sub(3.98).abs();
    const drain = smoothstep(0.1, 0.63, gutter.add(grain.mul(0.39))).oneMinus();
    const damp = smoothstep(0.46, 0.68, brush.g.add(fleck.r.mul(0.24), dust.r.mul(0.09))).mul(
      drain.max(shoulder.mul(0.44)),
      fine,
    );
    const low = smoothstep(0.045, 0.21, baseStone.g).oneMinus();
    const sheen = cameraPosition.sub(positionWorld).normalize().y.abs().oneMinus().pow2();
    const pool = smoothstep(0.36, 0.74, damp.add(low.mul(0.26))).mul(damp);
    kitchenStone = kitchenStone
      .mul(
        vec3(1).sub(vec3(0.68, 0.53, 0.41).mul(damp)),
        low.mul(-0.48, fine).add(1, polish.mul(0.38), crown.mul(fine, 0.09)),
      )
      .add(vec3(0.13, 0.2, 0.27).mul(pool, sheen, low.add(0.19)));
    apronShadow = boulevard.mul(fine, 0.58);
    // Distance from the bottom tread and the iron-bound chest. Round each
    // corner inside its footprint so the shade fades around the ends.
    const tread = plaza.sub(vec2(-1.515, 5.39)).abs().sub(vec2(0.65, 0.2)).max(0).length();
    const chest = plaza.sub(vec2(-0.16, 5.19)).abs().sub(vec2(0.47, 0.24)).max(0).length();
    const shade = smoothstep(0.07, 0.46, tread.min(chest)).oneMinus();
    footings = contact.mul(shade.mul(-0.52).add(1));
  }
  const street = mix(
    path,
    kitchenStone,
    market.mul(smoothstep(0.12, 0.73, fleck.g).mul(0.18).add(0.81).sub(grime.mul(0.26))),
  ).mul(footings, flecks.mul(market, marketEdge).add(1));
  const cliff = smoothstep(0.08, 0.43, normalWorld.y.oneMinus().add(brush.r.mul(0.16))).max(
    smoothstep(26, 90, height),
  );
  // Broken beds follow elevation, not screen space. Interrupt long courses
  // with broad folds so adjacent faces share strata without zebra stripes.
  const bedding = height
    .mul(0.34)
    .add(
      point.x.mul(0.056),
      point.y.mul(0.022),
      broad.r.mul(3.8),
      brush.r.mul(0.64),
      grain.mul(0.19),
    )
    .fract();
  const joint = smoothstep(0.035, 0.29, bedding).mul(smoothstep(0.79, 1, bedding).oneMinus());
  const fault = smoothstep(0.24, 0.72, brush.g.add(dust.r.mul(0.33)));
  const strata = mix(
    color(0x36383e),
    color(0x968b7b),
    broad.g.mul(0.66).add(grain.mul(0.36), brush.r.mul(0.2)),
  );
  const outcrop = strata.mul(
    mix(vec3(1), vec3(joint.mul(0.42).add(0.76)), fault.mul(overhead.oneMinus())),
  );
  const stone = mix(
    mix(street, outcrop, cliff.max(smoothstep(0.18, 1.6, height).oneMinus())),
    paving,
    fan,
  );
  const snow = smoothstep(
    101,
    168,
    height.add(broad.r.mul(58), grain.mul(32), winter.mul(186)),
  ).mul(smoothstep(0.45, 0.96, normalWorld.y), mask.r.mul(-0.81).add(1));
  const light = paint
    .sample(point.mul(0.002).add(clock.mul(0.00068)))
    .r.mul(0.72)
    .add(0.62);
  const lip = smoothstep(0.001, 0.011, cut.add(0.007).abs()).oneMinus();
  const glisten = wetRut
    .mul(smoothstep(0.31, 0.71, dust.g))
    .add(lip.mul(highway, trackDetail, smoothstep(0.53, 0.75, dust.r.add(fleck.g.mul(0.18))), 3.7));
  const rain = wetness(point.y.add(grain.mul(4.1)));
  const silver = vec3(0.19, 0.32, 0.51).mul(
    rain.max(nightfall),
    mask.r,
    glisten.add(0.19),
    dust.g.pow2(),
    normalWorld.y.abs(),
  );
  const land = Object.assign(new MeshLambertNodeMaterial(), {
    receivedShadowNode: (shadow: Node<'vec3'>) => {
      // Deepen filtered contact only where a moving shadow already falls.
      // Leave both ends of the visibility range and the RTS fade alone.
      const local = apronShadow ? mix(shadow, shadow.mul(shadow), apronShadow) : shadow;
      return mix(local, vec3(1), overhead.mul(0.71));
    },
    emissiveNode: vec3(0.23, 0.24, 0.25)
      .mul(
        glisten,
        positionWorld.sub(cameraPosition).normalize().y.abs().oneMinus().pow(3),
        smoothstep(6, 29, positionWorld.distance(cameraPosition)).oneMinus(),
      )
      .add(illumination().mul(glisten.add(mask.a.mul(0.32))), silver),
  });
  const wet = mask.a.mul(smoothstep(0.2, 0.57, mask.r).mul(-0.21).add(1));
  const runnel = paint.sample(
    point.mul(vec2(0.11, 0.31)).add(vec2(clock.mul(point.x.sign(), 0.079), 0)),
  );
  const shingle = mix(
    color(0x403c32),
    color(0x95856c),
    smoothstep(0.39, 0.92, dust.g.add(grain.mul(0.46))),
  );
  const current = mix(shingle, color(0x627976), runnel.g.mul(0.62)).add(
    smoothstep(0.81, 0.98, runnel.g).mul(0.24),
  );
  const banks = mix(stone, shingle, smoothstep(0.15, 0.61, wet).mul(mask.r.mul(-0.81).add(1)));
  const ground = mix(
    banks,
    current,
    smoothstep(0.58, 0.78, wet.add(grain.mul(0.28))).mul(mask.r.mul(-0.48).add(1)),
  );
  const broadRoad = smoothstep(0.039, 0.53, mask.r.add(grain.mul(0.066))).max(gate);
  const highland = mix(soil, color(0xd5b681), broadRoad.mul(0.79)).mul(mask.b.mul(-0.31).add(1));
  const quietLand = mix(
    ground,
    highland,
    overhead.mul(cliff.oneMinus(), fan.oneMinus(), smoothstep(0.7, 2, height), 0.71),
  );
  land.colorNode = mix(quietLand, color(0xd4dbde), snow).mul(
    grain.mul(0.64, overhead.mul(-0.8).add(1)).add(0.96),
    light,
    smoothstep(-0.32, 0.78, height).mul(0.69).add(0.31),
    rain.mul(-0.63).add(1),
  );
  if (ctx.terrain.island) {
    const distance = attribute<'float'>('laneDistance', 'float');
    // Keep an unbroken stone core, then earth and broken grass at the margins.
    // The same world-space offset keeps paving inside the dirt shoulder.
    const edge = distance.add(
      grain.mul(1.25).add(brush.r.sub(0.5).mul(0.88), dust.r.sub(0.5).mul(0.46)).clamp(-0.72, 0.72),
    );
    const pathMask = smoothstep(1.95, 4.15, edge).oneMinus();
    const outside = smoothstep(0, 26, point.x.abs().sub(302).max(point.y.abs().sub(165))).max(
      // The island approach crosses the market. Keep its dirt overlay off the stone street.
      pathMask.mul(market.oneMinus()),
    );
    // Let the lane distance draw the two wheel paths. A short repeating gravel
    // stamp reads as rows of footprints when the road bends across the texture.
    const groove = distance.sub(1.08).add(brush.r.sub(0.5).mul(0.35), grain.mul(0.13)).abs();
    const wear = smoothstep(0.07, 0.39, groove)
      .oneMinus()
      .mul(smoothstep(0.19, 0.68, brush.g.add(fleck.r.sub(0.5).mul(0.34))), fine);
    const wornTrack = mix(color(0x896248), color(0xc5a67c), brush.r.mul(0.65).add(0.23)).mul(
      dust.b.mul(0.48).add(0.76),
      fleck.r.mul(0.31).add(0.86),
      wear.mul(-0.39).add(1),
    );
    const rock = smoothstep(0.08, 0.35, normalWorld.y.oneMinus().add(brush.g.mul(0.1)));
    const dryTips = smoothstep(0.6, 0.87, fleck.g.add(dust.r.sub(0.5).mul(0.45)));
    // Break up the wide pasture between lanes. Reuse the wind-swept field
    // noise so the same patches survive zoom and tile changes.
    const tuft = smoothstep(0.41, 0.68, brush.g.mul(0.58).add(swath.r.mul(0.42), grain.mul(0.12)));
    const verge = mix(meadow, color(0x476130), tuft.mul(0.52));
    const grass = mix(verge, color(0xca9b4c), dryTips.mul(0.28, fine)).mul(
      dust.r.mul(0.55).add(0.69),
      fleck.g.mul(0.57).add(0.75),
      brush.b.mul(0.56).add(0.75),
    );
    const region = point.mul(compression);
    const dry = smoothstep(
      0.2,
      0.8,
      region.x
        .sub(3700)
        .div(1500)
        .clamp()
        .mul(region.y.add(1100).div(1100).clamp())
        .add(grain.mul(0.12)),
    );
    const west = region.x.negate().sub(2200).div(3200).clamp();
    const pasture = mix(grass, grass.mul(color(0xb9eee2)), west);
    const marsh = smoothstep(2200, 3000, region.x.negate()).mul(
      smoothstep(1400, 1940, region.y),
      smoothstep(4, 18, height).oneMinus(),
    );
    const ripple = point.x
      .mul(5.2)
      .add(point.y.mul(1.7), broad.g.mul(31), brush.r.mul(3))
      .sin()
      .mul(0.045, smoothstep(7, 34, positionWorld.distance(cameraPosition)).oneMinus());
    const dune = mix(
      color(0xb77a43),
      color(0xf6d69d),
      broad.g.mul(0.55).add(brush.r.mul(0.38), grain.mul(0.24), ripple),
    ).mul(dust.g.mul(0.35).add(0.86));
    const peat = mix(color(0x494333), color(0x748444), brush.r.mul(0.72).add(grain.mul(0.4)));
    const wetGround = smoothstep(
      0.31,
      0.59,
      brush.r.mul(0.47).add(broad.g.mul(0.44), grain.mul(0.12)),
    ).mul(smoothstep(1, 6, height).oneMinus());
    const seep = mix(peat, color(0x334847), wetGround.mul(0.68));
    const leeward = smoothstep(
      0.44,
      0.75,
      broad.r.mul(0.54).add(brush.r.mul(0.29), swath.g.mul(0.23)),
    );
    const drifts = mix(dune, dune.mul(color(0xd7b799)), leeward.mul(0.71));
    const regional = mix(mix(pasture, seep, marsh), drifts, dry);
    const wash = height.add(grain.mul(0.24), broad.r.mul(0.13));
    // A damp tide line and scattered shingle follow the actual shoreline.
    const strand = mix(color(0x745339), shingle, tuft.mul(0.65));
    const beach = mix(strand, color(0xe3cb94), smoothstep(0.12, 1.14, wash)).mul(
      dust.r.mul(0.43).add(0.77),
    );
    const sand = mix(mix(beach, peat, marsh), regional, smoothstep(0.65, 3.6, height.add(grain)));
    // Fade to unpaved roads at the outskirts.
    const paved = attribute<'float'>('townPaving', 'float').mul(
      smoothstep(1.6, 2.87, edge).oneMinus(),
      smoothstep(56, 145, positionWorld.distance(cameraPosition)).oneMinus(),
    );
    // Extend the kitchen stone into towns. Sand drifts across dry lanes,
    // while damp western paving darkens along the edges of the road.
    // Deepen mortar joints using the existing stone value so the setts still
    // read in the overhead view without introducing a second pattern.
    const localStone = slabs.mul(
      mix(color(0xc3d2cc), color(0xffdfb3), dry),
      slabs.g.mul(2.1).add(0.43),
      dust.g.mul(0.28).add(0.9),
    );
    const shoulder = smoothstep(0.96, 3.4, edge);
    const lane = mix(
      wornTrack.mul(chips.mul(0.62).add(0.72)),
      localStone,
      paved.mul(shoulder.mul(-0.27).add(0.99)),
    );
    const exposedRidge = smoothstep(152, 215, height).mul(
      smoothstep(0.032, 0.21, normalWorld.y.oneMinus().add(grain.mul(0.13))),
    );
    const field = mix(mix(sand, outcrop, rock.max(exposedRidge)), lane, pathMask).mul(
      flecks.mul(shoulder, rock.oneMinus(), smoothstep(0.4, 1.6, height)).add(1),
    );
    const white = smoothstep(216, 288, height.add(broad.r.mul(38), winter.mul(288))).mul(
      smoothstep(0.49, 0.9, normalWorld.y),
      exposedRidge.mul(fault, joint.mul(-0.59).add(0.97)).oneMinus(),
      pathMask.mul(-0.63).add(1),
    );
    land.colorNode = mix(
      land.colorNode,
      mix(
        field,
        mix(
          color(0x9cabbc),
          color(0xe3e3df),
          brush.r.mul(0.34).add(broad.g.mul(0.65), grain.mul(0.18)),
        ),
        white,
      ).mul(light, grain.mul(0.63).add(0.97), rain.mul(-0.57).add(1)),
      outside,
    );
    stream(ctx, land);
  }
  if (turf) {
    // World scale stays fixed across the flyover, street and tactical cameras.
    // One bundled rocky meadow supplies gravel relief as well as living turf.
    const river = smoothstep(30, 48, point.x.abs())
      .oneMinus()
      .mul(smoothstep(45, 76, point.y.add(70).abs()).oneMinus());
    // Use the same metre scale on streamed cells and the central mesh.
    // Keep the finish on the soil, out of snow, submerged beds and roads.
    const local = smoothstep(41, 132, positionWorld.distance(cameraPosition))
      .oneMinus()
      .mul(overhead.oneMinus(), snow.oneMinus(), smoothstep(-0.18, 0.34, height));
    const uv = point.add(brush.rg.mul(0.71)).div(11);
    const turfMap = texture(turf, uv);
    const sod = turfMap.rgb;
    const groundCover = ctx.terrain.island
      ? smoothstep(1.56, 3.9, attribute<'float'>('laneDistance', 'float').add(grain))
      : float(1);
    const exposed = groundCover.mul(market.oneMinus());
    if (ctx.quality === 'high') {
      land.normalNode = bumpMap(turfMap, local.mul(exposed, 0.76));
    }
    const chip = texture(turf, vec2(point.y, point.x.negate()).div(3.75)).g;
    const grit = sod.g.mul(3.6).add(chip.mul(1.62)).clamp(0.25, 1.86);
    const dampBank = smoothstep(0.1, 2.65, height.add(grain.mul(1.6)))
      .oneMinus()
      .mul(river);
    const verge = smoothstep(0.2, 0.67, mask.r.add(grain.mul(0.38))).oneMinus();
    const moss = verge.mul(
      exposed,
      smoothstep(0.4, 0.68, broad.g.add(grain.mul(0.42), sod.g.mul(0.43))),
    );
    const mottled = mix(vec3(grit), sod.mul(vec3(4.4, 5.2, 4.8)).add(0.11), moss.mul(0.65));
    const finish = mix(
      vec3(1),
      mottled,
      local.mul(market.oneMinus(), exposed.mul(0.55).add(0.28)),
    ).mul(vec3(1).sub(vec3(0.64, 0.53, 0.43).mul(dampBank, local)));
    land.colorNode = land.colorNode.mul(finish);
  }
  const valley = new Mesh(geometry, land);
  const spread = (value: number) =>
    (value & 1) | ((value & 2) << 1) | ((value & 4) << 2) | ((value & 8) << 3);
  bands(
    valley,
    256,
    (vertex) =>
      spread(Math.floor(((vertex % columns) * 16) / columns)) +
      2 * spread(Math.floor((vertex * 16) / (columns * rows))),
  );
  valley.receiveShadow = true;
  ctx.scene.add(valley);

  const bed = texture(soundings, point.div(vec2(192, 1024)).add(0.5));
  const depth = smoothstep(0.21, 0.94, bed.r);
  const groundView = uniform(1);
  ctx.frame(() => {
    groundView.value = ctx.mode === 'table' ? 0 : 1;
  });
  const swell = clock.mul(0.34).sub(0.74).sin().mul(0.5).add(0.5);
  const bankWash = smoothstep(0.46, 0.94, bed.g).oneMinus();
  const downstream = point.y.sub(clock.mul(flood.mul(2.48).add(1.21)));
  const meander = paint.sample(vec2(point.x.mul(0.016), downstream.mul(0.007)));
  const eddy = meander.rg.sub(0.5).mul(vec2(2.84, 1.24));
  const course = vec2(point.x, downstream).add(eddy, vec2(swell.mul(0.23), swell.mul(0.71)));
  const drift = clock.mul(0.031);
  const waves = paint.sample(course.mul(vec2(0.057, 0.093)).add(vec2(drift.mul(0.1), drift)));
  const ripples = paint.sample(
    course.mul(vec2(0.127, 0.31)).add(waves.rg.mul(0.066), vec2(drift.mul(0.42), drift)),
  );
  const crest = waves.g.add(ripples.r.mul(0.72)).sub(0.85);
  const view = positionWorld.sub(cameraPosition).normalize();
  const sparkle = view.xz.normalize().dot(sunward.xz.normalize()).max(0).pow(21);
  const reflection = view.y.abs().oneMinus().pow(4);
  const ford = smoothstep(7, 16, point.y.abs().sub(70).abs()).oneMinus();
  const chop = paint.sample(course.mul(vec2(0.28, 0.54)).add(ripples.rg.mul(0.055))).g;
  const wake = paint.sample(course.mul(vec2(0.154, 0.032)).add(waves.rg.mul(0.09)));
  const turbulence = crest.add(chop.sub(0.5).mul(0.42), wake.r.sub(0.5).mul(0.37));
  // A short wind wave crossing the current. Measure its signed slope rather than
  // treating a high point on the wave as a tilted mirror.
  const windUV = point
    .mul(vec2(0.17, 0.72))
    .add(point.x.mul(0.14), waves.rg.mul(0.09), vec2(clock.mul(0.037), clock.mul(-0.23)));
  const harbor =
    ctx.terrain.island && ctx.sim.year.household
      ? smoothstep(44, 74, point.y.add(70).abs()).oneMinus()
      : float(0);
  const waveSlope = paint
    .sample(windUV)
    .r.sub(paint.sample(windUV.add(vec2(0, 0.029))).r)
    .mul(0.44, harbor, smoothstep(35, 96, cameraPosition.distance(positionWorld)).oneMinus())
    .add(turbulence.mul(harbor.mul(-0.06).add(0.22)));
  const reflected = view.y.abs().add(waveSlope).clamp(0.003, 1);
  const grazing = view.y.abs().add(waveSlope.mul(0.24)).clamp().oneMinus().pow(5);
  const crestLight = waveSlope.div(waveSlope.abs().add(0.021)).mul(0.42, harbor).add(1);
  const offset = point.y.sign().mul(70).sub(point.y);
  const travel = offset.sub(view.z.sign().mul(3.3)).div(view.z.abs().max(0.01)).mul(view.z.sign());
  const reflectedX = point.x.add(
    travel.mul(
      view.x.add(
        mix(turbulence.mul(0.09), waveSlope.mul(view.z, view.y.abs().mul(0.54).add(0.194)), harbor),
      ),
    ),
  );
  const bounce = reflectedX.abs();
  const under = smoothstep(2.9, 4.8, offset.abs()).oneMinus();
  const open = smoothstep(0, 1, closedFord.mul(point.y)).oneMinus();
  // Intersect the bent ray with the three openings, parapet and projecting piers.
  // The back of each arch remains in shade even where the sky shows through.
  const archHeight = bounce
    .lessThan(7)
    .select(bounce.pow2().mul(-0.05).add(1.57), bounce.sub(11).pow2().mul(-0.119).add(1.02));
  const hitY = travel.mul(reflected);
  const archShade = smoothstep(-0.16, 0.13, hitY.sub(archHeight)).mul(0.57).add(0.43);
  const mirrored = smoothstep(
    mix(2.84, 3.16, harbor),
    mix(3.31, 3.48, harbor),
    hitY.add(bounce.pow2().mul(0.005)),
  )
    .oneMinus()
    .mul(smoothstep(0, 0.05, travel), smoothstep(16, 19, bounce).oneMinus())
    .mul(mix(1, archShade, harbor))
    .max(under)
    .mul(open);
  const surfaceColor = mix(
    mix(
      mix(vec3(0.015, 0.026, 0.024), vec3(0.004, 0.016, 0.029), depth),
      vec3(0.17, 0.225, 0.26),
      reflected.mul(-6).exp().add(turbulence.mul(0.13)).mul(meander.g.mul(0.33).add(0.71)),
    ),
    mix(
      mix(vec3(0.042, 0.063, 0.041), vec3(0.009, 0.043, 0.051), depth),
      mix(vec3(0.21, 0.36, 0.48), vec3(0.62, 0.56, 0.43), grazing),
      grazing.mul(0.554).add(0.078).mul(meander.g.mul(0.32).add(0.8)),
    ).mul(crestLight),
    harbor,
  );
  const glints = smoothstep(0.36, 0.63, turbulence).mul(
    sparkle,
    reflection.mul(1.91).add(0.08),
    meander.r.pow2().mul(2.3),
  );
  const shoal = paint.sample(course.mul(vec2(0.021, 0.008)));
  const coal = smoothstep(0.61, 1.04, shoal.g.add(waves.r.mul(0.25))).pow2();
  const veins = waves.r
    .pow(5)
    .mul(wake.g.mul(1.8))
    .add(coal.mul(0.57))
    .mul(ford.mul(0.67).add(0.33));
  const thread = point.x.add(shoal.r.sub(0.5).mul(8), waves.r.mul(1.6)).abs();
  const ember = vec3(1, 0.136, 0.009).mul(
    dusk,
    veins,
    ford.mul(2.7).add(0.34),
    smoothstep(0.6, 11, thread).mul(-0.87).add(1),
  );
  const lamps = bounce.sub(7).abs().min(bounce.sub(16).abs());
  const streaks = lamps
    .mul(-2.8)
    .exp()
    .mul(
      lit(reflectedX, point.y),
      smoothstep(0.32, 0.69, view.y.abs()).oneMinus(),
      smoothstep(0, 0.5, travel),
      smoothstep(3, 5, reflected.mul(travel)),
      smoothstep(6, 11, reflected.mul(travel)).oneMinus(),
    );
  const water = new MeshBasicNodeMaterial();
  water.positionNode = positionGeometry.add(vec3(0, flood.mul(0.72), 0));
  const across = point.x.abs().sub(7).abs();
  const pier = vec2(across, offset.abs().sub(3.38)).length();
  const lace = smoothstep(0.8, 1.24, wake.g.mul(0.65).add(chop.mul(0.56), ripples.r.mul(0.31)));
  const collar = smoothstep(1.06, 2.21, pier.add(waves.r.sub(0.5))).oneMinus();
  const trail = offset.negate().sub(3.38);
  const length = point.x.sign().mul(point.y.sign(), 4.1).add(9, wake.r.mul(4));
  const shear = point.x.add(trail.mul(point.y.sign(), 0.12), eddy.x.mul(0.74)).abs().sub(7).abs();
  const braid = shear.sub(trail.mul(0.16)).sub(0.96).add(eddy.y.mul(0.76)).abs();
  const bowWave = across
    .sub(offset.sub(4.97).abs().mul(0.61))
    .add(ripples.r.mul(0.47))
    .abs()
    .mul(-2.4)
    .exp()
    .mul(smoothstep(0.7, 2.63, offset.sub(4.2).abs()).oneMinus());
  const bow = smoothstep(0.04, 1.12, braid)
    .oneMinus()
    .mul(
      smoothstep(0, 1, trail),
      smoothstep(2, length, trail).oneMinus(),
      smoothstep(0.23, 0.58, wake.g),
    );
  const shearZone = collar.add(bow, bowWave).mul(open).min(1);
  const toHead = vec2(479, 336).sub(point);
  const facing = vec2(0.75, 0.66);
  const reach = toHead.dot(facing).div(view.xz.dot(facing).max(0.05));
  const warp = turbulence.mul(shearZone.mul(82).add(18));
  const width = view.xz.mul(reach).sub(toHead).dot(vec2(-0.66, 0.75)).add(warp, eddy.x.mul(1.8));
  const level = view.y.negate().mul(reach, swell.mul(0.085).add(0.974)).sub(213).add(warp.mul(1.8));
  const nod = smoothstep(0.12, 0.98, swell).mul(0.32);
  const likeness = drowned.sample(
    vec2(
      width.mul(nod.cos()).sub(level.mul(nod.sin())),
      level.mul(nod.cos()).add(width.mul(nod.sin())),
    )
      .div(151)
      .add(0.5),
  );
  const quiet = smoothstep(0.21, 0.55, turbulence.abs())
    .oneMinus()
    .mul(
      groundView,
      smoothstep(18, 61, cameraPosition.y).oneMinus(),
      shearZone.oneMinus(),
      smoothstep(0.5, 0.8, view.xz.dot(facing)),
      smoothstep(1, 4, pier),
    );
  const shoulder = vec2(width.sub(53).div(76), level.add(73).div(51)).length();
  const mantle = smoothstep(0.88, 1.06, shoulder)
    .oneMinus()
    .mul(smoothstep(-126, -51, level), 0.91);
  const image = vec3(0.005, 0.011, 0.02).add(
    vec3(0.29, 0.142, 0.047).mul(likeness.r, waves.r.add(0.12), smoothstep(0.19, 0.65, chop)),
  );
  const brow = smoothstep(
    0.68,
    1.16,
    vec2(width.div(37), level.add(12).div(50)).length(),
  ).oneMinus();
  const ghost = likeness.a.max(mantle).max(brow).mul(quiet);
  const shoreRay = (distance: number) => {
    const probe = point.add(view.xz.mul(distance), eddy.mul(0.47), turbulence.mul(0.72));
    const earth = texture(soundings, probe.div(vec2(192, 1024)).add(0.5))
      .b.mul(7.97)
      .sub(0.75);
    return smoothstep(-0.49, 0.84, earth.sub(reflected.mul(distance)));
  };
  const bankShadow = shoreRay(2.8).max(shoreRay(7)).max(shoreRay(15)).mul(groundView);
  const shelf = smoothstep(0.12, 0.89, depth.add(turbulence.mul(0.28)))
    .oneMinus()
    .mul(ford.mul(-0.76).add(1));
  const drownedStone = mix(
    vec3(0.009, 0.016, 0.019),
    vec3(0.035, 0.039, 0.04),
    smoothstep(0.49, 0.81, dust.g.add(fleck.r.mul(0.21), turbulence.mul(0.21))),
  );
  const foam = vec3(0.51, 0.66, 0.73).mul(
    lace,
    bankWash.mul(meander.r.pow(3), 0.18).add(collar.add(bow, bowWave).mul(open, 1.39)).min(1),
  );
  const waveColor = surfaceColor.add(
    vec3(1, 0.62, 0.28).mul(glints),
    smoothstep(0.47, 0.67, turbulence).mul(ford, 0.088),
  );
  const iceGrain = paint.sample(point.mul(vec2(0.028, 0.01)));
  const vein = point.x.add(point.y.mul(0.087).sin().mul(3.7), iceGrain.r.sub(0.5).mul(6));
  const split = smoothstep(0.015, 0.1, vein.add(point.y.mul(0.63)).mul(0.39).sin().abs())
    .oneMinus()
    .mul(smoothstep(0.52, 0.76, iceGrain.g));
  const seam = vein.abs().mul(-0.49).exp().mul(0.67);
  const ice = mix(vec3(0.17, 0.31, 0.43), vec3(0.008, 0.054, 0.12), seam.add(depth.mul(0.43)))
    .mul(iceGrain.r.mul(0.75).add(0.62))
    .add(split.mul(0.27));
  const vulnerable = point.y.abs().sub(70).abs().greaterThan(10).and(point.x.abs().lessThan(12.5));
  const gap = point.y
    .sub(breach)
    .abs()
    .lessThanEqual((landRules.span * SCALE) / 2)
    .and(vulnerable);
  const range = point.y.sub(fissure);
  const edgeIce = range.abs().sub((landRules.span * SCALE) / 2);
  const splinter = range.add(iceGrain.r.sub(0.5).mul(11), point.x.mul(0.61)).abs();
  const margin = edgeIce.negate().min(point.x.abs().negate().add(12.5));
  const chisels = paint.sample(point.mul(vec2(0.127, 0.132)).add(iceGrain.rg.mul(0.17))).g;
  const serration = chisels.sub(0.33).mul(2.43).add(iceGrain.g.mul(0.64));
  const iceLip = margin.sub(serration).abs().mul(-3.61).exp();
  const fracture = splinter
    .mul(-2.4)
    .exp()
    .add(splinter.mul(-0.48).exp().mul(0.41), split, iceLip.mul(0.8), chisels.pow(7).mul(1.34));
  const threatened = vulnerable.and(edgeIce.lessThanEqual(0)).select(warning, 0);
  const stressed = ice.add(
    vec3(1.6, 2.31, 2.7).mul(threatened, fracture.add(0.056), smoothstep(0, 0.62, margin)),
  );
  const rush = smoothstep(0.52, 0.94, wake.g.add(turbulence.mul(0.54), waves.g.mul(0.43)));
  const shards = ice.add(vec3(0.39, 0.57, 0.72).mul(iceLip, chop.add(0.24)));
  const torn = mix(
    shards,
    vec3(0.002, 0.009, 0.018).add(
      vec3(0.42, 0.61, 0.76).mul(lace, rush, margin.max(0).mul(-0.42).exp().add(0.053)),
    ),
    smoothstep(-0.22, 0.15, margin.sub(serration)),
  );
  const race = paint.sample(course.mul(vec2(0.41, 0.056)).add(waves.rg.mul(0.16))).g;
  const spume = smoothstep(0.93, 1.29, race.add(chop.mul(0.39), wake.r.mul(0.28)));
  const rapids = vec3(0.012, 0.023, 0.027).add(
    vec3(0.38, 0.48, 0.49).mul(spume.pow2(), rush, bankWash.mul(0.52).add(collar, 0.47)),
  );
  // Reuse the moving river samples. A pressure crest rolls out from the bow,
  // giving way to broken streaks and a dark band where the hull meets water.
  const froth = smoothstep(
    0.47,
    0.83,
    chop.mul(0.44).add(race.mul(0.32), ripples.b.mul(0.24), waves.r.mul(0.12)),
  );
  const slip = turbulence.mul(0.44).add(race.sub(0.6).mul(0.28), ripples.b.sub(0.5).mul(0.09));
  const wash = (x: number, offset: number, length: number) => {
    const along = point.y.sub(fleetZ).sub(offset);
    const side = point.x.sub(x).sub(along.mul(0.08)).abs();
    const aft = along.div(length);
    const beam = aft.min(0).pow2().mul(-1.25).add(1.32, aft.max(0).mul(0.51));
    const front = smoothstep(-1.105, -0.925, aft);
    const tail = smoothstep(-0.28, 1.88, aft).oneMinus();
    const pressure = smoothstep(-0.9, -0.24, aft).oneMinus();
    const curl = side.sub(beam).add(slip);
    const comb = smoothstep(0.012, 0.34, curl.abs())
      .oneMinus()
      .mul(froth.add(0.13), pressure.mul(0.91).add(0.55));
    const spray = smoothstep(0.02, 0.31, curl.sub(0.31).add(turbulence.mul(0.48)).abs())
      .oneMinus()
      .mul(froth.pow2(), rush, 0.78);
    const contact = side.sub(aft.pow2().mul(-1.27).add(1.28)).add(turbulence.mul(0.16));
    const shade = smoothstep(0, 0.46, contact)
      .oneMinus()
      .mul(smoothstep(0.68, 1, aft.abs()).oneMinus());
    return vec2(comb.add(spray).mul(front, tail), shade);
  };
  const hullWash = ctx.sim.year.household ? wash(-3, 0, 5.6).add(wash(4, 3, 4.4)) : vec2(0);
  const spray = vec3(0.69, 0.77, 0.79).mul(hullWash.x);
  water.colorNode = mix(
    mix(mix(waveColor, image, ghost), drownedStone, shelf.mul(0.95))
      .mul(bankShadow.mul(-0.76).add(1), overhead.mul(-0.43).add(1))
      .mul(mirrored.mul(-0.8).add(1), hullWash.y.mul(-0.49).add(1))
      .add(
        foam,
        spray,
        ember.mul(
          shelf.mul(-0.83).add(1),
          ghost.mul(-0.92).add(1),
          mirrored.mul(-0.92).add(1),
          smoothstep(0.8, 4.9, pier.add(warp.mul(0.14))),
          shearZone.oneMinus(),
        ),
        vec3(1, 0.49, 0.15).mul(streaks, crestLight, mix(2.3, open.mul(2.55), harbor)),
      ),
    gap.select(torn, stressed),
    frozen,
  )
    .mul(flood.mul(-0.36).add(1), nightfall.mul(-0.41).add(1))
    .add(
      rapids.mul(flood),
      illumination().mul(smoothstep(0.17, 0.61, turbulence).mul(2.3).add(0.053)),
    );
  ctx.scene.add(
    new Mesh(
      new PlaneGeometry(177, ctx.terrain.island ? valleyZ * 2 : 1110).rotateX(-Math.PI / 2),
      water,
    ),
  );
  if (ctx.terrain.island) {
    const sea = new MeshBasicNodeMaterial();
    // Bend the wave trains with the long swell. Open water has occasional
    // whitecaps, while foam around moored boats stays tied to their hulls.
    const current = paint.sample(point.mul(vec2(0.0013, 0.0021)).add(clock.mul(0.001)));
    const swell = paint.sample(point.mul(0.014).add(current.rg.mul(0.66)).sub(clock.mul(0.008)));
    const wave = paint.sample(
      point.mul(vec2(0.053, 0.16)).add(swell.rg.mul(0.19), clock.mul(0.024)),
    );
    const foam = smoothstep(0.81, 0.98, wave.g.mul(0.7).add(swell.r.mul(0.38), grain.mul(0.22)));
    // Evaluate hull footprints in dock space so all four rotations meet the water.
    let hull: Node<'float'> = float(100);
    let dock: Node<'float'> = hull;
    for (const [i, { x, z, yaw }] of landings.entries()) {
      const delta = point.sub(vec2(x, z));
      const c = Math.round(Math.cos(yaw)),
        s = Math.round(Math.sin(yaw));
      const across = delta.x.mul(c).sub(delta.y.mul(s));
      const along = delta.y.mul(c).add(delta.x.mul(s));
      dock = dock
        .min(across.abs().sub(2).max(along.sub(5).abs().sub(5)))
        .min(across.abs().sub(3).max(along.sub(13).abs().sub(2.5)));
      for (const { side, offset, length } of moorings[i]) {
        const beam = across.sub(side * 5.2).div(1.16);
        const keel = along.sub(offset).div(length - 0.45);
        hull = hull.min(beam.pow2().add(keel.pow2()));
      }
    }
    const wash = hull.add(grain.mul(0.39), wave.r.mul(0.31));
    const froth = smoothstep(0.96, 1.28, wash).mul(
      smoothstep(1.28, 1.85, wash).oneMinus(),
      smoothstep(0.3, 0.83, wave.r.add(grain.mul(0.73))),
    );
    const shade = smoothstep(0.7, 3.7, hull).min(smoothstep(-0.28, 0.93, dock));
    const waterTint = mix(
      color(0x183d4b),
      color(0x417779),
      swell.g.mul(0.48).add(current.r.mul(0.52)),
    ).mul(shade.mul(0.58).add(0.42));
    // Every crossing sees the same sky. Fade high frequency slopes with
    // view distance instead of cutting off the reflection at a berth.
    const nearWater = smoothstep(26, 138, cameraPosition.distance(positionWorld)).oneMinus();
    const ripples = point
      .mul(vec2(0.19, 0.63))
      .add(wave.rg.mul(0.13), vec2(clock.mul(0.067), clock.mul(-0.17)));
    const peak = paint.sample(ripples).r;
    const tilt = vec2(
      peak.sub(paint.sample(ripples.add(vec2(0.034, 0))).r),
      peak.sub(paint.sample(ripples.add(vec2(0, 0.034))).r),
    );
    const angle = view.y
      .abs()
      .add(tilt.dot(view.xz).mul(0.48, nearWater))
      .clamp()
      .oneMinus()
      .pow(4);
    const sky = mix(vec3(0.24, 0.42, 0.54), vec3(0.91, 0.76, 0.53), sparkle);
    const glint = smoothstep(0.08, 0.21, tilt.y.abs()).mul(sparkle, nearWater, 1.36);
    const reflectedSea = mix(waterTint, sky, angle.mul(0.73).add(0.07)).add(glint);
    const seaColor = mix(waterTint, reflectedSea, shade.mul(overhead.mul(-0.65).add(1)));
    sea.colorNode = mix(
      seaColor,
      color(0xa2c4b8),
      foam.mul(shade, nearWater.mul(0.57).add(0.13)).max(froth),
    ).mul(nightfall.mul(-0.69).add(1));
    // The two water shaders must never compete for depth during the river flyover.
    for (const sign of [-1, 1]) {
      const coast = new Mesh(new PlaneGeometry(11250 - 88.5, 14000).rotateX(-Math.PI / 2), sea);
      coast.position.x = (sign * (11250 + 88.5)) / 2;
      const end = new Mesh(new PlaneGeometry(177, 7000 - valleyZ).rotateX(-Math.PI / 2), sea);
      end.position.z = (sign * (7000 + valleyZ)) / 2;
      ctx.scene.add(coast, end);
    }
  }
  return { lane, litter };
}
