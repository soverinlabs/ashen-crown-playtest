import { unit } from '../world/scale';
import { landings } from '../world/ferries';
import preview from '../../../docs/island-preview.webp';
import relief from '../../../docs/island.webp';
import type { FrontierContext } from '../types';
import './island.css';

export const seats = [
  [249, 341, 'Naupactos', 'Fishing port'],
  [427, 165, 'Orestis', 'Mountain mines'],
  [824, 341, 'Epidaurus', 'Spring orchards'],
  [880, 403, 'Sabratha', 'Caravan yards'],
  [602, 434, 'Aulon', 'River port'],
  [294, 496, 'Tarentum', 'Vineyards and kilns'],
] as const;

export const districts = [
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
] as const;

function label(x: number, y: number, name: string, detail = '') {
  return `<g transform="translate(${x} ${y})"><g class="pin">
    <path d="M0 -4L4 0 0 4 -4 0Z" fill="#ffe2a6" stroke="#291b10"/>
    <text y="-11">${name}</text><text class="detail" y="19">${detail}</text>
  </g></g>`;
}

export function island(ctx: FrontierContext, layer: HTMLElement) {
  // Match the orthographic survey of the campaign's 606 × 330 world units.

  const project = (x: number, z: number) => [546 + x * unit, 363 + z * unit] as const;
  const sites = [...ctx.sim.year.seats, ...ctx.sim.year.villages!].map((site) => {
    const { x, z } = ctx.toWorld(site);
    return label(...project(x, z), site.name);
  });
  const toggle = document.createElement('button');
  toggle.className = 'fr-island-toggle';
  toggle.textContent = 'Island plan';
  const sheet = document.createElement('dialog');
  sheet.className = 'fr-island';
  sheet.setAttribute('aria-label', 'Proposed island');
  sheet.innerHTML = `<header><button>‹ Valley map</button><span><strong>Island plan</strong>${ctx.terrain.island ? 'Survey roads · Settlements under construction' : 'Only the River Valley is playable'}</span></header>
    <svg viewBox="0 0 1120 640" aria-label="Island terrain and proposed settlements">
      <image width="1120" height="640" href="${preview}"/>
      <image class="relief" width="1120" height="640"/>
      <g class="waters" transform="translate(1036 86)" fill="none" stroke="#dcc59a" stroke-width=".85">
        <circle r="24"/><circle r="26" stroke-dasharray="1 3"/>
        <path d="M-34 0H34 M0 -34V34 M-17 -17L17 17 M-17 17L17 -17"/>
        <path fill="#f2d399" d="M0 -32L5 0 0 22 -5 0Z"/><path fill="#172e38" d="M0 -32L5 0 0 22Z"/>
        <text x="2" y="-40">N</text>
      </g>
      <g class="waters"><text x="756" y="94">NORTH SEA</text><text x="130" y="434">WESTERN GULF</text>
      <text x="560" y="599">SOUTHERN PASSAGE</text></g>
      <g class="places">
        ${seats.map(([x, y, name, detail]) => label(x, y, name, detail)).join('')}
        <g class="districts">${ctx.terrain.island ? landings.map(({ u, v }) => label(u, v, 'Ferry')).join('') : ''}${districts.map(([x, y, name]) => label(x, y, name)).join('')}</g>
        <g class="local">${sites.join('')}${label(546 - 250 * unit, 363, 'Ardea')}${label(546 + 291 * unit, 363, 'Pharah’s keep')}</g>
        <g class="player"><g class="pin"><circle r="5" fill="#164867" stroke="#fff4d7" stroke-width="2"/>
        <text y="23">Veyra</text></g></g>
      </g>
    </svg>
    <nav aria-label="Island zoom"><button aria-label="Zoom out">−</button><button>Fit</button><button aria-label="Zoom in">+</button><button aria-pressed="true">Labels</button><button>Find Veyra</button></nav>`;
  layer.append(toggle, sheet);
  const map = sheet.querySelector('svg')!;
  const marker = map.querySelector('.player')!;
  const [back, minus, fit, plus, labels, locate] = sheet.querySelectorAll('button');
  labels.onclick = () => {
    const hidden = map.classList.toggle('terrain-only');
    labels.setAttribute('aria-pressed', String(!hidden));
  };
  const box = map.viewBox.baseVal;
  const { width, height } = box;
  let scale = 1;
  function move(x: number, y: number) {
    box.x = Math.max(0, Math.min(width - box.width, x));
    box.y = Math.max(0, Math.min(height - box.height, y));
  }
  function zoom(factor: number, anchor = { x: box.x + box.width / 2, y: box.y + box.height / 2 }) {
    const next = Math.min(26, Math.max(1, scale * factor));
    if (next > 1) load('.relief', relief);
    box.width = width / next;
    box.height = height / next;
    move(
      anchor.x + ((box.x - anchor.x) * scale) / next,
      anchor.y + ((box.y - anchor.y) * scale) / next,
    );
    scale = next;
    map.style.setProperty('--pin-size', String(1 / scale));
    map.classList.toggle('close', scale >= 2);
    map.classList.toggle('streets', scale >= 4);
    map.classList.toggle('near', scale >= 18);
  }
  function point(event: MouseEvent) {
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(
      map.getScreenCTM()!.inverse(),
    );
  }
  function load(selector: string, url: string) {
    const image = map.querySelector(selector)!;
    if (!image.hasAttribute('href')) image.setAttribute('href', url);
  }
  toggle.onclick = () => {
    const { x, z } = ctx.commander.position;
    const [px, py] = project(x, z);
    marker
      .querySelector('text')!
      .setAttribute('y', Math.abs(x) > 303 || Math.abs(z) > 165 ? '40' : '23');
    marker.setAttribute('transform', `translate(${px} ${py})`);
    locate.onclick = () => {
      if (map.classList.contains('terrain-only')) labels.click();
      const local = Math.abs(x) < 304 && Math.abs(z) < 166;
      const u = local ? 546 : px,
        v = local ? 363 : py;
      zoom((local ? 26 : 8) / scale, { x: u, y: v });
      move(u - box.width / 2, v - box.height / 2);
    };
    zoom(1 / scale);
    sheet.showModal();
  };
  back.onclick = () => sheet.close();
  minus.onclick = () => zoom(1 / 1.5);
  fit.onclick = () => zoom(1 / scale);
  plus.onclick = () => zoom(1.5);
  map.onwheel = (event) => {
    event.preventDefault();
    zoom(Math.exp(-Math.sign(event.deltaY) * 0.16), point(event));
  };
  let origin: DOMPoint;
  map.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    map.setPointerCapture(event.pointerId);
    origin = point(event);
  };
  map.onpointermove = (event) => {
    if (!map.hasPointerCapture(event.pointerId)) return;
    const current = point(event);
    move(box.x + origin.x - current.x, box.y + origin.y - current.y);
    origin = point(event);
  };
  sheet.onkeydown = (event) => {
    if (event.code === 'KeyC') {
      sheet.close();
      return; // Let the campaign camera handle its normal return key.
    }
    event.stopPropagation();
    if (event.code === 'Escape' || event.code === 'KeyM') {
      event.preventDefault();
      if (!event.repeat) sheet.close();
    }
    if (event.key === '+' || event.key === '=') plus.click();
    if (event.key === '-') minus.click();
    if (event.key === '0') fit.click();
    if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      move(
        box.x + (event.key === 'ArrowLeft' ? -55 : event.key === 'ArrowRight' ? 55 : 0) / scale,
        box.y + (event.key === 'ArrowUp' ? -55 : event.key === 'ArrowDown' ? 55 : 0) / scale,
      );
    }
  };
  return () => {
    if (sheet.open) sheet.close();
  };
}
