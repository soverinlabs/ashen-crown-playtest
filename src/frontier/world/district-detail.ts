import { Color, DoubleSide, InstancedMesh, Object3D } from 'three/webgpu';
import { intakeEnd, intakeRoad } from '../../sim/intake-road';
import { sideStreet, streets } from './ardea';
import { prisonPaving } from './riverside';
import { Carving, dice, noise, tau, type Point } from './paint';
import { townhouse } from './frontage';
import { landings } from './ferries';
import { habitat, settlements, tile, type Island, type lots, type yards } from './island';

// Survey IDs. Keep the trial on the two measured routes.
export const shipyards = 20,
  foundry = 1;

// Low, worn shoulders. The exposed faces break toward the wheel track, with
// fine stems in the sheltered seam on the other side of the stone.
export function shoulderBatch() {
  const c = new Carving();
  for (let i = 0; i < 3; i++) {
    const colour = [0x8e7761, 0xc4b297, 0xb59d81][i];
    c.at([i === 1 ? 0 : -0.1, -0.048, (i - 1) * 0.46], 0, [0.85, 1.18, 0.62][i]);
    const rim: Point[] = [
      [-0.2, 0.09, -0.15],
      [-0.08, 0.19, 0.16],
      [0.13, 0.16, 0.1],
      [0.08, 0.17, -0.19],
    ];
    const foot = ([u, , v]: Point): Point => [u * 1.52, -0.06, v * 1.44];
    c.shadedQuad(colour, rim[0], rim[1], rim[2], rim[3], 0.73, 1.37, 0.96, 1.25);
    for (let j = 0; j < 4; j++) {
      const a = rim[j],
        b = rim[(j + 1) % 4];
      c.shadedQuad(colour, foot(a), a, b, foot(b), 0.28, 0.94);
    }
  }
  c.at([0.19, -0.08, 0.21]);
  for (let i = 0; i < 6; i++) {
    const h = 0.3 + 0.27 * noise(i, 25);
    const x = Math.cos(i * 2.4) * 0.23,
      z = Math.sin(i * 2.4) * 0.31;
    c.shadedQuad(
      i % 3 ? 0x9b9e49 : 0xe2c272,
      [0, 0, 0],
      [x * 0.58 - z * 0.18, h * 0.69, z * 0.64 + x * 0.18],
      [x, h, z],
      [x * 0.32 + z * 0.18, h * 0.5, z * 0.35 - x * 0.18],
      0.24,
      0.85,
      1.41,
      0.67,
    );
  }
  const { geometry, material } = c.mesh();
  material.side = DoubleSide;
  return new InstancedMesh(geometry, material, 1536);
}

const minerals = {
  meadow: 0xfff4de,
  forest: 0xb5c9b8,
  alpine: 0xcedaff,
  desert: 0xffce93,
  marsh: 0xa0b89d,
};

