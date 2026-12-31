import * as T from 'three';
import { axis, coastX, elevation, start, end } from './corridor.js';
import { tuftMaterial, saddle } from './landscape.js';

const { min, max, sin, cos, abs, PI } = Math;
const smooth = T.MathUtils.smoothstep;

// Keep a metre-scale margin around roads and occupied yards. Most of the
// survey is empty, so query only the spans crossing this ten-metre strip.
function clearances(layout) {
  const rows = Array.from({ length: Math.ceil(end / 10) }, () => []);
  function register(lo, hi, dist) {
    for (let i = max(0, Math.floor((lo - 8) / 10)); i < rows.length && i * 10 <= hi + 8; i++)
      rows[i].push(dist);
  }
  for (const { points, width } of layout.roads)
    for (let i = 1; i < points.length; i++) {
      const [u, v] = points[i - 1],
        [a, b] = points[i],
        dx = a - u,
        dz = b - v,
        l = dx * dx + dz * dz;
      if (!l) continue;
      register(min(v, b), max(v, b), (x, z) => {
        const t = min(1, max(0, ((x - u) * dx + (z - v) * dz) / l));
        return Math.sqrt((x - u - t * dx) ** 2 + (z - v - t * dz) ** 2) - width / 2;
      });
    }
  function reserve({ x, z, w, d, yaw = 0, kind }) {
    const c = cos(yaw),
      s = sin(yaw),
      r = (w + d) * 0.5;
    register(
      z - r,
      z + r,
      (u, v) =>
        max(abs((u - x) * c - (v - z) * s) - w / 2, abs((u - x) * s + (v - z) * c) - d / 2) -
        (kind ? 2.6 : 0.35),
    );
  }
  for (const o of layout.obstacles) reserve(o);
  function clear(x, z) {
    let gap = min(z - start - 4, end - 4 - z, coastX(z) - x - 1, 5);
    if (gap <= 0) return gap;
    for (const dist of rows[Math.floor(z / 10)]) gap = min(gap, dist(x, z));
    return gap;
  }
  return {
    clear,
    reserve(o) {
      layout.obstacles.push(o);
      reserve(o);
    },
  };
}

// Overlap the outer pasture below its surface so the two meshes never expose sky.
function ridge(scene, nursery, kit, rand) {
  const geo = new T.PlaneGeometry(1, 1, 35, 175).rotateX(-PI / 2);
  const p = geo.attributes.position;
  const color = new T.BufferAttribute(new Float32Array(3 * p.count), 3);
  const moss = new T.Color(0x51522b),
    stone = new T.Color(0x253642);
  for (let i = 0; i < p.count; i++) {
    const r = (0.5 - p.getX(i)) * 150,
      z = start + (p.getZ(i) + 0.5) * (end - start),
      x = axis(z) - 136 - r;
    const fold =
      sin(0.065 * x + 0.047 * z) +
      0.47 * sin(0.13 * x - 0.082 * z) +
      0.3 * sin(0.25 * x + 0.19 * z);
    const falloff = smooth(min(z - start, end - z), 0, 65);
    const crest =
      -1.25 +
      elevation(x, z) +
      smooth(r, 0, 24) * 6 +
      smooth(r, 4, 112) * (33 + fold * 13 + rand() * 7);
    const shore = 125 + 12 * sin(z * 0.063) + 6 * fold;
    const y = T.MathUtils.lerp(
      saddle(x - axis(z) + axis(start)),
      -9 + (crest + 9) * smooth(shore - r, 0, 57),
      falloff,
    );
    p.setXYZ(i, x, y, z);
    const tint = moss
      .clone()
      .lerp(stone, smooth(y, 4, 20))
      .multiplyScalar(0.78 + 0.45 * rand());
    color.setXYZ(i, tint.r, tint.g, tint.b);
    if (y > 1 && y < 24 && rand() > 0.21) nursery.ridge(x, y - 0.6, z, 5 + rand() * 7.5);
  }
  geo.setAttribute('color', color);
  geo.computeVertexNormals();
  const slopes = new T.Mesh(geo, nursery.rangeMaterial());
  slopes.name = 'Western highlands';
  scene.add(slopes);
  kit.finish('Forest above the farms', false);
}

