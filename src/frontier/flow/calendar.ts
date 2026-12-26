import { frontierReport } from './history';
import { capacity, design, resources, upkeep } from '../../sim/keep';
import { villageYield } from '../../sim/holdings';
import { politics } from '../../sim/politics';
import { troops } from '../../sim/troops';
import { span, clock, season, type Year } from '../../sim/year';
import type { Intel } from './survey';
import type { Request } from './journal';
import { action, number, supply } from './reckoning';
import { returnDate } from './house';

const next = (tick: number, period: number) => tick + period - (tick % period);
type Business = { tick: number; title: string; detail: string; act?: string; label?: string };
type Balance = { food: number; reserve: number; full: boolean; blocked: boolean };
export type Bookmark = {
  selected?: number;
  ledger: [number, Balance][];
  departures: { tick: number; place: string; count: number }[];
};

export function almanacPrint() {
  const rays = Array.from(
    { length: 72 },
    (_, index) =>
      `<path transform="rotate(${index * 5})" d="M0 -32V-${index % 6 ? (index % 2 ? 39 : 45) : 53}"/>`,
  ).join('');
  const fields = Array.from(
    { length: 19 },
    (_, index) => `<path d="M${9 + index * 7.4} 201Q${45 + index * 3} 166 76 155"/>`,
  ).join('');
  return `<svg class="fr-print" viewBox="0 0 152 210" fill="currentColor" aria-hidden="true">
    <g stroke="currentColor" fill="none"><path d="M4 4H148V206H4ZM8 202V75A68 68 0 0 1 144 75V202Z"/>
    <g transform="translate(76 77)"><circle r="62"/><circle r="54"/><circle r="49" stroke-dasharray="1 3"/>${rays}<circle r="30"/>
    <ellipse rx="59" ry="17" transform="rotate(-25)"/><circle r="26" fill="currentColor"/>
    <path fill="#f4d493" d="M-23 2Q0 37 23 2Q0 43 -23 2"/>
    <g class="fr-orbit"><path d="M0 -26V-67"/><circle cy="-58" r="7" fill="#f1d194"/><circle cy="-58" r="4" fill="currentColor"/></g></g>${fields}</g>
    <path d="M8 157V132L21 120L39 142L56 135L71 149L90 145L114 117L121 126L144 102V157Q76 148 8 157Z"/>
    <path fill="#f1d194" d="M114 119L120 127L116 126L112 135L112 126L101 138ZM143 105L135 124L136 117L126 125ZM76 143L91 155L76 150L61 155Z"/></svg>`;
}

