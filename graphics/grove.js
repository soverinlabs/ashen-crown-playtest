import * as T from 'three';
import { geology } from './rocks.js';

const { sin, cos, PI } = Math;
const turn = 2 * PI;
function randomStream(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c.getContext('2d');
}
function map(ctx) {
  const texture = new T.CanvasTexture(ctx.canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
// A separate silhouette for fir stands. Each tier has a dark underside,
// finer branch tips and needles lit from the same side as the baked crowns.
function fir() {
  const ctx = canvas(384);
  const rand = randomStream(8355);
  ctx.fillStyle = '#382b25';
  ctx.fillRect(188, 135, 7, 249);
  for (let i = 32; i >= 0; i--) {
    const y = 8 + i * 9.4,
      stem = 192 + 4 * sin(i * 0.42);
    for (const side of [-1, 1]) {
      const radius = (11 + i * 3.8) * (0.49 + rand() * 0.58);
      for (let j = 0; j < 36; j++) {
        const f = j / 36;
        const x = stem + f * radius * side;
        const tip = y + (0.52 - f * 0.3) * radius * f;
        const lit = 64 + 102 * f + 57 * rand() - 27 * side;
        ctx.strokeStyle = 'rgb(' + lit + ',' + lit + ',' + lit * 0.89 + ')';
        ctx.lineWidth = 1 + rand() * 3.6;
        ctx.beginPath();
        ctx.moveTo(x, tip + rand() * 6);
        ctx.lineTo(x + side * (1 + rand() * 10), tip + (0.45 - rand()) * (22 + i * 0.57));
        ctx.stroke();
      }
    }
  }
  return map(ctx);
}
// The same root, leader and crown width at every elevation. Two vertical
// sections preserve the full trunk and three overlapping angled boughs
// expose the leaf texture overhead without tilting the tree at the camera.
export const crownPalette = [0x506a41, 0x947044, 0x77834a, 0x435f45];
export function crownGeometry(inland = false) {
  const vertices = [],
    uv = [],
    tint = [],
    indices = [];
  function section(angle, width, lo, hi, bottom, top, cut, light) {
    const base = vertices.length / 3;
    for (const [y, r, v] of [
      [lo, bottom, cut],
      [hi, top, 1],
    ]) {
      for (const side of [-1, 1]) {
        const x = (side * width) / 2;
        vertices.push(x * cos(angle) + r * sin(angle), y, r * cos(angle) - x * sin(angle));
        uv.push((side + 1) / 2, v);
        const c = light * (v === 1 ? 1 : 0.77);
        tint.push(c, c, c);
      }
    }
    indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  section(0, 1, 0, 1, 0, 0, 0, 1);
  section(PI / 2, 1, 0, 1, 0, 0, 0, 0.95);
  if (inland) {
    // The baked ridge canopies end at v=.21. Keep that whole irregular
    // edge and tuck the ends of the sloping sheets inside the crown.
    for (let j = 0; j < 3; j++)
      section((turn * j) / 3, 0.63, 0.39, 0.89 - 0.03 * j, 0.185, -0.14, 0.2, 0.95 - j * 0.065);
    section(0.61, 0.69, 0.54, 0.81, 0.22, -0.24, 0.2, 1);
  } else {
    for (let j = 0; j < 3; j++)
      section((turn * j) / 3, 0.9, 0.36, 0.91 - 0.033 * j, 0.4, -0.17, 0.27, 0.95 - j * 0.065);
    // A broad layer joins the divided boughs when seen from the map.
    section(0.61, 1.08, 0.66, 0.91, 0.42, -0.44, 0.26, 1.04);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// botany.py bakes the distant crowns and individual near twigs with fixed seeds.
export function grove({ quad, bar, box, finish, flat, wood, stone, roof }, nursery = false) {
  const loader = new T.TextureLoader();
  function tile(name, color = true) {
    const texture = loader.load('/graphics-art/botany/' + name + '.webp');
    if (color) texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
  const crowns = [0, 1, 2, 3].map(
    (i) =>
      new T.MeshBasicMaterial({
        map: i === 3 ? fir() : tile('ridge' + i),
        alphaTest: 0.3,
        alphaToCoverage: true,
        side: T.DoubleSide,
        vertexColors: true,
      }),
  );
  const time = { value: 0 };
  // Give each distant canopy a sheltered base and a wind-exposed crown.
  // A world-space pulse crosses both distant and near foliage.
  const gustField = `
    vec4 windCoord = vec4(position,1.);
    #ifdef USE_INSTANCING
      windCoord = instanceMatrix * windCoord;
    #endif
    windCoord = modelMatrix * windCoord;
    float front=windCoord.x*.32+windCoord.z*.18-groveTime*1.06;
    float pulse=smoothstep(-.64,.91,sin(front)+.29*sin(front*2.83+windCoord.z*.4));
  `;
  for (const canopy of crowns) {
    canopy.onBeforeCompile = (shader) => {
      shader.uniforms.groveTime = time;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `
        #ifdef FOG_EXP2
          float distanceFog = fogDensity * vFogDepth * mix(.64,1.,smoothstep(.006,.019,fogDensity));
          gl_FragColor.rgb = mix(fogColor,gl_FragColor.rgb,exp(-distanceFog*distanceFog));
        #endif
        `,
      );
      shader.vertexShader =
        'uniform float groveTime;\n' +
        shader.vertexShader
          .replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          ${gustField}
          #ifdef USE_INSTANCING
            transformed.xz += vec2(.014,.008)*uv.y*uv.y*pulse;
          #else
            transformed.xz += vec2(.069,.039)*uv.y*uv.y*pulse;
          #endif
        `,
          )
          .replace(
            '#include <color_vertex>',
            `
          #include <color_vertex>
          vColor.rgb *= mix(vec3(.18,.23,.30),vec3(1.54,1.26,1.02),uv.y);
        `,
          );
    };
  }
  let rand = randomStream(13849);
  function ridge(x, y, z, h) {
    // Nearby scrub grows in patches. Leave the skyline uneven at larger distances.
    const density = 0.5 + 0.26 * sin(0.49 * x + 0.22 * z) + 0.24 * sin(0.55 * z - 0.33 * x);
    const habit = sin(3.56 * x + z * 2.47);
    h *= 0.55 + density * 0.73 + 0.13 * habit;
    const pine = y > 0.8 && sin(x * 0.31 - z * 0.23) + 0.64 * habit > 0.6;
    if (pine) h *= 1.3;
    const w = h * (pine ? 0.72 : 1) * (0.355 + rand() * 0.27 - 0.069 * habit),
      length = Math.hypot(x, z),
      ax = (-z * w) / length,
      az = (x * w) / length;
    const tint = new T.Color(
      [0x788c3e, 0x254632, 0x97803a, 0x63813f, 0x33513c][Math.floor(rand() * 5)],
    );
    // Lower crowns stay in the shade. Nearby groves share a tint.
    tint.lerp(new T.Color(sin(x * 0.21 + z * 0.13) > 0.1 ? 0x829339 : 0x2a4831), 0.51);
    // Deciduous stands turn together, with a few holdouts amongst the amber.
    const autumn = sin(x * 0.27 + z * 0.22) + 0.71 * cos(x * 0.53 - z * 0.33) + 0.5 * sin(z * 1.79);
    const hue = sin(x * 6.21 + z * 4.6);
    tint.lerp(
      new T.Color(hue > 0.3 ? 0xe79e36 : hue < -0.4 ? 0xa53312 : 0xc35e16),
      0.96 * T.MathUtils.smoothstep(autumn + 0.25 * hue, 0.43, 1.18),
    );
    tint.multiplyScalar((0.53 + density * 0.54) * (0.6 + 0.4 * T.MathUtils.smoothstep(y, -1, 4)));
    if (pine) tint.set(hue > 0.3 ? 0x446240 : 0x284337);
    const species = Math.floor(rand() * 3);
    const lean = 0.22 * hue;
    quad(
      crowns[pine ? 3 : species],
      tint,
      [x + ax, y - 0.58, z + az],
      [x - ax, y - 0.58, z - az],
      [x - ax * (1 - lean), y + h, z - az * (1 - lean)],
      [x + ax * (1 + lean), y + h, z + az * (1 + lean)],
      1 / 0.48,
      1 / 0.48,
    );
    // Short coppice grows in the same patch as the mature trees.
    // Share the root position so steep rock faces never leave it suspended.
    if (h > 2.4 && hue > -0.14) {
      const spread = 0.49 + 0.21 * hue;
      const side = habit > 0 ? 0.3 : -0.3;
      const point = (k, dy) => [
        x + k * ax - (0.18 * x) / length,
        y + dy,
        z + k * az - (0.18 * z) / length,
      ];
      quad(
        crowns[(species + 1) % 3],
        tint.multiplyScalar(0.54),
        point(side + spread, -0.42),
        point(side - spread, -0.42),
        point(side - spread, h * 0.48),
        point(side + spread, h * 0.48),
        1 / 0.48,
        1 / 0.48,
      );
    }
  }
  // Keep the low orchard behind the street roofs, clear of the open harbour.
  if (!nursery)
    for (const s of [-1, 1])
      for (let i = 0; i < 66; i++) {
        ridge(
          s * ((s > 0 ? 27 : 15) + rand() * 9),
          -0.35,
          -36 + rand() * (s === 1 ? 14 : 46),
          6 + rand() * 6.8,
        );
      }
  // The low peninsula beyond the southern berth breaks up the far waterline.
  function headland(x, t) {
    const h =
      (1 - T.MathUtils.smoothstep(x, 3, 12)) *
      (11 + 3.7 * sin(0.17 * x) + 0.74 * sin(1.33 * x)) *
      sin(t * PI);
    return [
      x,
      -2.05 + h * (0.66 + 0.32 * cos(0.081 * x)),
      65 + 9 * sin(0.16 * x) + 2 * cos(0.52 * x) + 28 * t,
    ];
  }
  const coast = randomStream(784);
  const geologyKit = geology({ quad, box, bar, stone, flat, roof, random: randomStream(198) });
  const { bank, rock } = geologyKit;
  if (!nursery) {
    bank(headland, -42, 81, 2 / 3, ridge);
    for (let x = -42; x < 12; x += 1.5) {
      for (let j = 0; j < 9; j++) {
        const t = j / 9,
          k = (j + 1) / 9;
        quad(
          rock,
          j === 0 ? 0x786d62 : 0x485736,
          headland(x, t),
          headland(x + 1.5, t),
          headland(x + 1.5, k),
          headland(x, k),
          1.5,
          2.8,
        );
      }

      if (x < 9)
        for (let j = 0; j < 6; j++)
          ridge(...headland(x + coast() * 1.5, 0.17 + coast() * 0.49), 3.1 + coast() * 4.8);
    }
    finish('Orchards', false);
  }
  rand = randomStream(56171);

  function breeze(shader) {
    shader.uniforms.groveTime = time;
    shader.vertexShader =
      'uniform float groveTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   ${gustField}
   float phase=windCoord.x*.85+windCoord.z*.47;
   float gust=.88*pulse+sin(groveTime*1.31-phase)*(.16+.28*pulse);
   float bend=smoothstep(.6,4.,position.y);
   float flutter=sin(groveTime*4.91-phase*3.1+position.y*2.8)*(.42+.77*pulse);
   transformed+=uv.y*(.46+.54*bend)*vec3(.072*gust+.014*flutter,.016*flutter,.032*gust);
  `,
      );
  }
  const leaves = [0, 1, 2].map((i) => {
    const m = new T.MeshStandardMaterial({
      map: tile('spray' + i),
      alphaTest: 0.31,
      alphaToCoverage: true,
      side: T.DoubleSide,
      vertexColors: true,
      roughness: 0.89,
    });
    m.onBeforeCompile = (shader) => {
      breeze(shader);
      // Clear the sightline through low branches. Keep their full depth in the sun pass.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `float depthToLeaf = max(.01, vViewPosition.z);
        float edge = length((vViewPosition.xy / depthToLeaf - vec2(0., .10)) * vec2(1., .71));
        diffuseColor.a *= max(smoothstep(3.9, 5.5, depthToLeaf), smoothstep(.21, .44, edge));
        #include <alphatest_fragment>`,
      );
      // Thin leaves pass a fraction of light through the back of the blade.
      // The same shadowed direct light already drives the front in Three.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS == 1 && NUM_RECT_AREA_LIGHTS == 0
        float through = max(-dot(normal,directLight.direction),0.);
        reflectedLight.directDiffuse += through * directLight.color * diffuseColor.rgb * vec3(.087,.073,.038);
        #endif`,
      );
    };
    return m;
  });
  const bark = wood.clone();
  bark.map = loader.load('/ride/bark.jpg');
  bark.normalMap = tile('bark', false);
  bark.normalMap.wrapS = bark.normalMap.wrapT = T.RepeatWrapping;
  bark.roughnessMap = null;
  bark.roughness = 0.96;
  bark.map.colorSpace = T.SRGBColorSpace;
  bark.map.wrapS = bark.map.wrapT = T.RepeatWrapping;
  // Sweep the bark around the whole fork in one run so the texture and
  // normals carry through a bent joint. The smallest twigs use simple tubes.
  const barkUV = [],
    radials = [];
  function limb(points, radii, n) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const count = (points.length - 1) * 2;
    const { normals, binormals } = path.computeFrenetFrames(count, false);
    const circumference = turn * radii[0];
    let height = 0,
      ring;
    for (let i = 0; i <= count; i++) {
      const p = path.getPointAt(i / count);
      const r = i % 2 ? (radii[(i - 1) / 2] + radii[(i + 1) / 2]) * 0.5 : radii[i / 2];
      if (i) height += p.distanceTo(path.getPointAt((i - 1) / count));
      const next = [];
      for (let j = 0; j <= n; j++) {
        const a = (turn * j) / n;
        const normal = normals[i]
          .clone()
          .multiplyScalar(cos(a))
          .addScaledVector(binormals[i], sin(a));
        next.push({
          v: p
            .clone()
            .addScaledVector(
              normal,
              r * (1 + 0.084 * sin(a * 3 + i * 0.45) + 0.047 * cos(a * 5 - 0.6 * i)),
            )
            .toArray(),
          uv: [j / n, height / Math.max(0.7, circumference * 1.27)],
          normal: normal.toArray(),
        });
        if (i && j) {
          const vertices = [ring[j - 1], ring[j], next[j], next[j - 1]];
          quad(bark, 0xdbccae, ...vertices.map((o) => o.v));
          for (const item of vertices) {
            barkUV.push(...item.uv);
            radials.push(...item.normal);
          }
        }
      }
      ring = next;
    }
  }
  function complete(name) {
    const group = finish(name);
    const geometry = group.children.find((m) => m.material === bark).geometry;
    geometry.attributes.uv.array.set(barkUV);
    geometry.attributes.normal.array.set(radials);
    barkUV.length = radials.length = 0;
    return group;
  }
  const shadow = canvas(128);
  const grad = shadow.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, '#211d15ee');
  grad.addColorStop(0.45, '#25231785');
  grad.addColorStop(1, '#32281900');
  shadow.fillStyle = grad;
  shadow.fillRect(0, 0, 128, 128);
  const contact = new T.MeshBasicMaterial({
    map: map(shadow),
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  function shade(x, z, r) {
    quad(
      contact,
      0xffffff,
      [x - r, 0.003, z + r],
      [x + r, 0.003, z + r],
      [x + r, 0.003, z - r],
      [x - r, 0.003, z - r],
      1 / 0.48,
      1 / 0.48,
    );
  }
  function fan([x, y, z], a, length, width, slope, tint) {
    const dx = cos(a) * width * 0.5,
      dz = sin(a) * width * 0.5;
    const d = length * cos(slope),
      u = x - sin(a) * d,
      v = z + cos(a) * d,
      h = y + length * sin(slope);
    quad(
      leaves[Math.floor(rand() * 3)],
      tint,
      [x - dx, y, z - dz],
      [x + dx, y, z + dz],
      [u + dx, h, v + dz],
      [u - dx, h, v - dz],
      1 / 0.48,
      1 / 0.48,
    );
  }
  function offset([x, y, z], a, r, h) {
    return [x + cos(a) * r, y + h, z + sin(a) * r];
  }
  const palette = [0x9daa45, 0xc8af52, 0x728d41, 0x87993f, 0xc99b41, 0x638f57];
  const bronze = new T.Color(0xce751e);
  function tree(x, z, height, colour, spread = 1) {
    const r = height * (0.019 + rand() * 0.013),
      az = rand() * turn,
      base = [x, -0.04, z];
    shade(x, z, 2.15);
    const knee = offset(base, az, 0.07 + rand() * 0.17, height * 0.16),
      fork = offset(knee, az + 1.5, 0.06 + rand() * 0.3, height * (0.15 + rand() * 0.14)),
      shoulder = offset(fork, az - 0.76, 0.12 + rand() * 0.33, height * 0.19),
      leader = offset(shoulder, az + 0.61, 0.2 + rand() * 0.45, height * 0.18);
    limb([base, knee, fork, shoulder, leader], [1.65 * r, r, 0.82 * r, 0.56 * r, 0.032], 12);
    for (let j = 0; j < 6; j++) {
      const lift = rand(),
        reach = r * (2.2 + rand() * 1.06),
        a = az + (j * turn) / 6 + lift * 0.58;
      limb(
        [
          [x, 0.33 + lift * 0.22, z],
          offset(base, a, reach * 0.54, 0.14 + lift * 0.055),
          offset(base, a + 0.16, reach, -0.045),
        ],
        [r * 0.59, r * 0.38, 0.02],
        5,
      );
    }
    // Split low limbs into a rising leader and short, downward facing sprays.
    // Keep the underside more open along the street than in the sheltered court.
    const count = 7 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i++) {
      const a = az + i * 2.4 + rand() * 0.87,
        u = i / count,
        reach = spread * height * (0.21 - 0.13 * u) * (0.72 + rand() * 0.53),
        start = u < 0.5 ? fork : shoulder,
        end = u < 0.5 ? shoulder : leader,
        junction = start.map((v, j) => v + (end[j] - v) * ((u * 2) % 1));
      const bend = offset(junction, a, reach * 0.42, height * (0.04 + rand() * 0.11)),
        kink = offset(
          bend,
          a + 0.61 - rand() * 1.22,
          reach * 0.29,
          height * (0.057 - rand() * 0.064),
        ),
        tip = offset(kink, a + 0.6 - rand() * 1.2, reach * 0.37, height * (0.058 + rand() * 0.09));
      limb([junction, bend, kink, tip], [0.5 * r, 0.31 * r, 0.19 * r, 0.018], 6);
      for (let j = 0; j < 6; j++) {
        const b = a + j * 2.4 + rand(),
          stem = j === 0 ? bend : j < 3 ? kink : tip,
          twig = offset(
            stem,
            b,
            height * (0.035 + 0.07 * rand()) * spread,
            height * (rand() * 0.15 - (j < 3 ? 0.054 : 0.028)),
          );
        bar(stem, twig, 0.094 * r, 0x664f31, wood, 4, 0.005);
        const exposed = T.MathUtils.smoothstep(
          sin(twig[0] * 0.89 + twig[2] * 0.37) + 0.56 * u,
          0.52,
          1.5,
        );
        const tint = new T.Color(palette[colour])
          .lerp(bronze, exposed * (colour === 1 ? 0.78 : 0.25))
          .multiplyScalar(0.51 + rand() * 0.52 + 0.54 * u);
        const length = height * (0.071 + rand() * 0.069) * Math.sqrt(spread);
        for (let k = 0; k < 5; k++) {
          const slope = rand() * 1.55 - (k === 0 && twig[1] > 3.6 ? 0.72 : 0.13);
          const scale = k === 4 ? 0.64 : k === 3 ? 0.84 : 1.06;
          fan(
            twig,
            b + k * 2.4,
            length * scale,
            length * scale * (0.68 + rand() * 0.42),
            slope,
            tint,
          );
        }
      }
    }
  }
  function dress(batch) {
    batch.traverse((m) => {
      if (m.material === contact) m.castShadow = m.receiveShadow = false;
      if (!leaves.includes(m.material)) return;
      const { color, uv } = m.geometry.attributes;
      // Darker leaf bases and brighter tips give depth on both sides of the sprays.
      for (let i = 0; i < color.count; i++) {
        const v = 0.52 + 0.83 * uv.getY(i);
        color.setXYZ(i, color.getX(i) * v, color.getY(i) * v, color.getZ(i) * v);
      }
      m.customDepthMaterial = new T.MeshDepthMaterial({
        depthPacking: T.RGBADepthPacking,
        map: m.material.map,
        alphaTest: m.material.alphaTest,
        side: T.DoubleSide,
      });
      m.customDepthMaterial.onBeforeCompile = breeze;
    });
    return batch;
  }
  if (nursery)
    return { tree, complete, dress, ridge, crowns, time, fan, shade, offset, ...geologyKit };
  // Weathered perimeter of the quay. Keep the southern wall low enough to
  // see the opposite hillside above it from the street.
  box(-23.5, 2.58, -2.2, 0.94, 5.16, 69.3, 0x957c65, stone);
  box(-9.52, 0.97, 32, 28.8, 2.05, 0.96, 0x766954, stone);
  // The player can walk right up to the return wall behind the bench.
  // Bed each course into the backing with a sloping edge to catch the sun.
  const masonry = randomStream(2187);
  for (let j = 0; j < 5; j++) {
    const lo = 0.43 + j * 0.303,
      hi = lo + 0.294;
    let left = -23.9;
    while (left < 4.85) {
      const end = left + 0.42 + 0.71 * masonry();
      const right = end > 4.56 ? 4.85 : end;
      const z = 31.486 - 0.041 * masonry();
      const bevel = 0.012 + 0.017 * masonry();
      const tint = new T.Color(
        [0xc8b8a0, 0xd6bea0, 0xc6b290, 0xbcae99, 0xcbb392][Math.floor(masonry() * 5)],
      );
      tint.multiplyScalar((0.82 + 0.23 * masonry()) * (j === 0 ? 0.74 : 1));
      const face = (depth, b) => [
        [left + b, lo + b, depth],
        [left + b, hi - b, depth],
        [right - b, hi - b, depth],
        [right - b, lo + b, depth],
      ];
      const cap = face(z, bevel),
        inset = face(31.526, 0);
      const width = right - left;
      quad(stone, tint, ...cap, width, 0.294);
      for (let k = 0; k < 4; k++) {
        const next = (k + 1) % 4;
        quad(stone, tint, inset[k], inset[next], cap[next], cap[k], k % 2 ? width : 0.294, 0.07);
      }
      left = right + 0.008;
    }
  }
  for (let i = 0; i < 27; i++) {
    const x = 4.36 - i * 1.068;
    box(x, 2.07, 32, 1.056, 0.21 + sin(6 * x) * 0.018, 1.21, i % 3 ? 0xccc1ad : 0xb7ac9d, stone);
    box(x, 1.959, 32, 1.059, 0.055, 1.11, 0x88775e, stone);
  }
  box(-9.52, 0.21, 32, 28.92, 0.43, 1.28, 0x80745b, stone);
  for (let i = 0; i < 10; i++) {
    const x = 4.21 - i * 3;
    box(x, 1.14, 31.96, 0.81, 2.34, 1.36, 0xb0a58f, stone);
    box(x, 2.33, 31.96, 0.95, 0.18, 1.52, 0xcebea8, stone);
    box(x, 2.69, 31.96, 0.68, 0.55, 0.94, 0xa7997d, stone);
    box(x, 2.99, 31.96, 0.75, 0.108, 1.02, 0xceb79a, stone);
    box(x, 0.29, 31.96, 0.925, 0.58, 1.44, 0x988467, stone);
    box(x, 0.59, 31.96, 0.96, 0.11, 1.47, 0xbdab8f, stone);
  }
  for (const [x, z, h, col] of [
    [3.39, 29.76, 9.54, 3],
    [-1.5, 30.06, 7.84, 1],
    [-5.6, 28.72, 11.58, 2],
    [-9.76, 28.62, 8.87, 5],
    [-14.38, 28.36, 10.28, 0],
    [-19.8, 28.93, 8.24, 1],
  ]) {
    tree(x, z, h, col);
    for (let j = 0; j < 26; j++) {
      const p = offset([x, 0, z], 2.4 * j, rand() * 1.52 + 0.3, 0);
      // Keep the bench seat and back clear of mature branches.
      if (Math.abs(p[0]) < 2.32 && p[2] < 29.36) p[2] = 29.36 + j * 0.015;
      shade(p[0], p[2], 0.71);
      for (let k = 0; k < 5; k++)
        fan(p, 2.4 * k, 0.49 + rand() * 0.82, 0.73, 0.64 + rand(), palette[k]);
    }
  }
  // The path through the trees keeps a clear central strip. Plant on the
  // raised soil, leave the stone edge exposed, and scatter loose leaves beyond.
  for (const s of [-1, 1]) {
    // Keep the west doorway and the freight pier approach clear.
    const start = s < 0 ? 18.83 : 19.37;
    box(s * 3.35, 0.045, (start + 28.1) / 2, 2.23, 0.12, 28.1 - start, 0x523f24, stone);
    for (let i = 0; i < 15; i++) {
      const height = 0.16 + rand() * 0.061;
      const tint = rand() < 0.5 ? 0xb8a88d : 0xa1937e;
      const z = 16.89 + i * 0.77;
      if (z >= start) box(s * 2.2, 0.079, z, 0.22, height, 0.755, tint, stone);
    }
    for (const z of [start, 28.1]) box(s * 3.44, 0.086, z, 2.29, 0.17, 0.21, 0xb4a080, stone);
  }
  for (const p of [
    [-3.39, 19.44, 8.18, 0, 1.37],
    [4.02, 19.89, 9.6, 3, 1.53],
    [-3.21, 22.24, 9.2, 1, 1.65],
    [3.5, 23.81, 8.84, 2, 1.5],
    [-3.4, 25.48, 8.63, 5, 1.41],
    [3.1, 26.93, 7.05, 1, 1.3],
  ])
    tree(...p);
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 102; j++) {
      const x = (2.61 + rand() * 1.53) * sign,
        z = sign < 0 ? 19.05 + rand() * 8.66 : 19.72 + rand() * 8;
      // Short turf around the tethered horses. Keep the same seed sequence
      // outside their bays so that plants elsewhere retain their shape.
      const bay = sign < 0 ? z > 21.92 && z < 25.76 : z > 19.26 && z < 23.26;
      const height = (0.16 + rand() ** 2 * 0.79) * (bay ? 0.086 : 1),
        base = [x, 0.108, z];
      for (let k = 0; k < 5; k++)
        fan(base, 2.4 * k, height, 0.61 * height, 0.74 + rand() * 0.78, palette[(j + k) % 5]);
      for (let k = 0; k < 17; k++) {
        const a = k * 2.4,
          foot = offset(base, a, 0.13 + rand() * 0.19, 0);
        const tip = offset(
          foot,
          a,
          0.062 + rand() * 0.04,
          (0.09 + rand() * 0.23) * (bay ? 0.3 : 1),
        );
        quad(
          flat,
          k % 2 ? 0x535622 : 0x77782d,
          offset(foot, a + 1.57, 0.016, 0),
          offset(foot, a - 1.57, 0.016, 0),
          tip,
          tip,
        );
      }
      if (rand() < 0.28) {
        if (bay) {
          rand();
          continue;
        }
        const bud = offset(base, 1.2, 0.16, height + 0.12);
        bar(base, bud, 0.006, 0x585128, flat, 3);
        const colour = rand() < 0.5 ? 0xf2e7b7 : 0x967aba;
        for (let k = 0; k < 5; k++) {
          const a = (k * turn) / 5,
            m = offset(bud, a, 0.033, 0.008);
          quad(
            flat,
            colour,
            bud,
            offset(m, a + 1.57, 0.019, 0),
            offset(bud, a, 0.058, 0.024),
            offset(m, a - 1.57, 0.019, 0),
          );
        }
      }
    }
    for (let j = 0; j < 770; j++) {
      const a = turn * rand(),
        p = [sign * (2.18 - 2.18 * rand() ** 4), 0.006, 15 + rand() * 13.04];
      const tip = offset(p, a, 0.045 + rand() * 0.087, 0.009);
      quad(
        flat,
        [0x896337, 0x745b2c, 0xbc8b42, 0x827236][j % 4],
        p,
        offset(offset(p, a, 0.032, 0.008), a + 1.22, 0.02, 0),
        tip,
        offset(offset(p, a, 0.042, 0.013), a - 1.57, 0.021, 0),
      );
    }
  }
  // Chamfered oak slats with mortised stone seats and iron through-bolts.
  const iron = 0x56504b;
  function stud(x, y, z, radius, front) {
    const rim = (a) => [
      x + radius * cos(a),
      y + (front ? radius * sin(a) : 0),
      z + (front ? 0 : radius * sin(a)),
    ];
    const tip = [x, y + (front ? 0 : 0.004), z - (front ? 0.009 : 0)];
    for (let j = 0; j < 8; j++)
      quad(flat, iron, rim((j * PI) / 4), rim(((j + 1) * PI) / 4), tip, tip);
  }
  function plank(y, z, h, d, length, col) {
    const section = [
      [-h + 0.014, -d],
      [h - 0.015, -d],
      [h, -d + 0.015],
      [h, d - 0.015],
      [h - 0.015, d],
      [-h + 0.014, d],
      [-h, d - 0.014],
      [-h, -d + 0.014],
    ];
    // Worn shoulders, small splits and bruises at the cut ends. Keep
    // the boards under the through-bolts level where they meet the supports.
    const corner = (x, j) => {
      const wear = sin(131 * x + z * 64 + y * 5 + j * 1.82);
      const rim = j > 1 && j < 6;
      return [
        x + 0.009 * wear,
        y + section[j][0] + (rim ? 0.003 : 0.001) * wear,
        z + section[j][1] + 0.003 * cos(39 * x + y + 53 * j),
      ];
    };
    const cuts = [
      -length,
      -length + 0.045,
      -1.38,
      -0.72,
      -0.12,
      0.89,
      1.65,
      length - 0.034,
      length,
    ];
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8;
      const tint = new T.Color(j === 1 ? 0xe4cc9e : j === 7 ? 0x94755a : col);
      for (let i = 1; i < cuts.length; i++) {
        const x = cuts[i - 1],
          u = cuts[i];
        const grain = 0.87 + 0.14 * sin(y * 80 + i * 2.3 + j);
        quad(
          wood,
          tint.clone().multiplyScalar(grain),
          corner(x, j),
          corner(u, j),
          corner(u, k),
          corner(x, k),
          u - x,
          Math.hypot(section[j][0] - section[k][0], section[j][1] - section[k][1]),
        );
      }
      for (const x of [-length, length]) {
        const centre = [x, y, z];
        quad(wood, 0xa88966, corner(x, j), corner(x, k), centre, centre, 0.12, 0.12);
      }
    }
    const scratch = randomStream(Math.round((y + z) * 1e5));
    for (let i = 0; i < 24; i++) {
      const tip = i % 2 ? -1 : 1;
      const x = tip * (length - 0.026 - scratch() ** 3 * 1.58),
        u = x - tip * (0.027 + 0.17 * scratch());
      const s = (scratch() - 0.5) * 1.22;
      const line = (l, off) =>
        h > d ? [l, y + h * s + off, z - d - 0.003] : [l, y + h + 0.004, z + d * s + off];
      const a = line(u, 0.002);
      quad(flat, i % 3 ? 0x603c22 : 0xb88953, line(x, -0.002), line(x, 0.004), a, a);
    }
  }
  for (const x of [-1.43, 0, 1.43]) {
    shade(x, 28.13, 0.72);
    box(x, 0.075, 28.13, 0.38, 0.15, 0.66, 0xa0917c, stone);
    box(x, 0.239, 28.13, 0.25, 0.22, 0.53, 0x91836d, stone);
    box(x, 0.39, 28.13, 0.33, 0.1, 0.61, 0xc5b899, stone);
    box(x, 0.73, 28.452, 0.118, 0.95, 0.116, 0x715237, wood);
    box(x, 0.66, 28.452, 0.125, 0.078, 0.126, iron, flat);
    box(x, 1.206, 28.452, 0.127, 0.033, 0.132, iron, flat);
    for (const y of [0.89, 1.11]) {
      stud(x, y, 28.314, 0.025, true);
    }
    for (let j = 0; j < 4; j++) {
      const z = 27.91 + j * 0.15;
      stud(x, 0.541, z, 0.013, false);
    }
  }
  for (let j = 0; j < 4; j++)
    plank(
      0.49,
      27.91 + j * 0.15,
      0.05,
      0.069,
      1.82 + 0.013 * cos(3 * j),
      j % 2 ? 0xbfa677 : 0xb19a7a,
    );
  plank(0.89, 28.355, 0.095, 0.04, 1.822, 0xb49b78);
  plank(1.11, 28.355, 0.095, 0.04, 1.837, 0xc9ab89);
  const quay = complete('Quay orchard');
  rand = randomStream(17774);
  // The side enclosure joins the main keep to the two gate towers. Without
  // it, the view between the low trunks would extend past the paved area.
  for (const sign of [-1, 1]) {
    const x = sign * 11.2;
    box(x, 3.52, -47.35, 0.98, 7.04, 21.4, 0xc9b498, stone);
    box(x, 6.96, -47.35, 1.35, 0.31, 21.4, 0xcab89c, stone);
    box(x, 0.54, -47.35, 1.4, 1.09, 21.4, 0xac9b88, stone);
    box(sign * 9.1, 3.52, -36.76, 5.2, 7.04, 0.99, 0xc9b498, stone);
    for (let i = 0; i < 16; i++) {
      const z = -37 - i * 1.34;
      box(x, 7.54, z, 1.03, 0.9, 0.72, 0xc5b29d, stone);
      if (i % 3 === 0) {
        box(x - sign * 0.5, 3.4, z, 0.83, 6.8, 1.03, 0xc9b9a2, stone);
        box(x - sign * 0.5, 5.65, z, 1.09, 0.29, 1.28, 0xb9ac9e, stone);
      } else box(x - sign * 0.51, 5.18, z, 0.06, 1.32, 0.19, 0x433c34, flat);
    }
  }
  // Garden beds stay outside the gate, stores, central lane and fountain.
  const plots = [
    [-4.18, -40.91, 8.4, 2],
    [4.67, -41.32, 9.7, 1],
    [-5.54, -46.6, 10.5, 0],
    [6.87, -44.98, 7.5, 3],
    [-7.9, -50.66, 8, 1],
    [7.18, -50.52, 10.8, 5],
    [-4.84, -54.49, 8.8, 4],
    [4.2, -52.65, 8.95, 0],
    [-9.28, -43, 10.8, 3],
    [10, -42, 11.6, 2],
  ];
  for (const plot of plots) tree(...plot);
  for (const [x, z] of plots) {
    for (let i = 0; i < 33; i++) {
      const a = i * 2.4,
        d = 0.52 + rand() * 1.27,
        X = x + d * cos(a),
        Z = z + d * sin(a);
      if (Math.abs(X) < 2.87 || Z > -39.2 || (Math.abs(X) < 4 && Math.abs(Z + 43.17) < 0.9))
        continue;
      const l = 0.29 + rand() ** 2 * 0.75;
      shade(X, Z, l * 0.96);
      for (let k = 0; k < 7; k++)
        fan(
          [X, 0, Z],
          k * 2.4 + a,
          l * (0.69 + rand() * 0.51),
          l * 0.72,
          0.39 + rand(),
          palette[k % 6],
        );
      for (let j = 0; j < 18; j++) {
        const p = offset([X, 0.007, Z], j * 2.4, 0.18 + rand() * 0.65, 0),
          q = j * 0.83;
        const tip = offset(p, q, 0.08, rand() < 0.47 ? 0.006 : 0.11 + rand() * 0.12);
        quad(
          flat,
          tip[1] < 0.08 ? 0xa27a39 : 0x71812a,
          offset(p, q + PI * 0.5, 0.014, 0),
          offset(p, q - PI * 0.5, 0.014, 0),
          tip,
          tip,
        );
      }
    }
  }
  const group = complete('Castle gardens');
  dress(group);
  dress(quay);
  return {
    ridge,
    ...geologyKit,
    update: (t) => {
      time.value = t;
    },
  };
}
