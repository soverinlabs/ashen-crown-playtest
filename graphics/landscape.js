import * as T from 'three';
import { batchKit } from './port.js';
import { grove } from './grove.js';
const { sin, cos, abs, min, max, PI } = Math;
const smooth = T.MathUtils.smoothstep;
function stream(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Sample road edges, house lots, the market squares and the shoreline once.
// Distances are in metres. The same clearance field is used for every layer.
function margins({ coast, roads, obstacles }) {
  const dist = new Float32Array(512 * 512).fill(12);
  const index = (x, z) => Math.round((x + 126) * 2) + 512 * Math.round((z + 111) * 2);
  function paint(x0, x1, z0, z1, sdf) {
    for (let x = max(-125, Math.floor(x0) - 12); x <= min(111, x1 + 12); x += 0.5)
      for (let z = max(-110, Math.floor(z0) - 12); z <= min(122, z1 + 12); z += 0.5) {
        const i = index(x, z);
        dist[i] = min(dist[i], sdf(x, z));
      }
  }
  for (const { points, width } of roads)
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        [u, v] = points[i],
        dx = u - a,
        dz = v - b;
      paint(min(a, u), max(a, u), min(b, v), max(b, v), (x, z) => {
        const t = min(1, max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
        return Math.sqrt((x - a - t * dx) ** 2 + (z - b - t * dz) ** 2) - width * 0.5;
      });
    }
  for (const { x, z, w, d, yaw = 0 } of obstacles) {
    const r = (w + d) * 0.5,
      c = cos(yaw),
      s = sin(yaw);
    paint(x - r, x + r, z - r, z + r, (a, b) =>
      max(abs((a - x) * c - (b - z) * s) - w / 2, abs((a - x) * s + (b - z) * c) - d / 2),
    );
  }
  // Paving is uninterrupted through the two central squares and along the quay.
  // Keep the collars of earth behind the houses free for grasses.
  for (const [x, z, w, d] of [
    [1, -96, 85, 73],
    [74, -73, 19, 42],
    [-95, 68, 59, 34],
    [0, -90, 91, 59],
    [26, -48, 32, 23],
    [-89, 78, 53, 13],
    [-50, 60, 14, 42],
  ]) {
    paint(x, x + w, z, z + d, (a, b) => max(x - a, a - x - w, z - b, b - z - d));
  }
  return (x, z) => min(dist[index(x, z)], coast(z) - x - 1.2);
}

function hills(scene, layout, { ridge, rangeMaterial }, kit, pasture) {
  const rnd = stream(5188);
  const island = new T.PlaneGeometry(600, 600, 150, 150).rotateX(-PI / 2);
  const { position } = island.attributes;
  const color = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
  const moss = new T.Color(0x42462d),
    stone = new T.Color(0x1e3447);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i);
    // Beyond the landward edges, fields turn into steep forest then bare rock.
    // Leave the shipping lanes open with a lower saddle across the bay.
    const offshore = smooth(x - layout.coast(z), -6, 31);
    const d = max(-125 - x, x - 115, -110 - z, z - 122);
    const t = smooth(d, 0, 93),
      b = smooth(d, 2, 29);
    const fold =
      sin(0.042 * x + 0.041 * z) + sin(0.067 * x - 0.037 * z) + 0.7 * sin(0.118 * x + 0.1 * z);
    const y =
      -0.38 -
      offshore * 17 +
      b * (5 + sin(x * 0.18) * sin(z * 0.12) * 2.5) +
      t * (30 + fold * 11 + rnd() * 8);
    // Ease up from just below the grass, breaking the boundary into lobes.
    const toe = (1 - smooth(d, 4, 11)) * (0.24 * sin(x + z * 0.73) + 0.13 * fold);
    position.setY(i, d < 0 ? -0.19 - offshore * 17 : y + toe);
    island.attributes.uv.setXY(i, x * 0.5, -z * 0.5);
    const tint = moss
      .clone()
      .lerp(stone, smooth(y, 4, 24))
      .multiplyScalar(0.8 + rnd() * 0.36);
    color.setXYZ(i, tint.r, tint.g, tint.b);
    if (d > 4 && y > -0.15 && y < 29 && rnd() < 0.9 * smooth(38 - y, 0, 18))
      ridge(x, y + toe - 0.55, z, 4 + rnd() * 7);
  }
  island.setAttribute('color', color);
  island.computeVertexNormals();
  // Use the exact ground shader at the tree line, including the wetness,
  // normal maps and weather. Leave the skyline on its cheaper rock shader.
  const meadow = [],
    rock = [],
    index = island.index.array;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2];
    const top = max(position.getY(a), position.getY(b), position.getY(c));
    if (top < 0) continue;
    const group = top < 7 ? meadow : rock;
    group.push(a, b, c);
  }
  island.setIndex(meadow.concat(rock));
  island.addGroup(0, meadow.length, 0);
  island.addGroup(meadow.length, rock.length, 1);
  const slopes = new T.Mesh(island, [pasture, rangeMaterial()]);
  slopes.receiveShadow = true;
  slopes.name = 'Coastal highlands';
  scene.add(slopes);
  kit.finish('Wooded ridges', false);
}

