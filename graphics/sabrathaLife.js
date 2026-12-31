// The same people keep their faces, stalls and jobs when the port changes hands.
// A lighter schedule affects time checking goods, never the speed of a footstep.
const conditions = {
  prosperous: {
    loads: 3,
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

export function caravanCourt(state) {
  const { loads, shifts, news, cargo, stable, tax, quay } = conditions[state];
  return {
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
