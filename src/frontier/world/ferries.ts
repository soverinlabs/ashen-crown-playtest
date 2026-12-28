import { riverStop } from './dealer';
import { unit } from '../world/scale';
import { Carving, dice, paint } from './paint';
import {
  attribute,
  bumpMap,
  cameraPosition,
  positionWorld,
  mix,
  normalView,
  positionViewDirection,
  smoothstep,
  vec2,
  vec3,
} from 'three/tsl';
import {
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshLambertNodeMaterial,
  MeshStandardNodeMaterial,
  type BufferGeometry,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sculpt, soldier } from '../army/sculpt';
import type { FrontierContext } from '../types';

export const landings = [
  { u: 2465 / 3, v: 1097 / 3, town: [824, 341], name: 'Epidaurus', yaw: 0 },
  { u: 2462 / 3, v: 1133 / 3, town: [820, 386], name: 'Shipyards', yaw: Math.PI },
  { u: 2229 / 3, v: 1325 / 3, town: [708, 438], name: 'Mainland', yaw: Math.PI / 2 },
  { u: 2300 / 3, v: 1332 / 3, town: [775, 445], name: 'West Landing', yaw: -Math.PI / 2 },
].map((s) => ({ ...s, x: (s.u - 546) / unit, z: (s.v - 363) / unit }));

export function crossing(x: number, z: number) {
  const index = landings.findIndex((d) => (x - d.x) ** 2 + (z - d.z) ** 2 < 36);
  if (index >= 0) return landings[index ^ 1];
}

// The hull and its waterline share the same seeded dimensions and position.
export const moorings = landings.map(({ x, z }) => {
  const random = dice(Math.floor(x * 239 + z * 59));
  random();
  return [-1, 1].map((side) => ({
    side,
    length: 4 + random() * 1.9,
    offset: 13.5 + random() * 2,
  }));
});

