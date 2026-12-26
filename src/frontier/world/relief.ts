import { unit } from '../world/scale';
import {
  MathUtils,
  Vector2,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TextureLoader,
} from 'three/webgpu';
import type { FrontierContext } from '../types';
import aerial from '../../../docs/island.webp';
import { positionWorld, smoothstep, texture as sample, uniform } from 'three/tsl';
import { paint } from './paint';

// Start decoding while the street assets load. A slow connection must not block play.
export function loadAerial() {
  return new TextureLoader().loadAsync(aerial).catch(() => null);
}

// The distant terrain uses the same survey and elevation samples as the walkable tiles.
export function relief(ctx: FrontierContext, texture: ReturnType<typeof loadAerial>) {
  const { camera, scene } = ctx;
  const field = ctx.terrain.island!;
  const cols = 420,
    rows = 240;
  const geo = new PlaneGeometry(1120 / unit, 640 / unit, cols, rows).rotateX(-Math.PI / 2);
  geo.translate(14 / unit, 0, -43 / unit);
  const pos = geo.attributes.position;
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    fog: false,
  });
  // Keep live streets in the middle until the survey fills the frame.
  const focus = uniform(new Vector2());
  const blend = uniform(0);
  const edge = smoothstep(370, 680, positionWorld.xz.distance(focus));
  material.opacityNode = edge.max(blend);
  const land = new Mesh(geo, material);
  land.renderOrder = 100000;
  land.layers.set(1);
  land.frustumCulled = false;
  land.visible = false;
  scene.add(land);
  void texture.then((map) => {
    if (!map) return;
    map.colorSpace = SRGBColorSpace;
    material.map = map;
    const grain = paint.sample(positionWorld.xz.mul(0.003)).b;
    material.colorNode = sample(map).rgb.mul(grain.sub(0.5).mul(0.29).add(1));
  });

  let warmed = false;
  ctx.frame(() => {
    if (!material.map) return;
    if (!warmed) {
      // Compile both the mixed street/relief pass and the isolated far pass.
      // The normal draw restores the displayed view in the same frame.
      const saved = camera.clone();
      try {
        land.visible = true;
        camera.position.set(ctx.commander.position.x, 430, ctx.commander.position.z);
        camera.rotation.set(-Math.PI * 0.43, 0, 0);
        camera.layers.enable(1);
        blend.value = 0.5;
        ctx.renderer.render(scene, camera);
        camera.layers.set(1);
        blend.value = 1;
        ctx.renderer.render(scene, camera);
      } finally {
        camera.copy(saved);
        land.visible = false;
      }
      warmed = true;
    }
    if (field.local) return;
    const center = field.view ?? ctx.commander.position;
    focus.value.set(center.x, center.z);
    blend.value = MathUtils.smoothstep(field.altitude, 445, 1050);
    land.visible = field.altitude > Math.min(225, 380 / camera.aspect);
    if (land.visible) camera.layers.enable(1);
    else camera.layers.disable(1);
    if (blend.value === 1 && !field.uploading) camera.layers.disable(0);
    else camera.layers.enable(0);
    if (field.overviewReady) return;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i);
      const col = i % (cols + 1),
        row = Math.floor(i / (cols + 1));
      pos.setXYZ(
        i,
        x + (col === 0 ? -50000 : col === cols ? 50000 : 0),
        Math.max(0, ctx.terrain.heightAt(x, z)),
        z + (row === 0 ? -50000 : row === rows ? 50000 : 0),
      );
    }
    pos.needsUpdate = true;
    field.overviewReady = true;
  });
}
