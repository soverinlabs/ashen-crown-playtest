import { earnNearest } from './captains';
import { regions, rulers, type Region } from './courts';
import { distance, other } from './data';
import { burnVillage, reach, type Village } from './holdings';
import { capacity } from './keep';
import { note, politics } from './politics';
import { feudReady } from './polish';
import { lostArmy } from './relics';
import { maxHealth } from './troops';
import type { Pos, Side } from './types';
import {
  voteDeadline,
  span,
  clock,
  leaning,
  point,
  river,
  sides,
  title,
  type Seat,
  type Squad,
  type Year,
} from './year';

const SEASON = 480;
const THAW = 3 * SEASON;

export const houseTraits = [
  'greedy',
  'proud',
  'pious',
  'fearful',
  'ambitious',
  'steadfast',
  'vengeful',
  'generous',
] as const;
export type HouseTrait = (typeof houseTraits)[number];

export const houseColors: Record<Region, string> = {
  redreach: '#c45c48',
  elderfen: '#5a8f5a',
  glasscourt: '#7a9ab8',
  saltmere: '#b8956a',
  highmere: '#9a7ab8',
};

/** Trait effects on gifts, fade, broken promises, feuds and marriage costs. */
export const traitEffect = {
  greedy: { gift: 1.3, fade: 1.2, broken: 1.1, feud: 0.7, pactWord: 1, pactGold: 50, ask: 'gold' },
  proud: { gift: 0.7, fade: 0.85, broken: 1.6, feud: 1.3, pactWord: 3, pactGold: 40, ask: 'word' },
  pious: { gift: 1.1, fade: 0.7, broken: 1.4, feud: 0.5, pactWord: 2, pactGold: 25, ask: 'favor' },
  fearful: {
    gift: 1.2,
    fade: 1.4,
    broken: 0.8,
    feud: 0.4,
    pactWord: 1,
    pactGold: 20,
    ask: 'safety',
  },
  ambitious: {
    gift: 0.9,
    fade: 1.1,
    broken: 1.2,
    feud: 1.5,
    pactWord: 2,
    pactGold: 35,
    ask: 'oaths',
  },
  steadfast: {
    gift: 1,
    fade: 0.5,
    broken: 1.3,
    feud: 0.9,
    pactWord: 2,
    pactGold: 30,
    ask: 'loyalty',
  },
  vengeful: {
    gift: 0.85,
    fade: 1,
    broken: 1.8,
    feud: 1.7,
    pactWord: 3,
    pactGold: 45,
    ask: 'revenge',
  },
  generous: {
    gift: 1.4,
    fade: 0.9,
    broken: 0.7,
    feud: 0.6,
    pactWord: 1,
    pactGold: 15,
    ask: 'feast',
  },
} as const satisfies Record<
  HouseTrait,
  {
    gift: number;
    fade: number;
    broken: number;
    feud: number;
    pactWord: number;
    pactGold: number;
    ask: string;
  }
>;

export const houseRules = {
  traits: 2,
  age: { min: 38, span: 28 },
  heirAge: { min: 18, span: 22 },
  mourning: 20,
  crowning: 12,
  oathOpen: 60,
  ageCheck: SEASON,
  ageChance: { base: 1, perYear: 0.12, scale: 100 },
  forceChance: 8,
  assassin: { gold: 80, travel: 45, catch: 60, catchWord: 2, favor: 4 },
  feud: { notice: 30, min: 120, max: 180, favor: 3, cooldown: 120, first: 600 },
  banners: { seconds: 120, cooldown: 180 },
  pact: { favor: 8, duration: 360, breakWord: 12, breakFavor: 21 },
  levy: { count: 2, hp: 70, speed: 1.35, range: 5, damage: 4, raid: 12 },
  fade: { interval: 240, amount: 1 },
  policy: {
    bannersFavor: 4,
    pactFavor: 8,
    assassinMargin: 2,
    feudJoin: 0.5,
    assassinRare: 0.04,
  },
} as const;

type Levy = Pos & {
  id: string;
  hp: number;
  goal: Pos;
  stance: 'guard' | 'feud' | 'banner';
  army?: number;
  side?: Side;
  until?: number;
  unitId?: string;
  fired: number;
};

