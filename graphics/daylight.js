import { dx, dz, end } from './corridor.js';
import * as T from 'three';

// 80 cosine-weighted sky rays per cell. Same footprint as the high resolution
// ground bake. Regenerate both together when the buildings or stock move.
export async function daylight(loader, gl) {
  const [volume, pavement, relief] = await Promise.all(
    ['skyfield.png', 'pavement.png', 'relief.webp'].map((name) =>
      loader.loadAsync('/graphics-art/maps/' + name),
    ),
  );
  const canvas = document.createElement('canvas');
  canvas.width = volume.image.width;
  canvas.height = volume.image.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(volume.image, 0, 0);
  const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const step = gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) < 432 ? 2 : 1;
  const width = canvas.width / 8;
  const data = new Uint8Array((width * 64 * 432) / step);
  if (rgba.length !== data.length * 4 * step) throw Error('Invalid daylight grid');
  for (let i = 0; i < data.length; i++)
    data[i] = rgba[4 * (i + (step - 1) * Math.floor(i / (width * 64)) * (width * 64))];
  volume.dispose();
  const sky = new T.Data3DTexture(data, width, 64, 432 / step);
  sky.format = T.RedFormat;
  sky.minFilter = sky.magFilter = T.LinearFilter;
  sky.needsUpdate = true;
  pavement.flipY = false;
  relief.wrapS = relief.wrapT = T.RepeatWrapping;
  return { sky, pavement, relief };
}

export function shadeStreet(scene, baked, road, moisture) {
  const seen = new Set();
  scene.traverse((mesh) => {
    const mat = mesh.material;
    if (!mat?.isMeshStandardMaterial || seen.has(mat) || mat.transparent) return;
    seen.add(mat);
    const cloth = mesh.isSkinnedMesh && mat.roughness >= 0.5;
    const prior = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () =>
      key + (cloth ? '/rain' : '') + (mat === road ? '/road' : '/sky');
    mat.onBeforeCompile = function (shader, renderer) {
      prior.call(this, shader, renderer);
      const floor = mat === road;
      if (cloth) {
        shader.uniforms.soak = moisture;
        shader.fragmentShader =
          'uniform float soak;\n' +
          shader.fragmentShader.replace(
            '#include <lights_physical_fragment>',
            `// Upturned fibres catch rain first. Hems also pick up road spray.
          vec3 worldN = (vec4(normal,0.) * viewMatrix).xyz;
          float h = cameraPosition.y - (vec4(vViewPosition,0.) * viewMatrix).y;
          float wet = soak * (.34 + .42 * max(worldN.y,0.) + .22 * (1.-smoothstep(.1,.55,h)));
          diffuseColor.rgb *= 1.-.31*wet;
          roughnessFactor = mix(roughnessFactor, min(.64,roughnessFactor),wet);
          #include <lights_physical_fragment>`,
          );
      }
      if (baked.region) {
        shader.uniforms.localShade = { value: baked.region };
        shader.uniforms.shelter = { value: floor ? baked.pavement : baked.sky };
        shader.fragmentShader =
          (floor ? 'uniform sampler2D shelter;\n' : 'uniform highp sampler3D shelter;\n') +
          'uniform sampler2D localShade;\n' +
          shader.fragmentShader.replace(
            '#include <aomap_fragment>',
            `
       #include <aomap_fragment>
       vec3 site=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
       vec3 sampleAt=site+(vec4(geometryNormal,0.)*viewMatrix).xyz*.38;
       vec3 local=site;
       if(site.z>=${end})local.xz-=vec2(${dx},${dz});
       sampleAt+=local-site;
       vec3 districtUV=sampleAt/vec3(256.,16.,256.)+vec3(.5,0.,.5);
       float openness=${floor ? 'texture2D(shelter,local.xz/256.+.5).r' : 'texture(shelter,districtUV).r'};
       openness=mix(openness,1.,smoothstep(.94,1.,districtUV.y));
       if((site.z>36. && site.z<${end})||max(abs(local.x),abs(local.z))>128.)openness=1.;
       vec2 patchUv=vec2(site.x+.83*site.z+250.,site.z+160.)/vec2(460.,920.);
       vec2 shadowUV=max(abs(patchUv.x-.5),abs(patchUv.y-.5))>.49?(site.zx+vec2(2968.,4032.))/4096.:patchUv*vec2(.5,1.);
       float contact=texture2D(localShade,shadowUV).r;
       float cover=contact*(1.-smoothstep(.2,5.,site.y));
       // The sky survey already accounts for walls. Only add contact
       // occlusion near the ground, leaving lit counters and faces clear.
       cover*=1.-smoothstep(.04,.92,site.y);
       float share=sqrt(openness)*(1.-.24*cover);
       reflectedLight.indirectDiffuse*=mix(vec3(.22,.155,.12),vec3(1.,1.06,1.13),share);
       reflectedLight.indirectSpecular*=mix(.16,1.,openness*(1.-.48*cover));`,
          );
        return;
      }
      shader.uniforms.daylightGrid = { value: floor ? baked.pavement : baked.sky };
      shader.fragmentShader =
        (floor ? 'uniform sampler2D daylightGrid;\n' : 'uniform highp sampler3D daylightGrid;\n') +
        shader.fragmentShader.replace(
          '#include <aomap_fragment>',
          `
          #include <aomap_fragment>
          vec3 site = cameraPosition - (vec4(vViewPosition,0.) * viewMatrix).xyz;
          vec3 offsetSite = site + (vec4(geometryNormal,0.) * viewMatrix).xyz * .17;
          vec3 region = (offsetSite + vec3(9.6,0.,53.2))/vec3(${baked.sky.image.width * 0.2},12.8,86.4);
          float outside = smoothstep(.44,.5,max(abs(region.x-.5),abs(region.z-.5)));
          float skyShare = mix(${floor ? 'texture2D(daylightGrid,region.xz).r' : 'texture(daylightGrid,region).r'},1.,outside);
          // Preserve reflected warmth within sheltered recesses.
          reflectedLight.indirectDiffuse *= mix(vec3(.22,.155,.12),vec3(1.,1.06,1.13),sqrt(skyShare));
          reflectedLight.indirectSpecular *= mix(.16,1.,skyShare);
        `,
        );
    };
  });
}

// Same cosine-weighted sky visibility as the harbour. The 256 m survey
// spans both ports. Keep slice order in sync with scripts/graphics/sky.cpp.
export async function districtLight(loader, gl) {
  const [volume, pavement, relief] = await Promise.all(
    ['district-sky.png', 'district-road.png', 'relief.webp'].map((n) =>
      loader.loadAsync('/graphics-art/maps/' + n),
    ),
  );
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 4096;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(volume.image, 0, 0);
  const rgba = ctx.getImageData(0, 0, 2048, 4096).data;
  const step = gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) < 512 ? 2 : 1;
  const width = 512 / step;
  const data = new Uint8Array(width * 32 * width);
  for (let z = 0, i = 0; z < 512; z += step)
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 512; x += step) data[i++] = rgba[4 * ((z * 32 + y) * 512 + x)];
  volume.dispose();
  const sky = new T.Data3DTexture(data, width, 32, width);
  sky.format = T.RedFormat;
  sky.minFilter = sky.magFilter = T.LinearFilter;
  sky.needsUpdate = true;
  pavement.flipY = false;
  relief.wrapS = relief.wrapT = T.RepeatWrapping;
  return { sky, pavement, relief };
}
