import { isDeepStrictEqual } from 'node:util';
// Land: check crossing restrictions and measure exposure by side.
import { flooded, inBreak, onIce } from '../src/sim/land';
import { ashRules } from '../src/sim/ashen';
import { baseTrial } from '../src/brain/trials';
// Relics: the wilds, discoveries, travel and crown victories.
import { carries, relicIds, shards, wildLimit } from '../src/sim/relics';
import { distance } from '../src/sim/data';
import {
  counterOpening,
  counterRecruit,
  courtBias,
  legacyRules,
  rememberedFavor,
  type Legacy,
} from '../src/sim/legacy';
import { captains, fieldXP, lord, rivals, traits, veteran, type Trait } from '../src/sim/captains';
import { baseKinds, maxHealth, troops } from '../src/sim/troops';
import { claimTime } from '../src/sim/holdings';
import { regions, rulers } from '../src/sim/courts';
import { newPolitics } from '../src/sim/politics';
import { parleyRules } from '../src/sim/parley';
import { loyaltyRules } from '../src/sim/loyalty';
import { spyRules } from '../src/sim/spies';
import {
  buildings,
  capacity,
  resources as stores,
  startingPrices,
  wallHealth,
} from '../src/sim/keep';
import {
  BASE_VERSION,
  keeps,
  recordYear,
  replayYear,
  SEASON,
  sides,
  THAW,
  WALL,
  type Year,
} from '../src/sim/year';

const args = process.argv.slice(2);
const pace = args.includes('--patient') ? 'Patient' : 'Fair';
const option = args.indexOf('--chain');
const chain = option < 0 ? 1 : Number(args.splice(option, 2)[1]);
const wars = Number(args[0] ?? 200);
if (!Number.isSafeInteger(wars) || wars < 1) throw Error('Give a positive number of wars.');
if (!Number.isSafeInteger(chain) || chain < 1 || wars % chain)
  throw Error('Give a chain length that divides the number of wars.');
const low = { ...startingPrices },
  high = { ...startingPrices };
const completed = buildings.map(() => 0);
const specialties = Object.keys(traits) as Trait[];
const counts = <Key extends string>(keys: Key[]) =>
  Object.fromEntries(keys.map((key) => [key, 0])) as Record<Key, number>;
const startingFavor = { player: counts(regions), enemy: counts(regions), net: counts(regions) };
const ranks = { player: { Veteran: 0, Lord: 0 }, enemy: { Veteran: 0, Lord: 0 } };
let previous: Legacy | undefined;
let freshWins = 0,
  inheritedWins = 0,
  carried = 0,
  counters = 0;
const chains = wars / chain;
const successors = wars - chains;
const raised = counts(baseKinds),
  earned = counts(specialties);
const { requests } = newPolitics();
const needs = Object.keys(requests) as (keyof typeof requests)[];
const requested = counts(needs);
let bothVeterans = 0;
let trades = 0,
  traded = 0,
  hungry30 = 0;
const totals = () => ({
  crown: 0,
  shardDistance: 0,
  raids: 0,
  burned: 0,
  cleared: 0,
  escorted: 0,
  plundered: 0,
  wet: 0,
  recruits: counts(baseKinds),
  traits: counts(specialties),
  ramDamage: 0,
  otherDamage: 0,
  veterans: 0,
  lords: 0,
  withVeteran: 0,
  withLord: 0,
  earnedLord: 0,
  lost: 0,
  tribute: counts(stores),
  sworn: counts(regions),
  held: counts(regions),
  lots: 0,
  oaths: 0,
  keep: 0,
  four: 0,
  eight: 0,
  end: 0,
  improvements: 0,
  atEight: 0,
  final: 0,
  spotted: 0,
  full: 0,
  empty: 0,
  gold: 0,
  food: 0,
  timber: 0,
  stone: 0,
});
const player = totals(),
  enemy = totals();
const results = { player, enemy };
const worldWars = { burned: 0, escorted: 0, plundered: 0, cleared: 0 };
const proposals = () => ({ truce: 0, trade: 0, share: 0 });
const offers = { player: proposals(), enemy: proposals() };
const accepted = proposals();
let bargaining = 0,
  offered = 0,
  agreed = 0;
const diplomacy = () => ({ trucesBroken: 0, broken: 0, gained: 0, lost: 0 });
const accounts = { player: diplomacy(), enemy: diplomacy() };
const resolve = () => ({
  loyalty: captains.map(() => 0),
  wavered: 0,
  rewards: 0,
  routs: 0,
  attempts: 0,
  sways: 0,
});
const morale = { player: resolve(), enemy: resolve() };
const intelligence = () => ({
  sent: 0,
  caught: 0,
  arrived: 0,
  heard: 0,
  quiet: 0,
  attacked: 0,
  built: 0,
});
const intel = { player: intelligence(), enemy: intelligence() };
let spying = 0;
let wavering = 0,
  routing = 0,
  swaying = 0;
