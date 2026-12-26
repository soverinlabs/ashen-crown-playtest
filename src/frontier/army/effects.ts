import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  Object3D,
  PlaneGeometry,
  Vector3,
} from 'three/webgpu';
import { attribute, color, mix, positionWorld, smoothstep, texture } from 'three/tsl';
import type { FrontierContext } from '../types';
import { mounted, ranged, Sculpt } from './sculpt';
import type { Squad } from '../../sim/year';
import { span, SEASON } from '../../sim/year';
import { sunward } from '../world/light';
import type { Standards } from './standards';

const up = new Vector3(0, 1, 0),
  forward = new Vector3(0, 0, 1);
const fract = (value: number) => value - Math.floor(value);
const vary = (seed: number) => fract(Math.sin(seed * 47.164) * 351.71);

export class Soldier extends Vector3 {
  stallExit = 0;
  speed = 0;
  phase = 0;
  lastFrame = -1;
  challenge = -10;
  recoilAt = -10;
  resolved = true;
  leftLead = false;
  relief?: { across: number; ahead: number; start: number };
  yaw = 0;
  facing = NaN;
  lagX = 0;
  lagZ = 0;
  /** Turned aside by a wall and walking back to their file. */
  detour = false;
  lastDrawn = -Infinity;
  stride = 1;
  attack = 0;
  block = 0;
  rest = 0;
  cheer = 0;
  settle = 0;
  entry = 1;
  size = 1;
  alive = true;
  release = -10;
  loosed = true;
  closing = -10;
  shift = 0;
  jitter = 0;
  variety = 0;
  buckle = 0;
  exertion = 0;
  answer = 0;
  match = 0;
  slope = 0;
}

type Formation = {
  unit: Squad;
  slots: Soldier[];
  count: number;
  center: Vector3;
  visible: boolean;
};
type Arrow = {
  start: Vector3;
  end: Vector3;
  shield?: Soldier;
  lift: number;
  birth: number;
  duration: number;
  arc: number;
  seed: number;
  landed?: Matrix4;
  fire?: boolean;
};

