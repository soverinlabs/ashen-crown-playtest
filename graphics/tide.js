import { dx as portX, dz as portZ } from './corridor.js';
import { coast } from './region.js';
import { DataTexture, RGFormat, LinearFilter, LinearMipmapLinearFilter } from 'three';

// Slice the actual indexed port batches at mean water level. The stone faces,
// stairs and piles are too narrow to pick up reliably in a top-down depth pass.
function waterline(scene, level, regional) {
  const n = regional ? 2048 : 1024,
    scale = regional ? 8 : n / 64;
  const coast = new Uint8Array(n * n).fill(255);
  const hulls = new Uint8Array(n * n).fill(255);
  function slice(group, level, pixels) {
    const cos = Math.cos(group.rotation.y) * group.scale.x;
    const sin = Math.sin(group.rotation.y) * group.scale.x;
    for (const { geometry } of group.children) {
      if (!geometry?.index) continue;
      const p = geometry.attributes.position.array,
        index = geometry.index.array;
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i] * 3,
          b = index[i + 1] * 3,
          c = index[i + 2] * 3;
        const u = p[a + 1] < level,
          v = p[b + 1] < level,
          w = p[c + 1] < level;
        if (u === v && v === w) continue;
        // Intersect the two edges out of the lone vertex on one side.
        const j = u === v ? c : u === w ? b : a;
        const k = j === a ? b : a,
          l = j === c ? b : c;
        const h = level - p[j + 1];
        const t = h / (p[k + 1] - p[j + 1]),
          s = h / (p[l + 1] - p[j + 1]);
        const x = p[j] + t * (p[k] - p[j]),
          z = p[j + 2] + t * (p[k + 2] - p[j + 2]);
        const dx = p[j] + s * (p[l] - p[j]) - x,
          dz = p[j + 2] + s * (p[l + 2] - p[j + 2]) - z;
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) * scale));
        for (let m = 0; m <= steps; m++) {
          const X = x + (dx * m) / steps,
            Z = z + (dz * m) / steps;
          const port = regional && group.position.z + Z * cos - X * sin > 600;
          const col = Math.floor(
            (group.position.x - (port ? portX : 0) + (regional ? 128 : 0) + X * cos + Z * sin) *
              scale,
          );
          const row = Math.floor(
            (group.position.z - (port ? portZ : 0) + (regional ? 128 : 14) + Z * cos - X * sin) *
              scale,
          );
          if (col >= 0 && col < n && row >= 0 && row < n) pixels[row * n + col] = 0;
        }
      }
    }
  }
  if (regional) slice(scene.getObjectByName('Regional piers'), level, coast);
  else
    for (const name of ['Masonry, berths and hoist', 'Freight pier', 'Coastal uplands']) {
      slice(scene.getObjectByName(name), level, coast);
    }
  // Hull points in port.vessel are relative to mean water level. The boats
  // remain moored. Their separate moving depth masks still seal the interiors.
  for (const group of scene.children) {
    if (['Tender', 'Coastal merchant', 'Lugger'].includes(group.name)) slice(group, 0, hulls);
  }
  // Two chamfer sweeps, 3 units per pixel and 4 on the diagonal.
  for (const pixels of [coast, hulls])
    for (const d of [1, -1]) {
      const dy = n * d;
      let i = d > 0 ? n + 1 : pixels.length - n - 2;
      for (let row = 1; row < n - 1; row++, i += 2 * d) {
        for (let col = 1; col < n - 1; col++, i += d) {
          pixels[i] = Math.min(
            pixels[i],
            pixels[i - d] + 3,
            pixels[i - dy] + 3,
            pixels[i - dy - d] + 4,
            pixels[i - dy + d] + 4,
          );
        }
      }
    }
  const pixels = new Uint8Array(n * n * 2);
  for (let i = 0; i < coast.length; i++) {
    pixels[i * 2] = coast[i];
    pixels[i * 2 + 1] = hulls[i];
  }
  const map = new DataTexture(pixels, n, n, RGFormat);
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Down the Wall, terrain.js LAKEF: drifting wave bands, bed absorption,
// grazing reflection, glints and broken foam. Keep Water's planar mirror.
export function tide(sea, regional = false) {
  const m = sea.material;
  const start = m.fragmentShader.indexOf('vec4 getNoise');
  const end = m.fragmentShader.indexOf('#include <common>');
  const main = m.fragmentShader.indexOf('vec4 noise = getNoise');
  const output = m.fragmentShader.indexOf('gl_FragColor =');
  if (!(start >= 0 && start < end && end < main && main < output)) {
    throw Error('Water shader changed. Check the quay and hull sections.');
  }
  sea.receiveShadow = true;
  m.uniforms.shoreMap = { value: null };
  const mirror = sea.onBeforeRender;
  sea.onBeforeRender = function (renderer, scene, camera) {
    m.uniforms.shoreMap.value = waterline(scene, sea.position.y, regional);
    sea.onBeforeRender = regional ? reflectWhenVisible(sea, mirror) : mirror;
    mirror.call(this, renderer, scene, camera);
  };
  m.fragmentShader =
    m.fragmentShader.slice(0, start) +
    `
    uniform sampler2D shoreMap;
    // Rain hits the displaced water itself. Short crests bend the reflection
    // and fade before they reach the cell boundary or fall below a pixel.
    vec3 impact(vec2 p, float pixel) {
      vec2 cell = floor(p);
      vec3 phase = fract(cell.xyx*vec3(.1031,.11369,.13787));
      phase += dot(phase,phase.yzx+19.19);
      float cycle = time*1.59 + fract((phase.x+phase.y)*phase.z);
      vec3 seed = fract(vec3(cell,floor(cycle))*vec3(.1031,.11369,.13787));
      seed += dot(seed,seed.yzx+19.19);
      vec3 h = fract((seed.xxy+seed.yzz)*seed.zyx);
      vec2 delta = fract(p)-.5-.47*(h.xy-.5);
      float d = length(delta), age = fract(cycle);
      float radius = age*(.37+.12*h.z);
      float crest = d-radius;
      float w = .019+pixel;
      float front = 1.-smoothstep(.0,w,abs(crest));
      float wake = 1.-smoothstep(.0,w,abs(crest+.075));
      float crown = (1.-smoothstep(.0,.14,age))*(1.-smoothstep(.01,.065+pixel,d));
      float life = (1.-smoothstep(.063,.245,radius))*.019/w;
      return life*vec3(delta/max(.01,d)*(.16*front-.09*wake),(.09+.17*h.z)*front+.058*wake+1.17*crown);
    }
    ` +
    m.fragmentShader.slice(end, main) +
    `
    vec2 q = worldPosition.xz;
    vec3 V = normalize(eye-worldPosition.xyz);
    float rangeM = length(eye-worldPosition.xyz);
    vec2 uv = ${regional ? `(q-(q.y>600.?vec2(${portX},${portZ}):vec2(0.)))/256.+.5` : '(q+vec2(0.,14.))/64.'};
    vec2 distances = texture2D(shoreMap,uv).rg * (255./${regional ? '24.' : '48.'});
    distances = mix(distances,vec2(5.31),smoothstep(.49,.5,max(abs(uv.x-.5),abs(uv.y-.5))));
    float coast = distances.x;
    float contact = min(coast,distances.y);
    float shelter = smoothstep(-.06,.91,contact);
    // The three cascades in shadows.js share one sun. Avoid multiplying all
    // three at each fragment. The district cascade covers the moorings.
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 3
      DirectionalLightShadow district = directionalLightShadows[0];
      vec4 proj = vDirectionalShadowCoord[0];
      vec2 edge = abs(proj.xy-.5);
      float light = getShadow(directionalShadowMap[0],district.shadowMapSize,
        district.shadowIntensity,district.shadowBias,district.shadowRadius,proj);
      light = mix(light,1.,smoothstep(.46,.495,max(edge.x,edge.y)));
    #else
      float light = getShadowMask();
    #endif
    float storm = clamp((distortionScale-.72)/.38,0.,1.);

    // Match the slopes to the displacement in quay.js, including hull motion.
    vec2 tilt = .057 * vec2(.74,.38) * cos(dot(q,vec2(.74,.38))+time*1.28)
               -.031 * vec2(-.32,1.7) * sin(dot(q,vec2(-.32,1.7))-time*1.82);
    vec2 swell = texture2D(normalSampler,q/23.+vec2(.011,.006)*time).rg-.5;
    vec2 chop = texture2D(normalSampler,q.yx/9.1-vec2(.009,.013)*time).gr-.5;
    vec2 cap = texture2D(normalSampler,q/2.7+vec2(.028,-.017)*time).rg-.5;
    float film = texture2D(normalSampler,q.yx/1.3-time*.038).r;
    float breeze = smoothstep(-.26,.22,swell.x+.6*chop.y);
    vec2 ripples = (.13*swell+.18*chop+.16*cap*(1.-smoothstep(10.,42.,rangeM)));
    float pixel = max(length(dFdx(q)),length(dFdy(q)));
    float rain = smoothstep(.55,.94,storm)*(1.-smoothstep(.03,.12,pixel));
    vec3 splash = vec3(0.);
    if (rain>0.) {
      vec2 surface = q+.038*chop.xy+.028*cap.xy;
      splash = rain*(impact(surface*1.68,pixel*1.68)+impact(surface.yx*2.41+73.2,pixel*2.41).yxz);
      ripples += splash.xy;
    }
    vec3 N = normalize(vec3(-(tilt.x+(.55+breeze+.55*storm)*ripples.x),1.,
                            -(tilt.y+(.55+breeze+.55*storm)*ripples.y)));
    float nv = clamp(dot(N,V),.01,1.);
    vec2 bend = N.xz * (.021+.34/max(1.,rangeM)) * distortionScale;
    vec3 mirrorLight = texture2D(mirrorSampler,mirrorCoord.xy/mirrorCoord.w+bend).rgb;
    float F = .02+.98*pow(1.-nv,5.);

    // Estimate depth from shore distance until a seabed mesh exists.
    float depth = .52 + .82*coast + worldPosition.y+1.2;
    vec3 ray = refract(-V,N,.75);
    vec2 bottom = q + ray.xz*depth/max(.3,-ray.y);
    float grit = texture2D(normalSampler,bottom/2.3).r;
    vec3 through = exp(-vec3(1.15,.66,.84)*depth*2.);
    vec3 bed = vec3(.24,.205,.137)*(.46+grit);
    vec3 body = mix(vec3(.011,.056,.061),bed,through);
    body *= vec3(.65,.79,.83)+.92*sunColor*light;
    vec3 H = normalize(V+sunDirection);
    float spec = pow(clamp(dot(N,H),0.,1.),mix(850.,240.,breeze));
    vec3 outgoingLight = mix(body,mirrorLight,F)*mix(.54,1.,shelter);
    outgoingLight += vec3(.47,.59,.67)*splash.z;
    outgoingLight += 4.2*spec*sunColor*light*(.18+.82*shelter);
    float band = abs(contact-.08-.12*cap.x-.05*sin(time*1.3+q.x*.7+q.y*.9));
    float foam = (1.-smoothstep(.02,.13+.05*storm,band))*smoothstep(.47,.74,film+.3*chop.y);
    outgoingLight += vec3(.38,.43,.41)*foam*(.42+.58*light)*(1.-smoothstep(15.,44.,rangeM));
    ` +
    m.fragmentShader.slice(output);
}

