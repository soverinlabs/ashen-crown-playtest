import { westSites } from './westGeo.js';
import { identity } from './residents/people.mjs';

// The stock numbers refer to the original counters. Reuse their stock models,
// prices and handoffs, but give each trader a distinct identity and memory.
const trades = {
  olive: {
    // Leave the southwest approach free for carts carrying fruit.
    court: [
      [-4.1, -7.8, -3.1, 9],
      [5, -5.7, 5.1, 5.4],
    ],
    cargo: [
      'Small jars of oil from the press.',
      'Fresh olives. The buyers want a look at this year’s crop.',
    ],
    stock: [30, 32],
    jobs: [0, 17],
    notice:
      'Growers bring their olives here for pressing. The oil leaves in clay jars on the west road.',
    work: [
      [
        0,
        'a jug',
        'The farmer needs a clean jug for the first oil from the press.',
        'Hold it against the light and you can still see green in the oil.',
      ],
      [
        17,
        'a loaf',
        'The messenger has to take the oil prices to Aulon before the buyers set out.',
        'I can eat on the road now. Thanks for bringing it.',
      ],
    ],
    news: [
      'The early olives go straight to the press. We keep the rest in salt.',
      'We send empty jars back to the growers with every cart.',
    ],
  },
  grain: {
    // The grain and bread stands frame the short walk north to the counting hall.
    court: [
      [-3.5, -6.1, -5, 7.9],
      [3.8, -7.7, 4.2, 5.6],
    ],
    cargo: ['Flour samples for the baker.', 'Loaves made with the first grain of the season.'],
    stock: [34, 31],
    jobs: [11, 18],
    notice:
      'The miller checks the grain in the square. The clerk records each load before the baker takes a share.',
    work: [
      [
        11,
        'a loaf',
        'The baker promised the miller a loaf to test the new flour.',
        'It rose right to the edge. I’ll keep the mill at this setting.',
      ],
      [
        18,
        'a cup',
        'The clerk broke the cup used to measure grain samples.',
        'One level cup from each sack. Now I can finish the count.',
      ],
    ],
    news: [
      'The clerk weighs every sack before it goes into storage.',
      'The baker buys flour here. Most of the grain stays in the warehouses.',
    ],
  },
  potters: {
    // Keep the packing bench beside the cups and the trader across from the jars.
    court: [
      [-4.5, -5.7, -4.7, 7.1],
      [5, 7.3, 4.5, -6.3],
    ],
    cargo: [
      'Cups from the kiln. There’s straw wrapped around every one.',
      'Clay jugs. We’re checking the handles before we pack them.',
    ],
    stock: [28, 32],
    jobs: [9, 21],
    notice:
      'The potters sell cups and jugs in the square. A carpenter builds crates to protect them on the road.',
    work: [
      [
        9,
        'a cup',
        'The merchant needs a sample from the batch of cups that cooled this morning.',
        'The glaze is even. I’ll take the whole batch.',
      ],
      [
        21,
        'a jug',
        'The carpenter needs to measure the new jugs before cutting the dividers.',
        'The handles stick out further this time. I’ll leave more room.',
      ],
    ],
    news: [
      'The jugs go to Olive Groves. The small cups usually sell here.',
      'A little straw between the pots saves a lot of broken handles.',
    ],
  },
  tarentum: {
    // Spread the counters around the port road so the loading crew has the south yard.
    court: [
      [-5.1, -7.6, -4.5, 5.1],
      [4.4, -5.3, 5, 8.4],
    ],
    cargo: ['Cups for the wine merchants.', 'Wine from the vineyards outside Tarentum.'],
    stock: [31, 28],
    jobs: [4, 8],
    notice:
      'Tarentum stores wine and pottery here for shipment. Sailors collect supplies in the square while the warehouse keeper checks the loads.',
    work: [
      [
        4,
        'a loaf',
        'The sailor ordered bread for the next watch.',
        'I’ll keep it wrapped until the others come on deck.',
      ],
      [
        8,
        'a jug',
        'The warehouse keeper needs water for the crew unloading the carts.',
        'I’ll leave it in the shade by the door.',
      ],
    ],
    news: [
      'Wine from our vineyards goes by sea. Our potters make the jars for it.',
      'The warehouse keeper won’t sign for a crate until someone checks the pots inside.',
    ],
  },
  crossing: {
    // Keep the eastern cart entrance clear and face the repair bench toward the northern stand.
    court: [
      [-3.7, 6.1, -4.6, -7.8],
      [5, -7.2, 4.1, 6.5],
    ],
    cargo: ['Cloth for the weaver.', 'Canvas patches for the carts.'],
    stock: [31, 30],
    jobs: [23, 15],
    notice:
      'Carts stop here on the way to the coast. A weaver repairs their covers and the guard keeps the junction clear.',
    work: [
      [
        23,
        'a cup',
        'The weaver lent a cup to a driver who left it here.',
        'I’ll hang it up by the loom this time.',
      ],
      [
        15,
        'an apple',
        'The road guard has been directing carts through the crossing since dawn.',
        'I’ve got time for an apple before the next cart arrives.',
      ],
    ],
    news: [
      'Most drivers stop here to patch the canvas before they head for the coast.',
      'We can get two carts through if the drivers take turns at the bend.',
    ],
  },
  inlet: {
    // Keep heavy loads on the south side of the fork and leave the boat crews to the north.
    court: [
      [-5, 5.5, -5.1, -8.6],
      [3.5, 7.8, -0.8, -8.3],
    ],
    cargo: ['Supplies for the boat crews.', 'Cups bound for South Docks.'],
    stock: [30, 28],
    jobs: [5, 3],
    notice:
      'Boat crews meet the drivers here to agree which cargo goes by water and which goes on to South Docks by road.',
    work: [
      [
        5,
        'a jug',
        'The captain needs a spare water jug for the crossing.',
        'That fits under the seat. It won’t roll about.',
      ],
      [
        3,
        'an apple',
        'The dockworker missed breakfast to help unload a boat.',
        'Thanks. I’ve got a minute before the carts come back.',
      ],
    ],
    news: [
      'The small boats take the light loads. We leave the heavy crates for the carts.',
      'A driver can get to South Docks from here without going through Aulon.',
    ],
  },
};

export const westernMarkets = westSites.map(([name, x, z], i) => {
  const village = ['olive', 'grain', 'potters', 'tarentum', 'crossing', 'inlet'][i];
  return { name, x, z, village, ...trades[village] };
});
export function localMarket(point) {
  let closest,
    best = Infinity;
  for (const place of westernMarkets) {
    const d = (point.x - place.x) ** 2 + (point.z - place.z) ** 2;
    if (d < best) {
      closest = place;
      best = d;
    }
  }
  return closest;
}

export function openMarkets(stalls, workstations) {
  let next = 800;
  function resident() {
    while (identity(next).base === 8) next++;
    return next++;
  }
  // Offsets in metres from the survey pin, west then east. Each row places
  // a counter and a worker independently of the direction they face.
  for (const { x, z, court, stock, jobs, village } of westernMarkets) {
    for (const [i, side] of [1, -1].entries()) {
      const [sx, sz, wx, wz] = court[i];
      const counter = stalls.find((s) => s.id === stock[i]);
      stalls.push({ ...counter, id: resident(), x: x + sx, z: z + sz, side, village });
      workstations.push([resident(), x + wx, z + wz, side * 0.25, jobs[i], village]);
    }
  }
}