function feather(smoke: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const paint = canvas.getContext('2d')!;
  for (let index = 0; index < (smoke ? 148 : 1); index++) {
    const angle = index * 2.4;
    const offset = smoke ? Math.sqrt(vary(index + 16)) * 42 : 0;
    const east = 64 + Math.cos(angle) * offset,
      north = 64 + Math.sin(angle) * offset;
    const gradient = paint.createRadialGradient(
      east,
      north,
      0,
      east,
      north,
      smoke ? 8 + vary(index) * 19 : 64,
    );
    gradient.addColorStop(0, smoke ? '#ffffff55' : 'white');
    gradient.addColorStop(1, '#ffffff00');
    paint.fillStyle = gradient;
    paint.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(canvas);
}

function tongues() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const brush = canvas.getContext('2d')!;
  for (let stroke = 0; stroke < 17; stroke++) {
    const root = 38 + vary(stroke) * 52;
    const bend = (vary(stroke + 0.2) - 0.5) * 44;
    const tip = 4 + vary(stroke + 0.4) * 77;
    const glow = brush.createLinearGradient(root, tip, root, 125);
    glow.addColorStop(0, '#ffffff00');
    glow.addColorStop(0.39, '#ffffff50');
    glow.addColorStop(0.78, '#ffffffaa');
    glow.addColorStop(1, '#ffffff00');
    brush.fillStyle = glow;
    brush.beginPath();
    brush.moveTo(root - 6, 126);
    brush.bezierCurveTo(root + bend - 12, 81, root - bend, 59, root + bend, tip);
    brush.bezierCurveTo(root - bend + 7, 69, root + bend + 16, 87, root + 6, 126);
    brush.fill();
  }
  const falloff = brush.createRadialGradient(64, 67, 12, 64, 67, 61);
  falloff.addColorStop(0, '#fff');
  falloff.addColorStop(1, '#ffffff00');
  brush.globalCompositeOperation = 'destination-in';
  brush.fillStyle = falloff;
  brush.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

export function veil(group: Group, tint: number, count: number, smoke = false, light = 0) {
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
  material.forceSinglePass = true;
  if (light) material.blending = AdditiveBlending;
  const shape = new PlaneGeometry(1, 1);
  const fade = new InstancedBufferAttribute(new Float32Array(count), 1);
  shape.setAttribute('fade', fade);
  const floor = new InstancedBufferAttribute(new Float32Array(count), 1);
  shape.setAttribute('floorLevel', floor);
  const opacity = attribute<'float'>('fade', 'float');
  const burning = opacity.negate().mul(1000).clamp();
  const base = color(tint).mul(light || 1);
  material.colorNode =
    light || smoke ? mix(base, light ? color(0xff5105).mul(2.5) : color(0x231c1b), burning) : base;
  const mask = texture(feather(smoke)).a;
  const alpha = (light ? mix(mask, texture(tongues()).a, burning) : mask).mul(opacity.abs());
  material.opacityNode = smoke
    ? alpha.mul(
        smoothstep(0.01, 0.47, positionWorld.y.sub(attribute<'float'>('floorLevel', 'float'))),
      )
    : alpha;
  const mesh = new InstancedMesh(shape, material, count);
  mesh.frustumCulled = false;
  mesh.renderOrder = light ? 3 : smoke ? 2 : 1;
  group.add(mesh);
  return {
    begin() {
      mesh.count = 0;
    },
    stamp(at: Vector3, width: number, depth: number, yaw: number) {
      if (mesh.count >= count) return;
      const right = Math.cos(yaw),
        forward = Math.sin(yaw);
      const offset = mesh.count * 16;
      const matrix = mesh.instanceMatrix.array;
      matrix[offset] = right * width;
      matrix[offset + 2] = -forward * width;
      matrix[offset + 4] = -forward * depth;
      matrix[offset + 5] = 0;
      matrix[offset + 6] = -right * depth;
      matrix[offset + 9] = 1;
      matrix[offset + 10] = 0;
      matrix[offset + 12] = at.x;
      matrix[offset + 13] = at.y + 0.048;
      matrix[offset + 14] = at.z;
      fade.setX(mesh.count++, 0.86);
    },
    put(dummy: Object3D, alpha: number, ground = 0, burning = false) {
      if (mesh.count >= count || alpha < 0.001) return;
      dummy.updateMatrix();
      fade.setX(mesh.count, burning ? -alpha : alpha);
      floor.setX(mesh.count, ground);
      mesh.setMatrixAt(mesh.count++, dummy.matrix);
    },
    finish() {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) return;
      for (const buffer of [mesh.instanceMatrix, fade, floor]) {
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, mesh.count * buffer.itemSize);
        buffer.needsUpdate = true;
      }
    },
  };
}

function arrows(group: Group) {
  const arrow = new Sculpt();
  arrow.rod(0x32241d, [0, 0, -0.8], [0, 0, -0.09], 0.01, 0.009, 3);
  arrow.rod(0x88909a, [0, 0, -0.09], [0, 0, 0], 0.017, 0.001, 4);
  arrow.rod(0xb4a78e, [0, 0, -0.8], [0, 0, -0.68], 0.022, 0.009, 3);
  const material = new MeshBasicNodeMaterial();
  material.colorNode = attribute<'vec4'>('pigment', 'vec4').rgb;
  const mesh = new InstancedMesh(arrow.finish(), material, 1200);
  mesh.frustumCulled = false;
  group.add(mesh);
  return mesh;
}