// Distances are offsets from the main road. Cross paths split the holdings
// around the three farm clusters, leaving two independent routes along them.
const harvest = [
  [-45, -10, 58, 115],
  [9, 29, 93, 138],
  [-52, -12, 163, 212],
  [10, 40, 210, 241],
  [-37, -9, 435, 453],
  [-55, -11, 484, 512],
  [11, 41, 561, 600],
  [-31, -9, 576, 613],
];
function grain(x, z) {
  const d = x - axis(z);
  for (const [a, b, u, v] of harvest) if (z > u && z < v && d > a && d < b) return true;
  return false;
}

function pasture(scene, clear, time, rand) {
  const feet = { value: new T.Vector3() };
  const mat = tuftMaterial(time, feet);
  const tile = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const normal = tile.attributes.normal;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0.16);
  const grass = new T.Group();
  grass.name = 'Hay meadow, grain and wildflowers';
  scene.add(grass);
  const matrix = new T.Matrix4(),
    scale = new T.Vector3(),
    tint = new T.Color();
  for (let row = start + 4; row < end - 4; row += 21) {
    const bound = min(end - 4, row + 21);
    const left = Math.floor(min(axis(row), axis(bound)) - 132),
      right = max(axis(row), axis(bound)) + 64;
    for (let col = left; col < right; col += 21) {
      const samples = [];
      for (let i = 0; i < 32; i++) {
        const z = row + ((i + rand()) * 21) / 32;
        if (z >= bound) break;
        const base = axis(z);
        for (let j = 0; j < 32; j++) {
          const x = col + ((j + rand()) * 21) / 32;
          if (x < base - 125) continue;
          const gap = clear(x, z);
          if (gap < 0.12) continue;
          const crop = gap > 0.75 && grain(x, z);
          const patch =
            sin(x * 0.5 + z * 0.21) + cos(z * 0.81 - x * 0.12) + 0.63 * sin(z * 1.7 + x * 0.91);
          if (!crop && patch < rand() * 2 - 1.35) continue;
          const y = elevation(x, z);
          const h = crop
            ? 0.75 + rand() * 0.24
            : 0.12 + (0.1 + 0.32 * rand()) * smooth(gap, 0, 1.2) + 0.045 * patch;
          const kind = crop
            ? 3 + Math.floor(rand() * 5)
            : patch > 1 && rand() < 0.4
              ? 2
              : rand() < 0.35
                ? 1
                : 0;
          samples.push([x, y, z, h, kind]);
        }
      }
      if (!samples.length) continue;
      const clump = new T.InstancedMesh(tile, mat, samples.length * 2);
      let cursor = 0;
      for (const [x, y, z, h, kind] of samples) {
        const angle = PI * rand(),
          value = 0.6 + 0.38 * rand();
        scale.set(0.96 + 0.53 * rand(), h, 1);
        // Tilt each root along its own patch of hillside.
        const dx = y ? elevation(x + 0.5, z) - elevation(x - 0.5, z) : 0;
        const dz = y ? elevation(x, z + 0.5) - elevation(x, z - 0.5) : 0;
        for (const a of [angle, angle + PI / 2]) {
          matrix
            .makeRotationY(a)
            .scale(scale)
            .setPosition(x, y - 0.022, z);
          matrix.elements[1] = dx * matrix.elements[0] + dz * matrix.elements[2];
          clump.setMatrixAt(cursor, matrix);
          clump.setColorAt(cursor++, tint.setRGB((kind + 0.5) / 8, value, 0));
        }
      }
      clump.receiveShadow = true;
      clump.computeBoundingSphere();
      grass.add(clump);
    }
  }
  return (p, walker) => {
    if (walker) feet.value.copy(walker);
    for (const c of grass.children) {
      const b = c.boundingSphere;
      c.visible = b.center.distanceToSquared(p) < (45 + b.radius) ** 2;
    }
  };
}

