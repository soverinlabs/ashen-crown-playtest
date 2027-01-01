import { wharf } from './sabrathaPort.js';
import { sites as islandSites } from './islandSites.js';
import { westSites } from './westGeo.js';
import { survey } from './survey.js';
import { move, clusters, axis as roadX } from './corridor.js';
import { pitch as streetPitch } from './boom.js';
import { lead } from './leads.js';
import { region } from './region.js';
import { sites } from './sites.js';
import { handoff } from './handoff.js';
import { tide } from './tide.js';
import { harbourShadows } from './shadows.js';
import { exchange } from './exchange.js';
import { traveller, open } from './traveller.js';
import { weather } from './weather.js';
import { visits } from './visits.js';
import { horses } from './horses.js';
import { Picture } from './picture.js';
import { loadCargo } from './cargo.js';
import { positions, place } from './life.js';
import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Water } from 'three/addons/objects/Water.js';
import { make } from './residents/model.js';
import { daylight, districtLight, shadeStreet } from './daylight.js';
import { wear } from './street.js';
import { compact } from './residents/low.js';
import { town } from './town.js';
import { port } from './port.js';
import { market } from './market.js';
const params = new URLSearchParams(location.search),
  layout = params.get('walk') === 'harbour' ? null : region(),
  r = new T.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: import.meta.env.DEV && params.has('capture'),
  });
const trialMode =
  layout &&
  (location.pathname.replace(/\/$/, '') === '/trial'
    ? params.get('trial') || 'plus'
    : params.get('trial'));
if (trialMode && !params.has('as')) params.set('as', 'Cassian');
r.shadowMap.enabled = true;
r.shadowMap.type = T.PCFShadowMap;
r.toneMapping = T.AgXToneMapping;
r.toneMappingExposure = 1.22;
const picture = r.extensions.has('EXT_color_buffer_float') ? new Picture(r) : null;
function resize() {
  r.setPixelRatio(Math.min(1, Math.sqrt(2073600 / (innerWidth * innerHeight))));
  r.setSize(innerWidth, innerHeight, false);
  picture?.resize(r.domElement.width, r.domElement.height);
}
resize();
document.body.appendChild(r.domElement);
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(53, innerWidth / innerHeight, layout ? 0.25 : 0.045, 360);
const skyLoader = new HDRLoader();
scene.fog = new T.FogExp2(0xcbd4d9, 0.012);
const sun = new T.DirectionalLight(0xffd6a1, 5.95);
sun.position.set(layout ? 9 : 26, layout ? 23 : 19, -54);
sun.target.position.set(0, 0, -10);
scene.add(sun, sun.target, new T.HemisphereLight(0xc4dcff, 0xffc79b, 0.42));
sun.castShadow = true;
sun.shadow.mapSize.setScalar(4096);
sun.shadow.normalBias = 0.014;
sun.shadow.bias = -0.00005;
Object.assign(sun.shadow.camera, { left: -36, right: 30, top: 33, bottom: -33, near: 1, far: 110 });
sun.shadow.camera.updateProjectionMatrix();
const updateShadows = harbourShadows(scene, sun, !!layout);
const mats = {},
  loader = new T.TextureLoader();
