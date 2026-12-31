import { workstations } from './rounds.js';
import { jobs } from './residents/people.mjs';

// Each parcel comes from its sender. It can't be sold, shared or taken out of the player's bag.
const requests = {
  hall: [
    [
      17,
      'a loaf',
      'Our messenger leaves before supper.',
      'I can eat on the road. Thanks for saving me the walk back.',
    ],
    [
      18,
      'a jug',
      'The clerk needs water for the council meeting.',
      'Good. I can fill the cups before the vote.',
    ],
  ],
  church: [
    [
      20,
      'a cup',
      'A patient needs a clean cup for medicine.',
      'I’ll rinse it and measure out the next dose.',
    ],
    [
      20,
      'a loaf',
      'The healer missed the morning meal.',
      'I haven’t eaten since last night. Thank you.',
    ],
  ],
  gate: [
    [
      15,
      'a jug',
      'A guard needs water until the watch changes.',
      'That should last me until the next watch.',
    ],
    [
      17,
      'an apple',
      'A messenger left without breakfast.',
      'Just in time. I have another letter to deliver.',
    ],
  ],
  inn: [
    [
      21,
      'a loaf',
      'The carpenter paid for lunch this morning.',
      'I was about to put my tools away and come for it.',
    ],
    [23, 'a cup', 'A weaver left a cup here last night.', 'I thought I’d lost this. Thank you.'],
  ],
  warehouse: [
    [6, 'a jug', 'A fisher needs fresh water for the next trip.', 'I’ll stow it beside the nets.'],
    [
      7,
      'a loaf',
      'The repair crew ordered bread for lunch.',
      'We can share it while the boards dry.',
    ],
  ],
  customs: [
    [
      6,
      'a loaf',
      'A fisher has been waiting all morning for the catch to clear.',
      'I can share this with the crew while we wait.',
    ],
    [
      5,
      'a jug',
      'The captain needs drinking water before departure.',
      'I’ll keep it on deck for the crew.',
    ],
  ],
  fisher: [
    [
      7,
      'a jug',
      'The shipwright fixed my boat. I promised to send fresh water.',
      'Tell the fisher the boat is ready to sail.',
    ],
    [
      8,
      'a loaf',
      'The warehouse keeper watched my catch through the night.',
      'Tell the fisher the catch is ready to collect.',
    ],
  ],
};
const sessions = new WeakMap();
export function workFor(root) {
  if (!sessions.has(root)) sessions.set(root, createWork());
  return sessions.get(root);
}
function createWork() {
  const done = new Set();
  return {
    seed: 0,
    coins: 5,
    sail: false,
    active: null,
    offer(sender) {
      const rows = requests[sender.kind];
      if (!rows || this.active || done.has(sender)) return;
      const key =
        this.seed ^ Math.imul(Math.round(sender.x * 10), 16777619) ^ Math.round(sender.z * 10);
      const index = Math.imul(key ^ (key >>> 16), 0x45d9f3b) >>> 16;
      const [job, item, reason, reply] = rows[index % rows.length];
      const goal = this.nearest(sender, job, 6);
      if (goal) return { sender, goal, item, reason, reply };
    },
    take(offer) {
      if (!offer || this.active || done.has(offer.sender)) return false;
      this.active = offer;
      this.guide(offer.goal);
      return true;
    },
    deliver(offer, id) {
      if (!offer || offer !== this.active || offer.goal.id !== id) return false;
      this.active = null;
      this.arrived(offer.goal);
      done.add(offer.sender);
      this.coins++;
      return true;
    },
    buySail() {
      if (this.sail || this.coins < 3) return false;
      this.coins -= 3;
      this.sail = true;
      this.fitSail?.();
      if (!this.active) this.guide({ x: -16, z: 84, name: 'Deep pier gangway' });
      return true;
    },
  };
}

// Route to a walkable spot within speaking distance, never to a workbench.
export function workplaces(layout) {
  const stops = [];
  for (const [id, x, z, , job = Math.floor(id / 3) % jobs.length] of workstations) {
    const spots = [];
    for (let u = Math.ceil(x - 2); u <= x + 2; u++)
      for (let v = Math.ceil(z - 2); v <= z + 2; v++)
        if (Math.hypot(u - x, v - z) < 1.97 && layout.open(u, v)) spots.push({ x: u, z: v });
    if (spots.length) stops.push({ id, x, z, job, spots });
  }
  return (from, job, min = 0) => {
    const distance = (p) => Math.hypot(p.x - from.x, p.z - from.z);
    const stop = stops
      .filter((p) => p.job === job && distance(p) >= min)
      .sort((a, b) => distance(a) - distance(b))[0];
    if (stop)
      return {
        ...stop.spots.slice().sort((a, b) => distance(a) - distance(b))[0],
        id: stop.id,
        worker: { x: stop.x, z: stop.z },
        name: jobs[job][0],
      };
  };
}
