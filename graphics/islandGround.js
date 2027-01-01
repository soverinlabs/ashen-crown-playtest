import { aridity, irrigated } from './desert.js';
import * as T from 'three';
import { coast } from './region.js';
import { eastField, planting } from './eastFields.js';
import { crossing } from './islandSites.js';
import grid from './islandField.json' with { type: 'json' };
import { elevation, woodDensity } from './westGeo.js';
import { west, zMin, zMax } from './corridor.js';

const { left, top, cols, rows, step } = grid;
const samples = new Float32Array(cols * rows);
const crowns = new Uint8Array(samples.length);
const smooth = T.MathUtils.smoothstep;
export function outer(x, z) {
  // The east road crosses the strait on the raised approach to the church.
  if (x >= 90.5 && x <= 152 && z >= -73 && z <= -26) {
    if (x <= 105 && Math.abs(z + 61) < 2.5) return false;
    if (x <= 102 && Math.abs(z + 42) < 2) return false;
    return true;
  }
  return x < -2816 || z < -640 || z > 768 || (x >= west(z) && (x > 152 || z < zMin || z > zMax));
}
function decode() {
  const raw = atob(grid.field);
  for (let j = 0; j < rows; j++) {
    const z = top + step * j,
      edge = west(z);
    for (let i = 0; i < cols; i++) {
      const x = left + step * i,
        k = i + j * cols;
      let y = (raw.charCodeAt(3 * k) * 256 + raw.charCodeAt(3 * k + 1)) / 100 - 12;
      let tree = raw.charCodeAt(3 * k + 2);
      const gap = Math.max(-2816 - x, -640 - z, z - 768, x - edge);
      if (gap < 104) {
        const a = Math.max(-2816, Math.min(edge, x)),
          b = Math.max(-640, Math.min(768, z));
        const w = smooth(gap, 0, 104);
        y =
          y * w +
          (elevation(a, b) * (1 - smooth(-a, 2660, 2752) * smooth(-b, 608, 640)) -
            0.035 * (1 - smooth(edge - a, 20, 60))) *
            (1 - w);
        tree = tree * w + 255 * woodDensity(a, b) * (1 - w);
        if (x > edge) {
          const fade = smooth(Math.max(zMin - z, z - zMax), 0, 38);
          y = Math.min(y, -6 * smooth(x - edge, 0, 16) * (1 - fade) + Math.max(0, y) * fade);
        }
      }
      // The main north lane passes through the paved apron at z=-110.
      if (x >= edge && x <= 90 && z < -96 && z >= -160) y = -0.045;
      samples[k] = y;
      crowns[k] = Math.round(tree);
    }
  }
}
decode();
// Use the same diagonal as the indexed mesh so feet meet sloping ground.
function read(field, x, z, fallback) {
  const u = (x - left) / step,
    v = (z - top) / step,
    i = Math.floor(u),
    j = Math.floor(v);
  if (i < 0 || i >= cols - 1 || j < 0 || j >= rows - 1) return fallback;
  const k = i + j * cols,
    a = u - i,
    b = v - j;
  return a + b <= 1
    ? field[k] * (1 - a - b) + field[k + 1] * a + field[k + cols] * b
    : field[k + cols + 1] * (a + b - 1) + field[k + cols] * (1 - a) + field[k + 1] * (1 - b);
}
const [[bx, bz], [ex, ez]] = crossing;
const span = Math.hypot(ex - bx, ez - bz),
  across = (ex - bx) / span,
  along = (ez - bz) / span;
const deck = (s) => 0.035 + 2.8 * Math.sin((Math.PI * s) / span);
export const terrainHeight = (x, z) => read(samples, x, z, -12);
export function height(x, z) {
  if (!outer(x, z)) return elevation(x, z);
  const dx = x - bx,
    dz = z - bz;
  const s = dx * across + dz * along;
  if (s >= 0 && s <= span && Math.abs(dx * along - dz * across) <= 2.6) return deck(s);
  return terrainHeight(x, z);
}
export const woodland = (x, z) => (outer(x, z) ? read(crowns, x, z, 0) / 255 : woodDensity(x, z));

