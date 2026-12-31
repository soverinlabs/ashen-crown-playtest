import { loadCargo } from './cargo.js';
import { positions, place } from './life.js';
import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Water } from 'three/addons/objects/Water.js';
import { make } from './residents/model.js';
import { daylight, shadeStreet } from './daylight.js';
import { wear } from './street.js';
import { compact } from './residents/low.js';
import { town } from './town.js';
import { port } from './port.js';
import { market } from './market.js';
const params = new URLSearchParams(location.search),
  r = new T.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: import.meta.env.DEV && params.has('capture'),
  });
r.shadowMap.enabled = true;
r.shadowMap.type = T.PCFShadowMap;
r.toneMapping = T.AgXToneMapping;
r.toneMappingExposure = 1.22;
function resize() {
  r.setPixelRatio(Math.min(1, Math.sqrt(2073600 / (innerWidth * innerHeight))));
  r.setSize(innerWidth, innerHeight, false);
}
resize();
document.body.appendChild(r.domElement);
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(53, innerWidth / innerHeight, 0.045, 360);
const skyLoader = new HDRLoader();
scene.fog = new T.FogExp2(0xcbd4d9, 0.012);
const sun = new T.DirectionalLight(0xffe6c2, 4.45);
sun.position.set(21, 34, -42);
sun.target.position.set(0, 0, -10);
scene.add(sun, sun.target, new T.HemisphereLight(0xc4dcff, 0xffc79b, 0.42));
sun.castShadow = true;
sun.shadow.mapSize.setScalar(2048);
sun.shadow.normalBias = 0.023;
sun.shadow.bias = -0.00009;
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 33, bottom: -33, near: 1, far: 110 });
sun.shadow.camera.updateProjectionMatrix();
const mats = {},
  loader = new T.TextureLoader();
