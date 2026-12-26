import { authorityReason } from '../../sim/authority';
import {
  buildings,
  buildReason,
  design,
  lot,
  quote,
  resources,
  tradeReason,
  type Building,
  type Keep,
  type Resource,
} from '../../sim/keep';
import { unavailable } from '../../sim/loyalty';
import { marketRate } from '../../sim/politics';
import { baseKinds, troops, type Troop } from '../../sim/troops';
import { span, keeps, raiseReason, type Seat, type YearOrder } from '../../sim/year';
import type { FrontierContext } from '../types';
import type { Intel } from './survey';
import type { Point } from './camera';
import {
  action,
  number,
  almanac,
  controls,
  holding,
  crownPage,
  purse,
  reckoning,
  relief,
  source,
} from './reckoning';
import { woodcut } from './tithe';
import { ruinPrint, type Hunt } from './hunt';
import type { Request } from './journal';
import './deed.css';
import { returnDate } from './house';
import { clock } from '../../sim/year';
import { fork } from './stitch';
import { calendar, bill, almanacPrint } from './calendar';
import './calendar.css';

function printer(element: HTMLElement) {
  let previous = '';
  const page = document.createElement('template');
  return (html: string) => {
    if (html === previous) return;
    previous = html;
    page.innerHTML = html;
    const buttons = element.querySelectorAll<HTMLButtonElement>('button');
    const focused = element.contains(document.activeElement)
      ? (document.activeElement as HTMLElement)
      : null;
    const scroll = element.querySelector('.fr-queue')?.scrollTop;
    page.content.querySelectorAll<HTMLButtonElement>('button').forEach((button, index) => {
      const live = buttons[index];
      if (!live || live.dataset.act !== button.dataset.act) return;
      if (live.innerHTML !== button.innerHTML) live.innerHTML = button.innerHTML;
      live.className = button.className;
      button.replaceWith(live);
    });
    // The campaign clock refreshes this sheet every second.
    if (element.querySelector('.fr-supplies[open]'))
      page.content.querySelector('.fr-supplies')?.setAttribute('open', '');
    element.replaceChildren(page.content);
    if (focused?.isConnected) focused.focus({ preventScroll: true });
    const queue = element.querySelector('.fr-queue');
    if (queue && scroll) queue.scrollTop = scroll;
  };
}

const role: Record<Troop, string> = {
  levy: 'Cheap foot soldiers to hold ground. Weak in a fight.',
  warden: 'Stop Lancers at close range.',
  commander: 'Ride down Moths and Archers.',
  kiln: 'Break Wardens from a distance.',
  moth: 'Fast riders to close on Kilns.',
  archer: 'Shoot Moths and Levies at long range.',
  ram: 'Slow gate breakers. Two at most.',
  scout: 'Reveal the road ahead. Cannot burn a village.',
};
type Page = 'site' | 'yard' | 'raise' | 'market' | 'year' | 'help' | 'shards' | 'hunt' | 'date';
type Commands = {
  search: Hunt;
  quiet: () => boolean;
  toggle: () => void;
  explore: (point: Point) => void;
  table: () => void;
  company: (army: number) => void;
  save: (replace: boolean) => string;
  surveyed: () => void;
  focus: (point: Point) => void;
  march: (point: Point) => void;
  visit: (seat: Seat) => void;
  refresh: () => void;
  born: (id: string, army: number) => void;
  find: (id: string) => void;
  selected: () => string[];
  muster: () => void;
};

