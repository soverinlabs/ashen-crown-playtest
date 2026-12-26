import { frontierReport } from './history';
import {
  voteDeadline,
  span,
  assembly,
  clock,
  count,
  finalCouncil,
  guardTime,
  OATH_FAVOR,
  wishes,
  type Deal,
  type Seat,
  type Year,
} from '../../sim/year';
import type { FrontierContext } from '../types';
import { eclipse, filigree, orrery } from './insignia';
import { device, dye, frontispiece, seal } from './dies';
import { allegiance, contested, gift, posted, requirement } from './campaign';
import type { Intel } from './survey';
import { river } from './river';
import './council.css';
import { kinship, rivalOf } from './house';
import { politics } from '../../sim/politics';

function occupation(info: Intel, seat: Seat) {
  if (contested(info, seat))
    return 'Both armies are here. One must leave before the other can take control.';
  if (seat.willing === 'player' && seat.guard === 'neutral')
    return 'This town backs you. You don’t need troops here.';
  const held = seat.taking === 'player' ? seat.seconds : 0;
  const guard = Math.max(
    guardTime(info.tick, info) - held,
    assembly(info.tick, info.seats, seat, 'player', info) - info.tick,
  );
  return seat.guard === 'player'
    ? 'Your troops control the gate. Leave and the council chooses.'
    : `Hold the gate alone for ${clock(guard)}. Their vote only counts while your troops stay.`;
}