const [cargo, baked, sky] = await Promise.all([
  loadCargo(scene),
  daylight(loader, r.getContext()),
  skyLoader.loadAsync('/graphics-art/maps/sky.hdr'),
  ...['roof', 'plaster', 'wood', 'stone', 'street'].map(async (name) => {
    const [map, normalMap, roughnessMap] = await Promise.all(
      ['Diffuse', 'nor_gl', 'Rough'].map(async (k) => {
        const m = await loader.loadAsync('/graphics-art/maps/' + name + k + '.webp');
        m.wrapS = m.wrapT = T.RepeatWrapping;
        m.anisotropy = 8;
        return m;
      }),
    );
    map.colorSpace = T.SRGBColorSpace;
    mats[name] = new T.MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap,
      roughness: name === 'street' ? 0.75 : 1,
    });
  }),
]);
sky.mapping = T.EquirectangularReflectionMapping;
scene.environment = sky;
scene.background = sky;
scene.backgroundIntensity = 0.66;
scene.environmentIntensity = 0.46;
let random = () => T.MathUtils.seededRandom();
T.MathUtils.seededRandom(7256);
function ground(x, z, w, h) {
  const g = new T.PlaneGeometry(w, h, Math.ceil(w * 3), Math.ceil(h * 3));
  g.rotateX(-Math.PI / 2);
  g.translate(x, 0, z);
  const a = g.attributes.position,
    c = [];
  for (let i = 0; i < a.count; i++) {
    const u = a.getX(i),
      v = a.getZ(i),
      edge = Math.abs(u);
    g.attributes.uv.setXY(i, u / 3.5, v / 3.5);
    const dirt =
      0.83 +
      0.08 * Math.sin(u * 3 + Math.sin(v)) +
      0.06 * Math.sin(v * 1.2 + u) +
      random() * 0.08 -
      0.3 * Math.exp(-Math.pow(edge - 4.6, 2));
    c.push(dirt, dirt * 0.97, dirt * 0.91);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  mats.street.vertexColors = true;
  const m = new T.Mesh(g, mats.street);
  m.receiveShadow = true;
  scene.add(m);
}
wear(scene, mats.street, baked.relief);
ground(-10, -13, 30, 94);
ground(40, -36, 70, 50);
const wave = (x, z, t) =>
  0.057 * Math.sin(0.74 * x + z * 0.38 + t * 1.28) +
  0.031 * Math.cos(z * 1.7 - x * 0.32 - t * 1.82);
const texels = new Uint8Array(256 * 256 * 4),
  terms = Array.from({ length: 36 }, (_, i) => [
    Math.floor(random() * (i + 1) + 1),
    Math.floor(random() * 2 * (i + 1) - i),
    random() * 6,
  ]);
for (let i = 0; i < 65536; i++) {
  let a = 0,
    b = 0;
  for (const [u, v, p] of terms) {
    const s = Math.sin((((i % 256) * u + (i >> 8) * v) * Math.PI) / 128 + p) / Math.hypot(u, v);
    a += u * s;
    b += v * s;
  }
  texels.set([128 + a * 10, 128 + b * 10, 247, 255], i * 4);
}
const ripples = new T.DataTexture(texels, 256, 256);
ripples.wrapS = ripples.wrapT = T.RepeatWrapping;
ripples.magFilter = T.LinearFilter;
ripples.minFilter = T.LinearMipMapLinearFilter;
ripples.generateMipmaps = true;
ripples.needsUpdate = true;
const sea = new Water(new T.PlaneGeometry(220, 170, 285, 220), {
  textureWidth: 640,
  textureHeight: 360,
  waterNormals: ripples,
  sunDirection: sun.position.clone().sub(sun.target.position).normalize(),
  waterColor: 0x0f5858,
  distortionScale: 0.72,
  fog: true,
});
sea.material.uniforms.size.value = 15.8;
sea.material.vertexShader = sea.material.vertexShader
  .replace(
    'worldPosition = mirrorCoord.xyzw;',
    `
 vec2 q=mirrorCoord.xz;
 mirrorCoord.y += .057*sin(.74*q.x+q.y*.38+time*1.28)+.031*cos(q.y*1.7-q.x*.32-time*1.82);
 worldPosition=mirrorCoord;`,
  )
  .replace('modelViewMatrix * vec4( position, 1.0 )', 'viewMatrix * worldPosition');
// The hull and quay shelter the water from the sky.
sea.material.fragmentShader = sea.material.fragmentShader.replace(
  'vec3 outgoingLight = albedo;',
  `
  vec2 q = worldPosition.xz;
  float hull = length((q-vec2(13.31,1.23))/vec2(2.28,7.65));
  float wall = min(abs(q.x-5.),abs(q.y+11.));
  float shelter = min(smoothstep(.85,1.45,hull),smoothstep(.0,2.4,wall));
  float wake = 1.-smoothstep(.01,.07,abs(hull-1.+noise.x*.08));
  vec3 outgoingLight = albedo*mix(vec3(.44,.53,.56),vec3(1.),shelter)
    +vec3(.19,.24,.22)*wake*smoothstep(.13,.48,noise.z);
`,
);
sea.rotation.x = -Math.PI / 2;
sea.position.set(35, -1.2, 74);
scene.add(sea);
const city = town(scene, mats);
const ships = port(scene, mats, cargo, wave),
  stalls = market(scene, mats, cargo);
shadeStreet(scene, baked, mats.street);
const cast = [];
const canvas = document.createElement('canvas');
canvas.width = canvas.height = 64;
const ctx = canvas.getContext('2d'),
  grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
grad.addColorStop(0, '#211812dd');
grad.addColorStop(1, '#21181200');
ctx.fillStyle = grad;
ctx.fillRect(0, 0, 64, 64);
const pad = new T.Mesh(
  new T.PlaneGeometry(0.36, 0.51),
  new T.MeshBasicMaterial({
    map: new T.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
  }),
);
pad.rotation.x = -Math.PI / 2;
// Match the fountain plinth and the three stone feet under the orchard bench.
function groundContact(x, z, width, depth) {
  const mark = pad.clone();
  mark.scale.set(width / 0.36, depth / 0.51, 1);
  mark.position.set(x, 0.008, z);
  scene.add(mark);
}
groundContact(-0.68, -46.69, 4.15, 4.15);
groundContact(0, 28.13, 4.9, 1.42);
for (const x of [-1.43, 0, 1.43]) groundContact(x, 28.13, 0.91, 1.23);
document.querySelector('#status').textContent = 'Preparing the market…';
await Promise.all(
  positions.map(async ([id, x, z, yaw, mode = 'idle', job]) => {
    const m = await make(id, job, mode === 'work');
    const contacts = [];
    m.actor.traverse((b) => {
      if (b.isBone && /(Left|Right)Foot$/.test(b.name)) {
        const mark = pad.clone();
        contacts.push({ b, mark });
        scene.add(mark);
      }
    });
    scene.add(m.root);
    m.root.rotation.y = yaw;
    cast.push({ low: await compact(m.actor), m, x, z, yaw, mode, contacts });
    document.querySelector('progress').value = cast.length;
  }),
);
const path = new T.CatmullRomCurve3(
  [
    [0.3, 1.66, 10],
    [0.1, 1.65, 6],
    [0, 1.61, 2],
    [0.06, 1.58, -3],
    [0.1, 1.67, -8],
    [0.2, 1.8, -13],
    [0.05, 2.4, -18],
  ].map((v) => new T.Vector3(...v)),
);
const aim = new T.CatmullRomCurve3(
  [
    [11, 3, 0],
    [5, 1.9, 0],
    [-2, 1.4, -3],
    [-3, 1.38, -7],
    [0, 1.68, -15],
    [-2.4, 1.45, -20],
    [0.5, 4.8, -33],
  ].map((v) => new T.Vector3(...v)),
);
const point = new T.Vector3(),
  dir = new T.Vector3();
function draw(t, manual = false) {
  if (!manual) {
    const u = Math.min(1, t / 19);
    cam.position.copy(path.getPoint(u));
    cam.lookAt(aim.getPoint(u));
  }
  cam.getWorldDirection(dir);
  sea.visible = cam.position.z > -12 || dir.z > -0.78;
  sea.material.uniforms.time.value = t;
  city.userData.fountain?.(t);
  ships?.(t);
  stalls?.(t);
  for (const { m, x, z, yaw, mode, contacts, low } of cast) {
    const time = place(m, x, z, yaw, mode, t + m.person.phase * 2);

    const dist = m.root.position.distanceTo(cam.position),
      far = dist > 9.5;
    const visible = point.copy(m.root.position).sub(cam.position).dot(dir) > -1.5 || dist < 4.2;
    m.root.visible = visible;
    for (const { mark } of contacts) mark.visible = visible;
    if (!visible) continue;
    low(far);
    m.update(time, mode, !far);
    for (const { b, mark } of contacts) {
      b.getWorldPosition(point);
      mark.position.set(point.x, 0.009, point.z + 0.04 * Math.cos(m.root.rotation.y));
    }
  }
  r.render(scene, cam);
  return r.domElement;
}
// Upload the near rigs and shadow variants before enabling input.
document.querySelector('#status').textContent = 'Lighting the waterfront…';
r.domElement.style.visibility = 'hidden';
for (const t of [0, 3, 6, 9, 12, 15, 19, 0]) {
  draw(t);
  await new Promise((resolve) => requestAnimationFrame(resolve));
}
for (const z of [-36, -44, -19, 26, 9]) {
  cam.position.set(0, 1.66, z);
  cam.rotation.set(0, z === -44 ? 0 : Math.PI, 0);
  draw(0, true);
  await new Promise((resolve) => requestAnimationFrame(resolve));
}
r.domElement.style.visibility = 'visible';
document.querySelector('#load').remove();
const hint = document.querySelector('#hint');
const touch = matchMedia('(pointer:coarse)').matches;
hint.textContent = touch
  ? 'Slide left thumb to walk · Drag right to look'
  : 'WASD to walk · Drag or use arrow keys to look · Shift to run';
hint.hidden = false;
const keys = new Set(),
  pointers = new Map();
let last = performance.now(),
  time = 0,
  travelX = 0,
  travelZ = 0;
cam.position.set(0, 1.66, 9);
cam.rotation.order = 'YXZ';
cam.rotation.set(0.056, -0.49, 0);
function stop() {
  keys.clear();
  pointers.clear();
  travelX = travelZ = 0;
}
onkeydown = (e) => {
  keys.add(e.code);
  hint.style.opacity = 0;
};
onkeyup = (e) => keys.delete(e.code);
onblur = stop;
document.addEventListener('visibilitychange', stop);
onpointerdown = (e) => {
  r.domElement.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, {
    x: e.clientX,
    y: e.clientY,
    move: e.pointerType === 'touch' && e.clientX < innerWidth / 2,
  });
  hint.style.opacity = 0;
};
onpointerup = onpointercancel = (e) => {
  if (pointers.get(e.pointerId)?.move) travelX = travelZ = 0;
  pointers.delete(e.pointerId);
};
onpointermove = (e) => {
  const start = pointers.get(e.pointerId);
  if (!start) return;
  const dx = e.clientX - start.x,
    dz = e.clientY - start.y;
  if (start.move) {
    travelX = T.MathUtils.clamp(dx / 60, -1, 1);
    travelZ = T.MathUtils.clamp(dz / 60, -1, 1);
  } else {
    cam.rotation.y -= dx * 0.004;
    cam.rotation.x = T.MathUtils.clamp(cam.rotation.x - dz * 0.004, -1, 1);
    start.x = e.clientX;
    start.y = e.clientY;
  }
};
onresize = () => {
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  resize();
};
const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
function loop(now) {
  const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.05);
  last = now;
  cam.rotation.y += dt * 1.45 * axis('ArrowLeft', 'ArrowRight');
  const dx = axis('KeyD', 'KeyA') + travelX,
    dz = axis('KeyS', 'KeyW') + axis('ArrowDown', 'ArrowUp') + travelZ,
    c = Math.cos(cam.rotation.y),
    s = Math.sin(cam.rotation.y);
  const step = (dt * (keys.has('ShiftLeft') ? 5.2 : 2.8)) / Math.max(1, Math.hypot(dx, dz));
  let z = T.MathUtils.clamp(cam.position.z + step * (dz * c - dx * s), -44.9, 26);
  let limit = 1.55 - 0.63 * T.MathUtils.smoothstep(-z, 38, 41);
  // Ease toward the middle before meeting an oncoming pedestrian.
  for (const { m } of cast) {
    const a = m.root.position;
    if (Math.abs(a.x) < 1.1)
      limit = Math.min(limit, 0.48 + 1.07 * T.MathUtils.smoothstep(Math.abs(z - a.z), 0.6, 2.7));
  }
  let x = T.MathUtils.clamp(cam.position.x + step * (dx * c + dz * s), -limit, limit);
  for (const { m } of cast) {
    const a = m.root.position;
    const d = Math.hypot(x - a.x, z - a.z);
    if (d < 0.56) {
      const push = 0.56 / Math.max(d, 0.001) - 1;
      x = T.MathUtils.clamp(x + (x - a.x) * push, -limit, limit);
      z = T.MathUtils.clamp(z + (z - a.z) * push, -44.9, 26);
    }
  }
  cam.position.set(x, 1.66, z);
  draw((time += dt), true);
  requestAnimationFrame(loop);
}
if (import.meta.env.DEV && params.has('capture'))
  Object.assign(window, { draw, cam, scene, r, cast, ready: true });
else requestAnimationFrame(loop);
