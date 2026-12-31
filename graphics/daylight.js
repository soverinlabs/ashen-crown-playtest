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
          roughnessFactor = mix(roughnessFactor, min(.38,roughnessFactor),wet);
          #include <lights_physical_fragment>`,
          );
      }
      if (baked.region) {
        shader.uniforms.localShade = { value: baked.region };
        shader.fragmentShader =
          'uniform sampler2D localShade;\n' +
          shader.fragmentShader.replace(
            '#include <aomap_fragment>',
            `
       #include <aomap_fragment>
       vec3 site=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
       float cover=texture2D(localShade,site.xz/300.+.5).r*(1.-smoothstep(.2,7.,site.y));
       reflectedLight.indirectDiffuse*=1.-.55*cover;
       reflectedLight.indirectSpecular*=1.-.66*cover;`,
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
