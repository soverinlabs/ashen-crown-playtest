import { warmAudio } from './audio';
import { relief, loadAerial } from './world/relief';
import { warmBeforeRelief } from './ride/loading-pass';
import {
  AgXToneMapping,
  BufferGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshLambertNodeMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGPURenderer,
} from 'three/webgpu';
import {
  cameraPosition,
  cameraViewMatrix,
  color,
  fog,
  mix,
  mx_noise_float as noise,
  positionWorld,
  positionWorldDirection,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { keeps } from '../sim/year';
import { SimBridge } from './sim';
import { SCALE, type Frame, type FrontierContext, type Moment } from './types';
import * as world from './world';
import * as army from './army';
import * as flow from './flow';

const sunward = new Vector3(1, 0.119, 0.39).normalize();

function dawn(ctx: FrontierContext) {
  const { scene } = ctx;
  const sun = new DirectionalLight(0xffc780, 14);
  sun.target.position.set(-190, 0, 0);
  sun.position.copy(sun.target.position).addScaledVector(sunward, 550);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(ctx.quality === 'high' ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -260, right: 260, top: 85, bottom: -60, far: 1000 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.18;
  sun.shadow.bias = -0.00015;
  const skylight = new HemisphereLight(0x95b9ed, 0x594330, 1.15);
  scene.add(sun, sun.target, skylight);

  const ray = positionWorldDirection;
  const distance = ray.distance(vec3(sunward));
  const halo = distance.mul(-4).exp();
  const horizon = vec3(1.18, 0.71, 0.43).add(vec3(4, 1.6, 0.32).mul(halo));
  const sky = mix(horizon, vec3(0.038, 0.088, 0.17), smoothstep(0.018, 0.26, ray.y));
  const wind = uniform(0);
  const ceiling = ray.xz.div(ray.y.max(0).add(0.06)).mul(vec2(0.78, 1.84)).add(wind);
  const clouds = noise(ceiling).add(noise(ceiling.mul(3)).mul(0.45));
  const viewSun = cameraViewMatrix.mul(vec4(vec3(sunward), 0));
  const viewRay = cameraViewMatrix.mul(vec4(ray, 0));
  const offset = viewRay.xy.div(viewRay.z).sub(viewSun.xy.div(viewSun.z.min(-0.001)));
  const limb = offset.length().sub(0.094);
  const plume = noise(offset.normalize().mul(4).add(wind)).mul(0.47).add(1);
  const corona = limb
    .abs()
    .mul(-66)
    .div(plume)
    .exp()
    .mul(4)
    .add(limb.abs().mul(-310).exp().mul(21));
  const cloudCover = clouds.mul(smoothstep(0.025, 0.15, ray.y), 0.62);
  const dawnSky = sky.mul(cloudCover.add(1)).add(vec3(1, 0.87, 0.71).mul(corona));
  const eclipse = vec3(0.004, 0.006, 0.009).add(limb.abs().mul(-136).exp().mul(0.036));
  scene.backgroundNode = mix(eclipse, dawnSky, smoothstep(-0.0017, 0.0017, limb));

  const sight = positionWorld.sub(cameraPosition);
  const glow = sight.normalize().dot(vec3(sunward)).max(0).pow(16);
  const vapor = noise(positionWorld.xz.mul(vec2(0.035, 0.011)).add(wind))
    .mul(0.65)
    .add(1);
  const low = smoothstep(0, 48, positionWorld.y).oneMinus().mul(vapor);
  const haze = sight
    .length()
    .sub(65)
    .max(0)
    .mul(low.mul(0.00135).add(0.0011))
    .negate()
    .exp()
    .oneMinus();
  scene.fogNode = fog(vec3(0.19, 0.29, 0.41).add(vec3(1.6, 0.68, 0.17).mul(glow)), haze);
  const stop = ctx.frame((_, time) => (wind.value = time * 0.016));
  return () => {
    stop();
    scene.remove(sun, sun.target, skylight);
    sun.dispose();
    scene.backgroundNode = scene.fogNode = null;
  };
}

function pines() {
  let seed = 712;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const vertices: number[] = [];
  for (let branch = 0; branch < 64; branch++) {
    const height = 0.15 + branch * 0.013;
    const angle = branch * 2.4;
    const radius = (1 - height) ** 0.7 * (0.11 + random() * 0.13);
    const lateral = Math.sin(angle) * radius;
    const forward = Math.cos(angle) * radius;
    const drop = radius * (0.35 + random() * 0.5);
    const needle = (length: number, side: number, rise: number) => {
      vertices.push(
        lateral * length + forward * side,
        height + rise - length * drop,
        forward * length - lateral * side,
      );
    };
    for (const side of [-1, 1]) {
      for (const start of [0, 0.42]) {
        needle(start, 0, 0.03);
        needle(start + 0.56, side * (0.41 - start * 0.6), -random() * 0.025);
        needle(start + 0.39, -side * 0.09, 0.014);
      }
    }
  }
  for (let face = 0; face < 5; face++) {
    const angle = face * Math.PI * 0.4;
    vertices.push(
      0,
      0.94,
      0,
      Math.sin(angle) * 0.018,
      0,
      Math.cos(angle) * 0.018,
      Math.sin(angle + 1.257) * 0.018,
      0,
      Math.cos(angle + 1.257) * 0.018,
    );
  }
  const tree = new BufferGeometry();
  tree.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  tree.computeVertexNormals();
  const wood = new MeshLambertNodeMaterial({ side: DoubleSide });
  wood.colorNode = mix(color(0x101d20), color(0x495342), smoothstep(1, 18, positionWorld.y));
  const forest = new InstancedMesh(tree, wood, 2600);
  const pine = new Object3D();
  let count = 0;
  for (let grove = 0; grove < 130; grove++) {
    const east = random() * 600 - 310;
    const north = random() * 520 - 260;
    for (let index = 0; index < 20; index++) {
      const across = east + (random() - random()) * 39;
      const along = north + (random() - random()) * 39;
      if (Math.abs(across) < 22 || Math.abs(along - trail(across)) < 8 + random() * 19) continue;
      pine.position.set(across, 0, along);
      pine.rotation.set(random() * 0.1, random() * 6.28, random() * 0.08);
      pine.scale.setScalar(6 + random() * 15);
      pine.updateMatrix();
      forest.setMatrixAt(count++, pine.matrix);
    }
  }
  forest.count = count;
  forest.castShadow = forest.receiveShadow = true;
  return forest;
}

const trail = (east: number) =>
  Math.sin((east + 250) * 0.047) * 16 + Math.sin((east + 250) * 0.023) * 13;

function valley(ctx: FrontierContext) {
  const plane = new PlaneGeometry(2600, 2600, 256, 256).rotateX(-Math.PI / 2);
  const points = plane.attributes.position;
  for (let index = 0; index < points.count; index++) {
    const east = points.getX(index);
    const north = points.getZ(index);
    const rim = Math.max(0, Math.max(Math.abs(east), Math.abs(north)) - 315);
    const ridge = north + Math.sin(east * 0.014) * 94 + Math.sin(north * 0.019) * 26;
    const crag = Math.sin(east * 0.012 + ridge * 0.004) + Math.cos(ridge * 0.012);
    const spur = Math.cos(ridge * 0.025 - east * 0.021) * 2.5;
    const folds =
      Math.sin(north * 0.038 + east * 0.054 + spur) + Math.cos(east * 0.091 + ridge * 0.08);
    const pass = Math.min(1, Math.abs(north - (east + 320) * sunward.z) / 430);
    const spine = 0.15 + crag * 0.052 + folds * 0.012 + spur * 0.006;
    points.setY(index, rim * spine * (0.53 + pass * 0.6) * Math.min(1, (1100 - rim) / 400));
  }
  plane.computeVertexNormals();
  const land = new MeshLambertNodeMaterial();
  const point = positionWorld.xz;
  const heather = noise(point.mul(0.043)).add(noise(point.mul(0.17)).mul(0.5));
  const grit = noise(point.mul(vec2(1.7, 0.65))).add(noise(point.mul(4.7)).mul(0.65));
  const meadow = mix(color(0x25352d), color(0xb29857), smoothstep(-0.38, 0.48, heather));
  const field = mix(meadow, color(0x4c5358), smoothstep(0, 50, positionWorld.y));
  const path = point.x.add(250);
  const road = point.y.sub(path.mul(0.047).sin().mul(16)).sub(path.mul(0.023).sin().mul(13)).abs();
  const ruts = road.sub(1.1).abs().add(grit.mul(0.42)).add(heather.mul(0.55));
  const grass = mix(color(0xc4a374), field, smoothstep(0.15, 1.55, ruts));
  const bank = point.x.add(heather.mul(4)).abs();
  const breeze = uniform(0);
  const light = noise(point.mul(vec2(0.011, 0.017)).add(breeze.mul(0.04)))
    .mul(0.7)
    .add(0.84);
  const glint = point.y.sub(115).div(60).pow2().negate().exp();
  const ripple = noise(point.mul(vec2(0.78, 0.14)).add(breeze));
  const water = vec3(0.07, 0.15, 0.2).add(
    vec3(8, 5, 2).mul(glint, smoothstep(-0.25, 0.42, ripple)),
  );
  const stop = ctx.frame((_, time) => (breeze.value = time * 0.34));
  land.colorNode = mix(water, grass.mul(grit.mul(0.55).add(1), light), smoothstep(11, 14, bank));
  const ground = new Mesh(plane, land);
  ground.receiveShadow = true;
  const forest = pines();
  ctx.scene.add(ground, forest);
  return () => {
    stop();
    ctx.scene.remove(ground, forest);
    for (const mesh of [ground, forest]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    forest.dispose();
  };
}

function overlook(ctx: FrontierContext) {
  const { camera } = ctx;
  camera.fov = 80;
  camera.updateProjectionMatrix();
  const focus = ctx.toWorld(keeps.player);
  camera.position.copy(focus).add(new Vector3(-72, 63, 0));
  camera.lookAt(focus.add(new Vector3(58, 0, 0)));
  return () => camera.copy(new PerspectiveCamera(50, camera.aspect, 0.1, 3000));
}

async function start() {
  const url = new URL(location.href);
  const query = url.searchParams;
  // Diagnostic scenes are for local capture. A shared playtest URL always opens the title.
  if (import.meta.env.PROD && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    query.delete('moment');
    query.delete('hold');
    if (window === window.top) {
      query.delete('practice');
      if (window.name === 'frontier-practice') window.name = '';
    }
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }
  if (!query.has('moment')) void warmAudio();
  const canvas = document.querySelector('canvas')!;
  const aerial = !query.has('moment') ? loadAerial() : undefined;
  const low = query.get('quality') === 'low';
  const renderer = new WebGPURenderer({ canvas, antialias: !low && !!navigator.gpu });
  const stage = (value: number, text: string) => {
    const label = document.getElementById('load-stage');
    const progress = document.querySelector<HTMLProgressElement>('#load-progress');
    if (label && progress) {
      label.textContent = text;
      progress.value = value;
    }
  };
  try {
    await renderer.init();
  } catch (cause) {
    throw new Error('GPU device initialization failed', { cause });
  }
  stage(1, 'Building the island…');
  renderer.toneMapping = AgXToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  const backend = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2';
  const gl = backend === 'WebGL 2' ? canvas.getContext('webgl2') : null;
  const debug = gl?.getExtension('WEBGL_debug_renderer_info');
  const software = !!(
    gl &&
    debug &&
    /swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  );
  // Software rasterizers pay for the entire shadow pass even at tiny window sizes.
  renderer.shadowMap.enabled = !software && !low;
  if (software) {
    const help = document.getElementById('load-help');
    if (help) {
      help.querySelector('span')!.textContent =
        'Software rendering detected. For smoother play, enable graphics acceleration and restart your browser.';
      help.hidden = false;
    }
  }
  const seed = Number(query.get('seed') || 17);
  const sim = new SimBridge(
    Number.isSafeInteger(seed) ? seed : 17,
    !query.has('moment') &&
      !query.has('hold') &&
      !query.has('practice') &&
      window.name !== 'frontier-practice',
    true,
  );
  const hold = query.has('hold');
  if (hold) sim.speed = 0;
  const frames = new Set<Frame>();
  const moments = new Map<string, Moment>();
  const listeners = new Map<string, Set<(detail: unknown) => void>>();
  const camera = new PerspectiveCamera(50, 1, 0.1, 3000);
  const ctx: FrontierContext = {
    renderer,
    canvas,
    camera,
    sim,
    scene: new Scene(),
    ui: document.getElementById('frontier-ui')!,
    terrain: { heightAt: () => 0 },
    commander: { position: new Vector3(), heading: 0, speed: 0, mounted: false },
    mode: 'table',
    quality: backend === 'WebGPU' && !low ? 'high' : 'low',
    time: 0,
    frame(fn) {
      frames.add(fn);
      return () => frames.delete(fn);
    },
    moment(name, run) {
      moments.set(name, run);
    },
    emit(type, detail) {
      listeners.get(type)?.forEach((fn) => fn(detail));
    },
    on(type, fn) {
      const handlers = listeners.get(type) ?? new Set();
      listeners.set(type, handlers);
      handlers.add(fn);
      return () => handlers.delete(fn);
    },
    toWorld(point, lift = 0, out = new Vector3()) {
      const east = point.x * SCALE;
      const north = point.z * SCALE;
      return out.set(east, ctx.terrain.heightAt(east, north) + lift, north);
    },
    toSim: (point) => ({ x: point.x / SCALE, z: point.z / SCALE }),
  };
  const playing = !query.has('moment') || query.get('moment') === 'start';
  let resolution = ctx.quality === 'high' ? (playing && !query.has('quality') ? 1.4 : 2) : 1;
  let checkAt = 5;
  let slowSample = false;
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    // Bound framebuffer cost on large displays before the FPS sampler starts.
    const budget = low || software ? 1280 * 720 : backend === 'WebGL 2' ? 1920 * 1080 : 3840 * 2160;
    const cap = Math.sqrt(budget / Math.max(1, innerWidth * innerHeight));
    renderer.setDrawingBufferSize(
      innerWidth,
      innerHeight,
      Math.min(devicePixelRatio, resolution, cap),
    );
  }
  resize();
  window.addEventListener('resize', resize);
  const defaults = new Map([
    ['sky', dawn(ctx)],
    ['ground', valley(ctx)],
    ['camera', overlook(ctx)],
  ]);
  ctx.on('replace', (name) => {
    if (typeof name !== 'string') return;
    defaults.get(name)?.();
    defaults.delete(name);
  });
  let mapCovered = false;
  ctx.on('map-covered', (covered) => {
    mapCovered = covered === true;
  });
  let cpuMs = 0;
  const status = {
    ready: false,
    backend,
    fps: 0,
    moments: () => [...moments.keys()],
    info: () => {
      const { drawCalls, triangles } = renderer.info.render;
      if (mapCovered) return { drawCalls: 0, triangles: 0, cpuMs, backend, mode: ctx.mode };
      return { drawCalls, triangles, cpuMs, backend, mode: ctx.mode };
    },
  };
  Object.assign(window, { __FRONTIER__: status });
  ctx.toWorld(keeps.player, 0, ctx.commander.position);
  if (playing) {
    const { Solids } = await import('./ride/solids');
    ctx.terrain.solids = new Solids(ctx.terrain);
  }
  await world.mount(ctx);
  stage(2, 'Preparing the streets…');
  ctx.toWorld(keeps.player, 0, ctx.commander.position);
  const hero = playing ? await (await import('./ride')).mount(ctx) : undefined;
  await army.mount(ctx);
  stage(3, 'Preparing the campaign…');
  await flow.mount(ctx, hero);
  (await import('./models')).mount(ctx, moments);
  if (!moments.has('start')) ctx.moment('start', () => {});
  const name = query.get('moment') ?? 'start';
  const moment = moments.get(name);
  if (!moment) throw new Error(`Unknown Frontier moment: ${name}`);
  await moment(ctx);
  stage(4, 'Drawing the first scene…');
  const samples: number[] = [];
  let last: number | undefined;
  let rendered = 0;
  // Wait for the ground-level shaders and shadows before revealing the controls.
  const readyFrame = playing && !software ? 8 : 2;
  let practicing = false;
  ctx.on('practice', (active) => {
    practicing = !!active;
    last = undefined;
    samples.length = 0;
    slowSample = false;
  });
  if (import.meta.env.DEV)
    Object.assign(status, {
      sim,
      camera,
      shops: ctx.shops,
      commander: ctx.commander,
      solids: ctx.terrain.solids,
    });
  document.addEventListener('visibilitychange', () => {
    last = undefined;
    samples.length = 0;
    slowSample = false;
    status.fps = 0;
  });
  if (hero) warmBeforeRelief(ctx, hero.warmEquipment);
  if (ctx.terrain.island) relief(ctx, aerial ?? loadAerial());
  const reveal = () => {
    status.ready = true;
    document.getElementById('loading')?.remove();
    samples.length = 0;
    slowSample = false;
  };
  let frozenWidth = 0,
    frozenHeight = 0;
  await renderer.setAnimationLoop((now) => {
    if (document.hidden || practicing) return;
    if (
      ctx.decisionFrozen &&
      camera.aspect === innerWidth / innerHeight &&
      frozenWidth === innerWidth &&
      frozenHeight === innerHeight
    ) {
      last = now;
      samples.length = 0;
      slowSample = false;
      return;
    }
    frozenWidth = innerWidth;
    frozenHeight = innerHeight;
    const begin = performance.now();
    const dt = ctx.decisionFrozen ? 0 : Math.min(0.1, (now - (last ?? now)) / 1000);
    last = now;
    ctx.time += dt;
    if (hold) sim.speed = 0;
    sim.advance(dt);
    for (const frame of frames) frame(dt, ctx.time);
    // The opaque parchment covers the canvas. Keep simulation and input live through both transitions.
    if ((rendered > 0 || !hero) && !mapCovered) renderer.render(ctx.scene, camera);
    cpuMs = Math.round((performance.now() - begin) * 100) / 100;
    samples.push(now);
    while (samples.length > 2 && samples[1] <= now - 1000) samples.shift();
    if (now > samples[0]) status.fps = ((samples.length - 1) * 1000) / (now - samples[0]);
    if (++rendered === readyFrame) {
      // Submitting a frame does not mean WebGPU has finished its first pipelines.
      const queue = (renderer.backend as { device?: GPUDevice }).device?.queue;
      if (playing && queue) void queue.onSubmittedWorkDone().then(reveal, reveal);
      else reveal();
    }
    // Leave explicit quality settings and the DOM overlay at their chosen resolution.
    if (!query.has('quality') && ctx.time >= checkAt && now - samples[0] >= 950) {
      const ratio = renderer.getPixelRatio();
      // A camera cut or resuming from a choice can cost one frame. Confirm a
      // sustained drop before permanently lowering the render resolution.
      const slow = status.fps < (playing ? 58 : 54) && ratio > 0.8;
      if (slow && slowSample) {
        resolution = Math.max(0.8, ratio - 0.2);
        resize();
      }
      slowSample = slow && !slowSample;
      checkAt = ctx.time + (slowSample ? 1.05 : 3);
    }
  });
}

void start().catch((error) => {
  const stage = document.getElementById('load-stage');
  const help = document.getElementById('load-help');
  if (stage && help) {
    const graphics = /webgl|webgpu|adapter|gpu device/i.test(String(error));
    stage.textContent = graphics
      ? 'Could not start graphics.'
      : 'Could not finish loading the game.';
    help.querySelector('span')!.textContent = graphics
      ? 'Check browser graphics acceleration and restart your browser.'
      : 'Check your connection and retry.';
    document.getElementById('load-progress')?.remove();
    help.hidden = false;
  }
  console.error(error);
});
