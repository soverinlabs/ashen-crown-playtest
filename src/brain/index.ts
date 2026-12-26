import { distance, other } from '../sim/data';
// Heroes
import { duelChance, heroRules, heroView, pairKey } from '../sim/heroes';
// Land: public hazards and last sightings, never the unseen crowd or damage totals.
import { inBreak, onEdge, onIce, landRules } from '../sim/land';
import { ashRules, ashView, sanctuary } from '../sim/ashen';
// Relics: expeditions use the same public map and sightings as the player.
import { carries, relicView, shards } from '../sim/relics';
import { counterOpening, counterRecruit, legacyRules, rememberedFavor } from '../sim/legacy';
import { crossesCareful, loyaltyRules, mood, unavailable } from '../sim/loyalty';
import { fieldXP, lord, veteran } from '../sim/captains';
import { parleyRules, type Terms } from '../sim/parley';
import { caravanPoint, inRain, worldView } from '../sim/world';
import { marketRate, politics } from '../sim/politics';
// houses
import { effectOf, houseRules, houseView, underPact } from '../sim/houses';
// siege
import { siegeRules, siegeView } from '../sim/siege';
import { patient, wallApproach } from '../sim/polish';
import { improveReason, materialShortage, production, raidTime, reach } from '../sim/holdings';
import { counters, type Troop } from '../sim/troops';
import { spyRules } from '../sim/spies';
import {
  buildReason,
  capacity,
  design,
  lot,
  recruitReason,
  resources,
  startingPrices,
  tradeReason,
  type Building,
  type Resource,
} from '../sim/keep';
import type { Pos, Side } from '../sim/types';
import {
  guessEnabled,
  homeGuard,
  newGuess,
  observe,
  playerNews,
  speak,
  type Guess,
} from './guess/policy';
import type { Profile } from './guess/learning';
import {
  span,
  count,
  escort,
  eyes,
  gifts,
  issue,
  keeps,
  kinds,
  leaning,
  lieFavor,
  mills,
  openCalls,
  point,
  season,
  seen,
  seesKeep,
  troops,
  woods,
  type Deal,
  type Year,
  type YearOrder,
  type YearPlan,
} from '../sim/year';

export function senses(year: Year, side: Side) {
  const rival = other(side);
  const view = eyes(year, side);
  const knowledge = year.intelligence?.[side];
  const own = year.units.filter((unit) => unit.side === side);
  const foes = year.units
    .filter((unit) => unit.side === rival && seen(view, unit))
    .map(({ id, kind, hp, x, z, army, moving, men }) => ({
      id,
      kind,
      hp,
      x,
      z,
      ...(men && { standing: men.length }),
      ...(year.villages && { captain: visibleCaptain(year, rival, army, id, moving) }),
    }));
  const marks = year.marks[side].filter((mark) => !foes.some((foe) => foe.id === mark.id));
  const seats = year.seats.map((seat) => ({
    ...seat,
    ...(year.legacy && { remembered: rememberedFavor(year.legacy.courts[seat.id][side]) }),
    ...(knowledge && { deed: { ...seat.deed, [rival]: '' } }),
    hearings: {
      ...seat.hearings,
      [rival]: {
        listening: -1,
        leaning: -1,
        proof: seat.oath === rival ? seat.hearings[rival].proof : '',
        pledges: 0,
      },
    },
    ...(seat.taking === side ? {} : { taking: 'neutral' as const, seconds: 0, drill: 0 }),
  }));
  const news = year.news.filter((item) => !item.side || item.side === side).slice(-3);
  const visibleKeep = year.prices
    ? seesKeep(year, side)
    : view.some((eye) => distance(eye, keeps[rival]) <= eye.radius);
  return structuredClone({
    ...(year.land && {
      land: {
        fires: year.land.fires,
        floods: year.land.floods,
        crack: year.land.crack,
        fields: year.land.fields,
        swept: year.land.swept.filter(
          (id) => own.some((unit) => unit.id === id) || foes.some((unit) => unit.id === id),
        ),
      },
    }),
    ...(year.legacy &&
      side === 'enemy' &&
      year.tick < legacyRules.counterUntil && {
        counter: counterOpening(year.legacy.opening),
        counterRecruit: counterRecruit(year.legacy.opening),
      }),
    ...(knowledge && { knowledge }),
    ...(year.relics && { relics: relicView(year, side) }),
    ...(year.parley && { parley: year.parley }),
    ...(year.world && { world: worldView(year.world, year.tick) }),
    ...(year.ashen && { ashen: ashView(year, side, view) }),
    // houses
    ...(year.houses && { houses: houseView(year) }),
    ...(year.heroes && { heroes: heroView(year, side, view) }),
    // siege
    ...(year.siege && { siege: siegeView(year, side, foes) }),
    tick: year.tick,
    ...(year.seasonSeconds && { seasonSeconds: year.seasonSeconds }),
    ...(year.openCampaign && { openCampaign: true }),
    bridge: year.bridge,
    side,
    trained: side === 'player' && year.spoil === 'training',
    view,
    own,
    foes,
    marks,
    seats,
    ...(year.villages && {
      appeals: year.politics![side].appeals,
      courtMemory: Object.fromEntries(
        Object.entries(year.politics!.memory).flatMap(([id, lines]) => {
          const known = lines.filter((line) => line.side === side || line.deed !== 'gift');
          return known.length ? [[id, known]] : [];
        }),
      ) as NonNullable<Year['politics']>['memory'],
      prices: year.prices,
      rivalWork: visibleKeep ? year.realms[rival].keep!.work : null,
      // Shipment traffic is public. Contract terms and payment times stay private.
      ...(year.household?.freight &&
        year.household.freight.trips > 0 &&
        year.household.freight.trips < 4 &&
        !year.household.freight.blocked && { riverTrade: true }),
      villages: year.villages.map(({ holder, ...site }) => {
        if (
          site.owner === rival &&
          site.level === 2 &&
          !view.some((eye) => distance(eye, site) <= eye.radius) &&
          !Object.values(knowledge!.facts).some(
            (fact) => fact.type === 'improve' && fact.village === site.id,
          )
        )
          site.level = 1;
        return site.taking !== rival || foes.some((foe) => distance(foe, site) <= reach)
          ? site
          : {
              ...site,
              taking: 'neutral' as const,
              seconds: 0,
              raidSeconds: 0,
              raidLimit: raidTime,
            };
      }),
    }),
    realm: year.realms[side],
    word: year.realms[rival].word,
    home: year.keeps[side],
    fear: year.fear,
    calls: openCalls(year, side),
    rivalKeep: visibleKeep ? year.keeps[rival] : null,
    news: side === 'player' ? playerNews(year.news, news) : news,
    shots: year.shots[side],
    winner: year.winner,
    end: year.end,
  });
}
function visibleCaptain(year: Year, side: Side, army: number, id?: string, marching = false) {
  const leader = year.realms[side].captains![army];
  return {
    army,
    name: leader.name,
    nature: leader.nature,
    ...(leader.banner === id && {
      banner: {
        xp: leader.xp,
        temper: leader.temper,
        wounds: leader.wounds,
        marching,
        busy: !!leader.moving || leader.fighting,
      },
    }),
    ...(leader.away && { absent: true }),
    mood: mood(leader),
    aside: leader.asideUntil > year.tick,
    fleeing: leader.routUntil > year.tick,
  };
}
export type Senses = ReturnType<typeof senses>;
export const styles = ['marshal', 'envoy', 'raider', 'warden', 'scout'] as const;
export type Style = (typeof styles)[number];
type Aim = 'force' | 'friends' | 'keep';
export type Memory = {
  detours?: Record<
    string,
    { via: Pos; goal: Pos; until: number; stance: 'press' | 'hold' | 'back' }
  >;
  spyAt?: number;
  scoutAt?: number;
  lastTarget?: string;
  swayAttempts?: number;
  lastOffer?: Terms['kind'];
  aim?: Aim;
  focus?: Senses['seats'][number]['id'];
  since: number;
  style?: Style;
  routes: Record<string, string>;
  turn: number;
  guess?: Guess;
};
export const memory = (style?: Style, guess = guessEnabled, profile?: Profile): Memory => ({
  style,
  since: -120,
  routes: {},
  turn: 0,
  ...(guess ? { guess: newGuess(profile) } : {}),
});

const openings: Record<Style, Building> = {
  marshal: 'kilnYard',
  envoy: 'market',
  raider: 'mothLoft',
  warden: 'granary',
  scout: 'market',
};
function reportsBuilding(info: Senses, building: Building) {
  return (
    !!info.realm.keep?.seen[building] ||
    Object.values(info.knowledge?.facts ?? {}).some(
      (fact) =>
        (fact.type === 'build' && fact.building === building) ||
        (fact.type === 'keep' && (fact.built.includes(building) || fact.work?.id === building)),
    )
  );
}
function needsArchers(info: Senses) {
  return (
    reportsBuilding(info, 'mothLoft') ||
    Object.values(info.knowledge?.facts ?? {}).some(
      (fact) =>
        fact.type === 'raise' && fact.kind === 'moth' && info.tick - fact.tick < spyRules.interval,
    ) ||
    [...info.foes, ...info.marks].some((foe) => foe.kind === 'moth')
  );
}
function siegeWindow(info: Senses, book: Memory) {
  const { own, tick, side, seats, foes, rivalKeep } = info;
  if (
    tick < 375 ||
    tick > 1155 ||
    own.length < 6 ||
    foes.some((foe) => distance(foe, keeps[side]) < 20)
  )
    return false;
  if (own.some((unit) => unit.kind === 'ram')) return true;
  if (rivalKeep !== null && rivalKeep < 500) return true;
  const escort = book.style ? 9 : tick < 960 ? 11 : 10;
  if (own.length < escort) return false;
  return (
    book.aim === 'keep' ||
    (tick >= (book.style ? 570 : 600) && count(seats, other(side)) > count(seats, side)) ||
    (tick >= (book.style ? 810 : 840) && count(seats, side) < 3)
  );
}
function nextBuilding(info: Senses, book: Memory) {
  const { built } = info.realm.keep!;
  if (info.counter && !built.length) return info.counter;
  const first = book.style
    ? openings[book.style]
    : info.own[0]?.kind === 'warden'
      ? 'kilnYard'
      : info.own[0]?.kind === 'kiln'
        ? 'mothLoft'
        : 'market';
  const priorities: Building[] = [first, 'market'];
  if (info.ashen && info.ashen.routes.length >= 2) priorities.unshift('kilnYard');
  if (info.home < 500 || info.foes.some((foe) => distance(foe, keeps[info.side]) < 18))
    priorities.push('walls');
  if (reportsBuilding(info, 'siegeYard')) priorities.push('walls');
  if (reportsBuilding(info, 'kilnYard')) priorities.push('mothLoft');
  if (needsArchers(info)) priorities.push('fletcher');
  if (siegeWindow(info, book)) priorities.push('siegeYard');
  if (info.realm.food < 80 || info.tick >= 780) priorities.push('granary');
  if (info.foes.some((foe) => foe.kind === 'kiln')) priorities.push('mothLoft');
  priorities.push('kilnYard', 'granary', 'walls', 'mothLoft');
  return priorities.find((id) => !built.includes(id));
}

