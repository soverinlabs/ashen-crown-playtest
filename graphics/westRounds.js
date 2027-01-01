import { caravanRoute } from './sabrathaLife.js';
import { identity } from './residents/people.mjs';
import { islandMarket, islandResident, nearestIslandMarket } from './islandLife.js';
import { neighbours, lane } from './neighbours.js';
import { westernMarkets, localMarket } from './westLife.js';
import { westRoads } from './westGeo.js';

export function assignTrip(c, trip) {
  const [id, x, z, u, v, side, , , path] = trip;
  const yaw = Math.atan2(u - x, v - z);
  const { m, mode } = c;
  const length = path?.length ?? Math.hypot(u - x, v - z);
  const wait = trip[9] ?? 3.8 + 2.5 * m.person.phase;
  const duration = length / (mode === 'carry' ? 0.83 : 0.93 + 0.23 * m.person.phase) + 0.42;
  Object.assign(c, { x, z, yaw });
  m.visitId = id;
  m.errand = [
    x,
    z,
    length,
    duration,
    wait,
    ((id * 0.618034) % 1) * 2 * (duration + wait),
    yaw,
    yaw + (side * Math.PI) / 2,
    path,
  ];
  m.errandMode = mode;
  m.motion.route = undefined;
  m.motion.delay = 0;
}

// Walk the actual surveyed bends. Cut the route at obstacles and only use
// stretches with room to walk, pass a cart and turn around at both ends.
export function countryRounds(layout, roads = westRoads) {
  const trips = [];
  for (const { points } of roads) {
    for (const side of [-1, 1]) {
      const route = lane(points, side * 1.05);
      let segment = [];
      const p = {};
      for (let i = 0; i <= Math.ceil(route.length); i++) {
        route.at(Math.min(i, route.length), p);
        if (
          i < route.length &&
          layout.open(p.x, p.z) &&
          layout.open(p.x + 0.15, p.z) &&
          layout.open(p.x - 0.15, p.z)
        ) {
          segment.push([p.x, p.z]);
          if (segment.length < 82) continue;
        }
        if (segment.length > 22) {
          const path = lane(segment, 0);
          trips.push([0, path.start.x, path.start.z, path.end.x, path.end.z, side, , , path]);
        }
        segment = [];
      }
    }
  }
  return trips;
}

const occupations = {
  olive: [0, 10, 13, 17, 24, 9, 15],
  grain: [0, 11, 12, 8, 19, 13, 17],
  potters: [9, 21, 22, 10, 13, 17],
  tarentum: [4, 7, 8, 9, 19, 23, 21, 15],
  crossing: [23, 15, 13, 14, 17, 22, 24],
  inlet: [4, 7, 8, 13, 19, 9, 17],
};
function midpoint(trip) {
  return {
    x: (trip[1] + trip[3]) / 2,
    z: (trip[2] + trip[4]) / 2,
    radius: (trip[8]?.length ?? Math.hypot(trip[1] - trip[3], trip[2] - trip[4])) / 2,
    trip,
  };
}

