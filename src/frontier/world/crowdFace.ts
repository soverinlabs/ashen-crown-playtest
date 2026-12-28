import { BufferGeometry, Float32BufferAttribute, MathUtils, Mesh, type Scene } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { streetFaces } from './faces';

// Sample the portrait once, keeping the whole civilian crowd in a single draw.
export function crowdFace(scene: Scene) {
  const parts: BufferGeometry[] = [];
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  canvas.width = canvas.height = 256;
  streetFaces(scene)?.marcus?.traverse((node) => {
    if (!(node instanceof Mesh) || !['skin', 'eyes', 'brows'].includes(node.material.name)) return;
    const source = node.geometry;
    const image = node.material.map?.image;
    if (!image || !source.index) return;
    ctx.clearRect(0, 0, 256, 256);
    ctx.drawImage(image, 0, 0, 256, 256);
    const tex = ctx.getImageData(0, 0, 256, 256).data;
    const { position: p, uv } = source.attributes;
    const skin = node.material.name === 'skin';
    const brows = node.material.name === 'brows';
    const { smoothstep } = MathUtils;
    const g = new BufferGeometry();
    const colors = new Float32BufferAttribute(new Float32Array(p.count * 3), 3);
    const zones = new Float32BufferAttribute(new Float32Array(p.count * 3), 3);
    for (let i = 0; i < p.count; i++) {
      const x = Math.min(255, Math.max(0, Math.floor(uv.getX(i) * 256)));
      const y = Math.min(255, Math.max(0, Math.floor(uv.getY(i) * 256)));
      const k = (y * 256 + x) * 4;
      // Fade the outer tips and soften the inner edge of each arch.
      // Vertex colour keeps the transparent hair texture out of the crowd draw.
      if (brows) {
        const x = Math.abs(p.getX(i));
        const arch = smoothstep(x, 0.12, 0.22) * (1 - smoothstep(x, 0.41, 0.58));
        const value = 0.19 - (0.09 + (tex[k + 3] / 255) * 0.075) * arch;
        colors.setXYZ(i, value, value * 0.6, value * 0.41);
        continue;
      }
      const across = Math.abs(p.getX(i));
      const height = p.getY(i);
      const front = skin ? smoothstep(p.getZ(i), -0.14, 0.11) : 0;
      const socket =
        front *
        (1 - smoothstep(Math.abs(across - 0.31), 0.1, 0.24)) *
        (1 - smoothstep(Math.abs(height), 0.028, 0.18));
      const mouth =
        front *
        (1 - smoothstep(across, 0.19, 0.325)) *
        (1 - smoothstep(Math.abs(height + 0.77), 0.018, 0.079));
      const cheek =
        front *
        (1 - smoothstep(Math.abs(across - 0.41), 0.04, 0.27)) *
        (1 - smoothstep(Math.abs(height + 0.28), 0.06, 0.27));
      const lowerLip = mouth * smoothstep(-height, 0.768, 0.806);
      const seam = mouth * (1 - smoothstep(Math.abs(height + 0.77), 0.003, 0.022));
      // The jaw casts a narrow band onto the neck. Keep it in bind space
      // so it follows each glance without allocating another shadow caster.
      const jaw = skin
        ? smoothstep(-height, 0.84, 1.15) * (1 - smoothstep(p.getZ(i), -0.12, 0.19))
        : 0;
      const lid = skin ? 0 : smoothstep(height, -0.03, 0.058);
      const shade =
        1 - 0.37 * socket - 0.19 * mouth - 0.38 * seam + 0.14 * lowerLip - 0.26 * jaw - 0.29 * lid;
      colors.setXYZ(
        i,
        (tex[k] / 255) ** 2.2 * (shade + 0.09 * cheek),
        (tex[k + 1] / 255) ** 2.2 * (shade - 0.18 * mouth - 0.12 * cheek),
        (tex[k + 2] / 255) ** 2.2 * (shade - 0.13 * mouth - 0.07 * cheek),
      );
      zones.setY(i, Number(skin));
    }
    g.setIndex(source.index);
    g.setAttribute('position', p.clone());
    g.setAttribute('normal', source.attributes.normal.clone());
    g.setAttribute('color', colors);
    g.setAttribute('tailoring', zones);
    g.scale(0.13, 0.117, 0.13);
    g.translate(0, 1.502, 0.104);
    parts.push(g);
  });
  if (parts.length >= 2) return mergeGeometries(parts);
}