export function docks(ctx: FrontierContext, port: Carving) {
  const grid = ctx.terrain.solids!;
  const material = shipMaterial();
  const planks: { first: number; end: number; berth: number; offset: number }[] = [];
  function board(
    berth: number,
    offset: number,
    color: number,
    x: number,
    y: number,
    z: number,
    width: number,
    thickness: number,
    depth: number,
  ) {
    const first = port.indexCount;
    port.block(color, x, y, z, width, thickness, depth);
    planks.push({ first, end: port.indexCount, berth, offset });
  }
  function moor(origin: Point, length: number, cloth: number, yaw: number, side: number) {
    const mast = length * 1.78;
    port.at(origin, -yaw);
    const { boat, sail } = vessel(length, cloth, material);
    boat.position.set(...origin);
    ctx.scene.add(boat);
    const phase = length * 11 + side;
    ctx.frame(() => {
      const wave = ctx.time * 1.57 + phase;
      boat.position.y = 0.085 * Math.sin(wave);
      boat.rotation.set(0.019 * Math.sin(wave * 0.82), yaw, 0.042 * Math.cos(wave), 'YXZ');
      sail.scale.z = 0.95 + 0.24 * Math.sin(ctx.time * 3.7 + phase) + 0.1 * Math.sin(wave * 4);
    });
    const a = port.point([0, 0, -length + 1.35]),
      b = port.point([0, 0, length - 1.35]);
    grid.add('stone', a[0], a[2], 1.52, 1.4, b[0], b[2]);
    grid.cover(origin[0], origin[2], 1.64, length, mast, yaw);
  }
  for (const [berth, { x, z, yaw }] of landings.entries()) {
    const cloth = [0xa63e22, 0x246a73, 0x405574, 0x946133][berth];
    for (const { side, length, offset } of moorings[berth]) {
      port.at([x, 0, z], -yaw);
      const origin = port.point([side * 5.2, 0, offset]);
      moor(origin, length, cloth, yaw, side);
    }
    port.at([x, 0, z], -yaw);
    const weather = dice(371 + berth);
    const oak = [0x895937, 0x9b6741, 0xa2744f, 0x865a40, 0x765339];
    for (let i = 0; i < 25; i++) {
      const z = i * 0.44;
      board(
        berth,
        i,
        oak[Math.floor(weather() * oak.length)],
        0,
        0.49,
        z,
        3.97 + weather() * 0.06,
        0.18,
        0.424,
      );
      // Narrow end checks and dark pegs catch light at walking height.
      for (const side of [-1, 1]) {
        if (i % 2 === 0) port.block(0x34291f, side * 1.62, 0.584, z, 0.058, 0.012, 0.058);
        const split = 1.94 - weather() * 0.45;
        port.beam(0x59392a, [side * 1.98, 0.581, z + 0.1], [side * split, 0.581, z + 0.06], 0.013);
      }
    }
    for (const side of [-1, 1]) {
      const x = side * 1.83;
      port.block(0x4a3022, x, 0.29, 4.86, 0.29, 0.23, 10.17);
      for (const j of [0, 4, 9]) {
        port.lathe(
          0x372920,
          x,
          j,
          [
            [-1.8, 0.165],
            [0.26, 0.173],
          ],
          10,
        );
        for (const k of [-1, 1])
          if (j + k >= 0 && j + k < 10)
            port.beam(0x735037, [x, -0.49, j], [x, 0.27, j + k * 1.1], 0.14);
        for (const y of [0.96, 1.03, 1.1, 1.17])
          port.lathe(
            0xc9ad76,
            x,
            j,
            [
              [y, 0.219],
              [y + 0.046, 0.219],
            ],
            10,
          );
      }
    }
    for (const s of [-1, 1])
      for (const j of [0, 4, 9]) {
        port.block(0x483524, s * 1.85, 0, j, 0.27, 3, 0.27);
        port.lathe(
          0xb69a65,
          s * 1.85,
          j,
          [
            [0.97, 0.21],
            [1.18, 0.21],
            [1.2, 0.16],
          ],
          9,
        );
        port.block(0x332a25, s * 1.85, 1.39, j, 0.29, 0.07, 0.29);
        if (j) {
          const from = j === 4 ? 0 : 4;
          const x = s * 1.85;
          for (let n = 0; n < 6; n++) {
            const cord = (t: number): Point => [
              x,
              1.09 - 0.98 * t * (1 - t),
              from + (j - from) * t,
            ];
            port.beam(0xb99d67, cord(n / 6), cord((n + 1) / 6), 0.041);
          }
        }
        const [u, , v] = port.point([s * 1.85, 0, j]);
        grid.add('stone', u, v, 0.16, 1.5);
      }
    for (let i = 0; i < 11; i++)
      grid.tread(port.point([-2, 0.58, i]), port.point([2, 0.58, i]), 1.1);
    port.block(0x573a29, 0, 0.1, 13, 6, 0.68, 5);
    // The foundation ends at .44 m. Meet the .504 m tread between the two sills.
    for (let i = 0; i < 12; i++) {
      const z = 10.78 + (i + 0.5) * 0.374;
      const joint = (((i + berth) % 3) - 1) * 0.93;
      for (const side of [-1, 1]) {
        const span = 2.78 - side * joint;
        board(
          berth,
          25 + i * 2 + (side + 1) / 2,
          oak[Math.floor(weather() * oak.length)],
          joint + (side * span) / 2,
          0.472,
          z,
          span - 0.012,
          0.064,
          0.363,
        );
      }
    }
    for (const s of [-1, 1]) {
      port.block(0xb17b4c, 0, 0.54, 13 + 2.38 * s, 6, 0.28, 0.21);
      port.block(0x6f4931, 2.93 * s, 0.39, 13, 0.28, 0.7, 5);
      port.block(0x553829, 2.7 * s, 2.35, 13, 0.16, 4, 0.16);
    }
    grid.tread(port.point([-3, 0.504, 13]), port.point([3, 0.504, 13]), 5.4);
    signalHouse(port, cloth, berth);
    // Keep berth traffic along the outside rail. The middle carries horses both ways.
    const edge = berth % 2 ? -1.43 : 1.43;
    const [u, , v] = port.point([edge, 0, 5.55]),
      [a, , b] = port.point([edge, 0, 7.27]);
    grid.add('stone', u, v, 0.39, 1.56, a, b);
    if (berth === 1) {
      // The shipyard stacks replacement spars in a pair of timber cradles.
      for (const z of [5.65, 7.15]) {
        port.block(0x573527, edge, 0.674, z, 0.84, 0.18, 0.18);
        for (const side of [-1, 1])
          port.block(0x47302a, edge + side * 0.374, 0.907, z, 0.08, 0.63, 0.15);
      }
      for (const [dx, y] of [
        [-0.166, 0.923],
        [0.166, 0.923],
        [0, 1.211],
      ]) {
        for (let i = 0; i < 10; i++) {
          const end = (angle: number, z: number): Point => [
            edge + dx + Math.cos(angle) * 0.162,
            y + 0.162 * Math.sin(angle),
            z,
          ];
          const l = (i * Math.PI) / 5,
            r = ((i + 1) * Math.PI) / 5;
          port.face(
            i % 3 ? 0x96613c : 0x865432,
            end(l, 5.06),
            end(r, 5.06),
            end(r, 7.79),
            end(l, 7.79),
          );
          for (const z of [5.06, 7.79])
            port.face(0xd4a56d, [edge + dx, y, z], end(l, z), end(r, z));
        }
      }
    } else {
      for (const z of [5.55, 6.41, 7.27]) {
        if (berth === 2 || (berth === 0 && z === 6.41)) {
          port.lathe(0x865333, edge, z, [
            [0.58, 0.31],
            [1.03, 0.381],
            [1.5, 0.31],
            [1.5, 0],
          ]);
          for (const [y, r] of [
            [0.64, 0.332],
            [0.96, 0.38],
            [1.1, 0.38],
            [1.42, 0.335],
          ])
            port.lathe(0x3c3935, edge, z, [
              [y - 0.027, r + 0.01],
              [y + 0.027, r + 0.01],
            ]);
          port.block(0x513727, edge, 1.506, z, 0.59, 0.014, 0.032);
        } else {
          const y = berth === 3 ? 0.93 : 1.026;
          port.lathe(
            berth === 3 ? 0xc3a777 : cloth,
            edge,
            z,
            [
              [0.58, 0.29, 0.31],
              [0.68, 0.35, 0.39],
              [2 * y - 0.68, 0.35, 0.39],
              [2 * y - 0.58, 0.29, 0.31],
              [2 * y - 0.57, 0],
            ],
            8,
            Math.PI / 8,
          );
          for (const side of [-1, 1])
            port.block(0xe3c18d, edge, y, z + 0.19 * side, 0.66, 2 * y - 1.135, 0.052);
        }
      }
    }
  }
  // The Glasscourt crane reaches the near rail, leaving the centre of the
  // river navigable. It is a local pilot's berth, not an atlas ferry exit.
  const court = ctx.sim?.year.seats.find((s) => s.id === 'glasscourt');
  if (court) {
    const landing = ctx.toWorld(riverStop(court));
    const berth: Point = [landing.x - 11.9, 0, landing.z - 6.7];
    moor(berth, 4.15, 0x297571, 0, 1);
    port.at(berth);
    for (const side of [-1, 1]) {
      const bow: Point = [0.96, 1.32, side * 2.55],
        tie: Point = [2.49, 1.82, 0.7 + side * 1.35];
      const middle: Point = [1.75, 1.34, (bow[2] + tie[2]) / 2];
      port.beam(0xac864e, bow, middle, 0.052);
      port.beam(0xac864e, middle, tie, 0.052);
    }
  }
  const finish =
    ctx.quality === 'high' ? new MeshStandardNodeMaterial() : new MeshLambertNodeMaterial();
  finish.side = DoubleSide;
  finish.vertexColors = true;
  const mesh = port.mesh(finish);
  const { geometry } = mesh,
    positions = geometry.getAttribute('position');
  const uv = new Float32BufferAttribute(new Float32Array(positions.count * 3), 3);
  // Keep grain along the cut even on the two east-west crossings. Other
  // surfaces in the same batch have zero weight, including the signal cloth.
  for (const { first, end, berth, offset } of planks) {
    const { x, z, yaw } = landings[berth];
    const c = Math.round(Math.cos(yaw)),
      s = Math.round(Math.sin(yaw));
    for (let k = first; k < end; k++) {
      const i = geometry.index!.getX(k);
      const dx = positions.getX(i) - x,
        dz = positions.getZ(i) - z;
      uv.setXYZ(i, dx * c - dz * s, dx * s + dz * c + offset * 0.619, 1);
    }
  }
  geometry.setAttribute('dockBoard', uv);
  const boardUV = attribute<'vec3'>('dockBoard', 'vec3');
  const close = smoothstep(13, 54, positionWorld.distance(cameraPosition))
    .oneMinus()
    .mul(boardUV.z);
  const wash = paint.sample(boardUV.xy.mul(vec2(0.095, 0.25)));
  const fibres = paint.sample(boardUV.xy.mul(vec2(0.068, 1.54)).add(vec2(0, wash.g.mul(0.14))));
  const rubbed = smoothstep(0.4, 1.64, boardUV.x.abs().add(wash.g.mul(0.43))).oneMinus();
  const tone = wash.r.mul(0.46).add(fibres.r.mul(0.88), fibres.b.mul(0.24), rubbed.mul(0.17), 0.12);
  finish.colorNode = mix(vec3(1), vec3(tone, tone, tone.add(rubbed.mul(0.08))), close);
  if (finish instanceof MeshStandardNodeMaterial) {
    finish.normalNode = bumpMap(fibres, close.mul(0.16));
    finish.roughnessNode = close.mul(wash.g.mul(0.31).add(rubbed.mul(0.2))).oneMinus();
  }
  mesh.receiveShadow = mesh.castShadow = true;
  ctx.scene.add(mesh);
}