// Keep the full island mask resident. Redraw the metre-scale contact and
// approach mask only when the camera crosses a 128 m square at low altitude.
function mask(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const t = new T.CanvasTexture(canvas);
  t.flipY = false;
  t.anisotropy = 2;
  return t;
}
function drawMask(tex, x, z, w, d, roads, plots) {
  const c = tex.image,
    g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(c.width / w, 0, 0, c.height / d, (-x * c.width) / w, (-z * c.height) / d);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#000';
  g.fillRect(x, z, w, d);
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = g.lineCap = 'round';
  for (const { points, width, village, yard } of roads) {
    if (!points.length) continue;
    if (
      village &&
      Math.max(
        Math.abs(points[0][0] - x - w / 2) - w / 2,
        Math.abs(points[0][1] - z - d / 2) - d / 2,
      ) > 330
    )
      continue;
    g.beginPath();
    if (yard) {
      const [surface, nw, ne, se, sw] = yard;
      const u = points[0][0], v = (points[0][1] + points[1][1]) / 2;
      // Clip the corners inside the planner's rounded clearance envelope.
      g.moveTo(u - 8, v - 5);
      g.lineTo(u - 5, v - nw);
      g.lineTo(u + 5, v - ne);
      g.lineTo(u + 8, v - 5);
      g.lineTo(u + 8, v + 5);
      g.lineTo(u + 5, v + se);
      g.lineTo(u - 5, v + sw);
      g.lineTo(u - 8, v + 5);
      g.fillStyle = surface;
      g.fill();
      continue;
    }
    for (const [u, v] of points) g.lineTo(u, v);
    g.strokeStyle = width >= 9 ? '#ff0' : village ? '#8f0' : '#0f0';
    g.lineWidth = width;
    g.stroke();
  }
  for (const p of plots) {
    if (p.tree || p.x < x - 30 || p.x > x + w + 30 || p.z < z - 30 || p.z > z + d + 30) continue;
    g.save();
    g.translate(p.x, p.z);
    g.rotate(-p.yaw);
    g.fillStyle = '#080';
    g.fillRect(-p.w * 0.5 - 0.85, -p.d * 0.5 - 0.85, p.w + 1.7, p.d + 1.7);
    // Add concentric contact bands in the blue channel. Per-plot canvas
    // shadow blurs stall the renderer on the first frame in a new market.
    if (w === 384) {
      g.fillStyle = '#002';
      for (let pad = 1.5; pad > 0; pad -= 0.3)
        g.fillRect(-p.w / 2 - pad, -p.d / 2 - pad, p.w + pad * 2, p.d + pad * 2);
    }
    g.fillStyle = '#00f';
    g.fillRect(-p.w / 2, -p.d / 2, p.w, p.d);
    const shop = ['store', 'warehouse', 'inn'].includes(p.kind);
    g.fillStyle = shop ? '#ff0' : '#6c0';
    g.fillRect(shop ? -p.w / 2 : -1, p.d / 2 - 0.65, shop ? p.w : 2, shop ? 3 : 2);
    g.restore();
  }
  tex.needsUpdate = true;
}

