import { aridity, irrigated, wharfClearance, palmKind } from './desert.js';
import { eastField } from './eastFields.js';
import { islandNature, canopy } from './islandNature.js';
import { localStyle } from './localStyle.js';
import * as T from 'three';
import { grassReach, tuftMaterial } from './landscape.js';
import {
  westBounds,
  surveyPoint,
  westDepth,
  westHeight,
  westLand,
  woodDensity,
} from './westGeo.js';
import { west } from './corridor.js';

const { min, max, sin, cos, abs, floor, PI } = Math;
const stream = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const key = (x, z) => x * 1000 + z;

// Keep the actual path edges, frontages and work yards clear, even where
// two roads cross in the same square. Query only the local 16-metre cell.
export function clearances(layout) {
  const cells = new Map();
  function add(x, z, u, v, r, test) {
    for (let i = floor((min(x, u) - r) / 16); i <= floor((max(x, u) + r) / 16); i++)
      for (let j = floor((min(z, v) - r) / 16); j <= floor((max(z, v) + r) / 16); j++) {
        const id = key(i, j);
        if (!cells.has(id)) cells.set(id, []);
        cells.get(id).push(test);
      }
  }
  for (const { points, width } of layout.roads) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i],
        dx = u - x,
        dz = v - z;
      const length = dx * dx + dz * dz;
      if (!length) continue;
      add(x, z, u, v, width / 2 + 5, (a, b) => {
        const t = max(0, min(1, ((a - x) * dx + (b - z) * dz) / length));
        return Math.sqrt((a - x - t * dx) ** 2 + (b - z - t * dz) ** 2) - width / 2;
      });
    }
  }
  for (const { x, z, yaw = 0, w, d, kind, tree } of layout.obstacles) {
    const c = cos(yaw),
      s = sin(yaw);
    add(
      x,
      z,
      x,
      z,
      (w + d) * 0.5 + 7,
      (a, b) =>
        max(abs((a - x) * c - (b - z) * s) - w / 2, abs((a - x) * s + (b - z) * c) - d / 2) -
        (kind ? 1.64 : tree ? 1.4 : 0.48),
    );
  }
  return (x, z) => {
    const tests = cells.get(key(floor(x / 16), floor(z / 16)));
    let gap = 5;
    if (tests) for (const test of tests) gap = min(gap, test(x, z));
    return gap;
  };
}

// Farms retreat from the dense wooded ridges. Leave a lane between plots.
const [oliveX, oliveZ] = surveyPoint(491, 419),
  [grainX, grainZ] = surveyPoint(407, 386);
function harvest(x, z) {
  const a = x - grainX,
    b = z - grainZ;
  return (
    abs(a) < 250 &&
    abs(b) < 180 &&
    abs(a) + abs(b) > 102 &&
    abs(a * 0.95 - b * 0.3) % 88 > 7 &&
    abs(b * 0.95 + a * 0.3) % 71 > 8 &&
    woodDensity(x, z) < 0.52
  );
}

// Match the 4 m triangles in ground.js, especially across sloping roads.
// Reuse corner heights so dense grass does not resample the whole terrain.
function terrain() {
  const grid = new Float32Array(1024 * 544).fill(NaN);
  function height(i, j) {
    const k = i + 1024 + 1024 * (j + 256);
    if (Number.isNaN(grid[k])) grid[k] = westHeight(i * 4, j * 4);
    return grid[k];
  }
  return (x, z, slope) => {
    let i = floor(x / 4),
      j = floor(z / 4),
      u = x / 4 - i,
      v = z / 4 - j;
    const d = u + v > 1 ? -1 : 1;
    if (d < 0) {
      i++;
      j++;
      u--;
      v--;
    }
    const base = height(i, j),
      a = (height(i + d, j) - base) * d,
      b = (height(i, j + d) - base) * d;
    if (slope) {
      slope.x = a / 4;
      slope.z = b / 4;
    }
    return base + u * a + v * b;
  };
}

