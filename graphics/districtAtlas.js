import hinterland from './hinterland.webp';
import preview from '../docs/island-preview.webp';
import relief from '../docs/island.webp';
import { scale, zMin, zMax, west } from './corridor.js';
import survey from './atlas.webp';

// Same published survey as src/frontier/flow/island.ts. Copy the coordinates
// here to keep the campaign WebGPU renderer out of the graphics preview.
const seats = [
  [249, 341, 'Naupactos', 'Fishing port'],
  [427, 165, 'Orestis', 'Mountain mines'],
  [824, 341, 'Epidaurus', 'Spring orchards'],
  [880, 403, 'Sabratha', 'Caravan yards'],
  [602, 434, 'Aulon', 'River port'],
  [294, 496, 'Tarentum', 'Vineyards and kilns'],
];

const districts = [
  [175, 144, 'Salt pans'],
  [351, 325, 'Grain market'],
  [679, 205, 'North pass'],
  [881, 158, 'Beacon hill'],
  [775, 445, 'West landing'],
  [491, 419, 'Olive groves'],
  [310, 449, 'Potters’ quarter'],
  [407, 386, 'Grain exchange'],
  [260, 243, 'Hill church'],
  [328.6, 317.3, 'Parish farms'],
  [745, 375, 'Cloth market'],
  [820, 386, 'Shipyards'],
  [866, 471, 'Horse market'],
  [544, 496, 'South Docks'],
  [734, 514, 'Ferry port'],
  [638, 428, 'Riverside church'],
  [372, 246, 'Sheep market'],
  [137, 212, 'Salt warehouses'],
  [229, 207, 'Abbey fields'],
];

// One survey for street plans, the live route and all island labels.
const aulon = seats.find((s) => s[2] === 'Aulon');
const docks = districts.find((s) => s[2] === 'South Docks');
export function project(x, z) {
  return [aulon[0] + scale * (x - 42), aulon[1] + scale * (z + 44)];
}
const [u, v] = project(0, 0);
const centre = [(aulon[0] + docks[0]) / 2 - 2, (aulon[1] + docks[1]) / 2];
const maxZoom = 110;
function label([x, y, name, detail]) {
  return `<g transform="translate(${x} ${y})" class="${name === aulon[2] || name === docks[2] ? 'local-pin' : ''}">
    <g class="pin"><path d="M0 -4L4 0 0 4 -4 0Z" fill="#ffe2a6" stroke="#291b10"/>
    <text y="-11">${name}</text>${detail ? `<text class="detail" y="19">${detail}</text>` : ''}</g></g>`;
}
export function atlas(streets) {
  return `<svg id="atlas" viewBox="0 0 1120 640" aria-label="Ardea island and street map">
    <image width="1120" height="640" href="${preview}"/>
    <image id="atlas-relief" width="1120" height="640"/>
    <image x="520" y="399" width="118" height="123" href="${survey}"/>
    <g id="street-sheet" transform="translate(${u} ${v}) scale(${scale})">${streets}</g>
    <g class="waters">
      <g transform="translate(1036 86)" fill="none" stroke="#dcc59a" stroke-width=".85">
        <circle r="24"/><circle r="26" stroke-dasharray="1 3"/>
        <path d="M-34 0H34 M0 -34V34 M-17 -17L17 17 M-17 17L17 -17"/>
        <path fill="#f2d399" d="M0 -32L5 0 0 22 -5 0Z"/><path fill="#172e38" d="M0 -32L5 0 0 22Z"/>
        <text y="-40">N</text>
      </g>
      <text x="756" y="94">NORTH SEA</text><text x="130" y="434">WESTERN GULF</text>
      <text x="560" y="599">SOUTHERN PASSAGE</text>
    </g>
    <g class="places">${seats.map(label).join('')}<g class="districts">${districts.map(label).join('')}</g></g>
    <g transform="translate(${u} ${v}) scale(${scale})">
      <polyline id="district-trace" fill="none" stroke="#ac301a" stroke-linejoin="round" vector-effect="non-scaling-stroke" stroke-width="3"/>
      <g id="district-goal"><circle class="waypoint" r="7" fill="#af301a" stroke="#fff4c8" stroke-width="2"/></g>
      <g id="district-you"><path class="waypoint" d="M0 -13 L9 9 0 5 -9 9Z" fill="#004e83" stroke="white" stroke-width="2"/></g>
    </g>
  </svg>
  <div id="atlas-tools" role="group" aria-label="Map controls">
    <button aria-label="Zoom out">−</button><button>Island</button><button aria-label="Zoom in">+</button>
    <button>Streets</button><button>Aulon</button><button>South Docks</button><button aria-pressed="true">Labels</button><button>Find me</button>
    <small></small><span></span>
  </div>`;
}

