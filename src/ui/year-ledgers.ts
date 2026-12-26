import type { Senses } from '../brain';
import { capacity, resources, upkeep } from '../sim/keep';
import { courtBias, type Legacy } from '../sim/legacy';
import { unavailable } from '../sim/loyalty';
import { maxHealth, troops } from '../sim/troops';
import type { Source, WarRecord } from '../sim/war-record';
import { clock, leaning, SEASON, THAW, title, type Squad } from '../sim/year';
import { appealText, benefits, callText, courtMemories, progress, rivalry } from './year-cards';
import { houseLedgerLine } from './year-houses';
import { warGoal } from './year-chronicle';

export const ledgers = { r: 'Realm', a: 'Army', c: 'Courts' } as const;
const sources: Record<Source, string> = {
  Tax: 'Taxes',
  farm: 'Farms',
  wood: 'Woods',
  quarry: 'Quarries',
  Mill: 'Mill',
  Highmere: 'Highmere',
  Tribute: 'Tribute',
  Trade: 'Trade',
  Plunder: 'Plunder',
  Roads: 'Roads',
  Reserve: 'Reserve',
  Upkeep: 'Upkeep',
};
const signed = (value: number) => `${value > 0 ? '+' : ''}${Math.round(value)}`;

function realmPage(info: Senses, income: WarRecord['income']) {
  const { realm, tick, own } = info;
  const span = Math.min(60, tick);
  const totals = new Map<Source, Record<string, number>>();
  for (let index = income.length - 1; index >= 0; index--) {
    const { tick: paid, source, resource, amount } = income[index];
    if (paid <= tick - 60) break;
    const row = totals.get(source) ?? {};
    row[resource] = (row[resource] ?? 0) + amount;
    totals.set(source, row);
  }
  const rows = (Object.keys(sources) as Source[]).map(
    (source) =>
      `<tr><th>${sources[source]}</th>${resources
        .map((key) => {
          const value = ((totals.get(source)?.[key] ?? 0) * 60) / Math.max(span, 1);
          return `<td class="${value < 0 ? 'enemy' : value ? 'player' : ''}">${value ? signed(value) : '·'}</td>`;
        })
        .join('')}</tr>`,
  );
  const next =
    tick < SEASON
      ? 'Summer · Base harvest: 10 per farm, 20 per mill. Tribute arrives. The flood ends.'
      : tick < SEASON * 2
        ? `Winter · Base harvest: 3 per farm, 10 per mill. Tribute arrives. Ice opens the river. Upkeep rises to ${upkeep(own.length, true)} food every 5s.`
        : `Thaw · ${warGoal} No more tribute.`;
  return `<b>Stores · ${realm.word} Word</b><table><thead><tr><th>Goods</th>${resources.map((key) => `<th>${key}</th>`).join('')}</tr></thead>
    <tbody><tr><th>Held</th>${resources.map((key) => `<td>${Math.floor(realm[key]!)}</td>`).join('')}</tr>
    <tr><th>Capacity</th>${resources.map((key) => `<td>${capacity(realm, key)}</td>`).join('')}</tr></tbody></table>
    <h3>Income per minute · ${span ? `last ${span}s` : 'awaiting income'}</h3><table><tbody>${rows.join('')}</tbody></table>
    <div>Upkeep: ${upkeep(own.length, tick >= 2 * SEASON)} food every 5s · ${realm.keep!.hungry ? 'Hungry: −25% damage' : `${Math.floor(realm.reserve)} in reserve`}</div>
    <h3>In ${clock(Math.min(THAW, (Math.floor(tick / SEASON) + 1) * SEASON) - tick)}</h3>${next}`;
}

function activity(unit: Squad, tick: number) {
  if (unit.pending?.length) return `Orders in ${unit.pending[0].due - tick}s`;
  if (unit.caution === -1 || unit.repeat) return 'Awaiting orders';
  if (unit.fired >= tick - 1) return 'Fighting';
  if (unit.stance === 'back' && unit.moving) return 'Falling back';
  if (unit.moving) return unit.stance === 'press' ? 'Pressing' : 'Marching';
  return unit.stance === 'press' ? 'On Press' : 'Holding';
}

function armyPage(info: Senses) {
  return info.realm
    .captains!.map((leader, army) => {
      const group = info.own.filter((unit) => unit.army === army);
      const status = unavailable(leader, info.tick);
      return `<article><b>${leader.name} · ${leader.nature}</b> · Loyalty ${leader.loyalty}/10
      <div>${progress(leader)}</div>${leader.lastDeed ? `<div>${leader.lastDeed}</div>` : ''}${status ?? leader.reason}
      <table><tbody>${group.map((unit) => `<tr><th>${troops[unit.kind].name}</th><td>${Math.ceil(unit.hp)}/${maxHealth(unit.kind)} HP</td><td>${status ? (leader.asideUntil > info.tick ? 'Stood down' : 'Fleeing') : activity(unit, info.tick)}</td></tr>`).join('')}</tbody></table>${group.length ? '' : 'No squads left.'}</article>`;
    })
    .join('');
}

function courtsPage(info: Senses, legacy?: Legacy) {
  return info.seats
    .map((seat) => {
      const bias = legacy ? courtBias(legacy.courts[seat.id]) : 0;
      const memories = courtMemories(info, seat);
      if (bias)
        memories.unshift(`Last war: ${Math.abs(bias)} favor for ${bias > 0 ? 'you' : 'Veyra'}`);
      const open = [
        ...info.calls
          .filter((call) => call.place === seat.id)
          .map((call) => `${callText(info, call)} · ${call.expires - info.tick}s`),
        ...info
          .appeals!.filter((call) => call.place === seat.id)
          .map((call) => appealText(call, info.tick)),
      ];
      return `<article><b class="${seat.oath}">${seat.name} · ${title(seat.oath)}</b> · Favor: You ${signed(leaning(seat, 'player'))} / Veyra ${signed(leaning(seat, 'enemy'))}
      <div>${benefits[seat.id][1]}</div><div>${rivalry(seat)}</div>
      ${info.houses ? houseLedgerLine(info, seat) : ''}
      <div class="court-memory">${memories.join(' · ') || 'No deeds remembered.'}</div>
      <strong>${open.join('<br>') || 'No open request.'}</strong></article>`;
    })
    .join('');
}

export function ledgerPage(
  page: string,
  info: Senses,
  facts: WarRecord,
  legacy?: Legacy,
  news = info.news,
) {
  const body =
    page === 'Realm'
      ? realmPage(info, facts.income)
      : page === 'Army'
        ? armyPage(info)
        : courtsPage(info, legacy);
  const reports =
    page === 'Realm'
      ? news
          .filter((item) => item.side !== 'enemy')
          .reverse()
          .map(
            ({ tick, text }) =>
              `<div>${clock(tick)} · ${text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</div>`,
          )
          .join('')
      : '';
  return `<button class="dismiss" data-act="close" aria-label="Close ledger">×</button><h2>${page}</h2>${body}${reports ? `<h3>War news</h3>${reports}` : ''}`;
}
