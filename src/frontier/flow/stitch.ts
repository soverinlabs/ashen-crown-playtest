import type { Intel } from './survey';
import { east, south, gates } from './engrave';

const tine = 'M0 13V-3M-7 -10Q-8 0 0 3Q8 0 7 -10M-10 -6L-7 -12L-4 -6M4 -6L7 -12L10 -6';
export const fork = `<svg class="fr-fork" viewBox="-13 -15 26 30" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${tine}"/></svg>`;

export function shoreside(info: Intel) {
  const lent = info.own.filter((unit) => unit.house === 'saltmere').length;
  return Math.min(2 - lent, info.houses?.courts.saltmere.levies.length ?? 2);
}

export function wedding() {
  const knot = new Path2D('M0 0C-60 -65 -61 65 0 0S61 65 0 0C-46 -55 46 -55 0 0S46 55 0 0');
  const crossing = new Path2D('M-10 11Q0 0 10 -11');
  const eye = new Path2D('M-42 0Q0 -37 42 0Q0 37 -42 0ZM-56 0H-34M34 0H56');
  const prongs = [
    new Path2D('M-6 1Q-28 -7 -51 2M-43 -3L-52 2L-42 5'),
    new Path2D('M-6 5Q-30 26 -50 22M-42 18L-51 22L-43 27'),
  ];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let identity = '';
  let silk: Path2D;
  let length = 0,
    returning = '',
    start = -Infinity;
  function home(place: string, time: number) {
    returning = place;
    start = time;
  }
  function draw(pen: CanvasRenderingContext2D, info: Intel, time: number) {
    const pact = info.houses?.pacts.player;
    const seat = info.seats.find((site) => site.id === pact?.place);
    if (!pact || !seat) return;
    const dawn = east(gates.player),
      foot = south(gates.player) - 124;
    const left = east(seat) - 14,
      top = south(seat) - 10;
    if (identity !== seat.id) {
      identity = seat.id;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const route = `M${left} ${top} C${left - 64} ${top + 18} 720 ${top + 53} 720 185 C704 139 668 148 599 154 C425 166 303 87 ${dawn} ${foot} Q${dawn - 27} ${foot + 31} ${dawn} ${foot + 62}`;
      path.setAttribute('d', route);
      length = path.getTotalLength();
      silk = new Path2D(route);
    }
    pen.save();
    pen.lineCap = 'round';
    const thread = (path: Path2D, width: number) => {
      for (const [weight, color] of [
        [width + 3, '#372411'],
        [width + 1, '#e8af62'],
        [width, '#193b48'],
      ] as const) {
        pen.strokeStyle = color;
        pen.lineWidth = weight;
        pen.stroke(path);
      }
      pen.strokeStyle = '#fff4c6';
      pen.lineWidth = 1.3;
      pen.setLineDash([4, 6]);
      pen.lineDashOffset = reduced.matches ? 0 : -time * 12;
      pen.stroke(path);
      pen.setLineDash([]);
    };
    thread(silk, 4);
    const passage = (time - start) / 3;
    const homeward = !reduced.matches && returning === seat.id && passage < 1;
    if (homeward) {
      pen.save();
      pen.strokeStyle = '#fffbea';
      pen.lineWidth = 3;
      pen.setLineDash([65, length + 65]);
      pen.lineDashOffset = (length + 65) * passage - length;
      pen.stroke(silk);
      pen.restore();
    }
    pen.save();
    pen.translate(720, 185);
    pen.rotate(-0.32);
    thread(knot, 5);
    thread(crossing, 5);
    pen.restore();
    pen.save();
    pen.translate(dawn, foot);
    for (let index = 0; index < 48; index++) {
      pen.rotate(Math.PI / 24);
      pen.fillStyle = '#4a321e';
      pen.fillRect(-0.55, 24, 1.1, index % 3 ? 6 : 15);
    }
    pen.fillStyle = '#f7deb0';
    pen.fill(eye);
    thread(eye, 2);
    pen.beginPath();
    pen.arc(0, 0, 15, 0, Math.PI * 2);
    pen.fillStyle = '#122a37';
    pen.fill();
    pen.strokeStyle = '#fff0bc';
    pen.lineWidth = 2;
    pen.stroke();
    pen.beginPath();
    pen.arc(-3, -3, 10, 0.1, Math.PI * 1.4);
    pen.stroke();
    pen.restore();
    const waiting = seat.id === 'saltmere' ? shoreside(info) : 0;
    pen.translate(left, top);
    if (homeward) pen.globalAlpha *= Math.max(0, (passage - 0.75) * 4);
    for (let index = 0; index < waiting; index++) {
      thread(prongs[index], 2);
    }
    pen.restore();
  }
  return { draw, home };
}