// Use the surveyed centerlines for both sides of the seam. Only the active
// 3x3 ground tiles get this detail. Leave the two hand-dressed cores intact.
export function dressShoulders(
  mesh: InstancedMesh,
  field: Island,
  cx: number,
  cz: number,
  ground: (x: number, z: number) => number,
  blocked: (x: number, z: number) => boolean,
) {
  mesh.count = 0;
  const centerX = (cx + 0.5) * tile,
    centerZ = (cz + 0.5) * tile;
  const reach = tile * 1.5;
  const pose = new Object3D(),
    tint = new Color();
  const inside = (x: number, z: number, r: number) =>
    Math.abs(x - centerX) < reach + r && Math.abs(z - centerZ) < reach + r;
  const special = [settlements[shipyards], settlements[foundry]];
  const gate = intakeRoad(intakeEnd);
  const used = new Set<number>();
  function patch(x: number, z: number, yaw: number) {
    if (!inside(x, z, 0) || mesh.count >= mesh.instanceMatrix.count) return;
    const key = Math.floor(x) * 65536 + Math.floor(z);
    if (used.has(key) || field.street(x, z) < 3.66 || sideStreet(x, z) < 3.66 || prisonPaving(x, z))
      return;
    // The market road crosses the painted east track at (-187, -9).
    // Leave the whole fork open and both tangents free for the carriage.
    if (x > -271 && x < gate.x + 16 && Math.abs(z) < 6) return;
    if (Math.abs(x - gate.x) < 16 && z >= -16 && z < 6) return;
    if (Math.abs(x - gate.x) < 3.91 && z >= gate.z && z < 0) return;
    for (const berth of landings)
      if (Math.abs(x - berth.x) < 9 && Math.abs(z - berth.z) < 10) return;
    for (const site of special) if ((x - site.x) ** 2 + (z - site.z) ** 2 < 72 ** 2) return;
    const y = ground(x, z);
    if (y < 0.64 || blocked(x, z)) return;
    const a = Math.sin(yaw),
      b = Math.cos(yaw);
    const front = ground(x + a * 0.64, z + b * 0.64);
    const back = ground(x - a * 0.64, z - b * 0.64);
    const right = ground(x + b * 0.4, z - a * 0.4);
    const left = ground(x - b * 0.4, z + a * 0.4);
    if (
      Math.abs(front + back - 2 * y) > 0.085 ||
      Math.abs(right + left - 2 * y) > 0.06 ||
      Math.abs(front - back) > 0.42 ||
      Math.abs(right - left) > 0.28
    )
      return;
    const grain = noise(z, x);
    pose.position.set(x, y, z);
    pose.rotation.set(
      -Math.atan((front - back) / 1.28),
      yaw,
      Math.atan((right - left) / 0.8),
      'YXZ',
    );
    pose.scale.set(0.62 + grain * 0.67, 0.6 + noise(x, z) * 0.76, 0.56 + grain * 0.55);
    pose.updateMatrix();
    mesh.setColorAt(
      mesh.count,
      tint.setHex(minerals[habitat(x, z, y)]).multiplyScalar(0.74 + grain * 0.62),
    );
    mesh.setMatrixAt(mesh.count++, pose.matrix);
    used.add(key);
  }
  function verge(x: number, z: number, yaw: number, gap: number) {
    for (const sign of [-1, 1]) {
      const n = noise(x * 0.16 + sign * 13, z * 0.16);
      if (n < gap) continue;
      const width = sign * (3.69 + 1.44 * noise(z + sign, x));
      const stagger = (noise(z * 1.13 + 32, x - sign * 12) - 0.5) * 1.13;
      patch(
        x + Math.cos(yaw) * width + stagger * Math.sin(yaw),
        z - Math.sin(yaw) * width + stagger * Math.cos(yaw),
        yaw + (sign < 0 ? Math.PI : 0) + (n - 0.5) * 0.52,
      );
    }
  }
  function strip(x: number, z: number, dx: number, dz: number, town: boolean) {
    if (!inside(x + dx / 2, z + dz / 2, Math.max(Math.abs(dx), Math.abs(dz)) / 2 + 6)) return;
    const yaw = Math.atan2(dx, dz);
    const count = Math.ceil(Math.hypot(dx, dz) / (town ? 4.4 : 3.1));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.2 + 0.6 * noise(x + i, z)) / count;
      verge(x + dx * t, z + dz * t, yaw, town ? 0.51 : 0.42);
    }
  }
  if (inside(-223, -52, 127)) {
    for (let t = -211; t < intakeEnd - 12; t += 1.46) {
      const p = intakeRoad(t);
      verge(p.x, p.z, p.yaw, 0.46);
    }
    for (let j = 2; j < streets.length; j++) {
      if (j === 4) continue;
      const lane = streets[j];
      for (let i = 1; i < lane.length; i++) {
        const [x, z] = lane[i - 1];
        strip(x, z, lane[i][0] - x, lane[i][1] - z, true);
      }
    }
  }
  for (const { x, z, dx, dz } of field.routes) strip(x, z, dx, dz, false);
  for (const site of settlements) {
    if (!inside(site.x, site.z, site.span * 22 + 45)) continue;
    for (const line of site.lanes)
      if (field.streets.has(line)) strip(line.x, line.z, line.dx, line.dz, true);
  }
}

function verge(coast: boolean) {
  const c = new Carving();
  const random = dice(coast ? 84 : 337);
  // Only the top of the gravel breaks the surface. Avoid hidden rings under every clump.
  for (let i = 0; i < 4; i++) {
    const x = random() * 1.2 - 0.6,
      z = random() * 0.76 - 0.38;
    c.at([x, 0, z], random() * tau, 0.1 + random() * 0.18);
    const edge = (k: number): Point => [
      Math.cos((k * tau) / 5),
      -0.23,
      0.82 * Math.sin((k * tau) / 5),
    ];
    for (let j = 0; j < 5; j++) {
      c.face(i % 2 ? 0x97836b : 0x70685a, edge(j), [0.19, 0.56, 0], edge(j + 1));
    }
  }
  for (let clump = 0; clump < 4; clump++) {
    c.at(
      [random() * 1.1 - 0.55, -0.064, random() * 0.9 - 0.45],
      random() * tau,
      0.55 + random() * 0.5,
    );
    for (let i = 0; i < 10; i++) {
      const angle = i * 2.4,
        x = Math.sin(angle),
        z = Math.cos(angle);
      const reach = 0.15 + random() * 0.45,
        h = 0.88 - reach + random() * 0.2;
      const mid: Point = [x * reach * 0.45, h * 0.72, z * reach * 0.45];
      const w = coast ? 0.048 : 0.082;
      const dye = coast ? (i % 3 ? 0x909442 : 0xd8ad59) : i % 3 ? 0x5b7a31 : 0x9db84e;
      c.shadedQuad(
        dye,
        [0, 0, 0],
        [mid[0] - w * z, mid[1], mid[2] + w * x],
        [x * reach, h, z * reach],
        [mid[0] + w * z, mid[1], mid[2] - w * x],
        0.21,
        0.94,
        1.48,
        0.82,
      );
    }
  }
  const mesh = c.mesh();
  mesh.material.side = DoubleSide;
  return mesh;
}

