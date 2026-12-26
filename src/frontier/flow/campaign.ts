import { claimTime } from '../../sim/holdings';
import {
  voteDeadline,
  span,
  clock,
  count,
  decisionAt,
  DEED_TIME,
  escort,
  gifts,
  keeps,
  OATH_FAVOR,
  type Seat,
  type Year,
} from '../../sim/year';
import { unavailable } from '../../sim/loyalty';
import type { Point } from './camera';
import type { Intel } from './survey';
import { shards, shardPoint, winterCrown } from './reckoning';
import { hunt } from './hunt';
import { farmCredit } from './tithe';

export const ford = { x: 0, z: -14 };
export const fen = (info: Intel) => info.villages!.find((site) => site.id === 'fenacre')!;
export const near = (one: Point, two: Point) => Math.hypot(one.x - two.x, one.z - two.z);

export function posted(info: Intel, seat: Seat) {
  return escort(
    info.own.filter((unit) => {
      const captain = info.realm.captains?.[unit.army];
      return !captain || !unavailable(captain, info.tick);
    }),
    seat,
  );
}

export function gift(info: Intel, seat: Seat) {
  const cost = gifts.gift.gold;
  const wait = Math.max(0, info.realm.ready - info.tick);
  const gain = Math.min(16 - seat.favor, gifts.gift.favor * (info.fear === 'player' ? 2 : 1));
  return { gain, cost, wait, short: Math.max(0, cost - Math.floor(info.realm.gold)) };
}

export function contested(info: Intel, seat: Seat) {
  return (
    info.foes.some((foe) => near(foe, seat) < 4.5) &&
    info.own.some((unit) => near(unit, seat) < 4.5)
  );
}

export function allegiance(seat: Seat) {
  if (seat.guard !== 'neutral' || seat.willing !== seat.oath) {
    const guard = { player: 'Your guard', enemy: 'Pharah’s guard', neutral: 'Unguarded' }[
      seat.guard
    ];
    const consent = { player: 'Chose you', enemy: 'Chose Pharah', neutral: 'Undecided' };
    return `${guard} · ${consent[seat.willing]}`;
  }
  return { player: 'Supports you', enemy: 'Supports Pharah', neutral: 'Undecided' }[seat.oath];
}

export function score(info: Intel) {
  const ours = count(info.seats, 'player'),
    theirs = count(info.seats, 'enemy');
  return ours === theirs
    ? `Votes tied ${ours}–${theirs}`
    : ours > theirs
      ? `You lead ${ours}–${theirs}`
      : `Pharah leads ${theirs}–${ours}`;
}