function filament(group: Group) {
  const steps = 56;
  const shape = new BufferGeometry();
  const vertices = new Float32BufferAttribute(new Float32Array(24 * (steps + 1) * 6), 3);
  shape.setAttribute('position', vertices);
  const indices: number[] = [];
  for (let index = 0; index < vertices.count; index += 2)
    if ((index / 2) % (steps + 1) !== steps)
      indices.push(index, index + 1, index + 2, index + 1, index + 3, index + 2);
  shape.setIndex(indices);
  const thread = new MeshBasicNodeMaterial({ side: DoubleSide });
  thread.colorNode = color(0xffbd62).mul(3.6);
  const ribbon = new Mesh(shape, thread);
  ribbon.frustumCulled = false;
  group.add(ribbon);
  const point = new Vector3(),
    last = new Vector3(),
    normal = new Vector3(),
    silkEnd = new Vector3();
  const normalView = new Vector3();
  let count = 0;
  return {
    begin() {
      count = 0;
    },
    spin(ctx: FrontierContext, eye: Vector3, silk: Matrix4, age: number, seed: number) {
      if (age < 0.12 || age > 0.91 || count >= 24) return;
      const snap = Math.max(0, (age - 0.565) / 0.345);
      const slack = Math.max(0, 1 - Math.abs(age - 0.39) / 0.18);
      const reach = Math.min(0.476, Math.max(0.276, age * 0.92 - 0.29));
      const height = 0.5 - 0.154 * Math.sqrt(Math.max(0, 1 - ((reach - 0.376) / 0.103) ** 2));
      const phase = reach * 11 - ctx.time * 5.4 + (seed % 31) + height * 1.93;
      const folds = Math.cos(phase * 1.4 + height * 2.1);
      const wind =
        (Math.sin(phase) * 0.215 +
          Math.sin(phase * 2.13) * 0.054 +
          Math.sin(phase * 0.41) * 0.208) *
        Math.sqrt(reach);
      const unravel = Math.max(0, (age - 0.53) / 0.43);
      const rise = unravel * unravel * (3 - 2 * unravel);
      silkEnd.set(3.57 * reach, 3.505 + height * 2.35, 0).applyMatrix4(silk);
      silkEnd.x += -0.54 * wind + rise * folds * 0.31;
      silkEnd.y += rise * 1.3 - reach * (0.41 - Math.sin(phase) * 0.17 - folds * 0.056);
      silkEnd.z += wind;
      const start = count++ * (steps + 1) * 2;
      ctx.camera.getWorldDirection(normalView);
      for (let index = 0; index <= steps; index++) {
        const along = index / steps;
        const draw = snap * (1 - along);
        const bow = Math.sin(Math.PI * along);
        point.lerpVectors(eye, silkEnd, along + (1 - along) * Math.min(1, snap * 2.24));
        point.addScaledVector(sunward.value, draw * 16 + slack * bow * 1.91);
        point.y += draw * 7.8 - slack * bow * 0.77 + snap * snap * 1.8;
        point.z += bow * (slack + snap) * Math.sin(along * 7 + age * 12) * 0.74;
        if (index) {
          const width = (0.009 + 0.004 * bow) * Math.min(1, (age - 0.12) * 9, (1 - snap) * 3);
          normal.subVectors(point, last).cross(normalView).setLength(width);
          const offset = start + index * 2;
          if (index === 1) {
            vertices.setXYZ(start, last.x - normal.x, last.y - normal.y, last.z - normal.z);
            vertices.setXYZ(start + 1, last.x + normal.x, last.y + normal.y, last.z + normal.z);
          }
          vertices.setXYZ(offset, point.x - normal.x, point.y - normal.y, point.z - normal.z);
          vertices.setXYZ(offset + 1, point.x + normal.x, point.y + normal.y, point.z + normal.z);
        }
        last.copy(point);
      }
    },
    finish() {
      ribbon.visible = count > 0;
      if (!count) return;
      shape.setDrawRange(0, count * steps * 6);
      vertices.clearUpdateRanges();
      vertices.addUpdateRange(0, count * (steps + 1) * 6);
      vertices.needsUpdate = true;
    },
  };
}

export class Effects {
  readonly group = new Group();
  private shadow;
  private dust;
  private ember;
  private breath;
  private earth;
  private bolts;
  private thread = filament(this.group);
  private dummy = new Object3D();
  private axis = new Vector3();
  private arrows: Arrow[] = [];
  private maelstrom: { at: Vector3; seed: number; birth: number; unit: Squad; pole?: Matrix4 }[] =
    [];
  constructor(private ctx: FrontierContext) {
    const group = this.group;
    this.shadow = veil(group, 0x100e17, 2400);
    this.dust = veil(group, 0xe4c093, 1200, true);
    this.ember = veil(group, 0xff9f35, 1600, false, 6.2);
    this.breath = veil(group, 0xcddeed, 320, true);
    this.earth = veil(group, 0x392115, 480);
    this.bolts = arrows(group);
    ctx.scene.add(group);
  }