export function bindAtlas(panel, pos) {
  const map = panel.querySelector('#atlas');
  const box = map.viewBox.baseVal;
  const image = map.querySelector('#atlas-relief');
  const tools = panel.querySelector('#atlas-tools');
  const [minus, fit, plus, streets, city, port, labels, locate] = tools.querySelectorAll('button');
  const ruler = tools.querySelector('span');
  const limit = (n, max) => Math.max(0, Math.min(max, n));
  const centreOfView = () => [box.x + box.width / 2, box.y + box.height / 2];
  let zoom = 1,
    frame = 0;
  function render(next, cx, cy) {
    zoom = Math.max(1, Math.min(maxZoom, next));
    if (zoom > 1 && !image.hasAttribute('href')) image.setAttribute('href', relief);
    box.width = 1120 / zoom;
    box.height = 640 / zoom;
    box.x = limit(cx - box.width / 2, 1120 - box.width);
    box.y = limit(cy - box.height / 2, 640 - box.height);
    const local = zoom >= 4.8;
    map.classList.toggle('close-up', zoom >= 30);
    map.classList.toggle('street-labels', zoom >= 42);
    map.classList.toggle('rural-labels', zoom >= 6.5);
    map.classList.toggle('close', zoom >= 2);
    map.classList.toggle('district-view', zoom >= 3.5);
    map.classList.toggle('street-view', local);
    const pin = Math.min(1.65, Math.max(0.85, 850 / map.clientWidth)) / zoom;
    map.style.setProperty('--pin-size', String(pin));
    map.style.setProperty('--waypoint', String(pin / scale));
    minus.disabled = zoom <= 1;
    plus.disabled = zoom >= maxZoom;
    [cx, cy] = centreOfView();
    const onSheet = local && cx > 266 && cx < 627 && cy > 364 && cy < 529;
    const pixels = (scale * zoom * map.clientWidth) / 1120;
    const metres =
      [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((m) => m * pixels >= 43) ??
      5000;
    ruler.style.width = metres * pixels + 'px';
    ruler.textContent = metres >= 1000 ? metres / 1000 + ' km' : metres + ' m';
    tools.querySelector('small').textContent = onSheet ? 'Street scale' : 'Island scale';
  }
  function travel(next, target) {
    cancelAnimationFrame(frame);
    const [x, y] = centreOfView(),
      start = zoom,
      time = performance.now();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return render(next, ...target);
    function step(now) {
      const t = 1 - (1 - limit((now - time) / 350, 1)) ** 3;
      // Interpolate in screen space so the destination stays in frame while zooming.
      const size = start * (next / start) ** t;
      const weight = next === start ? t : (1 - start / size) / (1 - start / next);
      render(size, x + (target[0] - x) * weight, y + (target[1] - y) * weight);
      if (t < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
  }
  function point(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(map.getScreenCTM().inverse());
    return [p.x, p.y];
  }
  function zoomAt(factor, anchor = centreOfView()) {
    cancelAnimationFrame(frame);
    const next = Math.max(1, Math.min(maxZoom, zoom * factor));
    const [cx, cy] = centreOfView(),
      [x, y] = anchor;
    render(next, x + ((cx - x) * zoom) / next, y + ((cy - y) * zoom) / next);
  }
  minus.onclick = () => zoomAt(1 / 1.5);
  plus.onclick = () => zoomAt(1.5);
  fit.onclick = () => travel(1, [560, 320]);
  streets.onclick = () => travel(7.2, centre);
  city.onclick = () => travel(45, project(-3, -34));
  port.onclick = () => travel(62, docks);
  locate.onclick = () => travel(66, project(pos.x, pos.z));
  labels.onclick = () =>
    labels.setAttribute('aria-pressed', String(!map.classList.toggle('unlabelled')));
  map.onwheel = (e) => {
    e.preventDefault();
    zoomAt(Math.exp(-Math.sign(e.deltaY) * 0.16), point(e));
  };
  map.ondblclick = (e) => travel(Math.min(maxZoom, zoom * 2), point(e));
  const pointers = new Map();
  map.onpointerdown = (e) => {
    if (e.button !== 0 || pointers.size >= 2) return;
    cancelAnimationFrame(frame);
    map.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
  };
  map.onpointermove = (e) => {
    const old = pointers.get(e.pointerId);
    if (!old) return;
    const [x, y] = point(old),
      [nx, ny] = point(e);
    pointers.set(e.pointerId, e);
    const second = [...pointers.values()].find((p) => p !== e);
    if (second) {
      const [sx, sy] = point(second);
      const before = Math.hypot(x - sx, y - sy);
      if (before > 0) zoomAt(Math.hypot(nx - sx, ny - sy) / before, [sx, sy]);
    } else {
      const [cx, cy] = centreOfView();
      render(zoom, cx + x - nx, cy + y - ny);
    }
  };
  map.onlostpointercapture = (e) => pointers.delete(e.pointerId);
  panel.addEventListener('close', () => {
    cancelAnimationFrame(frame);
    pointers.clear();
  });
  new ResizeObserver(() => {
    if (map.clientWidth) render(zoom, ...centreOfView());
  }).observe(map);
  return () => {
    render(1, 560, 320);
  };
}

// The outer camera uses the same north-up survey as Tab, but places labels in
// screen pixels so their size stays constant during continuous travel.
export function horizon(visit) {
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  layer.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;background:#061d2d;display:none';
  layer.setAttribute('aria-label', 'Ardea');
  layer.innerHTML = `
    <g>
      <image width="1120" height="640" href="${preview}"/>
      <image width="1120" height="640"/>
      <image x="520" y="399" width="118" height="123" href="${survey}"/>
    </g>`;
  const sheet = layer.firstElementChild;
  const detail = sheet.children[1];
  const measure = document.createElement('canvas').getContext('2d');
  // Reserve space for playable locations before surrounding towns.
  const places = [...new Set([aulon, docks, ...seats, ...districts])].map((entry) => {
    const [x, y, name] = entry;
    const index = [
      aulon,
      null,
      null,
      null,
      docks,
      districts[5],
      districts[7],
      districts[6],
      seats[5],
    ].indexOf(entry);
    const local = index >= 0;
    const size = local ? 18 : seats.includes(entry) ? 16 : 14;
    const pin = document.createElementNS(layer.namespaceURI, 'g');
    const font = 'bold ' + size + 'px Georgia, serif';
    measure.font = font;
    pin.innerHTML = `<path d="M0 -5L5 0 0 5 -5 0Z" fill="#ffe2a6" stroke="#291b10"/>
      <text text-anchor="middle" fill="${local ? '#ffe4a9' : '#fff3d2'}" stroke="#112226"
        stroke-width="4" stroke-linejoin="round" paint-order="stroke" style="font:${font}">${name}</text>`;
    if (local) {
      pin.style.pointerEvents = 'all';
      pin.style.cursor = 'pointer';
      pin.onclick = () => visit(index);
    }
    layer.append(pin);
    return { pin, x, y, size, half: Math.ceil(measure.measureText(name).width / 2) + 5 };
  });
  document.body.append(layer);
  let lastX, lastZ, lastRatio, lastWidth;
  return (x, z, height, opacity) => {
    if (opacity <= 0) {
      layer.style.display = 'none';
      return;
    }
    if (!detail.hasAttribute('href')) {
      detail.setAttribute('href', relief);
      // The survey leaves the playable corridor clear for the street plan.
      // Reuse only its roads, coast, piers and plots, without IDs or labels.
      const streets = document.getElementById('street-sheet');
      if (streets) {
        const plan = streets.cloneNode(false);
        plan.removeAttribute('id');
        for (const shape of streets.querySelectorAll('polyline,rect,circle'))
          plan.append(shape.cloneNode(false));
        sheet.append(plan);
      }
    }
    layer.style.display = 'block';
    layer.style.opacity = String(opacity);
    const [cx, cy] = project(x, z);
    const ratio = innerHeight / (height * scale);
    const left = innerWidth / 2 - cx * ratio;
    const top = innerHeight / 2 - cy * ratio;
    if (lastX === left && lastZ === top && lastRatio === ratio && lastWidth === innerWidth) return;
    lastX = left;
    lastZ = top;
    lastRatio = ratio;
    lastWidth = innerWidth;
    sheet.setAttribute('transform', `translate(${left} ${top}) scale(${ratio})`);
    const boxes = [];
    for (const { pin, x, y, size, half } of places) {
      const px = left + x * ratio;
      const py = top + y * ratio;
      pin.style.display = 'none';
      if (px < 6 || px > innerWidth - 6 || py < 6 || py > innerHeight - 6) continue;
      const tx = Math.min(innerWidth - half, Math.max(half, px));
      for (const above of [true, false]) {
        const l = tx - half,
          r = tx + half;
        const t = py - (above ? size + 15 : 7);
        const b = py + (above ? 7 : size + 15);
        if (t < 0 || b > innerHeight) continue;
        if (boxes.some((a) => a.r > l && a.l < r && a.b > t && a.t < b)) continue;
        boxes.push({ l, r, t, b });
        pin.setAttribute('transform', `translate(${px} ${py})`);
        const text = pin.lastElementChild;
        text.setAttribute('x', tx - px);
        text.setAttribute('y', above ? -11 : size + 9);
        pin.style.display = '';
        break;
      }
    }
  };
}

// Carry the neighbouring coastline into the outer edge of the live view.
// Cut the playable route out along its real banks, including both ports.
export async function surroundings(layout) {
  const image = new Image();
  image.src = hinterland;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 4096;
  canvas.height = 2048;
  const g = canvas.getContext('2d');
  g.drawImage(image, 0, 0, 4096, 2048);
  g.setTransform(0.5, 0, 0, 0.5, 2948, 874);
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.moveTo(-4050, -970);
  g.lineTo(west(zMin), -970);
  for (let z = zMin - 100; z <= zMax + 100; z += 2)
    g.lineTo(layout.coast(Math.max(zMin, Math.min(zMax, z))) + 113, z);
  g.lineTo(west(zMax), 1240);
  g.lineTo(-4050, 1240);
  g.closePath();
  g.filter = 'blur(13px)';
  g.fill();
  g.fill();
  return canvas;
}