function manageKeep(year: Year, info: Senses, book: Memory) {
  const { realm, side, tick, prices } = info;
  const keep = realm.keep!;
  const work = nextBuilding(info, book);
  if (work && !buildReason(realm, tick, work)) {
    issue(year, side, { type: 'build', place: 'keep', work });
    return;
  }
  if (!keep.built.includes('market')) return;
  const cost =
    siegeWindow(info, book) &&
    keep.built.includes('siegeYard') &&
    !info.own.some((unit) => unit.kind === 'ram')
      ? troops.ram
      : work && !keep.work
        ? design(work)
        : null;
  const target = {
    gold: info.own.length < 6 ? 20 : 0,
    food: tick >= 900 ? 60 : 40,
    timber: cost?.timber ?? 0,
    stone: cost?.stone ?? 0,
  };
  const spare = (key: Resource) => realm[key]! - target[key];
  const full = (key: Resource) => realm[key]! >= capacity(realm, key) - lot;
  const goods = [...resources].sort((left, right) => spare(left) - spare(right));
  const give = goods.find(full) ?? goods.at(-1)!;
  const get =
    realm.food < target.food
      ? 'food'
      : (goods.find((key) => key !== give && !full(key)) ?? goods[0]);
  if (
    spare(give) >= 20 &&
    (full(give) || (spare(get) < 0 && (tick >= keep.tradeAt + 40 || realm.food < 35))) &&
    !tradeReason(realm, tick, prices, give, get, marketRate(info.seats, side))
  )
    issue(year, side, { type: 'trade', give, get });
}

function strategy(info: Senses, book: Memory): Aim {
  const { side, own, foes, seats, realm, tick } = info;
  const rival = other(side);
  const weak = own.length < 6 || realm.food < 30;
  if (weak) return 'friends';
  if (book.style === 'raider' && tick < 1080 && own.length >= 8) return 'keep';
  if (book.style === 'envoy' && count(seats, side) < 3) return 'friends';
  if (book.style === 'marshal' && count(seats, rival) < 4) return 'force';
  if (
    tick < 1200 &&
    own.length >= 10 &&
    foes.filter((foe) => distance(foe, keeps[rival]) > 30).length >= 5
  )
    return 'keep';
  if (count(seats, rival) >= 3 || (season(tick, info) === 'Winter' && count(seats, side) < 3))
    return 'friends';
  return 'force';
}

function reserved(info: Senses, pos: Pos) {
  const share = info.parley?.share;
  if (!share) return false;
  const seat = info.seats.find((seat) => seat.id === share.courts[other(info.side)])!;
  return distance(pos, seat) <= parleyRules.share.radius;
}

// Ashen: dispatch from public warnings, not hidden positions.
function ashPatrol(info: Senses, armies: Senses['own'][], routes: Memory['routes'], seal: boolean) {
  const { ashen, tick, side, own, realm, villages } = info;
  if (!ashen || ashen.ended || tick < ashRules.wake || !villages) return;
  const available = armies
    .flat()
    .filter(
      (unit) =>
        unit.kind !== 'ram' && unit.hp >= 30 && !unavailable(realm.captains![unit.army], tick),
    );
  const home = keeps[side];
  const threatened = villages.filter(
    (site) =>
      !reserved(info, site) &&
      (ashen.blight[site.id] || ashen.routes.some((route) => route.target === site.id)) &&
      (site.owner === side || site.x * home.x > 0),
  );
  const cost = (site: (typeof threatened)[number]) =>
    distance(site, home) - (site.owner === side ? 14 : 0) - (ashen.blight[site.id] ? 32 : 0);
  const village = threatened.sort((left, right) => cost(left) - cost(right))[0];
  const plea = ashen.pleas.find((request) => !reserved(info, request));
  const tomb = ashen.barrows.find(
    (site) =>
      site.x * home.x > 0 && site.seals < 3 && site.until <= tick + 30 && !reserved(info, site),
  );
  const cheap =
    tomb &&
    available.length >= 3 &&
    own.length >= 6 &&
    tick >= 390 &&
    !info.foes.some((unit) => distance(unit, tomb) <= 9) &&
    available.filter((unit) => distance(unit, tomb) < 56).length >= 3;
  const target = seal ? (cheap ? tomb : undefined) : (plea ?? village);
  if (!target) return;
  const count = seal ? 3 : ashen.blight[village?.id]?.fallen ? 1 : own.length >= 6 ? 2 : 1;
  const score = (unit: (typeof own)[number]) =>
    distance(unit, target) -
    (distance(unit.goal, target) < reach ? 12 : 0) -
    (target !== tomb && unit.kind === 'kiln' ? 8 : 0);
  const group = available.sort((left, right) => score(left) - score(right)).slice(0, count);
  if (!group.length) return;
  for (const unit of group) {
    armies[unit.army] = armies[unit.army].filter((other) => unit !== other);
    routes[unit.id] = `ashen:${target.x}:${target.z}`;
  }
  if (
    group.every(
      (unit) =>
        unit.stance === 'hold' && distance(unit.goal, target) < reach && unit.caution !== -1,
    )
  )
    return;
  return { army: group[0].army, ids: group.map((unit) => unit.id), pos: point(target) };
}

function ashTruce(info: Senses) {
  const ash = info.ashen;
  if (!ash || ash.ended || ash.peace || ash.exhausted || ash.nextTruce > info.tick) return false;
  const hurt = (side: Side) =>
    info.villages!.some(
      (site) =>
        (site.owner === side &&
          (ash.blight[site.id] || ash.routes.some((route) => route.target === site.id))) ||
        (site.x * keeps[side].x > 0 && ash.blight[site.id]?.fallen),
    );
  return hurt('player') && hurt('enemy');
}

function villagePatrols(
  info: Senses,
  book: Memory,
  armies: Senses['own'][],
  routes: Memory['routes'],
) {
  const { villages, side, tick, foes, own, realm } = info;
  if (!villages) return [];
  const home = keeps[side];
  const plans: Pick<YearPlan, 'do' | 'place' | 'pos' | 'army' | 'ids'>[] = [];
  const avenge = info.appeals?.some((call) => call.need === 'avenge');
  const counter =
    info.counter && !realm.keep!.built.length && !realm.keep!.work
      ? design(info.counter)
      : undefined;
  const { patrol } = politics.policy;
  const priority = villages.flatMap((site) => {
    if (tick < site.burnedUntil || reserved(info, site) || info.ashen?.blight[site.id]) return [];
    const nearby = foes.filter((foe) => distance(site, foe) < 13).length;
    const ours = site.owner === side;
    const defend = info.appeals?.some(
      (call) => call.need === 'defend' && call.village === site.name,
    );
    const hostile = !ours && site.owner !== 'neutral';
    const stock = realm[production[site.kind].resource]!;
    const scarce = stock < (site.kind === 'farm' ? 65 : 30);
    const raid =
      hostile &&
      !defend &&
      (avenge || site.level === 2 || book.style === 'raider' || site.kind !== 'farm');
    const requested = defend || (raid && avenge);
    if (!requested && ours && !nearby && site.level === 1 && site.kind === 'farm') return [];
    if (raid && !site.raidSeconds && (nearby > 1 || (!requested && tick > 1380))) return [];
    const duplicate = villages.some((other) => other.kind === site.kind && other.owner === side);
    if (
      !requested &&
      site.kind !== 'farm' &&
      site.owner === 'neutral' &&
      (stock > 120 || duplicate)
    )
      return [];
    const value =
      (scarce ? 12 : 0) + (site.level === 2 ? 10 : 0) + (raid && site.kind !== 'farm' ? 15 : 0);
    const rank = ours ? (nearby ? 100 : 28) : raid ? (book.style === 'raider' ? 66 : 54) : 68;
    const nearest = requested ? Math.min(...own.map((unit) => distance(unit, site))) : 0;
    let score =
      rank +
      value +
      (info.riverTrade && site.id === 'fenacre' && !ours ? 12 : 0) -
      distance(site, home) * 0.55 +
      (site.taking === side ? 40 : 0);
    const resource = production[site.kind].resource;
    if (counter && !ours && resource !== 'food' && counter[resource] > stock)
      score += legacyRules.supplyPriority;
    if (requested) {
      const friends =
        leaning(
          info.seats.find((seat) => seat.id === site.region)!,
          side,
        ) >= 0;
      const committed = raid && own.some((unit) => book.routes[unit.id] === `approach:${site.id}`);
      score = defend ? patrol.defend : patrol.avenge + (friends ? patrol.friendly : 0);
      score -= nearest * patrol.distance + nearby * patrol.danger;
      score += site.taking === side ? patrol.taking : committed ? patrol.approaching : 0;
    }
    return [{ site, raid, score, requested }];
  });
  const limit = Math.min(
    avenge ? patrol.limit : !book.style && tick >= 1200 ? 2 : book.style === 'scout' ? 4 : 3,
    avenge ? Math.ceil(own.length / 2) : Math.floor(own.length / 2),
  );
  let assigned = 0;
  const claiming = new Set<string>();
  for (const { site, raid, requested } of priority.sort(
    (left, right) => right.score - left.score,
  )) {
    if (assigned >= limit) break;
    if (site.owner === 'neutral' && site.kind !== 'farm') {
      if (claiming.has(site.kind)) continue;
      claiming.add(site.kind);
    }
    const route = `${raid ? 'raid' : 'hold'}:${site.id}`;
    const approach = `approach:${site.id}`;
    const rank = (unit: Senses['own'][number]) =>
      distance(unit, site) -
      (raid && avenge && realm.captains![unit.army].specialty === 'Raider'
        ? loyaltyRules.policy.raiderPriority
        : 0) -
      (book.routes[unit.id] === route || book.routes[unit.id] === approach ? 45 : 0) -
      (unit.kind === 'levy' && !raid && !requested ? 28 : unit.kind === 'moth' ? 4 : 0);
    const unit = armies
      .flat()
      .filter(
        (unit) =>
          unit.kind !== 'ram' &&
          unit.hp >= 35 &&
          (tick >= 135 || unit.army !== 0) &&
          !unavailable(realm.captains![unit.army], tick),
      )
      .sort((left, right) => rank(left) - rank(right))[0];
    if (!unit) break;
    const approaching = raid && requested && distance(unit, site) > reach;
    const key = approaching ? approach : route;
    armies[unit.army] = armies[unit.army].filter((other) => other !== unit);
    routes[unit.id] = key;
    assigned++;
    if (
      book.routes[unit.id] !== key ||
      unit.caution === -1 ||
      (raid && !approaching && unit.stance !== 'press')
    )
      plans.push({
        do: raid && !approaching ? 'attack' : 'hold',
        army: unit.army,
        place: site.id,
        pos: point(site),
        ids: [unit.id],
      });
  }
  return plans;
}