type CourtHouse = {
  traits: [HouseTrait, HouseTrait];
  age: number;
  heir: { traits: [HouseTrait, HouseTrait]; age: number };
  mourningUntil: number;
  crownedUntil: number;
  bannersReady: number;
  married: Record<Side, boolean>;
  levies: Levy[];
  lastGuard: Seat['guard'];
};

type Feud = {
  a: Region;
  b: Region;
  announce: number;
  start: number;
  end: number;
  helpers: Record<Side, Region | null>;
  blows: Record<Region, number>;
};

type Pact = { place: Region; until: number };
type Mission = { place: Region; arrives: number; side: Side };

export function newHouses(seed: number) {
  let state = seed >>> 0;
  const roll = (limit: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * limit);
  };
  const pickTraits = (): [HouseTrait, HouseTrait] => {
    const first = houseTraits[roll(houseTraits.length)]!;
    let second = houseTraits[roll(houseTraits.length)]!;
    if (second === first) second = houseTraits[(houseTraits.indexOf(first) + 3) % 8]!;
    return [first, second];
  };
  const courts = Object.fromEntries(
    regions.map((id, index) => {
      const seat = { x: 0, z: 0 };
      const offsets = [
        [-31, -18],
        [-15, 19],
        [5, 0],
        [15, -19],
        [31, 18],
      ][index]!;
      seat.x = offsets[0]!;
      seat.z = offsets[1]!;
      const levies: Levy[] = Array.from({ length: houseRules.levy.count }, (_, n) => {
        const pos = {
          x: seat.x + (n ? 1.8 : -1.8),
          z: seat.z + (n ? -1.2 : 1.2),
        };
        return {
          id: `${id}-levy-${n}`,
          ...pos,
          goal: point(pos),
          hp: houseRules.levy.hp,
          stance: 'guard' as const,
          fired: -10,
        };
      });
      return [
        id,
        {
          traits: pickTraits(),
          age: houseRules.age.min + roll(houseRules.age.span),
          heir: {
            traits: pickTraits(),
            age: houseRules.heirAge.min + roll(houseRules.heirAge.span),
          },
          mourningUntil: 0,
          crownedUntil: 0,
          bannersReady: 0,
          married: { player: false, enemy: false },
          levies,
          lastGuard: 'neutral' as const,
        } satisfies CourtHouse,
      ];
    }),
  ) as Record<Region, CourtHouse>;
  return {
    courts,
    feud: null as Feud | null,
    seizure: null as {
      side: Side;
      village: string;
      until: number;
    } | null,
    nextFeud: houseRules.feud.first as number,
    pacts: { player: null, enemy: null } as Record<Side, Pact | null>,
    assassin: null as Mission | null,
    successions: 0,
    feudsBegun: 0,
    feuded: [] as Region[],
    banners: { player: 0, enemy: 0 },
    pactsMade: 0,
    assassins: { sent: 0, caught: 0, killed: 0 },
    state,
  };
}
export type Houses = ReturnType<typeof newHouses>;

type Grant = (year: Year, seat: Seat, side: Side, amount: number, deed: string) => void;

function news(year: Year, text: string, side?: Side) {
  year.news.push({ tick: year.tick, text, ...(side ? { side } : {}) });
}

function roll(houses: Houses, limit: number) {
  houses.state = (Math.imul(houses.state, 1664525) + 1013904223) >>> 0;
  return Math.floor((houses.state / 2 ** 32) * limit);
}

export function houseNature(house: CourtHouse) {
  return house.traits.map((trait) => trait[0]!.toUpperCase() + trait.slice(1)).join(' · ');
}

export function effectOf(traits: [HouseTrait, HouseTrait] | CourtHouse) {
  const pair = Array.isArray(traits) ? traits : traits.traits;
  const left = traitEffect[pair[0]];
  const right = traitEffect[pair[1]];
  return {
    gift: (left.gift + right.gift) / 2,
    fade: (left.fade + right.fade) / 2,
    broken: (left.broken + right.broken) / 2,
    feud: (left.feud + right.feud) / 2,
    pactWord: Math.max(left.pactWord, right.pactWord),
    pactGold: Math.round((left.pactGold + right.pactGold) / 2),
    ask: left.ask,
  };
}