export function audience(
  ctx: FrontierContext,
  root: HTMLElement,
  resume: () => void,
  march: (seat: Seat) => string | null,
  selection: () => number,
  muster: () => void,
  release: () => void,
) {
  const dialog = document.createElement('dialog');
  dialog.className = 'fr-audience';
  dialog.setAttribute('aria-label', 'Court audience');
  root.append(dialog);
  let purchase: MouseEvent | undefined;
  dialog.onkeydown = (event) => {
    if (event.repeat && ['Space', 'Enter', 'NumpadEnter'].includes(event.code))
      event.preventDefault();
  };
  dialog.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('[data-deal]');
      if (!button) return;
      if (
        button.disabled ||
        button.hidden ||
        event.detail > 1 ||
        (purchase &&
          event.detail &&
          event.timeStamp - purchase.timeStamp < 450 &&
          Math.hypot(event.clientX - purchase.clientX, event.clientY - purchase.clientY) < 6)
      ) {
        event.stopImmediatePropagation();
        return;
      }
      purchase = event;
    },
    true,
  );
  dialog.onclose = resume;
  dialog.oncancel = release;
  dialog.onclick = (event) => {
    if (event.target === dialog) {
      release();
      dialog.close();
    }
  };
  function open(seat: Seat) {
    const deals: [Deal | 'march' | 'choose', string, string][] = [
      ['gift', 'Send a gift', '30 gold'],
      ['pledge', 'Promise food', '30 food in 30s'],
    ];
    const start = ctx.sim.senses();
    const realm = start.realm;
    const troops = posted(start, seat);
    if (seat.id === 'redreach' && realm.tower !== seat.id)
      deals.unshift(['tower', 'Build a watchtower', troops ? '60 gold' : 'Bring troops · 60 gold']);
    if (seat.id === 'elderfen' && realm.mill !== 100)
      deals.unshift(['mill', 'Repair the mill', '45 gold']);
    else if (seat.id === 'elderfen' || seat.id === 'glasscourt') deals.reverse();
    if (seat.id === 'highmere') {
      if (realm.reserve < 180 && ctx.sim.year.tick < 2 * span(ctx.sim.year))
        deals.unshift(['store', 'Store winter grain', '40 food for 60 reserve']);
      else deals.reverse();
    }
    const drill = seat.id === 'saltmere' && !seat.hearings.player.proof;
    const patrol = seat.id === 'redreach' && !seat.hearings.player.proof;
    const needed = drill ? 3 : 1;
    if (!troops || contested(start, seat) || seat.guard === 'enemy' || (drill && !seat.drill)) {
      const action =
        selection() < needed
          ? (['choose', 'Find troops', drill ? 'Choose three' : 'Select a group'] as const)
          : ([
              'march',
              seat.guard === 'enemy' || contested(start, seat)
                ? 'Challenge the guard'
                : patrol
                  ? 'Guard the road'
                  : drill
                    ? 'March to drill'
                    : 'Visit the gate',
              `Send ${selection()} ${selection() === 1 ? 'regiment' : 'regiments'}`,
            ] as const);
      if (drill || patrol || seat.guard === 'enemy' || contested(start, seat))
        deals.unshift([...action]);
      else deals.push([...action]);
    }
    const call = start.calls.find((item) => item.place === seat.id);
    if (call)
      deals.splice(
        deals.findIndex(([deal]) => deal === 'pledge'),
        0,
        [
          'answer',
          call.need === 'trade'
            ? 'Trade for gold now'
            : call.need === 'escort'
              ? 'Guard the road now'
              : `Send ${call.need} now`,
          call.need === 'escort'
            ? troops
              ? 'Use patrol'
              : '20 gold'
            : call.need === 'gold'
              ? '15 gold'
              : '15 food',
        ],
      );
    const h = ctx.sim.year.household;
    if (seat.id === 'highmere' && h?.localStart && !h.atWar && !seat.hearings.player.proof)
      deals.sort(([a], [b]) => Number(b === 'pledge') - Number(a === 'pledge'));
    dialog.style.setProperty('--dye', dye(seat));
    dialog.innerHTML = `<article><button class="fr-turn" aria-pressed="false">${frontispiece(seat)}<span>${seal(seat)}</span><i>Family and troops</i></button><small>Talks at ${seat.name}</small>
      <h2>${seat.ruler}</h2><blockquote></blockquote>${filigree}
      <small class="fr-standing"></small><p></p>
      <div class="fr-purse"></div>
      <div class="fr-deals">${deals.map(([deal, action, cost]) => `<button data-deal="${deal}">${action}<i>${cost}</i></button>`).join('')}</div><div class="fr-deals fr-kin" hidden></div>
      <details><summary>Occupy the gate</summary><div></div></details>
      <output aria-live="polite"></output><small>Return to the campaign</small><footer><button class="fr-leave">Track ${seat.name}</button><button class="fr-release">${seat.oath === 'player' ? 'Next town' : 'Stop tracking'}</button></footer></article>`;
    const turn = dialog.querySelector<HTMLButtonElement>('.fr-turn')!;
    const front = dialog.querySelector<HTMLElement>('.fr-deals')!;
    const reverse = dialog.querySelector<HTMLElement>('.fr-kin')!;
    turn.hidden = !start.houses;
    turn.onclick = () => {
      front.hidden = !front.hidden;
      reverse.hidden = !front.hidden;
      turn.setAttribute('aria-pressed', String(front.hidden));
      turn.querySelector('i')!.textContent = front.hidden ? 'Gifts and trade' : 'Family and troops';
    };
    reverse.onclick = (event) => {
      const deal = (event.target as Element).closest<HTMLElement>('[data-deal]')?.dataset.deal;
      if (deal !== 'call_banners' && deal !== 'marriage') return;
      const error = ctx.sim.order({ type: 'court', place: seat.id, deal });
      const now = ctx.sim.senses();
      paint(
        error ??
          (deal === 'marriage'
            ? `${seat.name} now votes for Ardea.`
            : `${now.own.filter((unit) => unit.house === seat.id).length} squads joined you.`),
      );
    };
    function paint(result?: string) {
      const info = ctx.sim.senses();
      const current = info.seats.find((item) => item.id === seat.id)!;
      const proof = current.hearings.player.proof;
      const offer = gift(info, current);
      const promise = info.realm.promise;
      const shortFood = Math.max(0, 30 - Math.floor(info.realm.food));
      dialog.querySelector('.fr-purse')!.textContent =
        `${Math.floor(info.realm.gold)} gold · ${Math.floor(info.realm.food)} food · ${info.realm.word} trust`;
      reverse.innerHTML = kinship(info, current, ctx.sim.year);
      dialog.querySelector('blockquote')!.textContent = proof
        ? `“${frontierReport(`Your ${proof}.`)}”`
        : seat.id === 'glasscourt'
          ? '“Deliver food twice, or once if you have less than 30 left after delivery.”'
          : `“${wishes[seat.id]}”`;
      let marked = false;
      front.querySelectorAll<HTMLButtonElement>('button').forEach((button, index) => {
        const [deal] = deals[index];
        if (deal === 'gift') {
          const when = offer.wait
            ? `Negotiate again in ${offer.wait}s of play`
            : offer.short
              ? `Short ${offer.short} gold`
              : `+${offer.gain} support`;
          const rival = rivalOf(info, current);
          const risk = rival
            ? Math.min(16 + rival.favor, Math.floor(offer.gain / politics.divisor))
            : 0;
          button.innerHTML = `Gift · ${offer.cost} gold<i>${when}${risk ? ` · ${rival!.name} −${risk}` : ''}</i>`;
        }
        if (deal === 'pledge') {
          button.querySelector('i')!.textContent = promise
            ? `Delivery in ${clock(promise.due - info.tick)}`
            : '30 food in 30s';
          button.classList.toggle('fr-risk', !promise && shortFood > 0);
        }
        button.disabled =
          (deal === 'tower' && (!troops || info.realm.gold < 60)) ||
          (deal === 'store' &&
            (info.realm.food < 40 || info.realm.reserve >= 180 || info.tick >= 2 * span(info))) ||
          (deal === 'mill' && info.realm.gold < 45) ||
          (deal === 'answer' &&
            (call?.need === 'escort'
              ? !troops && info.realm.gold < 20
              : info.realm[call?.need === 'gold' ? 'gold' : 'food'] < 15)) ||
          (deal === 'pledge' && (!!info.realm.promise || info.tick + 30 > voteDeadline(info))) ||
          (deal === 'gift' && !!(offer.wait || offer.short || !offer.gain));
        button.hidden =
          (!!proof && deal === 'tower') ||
          (deal === 'mill' && info.realm.mill === 100) ||
          (deal === 'answer' && !info.calls.some((item) => item.id === call?.id));
        const relevant =
          contested(info, current) || current.guard === 'enemy'
            ? deal === 'choose' || deal === 'march'
            : proof
              ? current.hearings.player.listening < 0
                ? deal === 'march' || deal === 'choose'
                : current.favor < OATH_FAVOR && deal === 'gift'
              : deal === 'pledge'
                ? !patrol && !drill
                : deal !== 'gift' && deal !== 'answer';
        const highlight =
          !marked &&
          relevant &&
          !button.hidden &&
          !button.disabled &&
          !(deal === 'pledge' && shortFood) &&
          !(
            deal === 'choose' &&
            !drill &&
            !patrol &&
            current.guard !== 'enemy' &&
            !contested(info, current)
          );
        button.classList.toggle('fr-wish', highlight);
        marked ||= highlight;
      });
      dialog.querySelector('.fr-standing')!.textContent =
        `${allegiance(current)} · ${current.favor} support`;
      dialog.querySelector('p')!.textContent =
        info.houses?.pacts.player?.place === seat.id
          ? 'Your agreement protects this vote.'
          : proof &&
              current.favor < OATH_FAVOR &&
              current.oath !== 'player' &&
              current.guard !== 'enemy' &&
              !contested(info, current)
            ? `Need ${OATH_FAVOR - current.favor} more support to be considered.`
            : patrol && !proof && !troops && !contested(info, current)
              ? ''
              : requirement(info, current, true);
      const advice = dialog.querySelector('p')!;
      if (!proof && current.oath === 'neutral' && current.favor < 0)
        advice.textContent += `\nPharah leads by ${-current.favor}. Gain ${OATH_FAVOR - current.favor} support to reach +${OATH_FAVOR}.`;
      if (shortFood && !promise && info.tick + 30 <= voteDeadline(info))
        advice.textContent += `\nShort ${shortFood} food. Failure costs trust and support.`;
      dialog.querySelector('details div')!.textContent = occupation(info, current);
      dialog.querySelector('output')!.textContent =
        result ?? (promise && promise.place === seat.id ? `Food due at ${clock(promise.due)}` : '');
    }
    front.querySelectorAll('button').forEach((button, index) => {
      const [deal, label] = deals[index];
      button.addEventListener('click', () => {
        if (deal === 'choose') {
          dialog.close();
          muster();
          return;
        }
        if (deal === 'march') {
          const error = march(seat);
          if (error) paint(error);
          else dialog.close();
          return;
        }
        const before = ctx.sim.senses();
        const error = ctx.sim.order({
          type: 'court',
          place: seat.id,
          deal,
          ...(deal === 'answer' && { call: call!.id }),
        });
        if (!error && deal === 'gift') {
          const after = ctx.sim.senses();
          const favor = (info: Intel) => info.seats.find((item) => item.id === seat.id)!.favor;
          const rival = rivalOf(before, seat);
          paint(
            `${seat.name} ${favor(before)} to ${favor(after)}${rival ? ` · ${rival.name} ${rival.favor} to ${rivalOf(after, seat)!.favor}` : ''} · −${before.realm.gold - after.realm.gold} gold`,
          );
          dialog.querySelector<HTMLButtonElement>('.fr-leave')!.focus({ preventScroll: true });
          return;
        }
        paint(
          error ??
            (deal === 'store'
              ? `Stored 60 · ${ctx.sim.senses().realm.reserve} in reserve.`
              : deal === 'pledge'
                ? `30 food will be sent automatically at ${clock(ctx.sim.year.tick + 30)}.`
                : `${label} — accepted.`),
        );
      });
    });
    dialog.querySelector<HTMLButtonElement>('.fr-leave')!.onclick = () => dialog.close();
    dialog.querySelector<HTMLButtonElement>('.fr-release')!.onclick = () => {
      release();
      dialog.close();
    };
    paint();
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('.fr-leave')!.focus({ preventScroll: true });
  }
  return { open, active: () => dialog.open };
}