// Each rail and trellis conforms to BOTH its posts. A run stops at a
// crossing, yard or door and can resume only on a fully clear span.
function holdings({ reserve, clear }, kit, nursery, rand) {
  const { bar, wood } = kit;
  const grapes = [];
  function run(offset, lo, hi, vines) {
    const spans = [];
    let join = false;
    for (let z = lo; z < hi - 1;) {
      const x = axis(z) + offset;
      const v = min(hi, z + 2.4 / Math.hypot(1, axis(z + 1) - axis(z))),
        u = axis(v) + offset;
      const y = elevation(x, z),
        h = elevation(u, v);
      const at = (t, dy) => [x + (u - x) * t, y + (h - y) * t + dy, z + (v - z) * t];
      if (
        [0, 0.25, 0.5, 0.75, 1].every((t) => {
          const [a, , b] = at(t, 0);
          return clear(a, b) > 1.1;
        })
      ) {
        const top = vines ? 1.42 : 1;
        const post = (t) =>
          bar(at(t, -0.14), at(t, top + 0.08 * rand()), 0.091, 0xa88759, wood, 6, 0.07);
        if (!join) post(0);
        post(1);
        for (const height of [0.39, top - 0.15])
          bar(at(0, height), at(1, height + 0.02), vines ? 0.031 : 0.068, 0xb29262, wood, 5, 0.05);
        if (vines) {
          const fork = at(0.47, 0.84);
          bar(at(0.43, -0.06), fork, 0.066, 0x553a28, wood, 6, 0.037);
          for (const direction of [-1, 1]) {
            const bend = at(0.47 + direction * 0.16, 1.12),
              tip = at(0.47 + direction * 0.4, 1.19);
            bar(fork, bend, 0.036, 0x553a28, wood, 5, 0.025);
            bar(bend, tip, 0.025, 0x644832, wood, 5, 0.016);
            const hang = [bend[0] + 0.11 * direction, bend[1] - 0.25, bend[2] + 0.08];
            bar(bend, hang, 0.009, 0x705526, wood, 4);
            grapes.push(hang);
          }
          for (let i = 0; i < 24; i++) {
            const u = 0.47 + (rand() - 0.5) * 0.8;
            const origin = at(u, 0.84 + min(1, abs(0.47 - u) / 0.16) * 0.28 + rand() * 0.06);
            nursery.fan(
              origin,
              rand() * PI * 2,
              0.44 + rand() * 0.4,
              0.61,
              rand() * 2 - 0.81,
              rand() < 0.75 ? 0x729038 : 0xa39831,
            );
          }
        } else if (rand() < 0.17) bar(at(0, 0.29), at(1, 0.87), 0.05, 0x90704b, wood, 5);
        spans.push({
          x: (x + u) / 2,
          z: (z + v) / 2,
          w: vines ? 0.51 : 0.19,
          d: Math.hypot(x - u, z - v),
          yaw: Math.atan2(u - x, v - z),
        });
        join = true;
      } else join = false;
      z = v;
    }
    spans.forEach(reserve);
  }
  for (const [a, b, u, v] of harvest) {
    run(a < 0 ? b : a, u + 1, v - 1, false);
    kit.finish('Split rail, grain field');
  }
  for (let d = -44; d < -10; d += 5) run(d, 456, 480, true);
  const vines = nursery.dress(kit.finish('Trellises and vines'));
  // Upper canopy disappears around a close camera. Vines are much lower,
  // so keep leaves on their stems unless the lens crosses the trellis.
  for (const part of vines.children) {
    if (!part.customDepthMaterial) continue;
    const leaf = part.material;
    const compileLeaf = leaf.onBeforeCompile;
    part.material = leaf.clone();
    part.material.customProgramCacheKey = () => 'vine-trellis';
    part.material.onBeforeCompile = (shader) => {
      compileLeaf(shader);
      shader.fragmentShader = shader.fragmentShader.replace(
        'smoothstep(3.9, 5.5, depthToLeaf)',
        'smoothstep(.45,1.05,depthToLeaf)',
      );
    };
  }
  const fruit = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.026),
    new T.MeshStandardMaterial({ roughness: 0.71 }),
    grapes.length * 12,
  );
  const point = new T.Matrix4(),
    tint = new T.Color();
  let n = 0;
  for (const [x, y, z] of grapes) {
    for (let i = 0; i < 12; i++) {
      const r = 0.055 * (1 - i / 12);
      fruit.setMatrixAt(
        n,
        point.makeTranslation(x + r * cos(i * 2.4), y + 0.1 - i * 0.014, z + r * sin(i * 2.4)),
      );
      fruit.setColorAt(n++, tint.setHex(i % 3 ? 0x412742 : 0x59374f));
    }
  }
  fruit.receiveShadow = true;
  fruit.computeBoundingSphere();
  vines.add(fruit);
  for (let z = 260; z < 410; z += 11) {
    const x = axis(z) + (rand() < 0.5 ? -1 : 1) * (9 + rand() * 7);
    if (
      clear(x, z) < 2 ||
      elevation(x, z) > 0.005 ||
      elevation(x + 1.5, z + 2) > 0.05 ||
      elevation(x - 1.5, z - 2) > 0.05
    )
      continue;
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4 - j; i++) {
        const u = x + 0.38 * (i - 1.5 + j * 0.5),
          y = 0.19 + 0.329 * j,
          a = z - 1.7 + rand() * 0.2,
          b = z + 1.7 - rand() * 0.18;
        bar([u, y, a], [u, y, b], 0.19, 0x644632, wood, 10);
        for (const t of [a, b])
          bar([u, y, t - 0.008], [u, y, t + 0.008], 0.151, 0xd9ac76, wood, 10);
      }
    reserve({ x, z, w: 1.62, d: 3.51, yaw: 0 });
  }
  kit.finish('Seasoning logs');
}

