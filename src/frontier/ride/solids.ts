import { MathUtils, type InstancedMesh, type Mesh, type Vector3 } from 'three/webgpu';
import type { Terrain } from '../types';

export type Kind = 'person' | 'stone' | 'trunk' | 'fence' | 'pine' | 'stump' | 'log' | 'crate';
export type Solid = {
  kind: Kind;
  x: number;
  z: number;
  u: number;
  v: number;
  r: number;
  height: number;
  id: number;
  active: boolean;
};
// Leave room for a mounted rider beside the cart. Both escorts trail the axle.
export const gateHalf = 2.25;
export const guardTrail = [2.13, 3.2] as const;
export const width = 303,
  depth = 165;
export function borderPace(x: number, z: number, angle: number, r: number) {
  const dx = Math.sin(angle),
    dz = Math.cos(angle);
  const space = Math.min(
    Math.abs(dx) < 0.001 ? Infinity : (width - r - Math.sign(dx) * x) / Math.abs(dx),
    Math.abs(dz) < 0.001 ? Infinity : (depth - r - Math.sign(dz) * z) / Math.abs(dz),
  );
  return space < 0.12 ? 0 : Math.min(1, space / (r >= 0.65 ? 4 : 1.5));
}
const samplesPerMetre = 4;
const eaveMargin = 0.25;
// The animated mare reaches 1.62 m from the saddle in a gallop. Overlap
// the central 0.65 m circle so a narrow post cannot slip between probes.
const saddleReach = 1.13;
const endRadius = 0.5;
const cell = (n: number) => Math.floor(n / 6);
const key = (x: number, z: number) => x * 65536 + z;

