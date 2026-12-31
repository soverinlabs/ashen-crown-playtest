import * as T from 'three';
import { jobs } from '../people.mjs';
import { loadBase } from '../model.js';

// Only bind-pose data here. Lighting, eye reflections and the response of
// individual materials still follow the scene and its moving light sources.
const smooth = T.MathUtils.smoothstep;
const bell = (x) => Math.exp(-x * x);
const byte = (v) => Math.max(0, Math.min(255, Math.round(255 * v)));

function complexion(body, eyes) {
  // personalize() owns a geometry per head. Keep its shared UVs and morphs.
  const g = body.geometry,
    p = g.attributes.position;
  const c = new Uint8Array(p.count * 3);
  c.fill(255);
  const center = eyes.geometry.boundingBox.getCenter(new T.Vector3());
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)),
      v = p.getY(i) - center.y,
      z = p.getZ(i) - center.z;
    if (v < -0.15 || v > 0.09 || x > 0.115) continue;
    const front = smooth(z, -0.059, -0.011);
    const cheek = bell((x - 0.044) / 0.024) * bell((v + 0.028) / 0.021);
    const nose = bell(x / 0.014) * bell((v + 0.034) / 0.018);
    const ear = smooth(x, 0.057, 0.076) * bell((v + 0.02) / 0.034) * bell((z + 0.062) / 0.038);
    const orbit = bell((x - 0.033) / 0.023) * bell((v - 0.002) / 0.014);
    const warm = front * (cheek + 0.82 * nose) + ear;
    const shade = 1 - 0.19 * front * orbit;
    c[3 * i] = byte(shade);
    c[3 * i + 1] = byte(shade * (1 - 0.155 * warm));
    c[3 * i + 2] = byte(shade * (1 - 0.112 * warm));
  }
  g.setAttribute('color', new T.BufferAttribute(c, 3, true));
  body.material.vertexColors = true;
}

// Creases retain less light and protruding seams wear faster. Derive this
// broad variation once per garment from its local bend, never world height.
const tailored = new WeakMap();
function folds(mesh) {
  const g = mesh.geometry;
  if (!tailored.has(g)) {
    const { position: p, normal: n } = g.attributes,
      idx = g.index.array;
    const bends = new Float32Array(p.count),
      count = new Uint16Array(p.count);
    function edge(a, b) {
      const x = p.getX(b) - p.getX(a),
        y = p.getY(b) - p.getY(a),
        z = p.getZ(b) - p.getZ(a);
      const value =
        (x * (n.getX(b) - n.getX(a)) + y * (n.getY(b) - n.getY(a)) + z * (n.getZ(b) - n.getZ(a))) /
        Math.sqrt(x * x + y * y + z * z + 0.000025);
      bends[a] += value;
      bends[b] += value;
      count[a]++;
      count[b]++;
    }
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i],
        b = idx[i + 1],
        d = idx[i + 2];
      edge(a, b);
      edge(b, d);
      edge(d, a);
    }
    const c = new Uint8Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const bend = bends[i] / (count[i] || 1);
      const exposure = 0.9 + 0.1 * smooth(bend, 0.035, 0.5) - 0.29 * smooth(-bend, 0.01, 0.48);
      c.fill(byte(exposure), 3 * i, 3 * i + 3);
    }
    const copy = new T.BufferGeometry();
    copy.index = g.index;
    copy.groups = g.groups;
    for (const [k, a] of Object.entries(g.attributes)) copy.setAttribute(k, a);
    copy.setAttribute('color', new T.BufferAttribute(c, 3, true));
    tailored.set(g, copy);
  }
  mesh.geometry = tailored.get(g);
  mesh.material.color.multiplyScalar(1.08);
  mesh.material.vertexColors = true;
}

// The same material covers the helmet, pauldrons and buckles. Reuse
// the same two mipmapped atlases across occupations, including bare hats.
const loader = new T.TextureLoader();
const sheets = new Map();
function sheet(kind) {
  if (!sheets.has(kind)) {
    const url =
      kind === 'steel'
        ? new URL('./finishsteel.jpg', import.meta.url)
        : new URL('./finishwool.jpg', import.meta.url);
    sheets.set(
      kind,
      loader.loadAsync(url.href).then((t) => {
        // Authored as linear reflectance multipliers, not display colours.
        t.anisotropy = 2;
        t.wrapS = t.wrapT = T.RepeatWrapping;
        return t;
      }),
    );
  }
  return sheets.get(kind);
}