// Water draws after the solid street. Test the real waves against its depth
// buffer without waiting for the GPU. Keep drawing the water so it can
// become visible again. Only the second scene render is conditional.
function reflectWhenVisible(sea, mirror) {
  let query,
    pending = false,
    measuring = false,
    visible = true;
  let lastPosition, lastRotation;
  sea.onAfterRender = (renderer) => {
    if (!measuring) return;
    const gl = renderer.getContext();
    gl.endQuery(gl.ANY_SAMPLES_PASSED);
    measuring = false;
    pending = true;
  };
  return function (renderer, scene, camera) {
    const gl = renderer.getContext();
    if (!query || !gl.isQuery(query)) {
      query = gl.createQuery();
      pending = false;
      visible = true;
      lastPosition = camera.position.clone();
      lastRotation = camera.quaternion.clone();
    }
    if (pending && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      visible = gl.getQueryParameter(query, gl.QUERY_RESULT);
      pending = false;
    }
    const p = camera.position;
    if (
      visible ||
      p.x > coast(p.z) - 24 ||
      p.distanceToSquared(lastPosition) > 1 ||
      Math.abs(camera.quaternion.dot(lastRotation)) < 0.999
    ) {
      mirror.call(this, renderer, scene, camera);
    }
    lastPosition.copy(p);
    lastRotation.copy(camera.quaternion);
    if (query && !pending) {
      gl.beginQuery(gl.ANY_SAMPLES_PASSED, query);
      measuring = true;
    }
  };
}
