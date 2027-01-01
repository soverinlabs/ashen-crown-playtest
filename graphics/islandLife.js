import { caravanCourt } from './sabrathaLife.js';
import { sabrathaState } from './sabrathaState.js';
import { sites } from './islandSites.js';
import { identity } from './residents/people.mjs';
import { jobs } from './lightmaps/residents.mjs';

// Local counters reuse fitted roof kits, stocked table models and transaction
// animations. The two named jobs are staffed even when all walkers are away.
function trade(roof, stock, workers, errands, news, cargo) {
  return { roof, stock, workers, errands: [...workers, ...errands], news, cargo };
}
const trades = {
  naupactos: trade(
    'inlet',
    [32, 31],
    [6, 7],
    [3, 4, 5, 8, 9, 21],
    [
      'We salt the catch as soon as the boats land.',
      'The crews mend their nets while the tide is out.',
    ],
    ['Hooks and spare lines for the fishing boats.', 'Salt for the morning catch.'],
  ),
  orestis: trade(
    'potters',
    [28, 31],
    [22, 21],
    [8, 13, 15, 19],
    [
      'The miners leave their picks here for sharpening.',
      'We weigh the ore before the carts go downhill.',
    ],
    ['New handles for the miners’ picks.', 'Iron wedges for splitting rock.'],
  ),
  epidaurus: trade(
    'epidaurus',
    [30, 32],
    [0, 10],
    [11, 12, 13, 24],
    [
      'We sell the firm apples here and send the bruised ones to the press.',
      'The spring feeds the orchards even in a dry month.',
    ],
    ['Apples from the upper rows.', 'Empty jars for the fruit press.'],
  ),
  sabratha: {
    ...trade('sabratha', [34, 32], [14, 19], [8, 9, 13, 15, 17, 23]),
    ...caravanCourt(sabrathaState),
  },
  'salt-pans': trade(
    'inlet',
    [32, 28],
    [8, 0],
    [9, 13, 19],
    ['A day of rain sets the salt harvest back.', 'We rake the salt into heaps before we bag it.'],
    ['Clean salt for the kitchens.', 'Wooden scoops for the salt pans.'],
  ),
  'grain-market': trade(
    'grain',
    [34, 31],
    [11, 18],
    [0, 8, 12, 19],
    [
      'We keep seed grain apart from the miller’s share.',
      'The clerk records the weight of every load.',
    ],
    ['Grain samples for the buyers.', 'Fresh bread from the new flour.'],
  ),
  'north-pass': trade(
    'crossing',
    [31, 34],
    [15, 16],
    [1, 14, 17, 13, 9],
    [
      'The patrol checks the narrow bends for fallen rocks.',
      'Loaded carts take turns on the steep road.',
    ],
    ['Bandages for the patrol.', 'Lunch for the guards up the pass.'],
  ),
  'beacon-hill': trade(
    'crossing',
    [31, 32],
    [1, 17],
    [15, 16, 21],
    [
      'The night watch keeps dry wood under cover.',
      'If the fog closes in we send a rider instead.',
    ],
    ['Pitch for the watch fires.', 'Dry kindling for the beacon.'],
  ),
  'west-landing': trade(
    'tarentum',
    [32, 31],
    [3, 8],
    [4, 5, 9, 13],
    ['The warehouse keeps the cargo dry between boats.', 'We load the heaviest crates first.'],
    ['Rope for the cargo nets.', 'Spare locks for the stores.'],
  ),
  'hill-church': trade(
    'potters',
    [28, 31],
    [2, 20],
    [12, 17, 18],
    [
      'The church keeps beds for people too tired to walk back.',
      'We leave fresh water for anyone climbing the hill.',
    ],
    ['Clean cups for visitors.', 'Dressings for sore feet.'],
  ),
  'parish-farms': trade(
    'grain',
    [34, 30],
    [0, 24],
    [11, 12, 13],
    ['The sheep graze the fields after harvest.', 'We save the best seed for the parish farms.'],
    ['New blades for the harvest.', 'Seed for the next field.'],
  ),
  'cloth-market': trade(
    'cloth-market',
    [28, 32],
    [23, 9],
    [8, 18, 19, 24],
    [
      'We hang samples outside so buyers can check the colour in daylight.',
      'We sort the wool by colour before spinning it.',
    ],
    ['Spools for the weavers.', 'Cloth samples for the buyers.'],
  ),
  shipyards: trade(
    'inlet',
    [31, 32],
    [7, 21],
    [3, 4, 5, 8, 22],
    [
      'We bend the planks while the timber is still green.',
      'The crews check every seam before launch.',
    ],
    ['Iron nails for the hull.', 'Pitch for sealing the seams.'],
  ),
  'horse-market': trade(
    'crossing',
    [34, 30],
    [14, 22],
    [9, 13, 15, 24],
    [
      'Buyers watch the horses trot before they bid.',
      'The smith checks the shoes before the long ride home.',
    ],
    ['Fresh horseshoes.', 'Brushes for the stables.'],
  ),
  'ferry-port': trade(
    'inlet',
    [31, 28],
    [5, 3],
    [4, 7, 9, 19],
    [
      'The ferry takes passengers before freight.',
      'We unload one side at a time to keep the deck level.',
    ],
    ['Spare ropes for the ferry.', 'New pulleys for the ramp.'],
  ),
  'riverside-church': trade(
    'riverside-church',
    [28, 32],
    [20, 2],
    [12, 18, 17],
    [
      'We keep clean cups beside the water jars for travellers.',
      'The church gives travellers a bed and the healer checks their feet.',
    ],
    ['Clean linen for the sickroom.', 'Cups for the pilgrims.'],
  ),
  'sheep-market': trade(
    'crossing',
    [34, 31],
    [24, 23],
    [0, 9, 13],
    [
      'The weavers come here to choose the wool themselves.',
      'We keep each flock separate until the count is done.',
    ],
    ['Shears for the shepherds.', 'Wool samples for the weavers.'],
  ),
  'salt-warehouses': trade(
    'tarentum',
    [32, 28],
    [8, 19],
    [3, 4, 9, 13],
    [
      'Salt has to stay off the floor or it soaks up water.',
      'Buyers pay by weight before the salt leaves the store.',
    ],
    ['Scales for the salt buyers.', 'Dry salt for the fishing boats.'],
  ),
  'abbey-fields': trade(
    'grain',
    [30, 31],
    [0, 2],
    [11, 12, 24],
    [
      'The abbey sets aside a share of every harvest for visitors.',
      'The early wheat goes straight to the mill.',
    ],
    ['Loaves for the abbey kitchen.', 'Seed for the lower fields.'],
  ),
};

