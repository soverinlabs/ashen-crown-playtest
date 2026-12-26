import { fieldXP, lord, rank, traits, veteran, type Trait } from './captains';
// Heroes
import { carryHeir, heroLines, successor } from './heroes';
import type { Region } from './courts';
import { clamp } from './data';
import type { Village } from './holdings';
import { design, type Building } from './keep';
import { troops, type Troop } from './troops';
import type { Side } from './types';
import { chronicle, sides, title, type Year } from './year';

export const legacyRules = {
  history: 10,
  favor: {
    defended: 1,
    avenged: 1,
    'broken truce': -1,
    'broken share': -1,
    raided: -1,
    tribute: 0,
  },
  limit: 2,
  loyalty: 5,
  lastMinute: 60,
  rebuild: 60,
  counterUntil: 120,
  supplyPriority: 20,
  recruits: { commander: 'warden', archer: 'commander' },
  workshop: {
    warden: 'kilnYard',
    kiln: 'mothLoft',
    moth: 'fletcher',
    levy: 'fletcher',
    commander: 'market',
    archer: 'market',
    ram: 'walls',
    scout: 'market',
  },
  answer: {
    kilnYard: 'mothLoft',
    mothLoft: 'fletcher',
    market: 'kilnYard',
    granary: 'market',
    walls: 'siegeYard',
    fletcher: 'market',
    siegeYard: 'walls',
  },
  village: { farm: 'market', wood: 'fletcher', quarry: 'mothLoft' },
} as const;

type Deed = keyof typeof legacyRules.favor;
type Account = Partial<Record<Deed, number>>;
type Opening = { village?: Village['kind']; building?: Building; squad?: Troop };
type Service = {
  temper?: number;
  name: string;
  rank: ReturnType<typeof rank>;
  expired?: boolean;
  trait: Trait | null;
  fate: 'stood' | 'swayed' | 'routed';
};
export type Legacy = {
  winner: NonNullable<Year['winner']>;
  end: NonNullable<Year['end']>;
  courts: Record<Region, Record<Side, Account>>;
  captains: Record<Side, Service[]>;
  opening: Opening;
  ruins: string[];
  lines: string[];
};

export function buildLegacy(year: Year): Legacy {
  if (!year.winner || !year.end || !year.politics) throw Error('Finish a base war first.');
  const opening: Opening = {};
  if (year.firstVillage) opening.village = year.firstVillage;
  for (const { side, command } of year.journal) {
    if (side !== 'player') continue;
    if (command.type === 'raise') opening.squad ??= command.kind;
    if (command.type === 'build' && command.work !== 'improve') opening.building ??= command.work;
  }
  const service = (side: Side): Service[] =>
    year.realms[side]
      .captains!.map((leader) =>
        leader.away?.kind === 'fallen' ? successor(side, leader.away.heir) : leader,
      )
      .map((captain) => ({
        temper: captain.temper,
        name: captain.name,
        rank: rank(captain.xp),
        ...(captain.inherited === lord && fieldXP(captain) < lord && { expired: true }),
        trait: captain.specialty,
        fate: captain.asideUntil ? 'swayed' : captain.routUntil > year.tick ? 'routed' : 'stood',
      }));
  return {
    winner: year.winner,
    end: year.end,
    courts: structuredClone(year.politics.history),
    captains: { player: service('player'), enemy: service('enemy') },
    opening,
    ruins: year
      .villages!.filter(
        (site) => site.lastBurn !== undefined && year.tick - site.lastBurn < legacyRules.lastMinute,
      )
      .map((site) => site.id),
    lines: [...chronicle(year), ...heroLines(year)],
  };
}

export function rememberedFavor(account: Account) {
  const { favor, limit } = legacyRules;
  const total = (Object.keys(favor) as Deed[]).reduce(
    (sum, deed) => sum + favor[deed] * (account[deed] ?? 0),
    0,
  );
  return clamp(total, -limit, limit);
}

export function courtBias(court: Legacy['courts'][Region]) {
  return clamp(
    rememberedFavor(court.player) - rememberedFavor(court.enemy),
    -legacyRules.limit,
    legacyRules.limit,
  );
}