// Draw the stems behind the ears, so the back layer never hides the grain.
function wheat(ctx, variant) {
  const rnd = stream(581 + variant);
  const stems = [];
  const seeds = ['#c59645', '#d7af59', '#edca77', '#bd8a3e', '#cfb369'];
  for (let i = 0; i < 39; i++) {
    const x = 38 + rnd() * 180;
    const head = 46 + 73 * rnd() ** 1.7 + 0.17 * abs(x - 128);
    const lean = (variant - 2) * 4 + (rnd() - 0.5) * 39;
    const tip = x + lean;
    const hue = Math.floor(rnd() * seeds.length);
    const straw = ctx.createLinearGradient(x, 258, tip, head);
    straw.addColorStop(0, '#59401c');
    straw.addColorStop(0.65, i % 3 ? '#a98537' : '#827333');
    straw.addColorStop(1, seeds[hue]);
    ctx.strokeStyle = straw;
    ctx.lineWidth = 1.15 + rnd() * 0.64;
    ctx.beginPath();
    ctx.moveTo(x, 258);
    ctx.quadraticCurveTo(x, (258 + head) / 2, tip, head);
    ctx.stroke();
    for (let j = 0; j < 3; j++) {
      const f = 0.1 + j * 0.23 + 0.13 * rnd();
      const y = 258 - f * (258 - head);
      const base = x + lean * f * f;
      const s = (i + j) % 2 ? 1 : -1;
      const end = base + s * (9 + 26 * rnd());
      const reach = 17 + 31 * rnd();
      ctx.fillStyle = j === 2 ? seeds[hue] : i % 2 ? '#8d722f' : '#76662a';
      ctx.beginPath();
      ctx.moveTo(base, y);
      ctx.quadraticCurveTo(base + 6 * s, y - reach, end, y - reach + 15 * rnd());
      ctx.quadraticCurveTo(base + 11 * s, y - reach + 8, base, y + 3);
      ctx.fill();
    }
    stems.push([tip, head, lean, hue]);
  }
  for (const [x, y, lean, hue] of stems) {
    ctx.save();
    ctx.translate(x, y + 2);
    ctx.rotate(lean * 0.014 + (rnd() - 0.5) * 0.22);
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = '#edd28a';
    for (let j = 0; j < 10; j++) {
      const s = j % 2 ? 1 : -1;
      const base = -1.76 * j;
      ctx.beginPath();
      ctx.moveTo(s, base);
      ctx.lineTo(s * (3 + 4 * rnd()), base - 9 - 8 * rnd());
      ctx.stroke();
      ctx.fillStyle = s < 0 ? seeds[hue] : j < 4 ? '#99702e' : '#edc36d';
      ctx.beginPath();
      ctx.ellipse(1.2 * s, base, 1.16, 3.1, s * 0.43, 0, 2 * PI);
      ctx.fill();
    }
    ctx.restore();
  }
}