export function business(info: Intel, year: Year) {
  const winter = 2 * span(info);
  const { tick, realm } = info;
  const events: Business[] = [];
  for (const call of info.calls) {
    const seat = info.seats.find((site) => site.id === call.place)!;
    const cost =
      call.need === 'escort'
        ? 'Send a patrol or pay 20 gold'
        : call.need === 'trade'
          ? 'Trade 15 food for up to 25 gold'
          : `Send 15 ${call.need}`;
    events.push({
      tick: call.expires,
      title: `${seat.name} · ${seat.ruler} asks`,
      detail: `${cost} now${call.need === 'trade' ? '' : ' for favor'}. Last chance ${clock(call.expires - 1)}.`,
      act: `court:${seat.id}`,
      label: 'Answer the call',
    });
  }
  const promise = realm.promise;
  if (promise) {
    const seat = info.seats.find((site) => site.id === promise.place)!;
    events.push({
      tick: promise.due,
      title: `${seat.name} · Food promised`,
      detail: `Keep 30 food for automatic delivery. Act by ${clock(promise.due - 1)} or lose trust and favor.`,
      act: `court:${seat.id}`,
      label: 'Check delivery',
    });
  }
  const job = realm.keep?.work;
  if (job)
    events.push({
      tick: job.finish,
      title: `${design(job.id).name} due`,
      detail: design(job.id).effect,
      act: 'job',
      label: 'See works',
    });
  for (const seat of info.seats) {
    const borrowed = info.own.filter((unit) => unit.house === seat.id);
    const due = borrowed.length && returnDate(year, seat.id);
    if (due)
      events.push({
        tick: due,
        title: `${seat.name} · Banners due home`,
        detail: `${borrowed.length} serving. Replace their guard by ${clock(due - 1)}.`,
        act: `recruit:${borrowed[0].id}`,
        label: 'Find levy',
      });
    const pact = info.houses?.pacts.player;
    if (pact?.place === seat.id)
      events.push({
        tick: pact.until,
        title: `${seat.name} · Agreement ends`,
        detail: 'Their vote is at risk. Win their support or defend the gate.',
        act: `court:${seat.id}`,
        label: 'Meet leader',
      });
  }
  for (const row of year.news) {
    if (row.side !== 'player' || row.tick > tick) continue;
    if (
      row.mark === 'household' ||
      row.mark === 'building' ||
      /Promise kept at|No grain for|marriage pact with .* ended|request .*lapsed|You answered/.test(
        row.text,
      )
    )
      events.push({
        tick: row.tick,
        title: frontierReport(row.text),
        detail: 'Recorded at Ardea.',
      });
  }
  for (const turn of info.openCampaign
    ? [span(info), winter]
    : [span(info), winter, 3 * span(info)])
    events.push({
      tick: turn,
      title: turn === 3 * span(info) ? 'Final vote' : `${season(turn, info)} · Season starts`,
      detail:
        turn === 3 * span(info)
          ? 'Have more votes than Pharah when winter ends.'
          : turn > tick
            ? `Allied courts pay · up to ${politics.tribute.gold} gold and ${politics.tribute.goods} goods per court.`
            : 'The season turned.',
    });
  events.push({
    tick: next(tick, 5),
    title: 'Mill & upkeep',
    detail: 'Assuming a safe mill and the present host.',
  });
  const payday = next(tick, 15);
  const villages = info.villages!.filter(
    (site) => site.owner === 'player' && site.burnedUntil <= tick && !info.ashen?.blight[site.id],
  );
  const farms = villages.filter((site) => site.kind === 'farm');
  if (villages.length)
    events.push({
      tick: payday,
      title: 'Village payday',
      detail: `If still held and working: ${villages.map((site) => site.name).join(', ')}.`,
      act: `site:${(farms[0] ?? villages[0]).id}`,
      label: 'Visit',
    });
  return events
    .filter((event) => info.openCampaign || event.tick <= 3 * span(info))
    .sort((first, second) => first.tick - second.tick);
}

export function ration(info: Intel, extra = 0, cost = 0) {
  const winter = 2 * span(info);
  const { realm, tick } = info;
  const limit = capacity(realm, 'food');
  const count = info.own.length + extra;
  const mill = (realm.mill ? 10 : 0) * (realm.keep?.built.includes('granary') ? 1.25 : 1);
  const eaten = upkeep(count, true);
  const room = Math.max(0, limit - realm.food + cost);
  const draw = Math.min(room, realm.reserve, 4);
  const payments = (start: number, end: number) =>
    Math.max(0, Math.floor((end - 1) / 5) - Math.floor(start / 5));
  const spring = payments(tick, span(info)),
    summer = payments(Math.max(tick, span(info) - 1), winter);
  const before = upkeep(count, false);
  const clamp = (food: number) => Math.max(0, Math.min(limit, food));
  const bins = clamp(
    clamp(realm.food - cost + spring * (mill - before)) + summer * (2 * mill - before),
  );
  const first = Math.min(realm.reserve, 4, limit - bins);
  const food = clamp(bins + mill + first - eaten);
  const reserve = realm.reserve - first;
  const following = Math.min(reserve, 4, limit - food);
  return {
    count,
    mill,
    eaten,
    draw,
    room,
    first,
    food,
    reserve,
    following,
    later: clamp(food + mill + following - eaten),
    now: upkeep(count, tick >= winter),
  };
}

