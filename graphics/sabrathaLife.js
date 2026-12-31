// The same people keep their faces, stalls and jobs when the port changes hands.
// A lighter schedule affects time checking goods, never the speed of a footstep.
const conditions = {
  prosperous: {
    loads: 3,
    queue: [
      [-1, -7.2, -3.15, 3.3, 'I’m checking the buckles before we hitch the next team.'],
      [-1, 1.35, 6, 2.8, 'We’ve got two teams to feed and only one scoop between us.'],
      [1, -7.1, -1.35, 4.4, 'I need a receipt for every cart before it leaves the square.'],
      [1, 2.4, 7.1, 3.6, 'The drivers keep bringing back cracked jugs. I check the handles now.'],
    ],
    sender: 3,
    errand: [
      14,
      'a jug',
      'The stable hand needs water to wash grit off the harness. Can you take this jug across?',
      'Thanks. Now I can clean the straps before they go on the horse.',
    ],
    thanks: 'The stable hand got the water. That saves me a trip across the square.',
    shifts: [
      [25, 2, 1.26],
      [29, 11, -1.37],
    ],
    news: [
      'The first carts leave for the wharf as soon as the drivers change horses.',
      'The crews have been paid. We can send the next load down to the water.',
    ],
    cargo: ['Buckles for the cart harnesses.', 'Clay jugs packed in straw for the crossing.'],
    stable: 'The next team has to be ready before the drivers finish loading.',
    tax: 'I weigh the silver here so the crews can collect their pay at the wharf.',
    quay: [
      'We load the jugs last so the sacks won’t crush them.',
      'The carts bring us a fresh load every trip.',
    ],
  },
  crisis: {
    loads: 1,
    queue: [
      [-1, -6, -3.15, 8, 'If the crews walk out for another night, we’ll have to sell a horse.'],
      [
        1,
        -4.8,
        -3.3,
        11,
        'I’m holding a place in line for my brother. He worked the last crossing.',
      ],
      [
        1,
        -7.1,
        -5.95,
        13,
        'The collector paid the guards first. We want to know when our turn comes.',
      ],
      [1, 1.35, 2.9, 5, 'The people waiting for pay ran out of water. I’m collecting empty jugs.'],
    ],
    sender: 0,
    errand: [
      19,
      'a loaf',
      'Take this bread to the collector. He can split it between the families waiting for pay.',
      'I’ll cut a slice for each family. They’ve been here since dawn.',
    ],
    thanks: 'They shared the bread. We’re still waiting for our wages.',
    shifts: [
      [57, 14, 0.92],
      [68, 31, -0.96],
    ],
    news: [
      'The guards got their pay. The crews are still waiting. Most of the carts have turned back.',
      'The creditors want the ships. The drivers won’t load another cart on credit.',
    ],
    cargo: [
      'Empty jars. The drivers brought them back.',
      'Harness buckles from a cart we had to sell.',
    ],
    stable:
      'The drivers can’t pay for another night here. I’m keeping the horses fed until they can leave.',
    tax: 'I’ve counted the silver twice. There’s still too little to pay the crews.',
    quay: [
      'I’m checking the moorings until we get paid.',
      'We’re still owed for the last crossing.',
    ],
  },
  recovery: {
    loads: 2,
    queue: [
      [-1, -6, -2.8, 4, 'I’m saving a fresh team for Elena’s grain cart.'],
      [-1, 4.9, 6.15, 7.5, 'The big sacks go on the ship. We keep the small ones for the horses.'],
      [
        1,
        -7.1,
        -1.35,
        6,
        'The first crew got paid. My brother’s crew has to wait until the grain sells.',
      ],
      [
        -1,
        1.35,
        3.65,
        6.2,
        'I came for water, but the grain drivers need help sorting these sacks.',
      ],
    ],
    sender: 1,
    errand: [
      14,
      'oats',
      'Can you take these oats to the stable hand? Elena’s team needs feeding before it leaves.',
      'That’s the last of the feed we need for the grain run.',
    ],
    thanks: 'Thanks for taking the oats. There’s enough here for the next team too.',
    shifts: [
      [38, 5, 1.12],
      [45, 17, -1.21],
    ],
    news: [
      'Elena released the port fees. The grain carts go first.',
      'The drivers want silver up front until they know the ships will sail again.',
    ],
    cargo: ['Seed grain for the first crossing.', 'Fresh jugs for the crew that came back.'],
    stable:
      'One driver’s come back for his team. I’m getting the others ready in case more follow.',
    tax: 'I have enough for one crew. The others have to wait until the cargo sells.',
    quay: [
      'We’re clearing a space for the grain carts.',
      'I’ve got one crew back. The others are still waiting.',
    ],
  },
};

// Reserve the same market aisles in all three conditions. Only the people
// using them change position, keeping road traffic and rig allocation stable.
export function caravanCourt(state) {
  const { loads, shifts, news, cargo, stable, tax, quay } = conditions[state];
  const { queue, sender, errand, thanks } = conditions[state];
  return {
    queue: queue.map(([side, from, to, wait, reply], i) => ({
      side,
      from,
      to,
      wait,
      reply,
      ...(i === sender ? { localWork: [errand], thanks } : {}),
    })),
    news,
    cargo,
    shifts,
    quay,
    gear: [
      [-5.42, -3.15, 'fodder', loads],
      [5.42, 3.05, 'water', loads],
    ],
    voices: {
      11: [
        'I check the oats for grit before I fill each sack.',
        'I keep a scoop aside for the stable across the square.',
      ],
      14: [
        stable,
        'I brush the dust off before I put the harness back on. Otherwise it rubs the skin raw.',
      ],
      19: [
        tax,
        'Drivers pay by the load. I collect the fee here before they set off for the wharf.',
      ],
    },
    work: [
      [
        14,
        'oats',
        'The stable worker needs oats for the next team of horses.',
        'That’s enough to feed the pair before they leave.',
      ],
      [
        19,
        'a jug',
        'The tax collector needs a water jug for the drivers waiting to pay.',
        'Thanks. I’ll fill it before the next drivers get here.',
      ],
    ],
  };
}

export function caravanRoute(town, index) {
  const { side, from, to, wait } = town.queue[index];
  const x = town.x + side * 3;
  return [town.start + 16 + index, x, town.z + from, x, town.z + to, side, , , , wait];
}

export function freightTrips(start, state) {
  // Reserved IDs below the pooled streets. The watch remains on the quay when
  // the crew stops handling freight. The first load back only needs one porter.
  const watch = [start + 11, 2217.05, -563, 2217.05, -600, -1, 'walk', 8];
  if (state === 'crisis') return [watch];
  return [
    [start + 10, 2214.95, -556, 2214.95, -594, 1, 'carry', 3],
    state === 'recovery' ? watch : [start + 11, 2217.05, -563, 2217.05, -600, -1, 'carry', 8],
  ];
}

// Use established cuts so aprons, jewellery and work tools retain their
// tested clearance. Keep both dyes in the same palette at every zoom.
export const caravanDyes = {
  3: ['be905c', '24516b'],
  8: ['466d77', 'dcab63'],
  11: ['ac6637', 'd9ba7b'],
  14: ['357574', 'cf8844'],
  19: ['344d79', 'ce9a49'],
};
