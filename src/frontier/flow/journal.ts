import { dayEnd } from '../../sim/ardea-day';
import { restoreOperation, type OperationSave } from './operation-save';
import {
  BASE_VERSION,
  clock,
  recordYear,
  replayYear,
  season,
  type Year,
  type YearOrder,
} from '../../sim/year';
import { design } from '../../sim/keep';
import { baseKinds, troops } from '../../sim/troops';
import { SimBridge } from '../sim';
import { score, type campaign } from './campaign';
import type { Intel } from './survey';
import { ruinName } from './hunt';
import type { Bookmark } from './calendar';

export type Request = Extract<YearOrder, { type: 'raise' }>;
export type Binding = {
  activeSeconds?: number;
  operation?: OperationSave;
  streetTurn?: import('./kitchenTurn').StreetTurnSnapshot | import('./kitchenCopy').IntroSnapshot;
  journey?: import('../ride').Journey;
  selected: string[];
  groups: [string, string[]][];
  assigned: string[];
  ordered: boolean;
  lesson: ReturnType<ReturnType<typeof campaign>['save']>;
  unpaid: Request[];
  calendar?: Bookmark;
};
// The street preview ends at the wagon. Keep its checkpoints out of the campaign.
// Later passes continue past the wagon and still use the separate street slot.
// The graphics trial shares the production origin. Give it independent checkpoints.
export const ardeaTrial = globalThis.location?.pathname === '/link';
export const streetPreview =
  ardeaTrial || new URLSearchParams(globalThis.location?.search).get('street') === '1';
const slot = ardeaTrial ? 'ashen.ardea.trial' : streetPreview ? 'ashen.street' : 'ashen.frontier';
export const warKey = `${slot}.war`,
  reportKey = `${slot}.report`;
const damaged = 'Damaged local record. It has not been replaced.';
const obsolete = 'Obsolete local record. Start a new war.';
export const storageFailure = 'Cannot write local storage. Your war is still running.';

export function deploy(
  sim: SimBridge,
  pace: NonNullable<Year['pace']>,
  until = 16,
  localStart = false,
) {
  if (sim.year.tick || sim.year.journal.length) throw Error('Already deployed.');
  sim.year.pace = pace;
  const guards = sim.senses().own;
  // The town positions its own guards before Veyra takes control.
  if (sim.year.household) sim.year.priorOrders = guards.length;
  if (sim.year.household && localStart) {
    sim.year.household.localStart = true;
    sim.year.openCampaign = true;
  }
  for (const [index, unit] of guards.entries()) {
    // Leave a clear file for the clerk and keep the west patrol on the
    // town side of the bridge watershed (mean z above -5 metres).
    const rear = index % 3;
    const pos =
      localStart && sim.year.household
        ? {
            x: (-253 + unit.army * 4 + [0, -1, 1][rear]) / 5,
            z: (rear ? (unit.army === 0 ? -5.4 : -5.75) : -3.85) / 5,
          }
        : { x: -46 + (index % 3) * 2.6, z: (unit.army - 1) * 3.5 };
    const refusal = sim.order({ type: 'field', ids: [unit.id], stance: 'hold', pos });
    if (refusal) throw Error(refusal);
  }
  sim.skip(until);
}

function checksum(text: string) {
  let sum = 0;
  for (let index = 0; index < text.length; index++)
    sum = (Math.imul(sum, 31) + text.charCodeAt(index)) | 0;
  return sum;
}

export function bind(year: Year, binding?: Binding) {
  const text = JSON.stringify({ journal: recordYear(year), binding });
  return JSON.stringify({ edition: 1, text, check: checksum(text) });
}

function validBinding(info: Intel, data: Binding) {
  const living = (ids: string[]) =>
    info.own.filter((unit) => ids.includes(unit.id)).map((unit) => unit.id);
  const groups: Binding['groups'] = data.groups
    .filter(([digit]) => /^\d$/.test(digit))
    .map(([digit, ids]) => [digit, living(ids)]);
  const unpaid: Request[] = [];
  for (const { army, kind, place, type } of data.unpaid) {
    if (
      type !== 'raise' ||
      !Number.isInteger(army) ||
      !info.realm.captains?.[army] ||
      !baseKinds.includes(kind)
    )
      continue;
    if (
      place !== undefined &&
      (kind !== 'levy' || !info.villages?.some((site) => site.id === place))
    )
      continue;
    unpaid.push({ type, kind, army, ...(place && { place }) });
  }
  if (
    data.activeSeconds !== undefined &&
    (!Number.isFinite(data.activeSeconds) || data.activeSeconds < 0 || data.activeSeconds > dayEnd)
  )
    throw Error(damaged);
  if (!data.lesson?.hunt) throw Error(damaged);
  if (data.lesson.recipients !== undefined && !Array.isArray(data.lesson.recipients))
    throw Error(damaged);
  if (data.calendar) {
    const { ledger, departures } = data.calendar;
    if (
      !Array.isArray(ledger) ||
      !Array.isArray(departures) ||
      ledger.some((entry) => !Array.isArray(entry) || !entry[1]) ||
      departures.some((row) => !row)
    )
      throw Error(damaged);
  }
  return {
    groups,
    activeSeconds: data.activeSeconds,
    assigned: data.assigned.filter((digit) => groups.some(([key]) => key === digit)),
    ordered: data.ordered === true,
    selected: living(data.selected),
    lesson: data.lesson,
    calendar: data.calendar,
    journey: data.journey,
    streetTurn: data.streetTurn,
    operation: data.operation && restoreOperation(data.operation, data.journey),
    unpaid,
  };
}

