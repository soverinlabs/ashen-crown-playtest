import * as T from 'three';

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
function stroke(ctx, x, y, u, v, r) {
  ctx.lineWidth = r;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(u, v);
  ctx.stroke();
}

// Draw a spray from the stem out. A single connected twig is the unit of
// repetition in the yard. The ridge uses whole crowns made from these sprays.
function spray(seed) {
  const ctx = canvas(256),
    rand = randomStream(seed);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#76603e';
  for (let j = 0; j < 11; j++) {
    const side = j % 2 ? 1 : -1,
      y = 235 - j * 16;
    const x = 128 + side * (103 - 3.8 * j) * (0.64 + 0.36 * rand()),
      v = y - 53 - rand() * 21;
    stroke(ctx, 128, y, x, v, 1.8);
    stroke(ctx, 128, y + 20, 128, y - 6, 3 - j * 0.17);
    for (let i = 0; i < 8; i++) {
      const u = 128 + ((x - 128) * i) / 8,
        w = y + ((v - y) * i) / 8;
      const a = i % 2 ? -0.19 : 1.07,
        r = 17 + rand() * 26;
      const dx = side * cos(a) * r,
        dy = -sin(a) * r;
      stroke(ctx, u, w, u + dx, w + dy, 1);
      for (let k = 0; k < 6; k++) {
        const d = 0.2 + k * 0.16,
          e = a + (k % 2 ? 0.96 : -0.71) + rand() * 0.35;
        const l = 4 + rand() * 5,
          shade = Math.floor(84 + rand() * 111 + (1 - w / 256) * 50);
        ctx.fillStyle =
          'rgb(' + Math.floor(shade * 0.92) + ',' + shade + ',' + Math.floor(shade * 0.68) + ')';
        ctx.beginPath();
        ctx.ellipse(
          u + d * dx + side * cos(e) * l,
          w + d * dy - sin(e) * l,
          l,
          1.5 + rand() * 2.7,
          -e * side,
          0,
          turn,
        );
        ctx.fill();
      }
    }
  }
  return ctx;
}

function ridgeCrown(index, sprays) {
  const ctx = canvas(256),
    rand = randomStream(814 + index);
  ctx.strokeStyle = '#423b2d';
  const lean = rand() * 26 - 13;
  stroke(ctx, 128, 256, 128 + lean, 76, 6);
  const branches = [];
  for (let i = 0; i < 62; i++) {
    const t = i / 62,
      y = 201 - t * 116,
      a = i * 2.4;
    const spread = (index === 1 ? 49 : 76) * (0.54 + rand() * 0.46) * (1 - t * t * 0.72);
    const x = 128 + lean * t + spread * sin(a),
      end = y - 17 - rand() * 12;
    stroke(ctx, 128 + (lean * (256 - y)) / 180, y + 8, x, end, 1.5);
    branches.push([x, end, a]);
  }
  for (const [x, end, a] of branches) {
    ctx.save();
    ctx.translate(x, end + 11);
    ctx.rotate(0.83 * sin(a));
    const w = 34 + rand() * 33;
    ctx.drawImage(sprays[Math.floor(rand() * 3)].canvas, -w * 0.5, -w * 0.83, w, w * 0.95);
    ctx.restore();
  }
  return new T.MeshBasicMaterial({
    map: map(ctx),
    alphaTest: 0.31,
    side: T.DoubleSide,
    vertexColors: true,
  });
}