export function giftWorth(year: Year, seat: Seat, base: number) {
  void year;
  void seat;
  return base;
}

export function brokenCost(year: Year, seat: Seat, base: number) {
  const house = year.houses?.courts[seat.id];
  if (!house) return base;
  return Math.max(1, Math.round(base * effectOf(house).broken));
}

export function pactFor(year: Year, side: Side) {
  return year.houses?.pacts[side] ?? null;
}

export function underPact(year: Year, seat: Seat, side: Side) {
  const pact = year.houses?.pacts[side];
  return !!pact && pact.place === seat.id && pact.until > year.tick;
}

export function houseLocked(year: Year, seat: Seat) {
  if (!year.houses) return false;
  return sides.some((side) => underPact(year, seat, side));
}

function rivalOf(place: Region) {
  return politics.rivals[place];
}

function seatOf(year: Year, place: Region) {
  return year.seats.find((seat) => seat.id === place)!;
}

function reviveLevies(house: CourtHouse, seat: Seat) {
  for (const [index, levy] of house.levies.entries()) {
    if (levy.stance === 'banner') continue;
    if (levy.hp <= 0) {
      levy.hp = houseRules.levy.hp;
      levy.x = seat.x + (index ? 1.8 : -1.8);
      levy.z = seat.z + (index ? -1.2 : 1.2);
      levy.goal = point(levy);
      levy.stance = 'guard';
      levy.fired = -10;
    }
  }
}

function succeed(year: Year, place: Region, cause: string, grant: Grant) {
  const houses = year.houses!;
  const house = houses.courts[place];
  const seat = seatOf(year, place);
  const old = seat.ruler;
  house.traits = house.heir.traits;
  house.age = house.heir.age;
  house.heir = {
    traits: [
      houseTraits[roll(houses, houseTraits.length)]!,
      houseTraits[roll(houses, houseTraits.length)]!,
    ],
    age: houseRules.heirAge.min + roll(houses, houseRules.heirAge.span),
  };
  if (house.heir.traits[0] === house.heir.traits[1])
    house.heir.traits[1] = houseTraits[(houseTraits.indexOf(house.heir.traits[0]) + 4) % 8]!;
  const names = [
    'Oran',
    'Ilyen',
    'Sava',
    'Marek',
    'Taren',
    'Rheda',
    'Cass',
    'Vorn',
    'Leth',
    'Miren',
  ];
  seat.ruler = names[(year.seed + houses.successions + regions.indexOf(place)) % names.length]!;
  if (seat.ruler === old)
    seat.ruler = names[(names.indexOf(old) + 3 + houses.successions) % names.length]!;
  seat.favor = Math.trunc(seat.favor / 2);
  seat.willing = 'neutral';
  seat.hearings = {
    player: { listening: -1, leaning: -1, proof: '', pledges: 0 },
    enemy: { listening: -1, leaning: -1, proof: '', pledges: 0 },
  };
  seat.deed = { player: '', enemy: '' };
  seat.since = year.tick;
  if (seat.oath !== 'neutral') {
    seat.oath = 'neutral';
    seat.guard = 'neutral';
    news(year, `${old} of ${seat.name} is dead (${cause}). The oath is open again.`);
  } else news(year, `${old} of ${seat.name} is dead (${cause}).`);
  house.mourningUntil = year.tick + houseRules.mourning;
  house.crownedUntil = year.tick + houseRules.mourning + houseRules.crowning;
  houses.successions++;
  news(
    year,
    `${seat.ruler} takes the seat of ${seat.name} · ${houseNature(house)}, age ${house.age}. Oath open ${houseRules.oathOpen}s.`,
  );
  void grant;
  reviveLevies(house, seat);
  for (const side of sides) {
    const pact = houses.pacts[side];
    if (pact?.place === place) houses.pacts[side] = null;
  }
}

function ageDeath(year: Year, grant: Grant) {
  const houses = year.houses!;
  if (!year.tick || year.tick % span(year)) return;
  for (const place of regions) {
    const house = houses.courts[place];
    if (house.mourningUntil > year.tick) continue;
    const chance = Math.min(
      35,
      houseRules.ageChance.base +
        Math.max(0, house.age - houseRules.age.min) * houseRules.ageChance.perYear,
    );
    if (roll(houses, houseRules.ageChance.scale) < chance) succeed(year, place, 'of age', grant);
    else house.age++;
  }
}

