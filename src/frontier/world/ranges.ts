import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { bands } from './bands';
import {
  attribute,
  cameraPosition,
  mix,
  normalWorld,
  positionWorld,
  smoothstep,
  vec2,
  vec3,
} from 'three/tsl';
import type { FrontierContext } from '../types';
import { nightfall, sunward } from './light';
import { sleet, whiteout } from './weather';
import { dusk, noise, paint, smooth, tau, winter } from './paint';

export function ranges(ctx: FrontierContext) {
  const positions: number[] = [];
  const strata: number[] = [];
  const faces: number[] = [];
  const columns = 1792;
  for (const [layer, foot, breadth, rise, rows] of [
    [0, 393, 309, 124, 17],
    [1, 605, 508, 245, 13],
    [2, 969, 703, 416, 10],
  ]) {
    const start = strata.length / 3;
    for (let row = 0; row <= rows; row++) {
      const slope = row / rows;
      for (let column = 0; column < columns; column++) {
        const angle = (column * tau) / columns;
        const east = Math.cos(angle);
        const north = Math.sin(angle);
        const field = (scale: number, drift = 0) =>
          noise(east * scale + layer * 53 + drift, north * scale + 41 - drift * 0.47);
        const bearing = Math.atan2(north, east);
        const saddle =
          smooth((Math.abs(bearing + 0.31) - 0.08) / 0.68) *
          (0.57 + 0.43 * smooth(Math.abs(bearing - 0.78) / 0.4));
        const buttress = Math.exp(-(((bearing + 0.98) / 0.13) ** 2));
        const basin = field(5, 1 - slope);
        const mass =
          0.29 +
          field(4) * 0.49 +
          field(10, (1 - slope) * 1.6) * 0.33 +
          buttress * 0.37 +
          basin * 0.2;
        const shear = (1 - slope) * (field(8) - 0.49) * 5 + field(27, slope * 4) * 0.68;
        const chute = Math.abs(field(19, shear) - 0.5) * 2;
        const rib = Math.abs(field(54, shear * 2 + field(24, slope * 3)) - 0.5) * 2;
        const cut = chute * 0.144 + rib * 0.064 + Math.abs(field(173, slope * 6) - 0.5) * 0.093;
        const apron = smooth((0.68 - slope) / 0.52);
        const cirque = field(12, 3 * slope) * 0.29 + field(38, slope * 7) * 0.11;
        const profile = mass + cirque - cut * (1 - 0.65 * apron);
        const distance = foot + breadth * slope * (0.88 + field(6) * 0.24);
        const talus = smooth((slope - 0.1) / 0.8);
        const spur = (field(16, slope * 2.6) - 0.5) * 0.46 * (1 - talus);
        const height = rise * (0.31 + saddle * 0.69) * (profile * slope ** 1.34 + spur * slope);
        const bend = (basin - 0.5) * 0.19 * (1 - slope) + (field(11, slope * 2) - 0.5) * 0.017;
        positions.push(
          Math.cos(angle + bend) * distance,
          height - 9 + field(85, row) * 8,
          Math.sin(angle + bend) * distance,
        );
        strata.push(layer, apron * smooth((chute + slope * 0.56 - 0.27) / 0.65), slope);
        if (row === 0) continue;
        const here = start + row * columns + column;
        const next = start + row * columns + ((column + 1) % columns);
        faces.push(here - columns, next - columns, here, here, next - columns, next);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('strata', new Float32BufferAttribute(strata, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();

  const detail = attribute<'vec3'>('strata', 'vec3');
  const cliff = positionWorld.xz.add(positionWorld.y.mul(vec2(0.47, 0.32)));
  const ledge = paint.sample(cliff.mul(0.0041));
  const grit = paint.sample(cliff.mul(0.021).add(ledge.r.mul(0.14)));
  const face = normalWorld.dot(sunward).add(grit.g.sub(0.5).mul(0.27));
  const catchLight = smoothstep(-0.14, 0.59, face).mul(ledge.r.mul(0.85).add(0.43));
  const bedding = positionWorld.y
    .mul(0.16)
    .add(cliff.x.mul(0.052), ledge.r.mul(9), grit.g.mul(3))
    .sin();
  const shelf = normalWorld.y.add(ledge.g.mul(0.38), grit.r.mul(0.34), bedding.mul(0.078));
  const frost = smoothstep(1.026, 1.28, shelf).mul(
    smoothstep(
      121,
      234,
      positionWorld.y.add(ledge.r.mul(69), winter.mul(98)).sub(detail.x.mul(45)),
    ),
  );
  const shale = mix(vec3(0.035, 0.061, 0.082), vec3(0.29, 0.225, 0.162), catchLight);
  const fan = mix(shale, vec3(0.21, 0.201, 0.185), detail.y.mul(grit.g.add(0.32)));
  const ice = mix(vec3(0.24, 0.355, 0.49), vec3(1.62, 1.07, 0.67), catchLight);
  const rock = mix(fan, ice, frost).mul(
    ledge.r.mul(0.75).add(grit.g.mul(0.74), bedding.mul(0.085), 0.26),
  );
  const distance = cameraPosition.distance(positionWorld);
  const haze = smoothstep(170, 2050, distance).mul(0.34).add(detail.x.mul(0.11), 0.23);
  const vapor = smoothstep(0.12, 0.85, detail.z.add(ledge.r.mul(0.24))).oneMinus();
  const toward = positionWorld.sub(cameraPosition).normalize().dot(sunward).max(0).pow(7);
  const air = mix(vec3(0.125, 0.21, 0.32), vec3(0.36, 0.47, 0.63), detail.x.mul(0.5));
  const scatter = air.mul(dusk.mul(-0.38).add(1)).add(vec3(0.58, 0.26, 0.084).mul(toward));
  const material = new MeshBasicNodeMaterial({ fog: false });
  const mountains = mix(rock, scatter, haze.add(vapor.mul(0.47)).min(0.96)).mul(
    mix(vec3(1), vec3(0.105, 0.19, 0.29), nightfall),
  );
  material.colorNode = mix(
    mix(mountains, vec3(0.13, 0.19, 0.25), sleet.mul(0.67)),
    vec3(0.61, 0.69, 0.76),
    whiteout.mul(0.95),
  );
  const ridge = new Mesh(geometry, material);
  bands(ridge, 48, (vertex) => Math.floor(((vertex % columns) * 48) / columns));
  ctx.scene.add(ridge);
}