const openings = { player: new Map<string, number>(), enemy: new Map<string, number>() };
let draws = 0,
  early = 0,
  leaders = 0,
  lost = 0,
  changes = 0,
  gap = 0,
  onTime = 0;
let two = 0,
  raided = 0,
  built = 0,
  hungry = 0,
  duration = 0,
  full = 0,
  worst = 0;
let first = 0,
  decisions = 0,
  marchSeconds = 0,
  marched = 0,
  sworn = 0,
  tooFull = 0,
  raids = 0;
// houses
let houseSuccessions = 0,
  houseFeuds = 0,
  housePacts = 0,
  houseSuccessionWars = 0,
  houseFeudWars = 0,
  housePactWars = 0;
const houseBanners = { player: 0, enemy: 0 };
const houseBannerWars = { player: 0, enemy: 0 };

// Heroes measurements
const heroes = { wound: 0, capture: 0, death: 0, duel: 0, player: 0, enemy: 0 };
// Ashen measurements
const ash = {
  player: 0,
  enemy: 0,
  both: 0,
  sealed: 0,
  blighted: 0,
  fallen: 0,
  cleansed: 0,
  truces: 0,
};
// siege
const siege = {
  camps: 0,
  campWars: 0,
  sallies: 0,
  sallyWars: 0,
  climbs: 0,
  gates: 0,
  towersLost: 0,
  towersRebuilt: 0,
  termsOffered: 0,
  termsAccepted: 0,
  termsBroken: 0,
  ladders: 0,
};
function check(year: Year) {
  const world = year.world!;
  const table = year.parley!;
  const { sites, items, crown } = year.relics!;
  const equipped = new Set<string>();
  for (const id of relicIds) {
    const { site, holder, drop } = items[id];
    if (Number(!!holder) + Number(!!drop) !== Number(sites[site].found))
      throw Error(`Missing or duplicated ${id} at ${year.seed}:${year.tick}`);
    if (!holder) continue;
    if (!year.units.some((unit) => carries(holder, unit)))
      throw Error(`Lost bearer of ${id} at ${year.seed}:${year.tick}`);
    if (shards.includes(id)) continue;
    if (equipped.has(holder.name)) throw Error(`Two relics on ${holder.name}`);
    equipped.add(holder.name);
  }
  const valid =
    year.version === BASE_VERSION &&
    sides.every((side) =>
      year.realms[side].captains!.every((leader, army) => {
        const group = year.units.filter((unit) => unit.side === side && unit.army === army);
        return leader.away || !group.length
          ? leader.banner === null
          : group.some((unit) => unit.id === leader.banner);
      }),
    ) &&
    year.ashen!.barrows.every(
      (tomb, root) =>
        tomb.seals <= 3 &&
        year.ashen!.bands.filter((band) => band.root === root).length <= ashRules.cap,
    ) &&
    year.ashen!.bands.every((band) => band.hp > 0 && band.hp <= ashRules.health) &&
    year.villages!.every(
      (site) => !year.ashen!.blight[site.id]?.fallen || site.owner === 'neutral',
    ) &&
    sides.every(
      (side) =>
        (year.tick >= 2 * SEASON && shards.every((id) => items[id].holder?.side === side)) ===
        (crown?.side === side),
    ) &&
    year.ashen!.stats.truces <= ashRules.treaties &&
    year.houses!.feudsBegun <= 2 &&
    (!crown ||
      (crown.start >= 2 * SEASON &&
        year.tick - crown.start <= 60 &&
        (year.tick - crown.start === 60) === (year.end === 'crown'))) &&
    (!table.truce || table.truce.until > year.tick) &&
    (!table.share ||
      (table.share.until > year.tick && table.share.courts.player !== table.share.courts.enemy)) &&
    table.open.every(
      (offer) => offer.expires > year.tick && offer.expires <= year.tick + parleyRules.lifetime,
    ) &&
    sides.every(
      (side) =>
        table.open.filter((offer) => offer.side === side).length <= 1 &&
        year.realms[side].word >= 0 &&
        year.realms[side].word <= parleyRules.wordCap,
    ) &&
    world.camp.units.length <= 3 &&
    (!world.returns || (!world.camp.units.length && world.returns > year.tick)) &&
    (!world.raid || (world.raid.event.end > year.tick && world.raid.party.units.length <= 2)) &&
    (!world.wagon ||
      (world.wagon.route.end > year.tick &&
        world.wagon.cart.hp > 0 &&
        world.wagon.escort.player + world.wagon.escort.enemy <=
          year.tick - world.wagon.route.start + 1)) &&
    sides.every((side) => world.stats[side].burned <= world.stats[side].raids) &&
    year.tick <= THAW &&
    year.seats.every((seat) => Number.isInteger(seat.favor) && Math.abs(seat.favor) <= 16) &&
    needs.every(
      (need) => year.politics!.requests[need].done <= year.politics!.requests[need].opened,
    ) &&
    year.villages?.length === 10 &&
    year.villages.every(
      (site) =>
        (site.level === 1 || site.level === 2) &&
        site.seconds >= 0 &&
        site.seconds < claimTime(site) &&
        site.raidSeconds >= 0 &&
        site.raidSeconds < site.raidLimit &&
        site.raidSeconds <= site.seconds &&
        (site.seconds === 0) === (site.taking === 'neutral') &&
        (site.burnedUntil <= year.tick || (site.owner === 'neutral' && !site.seconds)),
    ) &&
    year.units.every(
      (unit) =>
        unit.hp > 0 &&
        unit.hp <= maxHealth(unit.kind) &&
        Math.abs(unit.x) <= 58 &&
        Math.abs(unit.z) <= (year.relics ? wildLimit : ashRules.limit),
    ) &&
    sides.every(
      (side) =>
        year.politics![side].appeals.every((call) => call.expires > year.tick) &&
        year.realms[side].word >= 0 &&
        year.realms[side].word <= 10 &&
        year.keeps[side] >= 0 &&
        year.keeps[side] <=
          WALL + (year.realms[side].keep!.built.includes('walls') ? wallHealth : 0) &&
        year.realms[side].keep!.hungry === (year.realms[side].food === 0) &&
        new Set(year.realms[side].keep!.built).size === year.realms[side].keep!.built.length &&
        year.units.filter((unit) => unit.side === side).length <= 12 &&
        year.units.filter((unit) => unit.side === side && unit.kind === 'ram').length <=
          troops.ram.limit &&
        year.realms[side].captains!.every(
          (leader) =>
            Number.isInteger(leader.loyalty) &&
            leader.loyalty >= loyaltyRules.min &&
            leader.loyalty <= loyaltyRules.max &&
            leader.xp ===
              Math.max(
                leader.inherited,
                Object.values(leader.earned).reduce((sum, points) => sum + points, 0),
              ) &&
            !!leader.specialty === leader.xp >= veteran,
        ) &&
        stores.every((store) => {
          const amount = year.realms[side][store]!;
          return (
            amount >= 0 &&
            amount <= capacity(year.realms[side], store) &&
            Number.isFinite(year.prices![store]) &&
            year.prices![store] >= startingPrices[store] / 2 &&
            year.prices![store] <= startingPrices[store] * 2
          );
        }),
    );
  if (!valid) throw Error(`Broken invariant at seed ${year.seed}, tick ${year.tick}`);
}