export function requirement(info: Intel, seat: Seat, inCourt = false) {
  const hearing = seat.hearings.player;
  const here = seat.taking === 'player';
  const promise = info.realm.promise;
  if (seat.willing === 'player' && seat.guard === 'enemy')
    return 'They support you. Remove Pharah’s troops.';
  if (contested(info, seat)) return 'Both armies are here. Defeat Pharah’s troops.';
  if (seat.oath === 'player') {
    const pact = info.houses?.pacts.player;
    if (pact?.place === seat.id)
      return `Marriage agreement · ${clock(pact.until - info.tick)} left`;
    return seat.guard === 'player' ? 'Your troops control the gate' : 'Supports you';
  }
  if (hearing.proof) {
    if (hearing.listening < 0) return 'They accepted your evidence. Clear enemy troops and visit.';
    if (seat.favor < OATH_FAVOR) {
      const { wait, short } = gift(info, seat);
      const need = OATH_FAVOR - seat.favor;
      if (wait) return `Need ${need} support · Negotiate again in ${wait}s`;
      if (short) return `Need ${need} support · Gift needs ${short} more gold`;
      return `Need ${need} support · Ready to negotiate`;
    }
    const vote = decisionAt(info.tick, info.seats, seat, 'player', info);
    const wait = info.realm.ready - info.tick;
    if (!inCourt && wait > 0 && vote && vote > info.tick)
      return `Keep ${OATH_FAVOR} support · Earliest vote ${clock(vote - info.tick)} · Next meeting in ${wait}s`;
    return vote && vote > info.tick
      ? `Earliest vote in ${clock(vote - info.tick)} · Keep ${OATH_FAVOR} support`
      : `Wait for the vote · Keep ${OATH_FAVOR} support`;
  }
  if (seat.id === 'redreach') {
    const tower = posted(info, seat) && info.realm.gold >= 60;
    const patrol = here ? `Patrol ${seat.seconds}/${DEED_TIME}s` : 'Guard the road';
    return tower
      ? `${patrol} · Tower available`
      : `${patrol} · ${DEED_TIME - (here ? seat.seconds : 0)}s left`;
  }
  if (seat.id === 'saltmere') return `Train three squads · ${here ? seat.drill : 0}/${DEED_TIME}s`;
  if (seat.id === 'elderfen' && !info.realm.mill) return 'Repair the mill';
  if (promise?.place === seat.id) return `Keep 30 food until ${clock(promise.due)}`;
  if (
    seat.id === 'highmere' &&
    info.tick < 2 * span(info) &&
    info.realm.reserve < 180 &&
    info.realm.food >= 40
  )
    return 'Store winter grain';
  if (seat.id === 'elderfen' && info.realm.mill < 100 && info.realm.gold >= 45)
    return 'Repair the mill';
  if (promise) return `Food delivery due at ${clock(promise.due)}`;
  if (info.tick + 30 > voteDeadline(info)) return 'No time for grain · Hold the gate';
  return seat.id === 'glasscourt'
    ? `Promise food · ${hearing.pledges}/2 kept`
    : 'Promise food · Keep 30 food';
}