function reef() {
  const c = new Carving(),
    random = dice(56);
  for (let i = 0; i < 9; i++) {
    const r = i === 0 ? 1 : 0.18 + random() * 0.47;
    c.at(i ? [random() * 2.1 - 1, 0.02, random() * 1.6 - 0.8] : [0, 0, 0], random() * tau, r);
    c.lathe(
      0x504c42,
      0,
      0,
      [
        [-1.7, 1, 0.89],
        [-0.08, 1.02, 0.82],
        [0.13, 0.95, 0.68, 0.04],
      ],
      7,
    );
    c.lathe(
      i % 2 ? 0x998368 : 0x827562,
      0,
      0,
      [
        [0.13, 0.95, 0.68, 0.04],
        [0.36, 0.78, 0.61, 0.13],
        [0.51, 0.49, 0.29, 0.26],
        [0.54, 0, 0, 0.22],
      ],
      7,
    );
  }
  return c.mesh();
}

function scatter(model: ReturnType<Carving['mesh']>, points: Point[]) {
  const mesh = new InstancedMesh(model.geometry, model.material, points.length);
  const pose = new Object3D();
  points.forEach(([x, y, z], i) => {
    pose.position.set(x, y, z);
    pose.rotation.y = tau * noise(z, x);
    pose.scale.setScalar(0.59 + noise(x, z) * 0.81);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
  });
  mesh.receiveShadow = true;
  return mesh;
}

export function districtDetail(
  field: Island,
  id: number,
  homes: ReturnType<typeof lots>,
  plots: ReturnType<typeof yards>,
) {
  const site = settlements[id],
    coast = id === shipyards;
  const landing = landings[1];
  const banks: Point[] = [],
    leaves: Point[] = [];
  const random = dice(id * 781);
  // Sample the actual contour. Leave the jetty, both hulls and the landing clear.
  if (coast) {
    // Walk the north-facing bank at sub-tile spacing, from sea towards land.
    for (let x = landing.x - 68; x < landing.x + 68; x += 0.55 + random() * 0.4) {
      if (Math.abs(x - landing.x) < 9) continue;
      for (let z = landing.z - 31; z < landing.z + 26; z += 1) {
        const lo = field.floor(x, z),
          hi = field.floor(x, z + 1);
        if (lo >= -0.06 || hi < -0.06) continue;
        const edge = z + (-0.06 - lo) / (hi - lo);
        if (field.street(x, edge) < 4) break;
        banks.push([x, -0.06, edge]);
        if (noise(x * 0.11, edge * 0.11) > 0.43) {
          for (let i = 0; i < 4; i++) patch(x, edge + 1 + random() * 2.4);
        }
        break;
      }
    }
  }
  function patch(x: number, z: number) {
    if (field.street(x, z) < 3.45) return;
    const y = field.floor(x, z);
    if (
      y < 0.56 ||
      Math.abs(y - field.floor(x + 0.6, z + 0.6)) > 0.19 ||
      Math.abs(y - field.floor(x - 0.6, z - 0.6)) > 0.19
    )
      return;
    leaves.push([x, y, z]);
  }
  for (const plot of plots)
    if (plot.h) {
      for (let i = 0; i < 15; i++) {
        const radius = 0.55 + random() * 1.55;
        patch(plot.x + Math.cos(i * 2.4) * radius, plot.z + Math.sin(i * 2.4) * radius);
      }
    }
  for (const b of homes) {
    if (b.style >= 3 || b.trade !== undefined || b.civic !== undefined) continue;
    for (const side of [-1, 1])
      for (let k = 0; k < 6; k++) {
        const a = side * (3.85 + random() * 0.6) * b.size,
          d = (k - 2.5) * b.size;
        patch(
          b.u + a * Math.cos(b.yaw) + d * Math.sin(b.yaw),
          b.v + d * Math.cos(b.yaw) - a * Math.sin(b.yaw),
        );
      }
  }
  // Clumps thin out between the yards and open pasture. Keep long sightlines.
  for (let i = 0; i < (coast ? 135 : 440); i++) {
    const x = site.x + (random() - 0.5) * 251,
      z = site.z + (random() - 0.5) * 251;
    if (Math.hypot(x - site.x, z - site.z) < 68 || noise(x * 0.041, z * 0.041) < 0.43) continue;
    for (let k = 0; k < 8; k++) patch(x + random() * 5, z + random() * 3);
  }
  const meshes = [scatter(verge(coast), leaves)];
  if (banks.length) meshes.push(scatter(reef(), banks));
  const fronts = homes.filter(
    (b) =>
      b.civic === 5 ||
      (b.civic === undefined && b.trade === undefined && townhouse(b.style, b.u, b.v, site.span)),
  );
  dress(shades(coast), fronts);
  dress(
    hangings(coast),
    homes.filter((b) => b.civic !== undefined && b.civic !== 5),
  );
  function dress(cloth: ReturnType<Carving['mesh']>, fronts: typeof homes) {
    if (!fronts.length) return;
    const sails = new InstancedMesh(cloth.geometry, cloth.material, fronts.length);
    const pose = new Object3D();
    fronts.forEach(({ u, v, y, yaw, size, civic }, i) => {
      pose.position.set(u, y, v);
      pose.rotation.y = yaw;
      pose.scale.set(
        size,
        size * (civic !== undefined ? 0.95 + 0.14 * noise(u, v) : 0.87 + 0.3 * noise(u, v)),
        size,
      );
      pose.updateMatrix();
      sails.setMatrixAt(i, pose.matrix);
    });
    sails.castShadow = sails.receiveShadow = true;
    meshes.push(sails);
  }
  return meshes;
}

