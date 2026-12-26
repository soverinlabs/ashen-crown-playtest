import { authorityReason, canDirect } from './authority';
import { valleyNames } from './valley';
import { routeOrder, routesTick, type RouteAction } from './routes';
import {
  household,
  householdReceipt,
  transact,
  type Household,
  type HouseholdOrder,
} from './household';
import { enlist, hobble, scaleDamage, settle, standing } from './soldiers';
import { waypoint } from './paths';
import { clamp, distance, other } from './data';
// Heroes
import {
  bannerDown,
  heroOrder,
  heroTick,
  musterBanners,
  newHeroes,
  type Heroes,
  type HeroEvent,
  type HeroOrder,
} from './heroes';
// Land: only format 9 has changing terrain.
import {
  battlefield,
  covered,
  flooded,
  iceRoute,
  ignite,
  landPace,
  landTick,
  newLand,
  sparks,
  type IgniteOrder,
  type Land,
  type Terrain,
} from './land';
// Ashen: format 9 only.
import {
  ashAttacks,
  ashParley,
  ashRules,
  ashTick,
  breakAshPeace,
  newAshen,
  sanctuary,
  stormSight,
  tendBlight,
  type Ashen,
  type AshOrder,
  type Wraith,
} from './ashen';
// Relics: format 9 wilds, equipment and victory.
import {
  carries,
  guardTurn,
  holdLoyalty,
  lostArmy,
  newRelics,
  relicSight,
  relicTick,
  useRelic,
  wildLimit,
  type Relics,
  type RelicOrder,
} from './relics';
import { receipt, sample, type WarRecord } from './war-record';
import {
  intelligenceTick,
  newIntelligence,
  observeOrder,
  recordSight,
  refreshReport,
  sendSpy,
  spyRules,
  type SpyOrder,
} from './spies';
import {
  captainOrder,
  casualty,
  changeLoyalty,
  crossesCareful,
  holdTick,
  loyaltyRules,
  mood,
  moraleTick,
  sidelined,
  unavailable,
  type CaptainOrder,
} from './loyalty';
import {
  breakTerms,
  negotiate,
  newParley,
  parleyRules,
  parleyTick,
  type Parley,
  type ParleyOrder,
} from './parley';
import {
  bandits,
  inRain,
  newWorld,
  settleWorld,
  worldRules,
  worldTick,
  type World,
  type WorldEvent,
} from './world';
import {
  newPolitics,
  note,
  payCourts,
  politics,
  reportCall,
  resolveAppeals,
  rivalry,
  type Politics,
} from './politics';
// houses: living courts with traits, succession, feuds, levies and pacts
import {
  brokenCost,
  holdPacts,
  houseOrder,
  housesTick,
  newHouses,
  underPact,
  type Houses,
} from './houses';
// siege: walls, towers, gate, ladders, sallies, camps and terms
import {
  applySiegeHit,
  newSiege,
  reclaimOrphanRelics,
  siegeAttacks,
  siegeOrder,
  siegeTick,
  siegeYield,
  type Siege,
  type SiegeOrder,
} from './siege';
import { capitals } from './kingdoms';
import { regions, rulers, type Region } from './courts';
import type { Owner, Pos, RecordEntry, Side } from './types';
import {
  atCourt,
  captains,
  earn,
  fieldXP,
  lord,
  newCaptains,
  veteran,
  type Captain,
} from './captains';
import { buildLegacy, inherit, type Legacy } from './legacy';
import { baseKinds, counters, kinds, maxHealth, troops, type Troop } from './troops';
export { captains, kinds, troops };
import type { PlanStep } from './plan';
import {
  capacity,
  design,
  drift,
  hunger,
  keepTick,
  newKeep,
  observeKeep,
  recruitReason,
  startingPrices,
  startWork,
  trade,
  upkeep,
  type Building,
  type Keep,
  type Trade,
} from './keep';
import {
  BASE_VERSION,
  improvement,
  improveReason,
  materialShortage,
  newVillages,
  reach,
  tendVillage,
  type Village,
} from './holdings';
import {
  activeEvent,
  afterEvents,
  campInSight,
  eventFavor,
  eventTick,
  neutralTurn,
  repairFlood,
  settleCamp,
  type EventMode,
  type Events,
  type Neutral,
} from './events';

export const SEASON = 480;
// Persist the calendar with the ruleset so practice and existing saves retain their dates.
type Calendar = { seasonSeconds?: number; openCampaign?: boolean };
export const voteDeadline = (calendar: Calendar) =>
  calendar.openCampaign ? Infinity : 3 * span(calendar);
export const span = (calendar?: Calendar) => calendar?.seasonSeconds ?? SEASON;
export const YEAR_VERSION = 8;
export { BASE_VERSION };
export const DEED_TIME = 20;
export const OATH_FAVOR = 4;
export const THAW = 3 * SEASON;
export const WALL = 560;
export const lieFavor = (word: number) => 4 + word;
export const sides = ['player', 'enemy'] as const;
export const seasons = ['Spring', 'Summer', 'Winter'] as const;
export const season = (tick: number, calendar?: Calendar) =>
  seasons[Math.min(2, Math.floor(tick / span(calendar)))];
export const spoils = {
  purse: '50 extra gold',
  grain: '80 extra food',
  seal: 'Veyra’s seal',
  training: 'Tove’s retreat',
  redreach: 'Oran’s favor',
  elderfen: 'Ilyen’s favor',
  glasscourt: 'Sava’s favor',
  saltmere: 'Marek’s favor',
  highmere: 'Taren’s favor',
};
export type Spoil = keyof typeof spoils;
export type Stance = 'hold' | 'press' | 'back';
export type Squad = Pos & {
  id: string;
  side: Side;
  kind: Troop;
  guard?: boolean;
  army: number;
  hp: number;
  stance: Stance;
  goal: Pos;
  moving: boolean;
  fired: number;
  hit: number;
  repeat?: boolean;
  respectShare?: number;
  caution?: number;
  via?: number;
  pending?: {
    via?: number;
    due: number;
    stance: Stance;
    pos?: Pos;
    index: number;
    avoidRing?: boolean;
  }[];
  house?: Region;
  /** Each living soldier's health, front rank first. Only when `Year.soldiers`. */
  men?: number[];
  mend?: number;
};
type Hearing = {
  listening: number;
  leaning: number;
  proof: string;
  pledges: number;
  memory?: string;
};
export const audiences: Record<Region, number> = {
  redreach: 120,
  highmere: 120,
  elderfen: 300,
  saltmere: 300,
  glasscourt: SEASON,
};
export const wishes: Record<Region, string> = {
  redreach: 'Guard my road for 20 seconds or build a watchtower here.',
  elderfen: 'Rebuild your mill or deliver grain while it runs.',
  glasscourt: 'Keep two promises to me, or one with less than 30 food left.',
  saltmere: 'Win a fight here or drill three squads at my gate for 20 seconds.',
  highmere: 'Store winter food or keep a grain promise to me.',
};
export const guardTime = (tick: number, calendar?: Calendar) => (tick < span(calendar) ? 95 : 35);
export function assembly(tick: number, seats: Seat[], seat: Seat, side: Side, calendar?: Calendar) {
  const SEASON = span(calendar);
  return tick < SEASON && seat.oath !== side && count(seats, side) >= 2
    ? SEASON
    : seat.id === 'glasscourt'
      ? SEASON
      : audiences[seat.id];
}
export type Seat = Pos & {
  id: Region;
  name: string;
  ruler: string;
  oath: Owner;
  guard: Owner;
  taking: Owner;
  seconds: number;
  drill: number;
  favor: number;
  deed: Record<Side, string>;
  since: number;
  willing: Owner;
  hearings: Record<Side, Hearing>;
};
export const gifts = {
  bread: { gold: 15, favor: 2, deed: 'bread fed our families' },
  gift: { gold: 30, favor: 4, deed: 'gold rebuilt our gates' },
  feast: { gold: 50, favor: 8, deed: 'feast fed our town' },
};
export type Deal =
  | keyof typeof gifts
  | 'pledge'
  | 'lie'
  | 'aid'
  | 'answer'
  | 'grain'
  | 'tower'
  | 'store'
  | 'mill'
  | 'relief'
  // houses
  | 'join_feud'
  | 'call_banners'
  | 'marriage'
  | 'assassinate';
export type Intent = { aim: 'force' | 'friends' | 'keep'; focus?: Region };
type NameOrder = { type: 'name'; prediction: Intent };
type BuildOrder =
  | { type: 'build'; place: string; work: 'improve' }
  | { type: 'build'; place: 'keep'; work: Building };
type EconomyOrder =
  | HouseholdOrder
  | { type: 'breakfast'; choice: 'pay' | 'sell' | 'credit' }
  | BuildOrder
  | Trade
  | ParleyOrder
  | CaptainOrder
  | SpyOrder
  | AshOrder
  | RelicOrder
  | HeroOrder
  | IgniteOrder
  | SiegeOrder;
type BattleOrder =
  | { type: 'field'; ids: string[]; stance: Stance; pos?: Pos; avoidRing?: boolean }
  | { type: 'bridge'; crossing: -14 | 14; repair: boolean }
  | { type: 'raise'; army: number; kind: Troop; place?: string }
  | { type: 'court'; place: string; deal: Deal | 'send_food'; call?: number };
export type YearOrder = BattleOrder | EconomyOrder | NameOrder;
type Entry<Command> = Omit<RecordEntry, 'command'> & { command: Command };
type Council = {
  reports: (Entry<NameOrder> & { index: number; plan: Intent })[];
  until: number;
  reads: number;
  misses: number;
  last?: { tick: number; verdict: 'right' | 'half' | 'wrong'; text: string; reply?: string };
};
export type YearPlan = Omit<PlanStep, 'do' | 'kind'> & {
  kind?: Troop;
  do: PlanStep['do'] | 'improve';
  army: number;
  ids?: string[];
  pos?: Pos;
  deal?: Deal;
  call?: number;
};
type Realm = {
  captains?: Captain[];
  keep?: Keep;
  timber?: number;
  stone?: number;
  gold: number;
  food: number;
  word: number;
  lied: boolean;
  next: number;
  lost: number;
  kept: number;
  broken: number;
  ready: number;
  promise: { place: string; due: number } | null;
  aid: string | null;
  helped: boolean;
  tower: Region | null;
  reserve: number;
  mill: number;
};
export type Call = {
  id: number;
  place: Region;
  need: 'gold' | 'food' | 'escort' | 'trade';
  expires: number;
};
type Mark = Pos & { id: string; tick: number; kind: Troop };
export type Shot = {
  from: Pos;
  to: Pos;
  side: Side;
  fell: boolean;
  keepDamage?: number;
  ram?: boolean;
};
export type Pace = 'Fair' | 'Patient';
export type Year = {
  heroes?: Heroes;
  land?: Land;
  ashen?: Ashen;
  relics?: Relics;
  seasonSeconds?: number;
  openCampaign?: boolean;
  household?: Household;
  // Keep pre-authority orders replayable after a player resumes an older campaign.
  priorOrders?: number;
  priorSale?: boolean;
  breakfast?: 'seize' | 'pledge' | 'buyer' | 'waiting' | 'pay' | 'sell' | 'credit';
  pace?: Pace;
  facts?: WarRecord;
  legacy?: Legacy;
  bequest?: Legacy;
  firstVillage?: Village['kind'];
  intelligence?: ReturnType<typeof newIntelligence>;
  parley?: Parley;
  world?: World;
  // houses
  houses?: Houses;
  // siege
  siege?: Siege;
  council?: Council;
  events?: Events;
  version: 6 | 7 | typeof YEAR_VERSION | typeof BASE_VERSION;
  /** Track health per soldier. Older saves leave it off and replay as before. */
  soldiers?: boolean;
  /** Companies route around buildings. Older saves leave it off and replay as before. */
  solid?: boolean;
  villages?: Village[];
  politics?: Politics;
  prices?: typeof startingPrices;
  bridge: { crossing: -14 | 14; closes: number; opens: number } | null;
  seed: number;
  tick: number;
  spoil: Spoil | null;
  units: Squad[];
  seats: Seat[];
  realms: Record<Side, Realm>;
  keeps: Record<Side, number>;
  marks: Record<Side, Mark[]>;
  calls: Record<Side, Call[]>;
  fear: Owner;
  summer: Owner;
  winner: Side | 'draw' | null;
  end: 'keep' | 'oaths' | 'crown' | null;
  shots: Record<Side, Shot[]>;
  news: {
    hero?: HeroEvent;
    owner?: Side;
    tick: number;
    text: string;
    mark?: 'household' | 'claim' | 'raid' | 'building' | 'bargain' | 'rout' | 'hero';
    side?: Side;
    promotion?: boolean;
    relic?: boolean;
    legacy?: boolean;
    morale?: boolean;
    rumour?: boolean;
    caught?: boolean;
    parley?: boolean;
    world?: boolean;
    politics?: 'rivalry' | 'tribute' | 'appeal' | 'call';
  }[];
  story: { rank: number; text: string };
  turning?: { place: Region; tick: number; side: Side };
  journal: Entry<BattleOrder | EconomyOrder>[];
};
export const keeps = { player: { x: -50, z: 0 }, enemy: { x: 50, z: 0 } };
export const mills = { player: { x: -42, z: 11 }, enemy: { x: 42, z: -11 } };
export const hills = [
  { x: -23, z: -5 },
  { x: 23, z: 5 },
];
export const woods = [
  { x: -27, z: 11 },
  { x: 27, z: -11 },
  { x: -9, z: -22 },
  { x: 9, z: 22 },
];
export const high = (point: Pos) => hills.some((peak) => distance(peak, point) < 7);
export const forest = (point: Pos, land?: Terrain) => covered(point, land?.fires);
export const river = (point: Pos) => Math.abs(point.x) < 2.5;
export function shelter(unit: Pos, side: Side, mill: number, seats: Seat[]) {
  if (distance(unit, keeps[side]) < 9 || (mill > 0 && distance(unit, mills[side]) < 7))
    return 'home';
  return seats.some((seat) => seat.oath === side && distance(unit, seat) < 8) ? 'town' : null;
}
export const ford = (point: Pos) => Math.abs(Math.abs(point.z) - 14) <= 2;
export const point = ({ x, z }: Pos): Pos => ({ x, z });
export const title = (side: Owner) =>
  side === 'player' ? 'You' : side === 'enemy' ? 'Veyra' : 'Nobody';
