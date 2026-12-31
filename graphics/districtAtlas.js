import preview from '../docs/island-preview.webp';
import relief from '../docs/island.webp';
import { unit } from '../src/frontier/world/scale';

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
  [544, 496, 'South docks'],
  [734, 514, 'Ferry port'],
  [638, 428, 'Riverside church'],
  [372, 246, 'Sheep market'],
  [137, 212, 'Salt warehouses'],
  [229, 207, 'Abbey fields'],
];

// Match Market Street (42, -44) and Freight Road (-78, 84) to the island
// pins. A street metre and an intercity metre have different survey scales.
const aulon = seats.find((s) => s[2] === 'Aulon');
const docks = districts.find((s) => s[2] === 'South docks');
const dx = docks[0] - aulon[0],
  dy = docks[1] - aulon[1];
const scale = Math.hypot(dx, dy) / Math.hypot(-120, 128);
const turn = Math.atan2(dy, dx) - Math.atan2(128, -120);
const a = scale * Math.cos(turn),
  b = scale * Math.sin(turn);
const project = (x, z) => [
  aulon[0] + a * (x - 42) - b * (z + 44),
  aulon[1] + b * (x - 42) + a * (z + 44),
];
const [u, v] = project(0, 0);
const centre = project(-3, 6.5);
function label([x, y, name, detail]) {
  return `<g transform="translate(${x} ${y})" class="${Math.abs(x - centre[0]) < 124 * scale && Math.abs(y - centre[1]) < 118.5 * scale ? 'local-pin' : ''}">
    <g class="pin"><path d="M0 -4L4 0 0 4 -4 0Z" fill="#ffe2a6" stroke="#291b10"/>
    <text y="-11">${name}</text>${detail ? `<text class="detail" y="19">${detail}</text>` : ''}</g></g>`;
}
export function atlas(streets) {
  return `<svg id="atlas" viewBox="0 0 1120 640" aria-label="Ardea island and street map">
    <image width="1120" height="640" href="${preview}"/>
    <image id="atlas-relief" width="1120" height="640"/>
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
    <g id="street-sheet" transform="matrix(${a} ${b} ${-b} ${a} ${u} ${v})">${streets}</g>
    <g id="atlas-player"><g class="pin"><circle r="6" fill="#004e83" stroke="white" stroke-width="2"/></g></g>
  </svg>
  <div id="atlas-tools" role="group" aria-label="Map controls">
    <button aria-label="Zoom out">−</button><button>Island</button><button aria-label="Zoom in">+</button>
    <button>Streets</button><button aria-pressed="true">Labels</button><button>Find me</button>
    <small></small><span></span>
  </div>`;
}

export function bindAtlas(panel, pos) {
  const map = panel.querySelector('#atlas');
  const box = map.viewBox.baseVal;
  const image = map.querySelector('#atlas-relief');
  const player = map.querySelector('#atlas-player');
  const tools = panel.querySelector('#atlas-tools');
  const [minus, fit, plus, streets, labels, locate] = tools.querySelectorAll('button');
  const ruler = tools.querySelector('span');
  const limit = (n, max) => Math.max(0, Math.min(max, n));
  const centreOfView = () => [box.x + box.width / 2, box.y + box.height / 2];
  let zoom = 1,
    frame = 0;
  function render(next, cx, cy) {
    zoom = Math.max(1, Math.min(26, next));
    if (zoom > 1 && !image.hasAttribute('href')) image.setAttribute('href', relief);
    box.width = 1120 / zoom;
    box.height = 640 / zoom;
    box.x = limit(cx - box.width / 2, 1120 - box.width);
    box.y = limit(cy - box.height / 2, 640 - box.height);
    const local = zoom >= 4.8;
    map.classList.toggle('close', zoom >= 2);
    map.classList.toggle('district-view', zoom >= 3.5);
    map.classList.toggle('street-view', local);
    map.style.setProperty(
      '--pin-size',
      String(Math.min(1.6, Math.max(0.85, 830 / map.clientWidth)) / zoom),
    );
    minus.disabled = zoom <= 1;
    plus.disabled = zoom >= 26;
    const onSheet =
      local &&
      Math.abs(centreOfView()[0] - centre[0]) < 124 * scale &&
      Math.abs(centreOfView()[1] - centre[1]) < 118.5 * scale;
    const pixels = ((onSheet ? scale : unit) * zoom * map.clientWidth) / 1120;
    const metres =
      [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((m) => m * pixels >= 43) ?? 1000;
    ruler.style.width = metres * pixels + 'px';
    ruler.textContent = metres === 1000 ? '1 km' : metres + ' m';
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
      render(start + (next - start) * t, x + (target[0] - x) * t, y + (target[1] - y) * t);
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
    const next = Math.max(1, Math.min(26, zoom * factor));
    const [cx, cy] = centreOfView(),
      [x, y] = anchor;
    render(next, x + ((cx - x) * zoom) / next, y + ((cy - y) * zoom) / next);
  }
  minus.onclick = () => zoomAt(1 / 1.5);
  plus.onclick = () => zoomAt(1.5);
  fit.onclick = () => travel(1, [560, 320]);
  streets.onclick = () => travel(5.35, centre);
  locate.onclick = () => travel(12, project(pos.x, pos.z));
  labels.onclick = () =>
    labels.setAttribute('aria-pressed', String(!map.classList.toggle('unlabelled')));
  map.onwheel = (e) => {
    e.preventDefault();
    zoomAt(Math.exp(-Math.sign(e.deltaY) * 0.16), point(e));
  };
  map.ondblclick = (e) => travel(Math.min(26, zoom * 2), point(e));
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
    player.setAttribute('transform', `translate(${project(pos.x, pos.z).join(' ')})`);
    render(1, 560, 320);
  };
}