// Fasten the cloth to the upper floor so it cannot compete with folding shop counters.
function shades(coast: boolean) {
  const c = new Carving();
  const trim = coast ? 0x28666a : 0x863525;
  const oak = 0x533521;
  for (const side of [-1, 1]) {
    c.at([0, 0, 0], side > 0 ? 0 : Math.PI);
    for (const x of [-3.05, 3.05]) {
      c.beam(oak, [x, 3.65, 3.12], [x, 4.21, 4.28], 0.115);
      c.beam(oak, [x, 5, 3.08], [x, 4.2, 4.32], 0.125);
      c.block(0x382820, x, 4.18, 4.28, 0.17, 0.17, 0.17);
    }
    c.block(oak, 0, 4.17, 4.27, 6.52, 0.11, 0.11);
    for (let i = 0; i < 13; i++) {
      const left = (i - 6.5) * 0.49,
        right = left + 0.49;
      const dye = i % 2 ? 0xedd297 : trim;
      const hem = (x: number) => 4.32 - 0.09 * (1 - (x * x) / 11);
      const edge = (x: number): Point => [x, hem(x), 4.35];
      c.shadedQuad(
        dye,
        [left, 5.04, 3.05],
        edge(left),
        edge(right),
        [right, 5.04, 3.05],
        0.57,
        1.1,
      );
      c.shadedQuad(
        dye,
        edge(left),
        [left + 0.04, hem(left) - 0.18, 4.38],
        [(left + right) / 2, hem(left) - 0.24, 4.37],
        edge(right),
        0.98,
        0.64,
      );
    }
  }
  const mesh = c.mesh();
  mesh.material.side = DoubleSide;

  return mesh;
}

// Embroidered hangings on the solid piers beside public entrances.
function hangings(coast: boolean) {
  const c = new Carving();
  const brass = 0xefbc5b,
    dye = coast ? 0x186770 : 0x913021;
  for (const sign of [-1, 1]) {
    c.at([0, 0, 0], sign > 0 ? 0 : Math.PI);
    for (const x of [-2.41, 2.41]) {
      c.block(0x4f3021, x, 4.26, 3.2, 1.59, 0.09, 0.32);
      for (const side of [-1, 1]) {
        c.block(brass, x + side * 0.76, 4.26, 3.31, 0.1, 0.14, 0.12);
        c.block(brass, x + side * 0.53, 2.95, 3.365, 0.044, 2.6, 0.031);
      }
      for (let i = 0; i < 12; i++) {
        const u = x + (i - 5.5) * 0.1;
        const h = 2.66 - 0.54 * Math.abs(u - x);
        c.block(i % 3 ? dye : coast ? 0x15515a : 0x742416, u, 4.27 - h / 2, 3.32, 0.102, h, 0.065);
      }
      if (coast) {
        c.block(brass, x, 2.99, 3.38, 0.081, 1.32, 0.035);
        c.block(brass, x, 3.42, 3.38, 0.54, 0.07, 0.035);
      }
      for (const side of [-1, 1]) {
        c.beam(brass, [x, 2.33, 3.38], [x + side * 0.38, 2.68, 3.38], 0.078, 0.035);
        if (!coast)
          for (const h of [2.73, 3.12])
            c.beam(brass, [x, h, 3.38], [x + side * 0.32, h + 0.38, 3.38], 0.14, 0.035);
      }
    }
  }
  return c.mesh();
}
