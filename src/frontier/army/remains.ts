import {
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardNodeMaterial,
  type Group,
  type Vector3,
} from 'three/webgpu';
import {
  attribute,
  color,
  mix,
  positionGeometry,
  positionLocal,
  smoothstep,
  vec2,
  vec3,
} from 'three/tsl';
import { bone, brass, cloth, hide, iron, Sculpt, steel } from './sculpt';

const boot = 0x281e1e,
  leather = 0x472d24;

function mount(body: Sculpt) {
  body.loft(hide, 9, [
    [0.01, 0.43, 0.86, -0.08, -0.24],
    [0.32, 0.55, 1.07, 0, -0.26],
    [0.63, 0.39, 0.86, -0.05, -0.27],
    [0.73, 0.19, 0.54, -0.13, -0.31],
  ]);
  body.rod(hide, [-0.26, 0.38, 0.5], [0.04, 0.21, 1.26], 0.35, 0.19, 7);
  body.rod(hide, [0.04, 0.21, 1.26], [-0.51, 0.145, 1.51], 0.224, 0.124, 7);
  body.rod(leather, [-0.34, 0.165, 1.42], [-0.4, 0.16, 1.46], 0.167, 0.163, 7);
  body.rod(boot, [0.06, 0.46, 0.52], [0.18, 0.26, 1.33], 0.135, 0.063);
  body.rod(boot, [-0.08, 0.33, -0.77], [0.37, 0.064, -1.53], 0.152, 0.047);
  body.rod(cloth, [-0.26, 0.36, -0.41], [-0.26, 0.36, 0.135], 0.449, 0.427, 8);
  body.rod(leather, [-0.09, 0.51, -0.32], [-0.09, 0.51, 0.11], 0.304, 0.276, 7);
  const rein: [number, number, number][] = [
    [-0.37, 0.28, 1.42],
    [-0.03, 0.078, 1.62],
    [0.25, 0.036, 1.48],
    [0.43, 0.032, 1.13],
    [0.46, 0.04, 0.71],
    [0.25, 0.17, 0.37],
    [0.19, 0.56, 0.16],
  ];
  for (let index = 1; index < rein.length; index++)
    body.rod(boot, rein[index - 1], rein[index], 0.016, 0.014, 4);
  body.rod(leather, [0.08, 0.73, -0.06], [0.355, 0.186, -0.25], 0.034, 0.025);
  for (const side of [-1, 1])
    body.rod(brass, [0.355, 0.186, -0.25], [0.497, 0.056, -0.25 + side * 0.094], 0.014);
  body.rod(steel, [0.497, 0.056, -0.344], [0.497, 0.056, -0.156], 0.021);
  for (const direction of [-1, 1])
    for (const level of [0, 1]) {
      const up = 0.107 + level * 0.193;
      const hock = -0.99 + level * 0.17;
      const fold = direction * (0.69 + level * 0.137);
      body.rod(hide, [-0.49, up + 0.16, direction * 0.52], [hock, up, fold], 0.188, 0.086);
      body.rod(hide, [hock, up, fold], [hock - 0.24, up, fold - direction * 0.51], 0.083, 0.06);
      body.rod(
        boot,
        [hock - 0.24, up, fold - direction * 0.51],
        [hock - 0.33, up, fold - direction * 0.61],
        0.074,
        0.099,
      );
    }
  body.rod(0x513522, [0.34, 0.045, -1.77], [0.48, 0.064, 1.61], 0.024, 0.017);
  body.rod(steel, [0.48, 0.064, 1.61], [0.49, 0.072, 1.85], 0.058, 0.003, 4);
}

function discarded(body: Sculpt, upturned: boolean) {
  body.joint = 10;
  const tilt = upturned ? 0.61 : 0.13;
  const height = upturned ? 0.329 : 0.142;
  for (const [ring, radius] of [0.416, 0.39, 0.364, 0.158, 0.143, 0.124, 0.07, 0].entries()) {
    for (let side = 0; side < 16; side++) {
      const angle = (side * Math.PI) / 8;
      const east = Math.cos(angle) * radius;
      const north = Math.sin(angle) * radius * 1.12;
      const depth = upturned
        ? [0, 0.022, 0.018, 0.077, 0.118, 0.165, 0.199, 0.216][ring]
        : radius * 0.15 - 0.062;
      const dye =
        ring === 0 || ring === 3
          ? brass
          : !upturned
            ? leather
            : ring === 1 || ring > 3
              ? iron
              : cloth;
      const vertex = body.point(
        [east - 0.53, height + north * tilt + depth, north + 0.04],
        dye,
        ring === 2 ? 0.74 : 1,
      );
      const next = side === 15 ? vertex - 15 : vertex + 1;
      if (ring) body.quad(vertex - 16, next - 16, next, vertex);
    }
  }
  if (!upturned) {
    for (const north of [-0.15, 0.13]) {
      body.rod(boot, [-0.67, 0.07, north], [-0.57, 0.216, north], 0.036);
      body.rod(leather, [-0.57, 0.216, north], [-0.4, 0.081, north], 0.04);
    }
  }
  body.joint = 0;
}

