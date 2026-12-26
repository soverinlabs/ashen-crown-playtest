import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardNodeMaterial,
  Object3D,
  PointLight,
  Vector3,
} from 'three/webgpu';
import { attribute, positionGeometry } from 'three/tsl';
import { keeps, type Squad } from '../../sim/year';
import { SCALE, type FrontierContext } from '../types';
import { sight } from '../world/sight';
import { brass, iron, Sculpt } from './sculpt';
import type { Effects, Soldier } from './effects';
import type { Ranks } from './ranks';
import type { FieldSight } from './sight';

const sides = ['player', 'enemy'] as const;
type Side = (typeof sides)[number];
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const entrance = (side: Side) => keeps[side].x * SCALE + (side === 'player' ? -36.65 : 36.65);
const direction = (side: Side) => (side === 'player' ? -1 : 1);
const grain = (seed: number) => {
  const sample = Math.sin(seed * 137.51) * 3581.17;
  return sample - Math.floor(sample);
};

function doors() {
  const door = new Sculpt();
  for (let index = 0; index < 9; index++) {
    const across = index * 0.43 + 0.22;
    const top = 5 + Math.sqrt(1 - (across / 4.03) ** 2) * 2.58;
    door.loft(
      [0x613922, 0x4b2a20, 0x724327, 0x563525][index % 4],
      4,
      [
        [-0.7, 0.298, 0.23, 0, across],
        [top, 0.298, 0.23, 0, across],
      ],
      0.5,
    );
    for (const up of [0.43, 2.37, 4.82, 5.28]) {
      door.rod(brass, [across, up, 0.278], [across, up, 0.34], 0.067, 0.041, 6);
    }
    for (let cut = 0; cut < 4; cut++) {
      const line = across + (grain(index * 6 + cut) - 0.5) * 0.37;
      const up = grain(cut * 7 + index) * 4.4;
      door.rod(0x301d17, [line, up, 0.164], [line + 0.019, up + 0.72, 0.164], 0.009, 0.001, 3);
    }
  }
  for (const up of [0.43, 2.37, 4.82, 5.28])
    door.rod(iron, [0, up, 0.16], [3.88, up, 0.16], 0.143, 0.18, 6);
  door.fold = 1;
  for (const [across, height, spread] of [
    [0.29, 3.83, 0.144],
    [0.52, 1.93, 0.066],
    [0.82, 1.51, 0.035],
  ]) {
    for (let step = 0; step <= 16; step++) {
      const progress = step / 16;
      const up = 0.17 + height * progress;
      const width = spread * Math.sin(Math.PI * progress) * (0.39 + grain(step) * 0.61);
      const line = across + Math.sin(step * 1.8) * 0.031 + Math.sin(progress * 6.2) * 0.07;
      const vertex = door.point([line - width, up, 0.17], 0x140c09);
      door.point([line + width, up, 0.17], 0x08060a);
      door.point([line + width * 1.25, up, 0.182], 0xb27542);
      if (step) {
        door.quad(vertex - 3, vertex - 2, vertex + 1, vertex);
        door.quad(vertex - 2, vertex - 1, vertex + 2, vertex + 1);
      }
    }
  }
  door.fold = 0;
  door.rod(iron, [0.08, 0, 0.16], [0.08, 7.35, 0.16], 0.118, 0.092, 6);
  door.rod(iron, [0.56, 3.54, 0.14], [0.56, 3.54, 0.33], 0.23, 0.15, 8);
  for (let index = 0; index < 14; index++) {
    const ring = (step: number): [number, number, number] => [
      0.56 + Math.cos((step * Math.PI) / 7) * 0.22,
      3.33 + Math.sin((step * Math.PI) / 7) * 0.22,
      0.38,
    ];
    door.rod(brass, ring(index), ring(index + 1), 0.043);
  }
  return door.finish();
}

