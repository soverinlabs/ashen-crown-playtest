import { Matrix4, Mesh, Vector3, type Material } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Terrain } from '../types';
import { flourSack, wagon } from './handcart';
import { Carving, dice } from './paint';
import { windmills } from './valley';

function millLoad() {
  const b = new Carving(),
    rand = dice(517);
  for (const side of [-1, 1]) {
    b.block(0x403934, side * 0.42, 0.05, 0, 0.137, 0.186, 0.156);
    // Oak props under the shafts keep a laden cart upright when unattended.
    b.block(0x693c20, side * 0.42, -0.19, 0.92, 0.078, 0.605, 0.087);
    b.block(0x3f3330, side * 0.42, -0.47, 0.92, 0.09, 0.06, 0.104);
    b.beam(0x996039, [side * 0.42, -0.32, 0.92], [side * 0.42, 0.109, 0.6], 0.055);
    for (let i = 0; i < 3; i++) {
      for (const end of [-1, 1])
        b.block(0xaf8d52, side * 0.566, 0.3 + 0.19 * i, end * 0.62, 0.014, 0.036, 0.035);
    }
    for (const z of [-0.413, 0, 0.413]) {
      const x = side * 0.222,
        h = 1.04 + rand() * 0.17,
        lean = (rand() - 0.5) * 0.096;
      flourSack(b, x, z, h, lean);
    }
  }
  // Echo the mill's blue and gold wheat sign on the tailboard.
  b.block(0x15477e, 0, 0.5, 0.731, 0.387, 0.513, 0.025);
  b.block(0xf3c35a, 0, 0.48, 0.747, 0.018, 0.388, 0.009);
  for (const side of [-1, 1])
    for (const h of [0.359, 0.453, 0.547]) {
      b.face(
        0xf3c35a,
        [0, h, 0.752],
        [side * 0.105, h + 0.045, 0.752],
        [side * 0.117, h + 0.13, 0.752],
        [side * 0.031, h + 0.084, 0.752],
      );
    }
  return b.mesh().geometry;
}

export function millCart(terrain: Terrain, material: Material) {
  const mill = windmills[0],
    yaw = 0.64 * Math.PI,
    s = Math.sin(yaw),
    c = Math.cos(yaw);
  // Beside the doorway sacks, outside the straight mounted approach.
  const x = mill.x + 2.85 * c - 6.35 * s,
    z = mill.z + 2.85 * s + 6.35 * c;
  const floor = (u: number, v: number) => terrain.heightAt(x + c * u - s * v, z + s * u + c * v);
  const right = new Vector3(c, (floor(0.65, 0) - floor(-0.65, 0)) / 1.3, s).normalize();
  const forward = new Vector3(-s, (floor(0, 0.92) - floor(0, 0)) / 0.92, c);
  const up = new Vector3().crossVectors(forward, right).normalize();
  forward.crossVectors(right, up);
  const { body } = wagon(true);
  // Parked wheels have no rolling transform. Combine the cart and load for one draw.
  const parts = [body.geometry, millLoad()];
  for (const child of body.children) if (child instanceof Mesh) parts.push(child.geometry);
  const cart = new Mesh(mergeGeometries(parts), material);
  cart.name = 'MillGrainCart';
  cart.position.set(x, floor(0, 0), z).addScaledVector(up, 0.5);
  cart.setRotationFromMatrix(new Matrix4().makeBasis(right, up, forward));
  cart.castShadow = cart.receiveShadow = true;
  const solid = (u: number, a: number, b: number, r: number, height: number) => {
    const p = cart.localToWorld(new Vector3(u, 0, a)),
      q = cart.localToWorld(new Vector3(u, 0, b));
    terrain.solids?.add('crate', p.x, p.z, r, height, q.x, q.z);
  };
  solid(0, -0.24, 0.24, 0.57, 1.74);
  for (const side of [-1, 1]) {
    solid(0.65 * side, -0.41, 0.41, 0.096, 1.03);
    solid(0.42 * side, -0.67, 0.67, 0.138, 1.32);
    solid(0.42 * side, 0.67, 1.48, 0.072, 0.84);
  }
  return cart;
}
