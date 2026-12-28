import { MathUtils, type Vector3 } from 'three/webgpu';

// A cycle is one return of the same hoof. Keep phase continuous when changing
// pace or backing up. The clip called "canter" contains two diagonal beats.
export class MareGait {
  phase = 0;
  stride = 0;
  trot = 0;
  weight = 0;
  turn = 0;
  bend = 0;
  forward = 1;

  advance(dt: number, speed: number, reverse: boolean, yawRate: number) {
    // Neck flex follows the rein while the body catches up. Angular rate
    // stays signed in reverse and a paused frame cannot advance the bend.
    const flex = MathUtils.clamp(yawRate * 0.155, -0.29, 0.29);
    this.bend = MathUtils.damp(this.bend, flex, 7, dt);
    const pace = Math.max(speed, Math.min(1.45, Math.abs(yawRate) * 0.86));
    this.forward = pace ? speed / pace : 0;
    speed = pace;
    this.turn = MathUtils.clamp((reverse ? -yawRate : yawRate) / Math.max(speed, 0.01), -1.4, 1.4);
    this.trot = MathUtils.smoothstep(speed, 2.15, 3.6);
    this.stride =
      MathUtils.lerp(1.48, 2.47, this.trot) + MathUtils.smoothstep(speed, 3.6, 8) * 1.14;
    const cycles = dt * Math.min(speed / this.stride, 2.25);
    this.phase = (this.phase + (reverse ? -cycles : cycles) + 1) % 1;
    this.weight = MathUtils.smoothstep(speed, 0, 1.35) * (1 - MathUtils.smoothstep(speed, 8, 13));
    return pace;
  }

  // In body space a supporting hoof travels backwards by exactly the distance
  // the rider covers. During recovery it lifts and swings past the planted leg.
  place(local: Vector3, front: boolean, left: boolean) {
    const center = MathUtils.lerp(front ? 0.06 : -0.19, front ? -0.03 : -0.53, this.trot);
    const cycle = (this.phase - center + (left ? 1.5 : 1)) % 1;
    const stance = MathUtils.lerp(0.55, 0.7 / this.stride, this.trot);
    const swing = (1 - stance) / 2;
    const u =
      MathUtils.smoothstep(cycle, 1 - swing, 1 + swing) +
      MathUtils.smoothstep(cycle, -swing, swing) -
      1;
    const lift = Math.max(0, (Math.abs(cycle - 0.5) - stance * 0.5) / swing);
    const height = Math.sin((lift * Math.PI) / 2) ** 2;
    const travel = (0.5 - cycle + u) * this.stride;
    const angle = travel * this.turn;
    const x = (left ? 1 : -1) * (front ? 0.19 : 0.225);
    const z = front ? 0.61 : -0.64;
    // The saddle travels along an arc when steering. Translate each hoof by
    // that same arc in body space or a planted hoof skates sideways on turns.
    const sin = Math.sin(angle),
      cos = Math.cos(angle);
    const curved = Math.abs(this.turn) > 1e-6;
    const dx = curved ? (this.forward * (1 - cos)) / this.turn : 0;
    const dz = curved ? (this.forward * sin) / this.turn : travel * this.forward;
    local.x = MathUtils.lerp(local.x, x * cos + z * sin + dx, this.weight);
    local.z = MathUtils.lerp(local.z, z * cos - x * sin + dz, this.weight);
    return height * (0.145 + this.trot * 0.105);
  }
}