function wreckage() {
  const wreck = new Sculpt();
  wreck.rod(0x5a301c, [-3.51, 0.69, -0.7], [-3.03, 0.38, 2.57], 0.31, 0.242, 4);
  for (let index = 0; index < 7; index++) {
    const lateral = (index - 3) * 0.057;
    const reach = 2.75 + 1.6 * grain(index + 13);
    wreck.rod(
      index % 2 ? 0x985831 : 0xc28b57,
      [-3.07 + lateral, 0.414, 2.24],
      [-3.03 + lateral + (reach - 2.57) * 0.14, 0.15 + grain(index) * 0.19, reach],
      0.075,
      0.006,
      4,
    );
  }
  for (let plank = 0; plank < 4; plank++) {
    const across = 2.98 - plank * 0.36;
    const tip = plank === 1 ? 4.91 : 1.47 + grain(plank) * 2.24;
    wreck.rod(0x45271b, [across, 0.51, -0.61], [across - 0.49, 0.41, tip * 0.68], 0.25, 0.204, 4);
    for (let split = 0; split < 5; split++) {
      const cut = across - 0.636 + split * 0.071;
      const reach = tip * (0.69 + grain(plank * 8 + split) * 0.31);
      wreck.rod(
        split % 2 ? 0x8f542f : 0xbc8650,
        [cut, 0.49, tip * 0.61],
        [cut - 0.14, 0.39 + grain(split) * 0.23, reach],
        0.069,
        0.004,
        4,
      );
    }
  }
  const band: [number, number, number][] = [
    [3.65, 2.43, -0.3],
    [3.26, 2.22, 0.21],
    [2.97, 1.74, 0.62],
    [2.74, 1.61, 1.33],
    [2.44, 1.84, 1.81],
    [2.36, 2.15, 1.99],
  ];
  for (let index = 1; index < band.length; index++) {
    const point = band[index];
    wreck.rod(iron, band[index - 1], point, 0.116, 0.12, 5);
    wreck.rod(brass, point, [point[0] - 0.126, point[1] + 0.035, point[2]], 0.052, 0.044, 5);
  }
  return wreck.finish();
}

