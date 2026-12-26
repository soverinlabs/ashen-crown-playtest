import {
  CanvasTexture,
  DirectionalLight,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Vector3,
} from 'three/webgpu';
import {
  attribute,
  cameraWorldMatrix,
  mix,
  positionGeometry,
  smoothstep,
  texture,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import type { FrontierContext } from '../types';
import type { Point } from './camera';

function ash() {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 128;
  const brush = sheet.getContext('2d')!;
  for (let puff = 1; puff <= 130; puff++) {
    const angle = puff * 2.4;
    const spread = 39 * Math.sqrt(puff / 130);
    const east = 64 + spread * Math.cos(angle);
    const north = 64 + spread * Math.sin(angle);
    const smoke = brush.createRadialGradient(east, north, 0, east, north, 25 - spread * 0.46);
    smoke.addColorStop(0, '#ffffff54');
    smoke.addColorStop(1, '#ffffff00');
    brush.fillStyle = smoke;
    brush.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(sheet);
}

export function signal(ctx: FrontierContext, village: Point, height = 4) {
  const quad = new PlaneGeometry();
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', quad.attributes.position);
  geometry.setAttribute('uv', quad.attributes.uv);
  geometry.setIndex(quad.index);
  geometry.instanceCount = 48;
  const phases = Float32Array.from(
    { length: geometry.instanceCount },
    (_, index) => index / geometry.instanceCount,
  );
  geometry.setAttribute('phase', new InstancedBufferAttribute(phases, 1));
  const time = uniform(0);
  const heat = uniform(0);
  const source = uniform(ctx.toWorld(village, height));
  const sun = ctx.scene.children.find((node) => node instanceof DirectionalLight);
  const sunward = uniform(new Vector3(1, 0.2, -0.23));
  const phase = attribute<'float'>('phase', 'float');
  const age = phase.add(time.mul(0.067)).fract();
  const whirl = phase.mul(38).add(time.mul(0.9));
  const curl = age.mul(whirl.sin().mul(3).add(whirl.mul(0.41).sin().mul(4)));
  const lift = age.mul(52).add(heat.mul(age, 10));
  const bend = age.pow2().mul(21).add(heat.mul(22, age.pow2()));
  const width = age.mul(24).add(5).mul(whirl.cos().mul(0.22).add(1));
  const billboard = cameraWorldMatrix.mul(vec4(positionGeometry.xy, 0, 0)).xyz;
  const smoke = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  smoke.positionNode = source.add(
    vec3(curl, lift, curl.mul(0.8)),
    sunward.mul(bend),
    billboard.mul(width),
  );
  smoke.colorNode = mix(vec3(0.033, 0.027, 0.025), vec3(0.123, 0.118, 0.11), age);
  smoke.opacityNode = texture(ash()).a.mul(
    0.37,
    smoothstep(0, 0.16, age),
    age.oneMinus(),
    heat.oneMinus(),
  );
  const column = new Mesh(geometry, smoke);
  column.frustumCulled = false;
  ctx.scene.add(column);
  return (claimed: boolean, dt: number) => {
    time.value = ctx.time;
    if (sun) sunward.value.copy(sun.position).normalize();
    heat.value = Math.max(0, Math.min(1, heat.value + (claimed ? dt : -dt) / 9));
    column.visible = heat.value < 1;
  };
}