// Only the people at the benches can speak for the current batch or patient.
// Seller shifts use the same safe travel spans as the matching Aulon tables.
// Surveyed positions beside the trading aisles. Leave the middle open for
// through traffic and the four customer paths at three metres on either side.
function yard(left, a, right, b, cover) {
  return { gear: [[-5.4, a, left, 3], [5.4, b, right, 3]], cover };
}
const courts = {
  naupactos: yard('catch', -3.6, 'timber', 4.2),
  orestis: yard('timber', 4.1, 'water', -4.3),
  'salt-pans': yard('harvest', 3.5, 'water', 6.4, 'inlet'),
  'grain-market': yard('harvest', -3.8, 'harvest', 5.2, 'grain'),
  'north-pass': yard('tack', 4.2, 'fodder', -5.5),
  'beacon-hill': yard('timber', -3.5, 'water', 4.5),
  'west-landing': yard('catch', -4.3, 'water', -6.5, 'tarentum'),
  'hill-church': yard('herbs', 4.3, 'rest', -5.8, 'riverside-church'),
  'parish-farms': yard('fruit', -3.8, 'harvest', 4.2, 'olive'),
  shipyards: yard('timber', 3.6, 'timber', -6),
  'horse-market': yard('tack', 3.4, 'fodder', 6.4, 'grain'),
  'ferry-port': yard('rest', -3.6, 'catch', 5.2, 'inlet'),
  'sheep-market': yard('wool', 4.2, 'fodder', 5.4),
  'salt-warehouses': yard('water', -4, 'harvest', 4.6, 'tarentum'),
  'abbey-fields': yard('herbs', 3.8, 'fruit', -5, 'olive'),
  epidaurus: {
    gear: [
      [-5.4, -3.55, 'press'],
      [5.4, 4.3, 'fruit'],
    ],
    shifts: [
      [27, 3, 1.29],
      [34, 19, -1.34],
    ],
    voices: {
      0: [
        'I’m saving the last jug of spring water for the new trees.',
        'We pick from the lower branches first. Then we bring the ladders round.',
      ],
      10: [
        'The sharper apples go to the press. I save the sweet ones for eating.',
        'I keep a clean cup for each person who wants a taste.',
      ],
      19: [
        'I charge for the jug. You can fill it at the spring for free.',
        'Keep the jug upright on the way back. The stopper can work loose.',
      ],
    },
  },
  'cloth-market': {
    gear: [
      [5.4, -5.7, 'dyer'],
      [-5.4, 3.6, 'wool'],
    ],
    shifts: [[31, 10, 0.95]],
    voices: {
      23: [
        'I measure the dye with the same cup every time. Otherwise the next roll comes out darker.',
        'I leave a strip from the last roll beside the loom to match the colour.',
      ],
      9: [
        'The weaver needs a cup with a straight rim. It makes the dye easier to measure.',
        'Hold the cloth up to the light. You’ll see where the thread runs thin.',
      ],
    },
  },
  'riverside-church': {
    gear: [
      [5.4, 5.3, 'rest'],
      [-5.4, 4.3, 'herbs'],
    ],
    shifts: [[29, 20, 0.95]],
    voices: {
      20: [
        'I’ll need a clean cup for the next dose. Please leave the drinking cups here.',
        'Most people who come in need a fresh bandage and a night off their feet.',
      ],
      2: [
        'I count the beds before the evening meal so the baker knows how much bread to bring.',
        'We keep a loaf aside for people who arrive after supper.',
      ],
      9: [
        'The healer keeps a separate cup for medicine. These are for drinking.',
        'I check the rims by hand. A chipped cup can cut your lip.',
      ],
    },
  },
};

