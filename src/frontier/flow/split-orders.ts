import {
  assignDetail,
  canSplit,
  dispatchCase,
  handcart,
  path,
  post,
  recallCase,
  recallDetail,
  recoverCase,
  type Split,
} from '../../sim/split-shipment';
import type { RouteOperation } from '../../sim/route-operation';
import type { Signal } from '../../sim/south-hollow';
import type { Point } from '../../sim/payroll';
import { streets } from '../world/ardea';
import { registerLane } from '../../sim/register-run';

export function splitOrders(parent: HTMLElement, overview: (open: boolean) => void, p: Point) {
  const box = document.createElement('div');
  box.hidden = true;
  box.className = 'ard-orders';
  box.setAttribute('aria-label', 'Field orders');
  parent.append(box);
  let open = false,
    selected = false,
    withdraw = true,
    lane: Split['lane'] = 'trees',
    cover: 'fire' | 'gate' = 'fire',
    last = '',
    clock = 0;
  let refresh = 0;
  let route: RouteOperation | undefined, signal: Signal | undefined;
  const map = document.createElement('canvas');
  map.width = 510;
  map.height = 230;
  map.setAttribute('role', 'img');
  map.setAttribute('aria-label', 'Dispatch route, north up. Blue marks your position.');
  function close() {
    if (open) overview(false);
    open = selected = false;
  }
  function key(code: string) {
    if (!route || box.hidden) return false;
    if (code === 'KeyV' || (open && code === 'Escape')) {
      if (open) close();
      else {
        open = true;
        overview(true);
      }
      return true;
    }
    if (!open) return false;
    const b = route.split;
    if (code === 'Digit1') selected = true;
    else if (code === 'Digit2') {
      if (b) cover = cover === 'fire' ? 'gate' : 'fire';
      else lane = lane === 'trees' ? 'road' : 'trees';
    } else if (code === 'Digit3') withdraw = !withdraw;
    else if (code === 'KeyX') {
      if (b?.detail) recallDetail(b);
      else recallCase(route);
      close();
    } else if (code === 'Enter' && selected) {
      if (!b) dispatchCase(route, lane, withdraw);
      else if (b.phase === 'dropped') recoverCase(route, p);
      else assignDetail(b, cover, signal?.register);
      close();
    } else return !['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'KeyC'].includes(code);
    return true;
  }
  box.onpointerdown = (e) => e.stopPropagation();
  box.onclick = (e) => {
    e.stopPropagation();
    const button = (e.target as HTMLElement).closest('button');
    if (button) key(button.value);
  };
  function draw(s: RouteOperation) {
    const c = map.getContext('2d')!;
    const b = s.split,
      watch = b?.phase === 'received';
    const x = (v: number) => (watch ? 260 + (v + 135) * 30 : 24 + (v + 235) * 4.6);
    const y = (v: number) => (watch ? 205 - (v - 44) * 7 : 207 - (v - 14) * 5.5);
    c.clearRect(0, 0, map.width, map.height);
    // Ink the same streets as the riding compass, north up.
    c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    for (const street of streets) {
      c.moveTo(x(street[0][0]), y(street[0][1]));
      for (let i = 1; i < street.length; i++) c.lineTo(x(street[i][0]), y(street[i][1]));
    }
    c.strokeStyle = '#81502650';
    c.lineWidth = 13;
    c.stroke();
    c.strokeStyle = '#f6dfab';
    c.lineWidth = 8;
    c.stroke();
    c.fillStyle = '#674220';
    c.fill(new Path2D('M35 15L45 53L35 42L25 53Z'));
    c.textAlign = 'center';
    c.font = 'bold 20px Georgia';
    c.fillText('N', 35, 74);
    const track = watch
      ? [
          post,
          { x: registerLane, z: (b.detail?.cover ?? cover) === 'fire' ? 55 : 63 },
          { x: registerLane, z: 70 },
        ]
      : path(b?.rack ?? { x: s.cargo.x, z: s.cargo.z + 1.55 }, b?.lane ?? lane);
    // Show the fork, including the route the porter would lose by choosing cover.
    c.beginPath();
    if (!watch) {
      for (const way of ['road', 'trees'] as const) {
        const route = path(track[0], way);
        c.moveTo(x(route[0].x), y(route[0].z));
        for (const a of route.slice(1)) c.lineTo(x(a.x), y(a.z));
      }
    } else {
      c.moveTo(x(registerLane), 0);
      c.lineTo(x(registerLane), map.height);
    }
    c.lineWidth = 14;
    c.strokeStyle = '#9e673777';
    c.stroke();
    c.lineWidth = 10;
    c.strokeStyle = '#f8e3b3';
    c.stroke();
    if (!watch) {
      c.fillStyle = '#405531ba';
      for (let i = 0; i < 10; i++) {
        const u = x(-220.2) - 15 - (i % 2) * 12;
        const v = y(23 + i * 1.75);
        c.beginPath();
        c.moveTo(u, v - 14);
        c.lineTo(u - 7, v);
        c.lineTo(u + 7, v);
        c.fill();
        c.fillRect(u - 1, v, 2, 4);
      }
    }
    c.strokeStyle = '#713019';
    c.lineWidth = 5;
    c.setLineDash([9, 10]);
    c.beginPath();
    for (const a of track) c.lineTo(x(a.x), y(a.z));
    c.stroke();
    c.setLineDash([]);
    function dot(a: Point, color: string, label = '', left = false, offset = 0) {
      const u = x(a.x),
        v = y(a.z);
      c.fillStyle = color;
      c.beginPath();
      c.arc(u, v, 9, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#f5ddaa';
      c.lineWidth = 3;
      c.stroke();
      if (!label) return;
      c.font = 'bold 24px Georgia';
      c.textAlign = left ? 'right' : 'left';
      const tx = u + (left ? -14 : 14);
      const ty = Math.max(24, Math.min(217, v + 8 + offset));
      c.lineWidth = 6;
      c.strokeText(label, tx, ty);
      c.fillText(label, tx, ty);
    }
    const red = '#8e2719',
      green = '#19483b',
      brown = '#452910';
    if (!watch) {
      const cart = b ? handcart(b) : s.cargo;
      dot(s.millGuard!, red, 'Patrol', false, -14);
      dot(cart, brown, 'Case', x(cart.x) > 350, 21);
      dot(post, green, 'Watch', true, -12);
    } else {
      dot(post, brown, 'Post', true);
      dot({ x: registerLane, z: 70 }, brown, 'Gate', true);
      dot({ x: registerLane, z: 51 }, red, 'Fire', true);
      if (signal?.register) dot({ x: registerLane, z: signal.register.z }, red, 'Runner');
      dot(b.detail ?? post, green);
    }
    dot(p, '#214663');
  }
  const button = (code: string, text: string) =>
    '<button type="button" value="' + code + '">' + text + '</button>';
  function update(s: RouteOperation | undefined, h: Signal | undefined, dt: number) {
    route = s;
    signal = h;
    const b = s?.split;
    if (!s || h?.outcome || (!b && !canSplit(s))) {
      close();
      box.hidden = true;
      return;
    }
    // Keep drawing live movement without rebuilding identical text each frame.
    if (!box.hidden && !open && last && !map.parentNode && (refresh -= dt) > 0) return;
    refresh = 0.1;
    box.hidden = false;
    const d = b?.detail,
      watch = b?.phase === 'received',
      run = h?.register;
    const status = !b
      ? 'Give the Watch one case for a lookout. The mill pays 4 gold instead of 8.'
      : b.phase === 'loading'
        ? 'The porter has hold of the case.'
        : b.phase === 'taken'
          ? 'Patrol seized the case. Turn the runner yourself.'
          : b.phase === 'retreat'
            ? 'Withdrawing to cover.'
            : b.phase === 'dropped'
              ? 'Case on the road. Ride within 4 m to send it on.'
              : !watch
                ? b.diverted
                  ? 'Patrol drawn off.'
                  : b.seen
                    ? 'The patrol sees him! Ride close to draw them off.'
                    : 'The porter is bound for the Watch.'
                : run?.phase === 'burned'
                  ? 'Register lost. Lift the barrier for the families.'
                  : run && run.phase !== 'running'
                    ? run.phase === 'returning'
                      ? 'Runner turning back. Meet him at the gate.'
                      : 'Original returned. Hold G to post or E for privacy.'
                    : !d
                      ? run
                        ? 'Runner moving. Assign the lookout now.'
                        : 'The Watch has the case. Post a lookout before ringing the bell.'
                      : d.action === 'assigned'
                        ? run
                          ? 'Post exposed. Lookout moving.'
                          : 'Lookout ready. Ring the bell to draw the runner.'
                        : 'Lookout recalled. Ride ahead of the runner and press G.';
    const orderable =
      !b || b.phase === 'dropped' || (watch && !d && (!run || run.phase === 'running'));
    // Keep routine travel quiet. Show dispatches when the player can act.
    const urgent =
      b &&
      (b.phase === 'dropped' ||
        b.phase === 'taken' ||
        (b.phase === 'moving' && b.seen && !b.diverted) ||
        (watch && !d && !run));
    let html =
      '<header>' +
      button('KeyV', open ? 'V · Fold' : 'V · Orders') +
      (open ? (watch ? 'Watch post' : 'Dispatch') : '') +
      '</header>';
    if (open || urgent || !b) html += '<p>' + status + '</p>';
    if (open) {
      if (orderable) {
        html += button('Digit1', '1 · ' + (watch ? 'Lookout' : 'Porter') + (selected ? ' ✓' : ''));
        if (!b)
          html +=
            button('Digit2', '2 · ' + (lane === 'trees' ? 'Tree cover' : 'Fast road · exposed')) +
            button('Digit3', '3 · ' + (withdraw ? 'Fall back' : 'Push through'));
        if (watch) html += button('Digit2', '2 · Cover ' + cover);
        if (selected) html += button('Enter', 'Enter · Send');
      }
      if (b?.phase === 'moving' || b?.phase === 'loading' || d?.action === 'assigned')
        html += button('KeyX', 'X · Recall');
    }
    if (html !== last) {
      box.innerHTML = last = html;
      if (open) box.firstElementChild!.after(map);
      clock = 0;
    }
    if (open && (clock -= dt) <= 0) {
      draw(s);
      clock = 0.08;
    }
  }
  return {
    key,
    update,
    close,
    get open() {
      return open;
    },
  };
}