function worldPatrols(
  info: Senses,
  book: Memory,
  armies: Senses['own'][],
  routes: Memory['routes'],
) {
  const { side, tick, realm, foes, seats } = info;
  const { hold, garrison, raid, wagon, incoming, rain } = info.world!;
  const plans: Pick<YearPlan, 'do' | 'army' | 'pos' | 'ids'>[] = [];
  const avenge = info.appeals?.some((call) => call.need === 'avenge');
  const nearby = (pos: Pos, limit: number) =>
    armies
      .flat()
      .filter(
        (unit) =>
          !(avenge && /^(approach|raid):/.test(book.routes[unit.id])) &&
          unit.kind !== 'ram' &&
          unit.hp >= 40 &&
          (tick >= 135 || unit.army !== 0) &&
          distance(unit, pos) <= limit,
      )
      .sort((left, right) => distance(left, pos) - distance(right, pos));
  function send(unit: Senses['own'][number], key: string, pos: Pos, press = false) {
    armies[unit.army] = armies[unit.army].filter((other) => other !== unit);
    routes[unit.id] = key;
    plans.push({ do: press ? 'attack' : 'hold', army: unit.army, ids: [unit.id], pos: point(pos) });
  }
  if (raid?.side === side) {
    const site = info.villages!.find((site) => site.id === raid.target)!;
    const guard = nearby(site, 13)[0];
    if (guard && site.owner === side) send(guard, 'guard', site);
  }
  const route = wagon?.route ?? incoming;
  if (route) {
    const goal = caravanPoint(route, seats, tick + 10);
    const candidates = nearby(goal, wagon ? 15 : 24);
    const escort =
      candidates.find((unit) => book.routes[unit.id]?.startsWith('wagon:')) ?? candidates[0];
    if (escort) {
      const prior = book.routes[escort.id];
      const plunder =
        realm.word > parleyRules.plunder.word &&
        (prior === 'wagon:loot' ||
          (prior !== 'wagon:guard' &&
            escort.hp >= loyaltyRules.policy.plunderHealth &&
            !foes.some((foe) => distance(foe, goal) < policy.fight) &&
            !seats.some(
              (seat) => seat.oath === side && (seat.id === route.place || seat.id === route.to),
            ) &&
            realm.gold <
              (book.style === 'raider' ? policy.raiderGold : spyRules.policy.plunderBelow)));
      send(escort, plunder ? 'wagon:loot' : 'wagon:guard', goal, plunder && !!wagon);
    }
  }
  if (garrison.length && !foes.some((foe) => distance(foe, hold) < 12)) {
    const party = nearby(hold, 13).filter((unit) => unit.hp >= 65);
    if (party.length >= Math.min(2, garrison.length))
      for (const unit of party.slice(0, 2))
        send(unit, 'camp', { x: unit.x < 0 ? -3 : 3, z: hold.z });
  }
  if (rain && !info.appeals?.length) {
    for (const unit of armies.flat()) {
      if (
        unit.kind === 'ram' ||
        distance(unit, unit.goal) < 10 ||
        foes.some((foe) => distance(unit, foe) < 12)
      )
        continue;
      if (inRain(rain, unit, tick) && !inRain(rain, unit, tick + 15)) send(unit, 'wait', unit);
    }
  }
  return plans;
}

function expedition(info: Senses, book: Memory, armies: Senses['own'][], routes: Memory['routes']) {
  const { side, tick, realm, foes } = info;
  const { sites, items, crown } = info.relics!;
  const plans: Pick<YearPlan, 'do' | 'army' | 'pos' | 'ids'>[] = [];
  const pieces = items.filter((item) => shards.includes(item.id));
  const rivals = foes.filter((foe) =>
    pieces.some(
      (item) => item.holder?.side === other(side) && item.holder.army === foe.captain?.army,
    ),
  );
  const ready = armies.map((group) =>
    group.filter((unit) => unit.kind !== 'ram' && !unavailable(realm.captains![unit.army], tick)),
  );
  function send(group: Senses['own'], pos: Pos, attack = false) {
    const army = group[0].army;
    const ids = group.map((unit) => unit.id);
    armies[army] = armies[army].filter((unit) => !ids.includes(unit.id));
    for (const id of ids) routes[id] = `relic:${pos.x}:${pos.z}`;
    plans.push({ army, ids, pos: point(pos), do: attack ? 'attack' : 'hold' });
  }
  if (crown) {
    for (const group of ready) {
      if (!group.length) continue;
      if (crown.side === side) send(group, keeps[side]);
      else if (rivals.length) {
        const nearest = rivals.reduce((best, foe) =>
          distance(group[0], best) < distance(group[0], foe) ? best : foe,
        );
        send(group, nearest, true);
      }
    }
    return plans;
  }
  const choices: { group: Senses['own']; pos: Pos; score: number; attack: boolean }[] = [];
  for (const group of ready) {
    if (!group.length) continue;
    const lead = group[0];
    const relic = items.find((item) => !shards.includes(item.id) && carries(item.holder, lead));
    const bearer = pieces.some((item) => carries(item.holder, lead));
    if (bearer) {
      send(group, keeps[side]);
      continue;
    }
    const fighters = group.filter((unit) => unit.kind !== 'scout' && unit.hp >= 25);
    function consider(pos: Pos, bonus: number, attack = false) {
      const gap = Math.min(...group.map((unit) => distance(unit, pos)));
      const committed = group.some((unit) => book.routes[unit.id] === `relic:${pos.x}:${pos.z}`);
      const score = gap - bonus - (committed ? 32 : 0) - fighters.length * 3;
      choices.push({ group, pos, score, attack });
    }
    for (const item of items) {
      if (!item.drop) continue;
      if (shards.includes(item.id)) consider(item.drop, 90);
      else if (!relic && distance(lead, item.drop) < 35)
        consider(
          item.drop,
          item.id === 'ember' && group.some((unit) => unit.kind === 'kiln') ? 28 : 8,
        );
    }
    if (!fighters.length) continue;
    if (tick < 1080) {
      for (const site of sites) {
        if (
          site.found ||
          (site.guards.length && fighters.length < 2) ||
          distance(site, keeps[side]) > 70
        )
          continue;
        consider(site, (relic ? -18 : 0) + (group.some((unit) => unit.kind === 'scout') ? 8 : 0));
      }
    }
    if (!info.parley?.truce && fighters.length >= 2) {
      const race = pieces.every((item) => item.holder);
      for (const rival of rivals)
        if ((race && distance(lead, rival) < 55) || distance(lead, rival) < 24)
          consider(rival, race ? 60 : 5, true);
    }
  }
  const best = choices.sort((left, right) => left.score - right.score)[0];
  if (best) send(best.group, best.pos, best.attack);
  for (const item of items) {
    if (item.holder?.side !== side || (item.id !== 'ring' && item.id !== 'seal')) continue;
    const group = armies[item.holder.army];
    const posts =
      item.id === 'ring'
        ? info.seats.filter((seat) => seat.guard === side)
        : info.villages!.filter((site) => site.owner === side);
    const guard = group.find(
      (unit) => unit.kind !== 'ram' && posts.some((post) => distance(unit, post) < 10),
    );
    if (guard)
      send(
        [guard],
        posts.find((post) => distance(guard, post) < 10)!,
      );
  }
  return plans;
}