function verdictSeal(year: Year) {
  if (year.end === 'oaths') {
    return year.seats
      .map(
        (
          seat,
          index,
        ) => `<svg viewBox="-18 -26 36 56" style="--delay:${index * 0.18}s" aria-hidden="true">
      <path d="M-15 -23H15V12L0 26L-15 12Z" fill="${{ player: '#233e67', enemy: '#80291d', neutral: '#41372c' }[seat.oath]}" stroke="currentColor"/>
      <path d="${device(seat)}" transform="translate(0 -3) scale(.74)" fill-rule="evenodd" fill="currentColor"/>
    </svg>`,
      )
      .join('');
  }
  if (year.end === 'keep')
    return `<svg viewBox="-50 -47 100 94" fill="currentColor" aria-hidden="true">
    <path d="M-40 30V-9H-44L-33 -28L-21 -9H-25V-2H-14V-21H-18L-3 -45L-11 -13L-5 -16L-12 10L-7 9L-13 30Z"/>
    <path d="M2 -43L18 -21H14V-2H25V-9H21L33 -28L44 -9H40V30H-5L5 1L-3 3L6 -23L-1 -17Z"/>
    </svg>`;
  return `<svg viewBox="-50 -47 100 94" fill="currentColor" aria-hidden="true">
    <path d="M-36 19L-48 -27L-18 -6L-16 19ZM-34 24H-15V31H-32Z"/>
    <path d="M-13 19L-15 -7L0 -40L15 -7L13 19ZM-12 24H12V31H-12Z"/>
    <path d="M36 19L48 -27L18 -6L16 19ZM34 24H15V31H32Z"/></svg>`;
}