// Each crossing has a distinct colour and pennant count visible from the opposite shore.
function signalHouse(port: Carving, cloth: number, berth: number) {
  const oak = 0x613d28,
    linen = 0xedd6a9;
  for (let i = 0; i < 13; i++)
    port.block(i % 3 ? 0x90633e : 0x805132, 0, 0.47, 10.84 + i * 0.36, 5.68, 0.068, 0.353);
  for (const s of [-1, 1]) {
    port.beam(oak, [s * 2.7, 3.08, 13], [s * 1.8, 4.04, 13], 0.15);
    port.beam(oak, [s * 2.7, 4.08, 13], [0, 5.1, 13], 0.15);
    port.block(oak, s * 2.7, 4, 13, 0.16, 0.15, 4.95);
    for (const y of [1.1, 3.7, 4.1]) port.block(0x413937, s * 2.7, y, 13, 0.21, 0.1, 0.21);
  }
  port.block(oak, 0, 4.06, 13, 5.6, 0.16, 0.18);
  port.block(oak, 0, 5.1, 13, 0.16, 0.16, 5.25);
  for (let i = 0; i < 12; i++) {
    const z = 10.6 + i * 0.4,
      tint = i % 2 ? cloth : linen;
    const point = (x: number, d: number): Point => [
      x,
      5.22 - 0.51 * Math.abs(x) + 0.047 * x * x + 0.06 * Math.sin(Math.PI * d),
      z + 0.4 * d,
    ];
    for (let j = -4; j < 4; j++) {
      const a = j * 0.8,
        b = a + 0.8;
      port.face(tint, point(a, 0), point(a, 1), point(b, 1), point(b, 0));
    }
    for (const x of [-3.2, 3.2])
      port.face(
        tint,
        point(x, 0),
        point(x, 1),
        [x, 3.83, z + 0.4],
        [x, 3.68, z + 0.2],
        [x, 3.83, z],
      );
  }
  port.lathe(oak, 2.7, 13, [
    [4, 0.11],
    [8.7, 0.061],
  ]);
  port.lathe(
    0xd6ac5d,
    2.7,
    13,
    [
      [8.6, 0.08],
      [8.78, 0.17],
      [8.97, 0.038],
    ],
    8,
  );
  port.block(0xd6ac5d, 2.7, 8.97, 13, 0.079, 0.025, 0.079);
  port.beam(oak, [0.54, 8.49, 13], [3, 8.49, 13], 0.095);
  for (let i = 0; i <= berth; i++) {
    const y = 8.39 - i * 0.67;
    port.face(
      i % 2 ? linen : cloth,
      [2.71, y, 13],
      [2.71, y - 0.65, 13],
      [3.63, y - 0.6, 13.19],
      [4.88, y - 0.42, 13],
      [3.63, y - 0.11, 13.19],
    );
  }
  for (const x of [0.74, 1.76]) {
    port.block(0x443830, x, 7.81, 13, 0.048, 1.4, 0.048);
    port.lathe(
      0x462f1e,
      x,
      13,
      [
        [6.24, 0.22],
        [6.39, 0.32],
        [7.07, 0.32],
        [7.31, 0.05],
      ],
      6,
    );
    port.lathe(
      0xffbd5a,
      x,
      13,
      [
        [6.47, 0.325],
        [6.98, 0.325],
      ],
      6,
    );
  }
}