function forceDeath(year: Year, grant: Grant) {
  const houses = year.houses!;
  for (const seat of year.seats) {
    const house = houses.courts[seat.id];
    if (
      year.tick >= span(year) &&
      house.lastGuard === 'neutral' &&
      seat.guard !== 'neutral' &&
      house.mourningUntil <= year.tick &&
      roll(houses, 100) < houseRules.forceChance
    )
      succeed(year, seat.id, 'town taken by force', grant);
    house.lastGuard = seat.guard;
  }
}

function catchChance(year: Year, place: Region, side: Side) {
  let chance: number = houseRules.assassin.catch;
  const rival = rivalOf(place);
  if (rival && seatOf(year, rival).oath === side) chance = Math.max(25, chance - 20);
  return chance;
}

export function startAssassin(year: Year, side: Side, place: Region) {
  const houses = year.houses;
  if (!houses) return 'Houses are not in this war.';
  if (!regions.includes(place)) return 'Choose a court.';
  if (houses.assassin) return 'An assassin is already on the road.';
  const house = houses.courts[place];
  if (house.mourningUntil > year.tick) return 'That court is in mourning.';
  const realm = year.realms[side];
  if (realm.gold < houseRules.assassin.gold) return `You need ${houseRules.assassin.gold} gold.`;
  realm.gold -= houseRules.assassin.gold;
  houses.assassin = {
    side,
    place,
    arrives: year.tick + houseRules.assassin.travel,
  };
  houses.assassins.sent++;
  news(year, `${title(side)} sent an assassin toward ${seatOf(year, place).name}.`, side);
  return null;
}

function resolveAssassin(year: Year, grant: Grant) {
  const houses = year.houses!;
  const mission = houses.assassin;
  if (!mission || mission.arrives > year.tick) return;
  houses.assassin = null;
  const seat = seatOf(year, mission.place);
  const caught = roll(houses, 100) < catchChance(year, mission.place, mission.side);
  if (caught) {
    houses.assassins.caught++;
    const loss = houseRules.assassin.favor;
    for (const ally of year.seats) {
      if (ally.id === mission.place || rivalOf(ally.id) === mission.place)
        grant(year, ally, mission.side, -loss, 'caught assassin');
    }
    year.realms[mission.side].word = Math.max(
      0,
      year.realms[mission.side].word - houseRules.assassin.catchWord,
    );
    news(
      year,
      `Assassin caught at ${seat.name}. ${mission.side === 'player' ? 'You lose' : 'Veyra loses'} ${houseRules.assassin.catchWord} Word and ${loss} favor with ${seat.name} and its rival.`,
    );
    return;
  }
  houses.assassins.killed++;
  succeed(year, mission.place, 'assassinated', grant);
}

export function callBanners(year: Year, side: Side, place: Region) {
  const houses = year.houses;
  if (!houses) return 'Houses are not in this war.';
  const seat = seatOf(year, place);
  if (seat.oath !== side) return 'Only a sworn court lends banners.';
  const house = houses.courts[place];
  if (house.bannersReady > year.tick) return `Banners rest for ${house.bannersReady - year.tick}s.`;
  if (house.mourningUntil > year.tick) return 'The court is in mourning.';
  const living = house.levies.filter((levy) => levy.hp > 0 && levy.stance !== 'banner');
  if (!living.length) return 'No levies ready.';
  const own = year.units.filter((unit) => unit.side === side);
  const room = 12 - own.length;
  if (room <= 0) return 'You have 12 squads.';
  const army = own.sort((left, right) => distance(left, seat) - distance(right, seat))[0]?.army;
  if (army === undefined) return 'Raise an army first.';
  for (const levy of living.slice(0, room)) {
    const index = year.realms[side].next++;
    // Levies answer from dry ground: one last seen in the river musters at its home post instead.
    const muster = river(levy) ? point(levy.goal) : point(levy);
    const unit: Squad = {
      ...muster,
      goal: muster,
      side,
      army,
      kind: 'levy',
      id: side + index,
      hp: levy.hp,
      stance: 'hold',
      moving: false,
      fired: -10,
      hit: -10,
      house: place,
    };
    year.units.push(unit);
    levy.stance = 'banner';
    levy.side = side;
    levy.army = army;
    levy.unitId = unit.id;
    levy.until = year.tick + houseRules.banners.seconds;
  }
  house.bannersReady = Math.max(
    (Math.floor(year.tick / span(year)) + 1) * span(year),
    year.tick + houseRules.banners.seconds + houseRules.banners.cooldown,
  );
  houses.banners[side]++;
  news(year, `${seat.name} called its banners for ${side === 'player' ? 'you' : 'Veyra'}.`, side);
  return null;
}