  begin() {
    this.thread.begin();
    this.bolts.count = 0;
    for (const layer of [this.shadow, this.dust, this.ember, this.breath, this.earth])
      layer.begin();
  }

  close(at: Soldier, rider: boolean, speed: number, now: number, phase: number) {
    const { dummy, ctx } = this;
    const facing = Math.sin(at.yaw),
      right = Math.cos(at.yaw);
    const age = fract(now * 0.36 + at.variety * 3.7) * 2.5;
    const cold =
      (now >= 2 * span(ctx.sim.year) ? 0.33 : now < span(ctx.sim.year) ? 0.17 : 0) +
      at.exertion * 0.34;
    if (age < 1 && cold) {
      const reach = ((rider ? 1.61 : 0.21) + age * 0.48) * at.size;
      dummy.position.set(
        at.x + facing * reach + age * age * 0.25,
        at.y + (rider ? 1.51 : 1.61) * at.size + age * age * 0.29,
        at.z + right * reach + age * at.jitter * 0.33,
      );
      dummy.quaternion.copy(ctx.camera.quaternion);
      dummy.scale.set(0.12 + age * 0.86, 0.1 + age * 0.49, 1);
      this.breath.put(dummy, cold * Math.sin(age * Math.PI), at.y);
    }
    if (speed < 0.2) return;
    for (let clod = 0; clod < 3; clod++) {
      const flight = rider
        ? fract((phase + (clod - 1) * 0.62 + 1.57) / (Math.PI * 2))
        : fract(now * 2.35 + at.variety * 18 + clod * 0.33);
      const back = flight * (rider ? 3.31 : 0.96) + (rider ? 1.07 : 0.07);
      const side = (clod - 1) * (0.23 + flight * 0.42);
      dummy.position.set(
        at.x - facing * back + side * right,
        at.y + 0.035 + flight * (1 - flight) * (rider ? 1.93 : 0.99) * (1 + at.jitter),
        at.z - right * back - side * facing,
      );
      dummy.quaternion.copy(ctx.camera.quaternion);
      dummy.rotateZ(flight * 7);
      dummy.scale.set(rider ? 0.124 : 0.057, rider ? 0.18 : 0.12, 1);
      this.earth.put(dummy, (1 - flight) * speed);
    }
  }

  fireArrow(start: Vector3, end: Vector3, birth: number, seed: number, shield?: Soldier) {
    this.arrows.push({
      start,
      end,
      birth,
      duration: shield ? 0.31 : 1.26 + vary(seed) * 0.28,
      shield,
      arc: 1.68,
      seed,
      lift: 0,
      fire: true,
    });
  }

  ground(place: Vector3, rider: boolean, flat: boolean, yaw: number) {
    this.shadow.stamp(place, rider ? 1.96 : 1.39, rider ? 3.5 : flat ? 2.44 : 1.49, yaw);
  }

  wake(center: Vector3, yaw: number, seed: number, rider: boolean, pace: number, now: number) {
    const { dummy, ctx } = this;
    const facing = Math.sin(yaw),
      side = Math.cos(yaw);
    for (let index = 0; index < (rider ? 31 : 13); index++) {
      const key = seed + index;
      const age = fract(now * (0.46 + vary(key) * 0.34) + vary(key + 0.5));
      const across = (vary(key + 18) - 0.5) * 10,
        along = (vary(key + 45) - 0.5) * (rider ? 15 : 7) - age * (rider ? 7 : 3);
      const east = center.x + across * side + along * facing,
        north = center.z + along * side - across * facing;
      const ground = ctx.terrain.heightAt(east, north);
      if (ground <= 0 || Math.abs(east) < 19) continue;
      dummy.position.set(east, ground + age * (rider ? 1.12 : 0.59), north);
      dummy.quaternion.copy(ctx.camera.quaternion);
      dummy.rotateZ(Math.sin(key + age * 0.5) * 0.27);
      const size = (0.72 + age * 3.2) * (rider ? 1.44 : 1);
      dummy.scale.set(size * 1.87, size * 0.52, 1);
      this.dust.put(dummy, pace * Math.sin(age * Math.PI) * (rider ? 0.116 : 0.047), ground);
    }
  }

