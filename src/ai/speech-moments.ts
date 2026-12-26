import type { Senses } from '../brain';
import { rulers, type Ruler } from '../sim/courts';
import {
  captains,
  clock,
  forced,
  gifts,
  season,
  troops,
  type Seat,
  type YearOrder,
} from '../sim/year';

const officers = ['bran', 'nessa', 'tove'] as const;
export type Speaker = Ruler | (typeof officers)[number];
export type Notice = Senses['news'][number];
type Order = { tick: number; command: YearOrder; side?: Senses['side'] };
export type Council = { cause: string; speeches: string[] };
type Facts = Record<string, string | number | boolean | string[]>;
export type Moment = {
  tick: number;
  speaker: Speaker;
  event: string;
  facts: Facts;
  source?: Notice | YearOrder;
};

export function userContent({ speaker, event, facts }: Moment) {
  return `${speaker}\n${event}\n${JSON.stringify(facts)}`;
}

const court = (seat: Seat) => ({ place: seat.name, ruler: seat.ruler });
const veyra = rulers.veyra.name;

function newsMoments(info: Senses, item: Notice, out: Moment[]) {
  const { text, side, tick } = item;
  if (side === 'enemy') return;
  const add = (speaker: Speaker, event: string, facts: Facts) =>
    out.push({ speaker, event, tick, facts, source: item });
  const seat = info.seats.find((site) => text.includes(site.ruler));
  if (seat && text.includes(' chose ') && / freely| under guard/.test(text)) {
    const ally = seat.oath === 'player' ? 'you' : 'Veyra';
    const facts = {
      ...court(seat),
      ally,
      sworn: ally === 'you' ? 'player' : 'Veyra',
      under_guard: forced(seat),
      freely: !forced(seat),
    };
    add(seat.id, 'court_oath', facts);
    if (seat.oath !== 'neutral')
      add('veyra', seat.oath === 'enemy' ? 'rival_court_oath' : 'court_lost', {
        ...facts,
        speaker: veyra,
      });
  } else if (seat && text.includes(' broke free')) {
    add(seat.id, 'court_broke_free', court(seat));
  } else if (seat && side && text.includes(' is leaning toward ')) {
    add(seat.id, 'court_leaning', {
      ...court(seat),
      toward: text.includes('you') ? 'you' : 'Veyra',
    });
  } else if (seat && side && text.startsWith(`${seat.ruler}: Your `)) {
    const deed = text.split(': Your ')[1].replace(/\.$/, '');
    add(seat.id, 'deed_thanked', { ...court(seat), deed, benefactor: 'you' });
  } else if (text.includes('spent all Word on a lie')) {
    const liar = text.startsWith('You') ? 'you' : 'Veyra';
    if (liar === 'you') {
      for (const site of info.seats)
        if (site.hearings.player.leaning >= 0 || site.deed.player.includes('tale'))
          add(site.id, 'lie_told', { ...court(site), liar, word_spent: 'all' });
    }
    add('veyra', liar === 'you' ? 'rival_lie' : 'lie_told', { liar, speaker: veyra });
  } else if (seat && text.includes(' sent 55 food and 55 gold')) {
    add(seat.id, 'aid_sent', { ...court(seat), food: 55, gold: 55 });
  } else if (text.includes('took three oaths')) {
    const leader = text.startsWith('You') ? 'you' : 'Veyra';
    add('veyra', 'three_oaths', {
      leader,
      speaker: veyra,
      gifts_doubled_for: leader === 'you' ? 'Veyra' : 'you',
    });
  } else if (text.startsWith('Nessa:')) {
    add('nessa', 'captain_refuse', { captain: 'Nessa', reason: 'outnumbered', speaker: 'Nessa' });
  } else if (side && text.includes(' lost the ')) {
    const index = captains.findIndex((captain) => text.startsWith(captain.name));
    if (index < 0) return;
    const captain = captains[index].name;
    const troop = Object.values(troops).find((unit) => text.includes(unit.name))?.name ?? 'squad';
    const cause = text.includes('battle') ? 'battle' : text.includes('frost') ? 'frost' : 'hunger';
    add(officers[index], 'squad_lost', { captain, troop, cause, speaker: captain });
  } else if (side && text.startsWith('Promise kept at ')) {
    const town = info.seats.find((site) => text.startsWith(`Promise kept at ${site.name}.`));
    if (town) add(town.id, 'grain_kept', { ...court(town), grain: 30, promiser: 'you' });
  } else if (text.startsWith('No grain for ') || text.includes('broke a grain promise')) {
    const town = info.seats.find((site) => text.includes(site.name));
    const breaker =
      text.includes('Veyra broke') || (!side && !text.includes('You broke')) ? 'Veyra' : 'you';
    if (town) add(town.id, 'grain_broken', { ...court(town), breaker });
    if (breaker === 'Veyra')
      add('veyra', 'grain_broken', { place: town?.name ?? 'a court', breaker, speaker: veyra });
  } else if (side && text === 'The mill fell. Rebuild it for 45 gold.') {
    add('elderfen', 'mill_fell', {
      place: 'Elderfen',
      ruler: rulers.elderfen.name,
      repair_gold: 45,
    });
  }
}