function returnBanners(year: Year) {
  const houses = year.houses!;
  for (const place of regions) {
    const house = houses.courts[place];
    const seat = seatOf(year, place);
    for (const levy of house.levies) {
      if (levy.stance !== 'banner' || !levy.until || levy.until > year.tick) continue;
      if (levy.unitId) {
        const unit = year.units.find((item) => item.id === levy.unitId);
        if (unit) {
          levy.hp = unit.hp;
          levy.x = unit.x;
          levy.z = unit.z;
          year.units = year.units.filter((item) => item.id !== unit.id);
          // A relic its army can no longer carry drops where the levies left it.
          if (year.relics) lostArmy(year, unit);
          // A lent squad carrying its captain's banner hands it to another of that captain's squads as it
          // leaves; marching home is not a fall, so nobody is wounded or captured.
          const leader = year.realms[unit.side].captains?.[unit.army];
          if (leader && year.heroes) {
            if (leader.banner === unit.id)
              leader.banner =
                year.units.find((item) => item.side === unit.side && item.army === unit.army)?.id ??
                null;
            if (leader.moving?.id === unit.id) leader.moving = null;
          }
        }
      }
      levy.stance = 'guard';
      levy.goal = {
        x: seat.x + (levy.id.endsWith('1') ? 1.8 : -1.8),
        z: seat.z + (levy.id.endsWith('1') ? -1.2 : 1.2),
      };
      delete levy.unitId;
      delete levy.side;
      delete levy.army;
      delete levy.until;
      news(year, `${seat.name}’s levies march home.`);
    }
  }
}

export function offerPact(year: Year, side: Side, place: Region) {
  const houses = year.houses;
  if (!houses) return 'Houses are not in this war.';
  if (houses.pacts[side]) return 'You already hold a marriage pact.';
  if (houses.courts[place].married[side]) return 'This court already married into your house.';
  if (sides.some((otherSide) => underPact(year, seatOf(year, place), otherSide)))
    return 'That court already holds a pact.';
  const seat = seatOf(year, place);
  const house = houses.courts[place];
  const need = effectOf(house);
  if (leaning(seat, side) < houseRules.policy.pactFavor)
    return `Need +${houseRules.policy.pactFavor} favor for a pact.`;
  const realm = year.realms[side];
  if (realm.word < need.pactWord) return `Need ${need.pactWord} Word.`;
  if (realm.gold < need.pactGold) return `Need ${need.pactGold} gold.`;
  realm.word -= need.pactWord;
  realm.gold -= need.pactGold;
  houses.pacts[side] = { place, until: year.tick + houseRules.pact.duration };
  houses.pactsMade++;
  house.married[side] = true;
  if (seat.oath !== side) {
    seat.willing = side;
    seat.oath = side;
    seat.since = year.tick;
  }
  news(
    year,
    `${title(side)} sealed a marriage pact with ${seat.name} for ${houseRules.pact.duration}s.`,
  );
  return null;
}

export function breakPact(year: Year, side: Side, grant: Grant) {
  const houses = year.houses;
  if (!houses) return;
  const pact = houses.pacts[side];
  if (!pact) return;
  houses.pacts[side] = null;
  const seat = seatOf(year, pact.place);
  const realm = year.realms[side];
  realm.word = Math.max(0, realm.word - houseRules.pact.breakWord);
  grant(year, seat, side, -houseRules.pact.breakFavor, 'broke a marriage pact');
  note(year, seat.id, side, 'broken promise');
  news(year, `${title(side)} broke the marriage pact with ${seat.name}. Word and favor fell.`);
}