// Bake the crew's uniform colours into the same vertex format as the ship.
// There are just two moving parts per vessel, hull and billowing cloth.
function bake(shape: BufferGeometry, cloth: number) {
  const pigment = shape.getAttribute('pigment');
  const rgb = new Float32BufferAttribute(new Float32Array(pigment.count * 3), 3);
  const palette = [0xffffff, cloth, 0xdfc18c, 0x513121].map((hex) => new Color(hex));
  for (let i = 0; i < pigment.count; i++) {
    const c = palette[pigment.getW(i)];
    rgb.setXYZ(i, c.r * pigment.getX(i), c.g * pigment.getY(i), c.b * pigment.getZ(i));
  }
  return shape
    .deleteAttribute('rig')
    .deleteAttribute('joint')
    .deleteAttribute('pigment')
    .setAttribute('color', rgb);
}

type Point = [number, number, number];

// The rig moves in world space. Store panel and plank coordinates on the
// vertices so the grain follows the sheer and the weave follows the sail.
function shipMaterial() {
  const material = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  const surface = attribute<'vec3'>('shipSurface', 'vec3');
  const timber = surface.z.max(0).min(1);
  const metal = surface.z.sub(1).max(0);
  const linen = surface.z.negate().max(0);
  const wear = paint.sample(surface.xy.mul(vec2(0.119, 0.097)));
  const yarn = paint.sample(surface.xy.mul(vec2(0.39, 0.32)));
  const streaks = paint.sample(
    vec2(surface.x.mul(0.19), surface.y.mul(0.29).add(wear.r.mul(0.135))),
  );
  // The mipmapped blue channel is independent thread noise. Stretch it in
  // opposite directions so the warp and weft resolve at the close camera.
  const warp = paint.sample(surface.xy.mul(vec2(0.075, 0.019))).b;
  const weft = paint.sample(surface.yx.mul(vec2(0.087, 0.023))).b;
  const thread = warp.add(weft).sub(1);
  const detail = wear.b.sub(0.5);
  // Caulked butt joints stagger across the strakes. Avoid a regular tiled grid.
  const joint = surface.x.mul(0.38).add(surface.y.floor().mul(0.39)).fract();
  const lap = smoothstep(0, 0.09, surface.y.fract())
    .mul(0.57)
    .add(0.43)
    .mul(smoothstep(0, 0.009, joint).mul(0.58).add(0.42));
  const grain = streaks.r
    .sub(0.5)
    .mul(1.68)
    .add(streaks.g.sub(0.5).mul(0.88), detail.mul(0.86), thread.mul(0.31));
  // Waterlogged lower planks and a narrow salt line, anchored to the moving hull.
  const course = surface.y.add(streaks.g.sub(0.5).mul(1.7));
  const dry = smoothstep(3, 6.5, course);
  const salt = smoothstep(4, 4.5, course).mul(smoothstep(4.5, 5, course).oneMinus());
  const plank = mix(vec3(0.17, 0.29, 0.38), vec3(0.48, 0.62, 0.74), dry)
    .mul(lap, grain.add(0.97).max(0.24))
    .add(salt.mul(0.18));
  const seam = smoothstep(0, 0.045, surface.x.fract()).mul(0.46).add(0.54);
  const stitch = smoothstep(0, 0.041, surface.y.mul(0.25).fract()).mul(0.29).add(0.71);
  const panel = surface.x.floor().mul(3.161).add(0.71).sin().mul(0.055);
  const flax = wear.r
    .sub(0.5)
    .mul(0.72)
    .add(yarn.g.sub(0.5).mul(0.65), thread.mul(0.62), panel, detail.mul(0.33));
  const linenShade = vec3(1.09, 0.97, 0.81).mul(seam, stitch, flax.add(1.06).max(0.37));
  const patina = vec3(wear.g.sub(0.5).mul(0.37).add(detail.mul(0.31), 1));
  // Burnished high points catch the sky while the recesses retain verdigris.
  const edge = normalView.dot(positionViewDirection).abs().oneMinus().pow(2);
  const oxide = smoothstep(0.43, 0.71, wear.r.add(detail.mul(0.21)));
  const bronze = mix(vec3(1.11, 1.17, 1.24), vec3(0.18, 0.59, 1.02), oxide).mul(
    edge.mul(2.6).add(0.83, detail.mul(0.82), yarn.g.mul(0.48)),
  );
  material.colorNode = mix(mix(mix(patina, plank, timber), linenShade, linen), bronze, metal);
  return material;
}