  sparks(at: Vector3, seed: number, elapsed: number, scale = 1) {
    const { dummy } = this;
    if (elapsed < 0 || elapsed > 0.46) return;
    for (let index = 0; index < 9; index++) {
      const key = seed * 73 + index;
      const age = Math.min(1, elapsed * (2.2 + vary(key) * 1.3));
      const angle = key * 2.4;
      const distance = age * (0.58 + vary(key) * 1.25) * scale;
      dummy.position.set(
        at.x + Math.sin(angle) * distance,
        at.y + 1.24 + distance * 1.2 - age * age * 1.7,
        at.z + Math.cos(angle) * distance,
      );
      dummy.quaternion.copy(this.ctx.camera.quaternion);
      dummy.rotateZ(angle);
      dummy.scale.set(0.028 * scale, 0.147 * scale * (1 - age) + 0.03, 1);
      this.ember.put(dummy, (1 - age) * 0.87);
    }
  }

  loose(
    bow: Soldier,
    target: Formation | undefined,
    aim: Vector3,
    seed: number,
    birth: number,
    kiln: boolean,
  ) {
    const start = new Vector3().copy(bow);
    const side = kiln ? 0 : -0.238;
    const reach = kiln ? 0.77 : 1.09;
    start.x += (Math.sin(bow.yaw) * reach + Math.cos(bow.yaw) * side) * bow.size;
    start.z += (Math.cos(bow.yaw) * reach - Math.sin(bow.yaw) * side) * bow.size;
    start.y += 1.39 * bow.size;
    const end = new Vector3().copy(aim);
    const shield =
      target?.visible &&
      !mounted(target.unit.kind) &&
      !ranged(target.unit.kind) &&
      vary(seed) < 0.32
        ? target.slots[Math.floor(vary(seed + 0.2) * Math.min(target.count, 10))]
        : undefined;
    const lift = target && mounted(target.unit.kind) ? 0.62 : 0;
    end.x += (vary(seed + 0.4) - 0.5) * 11;
    end.z += (vary(seed + 0.6) - 0.5) * 11;
    end.y = this.ctx.terrain.heightAt(end.x, end.z) - 0.055;
    const distance = start.distanceTo(end);
    const duration = Math.max(0.27, distance / ((kiln ? 43 : 33) + vary(seed + 0.8) * 12));
    const arc = Math.min(9, distance * (kiln ? 0.097 : 0.16) * (0.77 + vary(seed + 0.3) * 0.53));
    this.arrows.push({ start, end, shield, lift, birth, duration, arc, seed });
  }

  rout(at: Vector3, seed: number, birth: number, unit: Squad, pole?: Matrix4) {
    this.maelstrom.push({ at: at.clone(), seed, birth, unit, pole });
  }