function expirePacts(year: Year) {
  const houses = year.houses!;
  for (const side of sides) {
    const pact = houses.pacts[side];
    if (pact && pact.until <= year.tick) {
      houses.pacts[side] = null;
      news(year, `The marriage pact with ${seatOf(year, pact.place).name} ended.`, side);
    }
  }
}

export function joinFeud(year: Year, side: Side, place: Region) {
  const houses = year.houses;
  if (!houses?.feud) return 'No feud is open.';
  const feud = houses.feud;
  if (year.tick < feud.announce) return 'The feud is not yet declared.';
  if (year.tick >= feud.end) return 'That feud has ended.';
  if (place !== feud.a && place !== feud.b) return 'Join one of the feuding courts.';
  if (feud.helpers[side] && feud.helpers[side] !== place)
    return 'You already joined the other side.';
  feud.helpers[side] = place;
  news(year, `${title(side)} joined ${seatOf(year, place).name} in the feud.`, side);
  return null;
}

function scheduleFeud(year: Year) {
  const houses = year.houses!;
  if (
    houses.feud ||
    houses.feudsBegun >= 2 ||
    year.tick < houses.nextFeud ||
    year.tick + houseRules.feud.notice + houseRules.feud.min > voteDeadline(year)
  )
    return;
  const pairs = regions
    .map((place) => {
      const rival = rivalOf(place);
      if (!rival || place > rival || houses.feuded.includes(place)) return null;
      const weight = effectOf(houses.courts[place]).feud + effectOf(houses.courts[rival]).feud;
      if (!feudReady(weight, seatOf(year, place).oath, seatOf(year, rival).oath)) return null;
      return { place, rival, weight };
    })
    .filter(Boolean) as { place: Region; rival: Region; weight: number }[];
  if (!pairs.length) {
    houses.nextFeud = year.tick + houseRules.feud.cooldown;
    return;
  }
  const total = pairs.reduce((sum, pair) => sum + pair.weight, 0);
  let pick = roll(houses, Math.max(1, Math.floor(total * 100))) / 100;
  let chosen = pairs[0]!;
  for (const pair of pairs) {
    pick -= pair.weight;
    if (pick <= 0) {
      chosen = pair;
      break;
    }
  }
  const duration =
    houseRules.feud.min + roll(houses, houseRules.feud.max - houseRules.feud.min + 1);
  const start = year.tick + houseRules.feud.notice;
  houses.feud = {
    a: chosen.place,
    b: chosen.rival,
    announce: year.tick,
    start,
    end: start + duration,
    helpers: { player: null, enemy: null },
    blows: { [chosen.place]: 0, [chosen.rival]: 0 } as Record<Region, number>,
  };
  houses.feudsBegun++;
  houses.feuded.push(chosen.place);
  news(
    year,
    `Feud declared: ${seatOf(year, chosen.place).name} against ${seatOf(year, chosen.rival).name} at ${clock(start)} for ${duration}s.`,
  );
}

function march(levy: Levy, goal: Pos, speed: number) {
  const dx = goal.x - levy.x;
  const dz = goal.z - levy.z;
  const span = Math.hypot(dx, dz);
  if (span <= speed) {
    levy.x = goal.x;
    levy.z = goal.z;
    return;
  }
  levy.x += (dx / span) * speed;
  levy.z += (dz / span) * speed;
}

