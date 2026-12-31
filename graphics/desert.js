import * as T from 'three';
import { sites } from './islandSites.js';

const { x: cx, z: cz } = sites.find((s) => s.id === 'sabratha');
const { sin, cos, abs } = Math;
const smooth = T.MathUtils.smoothstep;

// Warp the transition along the coast. The same coordinates drive the surveyed
// terrain, understory, tree distribution and close foliage in all camera modes.
export function aridity(x, z) {
  const u = x - cx,
    v = z - cz;
  if (abs(u) > 550 || abs(v) > 550) return 0;
  const drift = 25 * sin(0.018 * u + 0.011 * v) + 14 * cos(0.043 * v - 0.013 * u);
  const basin = 1 - smooth(Math.sqrt(u * u + v * v) + drift, 235, 506);
  const port = 1 - smooth((x - 2240) ** 2 + (z + 540) ** 2, 99 ** 2, 205 ** 2);
  return Math.max(basin, port);
}

export function irrigated(x, z) {
  const u = x - cx,
    v = z - cz;
  if (abs(u) > 246 || abs(v) > 307) return 0;
  // Date gardens between the caravan yards, the sea and the inland roads.
  const w = u + 5 * sin(0.093 * v),
    d = v + 4 * cos(0.079 * u);
  const west = ((w + 164 + 0.26 * (d - 38)) / 29) ** 2 + ((d - 38) / 74) ** 2;
  const north = ((w - 73 - 0.54 * (d + 159)) / 49) ** 2 + ((d + 159) / 28) ** 2;
  const south = ((w - 91 + 0.73 * (d - 143)) / 46) ** 2 + ((d - 143) / 32) ** 2;
  const approach = ((w + 71 + 0.68 * (d + 193)) / 22) ** 2 + ((d + 193) / 43) ** 2;
  // Sheltered approach to the quay. Leave the apron, sightline to the
  // landing and the leeward edge of the beach open to freight traffic.
  const quayWest = ((w + 131 - 0.15 * (d + 218)) / 10) ** 2 + ((d + 218) / 24) ** 2;
  const quayEast = ((w + 97 + 0.28 * (d + 230)) / 17) ** 2 + ((d + 230) / 27) ** 2;
  return 1 - smooth(Math.min(west, north, south, approach, quayWest, quayEast), 0.27, 1.56);
}

// Scattered courtyard shade, distinct from the planted date rows.
export function courtyard(x, z) {
  return 1 - smooth((x - cx) ** 2 + (z - cz) ** 2, 106 ** 2, 134 ** 2);
}
export const wharfClearance = (x, z) =>
  (z <= -554 && abs(x - 2216) <= 25) || (z < -503 && abs(x - 2216) < 10);
export const palmKind = 7;

// A shared mipmapped atlas preserves fibrous leaf scars on the trunk and
// thin, separated leaflets in the crown. Shadow sampling uses this same cutout.
function atlas() {
  const w = 512,
    h = 256,
    pixels = new Uint8Array(4 * w * h);
  let seed = 1323;
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = (j * w + i) * 4;
      let tone,
        alpha = 255;
      if (j < 128) {
        const u = i / 46 + 0.03 * sin(j * 0.42 + i * 0.03);
        const v = j / 16 + 0.07 * sin(i * 0.09) + 0.12 * noise();
        const diamond = abs(((u + v) % 1) - 0.5) + abs(((u - v + 10) % 1) - 0.5);
        const ridge = Math.min((u + v) % 1, (u - v + 10) % 1);
        tone =
          56 +
          118 * smooth(ridge, 0, 0.25) +
          43 * noise() +
          22 * sin(i * 1.7 + j * 0.09) +
          16 * diamond;
      } else {
        const t = i / w,
          d = (j - 192) / 58,
          m = abs(d);
        const line = 33 * t - 4.1 * m - 1.3 * m * m + 0.29 * sin(t * 36) + 0.18 * d;
        const leaf = line - Math.floor(line);
        const length =
          0.82 + 0.12 * sin(Math.floor(line) * 7.3) + 0.045 * sin(Math.floor(line) * 2.76);
        const rib = m < 0.053;
        alpha = rib || (m < length && leaf < 0.94 - 0.81 * m * m && line > 1) ? 255 : 0;
        tone = rib ? 255 : 175 + 49 * leaf + 18 * sin(Math.floor(line) * 4) + 15 * noise();
      }
      pixels[k] = pixels[k + 1] = pixels[k + 2] = Math.min(255, tone);
      pixels[k + 3] = alpha;
    }
  const map = new T.DataTexture(pixels, w, h);
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