  finish(now: number, standards: Standards) {
    const { dummy, bolts } = this;
    this.arrows = this.arrows.filter((arrow) => now - arrow.birth < 24);
    if (this.arrows.length > 1200) this.arrows.splice(0, this.arrows.length - 1200);
    for (const arrow of this.arrows) {
      const { start, end, shield, lift, seed, birth, duration, arc } = arrow;
      if (now < birth) continue;
      const age = Math.min(1, (now - birth) / duration);
      if (arrow.landed) {
        if (end.distanceToSquared(this.ctx.camera.position) < 52 ** 2)
          bolts.setMatrixAt(bolts.count++, arrow.landed);
        continue;
      }
      if (shield?.alive) {
        const side = arrow.fire
          ? -0.24 * shield.size
          : (-0.245 + (vary(seed + 1) - 0.5) * 0.32) * shield.size + shield.attack * 0.149;
        const reach = 0.48 * shield.size + shield.attack * (arrow.fire ? 0.018 : 0.285);
        end.set(
          shield.x + Math.sin(shield.yaw) * reach + Math.cos(shield.yaw) * side,
          shield.y +
            (arrow.fire
              ? 1.12 * shield.size + shield.attack * 0.62
              : (0.92 + lift + vary(seed + 2) * 0.34) * shield.size + shield.attack * 0.048),
          shield.z + Math.cos(shield.yaw) * reach - Math.sin(shield.yaw) * side,
        );
      } else if (shield) {
        arrow.shield = undefined;
        end.y = this.ctx.terrain.heightAt(end.x, end.z) - 0.055;
      }
      if (age === 1 && end.distanceToSquared(this.ctx.camera.position) > 115 ** 2) continue;
      dummy.position.lerpVectors(start, end, age);
      dummy.position.y += 4 * arc * age * (1 - age);
      if (age === 1 && shield?.alive && !arrow.fire) {
        this.axis
          .set(-Math.sin(shield.yaw), -0.19 - vary(seed) * 0.71, -Math.cos(shield.yaw))
          .normalize();
      } else {
        this.axis
          .subVectors(end, start)
          .addScaledVector(up, 4 * arc * (1 - 2 * age))
          .normalize();
      }
      dummy.quaternion.setFromUnitVectors(forward, this.axis);
      dummy.scale.set(arrow.fire ? 2 : 1, arrow.fire ? 2 : 1, arrow.fire ? 1.56 : 1);
      dummy.updateMatrix();
      bolts.setMatrixAt(bolts.count++, dummy.matrix);
      if (age === 1 && !arrow.shield) arrow.landed = dummy.matrix.clone();
      if (arrow.fire && age < 1) {
        dummy.quaternion.copy(this.ctx.camera.quaternion);
        for (let spark = 0; spark < 4; spark++) {
          const span = 1 - spark * 0.24;
          dummy.scale.setScalar(span * 0.16);
          this.ember.put(dummy, 0.69 * span, 0, spark > 0);
          dummy.position.addScaledVector(this.axis, -0.066);
          dummy.position.y += spark * 0.01;
        }
      }
    }
    this.maelstrom = this.maelstrom.filter((broken) => now - broken.birth < 4);
    for (const { at, seed, birth, unit, pole } of this.maelstrom) {
      const age = (now - birth) / 4;
      const silk = standards.add(at, seed, unit, age);
      if (!silk) continue;
      pole?.copy(silk);
      this.thread.spin(this.ctx, standards.eye, silk, age, seed);
      const strength = Math.max(0, Math.min(1, age * 8, (0.48 - age) * 5));
      for (let index = 0; index < 32 && strength; index++) {
        const key = seed + index;
        const smoke = index < 12;
        const lift = fract(now * (0.42 + vary(index) * 0.94) + vary(key));
        const curl = lift * 5 + index * 2.4;
        const height = vary(key + 0.2);
        const edge = Math.max(0.03, Math.min(0.94, 1.12 - age * 3.3 + (vary(key + 8) - 0.5) * 0.7));
        dummy.position
          .set(
            3.57 * Math.max(0, edge + 0.084 * Math.sin(curl)),
            3.51 + height * 2.25 - 0.37 * edge,
            0,
          )
          .applyMatrix4(silk);
        const rise = lift * (smoke ? 4.2 : 0.58);
        dummy.position.x += Math.cos(curl) * (0.13 + rise * 0.094) + rise * rise * 0.065;
        dummy.position.z += Math.sin(curl) * (0.125 + rise * 0.083);
        dummy.position.y += rise;
        dummy.quaternion.copy(this.ctx.camera.quaternion);
        dummy.rotateZ(Math.sin(curl) * 0.31 - 0.12);
        if (smoke) {
          dummy.scale.setScalar(0.72 + lift * 2.45);
          this.dust.put(dummy, 0.39 * (1 - lift) * strength, at.y, true);
        } else {
          dummy.scale.set(0.24, 0.29 + vary(key + 0.3) * 0.34, 1);
          this.ember.put(dummy, (1 - lift) * strength * 0.48, at.y, true);
        }
      }
    }
    this.thread.finish();
    bolts.visible = bolts.count > 0;
    bolts.instanceMatrix.needsUpdate = true;
    for (const layer of [this.shadow, this.dust, this.ember, this.breath, this.earth])
      layer.finish();
  }
}