function feudTick(year: Year, grant: Grant) {
  const houses = year.houses!;
  const feud = houses.feud;
  if (!feud) {
    scheduleFeud(year);
    return;
  }
  if (year.tick === feud.start)
    news(
      year,
      `The feud between ${seatOf(year, feud.a).name} and ${seatOf(year, feud.b).name} has begun.`,
    );
  if (year.tick < feud.start) return;
  if (year.tick >= feud.end) {
    const scoreA = feud.blows[feud.a] ?? 0;
    const scoreB = feud.blows[feud.b] ?? 0;
    const winner = scoreA === scoreB ? null : scoreA > scoreB ? feud.a : feud.b;
    const loser = winner === feud.a ? feud.b : winner === feud.b ? feud.a : null;
    if (winner && loser) {
      for (const side of sides) {
        if (feud.helpers[side] === winner) {
          grant(year, seatOf(year, winner), side, houseRules.feud.favor, 'helped win a feud');
          const court = seatOf(year, winner);
          earnNearest(year, side, court, 'feud', court.name);
        }
      }
      const village =
        year.villages?.find((site) => site.region === loser && site.owner !== 'neutral') ??
        year.villages?.find((site) => site.region === loser);
      const helper = sides.find((side) => feud.helpers[side] === winner);
      if (village && helper) {
        houses.seizure = {
          side: helper,
          village: village.id,
          until: Math.min(
            voteDeadline(year),
            (Math.floor(year.tick / span(year)) + 1) * span(year),
          ),
        };
        news(
          year,
          `${helper === 'player' ? 'You take' : 'Veyra takes'} ${village.name}’s yield for the rest of the season.`,
        );
      }
      news(year, `${seatOf(year, winner).name} won the feud against ${seatOf(year, loser).name}.`);
    } else news(year, 'The feud ended without a clear winner.');
    for (const place of [feud.a, feud.b]) {
      const house = houses.courts[place];
      const seat = seatOf(year, place);
      for (const levy of house.levies) {
        if (levy.stance === 'feud') {
          levy.stance = 'guard';
          levy.goal = point(seat);
        }
      }
    }
    houses.nextFeud = year.tick + (houseRules.feud.cooldown as number);
    houses.feud = null;
    return;
  }
  for (const place of [feud.a, feud.b] as const) {
    const foe = place === feud.a ? feud.b : feud.a;
    const house = houses.courts[place];
    const target =
      year.villages?.find((site) => site.region === foe && site.burnedUntil <= year.tick) ??
      seatOf(year, foe);
    for (const levy of house.levies) {
      if (levy.stance === 'banner' || levy.hp <= 0) continue;
      levy.stance = 'feud';
      levy.goal = point(target);
      march(levy, levy.goal, houseRules.levy.speed);
      if (distance(levy, target) > houseRules.levy.range) continue;
      if (year.tick - levy.fired < 2) continue;
      levy.fired = year.tick;
      if ('region' in target && 'burnedUntil' in target) {
        const village = target as Village;
        feud.blows[place] = (feud.blows[place] ?? 0) + 1;
        if (
          village.owner !== 'neutral' &&
          (feud.blows[place] ?? 0) % houseRules.levy.raid === 0 &&
          village.burnedUntil <= year.tick
        ) {
          burnVillage(year, village);
          news(year, `${seatOf(year, place).name}’s levies burned ${village.name}.`);
        }
      } else {
        const defenders = houses.courts[foe].levies.filter(
          (unit) =>
            unit.hp > 0 &&
            unit.stance !== 'banner' &&
            distance(unit, levy) <= houseRules.levy.range,
        );
        const victim = defenders[0];
        if (victim) {
          victim.hp -= houseRules.levy.damage;
          feud.blows[place] = (feud.blows[place] ?? 0) + 1;
        }
      }
    }
    for (const side of sides) {
      if (feud.helpers[side] !== place) continue;
      for (const unit of year.units) {
        if (unit.side !== side || unit.kind === 'scout') continue;
        if (!year.villages) continue;
        for (const village of year.villages) {
          if (village.region !== foe || distance(unit, village) > reach) continue;
          if (unit.stance !== 'press') continue;
          feud.blows[place] = (feud.blows[place] ?? 0) + 1;
        }
      }
    }
  }
}

function fadeFavor(year: Year, grant: Grant) {
  if (year.tick < span(year) || year.tick % houseRules.fade.interval) return;
  for (const seat of year.seats) {
    const house = year.houses!.courts[seat.id];
    if (!seat.favor) continue;
    const rate = effectOf(house).fade;
    if (roll(year.houses!, 100) >= rate * 40) continue;
    const side: Side = seat.favor > 0 ? 'player' : 'enemy';
    grant(year, seat, side, -houseRules.fade.amount, 'favor faded');
  }
}

function guardTowns(year: Year) {
  for (const seat of year.seats) {
    const house = year.houses!.courts[seat.id];
    for (const [index, levy] of house.levies.entries()) {
      if (levy.stance !== 'guard' || levy.hp <= 0) continue;
      const home = {
        x: seat.x + (index ? 1.8 : -1.8),
        z: seat.z + (index ? -1.2 : 1.2),
      };
      levy.goal = home;
      march(levy, home, houseRules.levy.speed * 0.6);
    }
  }
}

