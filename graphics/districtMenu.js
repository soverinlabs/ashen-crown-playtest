import { accounts, sabrathaState } from './sabrathaState.js';
import { wharf } from './sabrathaPort.js';
import { eastRoad } from './islandSites.js';
import { islandMarkets, nearestIslandMarket } from './islandLife.js';
import { westernMarkets, localMarket } from './westLife.js';
import { workFor, workplaces } from './districtWork.js';
import { atlas, bindAtlas } from './districtAtlas.js';
import { stalls } from './rounds.js';
import { doorOffset } from './blocks.js';
import { coast, piers } from './region.js';
import { axis, clusters, dx, dz, west, zMin, zMax, start, end } from './corridor.js';

export const hamlets = clusters.map((z, i) => ({
  x: axis(z),
  z,
  name: ['Orchard Lane', 'Sawyers’ Green', 'Vineyard Rise'][i],
}));

const title = {
  timber: 'Timber yard',
  church: 'Aulon church',
  hall: 'Council hall',
  customs: 'Customs house',
  store: 'Shop',
  warehouse: 'Warehouse',
  gate: 'South gate',
  inn: 'Inn',
  home: 'House',
};
const notes = {
  timber: 'The sawyers store cut boards here. The carpenter and blacksmith work in the yard.',
  church:
    'The church stands on the northern square. Return here from the council hall or take the east road down to the landing.',
  hall: 'The council keeps its street survey here. Choose a public building or a quay to trace a walking route.',
  customs:
    'Cargo comes ashore east of here. Choose a warehouse or a berth to trace the route between them.',
  warehouse:
    'The warehouse faces the freight road. The customs house and the deep pier both open onto it.',
  gate: 'The main road leads north into Aulon. Follow it south to the warehouses and trading stalls at South Docks.',
  inn: 'The innkeeper keeps a list of places to stop along the road. Choose your next stop.',
  home: 'This is a private home. Use the street directory to find a nearby inn or shop.',
  store: 'This shop fronts the local trading streets. Choose a stall to visit its seller.',
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function entrance(p) {
  const s = Math.sin(p.yaw),
    c = Math.cos(p.yaw),
    u = doorOffset(p),
    v = p.kind === 'gate' ? 0 : p.d / 2 + 1.2;
  if (p.western) {
    const market = p.island
      ? (islandMarkets.find((m) => m.id === p.village) ?? nearestIslandMarket(p))
      : localMarket(p);
    const publicDoor = !['home', 'store'].includes(p.kind);
    const name = p.kind === 'church' ? 'Church' : title[p.kind];
    return {
      x: p.x + c * u + s * v,
      z: p.z - s * u + c * v,
      name: p.village === 'hamlet' ? 'Wayside ' + name.toLowerCase() : market.name + ' · ' + name,
      village: market.village,
      kind: publicDoor ? 'western' : p.kind,
      notice: publicDoor ? market.notice : notes[p.kind],
      localWork: publicDoor ? market.work : undefined,
    };
  }
  const kind =
    p.kind === 'warehouse' && p.z > start && p.z < end
      ? 'timber'
      : p.kind === 'hall' && p.z > 0
        ? 'customs'
        : p.kind;
  return { x: p.x + c * u + s * v, z: p.z - s * u + c * v, kind, name: title[kind] };
}

// Flood only once per destination. Follow the gradient from the current
// position, so taking a different lane never requires reselecting the route.
export function navigation(layout) {
  // One-metre routing across the island. Allocate only touched 32 m tiles,
  // avoiding the cost of dense arrays over the sea and unvisited wilderness.
  const stride = 16384,
    left = -8192,
    top = -8192;
  const tiles = [];
  let epoch = 0;
  function tile(i) {
    const key = (i >>> 19) * 512 + ((i & 16383) >>> 5);
    const data = (tiles[key] ??= {
      epoch,
      road: new Uint8Array(1024),
      valid: new Int8Array(1024),
      steps: new Int32Array(1024),
      links: new Int16Array(1024),
    });
    if (data.epoch !== epoch) {
      data.epoch = epoch;
      data.steps.fill(0);
    }
    return data;
  }
  const offset = (i) => (i & 31) + ((i >>> 9) & 992);
  const cell = ({ x, z }) => Math.round(x) - left + stride * (Math.round(z) - top);
  const location = (i) => ({ x: (i % stride) + left, z: Math.floor(i / stride) + top });
  const walkable = (i) => {
    if (!tile(i).valid[offset(i)]) {
      const { x, z } = location(i);
      tile(i).valid[offset(i)] = layout.open(x, z) ? 1 : -1;
    }
    return tile(i).valid[offset(i)] === 1;
  };
  const dirs = [1, -1, stride, -stride, stride + 1, stride - 1, -stride + 1, -stride - 1];
  function nearest(point) {
    const p = cell(point);
    if (walkable(p)) return p;
    for (const d of dirs) if (walkable(p + d)) return p + d;
  }
  // Prefer the actual roads. A route can still leave a road to reach its
  // destination, avoid a stall or take a shortcut in an unpaved yard.
  for (const { points, width, id } of layout.roads.concat(layout.islandRoads ?? [])) {
    // The source survey leaves breaks of up to 18 m around a junction
    // symbol. Include the traversable shoulders between meeting road ends.
    if (id !== undefined && layout.islandRoads) {
      for (const [x, z] of [points[0], points.at(-1)]) {
        for (let a = -11; a <= 11; a++)
          for (let b = -11; b <= 11; b++) {
            if (a * a + b * b > 121) continue;
            const i = cell({ x: x + a, z: z + b });
            tile(i).road[offset(i)] ||= 1;
          }
      }
    }
    for (let j = 1; j < points.length; j++) {
      const [ax, az] = points[j - 1],
        [bx, bz] = points[j];
      const length = Math.hypot(bx - ax, bz - az);
      if (!length) continue;
      const centre = (width - 1) * 0.5;
      const r =
        centre + (layout.islandRoads && [31, 41, 53, 6, 7, 50, 15, 16].includes(id) ? 10 : 3);
      for (let z = Math.floor(Math.min(az, bz) - r); z <= Math.max(az, bz) + r; z++) {
        for (let x = Math.floor(Math.min(ax, bx) - r); x <= Math.max(ax, bx) + r; x++) {
          const t = Math.min(
            1,
            Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (length * length)),
          );
          const d2 = (ax + t * (bx - ax) - x) ** 2 + (az + t * (bz - az) - z) ** 2;
          if (d2 <= r * r) {
            const i = cell({ x, z });
            tile(i).road[offset(i)] = d2 <= centre * centre ? 2 : tile(i).road[offset(i)] || 1;
          }
        }
      }
    }
  }
  // Only expand as far as the current walker. Keep the frontier so a turn
  // off the route costs a few more cells instead of a new kilometre search.
  // Only search roads and their shoulders first. Clear the visited cells
  // on a new destination rather than touching eight million cells per click.
  let pending, cost, last;
  let search, failed, deadline;
  function mark(goal) {
    epoch++;
    search = failed = undefined;
    pending = [];
    cost = 1;
    last = nearest(goal);
    const p = last;
    if (p === undefined) return;
    tile(p).steps[offset(p)] = 1;
    pending[cost] = [p];
  }
  function* reach(point) {
    for (
      ;
      cost < pending.length &&
      (!tile(point).steps[offset(point)] || cost < tile(point).steps[offset(point)]);
      cost++
    ) {
      if ((cost & 7) === 0 && performance.now() >= deadline) yield;
      const cells = pending[cost];
      if (!cells) continue;
      pending[cost] = undefined;
      for (const from of cells) {
        if (tile(from).steps[offset(from)] !== cost) continue;
        for (const d of dirs) {
          const next = from + d;
          // Allow the last few steps onto piers, yards and unpaved porches.
          if (
            !tile(next).road[offset(next)] &&
            (Math.abs(next - last) > stride * 36 ||
              Math.abs((next % stride) - (last % stride)) > 36)
          )
            continue;
          const diagonal = Math.abs(d) > 1 && Math.abs(d) !== stride;
          const score = cost + (diagonal ? 7 : 5) * (tile(next).road[offset(next)] === 2 ? 1 : 3);
          if (
            (tile(next).steps[offset(next)] && tile(next).steps[offset(next)] <= score) ||
            !walkable(next)
          )
            continue;
          if (diagonal) {
            const dz = Math.sign(d) * stride;
            if (!walkable(from + dz) || !walkable(next - dz)) continue;
          }
          tile(next).links[offset(next)] = -d;
          tile(next).steps[offset(next)] = score;
          (pending[score] ??= []).push(next);
        }
      }
    }
  }
  // Forest walkers rejoin the network via the nearest connected lane.
  // Cache their access path as well, so following it costs no second search.
  function* approach(p) {
    if (tile(p).road[offset(p)]) yield* reach(p);
    if (tile(p).steps[offset(p)]) return;
    const queue = [p],
      previous = new Map([[p, 0]]);
    let count = 0;
    for (const i of queue) {
      if ((++count & 127) === 0 && performance.now() >= deadline) yield;
      if (queue.length > 50000) return;
      if (tile(i).road[offset(i)] && !tile(i).steps[offset(i)]) yield* reach(i);
      if (tile(i).steps[offset(i)]) {
        let next = i;
        while (next !== p) {
          const from = previous.get(next);
          // reach() can visit our access trail while looking for the lane.
          // Preserve that shorter trail so its next hop cannot point back.
          if (tile(from).steps[offset(from)]) {
            next = from;
            continue;
          }
          tile(from).links[offset(from)] = next - from;
          tile(from).steps[offset(from)] = tile(next).steps[offset(next)] + 21;
          next = from;
        }
        return;
      }
      for (const d of dirs) {
        const next = i + d;
        if (previous.has(next) || !walkable(next)) continue;
        if (Math.abs(d) > 1 && Math.abs(d) !== stride) {
          const dz = Math.sign(d) * stride;
          if (!walkable(i + dz) || !walkable(next - dz)) continue;
        }
        previous.set(next, i);
        queue.push(next);
      }
    }
  }
  function path(point, max = Infinity, budget = Infinity) {
    const result = [];
    let p = nearest(point);
    if (p === undefined || last === undefined || !pending) return result;
    // Share the frontier across frames when the target is kilometres away.
    // Finish an in-flight request even when the player has kept walking.
    if (failed === p) return result;
    deadline = performance.now() + budget;
    while (!tile(p).steps[offset(p)] || cost < tile(p).steps[offset(p)]) {
      search ??= { start: p, cursor: approach(p) };
      if (!search.cursor.next().done) return null;
      const start = search.start;
      search = undefined;
      if (start === p) {
        if (!tile(p).steps[offset(p)]) failed = p;
        break;
      }
    }
    while (tile(p).steps[offset(p)] > 1 && result.length < max) {
      p += tile(p).links[offset(p)];
      result.push(location(p));
    }
    return result;
  }
  return { mark, path };
}