function result(year: Year) {
  const win = year.winner === 'player';
  const draw = year.winner === 'draw';
  const council = finalCouncil(year);
  const both = !year.keeps.player && !year.keeps.enemy;
  const fallen = win ? 'Pharah Keep' : 'Ardea Keep';
  const news = year.news.map((row) => ({ ...row, text: frontierReport(row.text) }));
  const breach = news.some(
    (item) => !item.side && item.text.includes(`gate at ${fallen} is broken`),
  );
  const title =
    year.end === 'crown'
      ? 'All three crown pieces secured'
      : year.end === 'keep'
        ? both
          ? 'Both bases fell'
          : `${win ? 'Pharah' : 'Ardea'} Keep Falls`
        : 'Final vote';
  const ours = count(year.seats, 'player');
  const balance = `${ours} ${ours === 1 ? 'vote' : 'votes'} to you · ${count(year.seats, 'enemy')} to Pharah`;
  const cause =
    year.end === 'oaths' && council.cause === 'The thaw'
      ? balance
      : year.end === 'crown'
        ? `${win ? 'Your captains' : 'Pharah’s captains'} held all three crown pieces for a minute.`
        : year.end === 'keep' && !both && breach
          ? win
            ? 'Your troops broke through Pharah’s gate.'
            : 'Pharah broke through the gates of Ardea.'
          : frontierReport(council.cause);
  const moment = council.moment;
  const seat = year.seats.find((site) => site.name === moment?.place);
  const memories = news
    .filter((item) =>
      year.end === 'keep'
        ? !item.side &&
          (both || item.text.includes(fallen)) &&
          (item.text.includes('gate at') || item.text.includes('Siege camp at'))
        : item.side === 'player' && item.text.includes(' lost the '),
    )
    .slice(moment ? -1 : -2)
    .map((item) => ({ tick: item.tick, text: `${clock(item.tick)} · ${item.text}` }));
  if (moment && year.end === 'oaths')
    memories.push({ ...moment, text: frontierReport(moment.text) });
  const lines = memories.sort((first, second) => first.tick - second.tick);
  return {
    title,
    cause,
    outcome: draw ? 'Draw' : win ? 'Veyra wins the crown' : 'Pharah wins the crown',
    lines,
    seat,
    moment,
  };
}