// Keep the parcel, work animation and reply consistent with the recipient.
// Only use items that can actually be carried in the district.
const requests = {
  4: ['a cup', 'left a cup beside the cargo.', 'Thanks. I’ll take this back on board.'],
  12: ['a jug', 'needs water to mix the dough.', 'Thank you. I’ll start the next batch now.'],
  13: ['an apple', 'wants a treat for the cart horse.', 'She’ll like that. Thank you.'],
  16: ['a loaf', 'is on duty until sunset.', 'Good. I can eat on my break.'],
  0: ['a jug', 'needs water for the seedlings.', 'That’s enough for the last row.'],
  1: ['a loaf', 'ordered bread to share on patrol.', 'I’ll split it among the guards.'],
  2: ['a loaf', 'is feeding travellers at the church.', 'That will feed two more. Thank you.'],
  3: [
    'a loaf',
    'missed lunch unloading the boats.',
    'Thanks. I can eat before the next boat arrives.',
  ],
  5: ['a jug', 'needs fresh water for the crossing.', 'I’ll keep this aboard for the passengers.'],
  6: ['a loaf', 'needs food for the next trip.', 'I’ll pack this with the nets.'],
  7: ['a jug', 'needs water to soak the new planks.', 'They’ll bend now without splitting.'],
  8: ['a cup', 'left a cup here after the morning count.', 'Thank you. I thought I’d lost that.'],
  9: [
    'a loaf',
    'cannot leave the stall for lunch.',
    'Good timing. The next buyer is due any minute.',
  ],
  10: [
    'a cup',
    'needs a clean cup for juice samples.',
    'Thanks. People like to taste the juice before they buy.',
  ],
  11: [
    'a loaf',
    'wants to try bread made from the new flour.',
    'That rose nicely. I’ll send the baker another sack.',
  ],
  14: ['an apple', 'wants a treat for a nervous horse.', 'She’ll stand still for this. Thank you.'],
  15: [
    'a jug',
    'is out of drinking water on watch.',
    'Good. I can stay until the next guard arrives.',
  ],
  17: ['a loaf', 'leaves before supper.', 'I’ll eat on the road. Thank you.'],
  18: ['a jug', 'needs water for the buyers at the grain count.', 'I’ll put it beside the scales.'],
  19: [
    'a loaf',
    'is still counting loads and missed lunch.',
    'Thanks. There are six carts left to check.',
  ],
  20: ['a cup', 'needs a clean cup to measure medicine.', 'I’ll rinse it before the next dose.'],
  21: ['a jug', 'needs water to wash glue off the tools.', 'Just in time. It’s starting to dry.'],
  22: ['a jug', 'needs more water to cool the tools.', 'The next batch is nearly ready to cool.'],
  23: ['a cup', 'needs a cup to measure dye.', 'Good. I can match the last batch now.'],
  24: ['a loaf', 'will be out with the flock until dark.', 'I can take this with me to the field.'],
};