export function bill(info: Intel, head?: Request) {
  const winter = 2 * span(info);
  const price = head && troops[head.kind];
  const current = ration(info);
  const after = price && ration(info, 1, price.food);
  const rate = info.realm.reserve
    ? `Up to 4 drawn every 5s · ${Math.ceil(info.realm.reserve / 4) * 5}s at full draw`
    : 'No reserve to draw';
  const row = (due: ReturnType<typeof ration>) =>
    `${due.count} squads · ${info.tick < winter ? `${due.now} now / ` : ''}${due.eaten} winter · ${due.mill < due.eaten ? `${number(due.eaten - due.mill)} short` : 'covered'}`;
  const cost =
    price &&
    resources
      .filter((resource) => price[resource])
      .map((resource) => `${price[resource]} ${resource}`)
      .join(' · ');
  const detail = (due: ReturnType<typeof ration>) => `<p>${row(due)}</p>`;
  return `<div class="fr-bill"><small>Food every 5s · safe winter mill ${current.mill}</small>${detail(current)}${after ? `<p>Pay for ${cost}</p>${detail(after)}` : ''}<i>${rate}. Room before upkeep: ${number(current.room)}${after ? ` / ${number(after.room)} after payment` : ''}.</i></div>`;
}

export function estimate(info: Intel, head?: Request) {
  const winter = 2 * span(info);
  const first = Math.max(winter, next(info.tick, 5));
  const line = (row: ReturnType<typeof ration>) =>
    `<tr><th>${row.count} squads</th><td>${number(row.food)} / ${number(row.reserve)}</td><td>${number(row.later)} / ${number(row.reserve - row.following)}</td></tr>`;
  return `<table class="fr-forecast"><thead><tr><th>Food / reserve</th><td>${clock(first)}</td><td>${clock(first + 5)}</td></tr></thead><tbody>${line(ration(info))}${head ? line(ration(info, 1, troops[head.kind].food)) : ''}</tbody></table><i>Safe mill alone, fixed host & works. Before gifts, villages, tribute or deliveries.</i>`;
}

