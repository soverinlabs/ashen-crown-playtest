import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Mesh, Raycaster, Scene, Vector3 } from 'three/webgpu';
import { expect, test, vi } from 'vitest';
import { actor } from '../src/frontier/world/seizure';
import {
  actFaces,
  guardGlance,
  portraitCopies,
  prepareFaces,
  streetFaces,
} from '../src/frontier/world/faces';

async function loadCast() {
  // Keep the production vertices and material names. Node has no image decoder.
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async (path) => {
    const buffer = readFileSync('public' + path);
    const length = buffer.readUInt32LE(12);
    const gltf = JSON.parse(buffer.toString('utf8', 20, 20 + length));
    gltf.materials = gltf.materials.map(({ name }: { name: string }) => ({ name }));
    buffer.write(JSON.stringify(gltf).padEnd(length), 20, length);
    return new GLTFLoader().parseAsync(
      buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
      '',
    );
  });
  const scene = new Scene();
  await prepareFaces(scene).finally(() => loader.mockRestore());
  return { scene, cast: streetFaces(scene)! };
}

test('street portraits retain smooth UV seams and blink independently on the simulation clock', async () => {
  const { scene, cast } = await loadCast();
  const skin = Object.values(cast).map((pivot) => {
    let face: Mesh | undefined;
    pivot!.traverse((node) => {
      if (node instanceof Mesh && node.material.name === 'skin') face = node;
    });
    return face!;
  });
  expect(skin.length).toBe(14);
  const firstBlink = Array(skin.length).fill(-1);
  for (let t = 0; t < 6; t += 1 / 60) {
    actFaces(scene, t);
    skin.forEach((mesh, i) => {
      if (firstBlink[i] < 0 && mesh.morphTargetInfluences![1] > 0.9) firstBlink[i] = t;
    });
  }
  expect(Math.min(...firstBlink)).toBeGreaterThan(0);
  expect(new Set(firstBlink).size).toBe(skin.length);
  for (const mesh of skin) {
    const geometry = mesh.geometry;
    const { position, uv, color, normal } = geometry.attributes;
    expect(position.count).toBeGreaterThan(4750);
    expect(uv.count).toBe(position.count);
    expect(color.count).toBe(position.count);
    expect(normal.count).toBe(position.count);
    expect(Math.max(...geometry.index!.array)).toBeLessThan(position.count);
    expect(geometry.morphAttributes.position.every((m) => m.count === position.count)).toBe(true);
    const seams = new Map<string, string>();
    const key = (attr: typeof position, i: number) =>
      [attr.getX(i), attr.getY(i), attr.getZ(i)].join(',');
    let mismatch = 0;
    for (let i = 0; i < position.count; i++) {
      const p = key(position, i),
        n = key(normal, i);
      if (seams.has(p) && seams.get(p) !== n) mismatch++;
      seams.set(p, n);
    }
    expect(mismatch).toBe(0);
  }
});

test('each fitted nape stays inside the collar and each eye retains a shaded upper lid', async () => {
  const { cast } = await loadCast();
  for (const [role, pivot] of Object.entries(cast)) {
    const model = pivot!.children[0];
    const rear: number[] = [];
    const upper: number[] = [];
    const lower: number[] = [];
    model.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const { position, color } = node.geometry.attributes;
      if (node.material.name === 'skin') {
        const rim = role === 'child' ? -1.15 : -1.27;
        for (let i = 0; i < position.count; i++) {
          if (position.getY(i) >= rim || position.getZ(i) >= -0.82) continue;
          const x = position.getX(i) * model.scale.x;
          const z = position.getZ(i) * model.scale.z + model.position.z;
          rear.push(Math.hypot(x, z));
        }
      }
      if (node.material.name !== 'eyes') return;
      expect(node.material.vertexColors).toBe(true);
      expect(color.count).toBe(position.count);
      for (let i = 0; i < position.count; i++) {
        // Compare the sclera at the same distance from the darker iris.
        const offset = Math.abs(Math.abs(position.getX(i)) - 0.313);
        if (offset < 0.07 || offset > 0.1) continue;
        if (position.getY(i) > 0.04) upper.push(color.getX(i));
        if (position.getY(i) < -0.04) lower.push(color.getX(i));
      }
    });
    expect(rear.length, role).toBeGreaterThan(0);
    expect(Math.max(...rear), role).toBeLessThan(role === 'helena' ? 0.05 : 0.058);
    expect(upper.length, role).toBeGreaterThan(0);
    expect(lower.length, role).toBeGreaterThan(0);
    expect(Math.max(...upper), role).toBeLessThan(Math.min(...lower));
  }
});