function takeFeudYield(year: Year) {
  const houses = year.houses!;
  const seizure = houses.seizure;
  if (!seizure) return;
  if (year.tick >= seizure.until) {
    houses.seizure = null;
    return;
  }
  if (year.tick % 15) return;
  const village = year.villages?.find((site) => site.id === seizure.village);
  if (!village || village.owner === 'neutral' || village.burnedUntil > year.tick) return;
  const owner = village.owner;
  const taker = seizure.side;
  if (owner === taker) return;
  const resource = village.kind === 'farm' ? 'food' : village.kind === 'wood' ? 'timber' : 'stone';
  const amount = 2;
  const from = year.realms[owner];
  const to = year.realms[taker];
  const room = capacity(to, resource) - to[resource]!;
  const paid = Math.min(amount, from[resource]!, Math.max(0, room));
  from[resource]! -= paid;
  to[resource]! += paid;
}

export function houseOrder(
  year: Year,
  side: Side,
  deal: 'join_feud' | 'call_banners' | 'marriage' | 'assassinate',
  place: Region,
) {
  switch (deal) {
    case 'join_feud':
      return joinFeud(year, side, place);
    case 'call_banners':
      return callBanners(year, side, place);
    case 'marriage':
      return offerPact(year, side, place);
    case 'assassinate':
      return startAssassin(year, side, place);
  }
}

export function housesTick(year: Year, grant: Grant) {
  if (!year.houses) return;
  forceDeath(year, grant);
  ageDeath(year, grant);
  resolveAssassin(year, grant);
  returnBanners(year);
  expirePacts(year);
  fadeFavor(year, grant);
  feudTick(year, grant);
  takeFeudYield(year);
  guardTowns(year);
  for (const place of regions) reviveLevies(year.houses.courts[place], seatOf(year, place));
}

/** Keep a marriage pact from being broken free or swayed off. */
export function holdPacts(year: Year) {
  if (!year.houses) return;
  for (const side of sides) {
    const pact = year.houses.pacts[side];
    if (!pact || pact.until <= year.tick) continue;
    const seat = seatOf(year, pact.place);
    seat.oath = side;
    seat.willing = side;
    if (seat.guard === other(side)) seat.guard = 'neutral';
  }
}

export function houseView(year: Year) {
  if (!year.houses) return undefined;
  const { courts, feud, pacts, assassin } = year.houses;
  return {
    courts: Object.fromEntries(
      regions.map((id) => {
        const house = courts[id];
        return [
          id,
          {
            traits: house.traits,
            age: house.age,
            heirAge: house.heir.age,
            heirTraits: house.heir.traits,
            mourning: house.mourningUntil > year.tick,
            crowning: house.crownedUntil > year.tick && house.mourningUntil <= year.tick,
            bannersReady: Math.max(0, house.bannersReady - year.tick),
            married: { ...house.married },
            levies: house.levies
              .filter((levy) => levy.stance !== 'banner' && levy.hp > 0)
              .map((levy) => ({
                id: levy.id,
                x: levy.x,
                z: levy.z,
                hp: levy.hp,
                stance: levy.stance,
              })),
          },
        ];
      }),
    ) as Record<
      Region,
      {
        traits: [HouseTrait, HouseTrait];
        age: number;
        heirAge: number;
        heirTraits: [HouseTrait, HouseTrait];
        mourning: boolean;
        crowning: boolean;
        bannersReady: number;
        married: Record<Side, boolean>;
        levies: { id: string; x: number; z: number; hp: number; stance: Levy['stance'] }[];
      }
    >,
    feud:
      feud && feud.end > year.tick
        ? {
            a: feud.a,
            b: feud.b,
            announce: feud.announce,
            start: feud.start,
            end: feud.end,
            helpers: { ...feud.helpers },
            begun: year.tick >= feud.start,
          }
        : null,
    pacts: {
      player: pacts.player && pacts.player.until > year.tick ? { ...pacts.player } : null,
      enemy: pacts.enemy && pacts.enemy.until > year.tick ? { ...pacts.enemy } : null,
    },
    assassin: assassin
      ? { place: assassin.place, arrives: assassin.arrives, side: assassin.side }
      : null,
  };
}
export type HouseView = NonNullable<ReturnType<typeof houseView>>;