export const count = (seats: Seat[], side: Side) =>
  seats.filter((seat) => seat.oath === side).length;
export const leaning = (seat: Seat, side: Side) => seat.favor * (side === 'player' ? 1 : -1);
export const escort = (units: Squad[], seat: Seat) =>
  units.some((unit) => distance(unit, seat) < 7);
export const forced = (seat: Seat) => seat.guard !== 'neutral';
export const disposition = (seat: Seat, side: Side) => {
  const hearing = seat.hearings[side];
  return seat.oath === side
    ? 'Sworn'
    : hearing.leaning >= 0
      ? 'Leaning'
      : hearing.listening >= 0
        ? 'Listening'
        : 'Cold';
};
export const reason = (seat: Seat) => {
  if (seat.oath === 'neutral') return 'Neither side earned my trust.';
  const whose = seat.oath === 'player' ? 'Your' : 'Veyra’s';
  return forced(seat)
    ? `${whose} army holds my gates.`
    : `${whose} ${seat.hearings[seat.oath].proof || seat.deed[seat.oath]}.`;
};
export function stand(seat: Seat) {
  if (forced(seat))
    return `${reason(seat)} ${seat.guard === 'player' ? 'Leave and I choose again.' : 'Drive them out.'}`;
  if (seat.oath === 'player') return reason(seat);
  if (!seat.hearings.player.proof) return wishes[seat.id];
  return `Your ${seat.hearings.player.proof}. ${seat.favor < 4 ? `Earn ${4 - seat.favor} more favor.` : 'Give me time to decide.'}`;
}
export function chronicle(year: Year) {
  const realm = year.realms.player;
  const sworn = count(year.seats, 'player');
  const loss = year.news.find((item) => item.side === 'player' && item.text.includes(' lost the '));
  return [
    year.story.text || `At ${clock(year.tick)} the five courts still stood alone.`,
    realm.lied
      ? 'You spent all your Word on one great lie.'
      : realm.kept || realm.broken
        ? `You kept ${realm.kept} ${realm.kept === 1 ? 'promise' : 'promises'} and broke ${realm.broken}.`
        : `You made no grain promises. Your Word stood at ${realm.word}.`,
    loss
      ? `${clock(loss.tick)} · ${loss.text}`
      : `You lost no squads and won ${sworn} ${sworn === 1 ? 'oath' : 'oaths'}.`,
  ];
}
export function finalCouncil(year: Year) {
  if (!year.winner) throw Error('The war is not over.');
  const speeches = year.seats.map((seat, index) => {
    if (seat.oath === 'neutral') {
      if (seat.since) return `At ${clock(seat.since)} ${seat.name} was free again. I stand alone.`;
      const hearing = seat.hearings.player;
      if (hearing.memory) {
        const missing = OATH_FAVOR - seat.favor;
        return `${hearing.memory} ${missing > 0 ? `You still needed ${missing} more favor.` : 'The year ended before I could swear.'}`;
      }
      if (hearing.listening >= 0)
        return `At ${clock(hearing.listening)} I heard you in ${seat.name}. ${
          [
            'My road still needed a patrol or a tower.',
            'My mill needed repairs or a grain delivery.',
            'I needed two deliveries, or one when your stores ran low.',
            'I never saw you win a fair fight or drill three squads here.',
            'You never stocked my winter stores.',
          ][index]
        }`;
      return `At ${clock(year.tick)} neither side had my oath. I still rule ${seat.name}.`;
    }
    const whose = seat.oath === 'player' ? 'your' : 'Veyra’s';
    if (forced(seat)) {
      const promise =
        seat.willing === seat.guard
          ? 'I would stand with them even if they left.'
          : seat.willing === 'neutral'
            ? 'Without that guard I would stand alone.'
            : `My word still belongs to ${seat.willing === 'player' ? 'you' : 'Veyra'}.`;
      return `At ${clock(seat.since)} ${whose} guard took ${seat.name}. ${promise}`;
    }
    return seat.hearings[seat.oath].memory ?? reason(seat);
  });
  const turn = year.turning;
  const site = year.seats.find((seat) => seat.id === turn?.place);
  const leader = year.winner === 'player' ? 'You' : 'Veyra';
  const lead = count(year.seats, 'player') - count(year.seats, 'enemy');
  const moment =
    year.end === 'keep' && year.winner !== 'draw' && year.keeps[year.winner] > 0
      ? {
          pos: keeps[other(year.winner)],
          tick: year.tick,
          place: year.winner === 'player' ? 'Dusk Keep' : 'Dawn Keep',
          text: `${clock(year.tick)} · ${leader} took the rival keep.`,
        }
      : year.end === 'oaths' && lead && site && turn?.side === year.winner
        ? {
            pos: point(site),
            tick: turn.tick,
            place: site.name,
            text: `${clock(turn.tick)} · ${leader} took the lead at ${site.name} and kept it.`,
          }
        : null;
  const friend = [...year.seats].sort(
    (left, right) =>
      Number(right.willing === 'player') - Number(left.willing === 'player') ||
      Number(!!right.hearings.player.proof) - Number(!!left.hearings.player.proof) ||
      right.favor - left.favor,
  )[0];
  const first = year.journal.find(
    (row) => row.side === 'enemy' && row.command.type === 'court' && row.command.deal === 'pledge',
  );
  const pledge = first?.command.type === 'court' ? first.command.place : null;
  const contact = year.seats.find((seat) => seat.id === pledge);
  const hearing = friend.hearings.player;
  const bond =
    friend.willing === 'player'
      ? `${friend.name} swore freely to you.`
      : hearing.memory
        ? `“${hearing.memory}”`
        : hearing.listening >= 0
          ? `${friend.name} heard you at ${clock(hearing.listening)}.`
          : `${friend.name} ended at ${friend.favor} favor. Its gates will open to you.`;
  const toveLoss = year.news.find(
    (item) => item.side === 'player' && item.text.startsWith('Tove lost '),
  );
  const survivors = year.units.filter((unit) => unit.side === 'player' && unit.army === 2).length;
  const offers: { id: Spoil; text: string }[] = [
    {
      id: friend.id,
      text: `${bond} Start with a hearing and +3 favor.`,
    },
    {
      id: 'training',
      text: `${toveLoss ? `${clock(toveLoss.tick)} · ${toveLoss.text}` : `Tove finished with ${survivors} ${survivors === 1 ? 'squad' : 'squads'}.`} She will fall back on one order.`,
    },
    {
      id: 'seal',
      text: `${first && contact ? `At ${clock(first.tick)} Veyra first pledged grain to ${contact.name}` : `Veyra made no grain pledges and ended with ${year.realms.enemy.word} Word`}. Start with 2 more Word, enough for a feast.`,
    },
  ];
  const word = year.realms.player.word - year.realms.enemy.word;
  const walls = year.keeps.player - year.keeps.enemy;
  const favor = year.seats.reduce((sum, seat) => sum + seat.favor, 0);
  const cause =
    year.end === 'keep' && walls
      ? `${walls > 0 ? 'Dusk' : 'Dawn'} Keep fell`
      : lead
        ? year.end === 'keep'
          ? 'Both keeps fell. Oaths decided the crown'
          : 'The thaw'
        : word
          ? `Word broke the tie · ${year.realms.player.word} to ${year.realms.enemy.word}`
          : walls
            ? `Keep health broke the tie · ${Math.ceil(year.keeps.player)} to ${Math.ceil(year.keeps.enemy)}`
            : favor
              ? `Total favor broke the tie by ${Math.abs(favor)}`
              : 'The rulers drew lots to break the tie';
  return {
    speeches,
    moment,
    offers,
    lines: chronicle(year),
    cause: year.end === 'crown' ? `${leader} reforged the Ashen Crown` : cause,
  };
}
export function recallYear(year: Year, tick: number) {
  if (!year.winner || tick > year.tick) throw Error('No memory of that moment.');
  const data = recordYear(year);
  return replayYear({
    ...data,
    ticks: tick,
    commands: data.commands.filter((row) => row.tick < tick),
    economy: data.economy?.filter((row) => row.tick < tick),
    reports: data.reports?.filter((row) => row.tick < tick),
  });
}
function remember(year: Year, rank: number, text: string) {
  if (rank >= year.story.rank) year.story = { rank, text };
}
function announce(year: Year, text: string, side?: Side) {
  year.news.push({ tick: year.tick, text, ...(side ? { side } : {}) });
}
function spawn(year: Year, side: Side, army: number, kind: Troop, village?: Village) {
  const index = year.realms[side].next++;
  const sign = side === 'player' ? 1 : -1;
  const start = village
    ? point(village)
    : {
        x: sign * (year.version === 6 ? -46 + (index % 3) * 2.4 : -54 + (index % 3) * 2),
        z: sign * ((army - 1) * 6 + (index % 2) * 2),
      };
  year.units.push({
    ...start,
    goal: start,
    side,
    army,
    kind,
    ...(year.breakfast && side === 'player' && index < 6 && { guard: true }),
    id: side + index,
    hp: maxHealth(kind),
    stance: 'hold',
    moving: false,
    fired: -10,
    hit: -10,
  });
}
export function newYear(
  seed = 17,
  spoil: Spoil | null = null,
  version: Year['version'] = YEAR_VERSION,
  options: {
    events?: boolean | EventMode;
    demo?: boolean;
    schedule?: WorldEvent[];
    legacy?: Legacy;
    heir?: boolean;
    winter?: boolean;
    pace?: Pace;
    soldiers?: boolean;
    solid?: boolean;
  } = {},
): Year {
  const hearing = (): Hearing => ({ listening: -1, leaning: -1, proof: '', pledges: 0 });
  const realm = (side: Side): Realm => ({
    ...(version === BASE_VERSION && {
      timber: 30,
      stone: 20,
      keep: newKeep(),
      captains: newCaptains(side),
    }),
    gold: 100,
    food: 110,
    word: 2,
    lied: false,
    next: 0,
    ready: 0,
    lost: 0,
    kept: 0,
    broken: 0,
    promise: null,
    aid: null,
    helped: false,
    tower: null,
    reserve: 0,
    mill: 100,
  });
  const sites = [
    [-31, -18],
    [-15, 19],
    [5, 0],
    [15, -19],
    [31, 18],
  ];
  const year: Year = {
    version,
    ...(version === BASE_VERSION && {
      villages: newVillages(),
      heroes: newHeroes(seed),
      land: newLand(),
      ashen: newAshen(),
      relics: newRelics(seed),
      pace: options.pace === 'Patient' ? 'Patient' : 'Fair',
      facts: { samples: [], oaths: [], losses: [], breaches: [], deeds: [], income: [] },
      intelligence: newIntelligence(seed),
      prices: { ...startingPrices },
      politics: newPolitics(),
      parley: newParley(),
      world: newWorld(
        seed,
        options.schedule,
        options.winter === true && options.heir === true && version === BASE_VERSION ? 960 : SEASON,
      ),
      // houses
      houses: newHouses(seed),
      // siege
      siege: newSiege(),
    }),
    bridge: null,
    seed: seed >>> 0,
    spoil,
    tick: 0,
    units: [],
    realms: { player: realm('player'), enemy: realm('enemy') },
    keeps: { player: WALL, enemy: WALL },
    marks: { player: [], enemy: [] },
    calls: { player: [], enemy: [] },
    shots: { player: [], enemy: [] },
    seats: capitals.map(({ id, name }, index) => ({
      id: id as Region,
      name,
      ruler: rulers[id as Region].name,
      x: sites[index][0],
      z: sites[index][1],
      oath: 'neutral',
      guard: 'neutral',
      taking: 'neutral',
      seconds: 0,
      drill: 0,
      favor: 0,
      deed: { player: '', enemy: '' },
      since: 0,
      willing: 'neutral',
      hearings: { player: hearing(), enemy: hearing() },
    })),
    fear: 'neutral',
    summer: 'neutral',
    winner: null,
    end: null,
    news: [],
    story: { rank: 0, text: '' },
    journal: [],
  };
  if (options.demo === true && version === YEAR_VERSION)
    year.council = { reports: [], until: 0, reads: 0, misses: 0 };
  if (options.events)
    year.events = {
      mode: options.events === true ? 'rule' : options.events,
      history: [],
      lastAction: 0,
    };
  if (spoil === 'purse') year.realms.player.gold += 50;
  if (spoil === 'grain') year.realms.player.food += 80;
  if (spoil === 'seal') year.realms.player.word += 2;
  const friend = year.seats.find((seat) => seat.id === spoil);
  if (friend && version >= 8) favor(year, friend, 'player', 3, 'friendship survived the thaw');
  if (version === BASE_VERSION && options.legacy) inherit(year, options.legacy);
  // Guided practice shares campaign geography without the opening resource limits.
  if (options.winter && version === BASE_VERSION) {
    for (const seat of year.seats) seat.ruler = seat.x < 0 ? 'Ardea delegate' : 'Pharah’s delegate';
    for (const site of [...year.seats, ...year.villages!]) site.name = valleyNames(site.name);
  }
  if (options.heir === true && version === BASE_VERSION) {
    year.breakfast = 'waiting';
    if (options.winter === true) {
      year.household = household();
      year.seasonSeconds = 960;
    }
    year.realms.player.gold = 12;
    year.realms.player.food = 0;
  }
  for (const side of sides)
    for (let index = 0; index < (year.breakfast && side === 'player' ? 6 : 9); index++)
      spawn(year, side, Math.floor(index / 3), kinds[(index + year.seed) % 4]);
  if (options.solid) year.solid = true;
  if (options.soldiers) {
    year.soldiers = true;
    for (const unit of year.units) enlist(unit);
  }
  if (year.heroes) musterBanners(year);
  if (year.facts) sample(year);
  return year;
}
function swear(year: Year, seat: Seat) {
  const before = seat.oath;
  seat.oath = forced(seat)
    ? seat.guard
    : year.version >= 7
      ? seat.willing !== 'neutral' &&
        year.tick >= assembly(year.tick, year.seats, seat, seat.willing, year)
        ? seat.willing
        : 'neutral'
      : seat.favor >= 4
        ? 'player'
        : seat.favor <= -4
          ? 'enemy'
          : 'neutral';
  if (before === seat.oath) return;
  if (seat.oath !== 'neutral') atCourt(year, seat.oath, seat, 'oath');
  seat.since = year.tick;
  if (year.version >= 8) {
    const lead = count(year.seats, 'player') - count(year.seats, 'enemy');
    year.facts?.oaths.push({
      tick: year.tick,
      lead,
      text: `${seat.name}: ${title(before)} → ${title(seat.oath)}`,
    });
    const previous =
      lead -
      Number(seat.oath === 'player') +
      Number(seat.oath === 'enemy') +
      Number(before === 'player') -
      Number(before === 'enemy');
    if (lead && lead * previous <= 0)
      year.turning = { place: seat.id, tick: year.tick, side: lead > 0 ? 'player' : 'enemy' };
  }
  const text =
    seat.oath === 'neutral'
      ? `${seat.ruler} broke free.`
      : `${seat.ruler} chose ${seat.oath === 'player' ? 'you' : 'Veyra'} ${forced(seat) ? 'under guard' : 'freely'}.`;
  announce(year, text);
  remember(
    year,
    (before !== 'neutral' ? 3 : 1) + (year.tick >= voteDeadline(year) - 60 ? 6 : 0),
    `${clock(year.tick)} · ${text}`,
  );
}
export const clock = (tick: number) =>
  `${Math.floor(tick / 60)}:${String(tick % 60).padStart(2, '0')}`;