// A tuft atlas keeps the individual stems and awns without a mesh per blade.
// The plant density and distance taper follow down-the-wall's vegetation pass.
function tuftMaterial(time, walker) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 256;
  const ctx = canvas.getContext('2d'),
    rnd = stream(9);
  for (let k = 0; k < 8; k++) {
    ctx.save();
    ctx.translate(k * 256, 0);
    ctx.beginPath();
    ctx.rect(0, 0, 256, 256);
    ctx.clip();
    if (k >= 3) {
      wheat(ctx, k - 3);
      ctx.restore();
      continue;
    }
    for (let i = 0; i < 66; i++) {
      const x = 49 + 158 * rnd(),
        h = 54 + 173 * rnd() * (1 - 0.008 * abs(x - 128));
      const u = x + (x - 128) * 0.26 + (rnd() - 0.5) * 49;
      const mid = 262 - h * 0.68;
      ctx.fillStyle = ['#abb75d', '#7d963a', '#9bab4f', '#7d8b45'][Math.floor(rnd() * 4)];
      ctx.beginPath();
      ctx.moveTo(x - 2, 264);
      ctx.quadraticCurveTo(x - 2, mid, u, 262 - h);
      ctx.quadraticCurveTo(x + 2, mid, x + 2, 264);
      ctx.fill();
      if (k === 1 && i % 5 === 0) {
        ctx.fillStyle = '#e2ba6c';
        ctx.beginPath();
        ctx.ellipse(u, 262 - h, 1.6, 12, (u - x) * 0.009, 0, PI * 2);
        ctx.fill();
      }
      if (k === 2 && i % 4 === 0) {
        ctx.fillStyle = i % 3 ? '#fff4d1' : '#db3a14';
        for (let a = 0; a < 6; a++) {
          ctx.beginPath();
          ctx.arc(u + 4 * cos(a), 262 - h + 4 * sin(a), 3, 0, 2 * PI);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const mat = new T.MeshStandardMaterial({
    map,
    roughness: 1,
    alphaTest: 0.27,
    side: T.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.groveWind = time;
    shader.uniforms.walker = walker;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      normal *= faceDirection;
    `,
    );
    shader.vertexShader =
      'uniform vec3 walker; uniform float groveWind;\n' +
      shader.vertexShader
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      float phase=dot(root.xz,vec2(.61,.46))-groveWind*1.67;
      transformed.x+=uv.y*uv.y*(.055*sin(phase)+.023*sin(phase*2.9));
      // Bend each rooted spray away from the walker in world space, then
      // rotate that deflection back into this particular crossed card.
      vec2 offset=root.xz-walker.xz;
      float dist=length(offset);
      float bend=(1.-smoothstep(.14,.91,dist))*uv.y;
      vec2 away=offset/max(.09,dist);
      vec2 right=instanceMatrix[0].xz;
      vec2 front=instanceMatrix[2].xz;
      transformed.x+=.47*bend*dot(right,away)/dot(right,right);
      transformed.z+=.47*bend*dot(front,away);
      transformed.y*=(1.-.71*bend)*(1.-smoothstep(27.,45.,length(root-cameraPosition)));
    `,
        )
        .replace(
          '#include <uv_vertex>',
          `
      #include <uv_vertex>
      vMapUv.x = (vMapUv.x+floor(instanceColor.r*8.))/8.;
    `,
        )
        .replace(
          '#include <color_vertex>',
          `
      #include <color_vertex>
      vColor.rgb=vec3(instanceColor.g)*mix(vec3(.22,.2,.18),vec3(1.15),uv.y);
    `,
        );
  };
  return mat;
}

function fields(scene, margin, time, walker) {
  const rnd = stream(1298);
  const material = tuftMaterial(time, walker);
  const geom = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  // Blend the horizontal face normals toward the soil normal so the two
  // crossed strips catch the same sun from either side.
  const normals = geom.attributes.normal;
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0.16);
  const grass = new T.Group();
  grass.name = 'Road verges and grain fields';
  scene.add(grass);
  const matrix = new T.Matrix4(),
    scale = new T.Vector3(),
    color = new T.Color();
  // Batches are culled independently. The final few metres taper to ground level.
  for (let a = -125; a < 111; a += 25)
    for (let b = -110; b < 122; b += 25) {
      const bunch = [];
      for (let x = a; x < min(a + 25, 110); x += 0.7)
        for (let z = b; z < min(b + 25, 121.3); z += 0.7) {
          const u = x + 0.68 * rnd(),
            v = z + 0.68 * rnd(),
            d = margin(u, v);
          if (d < 0.14) continue;
          const crop = grain(u, v) && d > 1.1;
          const cover =
            sin(u * 0.48 + v * 0.21) + cos(v * 0.79 - u * 0.11) + 0.7 * sin(v * 1.72 + u * 0.9);
          if (!crop && cover < rnd() * 2 - 1.3) continue;
          const size = (0.5 + 0.5 * smooth(d, 0, 2)) * (0.14 + 0.1 * cover + 0.27 * rnd());
          const flower = sin(0.28 * u + 0.16 * v) > 0.5 && cover > 1;
          bunch.push([
            u,
            v,
            crop ? 0.58 + 0.18 * cos(0.39 * u + 0.24 * v) ** 2 + 0.26 * rnd() : size,
            crop ? 3 : flower && rnd() < 0.44 ? 2 : rnd() < 0.28 ? 1 : 0,
          ]);
        }
      if (!bunch.length) continue;
      const clump = new T.InstancedMesh(geom, material, bunch.length * 2);
      let i = 0;
      for (const [x, z, h, k] of bunch) {
        const yaw = rnd() * PI;
        scale.set(0.86 + rnd() * 0.57, h, 1);
        const brightness = 0.59 + 0.38 * rnd();
        let tile = k === 3 ? 3 + Math.floor((5 * yaw) / PI) : k;
        const patch = k === 3 ? 1 + 0.18 * sin(x * 0.88 + z * 0.52) : 1;
        for (const angle of [yaw, yaw + PI / 2]) {
          matrix.makeRotationY(angle).scale(scale).setPosition(x, -0.018, z);
          clump.setMatrixAt(i, matrix);
          color.setRGB((tile + 0.5) / 8, brightness * patch, 0);
          clump.setColorAt(i++, color);
          if (k === 3) tile = 3 + ((tile - 3 + 2) % 5);
        }
      }
      clump.receiveShadow = true;
      clump.computeBoundingSphere();
      grass.add(clump);
    }
  return (p) => {
    for (const clump of grass.children) {
      const bounds = clump.boundingSphere;
      clump.visible = bounds.center.distanceToSquared(p) < (45 + bounds.radius) ** 2;
    }
  };
}

function grain(x, z) {
  return (
    (abs(x + 80) < 16 && abs(z + 38) < 14) ||
    (abs(x + 13) < 14 && abs(z + 84) < 11) ||
    (abs(x + 102) < 14 && abs(z - 33) < 9)
  );
}
function forest(scene, layout, margin, nursery) {
  const { tree, complete, dress, crowns } = nursery;
  const rng = stream(323);
  const stands = [];
  const sets = [2, 1, 3, 5].map((species, i) => {
    tree(0, 0, 8, species, [1, 0.89, 1.25, 0.84][i]);
    const group = dress(complete('Tree prototype'));
    scene.remove(group);
    return { group, trees: [] };
  });
  function plant(x, z, h, species) {
    if (!layout.open(x, z) || margin(x, z) < 1.6 || grain(x, z)) return;
    if (stands.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (0.37 * (p.h + h)) ** 2)) return;
    const scale = h / 8;
    const matrix = new T.Matrix4()
      .makeRotationY(2 * PI * rng())
      .scale(new T.Vector3(scale, scale, scale))
      .setPosition(x, 0, z);
    const card = new T.Matrix4().makeScale(h * 0.85, h * 0.95, h * 0.85).setPosition(x, -0.44, z);
    const p = { x, z, h, matrix, card, range: (33 + rng() * 7) ** 2 };
    stands.push(p);
    sets[species].trees.push(p);
    layout.obstacles.push({ x, z, w: 0.56 * scale, d: 0.56 * scale, yaw: 0 });
  }
  // Orchard trees are grown in rows. Wild stands follow the patch boundary.
  for (let x = -110; x < -77; x += 5.5)
    for (let z = -14; z < 12; z += 5.2)
      plant(x + rng() * 0.6, z + rng() * 0.5, 4.7 + rng() * 0.91, rng() < 0.2 ? 1 : 2);
  for (let i = 0; i < 2900; i++) {
    const x = -124 + rng() * 230,
      z = -109 + rng() * 230;
    const d = margin(x, z);
    if (
      d < 1.7 ||
      (x > -8 && z < -20 && z > -92 && x < 89) ||
      (x > -98 && x < -36 && z > 67 && z < 103)
    )
      continue;
    const stand =
      sin(0.14 * x - 0.21 * z) + sin(0.11 * x + 0.08 * z) + 0.57 * cos(0.56 * x - 0.27 * z);
    if (stand < -0.42 && d > 3.5 && x > -113 && z > -100 && z < 113) continue;
    plant(x, z, 5.4 + rng() * min(6, d), stand > 1.3 ? 1 : Math.floor(rng() * 4));
  }
  const farGeom = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  farGeom.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
  function mesh(g, m, n, cast, receive, depth) {
    const obj = new T.InstancedMesh(g, m, n);
    obj.castShadow = cast;
    obj.receiveShadow = receive;
    obj.customDepthMaterial = depth;
    obj.frustumCulled = false;
    obj.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(obj);
    return obj;
  }
  for (const [i, s] of sets.entries()) {
    const n = s.trees.length;
    s.near = s.group.children.map((m) =>
      mesh(m.geometry, m.material, n, m.castShadow, m.receiveShadow, m.customDepthMaterial),
    );
    const mat = crowns[i % 3].clone();

    mat.color.set([0x53682c, 0xb6832a, 0x819439, 0x5b743c][i]);
    mat.onBeforeCompile = crowns[i % 3].onBeforeCompile;
    s.far = mesh(farGeom, mat, n * 2, false, false);
  }
  const old = new T.Vector3(Infinity, 0, 0);
  const rotate = new T.Matrix4().makeRotationY(PI / 2),
    tmp = new T.Matrix4();
  return (p) => {
    if (p.distanceToSquared(old) < 2.25) return;
    old.copy(p);
    for (const { near, far, trees } of sets) {
      let a = 0,
        b = 0;
      for (const t of trees) {
        const d = (p.x - t.x) ** 2 + (p.z - t.z) ** 2 + p.y * p.y;
        if (d < t.range) {
          for (const m of near) m.setMatrixAt(a, t.matrix);
          a++;
        } else {
          far.setMatrixAt(b++, t.card);
          far.setMatrixAt(b++, tmp.multiplyMatrices(t.card, rotate));
        }
      }
      for (const m of near) {
        m.count = a;
        m.instanceMatrix.needsUpdate = true;
      }
      far.count = b;
      far.instanceMatrix.needsUpdate = true;
    }
  };
}

// A short run of split rails marks a field edge, with open approaches at both ends.
// Test the full span before committing so doors, paths and the trees stay clear.
function paddocks(layout, kit, margin) {
  const rnd = stream(2658);
  const { bar, wood, finish } = kit;
  function rail(x, z, axis, count) {
    const p = (i, y) => [x + (axis ? 0 : i * 2.2), y, z + (axis ? i * 2.2 : 0)];
    const spans = [];
    let connected = false;
    function post(i) {
      const h = 0.94 + 0.17 * rnd();
      const [a, , b] = p(i, 0);
      bar(p(i, -0.05), [a + rnd() * 0.07, h, b + 0.02], 0.103, 0xab8e64, wood, 6, 0.077);
    }
    for (let i = 0; i < count; i++) {
      const clear = [0, 0.25, 0.5, 0.75, 1].every((f) => {
        const [u, , v] = p(i + f, 0);
        return margin(u, v) > 0.8 && layout.open(u, v);
      });
      if (!clear) {
        connected = false;
        continue;
      }
      if (!connected) post(i);
      post(i + 1);
      for (const y of [0.4, 0.81])
        bar(p(i, y), p(i + 1, y + 0.06 * rnd()), 0.068, 0xb89970, wood, 5, 0.052);
      if (rnd() < 0.23) bar(p(i, 0.33), p(i + 1, 0.91), 0.055, 0x977657, wood, 5);
      const [a, , b] = p(i + 0.5, 0);
      spans.push({ x: a, z: b, w: axis ? 0.18 : 2.21, d: axis ? 2.21 : 0.18, yaw: 0 });
      connected = true;
    }
    layout.obstacles.push(...spans);
  }
  // Adjacent sections in one run share their posts.
  const routes = [
    [-96, -53, 0, 6],
    [-79, -53, 0, 5],
    [-97, -51, 1, 10],
    [-96, -23, 0, 9],
    [-114, -16, 0, 6],
    [-91, -16, 0, 6],
    [-76, -13, 1, 4],
    [-110, 14, 0, 10],
    [-116, 23, 0, 10],
    [-117, 26, 1, 6],
    [-99, 43, 0, 5],
    [-26, -96, 0, 7],
    [-28, -92, 1, 6],
    [-24, -72, 0, 8],
    [-71, -70, 0, 6],
    [-37, -25, 1, 6],
    [-50, -14, 0, 5],
    [-46, 3, 0, 7],
    [-106, 60, 0, 7],
    [-103, 91, 0, 5],
    [-60, 30, 0, 4],
    [-71, 35, 1, 3],
  ];
  for (const r of routes) rail(...r);
  finish('Orchard and field rails');
}

function scrub(scene, layout, margin, kit, { fan, dress }) {
  const rnd = stream(873);
  // A crown of bent lower sprays and more upright shoots. A single instanced
  // prototype shares the same wind, translucency and leaf depth as the trees.
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4;
    const radius = 0.16 + rnd() * 0.15;
    fan(
      [radius * sin(a), -0.04, -radius * cos(a)],
      a,
      1 + rnd() * 0.24,
      0.82,
      0.64 + 0.83 * rnd(),
      0xb6be7e,
    );
  }
  const group = dress(kit.finish('Bramble prototype'));
  scene.remove(group);
  const shrubs = [];
  function bush(x, z, h, tint) {
    if (margin(x, z) < 0.3 + h * 0.55 || grain(x, z)) return;
    const pose = new T.Matrix4()
      .makeRotationY(6.28 * rnd())
      .scale(new T.Vector3(h, h * (0.65 + rnd() * 0.5), h))
      .setPosition(x, 0, z);
    shrubs.push([pose, tint]);
  }
  const palette = [0x9ea542, 0x698345, 0xa4b563, 0xb88336, 0x607d3e].map((v) => new T.Color(v));
  for (let i = 0; i < 1450; i++) {
    const x = -124 + 230 * rnd(),
      z = -108 + 228 * rnd();
    const d = margin(x, z);
    if (d < 0.5) continue;
    const patch = sin(x * 0.26 + z * 0.19) + sin(z * 0.53 - x * 0.17);
    if (d > 3.7 && patch < 0.62) continue;
    const tint = palette[Math.floor(rnd() * palette.length)];
    const size = 0.46 + rnd() * (d > 1.2 ? 0.83 : 0.32);
    const a = rnd() * PI,
      dx = cos(a),
      dz = sin(a);
    for (let k = -2; k <= 2; k++) {
      const side = (rnd() - 0.5) * 0.8;
      bush(
        x + dx * k * 0.65 + dz * side,
        z + dz * k * 0.65 - dx * side,
        size * (1.14 - 0.24 * abs(k)),
        tint,
      );
    }
  }
  const layers = group.children.map(({ material, geometry }) => {
    const m = new T.InstancedMesh(geometry, material, shrubs.length);
    m.frustumCulled = false;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  });
  const old = new T.Vector3(Infinity, 0, 0);
  return (p) => {
    if (p.distanceToSquared(old) < 4) return;
    old.copy(p);
    let n = 0;
    for (const [matrix, tint] of shrubs) {
      const e = matrix.elements;
      if ((e[12] - p.x) ** 2 + (e[14] - p.z) ** 2 > 54 ** 2) continue;
      for (const layer of layers) {
        layer.setMatrixAt(n, matrix);
        layer.setColorAt(n, tint);
      }
      n++;
    }
    for (const layer of layers) {
      layer.count = n;
      layer.instanceMatrix.needsUpdate = true;
      if (layer.instanceColor) layer.instanceColor.needsUpdate = true;
    }
  };
}