// Start rig downloads alongside the environment, preserving resident order.
const residents = Promise.all(
  [[52, 0, 0, 0, 'walk', 17], ...(layout ? [] : positions)].map(([id, , , , mode, job]) =>
    layout ? lead(params) : make(id, job, mode === 'work'),
  ),
);
const [cargo, baked, sky, models] = await Promise.all([
  loadCargo(scene, layout ? 512 : 32),
  (layout ? districtLight : daylight)(loader, r.getContext()),
  skyLoader.loadAsync('/graphics-art/maps/sky.hdr'),
  residents,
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
const moisture = { value: 0 };
if (!layout) {
  wear(scene, mats.street, baked.relief, moisture);
  ground(-10, -13, 30, 94);
  ground(40, -36, 70, 50);
}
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
// Keep metre-spaced vertices near boats and extend the outer rings to the far plane.
function seaGrid() {
  const g = new T.PlaneGeometry(256, 256, 256, 256);
  const p = g.attributes.position;
  const spread = (v) =>
    v +
    (Math.sign(v) * Math.max(0, Math.abs(v) - 80) ** 2) / 8 +
    Math.sign(v) * Math.max(0, Math.abs(v) - 116) ** 3 * 2;
  for (let i = 0; i < p.count; i++) p.setXY(i, spread(p.getX(i)), spread(p.getY(i)));
  return g;
}
const sea = new Water(layout ? seaGrid() : new T.PlaneGeometry(220, 170, 285, 220), {
  textureWidth: 640,
  textureHeight: 360,
  waterNormals: ripples,
  sunDirection: sun.position.clone().sub(sun.target.position).normalize(),
  waterColor: 0x0f5858,
  distortionScale: 0.72,
  fog: true,
});
sea.material.uniforms.size.value = 15.8;
// The hull and quay shelter the water from the sky.
tide(sea, !!layout, trialMode === 'plus' || trialMode === 'place');
sea.rotation.x = -Math.PI / 2;
if (layout) sea.position.set(18, -1.2, 0);
else sea.position.set(35, -1.2, 74);
sea.renderOrder = 90;
scene.add(sea);
const skyTime = weather(scene, sky, sun, sea, moisture, !!layout);
const city = !layout && town(scene, mats, cargo);
const ships = !layout && port(scene, mats, cargo, wave),
  stalls = !layout && market(scene, mats, cargo);

const cast = [];
const canvas = document.createElement('canvas');
canvas.width = canvas.height = 64;
const ctx = canvas.getContext('2d'),
  grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
grad.addColorStop(0, '#000000f4');
grad.addColorStop(0.42, '#00000097');
grad.addColorStop(1, '#00000000');
ctx.fillStyle = grad;
ctx.fillRect(0, 0, 64, 64);
const pad = new T.Mesh(
  new T.PlaneGeometry(0.44, 0.62),
  new T.MeshBasicMaterial({
    map: new T.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
  }),
);
pad.rotation.x = -Math.PI / 2;
const herd = !layout && (await horses(scene, pad));

// Match the fountain plinth and the three stone feet under the orchard bench.
function groundContact(x, z, width, depth) {
  const mark = pad.clone();
  mark.scale.set(width / 0.44, depth / 0.62, 1);
  mark.position.set(x, 0.008, z);
  scene.add(mark);
}
if (!layout) {
  groundContact(-0.68, -46.69, 4.15, 4.15);
  groundContact(0, 28.13, 4.9, 1.42);
  for (const x of [-1.43, 0, 1.43]) groundContact(x, 28.13, 0.91, 1.23);
}
function attach(m) {
  const contacts = [];
  m.actor.traverse((b) => {
    if (b.isBone && /(Left|Right)Foot$/.test(b.name)) {
      const mark = pad.clone();
      mark.visible = false;
      contacts.push({ b, mark });
      scene.add(mark);
    }
  });
  scene.add(m.root);
  return contacts;
}
const player = models[0];
cam.userData.rtsPreview = !!layout && !params.has('capture') && params.get('view') !== 'walk';
const follow = await traveller(player, cast, cam, attach(player), layout);
player.root.visible = false;
document.querySelector('progress').max = positions.length;
document.querySelector('#status').textContent = 'Preparing the market…';
await Promise.all(
  (layout ? [] : positions).map(async ([, x, z, yaw, mode = 'idle'], index) => {
    const m = models[index + 1];
    const contacts = attach(m);
    m.root.rotation.y = yaw;
    cast.push({ low: await compact(m.actor), m, x, z, yaw, mode, contacts });
    document.querySelector('progress').value = cast.length;
  }),
);
const area = layout
  ? await (
      await import('./district.js')
    ).district(scene, mats, cargo, wave, moisture, pad, layout, player, cam, baked)
  : null;
if (area) {
  cast.push(...area.crowd.cast);
  const { riding } = await import('./riding.js');
  follow.ride = await riding(scene, player, layout, cast, cam, area, follow.blocked);
} else shadeStreet(scene, baked, mats.street, moisture);
const trial =
  trialMode && trialMode !== 'base'
    ? await (
        await import('./dockTrial.js')
      ).dockTrial({
        scene,
        layout,
        cam,
        mats,
        cargo,
        player,
        area,
        pad,
        params,
        trialMode,
        walkers: cast,
      })
    : null;
const touch = matchMedia('(pointer:coarse)').matches;
const talk = !layout && exchange(player, cam, follow.blocked);
const transfer = !layout && handoff(cam, scene, player);
const seed = params.has('seed')
  ? Number(params.get('seed')) >>> 0
  : crypto.getRandomValues(new Uint32Array(1))[0];
const site = !layout && sites(scene, player, touch, wave);
const visit = !layout && visits(player.root, cast, herd, touch, talk, transfer, seed);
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
  if (!layout) talk.frame(t);
  cam.getWorldDirection(dir);
  const conditions = skyTime(t, cam);
  // Distant roof and forest shadows merge into the land at island scale.
  // Compensate gradually above the rooftops, preserving the walking exposure.
  const aerial = cam.userData.survey ? T.MathUtils.smoothstep(cam.position.y, 95, 1700) : 0;
  r.toneMappingExposure = 1.22 + 0.32 * aerial;
  if (cam.userData.survey)
    scene.fog.density /= 1 + Math.max(0, cam.position.y - 5) / (23 - 9 * aerial);
  updateShadows(cam, import.meta.env.DEV && params.has('capture'));
  if (area) {
    sea.position.set(Math.round(cam.position.x), -1.2, Math.round(cam.position.z));
    // Keep the actor framed when a wall or trunk forces the camera forward.
    // Restore the requested pitch so walking away does not change mouse aim.
    const pitch = cam.rotation.x;
    const pos = player.root.position;
    const distance = Math.hypot(cam.position.x - pos.x, cam.position.z - pos.z);
    if (!cam.userData.survey && distance < 1.65) {
      const tilt = Math.atan2(
        cam.position.y - pos.y - (follow.ride?.lift() ?? 0) - player.height * 0.69,
        distance,
      );
      cam.rotation.x = T.MathUtils.lerp(
        pitch,
        -Math.min(tilt, 0.48),
        1 - T.MathUtils.smoothstep(distance, 0.55, 1.65),
      );
    }
    sea.material.uniforms.time.value = t;
    area.frame(t, conditions);
    trial?.frame(t);
    if (picture) picture.draw(scene, cam, sun, t);
    else r.render(scene, cam);
    area.crowd.restore();
    cam.rotation.x = pitch;
    return r.domElement;
  }
  sea.visible = cam.position.z > -12 || dir.z > -0.78;
  sea.material.uniforms.time.value = t;
  city.userData.fountain?.(t);
  ships?.(t);
  stalls?.(t);
  for (const { m, x, z, yaw, mode, contacts, low } of cast) {
    const time = place(
      m,
      x,
      z,
      yaw,
      mode,
      t + m.person.phase * 2 - (m.motion.delay || 0),
      player.root.visible ? player.root : undefined,
      cast,
      open,
    );
    talk.pose(m, m.motion.route);

    const dist = m.root.position.distanceTo(cam.position),
      far = dist > 9.5;
    const visible = point.copy(m.root.position).sub(cam.position).dot(dir) > -1.5 || dist < 4.2;
    m.root.visible = visible;
    for (const { mark } of contacts) mark.visible = visible;
    if (!visible) continue;
    low(far);
    m.update(time, mode, !far);
    talk.lips(m);
    for (const { b, mark } of contacts) {
      b.getWorldPosition(point);
      mark.position.set(point.x, 0.009, point.z + 0.04 * Math.cos(m.root.rotation.y));
    }
  }
  visit(t, dir, conditions);
  site.frame(t, dir, visit.paused() || talk.active);
  if (picture) picture.draw(scene, cam, sun, t);
  else r.render(scene, cam);
  talk.restore();
  return r.domElement;
}
// Upload the near rigs and shadow variants before enabling input.
document.querySelector('#status').textContent = 'Lighting the waterfront…';
r.domElement.style.visibility = 'hidden';
for (const t of layout ? [] : [0, 3, 6, 9, 12, 15, 19, 0]) {
  draw(t);
  await new Promise((resolve) => requestAnimationFrame(resolve));
}
player.root.visible = true;
player.update(0, 'idle');
for (const z of layout ? [] : [-36, -44, -19, 26, 9]) {
  cam.position.set(0, 1.66, z);
  cam.rotation.set(0, z === -44 ? 0 : Math.PI, 0);
  draw(z === 26 ? 60 : 0, true);
  await new Promise((resolve) => requestAnimationFrame(resolve));
}
if (layout) {
  // Warm up distant geometry and water reflections before the first walk.
  for (const [x, z, yaw] of [
    [-55, 17, 2.2],
    [...move(-44, 84), -1.57],
    [roadX(clusters[1]), clusters[1], 2.35],
    [67, -44, 1.57],
  ]) {
    cam.position.set(x, 2, z);
    cam.rotation.set(-0.18, yaw, 0, 'YXZ');
    draw(0, true);
    await new Promise(requestAnimationFrame);
  }
  cam.userData.survey = true;
  cam.position.set(42, 80, -37);
  cam.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
  draw(0, true);
  await new Promise(requestAnimationFrame);
  cam.userData.survey = false;
  const site = westSites.find(
    ([name]) => name.toLowerCase().split(' ')[0].replace('’', '') === params.get('place'),
  );
  const town = islandSites.find(({ id }) => id === params.get('place'));
  const spawn = town?.id === 'sabratha' && params.get('berth') === '1' ? wharf : town;
  player.root.position.set(spawn?.x ?? site?.[1] ?? 42, 0, spawn?.z ?? site?.[2] ?? -37);
  if (trialMode) {
    const [x, z] = move(-31, 84);
    player.root.position.set(x, 0, z);
  }
  player.root.rotation.y = Math.PI;
  cam.rotation.set(cam.userData.rtsPreview ? -0.42 : streetPitch, 0, 0, 'YXZ');
  follow(0.016, 0, 0, 0);
  draw(0, true);
} else player.root.visible = false;
const explore =
  area && (await survey(scene, cam, layout, player, follow, area, r.domElement, stop));
r.domElement.style.visibility = 'visible';
document.querySelector('#load').remove();
const hint = document.querySelector('#hint');
hint.textContent = touch
  ? 'Slide left thumb to walk · Drag right to look'
  : 'WASD to walk · Drag or use arrow keys to look · Shift to run · Scroll to zoom';
hint.hidden = false;
document.querySelector('#moves').hidden = false;

const keys = new Set(),
  pointers = new Map();
let last = performance.now(),
  time = 0,
  travelX = 0,
  travelZ = 0;
if (!layout) {
  cam.position.set(0, 1.66, 9);
  cam.rotation.order = 'YXZ';
  cam.rotation.set(-0.18, -0.49, 0);
}
function stop() {
  keys.clear();
  pointers.clear();
  travelX = travelZ = 0;
}
if (cam.userData.rtsPreview) {
  hint.textContent = touch
    ? 'Pinch to return to RTS'
    : 'WASD to walk · Drag to look · Zoom out for RTS';
  if (trial) trial.focus();
  else document.querySelector('#fly').click();
}
onkeydown = (e) => {
  keys.add(e.code);
  hint.style.opacity = 0;
};
onkeyup = (e) => keys.delete(e.code);
onblur = stop;
document.addEventListener('visibilitychange', () => {
  last = performance.now();
  stop();
});
onpointerdown = (e) => {
  if (e.target !== r.domElement) return;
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
  const elapsed = (now - last) / 1000;
  last = now;
  if (trial?.paused()) {
    stop();
    requestAnimationFrame(loop);
    return;
  }
  trial?.step(elapsed);
  if (explore?.(dt, time) || (area ? area.menu.paused() || area.crowd.locked() : visit.paused())) {
    stop();
    if (!area) transfer.frame(dt);
    else time += dt;
    draw(time, true);
    requestAnimationFrame(loop);
    return;
  }
  cam.rotation.y += dt * 1.45 * axis('ArrowLeft', 'ArrowRight');
  const dx = axis('KeyD', 'KeyA') + travelX,
    dz = axis('KeyS', 'KeyW') + axis('ArrowDown', 'ArrowUp') + travelZ,
    c = Math.cos(cam.rotation.y),
    s = Math.sin(cam.rotation.y);
  const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const speed = follow.ride?.active() ? (fast ? 14 : 6.4) : fast ? 1.47 * (5.6 / 2.15) : 1.47;
  const step = (dt * speed) / Math.max(1, Math.hypot(dx, dz));
  const approach = area
    ? area.crowd.approach(dt, dx || dz)
    : (talk.approach(dt, dx || dz) ?? site.approach(dt, dx || dz));
  follow(
    dt,
    time,
    approach?.x ?? step * (dx * c + dz * s),
    approach?.z ?? step * (dz * c - dx * s),
  );
  draw((time += dt), true);
  requestAnimationFrame(loop);
}
if (import.meta.env.DEV && params.has('capture'))
  Object.assign(window, {
    draw,
    cam,
    scene,
    r,
    cast,
    follow,
    player,
    site,
    layout,
    area,
    trial,
    ready: true,
  });
else requestAnimationFrame(loop);