export function unbind(raw: string) {
  try {
    const envelope = JSON.parse(raw);
    if (envelope?.edition !== 1)
      throw Error(envelope?.edition || envelope?.version ? obsolete : damaged);
    if (typeof envelope.text !== 'string' || checksum(envelope.text) !== envelope.check)
      throw Error(damaged);
    const { journal, binding } = JSON.parse(envelope.text);
    if (journal.version !== BASE_VERSION) throw Error(obsolete);
    if (
      !['Patient', 'Fair'].includes(journal.options.pace) ||
      !Number.isSafeInteger(journal.seed) ||
      journal.ticks < 16
    )
      throw Error(damaged);
    const year = replayYear(journal);
    const restored = recordYear(year);
    if (year.household && journal.options.priorOrders === undefined) {
      delete restored.options.priorOrders;
      delete restored.options.priorSale;
    }
    if (year.tick !== journal.ticks || JSON.stringify(restored) !== JSON.stringify(journal))
      throw Error(damaged);
    const reading = new SimBridge(
      year.seed,
      !!year.breakfast,
      !!year.household,
      !!year.soldiers,
      !!year.solid,
    );
    reading.year = year;
    const info = reading.senses();
    const settings = year.winner ? undefined : validBinding(info, binding);
    const work = info.realm.keep?.work,
      delivery = info.realm.promise;
    const head = settings?.unpaid[0];
    const ruin = info.relics?.sites[settings?.lesson.hunt.index ?? -1];
    const seat = info.seats.find((site) => site.id === settings?.lesson.chosen);
    const business = [
      work && `${design(work.id).name} · ${work.finish - info.tick}s`,
      delivery &&
        `Grain to ${info.seats.find((site) => site.id === delivery.place)?.name} by ${clock(delivery.due)}`,
      head && `${info.realm.captains![head.army].name}’s ${troops[head.kind].name} unpaid`,
      ruin && `${ruinName(ruin)}${ruin.search ? ` · ${ruin.search.progress}/20` : ''}`,
      info.realm.reserve ? `${info.realm.reserve} food in reserve` : '',
      seat && `${seat.name} hearing`,
    ]
      .filter(Boolean)
      .join('  ·  ');
    return {
      year,
      settings,
      business,
      summary: year.household?.day
        ? `Ardea · ${clock(info.tick)}`
        : `${season(info.tick, info)} ${clock(info.tick)} · ${year.pace} · ${score(info)}`,
    };
  } catch (error) {
    throw Error(error instanceof Error && error.message === obsolete ? obsolete : damaged);
  }
}

export function resume(sim: SimBridge, saved: Year) {
  if (saved.winner || sim.year.tick) throw Error('This war cannot be continued.');
  const draft = new SimBridge(
    saved.seed,
    !!saved.breakfast,
    !!saved.household,
    !!saved.soldiers,
    !!saved.solid,
  );
  draft.year.pace = saved.pace;
  draft.year.priorOrders = saved.priorOrders;
  draft.year.priorSale = saved.priorSale;
  if (saved.openCampaign) draft.year.openCampaign = true;
  if (saved.household?.localStart) draft.year.household!.localStart = true;
  const orders = saved.journal.filter((row) => row.side === 'player');
  let next = 0;
  function commands(bridge: SimBridge) {
    while (orders[next]?.tick === bridge.year.tick) {
      const error = bridge.order(structuredClone(orders[next++].command));
      if (error) throw Error(damaged);
    }
  }
  for (let tick = 0; tick < saved.tick - 1; tick++) {
    commands(draft);
    draft.skip(1);
  }
  commands(draft);
  const prior = structuredClone({ year: draft.year, book: draft.book });
  const cursor = next;
  draft.skip(1);
  commands(draft);
  if (JSON.stringify(recordYear(draft.year)) !== JSON.stringify(recordYear(saved)))
    throw Error(damaged);
  const villages = sim.year.villages!,
    seats = sim.year.seats;
  villages.forEach((village, index) => Object.assign(village, prior.year.villages![index]));
  seats.forEach((seat, index) => Object.assign(seat, prior.year.seats[index]));
  sim.year = { ...prior.year, villages, seats };
  sim.book = prior.book;
  sim.skip(1);
  next = cursor;
  commands(sim);
}

export function writeWar(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  year: Year,
  binding: Binding,
  expected: string | null,
) {
  const value = bind(year, binding);
  const saved = unbind(value);
  if (!saved.year.winner)
    resume(
      new SimBridge(
        saved.year.seed,
        !!saved.year.breakfast,
        !!saved.year.household,
        !!saved.year.soldiers,
        !!saved.year.solid,
      ),
      saved.year,
    );
  if (storage.getItem(warKey) !== expected)
    throw Error('The local save changed. Check it before replacing it.');
  storage.setItem(warKey, value);
}