export function think(info: Senses, book: Memory): YearPlan[] {
  const { tick, own, side, realm, seats, calls, foes } = info;
  const guess = side === 'enemy' && book.guess ? observe(info, book.guess) : undefined;
  const rival = other(side);
  if (!book.aim || tick - book.since >= 120) {
    const aim = strategy(info, book);
    if (aim !== book.aim || tick % span(info) === 0) book.since = tick;
    book.aim = aim;
  }
  const plans: YearPlan[] = [];
  const add = (action: YearPlan['do'], army: number, fields: Partial<YearPlan>) =>
    plans.push({
      id: `${tick}:${plans.length}`,
      who: 'everyone',
      do: action,
      army,
      start: { fact: 'now' },
      until: { fact: 'done' },
      ifFail: 'skip',
      ...fields,
    });
  const deal = (place: string, deal: Deal, call?: number) =>
    add(deal === 'pledge' ? 'promise' : 'pay', -1, { place, deal, call });
  const home = keeps[side];
  const goodwill = (seat: Senses['seats'][number]) =>
    seat.hearings[side].listening < 0 ? (seat.remembered ?? 0) : 0;
  const courts =
    tick < 60 ? seats.filter((seat) => goodwill(seat) > 0 || distance(seat, home) <= 55) : seats;
  const veyra = !!info.prices && !book.style;
  const readyToVote = (seat: Senses['seats'][number]) =>
    veyra && tick >= 300 && seat.hearings[side].proof ? 1 : 0;
  const courtValue = (seat: Senses['seats'][number]) => {
    const favor = leaning(seat, side);
    if (!info.villages) return favor;
    const { gift } = politics.policy;
    const rival = seats.find((other) => other.id === politics.rivals[seat.id]);
    const risk =
      rival && rival.oath === side && leaning(rival, side) <= gift.fragile ? gift.risk : 0;
    const need = {
      highmere: realm.food < gift.food || count(seats, side) >= politics.jealousy.oaths,
      glasscourt: realm.keep!.built.includes('market'),
      redreach: !info.own.some((unit) => distance(unit, seat) < gift.scouting),
      saltmere:
        realm.stone! < gift.materials &&
        info.villages.some((site) => site.owner === side && site.kind === 'quarry'),
      elderfen:
        realm.timber! < gift.materials &&
        info.villages.some((site) => site.owner === side && site.kind === 'wood'),
    }[seat.id];
    return favor + (need ? gift.benefit : 0) - risk;
  };
  const wants = courts
    .filter((seat) => seat.guard === 'neutral' && seat.oath !== side && leaning(seat, side) < 16)
    .sort(
      (first, second) =>
        goodwill(second) - goodwill(first) ||
        readyToVote(second) - readyToVote(first) ||
        courtValue(second) - courtValue(first) ||
        (tick < 60 ? distance(first, home) - distance(second, home) : 0),
    );
  const free =
    wants[0] ?? courts.find((seat) => seat.guard === 'neutral' && leaning(seat, side) < 8);
  const contest =
    guess &&
    wants.includes(guess) &&
    goodwill(guess) >= goodwill(wants[0]) &&
    leaning(wants[0], side) - leaning(guess, side) <= gifts.bread.favor
      ? guess
      : undefined;
  if (side === 'enemy') book.focus = (contest ?? wants[0])?.id;
  if (realm.aid) deal(realm.aid, 'aid');
  const armies = [0, 1, 2].map((index) => own.filter((unit) => unit.army === index));
  const candidates = realm.captains
    ? armies.filter((_, index) => !unavailable(realm.captains![index], tick))
    : armies;
  const priority = (group: typeof own) => {
    const leader = realm.captains?.[armies.indexOf(group)];
    return group.length - (leader && leader.xp >= veteran ? loyaltyRules.policy.reserve : 0);
  };
  const smallest = (candidates.length ? candidates : armies).reduce((best, next) =>
    priority(next) < priority(best) ? next : best,
  );
  const improvement = info.villages?.find(
    (site) =>
      (tick >= 240 ||
        !!realm.keep?.built.length ||
        site.taking !== 'neutral' ||
        foes.some((foe) => distance(foe, site) < 13)) &&
      !improveReason(site, realm, tick, side) &&
      (site.kind === 'farm' ||
        (site.kind === 'wood'
          ? realm.stone! > 90 && realm.timber! < 60
          : realm.timber! > 90 && realm.stone! < 40)),
  );
  if (improvement) add('improve', -1, { place: improvement.id });
  const strength = veyra
    ? spyRules.policy.strength
    : book.style === 'envoy'
      ? 9
      : book.style === 'scout'
        ? 10
        : 11;
  const levy = info.villages && !own.some((unit) => unit.kind === 'levy');
  const siege = info.villages && siegeWindow(info, book);
  const engines = own.filter((unit) => unit.kind === 'ram');
  const wantRam =
    siege && realm.keep!.built.includes('siegeYard') && engines.length < troops.ram.limit;
  const minimum = levy ? troops.levy.gold : troops.commander.gold;
  const raise =
    own.length < (wantRam || levy ? 12 : strength) && realm.food >= 35 && realm.gold >= minimum;
  const courtFirst = book.aim === 'friends' && own.length >= 7 && !!free && realm.gold < 75;
  let gold = realm.gold,
    food = realm.food;
  if (realm.mill <= 50 && gold >= 45) {
    deal('elderfen', 'mill');
    gold -= 45;
  }
  if (tick < 2 * span(info) && realm.reserve < 180 && food >= 115) {
    deal('highmere', 'store');
    food -= 40;
  }
  const hungry = wants.find((seat) => seat.hearings[side].proof && leaning(seat, side) < 4);
  const relief = veyra && hungry && tick >= span(info) ? 200 : info.prices ? 280 : 350;
  if (food >= relief && free) {
    deal((hungry ?? free).id, 'relief');
    food -= 80;
  }
  if (food < 28 && gold >= 25) {
    deal(seats[0].id, 'grain');
    gold -= 25;
    food += 35;
  }
  if (wantRam && own.length < 12 && food >= 35 && !improvement) {
    if (gold >= troops.ram.gold && !materialShortage(realm, troops.ram)) {
      add('recruit', 0, { kind: 'ram' });
      food -= troops.ram.food;
    }
    gold -= troops.ram.gold;
  } else if (raise && (!courtFirst || levy) && gold >= minimum) {
    const threat = foes[0]?.kind ?? info.marks.at(-1)?.kind;
    const counter = threat && kinds.find((kind) => counters(kind, threat));
    const preferred = counter ?? (book.style === 'scout' ? 'moth' : kinds[book.turn % 4]);
    let kind: Troop = preferred;
    if (info.villages) {
      if (improvement || tick < 90) kind = 'commander';
      else if (realm.stone! > realm.timber! && realm.stone! > 35) kind = 'warden';
      else if (realm.timber! > 45 && realm.stone! > 35) kind = 'kiln';
      else if (realm.timber! > 45) kind = 'moth';
      else if (materialShortage(realm, troops[kind])) kind = 'commander';
      if (
        veyra &&
        counter &&
        !materialShortage(realm, troops[counter]) &&
        !recruitReason(realm, tick, counter)
      )
        kind = counter;
      if (recruitReason(realm, tick, kind) || (realm.keep!.built.length < 2 && kind === 'warden'))
        kind = 'commander';
      if (levy) kind = 'levy';
      else if (
        !improvement &&
        realm.keep!.built.includes('fletcher') &&
        (needsArchers(info) || !own.some((unit) => unit.kind === 'archer')) &&
        !materialShortage(realm, troops.archer)
      )
        kind = 'archer';
      if (info.counterRecruit && !tick) kind = info.counterRecruit;
      if (
        info.ashen &&
        info.ashen.routes.length >= 2 &&
        gold >= troops.kiln.gold &&
        !materialShortage(realm, troops.kiln) &&
        !recruitReason(realm, tick, 'kiln')
      )
        kind = 'kiln';
    }
    const village =
      kind === 'levy' && info.villages?.find((site) => site.owner === side && site.level === 2);
    add('recruit', armies.indexOf(smallest), { kind, ...(village && { place: village.id }) });
    food -= troops[kind].food;
    gold -= troops[kind].gold;
  }
  if (free && tick >= realm.ready && gold >= 30 && (own.length > 5 || !raise)) {
    const feast = realm.word >= 4 && gold >= 50 && leaning(free, side) < 0;
    deal((contest ?? free).id, feast ? 'feast' : 'gift');
    gold -= feast ? 50 : 30;
  }
  if (
    free &&
    !realm.promise &&
    food >= 60 &&
    tick <= 1410 &&
    (tick % 30 === 0 || book.aim === 'friends')
  ) {
    const proof = courts.find(
      (seat) =>
        goodwill(seat) >= 0 &&
        ['highmere', 'glasscourt', 'elderfen'].includes(seat.id) &&
        !seat.hearings[side].proof,
    );
    const target = proof ?? wants[1] ?? free;
    if (goodwill(target) >= 0) {
      deal(target.id, 'pledge');
      food -= 30;
    }
  }
  if (tick >= (veyra ? 1425 : 1380) && !realm.lied && realm.word && wants.length) {
    const reachable = wants.filter(
      (seat) => seat.oath === rival && leaning(seat, side) + lieFavor(realm.word) >= 4,
    );
    const swing = reachable.find(readyToVote) ?? reachable[0] ?? wants[0];
    deal(swing.id, 'lie');
  }
  const preferred = calls.find((call) => call.place === guess?.id && call.need !== 'trade');
  const requests = preferred ? [preferred, ...calls.filter((call) => call !== preferred)] : calls;
  for (const call of requests) {
    const seat = seats.find((item) => item.id === call.place)!;
    if (call.need !== 'trade' && leaning(seat, side) >= 16) continue;
    if (
      (call.need === 'escort' &&
        (escort(own, seat) || (gold >= 20 && leaning(seat, side) >= 2 && seat.oath !== side))) ||
      (call.need === 'gold' && gold >= 15 && seat.oath !== side) ||
      (call.need === 'food' && food >= 35 && seat.oath !== side) ||
      (call.need === 'trade' && food >= 50 && gold < 70)
    ) {
      deal(call.place, 'answer', call.id);
      break;
    }
  }
  const danger = foes.filter((foe) => distance(foe, home) < 20).length;
  const reports = Object.values(info.knowledge?.facts ?? {}).filter(
    (fact) => tick - fact.tick < spyRules.interval,
  );
  const contested = (seat: Senses['seats'][number]) =>
    reports.some(
      (fact) =>
        (fact.type === 'offer' && fact.court === seat.id) ||
        (fact.type === 'court' && fact.court === seat.id && (fact.proof || fact.due)) ||
        (fact.type === 'march' &&
          fact.armies.some((army) => army.goals.some((goal) => distance(goal, seat) < reach))),
    );
  const fronts = [...seats].sort((first, second) => {
    const rank = (seat: typeof first) =>
      distance(seat, home) +
      (contested(seat) ? -spyRules.policy.priority : 0) +
      (seat.oath === side && seat.guard !== side ? 40 : 0) -
      (seat.oath === rival ? 15 : 0) -
      (info.villages && seat.id === 'redreach' && seat.oath === rival && tick >= span(info)
        ? politics.policy.watchPriority
        : 0);
    return rank(first) - rank(second);
  });
  const routes: Memory['routes'] = {};
  const venture =
    tick >= 135 && own.length >= 9 && own.length > realm.lost && book.aim !== 'keep' && !danger;
  const race =
    info.relics?.sites.some((site) => site.found || site.search) ||
    own.some((unit) => book.routes[unit.id]?.startsWith('relic:'));
  if (!danger && info.ashen && !info.relics?.crown)
    for (const seal of [true, false]) {
      const rescue = ashPatrol(info, armies, routes, seal);
      if (rescue) add('hold', rescue.army, rescue);
    }
  if (info.relics && (venture || race))
    for (const plan of expedition(info, book, armies, routes)) add(plan.do, plan.army, plan);
  for (const scout of armies.flat().filter((unit) => unit.kind === 'scout')) {
    armies[scout.army] = armies[scout.army].filter((unit) => unit !== scout);
    const front = fronts.find((seat) => seat.oath !== side && !reserved(info, seat)) ?? fronts[0];
    const key = `watch:${front.id}`;
    routes[scout.id] = key;
    if (book.routes[scout.id] !== key || scout.repeat || scout.caution === -1)
      add('hold', scout.army, {
        place: front.id,
        ids: [scout.id],
        pos: { x: front.x + Math.sign(home.x) * spyRules.policy.front, z: front.z },
      });
  }
  const guard = side === 'enemy' && book.guess && !danger ? homeGuard(info, book.guess) : undefined;
  if (guard && !routes[guard.id]) {
    armies[guard.army] = armies[guard.army].filter((unit) => unit !== guard);
    const key = `hold:home:${home.x}`;
    routes[guard.id] = key;
    if (book.routes[guard.id] !== key || guard.repeat || guard.caution === -1)
      add('hold', guard.army, { place: 'home', ids: [guard.id], pos: point(home) });
  }
  if (info.world && !danger && !engines.length) {
    for (const patrol of worldPatrols(info, book, armies, routes))
      add(patrol.do, patrol.army, patrol);
  }
  if (
    info.villages &&
    (!danger || info.appeals?.some((call) => call.need === 'avenge')) &&
    (!engines.length || info.appeals?.length)
  ) {
    for (const patrol of villagePatrols(info, book, armies, routes))
      add(patrol.do, patrol.army, patrol);
  }
  if (engines.length && !danger) {
    const ram = engines[0];
    const target = keeps[rival];
    const sign = side === 'player' ? 1 : -1;
    const rally =
      engines.length < troops.ram.limit &&
      own.length < 12 &&
      distance(ram, home) < 10 &&
      tick < 1140;
    const escort = sign * ram.x > 32 ? target : { x: ram.x + sign * (rally ? 5 : 13), z: ram.z };
    for (const [index, army] of armies.entries()) {
      for (const engine of [true, false]) {
        const ids = army.filter((unit) => (unit.kind === 'ram') === engine).map((unit) => unit.id);
        if (!ids.length) continue;
        const pos = engine ? (rally ? home : target) : escort;
        add('hold', index, { place: 'keep', ids, pos: point(pos) });
        for (const id of ids) routes[id] = 'siege';
      }
      armies[index] = [];
    }
  }
  armies.forEach((army, index) => {
    if (!army.length) return;
    const hurt = army.filter((unit) => unit.hp < (book.style === 'warden' ? 48 : 24));
    const retreat = hurt.length * 2 > army.length && danger < 2;
    const defend = danger > 0 && index < Math.ceil(danger / 3) + (book.style === 'warden' ? 1 : 0);
    const occupy = veyra && tick >= 1200;
    const push = book.aim === 'keep' && index !== 2 && !occupy;
    const post =
      tick < 135 && index === 0
        ? seats[side === 'player' ? 0 : 4]
        : fronts[index === 1 && book.style === 'marshal' ? 0 : index];
    const raid = book.style === 'scout' && index === 1 && tick < 2 * span(info) && tick % 240 < 90;
    const friendly = post.oath === side && post.guard === 'neutral';
    const outpost = friendly ? { x: post.x + (post.x > 0 ? 6 : -6), z: post.z } : post;
    const dest = retreat || defend ? home : push ? keeps[rival] : raid ? mills[rival] : outpost;
    const watch = info.villages && post.id === 'redreach' && post.oath === rival;
    const action = retreat
      ? 'move'
      : defend ||
          occupy ||
          (watch && !push) ||
          (index === 2 && !push) ||
          (tick < 135 && index === 0 && !push)
        ? 'hold'
        : 'attack';
    const place = dest === home ? 'home' : push ? 'keep' : raid ? 'mill' : post.id;
    const key = `${action}:${place}:${dest.x}`;
    for (const unit of army) routes[unit.id] = key;
    if (army.every((unit) => book.routes[unit.id] === key && !unit.repeat && unit.caution !== -1))
      return;
    add(action, index, { place, ids: army.map((unit) => unit.id), pos: point(dest) });
  });
  book.routes = routes;
  if (!plans.length && tick >= realm.ready && gold >= gifts.bread.gold) {
    const court =
      contest ??
      free ??
      seats
        .filter((seat) => leaning(seat, side) < 16)
        .sort(
          (left, right) => Math.abs(4 - leaning(left, side)) - Math.abs(4 - leaning(right, side)),
        )[0];
    if (court) deal(court.id, 'bread');
  }
  book.turn++;
  return plans;
}