// Soften the one-metre grid on the chart without moving a waypoint into
// an obstacle. Walking directions still follow the original path.
function trace(route, layout) {
  return route
    .map((p, i) => {
      const a = route[i - 1],
        b = route[i + 1];
      if (a && b) {
        const x = (a.x + p.x + b.x) / 3,
          z = (a.z + p.z + b.z) / 3;
        if (layout.open(x, z)) return x.toFixed(2) + ',' + z.toFixed(2);
      }
      return p.x + ',' + p.z;
    })
    .join(' ');
}

function chart(layout) {
  const text = (x, z, name, size = 5, angle = 0) =>
    `<text transform="translate(${x} ${z}) rotate(${angle})" font-size="${size}" paint-order="stroke" stroke="#ecd6a8" stroke-width="1.4" text-anchor="middle" fill="#392817">${name}</text>`;
  const bank = [],
    edge = [];
  for (let z = zMin; z <= Math.ceil(zMax); z += 1) {
    const v = Math.min(z, zMax);
    bank.push([coast(v), v]);
    edge.push([west(v), v]);
  }

  return `<g role="img" aria-label="Street plan with your position in blue and selected route in red">
 <polygon points="${bank.concat(edge.reverse()).join(' ')}" fill="url(#meadows)" stroke="#69563a" stroke-width="1.4"/>
 <defs>
  <linearGradient id="meadows" gradientTransform="rotate(44 .5 .5)">
   <stop stop-color="#cfb784"/><stop offset=".32" stop-color="#a5aa70"/><stop offset=".68" stop-color="#afad78"/><stop offset="1" stop-color="#c5ac7e"/>
  </linearGradient>
 </defs>
 <polyline points="${bank.join(' ')}" stroke="#dbd49b" stroke-width="2" stroke-linejoin="round" fill="none"/>
 ${piers.map(([x, z, w, d]) => `<rect x="${x - 1}" y="${z - d / 2}" width="${w + 1}" height="${d}" fill="#8b633e"/>`).join('')}
 ${layout.roads
   .concat(layout.islandRoads ?? [])
   .map(
     ({ width, points }) =>
       `<polyline points="${points.join(' ')}" stroke="#f5e2b8" stroke-width="${width}" stroke-linejoin="round" fill="none"/>`,
   )
   .join('')}
 ${layout.plots
   .concat(layout.islandPlots ?? [])
   .map(
     ({ x, z, w, d, yaw, kind }) =>
       `<rect x="${x - w / 2}" y="${z - d / 2}" width="${w}" height="${d}" transform="rotate(${(-yaw * 180) / Math.PI} ${x} ${z})" fill="${['hall', 'church', 'gate'].includes(kind) ? '#7e3624' : kind === 'warehouse' ? '#565b60' : '#9b7352'}" stroke="#65462d" stroke-width=".47"/>`,
   )
   .join('')}
 ${(layout.stalls ?? stalls).map(({ x, z }) => `<circle cx="${x}" cy="${z}" r="1.6" fill="#f8bf40" stroke="#432719" stroke-width=".65"/>`).join('')}
 <g class="town-index">
 ${[
   [135, -42, 'Aulon'],
   [dx - 148, dz + 84, 'South Docks'],
 ]
   .map(
     ([x, z, label]) =>
       `<g transform="translate(${x} ${z})"><g class="waypoint">${text(0, 0, label, 23)}</g></g>`,
   )
   .join('')}
 ${hamlets.map(({ x, z, name }) => `<g transform="translate(${x - 146} ${z})" class="hamlets"><g class="waypoint">${text(0, 0, name, 19)}</g></g>`).join('')}
 </g>
 <g class="towns">${[...hamlets, ...westernMarkets, ...(layout.markets ?? [])].map(({ x, z, name }) => `<g transform="translate(${x - 30} ${z - 22})"><g class="waypoint">${text(0, 0, name, 22)}</g></g>`).join('')}</g>
 <g class="towns">${text(34, -101, 'AULON', 8)}${text(dx - 69, dz + 118, 'SOUTH DOCKS', 7)}</g>
 <g class="lanes">
 ${text(55, -75, 'Church')}${text(31, -57, 'Hall')}${text(44, -25, 'Gate')}
 ${text(dx - 87, dz + 77, 'Customs')}${text(62, -42, 'Market Street', 4)}
 ${text(5, 24, 'Coast Road', 4, -50)}${text(-35, 3, 'West Road', 4, -17)}
 ${text(dx - 67, dz + 86, 'Freight Road', 4)}${text(99, -50, 'Piers')}${text(dx - 20, dz + 86, 'Deep pier')}
 </g></g>`;
}