export function grove({ quad, bar, box, finish, flat, wood, stone }) {
  const sprays = [71, 573, 23].map(spray);
  const crowns = sprays.map((_, i) => ridgeCrown(i, sprays));
  let rand = randomStream(13849);
  function ridge(x, y, z, h) {
    const w = h * (0.35 + rand() * 0.27),
      length = Math.hypot(x, z),
      ax = (-z * w) / length,
      az = (x * w) / length;
    const tint = [0x797947, 0x556d44, 0x938351, 0x6e884b, 0x55684f][Math.floor(rand() * 5)];
    quad(
      crowns[Math.floor(rand() * 3)],
      tint,
      [x + ax, y - 0.58, z + az],
      [x - ax, y - 0.58, z - az],
      [x - ax, y + h, z - az],
      [x + ax, y + h, z + az],
      1 / 0.48,
      1 / 0.48,
    );
  }
  // Keep the low orchard behind the street roofs, clear of the open harbour.
  for (const s of [-1, 1])
    for (let i = 0; i < 66; i++) {
      ridge(s * (15 + rand() * 9), -0.35, -36 + rand() * (s === 1 ? 14 : 46), 6 + rand() * 6.8);
    }
  // The low peninsula beyond the southern berth breaks up the far waterline.
  function headland(x, t) {
    const h = (11 + 3.7 * sin(0.17 * x) + 0.74 * sin(1.33 * x)) * sin(t * PI);
    return [
      x,
      -2.05 + h * (0.66 + 0.32 * cos(0.081 * x)),
      65 + 9 * sin(0.16 * x) + 2 * cos(0.52 * x) + 28 * t,
    ];
  }
  const coast = randomStream(784);
  // A band of broken rock and low scrub anchors the tree line at the tide.
  function strand(sample) {
    for (let i = 0; i < 3; i++) {
      const [x, y, z] = sample(0.05 + coast() * 0.118);
      const r = 0.43 + coast() * 0.97,
        cap = 0.24 + coast() * 0.78,
        skew = sin(x * 3.7 + z * 1.41),
        taper = 0.33 + 0.17 * skew;
      // Squat shelves and narrow outcrops share a dark, submerged base.
      const at = (a, t) => [
        x + r * (cos(a) * (1 - t * taper) + t * 0.13 * skew),
        y - 1.42 + t * (1.42 + cap + 0.21 * sin(a * 2 + x)),
        z + r * sin(a) * (1 - t * taper) * (0.97 - 0.3 * skew),
      ];
      const tint = [0x736a60, 0x655e52, 0x867d69, 0x59544e][Math.floor(coast() * 4)];
      const face = new T.Color(tint).multiplyScalar(0.68 + skew * 0.09);
      for (let j = 0; j < 5; j++) {
        const a = (j * turn) / 5 + skew,
          b = a + turn / 5,
          p = at(a, 1),
          q = at(b, 1),
          top = [x + r * skew * 0.13, y + cap + 0.19, z];
        quad(stone, face, at(b, 0), at(a, 0), p, q, 1.2, 1.6);
        quad(stone, tint, q, p, top, top, 1, 1);
      }
      ridge(...sample(0.138 + coast() * 0.148), 1.9 + coast() * 2.78);
    }
  }
  for (let x = -42; x < 48; x += 1.5) {
    for (let j = 0; j < 9; j++) {
      const t = j / 9,
        k = (j + 1) / 9;
      quad(
        stone,
        j === 0 ? 0x786d62 : 0x485736,
        headland(x, t),
        headland(x + 1.5, t),
        headland(x + 1.5, k),
        headland(x, k),
        1.5,
        2.8,
      );
    }
    strand((t) => headland(x + coast() * 1.5, t));
    for (let j = 0; j < 6; j++)
      ridge(...headland(x + coast() * 1.5, 0.17 + coast() * 0.49), 3.1 + coast() * 4.8);
  }
  finish('Orchards', false);
  rand = randomStream(56171);

  const time = { value: 0 };
  function breeze(shader) {
    shader.uniforms.groveTime = time;
    shader.vertexShader =
      'uniform float groveTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   float phase=position.x*.85+position.z*.47;
   float gust=sin(groveTime*1.51+phase);
   float flutter=sin(groveTime*4.91+phase*3.1+position.y*2.8);
   transformed+=uv.y*vec3(.052*gust+.017*flutter,.014*flutter,.024*gust);
  `,
      );
  }
  const leaves = sprays.map((ctx) => {
    const m = new T.MeshStandardMaterial({
      map: map(ctx),
      alphaTest: 0.34,
      side: T.DoubleSide,
      vertexColors: true,
      roughness: 0.89,
    });
    m.onBeforeCompile = breeze;
    return m;
  });
  const bark = wood.clone();
  bark.map = new T.TextureLoader().load('/ride/bark.jpg');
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
            .addScaledVector(normal, r * (1 + 0.07 * sin(a * 3 + i * 0.45)))
            .toArray(),
          uv: [(j * circumference * 0.74) / n, height * 0.85],
          normal: normal.toArray(),
        });
        if (i && j) {
          const vertices = [ring[j - 1], ring[j], next[j], next[j - 1]];
          quad(bark, 0xa38a71, ...vertices.map((o) => o.v));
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
  const palette = [0x9db642, 0xbfc451, 0x8ba647, 0x94a845, 0xe0c561, 0x88a94e];
  function tree(x, z, height, colour, spread = 1) {
    const r = 0.028 * height,
      az = rand() * turn,
      base = [x, -0.04, z];
    shade(x, z, 2.15);
    const knee = offset(base, az, 0.12, height * 0.18),
      fork = offset(knee, az + 1.5, 0.18, height * 0.2);
    const leader = offset(fork, az, 0.34, height * 0.32);
    limb([base, knee, fork, leader], [1.57 * r, r, r * 0.81, 0.029], 11);
    // Sink the root tips below grade. Keep the canopy seed stable.
    for (let j = 0; j < 9; j++) {
      const lift = rand(),
        reach = r * (2.2 + rand() * 1.04);
      if (j >= 4) continue;
      const a = az + (j * turn) / 4 + lift * 0.61;
      limb(
        [
          [x, 0.32 + lift * 0.17, z],
          offset(base, a, reach * 0.54, 0.14 + lift * 0.055),
          offset(base, a + 0.16, reach, -0.045),
        ],
        [r * 0.69, r * 0.41, 0.02],
        5,
      );
    }
    for (let i = 0; i < 8; i++) {
      const a = az + i * 2.4,
        u = i / 8,
        reach = spread * height * (0.21 - 0.14 * u) * (0.75 + rand() * 0.5);
      const bend = offset(fork, a, reach * 0.52, height * (0.049 + u * 0.276));
      const tip = offset(bend, a + 0.68 - rand() * 1.36, reach * 0.58, height * (0.11 + 0.108 * u));
      const junction = fork.map((v, j) => v + (leader[j] - v) * u * 0.73);
      limb([junction, bend, tip], [0.51 * r, 0.27 * r, 0.023], 6);
      for (let j = 0; j < 5; j++) {
        const b = a + j * 2.4,
          twig = offset(
            tip,
            b,
            height * (0.054 + 0.063 * rand()) * spread,
            height * (rand() * 0.136 - 0.032),
          );
        bar(tip, twig, 0.115 * r, 0x523d2c, wood, 4, 0.005);
        const tint = new T.Color(palette[colour]).multiplyScalar(0.57 + rand() * 0.38 + 0.44 * u);
        for (let k = 0; k < 6; k++) {
          const l = height * (0.097 + rand() * 0.078) * Math.sqrt(spread);
          fan(twig, b + k * 2.4, l, l * (0.77 + rand() * 0.56), rand() * 1.32 + 0.026, tint);
        }
      }
    }
  }
  // Weathered perimeter of the quay. Keep the southern wall low enough to
  // see the opposite hillside above it from the street.
  box(-23.5, 2.58, -2.2, 0.94, 5.16, 69.3, 0x957c65, stone);
  box(-9.52, 0.97, 32, 28.8, 2.05, 0.96, 0xac957a, stone);
  box(-9.52, 2.07, 32, 28.85, 0.21, 1.21, 0xccc1ad, stone);
  box(-9.52, 0.21, 32, 28.92, 0.43, 1.28, 0x80745b, stone);
  for (let i = 0; i < 10; i++) {
    const x = 4.21 - i * 3;
    box(x, 1.14, 31.96, 0.81, 2.34, 1.36, 0xb0a58f, stone);
    box(x, 2.33, 31.96, 0.95, 0.18, 1.52, 0xcebea8, stone);
    box(x, 2.69, 31.96, 0.68, 0.55, 0.94, 0xa7997d, stone);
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
    // The west doorway at z=17.35 needs an open landing.
    const start = s < 0 ? 18.83 : 16.52;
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
    [3.35, 18.9, 9.6, 3, 1.53],
    [-3.21, 22.24, 9.2, 1, 1.65],
    [3.5, 23.81, 8.84, 2, 1.5],
    [-3.4, 25.48, 8.63, 5, 1.41],
    [3.1, 26.93, 7.05, 1, 1.3],
  ])
    tree(...p);
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 102; j++) {
      const x = (2.61 + rand() * 1.53) * sign,
        z = sign < 0 ? 19.05 + rand() * 8.66 : 16.81 + rand() * 10.91;
      const height = 0.16 + rand() ** 2 * 0.79,
        base = [x, 0.108, z];
      for (let k = 0; k < 5; k++)
        fan(base, 2.4 * k, height, 0.61 * height, 0.74 + rand() * 0.78, palette[(j + k) % 5]);
      for (let k = 0; k < 17; k++) {
        const a = k * 2.4,
          foot = offset(base, a, 0.13 + rand() * 0.19, 0);
        const tip = offset(foot, a, 0.062 + rand() * 0.04, 0.09 + rand() * 0.23);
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
        offset(p, a + 1.57, 0.018, 0),
        offset(p, a - 1.57, 0.018, 0),
        tip,
        tip,
      );
    }
  }
  // A slatted seat at the protected end of the lane.
  for (const x of [-1.43, 0, 1.43]) {
    box(x, 0.22, 28.13, 0.29, 0.44, 0.58, 0x9e907b, stone);
    box(x, 0.73, 28.41, 0.1, 0.94, 0.1, 0x715237, wood);
  }
  for (let j = 0; j < 4; j++) box(0, 0.49, 27.91 + j * 0.15, 3.64, 0.1, 0.138, 0xaf9366, wood);
  for (const y of [0.89, 1.11]) box(0, y, 28.32, 3.64, 0.19, 0.07, 0x9d7c52, wood);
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
  for (const batch of [group, quay])
    batch.traverse((m) => {
      if (m.material === contact) m.castShadow = m.receiveShadow = false;
      if (!leaves.includes(m.material)) return;
      const { color, uv } = m.geometry.attributes;
      // Darker leaf bases and brighter tips give depth on both sides of the sprays.
      for (let i = 0; i < color.count; i++) {
        const v = 0.61 + 0.62 * uv.getY(i);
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
  return {
    ridge,
    strand,
    update: (t) => {
      time.value = t;
    },
  };
}