const policy = parleyRules.policy;
const needs = (info: Senses, resource: Resource) => info.realm[resource]! < policy.need[resource];
const rates = (info: Senses) =>
  info.realm.keep?.built.includes('market') ? info.prices! : startingPrices;
function fightBalance(info: Senses) {
  let balance = 0;
  for (const unit of info.own) {
    const foes = info.foes.filter((foe) => distance(unit, foe) <= policy.fight);
    if (!foes.length) continue;
    const friends = info.own.filter((ally) => distance(unit, ally) <= policy.fight);
    const strength = (fighters: { hp: number }[]) =>
      fighters.reduce((total, fighter) => total + fighter.hp, 0);
    const edge = (strength(friends) - strength(foes)) / policy.fullStrength;
    if (edge < 0) return edge;
    balance = Math.max(balance, edge);
  }
  return balance;
}
function clearRing(info: Senses, court: Senses['seats'][number]) {
  return !info.own.some((unit) => distance(unit, court) <= parleyRules.share.radius);
}
export function assessOffer(info: Senses, terms: Terms, style?: Style) {
  const yes = (reason: string) => ({ accept: true, reason });
  const no = (reason: string) => ({ accept: false, reason });
  const broken = info.parley![other(info.side)].broken;
  const prices = rates(info);
  if (terms.kind === 'trade') {
    const { give, get } = terms;
    if (info.realm[get.resource]! < get.amount)
      return no(`I cannot spare ${get.amount} ${get.resource}.`);
    if (info.realm[give.resource]! + give.amount > capacity(info.realm, give.resource))
      return no(`I have no room for ${give.resource}.`);
    const price = get.amount * prices[get.resource] * (style ? 1 : policy.margin);
    const missing = Math.ceil(
      price / prices[give.resource] - give.amount - Number.EPSILON * parleyRules.maximum,
    );
    if (missing > 0)
      return no(`Your offer is ${missing} ${give.resource} short at today’s prices.`);
    if (!style && !needs(info, give.resource)) return no(`I have enough ${give.resource}.`);
    return yes(`I can use the ${give.resource}, and the price is fair.`);
  }
  if (terms.kind === 'share') {
    const mine = info.seats.find((seat) => seat.id === terms.yours)!;
    const yours = info.seats.find((seat) => seat.id === terms.mine)!;
    if (style && broken) return no('You broke our last agreement. I will not split the courts.');
    if (!clearRing(info, yours)) return no(`My squads are still at ${yours.name}.`);
    if (leaning(mine, info.side) <= 0) return no(`I do not lead at ${mine.name}.`);
    if (leaning(yours, info.side) >= 0) return no(`I will not give up ${yours.name}.`);
    return yes(`I lead at ${mine.name}. You can keep ${yours.name}.`);
  }
  const edge = fightBalance(info);
  const value = terms.payment ? terms.payment.amount * prices[terms.payment.resource] : 0;
  if (!value && info.appeals?.some((call) => call.need === 'avenge'))
    return no('A court wants its village avenged. I need the road open.');
  const price = Math.ceil(
    ((policy.peace + Math.max(0, edge) * policy.advantage) * terms.duration) /
      parleyRules.truce.durations[0],
  );
  if (broken && value < price * policy.double)
    return no(`You broke terms. I want double: ${price * policy.double} gold in value.`);
  if (edge < 0) return yes('My squads are losing ground. I need time to regroup.');
  if (
    info.tick >= 3 * span(info) - span(info) - policy.winterWarning &&
    info.tick < 3 * span(info) - span(info) &&
    needs(info, 'food')
  )
    return yes('Winter is coming and my food is low.');
  if (value >= price) return yes('Your payment is worth more than another fight.');
  if (style && style !== 'raider' && style !== 'marshal' && edge <= 0)
    return yes('I need time to secure my courts.');
  return no(
    edge > 0
      ? 'Not while my squads are winning the fight.'
      : `I would need ${price} gold in value to stop fighting.`,
  );
}

export function replyToOffer(year: Year, side: Side, book: Memory) {
  if (year.ashen?.offer?.side === other(side) && !year.winner)
    issue(year, side, {
      type: 'ashen',
      action: ashTruce(senses(year, side)) ? 'accept' : 'decline',
    });
  const offer = year.parley?.open.find((item) => item.side !== side);
  if (!offer || year.winner) return;
  const answer = assessOffer(senses(year, side), offer.terms, book.style);
  const error = issue(year, side, { type: 'answer', offer: offer.id, ...answer });
  if (error) issue(year, side, { type: 'answer', offer: offer.id, accept: false, reason: error });
}

export function propose(info: Senses, book: Memory): Terms | undefined {
  const { tick, side, parley, seats, realm } = info;
  if (!parley || parley.open.length) return;
  const interval = book.style ? policy.personaInterval : loyaltyRules.policy.interval;
  const next = parley[side].next;
  if (
    tick <
    (next
      ? next - parleyRules.cooldown + interval
      : book.style
        ? policy.personaFirst
        : policy.first)
  )
    return;
  const trusted = !parley[other(side)].broken;
  if (
    !parley.truce &&
    !info.appeals?.some((call) => call.need === 'avenge') &&
    trusted &&
    book.lastOffer !== 'truce' &&
    fightBalance(info) < -loyaltyRules.policy.deficit &&
    tick + parleyRules.truce.durations[0] <= 3 * span(info)
  )
    return { kind: 'truce', duration: parleyRules.truce.durations[0] };
  const leads = seats
    .filter((seat) => leaning(seat, side) > 0)
    .sort((left, right) => leaning(right, side) - leaning(left, side));
  const trails = seats
    .filter((seat) => leaning(seat, side) < 0 && clearRing(info, seat))
    .sort((left, right) => leaning(left, side) - leaning(right, side));
  const split =
    !parley.share &&
    !info.appeals?.some((call) => call.need === 'avenge') &&
    book.lastOffer !== 'share' &&
    trusted &&
    tick + parleyRules.share.duration <= 3 * span(info) &&
    leads.length &&
    trails.length;
  const share = (): Terms => ({ kind: 'share', mine: leads[0].id, yours: trails[0].id });
  if (split && (book.lastOffer === 'trade' || book.style === 'envoy')) return share();
  const surplus = (key: Resource) => realm[key]! - policy.need[key];
  const sorted = [...resources].sort((left, right) => surplus(left) - surplus(right));
  const get = sorted[0],
    give = sorted.at(-1)!;
  if (
    needs(info, get) &&
    surplus(give) >= policy.surplus &&
    (book.style || (surplus(give) >= policy.give && rates(info)[give] <= rates(info)[get]))
  ) {
    const amount =
      book.style === 'raider' || book.style === 'marshal' ? policy.request : policy.give;
    return {
      kind: 'trade',
      give: { resource: give, amount },
      get: { resource: get, amount: policy.request },
    };
  }
  if (split) return share();
}

export function decisionDue(year: Year, side: Side) {
  if (side === 'enemy' && year.pace === 'Patient')
    return !waitingToMarch(year, side) && year.tick % patient.interval === 0;
  return year.tick % (year.household && side === 'enemy' ? 30 : 15) === 0;
}

function waitingToMarch(year: Year, side: Side) {
  return side === 'enemy' && year.pace === 'Patient' && year.tick < patient.start;
}

function field(year: Year, side: Side, order: Extract<YearOrder, { type: 'field' }>) {
  if (waitingToMarch(year, side)) return 'Veyra is still mustering.';
  if (year.parley?.share) order.avoidRing = true;
  if (
    order.stance === 'press' &&
    year.ashen?.peace &&
    (order.pos
      ? sanctuary(year, order.pos)
      : year.units.some((unit) => order.ids.includes(unit.id) && sanctuary(year, unit)))
  )
    order.stance = 'hold';
  if (year.villages && order.stance === 'press' && crossesCareful(year, side, order.ids))
    order.stance = 'hold';
  return issue(year, side, order);
}

function leadCaptains(year: Year, side: Side, book: Memory) {
  const { tick } = year;
  const { reward, policy, proud } = loyaltyRules;
  swayRival(year, side, book);
  const leaders = year.realms[side].captains!;
  const worried = leaders
    .map((leader, army) => ({ leader, army }))
    .filter(
      ({ leader }) =>
        !leader.away &&
        !leader.fighting &&
        leader.loyalty <= policy.rewardAt &&
        leader.rewardAt <= tick &&
        leader.asideUntil <= tick,
    )
    .sort((left, right) => left.leader.loyalty - right.leader.loyalty)[0];
  if (worried && year.realms[side].gold >= reward.gold / (year.heroes?.half[side] ? 2 : 1)) {
    const passed = leaders[proud];
    const army =
      !passed.away &&
      passed.overlooked &&
      passed.rewardAt <= tick &&
      passed.loyalty < loyaltyRules.max &&
      passed.asideUntil <= tick
        ? proud
        : worried.army;
    issue(year, side, { type: 'reward', army });
  }
}