function favor(year: Year, seat: Seat, side: Side, amount: number, deed: string) {
  const before = leaning(seat, side);
  seat.favor = clamp(seat.favor + (side === 'player' ? amount : -amount), -16, 16);
  if (year.politics) rivalry(year, seat, side, leaning(seat, side) - before);
  seat.deed[amount > 0 ? side : other(side)] = deed;
  if (year.version >= 7 && amount > 0 && seat.hearings[side].listening < 0)
    seat.hearings[side].listening = year.tick;
  swear(year, seat);
  // houses: marriage pacts hold the oath
  if (year.houses) holdPacts(year);
}
function prove(year: Year, seat: Seat, side: Side, deed: string) {
  const hearing = seat.hearings[side];
  if (year.version === 6 || hearing.proof) return;
  hearing.proof = deed;
  if (year.events) year.events.lastAction = year.tick;
  if (year.version >= 8) {
    const whose = side === 'player' ? 'your' : 'Veyra’s';
    const who = side === 'player' ? 'you' : 'Veyra';
    const delivery = [
      'word held under strain',
      'mill supplied our bakers',
      'grain filled our winter stores',
    ].includes(deed);
    const detail = delivery
      ? `${who} sent me 30 food with ${Math.floor(year.realms[side].food)} left${hearing.pledges === 2 ? ', the second promise kept' : ''}`
      : `${whose} ${deed}`;
    hearing.memory = `At ${clock(year.tick)} in ${seat.name}, ${detail}.`;
  }
  favor(year, seat, side, 4, deed);
  announce(year, `${seat.ruler}: Your ${deed}.`, side);
}
export function decisionAt(
  tick: number,
  seats: Seat[],
  seat: Seat,
  side: Side,
  calendar?: Calendar,
) {
  const hearing = seat.hearings[side];
  if (!hearing.proof || hearing.listening < 0) return null;
  const leans = hearing.leaning < 0 ? Math.max(tick + 1, hearing.listening + 40) : hearing.leaning;
  return Math.max(assembly(tick, seats, seat, side, calendar), leans + 50, seat.since + 45);
}
function hearingTick(year: Year, seat: Seat, sole: Owner, present: number) {
  if (seat.id === 'saltmere') seat.drill = sole !== 'neutral' && present >= 3 ? seat.drill + 1 : 0;
  if (sole !== 'neutral') {
    if (seat.id === 'redreach' && seat.seconds >= DEED_TIME)
      prove(year, seat, sole, 'patrol kept the road safe');
    if (
      seat.id === 'saltmere' &&
      seat.drill >= DEED_TIME &&
      (year.version >= 8 || seat.seconds >= DEED_TIME)
    )
      prove(year, seat, sole, 'squads trained my guard');
  }
  for (const side of sides) {
    const hearing = seat.hearings[side];
    if (sole === side && hearing.listening < 0) hearing.listening = year.tick;
    if (!hearing.proof || hearing.listening < 0) continue;
    if (hearing.leaning < 0 && year.tick - hearing.listening >= 40) {
      hearing.leaning = year.tick;
      announce(
        year,
        `${seat.ruler} is leaning toward ${side === 'player' ? 'you' : 'Veyra'}.`,
        side,
      );
    }
    const vote = decisionAt(year.tick, year.seats, seat, side, year);
    const steady = year.ashen?.steady[seat.id];
    if (steady && steady.until > year.tick && steady.side === seat.willing && side !== steady.side)
      continue;
    if (vote !== null && year.tick >= vote && leaning(seat, side) >= OATH_FAVOR)
      seat.willing = side;
  }
}
function fear(year: Year) {
  const leader = sides.find((side) => count(year.seats, side) >= 3);
  const weaker = leader ? other(leader) : 'neutral';
  if (year.fear === weaker) return;
  year.fear = weaker;
  for (const side of sides) year.realms[side].aid = null;
  if (weaker === 'neutral') return;
  const realm = year.realms[weaker];
  const patron = year.seats.find((seat) => seat.oath !== leader) ?? year.seats[2];
  if (!realm.helped) realm.aid = patron.id;
  announce(
    year,
    `${title(leader!)} took three oaths. ${weaker === 'player' ? 'Your' : 'Veyra’s'} gifts count twice${realm.aid ? ` and ${patron.ruler} offers aid` : ''}.`,
  );
}
export function attention(year: Year, side: Side) {
  const realm = year.realms[side];
  return (
    Number(!!realm.promise) +
    Number(!!realm.aid) +
    Number(
      year.shots[side].length > 0 ||
        year.units.some((unit) => unit.side === side && unit.hit >= year.tick - 3),
    )
  );
}
export function openCalls(year: Year, side: Side) {
  return year.calls[side].slice(0, 3 - attention(year, side));
}
function court(year: Year, side: Side, order: Extract<YearOrder, { type: 'court' }>) {
  const seat = year.seats.find((site) => site.id === order.place);
  if (!seat) return 'Choose a ruler.';
  const realm = year.realms[side];
  const deal = order.deal;
  // houses
  if (
    deal === 'join_feud' ||
    deal === 'call_banners' ||
    deal === 'marriage' ||
    deal === 'assassinate'
  )
    return houseOrder(year, side, deal, seat.id);
  if (deal === 'lie' && underPact(year, seat, other(side)))
    return 'A marriage pact holds that oath.';
  if (deal === 'tower' && year.version >= 7) {
    if (realm.gold < 60 || realm.tower === seat.id) return 'Choose a new post and pay 60 gold.';
    if (
      !escort(
        year.units.filter(
          (unit) => unit.side === side && canDirect(year, unit) && !sidelined(year, unit),
        ),
        seat,
      )
    )
      return 'Bring a squad within 7 of town.';
    realm.gold -= 60;
    realm.tower = seat.id;
    if (seat.id === 'redreach') prove(year, seat, side, 'watchtower protected our road');
  } else if (deal === 'mill' && year.version >= 7) {
    if (realm.gold < 45 || realm.mill === 100)
      return 'Only a damaged mill needs 45 gold for repairs.';
    realm.gold -= 45;
    realm.mill = 100;
    prove(year, year.seats[1], side, 'repairs saved the mill');
  } else if (deal === 'store' && year.version >= 7) {
    if (year.tick >= 2 * span(year) || realm.reserve >= 180 || realm.food < 40)
      return 'Store 40 food before winter, up to three times.';
    realm.food -= 40;
    realm.reserve += 60;
    prove(year, year.seats[4], side, 'winter stores will feed us');
  } else if ((deal === 'relief' || (year.events && deal === 'send_food')) && year.version >= 8) {
    if (realm.food < 80 || leaning(seat, side) >= 16)
      return 'Send 80 food where you still need favor.';
    realm.food -= 80;
    favor(year, seat, side, eventFavor(year, seat, side, 3, true), 'grain fed our families');
  } else if (deal === 'grain') {
    if (realm.gold < 25 || realm.food > capacity(realm, 'food') - 35)
      return 'You need 25 gold and space for 35 food.';
    realm.gold -= 25;
    realm.food += 35;
    receipt(year, side, 'Trade', 'gold', -25);
    receipt(year, side, 'Trade', 'food', 35);
  } else if (deal === 'aid') {
    if (realm.aid !== seat.id) return 'There is no offer here.';
    realm.aid = null;
    realm.helped = true;
    realm.food = year.villages
      ? Math.min(capacity(realm, 'food'), realm.food + 55)
      : realm.food + 55;
    realm.gold = year.villages ? Math.min(500, realm.gold + 55) : realm.gold + 55;
    announce(year, `${seat.ruler} sent 55 food and 55 gold.`, side);
  } else if (deal === 'answer') {
    const call = openCalls(year, side).find(
      (item) => item.id === order.call && item.place === seat.id,
    );
    if (!call) return 'That request has ended.';
    if (call.need === 'escort') {
      const nearby = escort(
        year.units.filter(
          (unit) => unit.side === side && canDirect(year, unit) && !sidelined(year, unit),
        ),
        seat,
      );
      if (!nearby && realm.gold < 20) return 'Send a squad or hire a guard for 20 gold.';
      if (!nearby) realm.gold -= 20;
      favor(
        year,
        seat,
        side,
        nearby ? 4 : 2,
        nearby ? 'guard saved our road' : 'gold paid the road guard',
      );
    } else {
      const resource = call.need === 'gold' ? 'gold' : 'food';
      if (realm[resource] < 15) return `You need 15 ${resource}.`;
      realm[resource] -= 15;
    }
    if (call.need === 'trade') {
      receipt(year, side, 'Trade', 'food', -15);
      receipt(year, side, 'Trade', 'gold', Math.min(25, 500 - realm.gold));
      realm.gold = year.villages ? Math.min(500, realm.gold + 25) : realm.gold + 25;
    } else if (call.need !== 'escort') favor(year, seat, side, 3, 'help saved our village');
    year.calls[side] = year.calls[side].filter((item) => item !== call);
    reportCall(year, side, call, 'done');
  } else if (deal === 'pledge') {
    if (realm.promise || year.tick + 30 > voteDeadline(year)) return 'No time for another promise.';
    realm.promise = { place: seat.id, due: year.tick + 30 };
  } else if (deal === 'lie') {
    if (realm.lied || realm.word < 1) return 'You need your Word and an unused lie.';
    favor(year, seat, side, lieFavor(realm.word), 'tale of a secret pact swayed me');
    realm.word = 0;
    realm.lied = true;
    note(year, seat.id, side, 'lie');
    announce(year, `${title(side)} spent all Word on a lie.`);
  } else if (deal === 'bread' || deal === 'gift' || deal === 'feast') {
    if (year.tick < realm.ready) return `The envoy returns in ${realm.ready - year.tick}s.`;
    if (deal === 'feast' && realm.word < 4) return 'A feast needs 4 Word.';
    const { gold: cost, favor: gain, deed } = gifts[deal];
    if (deal === 'bread' && leaning(seat, side) >= 16) return 'You already have full favor.';
    if (realm.gold < cost) return `You need ${cost} gold.`;
    realm.gold -= cost;
    realm.ready = year.tick + 15;
    note(year, seat.id, side, 'gift');
    favor(
      year,
      seat,
      side,
      eventFavor(year, seat, side, gain * (year.fear === side ? 2 : 1)),
      year.fear === side ? 'gift eased our fear' : deed,
    );
  } else return 'Unknown deal.';
  fear(year);
  return null;
}
export function validIntent(intent: { aim: string; focus?: string }): intent is Intent {
  return (
    !!intent &&
    ['force', 'friends', 'keep'].includes(intent.aim) &&
    (intent.focus === undefined || regions.some((id) => id === intent.focus)) &&
    Object.keys(intent).every((key) => key === 'aim' || key === 'focus')
  );
}