function outcrops(site, kit, nursery, rand, layout) {
  for (let row = start + 5; row < end - 5; row += 38) {
    for (let z = row; z < min(end - 5, row + 38); z += 0.49 + rand() * 0.68) {
      const head = 0.5 + 0.5 * sin(z * 0.19 + cos(z * 0.35));
      const size = 0.86 + head * (0.6 + rand() * 2.3);
      const x = coastX(z) + 0.6 + rand() * 0.73;
      nursery.rubble([x, -0.42, z], size, PI * rand());
      if (size > 1.5) layout.obstacles.push({ x, z, w: size * 1.53, d: size * 1.39, yaw: 0 });
      if (rand() < 0.52)
        nursery.rubble([x + rand() * 7, -0.61, z], 0.6 + rand() * 2.1, PI * rand(), true);
      if (rand() < 0.47) {
        const a = axis(z) + (rand() > 0.5 ? -1 : 1) * (6 + rand() * 20);
        if (site.clear(a, z) < 1.45 || grain(a, z)) continue;
        const r = 0.35 + rand() * 0.94;
        nursery.rubble([a, elevation(a, z) - 0.02, z], r, PI * rand(), true);
        if (r > 0.73) site.reserve({ x: a, z, w: 1.05 * r, d: 1.05 * r, yaw: 0 });
        for (let i = 0; i < 5; i++) {
          const u = a + rand() * 1.8 - 0.9,
            v = z + rand() * 1.8 - 0.9;
          nursery.rubble([u, elevation(u, v), v], 0.11 + 0.22 * rand(), PI * rand(), true);
        }
      }
    }
    kit.finish('Foreshore and fieldstone');
  }
}

