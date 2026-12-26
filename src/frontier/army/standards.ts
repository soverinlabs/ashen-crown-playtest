import {
  CanvasTexture,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshStandardNodeMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three/webgpu';
import {
  attribute,
  color,
  mix,
  positionGeometry,
  positionLocal,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { brass, edge, iron, mounted, ranged, Sculpt } from './sculpt';
import type { Squad } from '../../sim/year';
import type { FrontierContext } from '../types';
import { cuts, die, dies } from './heraldry';
import { ClothPick, divisions, frays } from './pick';
import { Pennons, type Colours } from './colours';
import type { FieldSight } from './sight';

export type Silk = [Vector3, Vector3, Vector3];

function tapestry(enemy: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 512;
  const ink = canvas.getContext('2d')!;
  const ground = enemy ? '#811526' : '#144b83';
  const silk = enemy ? '#21151f' : '#ffefcb';
  const gold = enemy ? '#bc8352' : '#d7af72';
  function path(fill: string, ...corners: number[]) {
    ink.beginPath();
    for (let index = 0; index < corners.length; index += 2)
      ink.lineTo(corners[index], corners[index + 1]);
    ink.closePath();
    ink.fillStyle = fill;
    ink.fill();
  }
  function circle(radius: number, width: number, stroke: string) {
    ink.lineWidth = width;
    ink.strokeStyle = stroke;
    ink.beginPath();
    ink.arc(0, 0, radius, 0, Math.PI * 2);
    ink.stroke();
  }
  path(ground, 0, 28, 768, 28, 768, 484, 0, 484);
  ink.globalCompositeOperation = 'source-atop';
  path(silk, 0, 33, 768, 33, 768, 55, 0, 61);
  path(silk, 0, 451, 768, 457, 768, 479, 0, 479);
  path(silk, 0, 60, 30, 60, 30, 440, 0, 440);
  path(gold, 36, 60, 42, 60, 42, 455, 36, 455);
  path(gold, 38, 90, 606, 90, 535, 96, 38, 96);
  path(gold, 38, 416, 545, 420, 632, 426, 38, 422);
  for (let row = 0; row < 13; row++) {
    const up = 103 + row * 25;
    path(gold, 57, up, 64, up + 10, 57, up + 20, 50, up + 10);
  }
  ink.save();
  ink.translate(289, 257);
  circle(99, 4, gold);
  circle(91, 8, silk);
  circle(83, 2, gold);
  for (let spoke = 0; spoke < 32; spoke++) {
    const radius = spoke % 8 === 0 ? 155 : spoke % 4 === 0 ? 138 : spoke % 2 === 0 ? 126 : 111;
    path(spoke % 2 === 0 ? silk : gold, -8, 93, 0, radius, 8, 93, 0, 98);
    ink.rotate(Math.PI / 16);
  }
  ink.restore();
  for (const side of [-1, 1]) {
    ink.save();
    ink.translate(291, 258);
    ink.scale(1, side);
    path(silk, 124, 20, 185, 54, 377, 102, 180, 87, 134, 54, 184, 71);
    path(gold, 100, 88, 205, 117, 326, 147, 158, 122);
    path(silk, 140, 108, 183, 128, 280, 151, 168, 141);
    ink.restore();
  }
  for (let row = 0; row < 512; row += 3) {
    ink.fillStyle = row % 2 ? '#ffffff11' : '#120e271a';
    ink.fillRect(0, row, 768, 1);
  }
  for (let warp = 0; warp < 768; warp += 2) {
    ink.fillStyle = warp % 4 ? '#100b1629' : '#fbe8ca10';
    ink.fillRect(warp, 0, 1, 512);
  }
  const fade = ink.createLinearGradient(0, 0, 728, 270);
  fade.addColorStop(0, '#160c1966');
  fade.addColorStop(0.55, '#e8bd8405');
  fade.addColorStop(1, '#e4c19266');
  ink.fillStyle = fade;
  ink.fillRect(0, 0, 768, 512);
  ink.globalCompositeOperation = 'destination-out';
  for (const { up, depth, drop } of frays)
    path('black', 768, up, 768 - depth, up - 3, 768, up + drop);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function cinders() {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 256;
  const brush = canvas.getContext('2d')!;
  brush.fillStyle = 'black';
  brush.fillRect(0, 0, 384, 256);
  brush.globalCompositeOperation = 'lighter';
  for (let spot = 0; spot < 680; spot++) {
    const east = (spot * 119.23) % 384;
    const up = 128 + Math.sin(spot * 317.9) * 126;
    const radius = 3 + 41 * (0.5 + 0.5 * Math.cos(spot * 531)) ** 4;
    const pit = brush.createRadialGradient(east, up, 0, east, up, radius);
    pit.addColorStop(0, '#ffffff78');
    pit.addColorStop(1, '#ffffff00');
    brush.fillStyle = pit;
    brush.fillRect(east - radius, up - radius, radius * 2, radius * 2);
  }
  return new CanvasTexture(canvas);
}

function reliquary(enemy = false) {
  const mast = new Sculpt();
  mast.rod(0x553127, [0, 0, 0], [0, 5.94, 0], 0.057, 0.035, 8);
  for (const up of [1.3, 3.51, 3.76, 5.79, 5.95])
    mast.rod(brass, [0, up, 0], [0, up + 0.11, 0], 0.081, 0.061, 8);
  mast.loft(iron, 8, [
    [5.93, 0.14, 0.14],
    [6.04, 0.095, 0.095],
    [6.18, 0.045, 0.045],
  ]);
  if (enemy) {
    for (const sign of [-1, 1]) {
      const blade = mast.point([0, 6.08, 0], 0x1e1821);
      mast.point([sign * 0.34, 6.29, 0], 0x100f17);
      mast.point([sign * 0.56, 6.97, -0.08], 0x0c0c11);
      mast.point([sign * 0.17, 6.47, 0.06], 0x38232b);
      mast.point([sign * 0.082, 6.88, 0.01], 0x191620);
      mast.point([0, 6.29, 0.05], 0x0b0b10);
      mast.quad(blade, blade + 1, blade + 2, blade + 3);
      mast.quad(blade, blade + 3, blade + 4, blade + 5);
      mast.rod(iron, [0, 6.09, 0], [sign * 0.34, 6.29, 0], 0.069, 0.042, 5);
      mast.rod(0x95543c, [sign * 0.34, 6.29, 0], [sign * 0.56, 6.97, -0.08], 0.022, 0.003, 4);
    }
    return mast.finish();
  }
  const step = Math.PI / 16;
  for (let index = 0; index < 32; index++) {
    const angle = index * step;
    const ring = (theta: number, radius: number): [number, number, number] => [
      Math.sin(theta) * radius,
      6.39 + Math.cos(theta) * radius,
      0,
    ];
    mast.rod(brass, ring(angle, 0.26), ring(angle + step, 0.26), 0.032, 0.032, 5);
    if (index % 2 === 0)
      mast.rod(
        edge,
        ring(angle, 0.256),
        ring(angle, index % 8 === 0 ? 0.55 : 0.345),
        0.042,
        0.002,
        4,
      );
    if (index % 4 === 2) {
      mast.fold = 1;
      mast.rod(brass, ring(angle, 0.408), ring(angle, 0.508), 0.002, 0.033, 4);
      mast.rod(brass, ring(angle, 0.508), ring(angle, 0.627), 0.033, 0.002, 4);
      mast.fold = 0;
    }
  }
  mast.rod(brass, [0, 6.24, 0], [0, 6.39, 0], 0.002, 0.066, 4);
  mast.rod(brass, [0, 6.39, 0], [0, 6.54, 0], 0.066, 0.002, 4);
  return mast.finish();
}

export class Standards {
  private pennons: Pennons;
  private officers: (Colours | undefined)[] = [];
  private staff = new Matrix4();
  private pointer = new ClothPick();
  private herald = new InstancedBufferAttribute(new Float32Array(128), 1);
  private pressure = new Float32Array(128);
  private clock = uniform(0);
  private dummy = new Object3D();
  private mast: InstancedMesh;
  private crown: InstancedMesh;
  private poles: InstancedMesh[] = [];
  private indices = new Uint8Array(128);
  private grips = new Float32Array(128);
  private extents = new Float32Array(128);
  private adjustment = new WeakMap<Silk, { lift: number; step: number; lean: number }>();
  private shifts = Array.from({ length: 128 }, () => new Vector3());
  private across = new Vector3();
  private response = 1;
  private silk: InstancedMesh;
  private signal = new InstancedBufferAttribute(new Float32Array(128 * 4), 4);
  private cut = new InstancedBufferAttribute(new Float32Array(128 * 4), 4);
  private span = new InstancedBufferAttribute(new Float32Array(128 * 4), 4);
  private focal = 1;
  private sight = new Vector3();
  readonly eye = new Vector3();
  private projected = Array.from({ length: 128 }, () => new Vector3());
  private picks: (Silk | undefined)[] = [];
  private tip = new Vector3();
  constructor(private ctx: FrontierContext) {
    this.pennons = new Pennons(ctx);
    const gilt = new MeshStandardNodeMaterial({
      metalness: 0.47,
      roughness: 0.36,
      side: DoubleSide,
    });
    gilt.colorNode = attribute<'vec4'>('pigment', 'vec4').rgb;
    const shard = attribute<'vec4'>('rig', 'vec4').z;
    const pulse = positionGeometry.x.mul(3).add(this.clock.mul(2.2)).sin();
    gilt.positionNode = positionLocal.add(vec3(0, shard.mul(pulse, 0.075), 0));
    gilt.emissiveNode = color(0xffb857).mul(shard.mul(pulse.mul(0.54).add(1.42)));
    this.mast = new InstancedMesh(reliquary(), gilt, 128);
    this.crown = new InstancedMesh(reliquary(true), gilt, 128);
    const cloth = new PlaneGeometry(3.57, 2.35, ...divisions).translate(1.785, 4.68, 0);
    cloth.setAttribute('signal', this.signal);
    cloth.setAttribute('cut', this.cut);
    cloth.setAttribute('span', this.span);
    cloth.setAttribute('herald', this.herald);
    const fabric = new MeshStandardNodeMaterial({
      side: DoubleSide,
      alphaTest: 0.48,
      roughness: 0.94,
    });
    const signal = attribute<'vec4'>('signal', 'vec4');
    const cut = attribute<'vec4'>('cut', 'vec4');
    const horse = cut.x.max(0),
      moth = cut.x.negate().max(0),
      bow = cut.y,
      captain = cut.z;
    const reach = uv().x,
      height = uv().y;
    const phase = reach.mul(11).sub(this.clock.mul(5.4)).add(signal.x, height.mul(1.93));
    const wind = phase
      .sin()
      .mul(0.215)
      .add(phase.mul(2.13).sin().mul(0.054), phase.mul(0.41).sin().mul(0.208));
    const folds = phase.mul(1.4).add(height.mul(2.1)).cos();
    const snap = phase.mul(2.6).sub(this.clock.mul(4.4)).sin().mul(reach.pow(3), 0.125);
    const billow = wind.mul(reach.sqrt()).add(snap);
    const sag = reach.mul(0.41).sub(phase.sin().mul(0.17, reach), folds.mul(0.056, reach));
    const stretch = horse.mul(4.2).add(bow.mul(1.38));
    const span = attribute<'vec4'>('span', 'vec4');
    const cutback = reach.sub(0.53).max(0).mul(stretch.add(3.57), span.w);
    const tail = reach.sub(0.53).max(0).mul(stretch).sub(cutback);
    const unravel = smoothstep(0.53, 0.96, signal.z);
    fabric.positionNode = positionLocal.add(
      span.xyz.mul(tail),
      vec3(
        billow.mul(-0.54).add(unravel.mul(folds, 0.31)),
        sag.negate().add(snap, unravel.mul(1.3)),
        billow.add(tail.mul(folds, 0.091)),
      ),
    );
    const rim = height.sub(0.5).abs().mul(2);
    const fork = rim
      .mul(-1.12)
      .add(1)
      .max(0)
      .mul(horse.mul(0.42).add(bow.mul(0.33)));
    const wings = rim.mul(7.6).sin().abs().mul(-0.18).add(0.24, rim.mul(-8).exp().mul(0.15));
    const hem = reach.oneMinus().sub(fork, wings.mul(moth), 0.008);
    const notch = rim.sub(0.72).max(0).mul(bow, 0.46);
    const edge = hem.sub(notch);
    const coal = texture(cinders()).r;
    const radius = vec2(reach.sub(0.376).mul(1.5), height.sub(0.5)).length();
    const blaze = reach.mul(-0.25).add(0.62).sub(coal.mul(0.34), signal.z.mul(1.7));
    const paint = mix(texture(tapestry(false)), texture(tapestry(true)), signal.y);
    const survey = smoothstep(0.2, 0.83, signal.w);
    const centre = vec2(reach.sub(0.376), height.sub(0.5));
    const tile = centre
      .mul(mix(vec2(4.55, 3.04), vec2(bow.mul(0.25).add(2.22), bow.mul(-0.27).add(1.58)), survey))
      .add(0.5)
      .clamp();
    const mark = texture(
      cuts(),
      vec2(tile.x.add(attribute<'float'>('herald', 'float')).div(dies), tile.y),
    ).a;
    const threadColor = mix(color(0xfff4d5), color(0x0c080c), signal.y);
    const silk = smoothstep(0, 0.004, blaze);
    const ember = smoothstep(0, 0.042, blaze)
      .oneMinus()
      .mul(silk, smoothstep(0, 0.12, signal.z));
    const stitch = smoothstep(0.28, 0.36, radius)
      .oneMinus()
      .mul(
        smoothstep(0.15, 0.32, paint.g),
        smoothstep(0, 0.025, reach.add(0.33).sub(signal.z.mul(0.92), coal.mul(0.061))),
      );
    const braid = smoothstep(0.009, 0.015, edge.sub(0.027).abs()).oneMinus();
    const tooth = height.mul(4).fract().sub(0.5).abs().mul(2);
    const device = captain
      .lessThan(0.5)
      .select(
        reach.sub(rim.mul(0.091)).abs().lessThan(0.048),
        captain
          .lessThan(1.5)
          .select(
            reach.sub(0.084).abs().mul(13).add(tooth).lessThan(1.08),
            height
              .mul(6)
              .fract()
              .lessThan(0.5)
              .select(reach.lessThan(0.08), reach.greaterThanEqual(0.08)),
          ),
      );
    const band = reach.lessThan(0.158).and(height.greaterThan(0.106)).and(height.lessThan(0.894));
    const hemStep = reach.mul(9).fract();
    const hemPattern = captain
      .lessThan(0.5)
      .select(
        hemStep.lessThan(0.29),
        captain
          .lessThan(1.5)
          .select(
            hemStep.sub(0.5).abs().mul(2).add(rim.sub(0.77).abs().mul(9)).lessThan(1),
            hemStep.lessThan(0.5).select(rim.lessThan(0.765), rim.greaterThanEqual(0.765)),
          ),
      );
    const edging = rim.greaterThan(0.65).and(rim.lessThan(0.88)).and(hemPattern);
    const border = braid.max(reach.sub(0.158).abs().lessThan(0.009).select(1, 0));
    const brocade = mix(color(0x123865), color(0x671323), signal.y);
    const inlay = mix(brocade, threadColor, device.select(1, 0));
    const highlight = mix(color(0xffbd58), color(0x92ddff), cut.w.greaterThan(1).select(1, 0));
    const embroidery = mix(
      mix(paint.rgb, inlay, band.select(1, 0)),
      threadColor,
      mark.max(edging.select(1, 0)),
    );
    const weave = mix(embroidery, color(0xe9bd79), border).mul(
      folds.mul(0.25).add(0.8),
      wind.add(0.93),
    );
    const field = mix(color(0x07336c), color(0xa51626), signal.y).mul(folds.mul(0.16).add(0.94));
    const stamp = mix(
      field,
      threadColor,
      smoothstep(0.11, 0.65, mark).max(
        edging.select(smoothstep(0.84, 1, signal.w).oneMinus().mul(0.74), 0),
      ),
    );
    const dyed = mix(weave, stamp, survey).mul(smoothstep(0, 0.09, blaze).max(stitch));
    const thread = stitch.mul(smoothstep(0.09, 0.38, signal.z));
    fabric.colorNode = dyed;
    fabric.emissiveNode = dyed
      .mul(signal.w.mul(0.91).add(0.31))
      .add(
        color(0xff6d21).mul(ember.mul(1.8)),
        color(0xffbc64).mul(thread.mul(1.35)),
        highlight.mul(cut.w.clamp(), border, 1.6),
      );
    fabric.opacityNode = paint.a.mul(silk.max(stitch), smoothstep(0, 0.003, edge));
    this.silk = new InstancedMesh(cloth, fabric, 128);
    this.crown.frustumCulled = this.silk.frustumCulled = this.mast.frustumCulled = false;
    ctx.scene.add(this.mast, this.crown, this.silk);
  }
  carry(pick: Silk) {
    return this.adjustment.get(pick);
  }
  remember(person: Colours, foot: Vector3) {
    this.pennons.remember(person, foot);
  }
  pick(left: number, top: number) {
    return (
      this.pennons.pick(left, top) ??
      this.pointer.find(this.ctx, left, top, this.silk, this.picks, this.clock.value)
    );
  }
  begin(time: number) {
    this.pennons.begin();
    this.response = 1 - Math.exp(-Math.max(0, time - this.clock.value) * 14);
    this.clock.value = time;
    this.focal = this.ctx.canvas.clientHeight * this.ctx.camera.projectionMatrix.elements[5] * 0.5;
    this.ctx.camera.getWorldDirection(this.sight).negate();
    this.crown.count = this.mast.count = this.silk.count = 0;
  }
  add(
    center: Vector3,
    seed: number,
    unit: Squad,
    burn = 0,
    pick?: Silk,
    state = 0,
    dip = 0,
    stature = 1,
    pressure = 0,
    release = 0,
    officer?: Colours,
  ) {
    const slot = this.silk.count;
    if (slot >= 128) return;
    const dummy = this.dummy;
    this.officers[slot] = officer;
    const { camera } = this.ctx;
    // The follow camera also uses table mode. Scale both cloth and pole by range.
    const altitude = this.ctx.mode === 'ground' ? 0 : camera.position.y - center.y;
    const table = Math.max(0, Math.min(1, (altitude - 18) / 64));
    const horse = mounted(unit.kind),
      bow = ranged(unit.kind);
    const real = (horse ? 1.09 : 0.97) + 0.05 * Math.sin(seed * 8);
    const distance = center.distanceTo(camera.position);
    const furl = pressure * Math.min(1, Math.max(0, (30 - distance) / 15));
    this.pressure[slot] = furl;
    this.herald.setX(slot, die(unit.kind));
    const strategy = Math.max(0, Math.min(1, (altitude - 9) / 28));
    const across = Math.max(0, Math.min(1, (distance - 64) / 64));
    const lift = across * (1 - table) * (horse ? 0.43 : 0.29);
    const size =
      (0.54 + 0.46 * MathUtils.smoothstep(distance, 28, 55)) *
      Math.max(
        real + lift + strategy * (horse ? 0.34 : 0.41),
        (table * (horse ? 5.25 : 5.8) * distance) / this.focal,
      ) * (unit.caution === -1 && pick ? 1.06 + 0.55 * strategy : 1);
    const wind = -2.39 + Math.sin(seed) * 0.115;
    const turn = Math.atan2(this.sight.x, this.sight.z) - wind;
    const face = Math.atan2(Math.sin(turn * 2), Math.cos(turn * 2)) / 2;
    dummy.position.copy(center);
    const tilt =
      0.02 * Math.sin(this.clock.value * 2 + seed) + dip * 1.24 + (officer?.loose ? 0.18 : 0);
    const fall = Math.min(1, burn * 1.85) ** 2 * -1.545;
    dummy.rotation.set(
      0,
      wind + face * (0.38 + 0.62 * Math.max(table, Math.sqrt(strategy) * 0.86)),
      tilt + fall,
      'YXZ',
    );
    dummy.scale.setScalar(size);
    if (pick) {
      dummy.position.y += 1.21 * stature;
      dummy.translateY(-1.21 * stature);
    }
    dummy.updateMatrix();
    if (!pick) this.eye.set(0, 6.39, 0).applyMatrix4(dummy.matrix);
    const pole = (this.poles[slot] = unit.side === 'enemy' ? this.crown : this.mast);
    this.indices[slot] = pole.count;
    pole.setMatrixAt(pole.count++, dummy.matrix);
    dummy.rotation.z = tilt + Math.max(-0.19, fall);
    const freed = Math.min(1, Math.max(0, (burn - 0.19) * 4.6));
    dummy.position.y += freed * freed * (3 - 2 * freed) * 2.64;
    dummy.translateY(4.68 * size);
    dummy.rotateX(-Math.asin(this.sight.y) * Math.sign(Math.cos(turn)) * table);
    dummy.scale.y *= (horse ? 0.96 : bow ? 0.6 + table * 0.3 : 1.21) * (1 - furl * 0.31);
    dummy.scale.x *=
      (1 - table * (horse ? 0.24 : 0.1)) * (1 - dip * (0.53 - release * 0.37)) * (1 - furl * 0.28);
    dummy.translateY(-4.68 * dummy.scale.y);
    dummy.updateMatrix();
    const axis = dummy.matrix.elements;
    this.span.setXYZW(slot, axis[0], axis[1], axis[2], 0);
    this.picks[slot] = pick;
    if (pick) {
      this.grips[slot] = (1.21 * stature) / size;
      pick[0].set(1.34, 4.68, 0).applyMatrix4(dummy.matrix);
      const reach = 0.376;
      const phase = reach * 11 - this.clock.value * 5.4 + (seed % 31) + 0.965;
      const snap = Math.sin(phase * 2.6 - this.clock.value * 4.4) * reach ** 3 * 0.125;
      const billow =
        (Math.sin(phase) * 0.215 +
          Math.sin(phase * 2.13) * 0.054 +
          Math.sin(phase * 0.41) * 0.208) *
          Math.sqrt(reach) +
        snap;
      pick[0].x -= billow * 0.54;
      pick[0].y +=
        snap - reach * (0.41 - Math.sin(phase) * 0.17 - Math.cos(phase * 1.4 + 1.05) * 0.056);
      pick[0].z += billow;
      const sun = this.projected[slot].copy(pick[0]).applyMatrix4(camera.matrixWorldInverse);
      this.extents[slot] = (size * this.focal) / Math.max(1, -sun.z);
      sun.applyMatrix4(camera.projectionMatrix);
      const fly = horse ? 4.32 : bow ? 3.26 : 2.88;
      pick[1].set(fly, 5.21, 0).applyMatrix4(dummy.matrix);
      pick[2].set(fly, 3.68, 0).applyMatrix4(dummy.matrix);
    }
    this.silk.setMatrixAt(this.silk.count++, dummy.matrix);
    const small = Math.max(0, Math.min(0.84, (distance - 17) / 49)) * (dip ? 1 - 0.31 * dip : 1);
    this.signal.setXYZW(
      slot,
      seed % 31,
      Number(unit.side === 'enemy'),
      burn,
      Math.max(table, small),
    );
    this.cut.setXYZW(
      slot,
      unit.kind === 'moth' ? -1 : Number(horse),
      Number(bow),
      unit.army,
      state,
    );
    return dummy.matrix;
  }
  finish(sight: FieldSight) {
    const { camera } = this.ctx;
    const half = this.ctx.canvas.clientHeight / 2;
    this.across.setFromMatrixColumn(camera.matrixWorld, 0);
    for (let slot = 0; slot < this.silk.count; slot++) {
      const pick = this.picks[slot];
      if (!pick) continue;
      const prior = this.adjustment.get(pick);
      this.shifts[slot]
        .set(prior?.lean ?? 0, prior?.lift ?? 0, prior?.step ?? 0)
        .multiplyScalar(1 - this.response * 0.34);
    }
    for (let pass = 0; pass < 3; pass++)
      for (let slot = 0; slot < this.silk.count; slot++) {
        if (!this.picks[slot]) continue;
        const sun = this.projected[slot],
          shift = this.shifts[slot],
          size = this.extents[slot];
        for (let other = 0; other < slot; other++) {
          if (!this.picks[other]) continue;
          const neighbor = this.projected[other],
            delta = this.shifts[other],
            scale = this.extents[other];
          const extent = (size + scale) * 0.5;
          const dx =
            ((sun.x - neighbor.x) * half * camera.aspect + shift.x * size - delta.x * scale) /
            extent;
          if (Math.abs(dx) > 2.91) continue;
          const dy = ((sun.y - neighbor.y) * half + shift.y * size - delta.y * scale) / extent;
          const overlap = 3.04 - Math.hypot(dx * 1.09, dy);
          if (overlap <= 0) continue;
          const up = dy >= 0 ? shift : delta,
            down = dy >= 0 ? delta : shift;
          const sideways = Math.min(0.74, Math.abs(dx) * 0.46);
          const splay = Math.sign(dx || 1) * sideways * overlap * 0.5;
          shift.x = Math.max(-1.64, Math.min(1.64, shift.x + splay));
          delta.x = Math.max(-1.64, Math.min(1.64, delta.x - splay));
          up.y = Math.min(2.48, up.y + overlap * (0.85 - sideways * 0.72));
          down.y = Math.max(-0.54, down.y - overlap * 0.15);
          down.z = Math.min(1, down.z + overlap);
        }
      }
    for (let slot = 0; slot < this.silk.count; slot++) {
      const pick = this.picks[slot];
      if (!pick) continue;
      const { x: lean, y: lift, z: step } = this.shifts[slot];
      let carry = this.adjustment.get(pick);
      if (!carry) this.adjustment.set(pick, (carry = { lift, step, lean }));
      const response = Math.min(
        1,
        this.response * (Math.abs(lift - carry.lift) > 0.5 ? 4.6 : 3.35),
      );
      carry.lift += (lift - carry.lift) * response;
      carry.step += (step - carry.step) * response;
      carry.lean += (lean - carry.lean) * response;
      if (Math.abs(carry.lift) + Math.abs(carry.lean) < 0.001) continue;
      const pole = this.poles[slot].instanceMatrix.array;
      const base = this.indices[slot] * 16;
      const axis = this.silk.instanceMatrix.array;
      const offset = slot * 16;
      const length = Math.hypot(pole[base + 4], pole[base + 5], pole[base + 6]);
      const rise = this.tip
        .setFromMatrixColumn(camera.matrixWorld, 1)
        .multiplyScalar(carry.lift * length)
        .addScaledVector(this.across, carry.lean * length);
      const lever = 4.68 - this.grips[slot];
      for (let component = 0; component < 3; component++) {
        const shift = rise.getComponent(component);
        pole[base + 4 + component] += shift / lever;
        pole[base + 12 + component] -= shift * (4.68 / lever - 1);
        axis[offset + 12 + component] += shift;
      }
      for (const point of pick) point.add(rise);
    }
    for (let slot = 0; slot < this.silk.count; slot++) {
      const pick = this.picks[slot];
      if (pick) this.projected[slot].copy(pick[0]).project(camera);
    }
    for (let slot = 0; slot < this.silk.count; slot++) {
      const pick = this.picks[slot];
      if (!pick) continue;
      const sun = this.projected[slot];
      const tip = this.tip.lerpVectors(pick[1], pick[2], 0.5).project(camera);
      const span = tip.x - sun.x;
      if (Math.abs(span) < 0.0001) continue;
      const fork = this.cut.getX(slot) > 0;
      const height = Math.abs(span) * camera.aspect * (fork ? 0.87 : 1.27);
      let furl = 1 - this.pressure[slot] * 0.84;
      for (let other = 0; other < this.silk.count; other++) {
        if (slot === other || !this.picks[other]) continue;
        const neighbor = this.projected[other];
        const along = (neighbor.x - sun.x) / span;
        if (along <= 0 || along > 1.65) continue;
        const gap = Math.abs(neighbor.y - sun.y - along * (tip.y - sun.y));
        if (gap < height) {
          const fold = fork ? along * 0.68 - 0.41 : along * 0.55 - 0.19;
          furl = Math.min(furl, Math.max(0.14, fold, (gap / height) ** 3));
        }
      }
      if (furl === 1) continue;
      const axis = this.silk.instanceMatrix.array;
      const offset = slot * 16;
      this.tip.fromArray(axis, offset).multiplyScalar(furl - 1);
      const fly = this.cut.getX(slot) > 0 ? 4.32 : this.cut.getY(slot) ? 3.26 : 2.88;
      pick[1].addScaledVector(this.tip, fly - 1.8921);
      pick[2].addScaledVector(this.tip, fly - 1.8921);
      this.span.setW(slot, 1 - furl);
    }
    for (let slot = 0; slot < this.silk.count; slot++) {
      const officer = this.officers[slot],
        pick = this.picks[slot];
      if (!officer || !pick) continue;
      this.poles[slot].getMatrixAt(this.indices[slot], this.staff);
      this.pennons.add(
        pick,
        officer,
        this.staff,
        this.poles[slot] === this.crown,
        this.clock.value,
      );
    }
    this.pennons.rest(sight);
    this.pennons.finish();
    this.crown.instanceMatrix.needsUpdate =
      this.mast.instanceMatrix.needsUpdate =
      this.silk.instanceMatrix.needsUpdate =
      this.signal.needsUpdate =
      this.cut.needsUpdate =
      this.herald.needsUpdate =
      this.span.needsUpdate =
        true;
  }
}
