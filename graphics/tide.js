import { dx as portX, dz as portZ, start as seam, end as dockEdge } from './corridor.js';
import { coast, shore } from './region.js';
import { DataTexture, RGFormat, LinearFilter, LinearMipmapLinearFilter } from 'three';

const isHull = (name) => ['Tender', 'Coastal merchant', 'Lugger'].includes(name);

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
          // The atlas reuses each quay's local coordinates. The winding
          // farm bank between them overlaps both halves in texture space.
          // Exclude it before rasterising so it cannot ghost into a port.
          const worldZ = group.position.z + Z * cos - X * sin;
          if (regional && pixels === coast && worldZ > seam && worldZ < dockEdge) continue;
          const port = regional && worldZ >= dockEdge;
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
    if (isHull(group.name)) slice(group, 0, hulls);
  }
  // Two chamfer sweeps, 3 units per pixel and 4 on the diagonal.
  chamfer([coast, hulls], n);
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

function chamfer(channels, n) {
  for (const pixels of channels)
    for (const d of [1, -1]) {
      const dy = n * d;
      let i = d > 0 ? n + 1 : pixels.length - n - 2;
      for (let row = 1; row < pixels.length / n - 1; row++, i += 2 * d) {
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
}

// At district scale the port masks resolve individual posts but have no
// coverage of the headlands. Measure the exposed shore from the same land
// triangles and survey used for the road and docks, once at 4 m per texel.
const shelfWidth = 2464,
  shelfHeight = 1472,
  shelfX = 5248,
  shelfZ = 3968;
function shallows(scene, level) {
  const n = shelfWidth,
    pixels = new Uint8Array(n * shelfHeight).fill(255),
    boats = new Uint8Array(pixels.length).fill(255);
  function mark(x, z, channel = pixels) {
    const col = Math.floor((x + shelfX) / 4),
      row = Math.floor((z + shelfZ) / 4);
    if (col >= 0 && col < n && row >= 0 && row < shelfHeight) channel[row * n + col] = 0;
  }
  for (let i = 1; i < shore.length; i++) {
    const [z, x] = shore[i - 1],
      [b, a] = shore[i];
    const steps = Math.ceil(Math.hypot(a - x, b - z));
    for (let j = 0; j <= steps; j++) mark(x + ((a - x) * j) / steps, z + ((b - z) * j) / steps);
  }
  // Boat origins are fixed at the moorings. Suppress the offshore swell
  // across each entire hull, retaining the exact heave sampled by port.js.
  for (const group of scene.children)
    if (isHull(group.name)) mark(group.position.x, group.position.z, boats);
  scene.traverse((obj) => {
    if (!['Coastal highlands', 'Western highlands', 'Ardea survey'].includes(obj.name)) return;
    const p = obj.geometry.attributes.position,
      idx = obj.geometry.index.array;
    const offset = obj.matrixWorld.elements;
    for (let i = 0; i < idx.length; i += 3) {
      const a0 = p.getY(idx[i]),
        a1 = p.getY(idx[i + 1]),
        a2 = p.getY(idx[i + 2]);
      if (Math.min(a0, a1, a2) > level || Math.max(a0, a1, a2) < level) continue;
      let u, v;
      for (let j = 0; j < 3; j++) {
        const a = idx[i + j],
          b = idx[i + ((j + 1) % 3)],
          y = p.getY(a),
          h = p.getY(b);
        if ((y - level) * (h - level) > 0 || h === y) continue;
        const f = (level - y) / (h - y);
        const x = offset[12] + p.getX(a) + (p.getX(b) - p.getX(a)) * f;
        const z = offset[14] + p.getZ(a) + (p.getZ(b) - p.getZ(a)) * f;
        if (u !== undefined) {
          const steps = Math.max(1, Math.ceil(Math.hypot(x - u, z - v)));
          for (let k = 0; k <= steps; k++)
            mark(u + ((x - u) * k) / steps, v + ((z - v) * k) / steps);
        }
        u = x;
        v = z;
      }
    }
  });
  chamfer([pixels, boats], n);
  const channels = new Uint8Array(pixels.length * 2);
  for (let i = 0; i < pixels.length; i++) {
    channels[2 * i] = pixels[i];
    channels[2 * i + 1] = boats[i];
  }
  const map = new DataTexture(channels, n, shelfHeight, RGFormat);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Three crossing gravity waves. Angular frequency follows sqrt(g * |k|).
// The same phases produce displacement and its partial derivatives. Fade
// out the short bands first when a pixel covers several metres of ocean.
const offshore = `
  uniform sampler2D shelfMap;
  vec2 shelfDistances(vec2 q) {
    vec2 uv=(q+vec2(${shelfX}.,${shelfZ}.))/vec2(${4 * shelfWidth}.,${4 * shelfHeight}.);
    vec2 d = texture2D(shelfMap,uv).rg*340.;
    vec2 edge = abs(uv-.5);
    return mix(d,vec2(340.),smoothstep(.477,.5,max(edge.x,edge.y)));
  }
  vec3 swellField(vec2 q, vec2 d, float storm, float pixel) {
    vec3 kx=vec3(.213,.124,.489), kz=vec3(.105,.386,-.288);
    // Long crossing wave groups break up the regular interference pattern.
    vec2 group=vec2(dot(q,vec2(.043,-.026))+.46*time,dot(q,vec2(.018,.061))+.59*time);
    vec2 drift=sin(group);
    vec3 phase=kx*q.x+kz*q.y+time*sqrt(9.81*sqrt(kx*kx+kz*kz))
              +vec3(drift.x,drift.y,drift.x-drift.y);
    vec3 power=vec3(.27,.14,.072)*(1.-smoothstep(vec3(1.7,1.2,.8),vec3(5.,3.,2.),vec3(pixel)));
    power*=(.76+.24*drift.y+.15*drift.x)*(.88+.52*storm)*smoothstep(13.,39.,d.y)*smoothstep(0.,16.,d.x);
    vec3 slopes=power*cos(phase);
    vec2 slope=vec2(dot(slopes,kx),dot(slopes,kz));
    slope+=vec2(.043,-.026)*cos(group.x)*(slopes.x+slopes.z)
          +vec2(.018,.061)*cos(group.y)*(slopes.y-slopes.z);
    return vec3(dot(power,sin(phase)),slope);
  }
`;

// Down the Wall, terrain.js LAKEF: drifting wave bands, bed absorption,
// grazing reflection, glints and broken foam. Keep Water's planar mirror.
export function tide(sea, regional = false, softWater = false) {
  const m = sea.material;
  const start = m.fragmentShader.indexOf('vec4 getNoise');
  const end = m.fragmentShader.indexOf('#include <common>');
  const main = m.fragmentShader.indexOf('vec4 noise = getNoise');
  const output = m.fragmentShader.indexOf('gl_FragColor =');
  if (!(start >= 0 && start < end && end < main && main < output)) {
    throw Error('Water shader changed. Check the quay and hull sections.');
  }
  if (regional) {
    // Only extend the last rings. Preserve the exact metre grid and
    // displacement near boats as the sea follows the camera.
    const p = sea.geometry.attributes.position;
    const extend = (v) => v + Math.sign(v) * Math.max(0, Math.abs(v) - 292) ** 2 * 0.42;
    for (let i = 0; i < p.count; i++) p.setXY(i, extend(p.getX(i)), extend(p.getY(i)));
    sea.geometry.computeBoundingSphere();
    m.uniforms.shelfMap = { value: null };
  }
  const world = 'worldPosition = mirrorCoord.xyzw;';
  const view = 'modelViewMatrix * vec4( position, 1.0 )';
  if (!m.vertexShader.includes(world) || !m.vertexShader.includes(view))
    throw Error('Water vertex shader changed. Check displacement and hull contact.');
  m.vertexShader = m.vertexShader
    .replace(
      'void main()',
      `${regional ? 'uniform float distortionScale;' + offshore : ''}void main()`,
    )
    .replace(
      world,
      `
      vec2 q=mirrorCoord.xz;
      float heave = .057*sin(.74*q.x+q.y*.38+time*1.28)+.031*cos(q.y*1.7-q.x*.32-time*1.82);
      ${
        regional
          ? `// In the outer rings the stretched grid can no longer resolve
      // displacement. Retain the analytic normals without moving shoreline triangles.
      float gridRange = max(abs(position.x),abs(position.y));
      heave *= 1.-smoothstep(80.,94.,gridRange);
      heave += swellField(q,shelfDistances(q),clamp((distortionScale-.72)/.38,0.,1.),0.).x
              * (1.-smoothstep(90.,138.,gridRange));`
          : ''
      }
      mirrorCoord.y += heave;
      worldPosition=mirrorCoord;`,
    )
    .replace(view, 'viewMatrix * worldPosition');
  sea.receiveShadow = true;
  m.uniforms.shoreMap = { value: null };
  const mirror = sea.onBeforeRender;
  sea.onBeforeRender = function (renderer, scene, camera) {
    if (regional) m.uniforms.shelfMap.value = shallows(scene, sea.position.y);
    m.uniforms.shoreMap.value = waterline(scene, sea.position.y, regional);
    sea.onBeforeRender = regional ? reflectWhenVisible(sea, mirror) : mirror;
    mirror.call(this, renderer, scene, camera);
  };
  m.fragmentShader =
    m.fragmentShader.slice(0, start) +
    `
    uniform sampler2D shoreMap;
    ${regional ? offshore : ''}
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
    vec2 uv = ${regional ? `(q-(q.y>=${dockEdge}?vec2(${portX},${portZ}):vec2(0.)))/256.+.5` : '(q+vec2(0.,14.))/64.'};
    vec2 distances = texture2D(shoreMap,uv).rg * (255./${regional ? '24.' : '48.'});
    distances = mix(distances,vec2(5.31),smoothstep(.49,.5,max(abs(uv.x-.5),abs(uv.y-.5))));
    // Each port owns one side of the shared atlas. The open channel
    // between them has no contact shadows from either harbour.
    ${
      regional
        ? `if (q.y > ${seam.toFixed(6)} && q.y < ${dockEdge}) {
      distances.x=5.31;
      // The outer merchant lies beyond the end of the masonry quay.
      if(q.y>56.) distances.y=5.31;
    }`
        : ''
    }
    float coast = distances.x;
    float contact = min(coast,distances.y);
    float shelter = mix(smoothstep(-.06,.91,contact),1.,smoothstep(100.,260.,rangeM));
    // The three cascades in shadows.js share one sun. Avoid multiplying all
    // three at each fragment. The district cascade covers the moorings.
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 3
      DirectionalLightShadow district = directionalLightShadows[0];
      vec4 proj = vDirectionalShadowCoord[0];
      vec2 edge = abs(proj.xy-.5);
      float light = getShadow(directionalShadowMap[0],district.shadowMapSize,
        district.shadowIntensity,district.shadowBias,district.shadowRadius
          ${softWater ? '+ 14. * smoothstep(12.,56.,eye.y) * smoothstep(.3,3.,contact)' : ''},proj);
      light = mix(light,1.,smoothstep(.46,.495,max(edge.x,edge.y)));
    #else
      float light = getShadowMask();
    #endif
    float storm = clamp((distortionScale-.72)/.38,0.,1.);

    float pixel = max(length(dFdx(q)),length(dFdy(q)));
    vec2 shelf = ${regional ? 'shelfDistances(q)' : 'vec2(0.)'};
    vec3 rollers = ${regional ? 'swellField(q,shelf,storm,pixel)' : 'vec3(0.)'};
    // The sheltered basin still follows the motion sampled by port.js.
    vec2 tilt = .057 * vec2(.74,.38) * cos(dot(q,vec2(.74,.38))+time*1.28)
               -.031 * vec2(-.32,1.7) * sin(dot(q,vec2(-.32,1.7))-time*1.82);
    tilt = tilt*(1.-smoothstep(.55,2.1,pixel)) + rollers.yz;
    vec2 swell = texture2D(normalSampler,q/23.+vec2(.011,.006)*time).rg-.5;
    vec2 chop = texture2D(normalSampler,q.yx/9.1-vec2(.009,.013)*time).gr-.5;
    vec2 cap = texture2D(normalSampler,q/2.7+vec2(.028,-.017)*time).rg-.5;
    float film = texture2D(normalSampler,q.yx/1.3-time*.038).r;
    float breeze = smoothstep(-.26,.22,swell.x+.6*chop.y);
    vec2 ripples = (.13*swell+.18*chop+.16*cap*(1.-smoothstep(10.,42.,rangeM)));
    // Two drifting bands of wind leave smooth lanes between rough patches.
    float gust = smoothstep(.34,.66,.6*texture2D(normalSampler,q*.0011+time*.0004).r
                                      +.4*texture2D(normalSampler,q.yx*.0043-time*.0007).g);
    ripples *= mix(.32,1.25,gust)*(1.-smoothstep(.35,2.8,pixel));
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
    float aerial = ${regional ? 'smoothstep(28.,80.,eye.y)' : '0.'};
    vec3 mirrorLight = vec3(.36,.48,.56)*(.7-.35*storm);
    if (aerial < 1.) mirrorLight = mix(texture2D(mirrorSampler,mirrorCoord.xy/mirrorCoord.w+bend).rgb, mirrorLight,aerial);
    float F = .02+.98*pow(1.-nv,5.);

    // Estimate depth from shore distance until a seabed mesh exists.
    float depth = .52 + .82*coast + worldPosition.y+1.2;
    vec3 ray = refract(-V,N,.75);
    vec2 bottom = q + ray.xz*depth/max(.3,-ray.y);
    float grit = texture2D(normalSampler,bottom/2.3).r;
    vec3 through = exp(-vec3(1.15,.66,.84)*depth*2.);
    vec3 bed = vec3(.24,.205,.137)*(.46+grit);
    vec3 body = mix(vec3(.011,.056,.061),bed,through);
    ${
      regional
        ? `
    float driftPhase;
    {
      // Distort the smaller currents with a broad drifting flow. Preserve
      // coast colour at eye level and when switching to the survey camera.
      vec2 circulation = texture2D(normalSampler,q/4890.+time*.00015).rg-.5;
      vec2 waterUv = q/768.+time*.0007+.24*circulation;
      vec2 stream = texture2D(normalSampler,waterUv).rg - .5;
      stream = .55*stream + .45*texture2D(normalSampler, mat2(.62,.43,-.43,.62)*waterUv).rg - .225;
      float current = texture2D(normalSampler,q/158. + stream*.14 - time*.002).r - .5;
      driftPhase = 5.2*current + 3.6*stream.y;
      float broad = smoothstep(.45,4.,pixel);
      float shoal = exp(-shelf.x*mix(.028,.016,broad))*(1.+.86*current+.5*stream.y);
      vec3 deep = vec3(.008,.037,.064)*(1.+.75*stream.x+.48*current+.68*circulation.y);
      vec3 shallows = mix(vec3(.008,.092,.069),vec3(.053,.094,.046),
                          (1.-smoothstep(9.,42.,shelf.y))*(.52+.6*current));
      vec3 seaColour = deep + shallows*shoal;
      body = mix(body,seaColour,max(aerial,.78*smoothstep(1.,5.,contact)));
      body *= clamp(1.+rollers.x*.54+dot(rollers.yz,sunDirection.xz)*1.6,.65,1.45);
    }`
        : ''
    }
    // Diffuse subsurface light still reaches the water under the long
    // building shadows. Disturb the penumbra with the surface ripples.
    float highSun = ${regional ? 'smoothstep(18.,78.,eye.y)' : '0.'};
    float transmitted = mix(.24,.66,smoothstep(.5,6.,contact));
    light = mix(light,1.,highSun*transmitted*clamp(.98+.35*chop.x+.31*swell.y, .78, 1.15));
    // The store roofs cast long silhouettes offshore. Diffuse more light
    // through rough open water while retaining contact at hulls and piles.
    ${softWater ? 'light = mix(light,1.,smoothstep(15.,55.,eye.y)*smoothstep(.25,3.,contact)*.74);' : ''}
    body *= vec3(.65,.79,.83)+.92*sunColor*light;
    vec3 H = normalize(V+sunDirection);
    // A GGX sun reflection widens as unresolved ripples occupy each pixel.
    float nh=clamp(dot(N,H),0.,1.);
    float roughness=mix(.055,.11,gust)+.05*smoothstep(80.,1500.,rangeM);
    float a2=roughness*roughness;
    float denom=1.-nh*nh*(1.-a2);
    float fresnel=.02+.98*pow(1.-clamp(dot(H,V),0.,1.),5.);
    float spec=min(3.,a2*fresnel/(4.*max(.12,nv)*denom*denom));
    vec3 outgoingLight = mix(body,mirrorLight,F)*mix(.54,1.,shelter);
    outgoingLight += vec3(.47,.59,.67)*splash.z;
    outgoingLight += 2.2*spec*sunColor*light*(.18+.82*shelter);
    float band = abs(contact-.08-.12*cap.x-.05*sin(time*1.3+q.x*.7+q.y*.9));
    float foam = (1.-smoothstep(.02,.13+.05*storm,band))*smoothstep(.47,.74,film+.3*chop.y);
    ${
      regional
        ? `
    // Advancing shallow breakers and sparse offshore whitecaps. Filter
    // the thin edges before they shrink below a pixel in the survey view.
    // A headland up-wave shelters this stretch even on the open coast.
    float fetch = smoothstep(2.,26.,shelfDistances(q+vec2(29.,14.)).x);
    float exposure = smoothstep(12.,35.,shelf.y)*mix(.18,1.,fetch);
    float wash = cos(.96*shelf.x+driftPhase+time*1.72+1.8*swell.y+3.1*rollers.x);
    float surf = smoothstep(.56-.28*gust,.98,wash)*(1.-smoothstep(1.,6.+5.*gust+6.*storm,shelf.x));
    // Wind tears foam from steep, exposed crests. Calm lanes stay clear.
    float crest = rollers.x + .085*swell.y + .04*chop.x;
    float whitecap = smoothstep(.29,.41,crest)*gust*(.32+.46*storm);
    float bubbles = smoothstep(.33,.74,film+.61*chop.x+.44*swell.y);
    bubbles = mix(bubbles,.31, smoothstep(.08,1.,pixel));
    // Wave intersections read as a repeating grid from overhead.
    whitecap *= 1.-smoothstep(18.,105.,eye.y);
    float froth = (surf*(1.-smoothstep(.64,2.8,pixel))+whitecap)*bubbles*exposure;
    outgoingLight += vec3(.37,.47,.45)*froth*(.46+.54*light);
    `
        : ''
    }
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
    if (camera.position.y >= 80) {
      sea.material.uniforms.eye.value.copy(camera.position);
      return;
    }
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