export class Siege {
  private dummy = new Object3D();
  private gate;
  private debris;
  private splinters;
  private blows = new Map<string, { last: number; count: number }>();
  private damage = new InstancedBufferAttribute(new Float32Array(4), 1);
  private escorts = new Map<string, Soldier>();
  private tick = -1;
  private hit = { player: -10, enemy: -10 };
  private breach = { player: -10, enemy: -10 };
  private previous = { player: Infinity, enemy: Infinity };
  private lamps = sides.map(() => new PointLight(0xff9e4e, 0, 15));
  constructor(
    private ctx: FrontierContext,
    private ranks: Ranks,
    private effects: Effects,
    field: FieldSight,
  ) {
    const oak = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.76 });
    oak.maskNode = sight;
    const streak = positionGeometry.x.mul(175).add(positionGeometry.y.mul(3.4).sin()).sin();
    oak.colorNode = attribute<'vec4'>('pigment', 'vec4').rgb.mul(streak.mul(0.13).add(0.91));
    const chip = new Sculpt();
    chip.rod(0xab6d41, [0, 0, 0], [0, 0.157, 0.03], 0.034, 0.012, 4);
    this.debris = new InstancedMesh(chip.finish(), oak, 192);
    this.splinters = new InstancedMesh(wreckage(), oak, 2);
    this.splinters.frustumCulled = false;
    const trail = new Map<string, { x: number; z: number; tick: number }>();
    ctx.sim.onTick((year) => {
      if (
        !field.units.some((unit) => unit.kind === 'ram') &&
        !year.units.some((unit) => unit.side === 'player' && unit.kind === 'ram') &&
        !year.shots.player.some((shot) => shot.ram)
      )
        return;
      field.refresh();
      for (const unit of field.units) {
        if (unit.kind !== 'ram') continue;
        const previous = trail.get(unit.id);
        if (
          previous?.tick === year.tick - 1 &&
          field.intel.shots.some(
            (shot) =>
              shot.side === unit.side &&
              shot.ram &&
              shot.keepDamage &&
              shot.from.x === previous.x &&
              shot.from.z === previous.z,
          )
        )
          this.blows.set(unit.id, {
            last: year.tick,
            count: 1 + (this.blows.get(unit.id)?.count ?? 0),
          });
        trail.set(unit.id, { x: unit.x, z: unit.z, tick: year.tick });
      }
    });
    const planks = doors();
    planks.setAttribute('fracture', this.damage);
    const wood = oak.clone();
    const split = attribute<'vec4'>('rig', 'vec4').z.greaterThan(0.5);
    const fracture = attribute<'float'>('fracture', 'float');
    const tooth = positionGeometry.x
      .mul(12)
      .sin()
      .mul(0.72)
      .add(positionGeometry.x.mul(35).sin().mul(0.38), 3.35);
    const gap = fracture
      .greaterThan(4.1)
      .and(positionGeometry.x.lessThan(1.31))
      .and(positionGeometry.y.lessThan(tooth));
    wood.maskNode = sight.and(split.not().or(positionGeometry.y.lessThan(fracture))).and(gap.not());
    this.gate = new InstancedMesh(planks, wood, 4);
    this.gate.castShadow = this.gate.receiveShadow = true;
    this.gate.frustumCulled = this.debris.frustumCulled = false;
    ctx.scene.add(this.gate, this.debris, this.splinters, ...this.lamps);
  }

  sill(at: Vector3, base: number) {
    const depth = Math.abs(keeps.player.x) * SCALE + 37 - Math.abs(at.x);
    if (Math.abs(at.z) > 4.15 || depth < 0.29 || depth > 4.14) return;
    const step = Math.min(3, Math.max(0, Math.floor((depth - 0.29) / 0.94)));
    at.y = Math.max(at.y, base + 0.437 - step * 0.11);
  }

  approach(unit: Squad, center: Vector3) {
    const side = unit.side === 'player' ? 'enemy' : 'player';
    const fort = this.ctx.sim.year.siege?.forts[side];
    if (!fort || unit.kind !== 'ram') return 0;
    const distance = Math.hypot(center.x - fort.gate.x * SCALE, center.z - fort.gate.z * SCALE);
    const advance = clamp((95 - distance) / 70);
    const step = advance * advance * (3 - 2 * advance);
    center.x += (entrance(side) - direction(side) * 4.29 - center.x) * step;
    center.z *= 1 - step;
    return step;
  }

  ram(unit: Squad, center: Vector3, yaw: number, now: number, escort?: Soldier) {
    if (escort) this.escorts.set(unit.id, escort);
    const enemy = unit.side === 'enemy';
    const blow = this.blows.get(unit.id);
    const age = now - (blow?.last ?? -10);
    const fort = this.ctx.sim.year.siege?.forts[enemy ? 'player' : 'enemy'];
    const striking = age < 1.83;
    const through = fort && !fort.gate.hp && age >= 0.31;
    const arc = through
      ? 0.31 + 0.69 * Math.exp(-(age - 0.31) * 4)
      : striking
        ? Math.cos((age - 0.31) * Math.PI) * clamp((1.83 - age) * 1.77)
        : 0;
    const swing = arc * 0.87;
    const { x, z } = center;
    const base = this.ctx.toWorld(keeps[enemy ? 'player' : 'enemy']).y;
    const y = center.y + clamp((6 - Math.abs(x - entrance(enemy ? 'player' : 'enemy'))) / 2) * 0.08;
    const impact = age - 0.31;
    const kick = striking && impact > 0 ? Math.sin(impact * 41) * Math.exp(-impact * 8) * 0.14 : 0;
    this.ranks.add(
      'engine',
      1,
      x - Math.sin(yaw) * kick,
      y + Math.abs(kick) * 0.32,
      z - Math.cos(yaw) * kick,
      yaw + kick * 0.12,
      1.18,
      0.5,
      enemy,
      arc,
      0,
      0,
    );
    this.ranks.add(
      'beam',
      1,
      x + Math.sin(yaw) * swing,
      y + arc * arc * 0.21,
      z + Math.cos(yaw) * swing,
      yaw,
      1.18,
      0.5,
      enemy,
      clamp(((blow?.count ?? 0) - Number(age < 0.31 && !this.ctx.sim.year.winner)) * 0.39),
      0,
      0,
    );
    const tower = fort?.towers.find(
      (tower) => tower.fired === unit.hit && now - tower.fired < 2.36,
    );
    const shelter = tower
      ? Math.min(1, (now - tower.fired) * 4, (2.36 - now + tower.fired) * 2)
      : 0;
    return {
      arc,
      shelter,
      base,
      grip: y + 1.18 * 0.99 + arc * arc * 0.21,
      load: through ? 0.42 : Math.abs(arc),
    };
  }

  draw(now: number, active: readonly { unit: Squad; anchor: Vector3 }[]) {
    const { ctx, dummy, gate, debris } = this;
    const { year } = ctx.sim;
    if (!year.siege) {
      gate.visible = debris.visible = this.splinters.visible = false;
      return;
    }
    gate.count = debris.count = this.splinters.count = 0;
    for (const side of sides) {
      const fort = year.siege.forts[side];
      const { hp, openUntil } = fort.gate;
      const sign = direction(side),
        face = (-sign * Math.PI) / 2;
      const east = entrance(side),
        ground = ctx.toWorld(keeps[side]).y;
      if (this.tick !== year.tick) {
        const attacker = side === 'player' ? 'enemy' : 'player';
        const firstBlow =
          this.tick < 0 &&
          year.shots.player.some(
            (shot) =>
              shot.side === attacker &&
              shot.keepDamage &&
              shot.to.x === fort.gate.x &&
              shot.to.z === fort.gate.z,
          );
        if (firstBlow || (this.previous[side] < Infinity && hp < this.previous[side])) {
          this.hit[side] = year.tick + 0.31;
          if (!hp) this.breach[side] = this.hit[side];
        }
        this.previous[side] = hp;
      }
      const impact = now - this.hit[side];
      const lamp = this.lamps[Number(side === 'enemy')];
      lamp.position.set(east - sign * 3.2, ground + 3.94, -2.9);
      lamp.intensity = 83 + Math.sin(now * 14.7) * 6 + Math.sin(now * 8.4) * 8;
      const collapse = hp ? 0 : year.winner ? 1 : clamp((now - this.breach[side]) / 0.91);
      const open = hp && openUntil > year.tick ? 1 : collapse * collapse;
      for (const half of [-1, 1]) {
        const angle = open * (1.39 - (half === 1 ? collapse * 0.61 : 0)) * half;
        dummy.position.set(
          east +
            sign *
              (Math.abs(Math.sin(angle)) * 3.86 +
                (impact > 0 ? Math.sin(impact * 33) * Math.exp(-impact * 7) * 0.16 : 0)),
          ground,
          sign * half * (1 - Math.cos(angle)) * 3.86,
        );
        dummy.rotation.set(0, face - angle, half * collapse * (half === 1 ? 0.32 : 0.13), 'YXZ');
        dummy.scale.set(half, 1, 1);
        const split = 1 - hp / fort.gate.max;
        this.damage.setX(
          gate.count,
          collapse > 0.12 && half === 1
            ? 5
            : Math.max(0, split - clamp(1 - impact * 5) * 0.29) * (half > 0 ? 4 : 2.8),
        );
        gate.setMatrixAt(
          gate.count++,
          dummy.matrix.compose(dummy.position, dummy.quaternion, dummy.scale),
        );
      }
      if (collapse > 0.12) {
        dummy.position.set(east, ground, 0);
        dummy.rotation.set(0, face, 0);
        dummy.scale.set(1, 1, collapse);
        dummy.updateMatrix();
        this.splinters.setMatrixAt(this.splinters.count++, dummy.matrix);
      }
      if (Math.abs(ctx.camera.position.x - east) > 145) continue;
      if (impact >= 0 && impact < 1.4) {
        const count = hp ? 14 : 27;
        for (let index = 0; index < count; index++) {
          const seed = index + this.hit[side];
          const speed = grain(seed) * 2.8 + 0.6;
          const rise = 1.13 + (grain(seed + 3) * 2.35 - 0.64 - 7.4 * impact) * impact;
          if (rise <= 0) continue;
          dummy.position.set(
            east - sign * speed * impact,
            ground + rise,
            (index % 2 ? 1 : -1) * (0.21 + grain(seed + 6) * (0.38 + 2.46 * impact)),
          );
          dummy.rotation.set(seed, impact * 12, seed + impact * 8);
          dummy.scale.setScalar((0.22 + grain(seed + 4)) * (hp ? 0.93 : 1.45));
          dummy.updateMatrix();
          debris.setMatrixAt(debris.count++, dummy.matrix);
        }
      }
      for (const tower of fort.towers) {
        if (tower.hp <= 0 || tower.rebuild !== null) continue;
        const flank = Math.sign(tower.z);
        const high = sign * tower.x < Math.abs(keeps[side].x);
        let victim: Squad | undefined;
        if (this.tick !== year.tick && tower.fired === year.tick) {
          const shot = year.shots.player.find(
            (item) => item.side === side && item.from.x === tower.x && item.from.z === tower.z,
          );
          if (shot)
            for (const { unit, anchor } of active) {
              if (unit.side === side || unit.hit !== year.tick) continue;
              if (
                Math.abs(
                  anchor.x / SCALE - unit.x * ctx.sim.alpha - shot.to.x * (1 - ctx.sim.alpha),
                ) > 0.001 ||
                Math.abs(
                  anchor.z / SCALE - unit.z * ctx.sim.alpha - shot.to.z * (1 - ctx.sim.alpha),
                ) > 0.001
              )
                continue;
              victim = unit;
              break;
            }
        }
        for (let index = 0; index < 6; index++) {
          const x = east + sign * (high ? 1.09 : 4.92);
          const y = ground + (high ? 17.86 : 10.65);
          const z = flank * (high ? 0.7 + index * 1.16 : 13.21 + index * 2.4);
          const release = tower.fired + index * 0.105;
          this.ranks.add(
            'guard',
            1,
            x,
            y,
            z,
            face - flank * sign * 0.61,
            1,
            grain(index),
            side === 'enemy',
            0,
            0,
            0,
            0,
            0,
            0,
            release,
          );
          if (!victim) continue;
          const seed = year.tick * 7 + index;
          const target = ctx.toWorld(victim);
          this.approach(victim, target);
          target.x -= sign * (1 + grain(seed) * 6);
          target.z += (grain(seed + 4) - 0.5) * 10;
          target.y = ctx.terrain.heightAt(target.x, target.z);
          const catchAt = index === 0 ? this.escorts.get(victim.id) : undefined;
          this.effects.fireArrow(
            new Vector3(x - sign, y + 1.42, z),
            target,
            release,
            seed,
            catchAt,
          );
        }
      }
    }
    this.tick = year.tick;
    this.escorts.clear();
    this.damage.needsUpdate = true;
    this.splinters.visible = this.splinters.count > 0;
    if (this.splinters.visible) this.splinters.instanceMatrix.needsUpdate = true;
    gate.visible = true;
    gate.instanceMatrix.needsUpdate = true;
    debris.visible = debris.count > 0;
    if (debris.visible) debris.instanceMatrix.needsUpdate = true;
  }
}