export function counterOpening({ building, squad, village }: Opening) {
  if (squad && squad !== 'levy' && squad !== 'scout') return legacyRules.workshop[squad];
  if (building) return legacyRules.answer[building];
  if (squad) return legacyRules.workshop[squad];
  if (village) return legacyRules.village[village];
}

export function counterRecruit({ squad }: Opening) {
  if (squad === 'commander' || squad === 'archer') return legacyRules.recruits[squad];
}

const descriptions: Record<Deed, string> = {
  defended: 'defended a village',
  avenged: 'avenged a village',
  raided: 'burned a village',
  'broken share': 'broke a share',
  'broken truce': 'broke a truce',
  tribute: 'received tribute',
};

export function inherit(year: Year, legacy: Legacy) {
  year.legacy = structuredClone(legacy);
  const announce = (text: string) => year.news.push({ tick: year.tick, text, legacy: true });
  const memories = new Map<string, string[]>();
  for (const seat of year.seats) {
    const court = legacy.courts[seat.id];
    const bias = courtBias(court);
    seat.favor += bias;
    if (!bias) continue;
    const reasons: string[] = [];
    for (const side of sides) {
      const account = court[side];
      if (!rememberedFavor(account)) continue;
      for (const deed of Object.keys(descriptions) as Deed[]) {
        const worth = legacyRules.favor[deed];
        const times = account[deed];
        if (!worth || !times) continue;
        reasons.push(
          `${title(side)} ${descriptions[deed]} (${worth > 0 ? '+' : '−'}1${times > 1 ? ` × ${times}` : ''})`,
        );
      }
    }
    const line = `${reasons.join('; ')}. Start with ${Math.abs(bias)} favor for ${bias > 0 ? 'you' : 'Veyra'} (cap ${legacyRules.limit}).`;
    const names = memories.get(line) ?? [];
    names.push(seat.name);
    memories.set(line, names);
  }
  for (const [line, names] of memories) {
    const last = names.pop();
    announce(`${names.length ? names.join(', ') + ' and ' : ''}${last} · ${line}`);
  }
  let returning = false;
  for (const side of sides) {
    for (const [army, past] of legacy.captains[side].slice(0, 3).entries()) {
      if (past.temper === undefined) continue;
      const heir = carryHeir(side, past.name, past.temper);
      if (heir) {
        year.realms[side].captains![army] = heir;
        announce(`${heir.name} returns to lead the army. ${heir.nature}.`);
      }
    }
    for (const leader of year.realms[side].captains!) {
      const past = legacy.captains[side].find((entry) => entry.name === leader.name);
      if (!past) continue;
      if (past.rank !== 'Captain' && past.trait) {
        returning = true;
        leader.inherited = leader.xp = past.rank === 'Lord' && !past.expired ? lord : veteran;
        leader.specialty = past.trait;
        announce(
          `${leader.name} returns as ${rank(leader.xp)} · ${past.trait}. ${traits[past.trait]}`,
        );
      }
      if (past.fate === 'swayed') {
        leader.loyalty = legacyRules.loyalty;
        leader.reason = 'Swayed last year';
        announce(`${leader.name} was swayed last year. Loyalty ${leader.loyalty}.`);
      }
    }
  }
  if (returning)
    announce(
      `XP starts fresh. Hunter and Shield activate at ${veteran} XP. At ${lord}, Lords gain +10% damage, prevent routs and keep their title next year.`,
    );
  for (const site of year.villages!) {
    if (!legacy.ruins.includes(site.id)) continue;
    site.burnedUntil = legacyRules.rebuild;
    announce(`${site.name} lies in ruins. Claim it after ${site.burnedUntil}s.`);
  }
  const { village, building, squad } = legacy.opening;
  const answer = counterOpening(legacy.opening);
  if (answer) {
    const moves = [village, building && design(building).name, squad && troops[squad].name].filter(
      Boolean,
    );
    const recruit = counterRecruit(legacy.opening);
    const plan = recruit
      ? `${troops[recruit].name} and a ${design(answer).name}`
      : `a ${design(answer).name}`;
    announce(`Veyra: “You opened with ${moves.join(', ')}. I’ll answer with ${plan}.”`);
  }
  if (!year.news.some((line) => line.legacy)) announce('No old debts remain.');
}