function repose(variant: number) {
  const body = new Sculpt();
  const rider = variant === 3;
  const offset = rider ? 0.91 : 0;
  if (rider) mount(body);
  body.loft(iron, 7, [
    [0.012, 0.17, 0.33, 0.26, offset],
    [0.19, 0.222, 0.418, 0.25, offset],
    [0.363, 0.14, 0.31, 0.28, offset],
  ]);
  body.rod(steel, [offset, 0.172, 0.564], [offset + 0.087, 0.127, 0.83], 0.161, 0.11, 7);
  body.rod(iron, [offset + 0.023, 0.16, 0.644], [offset + 0.037, 0.15, 0.691], 0.174, 0.172, 7);
  for (const side of [-1, 1]) {
    const knee = offset + 0.25 + side * 0.105;
    const high = side > 0 ? 0.14 : 0.31;
    const heel = offset - 0.021 + side * 0.166;
    body.rod(iron, [offset + side * 0.1, 0.18, 0.04], [knee, high, -0.38], 0.134, 0.092);
    body.rod(boot, [knee, high, -0.38], [heel, 0.092, -0.754], 0.096, 0.072);
    body.rod(boot, [heel, 0.092, -0.744], [heel + 0.17, 0.07, -0.825], 0.092, 0.063);
    body.rod(
      iron,
      [offset + side * 0.16, 0.18, 0.461],
      [offset + side * 0.348, 0.088, 0.29],
      0.094,
      0.072,
    );
    body.rod(
      leather,
      [offset + side * 0.348, 0.088, 0.29],
      [offset + side * 0.463, 0.081, side * 0.185 + 0.48],
      0.073,
      0.054,
    );
  }
  for (let row = 0; row <= 6; row++)
    for (let col = 0; col <= 6; col++) {
      const across = (col - 3) / 3,
        along = row / 6;
      const fold = Math.sin(col * 2.6 + along * 2.3);
      const knee = 0.15 * Math.exp(-((along - 0.78) ** 2) * 48);
      const up = (0.395 - 0.26 * along + knee) * (1 - 0.84 * across ** 2) + 0.029 * fold + 0.016;
      const vertex = body.point(
        [
          offset + across * (0.24 + 0.113 * along) + along * 0.174,
          up,
          0.566 - along * 1.18 + fold * 0.032,
        ],
        row === 5 ? bone : cloth,
        0.44 + fold * 0.185,
      );
      if (row && col) body.quad(vertex - 8, vertex - 7, vertex, vertex - 1);
    }
  if (variant < 2) discarded(body, variant === 0);
  return body.finish();
}

export class Remains {
  private batches;
  constructor(group: Group) {
    const material = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.68 });
    const signal = attribute<'vec4'>('memory', 'vec4');
    const paint = attribute<'vec4'>('pigment', 'vec4');
    const shield = attribute<'float'>('joint', 'float').greaterThan(9.5).select(1, 0);
    const offset = vec2(positionGeometry.x.add(0.53), positionGeometry.z.sub(0.04).div(1.12));
    const dye = mix(color(0x294868), color(0x591623), signal.x);
    const border = mix(color(0xb8a38a), color(0x211e24), signal.x);
    const coat = mix(color(0x19151a), color(0x613322), signal.y);
    const base = mix(
      vec3(1),
      mix(dye, mix(border, coat, paint.w.sub(2).clamp()), paint.w.sub(1).clamp()),
      paint.w.clamp(),
    );
    const radius = offset.length();
    const eclipse = shield.mul(signal.w, smoothstep(0.123, 0.146, radius).oneMinus());
    const rim = radius.sub(0.117).abs().mul(-211).exp();
    const tip = offset.y.mul(1.12).add(0.46);
    const settle = signal.y
      .sub(0.315)
      .mul(0.24, smoothstep(0.23, 0.31, positionGeometry.y.sub(offset.y.mul(0.68))));
    material.positionNode = positionLocal.add(
      vec3(0, shield.mul(signal.z.mul(offset.x.add(0.42)).add(settle.mul(tip))), 0),
    );
    material.colorNode = mix(
      paint.rgb.mul(base, signal.y.mul(0.37).add(0.61)),
      color(0x050408),
      eclipse,
    );
    material.emissiveNode = vec3(9.6, 6.11, 2.71).mul(eclipse, rim);
    this.batches = Array.from({ length: 5 }, (_, variant) => {
      const shape = repose(Math.min(variant, 3));
      if (variant === 4) {
        shape.scale(-1, 1, 1);
        const faces = shape.index!.array;
        for (let start = 0; start < faces.length; start += 3) {
          const left = faces[start];
          faces[start] = faces[start + 1];
          faces[start + 1] = left;
        }
      }
      const memory = new InstancedBufferAttribute(new Float32Array(600 * 4), 4).setUsage(
        DynamicDrawUsage,
      );
      shape.setAttribute('memory', memory);
      const mesh = new InstancedMesh(shape, material, 600);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      group.add(mesh);
      return { mesh, memory };
    });
  }
  begin() {
    for (const { mesh } of this.batches) mesh.count = 0;
  }
  add(
    at: Vector3,
    yaw: number,
    size: number,
    variant: number,
    enemy: boolean,
    seed: number,
    age: number,
    light: number,
  ) {
    const { mesh, memory } = this.batches[variant === 3 && seed < 0.5 ? 4 : variant];
    if (mesh.count >= mesh.instanceMatrix.count) return;
    const index = mesh.count++,
      start = index * 16;
    const matrix = mesh.instanceMatrix.array;
    const east = Math.sin(yaw) * size,
      north = Math.cos(yaw) * size;
    matrix[start] = north;
    matrix[start + 2] = -east;
    matrix[start + 5] = size;
    matrix[start + 8] = east;
    matrix[start + 10] = north;
    matrix[start + 12] = at.x;
    matrix[start + 13] = at.y;
    matrix[start + 14] = at.z;
    const rock =
      age < 1.7 ? Math.abs(Math.cos(age * 12 + seed * 3)) * Math.exp(-age * 3.6) * 0.54 : 0;
    memory.setXYZW(index, Number(enemy), seed, rock, light);
  }
  finish() {
    for (const { mesh, memory } of this.batches) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      for (const buffer of [mesh.instanceMatrix, memory]) {
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, mesh.count * buffer.itemSize);
        buffer.needsUpdate = true;
      }
    }
  }
}