test('the visible eye surface samples the iris and pupil through both lid openings', async () => {
  const { cast } = await loadCast();
  for (const [role, pivot] of Object.entries(cast)) {
    const surfaces: Mesh[] = [];
    pivot!.traverse((node) => {
      if (node instanceof Mesh && ['skin', 'eyes'].includes(node.material.name))
        surfaces.push(node);
    });
    // Portrait-local gaze centres and the corresponding iris centres in
    // the embedded 512px eye texture. The pupil has about a 17px radius.
    for (const [x, u, v] of [
      [-0.313, 0.705, 0.297],
      [0.313, 0.291, 0.708],
    ]) {
      const ray = new Raycaster(new Vector3(x, -0.014, 2), new Vector3(0, 0, -1));
      const hit = ray.intersectObjects(surfaces, false)[0];
      expect((hit.object as Mesh).material.name, role).toBe('eyes');
      expect(Math.hypot(hit.uv!.x - u, hit.uv!.y - v) * 512, role).toBeLessThan(17);
      // The top of the iris should meet the lid, without an exposed band
      // of white above it. Keep room for the pupil below the centreline.
      ray.ray.origin.y = 0.035;
      expect((ray.intersectObjects(surfaces, false)[0].object as Mesh).material.name, role).toBe(
        'skin',
      );
      ray.ray.origin.y = -0.035;
      expect((ray.intersectObjects(surfaces, false)[0].object as Mesh).material.name, role).toBe(
        'eyes',
      );
    }
  }
});

test('the speaking jaw opens below a stable upper lip and reveals a recessed mouth', async () => {
  const { cast } = await loadCast();
  const ray = new Raycaster(new Vector3(0, 0, 1), new Vector3(0, 0, -1));
  for (const [role, seam] of [
    ['helena', -0.714],
    ['marcus', -0.77],
    ['captain', -0.782],
  ] as const) {
    const surfaces: Mesh[] = [];
    cast[role]!.traverse((node) => {
      if (node instanceof Mesh && node.material.name === 'skin') surfaces.push(node);
    });
    function depth(x: number, y: number, opening: number) {
      surfaces[0].morphTargetInfluences![0] = opening;
      ray.ray.origin.set(x, y, 1);
      return ray.intersectObjects(surfaces, false)[0].point.z;
    }
    const closed = depth(0, seam - 0.045, 0);
    const open = depth(0, seam - 0.045, 1);
    expect(closed - open, role).toBeGreaterThan(0.04);
    expect(Math.abs(depth(0, seam + 0.04, 1) - depth(0, seam + 0.04, 0)), role).toBeLessThan(0.025);
    for (const x of [-0.15, -0.09, 0, 0.09, 0.15])
      for (const opening of [0, 0.5, 1])
        expect(depth(x, seam - 0.035 * opening, opening), role).toBeGreaterThan(0);
  }
});

test('copied actors blink on their body clock without inheriting or changing dialogue', async () => {
  const { scene, cast } = await loadCast();
  const portrait = portraitCopies(scene);
  const skin = (pivot: NonNullable<typeof cast.marcus>) => {
    let face: Mesh | undefined;
    pivot.traverse((node) => {
      if (node instanceof Mesh && node.material.name === 'skin') face = node;
    });
    return face!;
  };
  actFaces(scene, 1, [0, 2, 'Marcus', 'aaaa']);
  const original = skin(cast.marcus!);
  const talking = original.morphTargetInfluences!.slice();
  expect(talking[0]).toBeGreaterThan(0.5);
  const copies = [portrait('marcus')!, portrait('marcus')!].map((head) => {
    const mesh = skin(head);
    expect(mesh.geometry).toBe(original.geometry);
    const weights = mesh.morphTargetInfluences!;
    expect(weights[0]).toBe(0);
    return { person: actor(0x293d5a, 0xb97448, true, false, 'marcus', head), weights };
  });
  const [a, b] = copies;
  const idle = b.weights.slice();
  const blink = [-1, -1];
  for (let frame = 0; frame < 360; frame++) {
    const t = frame / 60 - 24;
    a.person.pose(t, false);
    if (blink[0] === -1 && a.weights[1] > 0.9) blink[0] = frame;
  }
  expect(b.weights).toEqual(idle);
  expect(original.morphTargetInfluences).toEqual(talking);
  for (let frame = 0; frame < 360; frame++) {
    b.person.pose(frame / 60 - 24, false);
    if (blink[1] === -1 && b.weights[1] > 0.9) blink[1] = frame;
  }
  expect(Math.min(...blink)).toBeGreaterThanOrEqual(0);
  expect(blink[0]).not.toBe(blink[1]);
  expect(b.weights[2]).not.toEqual(idle[2]);
  const paused = b.weights.slice();
  actFaces(scene, 2);
  b.person.pose(359 / 60 - 24, false);
  expect(b.weights).toEqual(paused);
});