function along(s: Solid, x: number, z: number) {
  const dx = s.u - s.x,
    dz = s.v - s.z;
  return MathUtils.clamp(((x - s.x) * dx + (z - s.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
}

// Capsules in a uniform grid. Collision stays live when rendering skips a whole grove.
export class Solids {
  private stairs = new Map<
    number,
    { x: number; z: number; y: number; c: number; s: number; w: number; d: number }[]
  >();
  tread(a: number[], b: number[], depth: number) {
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      length = Math.hypot(dx, dz);
    const step = {
      x: (a[0] + b[0]) / 2,
      z: (a[2] + b[2]) / 2,
      y: a[1],
      c: dx / length,
      s: dz / length,
      w: length / 2,
      d: depth / 2,
    };
    for (let i = cell(Math.min(a[0], b[0]) - depth); i <= cell(Math.max(a[0], b[0]) + depth); i++)
      for (
        let j = cell(Math.min(a[2], b[2]) - depth);
        j <= cell(Math.max(a[2], b[2]) + depth);
        j++
      ) {
        const k = key(i, j),
          list = this.stairs.get(k) ?? [];
        list.push(step);
        this.stairs.set(k, list);
      }
  }
  floor(x: number, z: number) {
    let y = this.terrain.heightAt(x, z);
    const steps = this.stairs.get(key(cell(x), cell(z)));
    if (steps)
      for (const t of steps) {
        const dx = x - t.x,
          dz = z - t.z;
        if (Math.abs(dx * t.c + dz * t.s) <= t.w && Math.abs(dz * t.c - dx * t.s) <= t.d)
          y = Math.max(y, t.y);
      }
    return y;
  }
  outside?: Solids;
  private eaves = new Map<
    number,
    {
      x: number;
      z: number;
      w: number;
      d: number;
      c: number;
      s: number;
      top: number;
      left: number;
      right: number;
      near: number;
      far: number;
      pad: number;
    }[]
  >();
  cover(x: number, z: number, w: number, d: number, top: number, yaw = 0) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const dx = Math.abs(w * c) + Math.abs(d * s),
      dz = Math.abs(w * s) + Math.abs(d * c);
    const eave = {
      x,
      z,
      w,
      d,
      c,
      s,
      top,
      left: Math.floor(x - dx),
      right: Math.floor(x + dx),
      near: Math.floor(z - dz),
      far: Math.floor(z + dz),
      pad: (Math.abs(c) + Math.abs(s)) / 2,
    };
    for (let i = cell(x - dx - eaveMargin); i <= cell(x + dx + eaveMargin); i++)
      for (let j = cell(z - dz - eaveMargin); j <= cell(z + dz + eaveMargin); j++) {
        const k = key(i, j),
          list = this.eaves.get(k) ?? [];
        list.push(eave);
        this.eaves.set(k, list);
      }
  }
  private cells = new Map<number, Solid[]>();
  // A separate height field keeps roofs solid for the lens while leaving archways walkable.
  private tops = new Map<number, number>();
  // The lens needs conservative cover. The sightline through an alley needs
  // actual surface samples, otherwise corner cells trigger a full camera pull.
  private roofSamples = new Map<number, number>();
  roof(mesh: Mesh) {
    const {
      index,
      attributes: { position: p },
    } = mesh.geometry;
    for (let i = 0; i < (index?.count ?? p.count); i += 3) {
      const a = index ? index.getX(i) : i,
        b = index ? index.getX(i + 1) : i + 1,
        c = index ? index.getX(i + 2) : i + 2;
      const ax = p.getX(a),
        az = p.getZ(a);
      const bx = p.getX(b),
        bz = p.getZ(b);
      const cx = p.getX(c),
        cz = p.getZ(c);
      const left = Math.min(ax, bx, cx),
        right = Math.max(ax, bx, cx);
      const near = Math.min(az, bz, cz),
        far = Math.max(az, bz, cz);
      const top = Math.max(p.getY(a), p.getY(b), p.getY(c));
      for (let x = Math.floor(left); x <= right; x++)
        for (let z = Math.floor(near); z <= far; z++) {
          const k = key(x, z);
          if (top > (this.tops.get(k) ?? -Infinity)) this.tops.set(k, top);
        }
      const n = samplesPerMetre;
      const det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      if (det === 0) continue;
      // Barycentric samples at quarter-metre spacing preserve angled rooflines
      // without storing the render mesh or raycasting its triangles every frame.
      for (let x = Math.ceil(left * n); x <= right * n; x++)
        for (let z = Math.ceil(near * n); z <= far * n; z++) {
          const dx = x / n - ax,
            dz = z / n - az;
          const u = (dx * (cz - az) - dz * (cx - ax)) / det,
            v = (dz * (bx - ax) - dx * (bz - az)) / det;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const y = (1 - u - v) * p.getY(a) + u * p.getY(b) + v * p.getY(c);
          const k = key(x, z);
          if (y > (this.roofSamples.get(k) ?? -Infinity)) this.roofSamples.set(k, y);
        }
    }
  }
  private crowns = new Map<number, { solid: Solid; top: number; radius: number }[]>();
  obstruction(x: number, z: number, base: number, rise: number): number {
    let pull = this.outside?.obstruction(x, z, base, rise) ?? 0;
    const k = key(cell(x), cell(z));
    // Feed solid trees into the same damped camera sweep as roofs. Ease in
    // across the outer boughs, and release as soon as the trunk is felled.
    const trees = this.crowns.get(k);
    if (trees)
      for (const { solid, top, radius } of trees) {
        if (!solid.active || top <= base + rise) continue;
        const distance = Math.hypot(x - solid.x, z - solid.z);
        const weight = 1 - MathUtils.smoothstep(distance, radius * 0.75, radius + 1.1);
        pull = Math.max(pull, weight * (1 - rise / (top - base)));
      }
    const roofs = this.eaves.get(k);
    if (roofs)
      for (const r of roofs) {
        const dx = x - r.x,
          dz = z - r.z,
          top = r.top + 0.4 - base;
        if (top <= rise) continue;
        // Ease in over the last quarter metre before crossing an eave.
        const distance = Math.max(
          Math.abs(dx * r.c - dz * r.s) - r.w,
          Math.abs(dx * r.s + dz * r.c) - r.d,
        );
        pull = Math.max(
          pull,
          (1 - MathUtils.smoothstep(distance, 0, eaveMargin)) * (1 - rise / top),
        );
      }
    if (!this.roofSamples.size) return pull;
    // Interpolate the required fraction of travel. Empty samples contribute zero.
    const n = samplesPerMetre;
    const i = Math.floor(x * n),
      j = Math.floor(z * n);
    let mesh = 0,
      coverage = 0;
    for (let a = i; a <= i + 1; a++)
      for (let b = j; b <= j + 1; b++) {
        const top = (this.roofSamples.get(key(a, b)) ?? -Infinity) + 0.4 - base;
        if (top <= rise) continue;
        const weight = (1 - Math.abs(x * n - a)) * (1 - Math.abs(z * n - b));
        coverage += weight;
        mesh += weight * (1 - rise / top);
      }
    // Ignore isolated corners that touch less than a quarter of the sample.
    return Math.max(pull, mesh * MathUtils.smoothstep(coverage, 0.25, 0.75));
  }
  roofAt(x: number, z: number): number {
    const i = Math.floor(x),
      j = Math.floor(z);
    let top = this.tops.get(key(i, j)) ?? -Infinity;
    // Rasterize only the requested metre of a streamed roof. The six-metre
    // eave grid already covers every candidate, including negative coordinates.
    const roofs = this.eaves.get(key(cell(i), cell(j)));
    if (roofs)
      for (const r of roofs) {
        if (r.top <= top || i < r.left || i > r.right || j < r.near || j > r.far) continue;
        const u = i + 0.5 - r.x,
          v = j + 0.5 - r.z;
        if (
          Math.abs(u * r.c - v * r.s) <= r.w + r.pad &&
          Math.abs(u * r.s + v * r.c) <= r.d + r.pad
        )
          top = r.top;
      }
    return Math.max(top, this.outside?.roofAt(x, z) ?? -Infinity);
  }
  cameraFloor(x: number, z: number, y: number) {
    let floor = y;
    for (let i = Math.floor(x) - 5; i <= x + 5; i++)
      for (let j = Math.floor(z) - 5; j <= z + 5; j++) {
        const top = this.roofAt(i, j);
        if (top + 1.4 <= floor) continue;
        const d = Math.hypot(x - i - 0.5, z - j - 0.5);
        const t = Math.min(1, Math.max(0, (5 - d) / 3));
        floor = Math.max(floor, y + (top + 1.4 - y) * t * t * (3 - 2 * t));
      }
    return floor;
  }
  player?: Vector3;
  mare?: Vector3;
  civilians: Vector3[] = [];
  private sceneStart = Infinity;
  // Market pedestrians update before input. Actors drawn after input must stay
  // solid until their next pose. Keep only those references for one more frame.
  beginCrowd() {
    const people = this.civilians;
    const keep = Math.max(0, people.length - this.sceneStart);
    if (keep) people.copyWithin(0, this.sceneStart);
    people.length = keep;
    this.sceneStart = Infinity;
  }
  beginScene() {
    this.sceneStart = this.civilians.length;
  }
  // Only the harnessed mare stands between the shafts. Bystanders still collide.
  hitchShafts?: readonly Vector3[];
  soldiers: Vector3[] = [];
  private passes(
    fromX: number,
    fromZ: number,
    x: number,
    z: number,
    r: number,
    mountedPlayer = false,
  ) {
    const radius2 = (r + 0.35) ** 2;
    for (const people of [this.civilians, this.soldiers]) {
      for (const other of people) {
        if (mountedPlayer && this.hitchShafts?.includes(other)) continue;
        const d = (other.x - x) ** 2 + (other.z - z) ** 2;
        if (d < radius2 && d <= (other.x - fromX) ** 2 + (other.z - fromZ) ** 2) return false;
      }
    }
    return true;
  }
  // The supply crew backs out sideways before heading east. The driver's
  // shoulders are behind the rear wheel, outside the wagon contact footprint.
  supplyDriver(driver: Vector3, mounted: boolean, crossing: boolean) {
    const p = this.player;
    if (p && crossing) {
      const radius = mounted ? 0.65 : 0.32;
      const span = (radius + 0.35) ** 2 - (p.x - driver.x) ** 2;
      const dz = p.z - driver.z;
      if (dz >= 0 && dz * dz < span)
        this.move(p, 0, Math.sqrt(span) - dz + 0.001, radius, 0, undefined, false);
    }
    this.civilians.push(driver);
  }
  // Track the wheel edges, rear rail and shafts in the wagon's frame.
  wagon(center: Vector3, contacts: Vector3[], mounted: boolean, yaw = Math.PI / 2) {
    const angle = Math.PI / 2 - yaw;
    const east = Math.cos(angle),
      south = Math.sin(angle);
    // Contacts start at zero. The previous axle is halfway between the wheels.
    const advance =
      contacts[0].x === contacts[2].x
        ? 0
        : (center.x - (contacts[2].x + contacts[3].x) / 2) * east +
          (center.z - (contacts[2].z + contacts[3].z) / 2) * south;
    for (let i = 0; i < contacts.length; i++) {
      const along = [-0.45, 0, 0.45, 1.12][i >> 1];
      const across = (i % 2 ? 1 : -1) * (i < 6 ? 0.34 : 0.38);
      contacts[i].set(
        center.x + along * east - across * south,
        center.y,
        center.z + along * south + across * east,
      );
    }
    if (this.player)
      this.yieldToWagon(this.player, center, contacts, mounted ? 0.65 : 0.32, advance, angle);
    this.civilians.push(...contacts);
  }
  private yieldToWagon(
    rider: Vector3,
    center: Vector3,
    contacts: Vector3[],
    radius: number,
    advance: number,
    angle: number,
  ) {
    const margin = radius + 0.35;
    const edge = margin + 0.38 + 0.001;
    const east = Math.cos(angle),
      south = Math.sin(angle);
    const dx = rider.x - center.x,
      dz = rider.z - center.z;
    const offset = dz * east - dx * south;
    const along = dx * east + dz * south;
    const ahead = along - 1.12 - margin;
    if (Math.abs(offset) >= edge || ahead >= 1.2 || along <= -0.45 - margin) return;
    // Match the approaching shafts' speed. Leave the rear corners and a parked
    // cart alone unless a wheel or shaft actually overlaps the player's body.
    const approaching = advance > 0 && ahead + advance > 0;
    if (
      !approaching &&
      !contacts.some((c) => (rider.x - c.x) ** 2 + (rider.z - c.z) ** 2 < margin ** 2)
    )
      return;
    // At the back rail, correct along its axis. At the outer wheel follow the
    // contact normal so walking past it doesn't cancel every forward step.
    const probe = rider.clone();
    if (along < -0.45 && Math.abs(offset) > 0.38) {
      const lateral = offset - Math.sign(offset) * 0.34;
      const distance = margin - Math.hypot(along + 0.45, lateral) + 0.001;
      const direction = Math.atan2(along + 0.45, lateral) - angle;
      if (
        distance > 0 &&
        this.move(probe, direction, distance, radius, 0, undefined, false) >= distance - 1e-5
      ) {
        rider.copy(probe);
        return;
      }
      probe.copy(rider);
    }
    if (along < -0.45) {
      const span = margin ** 2 - (Math.abs(offset) - 0.34) ** 2;
      const distance = along + 0.45 + Math.sqrt(Math.max(0, span)) + 0.001;
      if (
        distance > 0 &&
        this.move(probe, -Math.PI / 2 - angle, distance, radius, 0, undefined, false) >=
          distance - 1e-5
      ) {
        rider.copy(probe);
        return;
      }
      // A bystander can block a straight step back. Slip behind the rail
      // instead of crossing the cart to find a clear spot.
      // Test small offsets along the rear rail on either side. Each
      // retreat ends on the wheel arc, even directly behind the axle.
      for (let shift = 0.01; shift <= 0.16; shift *= 2) {
        for (const lateral of [-shift, shift]) {
          const across = Math.abs(offset + lateral) - 0.34;
          const back = Math.max(
            0,
            along + 0.45 + Math.sqrt(Math.max(0, margin ** 2 - across ** 2)) + 0.001,
          );
          const step = Math.hypot(back, lateral);
          probe.copy(rider);
          if (
            this.move(
              probe,
              Math.atan2(-back, lateral) - angle,
              step,
              radius,
              0,
              undefined,
              false,
            ) >=
            step - 1e-5
          ) {
            rider.copy(probe);
            return;
          }
        }
      }
      return;
    }
    // Glancing contact should follow the rounded wheels and shaft ends.
    let clearance = edge;
    if (ahead <= 0 && Math.abs(offset) > 0.38) {
      clearance = 0;
      for (let i = 0; i < contacts.length; i += 2) {
        const c = contacts[i];
        const axial = (rider.x - c.x) * east + (rider.z - c.z) * south;
        const span = margin ** 2 - axial ** 2;
        if (span > 0) clearance = Math.max(clearance, (i < 6 ? 0.341 : 0.381) + Math.sqrt(span));
      }
    }
    if (clearance <= Math.abs(offset)) return;
    const fraction =
      ahead <= 0
        ? 1
        : Math.min(advance / (ahead + advance), (advance * 1.25) / (edge - Math.abs(offset)));
    // Check the whole escape route before taking the first step. Deflecting
    // along the contact normal pins a centered rider in front of the shafts.
    const preferred = offset < 0 ? -1 : 1;
    for (const side of [preferred, -preferred]) {
      const distance = clearance - side * offset;
      const direction = (side === 1 ? 0 : Math.PI) - angle;
      probe.copy(rider);
      if (this.move(probe, direction, distance, radius, 0, undefined, false) < distance - 1e-5) {
        // Only choose the opposite shoulder while still ahead of the shafts.
        // When pinned between a wheel and an escort, slip along this rail.
        if (ahead > 0) continue;
        for (let span = 0.01; span <= 0.16; span *= 2) {
          for (const shift of [-span, span]) {
            probe.copy(rider);
            const step = Math.hypot(shift, distance);
            if (
              this.move(
                probe,
                Math.atan2(shift, side * distance) - angle,
                step,
                radius,
                0,
                undefined,
                false,
              ) <
              step - 1e-5
            )
              continue;
            if (contacts.some((c) => (probe.x - c.x) ** 2 + (probe.z - c.z) ** 2 < margin ** 2))
              continue;
            rider.copy(probe);
            return;
          }
        }
        return;
      }
      rider.x -= side * distance * fraction * south;
      rider.z += side * distance * fraction * east;
      return;
    }
  }
  batches: InstancedMesh[] = [];
  trees: {
    solid: Solid;
    scale: number;
    canopy: InstancedMesh;
    slot: number;
    trunk: InstancedMesh;
    index: number;
  }[] = [];
  constructor(readonly terrain: Terrain) {}
  add(kind: Kind, x: number, z: number, r: number, height: number, u = x, v = z, id = -1) {
    const solid = { kind, x, z, r, height, u, v, id, active: true };
    const crown =
      kind === 'trunk' || kind === 'pine'
        ? { solid, top: this.terrain.heightAt(x, z) + height, radius: Math.min(3, height * 0.18) }
        : undefined;
    const margin = Math.max(r + 2.8, crown ? crown.radius + 1.1 : 0);
    for (let i = cell(Math.min(x, u) - margin); i <= cell(Math.max(x, u) + margin); i++)
      for (let j = cell(Math.min(z, v) - margin); j <= cell(Math.max(z, v) + margin); j++) {
        const k = key(i, j);
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k)!.push(solid);
        if (crown) {
          if (!this.crowns.has(k)) this.crowns.set(k, []);
          this.crowns.get(k)!.push(crown);
        }
      }
    return solid;
  }
  tree(
    x: number,
    z: number,
    r: number,
    scale: number,
    canopy: InstancedMesh,
    slot: number,
    trunk: InstancedMesh,
    index: number,
  ) {
    const solid = this.add('pine', x, z, r, scale, x, z, this.trees.length);
    this.trees.push({ solid, scale, canopy, slot, trunk, index });
  }
  // Slice world-space masonry through its walls. This leaves arches and bridge decks open.
  walls(mesh: Mesh, kind: 'fence' | 'stone' = 'stone') {
    const {
      index,
      attributes: { position: p },
    } = mesh.geometry;
    if (kind === 'stone') this.roof(mesh);
    const level = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++)
      level[i] = p.getY(i) - this.terrain.heightAt(p.getX(i), p.getZ(i));
    const cross = kind === 'fence' ? 0.42 : 0.82;
    for (let i = 0; i < (index?.count ?? p.count); i += 3) {
      const a = index ? index.getX(i) : i,
        b = index ? index.getX(i + 1) : i + 1,
        c = index ? index.getX(i + 2) : i + 2;
      if (
        Math.min(level[a], level[b], level[c]) > cross ||
        Math.max(level[a], level[b], level[c]) <= cross
      )
        continue;
      let x = NaN,
        z = 0;
      for (let j = 0; j < 3; j++) {
        const f = index ? index.getX(i + j) : i + j,
          t = index ? index.getX(i + ((j + 1) % 3)) : i + ((j + 1) % 3);
        if (level[f] > cross === level[t] > cross) continue;
        const alpha = (cross - level[f]) / (level[t] - level[f]);
        const u = p.getX(f) + (p.getX(t) - p.getX(f)) * alpha,
          v = p.getZ(f) + (p.getZ(t) - p.getZ(f)) * alpha;
        if (Number.isFinite(x)) this.add(kind, x, z, 0.05, kind === 'fence' ? 0.94 : 10, u, v);
        x = u;
        z = v;
      }
    }
  }
  nearest(
    x: number,
    z: number,
    radius: number,
    alt = 0,
    heading?: number,
    cone = 0.38,
    structure: boolean | 'mounted' = false,
  ): Solid | undefined {
    const items = this.cells.get(key(cell(x), cell(z)));
    if (!items) return this.outside?.nearest(x, z, radius, alt, heading, cone, structure);
    let best: Solid | undefined,
      dist = radius;
    for (const s of items) {
      if (!s.active || alt >= s.height) continue;
      if (
        structure &&
        s.kind !== 'stone' &&
        s.kind !== 'fence' &&
        !(structure === 'mounted' && (s.kind === 'trunk' || s.kind === 'pine'))
      )
        continue;
      const dx = s.u - s.x,
        dz = s.v - s.z;
      const t = along(s, x, z);
      const a = s.x + dx * t - x,
        b = s.z + dz * t - z;
      const d = Math.hypot(a, b) - s.r;
      if (
        d >= dist ||
        (heading !== undefined && a * Math.sin(heading) + b * Math.cos(heading) < (d + s.r) * cone)
      )
        continue;
      best = s;
      dist = d;
    }
    return this.outside?.nearest(x, z, dist, alt, heading, cone, structure) ?? best;
  }
  // Ranks and riders share the live grid, including felled trees and moved props.
  pushRank(p: Vector3, radius: number, previous?: { x: number; z: number }, structure = false) {
    // A long correction after a stalled frame can land completely beyond a thin wall.
    // Only sweep individual ranks. Formation centres are targets, not physical bodies.
    if (previous && !structure) {
      const dx = p.x - previous.x,
        dz = p.z - previous.z;
      const stride = Math.max(0.14, radius * 0.75);
      if (dx * dx + dz * dz > stride * stride) {
        const steps = Math.ceil(Math.hypot(dx, dz) / stride);
        for (let i = 1; i < steps; i++) {
          const x = previous.x + (dx * i) / steps,
            z = previous.z + (dz * i) / steps;
          if (!this.nearest(x, z, radius)) continue;
          p.x = x;
          p.z = z;
          break;
        }
      }
    }
    let blocked = false;
    for (let pass = 0; pass < 3; pass++) {
      const s = this.nearest(p.x, p.z, radius, 0, undefined, 0.38, structure);
      if (!s) break;
      const dx = s.u - s.x,
        dz = s.v - s.z;
      const t = along(s, p.x, p.z);
      const x = s.x + t * dx,
        z = s.z + t * dz;
      let a = p.x - x,
        b = p.z - z;
      if (previous && (previous.x - x) * a + (previous.z - z) * b < 0) {
        a = -a;
        b = -b;
      }
      if (!a && !b) {
        a = -dz;
        b = dx || 1;
      }
      const scale = (radius + s.r + 0.001) / Math.hypot(a, b);
      p.x = x + a * scale;
      p.z = z + b * scale;
      blocked = true;
    }
    return blocked;
  }
  free(x: number, z: number, r: number, alt: number) {
    return (
      (this.terrain.island?.allow(x, z) ?? (Math.abs(x) + r < width && Math.abs(z) + r < depth)) &&
      !this.nearest(x, z, r, alt)
    );
  }
  // Only rounded isolated stones, logs and stumps can support a short step.
  step(x: number, z: number, radius: number) {
    const item = this.nearest(x, z, radius);
    if (
      !item ||
      item.height > 0.62 ||
      !(
        item.kind === 'stump' ||
        item.kind === 'log' ||
        (item.kind === 'stone' && item.u === item.x && item.v === item.z)
      )
    )
      return 0;
    return item.height;
  }
  // Look one stride ahead. Leave rails and deliberate jumps to the rider.
  steer(p: Vector3, dir: number) {
    const obstruction = (angle: number) => {
      for (let n = 1; n <= 4; n++) {
        const x = p.x + Math.sin(angle) * n * 0.4,
          z = p.z + Math.cos(angle) * n * 0.4;
        const item = this.nearest(x, z, 0.65);
        if (item && !this.step(x, z, 0.65)) return item;
      }
    };
    const hit = obstruction(dir);
    // Keep the rider's heading along facades. Steering away from each new
    // wall segment alternates the camera yaw as the mare crosses seams.
    if (!hit || (hit.kind !== 'pine' && hit.kind !== 'stone') || hit.x !== hit.u || hit.z !== hit.v)
      return dir;
    for (const angle of [0.32, -0.32, 0.66, -0.66, 1, -1, 1.32, -1.32])
      if (!obstruction(dir + angle)) return dir + angle;
    return dir;
  }
  private endContact(x: number, z: number, alt: number) {
    const hit = this.nearest(x, z, endRadius, alt, undefined, 0.38, 'mounted');
    // Preserve step-over for small isolated stones.
    if (hit?.kind === 'stone' && hit.height <= 0.62 && hit.x === hit.u && hit.z === hit.v) return;
    return hit;
  }
  canTurn(p: Vector3, from: number, to: number, alt: number) {
    // Sweep both ends, including a sharp turn on a slow frame. If a save or
    // cart leaves the mare against a wall, allow turns that increase clearance.
    const steps = Math.ceil(Math.abs(to - from) * 3);
    for (let i = 1; i <= steps; i++) {
      const angle = from + ((to - from) * i) / steps;
      for (const offset of [-saddleReach, saddleReach]) {
        const x = p.x + offset * Math.sin(angle),
          z = p.z + offset * Math.cos(angle);
        const previous = angle - (to - from) / steps;
        const fromX = p.x + offset * Math.sin(previous),
          fromZ = p.z + offset * Math.cos(previous);
        if (p === this.player && !this.passes(fromX, fromZ, x, z, endRadius, true)) return false;
        const hit = this.endContact(x, z, alt);
        if (!hit) continue;
        const distance = (x: number, z: number) => {
          const t = along(hit, x, z);
          const a = hit.x + t * (hit.u - hit.x),
            b = hit.z + t * (hit.v - hit.z);
          // Negative if a restored endpoint is already across the wall.
          const side = (x - a) * (p.x - a) + (z - b) * (p.z - b);
          return Math.sign(side) * Math.hypot(x - a, z - b);
        };
        if (distance(x, z) <= distance(fromX, fromZ)) return false;
      }
    }
    return true;
  }
  canMount(from: Vector3, to: Vector3, reach = 3) {
    const distance = Math.hypot(from.x - to.x, from.z - to.z);
    if (distance > reach) return false;
    const steps = Math.max(10, Math.ceil(distance / 0.3));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.nearest(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, 0.18))
        return false;
    }
    return true;
  }
  // The saddle clip takes two legs. Test both at walking clearance before committing.
  canTransfer(from: Vector3, stirrup: Vector3, to: Vector3, horse?: Vector3) {
    const probe = from.clone();
    for (const goal of [stirrup, to]) {
      const dx = goal.x - probe.x,
        dz = goal.z - probe.z;
      const distance = Math.hypot(dx, dz);
      if (this.move(probe, Math.atan2(dx, dz), distance, 0.32, 0, horse, false) < distance - 1e-5)
        return false;
    }
    return true;
  }
  // A called mare must start her detour before her nose enters a wall.
  // Probe each candidate step with the same clearance as her actual approach.
  moveMare(p: Vector3, angle: number, distance: number) {
    return this.move(p, angle, distance, 0.65, 0, undefined, false, true);
  }
  // Search locally only when a summoned mare loses the direct route.
  detour(from: Vector3, goal: Vector3, heading?: number) {
    const queue = [from.clone()];
    const bearings = [heading];
    const parents = [-1];
    const visited = new Set([0]);
    const distance = (p: Vector3) => Math.hypot(p.x - goal.x, p.z - goal.z);
    const target = Math.max(1.7, distance(from) - 2);
    for (let i = 0; i < queue.length && i < 384; i++) {
      const p = queue[i];
      if (
        i > 0 &&
        (target > 3 ? distance(p) < target : distance(p) < 1.85 && this.canMount(p, goal))
      ) {
        const route: Vector3[] = [];
        for (let j = i; j > 0; j = parents[j]) route.push(queue[j]);
        return route;
      }
      for (let k = 0; k < 8; k++) {
        const angle = (k * Math.PI) / 4;
        const dx = Math.round(Math.sin(angle)),
          dz = Math.round(Math.cos(angle));
        const id = key(Math.round(p.x - from.x) + dx, Math.round(p.z - from.z) + dz);
        if (visited.has(id)) continue;
        // A clear destination is useless if the tail cannot swing into that lane.
        const previous = bearings[i];
        if (previous !== undefined) {
          const delta = angle - previous;
          const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
          if (!this.canTurn(p, previous, previous + turn, 0)) continue;
        }
        const q = p.clone();
        const length = Math.hypot(dx, dz);
        if (this.moveMare(q, angle, length) < length - 0.0001) continue;
        queue.push(q);
        bearings.push(angle);
        parents.push(i);
        visited.add(id);
      }
    }
    return [];
  }
  move(
    p: Vector3,
    dir: number,
    amount: number,
    r: number,
    alt: number,
    horse?: Vector3,
    slide = true,
    summoned = false,
  ) {
    const steps = Math.ceil(amount / 0.17);
    if (!steps) return 0;
    const dx = (Math.sin(dir) * amount) / steps,
      dz = (Math.cos(dir) * amount) / steps;
    const x = p.x,
      z = p.z;
    const outside = this.terrain.island && (Math.abs(x) > 461 || Math.abs(z) > 346);
    const grade = outside ? (r >= 0.65 ? 0.48 : 0.68) : r >= 0.65 ? 1.15 : 1.4;
    // The called mare, route probes and stirrup sweep must also respect people.
    // Soldier recoil uses a smaller radius and resolves its own rank contacts.
    const checkPeople = p === this.player || r >= 0.32;
    // Test the leading end in the direction of travel, including reverse.
    // Sideways deflections from carts and transfer probes use the body radius.
    const riding = summoned || (r >= 0.65 && p === this.player && slide);
    const reachX = Math.sin(dir) * saddleReach,
      reachZ = Math.cos(dir) * saddleReach;
    const leading = (a: number, b: number) =>
      riding ? this.endContact(a + reachX, b + reachZ, alt) : undefined;
    const valid = (a: number, b: number) =>
      (!checkPeople || this.passes(p.x, p.z, a, b, r, p === this.player && r >= 0.65)) &&
      (!riding ||
        this.passes(
          p.x + reachX,
          p.z + reachZ,
          a + reachX,
          b + reachZ,
          endRadius,
          p === this.player,
        )) &&
      (!horse || Math.hypot(a - horse.x, b - horse.z) > 0.85) &&
      !leading(a, b) &&
      this.free(a, b, r, r >= 0.65 ? Math.max(alt, this.step(a, b, r)) : alt) &&
      this.floor(a, b) - this.floor(p.x, p.z) <= 0.23 + Math.hypot(a - p.x, b - p.z) &&
      Math.abs(this.terrain.heightAt(a, b) - this.terrain.heightAt(p.x, p.z)) <=
        Math.hypot(a - p.x, b - p.z) * grade + 0.0001;
    for (let i = 0; i < steps; i++) {
      if (valid(p.x + dx, p.z + dz)) {
        p.x += dx;
        p.z += dz;
      } else {
        if (!slide) break;
        // Slide along a pedestrian's shoulder, checking the whole crowd and walls at each step.
        if (p === this.player && (r < 0.65 || riding)) {
          const endX = riding ? p.x + reachX : p.x,
            endZ = riding ? p.z + reachZ : p.z;
          const margin = (riding ? endRadius : r) + 0.35;
          const person = this.civilians.find(
            (other) => (other.x - endX - dx) ** 2 + (other.z - endZ - dz) ** 2 < margin ** 2,
          );
          if (person) {
            const ax = person.x - endX,
              az = person.z - endZ;
            const scale = Math.hypot(dx, dz) / Math.max(0.001, Math.hypot(ax, az));
            const cross = az * dx - ax * dz;
            if (riding && Math.abs(cross) < 0.03 * Math.hypot(dx, dz)) break;
            const side = cross < 0 ? -1 : 1;
            const a = p.x + az * scale * side,
              b = p.z - ax * scale * side;
            if (valid(a, b)) {
              p.x = a;
              p.z = b;
              continue;
            }
          }
        }
        // Follow angled facades before trying axis-aligned steps around point obstacles.
        const wall = this.nearest(p.x + dx, p.z + dz, r, alt) ?? leading(p.x + dx, p.z + dz);
        // Carry the walking input around round stonework, including the kitchen
        // brazier. Pushing straight at its centre should still stop at the rim.
        if (p === this.player && !riding && wall?.kind === 'stone') {
          const t = along(wall, p.x, p.z);
          const u = wall.z + (wall.v - wall.z) * t - p.z,
            v = p.x - wall.x - (wall.u - wall.x) * t;
          const projection = dx * u + dz * v;
          const length = u * u + v * v;
          if (projection * projection > 0.01 * (dx * dx + dz * dz) * length) {
            const a = p.x + (u * projection) / length,
              b = p.z + (v * projection) / length;
            if (valid(a, b)) {
              p.x = a;
              p.z = b;
              continue;
            }
          }
        }
        if (
          (wall?.kind === 'stone' || wall?.kind === 'fence') &&
          (wall.u !== wall.x || wall.v !== wall.z)
        ) {
          const u = wall.u - wall.x,
            v = wall.v - wall.z;
          const t = (dx * u + dz * v) / (u * u + v * v);
          const a = p.x + t * u,
            b = p.z + t * v;
          if (!valid(a, b)) break;
          p.x = a;
          p.z = b;
        } else if (Math.abs(dx) > 0.001 && valid(p.x + dx, p.z)) p.x += dx;
        else if (Math.abs(dz) > 0.001 && valid(p.x, p.z + dz)) p.z += dz;
        else break;
      }
    }
    return Math.hypot(p.x - x, p.z - z);
  }
}
