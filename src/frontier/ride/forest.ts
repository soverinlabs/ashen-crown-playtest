import {
  MathUtils,
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  type MeshStandardNodeMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  type Texture,
  type Object3D,
} from 'three/webgpu';
import type { FrontierContext } from '../types';
import type { Solid } from './solids';
import { workRoutes } from '../world/work';
import { effects } from './effects';
import { culling } from './cull';
type Damage = { hits: number; angle: number; cuts: number[] };
const wood = new MeshStandardMaterial({ color: 0xd1995e }),
  timber = new MeshStandardMaterial({ color: 0x69422c });
const box = new BoxGeometry();
const up = new Vector3(0, 1, 0);
const { sin, cos, PI } = Math;
function block(
  parent: Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  material = timber,
) {
  const m = new Mesh(box, material);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
export async function forest(
  ctx: FrontierContext,
  sound: (kind: 'chop' | 'ring' | 'fall' | 'foot' | 'hoof' | 'splash') => void,
) {
  const { scene, terrain } = ctx,
    grid = terrain.solids!,
    ground = terrain.heightAt;
  const fx = effects(scene, ground);
  const bark = await new TextureLoader().loadAsync('/ride/bark.jpg');
  bark.wrapT = RepeatWrapping;
  bark.repeat.y = 6;
  bark.colorSpace = SRGBColorSpace;
  const skin = new MeshStandardMaterial({ map: bark });
  const trunk = grid.trees[0].trunk;
  // Retain the crown’s culling bounds and cutaway shader on each standing trunk.
  const standing = trunk.material as MeshStandardNodeMaterial;
  standing.map = bark;
  standing.needsUpdate = true;
  const draw = culling(ctx, grid.batches);
  const state: Record<string, Damage> = {};
  const falling = new Map<number, (dt: number) => void>();
  const scars = new Map<number, Mesh>();
  const crates = new Map<number, Group>();
  const pieces = new Map<number, { logs: Solid[]; group: Group }>();
  const endGrain = new MeshStandardMaterial({ color: 0xe1b373 });
  const barkShort = bark.clone();
  barkShort.repeat.y = 1;
  barkShort.needsUpdate = true;
  const small = new MeshStandardMaterial({ map: barkShort });
  const materials = [small, endGrain, endGrain];
  const segment = new CylinderGeometry(1, 1, 1, 16);
  function log(parent: Group, a: Vector3, b: Vector3, r: number) {
    const mesh = new Mesh(segment, materials);
    mesh.position.lerpVectors(a, b, 0.5);
    mesh.scale.set(r, a.distanceTo(b), r);
    mesh.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function length(id: number) {
    return Math.min(grid.trees[id].scale * 0.9, 22);
  }
  function threshold(s: Solid) {
    return Math.min(7, Math.max(3, Math.round(s.r * 16)));
  }
  function mark(s: Solid, d: Damage) {
    let scar = scars.get(s.id);
    if (!scar) {
      const band = new Mesh(
        new CylinderGeometry(s.r * 0.96, s.r * 0.99, 1, 16, 1, true, -1.32, 2.64),
        wood,
      );
      band.position.set(s.x, ground(s.x, s.z) + 0.91, s.z);
      scene.add(band);
      scar = band;
      scars.set(s.id, scar);
    }
    scar.rotation.y = d.angle + PI;
    scar.scale.y = 0.045 + d.hits * 0.044;
  }
  const greens = new Map<Texture, MeshLambertMaterial>();
  function canopy(id: number) {
    const { canopy, scale } = grid.trees[id];
    const map = (canopy.material as MeshLambertMaterial).map!;
    if (!greens.has(map))
      greens.set(
        map,
        new MeshLambertMaterial({ map, side: DoubleSide, alphaTest: 0.32, color: 0x789581 }),
      );
    const top = new Mesh(canopy.geometry, greens.get(map));
    top.scale.set(scale * 0.72, scale, scale * 0.72);
    return top;
  }
  function settle(id: number, d: Damage) {
    const { solid: s } = grid.trees[id];
    const old = pieces.get(id);
    if (old) {
      scene.remove(old.group);
      for (const part of old.logs) part.active = false;
    }
    const group = new Group(),
      logs: Solid[] = [];
    scene.add(group);
    pieces.set(id, { logs, group });
    const len = length(id),
      dx = sin(d.angle),
      dz = cos(d.angle);
    const point = (t: number) => {
      const x = s.x + dx * t,
        z = s.z + dz * t;
      return new Vector3(x, ground(x, z) + s.r * (1 - (0.63 * t) / len), z);
    };
    let start = 0;
    // Leave a passable opening with the two severed ends still in place.
    for (const cut of [...d.cuts, len + 0.92]) {
      const end = Math.min(len, cut - 0.92);
      if (end > start + 0.06) {
        const steps = Math.ceil((end - start) / 2.8);
        for (let i = 0; i < steps; i++) {
          const from = start + (i * (end - start)) / steps,
            to = start + ((i + 1) * (end - start)) / steps;
          const a = point(from),
            b = point(to),
            r = s.r * (1 - (0.63 * from) / len);
          log(group, a, b, r);
          logs.push(grid.add('log', a.x, a.z, r, Math.max(0.32, 2 * r), b.x, b.z, id));
        }
      }
      start = Math.max(cut + 0.92, start);
    }
    if (!d.cuts.some((c) => c > len * 0.55)) {
      const needles = canopy(id);
      needles.position.copy(point(len * 0.46));
      needles.scale.multiplyScalar(0.54);
      needles.quaternion.setFromUnitVectors(up, new Vector3(dx, 0, dz));
      group.add(needles);
    }
  }
  function fell(id: number, d: Damage, instant: boolean) {
    const { solid: s, canopy: c, slot, trunk, index } = grid.trees[id];
    draw.hide(c, slot);
    draw.hide(trunk, index);
    const scar = scars.get(id);
    if (scar) {
      scene.remove(scar);
      scar.geometry.dispose();
      scars.delete(id);
    }
    s.kind = 'stump';
    s.height = 0.52;
    const y = ground(s.x, s.z);
    const stump = new Group();
    scene.add(stump);
    log(stump, new Vector3(s.x, y - 0.25, s.z), new Vector3(s.x, y + 0.52, s.z), s.r);
    if (instant) {
      settle(id, d);
      return;
    }
    const pivot = new Group();
    pivot.position.set(s.x, y + 0.52, s.z);
    scene.add(pivot);
    const len = length(id);
    const bole = log(pivot, new Vector3(), new Vector3(0, len, 0), s.r);
    bole.material = [skin, endGrain, endGrain];
    pivot.add(canopy(id));
    const dx = sin(d.angle),
      dz = cos(d.angle),
      axis = new Vector3(dz, 0, -dx);
    const drop = Math.atan2(ground(s.x + dx * len, s.z + dz * len) - y - 0.52, len);
    // A hinged trunk accelerates under gravity, with a small rebound on impact.
    let angle = 0,
      velocity = 0.42,
      bounced = false;
    const contact = PI / 2 - drop;
    sound('fall');
    falling.set(id, (dt) => {
      velocity += ((1.5 * 9.81) / len) * sin(angle) * dt;
      angle += velocity * dt;
      pivot.quaternion.setFromAxisAngle(axis, Math.min(angle, contact));
      if (angle < contact) return;
      if (!bounced) {
        velocity *= -0.085;
        angle = contact;
        bounced = true;
        sound('fall');
        for (let i = 1; i < 9; i++) {
          const x = s.x + (dx * len * i) / 9,
            z = s.z + (dz * len * i) / 9;
          fx.burst(x, ground(x, z) + 0.4, z, i % 2 ? 'dust' : 'leaf', 13);
        }
        return;
      }
      scene.remove(pivot);
      falling.delete(id);
      settle(id, d);
    });
  }
  // Save keys use the original five indices. Append work sites in route order.
  const locations = [
    [-103, -60],
    [-102, -60],
    [-86, -66],
    [-59, -60],
    [-114, -70],
  ];
  if (ctx.sim.year.household) {
    for (const [x, z, u, v, , load] of workRoutes) {
      if (!load) continue;
      const length = Math.hypot(u - x, v - z);
      const dx = (u - x) / length,
        dz = (v - z) / length;
      locations.push([x - dx, z - dz], [u + dx, v + dz]);
    }
  }
  for (const [i, [x, z]] of locations.entries()) {
    const g = new Group();
    g.position.set(x, grid.floor(x, z), z);
    g.rotation.y = 0.16 * Math.sin(i * 3.7);
    for (let k = -2; k <= 2; k++)
      block(g, k * 0.16, 0.4, 0, 0.151, 0.8, 0.77, k % 2 ? timber : wood);
    for (const h of [0.08, 0.72]) block(g, 0, h, 0, 0.85, 0.117, 0.83);
    for (const side of [-1, 1]) block(g, side * 0.39, 0.4, 0, 0.075, 0.78, 0.82);
    scene.add(g);
    crates.set(i, g);
    grid.add('crate', x, z, 0.49, 0.81, x, z, i);
  }
  function strike(s: Solid, p: Vector3) {
    const { x, z, id, kind } = s;
    const angle = Math.atan2(x - p.x, z - p.z);
    if (kind === 'person') return 'Fish seller · Stop to trade';
    const stone = kind === 'stone';
    const dx = s.u - x,
      dz = s.v - z;
    const t = MathUtils.clamp(((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const a = x + t * dx,
      b = z + t * dz;
    fx.burst(
      a,
      grid.floor(a, b) + Math.min(s.height, 0.94),
      b,
      stone ? 'stone' : 'wood',
      stone ? 19 : 28,
    );
    sound(stone ? 'ring' : 'chop');
    if (kind === 'trunk') return 'The blade catches in the bark';
    if (kind === 'fence') return s.height > 1 ? 'The wood holds.' : 'Fence · Jump it on horseback';
    if (stone) return 'Stone · Blade deflected';
    if (kind === 'stump') return 'Stump · Jump to cross';
    const key = (kind === 'crate' ? 'crate' : 'tree') + id;
    const d = (state[key] ??= { hits: 0, cuts: [], angle });
    let text = '';
    if (kind === 'log') {
      const base = grid.trees[id].solid;
      const cut = Math.hypot(a - base.x, b - base.z);
      d.cuts.push(cut);
      d.cuts.sort((l, r) => l - r);
      settle(id, d);
      text = 'Log split · Path cleared';
    } else if (kind === 'crate') {
      if (++d.hits === 2) {
        scene.remove(crates.get(id)!);
        s.active = false;
        text = 'Crate shattered';
      } else {
        text = 'Crate cracked · Strike again';
        crates.get(id)!.rotation.z = 0.12;
      }
    } else {
      d.angle = angle;
      if (++d.hits >= threshold(s)) {
        fell(id, d, false);
        text = 'Timber!';
      } else {
        mark(s, d);
        text = 'Pine · ' + d.hits + ' / ' + threshold(s);
      }
    }

    return text;
  }
  return {
    strike,
    fx,
    state,
    restore(saved: Record<string, Damage>) {
      for (const [key, d] of Object.entries(saved)) {
        if (
          !Number.isInteger(d?.hits) ||
          d.hits < 1 ||
          d.hits > 10 ||
          !Number.isFinite(d.angle) ||
          !Array.isArray(d.cuts) ||
          d.cuts.length > 30 ||
          !d.cuts.every((v) => Number.isFinite(v) && v >= 0 && v <= 30)
        )
          continue;
        const tree = grid.trees[Number(key.slice(4))];
        if (key.startsWith('tree') && tree && key === 'tree' + tree.solid.id) {
          const s = tree.solid;
          state[key] = d;
          if (d.hits >= threshold(s)) fell(s.id, d, true);
          else mark(s, d);
        } else if (key.startsWith('crate')) {
          const id = Number(key.slice(5)),
            crate = crates.get(id);
          if (!crate || key !== 'crate' + id) continue;
          state[key] = d;
          if (d.hits < 2) crate.rotation.z = 0.12;
          else {
            crate.visible = false;
            const solid = grid.nearest(crate.position.x, crate.position.z, 0.1);
            if (solid?.kind === 'crate') solid.active = false;
          }
        }
      }
    },
    update(dt: number) {
      for (const step of falling.values()) step(dt);
      fx.update(dt);
      draw.update();
    },
  };
}
