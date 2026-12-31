import { it, vi, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { Vector3, Ray } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createMotion } from '../graphics/motion/motion.js';
import { fittedCloth as cloth } from '../graphics/residents/fittedCloth.js';
import { people } from '../graphics/residents/people.mjs';
const heights = { Elena: 1.65, Mara: 1.6, Iria: 1.691, Darian: 1.78, Cassian: 1.89 };
// Strip texture references, preserving the production skin and vertex weights in Node.
async function rig(name: string) {
  const path = 'public/graphics-art/';
  const glb = name[0] !== 'R';
  const src = readFileSync(path + (glb ? 'leads/' + name + '.glb' : 'rigs/' + name + '.gltf'));
  const end = glb ? 20 + src.readUInt32LE(12) : src.length;
  const data = JSON.parse(src.subarray(glb ? 20 : 0, end).toString());
  const bytes = glb ? src.subarray(end + 8) : readFileSync(path + 'rigs/' + data.buffers[0].uri);
  data.buffers[0].uri = 'data:application/octet-stream;base64,' + bytes.toString('base64');
  delete data.images;
  delete data.textures;
  data.materials = data.materials.map(({ name }) => ({ name }));
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '')).scene;
}
function tris(mesh) {
  const idx = mesh.geometry.index.array;
  const pts = Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) =>
    mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
  );
  const faces = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = pts[idx[i]],
      b = pts[idx[i + 1]],
      c = pts[idx[i + 2]];
    faces.push({
      a,
      b,
      c,
      y: Math.min(a.y, b.y, c.y),
      Y: Math.max(a.y, b.y, c.y),
      x: Math.min(a.x, b.x, c.x),
      X: Math.max(a.x, b.x, c.x),
      z: Math.min(a.z, b.z, c.z),
      Z: Math.max(a.z, b.z, c.z),
    });
  }
  return faces;
}
function hits(coat, under) {
  const ray = new Ray(),
    p = new Vector3();
  function cross(a, b, t) {
    ray.origin.copy(a);
    ray.direction.subVectors(b, a);
    return (
      ray.intersectTriangle(t.a, t.b, t.c, false, p) &&
      p.distanceToSquared(a) < ray.direction.lengthSq()
    );
  }
  function intersects(t, u) {
    return cross(t.a, t.b, u) || cross(t.b, t.c, u) || cross(t.c, t.a, u);
  }
  // Bin in 2.5 cm horizontal slices before testing edges against faces.
  const buckets = new Map();
  for (const t of coat)
    for (let i = Math.floor(40 * t.y); i <= 40 * t.Y; i++) {
      if (!buckets.has(i)) buckets.set(i, []);
      buckets.get(i).push(t);
    }
  for (const u of under)
    for (let i = Math.floor(40 * u.y); i <= 40 * u.Y; i++)
      for (const t of buckets.get(i) ?? []) {
        if (u.y > t.Y || u.Y < t.y || u.x > t.X || u.X < t.x || u.z > t.Z || u.Z < t.z) continue;
        if (intersects(t, u) || intersects(u, t)) return true;
      }
  return false;
}
it('keeps trousers and boots inside the moving coat', async () => {
  const web = globalThis.fetch;
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('ProgressEvent', class {});
  vi.stubGlobal('fetch', (url, ...args) =>
    String(url).includes('tracks.json')
      ? new Response(readFileSync('graphics/motion/tracks.json'))
      : web(url, ...args),
  );
  try {
    for (const name of [
      ...Object.keys(heights),
      ...readdirSync('public/graphics-art/rigs')
        .filter((n) => /^R\d+\.gltf$/.test(n))
        .map((n) => n.split('.')[0]),
    ]) {
      const actor = await rig(name);
      const resident = people.find((p) => 'R' + String(p.base).padStart(2, '0') === name);
      const shape = resident ? (resident.base % 2 ? 'Darian' : 'Iria') : name;
      const height = resident?.height ?? heights[name];
      const motion = await createMotion(actor, shape, resident);
      // Probe both sides of both contact boundaries, 0.125 ms apart.
      // A sprint must not snap a boot backwards by a full stride at either one.
      const ankles = (phase: number) => {
        motion.pose(phase * 0.625, 'walk', undefined, {
          strideWeight: 1,
          settle: 1,
          rest: 0,
          gait: phase * motion.period,
          stride: 5.6 * 0.625,
          turn: 0,
          pace: 1,
        });
        actor.updateMatrixWorld(true);
        return ['Left', 'Right'].map((side) =>
          actor.getObjectByName('mixamorig' + side + 'Foot')!.getWorldPosition(new Vector3()),
        );
      };
      const clothPose = cloth(actor, shape);
      const shell = actor
        .getObjectsByProperty('isSkinnedMesh', true)
        .find((m) => /winter_coat$|medieval_dress|male_boho/i.test(m.name));
      const parts = actor
        .getObjectsByProperty('isSkinnedMesh', true)
        .filter((m) => /boots|pants/.test(m.name));
      expect(shell, name).toBeDefined();
      expect(parts.map((p) => p.name).join(' '), name).toMatch(/boots/);
      expect(parts.map((p) => p.name).join(' '), name).toMatch(/pants/);
      for (const pace of resident ? [0, 1, -1] : [0, 1]) {
        // The lowest hem needs sub-frame coverage as the heel lifts.
        const samples = name === 'Mara' ? 96 : 24;
        for (let i = 0; i < samples; i++) {
          const t = (i / samples) * (pace === 1 ? 0.625 : motion.period);
          const route = {
            strideWeight: 1,
            settle: 1,
            rest: 0,
            gait: (i / samples) * motion.period,
            stride: pace ? 5.6 * 0.625 : height * 0.89,
            turn: 0,
            pace,
          };
          actor.userData.locomotion = pace < 0 ? 0 : 1;
          const pose = motion.pose(t, 'walk', undefined, pace < 0 ? undefined : route);
          clothPose(t, pose.yaw);
          actor.updateMatrixWorld(true);
          const coat = tris(shell).filter((t) => t.y < 1.05);
          expect(coat.length).toBeGreaterThan(0);
          for (const m of parts) {
            const under = tris(m).filter((t) => t.y < 1.04 && t.Y > 0);
            expect(under.length).toBeGreaterThan(0);
            expect(
              hits(coat, under),
              `${name} ${pace < 0 ? 'resident' : pace ? 'sprint' : 'walk'} phase ${i}/${samples}, ${m.name}`,
            ).toBe(false);
          }
        }
      }
      for (const boundary of [0.5, 1]) {
        const before = ankles(boundary - 0.0001),
          after = ankles(boundary + 0.0001);
        for (const [i, ankle] of before.entries()) {
          expect(ankle.distanceTo(after[i]), name + ' footfall ' + boundary).toBeLessThan(0.005);
        }
      }
    }
  } finally {
    vi.unstubAllGlobals();
  }
}, 90000);