export function deeds(ctx: FrontierContext, field: HTMLElement, commands: Commands) {
  const { sim } = ctx;
  const { search } = commands;
  const dates = calendar(
    field,
    () => sim.year,
    () => render(sim.senses()),
  );
  field.insertAdjacentHTML(
    'beforeend',
    `<section class="fr-edge"></section><div class="fr-thread"></div><article class="fr-deed" hidden><aside></aside><section></section>${action('close', 'Return')}</article>`,
  );
  const edge = field.querySelector<HTMLElement>('.fr-edge')!;
  const thread = field.querySelector<HTMLElement>('.fr-thread')!;
  const sheet = field.querySelector<HTMLElement>('.fr-deed')!;
  const body = sheet.querySelector('section')!;
  const writeEdge = printer(edge),
    writeThread = printer(thread),
    writePage = printer(body);
  let page: Page | undefined;
  let site = '';
  let work: Building = 'fletcher';
  let kind: Troop = 'levy';
  let captain = 0;
  let give: Resource = 'gold';
  let get: Resource = 'timber';
  let result = '';
  let lastSeal = -Infinity;
  let replace = false;
  let edited: MouseEvent | undefined;
  let previous: Page | undefined;
  let newest = '';
  let commissioned: Keep['work'] = null;
  const recruits = new Set<string>();
  let serial = 0;
  const requests: (Request & { ticket: number })[] = [];
  const siteAt = (info: Intel, id?: string) => info.villages!.find((place) => place.id === id);
  function yard(info: Intel) {
    const item = design(work);
    const keep = info.realm.keep!;
    const built = keep.built.includes(work);
    const active = keep.work?.id === work;
    const reason =
      authorityReason(sim.year, { type: 'build', place: 'keep', work }) ??
      buildReason(info.realm, info.tick, work);
    const plans = buildings
      .map((plan) => action(`plan:${plan.id}`, plan.name, plan.id === work))
      .join('');
    const progress = active
      ? `<div class="fr-progress"><span style="width:${100 * (1 - (keep.work!.finish - info.tick) / item.seconds)}%"></span></div>`
      : '';
    return `<small>Ardea · Construction</small><h2>${item.name} <i>${built ? 'Built' : active ? `${keep.work!.finish - info.tick}s left` : `${item.seconds}s`}</i></h2>
    <nav class="fr-plans">${plans}</nav><p>${item.effect}</p>${built ? '' : active ? progress : purse(info, item)}
    ${!built && !active && reason ? `<i>${reason}</i>` : ''}
    <nav>${!reason ? action('build', 'Commission') : !built && !active ? source(info, item) : ''}${action('raise', item.unlocks ? `Raise ${troops[item.unlocks].name}` : 'Raise troops')}${keep.built.includes('market') ? action('market', 'Trade') : ''}${action('look', 'Look')}${action('year', 'Upkeep')}</nav>`;
  }
  function market(info: Intel) {
    const rate = marketRate(info.seats, 'player');
    const take = quote(info.prices!, give, get, rate);
    const reason = tradeReason(info.realm, info.tick, info.prices, give, get, rate);
    const row = (verb: string, key: Resource) =>
      resources
        .map((resource) => action(`${verb}:${resource}`, resource, resource === key))
        .join('');
    return `<small>Ardea · Market</small><h2>${lot} ${give} for ${take} ${get}</h2>
      <nav>Give ${row('give', give)}</nav><nav>Take ${row('get', get)}</nav>
      <p>In store · ${Math.floor(info.realm[give]!)} ${give} · ${Math.floor(info.realm[get]!)} ${get}</p>
      <nav>${reason ? `<i>${reason}</i>${source(info, { [give]: lot })}` : action('trade', 'Exchange')}${action('yard', 'Yard')}</nav>`;
  }
  function obstacle(info: Intel, order: Request) {
    const village = siteAt(info, order.place);
    const leader = info.realm.captains![order.army];
    if (!leader) return 'Choose a captain.';
    if (village && village.burnedUntil > info.tick)
      return `${village.name} burned · ${village.burnedUntil - info.tick}s until you can reclaim it.`;
    if (
      order.place &&
      (!village || village.owner !== 'player' || village.level !== 2 || order.kind !== 'levy')
    )
      return `Reclaim ${village?.name ?? 'the village'}${village?.level === 2 ? '' : ' and improve it'} first.`;
    return (
      authorityReason(sim.year, order) ??
      unavailable(leader, info.tick) ??
      raiseReason(info.realm, info.own, info.tick, order.kind)
    );
  }
  const draft = (): Request => ({
    type: 'raise',
    army: captain,
    kind,
    ...(site && { place: site }),
  });
  function cloth(info: Intel) {
    const leaders = info.realm.captains!;
    const home = siteAt(info, site);
    const head = requests[0];
    const order = head ?? draft();
    const cost = troops[order.kind];
    let reason = obstacle(info, order);
    const full = info.own.length >= 12;
    const short = resources.filter((key) => (cost[key] ?? 0) > info.realm[key]!);
    if (reason?.startsWith('You need') && short.length)
      reason = short
        .map((key) => `${number(cost[key]! - info.realm[key]!)} ${key} short`)
        .join(' · ');
    const plan = buildings.find(
      (item) => item.unlocks === order.kind && !info.realm.keep!.built.includes(item.id),
    );
    const choices = home
      ? ''
      : `<nav>${baseKinds.map((key) => action(`kind:${key}`, troops[key].name, key === kind)).join('')}</nav>`;
    const queue = requests
      .map(
        (request, index) =>
          `<div><span>${index + 1}. ${leaders[request.army].name} · ${troops[request.kind].name} · ${siteAt(info, request.place)?.name ?? 'Ardea'}</span>${index ? action(`first:${request.ticket}`, 'First') : ''}${action(`strike:${request.ticket}`, 'Remove')}</div>`,
      )
      .join('');
    const line = info.own
      .filter((unit) => recruits.has(unit.id) && unit.army === captain)
      .map((unit) =>
        action(
          `recruit:${unit.id}`,
          `Find ${troops[unit.kind].name} ${Number(unit.id.slice(6)) + 1}`,
        ),
      )
      .join('');
    const target = siteAt(info, order.place);
    const lost =
      target && (target.owner !== 'player' || target.level !== 2 || target.burnedUntil > info.tick);
    const local =
      !home || (home.owner === 'player' && home.level === 2 && home.burnedUntil <= info.tick);
    const amend = lost
      ? action(`site:${target.id}`, 'Visit village')
      : full
        ? action('muster', 'Find all twelve')
        : plan
          ? action(`plan:${plan.id}`, `To ${plan.name}`)
          : source(info, cost, undefined, true);
    return `<small>${home?.name ?? 'Ardea'} · ${12 - info.own.length} of 12 places free</small>
      ${lost ? `<p class="fr-short">${reason}</p>` : ''}
      <h2>${troops[kind].name}</h2>${choices}<p>${role[kind]}</p>${head && kind !== head.kind ? purse(info, troops[kind]) : ''}
      <nav>${leaders.map((leader, index) => action(`captain:${index}`, leader.name, index === captain)).join('')}${local ? action('add', 'List unpaid') : ''}</nav>
      ${head ? `<div class="fr-queue">${queue}</div><small>Unpaid · ${leaders[head.army].name} · ${cost.name}</small>` : ''}${purse(info, cost)}
      ${reason && !lost ? `<i class="fr-short">${reason}</i>` : ''}${lost ? relief(info, target) : ''}
      ${head && !full ? bill(info, head) : ''}
      <nav>${head && !reason ? action('seal', `Pay for ${cost.name}`) : ''}${amend ? `<strong class="fr-remedy">${amend}</strong>` : ''}${action('yard', 'Yard')}${site && !lost ? action(`site:${site}`, 'Village') : ''}</nav>${line ? `<nav>${leaders[captain].name} · ${line}</nav>` : ''}`;
  }
  function render(info: Intel) {
    const job = info.realm.keep?.work;
    if (job) commissioned = job;
    const ready =
      !job &&
      commissioned &&
      info.tick < commissioned.finish + 12 &&
      info.realm.keep?.built.includes(commissioned.id)
        ? design(commissioned.id)
        : null;
    const recruit = info.own.find((unit) => unit.id === newest);
    const winter =
      info.tick >= 2 * span(info) - 60 && info.tick < 2 * span(info) && info.realm.reserve < 180;
    const ribbon = [
      action('help', 'Controls  ?'),
      dates.selected() !== undefined &&
        page !== 'date' &&
        action('date', `Return · ${clock(dates.selected()!)}`),
      ...info.own
        .filter((unit) => unit.house && !commands.selected().includes(unit.id))
        .map((unit) => {
          const due = returnDate(sim.year, unit.house!);
          const index = info.own.filter((other) => other.house === unit.house).indexOf(unit) + 1;
          return action(
            `recruit:${unit.id}`,
            `${fork}${info.seats.find((seat) => seat.id === unit.house)!.name} ${index}${due ? ` · ${clock(due)}` : ''}`,
          );
        }),
      search.active() &&
        page !== 'hunt' &&
        action('hunt', search.bearing(info)?.blocked ? 'Trail lost' : 'Crown hunt'),
      job && action('job', `${design(job.id).name} · ${job.finish - info.tick}s`),
      ready && action(`plan:${ready.id}`, `${ready.name} ready`),
      requests.length > 0 && action('list', `Unpaid · ${requests.length}`),
      recruit &&
        action(
          'find',
          `Find ${info.realm.captains![recruit.army].name}’s ${troops[recruit.kind].name}`,
        ),
      winter &&
        !search.active() &&
        page !== 'year' &&
        action('court:highmere', `Winter in ${2 * span(info) - info.tick}s · Store at Larisa`),
    ]
      .filter(Boolean)
      .join('');
    writeEdge(reckoning(info));
    writeThread(ribbon);
    if (!page) return;
    const place = siteAt(info, site);
    const print = page === 'site' ? place!.kind : 'keep';
    const stamp = page === 'raise' ? kind : undefined;
    const ruin = page === 'hunt' ? search.bearing(info)?.site : undefined;
    const impression = page === 'date' ? 'calendar' : ruin ? 'ruin' + ruin.kind : print + stamp;
    if (sheet.dataset.print !== impression) {
      sheet.querySelector('aside')!.innerHTML =
        page === 'date' ? almanacPrint() : ruin ? ruinPrint(ruin.kind) : woodcut(print, stamp);
      sheet.dataset.print = impression;
    }
    sheet.dataset.site = page === 'site' ? site : '';
    const pages = {
      date: () => dates.page(info, requests[0]),
      site: () => {
        const picked = info.own.filter((unit) => commands.selected().includes(unit.id));
        const count = picked.length;
        const leaders = info.realm
          .captains!.map((leader, index) =>
            info.own.some((unit) => unit.army === index)
              ? action(
                  `wing:${index}`,
                  leader.name,
                  !!count && picked.every((unit) => unit.army === index),
                )
              : '',
          )
          .join('');
        return (
          holding(
            info,
            place!,
            count
              ? `Send ${count === 1 ? troops[picked[0].kind].name : count} to hold`
              : 'March here',
          ) +
          `<nav>Company ${leaders}${place!.burnedUntil > info.tick ? relief(info, place) : ''}</nav>`
        );
      },
      market,
      yard,
      raise: cloth,
      help: () =>
        controls(!!sim.year.household, sim.year.openCampaign) +
        `<nav>${action('guide', commands.quiet() ? 'Show tips' : 'Hide tips')}${action('site:fenacre', 'Find Nysa')}${action('site:hazelwick', 'Pella')}${action('plan:fletcher', 'Fletcher')}</nav>`,
      year: () =>
        almanac(ctx, info) +
        `<nav>${action('date', 'Calendar')}${action(replace ? 'replace' : 'save', replace ? 'Replace local save and leave' : 'Save and leave')}<i>Send your plans again when you return.</i></nav>`,
      shards: crownPage,
      hunt: () => search.cloth(info, commands.selected()),
    };
    const content = pages[page](info);
    const html = content + (result ? `<output>${result}</output>` : '');
    writePage(html);
  }
  function close() {
    dates.show(false);
    const updateThread = page === 'hunt' || page === 'year' || page === 'date';
    replace = false;
    page = undefined;
    sheet.hidden = true;
    result = '';
    if (updateThread) render(sim.senses());
  }
  function open(next: Page, id = '') {
    replace = false;
    field.querySelector('.fr-charge')?.remove();
    if (next === 'site' && id === 'fenacre') commands.surveyed();
    site = id;
    page = next;
    sheet.dataset.page = next;
    sheet.scrollTop = 0;
    dates.show(next === 'date');
    result = '';
    sheet.hidden = false;
    render(sim.senses());
  }
  function help() {
    if (page === 'help') return previous ? open(previous, site) : close();
    previous = page;
    open('help', site);
    // Keep Space on the sheet while open and release it back to jump on close.
    sheet.querySelector<HTMLButtonElement>('[data-act="close"]')?.focus({ preventScroll: true });
  }
  function click(event: MouseEvent) {
    const button = (event.target as Element).closest<HTMLElement>('[data-act]');
    if (!button || !button.isConnected || field.hidden) return;
    const [key, id] = button.dataset.act!.split(':');
    const info = sim.senses();
    const place = siteAt(info, site);
    result = '';
    const issue = (order: YearOrder, success: string) => {
      const error = sim.order(order);
      result = error ?? success;
      commands.refresh();
      return !error;
    };
    switch (key) {
      case 'date':
        commands.table();
        return open('date');
      case 'earlier':
      case 'later':
      case 'nearest':
      case 'today':
      case 'winter':
        dates.move(key, info);
        render(info);
        return;
      case 'guide':
        commands.toggle();
        close();
        commands.refresh();
        return;
      case 'wing': {
        const village = site;
        commands.company(Number(id));
        return open('site', village);
      }
      case 'save':
      case 'replace':
        if (event.detail > 1) return;
        result = commands.save(key === 'replace' && replace);
        replace = result.startsWith('Replace');
        break;
      case 'help':
        return help();
      case 'close':
        return page === 'help' ? help() : close();
      case 'year':
      case 'market':
      case 'shards':
      case 'yard':
        return open(key);
      case 'ruins':
        if (!search.active())
          search.choose(
            info,
            info.relics!.sites.findIndex((site) => !site.found),
          );
        if (!search.active()) search.choose(info, 0);
        close();
        commands.refresh();
        return commands.table();
      case 'hunt':
        return open('hunt');
      case 'ruin':
        search.choose(info, Number(id));
        commands.refresh();
        return open('hunt');
      case 'trail': {
        const item = info.relics!.items.find((item) => item.id === id);
        if (item?.origin === undefined) return;
        search.choose(info, item.origin, item.id);
        commands.refresh();
        return open('hunt');
      }
      case 'company':
        commands.company(Number(id));
        return open('hunt');
      case 'ground': {
        const target = search.bearing(info);
        if (target && !target.blocked) commands.explore(target.point);
        return;
      }
      case 'expedition': {
        const target = search.bearing(info);
        if (target && !target.blocked && !target.item?.holder) commands.march(target.point);
        return;
      }
      case 'bearer': {
        const target = search.bearing(info);
        if (target?.item?.holder?.side === 'player' && 'id' in target.point)
          commands.find(String(target.point.id));
        return;
      }
      case 'release':
        close();
        search.release();
        return commands.refresh();
      case 'use':
        if (id === 'horn' || id === 'veil') issue({ type: 'relic', use: id }, '');
        break;
      case 'dusk':
        close();
        return commands.focus(keeps.enemy);
      case 'court':
        close();
        return commands.visit(info.seats.find((seat) => seat.id === id)!);
      case 'look':
        return commands.focus(place ?? keeps.player);
      case 'march':
        if (place) commands.march(place);
        return;
      case 'muster':
        return commands.muster();
      case 'site':
        commands.focus(siteAt(info, id)!);
        return open('site', id);
      case 'improve':
        issue(
          { type: 'build', place: site, work: 'improve' },
          `${place!.name} improved · Levies available`,
        );
        break;
      case 'plan':
        work = id as Building;
        return open('yard');
      case 'job':
        work = info.realm.keep!.work!.id;
        return open('yard');
      case 'build':
        issue({ type: 'build', place: 'keep', work }, `${design(work).name} commissioned`);
        break;
      case 'give':
        if (id === get) get = give;
        give = id as Resource;
        break;
      case 'get':
        if (id === give) give = get;
        get = id as Resource;
        break;
      case 'trade':
        issue(
          { type: 'trade', give, get },
          `Gave ${lot} ${give} · received ${quote(info.prices!, give, get, marketRate(info.seats, 'player'))} ${get}`,
        );
        break;
      case 'raise':
        kind = place ? 'levy' : (design(work).unlocks ?? 'levy');
        return open('raise', site);
      case 'list':
        kind = requests[0].kind;
        captain = requests[0].army;
        return open('raise', requests[0].place);
      case 'kind':
        kind = id as Troop;
        break;
      case 'captain':
        captain = Number(id);
        break;
      case 'add':
        requests.push({ ...draft(), ticket: serial++ });
        break;
      case 'first':
      case 'strike': {
        const index = requests.findIndex((request) => request.ticket === Number(id));
        if (
          event.detail > 1 ||
          index < 0 ||
          (edited &&
            event.detail &&
            (event.clientX || event.clientY) &&
            event.timeStamp - edited.timeStamp < 450 &&
            Math.hypot(event.clientX - edited.clientX, event.clientY - edited.clientY) < 5)
        )
          return;
        edited = event;
        const [request] = requests.splice(index, 1);
        if (key === 'first') requests.unshift(request);
        break;
      }
      case 'seal': {
        if (!requests.length || event.detail > 1 || ctx.time - lastSeal < 0.45) return;
        const { ticket, ...head } = requests[0];
        lastSeal = ctx.time;
        const error = obstacle(info, head);
        if (error) break;
        if (!issue(head, `${troops[head.kind].name} raised · ready now`)) break;
        requests.shift();
        const born = sim.senses().own.find((unit) => !info.own.some((old) => old.id === unit.id));
        if (born) {
          newest = born.id;
          recruits.add(born.id);
          captain = head.army;
          commands.born(born.id, head.army);
        }
        break;
      }
      case 'find':
        if (newest) {
          close();
          commands.find(newest);
        }
        return;
      case 'recruit':
        if (info.own.some((unit) => unit.id === id)) {
          close();
          commands.find(id);
        }
        return;
    }
    render(sim.senses());
  }
  for (const element of [edge, thread, sheet]) element.onclick = click;
  return {
    witness: dates.witness,
    calendar: dates.save,
    bookmark: dates.restore,
    render,
    open,
    close,
    help,
    active: () => !!page,
    unpaid: () => requests.map(({ ticket, ...order }) => order),
    restore(list: Request[], info: Intel) {
      for (const request of list) requests.push({ ...request, ticket: serial++ });
      work = info.realm.keep?.work?.id ?? 'fletcher';
    },
    refuse(message: string) {
      result = message;
      render(sim.senses());
    },
    escape: () => (page === 'help' ? help() : close()),
  };
}
