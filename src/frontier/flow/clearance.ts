import { InstancedMesh, MathUtils, Matrix4, Vector3 } from 'three/webgpu';
import { mills } from '../../sim/year';
import type { FrontierContext } from '../types';

type World = { fadeAround(point: Vector3 | null, radius?: number): void };

export function clearance(ctx: FrontierContext) {
  let world: World | undefined;
  ctx.on('world-api', (api) => {
    world = api as World;
  });
  ctx.emit('world-api-request');

  const obstacles: { x: number; z: number; height: number; radius: number }[] = [];
  for (const site of [...ctx.sim.year.seats, ...ctx.sim.year.villages!, ...Object.values(mills)]) {
    const { x, y, z } = ctx.toWorld(site);
    const [radius, height] = 'oath' in site ? [14, 37] : 'owner' in site ? [20, 14] : [11, 22];
    obstacles.push({ x, z, height: y + height, radius });
  }
  const matrix = new Matrix4();
  const root = new Vector3();
  const scale = new Vector3();
  if (!world)
    ctx.scene.traverse((mesh) => {
      if (!(mesh instanceof InstancedMesh) || !mesh.material.alphaTest || !mesh.castShadow) return;
      for (let index = 0; index < mesh.count; index++) {
        mesh.getMatrixAt(index, matrix);
        root.setFromMatrixPosition(matrix);
        scale.setFromMatrixScale(matrix);
        if (scale.y < 4) continue;
        obstacles.push({
          x: root.x,
          z: root.z,
          height: root.y + scale.y + 1,
          radius: scale.x * 0.34 + 1,
        });
      }
    });

  const { smoothstep } = MathUtils;
  const farBank = new Vector3();
  let lift = 0;
  let priorX = NaN,
    priorZ = NaN;
  return (focus?: Vector3, following = false, exploring = false, player = false, dt = 1 / 60) => {
    world?.fadeAround(null);
    if (!focus) {
      priorX = priorZ = NaN;
      return 0;
    }
    const eye = ctx.camera.position;
    const { x, y, z } = eye;
    const required = (ctx.terrain.solids?.cameraFloor?.(x, z, y) ?? y) - y;
    // Island follow already shortens the boom against precise roofs. Applying
    // the wider lens margin along that same line lifts the camera beside walls.
    let ahead = 0;
    if (player && following && !ctx.terrain.island && ctx.terrain.solids && y - focus.y < 36) {
      for (const t of [0.2, 0.4, 0.6, 0.75]) {
        const sample = farBank.copy(eye).lerp(focus, t);
        const floor = ctx.terrain.solids.cameraFloor(sample.x, sample.z, sample.y);
        ahead = Math.max(ahead, Math.min(8, (floor - sample.y) / (1 - t)));
      }
    }
    const tracking = player && following && ctx.terrain.island && ctx.terrain.solids;
    if (tracking && dt > 0 && dt <= 0.1 && y - focus.y < 32) {
      // Follow the actual eye movement, including the sideways sweep of a turn.
      // Start rising before hitting the roof margin. Never predict across a cut.
      const dx = x - priorX,
        dz = z - priorZ;
      const travel = Math.hypot(dx, dz);
      if (travel > 0 && travel < dt * 50) {
        const scale = Math.min(0.125 / dt, 2.5 / travel);
        ahead = tracking.cameraFloor(x + dx * scale, z + dz * scale, y) - y;
      }
    }
    priorX = tracking ? x : NaN;
    priorZ = tracking ? z : NaN;
    lift = Math.max(
      required,
      MathUtils.damp(lift, Math.max(required, ahead), tracking && ahead > lift ? 12 : 6, dt),
    );
    eye.y += lift;
    if (player && following) return lift;
    const east = Math.abs(x);
    const north = Math.abs(z);
    const terrace = ctx.terrain.heightAt(Math.sign(x) * 250, 0);
    const gate = smoothstep(east, 240, 248) * (1 - smoothstep(north, 38, 51));
    const tower = smoothstep(east, 253, 269) * (1 - smoothstep(north, 39, 58));
    eye.y = Math.max(eye.y, (terrace + 31) * gate, (terrace + 61) * tower);
    if (eye.y < 80) {
      const dx = focus.x - x;
      const dz = focus.z - z;
      const length = Math.max(1, dx * dx + dz * dz);
      let occluded = false;
      for (const obstacle of obstacles) {
        const { radius, height } = obstacle;
        const east = obstacle.x - x;
        const south = obstacle.z - z;
        const distance = Math.hypot(east, south);
        const weight = 1 - smoothstep(distance, radius, radius + 19);
        eye.y = Math.max(eye.y, y + (height + 2 - y) * weight);
        const along = (east * dx + south * dz) / length;
        if (along <= 0 || along >= 1) continue;
        const side = Math.hypot(east - dx * along, south - dz * along);
        const shoulder =
          (1 - smoothstep(side, radius * 0.45, radius + 5)) *
          (1 - smoothstep(along, 0.48, 0.93)) *
          smoothstep(along, 0, 0.18);
        const rise = (height - focus.y * along) / (1 - along) - y;
        eye.y = Math.max(eye.y, y + shoulder * Math.min(26, rise));
        if (following && side < radius * 0.66 && rise > eye.y - y && length < 10000)
          occluded = true;
      }
      if (following) world?.fadeAround(focus, exploring ? 16 : occluded ? 9 : 6);
      if (exploring && following) {
        const reach = 14 / Math.sqrt(length);
        world?.fadeAround(farBank.set(focus.x + dx * reach, focus.y, focus.z + dz * reach), 15);
      }
    }
    return eye.y - y;
  };
}