function terrainMaterial(street, moisture, region, local, origin) {
  const mat = street.clone();
  mat.vertexColors = false;
  mat.customProgramCacheKey = () => 'ArdeaGround';
  mat.onBeforeCompile = (s) => {
    const [earth, earthN, pasture, pastureN] = street.soilScans;
    for (const [name, value] of Object.entries({
      earth,
      earthN,
      pasture,
      pastureN,
      region,
      localPaths: local,
      origin,
    }))
      s.uniforms[name] = { value };
    s.uniforms.wet = moisture;
    s.vertexShader =
      'attribute vec2 gardens; varying vec2 oasis; attribute vec4 planting; varying float woods; varying vec3 crops;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\noasis=gardens; woods=planting.a; crops=planting.rgb;',
      );
    s.fragmentShader =
      `
uniform sampler2D earth,earthN,pasture,pastureN,region,localPaths;
uniform vec2 origin;
uniform float wet;
varying vec2 oasis;
varying float woods;
varying vec3 crops;
float hashLand(vec2 p){vec3 x=fract(p.xyx*.1031);x+=dot(x,x.yzx+33.33);return fract((x.x+x.y)*x.z);}
float landNoise(vec2 q){
 vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f);
 return mix(mix(hashLand(i),hashLand(i+vec2(1,0)),f.x),mix(hashLand(i+vec2(0,1)),hashLand(i+1.),f.x),f.y);
}
` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
 vec3 wPos=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
 vec2 q=wPos.xz;
 vec2 tex=q*vec2(.33,-.33);
 vec3 bed=texture2D(earth,tex).rgb;
 vec3 field=texture2D(pasture,tex*.83).rgb;
 vec2 wear=texture2D(pasture,tex*.24).rg;
 vec2 erosion=(bed.rg-.18)*1.5+(wear-.17)*2.4;
 vec2 uvRoad=(q+erosion-origin)/384.;
 vec3 lanes=mix(texture2D(region,(q+erosion+vec2(4992.,3712.))/vec2(9344.,5376.)).rgb,
                texture2D(localPaths,uvRoad).rgb,1.-smoothstep(.34,.49,max(abs(uvRoad.x-.5),abs(uvRoad.y-.5))));
 vec2 valley=vec2(q.x*.89+q.y*.68,q.y*.87-q.x*.71);
 float crown=landNoise(q*.21);
 float drift=landNoise(valley*.025);
 float soil=.42*drift+.36*landNoise(valley*.097)+.22*crown;
 float hedge=hashLand(floor(valley/vec2(36.,67.)+.14*landNoise(q*.04)));
 float survey=smoothstep(26.,100.,length(wPos-cameraPosition));
 float cultivated=smoothstep(.39,.68,landNoise(valley*.008))*(1.-woods);
 vec3 blades=mix(vec3(.19,.50,.37),vec3(.69,1.07,.59),smoothstep(.24,.74,soil));
 blades=mix(blades,mix(vec3(.3,.55,.29),vec3(1.06,1.02,.47),hedge),cultivated*.72);
 float tint=texture2D(pasture,tex*.123).r;
 vec3 grass=field*mix(vec3(.59,.94,.53)*(.46+2.*tint),blades,survey*.89);
 // The meadow shortens at 34 m and disappears at 48 m. Keep its colour
 // and the fallow strips in the ground as the camera pulls away.
 float cropFade=.32+.68*smoothstep(20.,45.,length(wPos-cameraPosition));
 vec3 harvest=crops.r*vec3(1.58,1.25,.54)+crops.g*vec3(.89,.95,.52)+crops.b*vec3(.34,.67,.31);
 grass=grass*(1.-dot(crops,vec3(cropFade)))+field*harvest*cropFade*(.77+.45*soil);
 // At distance replace individual crowns with their projected clumps and gaps.
 float grove=landNoise(valley*.14+drift*3.);
 float veil=smoothstep(.08,.93,woods+.42*(soil-.5)+.31*(grove-.5));
 vec3 leaves=mix(vec3(.009,.022,.013),vec3(.051,.116,.048),smoothstep(.26,.79,crown));
 leaves*=.72+.55*grove;
 grass=mix(grass,leaves,veil*(.28+.72*survey));
 float dry=smoothstep(1200.,1940.,q.x+(soil-.5)*370.)*smoothstep(-1300.,-760.,q.y);
 float snow=smoothstep(89.,118.,wPos.y+15.*(soil-.5));
 vec3 worldN=(vec4(normalize(vNormal),0.)*viewMatrix).xyz;
 float rock=smoothstep(.04,.29,1.-worldN.y+.07*(soil-.5));
 float shoreSand=1.-smoothstep(-.55,.0,wPos.y);
 grass=mix(grass,bed*vec3(1.26,1.08,.89),max(shoreSand,dry*.83));
 float dune=oasis.x;
 float garden=smoothstep(.08,.9,oasis.y+.15*(soil-.5));
 // Warp the crests with the same coarse ground noise as the underlying
 // sand. Fade fine ripples to broad drifts at tactical and district scales.
 float crest=valley.y*.76+18.*drift+5.*soil+wear.x;
 float bands=mix(.5+.5*sin(crest),drift,smoothstep(22.,105.,length(wPos-cameraPosition)));
 vec3 sand=mix(vec3(.97,.67,.44),vec3(1.76,1.47,1.02),smoothstep(.19,.84,soil+.09*bands));
 float grain=dot(bed,vec3(.11,.16,.06))+.11+.12*wear.x+.026*bands;
 grass=mix(grass,grain*sand,dune);
 grass=mix(grass,field*vec3(.62,.85,.34)*(.59+.59*soil),garden);
 vec3 stones=texture2D(map,vMapUv).rgb;
 grass=mix(grass,mix(bed,stones,.44)*mix(vec3(.59),vec3(.93,.68,.47),dune),rock);
 grass=mix(grass,vec3(.69,.76,.82)*(.61+.58*soil),snow*(1.-rock));
 float grit=landNoise(q*.81)*.68+landNoise(q*4.)*.32;
 float paved=smoothstep(.05,.92,lanes.r+.33*(grit-.5));
 float path=smoothstep(.06,.94,lanes.g);
 paved=max(paved,smoothstep(.45,.96,lanes.g)*smoothstep(.48,.68,grit)*.92);
 vec3 earthTrack=mix(bed*.53,vec3(.155,.092,.044),.33);
 earthTrack=mix(earthTrack,grain*vec3(.97,.66,.41),dune);
 vec3 paving=mix(mix(grass,earthTrack,path),stones*mix(vec3(.59),vec3(.86,.68,.51),dune),paved);
 float trackWeight=smoothstep(165.,880.,cameraPosition.y)*smoothstep(.07,.72,lanes.g);
 diffuseColor.rgb*=mix(paving,vec3(.39,.267,.145),trackWeight*.76)*(1.-.34*wet)*(1.-.50*lanes.b);
 `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
 #include <roughnessmap_fragment>
 roughnessFactor=mix(.94-.12*wet,.84-.46*wet,paved);
 `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
 vec3 relief=mix(mix(texture2D(pastureN,tex*.83).xyz,texture2D(earthN,tex).xyz,max(max(path,rock),dry*(1.-garden))),texture2D(normalMap,vNormalMapUv).xyz,paved)*2.-1.;
 relief.xy*=1.-.75*dune*(1.-max(max(rock,paved),garden));
 normal=normalize(tbn*relief);
 `,
        );
  };
  return mat;
}

// All adjoining tiles use identical heights and central-difference normals.
// Overlap by one sample just under the finer west terrain to close T-junctions.
function tile(scene, mat, i0, j0) {
  const nx = Math.min(64, cols - 1 - i0),
    nz = Math.min(64, rows - 1 - j0),
    stride = nx + 1;
  const ids = [];
  for (let j = 0; j < nz; j++) {
    const z = top + (j0 + j) * step;
    const edge = Math.min(west(z), west(z + step), west(z + step * 0.5));
    for (let i = 0; i < nx; i++) {
      const x = left + (i0 + i) * step,
        k = (j0 + j) * cols + i0 + i;
      if (x >= -2816 + step && x + 2 * step <= edge && z >= -640 + step && z + 2 * step <= 768)
        continue;
      if (Math.max(samples[k], samples[k + 1], samples[k + cols], samples[k + cols + 1]) < -3)
        continue;
      const a = j * stride + i;
      ids.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  if (!ids.length) return;
  const count = stride * (nz + 1),
    pos = new Float32Array(3 * count),
    normal = new Float32Array(3 * count),
    uv = new Float32Array(2 * count),
    // One normalized RGBA attribute. RGB holds crops and A holds tree cover.
    crops = new Uint8Array(count * 4),
    gardens = new Uint8Array(count * 2);
  for (let j = 0; j <= nz; j++) {
    const z = top + (j0 + j) * step,
      edge = west(z);
    for (let i = 0; i <= nx; i++) {
      const x = left + (i0 + i) * step,
        k = (j0 + j) * cols + i0 + i,
        a = j * stride + i;
      const overlap = Math.min(x + 2816, edge - x, z + 640, 768 - z);
      pos[a * 3] = x;
      // Only sink the rendered underlay. The east road still needs the original height samples.
      const underDistrict = z >= zMin && z <= zMax && x >= edge && x <= coast(z);
      pos[a * 3 + 1] = underDistrict
        ? Math.min(samples[k], -0.12)
        : samples[k] - 1.2 * smooth(overlap, 0, step);
      pos[a * 3 + 2] = z;
      const u = (samples[k - 1] ?? samples[k]) - (samples[k + 1] ?? samples[k]),
        v = (samples[k - cols] ?? samples[k]) - (samples[k + cols] ?? samples[k]);
      const r = 1 / Math.sqrt(u * u + 4 * step * step + v * v);
      normal[a * 3] = u * r;
      normal[a * 3 + 1] = step * 2 * r;
      normal[a * 3 + 2] = v * r;
      uv[a * 2] = x / 3.5;
      uv[a * 2 + 1] = z / 3.5;
      gardens[2 * a] = Math.round(aridity(x, z) * 255);
      gardens[2 * a + 1] = Math.round(irrigated(x, z) * 255);
      crops[a * 4 + 3] = crowns[k];
      if (samples[k] >= 0 && crowns[k] < 0.44 * 255) {
        const field = eastField(x, z);
        if (planting[field]) crops.set(planting[field], a * 4);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setAttribute('gardens', new T.BufferAttribute(gardens, 2, true));
  g.setAttribute('planting', new T.BufferAttribute(crops, 4, true));
  g.setIndex(ids);
  const mesh = new T.Mesh(g, mat);
  mesh.name = 'Ardea survey';
  mesh.receiveShadow = true;
  scene.add(mesh);
}
export function islandGround(scene, mats, roads, moisture, plots = []) {
  const region = mask(3072, 1792),
    local = mask(768, 768),
    origin = new T.Vector2(-1e5, -1e5);
  drawMask(region, left, top, (cols - 1) * step, (rows - 1) * step, roads, plots);
  trestles(scene, mats.wood);
  const material = terrainMaterial(mats.street, moisture, region, local, origin);
  for (let j = 0; j < rows - 1; j += 64)
    for (let i = 0; i < cols - 1; i += 64) tile(scene, material, i, j);
  return (cam) => {
    const { x, z, y } = cam.position;
    if (
      y > 220 ||
      !outer(x, z) ||
      Math.max(Math.abs(x - origin.x - 192), Math.abs(z - origin.y - 192)) < 100
    )
      return;
    origin.set(128 * Math.round(x / 128) - 192, 128 * Math.round(z / 128) - 192);
    drawMask(local, origin.x, origin.y, 384, 384, roads, plots);
  };
}

// Ten timber trestles. Cross planks, handrails and the carriage surface all
// follow the same arch as the walker, including the transition onto soil.
function trestles(scene, wood) {
  const parts = [],
    frame = new T.Object3D();
  function piece(x, y, z, w, h, d, angle, shade) {
    frame.position.set(x, y, z);
    frame.rotation.set(0, 0, angle);
    frame.scale.set(w, h, d);
    frame.updateMatrix();
    parts.push([frame.matrix.clone(), new T.Color(shade, shade * 0.94, shade * 0.85)]);
  }
  function beam(a, b, z, level, thickness, width, shade) {
    const h = deck(b) - deck(a);
    piece(
      (a + b) / 2,
      (deck(a) + deck(b)) / 2 + level,
      z,
      Math.hypot(b - a, h) + 0.01,
      thickness,
      width,
      Math.atan2(h, b - a),
      shade,
    );
  }
  const bay = span / 10;
  for (let i = 0; i <= 10; i++) {
    const a = i * bay;
    if (i > 0 && i < 10) {
      for (const side of [-1, 1]) {
        for (const z of [1.1, 2.46]) {
          const high = deck(a) - 0.49;
          piece(a, (high - 7) / 2, side * z, 0.38, high + 7, 0.38, 0, 0.53);
        }
        piece(a + side * 1.02, deck(a) - 1.56, side * 2.46, 2.83, 0.22, 0.28, side * 0.78, 0.64);
      }
      piece(a, deck(a) - 0.63, 0, 0.5, 0.32, 6.22, 0, 0.75);
    }
    if (i === 10) break;
    for (let j = 0; j < 26; j++) {
      const x = a + (j * bay) / 26,
        b = x + bay / 26;
      const shade = 0.76 + 0.16 * Math.sin(i * 70 + j * 53);
      piece(
        (b + x) / 2,
        (deck(b) + deck(x)) / 2 - 0.085,
        0,
        b - x - 0.006,
        0.17,
        5.87,
        Math.atan2(deck(b) - deck(x), b - x),
        shade,
      );
    }
    for (const side of [-1, 1]) {
      for (const z of [1.1, 2.46]) beam(a, a + bay, side * z, -0.34, 0.36, 0.33, 0.61);
      for (let j = 0; j < 3 + (i === 9 ? 1 : 0); j++) {
        const x = a + (j * bay) / 3,
          z = side * 2.76;
        piece(x, deck(x) + 0.4, z, 0.18, 1.48, 0.18, 0, 0.63);
        piece(x, deck(x) + 1.16, z, 0.225, 0.064, 0.225, 0, 0.96);
        piece(x, deck(x) + 0.94, z, 0.198, 0.085, 0.198, 0, 0.29);
      }
      beam(a, a + bay, side * 2.76, 1.05, 0.119, 0.14, 0.82);
      beam(a, a + bay, side * 2.76, 0.54, 0.085, 0.09, 0.67);
      beam(a, a + bay, side * 2.76, 0.09, 0.18, 0.22, 0.58);
    }
  }
  const mat = wood.clone();
  mat.vertexColors = false;
  const bridge = new T.InstancedMesh(new T.BoxGeometry(), mat, parts.length);
  bridge.name = 'Shipyard crossing';
  bridge.position.set(bx, 0, bz);
  bridge.rotation.y = -Math.atan2(along, across);
  bridge.castShadow = bridge.receiveShadow = true;
  parts.forEach(([matrix, color], i) => {
    bridge.setMatrixAt(i, matrix);
    bridge.setColorAt(i, color);
  });
  scene.add(bridge);
}
