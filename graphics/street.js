import * as T from 'three';
export function wear(scene, material, relief, moisture) {
  let seed = 74531;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Patches of old mud and wet tracks remain anchored to the same stones.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.moisture = moisture;
    shader.uniforms.cobbleHeight = { value: relief };
    shader.vertexShader =
      'varying vec2 lane;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlane=position.xz;',
      );
    shader.fragmentShader =
      `
 uniform float moisture;
 uniform sampler2D cobbleHeight;
 varying vec2 lane;
 float h(vec2 p){vec3 x=fract(p.xyx*.1031);x+=dot(x,x.yzx+33.33);return fract((x.x+x.y)*x.z);}
 float n(vec2 q){
 vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);
 }
 ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `// Trace through the scanned 26 mm relief. Fade to the original sample
          // before the grazing angle makes the displaced UVs unstable.
          vec2 st = vMapUv;
          vec2 gx = dFdx(st), gy = dFdy(st);
          vec2 eye = cameraPosition.xz - lane;
          float nearWeight = 1.-smoothstep(3.,11.,length(eye));
          if(nearWeight>0.){
            vec2 stepUv = eye * (.026 / (3.5*10.)) * nearWeight / max(abs(cameraPosition.y),1.);
            float gap = 1.-textureGrad(cobbleHeight,st,gx,gy).r;
            for(int i=1;i<=10;i++){
              st-=stepUv;
              float nextGap=1.-float(i)*.1-textureGrad(cobbleHeight,st,gx,gy).r;
              if(nextGap<=0.){st+=stepUv*(-nextGap/max(gap-nextGap,.0001));break;}
              gap=nextGap;
            }
          }
          float crown = textureGrad(cobbleHeight,st,gx,gy).r;
          ` + T.ShaderChunk.map_fragment.replaceAll('vMapUv', 'st'),
        )
        .replace(
          '#include <normal_fragment_maps>',
          T.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv', 'st'),
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
 float grit=n(lane*.67)*.52+n(lane*3.)*.3+n(lane*15.)*.18;
 float gritWeight=1.-smoothstep(.003,.011,length(fwidth(lane)));
 diffuseColor.rgb*=1.+(n(lane*114.)-.5)*gritWeight*.29;
 float offset=.2*sin(lane.y*.51)+.32*sin(lane.y*.19);
 float track=1.-smoothstep(.03,.26,abs(abs(lane.x-offset)-.77));
 float bank=smoothstep(2.6,5.,(lane.x>0.?min(abs(lane.x),abs(lane.y+23.8)):abs(lane.x))+grit*1.2);
 float pool=smoothstep(.64,.75,grit+moisture*.135+track*.09+bank*.08-crown*.095);
 float wet=smoothstep(.33,.7,grit+moisture*.15+track*.15+bank*.09);
 diffuseColor.rgb*=mix(vec3(.30,.245,.19),vec3(.83,.86,.89),smoothstep(.09,.44,crown));
 diffuseColor.rgb*=mix(vec3(1.),vec3(.50,.57,.64),pool);
 diffuseColor.rgb*=mix(vec3(.77,.78,.76),vec3(.26,.25,.207),wet);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.51,.405,.26),bank);
 `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
 roughnessFactor=mix(mix(.84,.38,wet),.23,pool);
 `,
        )
        .replace(
          '#include <clearcoat_normal_fragment_begin>',
          `
          normal = normalize(mix(normal,viewMatrix[1].xyz,pool*.92));
          #include <clearcoat_normal_fragment_begin>
        `,
        );
  };
  const p = [],
    c = [];
  function leaf(x, y, z, l, w, a, rise, color) {
    const u = Math.cos(a),
      v = Math.sin(a);
    p.push(x - v * w, y, z + u * w, x + v * w, y, z - u * w, x + u * l, y + rise, z + v * l);
    const tint = new T.Color(color).multiplyScalar(0.58 + rand() * 0.59);
    for (const k of [0.55, 0.64, 1.13]) c.push(tint.r * k, tint.g * k, tint.b * k);
  }
  for (let j = 0; j < 560; j++) {
    const sign = rand() < 0.5 ? -1 : 1,
      z = 14 - 46 * rand(),
      x = sign * (3.5 + rand() * 1.38);
    if (sign === 1 && Math.abs(z + 23.8) < 3.9) continue;
    if (sign === 1 && z > -11 && rand() < 0.8) continue;
    for (let k = 0; k < 16; k++)
      leaf(
        x + (rand() - 0.5) * 0.19,
        0.004,
        z + (rand() - 0.5) * 0.14,
        0.05 + rand() * 0.12,
        0.003 + rand() * 0.006,
        rand() * 6.28,
        0.032 + rand() ** 2 * 0.15,
        rand() < 0.6 ? 0x666523 : 0x494923,
      );
  }
  for (let j = 0; j < 4500; j++) {
    const z = 14 - 47 * rand(),
      x = (rand() < 0.5 ? -1 : 1) * (4.9 - 4.9 * rand() ** 4);
    leaf(
      x,
      0.006,
      z,
      0.018 + rand() * 0.074,
      0.009 + rand() * 0.013,
      rand() * 6.28,
      rand() * 0.016,
      [0x87552b, 0x926733, 0x53412c, 0xa48a55][j % 4],
    );
  }
  // Windblown leaves accumulate below the orchard, especially along the kerbs.
  for (let j = 0; j < 2300; j++) {
    const z = 17 + rand() * 14,
      x = (rand() < 0.5 ? -1 : 1) * (4.9 - 4.9 * rand() ** 2);
    leaf(
      x,
      0.008 + rand() * 0.005,
      z,
      0.052 + rand() * 0.12,
      0.017 + rand() * 0.026,
      rand() * 6.28,
      rand() * 0.025,
      [0x905324, 0x78641c, 0x59361c, 0xb28326][j % 4],
    );
  }
  const g = new T.BufferGeometry();
  for (const [k, v] of [
    ['position', p],
    ['color', c],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  const scatter = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  scatter.receiveShadow = true;
  scene.add(scatter);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d'),
    shade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  shade.addColorStop(0, '#000000a2');
  shade.addColorStop(0.45, '#00000068');
  shade.addColorStop(1, '#00000000');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 128, 128);
  const shadows = new T.InstancedMesh(
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    }),
    128,
  );
  let count = 0;
  const add = (x, z, w, d) =>
    shadows.setMatrixAt(count++, new T.Matrix4().makeScale(w, 1, d).setPosition(x, 0.005, z));
  for (let i = -32; i < 15; i += 2.6) {
    add(-4.95, i, 4.25, 7);
    if (i < -11 && Math.abs(i + 23.8) >= 4) add(5, i, 4.25, 7);
  }
  for (const z of [5.2, -1.65, -7.2, -12.45, -17.8]) add(z === -17.8 ? 3.52 : -3.52, z, 3.7, 6);
  add(3.46, 3, 1.4, 1.2);
  add(3.4, -5, 1.4, 1.3);
  for (const [x, z] of [
    [3.9, 8.2],
    [3.9, 6.54],
    [4.07, 4.17],
    [3.83, -2.35],
    [4.16, -7.4],
    [-0.68, -46.69],
    [3.73, -47],
    [-3.73, -49.8],
  ]) {
    const size = z < -40 ? 4.5 : 2.65;
    add(x, z, size, size);
  }
  // The groom's horse stands across the street axis.
  add(-3.86, -21.5, 1.35, 2.68);
  for (const toe of [-0.31, 0.31])
    for (const end of [-0.61, 0.57]) add(-3.86 + toe, -21.5 + end, 0.54, 0.64);
  shadows.count = count;
  scene.add(shadows);
}