function swayRival(year: Year, side: Side, book: Memory) {
  const { gold, word } = loyaltyRules.sway;
  const realm = year.realms[side];
  const canTrade = realm.keep!.built.includes('market') && realm.keep!.tradeAt <= year.tick;
  if (
    (!canTrade && realm.gold < gold) ||
    realm.word < word ||
    year.tick + loyaltyRules.delay >= 3 * span(year)
  )
    return;
  const view = eyes(year, side);
  const target = year.units
    .filter((unit) => {
      if (unit.side === side || !seen(view, unit)) return false;
      const captain = visibleCaptain(year, unit.side, unit.army);
      return captain.mood === 'wavering' && !captain.aside && !captain.absent;
    })
    .sort((left, right) => right.hp - left.hp)[0];
  if (!target) return;
  if (realm.gold < gold && canTrade) {
    const give = resources
      .filter((resource) => resource !== 'gold' && realm[resource]! >= policy.need[resource] + lot)
      .sort((left, right) => year.prices![right] - year.prices![left])[0];
    if (give) issue(year, side, { type: 'trade', give, get: 'gold' });
  }
  if (realm.gold < gold) return;
  book.swayAttempts = (book.swayAttempts ?? 0) + 1;
  issue(year, side, { type: 'sway', army: target.army });
}

function protectArmies(year: Year, info: Senses, book: Memory) {
  const { side, own, tick } = info;
  for (const { id, holder, used } of info.relics?.items ?? []) {
    if (
      (id !== 'horn' && id !== 'veil') ||
      holder?.side !== side ||
      used === Math.floor(tick / span(year))
    )
      continue;
    if (
      own.some(
        (unit) =>
          carries(holder, unit) &&
          (tick - unit.hit < 8 || info.foes.some((foe) => distance(unit, foe) < 14)),
      )
    )
      issue(year, side, { type: 'relic', use: id });
  }
  const { bold, policy } = loyaltyRules;
  const wagon = info.world?.wagon;
  if (
    wagon &&
    (info.realm.word < loyaltyRules.sway.word + parleyRules.plunder.word ||
      info.seats.some(
        (seat) =>
          seat.oath === side && (seat.id === wagon.route.place || seat.id === wagon.route.to),
      ))
  )
    for (const unit of own) {
      if (
        unit.stance === 'press' &&
        book.routes[unit.id] !== 'wagon:loot' &&
        distance(unit, wagon) <= parleyRules.plunder.range
      ) {
        field(year, side, { type: 'field', ids: [unit.id], stance: 'hold', pos: point(unit.goal) });
      }
    }
  for (const [army, leader] of info.realm.captains!.entries()) {
    if (unavailable(leader, tick)) continue;
    const group = own.filter((unit) => unit.army === army);
    const hurt = group.filter((unit) => unit.hp < policy.wounded);
    const danger =
      fieldXP(leader) < lord &&
      group.length > 1 &&
      hurt.length &&
      leader.shocks.length + hurt.length >=
        (leader.shocks.length + group.length) * loyaltyRules.half;
    if (
      danger ||
      (leader.temper === bold && leader.holding >= policy.boldWarning && !info.parley?.truce)
    ) {
      const ids = group.map((unit) => unit.id);
      field(year, side, { type: 'field', ids, stance: danger ? 'back' : 'press' });
      if (danger && leader.temper === loyaltyRules.proud && !info.trained)
        field(year, side, { type: 'field', ids, stance: 'back' });
      for (const id of ids) delete book.routes[id];
    }
  }
}

export function execute(year: Year, side: Side, plan: YearPlan) {
  if (
    plan.start.fact !== 'now' ||
    plan.until.fact !== 'done' ||
    plan.who !== 'everyone' ||
    plan.after
  )
    return 'Unsupported plan.';
  if (plan.do === 'recruit' && plan.kind)
    return issue(year, side, {
      type: 'raise',
      kind: plan.kind,
      army: plan.army,
      ...(year.villages && plan.place && { place: plan.place }),
    });
  if (plan.do === 'improve' && plan.place)
    return issue(year, side, { type: 'build', place: plan.place, work: 'improve' });
  if ((plan.do === 'promise' || plan.do === 'pay') && plan.place && plan.deal)
    return issue(year, side, {
      type: 'court',
      place: plan.place,
      deal: plan.deal,
      ...(plan.call === undefined ? {} : { call: plan.call }),
    });
  if (plan.do !== 'hold' && plan.do !== 'move' && plan.do !== 'attack') return 'Unsupported plan.';
  if (!plan.ids || !plan.pos) return 'Missing destination.';
  return field(year, side, {
    type: 'field',
    ids: plan.ids,
    pos: plan.pos,
    stance:
      plan.do === 'move' ? 'back' : plan.do === 'hold' || year.parley?.truce ? 'hold' : 'press',
  });
}
function gatherIntelligence(year: Year, side: Side, book: Memory) {
  const { tick } = year;
  const { policy, scout } = spyRules;
  const realm = year.realms[side];
  if (
    tick >= (book.scoutAt ?? policy.firstScout) &&
    tick + spyRules.travel < 3 * span(year) &&
    realm.gold >= scout.gold + policy.reserve &&
    !year.units.some((unit) => unit.side === side && unit.kind === 'scout')
  ) {
    const army = realm.captains!.findIndex((leader) => !unavailable(leader, tick));
    if (army >= 0 && !issue(year, side, { type: 'raise', army, kind: 'scout' }))
      book.scoutAt = tick + policy.scoutInterval;
  }
  if (
    tick < (book.spyAt ?? policy.firstSpy) ||
    tick + spyRules.travel >= 3 * span(year) ||
    realm.gold < spyRules.gold + policy.reserve ||
    year.intelligence![side].spy
  )
    return;
  const court = year.seats.find((seat) => seat.oath !== side && seat.guard === 'neutral');
  const target = book.lastTarget === 'keep' && court ? court.id : 'keep';
  if (!issue(year, side, { type: 'spy', target })) {
    book.lastTarget = target;
    book.spyAt = tick + policy.spyInterval;
  }
}
// houses: Veyra and every bot style use traits, feuds, banners, pacts and rare assassins
// siege: Veyra and every bot style build walls, defend the gate, sally, camp, ladders and terms
function playSiege(year: Year, side: Side, book: Memory) {
  const info = senses(year, side);
  const siege = info.siege;
  if (!siege || !info.realm.keep) return;
  const rival = other(side);
  const home = keeps[side];
  const target = keeps[rival];
  const fort = siege.home;
  const enemyFort = siege.rival;

  if (siege.offer?.side === rival && !siege.peace) {
    const pay = siege.offer.pay;
    const accept =
      (pay.kind === 'gold' && info.realm.gold >= 30) ||
      (pay.kind === 'village' &&
        (info.villages?.filter((site) => site.owner === side).length ?? 0) >= 3) ||
      (pay.kind === 'oath' && info.seats.filter((seat) => seat.oath === side).length >= 2);
    if (accept || info.home < 280 || enemyFort.camp)
      issue(year, side, { type: 'siege', action: accept ? 'accept' : 'decline' });
  }

  if (
    fort.camp &&
    !siege.offer &&
    !siege.peace &&
    info.parley &&
    info.parley[side].next <= info.tick &&
    (info.home < 360 || fort.gate.hp < fort.gate.max * 0.55)
  ) {
    const village = info.villages?.find(
      (site) => site.owner === side && site.burnedUntil <= info.tick,
    );
    const court = info.seats.find((seat) => seat.oath === side);
    const pay =
      info.realm.gold >= siegeRules.termsGold
        ? ({ kind: 'gold', amount: siegeRules.termsGold } as const)
        : village
          ? ({ kind: 'village', id: village.id } as const)
          : court
            ? ({ kind: 'oath', court: court.id } as const)
            : null;
    if (pay) issue(year, side, { type: 'siege', action: 'offer', pay });
  }

  const ramsAtGate = info.foes.filter(
    (foe) => foe.kind === 'ram' && distance(foe, fort.gate) <= 10,
  );
  if (
    ramsAtGate.length &&
    fort.gate.hp > 0 &&
    fort.sallyUntil <= info.tick &&
    fort.gate.openUntil <= info.tick &&
    info.own.some((unit) => unit.kind !== 'ram' && distance(unit, home) < 16)
  )
    issue(year, side, { type: 'siege', action: 'sally' });

  for (const tower of fort.towers) {
    if (tower.hp > 0 || tower.rebuild !== null) continue;
    if (
      info.foes.some((foe) => distance(foe, tower) <= siegeRules.campReach) ||
      (info.realm.timber ?? 0) < siegeRules.rebuildTimber ||
      (info.realm.stone ?? 0) < siegeRules.rebuildStone
    )
      continue;
    issue(year, side, { type: 'siege', action: 'rebuild', tower: tower.id });
    break;
  }

  // Hold a camp: keep a small watch near the rival keep while engines advance
  if (
    book.aim === 'keep' &&
    !enemyFort.camp &&
    !siege.peace &&
    info.own.some(
      (unit) => unit.kind === 'ram' || distance(unit, target) < siegeRules.campReach + 4,
    )
  ) {
    const watch = info.own
      .filter(
        (unit) =>
          unit.kind !== 'ram' &&
          !siege.ladders.some((ladder) => ladder.id === unit.id && !ladder.climbed) &&
          !unavailable(info.realm.captains![unit.army], info.tick),
      )
      .sort((left, right) => distance(left, target) - distance(right, target))
      .slice(0, 2);
    if (watch.length)
      issue(year, side, {
        type: 'field',
        ids: watch.map((unit) => unit.id),
        stance: 'hold',
        pos: {
          x: target.x + (side === 'player' ? -9 : 9),
          z: target.z + (side === 'player' ? 4 : -4),
        },
      });
  }

  if (fort.sallyUntil > info.tick) {
    const sorties = info.own
      .filter(
        (unit) =>
          unit.kind !== 'ram' &&
          distance(unit, home) < 18 &&
          !unavailable(info.realm.captains![unit.army], info.tick),
      )
      .slice(0, 4);
    if (sorties.length) {
      const aim =
        ramsAtGate[0] ??
        info.foes.sort((left, right) => distance(left, home) - distance(right, home))[0];
      if (aim)
        issue(year, side, {
          type: 'field',
          ids: sorties.map((unit) => unit.id),
          stance: 'press',
          pos: point(aim),
        });
    }
  }
}