function woodland(scene, layout, { clear }, nursery, kit, rand) {
  const sets = [2, 1, 3, 5].map((kind, i) => {
    nursery.tree(0, 0, 8, kind, [1, 0.79, 1.22, 0.87][i]);
    const group = nursery.dress(nursery.complete('Orchard and forest'));
    // Retain the same radial limb structure as street trees. In the
    // countryside the exposed sprays grow wider than in a pruned yard.
    for (const mesh of group.children) {
      if (!mesh.customDepthMaterial) continue;
      const geom = mesh.geometry;
      const p = geom.attributes.position;
      for (let j = 0; j < p.count; j += 4) {
        for (let k = 0; k < 3; k++) {
          const i = j * 3 + k;
          const base = (p.array[i] + p.array[i + 3]) * 0.5;
          for (let t = i; t < i + 12; t += 3) p.array[t] = base + 1.45 * (p.array[t] - base);
        }
      }
      geom.computeBoundingSphere();
    }
    scene.remove(group);
    return { group, trees: [] };
  });
  for (let j = 0; j < 24; j++)
    nursery.fan(
      [0, 0.04, 0],
      j * 2.4,
      0.54 + 0.68 * rand(),
      0.6 + 0.3 * rand(),
      0.26 + 0.96 * rand(),
      j % 3 ? 0x809943 : 0x9b9d33,
    );
  const scrub = nursery.dress(kit.finish('Brambles'));
  scene.remove(scrub);
  sets.push({ group: scrub, trees: [] });
  const rows = Array.from({ length: Math.ceil(end / 10) }, () => []);
  function plant(x, z, h, index) {
    const bush = index === 4;
    const k = Math.floor(z / 10);
    if (!bush) {
      for (let j = k - 1; j <= k + 1; j++)
        if (
          rows[j]?.some(
            (p) =>
              (x - p.x) ** 2 + (z - p.z) ** 2 <
              ((z > 246 && z < 419 ? 0.295 : 0.355) * (p.h + h)) ** 2,
          )
        )
          return;
      rows[k].push({ x, z, h });
      if (x > axis(z) - 127)
        layout.obstacles.push({ x, z, w: h * 0.069, d: h * 0.069, yaw: 0, tree: true });
    }
    const scale = bush ? h : h / 8,
      breadth = scale * (0.95 + 0.43 * rand());
    const y = elevation(x, z);
    const matrix = new T.Matrix4()
      .makeRotationY(2 * PI * rand())
      .scale(new T.Vector3(breadth, scale, breadth * (0.84 + 0.32 * rand())))
      .setPosition(x, y - 0.06, z);
    const card = bush
      ? null
      : new T.Matrix4()
          .makeRotationY(PI * rand())
          .scale(new T.Vector3(breadth * 6.7, h * 0.95, breadth * 6.7))
          .setPosition(x, y - 0.43, z);
    const color = new T.Color(0xffffff)
      .lerp(new T.Color(rand() < 0.42 ? 0xd26024 : 0x8ab69a), 0.58 * rand())
      .multiplyScalar(0.78 + 0.43 * rand());
    sets[index].trees.push({
      matrix,
      card,
      color,
      x,
      y,
      z,
      range: (bush ? 39 : 31 + 8 * rand()) ** 2,
    });
  }
  for (let z = 111; z < 162; z += 5.4)
    for (let d = -49; d < -15; d += 5.2) {
      const x = axis(z) + d;
      if (clear(x, z) > 1.8 && !grain(x, z)) plant(x, z, 4.2 + rand(), rand() < 0.17 ? 1 : 2);
    }
  for (let i = 0; i < 9200; i++) {
    const z = start + 5 + rand() * (end - start - 10),
      d = rand() * 186 - 143,
      x = axis(z) + d;
    const gap = clear(x, z);
    if (gap < 0.95 || grain(x, z)) continue;
    const patch =
      sin(0.14 * x - 0.21 * z) + sin(0.11 * x + 0.08 * z) + 0.57 * cos(0.56 * x - 0.27 * z);
    if (d > -96 && patch < (z > 245 && z < 420 ? -1.03 : 0.29) && gap > 3.8) continue;
    if (i > 5350 || gap < 1.9) plant(x, z, 0.53 + rand() * 0.71, 4);
    else plant(x, z, 5.2 + rand() * min(6.4, gap + 1.6), patch > 1.46 ? 1 : Math.floor(rand() * 4));
  }
  const plane = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  plane.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
  function batch(geo, mat, n, source) {
    const m = new T.InstancedMesh(geo, mat, n);
    if (source) {
      m.customDepthMaterial = source.customDepthMaterial;
      m.castShadow = source.castShadow;
      m.receiveShadow = source.receiveShadow;
    }
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(m);
    return m;
  }
  for (const [i, s] of sets.entries()) {
    const n = s.trees.length;
    s.near = s.group.children
      .filter((m) => !m.material.transparent)
      .map((m) => batch(m.geometry, m.material, n, m));
    if (i === 4) continue;
    const crown = nursery.crowns[i % 3],
      mat = crown.clone();
    mat.onBeforeCompile = crown.onBeforeCompile;
    mat.color.set([0x53682c, 0xb6832a, 0x819439, 0x5b743c][i]);
    s.far = batch(plane, mat, n * 2);
  }
  function flush(mesh, n) {
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    for (const a of [mesh.instanceMatrix, mesh.instanceColor]) {
      if (!a) continue;
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }
  const prev = new T.Vector3(Infinity, 0, 0),
    tmp = new T.Matrix4(),
    cross = new T.Matrix4().makeRotationY(PI / 2);
  return (p) => {
    if (p.distanceToSquared(prev) < 1.44 || (prev.y > 45 && p.y > 45)) return;
    prev.copy(p);
    for (const { trees, near, far } of sets) {
      let a = 0,
        b = 0;
      for (const t of trees) {
        const dist = (p.x - t.x) ** 2 + (p.z - t.z) ** 2 + (p.y - t.y) ** 2;
        if (dist < t.range) {
          for (const m of near) {
            m.setMatrixAt(a, t.matrix);
            if (m.customDepthMaterial) m.setColorAt(a, t.color);
          }
          a++;
        } else if (far && (p.y > 40 || dist < (200 + 30 * max(0, p.y - 8)) ** 2)) {
          far.setColorAt(b, t.color);
          far.setColorAt(b + 1, t.color);
          far.setMatrixAt(b++, t.card);
          far.setMatrixAt(b++, tmp.multiplyMatrices(t.card, cross));
        }
      }
      near.forEach((m) => flush(m, a));
      if (far) flush(far, b);
    }
  };
}

export function countryside(scene, mats, cargo, layout, nursery, kit) {
  let seed = 118;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const site = clearances(layout);
  ridge(scene, nursery, kit, rand);
  const first = scene.children.length;
  holdings(site, kit, nursery, rand);
  outcrops(site, kit, nursery, rand, layout);
  // Each harvest plot and short stretch of coast owns a separate batch.
  // Avoid rendering fog-obscured stones and trellises across the valley.
  const plots = scene.children.slice(first).flatMap((group) => group.children);
  const trees = woodland(scene, layout, site, nursery, kit, rand);
  const grass = pasture(scene, site.clear, nursery.time, rand);
  return (cam, t, walker) => {
    const p = cam.position ?? cam;
    for (const mesh of plots) {
      const b = mesh.boundingSphere ?? mesh.geometry.boundingSphere;
      const range = mesh.isInstancedMesh ? 23 : 112 + 3 * max(0, p.y - 14);
      mesh.visible = p.distanceToSquared(b.center) < (range + b.radius) ** 2;
    }
    grass(p, walker);
    trees(p);
  };
}
