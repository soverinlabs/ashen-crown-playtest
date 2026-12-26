#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { trial } from '../../src/brain/trials.ts';
import {
  clock,
  season,
  captains,
  troops,
  gifts,
  finalCouncil,
  forced,
} from '../../src/sim/year.ts';
import { RULER_NAMES, CAPTAIN_NAMES } from './lib.mjs';

const captainByName = Object.fromEntries(captains.map((c, i) => [c.name, ['bran', 'nessa', 'tove'][i]]));

function remember(historyMap, speaker, snippet) {
  const list = historyMap.get(speaker) ?? [];
  list.push(snippet);
  if (list.length > 3) list.shift();
  historyMap.set(speaker, list);
}

function withHistory(historyMap, speaker, facts) {
  return { ...facts, history: [...(historyMap.get(speaker) ?? [])] };
}

const MERGE_TICKS = 90;

function pushMoment(out, historyMap, base) {
  const facts = withHistory(historyMap, base.speaker, { ...base.facts });
  const id = `${base.war}-${base.tick}-${base.speaker}-${base.event}-${out.length}`;
  out.push({ id, war: base.war, tick: base.tick, season: base.season, speaker: base.speaker, event: base.event, facts });
  const snippet = `${facts.time ?? clock(base.tick)} · ${base.event}`;
  remember(historyMap, base.speaker, snippet);
}

// Moments are pushed from several sources (news, then the journal), so rebuild each speaker's history in time order:
// a speaker only remembers what happened before the moment, never after it.
function pastOnly(raw) {
  const order = [...raw].sort((a, b) => a.tick - b.tick);
  const seen = new Map();
  for (const m of order) {
    m.facts.history = [...(seen.get(m.speaker) ?? [])];
    remember(seen, m.speaker, `${m.facts.time ?? clock(m.tick)} · ${m.event}`);
  }
  return raw;
}

function mergeMoments(raw) {
  const sorted = [...raw].sort((a, b) => a.tick - b.tick || a.speaker.localeCompare(b.speaker));
  const out = [];
  const lastIndex = new Map();
  for (const m of sorted) {
    const key = `${m.speaker}\0${m.event}`;
    const idx = lastIndex.get(key);
    if (idx !== undefined) {
      const prev = out[idx];
      if (m.tick - prev.tick <= MERGE_TICKS) {
        prev.tick = m.tick;
        prev.season = m.season;
        prev.facts = { ...prev.facts, time: m.facts.time, count: (prev.facts.count ?? 1) + 1 };
        if (m.facts.history?.length) prev.facts.history = m.facts.history;
        continue;
      }
    }
    const entry = { ...m, facts: { ...m.facts, count: m.facts.count ?? 1 } };
    lastIndex.set(key, out.length);
    out.push(entry);
  }
  return out;
}

function oathMoment(year, war, tick, seat, text, historyMap, out) {
  const ally = seat.oath === 'player' ? 'you' : 'Veyra';
  const facts = {
    time: clock(tick),
    season: season(tick),
    place: seat.name,
    court: seat.id,
    ruler: seat.ruler,
    ally,
    sworn: ally === 'you' ? 'player' : 'Veyra',
    under_guard: forced(seat),
    freely: !forced(seat),
  };
  pushMoment(out, historyMap, {
    war,
    tick,
    season: season(tick),
    speaker: seat.id,
    event: 'court_oath',
    facts,
  });
  if (seat.oath === 'enemy') {
    pushMoment(out, historyMap, {
      war,
      tick,
      season: season(tick),
      speaker: 'veyra',
      event: 'rival_court_oath',
      facts: { ...facts, speaker: RULER_NAMES.veyra },
    });
  } else if (seat.oath === 'player') {
    pushMoment(out, historyMap, {
      war,
      tick,
      season: season(tick),
      speaker: 'veyra',
      event: 'court_lost',
      facts: { ...facts, speaker: RULER_NAMES.veyra, ally: 'you' },
    });
  }
}

