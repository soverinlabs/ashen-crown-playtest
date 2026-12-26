import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Mesh,
  MeshBasicNodeMaterial,
  type Vector3,
} from 'three/webgpu';
import { attribute, smoothstep, texture } from 'three/tsl';
import type { FrontierContext } from '../types';
import { sunward } from '../world/light';

function silhouettes() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 512;
  const ink = canvas.getContext('2d')!;
  ink.filter = 'blur(3px)';
  ink.fillStyle = 'white';
  ink.fill(
    new Path2D(
      'M76 509L67 407 77 316 41 326 55 255 32 172 52 94 98 81 93 40 116 16 150 19 163 54 156 82 201 107 221 194 191 219 178 165 185 258 209 330 175 318 181 398 178 506 145 502 145 424 124 326 106 422 105 508Z',
    ),
  );
  ink.translate(256, 0);
  ink.fill(
    new Path2D(
      'M37 507L49 395 38 320Q18 295 37 239L18 350 14 275Q9 191 88 196L84 111 103 81 98 34 120 18 139 26 141 72 172 121 171 156 190 87 198 113 213 102 213 128 239 185 231 204 192 179 191 276 182 315 209 387 213 500 193 507 189 394 159 342 154 428 141 497 123 488 138 390 136 321 91 315 103 419 89 503 71 500 85 408 65 342 57 506Z',
    ),
  );
  ink.translate(256, 0);
  ink.filter = 'blur(1.6px)';
  ink.fill(
    new Path2D(
      'M49 512L51 56 25 19 49 34 61 1 74 34 99 17 71 56 72 101Q112 71 155 97L249 81 187 145 246 171 164 195 225 242Q169 260 131 224L73 212 73 512Z',
    ),
  );
  const map = new CanvasTexture(canvas);
  map.anisotropy = 8;
  return map;
}

export class Shade {
  private shadows: Mesh;
  private geometry = new BufferGeometry();
  private position = new Float32BufferAttribute(new Float32Array(32768 * 3), 3);
  private cloth = new Float32BufferAttribute(new Float32Array(32768 * 3), 3);
  private cursor = 0;
  private angle = 0;
  private east = 0;
  private north = 0;
  private length = 0;
  private floor: FrontierContext['terrain'];

  constructor(ctx: FrontierContext) {
    this.floor = ctx.terrain;
    const material = new MeshBasicNodeMaterial({
      color: 0x0e1120,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
    });
    material.forceSinglePass = true;
    const shape = attribute<'vec3'>('shadowCut', 'vec3');
    const edge = shape.x.mul(3).fract().sub(0.5).abs().max(shape.y.sub(0.5).abs());
    material.opacityNode = texture(silhouettes(), shape.xy).a.mul(
      shape.z,
      smoothstep(0.43, 0.5, edge).oneMinus(),
    );
    this.geometry.setAttribute('position', this.position.setUsage(DynamicDrawUsage));
    this.geometry.setAttribute('shadowCut', this.cloth.setUsage(DynamicDrawUsage));
    const indices = [];
    for (let base = 0; base < this.position.count; base += 4)
      indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    this.geometry.setIndex(indices);
    this.shadows = new Mesh(this.geometry, material);
    this.shadows.frustumCulled = false;
    this.shadows.visible = false;
    ctx.scene.add(this.shadows);
  }

  begin() {
    this.cursor = 0;
    const sun = sunward.value;
    this.angle = Math.atan2(-sun.z, -sun.x);
    this.east = Math.cos(this.angle);
    this.north = Math.sin(this.angle);
    this.length = Math.min(5.5, 1 / Math.max(0.15, sun.y));
  }

  cast(
    root: Vector3,
    kind: number,
    height: number,
    width: number,
    opacity: number,
    crown?: Vector3,
    turn = 0,
  ) {
    let east = this.east,
      north = this.north,
      length = this.length * height;
    const pole = kind === 2;
    if (crown && turn > 0) {
      const dx = crown.x - root.x,
        dz = crown.z - root.z;
      const delta = Math.atan2(dz, dx) - this.angle;
      const angle = this.angle + Math.atan2(Math.sin(delta), Math.cos(delta)) * turn;
      east = Math.cos(angle);
      north = Math.sin(angle);
      length += (Math.hypot(dx, dz) - length) * turn;
    }
    if (Math.abs(root.x) < 23 && Math.abs(Math.abs(root.z) - 70) < 6)
      length = Math.min(length, 3.4);
    const steps = pole
      ? Math.max(5, Math.ceil(length / 2.2))
      : Math.min(3, Math.ceil(length / 3.3));
    if (this.cursor + steps * 4 > this.position.count) return;
    const pin = pole ? 0.238 : 0.5;
    for (let index = 0; index <= steps; index++) {
      const along = index / steps;
      const reach = length * along;
      for (let side = 0; side < 2; side++) {
        const across = (side - pin) * width;
        const x = root.x + east * reach - north * across;
        const z = root.z + north * reach + east * across;
        const vertex = this.cursor + side;
        const y = this.floor.heightAt(x, z) + (pole ? 0.125 : 0.068);
        this.position.setXYZ(vertex, x, y, z);
        this.cloth.setXYZ(
          vertex,
          (kind + 0.005 + side * 0.99) / 3,
          along,
          opacity * (1 - along * (pole ? 0.07 : 0.28)),
        );
        if (index && index < steps) {
          this.position.copyAt(vertex + 2, this.position, vertex);
          this.cloth.copyAt(vertex + 2, this.cloth, vertex);
        }
      }
      this.cursor += index && index < steps ? 4 : 2;
    }
  }

  finish() {
    this.shadows.visible = this.cursor > 0;
    this.geometry.setDrawRange(0, this.cursor * 1.5);
    if (!this.cursor) return;
    for (const buffer of [this.position, this.cloth]) {
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, this.cursor * 3);
      buffer.needsUpdate = true;
    }
  }
}