// Reuse the clothed crossing and town walkers for distant streets. Routes
// sharing a skeleton never overlap at street range. Keep a unique dialogue
// ID on each route, so returning to town restores the original conversation.
export function westPool(layout, cast, trips) {
  const homes = new Map(trips.map((t) => [t[0], t]));
  const pool = cast
    .filter((c) => c.m.person.id >= 400 && c.m.person.id < 600)
    .map((c) => ({
      c,
      base: c.m.person.base ?? identity(c.m.person.id).base,
      routes: [midpoint(homes.get(c.m.person.id))],
    }));
  const routes = westernMarkets
    .flatMap((m) => neighbours(layout, [], m))
    .concat(countryRounds(layout));
  const streets = { roads: layout.islandRoads, open: layout.open };
  for (const { site } of layout.markets ?? []) {
    const market = islandMarket(site);
    // Customers stop facing the goods at each end of the court. Reserve
    // their lanes before assigning the longer deliveries through town.
    const queue = [];
    if (market.gear) {
      const counters = layout.stalls.filter((s) => s.town === market.id);
      const stops = [
        ...counters,
        ...layout.workstations
          .filter((w) => w[5] === market.id)
          .map(([, x, z, , job]) => ({ x, z, job })),
        ...counters.flatMap((s) => s.gear ?? []),
      ];
      for (const side of [-1, 1])
        for (const half of [-1, 1]) {
          const x = market.x + side * 3;
          // Align the buyer with real goods or a worker on this side of the court.
          // Preserve Sabratha's authored freight schedule and the clear central crossing.
          const targets = stops
            .filter((s) => (s.x - market.x) * side > 0 && (s.z - market.z) * half > 0)
            .sort((a, b) => (b.z - a.z) * half);
          const outer = market.queue ? undefined : targets[0];
          const inner = targets[1];
          const far = outer ? outer.z - market.z : half * 8.4;
          const near = outer && inner ? inner.z - market.z : half * 1.35;
          const start = Math.min(near, far);
          const end = Math.max(near, far);
          let clear = true;
          for (let z = start; z <= end + 0.01; z += 0.15)
            if (!layout.open(x, market.z + z)) {
              clear = false;
              break;
            }
          if (clear && layout.open(x, market.z + end)) {
            const trip = [0, x, market.z + start, x, market.z + end, side];
            // Allow longer for weighing, counting payment and fitting tack.
            if (outer)
              trip[9] = [9, 14, 19].includes(outer.job) || outer.kind === 'tack' ? 6.4 : 4.2;
            queue.push(trip);
          }
        }
    }
    const trips = queue.concat(neighbours(streets, queue, market, site.major ? 132 : 78));
    for (const [i, trip] of trips.entries()) {
      trip[0] = market.start + 16 + i;
      if (market.queue && i < queue.length) routes.push(caravanRoute(market, i));
      else routes.push(trip);
    }
  }
  // Travellers head along the surveyed arterial bends, with local news
  // from the nearest market. Leave the centre to the shorter town errands.
  const passages = new Map();
  const arteries = layout.islandRoads?.filter((road) => !road.village) ?? [];
  for (const trip of countryRounds(layout, arteries)) {
    const route = midpoint(trip);
    const market = nearestIslandMarket(route);
    if (Math.hypot(route.x - market.x, route.z - market.z) < route.radius + 50) continue;
    const n = passages.get(market) ?? 0;
    trip[0] = market.start + 256 + n;
    passages.set(market, n + 1);
    routes.push(trip);
  }
  // A job determines a fitted outfit. Prefer different customers at
  // nearby counters, including a different face from the staff on duty.
  const courts = new Map();
  for (const { site } of layout.markets ?? []) {
    const market = islandMarket(site);
    if (!market.gear) continue;
    const staff = (layout.workstations ?? [])
      .filter((w) => w[5] === market.id)
      .map(([id, x, z, , job]) => ({ x, z, id, job }));
    const sellers = (layout.stalls ?? []).filter((s) => s.town === market.id);
    courts.set(
      market,
      [...staff, ...sellers].map(({ x, z, id, job }) => ({ x, z, job, base: identity(id).base })),
    );
  }
  let id = 1000;
  for (const trip of routes) {
    trip[0] ||= id++;
    const route = midpoint(trip);
    const town = islandResident(trip[0]);
    const jobs = town?.errands ?? occupations[localMarket(route).village];
    const court = courts.get(town);
    // Job coverage in a busy square must not depend on how many roads
    // another town generated. Prefer new faces and trades within this queue.
    const queue = court && trip[0] >= town.start + 16 && trip[0] < town.start + 20;
    const nearby = court?.filter((c) => (route.x - c.x) ** 2 + (route.z - c.z) ** 2 < 18 ** 2);
    let chosen,
      best = -Infinity;
    for (const slot of pool) {
      if (queue && town.queue && slot.c.mode === 'carry') continue;
      const trade = slot.c.m.job;
      if (
        (trade === 4 || trade === 7 || (town && trade >= 3 && trade <= 6)) &&
        !jobs.includes(trade)
      )
        continue;
      let space = Infinity;
      for (const other of slot.routes) {
        space = Math.min(
          space,
          Math.sqrt((route.x - other.x) ** 2 + (route.z - other.z) ** 2) -
            route.radius -
            other.radius,
        );
      }
      let repeat = 0;
      if (nearby)
        for (const c of nearby) {
          if (queue && c.queue) {
            if (c.base === slot.base) repeat += 400;
            if (c.job === trade) repeat += 120;
          }
          if (c.job === trade) repeat += 17;
          if (c.base === slot.base) repeat += c.job === trade ? 70 : 9;
        }
      const score =
        Math.min(space, 155) +
        (jobs.includes(trade) ? (queue ? 600 : town ? 35 : 9) : 0) -
        slot.routes.length * 1.5 -
        repeat;
      if (space > 110 && score > best) {
        best = score;
        chosen = slot;
      }
    }
    if (chosen) {
      chosen.routes.push(route);
      court?.push({ x: route.x, z: route.z, job: chosen.c.m.job, base: chosen.base, queue });
    }
  }
  let lastX = Infinity,
    lastZ = Infinity;
  return ({ x, z }) => {
    if ((lastX - x) ** 2 + (lastZ - z) ** 2 < 16) return;
    lastX = x;
    lastZ = z;
    for (const { c, routes } of pool) {
      let best = Infinity,
        selected;
      for (const entry of routes) {
        const distance = Math.sqrt((x - entry.x) ** 2 + (z - entry.z) ** 2) - entry.radius;
        if (distance < best) {
          selected = entry;
          best = distance;
        }
      }
      if (c.m.visitId !== selected.trip[0] && !c.m.motion.conversation)
        assignTrip(c, selected.trip);
    }
  };
}