export function extractMoments(year, war) {
  const out = [];
  const historyMap = new Map();

  for (const item of year.news) {
    const t = item.tick;
    const text = item.text;

    if (text.includes(' chose ') && (text.includes(' freely') || text.includes(' under guard'))) {
      const seat = year.seats.find((s) => text.includes(s.ruler));
      if (seat) oathMoment(year, war, t, seat, text, historyMap, out);
      continue;
    }
    if (text.includes(' broke free')) {
      const seat = year.seats.find((s) => text.includes(s.ruler));
      if (seat) {
        pushMoment(out, historyMap, {
          war,
          tick: t,
          season: season(t),
          speaker: seat.id,
          event: 'court_broke_free',
          facts: {
            time: clock(t),
            season: season(t),
            place: seat.name,
            court: seat.id,
            ruler: seat.ruler,
          },
        });
      }
      continue;
    }
    if (text.includes(' is leaning toward ')) {
      const seat = year.seats.find((s) => text.includes(s.ruler));
      if (!seat || item.side === undefined) continue;
      const toward = text.includes('you') ? 'you' : 'Veyra';
      if (item.side === 'player') {
        pushMoment(out, historyMap, {
          war,
          tick: t,
          season: season(t),
          speaker: seat.id,
          event: 'court_leaning',
          facts: {
            time: clock(t),
            season: season(t),
            place: seat.name,
            court: seat.id,
            ruler: seat.ruler,
            toward,
          },
        });
      }
      continue;
    }
    if (text.includes(': Your ')) {
      const seat = year.seats.find((s) => text.startsWith(s.ruler));
      if (seat && item.side) {
        const deed = text.split(': Your ')[1]?.replace(/\.$/, '') ?? '';
        pushMoment(out, historyMap, {
          war,
          tick: t,
          season: season(t),
          speaker: seat.id,
          event: 'deed_thanked',
          facts: {
            time: clock(t),
            season: season(t),
            place: seat.name,
            court: seat.id,
            ruler: seat.ruler,
            deed,
            benefactor: item.side === 'player' ? 'you' : 'Veyra',
          },
        });
      }
      continue;
    }
    if (text.includes('spent all Word on a lie')) {
      const liar = text.startsWith('You') ? 'you' : 'Veyra';
      const side = liar === 'you' ? 'player' : 'enemy';
      if (side === 'player') {
        for (const seat of year.seats) {
          if (seat.hearings.player.leaning >= 0 || seat.deed.player.includes('tale')) {
            pushMoment(out, historyMap, {
              war,
              tick: t,
              season: season(t),
              speaker: seat.id,
              event: 'lie_told',
              facts: {
                time: clock(t),
                season: season(t),
                place: seat.name,
                court: seat.id,
                ruler: seat.ruler,
                liar: 'you',
                word_spent: 'all',
              },
            });
          }
        }
      }
      pushMoment(out, historyMap, {
        war,
        tick: t,
        season: season(t),
        speaker: 'veyra',
        event: side === 'enemy' ? 'lie_told' : 'rival_lie',
        facts: {
          time: clock(t),
          season: season(t),
          liar,
          speaker: RULER_NAMES.veyra,
        },
      });
      continue;
    }
    if (text.includes(' sent 55 food and 55 gold')) {
      const seat = year.seats.find((s) => text.startsWith(s.ruler));
      if (seat) {
        pushMoment(out, historyMap, {
          war,
          tick: t,
          season: season(t),
          speaker: seat.id,
          event: 'aid_sent',
          facts: {
            time: clock(t),
            season: season(t),
            place: seat.name,
            court: seat.id,
            ruler: seat.ruler,
            food: 55,
            gold: 55,
          },
        });
      }
      continue;
    }
    if (text.includes('took three oaths')) {
      const leader = text.startsWith('You') ? 'you' : 'Veyra';
      pushMoment(out, historyMap, {
        war,
        tick: t,
        season: season(t),
        speaker: 'veyra',
        event: 'three_oaths',
        facts: {
          time: clock(t),
          season: season(t),
          leader,
          speaker: RULER_NAMES.veyra,
          gifts_doubled_for: leader === 'you' ? 'Veyra' : 'you',
        },
      });
      continue;
    }
    if (text.startsWith('Nessa:')) {
      pushMoment(out, historyMap, {
        war,
        tick: t,
        season: season(t),
        speaker: 'nessa',
        event: 'captain_refuse',
        facts: {
          time: clock(t),
          season: season(t),
          captain: 'Nessa',
          reason: 'outnumbered',
          speaker: CAPTAIN_NAMES.nessa,
        },
      });
      continue;
    }
    if (text.includes(' lost the ')) {
      const cap = captains.find((c) => text.startsWith(c.name));
      if (!cap || item.side !== 'player') continue;
      const id = captainByName[cap.name];
      const troop = Object.values(troops).find((tr) => text.includes(tr.name))?.name ?? 'squad';
      const cause = text.includes('battle') ? 'battle' : text.includes('frost') ? 'frost' : 'hunger';
      pushMoment(out, historyMap, {
        war,
        tick: t,
        season: season(t),
        speaker: id,
        event: 'squad_lost',
        facts: {
          time: clock(t),
          season: season(t),
          captain: cap.name,
          troop,
          cause,
          speaker: cap.name,
        },
      });
      continue;
    }
    if (text.startsWith('Promise kept at ')) {
      const place = text.match(/Promise kept at ([^.]+)/)?.[1];
      const seat = year.seats.find((s) => s.name === place);
      if (seat && item.side) {
        pushMoment(out, historyMap, {
          war,
          tick: t,
          season: season(t),
          speaker: seat.id,
          event: 'grain_kept',
          facts: {
            time: clock(t),
            season: season(t),
            place: seat.name,
            court: seat.id,
            ruler: seat.ruler,
            grain: 30,
            promiser: item.side === 'player' ? 'you' : 'Veyra',
          },
        });
        if (item.side === 'enemy') {
          pushMoment(out, historyMap, {
            war,
            tick: t,
            season: season(t),
            speaker: 'veyra',
            event: 'grain_kept',
            facts: {
              time: clock(t),
              season: season(t),
              place: seat.name,
              promiser: 'Veyra',
              speaker: RULER_NAMES.veyra,
            },
          });
        }
      }
      continue;
    }
    if (text.startsWith('No grain for ') || text.includes('broke a grain promise')) {
      const seat = year.seats.find((s) => text.includes(s.name));
      const breaker = text.includes('You broke') ? 'you' : text.includes('Veyra broke') ? 'Veyra' : item.side === 'player' ? 'you' : 'Veyra';
      if (seat) {
        pushMoment(out, historyMap, {
          war,
          tick: t,
          season: season(t),
          speaker: seat.id,
          event: 'grain_broken',
          facts: {
            time: clock(t),
            season: season(t),
            place: seat.name,
            court: seat.id,
            ruler: seat.ruler,
            breaker,
          },
        });
      }
      if (breaker === 'Veyra' || text.includes('Veyra broke')) {
        pushMoment(out, historyMap, {
          war,
          tick: t,
          season: season(t),
          speaker: 'veyra',
          event: 'grain_broken',
          facts: {
            time: clock(t),
            season: season(t),
            place: seat?.name ?? 'a court',
            breaker: 'Veyra',
            speaker: RULER_NAMES.veyra,
          },
        });
      }
      continue;
    }
    if (text === 'The mill fell. Rebuild it for 45 gold.' && item.side === 'player') {
      pushMoment(out, historyMap, {
        war,
        tick: t,
        season: season(t),
        speaker: 'elderfen',
        event: 'mill_fell',
        facts: {
          time: clock(t),
          season: season(t),
          place: 'Elderfen',
          court: 'elderfen',
          ruler: RULER_NAMES.elderfen,
          repair_gold: 45,
        },
      });
      continue;
    }
  }

  for (const row of year.journal) {
    if (row.command.type !== 'court') continue;
    const seat = year.seats.find((s) => s.id === row.command.place);
    if (!seat) continue;
    const deal = row.command.deal;
    if (deal === 'bread' || deal === 'gift' || deal === 'feast') {
      const gift = gifts[deal];
      if (row.side !== 'player') continue;
      pushMoment(out, historyMap, {
        war,
        tick: row.tick,
        season: season(row.tick),
        speaker: seat.id,
        event: 'gift_sent',
        facts: {
          time: clock(row.tick),
          season: season(row.tick),
          place: seat.name,
          court: seat.id,
          ruler: seat.ruler,
          gift: deal,
          gold: gift.gold,
          giver: 'you',
        },
      });
    }
    if (deal === 'answer' && row.side === 'player') {
      pushMoment(out, historyMap, {
        war,
        tick: row.tick,
        season: season(row.tick),
        speaker: seat.id,
        event: 'request_answered',
        facts: {
          time: clock(row.tick),
          season: season(row.tick),
          place: seat.name,
          court: seat.id,
          ruler: seat.ruler,
          answered_by: 'you',
        },
      });
    }
    if (deal === 'pledge') {
      const who = row.side === 'player' ? 'you' : 'Veyra';
      pushMoment(out, historyMap, {
        war,
        tick: row.tick,
        season: season(row.tick),
        speaker: row.side === 'enemy' ? 'veyra' : seat.id,
        event: 'grain_promised',
        facts: {
          time: clock(row.tick),
          season: season(row.tick),
          place: seat.name,
          court: seat.id,
          ruler: seat.ruler,
          promiser: who,
          due_in_seconds: 30,
          grain: 30,
        },
      });
    }
  }

  let toveBacks = 0;
  for (const row of year.journal) {
    if (row.command.type !== 'field' || row.side !== 'player') continue;
    if (row.command.stance === 'back') {
      const units = year.units.filter((u) => row.command.ids?.includes(u.id));
      if (units.some((u) => u.army === 2) || row.command.ids?.length) {
        toveBacks++;
        if (toveBacks === 1) {
          pushMoment(out, historyMap, {
            war,
            tick: row.tick,
            season: season(row.tick),
            speaker: 'tove',
            event: 'tove_first_retreat',
            facts: {
              time: clock(row.tick),
              season: season(row.tick),
              captain: 'Tove',
              speaker: CAPTAIN_NAMES.tove,
              stance: 'back',
              orders_heard: 1,
              orders_needed: 2,
              still_holding: true,
              meaning: 'first retreat order; still holding until a second',
            },
          });
        } else if (toveBacks === 2) {
          pushMoment(out, historyMap, {
            war,
            tick: row.tick,
            season: season(row.tick),
            speaker: 'tove',
            event: 'tove_retreat_complete',
            facts: {
              time: clock(row.tick),
              season: season(row.tick),
              captain: 'Tove',
              speaker: CAPTAIN_NAMES.tove,
              stance: 'back',
              orders_heard: 2,
              orders_needed: 2,
              still_holding: false,
              meaning: 'second retreat order; falling back',
            },
          });
        }
      }
    }
    if (row.command.stance === 'press' && row.side === 'player') {
      const army = year.units.find((u) => row.command.ids?.includes(u.id));
      if (army?.army === 0) {
        pushMoment(out, historyMap, {
          war,
          tick: row.tick,
          season: season(row.tick),
          speaker: 'bran',
          event: 'order_press',
          facts: {
            time: clock(row.tick),
            season: season(row.tick),
            captain: 'Bran',
            stance: 'press',
            speaker: CAPTAIN_NAMES.bran,
          },
        });
      }
    }
  }

  if (year.winner) {
    const council = finalCouncil(year);
    year.seats.forEach((seat, index) => {
      const speech = council.speeches[index];
      pushMoment(out, historyMap, {
        war,
        tick: year.tick,
        season: season(year.tick),
        speaker: seat.id,
        event: 'final_council',
        facts: {
          time: clock(year.tick),
          season: season(year.tick),
          place: seat.name,
          court: seat.id,
          ruler: seat.ruler,
          winner: year.winner === 'player' ? 'you' : year.winner === 'enemy' ? 'Veyra' : 'draw',
          cause: council.cause,
          summary: speech.slice(0, 120),
        },
      });
    });
    pushMoment(out, historyMap, {
      war,
      tick: year.tick,
      season: season(year.tick),
      speaker: 'veyra',
      event: 'final_council',
      facts: {
        time: clock(year.tick),
        season: season(year.tick),
        winner: year.winner === 'player' ? 'you' : year.winner === 'enemy' ? 'Veyra' : 'draw',
        cause: council.cause,
        speaker: RULER_NAMES.veyra,
        keeps_player: year.keeps.player,
        keeps_enemy: year.keeps.enemy,
      },
    });
    if (year.keeps.player <= 0 || year.keeps.enemy <= 0) {
      pushMoment(out, historyMap, {
        war,
        tick: year.tick,
        season: season(year.tick),
        speaker: 'veyra',
        event: 'keep_fell',
        facts: {
          time: clock(year.tick),
          season: season(year.tick),
          speaker: RULER_NAMES.veyra,
          dusk_keep: year.keeps.player,
          dawn_keep: year.keeps.enemy,
          winner: year.winner === 'player' ? 'you' : 'Veyra',
        },
      });
    }
  }

  return mergeMoments(pastOnly(out));
}

function main() {
  const wars = Number(process.argv[2]);
  const outPath = process.argv[3];
  if (!Number.isInteger(wars) || wars < 1 || !outPath) {
    console.error('Usage: moments.mjs N out.jsonl');
    process.exit(1);
  }
  const lines = [];
  for (let w = 0; w < wars; w++) {
    const { year } = trial(w);
    for (const moment of extractMoments(year, w)) lines.push(JSON.stringify(moment));
  }
  writeFileSync(outPath, lines.join('\n') + (lines.length ? '\n' : ''));
  console.error(`Wrote ${lines.length} moments from ${wars} wars to ${outPath}`);
}

if (process.argv[1]?.endsWith('moments.mjs')) main();