export function landscape(scene, mats, cargo, layout) {
  const kit = batchKit(scene, mats),
    nursery = grove(kit, true);
  const { time, rubble } = nursery;
  for (const m of nursery.crowns) m.alphaToCoverage = false;
  const margin = margins(layout);
  hills(scene, layout, nursery, kit, mats.street);
  const trees = forest(scene, layout, margin, nursery);
  paddocks(layout, kit, margin);
  const undergrowth = scrub(scene, layout, margin, kit, nursery);
  const walker = { value: new T.Vector3(500, 0, 500) };
  const grass = fields(scene, margin, time, walker);
  const rnd = stream(6201);
  function outcrop(x, z, r) {
    if (margin(x, z) < r + 0.6 || grain(x, z) || !layout.open(x, z)) return;
    rubble([x, 0, z], r, 6 * rnd());
    if (r > 0.66) layout.obstacles.push({ x, z, w: 1.4 * r, d: 1.4 * r, yaw: 0 });
    for (let j = 0; j < 4; j++) {
      const a = rnd() * 6.28;
      rubble([x + r * sin(a), 0, z + r * cos(a)], r * (0.14 + rnd() * 0.32), a);
    }
  }
  for (let i = 0; i < 210; i++) {
    const x = -122 + 222 * rnd(),
      z = -108 + 228 * rnd();
    if ((x > -12 && z < -20) || (x > -105 && z > 64)) continue;
    outcrop(x, z, 0.14 + 1.25 * rnd() ** 2);
  }
  for (let i = 0; i < 100; i++) {
    const z = -25 + 65 * rnd();
    outcrop(layout.coast(z) - 2.5 - rnd() * 4, z, 0.26 + rnd() * 0.77);
  }
  kit.finish('Fieldstones');
  return (cam, t, feet) => {
    if (feet) walker.value.copy(feet);
    const p = cam.position ?? cam;
    time.value = t;
    trees(p);
    undergrowth(p);
    grass(p);
  };
}