function playHouses(year: Year, side: Side, book: Memory) {
  if (!year.houses || year.tick < span(year)) return;
  const info = senses(year, side);
  const { houses } = info;
  if (!houses) return;
  const realm = year.realms[side];
  const feud = houses.feud;
  if (feud && !feud.helpers[side] && year.tick >= feud.announce && year.tick < feud.end) {
    const pick = [feud.a, feud.b]
      .map((place) => ({
        place,
        score:
          leaning(
            year.seats.find((seat) => seat.id === place)!,
            side,
          ) + effectOf(year.houses!.courts[place].traits).feud,
      }))
      .sort((left, right) => right.score - left.score)[0];
    if (pick && pick.score >= houseRules.policy.feudJoin)
      issue(year, side, { type: 'court', place: pick.place, deal: 'join_feud' });
  }
  const sworn = year.seats
    .filter((seat) => seat.oath === side)
    .sort(
      (left, right) =>
        leaning(right, side) - leaning(left, side) ||
        year.houses!.courts[right.id].bannersReady - year.houses!.courts[left.id].bannersReady,
    );
  for (const seat of sworn) {
    const court = houses.courts[seat.id];
    if (
      court &&
      !court.mourning &&
      court.bannersReady <= 0 &&
      leaning(seat, side) >= houseRules.policy.bannersFavor &&
      year.units.some((unit) => unit.side === side) &&
      year.units.filter((unit) => unit.side === side).length < 12
    ) {
      if (!issue(year, side, { type: 'court', place: seat.id, deal: 'call_banners' })) break;
    }
  }
  if (!houses.pacts[side]) {
    const match = year.seats
      .filter(
        (seat) =>
          leaning(seat, side) >= houseRules.policy.pactFavor &&
          !underPact(year, seat, other(side)) &&
          !houses.courts[seat.id].married[side] &&
          !houses.courts[seat.id].mourning,
      )
      .sort((left, right) => leaning(right, side) - leaning(left, side))[0];
    if (match) {
      const need = effectOf(year.houses.courts[match.id].traits);
      if (realm.word >= need.pactWord && realm.gold >= need.pactGold + 40)
        issue(year, side, { type: 'court', place: match.id, deal: 'marriage' });
    }
  }
  const decisive = year.seats
    .filter((seat) => {
      if (seat.oath === side || houses.courts[seat.id].mourning) return false;
      const margin = Math.abs(count(year.seats, side) - count(year.seats, other(side)));
      return (
        margin <= houseRules.policy.assassinMargin &&
        (leaning(seat, other(side)) >= 6 || seat.oath === other(side))
      );
    })
    .sort((left, right) => leaning(right, other(side)) - leaning(left, other(side)))[0];
  if (
    decisive &&
    !year.houses.assassin &&
    realm.gold >= houseRules.assassin.gold + 40 &&
    (book.style === 'raider' || book.style === 'envoy' || !book.style) &&
    year.tick > span(year) &&
    (year.seed + year.tick + (side === 'player' ? 3 : 7)) % 100 <
      houseRules.policy.assassinRare * 100
  )
    issue(year, side, { type: 'court', place: decisive.id, deal: 'assassinate' });
}

// Heroes: both paces and all five styles use the same visible banners and public terms.
function answerHeroes(year: Year, side: Side) {
  const { challenges, offer } = year.heroes!;
  if (offer?.by === other(side))
    issue(year, side, { type: 'hero', action: 'agree', army: offer.army });
  for (const match of challenges) {
    if (match.ring || match.by === side) continue;
    const army = match.armies[side];
    const action = match.chance <= 50 ? 'accept' : 'refuse';
    issue(year, side, { type: 'hero', action, army });
  }
}

function leadHeroes(year: Year, info: Senses, book: Memory) {
  const { realm, side, own, tick, foes } = info;
  const { prisoners, offer, used } = info.heroes!;
  const gate = keeps[other(side)];
  for (const [army, leader] of realm.captains!.entries()) {
    const { away } = leader;
    const group = own.filter((unit) => unit.army === army);
    if (away?.kind === 'captive') {
      if (offer || away.rescue) continue;
      if (prisoners.length) {
        issue(year, side, { type: 'hero', action: 'exchange', army, rival: prisoners[0].army });
      } else if (realm.gold >= away.price && 3 * span(year) - tick > 30) {
        issue(year, side, { type: 'hero', action: 'pay', army });
      } else if (3 * span(year) - tick > heroRules.rescue) {
        const rescue = own
          .filter((unit) => unit.hp >= 45 && !unavailable(realm.captains![unit.army], tick))
          .sort((left, right) => distance(left, gate) - distance(right, gate))
          .slice(0, 2);
        for (const unit of rescue) delete book.routes[unit.id];
        if (rescue.length)
          field(year, side, {
            type: 'field',
            ids: rescue.map((unit) => unit.id),
            stance: 'hold',
            pos: gate,
          });
      }
      continue;
    }
    if (away?.kind === 'wounded' && away.until - tick > 60 && group.length && realm.gold >= 60)
      issue(year, side, { type: 'hero', action: 'heal', army });
    const standard = group.find((unit) => unit.id === leader.banner);
    if (!standard || unavailable(leader, tick)) continue;
    if (standard.hp < 55) {
      const safer = group
        .filter((unit) => unit.kind !== 'scout' && unit.hp > standard.hp + 20)
        .sort((left, right) => right.hp - left.hp)[0];
      if (safer && !leader.moving)
        issue(year, side, { type: 'hero', action: 'move', army, id: safer.id });
      if (standard.hp < 35 && standard.stance !== 'back') {
        const retreat = () =>
          field(year, side, { type: 'field', ids: [standard.id], stance: 'back' });
        retreat();
        if (leader.temper === 2 && !info.trained) retreat();
        delete book.routes[standard.id];
      }
      continue;
    }
    for (const foe of foes) {
      const rival = foe.captain;
      if (
        !rival?.banner ||
        rival.banner.marching ||
        rival.banner.busy ||
        rival.aside ||
        rival.fleeing ||
        distance(foe, standard) > heroRules.reach ||
        duelChance(leader, rival.banner) < 50 ||
        used[pairKey(side, army, rival.army)] === Math.floor(tick / span(year))
      )
        continue;
      if (!issue(year, side, { type: 'hero', action: 'challenge', army, rival: rival.army })) break;
    }
  }
  for (const prisoner of prisoners)
    if (
      prisoner.price === heroRules.ransom.Lord &&
      prisoner.rescue >= 15 &&
      info.home < 60 &&
      !offer
    )
      issue(year, side, { type: 'hero', action: 'execute', army: prisoner.army });
}

// Land: steer individual squads without changing their captain's campaign goal.
function landOrders(year: Year, info: Senses, book: Memory) {
  const { land, side, tick, own, foes } = info;
  if (!land || tick < span(year)) return;
  const ready = own.filter(
    (unit) => !unit.pending && !unavailable(info.realm.captains![unit.army], tick),
  );
  const home = Math.sign(keeps[side].x);
  const send = (unit: Senses['own'][number], via: Pos, seconds = 15) => {
    if (field(year, side, { type: 'field', ids: [unit.id], stance: 'hold', pos: via })) return;
    const detours = (book.detours ??= {});
    const old = detours[unit.id];
    const prior = old && distance(old.via, unit.goal) < 0.1 ? old : unit;
    detours[unit.id] = { via, goal: prior.goal, stance: prior.stance, until: tick + seconds };
  };
  if (tick >= 2 * span(year)) {
    if (land.crack) {
      for (const unit of ready)
        if (inBreak(unit, land.crack.z) || inBreak(unit.goal, land.crack.z))
          send(unit, { x: (Math.sign(unit.x) || home) * 4, z: unit.z });
      return;
    }
    const lure = foes.some((foe) => Math.abs(foe.x) <= 12 && Math.abs(foe.z) <= 10);
    const disputed = Math.abs(count(info.seats, side) - count(info.seats, other(side))) <= 2;
    const guard = disputed && tick < 2 * span(year) + 210;
    const post = { x: home * 2.3, z: home * 2.65 };
    const screen =
      (guard || lure) && !info.parley?.truce
        ? ready
            .filter(
              (unit) => unit.hp > 35 && unit.kind !== 'ram' && (guard || distance(unit, post) < 24),
            )
            .sort((left, right) => distance(left, post) - distance(right, post))
            .slice(0, 3)
        : [];
    for (const [index, unit] of screen.entries())
      send(unit, { x: post.x, z: post.z + (index - 1) * 0.3 }, 30);
    const crossings: number[] = screen.map(() => 0);
    for (const unit of ready) {
      if (screen.includes(unit) || (unit.x * unit.goal.x > 0 && !onIce(unit.goal) && !onIce(unit)))
        continue;
      const depth = onIce(unit)
        ? unit.z
        : onIce(unit.goal)
          ? unit.goal.z
          : unit.z + (unit.goal.z - unit.z) * (unit.x / (unit.x - unit.goal.x) || 0);
      if (crossings.filter((value) => Math.abs(depth - value) <= landRules.span).length >= 3)
        send(unit, { x: (Math.sign(unit.x) || home) * 4, z: unit.z }, 10);
      else crossings.push(depth);
    }
    return;
  }
  const flood = land.floods.find((window) => window.start - tick <= 30 && tick < window.end);
  for (const unit of ready) {
    if (
      flood &&
      (onIce(unit) || onIce(unit.goal) || (unit.x * unit.goal.x < 0 && Math.abs(unit.x) < 18))
    ) {
      const crossing = info.bridge ? -info.bridge.crossing : unit.z + unit.goal.z < 0 ? -14 : 14;
      send(unit, { x: (Math.sign(unit.x) || home) * 3, z: onIce(unit) ? unit.z : crossing });
      continue;
    }
    for (const [index, wood] of woods.entries()) {
      const fire = land.fires[index];
      const gap = distance(unit, wood);
      if (gap > 18) continue;
      if (
        !fire &&
        unit.kind === 'kiln' &&
        !info.parley?.truce &&
        !inRain(info.world?.rain, wood, tick) &&
        [...foes, ...info.marks.filter((mark) => tick - mark.tick <= 30)].some(
          (target) => distance(target, wood) < 6,
        )
      ) {
        if (onEdge(unit, wood)) issue(year, side, { type: 'ignite', id: unit.id, wood: index });
        else {
          const bearing = Math.atan2(unit.z - wood.z, unit.x - wood.x);
          send(unit, { x: wood.x + 6 * Math.cos(bearing), z: wood.z + 6 * Math.sin(bearing) });
        }
        break;
      }
      const next = info.world?.next;
      const warning = next?.kind === 'lightning' && next.place === index && next.announce <= tick;
      if (!fire && !warning) continue;
      const via = distance(wood, unit.goal);
      const direct = distance(unit, unit.goal);
      if (fire?.ash) {
        if (gap > 6 && via > 6 && gap + via - direct < 2) send(unit, point(wood), 25);
      } else if (gap < 7 || gap + via - direct < 6) {
        const angle = Math.atan2(unit.z - wood.z, unit.x - wood.x);
        const turn = Math.sin(Math.atan2(unit.goal.z - wood.z, unit.goal.x - wood.x) - angle);
        const bend = angle + (gap < 7 ? 0 : Math.sign(turn || home) * 1.1);
        send(unit, { x: wood.x + 9 * Math.cos(bend), z: wood.z + 9 * Math.sin(bend) });
      }
    }
  }
}