export function campaign() {
  const search = hunt();
  let claimedAt = -Infinity;
  let contactAt = -Infinity;
  let unopposed = 0;
  let cleared = false;
  let sighted = false;
  let chosen: Seat['id'] | undefined;
  let lastMarch = 0;
  let detour: string | undefined;
  let surveyed = false;
  let ruled = false;
  let quiet = false;
  let recipients: string[] = [];
  let paid = '';
  let lost = false;
  let cursor = 0;
  const nextCourt = (info: Intel) => info.seats.find((seat) => seat.oath !== 'player');
  function read(info: Intel, year: Year) {
    let accepted = false;
    while (cursor < year.journal.length) {
      const { tick, side, command } = year.journal[cursor++];
      if (side !== 'player' || tick < 16 || command.type !== 'field') continue;
      const live = info.own.filter((unit) => command.ids.includes(unit.id));
      if (!live.length) continue;
      accepted = true;
      if (search.active() || !command.pos) continue;
      recipients = live.map((unit) => unit.id);
      marched(info, command.pos);
      lastMarch = tick;
    }
    return accepted;
  }
  function marched(info: Intel, point: Point) {
    lastMarch = info.tick;
    if (search.active()) return;
    detour = info.villages?.find((site) => site.id !== 'fenacre' && near(site, point) < 2.2)?.id;
    const court = info.seats.find((seat) => near(seat, point) < 2.2);
    if (court && !chosen) chosen = court.id;
  }

  function advance(last: Intel, info: Intel) {
    search.advance(last, info);
    const ours = fen(info).owner === 'player';
    const claimed = ours && fen(last).owner !== 'player';
    if (!ours) surveyed = false;
    const audience = info.seats.find((seat) => seat.id === chosen);
    if (audience?.oath === 'player') ruled = true;
    if (!ours && fen(last).owner === 'player') {
      lost = true;
      paid = '';
    }
    if (claimed) lost = false;
    if (claimed) claimedAt = info.tick;
    const fighting = info.shots.some(
      (shot) => near(shot.from, ford) < 8 || near(shot.to, ford) < 8,
    );
    const clash = fighting && info.tick - contactAt > 8;
    if (fighting) contactAt = info.tick;
    const rider =
      !sighted && ours && info.tick - claimedAt >= 3 && !fighting
        ? info.foes.find(
            (foe) =>
              (foe.kind === 'commander' || foe.kind === 'scout') &&
              foe.x > 0 &&
              near(foe, ford) < 16,
          )
        : undefined;
    if (rider) sighted = true;
    const holding =
      ours &&
      !fighting &&
      info.own.some((unit) => near(unit, ford) < 5) &&
      !info.foes.some((unit) => near(unit, ford) < 9);
    unopposed = holding ? unopposed + 1 : 0;
    const secured = !cleared && unopposed >= (contactAt >= claimedAt ? 10 : 20);
    if (secured) cleared = true;
    if (!ours) {
      cleared = sighted = false;
      claimedAt = -Infinity;
    }
    return { claimed, rider, clash, secured };
  }

  function objective(info: Intel): {
    point: Point;
    title: string;
    progress?: string;
    blocked?: boolean;
  } {
    const village = fen(info);
    if (info.winner)
      return {
        point: keeps[info.winner === 'enemy' ? 'player' : 'enemy'],
        title:
          info.winner === 'player'
            ? 'The crown is yours'
            : info.winner === 'draw'
              ? 'Neither crown stands'
              : 'Pharah holds the crown',
      };
    const crown = info.relics?.crown;
    if (crown && crown.start + 60 <= voteDeadline(info)) {
      const ours = crown.side === 'player';
      const bearer = shards(info)
        .filter((item) => item.holder?.side === crown.side)
        .map((item) => shardPoint(info, item))
        .find(Boolean);
      return {
        point: bearer ?? { x: 0, z: 0 },
        blocked: !bearer,
        title: ours
          ? 'Protect your captains'
          : bearer
            ? 'Defeat a captain with a crown piece'
            : 'Find Pharah’s captains',
        progress: `${ours ? 'You win' : 'Pharah wins'} in ${crown.start + 60 - info.tick}s`,
      };
    }
    const trail = search.bearing(info);
    if (trail) return trail;
    const defense = winterCrown(info);
    if (defense) {
      const bearer = shards(info)
        .map((item) => shardPoint(info, item))
        .find(Boolean);
      return {
        point: bearer ?? { x: 0, z: 0 },
        title: defense,
        blocked: !bearer,
        progress: `Winter in ${clock(2 * span(info) - info.tick)}`,
      };
    }
    const audience = info.seats.find((site) => site.id === chosen);
    if (audience)
      return {
        point: audience,
        title: audience.name,
        progress:
          audience.oath === 'enemy' && info.tick - audience.since < 8
            ? audience.guard === 'enemy'
              ? 'Pharah’s guard'
              : 'Supports Pharah'
            : requirement(info, audience),
      };
    const diversion = info.villages?.find((site) => site.id === detour && site.owner !== 'player');
    if (
      diversion &&
      diversion.burnedUntil <= info.tick &&
      (info.own.some((unit) => recipients.includes(unit.id) && near(unit.goal, diversion) < 4) ||
        (!recipients.length && info.tick === lastMarch))
    )
      return {
        point: diversion,
        title: `Hold ${diversion.name}`,
        progress:
          diversion.taking === 'player'
            ? `${claimTime(diversion) - diversion.seconds}s to claim`
            : undefined,
      };
    if (village.owner !== 'player' && (!ruled || lost)) {
      if (village.burnedUntil > info.tick)
        return {
          point: village,
          title: `Nysa burned · ${village.burnedUntil - info.tick}s to rebuild`,
        };
      if (village.taking === 'player')
        return {
          point: village,
          title: `Hold Nysa · ${claimTime(village) - village.seconds}s to claim`,
        };
      return {
        point: village,
        title: village.owner === 'enemy' ? 'Nysa · Enemy-held mill' : 'Nysa · Food for your army',
      };
    }
    if (!quiet && !ruled && village.owner === 'player' && recipients.length) {
      if (!paid)
        return {
          point: village,
          title: 'Defend Nysa',
          progress: `Bell in ${15 - (info.tick % 15)}s · Leave room for food`,
        };
      const court = nextCourt(info);
      if (court)
        return {
          point: court,
          title: `${court.name} · Win this vote`,
          progress: requirement(info, court),
        };
    }
    if (!cleared && info.tick < span(info))
      return {
        point: ford,
        title:
          contactAt >= claimedAt || unopposed ? 'Hold the north bridge' : 'Secure the north bridge',
      };
    const ours = count(info.seats, 'player');
    const progress = 'Select a court to negotiate';
    const court = info.seats
      .filter((seat) => seat.oath !== 'player')
      .sort((one, two) => near(one, ford) - near(two, ford))[0];
    if (!court || ours >= 3)
      return { point: keeps.enemy, title: 'Hold your lead or break Pharah Keep', progress };
    return {
      point: court,
      progress,
      title: `${court.name} · Select the court to negotiate`,
    };
  }
  const save = () => ({
    claimedAt: Number.isFinite(claimedAt) ? claimedAt : null,
    contactAt: Number.isFinite(contactAt) ? contactAt : null,
    unopposed,
    cleared,
    sighted,
    chosen,
    lastMarch,
    detour,
    surveyed,
    ruled,
    quiet,
    recipients,
    paid,
    lost,
    hunt: search.save(),
  });
  return {
    search,
    read,
    seen(year: Year) {
      cursor = year.journal.length;
    },
    quiet: () => quiet,
    toggle: () => {
      quiet = !quiet;
    },
    receipt(info: Intel, year: Year) {
      if (info.tick % 15 || fen(info).owner !== 'player') return;
      const credit = farmCredit(info, year.facts?.income.slice(-20) ?? []);
      if (credit) paid = credit.text;
    },
    save,
    restore(info: Intel, state: ReturnType<typeof save>) {
      const date = (value: number | null) =>
        value !== null && Number.isInteger(value) && value >= 0 && value <= info.tick
          ? value
          : -Infinity;
      claimedAt = date(state.claimedAt);
      contactAt = date(state.contactAt);
      unopposed = Number.isInteger(state.unopposed) && state.unopposed > 0 ? state.unopposed : 0;
      cleared = state.cleared === true;
      sighted = state.sighted === true;
      chosen = info.seats.find((seat) => seat.id === state.chosen)?.id;
      lastMarch = Math.max(0, date(state.lastMarch));
      detour = info.villages?.find((site) => site.id === state.detour)?.id;
      surveyed = state.surveyed === true;
      ruled = state.ruled === true;
      quiet = state.quiet === true;
      lost = state.lost === true;
      paid = typeof state.paid === 'string' ? state.paid : '';
      recipients = info.own
        .filter((unit) => state.recipients?.includes(unit.id))
        .map((unit) => unit.id);
      if (Number.isInteger(state.hunt?.index))
        search.choose(
          info,
          state.hunt.index,
          info.relics?.items.find(
            (item) => item.origin === state.hunt.index && item.id === state.hunt.trail,
          )?.id,
        );
    },
    advance,
    objective,
    surveyed: () => {
      surveyed = true;
    },
    marched,
    lesson(info: Intel, units: Intel['own'], ordered: boolean) {
      if (
        search.active() ||
        winterCrown(info) ||
        quiet ||
        info.relics?.crown ||
        info.tick - contactAt < 9
      )
        return '';
      const audience = info.seats.find((seat) => seat.id === chosen);
      const farm = fen(info);
      const sent = info.own.filter((unit) => recipients.includes(unit.id));
      const captain = sent[0] && info.realm.captains?.[sent[0].army]?.name;
      if (!ordered && !units.length && !info.realm.keep?.work && audience?.oath !== 'player')
        return 'Click blue to select · Drag ground to pan · Scroll to zoom';
      if (audience) {
        const pact = info.houses?.pacts.player;
        if (pact?.place === audience.id) {
          const waiting = info.houses!.courts[audience.id].bannersReady;
          return `Marriage agreement ends at ${clock(pact.until)} · ${waiting ? `Next call from ${clock(info.tick + waiting)}` : `Open ${audience.name} to request troops`}`;
        }
        if (audience.oath === 'player')
          return audience.willing !== 'player'
            ? 'Keep the guard here · Leave and the council chooses'
            : `Keep ${audience.name}’s favor · Answer its calls`;
        if (ruled)
          return `${audience.name} slipped away · ${audience.guard === 'enemy' ? 'Challenge the guard' : 'Revisit the gate with a company'}`;
        if (audience.taking === 'player' || audience.hearings.player.proof)
          return `Click ${audience.name} for talks`;
        if (sent.some((unit) => near(unit.goal, audience) < 4))
          return 'Hold the gate alone so the council hears you';
        return `Right-click ${audience.name} to march`;
      }
      const diverted = info.villages?.find((site) => site.id === detour);
      if (
        diverted &&
        diverted.owner !== 'player' &&
        sent.some((unit) => near(unit.goal, diverted) < 4)
      )
        return `Hold ${diverted.name} alone for ${claimTime(diverted)}s · Then return to Nysa`;
      const works = info.realm.keep;
      if (
        diverted?.kind === 'wood' &&
        diverted.owner === 'player' &&
        !works?.built.includes('fletcher')
      )
        return works?.work?.id === 'fletcher'
          ? 'When the Fletcher finishes, list Archers for Nessa'
          : `Open Ardea for a Fletcher · ${diverted.name} supplies timber`;
      if (farm.owner !== 'player') {
        if (farm.burnedUntil > info.tick) return 'Nysa burned · Open Votes for another farm';
        if (sent.some((unit) => near(unit.goal, farm) < 4)) {
          if (sent.some((unit) => unit.stance === 'press'))
            return `${captain ?? 'Ardea'} may chase · Send a Hold at Nysa’s bell`;
          return info.foes.some((unit) => near(unit, farm) < 4)
            ? 'Contested · Drive Pharah off the farm'
            : `${captain ?? 'Ardea'} must hold Nysa alone for ${claimTime(farm)}s`;
        }
        if (lost) return 'Nysa fell · Touch its bearing to send relief';
        if (recipients.length && !sent.length)
          return 'The march broke · Choose a fresh company at the bearing';
        return units.length
          ? 'Right-click the Nysa marker to send your troops'
          : 'Press 1 for Bran’s company';
      }
      if (!paid) return `Defend the farm until the bell · ${15 - (info.tick % 15)}s`;
      if (!ruled) {
        const court = nextCourt(info);
        return `${paid} · ${court ? `Improve the farm or right-click ${court.name}` : 'Protect your votes'}`;
      }
      if (cleared) {
        const { point } = objective(info);
        const court = info.seats.find((seat) => seat === point);
        return court ? `Bring a company to ${court.name} for a ruling` : '';
      }
      return 'Click Argos’s flag for talks · Bring a company for a ruling';
    },
    resume(info: Intel) {
      const won = info.seats.some((seat) => seat.id === chosen && seat.oath === 'player');
      chosen = won
        ? info.seats
            .filter((seat) => seat.oath !== 'player')
            .sort((one, two) => near(one, ford) - near(two, ford))[0]?.id
        : undefined;
      ruled = false;
    },
    choose: (seat?: Seat) => {
      if (chosen !== seat?.id) ruled = seat?.oath === 'player';
      chosen = seat?.id;
    },
    justClaimed: (tick: number) => tick - claimedAt < 3,
  };
}