test('Helena redirects both eyes independently of her speaking jaw', async () => {
  const { scene, cast } = await loadCast();
  let eyes: Mesh | undefined;
  let skin: Mesh | undefined;
  cast.helena!.traverse((node) => {
    if (node instanceof Mesh && node.material.name === 'eyes') eyes = node;
    if (node instanceof Mesh && node.material.name === 'skin') skin = node;
  });
  const direction = (t: number) => {
    actFaces(scene, t, [3.3, 6.9, 'Helena', 'aaaa']);
    return eyes!.morphTargetInfluences![0];
  };
  expect(direction(4)).toBeLessThan(0);
  expect(direction(5)).toBe(0);
  expect(direction(5.33)).toBeLessThan(0);
  direction(6);
  // Both eyes track Marcus to Helena's left before her head catches up.
  const vertices = eyes!.geometry.attributes.position;
  for (const side of [-1, 1]) {
    let tip = -1;
    for (let i = 0; i < vertices.count; i++) {
      if (side * vertices.getX(i) > 0 && (tip < 0 || vertices.getZ(i) > vertices.getZ(tip)))
        tip = i;
    }
    expect(eyes!.getVertexPosition(tip, new Vector3()).x).toBeLessThan(vertices.getX(tip) - 0.01);
  }
  expect(direction(6.9)).toBe(0);
  expect(direction(9)).toBe(0);
  const pose = (t: number) => {
    direction(t);
    const [, lid, , smile] = skin!.morphTargetInfluences!;
    const [, blink, pitch] = eyes!.morphTargetInfluences!;
    return { lid, smile, blink, pitch };
  };
  // At the warning, each pupil must still be visible through the lids.
  // Probe the cornea at the eye line before, during and after the glance.
  for (const side of [-1, 1]) {
    const ray = new Raycaster(new Vector3(0, -0.014, 2), new Vector3(0, 0, -1));
    const u = side > 0 ? 0.291 : 0.705;
    const v = side > 0 ? 0.708 : 0.297;
    for (const t of [5, 6, 6.9, 8.26]) {
      direction(t);
      ray.ray.origin.x = side * 0.313 - (t === 6 ? 0.03 : 0);
      const hit = ray.intersectObjects([skin!, eyes!], false)[0];
      if (t === 8.26) {
        expect(hit.object).toBe(skin);
      } else {
        expect(hit.object).toBe(eyes);
        expect(Math.hypot(hit.uv!.x - u, hit.uv!.y - v) * 512).toBeLessThan(8);
      }
    }
  }
  const resting = pose(5);
  expect(resting.smile).toBeLessThan(0.2);
  expect(skin!.morphTargetInfluences![2]).toBeGreaterThan(0.45);
  const glance = pose(4);
  const handoff = pose(8.7);
  expect(glance.pitch).toBeGreaterThan(resting.pitch);
  expect(glance.lid).toBeGreaterThan(resting.lid);
  expect(glance.blink).toBe(0);
  expect(handoff.smile).toBeLessThan(resting.smile);
  expect(handoff.pitch).toBeGreaterThan(resting.pitch);
  expect(pose(8.26).blink).toBeCloseTo(1);
  expect(pose(8.26).pitch).toBe(0);
  expect(pose(5)).toEqual(resting);
});

test('A guard straight ahead interrupts the glance at the bread without changing the line', async () => {
  const { scene, cast } = await loadCast();
  const head = cast.helena!;
  let eyes: Mesh | undefined, skin: Mesh | undefined;
  head.traverse((node) => {
    if (node instanceof Mesh && node.material.name === 'eyes') eyes = node;
    if (node instanceof Mesh && node.material.name === 'skin') skin = node;
  });
  const look = (side: number, alert: number, t = 4) => {
    guardGlance(head, side, alert);
    actFaces(scene, t, [3.3, 6.9, 'Helena', 'aaaa']);
    const [jaw, lid, brow, smile] = skin!.morphTargetInfluences!;
    const [direction, , pitch] = eyes!.morphTargetInfluences!;
    return { jaw, lid, brow, smile, direction, pitch };
  };
  const loaf = look(0, 0);
  const caught = look(0, 1);
  expect(loaf.pitch).toBeGreaterThan(0.9);
  expect(caught).toMatchObject({ jaw: loaf.jaw, pitch: 0, direction: 0, smile: 0 });
  expect(caught.lid).toBeLessThan(loaf.lid);
  expect(caught.brow).toBeGreaterThan(loaf.brow + 0.45);
  expect(look(-0.6, 1).direction).toBeCloseTo(-look(0.6, 1).direction);
  expect(look(0, 0)).toEqual(loaf);
  expect(look(0, 1, 6).direction).toEqual(look(0, 0, 6).direction);
  expect(look(0, 1, 7)).toEqual(look(0, 0, 7));
});

