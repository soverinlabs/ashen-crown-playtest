import * as T from 'three';
import { shore, piers } from './region.js';

// Two road masks share the survey coordinates with the pocket map. Ground
// uses metre-space UVs, including in narrow yards and at diagonal verges.
export function plan(layout, shade = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1536;
  const g = canvas.getContext('2d'),
    scale = canvas.width / 300;
  g.scale(scale, scale);
  g.translate(150, 150);
  g.fillStyle = '#000';
  g.fillRect(-150, -150, 300, 300);
  if (!shade) {
    g.fillStyle = '#f00';
    g.fillRect(1, -96, 85, 73);
    g.fillRect(74, -73, 19, 42);
    g.fillRect(-95, 68, 59, 34);
    g.lineCap = g.lineJoin = 'round';
    for (const { points, width } of layout.roads) {
      g.strokeStyle = '#0f0';
      g.lineWidth = width;
      g.beginPath();
      for (const [x, z] of points) g.lineTo(x, z);
      g.stroke();
    }
    for (const [x, z, w, d] of [
      [0, -90, 91, 59],
      [26, -48, 32, 23],
      [-89, 78, 53, 13],
      [-50, 60, 14, 42],
    ])
      g.fillRect(x, z, w, d);
  }
  for (const p of shade ? layout.obstacles : layout.plots) {
    g.save();
    g.translate(p.x, p.z);
    g.rotate(-p.yaw);
    g.fillStyle = shade ? 'white' : '#0f0';
    if (shade) {
      g.shadowColor = '#fff';
      g.shadowBlur = 13;
      g.fillRect(-p.w * 0.5, -p.d * 0.5, p.w, p.d);
      g.shadowBlur = 3;
    } else if ((p.z < -26 && p.x > 0) || (p.z >= 60 && p.x > -95)) g.fillStyle = '#f00';
    g.fillRect(-p.w * 0.5, -p.d * 0.5, p.w, p.d);
    g.restore();
  }
  const blur = document.createElement('canvas');
  blur.width = blur.height = canvas.width;
  const dest = blur.getContext('2d');
  dest.filter = shade ? 'blur(1px)' : 'blur(4px)';
  dest.drawImage(canvas, 0, 0);
  const tex = new T.CanvasTexture(blur);
  tex.flipY = false;
  return tex;
}
export async function ground(scene, mats, layout, moisture) {
  const layer = plan(layout);
  const loader = new T.TextureLoader();
  const maps = await Promise.all(
    ['g0_c', 'g0_n', 'g1_c', 'g1_n'].map(async (name) => {
      const tex = await loader.loadAsync('/graphics-art/maps/' + name + '.avif');
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.anisotropy = 4;
      if (name.endsWith('_c')) tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }),
  );
  const m = mats.street;
  m.onBeforeCompile = (s) => {
    for (const [name, value] of Object.entries({
      track: layer,
      earth: maps[0],
      earthN: maps[1],
      pasture: maps[2],
      pastureN: maps[3],
    }))
      s.uniforms[name] = { value };
    s.uniforms.wet = moisture;
    s.fragmentShader =
      'uniform sampler2D track,earth,earthN,pasture,pastureN; uniform float wet;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
 vec3 wPos=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
 vec2 q=wPos.xz;
 vec2 tex=q*vec2(.33,-.33);
 vec3 bed=texture2D(earth,tex).rgb;
 vec2 wear=texture2D(pasture,tex*.24).rg;
 vec2 lanes=texture2D(track,q/300.+.5+(bed.rg-.18)*.005+(wear-.17)*.008).rg;
 float paved=smoothstep(.05,.92,lanes.r);
 float path=smoothstep(.06,.94,lanes.g);
 float tint=texture2D(pasture,tex*.123).r;
 vec3 grass=texture2D(pasture,tex*.83).rgb*vec3(.59,.94,.53)*(.46+2.*tint);
 vec3 stones=texture2D(map,vMapUv).rgb*vec3(.73,.68,.59)*(.58+1.35*tint+.38*bed.r);
 diffuseColor.rgb*=mix(mix( grass,mix(bed*.72,vec3(.195,.134,.077),.43),path),stones,paved)*(1.-.34*wet);
 `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
 #include <roughnessmap_fragment>
 roughnessFactor=mix(mix(.89,roughnessFactor,paved),.23+bed.r,wet*.9);
 `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
 vec3 relief=mix(mix(texture2D(pastureN,tex*.83).xyz,texture2D(earthN,tex).xyz,path),texture2D(normalMap,vNormalMapUv).xyz,paved)*2.-1.;
 normal=normalize(tbn*relief);
 `,
        );
  };
  const pos = [],
    uv = [],
    indices = [];
  for (let i = 0; i < shore.length; i++) {
    const [z, x] = shore[i];
    pos.push(-164, 0, z, x, 0, z);
    uv.push(-82, -z * 0.5, x * 0.5, -z * 0.5);
    const a = i * 2;
    if (i) indices.push(a - 2, a, a - 1, a - 1, a, a + 1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const plane = new T.Mesh(geo, m);
  plane.receiveShadow = true;
  scene.add(plane);
}
export function quays(layout) {
  return ({ vessel, box, bar, pole, stone, wood, iron, coil, finish, crate, cask, quad }) => {
    const obstacle = (x, z, w, d) => layout.obstacles.push({ x, z, w, d, yaw: 0 });
    for (let i = 1; i < shore.length; i++) {
      const [z, x] = shore[i],
        [u, v] = shore[i - 1];
      const n = Math.ceil(Math.hypot(z - u, x - v) / 1.5);
      for (let j = 0; j < n; j++) {
        const pt = (k, y) => [v + ((x - v) * k) / n, y, u + ((z - u) * k) / n];
        for (let r = 0; r < 4; r++)
          quad(
            stone,
            r > 1 ? 0x776955 : 0xc4b29a,
            pt(j, -r * 0.55),
            pt(j + 1, -r * 0.55),
            pt(j + 1, -(r + 1) * 0.55),
            pt(j, -(r + 1) * 0.55),
            1.5,
            0.55,
          );
      }
    }
    for (const [x, z, w, d] of piers) {
      const planks = w * 4;
      const timber = [0x83694e, 0x967555, 0x86674d, 0x9f805d, 0x8f755a];
      for (let j = 0; j < planks; j++) {
        const mid = x + 0.125 + j * 0.25;
        box(mid, -0.063, z, 0.241, 0.126, d, timber[(j + (j % 3)) % 5]);
        for (const sign of [-1, 1])
          box(mid, 0.002, z + sign * (d / 2 - 0.22), 0.034, 0.012, 0.034, iron);
      }
      for (const sign of [-1, 1]) {
        const a = z + sign * (d / 2 - 0.14);
        box(x + w / 2, -0.21, a, w, 0.23, 0.18);
        for (let k = 0; k <= 4; k++) {
          const b = x + 0.22 + (k * (w - 0.44)) / 4;
          pole(b, a, 0.55);
          obstacle(b, a, 0.26, 0.26);
          if (k) bar([b, -0.32, a], [b - (w - 0.44) / 4, -1.28, a], 0.082, 0x70533a, wood, 5);
        }
      }
      for (let j = 0; j < 3; j++) {
        const a = x + 1.3 + j * 0.79,
          b = z + d / 2 - 0.87;
        if (j === 1) cask(a, b, 0.97);
        else {
          crate(a, b, 0.88);
          if (!j) crate(a, b, 0.67, 0.46);
        }
        obstacle(a, b, 0.71, 0.88);
      }
      coil(x + w - 1, z - d / 2 + 0.8);
      // Loading derrick, braced mast and iron sheaves.
      const a = x + w * 0.65,
        b = z - d / 2 + 0.49;
      box(a, 2, b, 0.29, 4, 0.29);
      obstacle(a, b, 0.39, 0.39);
      bar([a, 3.6, b + 0.7], [a, 4, b - 2.1], 0.118, 0xc29973, wood, 6);
      bar([a, 2, b], [a, 3.8, b - 1.4], 0.086, 0xab886a, wood, 5);
      bar([a - 0.1, 4, b - 2], [a + 0.1, 4, b - 2], 0.164, iron, wood, 12);
      bar([a, 4, b - 2], [a, 0.84, b - 2], 0.025, 0x352419, wood);
    }
    finish('Regional piers');
    for (const [x, z, length, width, angle, canvas] of [
      [109, -55, 15.3, 2.28, 0],
      [98, -49, 10.4, 1.6, 1.57, 0xb65636],
      [97, -68, 4.9, 0.96, 0.4],
      [-11, 84, 15.3, 2.28, 0],
      [-27, 77, 10.4, 1.6, -1.57, 0xd8bd86],
      [-30, 92, 5, 0.94, 1.22],
      [-20, 105, 10.4, 1.6, 0.3, 0x975438],
      [5, 71, 10.4, 1.6, 3, 0xcebd9e],
      [46, 41, 15.3, 2.28, 0.9],
      [70, -8, 10.4, 1.6, -1, 0x93322b],
    ])
      vessel(x, z, length, width, angle, length > 6, canvas);
  };
}