export function received(year: Year, date: number) {
  const rows = year.facts?.income.filter((row) => row.tick === date) ?? [];
  const amount = (name: string) =>
    number(rows.filter((row) => row.source === name).reduce((total, row) => total + row.amount, 0));
  const extra = rows
    .filter((row) => ['farm', 'wood', 'quarry', 'Highmere', 'Tribute'].includes(row.source))
    .map((row) => `${row.source} +${number(row.amount)} ${row.resource}`);
  if (!rows.length) return '';
  return [
    date % 5 === 0
      ? `Mill ${amount('Mill')} · Drew ${amount('Reserve')} · Ate ${-amount('Upkeep')}`
      : '',
    ...extra,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function calendar(field: HTMLElement, year: () => Year, update: () => void) {
  const winter = 2 * span(year());
  const hem = document.createElement('section');
  hem.className = 'fr-date';
  hem.hidden = true;
  const cuts = Array.from(
    { length: 145 },
    (_, index) => `M${index * 5} 14v-${index % 12 === 0 ? 13 : index % 3 === 0 ? 8 : 4}`,
  ).join('');
  hem.innerHTML = `<div>${['Spring', `Summer · ${clock(span(year()))}`, `Winter · ${clock(winter)}`, year().openCampaign ? 'Now' : `Vote · ${clock(3 * span(year()))}`].map((label, index) => `<button data-turn="${index === 3 && year().openCampaign ? year().tick : index * span(year())}">${label}</button>`).join('')}</div><div class="fr-pins"></div><svg viewBox="0 0 720 16" preserveAspectRatio="none" stroke="currentColor"><path d="${cuts}" stroke-width=".65"/></svg><input type="range" min="0" max="${3 * span(year())}" step="1" aria-label="Read the campaign calendar">`;
  field.append(hem);
  const slider = hem.querySelector('input')!;
  const pins = hem.querySelector<HTMLElement>('.fr-pins')!;
  let selected: number | undefined;
  let events: Business[] = [];
  const ledger = new Map<number, Balance>();
  const departures: Bookmark['departures'] = [];
  function save(): Bookmark {
    return { selected, ledger: [...ledger], departures };
  }
  function restore(info: Intel, book?: Bookmark) {
    if (info.tick % 5 === 0)
      ledger.set(info.tick, {
        food: info.realm.food,
        reserve: info.realm.reserve,
        full: info.realm.food === capacity(info.realm, 'food'),
        blocked: false,
      });
    if (!book) return;
    if (
      book.selected !== undefined &&
      Number.isInteger(book.selected) &&
      book.selected >= 0 &&
      book.selected <= Math.max(info.tick, 3 * span(year()))
    )
      selected = book.selected;
    for (const [tick, entry] of book.ledger)
      if (
        Number.isInteger(tick) &&
        tick <= year().tick &&
        Number.isFinite(entry.food) &&
        Number.isFinite(entry.reserve)
      )
        ledger.set(tick, entry);
    for (const row of book.departures)
      if (
        Number.isInteger(row.tick) &&
        row.tick <= year().tick &&
        Number.isInteger(row.count) &&
        row.count > 0
      )
        departures.push(row);
  }
  function witness(last: Intel, info: Intel) {
    if (info.tick % 5 === 0) {
      const { food, reserve } = info.realm;
      const full = food === capacity(info.realm, 'food');
      const blocked =
        info.tick >= winter &&
        last.realm.reserve > 0 &&
        last.realm.food === capacity(last.realm, 'food') &&
        reserve === last.realm.reserve;
      ledger.set(info.tick, { food, reserve, full, blocked });
    }
    if (last.own.length <= info.own.length) return;
    let returned;
    for (const seat of info.seats) {
      const gone = last.own.filter(
        (unit) => unit.house === seat.id && !info.own.some((live) => live.id === unit.id),
      );
      if (
        !gone.length ||
        returnDate(year(), seat.id) !== info.tick ||
        info.realm.lost !== last.realm.lost ||
        !year().news.some(
          (row) =>
            row.side !== 'enemy' &&
            row.tick === info.tick &&
            row.text === `${seat.name}’s levies march home.`,
        )
      )
        continue;
      departures.push({ tick: info.tick, place: seat.id, count: gone.length });
      if (info.houses?.pacts.player?.place === seat.id) returned = seat.id;
    }
    return returned;
  }
  function choose(tick: number) {
    selected = tick;
    update();
  }
  for (const button of hem.querySelectorAll<HTMLButtonElement>('button'))
    button.onclick = () => choose(Number(button.dataset.turn));
  slider.oninput = () => choose(Number(slider.value));
  slider.onkeydown = (event) => {
    if (event.code !== 'Escape') event.stopPropagation();
  };
  function show(active: boolean) {
    hem.hidden = !active;
    field.classList.toggle('fr-dated', active);
  }
  function nearest(info: Intel) {
    const list = business(info, year()).filter((event) => event.tick > info.tick);
    return (
      (
        list.find(
          (event) => event.act?.startsWith('court:') || event.act?.startsWith('recruit:'),
        ) ?? list[0]
      )?.tick ?? info.tick
    );
  }
  function page(info: Intel, head?: Request) {
    const { tick, realm } = info;
    selected ??= nearest(info);
    const date = selected;
    events = business(info, year());
    for (const departure of departures) {
      const seat = info.seats.find((site) => site.id === departure.place);
      if (seat)
        events.push({
          tick: departure.tick,
          title: `${seat.name} · Returned`,
          detail: `${departure.count} went home alive.`,
        });
    }
    events.sort((first, second) => first.tick - second.tick);
    const horizon = info.openCampaign
      ? Math.max(tick, events.at(-1)?.tick ?? 0, 3 * span(info))
      : 3 * span(info);
    slider.max = String(horizon);
    const last = hem.querySelectorAll('button')[3];
    if (info.openCampaign) {
      last.textContent = 'Now';
      last.dataset.turn = String(tick);
    }
    slider.value = String(date);
    slider.setAttribute('aria-valuetext', clock(date));
    pins.innerHTML =
      [...new Set(events.filter((event) => event.tick >= tick).map((event) => event.tick))]
        .map((when) => `<b style="left:${(when / horizon) * 100}%"></b>`)
        .join('') + `<em style="left:${(tick / horizon) * 100}%"></em>`;
    const entries = events.filter((event) => event.tick === date);
    const actual = date <= tick ? received(year(), date) : '';
    field
      .querySelector('.fr-orbit')
      ?.setAttribute('transform', `rotate(${(360 * date) / horizon})`);
    const farm = supply(info, 'food');
    const mill = ration(info).mill * (season(date, year()) === 'Summer' ? 2 : 1);
    const payday =
      date % 15 === 0 && date > tick && farm?.owner === 'player'
        ? `${farm.name} base ${villageYield(farm, season(date, year()))} food separately if held.`
        : '';
    const receipts =
      actual ||
      (date > tick &&
        date % 5 === 0 &&
        `Safe mill ${mill} · Upkeep ${upkeep(info.own.length, date >= winter)}${payday ? ` · ${payday}` : ''}`);
    const saved = ledger.get(date);
    const balance =
      saved &&
      `${number(saved.food)} food / ${number(saved.reserve)} reserve${saved.full ? ' · bins full' : ''}${saved.blocked ? ' · no room to draw' : ''}`;
    return `<small>${date <= tick ? 'Record' : 'If unchanged'} · ${season(date, year())}</small><h2>${clock(date)} · ${entries[0]?.title ?? (date % 5 === 0 ? 'Mill & upkeep' : 'Between payments')}</h2>
    <nav>${action('earlier', 'Earlier')}${action('nearest', 'Next duty')}${action('today', 'Now')}${action('later', 'Later')}${action('winter', 'Winter')}</nav>
    ${entries.map((event, index) => `<p>${index ? `${event.title} · ` : ''}${event.detail} ${event.act ? action(event.act, event.label!) : ''}</p>`).join('')}
    ${receipts ? `<p>${receipts}</p>` : ''}${balance && date !== tick ? `<i>Then · ${balance}</i>` : balance?.includes(' · ') ? `<i>${balance.split(' · ').slice(1).join(' · ')}</i>` : ''}
    <p>Available · ${number(realm.food)} / ${capacity(realm, 'food')} food · ${realm.reserve} reserve</p>
    ${bill(info, head)}
    ${date === winter && date > tick ? estimate(info, head) : ''}
    <nav>${head ? action('list', 'Unpaid head') : action('yard', 'Raise')}${farm ? action(`site:${farm.id}`, farm.name) : ''}${realm.mill < 100 ? action('court:elderfen', 'Repair mill') : ''}${!realm.keep?.built.includes('granary') ? action('plan:granary', 'Granary') : ''}${tick < winter && realm.reserve < 180 ? action('court:highmere', 'Store at Larisa') : ''}</nav>`;
  }
  return {
    show,
    page,
    witness,
    save,
    restore,
    selected: () => selected,
    move(key: string, info: Intel) {
      if (key === 'nearest') selected = nearest(info);
      if (key === 'today') selected = info.tick;
      if (key === 'winter') selected = winter;
      if (key === 'later')
        selected = events.find((event) => event.tick > selected!)?.tick ?? Number(slider.max);
      if (key === 'earlier')
        selected = events.filter((event) => event.tick < selected!).at(-1)?.tick ?? 0;
    },
  };
}