// Give each town an independent range. Changing the road count in one town
// must never shift the faces, receipts or conversation histories elsewhere.
const first = 10000,
  span = 1024;
export const islandMarkets = sites.map((site, i) => {
  const t = trades[site.id];
  const work =
    t.work ??
    t.workers.map((job) => {
      const [item, reason, reply] = requests[job];
      return [job, item, 'The ' + jobs[job][0].toLowerCase() + ' ' + reason, reply];
    });
  return {
    ...site,
    ...t,
    ...courts[site.id],
    queue: t.queue?.map((customer) => ({
      ...customer,
      village: site.id,
      x: site.x + customer.side * 3,
      z: site.z + customer.from,
    })),
    village: site.id,
    start: first + i * span,
    notice: t.news.join(' '),
    work,
  };
});
export function islandResident(id) {
  return islandMarkets[Math.floor((id - first) / span)];
}
// Stable identity across actor-pool reassignments.
export function islandCustomer(id) {
  const town = islandResident(id);
  return town?.queue?.[id - town.start - 16];
}
export function nearestIslandMarket(point) {
  let minimum = Infinity,
    market;
  for (const m of islandMarkets) {
    const d = (point.x - m.x) ** 2 + (point.z - m.z) ** 2;
    if (d < minimum) {
      minimum = d;
      market = m;
    }
  }
  return market;
}
export function islandMarket(site) {
  return islandMarkets.find((m) => m.id === site.id);
}

export function islandCounters(markets, baseStalls) {
  const stalls = [],
    workstations = [];
  for (const { site, x, z } of markets) {
    const town = islandMarket(site);
    let id = town.start;
    function next() {
      while (identity(id).base === 8) id++;
      return id++;
    }
    // Two open six-metre aisles. Alternate the positions of the work benches
    // and the vendors between courts, with additional space for the horse.
    const order = Math.round(x) % 2 ? -1 : 1;
    for (const [i, side] of [1, -1].entries()) {
      const stock = town.stock[i];
      const template = baseStalls.find((s) => s.id === stock);
      const sign = order * (Math.round(z) % 2 ? side : 1);
      const offset = 6 + Math.abs(Math.round(z + i * 3) % 5) * 0.55;
      if (!i || site.major)
        stalls.push({
          ...template,
          id: next(),
          x: x - side * 5,
          z: z + sign * offset,
          side,
          village: town.roof,
          town: site.id,
          shift: town.shifts?.[i],
          shade: town.cover && !i
            ? { x: x + 5.4, z: z + town.gear[1][1], side: -1, roof: town.cover }
            : town.id === 'sabratha' && i
              ? { x: x - side * 5.07, z: z - sign * offset, side }
              : undefined,
          gear:
            !i && town.gear
              ? town.gear.map(([dx, dz, kind, loads]) => ({
                  x: x + dx,
                  z: z + dz,
                  kind,
                  loads,
                  side: -Math.sign(dx),
                }))
              : undefined,
        });
      workstations.push([
        next(),
        x - side * 5.4,
        z - sign * offset,
        // Keep the horse behind the stable hand so the aisle reaches the worker.
        (town.workers[i] === 14 ? -side : side) * 0.25,
        town.workers[i],
        site.id,
      ]);
    }
  }
  return { stalls, workstations };
}
