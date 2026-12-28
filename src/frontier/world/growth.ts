import { prisonPaving, prisonPlot } from './riverside';
import { patchSize, verge } from './verge';
import { sideStreet } from './ardea';
import { distanceTo } from './district';
import { type Island, valleyX, valleyZ } from './island';
import exits from './exits.json';
import { northTrail } from './northTrail';
import { millCart } from './millCart';
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  type Mesh,
  MeshLambertNodeMaterial,
  MeshStandardNodeMaterial,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cameraViewMatrix,
  materialColor,
  mix,
  positionGeometry,
  positionLocal,
  positionWorld,
  smoothstep,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import { keeps, mills } from '../../sim/year';
import type { FrontierContext } from '../types';
import {
  bank,
  brook,
  crofts,
  fordDistance,
  groves,
  metres,
  saddleDistance,
  swathBend,
  type landscape,
} from './land';
import { passage } from './passage';
import {
  breaths,
  Carving,
  clock,
  dice,
  gustFront,
  harvest,
  noise,
  paint,
  tau,
  winter,
  type Point,
} from './paint';
import { standing } from './sight';

export function foliage(kind: 'pine' | 'shrub' | 'crop') {
  const random = dice(505);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const brush = canvas.getContext('2d')!;
  const line = (
    start: number,
    base: number,
    end: number,
    tip: number,
    width: number,
    color: string,
  ) => {
    brush.strokeStyle = color;
    brush.lineWidth = width;
    brush.beginPath();
    brush.moveTo(start, base);
    brush.quadraticCurveTo((start + end) * 0.5, base * 0.55 + tip * 0.45, end, tip);
    brush.stroke();
  };
  if (kind === 'shrub') {
    for (let branch = 0; branch < 51; branch++) {
      const edge = random() * 408 - 204;
      const tip = 33 + random() * 182 + Math.abs(edge) * 0.54;
      line(256 + edge * 0.25, 512, 256 + edge, tip, 4, '#51412b');
      for (let leaf = 0; leaf < 48; leaf++) {
        const along = random();
        const east = 256 + edge * (1 - along * 0.61) + random() * 66 - 33;
        const level = tip + (459 - tip) * along;
        brush.fillStyle = `hsl(${52 + random() * 28} 24% ${28 + random() * 30 - along * 18}%)`;
        brush.beginPath();
        brush.ellipse(east, level, 3 + random() * 4, 6 + random() * 7, random() * 2 - 1, 0, tau);
        brush.fill();
      }
    }
  } else if (kind === 'pine') {
    line(256, 479, 256, 15, 10, '#40392c');
    for (let branch = 0; branch < 43; branch++) {
      const start = 419 - branch * 9.4;
      const spread = (branch % 2 ? -1 : 1) * (0.043 + start / 474) * (113 + random() * 116);
      const rise = 15 - random() * 74;
      line(256, start, 256 + spread, start - rise, 6, '#39382e');
      for (let twig = 0; twig < 31; twig++) {
        const length = random();
        const across = 256 + spread * length;
        const along = start - rise * length + Math.sin(length * 3.14) * 11;
        const hue = 15 + random() * 19 + length * 8;
        const end = across + Math.sign(spread) * (4 + random() * 16);
        const tip = along - random() * Math.min(start * 0.4, 37);
        line(across, along, end, tip, 3 + random() * 6, `hsl(149 15% ${hue}%)`);
        for (let needle = 0; needle < 5; needle++) {
          line(
            end,
            tip,
            end + random() * 26 - 13,
            tip - random() * 19,
            2.8,
            `hsl(115 18% ${hue + 7}%)`,
          );
        }
      }
    }
  } else {
    for (let blade = 0; blade < 149; blade++) {
      const root = random() * 512;
      const tip = root + random() * 67 - 26;
      const top = 48 + random() * 127;
      const width = 1.6 + random() * 5.8;
      const gradient = brush.createLinearGradient(root, 490, tip, top);
      gradient.addColorStop(0, '#635637');
      gradient.addColorStop(1, '#eec473');
      brush.fillStyle = gradient;
      brush.beginPath();
      brush.moveTo(root, 512);
      brush.quadraticCurveTo(root - 16, top + 54, tip, top);
      brush.quadraticCurveTo(root - 12 + width, top + 64, root + width, 512);
      brush.fill();
      line(tip, top + 8, tip + 6, top - 27, 9, '#e6c688');
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  if (kind === 'pine') texture.anisotropy = 4;
  return texture;
}

export function fir(distant = false) {
  const random = dice(533);
  const positions: number[] = [];
  const coords: number[] = [];
  const normals: number[] = [];
  const faces: number[] = [];
  const branches = distant ? 7 : 28;
  for (let layer = 0; layer < 3; layer++) {
    const angle = (layer * Math.PI) / 3;
    const across = Math.cos(angle);
    const forward = Math.sin(angle);
    for (let tier = 0; tier < 3; tier++) {
      // Overlapping tiers on the same plane fight for depth during camera movement.
      const stagger = (tier - 1) * 0.006;
      const index = positions.length / 3;
      const level = 0.085 + tier * 0.235;
      const width = (distant ? 0.31 : 0.211) - tier * (distant ? 0.07 : 0.045);
      for (const top of [0, 1])
        for (const side of [-1, 1]) {
          const offset = side * width * (top ? 0.78 : 1);
          positions.push(
            across * offset - forward * stagger,
            level + top * 0.47,
            forward * offset + across * stagger,
          );
          coords.push(0.5 + side * 0.5, top);
          normals.push(side * across * 0.76, 0.63, side * forward * 0.76);
        }
      faces.push(index, index + 1, index + 2, index + 2, index + 1, index + 3);
    }
  }
  for (let branch = 0; branch < branches; branch++) {
    const along = branch / branches;
    const level = 0.22 + along * 0.79;
    const radius = (1 - along) ** 0.71 * (0.18 + random() * 0.096) + 0.023;
    const angle = branch * 2.4 + random() * 0.35;
    const across = Math.cos(angle);
    const forward = Math.sin(angle);
    const fall = 0.42 + random() * 0.43 - along * 0.22;
    const index = positions.length / 3;
    const bent = !distant && branch % 3 === 0;
    const ribs = bent ? [-1, 0, 1] : [-1, 1];
    for (const distance of bent ? [0, 0.64, 1] : [0, 1]) {
      for (const side of ribs) {
        const offset = side * radius * (distant ? 1.08 : 0.81) * (1.1 - distance * 0.32);
        const height =
          level -
          radius * distance * fall +
          (distance === 1 ? radius * 0.19 : 0) -
          Math.abs(offset) * (bent ? 0.59 : 0.28) +
          offset * Math.sin(branch) * 0.24;
        positions.push(
          across * radius * distance + forward * offset,
          height,
          forward * radius * distance - across * offset,
        );
        coords.push(side * 0.5 + 0.5, distance);
        normals.push(across * 0.73, 0.65, forward * 0.73);
      }
    }
    const span = ribs.length;
    for (let row = 0; row < span - 1; row++)
      for (let column = 0; column < span - 1; column++) {
        const start = index + row * span + column;
        faces.push(start, start + 1, start + span, start + span, start + 1, start + span + 1);
      }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(coords, 2));
  geometry.setIndex(faces);
  return geometry;
}

function sprays(ctx: FrontierContext, trees: InstancedMesh) {
  const random = dice(114);
  const limbs = new Carving();
  limbs.lathe(
    0x514332,
    0,
    0,
    [
      [0, 0.031],
      [0.16, 0.019],
      [0.41, 0.012, 0.012, 0.053],
      [0.54, 0, 0, 0.06],
    ],
    6,
  );
  for (let spur = 0; spur < 8; spur++) {
    limbs.at([0, 0, 0], spur * 2.4);
    limbs.beam(0x4b382b, [0, 0.088, 0], [0.074 + random() * 0.073, 0.012, 0], 0.024, 0.033);
  }
  for (let limb = 0; limb < 38; limb++) {
    const level = limb / 38;
    const span = 0.028 + (1 - level) ** 0.72 * (0.14 + random() * 0.102);
    const bend = 0.45 + random() * 0.37 - level * 0.51;
    limbs.at([0, 0.21 + level * 0.79, 0], limb * 2.4 + random() * 0.6);
    const spine = (fraction: number): Point => [
      fraction * span,
      span * fraction * (fraction * 0.37 - bend),
      0,
    ];
    limbs.beam(0x493a29, spine(0), spine(0.56), span * 0.054);
    limbs.beam(0x493a29, spine(0.56), spine(1), span * 0.028);
    for (let twig = 0; twig < 18; twig++) {
      const along = 0.08 + (0.92 * twig) / 18;
      const [east, high] = spine(along);
      const radius = span * (0.24 + random() * 0.29) * (1 - along * 0.65);
      const side = twig % 2 ? -1 : 1;
      const tilt = random() * 0.71 + 0.16;
      const tip: Point = [east + radius * 0.68, high - radius * tilt, side * radius * 0.82];
      const mid: Point = [east + radius * 0.31, high + 0.008, side * radius * 0.44];
      const hue = [0x243f36, 0x31493a, 0x3b523d, 0x506045][Math.floor(random() * 3 + along)];
      limbs.face(hue, spine(along - 0.09), mid, tip, spine(along + 0.06));
      for (let needle = 0; needle < 3; needle++) {
        const reach = 0.23 + needle * 0.24;
        const start: Point = [
          east + reach * radius * 0.68,
          high - reach * radius * tilt * 0.63,
          side * radius * reach * 0.82,
        ];
        limbs.face(
          hue,
          start,
          [
            start[0] + radius * 0.33,
            start[1] - radius * (0.25 + random() * 0.37),
            start[2] + side * 0.012,
          ],
          [start[0] + radius * 0.31, start[1] + 0.008, start[2]],
        );
      }
    }
  }
  const material = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  const height = positionGeometry.y;
  const reach = positionGeometry.xz.length();
  const wave = positionLocal.x
    .mul(0.19)
    .add(positionLocal.z.mul(0.28), clock.mul(1.73))
    .sub(height.mul(1.36))
    .sin();
  const center = attribute<'vec4'>('roof', 'vec4');
  // Taper fine branches into the trunk before a tree leaves the detail budget.
  const limit = uniform(30);
  const range = vec3(
    center.xz.sub(cameraPosition.xz),
    cameraPosition.y.sub(center.y).max(0),
  ).length();
  const blend = smoothstep(limit.sub(7), limit, range);
  const branch = positionLocal.add(
    vec3(wave.mul(height.pow2(), 0.31), reach.mul(wave.mul(0.5).sub(winter.mul(2.5))), 0),
  );
  material.positionNode = mix(branch, vec3(center.x, branch.y, center.z), blend).mul(
    standing,
    ctx.terrain.solids ? 1 : center.xz.distance(cameraPosition.xz).greaterThan(5).select(1, 0),
  );
  material.colorNode = vec3(
    paint.sample(positionWorld.xz.mul(0.88).add(positionWorld.y)).g.mul(1.21).add(0.83),
  ).mul(mix(vec3(1), vec3(2.3, 2.42, 2.58), winter));
  const detail = new InstancedMesh(limbs.mesh(material).geometry, material, 11);
  const bound = new InstancedBufferAttribute(new Float32Array(detail.count * 4), 4);
  detail.geometry.setAttribute('roof', bound);
  detail.receiveShadow = true;
  detail.frustumCulled = false;
  const roof = trees.geometry.attributes.roof;
  const eye = new Vector3(Infinity, 0, 0);
  const matrix = new Object3D().matrix;
  const close: number[] = [];
  const distances = new Float32Array(trees.count);
  let version = -1;
  ctx.scene.add(detail);
  ctx.frame(() => {
    if (
      version === trees.instanceMatrix.version &&
      eye.distanceToSquared(ctx.camera.position) < 0.25
    )
      return;
    version = trees.instanceMatrix.version;
    eye.copy(ctx.camera.position);
    close.length = 0;
    if (eye.y < 61)
      for (let tree = 0; tree < trees.count; tree++) {
        const distance =
          (eye.x - roof.getX(tree)) ** 2 +
          (eye.z - roof.getZ(tree)) ** 2 +
          Math.max(0, eye.y - roof.getY(tree)) ** 2;
        if (distance > 32 ** 2) continue;
        distances[tree] = distance;
        close.push(tree);
      }
    close.sort((left, right) => distances[left] - distances[right]);
    limit.value = close.length > bound.count ? Math.sqrt(distances[close[bound.count]]) - 1 : 31;
    detail.count = Math.min(close.length, bound.count);
    detail.visible = detail.count > 0;
    for (let slot = 0; slot < detail.count; slot++) {
      const tree = close[slot];
      trees.getMatrixAt(tree, matrix);
      detail.setMatrixAt(slot, matrix);
      bound.setXYZW(slot, roof.getX(tree), roof.getY(tree), roof.getZ(tree), roof.getW(tree));
    }
    if (detail.visible) bound.needsUpdate = detail.instanceMatrix.needsUpdate = true;
  });
}

// The two bends outside the north gate belong to the playable road, not the skyline.
function northPass(x: number, z: number) {
  return x > -320 && x < -240 && z < -142 && z > -277;
}

// Arch the fronds above the low shrub cards so their silhouettes hold up from the saddle.
function bracken(material: MeshLambertNodeMaterial) {
  const tuft = new Carving();
  const roll = dice(2671);
  for (let leaf = 0; leaf < 6; leaf++) {
    tuft.at([0, 0, 0], leaf * 2.4, 0.65 + roll() * 0.54);
    const h = 0.46 + roll() * 0.32;
    const tone = leaf % 2 ? 0x829545 : 0x748746;
    tuft.shadedQuad(
      tone,
      [0, -0.1, -0.02],
      [0.38, h, -0.032],
      [0.38, h, 0.032],
      [0, -0.1, 0.02],
      0.32,
      1,
    );
    tuft.face(0xabc15a, [0.38, h, -0.032], [0.74, h - 0.08, 0], [0.38, h, 0.032]);
    const spine = (u: number) =>
      u < 0.38 ? (u * (h + 0.1)) / 0.38 - 0.1 : h - (u - 0.38) * (0.08 / 0.36);
    for (let j = 1; j < 5; j++) {
      const x = j * 0.12;
      const y = spine(x);
      for (const side of [-1, 1])
        tuft.face(
          j < 3 ? tone : 0x9bad53,
          [x, y, 0],
          [x + 0.21, y + 0.07, side * (0.21 - x * 0.24)],
          [x + 0.08, spine(x + 0.08), 0],
        );
    }
  }
  for (let stem = 0; stem < 13; stem++) {
    const h = 0.54 + roll() * 0.66;
    tuft.at([(roll() - 0.5) * 0.58, 0, (roll() - 0.5) * 0.58], stem * 2.4);
    tuft.face(0x998039, [-0.025, -0.14, 0], [0.025, -0.14, 0], [0.25, h, 0.16]);
    if (stem % 3 === 0)
      tuft.face(0xe6bd69, [0.25, h, 0.16], [0.305, h + 0.07, 0.18], [0.29, h + 0.18, 0.2]);
  }
  return tuft.mesh(material).geometry;
}

const perimeter = (x: number, z: number) => Math.abs(x) > 254 || Math.abs(z) > 164;

// Keep the same timber IDs before and after the full island survey streams in.
// Frontier houses sit up to 7.05 m off their lane. Outer holdings reach another
// 20 m behind them. Reserve that strip plus the bed rails without generating
// hundreds of homes and yards a second time at startup.
export function perimeterTimber(field: Island, available: (x: number, z: number) => boolean) {
  const margin = 30;
  const lanes = [...field.streets].filter(
    ({ x, z, dx, dz }) =>
      Math.abs(x + dx / 2) < valleyX + margin + Math.abs(dx / 2) &&
      Math.abs(z + dz / 2) < valleyZ + margin + Math.abs(dz / 2),
  );
  // The narrower Ardea streets keep their planted verges. Those trees also
  // determine which cottage footprints fit when the quarter is built.
  const clear = (x: number, z: number) =>
    field.road(x, z) >= 5 && sideStreet(x, z) >= 3.1 && distanceTo(lanes, x, z, margin) >= margin;
  const moved: { x: number; z: number }[] = [];
  return (east: number, north: number) => {
    if (!perimeter(east, north) || clear(east, north)) return;
    // The spiral changes direction between trees without advancing either
    // planting RNG. A dense district may need several rings to reach open land.
    for (let i = 1; i <= 576; i++) {
      const angle = east + north * 0.63 + i * 2.399963;
      const radius = 5 * Math.sqrt(i);
      const x = east + radius * Math.cos(angle),
        z = north + radius * Math.sin(angle);
      if (
        Math.abs(x) >= valleyX ||
        Math.abs(z) >= valleyZ ||
        !perimeter(x, z) ||
        !clear(x, z) ||
        !available(x, z) ||
        moved.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 9)
      )
        continue;
      const tree = { x, z };
      moved.push(tree);
      return tree;
    }
  };
}

export function wilds(
  ctx: FrontierContext,
  { lane, litter }: ReturnType<typeof landscape>,
  visible: Set<string>,
  threshold: Point,
) {
  const fold = passage(ctx, visible);
  const random = dice(735);
  const placement = new Object3D();
  const tint = new Color();
  const { heightAt } = ctx.terrain;
  const windmills = Object.values(mills).map(metres);
  const lots = [...ctx.sim.year.seats, ...ctx.sim.year.villages!].map(metres).concat(windmills);
  const bases = Object.values(keeps).map(metres);
  const barrows = ctx.sim.year.ashen!.barrows.map(metres);
  const sites = ctx.sim.senses().relics!.sites.map(metres);
  const excavation = (east: number, north: number, reach: number) =>
    sites.some((site) => (site.x - east) ** 2 + (site.z - north) ** 2 < reach ** 2);
  const settled = (east: number, north: number) =>
    lots.some((site) => (site.x - east) ** 2 + (site.z - north) ** 2 < 17 ** 2) ||
    bases.some((site) => Math.abs(site.x * 1.1 - east) < 59 && Math.abs(north) < 53);
  const island = ctx.terrain.island;
  const replant =
    island &&
    perimeterTimber(
      island,
      (x, z) =>
        Math.abs(x) >= 16 &&
        !(Math.abs(x) < 268 && Math.abs(z) < 51) &&
        !prisonPlot(x, z) &&
        lane(x, z) <= 28 &&
        !settled(x, z) &&
        !excavation(x, z, 17) &&
        heightAt(x, z) >= 0.46 &&
        !barrows.some((p) => Math.hypot(x - p.x, z - p.z) < 30),
    );
  const local = positionLocal;
  const wind = local.x.mul(0.19).add(local.z.mul(0.28), clock.mul(1.73));
  const gust = wind.sin();
  const flutter = local.z.mul(1.92).sub(clock.mul(3.1)).sin().mul(0.27);
  const needles = new MeshLambertNodeMaterial({
    map: foliage('pine'),
    alphaToCoverage: true,
    alphaTest: 0.24,
    side: DoubleSide,
  });
  const trunk = attribute<'vec4'>('roof', 'vec4');
  const clearance = ctx.terrain.solids
    ? 1
    : trunk.xz
        .distance(cameraPosition.xz)
        .add(cameraPosition.y.sub(trunk.y).max(0))
        .greaterThan(5)
        .select(1, 0);
  const bow = barrows.map((site, index) => {
    const offset = vec3(trunk.x.sub(site.x), 0, trunk.z.sub(site.z));
    return offset.mul(
      smoothstep(15, 29, offset.length()).oneMinus(),
      breaths[index],
      0.108,
      positionGeometry.y.pow2(),
    );
  });
  const thickness = smoothstep(
    12,
    31,
    trunk.xz.distance(cameraPosition.xz).add(cameraPosition.y.sub(trunk.y).max(0)),
  )
    .mix(smoothstep(0.49, 0.97, positionGeometry.y).mul(0.42), 1)
    .mul(0.66)
    .add(0.34);
  needles.positionNode = local
    .add(
      vec3(trunk.x.sub(local.x), 0, trunk.z.sub(local.z)).mul(thickness.oneMinus()),
      ...bow,
      vec3(
        trunk.x
          .mul(0.15)
          .add(trunk.z.mul(0.21), clock.mul(1.54))
          .sub(positionGeometry.y.mul(1.36))
          .sin()
          .add(flutter)
          .mul(positionGeometry.y.pow2(), 0.48),
        uv()
          .y.oneMinus()
          .pow2()
          .mul(winter.mul(-0.43).add(gust.mul(0.12))),
        0,
      ),
    )
    .mul(standing, clearance);
  needles.colorNode = materialColor.mul(
    vec4(
      mix(
        vec3(0.64, 0.78, 0.68),
        vec3(2.8, 2.92, 3.2),
        winter.mul(smoothstep(0.43, 0.73, uv().y.oneMinus())),
      ).mul(positionGeometry.y.mul(0.7).add(0.62)),
      1,
    ),
  );
  const pines = new InstancedMesh(fir(), needles, ctx.terrain.solids ? 2500 : 2450);
  const rim = new InstancedMesh(fir(true), needles, pines.count);
  const trunks = new InstancedMesh(
    new CylinderGeometry(0.095, 1, 1, ctx.terrain.solids ? 12 : 5, 1, true).translate(0, 0.5, 0),
    ctx.terrain.solids
      ? new MeshStandardNodeMaterial()
      : new MeshLambertNodeMaterial({ color: 0x4b3b2c }),
    pines.count,
  );
  pines.count = rim.count = 0;
  const roots = new InstancedBufferAttribute(new Float32Array(trunks.count), 1);
  trunks.geometry.setAttribute('root', roots);
  for (const trees of [pines, rim, trunks])
    trees.geometry.setAttribute(
      'roof',
      new InstancedBufferAttribute(new Float32Array(trunks.count * 4), 4),
    );
  let count = 0;
  const grove = dice(123);
  const plant = (east: number, north: number, scale: number, trail = false) => {
    if (
      !trail &&
      (count >= 2450 || Math.abs(east) < 16 || lane(east, north) > 28 || settled(east, north))
    )
      return;
    const height = heightAt(east, north);
    const clearing =
      (east > -202 && east < -132 && north > -130 && north < -72) ||
      (Math.abs(east) < 64 && fordDistance(north) < 39);
    if (clearing) scale *= 0.49;
    const roll = trail ? grove : random;
    const breadth = scale * (0.79 + roll() * 0.49);
    placement.scale.set(breadth, scale, breadth);
    placement.rotation.set(0, roll() * tau, (roll() - 0.5) * 0.046);
    const shade = 0.46 + roll() * 0.61;
    if (!trail) {
      if (excavation(east, north, 17)) return;
      if (
        Math.max(
          lane(east, north + 1.1),
          lane(east, north - 1.1),
          lane(east + 1.1, north),
          lane(east - 1.1, north),
        ) > 53
      )
        return;
      if (Math.abs(east) > 175 && Math.abs(east) < 268 && Math.abs(north) < 51) return;
      for (const site of windmills) {
        const reach = (north - site.z) * Math.sign(site.z);
        if (reach > 0 && reach < 36 && Math.abs(east - site.x - (north - site.z) * 0.81) < 11)
          return;
      }
      if (east > -242 && east < -128 && north > 17 && north < 51) return;
      if (east > -75 && east < -18 && north > -64 && north < -17) return;
      if (east < -70 && east > -210 && saddleDistance(east, north) < 15) return;
      if (east < -134 && east > -187 && north > -116 && north < -72) return;
      if (Math.abs(east) < 49 && fordDistance(north) < 26) return;
      if (
        barrows.some(
          (site) =>
            Math.abs(east - site.x) < 29 &&
            Math.abs(north - site.z) < 38 &&
            Math.abs(north) < Math.abs(site.z) - 13,
        )
      )
        return;
      if (height < 0.46 || barrows.some((site) => Math.hypot(site.x - east, site.z - north) < 14))
        return;
    }
    // Move roadside trees after all rolls so saved tree indices remain stable.
    // Keep the South Hollow winch and the families visible down the approach.
    if (ctx.sim.year.household && north > 54 && north < 75 && Math.abs(east + 135) < 6)
      east += east < -135 ? -6 : 6;
    // Move trees in the gate lane to its eastern verge and those under the
    // cell ranges to open ground beyond the district, retaining timber IDs.
    if (ctx.sim.year.household && prisonPlot(east, north)) east += north < -113 ? 55 : 9;
    if (island && perimeter(east, north) && island.road(east, north) < 5) {
      for (let i = 0; i < 8; i++) {
        const x = east + Math.cos((i * tau) / 8) * 10,
          z = north + Math.sin((i * tau) / 8) * 10;
        if (island.road(x, z) > 6) {
          east = x;
          north = z;
          break;
        }
      }
    }
    const replacement = replant?.(east, north);
    if (replacement) ({ x: east, z: north } = replacement);
    placement.position.set(east, heightAt(east, north) - 0.39, north);
    placement.updateMatrix();
    const nearTomb = barrows.some((site) => (site.x - east) ** 2 + (site.z - north) ** 2 < 30 ** 2);
    const onPass = island && northPass(east, north) && island.road(east, north) < 24;
    const trees =
      !onPass && (Math.abs(east) > 302 || (Math.abs(north) > 165 && !nearTomb)) ? rim : pines;
    litter(east, north, 4.2 + breadth * 0.57);
    trees.geometry.attributes.roof.setXYZW(
      trees.count,
      east,
      placement.position.y + 0.39 + scale,
      north,
      breadth * 0.17,
    );
    trunks.geometry.attributes.roof.setXYZW(
      count,
      east,
      placement.position.y + 0.39 + scale,
      north,
      breadth * 0.17,
    );
    trees.setMatrixAt(trees.count, placement.matrix);
    trees.setColorAt(trees.count++, tint.setScalar(shade));
    placement.scale.set(breadth * 0.019, scale, breadth * 0.019);
    placement.updateMatrix();
    roots.setX(count, placement.position.y);
    ctx.terrain.solids?.tree(
      east,
      north,
      breadth * 0.019,
      scale,
      trees,
      trees.count - 1,
      trunks,
      count,
    );
    trunks.setMatrixAt(count++, placement.matrix);
  };
  for (const site of barrows) {
    for (const side of [-1, 1]) {
      for (let index = 0; index < 6; index++) {
        plant(
          site.x + side * (14.5 + Math.sin(index * 4) * 2.1),
          site.z + (index * 5 - 12) * Math.sign(site.z),
          8 + 5 * noise(index, side),
        );
      }
    }
  }
  for (const site of groves) {
    for (let index = 0; index < 115; index++) {
      const radius = Math.sqrt(random()) * (26 + 11 * noise(index * 0.73, site.x));
      const angle = random() * tau;
      plant(
        site.x + Math.cos(angle) * radius,
        site.z + Math.sin(angle) * radius,
        8 + random() * 14,
      );
    }
  }
  for (let stand = 0; stand < 197; stand++) {
    const east = random() * 800 - 400;
    const north = random() * 620 - 310;
    const border = Math.abs(north) > 156 || Math.abs(east) > 283;
    for (let index = 0; index < (border ? 17 : 6); index++) {
      plant(
        east + (random() - random()) * (border ? 22 : 35),
        north + (random() - random()) * (border ? 20 : 31),
        5 + random() * (border ? 20 : 10),
      );
    }
  }
  if (ctx.terrain.solids) {
    for (const [x, z, h] of [
      [-104.6, -64.78, 12],
      [-100, -68, 13],
      [-102, -71, 10],
      [-96, -70, 16],
      [-94, -66, 9],
      [-109, -73, 15],
      [-113, -72, 11],
    ])
      plant(x, z, h, true);
    if (ctx.sim.year.household) {
      for (const [x, z] of [
        [-174, -53], // Replant the four intake pines on the east verge.
        [-180, 4],
        [-156, -33],
        [-139, -9],
        [-116, -43],
        [-95, -19],
        [161, 0],
        [191, 32],
      ])
        for (const [dx, dz, h] of [
          [0, 0, 8],
          [3, 1, 5],
          [-2, -3, 6],
          [1, -4, 9],
        ])
          plant(x + dx, z + dz, h, true);
    }
  }
  trunks.count = count;
  const eyeLevel = uniform(0);
  const twig = smoothstep(72, 217, eyeLevel).oneMinus();
  const root = vec3(trunk.x, attribute<'float'>('root', 'float'), trunk.z);
  trunks.material.positionNode = mix(root, local, twig).mul(standing, clearance);
  pines.receiveShadow = pines.castShadow = trunks.castShadow = true;
  rim.receiveShadow = true;
  ctx.scene.add(pines, rim, trunks);
  sprays(ctx, pines);

  const rock = new IcosahedronGeometry(1, 0);
  const mineral = new MeshLambertNodeMaterial({ flatShading: true });
  const veins = paint.sample(positionWorld.xz.add(positionWorld.y.mul(1.5)).mul(0.12));
  mineral.colorNode = vec3(veins.r.add(0.44).mul(veins.g.mul(0.59).add(0.68)));
  const rocks = new InstancedMesh(rock, mineral, 2300);
  const chips = new OctahedronGeometry(1);
  const scree = new InstancedMesh(chips, mineral, 3800);
  scree.count = 0;
  count = 0;
  for (let index = 0; index < 6100; index++) {
    let north = random() * 420 - 210;
    const shore = index < 2700;
    const side = random() < 0.5 ? -1 : 1;
    const east = side * (shore ? bank(north, side) + random() ** 2 * 4 - 1.1 : 16 + random() * 365);
    if (index >= 5000) north = brook(east) + (random() < 0.5 ? -1 : 1) * (1.4 + random() ** 2 * 5);
    if (
      (shore && fordDistance(north) < 5) ||
      lane(east, north, index >= 5000) > 70 ||
      (!shore && settled(east, north))
    )
      continue;
    if (east < -70 && east > -244 && saddleDistance(east, north) < 10) continue;
    const approach = Math.abs(east) < 43 && fordDistance(north) < 10;
    const size =
      (0.12 + random() ** 4 * 1.5) *
      (excavation(east, north, 16)
        ? 0.32
        : approach
          ? 0.11
          : shore
            ? 0.68
            : index >= 5000
              ? 0.84
              : Math.abs(north) > 150 || Math.abs(east) > 295
                ? 4.5
                : 1.32);
    placement.position.set(east, heightAt(east, north) - size * 0.16, north);
    placement.scale.set(size, size * (0.3 + random() * 0.67), size * 1.26);
    placement.rotation.set(random() * 0.49, random() * tau, random() * 0.24);
    placement.updateMatrix();
    if (
      ctx.terrain.island &&
      ((ctx.sim.year.household && prisonPlot(east, north)) ||
        sideStreet(east, north) < 3.1 + size * 1.26 ||
        ((Math.abs(east) > 254 || Math.abs(north) > 164) &&
          ctx.terrain.island.road(east, north) < 4 + size * 1.26))
    ) {
      random(); // Reserve this rock's color draw.
      continue;
    }
    const batch = shore || index >= 5000 ? scree : rocks;
    const slot = batch === rocks ? count++ : scree.count++;
    // Rocks under a deck cannot block the walkway above them.
    const solids = ctx.terrain.solids;
    if (solids && placement.position.y + placement.scale.y > solids.floor(east, north) + 0.36)
      solids.add('stone', east, north, size * 0.86, placement.scale.y - size * 0.16);
    batch.setMatrixAt(slot, placement.matrix);
    batch.setColorAt(
      slot,
      tint.setHex(shore ? 0x535558 : 0x7d7566).multiplyScalar(0.32 + random() * 0.73),
    );
  }
  rocks.count = count;
  rocks.receiveShadow = true;
  scree.receiveShadow = true;
  ctx.scene.add(rocks, scree);
  ctx.terrain.solids?.batches.push(pines, rim, trunks, rocks, scree);

  const rush = new Carving();
  const marsh = dice(419);
  for (let blade = 0; blade < 9; blade++) {
    const base = marsh() - 0.5;
    const height = 0.7 + marsh() * 0.53;
    rush.at([base, 0, marsh() - 0.5], marsh() * tau);
    rush.face(
      blade % 2 ? 0x937843 : 0x63633b,
      [-0.047, -0.25, 0],
      [0.047, -0.25, 0],
      [0.21, height, 0.14],
    );
    if (blade % 3 === 0)
      rush.beam(0x573622, [0.188, height - 0.16, 0.127], [0.23, height + 0.071, 0.15], 0.059);
  }
  const reed = new MeshLambertNodeMaterial({ side: DoubleSide, vertexColors: true });
  const nearLens = smoothstep(4, 6, local.distance(cameraPosition)).oneMinus();
  reed.positionNode = local.add(
    vec3(gust.mul(0.18), 0, flutter.mul(0.14)).mul(positionGeometry.y),
    vec3(0, nearLens.mul(-1.61, positionGeometry.y.max(0)), 0),
  );
  const reeds = new InstancedMesh(rush.mesh(reed).geometry, reed, 620);
  count = 0;
  for (let patch = 0; patch < 80; patch++) {
    const shore = marsh() * 370 - 185;
    const side = marsh() < 0.5 ? -1 : 1;
    if (fordDistance(shore) < 16 || bank(shore, side) < 12) continue;
    for (let tuft = 0; tuft < 13; tuft++) {
      const north = shore + marsh() * 6 - 3;
      const east = side * (bank(north, side) + marsh() * 1.9 - 0.86);
      const level = heightAt(east, north);
      if (level < -0.34 || level > 0.46 || count >= reeds.count) continue;
      placement.position.set(east, level, north);
      placement.rotation.set(0, marsh() * tau, 0);
      placement.scale.setScalar(0.59 + marsh() * 0.92);
      placement.updateMatrix();
      reeds.setMatrixAt(count++, placement.matrix);
    }
  }
  reeds.count = count;
  reeds.receiveShadow = true;
  ctx.scene.add(reeds);

  const gravel = new InstancedMesh(chips, mineral, 17900);
  const scatter = dice(903);
  count = 0;
  const wash = dice(9435);
  const wrack = dice(5637);
  for (const side of [-1, 1]) {
    for (let group = 0; group < 123; group++) {
      const center = (group + wrack()) * 3.1 - 191;
      if (fordDistance(center) < 9) continue;
      for (let index = 0; index < 11; index++) {
        const north = center + (wrack() - 0.5) * 3.38;
        let east = bank(north, side) * side;
        for (let pass = 0; pass < 3; pass++) east -= side * heightAt(east, north) * 2.76;
        east += side * (wrack() - 0.58) * 0.79;
        const radius = 0.09 + wrack() ** 2 * 0.53;
        placement.position.set(east, heightAt(east, north), north);
        placement.rotation.set(wrack() * 0.19, wrack() * tau, 0.18);
        placement.scale.set(radius * 0.74, radius * 0.47, radius);
        placement.updateMatrix();
        gravel.setMatrixAt(count, placement.matrix);
        gravel.setColorAt(count++, tint.setHex(0x77766b).multiplyScalar(0.32 + wrack() * 0.87));
      }
    }
    for (let pebble = 0; pebble < 1960; pebble++) {
      const abutment = pebble < 710;
      const travel = wash() ** 1.62;
      const north = abutment
        ? (pebble % 2 ? -70 : 70) + (wash() < 0.5 ? -1 : 1) * (3.51 + wash() * (1.78 + travel * 5))
        : 390 * wash() - 195;
      const east = side * (abutment ? 14.6 + travel * 11 : bank(north, side) + wash() * 2.5 - 1.36);
      const altitude = heightAt(east, north);
      if (altitude < -0.61 || (!abutment && fordDistance(north) < 5)) continue;
      const radius = (0.11 + wash() ** 2 * 0.56) * (abutment ? 2.09 - travel : 1);
      placement.position.set(east, altitude - radius * 0.047, north);
      placement.rotation.set(wash() * 0.27, wash() * tau, wash() * 0.15);
      placement.scale.set(radius, radius * (0.18 + wash() * 0.31), radius * 0.69);
      placement.updateMatrix();
      gravel.setMatrixAt(count, placement.matrix);
      gravel.setColorAt(
        count++,
        tint.setHex(abutment ? 0xa79c87 : 0x80796d).multiplyScalar(0.32 + wash() * 0.71),
      );
    }
  }
  for (let pebble = 0; pebble < 1900; pebble++) {
    const east = (scatter() * 259 + 19) * (pebble % 2 ? 1 : -1);
    const north = brook(east) + (scatter() - 0.5) * 5;
    const radius = 0.07 + scatter() ** 2 * 0.48;
    placement.position.set(east, heightAt(east, north), north);
    placement.rotation.set(0.09, scatter() * tau, 0.02);
    placement.scale.set(radius, radius * 0.31, radius * 0.72);
    placement.updateMatrix();
    gravel.setMatrixAt(count, placement.matrix);
    gravel.setColorAt(count++, tint.setHex(0x887d6c).multiplyScalar(0.34 + scatter() * 0.61));
  }
  const shingleCount = count;
  for (let index = 0; index < 240000 && count < gravel.count; index++) {
    const east = scatter() * 534 - 267;
    const north = scatter() * 317 - 158.5;
    const road = lane(east, north, true);
    if (road < 15 || Math.abs(east) < 19) continue;
    const size = (0.035 + scatter() ** 2 * 0.18) * (road > 129 ? 0.71 : 1.27);
    placement.position.set(east, heightAt(east, north), north);
    placement.rotation.set(scatter() * 0.21, scatter() * tau, scatter() * 0.16);
    placement.scale.set(size, size * 0.26, size * 0.69);
    placement.updateMatrix();
    gravel.setMatrixAt(count, placement.matrix);
    gravel.setColorAt(count++, tint.setHex(0x9b8a70).multiplyScalar(0.39 + scatter() * 0.8));
  }
  // Preserve the seeded scatter and its colours. Cull static patches without uploading new matrices on camera moves.
  const gravelCount = count;
  const nearbyGravel = new Group();
  const patches = new Map<string, number[]>();
  for (let i = 0; i < count; i++) {
    gravel.getMatrixAt(i, placement.matrix);
    const m = placement.matrix.elements;
    const key = [Math.floor(m[12] / 112), Math.floor(m[14] / 112)].join(',');
    let slots = patches.get(key);
    if (!slots) patches.set(key, (slots = []));
    slots.push(i);
  }
  for (const slots of patches.values()) {
    const patch = new InstancedMesh(chips, mineral, slots.length);
    slots.forEach((slot, i) => {
      gravel.getMatrixAt(slot, placement.matrix);
      gravel.getColorAt(slot, tint);
      patch.setMatrixAt(i, placement.matrix);
      patch.setColorAt(i, tint);
    });
    patch.receiveShadow = true;
    patch.matrixAutoUpdate = false;
    nearbyGravel.add(patch);
  }
  gravel.receiveShadow = true;
  ctx.scene.add(gravel, nearbyGravel);

  const leaves = new MeshLambertNodeMaterial({
    map: foliage('shrub'),
    side: DoubleSide,
    alphaTest: 0.28,
  });
  const up = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
  leaves.normalNode = up;
  const flatten = smoothstep(4, 14, cameraPosition.distance(local)).oneMinus();
  leaves.positionNode = local.add(
    vec3(gust.mul(0.084), flatten.mul(-1.38), flutter.mul(0.14)).mul(positionGeometry.y),
  );
  leaves.colorNode = materialColor.mul(
    vec4(mix(vec3(0.74, 0.82, 0.75), vec3(1.96, 2.01, 2.23), winter), 1),
  );
  const spray = new PlaneGeometry(1.46, 1).translate(0, 0.5, 0);
  const plotsOfGrain = crofts(ctx);
  const cultivated = (east: number, north: number) =>
    plotsOfGrain.some(({ site, yaw, across, along, width }) => {
      const dx = east - site.x;
      const dz = north - site.z;
      const travel = (dx * Math.cos(yaw) + dz * Math.sin(yaw) - across) / width;
      const row = dz * Math.cos(yaw) - dx * Math.sin(yaw) - along;
      return travel > -0.15 && travel < 1.12 && row > -1 && row < 16;
    });
  const thickets = new InstancedMesh(spray, leaves, 8700);
  count = 0;
  for (let cluster = 0; cluster < 770; cluster++) {
    const center = scatter() * 617 - 308;
    const along = cluster < 180 ? brook(center) : scatter() * 356 - 178;
    const mass = 0.36 + scatter() ** 2 * 1.96;
    if (cluster >= 180 && noise(center / 23, along / 23) < 0.52) continue;
    for (let twig = 0; twig < 4 && count < thickets.count; twig++) {
      const east = center + (scatter() - 0.5) * 11;
      const north = along + (scatter() - 0.5) * 7;
      if (
        Math.abs(east) < 15 ||
        settled(east, north) ||
        lane(east, north) > 46 ||
        cultivated(east, north)
      )
        continue;
      const size = mass * (0.39 + scatter() * 0.68);
      placement.position.set(east, heightAt(east, north) - 0.14, north);
      placement.scale.set(size * 1.41, size * (0.49 + scatter() * 0.52), size * 1.12);
      tint.setScalar(0.42 + scatter() * 0.67);
      for (let leaf = 0; leaf < 3; leaf++) {
        placement.rotation.set(
          (scatter() - 0.5) * 0.45,
          twig + (leaf * Math.PI) / 1.5,
          (scatter() - 0.5) * 0.26,
          'YXZ',
        );
        placement.updateMatrix();
        thickets.setMatrixAt(count, placement.matrix);
        thickets.setColorAt(count++, tint);
      }
    }
  }
  const field = ctx.terrain.island;
  if (field) {
    // Independent seed and trailing slots keep saved trees and existing clumps in place.
    const brush = dice(10302);
    const roll = dice(7432);
    const fronds = new InstancedMesh(bracken(reed), reed, 1500);
    fronds.count = 0;
    fronds.name = 'Woodland verge';
    fronds.receiveShadow = true;
    ctx.scene.add(fronds);
    ctx.terrain.solids?.batches.push(fronds);
    const vergeCluster = (x: number, z: number) => {
      const high = 0.72 + roll() * 0.66;
      for (let n = 0; n < 7 && fronds.count < fronds.instanceMatrix.count; n++) {
        const u = x + (roll() - 0.5) * 7,
          v = z + (roll() - 0.5) * 6;
        if (field.street(u, v) < 5.6 || lane(u, v) > 28 || cultivated(u, v) || settled(u, v))
          continue;
        const y = heightAt(u, v);
        if (y < 0.65) continue;
        const size = high * (0.54 + 0.65 * roll());
        placement.position.set(u, y - 0.04, v);
        placement.rotation.set(0, roll() * tau, 0);
        if (n === 1 && scree.count < scree.instanceMatrix.count) {
          placement.scale.set(size * 0.73, 0.1 + 0.2 * roll(), size * 0.48);
          placement.updateMatrix();
          scree.setMatrixAt(scree.count, placement.matrix);
          scree.setColorAt(scree.count++, tint.setHex(0x95877d).multiplyScalar(0.6 + roll() * 0.6));
        } else {
          placement.scale.set(size, size * (0.62 + roll() * 0.45), size);
          placement.updateMatrix();
          fronds.setMatrixAt(fronds.count, placement.matrix);
          fronds.setColorAt(
            fronds.count++,
            tint.setHex(roll() < 0.33 ? 0xffc993 : 0xc6e2ca).multiplyScalar(0.63 + roll() * 0.54),
          );
        }
      }
    };
    const clump = (x: number, z: number, heather: boolean) => {
      vergeCluster(x, z);
      const size = 0.66 + brush() * 0.88;
      const shade = 0.55 + brush() * 0.55;
      for (let j = 0; j < 4 && count + 3 <= thickets.count; j++) {
        const u = x + (brush() - 0.5) * 4,
          v = z + (brush() - 0.5) * 3;
        if (field.street(u, v) < 5.6 || lane(u, v) > 28 || cultivated(u, v) || settled(u, v))
          continue;
        const y = heightAt(u, v);
        if (y < 0.65) continue;
        const s = size * (0.48 + brush() * 0.68);
        placement.position.set(u, y - 0.09, v);
        placement.scale.set(s * 1.32, s * (0.62 + brush() * 0.38), s);
        tint.setHex(heather ? 0xffb157 : 0x9cd193).multiplyScalar(shade);
        for (let k = 0; k < 3; k++) {
          placement.rotation.set(
            0.18 + brush() * 0.34,
            j + (k * tau) / 3,
            brush() * 0.26 - 0.13,
            'YXZ',
          );
          placement.updateMatrix();
          thickets.setMatrixAt(count, placement.matrix);
          thickets.setColorAt(count++, tint);
        }
      }
    };
    // Golden banks alternate with openings at the switchbacks. Keep the bend itself clear.
    const trail = exits[1];
    for (let i = 5; i < trail.length; i++) {
      const [x, z] = trail[i - 1],
        [u, v] = trail[i];
      const length = Math.hypot(u - x, v - z);
      for (let t = brush(); t < length; t += 1.2 + brush() * 3.6) {
        const side = (brush() < 0.5 ? -1 : 1) * (6.4 + brush() ** 2 * 8);
        const a = x + ((u - x) * t - (v - z) * side) / length;
        const b = z + ((v - z) * t + (u - x) * side) / length;
        if (northPass(a, b)) clump(a, b, brush() < 0.57);
      }
    }
    const crowns = pines.geometry.attributes.roof;
    for (let i = 0; i < pines.count; i++) {
      const x = crowns.getX(i),
        z = crowns.getZ(i);
      if (groves.some((site) => (site.x - x) ** 2 + (site.z - z) ** 2 < 29 ** 2) && brush() < 0.44)
        clump(x, z, brush() < 0.18);
    }
  }
  thickets.count = count;
  thickets.receiveShadow = true;
  ctx.scene.add(thickets);

  const fences = new Carving();
  const wheat = new Carving();
  const bundles = new Carving();
  const bind = dice(122);
  const rake = dice(1013);
  const straw = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  const length = attribute<'float'>('height', 'float');
  const free = fold.y.mul(1.18).add(1).max(0);
  const windward = gust.add(flutter, gustFront.mul(2.6)).mul(free);
  const margin = local.x.add(
    62,
    local.z.add(43).mul(0.53),
    local.z.mul(1.63).sin().mul(0.57),
    local.x.mul(4.2).sin().mul(0.28),
  );
  const remnant = smoothstep(-1.8, 1.3, margin)
    .oneMinus()
    .mul(
      smoothstep(-54, -47, local.z),
      smoothstep(-42, -36, local.z).oneMinus(),
      smoothstep(-76, -68, local.x),
      winter.oneMinus(),
    );
  const close = smoothstep(0.76, 2.16, local.distance(cameraPosition)).oneMinus();
  const reaped = harvest.mul(remnant.oneMinus()).max(close);
  const sway = windward.mul(reaped.mul(-0.97).add(1));
  const clipped = length
    .sub(local.x.mul(5).add(local.z).sin().mul(0.063).add(0.19))
    .max(0)
    .mul(reaped);
  straw.positionNode = local.add(
    vec3(sway.mul(0.16, length), clipped.negate(), sway.mul(0.12, length)),
    fold.mul(length.sub(clipped).max(0)),
  );
  straw.normalNode = up;
  straw.colorNode = vec3(length.mul(0.33).add(0.26)).mul(
    mix(vec3(1), vec3(0.79, 0.85, 0.98), winter),
  );
  const closeFields: Mesh[] = [];
  let ears = new Carving();
  let heights: number[] = [];
  for (const { site, yaw, across, along, width, strip } of plotsOfGrain) {
    const bed = (distance: number, row: number, lift: number): Point => {
      const dx = across + distance * width;
      const dz = along + row + swathBend(distance, strip);
      const east = site.x + dx * Math.cos(yaw) - dz * Math.sin(yaw);
      const north = site.z + dx * Math.sin(yaw) + dz * Math.cos(yaw);
      return [east, heightAt(east, north) + lift, north];
    };
    const clear = ([east, , north]: Point) =>
      lane(east, north, true) < 16 &&
      lane(east + 1.65, north, true) < 24 &&
      lane(east - 1.65, north, true) < 24 &&
      lane(east, north + 1.65, true) < 24 &&
      lane(east, north - 1.65, true) < 24 &&
      Math.abs(north - brook(east)) > 2.5;
    for (let row = 2; row < 13; row += 3.7 + rake()) {
      const phase = rake() * tau;
      for (let blade = 0; blade < 356; blade++) {
        const travel = rake();
        const wave = Math.sin(travel * 16 + phase);
        if (wave + rake() < 0.06) continue;
        const spread = (rake() + rake() - 1) * 1.1;
        const root = bed(travel, row + wave * 0.29 + spread, 0.05);
        if (!clear(root)) continue;
        bundles.at(root, yaw + rake() * 1.16 - 0.58 + wave * 0.38);
        bundles.face(
          [0xc39854, 0x986b33, 0xdaba73][blade % 3],
          [-0.49, 0, -0.018],
          [0.47 + rake() * 0.37, 0.03, 0.038],
          [-0.16, 0.04 + rake() * 0.041, 0.027],
        );
      }
    }
    const stacks = 1 + Math.floor(bind() * 3);
    for (let stack = 0; stack < stacks; stack++) {
      const root = bed((stack + 0.23 + bind() * 0.62) / stacks, 2 + bind() * 9, 0);
      if (!clear(root)) continue;
      const loose = stack === 0 && strip !== 0;
      bundles.at(root, yaw + bind() * tau, 0.7 + bind() * 0.42);
      const number = loose ? 2 : 3 + Math.floor(bind() * 4);
      for (let sheaf = 0; sheaf < number; sheaf++) {
        const angle = (sheaf * tau) / number;
        const across = loose ? 0.96 - sheaf * 0.29 : Math.cos(angle) * 0.57;
        const along = loose ? sheaf * 0.83 - 0.46 : Math.sin(angle) * 0.57;
        const height = loose ? 0.33 + bind() * 0.29 + sheaf * 0.54 : 1.19 + bind() * 0.53;
        const lean = loose ? 1.98 - sheaf * 0.4 : 0.64;
        bundles.lathe(
          sheaf % 2 ? 0xa3773d : 0xbc9351,
          across,
          along,
          [
            [-0.24, 0.49],
            [height * 0.47, 0.2, 0.19, -across * lean * 0.57, -along * 0.38],
            [height, 0.28, 0.24, -across * lean, -along * 0.55],
            [height + 0.12, 0, 0, -across * lean, -along * 0.52],
          ],
          7,
        );
        for (let straw = 0; straw < 16; straw++) {
          const tip = across * (1 - lean) + bind() * 0.86 - 0.43;
          const waist = across * (1 - lean * 0.57);
          const edge = (tau * straw) / 16;
          const rim = along * 0.59 + Math.cos(edge) * 0.21;
          const flare = waist + Math.sin(edge) * 0.21;
          bundles.face(
            straw % 2 ? 0xd2ad65 : 0x977442,
            [flare - 0.044, height * 0.46, rim],
            [flare + 0.044, height * 0.46, rim + 0.038],
            [
              tip + Math.sin(edge) * 0.16,
              height + 0.09 + bind() * 0.47,
              along * 0.46 + bind() * 0.74 - 0.37,
            ],
          );
          bundles.face(
            straw % 3 ? 0xd0a251 : 0x886431,
            [across + Math.sin(edge) * 0.52, -0.12, along + Math.cos(edge) * 0.52],
            [flare - 0.027, height * 0.49, rim],
            [flare + 0.031, height * 0.49, rim + 0.03],
          );
        }
      }
      if (!loose)
        bundles.lathe(
          0x5f4024,
          0,
          0,
          [
            [0.66, 0.67],
            [0.77, 0.66],
          ],
          10,
        );
    }
    for (let index = 0; index <= 11 && strip === 0; index++) {
      const [east, level, north] = bed(index / 11, 0, 0.48);
      if (lane(east, north, true) > 54) continue;
      fences.block(0x513c2a, east, level, north, 0.16, 1.23 + random() * 0.16, 0.17, yaw);
      const next = bed((index + 1) / 11, 0, 0);
      if (index === 11 || lane(next[0], next[2], true) > 54 || random() < 0.07) continue;
      ctx.terrain.solids?.add('fence', east, north, 0.09, 0.94, next[0], next[2]);
      for (const height of [0.43, 0.86])
        fences.beam(0x73543a, bed(index / 11, 0, height), bed((index + 1) / 11, 0, height), 0.12);
    }
    for (let course = 0; course < 3; course++) {
      const blocks = Math.round(Math.abs(width) / 1.25);
      for (let index = 0; index < blocks; index++) {
        const root = bed((index + 0.32 + (course % 2) * 0.45) / blocks, 13.79, 0);
        if (!clear(root) || (course === 2 && random() < 0.18)) continue;
        const color = [0x58554c, 0x766f60, 0x938673][Math.floor(random() * 2 + course * 0.45)];
        fences.block(
          color,
          root[0],
          root[1] + course * 0.34 + 0.047,
          root[2],
          1.19 + random() * 0.17,
          0.42 + random() * 0.14,
          0.92 - course * 0.16,
          yaw + random() * 0.22 - 0.11,
        );
      }
    }
    for (let row = 0; row < 14; row++) {
      for (let segment = 0; segment < 34; segment++) {
        const start = (segment + rake() * 0.43 - 0.25) / 34;
        const end = start + (1.1 + rake() * 0.26) / 34;
        const edge = Math.min(row, 13 - row, segment, 33 - segment);
        if (edge < 3 && rake() > 0.52 + edge * 0.2) continue;
        const depth = 0.56 + row * 0.94 + random() * 0.4 + Math.sin(start * 21 + row) * 0.17;
        const height =
          (0.7 + strip * 0.21 + random() * 0.24) * (edge < 2 ? 0.48 + rake() * 0.52 : 1);
        const root = bed(start, depth, -0.06);
        if (!clear(root) || !clear(bed(end, depth, 0))) continue;
        const hue = [0xbfba92, 0xe7cd94, 0xffefba][strip];
        const fringe =
          edge < 2 || !clear(bed(start, depth + 1.31, 0)) || !clear(bed(start, depth - 1.31, 0));
        if (!fringe)
          wheat.face(
            hue,
            root,
            bed(start - 0.005, depth + 0.09, height),
            bed(end + 0.003, depth + 0.17, height * (0.79 + rake() * 0.39)),
            bed(end, depth, -0.06),
          );
        const density = fringe ? 9 : 4;
        for (let stem = 0; stem < density; stem++) {
          const [east, base, north] = bed(
            start + (stem + random()) / (34 * density),
            depth + (random() - 0.5) * (fringe ? 0.88 : 0.46),
            0,
          );
          const tall = height * (0.83 + random() * 0.32);
          ears.at([east, base, north], yaw + random() * 1.58);
          ears.face(0xa08246, [-0.016, -0.06, 0], [0.016, -0.06, 0], [0.14, tall, 0.1]);
          const husk = [0xa1844c, 0xbf9146, 0xd8aa56][strip];
          ears.face(
            husk,
            [0.12, tall - 0.1, 0.09],
            [0.113, tall, 0.1],
            [0.18, tall + 0.119, 0.14],
            [0.16, tall, 0.105],
          );
          ears.face(
            0x988143,
            [0.046, tall * 0.3, 0.03],
            [0.069, tall * 0.39, 0.053],
            [0.05 + Math.sin(east * 9) * 0.12, tall * 0.72, 0.17],
          );
          heights.push(
            -0.06,
            -0.06,
            tall,
            tall - 0.1,
            tall,
            tall + 0.119,
            tall,
            tall * 0.3,
            tall * 0.39,
            tall * 0.72,
          );
        }
      }
    }
    if (strip === 2) {
      const seed = ears.mesh(straw);
      seed.geometry.setAttribute('height', new Float32BufferAttribute(heights, 1));
      seed.geometry.computeBoundingSphere();
      seed.receiveShadow = true;
      ctx.scene.add(seed);
      closeFields.push(seed);
      ears = new Carving();
      heights = [];
    }
  }
  for (let straw = 0; straw < 476; straw++) {
    const travel = bind();
    const east = -67 + 15 * travel + bind() - 0.5;
    const north =
      -33 - 10 * travel + Math.sin(travel * 8) * 0.86 + (bind() - 0.5) * (1 + 2 * bind());
    bundles.at([east, heightAt(east, north) + 0.055, north], bind() * 1.85 - 1.24);
    bundles.face(
      straw % 3 ? 0xc69c5a : 0x90713d,
      [-0.28, 0, -0.025],
      [0.42 + bind() * 0.25, 0.035, 0],
      [-0.31, 0, 0.045],
    );
  }
  if (ctx.sim.year.household) northTrail(fences, ctx.terrain);
  const rail = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  const knots = paint.sample(positionWorld.xz.mul(0.33).add(positionWorld.y.mul(1.69))).g;
  rail.colorNode = vec3(knots.mul(1.15).add(0.7));
  if (ctx.sim.year.household) ctx.scene.add(millCart(ctx.terrain, rail));
  const plots = fences.mesh(rail);
  ctx.terrain.solids?.walls(plots, 'fence');
  plots.castShadow = plots.receiveShadow = true;
  const cutStraw = rail.clone();
  cutStraw.positionNode = local.sub(vec3(0, close.mul(2.19), 0));
  const sheaves = bundles.mesh(cutStraw);
  sheaves.castShadow = sheaves.receiveShadow = true;
  const grain = new MeshLambertNodeMaterial({
    vertexColors: true,
    side: DoubleSide,
    map: foliage('crop'),
    alphaTest: 0.24,
    alphaToCoverage: true,
  });
  grain.positionNode = local.add(
    vec3(sway.mul(0.16), harvest.mul(-1.2), sway.mul(0.12)).mul(uv().y),
    fold.mul(uv().y),
  );
  grain.normalNode = up;
  grain.opacityNode = smoothstep(0, 0.039, uv().x.oneMinus().min(uv().x));
  const stalks = wheat.mesh(grain);
  const uvs = new Float32Array(stalks.geometry.attributes.position.count * 2);
  for (let index = 0; index < uvs.length; index += 8) uvs.set([0, 0, 0, 1, 1, 1, 1, 0], index);
  stalks.geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  stalks.castShadow = stalks.receiveShadow = true;
  ctx.scene.add(plots, stalks, sheaves);

  const grass = new MeshLambertNodeMaterial({ side: DoubleSide, vertexColors: true });
  grass.normalNode = up;
  const tips = new Carving();
  const seed = dice(476);
  for (let stem = 0; stem < 11; stem++) {
    const low = stem < 5;
    const across = seed() - 0.5;
    tips.at([across, 0, seed() * 0.61 - 0.3], seed() * 2.8 - 1.4);
    const width = 0.021 + seed() * 0.021;
    const lean = (low ? 0.32 : 0.14) * (0.62 + seed()) + across * 0.39;
    const high = low ? 0.17 + seed() * 0.32 : 0.39 + seed() * 0.65;
    const hue = [0x94804a, 0x6d733f, 0xb59b60, 0x545e35][stem % 4];
    const elbow: Point = [lean * 0.32 + width * 0.64, high * 0.63, 0.032];
    const reverse: Point = [elbow[0] - width * 1.36, elbow[1], 0.032];
    tips.face(hue, [-width, 0, 0], [width, 0, 0], elbow, reverse);
    tips.face(hue, reverse, elbow, [lean, high, 0.094]);
  }
  const blade = tips.mesh(grass).geometry;
  // Retain the valley's short fade. On open ground the chase camera looks further ahead.
  const outer = smoothstep(0, 10, local.x.abs().sub(320).max(local.z.sub(8).abs().sub(200)));
  const fade = smoothstep(
    outer.mul(10).add(14),
    outer.mul(13).add(26),
    local.distance(cameraPosition),
  ).max(close);
  const bladeHeight = attribute<'float'>('bladeHeight', 'float');
  grass.positionNode = local.add(
    vec3(windward.mul(0.25), fade.negate(), windward.mul(0.11))
      .add(fold)
      .mul(positionGeometry.y, bladeHeight),
  );
  grass.colorNode = vec3(positionGeometry.y.mul(1.17).add(0.38));
  const tiles: { patch: InstancedMesh; east: number; north: number }[] = [];
  const size = patchSize;
  const density = Math.ceil((ctx.quality === 'high' ? 1550 : 880) * (size / 32) ** 2);
  const newPatch = () => {
    const patchGeometry = new BufferGeometry();
    patchGeometry.index = blade.index;
    patchGeometry.attributes = { ...blade.attributes };
    const heights = new InstancedBufferAttribute(new Float32Array(density), 1);
    patchGeometry.setAttribute('bladeHeight', heights);
    const patch = new InstancedMesh(patchGeometry, grass, density);
    patch.receiveShadow = true;
    patch.matrixAutoUpdate = false;
    return { patch, heights };
  };
  for (let east = -320; east < 320; east += size) {
    for (let north = -192; north < 192; north += size) {
      const { patch, heights } = newPatch();
      count = 0;
      for (let index = 0; index < density; index++) {
        const across = east + random() * size;
        const along = north + random() * size;
        const high = heightAt(across, along);
        const traffic = lane(across, along);
        if (
          high < 0.02 ||
          traffic > 35 + random() * 54 ||
          (Math.abs(across) > 273 && Math.abs(along) < 10) ||
          (Math.abs(across) < 20 && fordDistance(along) < 4)
        )
          continue;
        const growth = noise(across * 0.19 + along * 0.24, along * 0.55);
        const tangle = noise(across * 0.82, along * 1.1);
        const tall =
          (0.17 + (0.57 + random() * 0.52) * growth ** 1.39 + 0.21 * tangle) *
          (1 - traffic * 0.009);
        placement.position.set(across, high - 0.039, along);
        placement.scale.set(0.66 + tangle * 0.57, tall, 0.75 + growth * 0.33);
        heights.setX(count, tall);
        placement.rotation.set(0, random() * 3.14 - 1.6 + tangle * 1.21, 0);
        const shade = 0.52 + random() * 0.63;
        // Cull after the seeded rolls so nearby grass keeps its placement.
        if (Math.abs(across + 241) < 39 && Math.abs(along) < 7.1) continue;
        if (ctx.sim.year.household && prisonPaving(across, along)) continue;
        // Match the worn centre of each kitchen passage in land.ts.
        if (
          ctx.sim.year.household &&
          along > 7 &&
          along < 13.75 &&
          Math.abs(Math.abs(across + 259) - 5.65) < 1.5
        )
          continue;
        if ((across - threshold[0]) ** 2 + (along - threshold[2]) ** 2 < 2.55 ** 2) continue;
        placement.updateMatrix();
        patch.setMatrixAt(count, placement.matrix);
        patch.setColorAt(count++, tint.setScalar(shade));
      }
      patch.count = count;
      patch.computeBoundingSphere();
      tiles.push({ patch, east, north });
    }
  }
  // Recycle the same buffers beyond Ardea. A 5x5 ring covers the 39 m wind fade.
  const fringe = new Map<number, ReturnType<typeof newPatch> & { i: number; j: number }>();
  const streamGrass = (eye: Vector3) => {
    const field = ctx.terrain.island;
    if (!field) return;
    const u = Math.floor(eye.x / size),
      v = Math.floor(eye.z / size);
    const active = winter.value < 0.86 && !field.local && eye.y - heightAt(eye.x, eye.z) < 41;
    for (const slot of fringe.values()) {
      if (!active || Math.abs(slot.i - u) > 2 || Math.abs(slot.j - v) > 2)
        slot.patch.removeFromParent();
    }
    if (!active || (Math.abs(eye.x) < 260 && Math.abs(eye.z) < 132)) return;
    for (let i = u - 2; i <= u + 2; i++)
      for (let j = v - 2; j <= v + 2; j++) {
        const east = i * size,
          north = j * size;
        if (east >= -320 && east + size <= 320 && north >= -192 && north + size <= 208) continue;
        const key = (((i % 5) + 5) % 5) * 5 + (((j % 5) + 5) % 5);
        let slot = fringe.get(key);
        if (!slot) {
          slot = { ...newPatch(), i: Infinity, j: Infinity };
          fringe.set(key, slot);
        }
        const { patch, heights } = slot;
        if (slot.i !== i || slot.j !== j) {
          slot.i = i;
          slot.j = j;
          patch.count = 0;
          verge(field, heightAt, east, north, density, (x, y, z, h, yaw, shade) => {
            placement.position.set(x, y - 0.04, z);
            placement.scale.set(1, h, 1);
            placement.rotation.set(0, yaw, 0);
            placement.updateMatrix();
            heights.setX(patch.count, h);
            patch.setMatrixAt(patch.count, placement.matrix);
            patch.setColorAt(patch.count++, tint.setScalar(shade));
          });
          if (patch.count) {
            heights.needsUpdate =
              patch.instanceMatrix.needsUpdate =
              patch.instanceColor!.needsUpdate =
                true;
            patch.computeBoundingSphere();
          }
        }
        if (patch.count && !patch.parent) ctx.scene.add(patch);
      }
  };
  const lastEye = new Vector3(Infinity, 0, 0);
  let lastWinter = -1;
  let lastHarvest = -1;
  ctx.frame(() => {
    const eye = ctx.camera.position;
    eyeLevel.value = eye.y;
    if (
      lastWinter === winter.value &&
      lastHarvest === harvest.value &&
      lastEye.distanceToSquared(eye) < 0.64
    )
      return;
    lastWinter = winter.value;
    lastHarvest = harvest.value;
    lastEye.copy(eye);
    streamGrass(eye);

    const nearGround = eye.y < 87;
    nearbyGravel.visible = nearGround && ctx.mode !== 'cinematic';
    gravel.visible = !nearbyGravel.visible;
    gravel.count = nearGround ? gravelCount : shingleCount;
    reeds.visible = eye.x * eye.x + eye.y * eye.y < 174 ** 2;
    thickets.visible = winter.value < 0.57 && eye.y < 145;
    plots.castShadow = stalks.castShadow = sheaves.castShadow = nearGround;
    stalks.visible = harvest.value < 0.85;
    sheaves.visible = harvest.value > 0.78 && winter.value < 0.15;
    for (const field of closeFields) {
      field.visible =
        winter.value < 0.5 &&
        field.geometry.boundingSphere!.center.distanceToSquared(ctx.camera.position) < 86 ** 2;
    }
    for (const { patch, east, north } of tiles) {
      const dx = Math.max(east - eye.x, eye.x - east - size, 0);
      const dz = Math.max(north - eye.z, eye.z - north - size, 0);
      const dy = Math.max(0, eye.y - patch.boundingSphere!.center.y - 20);
      const nearby = winter.value < 0.86 && dx * dx + dy * dy + dz * dz < 27 ** 2;
      if (nearby && !patch.parent) ctx.scene.add(patch);
      else if (!nearby && patch.parent) patch.removeFromParent();
    }
  });
}