function finishSurface(geometry: BufferGeometry) {
  const position = geometry.getAttribute('position');
  const coordinates = new Float32BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) {
    coordinates.setXYZ(i, position.getX(i) + position.getZ(i), position.getY(i), 0);
  }
  geometry.setAttribute('shipSurface', coordinates);
  return coordinates;
}

export function vessel(length: number, cloth: number, material = shipMaterial(), boarding = false) {
  const hull = new Sculpt();
  const canvas = new Sculpt();
  const mast = length * 1.78;
  const oak = 0x452b21,
    pitch = 0x251b18,
    rope = 0x76563a,
    bronze = 0xb48446;
  const random = dice(Math.floor(length * 128));
  const rails = 24;
  const planks: [number, number, number, number][] = [];
  function edge(s: number, t: number, y: number, lip = 0): Point {
    const turn = t ** 4;
    const flare = Math.max(0, 1.25 - y);
    return [
      s * ((1.52 - 0.28 * flare) * (1 - 0.94 * t ** 2) + lip),
      y + turn * 0.85,
      t * (length - flare * 0.29),
    ];
  }
  const boards = [
    0x291d1c, 0x41281e, 0x603928, 0x684931, 0x806248, 0x947556, 0x997752, 0x876344, 0x694729,
    0x61332a, 0x67382e, 0x703d35,
  ];
  for (const s of [-1, 1]) {
    for (let i = 0; i < rails; i++) {
      const t = i / 12 - 1,
        next = (i + 1) / 12 - 1;
      const deck = (u: number): Point => [0, 1.16 + u ** 4 * 0.85, u * length];
      hull.quad(
        hull.point(deck(t), oak),
        hull.point(deck(next), oak),
        hull.point(edge(s, next, 1.16), oak, 0.55),
        hull.point(edge(s, t, 1.16), oak, 0.55),
      );
      for (const [row, wood] of boards.entries()) {
        const y = 1.56 - (boards.length - row) * 0.17;
        const shade = 0.82 + random() * 0.31;
        const start = hull.point(edge(s, t, y), wood, shade * 0.65);
        planks.push([start, t, next, row]);
        hull.quad(
          start,
          hull.point(edge(s, next, y), wood, shade * 0.65),
          hull.point(edge(s, next, y + 0.17), wood, shade),
          hull.point(edge(s, t, y + 0.17), wood, shade),
        );
      }
      // The pilot boat turns its +X side to the quay. Keep the gunwale
      // under the plank, but end the rail at the two posts flanking it.
      const gate = boarding && s > 0 && i >= 8 && i < 12;
      for (const y of [0.38, 0.88, 1.56, 1.89]) {
        if (gate && y === 1.89) continue;
        hull.rod(
          y === 1.56 ? bronze : y === 1.89 ? oak : pitch,
          edge(s, t, y),
          edge(s, next, y),
          y === 1.56 ? 0.034 : 0.054,
        );
      }
      if (!gate || i === 8) hull.rod(oak, edge(s, t, 1.2), edge(s, t, 1.89), 0.045);
      if (i % 2 === 0) {
        hull.rod(pitch, edge(s, t, 0.52, 0.025), edge(s, t, 1.55, 0.025), 0.032);
        hull.rod(bronze, edge(s, t, 1.36, 0.03), edge(s, t, 1.36, 0.063), 0.025);
      }
      // A solid painted bulwark shields the foredeck. Leave the aft rails open.
      if (!gate && i >= 11) {
        const start = hull.point(edge(s, t, 1.56), 0x61352c);
        planks.push([start, t, next, boards.length]);
        hull.quad(
          start,
          hull.point(edge(s, next, 1.56), 0x61352c),
          hull.point(edge(s, next, 1.89), 0x804237),
          hull.point(edge(s, t, 1.89), 0x804237),
        );
      }
      if (!gate && [3, 5, 7, 9, 13, 18].includes(i)) {
        // The bow fender hangs high and the aft fenders ride closer to the water.
        const [x, y, z] = edge(s, t, i > 10 ? 1.16 : 0.71 + 0.09 * Math.sin(i), 0.19);
        const step = 0.068;
        for (const d of [-1, 1]) {
          const tie = t + d * 0.052;
          hull.rod(rope, edge(s, tie, 1.93, 0.06), [x, y, z + d * step * 3], 0.021);
          for (let wrap = -1; wrap <= 1; wrap++) {
            const u = tie + wrap * 0.008;
            hull.rod(
              wrap ? rope : 0x977d57,
              edge(s, u - 0.004, 1.89),
              edge(s, u + 0.004, 1.89),
              0.078,
              0.078,
              8,
            );
          }
        }
        for (let k = -4; k <= 4; k++) {
          const radius = 0.153 - 0.004 * k * k;
          hull.rod(
            Math.abs(k) === 3 ? 0x49392a : k % 2 ? 0x796145 : 0x6e563d,
            [x, y, z + (k - 0.5) * step],
            [x, y, z + (k + 0.5) * step],
            radius,
            radius,
            8,
          );
        }
      }
    }
    // Close both ends behind the bronze-bound stem, including the waterline.
    for (const [row, wood] of boards.entries()) {
      const y = 1.56 - (boards.length - row) * 0.17;
      hull.quad(
        hull.point(edge(-1, s, y), wood),
        hull.point(edge(1, s, y), wood),
        hull.point(edge(1, s, y + 0.17), wood),
        hull.point(edge(-1, s, y + 0.17), wood),
      );
    }
    hull.rod(bronze, [0, 0.17, s * (length - 0.39)], [0, 1.93, s * length], 0.085, 0.106, 9);
    hull.rod(bronze, [0, 1.93, s * length], [0, 2.55, s * length], 0.106, 0.105, 9);
    // Curved bronze-bound stem posts tie the two sides together.
    hull.loft(0x765633, 9, [
      [0, 0.09, 0.1, s * (length - 0.61)],
      [1.54, 0.115, 0.12, s * (length - 0.17)],
      [2.51, 0.125, 0.13, s * length],
      [2.94, 0.065, 0.09, s * (length - 0.14)],
    ]);
    if (s < 0) {
      hull.loft(bronze, 10, [
        [2.72, 0.07, 0.14, -length + 0.08],
        [2.92, 0.17, 0.19, -length + 0.13],
        [3.06, 0.12, 0.15, -length + 0.17],
        [3.1, 0.035, 0.05, -length + 0.18],
      ]);
    }
    for (const d of [-1, 1]) {
      hull.rod(rope, [0, mast - 0.17, 0], edge(d, 0.86 * s, 1.9), 0.018);
      hull.rod(rope, [s * 2.99, mast - 0.84, 0], edge(s, 0.64 * d, 1.9), 0.013);
      // Both shrouds stay on the mast side of the billowing sail.
      const shroud = boarding && s > 0 ? (d < 0 ? -0.39 : 0) : -0.14 + 0.1 * d;
      hull.rod(rope, [0, mast - 1, 0], edge(s, shroud, 1.85), 0.016);
    }
    hull.rod(rope, [0, mast - 0.14, 0], [s * 2.98, mast - 0.84, 0], 0.016);
  }
  // Bronze eagle and swept crest on the forward (+Z) stem.
  hull.loft(0x73583a, 12, [
    [0.09, 0.06, 0.13, length + 0.4],
    [0.28, 0.11, 0.32, length + 0.02],
    [0.58, 0.115, 0.21, length - 0.09],
    [1.18, 0.125, 0.15, length - 0.09],
    [1.83, 0.138, 0.13, length - 0.02],
    [2.43, 0.2, 0.19, length],
    [3.13, 0.135, 0.145, length + 0.08],
    [3.29, 0.19, 0.19, length + 0.12],
    [3.4, 0.16, 0.15, length + 0.12],
    [3.44, 0.07, 0.08, length + 0.12],
  ]);
  hull.rod(bronze, [0, 3.27, length + 0.21], [0, 3.22, length + 0.4], 0.105, 0.05);
  hull.rod(bronze, [0, 3.22, length + 0.4], [0, 3.11, length + 0.38], 0.05, 0.008);
  for (const d of [-1, 1]) {
    hull.rod(
      pitch,
      [d * 0.14, 3.31, length + 0.18],
      [d * 0.208, 3.31, length + 0.18],
      0.04,
      0.026,
      8,
    );
    hull.rod(
      bronze,
      [d * 0.18, 3.38, length + 0.05],
      [d * 0.185, 3.325, length + 0.26],
      0.028,
      0.012,
    );
    for (let i = 0; i < 11; i++) {
      const tip: Point = [d * 0.225, 2.45 - i * 0.08, length - 0.48 + 0.051 * i];
      const bend: Point = [d * 0.195, 2.75 - i * 0.074, length - 0.12 + 0.021 * i];
      const metal = i % 2 ? 0x8d713d : 0x655132;
      hull.rod(metal, [d * 0.136, 3.17 - i * 0.072, length + 0.091], bend, 0.06, 0.057);
      hull.rod(metal, bend, tip, 0.057, 0.009);
    }
  }
  // A continuous fluted bronze casting with rolled lips and two inset channels.
  const flutes = [0.058, 0.074, 0.056, 0.043, 0.062, 0.044, 0.052, 0.081, 0.045];
  const ring = flutes.length * 2;
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const angle = t * 1.58;
    for (let k = 0; k < ring; k++) {
      const band = Math.min(k, ring - k - 1);
      const radius = 0.26 + band * 0.042;
      const z = length + 0.204 - Math.sin(angle) * radius;
      const y = 3.235 + Math.cos(angle) * radius;
      const x = (k < flutes.length ? 1 : -1) * flutes[band];
      const n = hull.point([x, y, z], bronze, 0.28 + (flutes[band] - 0.04) * 22);
      const next = k === ring - 1 ? n - k : n + 1;
      if (i) hull.quad(n - ring, n, next, next - ring);
      if ((i === 0 || i === 20) && k > flutes.length - 1 && k < ring - 1) {
        const across = n - k + band;
        hull.quad(n, n + 1, across - 1, across);
      }
    }
  }
  for (const d of [-1, 1]) {
    hull.rod(
      0x352c23,
      [d * 0.17, 3.295, length + 0.173],
      [d * 0.2, 3.295, length + 0.173],
      0.057,
      0.057,
      12,
    );
    hull.rod(
      bronze,
      [d * 0.2, 3.295, length + 0.173],
      [d * 0.21, 3.295, length + 0.173],
      0.047,
      0.043,
      12,
    );
    hull.rod(
      0x1f1714,
      [d * 0.21, 3.295, length + 0.173],
      [d * 0.223, 3.295, length + 0.173],
      0.031,
      0.02,
      10,
    );
  }
  hull.rod(oak, [0, 1.12, 0], [0, mast, 0], 0.154, 0.08, 10);
  hull.rod(oak, [-3.13, mast - 0.84, 0], [3.13, mast - 0.84, 0], 0.08, 0.08, 9);
  for (let i = 0; i <= 12; i++) {
    const x = (i - 6) * 0.483;
    hull.rod(rope, [x - 0.039, mast - 0.84, 0], [x + 0.039, mast - 0.84, 0], 0.1, 0.1, 7);
    hull.rod(rope, [x, mast - 0.84, 0], [x, mast - 1.04, 0.108], 0.022);
  }

  // Stitch narrower strips into the linen. Keep the top tied to the spar as
  // the existing sail-scale animation fills the centre and curls the foot.
  const rows = 20,
    columns = 72;
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= columns; i++) {
      const u = (i / columns) * 2 - 1,
        stripe = Math.cos((i * Math.PI) / 3 + 0.58 * Math.sin(u * 8 + v * 5));
      const fullness = 0.033 + 0.017 * Math.sin(7 * u + v * 3) + 0.008 * Math.cos(13 * u - v * 2);
      const belly = (1 - u * u) * Math.sin(Math.PI * v * 0.83);
      const x = u * (2.9 - 0.32 * v);
      const y = (mast - 1.02) * (1 - v) + (3.49 - u * u * 0.33) * v;
      const z = 0.09 + 1.32 * belly + fullness * (1 - stripe) * Math.sin(v * Math.PI * 0.86);
      const band = Math.abs(i - 36);
      const colour =
        band <= 1 || band === 30 ? 0xba825a : j === rows || j === 0 ? 0x906741 : 0xdac6a2;
      const index = canvas.point(
        [x, y, z],
        colour,
        (i % 6 === 0 ? 0.79 : 0.91) + random() * 0.16 - (j % 6 === 0 ? 0.07 : 0),
      );
      if (i && j) canvas.quad(index - columns - 2, index - 1, index, index - columns - 1);
    }
  }
  // Tie reef points to the actual foot vertices so they move with the cloth.
  for (let k = -6; k <= 6; k++) {
    const u = k / 6;
    const x = u * 2.58,
      y = 3.49 - u * u * 0.33;
    const z = 0.09 + 1.32 * (1 - u * u) * Math.sin(Math.PI * 0.83);
    const knot: Point = [x, y - 0.044, z];
    canvas.rod(rope, [x, y + 0.05, z], knot, 0.017, 0.026, 6);
    canvas.rod(rope, knot, [x - 0.019, y - 0.087 - random() * 0.12, z + 0.03], 0.012, 0.008);
    if (Math.abs(k) === 6) canvas.rod(rope, knot, [x * 0.5, 1.87, 0.095], 0.016);
  }
  for (let i = 0; i <= 12; i++) {
    const t = i / 12,
      z = Math.sin(t * 8) * 0.13,
      y = mast - 0.32 - t * 0.18;
    const n = canvas.point([t * 1.85, y + 0.3 * (1 - t), z], cloth, 0.73);
    canvas.point([t * 1.85, y - 0.3 * (1 - t), z], cloth, 0.5);
    if (i) canvas.quad(n - 2, n - 1, n + 1, n);
  }

  const parts = [bake(hull.finish(), cloth)];
  for (const [x, t, turn] of [
    [0.34, -0.66, 2.8],
    [-0.57, -0.42, 3.86],
    [0.83, -0.22, 2.16],
    [-0.72, 0.28, 3.7],
    [0.58, 0.49, 2.01],
    [0, 0.72, 3.4],
  ]) {
    if (boarding && t === -0.22) continue; // Leave the gangway landing to the passengers.
    const guard = soldier('warden', length > 5 ? 1 : 0, t > 0, 'escort', true);
    guard.rotateY(turn).translate(x, 1.16 + 0.85 * t ** 4, t * length);
    parts.push(bake(guard, t > 0 ? 0x63342c : cloth));
  }
  const boat = new Mesh(mergeGeometries(parts), material);
  const board = finishSurface(boat.geometry);
  for (const [index, t, next, row] of planks) {
    board.setXYZ(index, t * length, row, 1);
    board.setXYZ(index + 1, next * length, row, 1);
    board.setXYZ(index + 2, next * length, row + 1, 1);
    board.setXYZ(index + 3, t * length, row + 1, 1);
  }
  const pos = boat.geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) > length - 0.49 && pos.getY(i) > 2.27) board.setZ(i, 2);
  }
  const sail = new Mesh(bake(canvas.finish(), cloth), material);
  const weave = finishSurface(sail.geometry);
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      weave.setXYZ(row * (columns + 1) + col, col / 6, row * 0.67, -1);
    }
  }
  boat.castShadow = sail.castShadow = boat.receiveShadow = true;
  boat.add(sail);
  return { boat, sail };
}