// Polish: count wars, not individual squads or repeated repairs.
const polish = { fitted: 0, climbed: 0, fallen: 0, rebuilt: 0, feuds: [0, 0, 0] };
const land = { fire: 0, floods: 0, cracks: 0, battlefields: 0, lit: 0, player: 0, enemy: 0 };
let relicsFound = 0,
  shardWars = 0;
for (let position = 0; position < wars; position++) {
  const link = position % chain;
  const legacy = link ? previous : undefined;
  const index = Math.floor(position / chain) + link * chains;
  const oaths = new Set<string>();
  let burns = 0,
    fullTime = 0;
  const zero = { player: 0, enemy: 0 };
  const {
    year,
    firstOath,
    rivalDecisions,
    swayAttempts,
    changes: swings,
    gap: longest,
  } = baseTrial(
    index,
    (state) => {
      check(state);
      const terrain = state.land!;
      const crack = terrain.crack;
      if (
        state.units.some(
          (unit) =>
            (flooded(terrain, state.tick) && onIce(unit)) ||
            (crack && state.tick >= crack.start && inBreak(unit, crack.z)),
        )
      )
        throw Error(`Squad in open water at ${state.seed}:${state.tick}`);
      for (const seat of state.seats)
        if (seat.oath !== 'neutral') oaths.add(`${seat.id}:${seat.oath}`);
      let anyFull = false,
        both = true;
      for (const side of sides) {
        const tally = results[side];
        for (const shot of state.shots[side])
          if (shot.side === side && shot.keepDamage)
            tally[shot.ram ? 'ramDamage' : 'otherDamage'] += shot.keepDamage;
        const realm = state.realms[side];
        let capped = false;
        for (const store of stores)
          if (realm[store] === capacity(realm, store)) {
            tally[store]++;
            capped = true;
          }
        if (capped) {
          tally.full++;
          anyFull = true;
        }
        if (!realm.food) zero[side]++;
        if (state.tick === 480) tally.atEight += realm.keep!.built.length;
        if (state.tick === 240 || state.tick === 480 || state.winner) {
          const held = state.villages!.filter((site) => site.owner === side).length;
          if (state.tick === 240) tally.four += held;
          if (state.tick === 480) tally.eight += held;
          if (state.winner) tally.end += held;
          if (held < 2) both = false;
        }
      }
      if (anyFull) fullTime++;
      if (state.tick === 480 && both) two++;
      for (const site of state.villages!) if (site.burnedUntil === state.tick + 60) burns++;
    },
    (prices) => {
      for (const key of stores) {
        low[key] = Math.min(low[key], prices[key]);
        high[key] = Math.max(high[key], prices[key]);
      }
    },
    legacy,
    pace,
  );
  if (!year.winner || !year.end) throw Error(`Unfinished war ${index}`);
  for (const kind of ['wound', 'capture', 'death', 'duel'] as const) {
    const events = year.news.filter((item) => item.hero === kind);
    if (events.length) heroes[kind]++;
    if (kind !== 'duel') for (const item of events) heroes[item.owner!]++;
  }
  const { fires, fields, stats: hazards } = year.land!;
  if (fires.some(Boolean)) land.fire++;
  if (hazards.floods) land.floods++;
  if (hazards.cracks) land.cracks++;
  if (year.journal.some((row) => row.command.type === 'ignite')) land.lit++;
  land.battlefields += fields.length;
  for (const side of sides) land[side] += hazards.damage[side];
  const { stats: ashStats, barrows } = year.ashen!;
  for (const side of sides) ash[side] += Number(ashStats.fought[side]);
  ash.both += Number(ashStats.fought.player && ashStats.fought.enemy);
  ash.sealed += Number(barrows.some((tomb) => tomb.seals));
  for (const key of ['blighted', 'fallen', 'cleansed', 'truces'] as const)
    ash[key] += ashStats[key];
  const { items, sites } = year.relics!;
  const discovered = relicIds.filter((id) => sites[items[id].site].found);
  relicsFound += discovered.filter((id) => !shards.includes(id)).length;
  if (discovered.some((id) => shards.includes(id))) shardWars++;
  for (const side of sides)
    for (const id of shards)
      results[side].shardDistance += distance(keeps[side], sites[items[id].site]) / 3;
  if (legacy) {
    for (const id of regions) startingFavor.net[id] += courtBias(legacy.courts[id]);
    if (year.winner === 'enemy') inheritedWins++;
    const counter = counterOpening(legacy.opening);
    const recruit = counterRecruit(legacy.opening);
    if (
      counter ||
      legacy.ruins.length ||
      regions.some((id) => courtBias(legacy.courts[id])) ||
      sides.some((side) =>
        legacy.captains[side].some(
          (leader) => leader.rank !== 'Captain' || leader.fate === 'swayed',
        ),
      )
    )
      carried++;
    if (
      year.journal.some(
        ({ side, tick, command }) =>
          side === 'enemy' &&
          tick < legacyRules.counterUntil &&
          ((command.type === 'build' && command.work === counter) ||
            (command.type === 'raise' && command.kind === recruit)),
      )
    )
      counters++;
    for (const side of sides) {
      for (const id of regions) startingFavor[side][id] += rememberedFavor(legacy.courts[id][side]);
      for (const captain of year.realms[side].captains!)
        if (captain.inherited) ranks[side][captain.inherited === lord ? 'Lord' : 'Veteran']++;
    }
  } else if (year.winner === 'enemy') freshWins++;
  previous = year.bequest;
  const { stats } = year.world!;
  for (const side of sides) {
    for (const key of Object.keys(stats[side]) as (keyof typeof stats.player)[])
      results[side][key] += stats[side][key];
    burns -= stats[side].burned;
  }
  for (const key of Object.keys(worldWars) as (keyof typeof worldWars)[])
    if (stats.player[key] || stats.enemy[key]) worldWars[key]++;
  if (!isDeepStrictEqual(replayYear(JSON.parse(JSON.stringify(recordYear(year)))), year))
    throw Error(`Replay mismatch in war ${index}`);
  if (year.winner === 'draw') draws++;
  else results[year.winner][year.end]++;
  decisions += rivalDecisions;
  const march = year.journal.find(
    ({ side, command }) => side === 'enemy' && command.type === 'field' && command.pos,
  );
  if (march) {
    marchSeconds += march.tick;
    marched++;
  }
  duration += year.tick;
  full += fullTime;
  worst = Math.max(worst, fullTime / year.tick);
  if (fullTime > 0.02 * year.tick) tooFull++;
  if (burns) raided++;
  if (year.tick < SEASON && year.end === 'keep') early++;
  if (year.tick > 2 * SEASON && year.summer !== 'neutral') {
    leaders++;
    if (year.winner !== year.summer && year.winner !== 'draw') lost++;
  }
  if (firstOath) {
    first += firstOath;
    sworn++;
    if (firstOath >= 120 && firstOath <= 210) onTime++;
  }
  changes += swings;
  gap = Math.max(gap, longest);
  if (sides.some((side) => zero[side] > 60)) hungry++;
  if (sides.some((side) => zero[side] > 30)) hungry30++;
  const lots = year.journal.filter(({ command }) => command.type === 'trade').length;
  trades += lots;
  if (lots) traded++;
  const recruits = new Set<keyof typeof raised>();
  const kinds: (keyof typeof accepted)[] = [];
  if (year.parley!.sequence) bargaining++;
  if (sides.some((side) => year.realms[side].captains!.some((leader) => leader.wavered)))
    wavering++;
  if (sides.some((side) => year.realms[side].captains!.some((leader) => leader.routed))) routing++;
  if (sides.some((side) => swayAttempts[side])) swaying++;
  if (year.journal.some((row) => row.command.type === 'spy')) spying++;
  for (const side of sides) {
    const stats = intel[side];
    const caught = new Set(
      year.news.filter((line) => line.side === side && line.caught).map((line) => line.tick),
    );
    stats.caught += caught.size;
    stats.heard += year.news.filter((line) => line.side === side && line.rumour).length;
    stats.quiet += Object.values(year.intelligence![side].facts).filter(
      (fact) => fact.type === 'quiet',
    ).length;
    const orders = year.journal.filter((row) => row.side === side);
    for (const { tick, command } of orders) {
      if (command.type !== 'spy') continue;
      stats.sent++;
      const arrival = tick + spyRules.travel;
      if (arrival > year.tick) continue;
      stats.arrived++;
      if (caught.has(arrival)) continue;
      const live = orders.filter(
        (row) => row.tick >= arrival && row.tick < arrival + spyRules.duration,
      );
      if (live.some((row) => row.command.type === 'field' && row.command.stance === 'press'))
        stats.attacked++;
      if (live.some((row) => row.command.type === 'build')) stats.built++;
    }
    const tally = morale[side];
    const leaders = year.realms[side].captains!;
    if (leaders.some((leader) => leader.wavered)) tally.wavered++;
    tally.attempts += swayAttempts[side];
    for (const [army, leader] of leaders.entries()) {
      tally.loyalty[army] += leader.loyalty;
      tally.routs += leader.routed;
    }
    for (const key of Object.keys(accounts[side]) as (keyof typeof accounts.player)[])
      accounts[side][key] += year.parley![side][key];
  }
  const specialtiesHere = new Set<Trait>();
  for (const { command, side } of year.journal) {
    if (command.type === 'sway') morale[side].sways++;
    if (command.type === 'reward') morale[side].rewards++;
    if (command.type === 'parley') {
      kinds.push(command.terms.kind);
      offers[side][command.terms.kind]++;
      offered++;
    }
    if (command.type === 'answer' && command.accept) {
      accepted[kinds[command.offer - 1]]++;
      agreed++;
    }
    if (command.type === 'raise') {
      recruits.add(command.kind);
      results[side].recruits[command.kind]++;
    }
    if (command.type === 'trade') results[side].lots++;
  }
  for (const kind of recruits) raised[kind]++;
  if (sides.every((side) => year.realms[side].captains!.some((leader) => leader.xp >= veteran)))
    bothVeterans++;
  buildings.forEach(({ id }, slot) => {
    if (sides.some((side) => year.realms[side].keep!.built.includes(id))) completed[slot]++;
  });
  const builds = year.journal.filter(
    ({ command }) => command.type === 'build' && command.work === 'improve',
  );
  if (sides.every((side) => builds.some((row) => row.side === side))) built++;
  for (const need of needs) {
    const { opened, done } = year.politics!.requests[need];
    if (opened) requested[need]++;
    requests[need].opened += opened;
    requests[need].done += done;
  }
  for (const side of sides) {
    const ledger = year.politics![side];
    results[side].lost += ledger.lost;
    for (const store of stores) results[side].tribute[store] += ledger.tribute[store];
    for (const seat of year.seats) {
      if (oaths.has(`${seat.id}:${side}`)) results[side].sworn[seat.id]++;
      if (seat.oath === side) results[side].held[seat.id]++;
    }
    const leaders = year.realms[side].captains!;
    if (leaders.some((leader) => leader.xp >= lord)) results[side].withLord++;
    if (leaders.some((leader) => fieldXP(leader) >= lord)) results[side].earnedLord++;
    if (leaders.some((leader) => leader.xp >= veteran)) results[side].withVeteran++;
    for (const leader of leaders) {
      if (leader.xp >= lord) results[side].lords++;
      if (leader.specialty) {
        results[side].veterans++;
        results[side].traits[leader.specialty]++;
        specialtiesHere.add(leader.specialty);
      }
    }
    const keep = year.realms[side].keep!;
    const first = keep.built[0] ?? keep.work?.id;
    if (first) openings[side].set(first, (openings[side].get(first) ?? 0) + 1);
    results[side].final += keep.built.length;
    if (Object.keys(keep.seen).length) results[side].spotted++;
    results[side].improvements += builds.filter((row) => row.side === side).length;
    results[side].empty += zero[side];
  }
  raids += burns;
  for (const trait of specialtiesHere) earned[trait]++;
  // houses
  if (year.houses) {
    const { successions, feudsBegun, banners, pactsMade } = year.houses;
    const marriages = new Set<string>();
    const levies = new Set<string>();
    let lastTruce = -Infinity;
    for (const { tick, command, side } of year.journal) {
      if (command.type === 'ashen' && command.action === 'accept') {
        if (tick - lastTruce < ashRules.interval)
          throw Error(`Early Ashen truce at ${year.seed}:${tick}`);
        lastTruce = tick;
      }
      if (command.type !== 'court') continue;
      if (command.deal === 'marriage') marriages.add(`${command.place}:${side}`);
      if (command.deal === 'call_banners')
        levies.add(`${command.place}:${Math.floor(tick / SEASON)}`);
    }
    if (marriages.size !== pactsMade || levies.size !== banners.player + banners.enemy)
      throw Error(`Repeated marriage or banner call at ${year.seed}`);
    houseSuccessions += successions;
    houseFeuds += feudsBegun;
    housePacts += pactsMade;
    if (successions) houseSuccessionWars++;
    if (feudsBegun) houseFeudWars++;
    if (pactsMade) housePactWars++;
    for (const side of sides) {
      houseBanners[side] += banners[side];
      if (banners[side]) houseBannerWars[side]++;
    }
  }
  // siege
  if (year.siege) {
    const stats = year.siege.stats;
    siege.camps += stats.camps;
    siege.campWars += Number(stats.campWars.player || stats.campWars.enemy);
    siege.sallies += stats.sallies;
    siege.sallyWars += Number(stats.sallyWars.player || stats.sallyWars.enemy);
    siege.climbs += stats.climbs;
    siege.gates += stats.gatesBroken;
    siege.towersLost += stats.towersLost;
    siege.towersRebuilt += stats.towersRebuilt;
    siege.termsOffered += stats.termsOffered;
    siege.termsAccepted += stats.termsAccepted;
    siege.termsBroken += stats.termsBroken;
    siege.ladders += stats.ladderOrders;
    polish.fitted += Number(stats.ladderOrders > 0);
    polish.climbed += Number(stats.climbs > 0);
    polish.fallen += Number(stats.towersLost > 0);
    polish.rebuilt += Number(stats.towersRebuilt > 0);
    polish.feuds[year.houses!.feudsBegun]++;
  }
}