// Finery positions the crown in head-bone space. Keep its accent band
// outside the rippled straw even where the brim is widest.
async function fitHat(actor, hat, job, base) {
  const center = actor.getObjectByName('Eyes').geometry.boundingBox.getCenter(new T.Vector3());
  const scale = (actor.getObjectByName('Body').geometry.boundingBox.max.y - center.y) / 0.109;
  center.z -= 0.085 * scale;
  const kind = hat.material.metalness > 0.5 ? 'helmet' : jobs[job][1];
  if (kind === 'cap') {
    // The crown's bottom two rings are tilted. Tuck them into the level band.
    const { position: p, uv } = hat.geometry.attributes;
    const bind = new T.Matrix4().multiplyMatrices(
      actor.matrixWorld.clone().invert(),
      hat.parent.matrixWorld,
    );
    const inverse = bind.clone().invert(),
      v = new T.Vector3();
    let stride = 1;
    while (stride < p.count && uv.getX(stride) === 0) stride++;
    for (let i = 0; i < p.count; i += stride) {
      if (i && uv.getX(i) === 0) break;
      for (let ring = 0; ring < 2; ring++) {
        const j = i + ring;
        v.fromBufferAttribute(p, j).applyMatrix4(bind);
        v.x = center.x + (v.x - center.x) * 0.87;
        v.z = center.z + (v.z - center.z) * 0.87;
        v.y = center.y + scale * (ring === 0 ? 0.039 : 0.053);
        v.applyMatrix4(inverse);
        p.setXYZ(j, v.x, v.y, v.z);
      }
    }
  }
  if (kind === 'straw') {
    const { position: p, uv } = hat.geometry.attributes;
    const bind = new T.Matrix4().multiplyMatrices(
      actor.matrixWorld.clone().invert(),
      hat.parent.matrixWorld,
    );
    const inverse = bind.clone().invert(),
      v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      const h = (uv.getY(i) - 0.4) / 1.2;
      if (h < 0.0547 || h > 0.0941) continue;
      v.fromBufferAttribute(p, i).applyMatrix4(bind);
      const radius = Math.hypot(v.x - center.x, (v.z - center.z) / 1.1) / scale;
      // Match the profile of the brim instead of letting each thin braid
      // float at its own angle above the cloth.
      if (radius > 0.11 && radius < 0.195 && Math.abs(h - 0.057) > 0.0001) {
        const brim =
          radius > 0.142
            ? 0.057 - ((radius - 0.142) * 0.007) / 0.06
            : 0.066 - ((radius - 0.098) * 0.009) / 0.044;
        v.y =
          center.y + scale * (brim + 0.001 + 0.014 * radius * Math.cos(6 * Math.PI * uv.getX(i)));
        v.applyMatrix4(inverse);
        p.setXYZ(i, v.x, v.y, v.z);
        continue;
      }
      if (radius > 0.106 || radius < 0.095 || Math.abs(h - 0.066) < 0.0001) continue;
      v.x = center.x + (v.x - center.x) * 1.045;
      v.z = center.z + (v.z - center.z) * 1.045;
      v.applyMatrix4(inverse);
      p.setXYZ(i, v.x, v.y, v.z);
    }
  }
  // Maintain the original fringe below the rim. Pull in only the
  // portion above it. The uncompressed source is already in the rig cache.
  const lowBand = (kind === 'cap' || kind === 'wrap') && (base === 8 || base === 10);
  const source = await loadBase(base);
  for (const name of ['Hair', 'Hairline']) {
    const hair = actor.getObjectByName(name);
    if (!hair) continue;
    const p = hair.geometry.attributes.position,
      src = source.getObjectByName(name).geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const h = (src.getY(i) - center.y) / scale;
      if (h <= (lowBand ? -0.012 : 0.018)) continue;
      const blend = lowBand ? smooth(h, -0.012, 0.006) : smooth(h, 0.018, 0.032);
      const tuck = lowBand ? smooth(h, -0.005, 0.02) : smooth(h, 0.038, 0.076);
      const x = src.getX(i) - center.x,
        z = src.getZ(i) - center.z;
      const radius = Math.hypot(x, z / 1.16) / scale;
      const shrink = 1 - tuck * Math.max(0, 1 - 0.085 / radius);
      const y =
        center.y +
        scale *
          (h - 0.038 * smooth(h, 0.054, 0.138) - (lowBand ? 0.01 * smooth(h, 0.005, 0.037) : 0));
      p.setXYZ(
        i,
        T.MathUtils.lerp(p.getX(i), center.x + x * shrink, blend),
        T.MathUtils.lerp(p.getY(i), y, blend),
        T.MathUtils.lerp(p.getZ(i), center.z + z * shrink, blend),
      );
    }
    hair.geometry.computeBoundingBox();
    hair.geometry.computeBoundingSphere();
  }
}