export function ending(
  root: HTMLElement,
  year: Year,
  paper: HTMLCanvasElement,
  explore?: () => void,
) {
  const { title, cause, outcome, lines, seat, moment } = result(year);
  const emblem = seat ? seal(seat) : year.end === 'oaths' ? eclipse : verdictSeal(year);
  const curtain = document.createElement('section');
  curtain.className = `fr-ending fr-${year.end}`;
  curtain.innerHTML = `<div class="fr-verdict"><div class="fr-judgment">${verdictSeal(year)}</div><small>${title}</small><strong>${outcome}</strong>${filigree}<i>${cause}</i></div>
    <article><div class="fr-seal">${orrery}${emblem}</div><small>Campaign summary · ${clock(year.tick)}</small>
    <strong>${outcome}</strong><i>${title}</i>${filigree}<p></p><ol></ol>
    <button class="fr-return">Battle report</button><button class="fr-title-back">Return to title</button></article>`;
  const open = river(curtain, year, paper);
  curtain.querySelector('p')!.textContent = cause;
  for (const line of lines) {
    const entry = document.createElement('li');
    const button = document.createElement('button');
    button.textContent = line.text;
    button.onclick = () => open(line.tick, line.text);
    entry.append(button);
    curtain.querySelector('ol')!.append(entry);
  }
  curtain.querySelector<HTMLButtonElement>('.fr-return')!.onclick = () => open();
  curtain.querySelector<HTMLButtonElement>('.fr-title-back')!.onclick = () =>
    location.assign(location.pathname);
  if (explore && year.household) {
    const button = document.createElement('button');
    button.textContent = 'Explore after the campaign';
    button.onclick = () => {
      curtain.remove();
      explore();
    };
    curtain.querySelector('.fr-return')!.after(button);
  }
  root.append(curtain);
  return moment?.pos;
}
