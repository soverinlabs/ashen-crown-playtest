import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inside } from './region.js';

// Tie across existing pairs of buildings, never across a doorway at walking height.
// Side lanes dry linen. The two markets fly different colours.
export function clotheslines(scene, plots) {
  const cord = [],
    cloth = [],
    busy = new Set();
  const dye = [0xd8c9b1, 0xb7babc, 0xc38e66, 0x8a99a2, 0xe0d1b4, 0x967268];
  const plain = plots.filter((p) => ['home', 'store', 'inn', 'warehouse'].includes(p.kind));
  for (const a of plain) {
    if (busy.has(a)) continue;
    const b = plain
      .filter(
        (p) =>
          !busy.has(p) &&
          p !== a &&
          ((Math.abs(p.x - a.x) < 2.2 && Math.abs(p.z - a.z) > 7) ||
            (Math.abs(p.z - a.z) < 2.2 && Math.abs(p.x - a.x) > 7)),
      )
      .sort((u, v) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(a.x - v.x, a.z - v.z))[0];
    if (!b) continue;
    const dx = b.x - a.x,
      dz = b.z - a.z,
      length = Math.hypot(dx, dz);
    if (length > 26) continue;
    const x = dx / length,
      z = dz / length;
    const edge = (p) =>
      Math.min(
        p.w / (2 * Math.abs(x * Math.cos(p.yaw) - z * Math.sin(p.yaw))),
        p.d / (2 * Math.abs(z * Math.cos(p.yaw) + x * Math.sin(p.yaw))),
      );
    const start = edge(a) - 0.18,
      span = length - edge(b) - start + 0.18;
    if (
      span < 3.15 ||
      plots.some(
        (p) =>
          p !== a &&
          p !== b &&
          [0.18, 0.4, 0.6, 0.82].some((t) =>
            inside(p, a.x + x * (start + t * span), a.z + z * (start + t * span), 0.35),
          ),
      )
    )
      continue;
    busy.add(a);
    busy.add(b);
    const quay = a.z > 40;
    const market = [a, b].some(
      (p) => p.kind === 'store' || p.kind === 'inn' || p.kind === 'warehouse',
    );
    const bolt = a.village === 'cloth-market';
    const colors = bolt
      ? [0x932f42, 0xd9bb8c, 0x344d66, 0xa66438]
      : market
        ? quay
          ? [0x2d5466, 0xdda454, 0xd9be8f]
          : [0x8b3122, 0xe4b761, 0xaa5242]
        : dye;
    // Keep the longest fabric 2.4 m above a lane even on a wide crossing.
    const tieHeight = 4.68 + 0.37 * Math.sin(a.x + b.z);
    const maxDrop = bolt ? 1.34 : market ? 0.78 : 1.09;
    const sag = Math.min(0.052 * span, tieHeight - maxDrop - 2.4);
    const point = (u, v = 0, bend = 0) =>
      new T.Vector3(
        a.x + x * (start + u) - z * bend,
        tieHeight - sag * Math.sin((Math.PI * u) / span) - v,
        a.z + z * (start + u) + x * bend,
      );
    const curve = new T.CatmullRomCurve3(
      Array.from({ length: 13 }, (_, i) => point((span * i) / 12)),
    );
    cord.push(new T.TubeGeometry(curve, 16, 0.022, 4, false));
    const step = bolt ? 1.32 : market ? 0.86 : 1.45;
    for (let i = 0; i < Math.floor((span - 1.3) / step); i++) {
      const u = 0.66 + i * step;
      const width = bolt ? 1.02 : market ? 0.59 : 0.7 + 0.37 * Math.abs(Math.sin(i + a.x));
      const height = bolt || market ? maxDrop : 0.61 + 0.48 * Math.abs(Math.sin(i + a.z));
      const g = new T.PlaneGeometry(1, 1, 6, 4),
        pos = g.attributes.position;
      const tint = new T.Color(colors[(i + Math.abs(Math.round(a.x))) % colors.length]);
      const colorsAt = [];
      for (let j = 0; j < pos.count; j++) {
        const t = 0.5 - pos.getY(j),
          s = pos.getX(j);
        const p = point(
          u + width * (0.5 + s * (market && !bolt ? 1 - 0.97 * t : 1)),
          t * height,
          t * (0.16 * Math.sin(i + a.z) + 0.08 * Math.cos(12 * s)),
        );
        pos.setXYZ(j, p.x, p.y, p.z);
        colorsAt.push(
          ...tint
            .clone()
            .multiplyScalar(0.9 + 0.1 * Math.sin(12 * s + i))
            .toArray(),
        );
      }
      g.setAttribute('color', new T.Float32BufferAttribute(colorsAt, 3));
      g.computeVertexNormals();
      cloth.push(g);
    }
  }
  const clock = { value: 0 };
  const textile = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.97,
  });
  textile.defines = { USE_UV: 1 };
  textile.onBeforeCompile = (s) => {
    s.uniforms.lineTime = clock;

    s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec2 edge = min(vUv,1.-vUv);
      float hem = min(edge.x,edge.y);
      float px = max(.004,.5*fwidth(hem));
      float band = smoothstep(.022-px,.022+px,hem)-smoothstep(.047-px,.047+px,hem);
      float seam = smoothstep(.0625-px,.0625+px,hem)-smoothstep(.074-px,.074+px,hem);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.77,.57,.30),.72*(band+seam));
      diffuseColor.rgb *= .93+.07*sin(vUv.x*42.0+vUv.y*3.);
    `,
    );
    s.vertexShader =
      'uniform float lineTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      transformed.xz+=vec2(.11,.04)*pow(1.-uv.y,2.)*sin(lineTime*2.3+position.x+position.z+uv.y*3.);
    `,
      );
  };
  for (const [parts, mat] of [
    [cord, new T.MeshStandardMaterial({ color: 0x49301e })],
    [cloth, textile],
  ]) {
    if (!parts.length) continue;
    const mesh = new T.Mesh(mergeGeometries(parts), mat);
    mesh.name = 'Market lines';
    mesh.receiveShadow = true;
    scene.add(mesh);
    for (const g of parts) g.dispose();
  }
  return (t) => (clock.value = t);
}