const mean = (sum: number) => (sum / wars).toFixed(2);
const pct = (part: number, whole = wars) =>
  whole ? `${part}/${whole} (${((100 * part) / whole).toFixed(1)}%)` : 'n/a';
const pair = (
  key: Exclude<keyof typeof player, 'traits' | 'recruits' | 'sworn' | 'held' | 'tribute'>,
) => `${mean(player[key])} / ${mean(enemy[key])}`;
const rows = {
  'Completed and replayed / invariant failures': `${wars} / 0`,
  'Wins by oaths (persona / Veyra)': `${player.oaths} / ${enemy.oaths}`,
  'Wins by keep (persona / Veyra)': `${player.keep} / ${enemy.keep}`,
  'Keep wins': pct(player.keep + enemy.keep),
  'Veyra wins': pct(enemy.oaths + enemy.keep + enemy.crown),
  'Wars with wounds / captures / deaths / duels': `${pct(heroes.wound)} / ${pct(heroes.capture)} / ${pct(heroes.death)} / ${pct(heroes.duel)}`,
  'Captain losses (persona / Veyra)': `${heroes.player} / ${heroes.enemy}`,
  'Wood fires / ordered fires': `${pct(land.fire)} / ${pct(land.lit)}`,
  'River floods / ice breaks': `${pct(land.floods)} / ${pct(land.cracks)}`,
  'Battlefields, mean': mean(land.battlefields),
  'Land damage before protection, mean (persona / Veyra)': `${mean(land.player)} / ${mean(land.enemy)}`,
  'Fought wraiths (persona / Veyra / both)': `${pct(ash.player)} / ${pct(ash.enemy)} / ${pct(ash.both)}`,
  'Sealed a barrow': pct(ash.sealed),
  'Blighted / fallen / cleansed, mean': `${mean(ash.blighted)} / ${mean(ash.fallen)} / ${mean(ash.cleansed)}`,
  'Ashen truces': ash.truces,
  'Relics found, mean': mean(relicsFound),
  'Wars with a shard': pct(shardWars),
  'Mean shard distance (Dawn / Dusk)': pair('shardDistance'),
  'Crown victories (persona / Veyra)': `${pct(player.crown + enemy.crown)} · ${player.crown} / ${enemy.crown}`,
  'Veyra planning turns, mean': mean(decisions),
  'First Veyra march, mean seconds / wars': `${marched ? (marchSeconds / marched).toFixed(2) : 'n/a'} / ${pct(marched)}`,
  'Spies sent; wars': `${intel.player.sent} / ${intel.enemy.sent}; ${pct(spying)}`,
  'Caught / arrivals by side': sides
    .map((side) => pct(intel[side].caught, intel[side].arrived))
    .join(' / '),
  'Caught / arrivals overall': pct(
    intel.player.caught + intel.enemy.caught,
    intel.player.arrived + intel.enemy.arrived,
  ),
  'Rumours heard; quiet intervals': `${intel.player.heard - intel.player.quiet} / ${intel.enemy.heard - intel.enemy.quiet}; ${intel.player.quiet} / ${intel.enemy.quiet}`,
  'Pressed during report': sides
    .map((side) => pct(intel[side].attacked, intel[side].arrived - intel[side].caught))
    .join(' / '),
  'Built during report': sides
    .map((side) => pct(intel[side].built, intel[side].arrived - intel[side].caught))
    .join(' / '),
  Draws: draws,
  ...Object.fromEntries(
    captains.map(({ name }, army) => [
      `Final loyalty, ${name} / ${rivals[army].name}`,
      `${mean(morale.player.loyalty[army])} / ${mean(morale.enemy.loyalty[army])}`,
    ]),
  ),
  'Wars with wavering, by side': sides.map((side) => pct(morale[side].wavered)).join(' / '),
  'Wars with wavering, either side': pct(wavering),
  'Rewards, totals': sides.map((side) => morale[side].rewards).join(' / '),
  'Routs, totals; wars': `${morale.player.routs} / ${morale.enemy.routs}; ${pct(routing)}`,
  'Routs per war': mean(morale.player.routs + morale.enemy.routs),
  'Sways tried, totals; wars': `${morale.player.attempts} / ${morale.enemy.attempts}; ${pct(swaying)}`,
  'Sways done, totals': sides.map((side) => morale[side].sways).join(' / '),
  'Wars with offers': pct(bargaining),
  'Veyra offers per war': mean(Object.values(offers.enemy).reduce((sum, value) => sum + value, 0)),
  ...Object.fromEntries(
    (Object.keys(accepted) as (keyof typeof accepted)[]).map((kind) => [
      `${kind}: offers per war; accepted`,
      `${mean(offers.player[kind])} / ${mean(offers.enemy[kind])}; ${pct(accepted[kind], offers.player[kind] + offers.enemy[kind])}`,
    ]),
  ),
  'Offers accepted': pct(agreed, offered),
  'Truces broken by side; total': `${accounts.player.trucesBroken} / ${accounts.enemy.trucesBroken}; ${pct(accounts.player.trucesBroken + accounts.enemy.trucesBroken, accepted.truce)}`,
  'Shares broken by side; total': `${accounts.player.broken - accounts.player.trucesBroken} / ${accounts.enemy.broken - accounts.enemy.trucesBroken}; ${pct(accounts.player.broken + accounts.enemy.broken - accounts.player.trucesBroken - accounts.enemy.trucesBroken, accepted.share)}`,
  'Word gained through parley, totals': `${accounts.player.gained} / ${accounts.enemy.gained}`,
  'Word lost through parley, totals': `${accounts.player.lost} / ${accounts.enemy.lost}`,
  'Villages at 4:00, mean': pair('four'),
  'Villages at 8:00, mean': pair('eight'),
  'Villages at end, mean': pair('end'),
  'Both held two or more at 8:00': pct(two),
  'Raids per war / wars with raids': `${mean(raids)} / ${pct(raided)}`,
  'Bandit raids against each side, mean': pair('raids'),
  'Villages burned by bandits, mean; wars': `${pair('burned')}; ${pct(worldWars.burned)}`,
  'Garrisons cleared, totals; wars': `${player.cleared} / ${enemy.cleared}; ${pct(worldWars.cleared)}`,
  'Caravans escorted, totals; wars': `${player.escorted} / ${enemy.escorted}; ${pct(worldWars.escorted)}`,
  'Caravans plundered, totals; wars': `${player.plundered} / ${enemy.plundered}; ${pct(worldWars.plundered)}`,
  'Caravans escorted / plundered per war': `${mean(player.escorted + enemy.escorted)} / ${mean(player.plundered + enemy.plundered)}`,
  'Marching in rain, mean squad-seconds': pair('wet'),
  'Improvements per war': pair('improvements'),
  'Both improved': pct(built),
  'Different openings': `${openings.player.size} / ${openings.enemy.size}`,
  ...Object.fromEntries(
    buildings.map(({ id, name }, slot) => [
      `${name}: first per side; built by either`,
      `${openings.player.get(id) ?? 0} / ${openings.enemy.get(id) ?? 0}; ${pct(completed[slot])}`,
    ]),
  ),
  'Buildings at 8:00, mean': pair('atEight'),
  'Buildings at end, mean': pair('final'),
  'Saw rival construction or buildings': `${pct(player.spotted)} / ${pct(enemy.spotted)}`,
  'Trades per war / wars with trades': `${mean(trades)} / ${pct(traded)}`,
  'Trades per side, mean': pair('lots'),
  ...Object.fromEntries(
    baseKinds.map((kind) => [
      `${troops[kind].name} raised, totals; wars with any`,
      `${player.recruits[kind]} / ${enemy.recruits[kind]}; ${pct(raised[kind])}`,
    ]),
  ),
  'Keep damage by rams, mean': pair('ramDamage'),
  'Keep damage by other squads, mean': pair('otherDamage'),
  'Veterans, totals': `${player.veterans} / ${enemy.veterans}`,
  'Lords, totals': `${player.lords} / ${enemy.lords}`,
  'At least one veteran': `${pct(player.withVeteran)} / ${pct(enemy.withVeteran)}`,
  'At least one lord': `${pct(player.withLord)} / ${pct(enemy.withLord)}`,
  ...(successors && {
    'Reached Lord XP this war': `${pct(player.earnedLord)} / ${pct(enemy.earnedLord)}`,
  }),
  'Both with veterans': pct(bothVeterans),
  ...Object.fromEntries(
    specialties.map((trait) => [
      `${trait}, totals; wars with any; share`,
      `${player.traits[trait]} / ${enemy.traits[trait]}; ${pct(earned[trait])}; ${pct(player.traits[trait] + enemy.traits[trait], player.veterans + enemy.veterans)}`,
    ]),
  ),
  'Favor lost to rivalries, mean': pair('lost'),
  ...Object.fromEntries(
    stores.map((store) => [
      `Tribute paid in ${store}, totals`,
      `${player.tribute[store]} / ${enemy.tribute[store]}`,
    ]),
  ),
  ...Object.fromEntries(
    needs.map((need) => [
      `${need}: wars opened; done / opened`,
      `${pct(requested[need])}; ${pct(requests[need].done, requests[need].opened)}`,
    ]),
  ),
  ...Object.fromEntries(
    regions.map((place) => [
      `${rulers[place].realm}: ever sworn; held at end`,
      `${pct(player.sworn[place])} / ${pct(enemy.sworn[place])}; ${player.held[place]} / ${enemy.held[place]}`,
    ]),
  ),
  ...Object.fromEntries(
    stores.map((key) => [`${key} price range`, `${low[key].toFixed(3)}–${high[key].toFixed(3)}`]),
  ),
  'Any store full, mean seconds per side': pair('full'),
  ...Object.fromEntries(stores.map((store) => [`${store} full, mean seconds`, pair(store)])),
  'Either side full, total seconds': `${full}/${duration} (${((100 * full) / duration).toFixed(3)}%)`,
  'Worst war full / wars above 2%': `${(100 * worst).toFixed(1)}% / ${pct(tooFull)}`,
  'Hungry (zero food), mean seconds': pair('empty'),
  'Either side over 30s without food': pct(hungry30),
  'Either side over 60s without food': pct(hungry),
  'First oath, mean seconds / in window': `${sworn ? (first / sworn).toFixed(2) : 'n/a'} / ${pct(onTime)}`,
  'Keeps lost before summer': early,
  'Summer leader lost': pct(lost, leaders),
  'Lead changes, mean': mean(changes),
  'Longest gap between orders, seconds': gap,
  // houses
  'Houses: wars with succession; mean': `${pct(houseSuccessionWars)}; ${mean(houseSuccessions)}`,
  'Houses: wars with a feud; mean': `${pct(houseFeudWars)}; ${mean(houseFeuds)}`,
  'Houses: banners called, wars by side': `${pct(houseBannerWars.player)} / ${pct(houseBannerWars.enemy)}; ${houseBanners.player} / ${houseBanners.enemy}`,
  'Houses: wars with a pact; mean': `${pct(housePactWars)}; ${mean(housePacts)}`,
  // siege
  'Siege: wars with a camp': pct(siege.campWars),
  'Siege: camps per war': mean(siege.camps),
  'Siege: wars with a sally': pct(siege.sallyWars),
  'Siege: sallies / climbs / ladders': `${siege.sallies} / ${siege.climbs} / ${siege.ladders}`,
  'Siege: gates broken; towers lost / rebuilt': `${siege.gates}; ${siege.towersLost} / ${siege.towersRebuilt}`,
  'Climb wars among ladder wars': pct(polish.climbed, polish.fitted),
  'Tower loss wars; rebuilt among losses': `${pct(polish.fallen)}; ${pct(polish.rebuilt, polish.fallen)}`,
  'Wars with 0 / 1 / 2 feuds': polish.feuds.map((count) => pct(count)).join(' / '),
  'Siege: terms offered / accepted / broken': `${siege.termsOffered} / ${siege.termsAccepted} / ${siege.termsBroken}`,
};
if (successors) {
  console.log('| Chains | Result |\n| --- | --- |');
  console.log(`| Chains × length | ${chains} × ${chain} |`);
  console.log(`| Veyra wins without legacy | ${pct(freshWins, chains)} |`);
  console.log(`| Veyra wins with legacy | ${pct(inheritedWins, successors)} |`);
  console.log(
    `| Absolute gap, points | ${(100 * Math.abs(inheritedWins / successors - freshWins / chains)).toFixed(2)} |`,
  );
  console.log(`| Any memory carried | ${pct(carried, successors)} |`);
  console.log(`| Counter ordered before 2:00 | ${pct(counters, successors)} |`);
  for (const rank of ['Veteran', 'Lord'] as const)
    console.log(`| ${rank} carried | ${ranks.player[rank]} / ${ranks.enemy[rank]} |`);
  for (const id of regions) {
    const pair = sides.map((side) => (startingFavor[side][id] / successors).toFixed(2));
    console.log(
      `| ${rulers[id].realm} mean favor; net toward player | ${pair.join(' / ')}; ${(startingFavor.net[id] / successors).toFixed(2)} |`,
    );
  }
  console.log();
}
console.log('| Measure | Result |\n| --- | --- |');
for (const [label, value] of Object.entries(rows)) console.log(`| ${label} | ${value} |`);