// A single instanced mesh keeps the crown intact through the survey zoom. Each
// frond has a continuous rib and wind-exposed pinnae, including hanging skirts.
// Botanical reference https://www.fao.org/4/y4360e/y4360e05.htm
export function datePalm(time) {
  const pos = [],
    rgb = [],
    uv = [],
    triangles = [];
  function vertex(x, y, z, tint, l) {
    pos.push(x, y, z);
    rgb.push(tint.r * l, tint.g * l, tint.b * l);
    return pos.length / 3 - 1;
  }
  const bark = new T.Color(0x917050);
  const lean = 0.037;
  const sides = 10;
  for (let j = 0; j <= 20; j++) {
    const t = j / 20;
    const r = 0.0175 + 0.01 * (1 - smooth(t, 0, 0.17)) + 0.016 * smooth(t, 0.83, 1);
    for (let i = 0; i <= sides; i++) {
      const a = ((i + 0.5 * (j % 2)) * Math.PI * 2) / sides;
      const k = vertex(
        lean * t * t + cos(a) * r,
        0.765 * t - 0.018,
        sin(a) * r,
        bark,
        0.68 + 0.21 * (j % 2) + 0.15 * sin(i * 11 + j * 2),
      );
      uv.push(i / sides, 0.01 + 0.46 * (j % 8 <= 4 ? (j % 8) / 4 : (8 - (j % 8)) / 4));

      if (j > 0 && i > 0) {
        triangles.push(k - sides - 2, k - 1, k, k, k - sides - 1, k - sides - 2);
      }
    }
  }
  for (let i = 0; i < 25; i++) {
    const a = i * 2.39996,
      c = cos(a),
      s = sin(a);
    const age = i / 24;
    const radial = 0.1 + 0.24 * sin(age * 2.53);
    const rise = 0.31 - 0.38 * age + 0.023 * sin(i * 7);
    const bend = 0.1 + 0.26 * age;
    const leaf = new T.Color(i > 21 ? 0x987037 : i > 15 ? 0x536033 : i % 2 ? 0x788e43 : 0x687d40);
    function point(t, side, down, l) {
      const along = t * radial;
      return vertex(
        lean + along * c - side * s,
        0.732 + rise * t + bend * t * (1 - t) - down,
        along * s + side * c,
        leaf,
        l,
      );
    }
    const n = 6;
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      const width = 0.009 + 0.061 * Math.sqrt(Math.max(0, sin(Math.PI * t)));
      const light = (0.65 + 0.76 * t) * (1 + 0.14 * sin(j * 4 + i));
      const k = point(t, -width, 0.34 * width, light);
      point(t, 0, 0, light * 1.08);
      point(t, width, 0.39 * width, light * 0.91);
      uv.push(t, 0.524, t, 0.75, t, 0.976);
      if (!j) continue;
      triangles.push(k - 3, k - 2, k, k, k - 2, k + 1, k - 2, k - 1, k + 1, k + 1, k - 1, k + 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(triangles);
  g.computeVertexNormals();
  const map = atlas();
  const mat = new T.MeshStandardMaterial({
    map,
    alphaTest: 0.37,
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.93,
  });
  const palm = new T.InstancedMesh(g, mat, 768);
  palm.name = 'Sabratha date gardens';
  palm.instanceMatrix.setUsage(T.DynamicDrawUsage);
  palm.castShadow = palm.receiveShadow = true;
  palm.customDepthMaterial = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    map,
    alphaTest: 0.37,
    side: T.DoubleSide,
  });
  for (const material of [mat, palm.customDepthMaterial]) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.groveTime = time;
      shader.vertexShader =
        'uniform float groveTime;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float gust=dot(instanceMatrix[3].xz,vec2(.32,.18))-groveTime*1.06;
        float tip=smoothstep(.04,.33,length(position.xz-vec2(.037,0.)))*smoothstep(.43,.60,position.y);
        transformed.xy += tip*vec2(.009*sin(gust),.013*cos(gust+position.x*9.));
      `,
        );
    };
  }
  return palm;
}