export function describeIntent({ aim, focus }: Intent) {
  const action = {
    force: 'taking ground by force',
    friends: 'winning friends',
    keep: 'coming for your keep',
  }[aim];
  if (!focus) return action;
  return `${action}${aim === 'keep' ? ' and courting' : ' at'} ${rulers[focus].realm}`;
}

const taunts = [
  'Even my horses know better.',
  'Is that what your spies told you?',
  'You see shadows, not me.',
];
const replies = [
  'So you’ve seen it. It changes nothing.',
  'Sharp eyes. Now stop me.',
  'You read me well this time.',
];

export function namedThisSeason(year: Year) {
  const last = year.council?.last;
  return !!last && season(last.tick, year) === season(year.tick, year);
}

function namePlan(year: Year, side: Side, order: NameOrder, plan?: Intent) {
  const { council, tick } = year;
  if (!council || side !== 'player') return 'Only your council in the demo can hear this.';
  if (namedThisSeason(year)) return 'You already named her plan this season.';
  if (!plan || !validIntent(plan) || !validIntent(order.prediction)) return 'Name a valid plan.';
  const { aim, focus } = order.prediction;
  const verdict = aim !== plan.aim ? 'wrong' : focus && focus !== plan.focus ? 'half' : 'right';
  let text: string;
  let reply: string | undefined;
  if (verdict === 'wrong') {
    text = 'Wrong. Veyra heard your guess. No penalty.';
    reply = taunts[(year.seed + council.misses++) % taunts.length];
  } else if (verdict === 'half') {
    text = 'Half right. Right plan, wrong court. Her squads are visible for 30 seconds. No Word.';
    council.until = Math.max(council.until, tick + 30);
  } else {
    reply = replies[(year.seed + council.reads++) % replies.length];
    council.until = tick + 60;
    const realm = year.realms.player;
    const word = realm.word < 10 ? '+1 Word' : 'Word already full';
    if (realm.word < 10) realm.word++;
    text = `You read Veyra. She is ${describeIntent(plan)}. Her squads are visible for 60 seconds. ${word}.`;
    const seat = year.seats.find((seat) => seat.id === focus);
    if (seat) {
      const before = seat.favor;
      if (before < 16) favor(year, seat, side, 2, 'you saw through Veyra');
      const gain = before === 16 ? 'favor already full' : `+${seat.favor - before} favor`;
      text += ` ${seat.ruler} heard: ${gain} at ${seat.name}.`;
    }
  }
  council.last = { tick, verdict, text, ...(reply && { reply }) };
  const command: NameOrder = { type: 'name', prediction: order.prediction };
  council.reports.push(structuredClone({ tick, side, command, plan, index: year.journal.length }));
  announce(year, text, side);
  if (reply) announce(year, `Veyra: ${reply}`, side);
  return null;
}

