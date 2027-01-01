import { wharf } from './sabrathaPort.js';
import { MathUtils as M, Vector3 } from 'three';
import { sites, eastRoad } from './islandSites.js';
import { axis, clusters, scale, dx, dz } from './corridor.js';
import { horizon, project } from './districtAtlas.js';

import { westSites, surveyPoint } from './westGeo.js';
const tacticalHeight = 18;
const [u, v] = project(0, 0);
const island = [(560 - u) / scale, (320 - v) / scale];
const places = [
  ['Aulon', -3, -34],
  ['Orchard Lane', axis(clusters[0]), clusters[0]],
  ['Sawyers’ Green', axis(clusters[1]), clusters[1]],
  ['Vineyard Rise', axis(clusters[2]), clusters[2]],
  ['South Docks', dx - 44, dz + 84],
  ...westSites,
  ...sites.map(({ name, x, z }) => [name, x, z]),
];
const [left, top] = surveyPoint(0, 0),
  [rightEdge, bottom] = surveyPoint(1120, 640);
export async function survey(scene, cam, layout, player, follow, area, canvas, stop) {
  const rts = cam.userData.rtsPreview;
  const plots = [...layout.plots, ...layout.islandPlots];
  const sheet = horizon((i) => pins[i].click(), places),
    pos = player.root.position;
  const saved = new Vector3(),
    focus = new Vector3(),
    pin = new Vector3();
  const span = 2 * Math.tan(M.degToRad(cam.fov / 2));
  const overview = () => Math.max(1100, 2240 / cam.aspect / span);
  const maximum = () => Math.max(640, 1120 / cam.aspect) / (scale * span);
  const controls = document.querySelector('#district-controls');
  controls.insertAdjacentHTML('beforeend', '<button id="fly">Live view · V</button>');
  const hud = document.createElement('section');
  hud.id = 'survey';
  hud.hidden = true;
  hud.innerHTML =
    '<nav aria-label="Live camera"><button>Return</button><button aria-label="Move farther away">−</button><button aria-label="Move closer">+</button><button>Aulon</button><button>South Docks</button><button>Region</button><button>Island</button><button>West</button><button>East</button><button hidden>Walk here</button></nav><small>Drag to pan · Scroll or pinch to zoom · Esc to return</small>';
  document.body.append(hud);
  const [back, out, into, city, docks, region, all, western, eastern, walk] =
    hud.querySelectorAll('button');
  const toggle = document.querySelector('#fly');
  const hint = hud.querySelector('small');
  const town = sites.find((s) => s.id === 'sabratha');
  let orders;
  if (rts) {
    toggle.hidden = true;
    hud.classList.add('tactical');
    back.textContent = 'Find hero';
    region.hidden = western.hidden = eastern.hidden = true;
    const desert = document.createElement('button');
    desert.textContent = 'Sabratha';
    desert.onclick = () => {
      fly(town.x, town.z, 26);
    };
    all.before(desert);
    const pier = document.createElement('button');
    pier.textContent = 'Freight pier';
    pier.onclick = () => fly(wharf.x, wharf.z - 16, 30);
    all.before(pier);
    orders = document.createElement('button');
    orders.textContent = 'Harbour orders';
    orders.onclick = () => {
      keys.clear();
      pointers.clear();
      area.menu.harbour();
    };
    all.after(orders);
    walk.textContent = 'Set walking route';
    hud.append(walk);
    hud.insertAdjacentHTML('beforeend', '<strong></strong><i aria-hidden="true"></i>');
  }
  const heading = hud.querySelector('strong'),
    marker = hud.querySelector('i');
  const pins = places.map(([name, x, z], i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.className = 'live-pin';
    b.onclick = () => fly(x, z, i === 0 || i === 4 ? 95 : i >= 11 ? 32 : 53);
    hud.append(b);
    return b;
  });
  const pointers = new Map(),
    keys = new Set();
  let yaw,
    pitch,
    h = 0,
    goal = 0,
    x,
    z,
    tx,
    tz,
    flight,
    returning = false;
  function start() {
    if (cam.userData.survey) return true;
    if (
      area.menu.paused() ||
      area.crowd.busy() ||
      area.crowd.locked() ||
      document.querySelector('dialog[open]')
    )
      return false;
    stop();
    saved.copy(cam.position);
    yaw = cam.rotation.y;
    pitch = cam.rotation.x;
    x = tx = pos.x;
    z = tz = pos.z;
    h = goal = 0;
    returning = false;
    cam.userData.survey = true;
    hud.hidden = false;
    document.body.classList.add('surveying');
    return true;
  }
  function finish() {
    cam.position.copy(saved);
    cam.rotation.set(pitch, yaw, 0, 'YXZ');
    cam.near = 0.25;
    cam.far = 360;
    cam.updateProjectionMatrix();

    cam.userData.survey = false;
    sheet(x, z, 1, 0);
    hud.hidden = true;
    document.body.classList.remove('surveying');
    keys.clear();
    pointers.clear();
    stop();
  }
  function fly(a, b, height) {
    if (!start()) return;
    const distance = Math.hypot(a - x, b - z);
    returning = height === 0;
    // Clear the roofs before crossing town. Fit the route in view on long transfers.
    flight = {
      a,
      b,
      height,
      peak: Math.max(h, height, Math.min(overview(), distance * 1.25), distance > 6 ? 38 : 0),
      ox: x,
      oz: z,
      oh: h,
      t: 0,
      duration:
        0.52 + Math.min(0.95, distance / 540) + 0.08 * Math.abs(Math.log((height + 6) / (h + 6))),
    };
    goal = height;
    tx = a;
    tz = b;
  }
  function leave() {
    if (cam.userData.operation) return;
    fly(pos.x, pos.z, 0);
  }
  function manual() {
    if (flight) {
      tx = x;
      tz = z;
      goal = h;
      flight = null;
    }
    returning = false;
  }
  function constrain() {
    const half = (goal * span) / 2;
    const radiusX = Math.max(0, (rightEdge - left) / 2 - half * cam.aspect);
    const radiusZ = Math.max(0, (bottom - top) / 2 - half);
    tx = M.clamp(tx, island[0] - radiusX, island[0] + radiusX);
    tz = M.clamp(tz, island[1] - radiusZ, island[1] + radiusZ);
  }
  const nearHero = () => Math.hypot(tx - pos.x, tz - pos.z) < 6;
  function zoom(factor, cx = innerWidth / 2, cy = innerHeight / 2) {
    if (rts && (returning || area.menu.paused())) return;
    if (!start()) return;
    if (rts && h === 0 && factor > 1) return fly(pos.x, pos.z, 26);
    if (rts && flight && flight.height === 26 && h < 18 && factor > 1) return;
    manual();
    if (rts && nearHero() && factor < 1 && (goal + 6) * factor - 6 < tacticalHeight) return leave();
    const next = M.clamp((goal + 6) * factor - 6, tacticalHeight, maximum());
    // Scale around the cursor in the north-up projection.
    const delta = ((goal - next) * span) / innerHeight;
    if (goal >= 40) {
      tx += (cx - innerWidth / 2) * delta;
      tz += (cy - innerHeight / 2) * delta;
    }
    goal = next;
    into.disabled = goal <= tacticalHeight;
    constrain();
  }
  function pan(a, b) {
    manual();
    goal = Math.max(tacticalHeight, goal);

    tx += a;
    tz += b;
    constrain();
  }
  cam.userData.focusDocks = fly;
  toggle.onclick = () => fly(pos.x, pos.z, rts ? 26 : 80);
  back.onclick = rts ? () => fly(pos.x, pos.z, 26) : leave;
  function landing() {
    if (flight || returning || h < tacticalHeight - 0.1 || h > 100) return;
    for (let r = 0; r <= 6; r += 1)
      for (let i = 0; i < Math.max(1, 6 * r); i++) {
        const a = x + r * Math.cos(i / Math.max(1, r)),
          b = z + r * Math.sin(i / Math.max(1, r));
        if (!layout.open(a, b)) continue;
        const y = layout.height(a, b);
        if (
          [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ].every(([u, v]) => Math.abs(layout.height(a + u, b + v) - y) < 0.55)
        )
          return [a, y, b];
      }
  }
  walk.onclick = () => {
    const point = landing();
    if (!point) return;
    if (rts) {
      const [a, , b] = point;
      const name = heading.dataset.place;
      area.menu.route({ x: a, z: b, name });
      back.click();
      return;
    }
    pos.set(...point);
    cam.rotation.set(pitch, yaw, 0, 'YXZ');
    follow(0.016, 0, 0, 0);
    saved.copy(cam.position);
    leave();
  };
  out.onclick = () => zoom(1.65);
  into.onclick = () => zoom(1 / 1.65);
  city.onclick = () => pins[0].click();
  docks.onclick = () => pins[4].click();
  region.onclick = () => fly((dx - 2) / 2, (dz + 50) / 2, Math.max(920, 820 / cam.aspect));
  western.onclick = () => fly(-1555, 14, overview());
  eastern.onclick = () => {
    const end = eastRoad.at(-1);
    const [startX, startZ] = surveyPoint(602, 434);
    // Include both town edges and leave room for the pin labels.
    const fit = Math.max(startZ - end.z + 410, (end.x - startX + 410) / cam.aspect);
    fly((startX + end.x) / 2, (startZ + end.z) / 2, fit / span);
  };
  all.onclick = () => fly(...island, maximum());
  // Keep zooming when a place label slides under the cursor.
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.target !== canvas && !(cam.userData.survey && e.target.closest?.('.live-pin, [aria-label="Ardea"]'))) return;
      if (!cam.userData.survey && (e.deltaY <= 0 || !follow.atLimit())) return;
      if (!e.deltaY || !start()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      zoom(
        Math.exp(M.clamp(e.deltaY * (e.deltaMode ? 0.09 : 0.004), -0.65, 0.65)),
        e.clientX,
        e.clientY,
      );
    },
    { capture: true, passive: false },
  );
  addEventListener(
    'keydown',
    (e) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.code === 'Tab' ||
        e.code === 'Enter' ||
        e.code === 'Space'
      )
        return;
      if (rts && area.menu.paused()) return;
      if (!rts && e.code === 'KeyV' && !e.repeat) {
        if (cam.userData.survey) leave();
        else document.querySelector('#fly').click();
      }
      if (!cam.userData.survey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === 'Escape' && !e.repeat) back.click();
      if (e.code === 'Minus') zoom(1.45);
      if (e.code === 'Equal') zoom(1 / 1.45);
      keys.add(e.code);
    },
    true,
  );
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => {
    keys.clear();
    pointers.clear();
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (!cam.userData.survey) {
      if (rts && e.pointerType === 'touch') pointers.set(e.pointerId, e);
      return;
    }
    e.stopPropagation();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
  });
  canvas.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId));
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    pointers.set(e.pointerId, e);
    const second = [...pointers.values()].find((p) => p !== e);
    if (!cam.userData.survey && !second) return;
    if (second) {
      const length = (p) => Math.hypot(p.clientX - second.clientX, p.clientY - second.clientY);
      if (!cam.userData.survey && length(e) >= length(prev)) return;
      if (length(e) > 1 && length(prev) > 1)
        zoom(
          length(prev) / length(e),
          (e.clientX + second.clientX) / 2,
          (e.clientY + second.clientY) / 2,
        );
    } else {
      const pixel = (h * span) / innerHeight;
      pan((prev.clientX - e.clientX) * pixel, (prev.clientY - e.clientY) * pixel);
    }
  });
  const pressed = (a, b) => Number(keys.has(a) || keys.has(b));
  const interpolate = (a, b, t) => Math.exp(M.lerp(Math.log(a + 6), Math.log(b + 6), t)) - 6;
  return (dt, time) => {
    if (!cam.userData.survey) return false;
    const right = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'),
      down = pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp');
    if (right || down) pan(right * h * dt * 0.75, down * h * dt * 0.75);
    if (flight) {
      const f = flight,
        t = (f.t = Math.min(1, f.t + dt / f.duration));
      const rise = f.peak > f.oh + 0.01,
        fall = f.peak > f.height + 0.01;
      const mid = rise && fall ? 0.5 : rise ? 1 : 0;
      h =
        t < mid
          ? interpolate(f.oh, f.peak, M.smoothstep(t, 0, mid))
          : interpolate(f.peak, f.height, M.smoothstep(t, mid, 1));
      const slide =
        rise && fall
          ? M.smoothstep(t, 0.32, 0.68)
          : rise
            ? (h - f.oh) / (f.peak - f.oh)
            : fall
              ? (f.peak - h) / (f.peak - f.height)
              : M.smoothstep(t, 0, 1);
      x = M.lerp(f.ox, f.a, slide);
      z = M.lerp(f.oz, f.b, slide);
      if (t === 1) {
        flight = null;
        h = goal;
      }
    } else {
      const t = 1 - Math.exp(-10 * dt);
      h = M.lerp(h, goal, t);
      x = M.lerp(x, tx, t);
      z = M.lerp(z, tz, t);
    }
    if (returning && !flight) {
      finish();
      return false;
    }
    if (follow.ride?.active()) follow.ride.frame(dt,time);
    else player.update(time, 'walk', true, undefined, {
      time,
      rest: 1,
      strideWeight: 0,
      gait: 0,
      pace: 0,
      turn: 0,
      settle: 0,
      stride: 1,
    });
    const y = h;
    const lift = Math.max(
      M.smoothstep(y, 0, 16),
      M.smoothstep(Math.hypot(x - pos.x, z - pos.z), 0, 5),
    );
    const tilt = 0.52 * (1 - M.smoothstep(y, tacticalHeight, 115));
    const offset = y * Math.tan(tilt);
    const ground = Math.max(0, layout.height(x, z)) * (1 - M.smoothstep(y, 250, 900));
    focus.set(x, ground + y + 1.25, z + offset);
    // Raise the lens over solid roofs when inspecting a lane at low altitude.
    if (y < tacticalHeight) {
      for (const p of plots) {
        const dx = x - p.x,
          dz = focus.z - p.z;
        if (Math.abs(dx) + Math.abs(dz) > p.w + p.d + 10) continue;
        const c = Math.cos(p.yaw),
          s = Math.sin(p.yaw);
        const gap = Math.max(
          Math.abs(dx * c - dz * s) - p.w / 2,
          Math.abs(dx * s + dz * c) - p.d / 2,
        );
        focus.y = Math.max(focus.y, ground + 19 * (1 - M.smoothstep(gap, 1, 6)));
      }
    }
    cam.position.lerpVectors(saved, focus, lift);
    cam.rotation.set(
      M.lerp(pitch, tilt - Math.PI / 2, lift),
      M.lerp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), 0, lift),
      0,
      'YXZ',
    );
    cam.near = Math.max(0.25, y * 0.012);
    cam.far = 360 + y * 3;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const alpha = M.smoothstep(h, overview(), Math.max(1750, overview() + 470));
    into.disabled = !flight && goal <= tacticalHeight && !(rts && nearHero());
    const point = landing();
    walk.hidden = !point;
    if (rts) {
      marker.hidden = !point;
      if (point) {
        pin.set(...point).project(cam);
        marker.style.left = (1 + pin.x) * 50 + '%';
        marker.style.top = (1 - pin.y) * 50 + '%';
      }
      const pier = Math.hypot(x - wharf.x, z - wharf.z) < 85;
      const nearest = sites.find((s) => Math.hypot(x - s.x, z - s.z) < 105);
      const title =
        h > 540
          ? 'Ardea'
          : pier
            ? wharf.name
            : nearest?.name ||
              places.find(([, a, b]) => Math.hypot(x - a, z - b) < 105)?.[0] ||
              'Open country';
      const label = 'RTS · ' + title + (nearest && h <= 105 ? ' · ' + nearest.trade : '');
      if (heading.textContent !== label) heading.textContent = label;
      const local =
        Math.hypot(pos.x - town.x, pos.z - town.z) < 165 ||
        Math.hypot(pos.x - wharf.x, pos.z - wharf.z) < 165;
      orders.hidden = !local || h > 165 || !(pier || nearest === town);
      const d = point ? Math.round(Math.hypot(point[0] - pos.x, point[2] - pos.z)) : 0;
      const dest = area.menu.destination();
      if (point) {
        if (heading.dataset.place !== title) heading.dataset.place = title;
        const action = (player.root.userData.riding ? 'Set riding route · ' : 'Set walking route · ') + d + ' m';
        if (walk.textContent !== action) walk.textContent = action;
      }
      walk.hidden = !point || d < 3;
      const tip = flight
        ? 'Moving camera'
        : h > 100
          ? 'Zoom in to plan a route'
          : nearHero()
            ? dest
              ? (player.root.userData.riding ? 'Zoom in to ride to ' : 'Zoom in to walk to ') + dest.name
              : player.root.userData.riding ? 'Zoom in to ride · Drag to scout' : 'Zoom in to explore on foot · Drag to scout'
            : point
              ? 'Find hero to resume travel · Drag to scout'
              : 'Pan to open ground';
      if (hint.textContent !== tip) hint.textContent = tip;
    }
    sheet(x, z, (h + 1.25) * span, alpha);
    places.forEach(([, a, b], i) => {
      const el = pins[i];
      pin.set(a, 0, b).project(cam);
      el.hidden =
        h < (i === 0 || i === 4 ? 145 : 235) ||
        alpha > 0.55 ||
        Math.abs(pin.x) > 0.91 ||
        Math.abs(pin.y) > 0.87 ||
        pin.z > 1;
      if (!el.hidden) {
        el.style.left = (pin.x + 1) * 50 + '%';
        el.style.top = (1 - pin.y) * 50 + '%';
      }
    });
    return true;
  };
}