function landAlarm(year: Year, side: Side, book: Memory) {
  const land = year.land!;
  const cracking = land.crack && year.tick < land.crack.start ? land.crack : null;
  const rising = land.floods.some(
    (window) => window.start > year.tick && window.start - year.tick <= 10,
  );
  const burning = land.fires.some((fire) => fire && !fire.ash);
  if (!cracking && !rising && !burning && !book.detours) return;
  const share = year.parley?.share;
  const ring = share && year.seats.find((seat) => seat.id === share.courts[other(side)]);
  for (const unit of year.units) {
    if (unit.side !== side || unit.pending) continue;
    const path = book.detours?.[unit.id];
    const wood =
      burning &&
      woods.find(
        (site, index) => land.fires[index] && !land.fires[index]!.ash && distance(unit, site) < 6,
      );
    const approaching = Math.abs(unit.x) <= 5 && (unit.x * unit.goal.x <= 0 || onIce(unit.goal));
    if (wood) {
      const angle = Math.atan2(unit.z - wood.z, unit.x - wood.x);
      let pos = { x: wood.x + 8 * Math.cos(angle), z: wood.z + 8 * Math.sin(angle) };
      if (ring && distance(unit, ring) < parleyRules.share.radius + 8) {
        const outward = Math.atan2(unit.z - ring.z, unit.x - ring.x);
        if (Math.cos(angle - outward) < 0) {
          const tangent = outward + ((Math.sin(angle - outward) < 0 ? -1 : 1) * Math.PI) / 2;
          pos = { x: unit.x + 8 * Math.cos(tangent), z: unit.z + 8 * Math.sin(tangent) };
        }
      }
      if (unit.stance === 'hold' && distance(unit.goal, pos) < 0.1) continue;
      field(year, side, { type: 'field', ids: [unit.id], stance: 'hold', pos });
      delete book.routes[unit.id];
    } else if (
      (cracking &&
        (inBreak(unit, cracking.z) || (approaching && Math.abs(unit.z - cracking.z) < 5))) ||
      (rising && (onIce(unit) || (approaching && onIce({ x: 0, z: unit.z }))))
    ) {
      if (
        unit.stance === 'hold' &&
        unit.x * unit.goal.x > 0 &&
        Math.abs(unit.goal.x) >= 2.5 &&
        Math.abs(unit.goal.z - unit.z) < 0.1
      )
        continue;
      const pos = { x: (Math.sign(unit.x) || Math.sign(keeps[side].x)) * 4, z: unit.z };
      field(year, side, { type: 'field', ids: [unit.id], stance: 'hold', pos });
      delete book.routes[unit.id];
    } else if (path && distance(unit.goal, path.via) < 0.1) {
      if (year.tick < path.until && (year.tick >= 2 * span(year) || distance(unit, path.via) > 0.1))
        continue;
      field(year, side, { type: 'field', ids: [unit.id], stance: path.stance, pos: path.goal });
    }
    if (path) delete book.detours![unit.id];
  }
}

function scaleWall(year: Year, side: Side) {
  const siege = year.siege!;
  const target = keeps[other(side)];
  const fort = siege.forts[other(side)];
  const realm = year.realms[side];
  if (siege.peace || !fort.gate.hp || !realm.keep!.built.includes('siegeYard')) return;
  const levies = year.units
    .filter(
      (unit) =>
        unit.side === side &&
        unit.kind === 'levy' &&
        distance(unit, target) <= wallApproach.reach &&
        !siege.ladders[unit.id]?.climbed &&
        !unavailable(realm.captains![unit.army], year.tick),
    )
    .sort((left, right) => distance(left, target) - distance(right, target));
  let slots = siegeRules.ladderCap - fort.ladders;
  for (const unit of levies) {
    const ladder = siege.ladders[unit.id];
    if (!ladder?.seconds && (!slots || unit.hp < wallApproach.health)) continue;
    if (!ladder && realm.timber! < siegeRules.ladderTimber) continue;
    if (field(year, side, { type: 'field', ids: [unit.id], stance: 'hold', pos: point(fort.gate) }))
      continue;
    if (!ladder) issue(year, side, { type: 'siege', action: 'ladder', id: unit.id });
    if (!ladder?.seconds) slots--;
  }
}

export function resolveTurn(year: Year, side: Side, plans: YearPlan[], book: Memory) {
  const start = year.journal.length;
  if (year.heroes) answerHeroes(year, side);
  if (year.villages) leadCaptains(year, side, book);
  if (year.intelligence) gatherIntelligence(year, side, book);
  // houses
  playHouses(year, side, book);
  // siege
  playSiege(year, side, book);
  for (const plan of plans) execute(year, side, plan);
  if (
    year.journal.length === start &&
    plans.some((plan) => plan.deal === 'answer' || plan.deal === 'aid')
  ) {
    const updated = senses(year, side);
    const revised = think(updated, { ...book });
    for (const plan of revised) execute(year, side, plan);
  }
  if (year.prices) {
    const info = senses(year, side);
    protectArmies(year, info, book);
    if (info.heroes) leadHeroes(year, info, book);
    if (ashTruce(info) && !info.ashen?.offer) issue(year, side, { type: 'ashen', action: 'offer' });
    const terms = propose(info, book);
    if (terms && !issue(year, side, { type: 'parley', terms })) book.lastOffer = terms.kind;
    manageKeep(year, info, book);
    if (year.journal.length === start) {
      const target = keeps[other(side)];
      const scout = info.own
        .filter(
          (unit) =>
            unit.hp >= 35 &&
            distance(unit.goal, target) > 1 &&
            !unavailable(info.realm.captains![unit.army], info.tick),
        )
        .sort((left, right) => distance(left, target) - distance(right, target))[0];
      if (scout) {
        field(year, side, { type: 'field', ids: [scout.id], stance: 'hold', pos: target });
        delete book.routes[scout.id];
      } else if (info.world && info.realm.food >= 120) {
        const needy = info.seats
          .filter((seat) => seat.oath !== side && leaning(seat, side) < 16)
          .sort(
            (left, right) => Math.abs(4 - leaning(left, side)) - Math.abs(4 - leaning(right, side)),
          )[0];
        if (needy) issue(year, side, { type: 'court', place: needy.id, deal: 'relief' });
      }
      if (year.journal.length === start) {
        const hurt = info.own.find(
          (unit) => unit.hp < 35 && !unavailable(info.realm.captains![unit.army], info.tick),
        );
        if (hurt) field(year, side, { type: 'field', ids: [hurt.id], stance: 'back' });
      }
    }
  }
  if (year.land && year.tick >= span(year)) landOrders(year, senses(year, side), book);
  if (year.siege) scaleWall(year, side);
  if (side === 'enemy' && book.guess) speak(year.news, book.guess);
}
export function playTurn(year: Year, side: Side, book: Memory) {
  if ((year.household || year.pace === 'Patient') && !decisionDue(year, side)) return;
  if (year.parley) replyToOffer(year, side, book);
  resolveTurn(year, side, think(senses(year, side), book), book);
}

export function answerAlarm(year: Year, side: Side, book: Memory) {
  if (waitingToMarch(year, side)) return;
  if (year.heroes && !year.winner) answerHeroes(year, side);
  if (year.land && !year.winner) landAlarm(year, side, book);
  if (year.parley) replyToOffer(year, side, book);
  if (year.villages && !year.winner) {
    swayRival(year, side, book);
    const realm = year.realms[side];
    if (realm.keep!.built.includes('market') && realm.keep!.tradeAt <= year.tick) {
      const give = resources.find((key) => realm[key]! >= capacity(realm, key) - lot);
      if (give) {
        const space = (key: Resource) => capacity(realm, key) - realm[key]!;
        const get = resources
          .filter((key) => key !== give && space(key) > lot)
          .sort((left, right) => space(right) - space(left))[0];
        if (get) issue(year, side, { type: 'trade', give, get });
      }
    }
  }
  const calls = year.politics?.[side].appeals;
  if (!calls?.length || year.winner) return;
  if (!year.parley?.truce && calls.some((call) => call.need === 'avenge')) {
    for (const unit of year.units) {
      if (
        unit.side !== side ||
        unit.stance === 'press' ||
        unit.kind === 'scout' ||
        unit.kind === 'ram' ||
        unit.pending ||
        unavailable(year.realms[side].captains![unit.army], year.tick)
      )
        continue;
      const site = year.villages!.find(
        (site) => site.owner === other(side) && distance(unit, site) <= reach,
      );
      if (!site) continue;
      if (!field(year, side, { type: 'field', stance: 'press', ids: [unit.id], pos: point(site) }))
        book.routes[unit.id] = `raid:${site.id}`;
    }
  }
  const alarms = calls.filter((call) => call.opened === year.tick);
  if (!alarms.length) return;
  const info = senses(year, side);
  const { response } = politics.policy;
  const available = info.own.filter(
    (unit) =>
      unit.hp >= response.health &&
      unit.kind !== 'ram' &&
      !unavailable(info.realm.captains![unit.army], info.tick),
  );
  for (const alarm of alarms) {
    if (alarm.need === 'avenge') {
      const targets = info.villages!.filter(
        (site) =>
          site.owner === other(side) &&
          !reserved(info, site) &&
          !info.foes.some((foe) => distance(foe, site) < response.guardRadius),
      );
      const options = targets.flatMap((site) =>
        available.map((unit) => ({ site, unit, gap: distance(unit, site) })),
      );
      const assigned = new Set<string>();
      for (const { unit, site, gap } of options.sort((left, right) => left.gap - right.gap)) {
        if (gap > response.raidRange || assigned.size >= response.targets) break;
        if (assigned.has(site.id) || !available.includes(unit)) continue;
        const close = gap <= reach && !year.parley?.truce;
        field(year, side, {
          type: 'field',
          stance: close ? 'press' : 'hold',
          ids: [unit.id],
          pos: point(site),
        });
        book.routes[unit.id] = `${close ? 'raid' : 'approach'}:${site.id}`;
        available.splice(available.indexOf(unit), 1);
        assigned.add(site.id);
      }
      continue;
    }
    const site = info.villages!.find((site) => site.name === alarm.village)!;
    const closest = available
      .sort((left, right) => distance(left, site) - distance(right, site))
      .shift();
    if (!closest || distance(closest, site) > response.defendRange) continue;
    const ids = [closest.id];
    if (available[0] && distance(available[0], site) < response.backupRange)
      ids.push(available.shift()!.id);
    if (!field(year, side, { type: 'field', stance: 'hold', ids, pos: point(site) }))
      for (const id of ids) book.routes[id] = `hold:${site.id}`;
  }
}