export function raiseReason(realm: Realm, own: Squad[], tick: number, kind: Troop) {
  if (own.length >= 12) return 'You have 12 squads.';
  const cost = troops[kind];
  if ('limit' in cost && own.filter((unit) => unit.kind === kind).length >= cost.limit)
    return `You have ${cost.limit} ${cost.name}.`;
  if (realm.gold < cost.gold || realm.food < cost.food)
    return `You need ${cost.gold} gold and ${cost.food} food.`;
  return realm.keep ? (recruitReason(realm, tick, kind) ?? materialShortage(realm, cost)) : null;
}
function feedGuard(
  year: Year,
  choice: Extract<YearOrder, { type: 'breakfast' }>['choice'],
  automatic = false,
) {
  const realm = year.realms.player;
  const cost = year.household?.fed.some(Boolean) ? 6 : 12;
  if (choice === 'pay') {
    if (realm.gold < cost) return 'You need ' + cost + ' gold.';
    realm.gold -= cost;
  } else if (choice === 'credit') {
    if (year.villages?.find((v) => v.id === 'fenacre')?.owner === 'enemy')
      return 'The mill is occupied.';
    realm.word = Math.max(0, realm.word - 1);
  } else if (choice === 'sell') {
    const gate = year.siege!.forts.player.gate;
    if (year.household) year.household.hinge = Math.ceil(gate.hp / 2);
    gate.hp = Math.floor(gate.hp / 2);
  } else return 'Unknown bargain.';
  if (year.household) {
    if (!automatic || year.priorSale) year.household.fed.fill(true);
    year.household.reported = 0;
    householdReceipt(
      year,
      choice === 'pay'
        ? 'Paid ' + cost + ' gold for guard meals.'
        : choice === 'credit'
          ? 'Borrowed food from Nysa. Trust fell by 1.'
          : 'Ardea lost half its gate strength to pay for meals.',
    );
    if (choice === 'credit') year.household.debt = 'families';
  }
  year.breakfast = choice;
  realm.food = Math.min(capacity(realm, 'food'), realm.food + 6);
  announce(
    year,
    choice === 'pay'
      ? `Guards fed · Paid ${cost} gold`
      : choice === 'credit'
        ? 'Guards fed · Borrowed food from Fenacre'
        : 'Guards sold gate iron for food · The town gate lost half its strength',
    'player',
  );
}
function routeSupport(year: Year) {
  return (id: string, amount: number, reason: string) => {
    const seat = year.seats.find((s) => s.id === id)!;
    favor(year, seat, 'player', amount, reason);
  };
}
export function issue(year: Year, side: Side, order: YearOrder, plan?: Intent): string | null {
  if (year.winner || !sides.includes(side) || !order) return 'No orders now.';
  if (side === 'player' && year.household && year.journal.length >= (year.priorOrders ?? 0)) {
    if (
      year.household.day &&
      year.household.day.resolved === undefined &&
      !(order.type === 'household' && order.action.startsWith('day-'))
    )
      return 'Finish the street emergency first.';
    const reason = authorityReason(year, order);
    if (reason) return reason;
  }
  if (order.type === 'name') return namePlan(year, side, order, plan);
  const realm = year.realms[side];
  if (order.type === 'household') {
    if (side !== 'player' || !year.household) return 'No household.';
    const error =
      [
        'awning',
        'writ',
        'hold',
        'first',
        'second',
        'seize',
        'pledge',
        'buyer',
        'repair',
        'settle',
      ].includes(order.action) ||
      /^(store|take|cart|trade|workshop|aid|claim|day)-/.test(order.action)
        ? transact(year, order.action)
        : routeOrder(year, order.action as RouteAction, routeSupport(year));
    if (error) return error;
  } else if (order.type === 'breakfast') {
    if (side !== 'player' || year.breakfast !== 'waiting') return 'The deal is closed.';
    const error = feedGuard(year, order.choice);
    if (error) return error;
  } else if (order.type === 'hero') {
    const error = heroOrder(year, side, order, favor);
    if (error) return error;
  } else if (order.type === 'ignite') {
    const error = ignite(year, side, order);
    if (error) return error;
  } else if (order.type === 'ashen') {
    const error = ashParley(year, side, order);
    if (error) return error;
  } else if (order.type === 'relic') {
    const error = useRelic(year, side, order.use);
    if (error) return error;
  } else if (order.type === 'siege') {
    // siege
    const error = siegeOrder(year, side, order, favor);
    if (error) return error;
  } else if (order.type === 'spy') {
    const error = sendSpy(year, side, order.target);
    if (error) return error;
  } else if (order.type === 'reward' || order.type === 'sway') {
    const error = captainOrder(year, side, order);
    if (error) return error;
  } else if (order.type === 'parley' || order.type === 'answer') {
    const error = negotiate(year, side, order);
    if (error) return error;
  } else if (order.type === 'bridge' && year.version >= 7) {
    const { crossing, repair } = order;
    if (
      (crossing !== -14 && crossing !== 14) ||
      typeof repair !== 'boolean' ||
      (year.tick >= span(year) - 10 &&
        !(year.land && (repair || (year.tick >= span(year) && year.tick < 2 * span(year) - 10))))
    )
      return 'The spring flood is ending.';
    if (repair ? year.bridge?.crossing !== crossing : !!year.bridge)
      return 'One crossing must stay open.';
    if (
      !year.units.some(
        (unit) =>
          unit.side === side &&
          !sidelined(year, unit) &&
          canDirect(year, unit) &&
          distance(unit, { x: 0, z: crossing }) < 8,
      )
    )
      return 'Bring a squad to the crossing.';
    const cost = repair ? 25 : 45;
    if (realm.gold < cost) return `You need ${cost} gold.`;
    if (repair && !repairFlood(year)) return 'Wait for the flood before repairing the bridge.';
    realm.gold -= cost;
    year.bridge = repair
      ? null
      : {
          crossing,
          closes: year.tick + 10,
          opens: Math.min(year.tick + 70, year.tick < span(year) ? span(year) : 2 * span(year)),
        };
    announce(
      year,
      `The ${crossing < 0 ? 'north' : 'south'} bridge ${repair ? 'is safe again.' : 'will burn in 10 seconds.'}`,
    );
  } else if (order.type === 'trade') {
    const error = trade(year, side, order);
    if (error) return error;
  } else if (order.type === 'build' && order.work !== 'improve') {
    if (order.place !== 'keep') return 'Build at your own keep.';
    const error = startWork(year, side, order.work);
    if (error) return error;
    if (seesKeep(year, other(side))) observeKeep(year, other(side));
  } else if (order.type === 'build') {
    const { place } = order;
    const village = year.villages?.find((site) => site.id === place);
    if (!village || order.work !== 'improve') return 'Choose a village to improve.';
    const reason = improveReason(village, realm, year.tick, side);
    if (reason) return reason;
    realm.timber! -= improvement.timber;
    realm.stone! -= improvement.stone;
    village.level = 2;
    announce(year, `${title(side)} improved ${village.name} to level 2.`, side);
  } else if (order.type === 'court') {
    const error = court(year, side, order);
    if (error) return error;
  } else if (order.type === 'raise') {
    const choices: Troop[] = year.villages ? baseKinds : kinds;
    if (!captains[order.army] || !Number.isInteger(order.army) || !choices.includes(order.kind))
      return 'Choose a captain and squad.';
    if (realm.captains) {
      const error = unavailable(realm.captains[order.army], year.tick);
      if (error) return error;
    }
    const { place } = order;
    const village = year.villages?.find((site) => site.id === place);
    if (
      order.place !== undefined &&
      (!village ||
        village.owner !== side ||
        village.level !== 2 ||
        village.burnedUntil > year.tick ||
        order.kind !== 'levy')
    )
      return 'Only raise Levies at a level 2 village you hold.';
    const cost = troops[order.kind];
    const reason = raiseReason(
      realm,
      year.units.filter((unit) => unit.side === side),
      year.tick,
      order.kind,
    );
    if (reason) return reason;
    if (year.villages) {
      realm.timber! -= cost.timber;
      realm.stone! -= cost.stone;
    }
    realm.gold -= cost.gold;
    realm.food -= cost.food;
    spawn(year, side, order.army, order.kind, village);
    const rider = realm.captains?.[order.army];
    if (rider && !rider.away && !rider.banner) rider.banner = year.units.at(-1)!.id;
  } else if (order.type === 'field') {
    if (year.relics && order.pos && (Object.is(order.pos.x, -0) || Object.is(order.pos.z, -0)))
      order = {
        ...order,
        pos: { x: order.pos.x === 0 ? 0 : order.pos.x, z: order.pos.z === 0 ? 0 : order.pos.z },
      };
    const { pos, stance, ids, avoidRing } = order;
    if (
      side === 'player' &&
      year.breakfast === 'waiting' &&
      (!year.household || year.journal.length < (year.priorOrders ?? 0)) &&
      pos &&
      distance(pos, keeps.player) > 18 &&
      (!year.household ||
        !Array.isArray(ids) ||
        year.units.some(
          (u) => u.side === side && ids.includes(u.id) && !year.household!.fed[u.army],
        )) &&
      stance !== 'back'
    )
      return 'Feed the guard before a long march.';
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.length > 12 ||
      !['hold', 'press', 'back'].includes(stance)
    )
      return 'Choose your squads.';
    const units = year.units.filter((unit) => unit.side === side && ids.includes(unit.id));
    if (units.length !== ids.length) return 'Select living squads of your own.';
    if (
      pos &&
      (!Number.isFinite(pos.x) ||
        !Number.isFinite(pos.z) ||
        Math.abs(pos.x) > 58 ||
        Math.abs(pos.z) > (year.relics ? wildLimit : year.ashen ? ashRules.limit : 30))
    )
      return 'Stay in the valley.';
    if (realm.captains) {
      const armies = new Set(units.map((unit) => unit.army));
      for (const army of armies) {
        const leader = realm.captains[army];
        const error = unavailable(leader, year.tick);
        if (error) return error;
        if (stance === 'press' && leader.loyalty === loyaltyRules.min)
          return `${leader.name}: I refuse to Press until my loyalty rises.`;
      }
      for (const army of armies) {
        const leader = realm.captains[army];
        if (mood(leader) === 'wavering')
          year.news.push({
            tick: year.tick,
            side,
            morale: true,
            text: `${leader.name}: I waver. Give me ${loyaltyRules.delay}s.`,
          });
      }
    }
    if (
      stance === 'press' &&
      year.ashen?.peace &&
      (pos ? sanctuary(year, pos) : units.some((unit) => sanctuary(year, unit)))
    )
      breakAshPeace(year, side, favor);
    if (stance === 'press' && year.parley?.truce) breakTerms(year, side, 'truce', favor);
    // Pick a crossing before spreading the formation. Small offsets around
    // the watershed otherwise send members of one patrol to opposite bridges.
    const via =
      side === 'player' &&
      year.household?.localStart &&
      pos &&
      stance !== 'back' &&
      units.length > 1 &&
      !river(pos) &&
      units.every((u) => !river(u) && u.x * pos.x < 0 && distance(u, units[0]) <= 6)
        ? units.reduce((sum, u) => sum + u.z + pos.z, 0) < 0
          ? -14
          : 14
        : undefined;
    units.forEach((unit, index) => {
      const leader = realm.captains?.[unit.army];
      const delay =
        (leader?.away ? 2 : 0) + (leader && mood(leader) === 'wavering' ? loyaltyRules.delay : 0);
      if (delay) {
        (unit.pending ??= []).push({
          due: year.tick + delay,
          ...(via && { via }),
          index,
          stance,
          ...(pos && { pos: point(pos) }),
          ...(avoidRing && { avoidRing }),
        });
      } else {
        delete unit.pending;
        direct(year, unit, index, stance, pos, avoidRing, via);
      }
    });
    if (realm.captains && stance === 'press' && crossesCareful(year, side, ids))
      for (const army of new Set(units.map((unit) => unit.army))) {
        const leader = realm.captains[army];
        if (leader.temper === loyaltyRules.careful && !leader.away)
          changeLoyalty(leader, false, 'Pressed outnumbered');
      }
  } else return 'Unknown order.';
  if (year.relics) holdLoyalty(year);
  if (realm.keep) hunger(year, side);
  if (year.intelligence) {
    const viewer = other(side);
    if (order.type === 'build' || order.type === 'raise' || order.type === 'court')
      observeOrder(year, viewer, order, eyes(year, viewer, false), keeps[side]);
    for (const observer of sides) refreshReport(year, observer);
  }
  if (order.type === 'field' && order.pos) order = { ...order, pos: point(order.pos) };
  year.journal.push({ tick: year.tick, side, command: structuredClone(order) });
  return null;
}

function direct(
  year: Year,
  unit: Squad,
  index: number,
  stance: Stance,
  pos?: Pos,
  avoidRing?: boolean,
  via?: number,
) {
  const { side } = unit;
  if (
    year.version >= 7 &&
    !year.realms[side].captains?.[unit.army].away &&
    (year.realms[side].captains?.[unit.army].temper ?? unit.army) === 2 &&
    !(side === 'player' && year.spoil === 'training') &&
    stance === 'back' &&
    !unit.repeat &&
    unit.stance !== 'back'
  ) {
    unit.repeat = true;
    return;
  }
  if (unit.repeat) unit.repeat = false;
  if (year.parley?.share && avoidRing) unit.respectShare = year.parley.share.id;
  else delete unit.respectShare;
  const resume = year.version >= 8 && unit.caution === -1 && stance === unit.stance && !pos;
  if (unit.caution) unit.caution = year.tick + 30;
  if (resume) return;
  if (via) unit.via = via;
  else delete unit.via;
  unit.stance = stance;
  const dest = stance === 'back' ? keeps[side] : pos;
  if (dest) {
    const angle = index * 2.4,
      offset = Math.sqrt(index) * 1.22 * (year.version >= 7 && side === 'enemy' ? -1 : 1);
    const limit = year.relics ? wildLimit : year.ashen ? ashRules.limit : 30;
    unit.goal = {
      x: clamp(dest.x + offset * Math.cos(angle), -58, 58),
      z: clamp(dest.z + offset * Math.sin(angle), -limit, limit),
    };
    if (year.tick < span(year) && river(unit.goal) && !ford(unit.goal))
      unit.goal.x = unit.goal.x < 0 ? -2.5 : 2.5;
  } else unit.goal = point(unit);
}