test('Marcus keeps his eyes open at the held greeting and follows the clasp before smiling', async () => {
  const { scene, cast } = await loadCast();
  let eyes: Mesh | undefined;
  let skin: Mesh | undefined;
  cast.marcus!.traverse((node) => {
    if (node instanceof Mesh && node.material.name === 'eyes') eyes = node;
    if (node instanceof Mesh && node.material.name === 'skin') skin = node;
  });
  const pose = (t: number) => {
    actFaces(scene, t, [10.7, 11.66, 'Marcus', 'Keep this quiet.']);
    const [jaw, lid, , smile] = skin!.morphTargetInfluences!;
    const [, blink, pitch] = eyes!.morphTargetInfluences!;
    return { jaw, lid, smile, blink, pitch };
  };
  const waiting = pose(11);
  expect(waiting.jaw).toBeLessThan(0.15);
  expect(waiting.lid).toBe(0);
  for (let f = 0; f <= 40; ++f) expect(pose(11 + f / 60).blink).toBe(0);
  const reaching = pose(11.36);
  expect(reaching.pitch).toBeGreaterThan(0.9);
  expect(reaching.lid).toBeGreaterThan(waiting.lid);
  expect(reaching.jaw).toBeGreaterThan(waiting.jaw);
  expect(pose(12.1).pitch).toBe(0);
  expect(pose(12.1).smile).toBeGreaterThan(reaching.smile);
  expect(pose(11)).toEqual(waiting);
});

test('Marcus fills the back of his collar without pushing his hair through it as he looks up', async () => {
  const { cast } = await loadCast();
  const head = cast.marcus!;
  actor(0x293d5a, 0xb97448, true, false, 'marcus', head);
  // Between the collar and the hairline, the back of the neck should
  // transition gradually from its 76 mm depth at the top of the shirt.
  const ray = new Raycaster(new Vector3(0, 1.51, -1), new Vector3(0, 0, 1));
  const rear = -ray.intersectObject(head.parent!, false)[0].point.z;
  expect(rear).toBeGreaterThan(0.066);
  expect(rear).toBeLessThan(0.08);
  let crop: Mesh | undefined;
  head.traverse((node) => {
    if (node instanceof Mesh && node.material.name === 'hair') crop = node;
  });
  const point = new Vector3();
  for (const pitch of [-0.32, 0, 0.34]) {
    head.rotation.x = pitch;
    head.updateMatrixWorld(true);
    const p = crop!.geometry.attributes.position;
    let lowest = Infinity;
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(crop!.matrixWorld);
      lowest = Math.min(lowest, point.y);
    }
    // 1.495 m collar plus up to 3.3 mm at the highest ridge.
    expect(lowest).toBeGreaterThan(1.499);
    if (pitch === 0) expect(lowest).toBeLessThan(1.535);
  }
});

test('Helena’s collar supports the lifted head without cutting across the warning profile', async () => {
  const { cast } = await loadCast();
  const head = cast.helena!;
  const baker = actor(0x953a29, 0xc08259, false, false, 'helena', head);
  const neck = head.parent!;
  let skin: Mesh | undefined;
  head.traverse((node) => {
    if (node instanceof Mesh && node.material.name === 'skin') skin = node;
  });
  const ray = new Raycaster();
  const profile = (x: number, y: number) => {
    ray.set(new Vector3(1 + x, y, 0.7), new Vector3(-1, 0, -0.7).normalize());
    return ray.intersectObjects([neck, skin!], false)[0]?.object;
  };
  // Follow the contour up from the collar during the warning, glance at
  // the flag and downward nod. The neck must meet the jaw in each pose.
  for (const pitch of [-0.016, -0.32, 0.38]) {
    head.rotation.set(pitch, -0.223, 0.044);
    baker.root.updateMatrixWorld(true);
    for (const x of [-0.05, -0.02, 0.02]) {
      for (let y = 1.48; y <= 1.57; y += 0.005) expect(profile(x, y)).toBeDefined();
    }
    if (pitch === -0.016) {
      expect(profile(-0.05, 1.52)).toBe(skin);
      expect(profile(-0.02, 1.53)).toBe(skin);
      expect(profile(0.02, 1.54)).toBe(skin);
    }
  }
});