// Each patch reuses a GPU buffer as the camera travels. Never allocate
// blades over the full island. Keep the same tuft, wind and foot response.
export function meadow(scene, time, clear, surface, layout) {
  const slope = { x: 0, z: 0 };
  const walker = { value: new T.Vector3() },
    mat = tuftMaterial(time, walker);
  const tile = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const normal = tile.attributes.normal;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0.16);
  const patches = [],
    matrix = new T.Matrix4(),
    scale = new T.Vector3(),
    color = new T.Color();
  const size = 24,
    n = 34;
  function plant(mesh, u, v) {
    const rand = stream(Math.imul(u, 374761393) ^ Math.imul(v, 668265263));
    let count = 0;
    for (let i = 0; i < n; i++) {
      const z = (v + (i + rand()) / n) * size;
      for (let j = 0; j < n; j++) {
        const x = (u + (j + rand()) / n) * size;
        const outside = layout.outer?.(x, z);
        if (outside ? layout.height(x, z) < 0 : !westLand(x, z)) continue;
        const gap = clear(x, z);
        if (gap < 0.12 || wharfClearance(x, z)) continue;
        const holding = outside && eastField(x, z);
        const field = holding && gap > 0.9 && layout.woodland(x, z) < 0.44 ? holding : undefined;
        if (field === 'track') continue;
        const crop = field === 'grain' || (!outside && gap > 0.75 && harvest(x, z));
        const bloom = field === 'flowers' || field === 'garden';
        const patch =
          sin(x * 0.5 + z * 0.21) + cos(z * 0.81 - x * 0.12) + 0.63 * sin(z * 1.7 + x * 0.91);
        const sand = outside && !field ? aridity(x, z) * (1 - irrigated(x, z)) : 0;
        // Leave wind-scoured patches bare, and protect the openings to the gardens.
        if (sand && patch < 2.05 * sand - 0.71) continue;
        if (bloom && Math.abs(z + 0.31 * x) % 3.6 < 0.84) continue;
        if (!crop && !bloom && patch < rand() * 2 - 1.35) continue;
        const y = outside ? layout.height(x, z) : surface(x, z, slope),
          h = crop
            ? 0.76 + rand() * 0.24
            : bloom
              ? 0.56 + 0.34 * rand()
              : field === 'pasture'
                ? 0.09 + 0.14 * rand()
                : 0.13 + (0.12 + 0.33 * rand()) * min(1, gap) + 0.04 * patch;
        const kind =
          sand > 0.6
            ? 1
            : crop
              ? 3 + floor(rand() * 5)
              : bloom || (patch > 1 && rand() < 0.4)
                ? 2
                : rand() < 0.35
                  ? 1
                  : 0;
        const dx = outside ? layout.height(x + 1, z) - y : slope.x,
          dz = outside ? layout.height(x, z + 1) - y : slope.z;
        const angle = rand() * PI;
        color.setRGB((kind + 0.5) / 8, 0.62 + 0.36 * rand(), 0);
        const width = 0.98 + 0.5 * rand();
        // Reserve the full .47 m foot bend and .078 card widths of gust.
        if (outside && gap < 0.55) continue;
        scale.set(outside ? min(width, 1.65 * (gap - 0.47)) : width, h * (1 - 0.36 * sand), 1);
        for (let k = 0; k < 2; k++) {
          matrix
            .makeRotationY(angle + (k * PI) / 2)
            .scale(scale)
            .setPosition(x, y - 0.027, z);
          matrix.elements[1] = dx * matrix.elements[0] + dz * matrix.elements[2];
          mesh.setMatrixAt(count, matrix);
          mesh.setColorAt(count++, color);
        }
      }
    }
    mesh.count = count;
    if (count) {
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
  return (p, feet, survey) => {
    if (feet) walker.value.copy(feet);
    for (const m of patches) if (m) m.visible = false;
    if (
      survey ||
      p.y > 70 + (layout.height?.(p.x, p.z) ?? 0) ||
      (!layout.outer?.(p.x, p.z) && p.x > west(p.z) + 145)
    )
      return;
    const u = floor(p.x / size),
      v = floor(p.z / size);
    for (let i = u - 2; i <= u + 2; i++)
      for (let j = v - 2; j <= v + 2; j++) {
        if (
          max(0, abs(p.x - (i + 0.5) * size) - size / 2) ** 2 +
            max(0, abs(p.z - (j + 0.5) * size) - size / 2) ** 2 >
          grassReach ** 2
        )
          continue;
        const slot = (((i % 5) + 5) % 5) * 5 + (((j % 5) + 5) % 5);
        let mesh = patches[slot];
        if (!mesh) {
          mesh = patches[slot] = new T.InstancedMesh(tile, mat, n * n * 2);
          mesh.receiveShadow = true;
          mesh.name = 'Western meadow';
          scene.add(mesh);
        }
        if (mesh.userData.cell !== key(i, j)) {
          plant(mesh, i, j);
          mesh.userData.cell = key(i, j);
        }
        mesh.visible = mesh.count > 0;
      }
  };
}

export function westNature(scene, layout, nursery, kit, sets) {
  const rand = stream(60308),
    clear = clearances({
      roads: [...layout.roads, ...(layout.islandRoads ?? [])],
      obstacles: layout.obstacles,
    });
  const surface = terrain();
  const grass = meadow(scene, nursery.time, clear, surface, layout);
  const cells = new Map(),
    trees = sets.slice(0, 4).map(() => new Map());
  const sources = sets.map((s) => s.group);
  // Reuse the exact fractured stones from the waterfront. The smaller
  // fragments are part of the same instance as their parent rock.
  for (let i = 0; i < 2; i++) {
    nursery.rubble([0, 0, 0], 1, 0.4, !i);
    for (let j = 0; j < 6; j++)
      nursery.rubble([cos(j) * 0.84, 0, sin(j) * 0.69], 0.18 + rand() * 0.23, j, true);
    const stones = kit.finish('Western fieldstones');
    scene.remove(stones);
    sources.push(stones);
  }
  function place(x, z, h, kind) {
    const y = surface(x, z),
      angle = rand() * PI * 2;
    const id = key(floor(x / 48), floor(z / 48));
    if (!cells.has(id)) cells.set(id, []);
    const item = { x, y, z, h, kind, angle, shade: 0.75 + rand() * 0.42 };
    cells.get(id).push(item);
    if (kind < 4) {
      // Each sector is about one street camera far plane across. Keep
      // whole distant valleys out of the vertex and alpha-test passes.
      const sector = key(floor(x / 384), floor(z / 384));
      const stands = trees[kind];
      if (!stands.has(sector)) stands.set(sector, []);
      stands.get(sector).push(item);
    }
    if (kind < 4 || (kind >= 5 && h > 0.72)) {
      const w = h * (kind < 4 ? 0.069 : 1.14);
      layout.obstacles.push({
        x,
        z,
        w,
        d: w,
        yaw: angle,
        tree: kind < 4,
        western: true,
      });
    }
  }
  // Use the authored canopy coverage, then break it up into stands.
  // Short silver orchard trees line up near the presses. Trees in the
  // forest are taller and share the autumn colour of nearby stands.
  for (let b = westBounds.top; b < westBounds.bottom; b += 6)
    for (let a = westBounds.left; a < -120; a += 6) {
      // Leave tracks between blocks of olives and follow the low slopes.
      const u = a - oliveX,
        v = b - oliveZ;
      const orchard =
        (u / 232) ** 2 + (v / 187) ** 2 < 1 + 0.13 * sin(v * 0.08) + 0.08 * cos(u * 0.09) &&
        abs(u + v * 0.16) % 74 > 6 &&
        abs(v - u * 0.1) % 94 > 6 &&
        woodDensity(a, b) < 0.53;
      const x = a + (rand() - 0.5) * (orchard ? 0.65 : 3.4),
        z = b + (rand() - 0.5) * (orchard ? 0.65 : 3.4);
      if (!westLand(x, z)) continue;
      const gap = clear(x, z);
      if (gap <= 0.7 || harvest(x, z)) continue;
      const coast = westDepth(x, z),
        woods = woodDensity(x, z);
      const patch =
        sin(x * 0.091 - z * 0.062) + cos(x * 0.073 + z * 0.11) + 0.61 * sin(x * 0.27 + z * 0.31);
      const density = orchard ? 0.95 : 0.067 + woods * 0.94 + 0.13 * patch + (gap < 5 ? 0.19 : 0);
      if (coast < 11 && gap > 2.1 && rand() < 0.82) {
        place(x, z, min(gap - 0.4, 1 + 2.1 * rand()), 6);
      } else if (gap > 1.9 && rand() < density) {
        const h = orchard ? 5.6 + 1.4 * rand() : min(4 * gap, 8 + 6 * rand() + woods * 3);
        const kind = orchard ? 2 : patch > 1.45 ? 1 : rand() < 0.5 ? localStyle(x, z).tree : 3;
        place(x, z, h, kind);
      } else if (gap > 1.3 && rand() < 0.065 + 0.07 * woods) {
        place(x, z, 0.25 + rand() ** 2 * 1.05, 5);
      }
      if (rand() < 0.36 + woods * 0.55 + (gap < 5 ? 0.25 : 0)) {
        const u = x + 2 * cos(patch * 5),
          v = z + 2 * sin(patch * 5);
        if (westLand(u, v) && clear(u, v) > 0.74) place(u, v, 0.45 + 0.87 * rand(), 4);
      }
    }

  const scale = new T.Vector3(),
    matrix = new T.Matrix4(),
    color = new T.Color();
  // Clip entire crowns rather than shrinking them as the camera moves to
  // detailed branches. One metre of overlap covers the near batch refresh.
  const crowns = [];
  for (const [i, stands] of trees.entries()) {
    const source = sets[i].far,
      mat = source.material.clone();
    mat.customProgramCacheKey = () => 'western-crowns';
    mat.onBeforeCompile = (shader) => {
      source.material.onBeforeCompile(shader);
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `
          #include <project_vertex>
          // Rank whole plants by root, independent of pan direction. Hand off
          // to the terrain canopy before a 48 m cell leaves the resident ring.
          vec3 root=instanceMatrix[3].xyz;
          float rank=fract(dot(root.xz,vec2(.75487766,.56984029)));
          float reach=instanceMatrix[1].y<2.1 ? 88.+rank*86. : 255.+rank*100.;
          if(distance(cameraPosition,root)<37. || distance(cameraPosition.xz,root.xz)>reach
            || cameraPosition.y>375.+rank*200.) gl_Position=vec4(2.,2.,2.,1.);`,
      );
    };
    crowns.push({ geometry: source.geometry, material: mat });
    for (const stand of stands.values()) {
      const cards = new T.InstancedMesh(source.geometry, mat, stand.length);
      cards.name = 'Western canopies';
      let n = 0;
      for (const { x, y, z, h, angle, shade } of stand) {
        const width = h * (i === 2 ? 1.08 : 0.75);
        scale.set(width, h * 0.97, width);
        color.setRGB(shade, shade, shade);
        matrix
          .makeRotationY(angle)
          .scale(scale)
          .setPosition(x, y - 0.15, z);
        cards.setMatrixAt(n, matrix);
        cards.setColorAt(n++, color);
      }
      scene.add(cards);
    }
  }
  // Draw only nearby branches and ground cover. Bounds follow from the
  // 6 m grid and at most one tree, rock and bush of each kind per square.
  const batches = sources.map((source, i) =>
    source.children
      .filter((m) => !m.material.transparent)
      .map((m) => {
        const mesh = new T.InstancedMesh(m.geometry, m.material, i >= 5 ? 1600 : 256);
        mesh.customDepthMaterial = m.customDepthMaterial;
        mesh.castShadow = m.castShadow;
        mesh.receiveShadow = m.receiveShadow;
        mesh.frustumCulled = false;
        mesh.name = 'Western ' + source.name;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        scene.add(mesh);
        return mesh;
      }),
  );
  const tile = layout.islandRoads ? islandNature(layout, clear) : null;
  const treesAround = tile && canopy(scene, crowns, tile, nursery.time);
  const last = new T.Vector3(Infinity, 0, 0);
  return (p, feet, survey) => {
    grass(p, feet, survey);
    treesAround?.(p);
    if (last.distanceToSquared(p) < 1) return;
    last.copy(p);
    for (const group of batches) for (const m of group) m.count = 0;
    if (p.y < 250) {
      for (let i = floor((p.x - 108) / 48); i <= floor((p.x + 108) / 48); i++)
        for (let j = floor((p.z - 108) / 48); j <= floor((p.z + 108) / 48); j++) {
          const original = cells.get(key(i, j));
          const added = tile?.(i, j);
          const items = original && added?.length ? original.concat(added) : (original ?? added);
          if (!items) continue;
          for (const { x, y, z, h, kind, angle, shade } of items) {
            if (kind === palmKind) continue;
            const dist = (p.x - x) ** 2 + (p.z - z) ** 2 + (p.y - y) ** 2;
            if (dist > (kind >= 5 ? 108 : 38) ** 2) continue;
            const height = kind < 4 ? h / 8 : h,
              width = height * (kind === 2 ? 1.26 : 0.9);
            scale.set(width, height, width);
            matrix
              .makeRotationY(angle)
              .scale(scale)
              .setPosition(x, y - 0.057, z);
            color.setRGB(shade, shade, shade);
            for (const m of batches[kind]) {
              m.setMatrixAt(m.count, matrix);
              if (m.customDepthMaterial) m.setColorAt(m.count, color);
              m.count++;
            }
          }
        }
    }
    for (const group of batches)
      for (const m of group) {
        m.visible = m.count > 0;
        if (!m.visible) continue;
        for (const a of [m.instanceMatrix, m.instanceColor]) {
          if (!a) continue;
          a.clearUpdateRanges();
          a.addUpdateRange(0, m.count * a.itemSize);
          a.needsUpdate = true;
        }
      }
  };
}