export function districtMenu(layout, player, cam) {
  const pos = (player.root || player).position;
  const doors = layout.plots.concat(layout.islandPlots ?? []).map(entrance);
  const markets = westernMarkets.concat(layout.markets?.length ? islandMarkets : []);
  const destinations = doors.filter((p) => ['hall', 'church', 'gate', 'customs'].includes(p.kind));
  destinations.push(
    { x: 98, z: -61, name: 'Aulon pier' },
    { x: dx - 22, z: dz + 84, name: 'Deep pier' },
    ...hamlets,
    ...markets,
  );
  const sellers = {
    30: 'Fruit stand',
    31: 'Bakery',
    28: 'Potter',
    34: 'Grain stall',
    32: 'Jug seller',
    107: 'Quay fruit stand',
    115: 'Dock bakery',
    102: 'Aulon grain stall',
  };
  const counters = (layout.stalls ?? stalls).map(({ id, stock, x, z, side }) => ({
    x: x + side * 2,
    z,
    name: sellers[id] ?? sellers[stock],
  }));
  const nav = navigation(layout);
  const work = workFor(player.root || player);
  work.nearest = workplaces(layout);
  work.guide = (point) => {
    goal = point;
    nav.mark(point);
    if (panel.open) panel.close();
  };
  const button = document.querySelector('#site'),
    npcGuide = document.querySelector('#guide');
  document.body.insertAdjacentHTML(
    'beforeend',
    `<style>
 #district-controls:not([hidden]) {position:fixed;top:max(16px,env(safe-area-inset-top));left:12px;z-index:2;display:flex;flex-wrap:wrap;gap:5px;max-width:calc(100vw - 170px)}
 #district-controls button,#district-menu button{cursor:pointer;font:16px Georgia;color:#fff1d4;background:#141b1cf2;border:1px solid #cba875aa;min-height:44px;padding:8px 14px}
 #district-controls button{border-radius:24px}
 #district-controls span{display:inline-block}
 #district-menu{border:1px solid #a7814d;outline:1px solid #c1a56f;outline-offset:-6px;max-width:min(96vw,1450px);max-height:90dvh;box-sizing:border-box;padding:24px;background:linear-gradient(122deg,#f2dcb1,#dac292);color:#2f2114}
 #district-menu::backdrop {background:#11181699}
 #district-menu h2{font-weight:400;margin:0 0 14px;font-size:26px}
 #district-menu header{display:flex;justify-content:space-between;align-items:start;gap:20px}
 #district-menu header button{min-height:36px}
 #district-menu section{display:flex;gap:18px;align-items:start}

 #district-menu aside{max-width:300px}
 #district-menu p{margin:0 0 14px;line-height:1.35}
 #district-menu nav{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:10px 0 16px}
 #district-controls button:hover,#district-menu button:hover,#district-menu button:focus-visible{background:#7c3e25}
 @media(max-width:700px){#district-menu section{display:block}#district-menu aside{max-width:100%}#district-menu{padding:16px}}
 </style>
 <section id="district-controls"><button>Map${matchMedia('(pointer:coarse)').matches ? '' : ' · Tab'}</button><button hidden title="Clear route"></button></section>
 <dialog id="district-menu" aria-labelledby="district-title"><header><h2 id="district-title"></h2><button autofocus>Close</button></header><section><div id="atlas-wrap">${atlas(chart(layout))}</div><aside><output id="satchel"></output><p></p><b>Walking directions</b><nav></nav></aside></section></dialog>`,
  );
  const panel = document.querySelector('#district-menu');
  const controls = document.querySelector('#district-controls');
  const [mapButton, guide] = controls.children;
  const city = markets.find((m) => m.id === 'sabratha');
  const ledger = accounts[sabrathaState];
  const harbour = document.createElement('button');
  harbour.textContent = 'Harbour accounts';
  harbour.hidden = true;
  harbour.onclick = () => show(ledger);
  controls.append(harbour);
  const query = (s) => panel.querySelector(s);
  const openAtlas = bindAtlas(panel, pos);
  let target, goal;
  function stop() {
    goal = null;
    guide.hidden = true;
  }
  work.arrived = (recipient) => {
    if (goal === recipient) stop();
  };
  function show(door) {
    if (document.querySelector('dialog[open]') && !panel.open) return;
    const map = !door;
    const goods = [...work.pack];
    if (work.sail) goods.push('a sail');
    if (work.active) goods.push('delivery of ' + work.active.item);
    query('#satchel').textContent = [work.coins + ' gold', ...goods].join(' · ');
    query('h2').textContent = door?.name || 'Ardea · Towns and trading roads';
    query('section div').hidden = !map;
    query('p').textContent = map
      ? 'Choose a place to follow the roads on foot. Blue shows your direction, red your route and gold the traders.'
      : (door.notice ?? notes[door.kind]);
    const list = query('nav');
    list.replaceChildren();
    function option(name, cb) {
      const b = document.createElement('button');
      b.textContent = name;
      b.onclick = cb;
      list.appendChild(b);
    }
    const info = query('p');
    const offer = door && work.offer(door);
    query('aside b').textContent =
      offer || work.active ? 'Local work & directions' : 'Walking directions';
    if (offer) {
      info.textContent = offer.reason + ' We’ll supply the goods and pay 1 gold on delivery.';
      option(
        'Take ' +
          offer.item +
          ' to the ' +
          offer.goal.name.toLowerCase() +
          ' · ' +
          Math.round(distance(pos, offer.goal)) +
          ' m',
        () => work.take(offer),
      );
    }
    if (work.active) {
      const { item, goal: recipient } = work.active;
      info.textContent +=
        ' Deliver ' + item + ' to the ' + recipient.name.toLowerCase() + ' for 1 gold.';
      option('Resume delivery', () => work.guide(recipient));
      option('Cancel delivery', () => {
        if (goal === recipient) stop();
        work.active = null;
        show(door);
      });
    }
    if (['warehouse', 'customs'].includes(door?.kind)) {
      for (const [job, label] of [
        [7, work.sail ? 'Shipwright' : 'Shipwright · Sail for 3 gold'],
        [6, 'Fisher · Local work'],
      ]) {
        const worker = work.nearest(door, job);
        if (worker) option(label, () => work.guide(worker));
      }
    }
    let choices = destinations;
    if (door === ledger) {
      query('aside b').textContent = 'Darian’s trade preview';
      if (work.active) info.textContent += ' Finish your delivery before changing the port.';
      else {
        info.textContent +=
          ' Each choice restarts this walk at the market or pier. Your bag resets.';
        for (const [label, state] of ledger.choices)
          option(label, () => {
            const url = new URL(location.href);
            url.searchParams.set('place', 'sabratha');
            url.searchParams.set('economy', state);
            if (distance(pos, wharf) < 80) url.searchParams.set('berth', '1');
            else url.searchParams.delete('berth');
            location.assign(url);
          });
      }
      choices = [wharf, city];
    } else if (door?.village) {
      if (door.village === 'sabratha') option(wharf.name, () => work.guide(wharf));
      const market = markets.find((m) => m.village === door.village);
      const nearby = counters.filter((p) => Math.hypot(p.x - market.x, p.z - market.z) < 12);
      const inn = doors
        .filter((p) => p !== door && p.village === door.village && p.localWork)
        .sort((a, b) => distance(door, a) - distance(door, b))[0];
      const stop = eastRoad.findIndex((site) => site.id === market.id);
      // Straight-line proximity can point across the shipping channel.
      // Keep the stops along the through road available from every doorway.
      const onward = markets
        .filter((m) => m !== market)
        .sort((a, b) => distance(a, door) - distance(b, door))
        .slice(0, 2);
      if (stop >= 0) {
        for (const next of [
          stop ? eastRoad[stop - 1] : { x: 42, z: -44, name: 'Aulon' },
          eastRoad[stop + 1],
        ]) {
          if (next && !onward.some((m) => m.id === next.id)) onward.push(next);
        }
      }
      choices = [market, ...nearby, inn, ...onward].filter(Boolean);
    } else if (door?.kind === 'store')
      choices = [...counters]
        .sort((a, b) => distance(a, door) - distance(b, door))
        .filter((p, i, all) => all.findIndex((a) => a.name === p.name) === i);
    else if (door) {
      const kinds = {
        home: ['inn', 'store'],
        warehouse: ['customs', 'hall'],
        inn: ['store', 'inn'],
        customs: ['warehouse', 'gate'],
      }[door.kind] || ['inn', 'store'];
      const nearest = kinds
        .map(
          (kind) =>
            doors
              .filter((p) => p.kind === kind && p !== door)
              .sort((a, b) => distance(door, a) - distance(door, b))[0],
        )
        .filter(Boolean);
      choices = [...new Set([...nearest, ...destinations])].filter((p) => p !== door).slice(0, 5);
    }
    for (const p of choices) option(p.name, () => work.guide(p));
    if (!map) option('Street map', () => show(null));
    if (goal)
      option('Clear route', () => {
        stop();
        panel.close();
      });
    if (map) {
      query('#district-you').setAttribute(
        'transform',
        `translate(${pos.x} ${pos.z}) rotate(${(-cam.rotation.y * 180) / Math.PI})`,
      );
      query('#district-goal').style.display = goal ? '' : 'none';
      if (goal) query('#district-goal').setAttribute('transform', `translate(${goal.x} ${goal.z})`);
      const line = query('#district-trace');
      const destination = goal;
      line.setAttribute('points', '');
      function drawRoute() {
        if (!panel.open || goal !== destination || query('section div').hidden) return;
        const route = nav.path(pos, Infinity, 3);
        if (!route) requestAnimationFrame(drawRoute);
        else line.setAttribute('points', trace(route, layout));
      }
      if (goal) requestAnimationFrame(drawRoute);
    }
    if (!panel.open) panel.showModal();
    if (map) openAtlas();
  }
  mapButton.onclick = () => show(null);
  guide.onclick = stop;
  query('header button').onclick = () => panel.close();
  button.onclick = () => {
    if (target) show(target);
  };
  addEventListener(
    'keydown',
    (e) => {
      if (controls.hidden || e.altKey || e.metaKey || e.ctrlKey) return;
      if (panel.open) {
        e.stopImmediatePropagation();
        return;
      }
      if (document.querySelector('dialog[open]')) return;
      if (e.code === 'Tab' || (e.code === 'KeyE' && target)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) show(e.code === 'Tab' ? null : target);
      }
    },
    true,
  );
  function update(blocked) {
    controls.hidden = cam.userData.survey || !!document.querySelector('#load');
    if (cam.userData.survey) return;
    harbour.hidden =
      cam.userData.rtsPreview || !city || (distance(pos, city) > 165 && distance(pos, wharf) > 165);
    controls.style.top = npcGuide.hidden ? '' : '72px';
    target = null;
    if (!blocked) {
      let best = 1.87;
      for (const door of doors) {
        if (Math.abs(pos.x - door.x) > best || Math.abs(pos.z - door.z) > best) continue;
        const d = distance(pos, door);
        if (d < best) {
          target = door;
          best = d;
        }
      }
    }
    button.hidden = !target;
    if (target) {
      const name = 'E · ' + target.name;
      if (button.textContent !== name) button.textContent = name;
    }
    if (!goal) return;
    const d = distance(pos, goal);
    const withinReach = goal.worker && distance(pos, goal.worker) <= 2.02;
    if (!goal.worker && d < 1.72) return stop();
    if (withinReach && goal !== work.active?.goal && !document.querySelector('#action').hidden)
      return stop();
    const next = withinReach ? goal.worker : nav.path(pos, 4, 3)?.at(-1) || goal;
    const angle = Math.atan2(next.x - pos.x, pos.z - next.z) + cam.rotation.y;
    if (guide.hidden || !guide.firstElementChild) {
      guide.hidden = false;
      guide.innerHTML = '<span>↑</span> <b></b> ×';
    }
    guide.firstElementChild.style.transform = 'rotate(' + angle + 'rad)';
    const label = withinReach
      ? 'Face the ' + goal.name.toLowerCase()
      : goal.name + ' · ' + Math.round(d) + ' m';
    if (guide.lastElementChild.textContent !== label) guide.lastElementChild.textContent = label;
  }
  update.paused = () => panel.open;
  update.harbour = () => show(ledger);
  update.route = work.guide;
  update.destination = () => goal;
  return update;
}