export type Eye = Pos & {
  radius: number;
  fires?: Land['fires'];
  revealEnemy?: boolean;
  relics?: ReturnType<typeof relicSight>;
};
function daylight(year: Year) {
  return (
    (year.tick >= 2 * span(year) ? -4 : year.tick >= span(year) ? 4 : 0) -
    (activeEvent(year)?.kind === 'fog' ? 4 : 0) -
    (year.world?.blizzard ? worldRules.blizzard.sight : 0)
  );
}
export function eyes(year: Year, side: Side, display = true): Eye[] {
  const light = daylight(year);
  const list: Eye[] = [
    { ...keeps[side], radius: 17 + light },
    { ...mills[side], radius: 11 + light },
  ];
  if (display && side === 'player' && year.council && year.tick < year.council.until)
    list[0].revealEnemy = true;
  const tower = year.seats.find((seat) => seat.id === year.realms[side].tower);
  if (tower) list.push({ ...point(tower), radius: 21 + light });
  if (!year.realms[side].mill) list.splice(1, 1);
  for (const seat of year.seats) {
    if (seat.oath !== side) continue;
    const watch = year.villages && seat.id === 'redreach' ? politics.watch : 0;
    list.push({ ...point(seat), radius: 12 + light + watch });
    if (watch && watch + light > 0)
      for (const village of year.villages!)
        if (village.region === seat.id) list.push({ ...point(village), radius: watch + light });
  }
  if (year.relics) list[0].relics = relicSight(year, side);
  if (year.land) list[0].fires = year.land.fires;
  return stormSight(year, list).concat(squadEyes(year, side, light));
}
export function squadEyes(year: Year, side: Side, light = daylight(year), holdingArmy?: number) {
  const list: Eye[] = [];
  let led = 0;
  for (const unit of year.units)
    if (unit.side === side) {
      const captain = !(led & (1 << unit.army));
      led |= 1 << unit.army;
      if (holdingArmy !== undefined && (unit.army !== holdingArmy || unit.stance !== 'hold'))
        continue;
      list.push({
        ...point(unit),
        radius:
          (unit.kind === 'moth'
            ? 22
            : (captain ? 15 : 12) * (unit.kind === 'scout' ? spyRules.scout.sight : 1)) +
          light +
          (high(unit) ? 4 : 0),
      });
    }
  if (year.land && list.length) list[0].fires = year.land.fires;
  return stormSight(year, list);
}
export function seesKeep(year: Year, side: Side) {
  return squadEyes(year, side, daylight(year)).some(
    (eye) => distance(eye, keeps[other(side)]) <= eye.radius,
  );
}
export function seen(list: Eye[], unit: Squad | Neutral | Wraith) {
  const light = list[0]?.relics;
  if (light && 'army' in unit && light.rival === unit.side) {
    if (light.beams & (1 << unit.army)) return true;
    if (light.hidden & (1 << unit.army)) return false;
  }
  if (list[0]?.revealEnemy && unit.side === 'enemy') return true;
  const hiding = !unit.moving && covered(unit, list[0]?.fires);
  return list.some(
    (eye) => (eye.x - unit.x) ** 2 + (eye.z - unit.z) ** 2 <= (hiding ? 3 : eye.radius) ** 2,
  );
}
function scout(year: Year, side: Side, outlaws: Neutral[]) {
  const list = eyes(year, side, false);
  const visible = year.units.filter((unit) => unit.side !== side && seen(list, unit));
  if (year.intelligence) recordSight(year, side, visible, list);
  const marks = year.marks[side].filter(
    (mark) => year.tick - mark.tick < 45 && !visible.some((unit) => unit.id === mark.id),
  );
  for (const unit of visible)
    marks.push({ ...point(unit), tick: year.tick, id: unit.id, kind: unit.kind });
  year.marks[side] = marks;
  const camp = campInSight(year, list);
  const targets: (Squad | Neutral | Wraith)[] = visible;
  if (year.ashen) for (const band of year.ashen.bands) if (seen(list, band)) targets.push(band);
  if (camp) targets.push(camp);
  for (const unit of outlaws) if (seen(list, unit)) targets.push(unit);
  const wagon = year.world?.wagon;
  if (wagon && year.tick < wagon.route.end && seen(list, wagon.cart)) targets.push(wagon.cart);
  return targets;
}
export function march(
  unit: Squad,
  goal: Pos,
  tick: number,
  version: Year['version'] = YEAR_VERSION,
  bridge: Year['bridge'] = null,
  wet = false,
  running = false,
  mapped = false,
  land?: Terrain,
  SEASON = 480,
  solid = false,
) {
  let to = goal;
  const highWater = land && flooded(land, tick);
  if (land?.crack && tick >= land.crack.start && tick < land.crack.end)
    to = iceRoute(unit, goal, land.crack.z);
  if ((tick < SEASON || highWater) && (unit.x * goal.x <= 0 || river(unit) || river(goal))) {
    const blocked = bridge && bridge.closes <= tick && bridge.opens > tick ? bridge.crossing : 0;
    const shared = goal === unit.goal && !river(unit) && !river(goal) ? unit.via : undefined;
    const crossing = blocked
      ? -blocked
      : (shared ??
        ((river(unit) ? unit.z : river(goal) ? goal.z : unit.z + goal.z) < 0 ? -14 : 14));
    const bank = unit.x < 0 ? -2.5 : 2.5;
    if (highWater && river(goal) && (!ford(goal) || Math.abs(goal.z - blocked) <= 2))
      to = { x: bank, z: river(unit) ? unit.z : goal.z };
    else if (blocked && river(unit) && Math.abs(unit.z - blocked) <= 2)
      to = { x: bank, z: blocked };
    else if (!river(unit) && Math.abs(unit.z - crossing) > 1.8) to = { x: bank, z: crossing };
    else if (river(goal) && Math.abs(goal.z - crossing) > 2) to = { x: bank, z: crossing };
    else if (!river(goal)) to = { x: Math.sign(goal.x) * 2.5, z: crossing };
  }
  // Around buildings on one bank only; the crossing rules above own the river.
  if (solid && !river(unit) && !river(to) && unit.x * to.x > 0) {
    const next = waypoint(unit, to);
    if (!river(next) && next.x * to.x > 0) to = next;
  }
  const length = distance(unit, to);
  const pace = version === 6 ? troops[unit.kind].speed : 0.45 + troops[unit.kind].speed * 0.19;
  const speed =
    pace *
    (river(unit) && tick < 2 * SEASON ? 0.5 : 1) *
    (wet ? worldRules.rain.pace : 1) *
    (running ? loyaltyRules.rout.pace : 1) *
    (mapped && !river(unit) ? 1.15 : 1) *
    (land ? landPace(land, unit) : 1) *
    hobble(unit);
  if (length <= speed) return point(to);
  const ratio = speed / length;
  return { x: unit.x + (to.x - unit.x) * ratio, z: unit.z + (to.z - unit.z) * ratio };
}
function battle(year: Year) {
  if (year.villages)
    for (const unit of year.units) {
      if (!unit.pending) continue;
      while (unit.pending.length && unit.pending[0].due <= year.tick) {
        const { index, stance, pos, avoidRing, via } = unit.pending.shift()!;
        direct(year, unit, index, stance, pos, avoidRing, via);
      }
      if (!unit.pending.length) delete unit.pending;
    }
  const peace = !!year.parley?.truce;
  const flood = year.version >= 8 && year.tick < span(year);
  const breached = { player: false, enemy: false };
  const hits = new Map<Squad, number>();
  if (year.land) landTick(year, hits);
  const strongest = new Map<Squad, { army: number; damage: number }>();
  const dueling = (unit: Squad | Neutral | Wraith) =>
    unit.side !== 'neutral' && year.realms[unit.side].captains?.[unit.army].fighting;
  const keepHits = new Set<Squad>();
  if (year.events?.neutral) neutralTurn(year, hits);
  if (year.ashen) ashAttacks(year, hits);
  // siege
  if (year.siege) siegeAttacks(year, hits);
  const outlaws = year.world ? bandits(year, hits) : [];
  const items = year.relics?.items;
  if (items) guardTurn(year, hits, outlaws);
  const sight = { player: scout(year, 'player', outlaws), enemy: scout(year, 'enemy', outlaws) };
  if (year.villages)
    for (const side of sides)
      holdTick(
        year,
        side,
        sight[side].filter((unit): unit is Squad => unit.side !== 'neutral'),
      );
  const movement = new Map<Squad, Pos>();
  year.shots = { player: [], enemy: [] };
  function strike(side: Side, from: Pos, target: Squad | Neutral | Wraith, amount: number) {
    if (target.side === 'neutral') target.damage[side] += amount;
    else {
      hits.set(target, (hits.get(target) ?? 0) + amount);
      if (!('kind' in from)) keepHits.add(target);
    }
    const shot = { from: point(from), to: point(target), side, fell: false };
    year.shots[side].push(shot);
    if (!('kind' in from) || sight[other(side)].includes(from as Squad))
      year.shots[other(side)].push(shot);
  }
  for (const side of sides) {
    // siege: towers cover the approach while the gate stands
    if (year.siege && year.siege.forts[side].gate.hp > 0) continue;
    const invader = sight[side].find(
      (unit) =>
        !dueling(unit) &&
        (!peace || unit.side === 'neutral') &&
        unit !== year.world?.wagon?.cart &&
        distance(unit, keeps[side]) < 12,
    );
    if (invader && year.tick % 2 === 0) strike(side, keeps[side], invader, 10);
  }
  for (const unit of year.units) {
    const { side, kind, army, stance } = unit;
    if (dueling(unit)) {
      hits.delete(unit);
      continue;
    }
    const rider = year.realms[side].captains?.[army];
    const temper = rider?.away ? -1 : (rider?.temper ?? army);
    const stats = troops[kind];
    const wet = inRain(year.world?.rain, unit, year.tick);
    const range =
      stats.range + (high(unit) ? 3 : 0) - (wet && kind === 'archer' ? worldRules.rain.range : 0);
    const foe = other(side);
    let target: Squad | Neutral | Wraith | undefined;
    let nearest = Infinity;
    for (const candidate of sight[side]) {
      if (dueling(candidate)) continue;
      if (peace && candidate.side !== 'neutral') continue;
      if (
        year.ashen?.peace &&
        candidate.side !== 'neutral' &&
        (sanctuary(year, unit) || sanctuary(year, candidate))
      )
        continue;
      if (candidate === year.world?.wagon?.cart && stance !== 'press') continue;
      const gap = distance(unit, candidate);
      if (
        candidate.side === 'neutral' &&
        candidate.id.startsWith('tomb-') &&
        gap > Math.max(8, range)
      )
        continue;
      if (gap < nearest) {
        nearest = gap;
        target = candidate;
      }
    }
    const wagon = year.world?.wagon;
    const looting = wagon && target === wagon.cart;
    const fightsSquads = kind !== 'ram' && stats.damage > 0;
    const shooting =
      fightsSquads &&
      target &&
      nearest <= (looting ? Math.min(range, parleyRules.plunder.range) : range);
    const fort = year.siege?.forts[foe];
    const siege =
      stats.siege > 0 &&
      !peace &&
      (distance(unit, keeps[foe]) <= range + 2 ||
        (!!fort &&
          (distance(unit, fort.gate) <= range + 3 ||
            fort.towers.some((tower) => tower.hp > 0 && distance(unit, tower) <= range + 3))));
    const fire = shelter(unit, side, year.realms[side].mill, year.seats);
    if (!fire && year.tick >= 2 * span(year)) unit.hp -= 0.25;
    if (year.realms[side].food <= 0 && !(side === 'player' && year.breakfast === 'waiting'))
      unit.hp -= 0.5;
    else if (fire && !shooting && year.tick - unit.hit > 6)
      unit.hp = Math.min(maxHealth(kind), unit.hp + (fire === 'home' ? 2 : 0.6));
    if (!sidelined(year, unit) && (shooting || siege) && year.tick - unit.fired >= 2) {
      unit.fired = year.tick;
      if (year.land && kind === 'kiln') sparks(year, unit);
      const leader = year.realms[side].captains?.[army];
      let power = 1;
      if (leader) {
        power = stats.damage * (year.realms[side].food ? 1 : 0.75);
        if (kind === 'kiln' && carries(items?.ember.holder, unit)) power *= 1.25;
        if (leader.banner === unit.id) power *= 1.1;
        if (!leader.away && fieldXP(leader) >= lord) power *= 1.1;
        if (
          !leader.away &&
          leader.specialty === 'Hunter' &&
          fieldXP(leader) >= veteran &&
          stance === 'press'
        )
          power *= 1.1;
      } else if (year.version === 6) {
        power = army === 0 && stance === 'press' ? 1.1 : army === 2 && stance === 'hold' ? 1.12 : 1;
      }
      // A company that has lost men strikes with fewer spears.
      const strength = 7 * power * (year.soldiers ? 0.5 + 0.5 * standing(unit) : 1);
      if (target && shooting) {
        const damage =
          strength *
          (target.kind === 'wraith'
            ? kind === 'kiln'
              ? 2
              : 1
            : counters(kind, target.kind)
              ? 1.7
              : 1);
        strike(side, unit, target, damage);
        if (looting) hits.set(unit, (hits.get(unit) ?? 0) + parleyRules.plunder.retaliation);
        if (leader && target.side !== 'neutral' && damage > (strongest.get(target)?.damage ?? 0))
          strongest.set(target, { army, damage });
      } else {
        const normal = flood ? Number(!breached[foe]) * power : strength;
        const raw = leader ? normal * stats.siege : normal;
        breached[foe] = true;
        // siege: gate and towers absorb hits until the gate falls or a ladder climbs
        if (year.siege && leader) {
          const hit = applySiegeHit(year, unit, foe, flood ? Math.min(1, raw) : raw, range, favor);
          for (const viewer of sides)
            if (viewer === side || sight[viewer].includes(unit))
              year.shots[viewer].push({
                from: point(unit),
                to: hit.to,
                side,
                fell: false,
                keepDamage: hit.keepDamage,
                ram: hit.ram,
              });
        } else {
          const damage = leader ? Math.min(year.keeps[foe], flood ? 1 : Infinity, raw) : raw;
          year.keeps[foe] = Math.max(0, year.keeps[foe] - damage);
          for (const viewer of sides)
            if (viewer === side || sight[viewer].includes(unit))
              year.shots[viewer].push({
                from: point(unit),
                to: keeps[foe],
                side,
                fell: false,
                ...(leader && { keepDamage: damage, ram: kind === 'ram' }),
              });
        }
      }
    }
    const charge =
      fightsSquads && year.version >= 7 && stance === 'press' && temper === 0 && nearest < 23;
    if (unit.caution === -1 && nearest >= 14) unit.caution = 0;
    if (
      year.version >= 7 &&
      temper === 1 &&
      stance !== 'back' &&
      nearest < 14 &&
      (unit.caution ?? 0) <= year.tick
    ) {
      const friends = year.units.filter(
        (ally) => ally.side === side && distance(ally, unit) < 14,
      ).length;
      if (
        sight[side].filter((foe) => foe !== year.world?.wagon?.cart && distance(foe, unit) < 14)
          .length > friends
      ) {
        if (unit.caution !== -1)
          announce(
            year,
            `${year.realms[side].captains?.[army].name ?? 'Nessa'}: Outnumbered. Give the order again to go on.`,
            side,
          );
        unit.caution = -1;
        continue;
      }
      unit.caution = 0;
    }
    const chase = fightsSquads && stance === 'press' && target && (charge || nearest <= 12);
    if ((stance === 'press' && (shooting || siege)) || year.land?.swept.includes(unit.id)) continue;
    const dest = march(
      unit,
      chase ? target! : unit.goal,
      year.tick,
      year.version,
      year.bridge,
      wet,
      (year.realms[side].captains?.[army].routUntil ?? 0) > year.tick,
      carries(items?.map.holder, unit),
      year.land,
      span(year),
      year.solid,
    );
    if (charge && !river(unit) && Math.abs(unit.x) > 4) {
      dest.x += (dest.x - unit.x) * 0.35;
      dest.z += (dest.z - unit.z) * 0.35;
    }
    const share = year.parley?.share;
    if (share && unit.respectShare === share.id && !sidelined(year, unit)) {
      const reserved = year.seats.find((seat) => seat.id === share.courts[foe])!;
      if (distance(dest, reserved) <= parleyRules.share.radius) {
        unit.stance = 'hold';
        unit.goal = point(unit);
        announce(year, `Stopped outside ${reserved.name} to honor the share.`, side);
        continue;
      }
    }
    movement.set(unit, dest);
    if (wet && distance(unit, dest) > 0.001) year.world!.stats[side].wet++;
  }
  for (const unit of year.units) {
    if (hits.has(unit)) unit.hit = year.tick;
    const protectedByWalls =
      year.realms[unit.side].keep?.built.includes('walls') && distance(unit, keeps[unit.side]) <= 9;
    const leader = year.realms[unit.side].captains?.[unit.army];
    const blows =
      (hits.get(unit) ?? 0) *
      (carries(items?.aegis.holder, unit) ? 0.85 : 1) *
      (leader?.specialty === 'Shield' &&
      !leader.away &&
      fieldXP(leader) >= veteran &&
      unit.stance === 'hold'
        ? 0.9
        : 1) *
      (protectedByWalls ? 0.8 : year.version === 6 && unit.army === 1 ? 0.9 : 1);
    unit.hp -= year.soldiers && !unit.guard ? scaleDamage(unit.kind, blows) : blows;
    const dest = movement.get(unit);
    unit.moving = !!dest && distance(unit, dest) > 0.001;
    if (unit.hp <= 0) {
      if (
        hits.has(unit) &&
        distance(unit, year.seats[3]) < 10 &&
        sight[other(unit.side)].includes(unit)
      ) {
        const nearby = year.units.filter((fighter) => distance(fighter, year.seats[3]) < 10);
        if (nearby.filter((fighter) => fighter.side === unit.side).length * 2 >= nearby.length)
          prove(year, year.seats[3], other(unit.side), 'fighters won a fair fight at my gates');
      }
      year.realms[unit.side].lost++;
      if (hits.has(unit))
        year.facts?.losses.push({ tick: year.tick, side: unit.side, ...point(unit) });
      if (year.land && hits.has(unit)) battlefield(year, unit);
      if (leader) casualty(year, unit.side, unit.army, false);
      announce(
        year,
        `${leader?.name ?? captains[unit.army].name} lost the ${troops[unit.kind].name}${hits.has(unit) ? ' in battle' : year.realms[unit.side].food ? ' to frost' : ' to hunger'}.`,
        unit.side,
      );
      for (const side of sides) {
        for (const shot of year.shots[side]) if (distance(shot.to, unit) === 0) shot.fell = true;
        if (sight[side].includes(unit))
          year.marks[side] = year.marks[side].filter((mark) => mark.id !== unit.id);
      }
      if (ford(unit) && Math.abs(unit.x) < 6 && hits.has(unit))
        remember(
          year,
          4,
          `${clock(year.tick)} · ${unit.side === 'player' ? 'Your' : 'Veyra’s'} ${troops[unit.kind].name} fell at the ${unit.z < 0 ? 'north' : 'south'} ford.`,
        );
    } else if (dest) Object.assign(unit, dest);
  }
  for (const [target, hit] of strongest)
    if (target.hp <= 0) {
      earn(year, other(target.side), hit.army, 'kill', troops[target.kind].name);
      casualty(year, other(target.side), hit.army, true);
    }
  if (year.heroes)
    for (const unit of year.units)
      if (unit.hp <= 0) bannerDown(year, unit, strongest.has(unit) || keepHits.has(unit));
  if (year.events?.neutral) settleCamp(year, favor);
  if (items) {
    for (const unit of year.units) if (unit.hp <= 0) lostArmy(year, unit);
    holdLoyalty(year);
  }
  year.units = year.units.filter((unit) => unit.hp > 0);
  if (year.villages) moraleTick(year);
  if (year.world) settleWorld(year, favor);
}
function occupation(year: Year, seat: Seat) {
  let present = 0;
  let troopsHere = 0;
  for (const unit of year.units)
    if (distance(unit, seat) < 4.5 && !sidelined(year, unit)) {
      present |= unit.side === 'player' ? 1 : 2;
      troopsHere++;
    }
  if (seat.guard !== 'neutral' && !(present & (seat.guard === 'player' ? 1 : 2)))
    seat.guard = 'neutral';
  const sole = present === 1 ? 'player' : present === 2 ? 'enemy' : 'neutral';
  if (seat.taking !== sole) seat.drill = 0;
  if (seat.taking !== sole || sole === 'neutral' || seat.guard === sole) seat.seconds = 0;
  seat.taking = sole;
  if (sole !== 'neutral' && sole !== seat.guard) seat.seconds++;
  if (year.version >= 7) hearingTick(year, seat, sole, troopsHere);
  if (
    sole !== 'neutral' &&
    sole !== seat.guard &&
    (year.version === 6
      ? seat.seconds >= 8
      : year.tick >= assembly(year.tick, year.seats, seat, sole, year) &&
        seat.seconds >= guardTime(year.tick, year) &&
        seat.willing !== sole)
  ) {
    seat.guard = sole;
    atCourt(year, sole, seat, 'guard');
    seat.seconds = 0;
  }
  swear(year, seat);
}
function courtTick(year: Year, side: Side) {
  const realm = year.realms[side];
  if (
    year.tick % 5 === 0 &&
    !localLife(year) &&
    !(year.breakfast === 'waiting' && side === 'player')
  ) {
    receipt(year, side, 'Tax', 'gold', Math.min(7, 500 - realm.gold));
    realm.gold = Math.min(500, realm.gold + 7);
    const mouths = year.units.filter((unit) => unit.side === side).length;
    const raided =
      !year.parley?.truce &&
      year.units.some(
        (unit) =>
          unit.side !== side &&
          unit.kind !== 'scout' &&
          !sidelined(year, unit) &&
          distance(unit, mills[side]) < 5,
      );
    if (year.version >= 7 && raided && realm.mill) {
      realm.mill -= 10;
      if (!realm.mill) announce(year, 'The mill fell. Rebuild it for 45 gold.', side);
    }
    const limit = capacity(realm, 'food');
    const stored =
      year.tick >= 2 * span(year) ? Math.min(realm.reserve, 4, Math.max(0, limit - realm.food)) : 0;
    realm.reserve -= stored;
    const mill = raided || !realm.mill ? 0 : season(year.tick, year) === 'Summer' ? 20 : 10;
    const harvest = realm.keep?.built.includes('granary') ? mill * 1.25 : mill;
    const eaten = upkeep(mouths, !!realm.keep && year.tick >= 2 * span(year));
    receipt(year, side, 'Reserve', 'food', stored);
    receipt(year, side, 'Mill', 'food', Math.min(harvest, limit - realm.food - stored + eaten));
    receipt(year, side, 'Upkeep', 'food', -Math.min(eaten, realm.food + stored + harvest));
    realm.food = clamp(realm.food + stored + harvest - eaten, 0, limit);
  }
  if (realm.promise && realm.promise.due <= year.tick) {
    const seat = year.seats.find((site) => site.id === realm.promise!.place)!;
    const trust = realm.word,
      support = seat.favor;
    const delivered = realm.food >= 30;
    realm.promise = null;
    if (delivered) {
      realm.food -= 30;
      realm.kept++;
      realm.word = Math.min(10, realm.word + 2);
      const pledges = ++seat.hearings[side].pledges;
      if (seat.id === 'glasscourt' && (pledges >= 2 || realm.food < 30))
        prove(year, seat, side, 'word held under strain');
      if (seat.id === 'elderfen' && realm.mill) prove(year, seat, side, 'mill supplied our bakers');
      if (seat.id === 'highmere') prove(year, seat, side, 'grain filled our winter stores');
      favor(year, seat, side, 5, 'promised grain arrived');
      announce(year, `Promise kept at ${seat.name}. Word rose.`, side);
    } else {
      realm.broken++;
      note(year, seat.id, side, 'broken promise');
      year.facts?.breaches.push({
        tick: year.tick,
        text: `${title(side)} broke a grain promise to ${seat.name}`,
        word: Math.min(4, realm.word),
        favor: Math.min(7, leaning(seat, side) + 16),
      });
      // houses: traits change broken-promise cost
      const wordLoss = brokenCost(year, seat, 4);
      const favorLoss = brokenCost(year, seat, 7);
      realm.word = Math.max(0, realm.word - wordLoss);
      favor(year, seat, side, -favorLoss, 'rival broke a promise');
      announce(year, `No grain for ${seat.name}. Word fell.`, side);
      if (year.version >= 8)
        announce(year, `${title(side)} broke a grain promise to ${seat.name}.`, other(side));
    }
    if (side === 'player' && year.household) {
      const result = delivered
        ? `${seat.name} received 30 food.`
        : `You lacked 30 food for ${seat.name}.`;
      const change = (n: number) => (n > 0 ? '+' + n : String(n));
      householdReceipt(
        year,
        `${result} Trust ${change(realm.word - trust)} · Support ${change(seat.favor - support)}`,
      );
    }
  }
  if (localLife(year)) return;
  const calls = year.calls[side];
  const room = 3 - attention(year, side);
  for (let index = room; index < calls.length; index++)
    calls[index].expires = Math.min(voteDeadline(year), calls[index].expires + 1);
  while (calls.length && calls[0].expires <= year.tick)
    reportCall(year, side, calls.shift()!, 'expired');
  if (year.tick % 15 || year.tick >= voteDeadline(year) || calls.length >= room) return;
  const turn = year.tick / 15;
  const roll = Math.imul(year.seed ^ Math.imul(turn, 2654435761), 1597334677) >>> 0;
  const seat = year.seats[(turn * 3 + year.seed) % 5];
  const need = (['gold', 'food', 'escort', 'trade'] as const)[roll >>> 30];
  calls.push({
    id: turn,
    place: seat.id,
    need,
    expires: Math.min(voteDeadline(year), year.tick + 29),
  });
  reportCall(year, side, calls.at(-1)!, 'opened');
}
function verdict(year: Year): Side | 'draw' {
  if (year.version === 6)
    return year.end === 'keep'
      ? 'draw'
      : (sides.find((side) => count(year.seats, side) >= 3) ?? 'draw');
  const lead =
    count(year.seats, 'player') - count(year.seats, 'enemy') ||
    year.realms.player.word - year.realms.enemy.word ||
    year.keeps.player - year.keeps.enemy ||
    year.seats.reduce((sum, seat) => sum + seat.favor, 0);
  return lead === 0 ? sides[year.seed % 2] : lead > 0 ? 'player' : 'enemy';
}
export function localLife(year: Year) {
  const h = year.household;
  return !!h?.localStart && !h.atWar;
}
export function stepYear(year: Year, ticks = 1) {
  for (let index = 0; index < ticks && !year.winner; index++) {
    year.tick++;
    const h = year.household;
    if (
      h?.localStart &&
      !h.atWar &&
      h.fed.some(Boolean) &&
      year.realms.player.word >= 2 &&
      year.seats.some((s) => s.oath === 'player')
    ) {
      h.atWar = true;
      h.holdIron = true;
      householdReceipt(
        year,
        'A town backs your guards. Pharah can now send troops across the river.',
      );
    }
    const local = localLife(year);
    if (!local && year.breakfast === 'waiting' && year.tick >= 300 && !year.household?.holdIron)
      feedGuard(year, 'sell', true);
    if (year.bridge?.opens === year.tick) {
      year.bridge = null;
      announce(year, 'Both crossings are open again.');
    }
    if (year.events) eventTick(year);
    if (year.world) worldTick(year);
    if (year.prices) {
      if (year.tick % 15 === 0) drift(year.prices);
      for (const side of sides) keepTick(year, side);
    }
    battle(year);
    if (year.household) routesTick(year, routeSupport(year), span(year));
    if (year.heroes) heroTick(year);
    if (year.ashen) ashTick(year, favor);
    // siege
    if (year.siege) siegeTick(year, favor);
    for (const seat of year.seats) {
      if (!local) occupation(year, seat);
      else if (h?.fed.some(Boolean)) {
        // A local council can back a worker before an army can occupy it.
        const patrol = year.units.filter(
          (u) =>
            u.side === 'player' &&
            canDirect(year, u) &&
            distance(u, seat) < 4.5 &&
            !sidelined(year, u),
        );
        const side = patrol.length ? 'player' : 'neutral';
        seat.seconds = patrol.length ? seat.seconds + 1 : 0;
        seat.taking = side;
        hearingTick(year, seat, side, patrol.length);
        swear(year, seat);
      }
    }
    for (const side of sides) courtTick(year, side);
    if (year.villages) {
      for (const village of year.villages) {
        if (year.ashen?.blight[village.id]) tendBlight(year, village);
        else tendVillage(year, village, season(year.tick, year));
        // siege: camps cut village income in half
        if (year.siege) siegeYield(year, village);
      }
      resolveAppeals(year, reach, favor);
      payCourts(year, span(year));
      for (const side of sides) {
        hunger(year, side);
        if (seesKeep(year, side)) observeKeep(year, side);
      }
    }
    if (year.parley) parleyTick(year, favor);
    // houses
    if (year.houses) {
      housesTick(year, favor);
      holdPacts(year);
    }
    // siege: banners marching home can leave a relic army empty
    if (year.siege && year.relics) reclaimOrphanRelics(year);
    fear(year);
    if (year.intelligence)
      for (const side of sides) {
        intelligenceTick(year, side, (action) => {
          const who = side === 'player' ? 'Veyra' : 'Pharah';
          switch (action.type) {
            case 'raise':
              return `${who} raised ${troops[action.kind].name}.`;
            case 'build':
              return `${who} began a ${design(action.building).name}.`;
            case 'offer':
              return `${who} made an offer at ${year.seats.find((seat) => seat.id === action.court)!.name}.`;
            case 'improve':
              return `${who} improved ${action.name}.`;
          }
        });
      }
    if (year.tick === 2 * span(year)) {
      const lead = count(year.seats, 'player') - count(year.seats, 'enemy');
      year.summer = lead === 0 ? 'neutral' : lead > 0 ? 'player' : 'enemy';
    }
    if (year.relics) relicTick(year, favor);
    if (!year.winner && (!year.keeps.player || !year.keeps.enemy)) {
      year.end = 'keep';
      year.winner =
        year.keeps.player === year.keeps.enemy
          ? verdict(year)
          : year.keeps.player
            ? 'player'
            : 'enemy';
      remember(
        year,
        10,
        `${clock(year.tick)} · ${year.winner === 'draw' ? 'Both keeps fell' : title(year.winner) + ' took the rival keep'}.`,
      );
    } else if (!year.winner && year.openCampaign && h?.atWar) {
      const majority = sides.find((side) => count(year.seats, side) > year.seats.length / 2);
      if (majority) {
        year.end = 'oaths';
        year.winner = majority;
      }
    } else if (!year.winner && year.tick === voteDeadline(year)) {
      year.end = 'oaths';
      year.winner = verdict(year);
    }
    if (year.soldiers)
      for (const unit of year.units)
        settle(
          unit,
          year.tick,
          unit.hit === year.tick,
          shelter(unit, unit.side, year.realms[unit.side].mill, year.seats) === 'home',
        );
    if (year.events) afterEvents(year);
    if (year.facts && (year.tick % 15 === 0 || year.winner)) sample(year);
    if (year.winner && year.version === BASE_VERSION) year.bequest = buildLegacy(year);
  }
  return year;
}
export function recordYear(year: Year) {
  const commands: Entry<BattleOrder>[] = [];
  const economy: (Entry<EconomyOrder> & { index: number })[] = [];
  for (const row of year.journal) {
    if (
      row.command.type === 'household' ||
      row.command.type === 'breakfast' ||
      row.command.type === 'build' ||
      row.command.type === 'hero' ||
      row.command.type === 'ignite' ||
      row.command.type === 'ashen' ||
      row.command.type === 'relic' ||
      row.command.type === 'siege' ||
      row.command.type === 'spy' ||
      row.command.type === 'trade' ||
      row.command.type === 'reward' ||
      row.command.type === 'sway' ||
      row.command.type === 'parley' ||
      row.command.type === 'answer'
    )
      economy.push({ ...row, command: row.command, index: commands.length });
    else commands.push({ ...row, command: row.command });
  }
  return {
    version: year.version,
    seed: year.seed,
    options: {
      spoil: year.spoil,
      ...(year.breakfast && { heir: true }),
      ...(year.household && {
        winter: true,
        priorOrders: year.priorOrders ?? 0,
        priorSale: !!year.priorSale,
        ...(year.household.localStart && { localStart: true }),
        ...(year.openCampaign && { openCampaign: true }),
      }),
      ...(year.pace && { pace: year.pace }),
      ...(year.legacy && { legacy: structuredClone(year.legacy) }),
      ...(year.world && { schedule: structuredClone(year.world.schedule) }),
      ...(year.events && { events: year.events.mode }),
      ...(year.council && { demo: true }),
      ...(year.soldiers && { soldiers: true }),
      ...(year.solid && { solid: true }),
    },
    ticks: year.tick,
    commands: structuredClone(commands),
    ...(year.villages && { economy: structuredClone(economy) }),
    ...(year.council && { reports: structuredClone(year.council.reports) }),
  };
}
export function replayYear(data: ReturnType<typeof recordYear>) {
  if (
    (data.version !== 6 &&
      data.version !== 7 &&
      data.version !== YEAR_VERSION &&
      data.version !== BASE_VERSION) ||
    !Number.isInteger(data.ticks) ||
    data.ticks < 0 ||
    // Bound imported replay work independently of the campaign victory rules.
    data.ticks >
      (data.options?.winter === true && data.options.heir === true
        ? data.options.localStart === true && data.options.openCampaign === true
          ? 86400
          : 2880
        : THAW) ||
    !Array.isArray(data.commands) ||
    data.commands.length > 50000
  )
    throw Error('Invalid year.');
  const year = newYear(data.seed, data.options.spoil, data.version, data.options);
  if (year.household) {
    if (data.options.localStart === true) {
      year.household.localStart = true;
      if (data.options.openCampaign === true) year.openCampaign = true;
    }
    year.priorOrders =
      data.options.priorOrders ?? data.commands.length + (data.economy?.length ?? 0);
    year.priorSale = data.options.priorSale ?? data.ticks >= 300;
    if (
      !Number.isInteger(year.priorOrders) ||
      year.priorOrders < 0 ||
      year.priorOrders > data.commands.length + (data.economy?.length ?? 0)
    )
      throw Error('Invalid campaign history.');
  }
  const reports = data.reports ?? [];
  const economy = data.economy ?? [];
  if (
    (data.version === BASE_VERSION && 'builds' in data) ||
    !Array.isArray(economy) ||
    economy.length + data.commands.length > 50000
  )
    throw Error('Invalid or obsolete economy orders.');
  if (!Array.isArray(reports) || reports.length > seasons.length) throw Error('Invalid reports.');
  let next = 0,
    work = 0;
  for (let index = 0; index <= data.commands.length; index++) {
    while (work < economy.length && economy[work].index === index) {
      const { tick, side, command } = economy[work++];
      if (
        !Number.isInteger(tick) ||
        tick < year.tick ||
        tick > data.ticks ||
        (command.type !== 'household' &&
          command.type !== 'breakfast' &&
          command.type !== 'build' &&
          command.type !== 'hero' &&
          command.type !== 'ignite' &&
          command.type !== 'ashen' &&
          command.type !== 'relic' &&
          command.type !== 'siege' &&
          command.type !== 'spy' &&
          command.type !== 'trade' &&
          command.type !== 'reward' &&
          command.type !== 'sway' &&
          command.type !== 'parley' &&
          command.type !== 'answer')
      )
        throw Error('Invalid economy order.');
      stepYear(year, tick - year.tick);
      if (issue(year, side, command)) throw Error('Invalid economy order.');
    }
    while (next < reports.length && reports[next].index === index) {
      const { tick, side, command, plan } = reports[next++];
      if (
        !Number.isInteger(tick) ||
        tick < year.tick ||
        tick > data.ticks ||
        command.type !== 'name'
      )
        throw Error('Invalid report.');
      stepYear(year, tick - year.tick);
      if (issue(year, side, command, plan)) throw Error('Invalid plan.');
    }
    if (index === data.commands.length) break;
    const row = data.commands[index];
    if (!Number.isInteger(row.tick) || row.tick < year.tick || row.tick > data.ticks)
      throw Error('Invalid order time.');
    stepYear(year, row.tick - year.tick);
    if (issue(year, row.side, row.command)) throw Error('Invalid order.');
  }
  if (next !== reports.length) throw Error('Invalid report order.');
  if (work !== economy.length) throw Error('Invalid economy order.');
  stepYear(year, data.ticks - year.tick);
  if (year.tick !== data.ticks) throw Error('Invalid end time.');
  return year;
}