function fitLayers(actor, base) {
  if (base !== 2) return;
  if (actor.getObjectByName('WrapBandR')) {
    // The lower braid must pass over the crossing shoulder strap.
    const p = actor.getObjectByName('Hair').geometry.attributes.position;
    for (let i = 0; i < p.count; i++)
      p.setZ(i, p.getZ(i) - 0.046 * smooth(1.51 - p.getY(i), 0, 0.19));
  }
  if (actor.getObjectByName('WrapMantle') && actor.getObjectByName('WrapJewel')) {
    actor.traverse((m) => {
      if (!m.isMesh || !/^Wrap(Mantle|Jewel)/.test(m.name)) return;
      m.geometry = m.geometry.clone();
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i);
        const across = smooth(Math.abs(x), 0.09, 0.2);
        const width = smooth(1.46 - y, 0.01, 0.11);
        p.setXYZ(
          i,
          x * (1 + 0.043 * width),
          y + 0.038 * across,
          z + 0.039 * width * smooth(z, 0.02, 0.12),
        );
      }
    });
  }
}

// dress() already owns a sleeve-adjusted tunic per actor. Fit its neckline
// inside the trimmed shoulder edge and blend out before the sleeve and chest.
function fitCollar(actor) {
  const g = actor.getObjectByName('male_boho').geometry;
  const p = g.attributes.position;
  const eye = actor.getObjectByName('Eyes').geometry.boundingBox.getCenter(new T.Vector3()).y;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const neck = (1 - smooth(Math.abs(x), 0.115, 0.205)) * (1 - smooth(eye - y, 0.18, 0.26));
    // The back already follows the shoulder blades. Pulling it forward
    // with the chest put the tunic inside the skin during the guard's stride.
    if (neck > 0) {
      const back = smooth(-z, 0.004, 0.033);
      const depth = z * (1 - 0.15 * neck * (1 - back)) - 0.006 * neck * back;
      p.setXYZ(i, x * (1 - 0.47 * neck), y + 0.012 * neck, depth);
    }
  }
}

export async function finish(actor, id, base, job) {
  if (base % 2) fitCollar(actor);
  fitLayers(actor, base);
  const hat = actor.getObjectByName('Headwear');
  if (hat) await fitHat(actor, hat, job, base);
  const trim = hat || actor.getObjectByName('Boot strap');
  if (trim) {
    const m = trim.material;
    const metal = m.metalness > 0.5;
    m.map = await sheet(metal ? 'steel' : 'wool');
    if (metal) m.color.multiplyScalar(1.12);
    else m.color.setScalar(0.8);
  }
  complexion(actor.getObjectByName('Body'), actor.getObjectByName('Eyes'));
  actor.traverse((m) => {
    if (!m.isMesh) return;
    const mat = m.material;
    for (const tex of [mat.map, mat.normalMap, mat.roughnessMap]) {
      if (tex && tex.anisotropy < 2) tex.anisotropy = 2;
    }
    if (m.name === 'Body') {
      mat.specularIntensity = 0.55;
      mat.normalScale.multiplyScalar(0.85);
    } else if (m.name === 'Eyes') {
      mat.roughness = 0.21;
      mat.specularIntensity = 0.37;
    } else if (m.name === 'Hair' || m.name === 'Hairline') {
      mat.specularIntensity = base === 5 ? 0.125 : 0.25;
      mat.roughness = base === 5 ? 0.85 : 0.74;
      mat.color.multiplyScalar(1.26);
      if (mat.normalMap) mat.normalScale.multiplyScalar(0.66);
    } else if (m.name === 'Lashes' || m.name === 'Brows') {
      mat.alphaToCoverage = true;
      mat.alphaTest = m.name === 'Brows' ? 0.39 : 0.54;
    } else if (/coat$|tunic$|boots$|pants$/.test(mat.name)) {
      folds(m);
      if (/boots$/.test(mat.name)) mat.roughness = 0.65;
    } else if (/hide$/.test(mat.name)) mat.roughness = 0.59;
  });
}