function councilMoments(info: Senses, council: Council, out: Moment[]) {
  const { tick, home, rivalKeep } = info;
  const winner = info.winner === 'player' ? 'you' : info.winner === 'enemy' ? 'Veyra' : 'draw';
  const cause = council.cause;
  info.seats.forEach((seat, index) =>
    out.push({
      tick,
      speaker: seat.id,
      event: 'final_council',
      facts: { ...court(seat), winner, cause, summary: council.speeches[index].slice(0, 120) },
    }),
  );
  if (rivalKeep === null) return;
  out.push({
    tick,
    speaker: 'veyra',
    event: 'final_council',
    facts: { winner, cause, speaker: veyra, keeps_player: home, keeps_enemy: rivalKeep },
  });
  if (home <= 0 || rivalKeep <= 0)
    out.push({
      tick,
      speaker: 'veyra',
      event: 'keep_fell',
      facts: {
        speaker: veyra,
        dusk_keep: home,
        dawn_keep: rivalKeep,
        winner: winner === 'you' ? 'you' : 'Veyra',
      },
    });
}

export class SpeechMoments {
  private history = new Map<Speaker, string[]>();
  private previous = new Map<string, Moment>();
  private retreats = 0;

  collect(info: Senses, orders: Order[] = [], council?: Council) {
    if (info.side !== 'player') return [];
    const raw: Moment[] = [];
    for (const item of info.news) newsMoments(info, item, raw);
    for (const { tick, command, side } of orders) {
      if (side === 'enemy' || command.type !== 'court') continue;
      const seat = info.seats.find((site) => site.id === command.place);
      if (!seat) continue;
      const add = (event: string, facts: Facts) =>
        raw.push({
          tick,
          speaker: seat.id,
          event,
          facts: { ...court(seat), ...facts },
          source: command,
        });
      const { deal } = command;
      if (deal === 'bread' || deal === 'gift' || deal === 'feast')
        add('gift_sent', { gift: deal, gold: gifts[deal].gold, giver: 'you' });
      if (deal === 'answer') add('request_answered', { answered_by: 'you' });
      if (deal === 'pledge')
        add('grain_promised', { promiser: 'you', due_in_seconds: 30, grain: 30 });
    }
    for (const { tick, command, side } of orders) {
      if (side === 'enemy' || command.type !== 'field' || !command.ids.length) continue;
      const { stance } = command;
      if (stance === 'back' && ++this.retreats <= 2) {
        const first = this.retreats === 1;
        raw.push({
          tick,
          speaker: 'tove',
          source: command,
          event: first ? 'tove_first_retreat' : 'tove_retreat_complete',
          facts: {
            captain: 'Tove',
            speaker: 'Tove',
            stance,
            orders_heard: this.retreats,
            orders_needed: 2,
            still_holding: first,
            meaning: first
              ? 'first retreat order; still holding until a second'
              : 'second retreat order; falling back',
          },
        });
      }
      if (stance === 'press' && info.own.find((unit) => command.ids.includes(unit.id))?.army === 0)
        raw.push({
          tick,
          speaker: 'bran',
          event: 'order_press',
          source: command,
          facts: { captain: 'Bran', stance, speaker: 'Bran' },
        });
    }
    if (info.winner && council) councilMoments(info, council, raw);
    raw.sort((left, right) => left.tick - right.tick || left.speaker.localeCompare(right.speaker));
    for (const moment of raw) {
      const { tick, speaker, event } = moment;
      const history = this.history.get(speaker) ?? [];
      const time = clock(tick);
      moment.facts = { time, season: season(tick), ...moment.facts, history, count: 1 };
      this.history.set(speaker, [...history.slice(-2), `${time} · ${event}`]);
    }
    const merged: Moment[] = [];
    const indices = new Map<string, number>();
    for (const moment of raw) {
      const key = `${moment.speaker}:${moment.event}`;
      const previous = this.previous.get(key);
      const repeat = previous && moment.tick - previous.tick <= 90;
      if (repeat) {
        const { time, history } = moment.facts;
        moment.facts = {
          ...previous.facts,
          time,
          history,
          count: Number(previous.facts.count) + 1,
        };
      }
      this.previous.set(key, moment);
      const index = repeat ? indices.get(key) : undefined;
      if (index !== undefined) merged[index] = moment;
      else indices.set(key, merged.push(moment) - 1);
    }
    return merged;
  }
}
