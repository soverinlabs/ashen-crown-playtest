import './year-siege.css';
import type { Senses } from '../brain';
import { keepName, siegeRules, type SiegePay } from '../sim/siege';
import { clock } from '../sim/year';
import { distance } from '../sim/data';
import { siegeCaption } from '../view/year-siege';

export function mountSiege(root: HTMLElement) {
  root
    .querySelector('#world-line')!
    .insertAdjacentHTML(
      'afterbegin',
      '<button id="siege-marker" data-ledger="siege" title="Walls, towers, gate and camps"></button>',
    );
  root
    .querySelector('#active-terms')!
    .insertAdjacentHTML('afterend', '<div id="siege-terms"></div>');
}

export function siegeMarker(info: Senses) {
  const siege = info.siege!;
  if (siege.peace && siege.peace.until > info.tick)
    return `▣ Siege · Terms · ${siege.peace.until - info.tick}s`;
  return `▣ Siege · ${siegeCaption(info)}`;
}

function payLabel(info: Senses, pay: SiegePay) {
  if (pay.kind === 'gold') return `${pay.amount} gold`;
  if (pay.kind === 'village') {
    const site = info.villages?.find((village) => village.id === pay.id);
    return site?.name ?? 'a village';
  }
  const seat = info.seats.find((item) => item.id === pay.court);
  return seat ? `oath at ${seat.name}` : 'a court oath';
}

export function siegeTerms(info: Senses) {
  const siege = info.siege;
  if (!siege) return '';
  if (siege.peace && siege.peace.until > info.tick)
    return `<b>Siege terms · ${siege.peace.until - info.tick}s left</b><small>Attacking the keep or raising a camp breaks your word.</small>`;
  const wait = info.parley!.player.next - info.tick;
  if (siege.offer) {
    const mine = siege.offer.side === info.side;
    return `<b>Siege terms · ${siege.offer.expires - info.tick}s · ${payLabel(info, siege.offer.pay)}</b>${
      mine
        ? ''
        : '<button data-siege="accept">Accept</button> <button data-siege="decline">Decline</button>'
    }<small>Lift the siege for ${clock(siegeRules.termsSeconds)}.</small>`;
  }
  if (!siege.home.camp) return '';
  const village = info.villages?.find(
    (site) => site.owner === info.side && site.burnedUntil <= info.tick,
  );
  const court = info.seats.find((seat) => seat.oath === info.side);
  const goldReady = info.realm.gold >= siegeRules.termsGold && wait <= 0;
  const villageReady = !!village && wait <= 0;
  const oathReady = !!court && wait <= 0;
  return `<b>Offer terms to lift the siege</b>
    <button data-siege-offer="gold" ${goldReady ? '' : 'disabled'}>${siegeRules.termsGold} gold</button>
    <button data-siege-offer="village" ${villageReady ? '' : 'disabled'} data-village="${village?.id ?? ''}">${village ? village.name : 'A village'}</button>
    <button data-siege-offer="oath" ${oathReady ? '' : 'disabled'} data-court="${court?.id ?? ''}">${court ? court.name : 'A court oath'}</button>
    <small>Accepting is a promise. Breaking it costs Word and favor.</small>`;
}

const close = '<button class="dismiss" data-act="close" aria-label="Close">×</button>';

export function siegePanel(info: Senses, selected: string[]) {
  const siege = info.siege!;
  const tick = info.tick;
  const fort = siege.home;
  const yard = info.realm.keep?.built.includes('siegeYard');
  const towers = fort.towers
    .map((tower) => {
      const state =
        tower.hp > 0
          ? `${Math.ceil(tower.hp)} hp`
          : tower.rebuild !== null
            ? `Rebuild · ${tower.rebuild - tick}s`
            : 'Fallen';
      return `<div class="siege-row"><button data-siege-tower="${tower.id}">Tower ${tower.id + 1}<small>${state}</small></button>
      <button data-siege-rebuild="${tower.id}" ${tower.hp > 0 || tower.rebuild !== null ? 'disabled' : ''}>Rebuild</button></div>`;
    })
    .join('');
  const levy = selected
    .map((id) => info.own.find((unit) => unit.id === id))
    .find((unit) => unit?.kind === 'levy');
  const hasLadder = levy && siege.ladders.some((item) => item.id === levy.id);
  const sallyLeft = Math.max(0, fort.sallyUntil - tick);
  const rams = info.foes.filter(
    (unit) => unit.kind === 'ram' && distance(unit, fort.gate) <= 10,
  ).length;
  const climbs = siege.ladders.filter((item) => item.seconds && !item.climbed);
  const name = keepName(info.side);
  return `${close}<small>${name} · gate faces the river</small>
    <h2>${fort.camp ? 'Under siege' : `Walls of ${name}`}</h2>
    <p>Gate ${Math.ceil(fort.gate.hp)} / ${fort.gate.max}${fort.gate.hp <= 0 ? ' · Broken' : fort.gate.openUntil > tick ? ' · Open' : ''}.
    ${fort.camp ? `${info.side === 'player' ? 'Veyra’s' : 'Your'} camp since ${clock(fort.camp.since)} · village income halved.` : 'No camp at your walls.'}</p>
    ${rams ? `<strong>${rams === 1 ? 'A ram is' : `${rams} rams are`} at the gate.</strong>` : ''}
    ${climbs.map((item) => `<div>${item.side === info.side ? 'Your' : 'Enemy'} Levies climbing · ${item.seconds}/${siegeRules.climbSeconds}s</div>`).join('')}
    ${siege.rival.camp ? `<p>${info.side === 'player' ? 'Your' : 'Veyra’s'} camp at the rival keep since ${clock(siege.rival.camp.since)}.</p>` : ''}
    ${towers}
    <p>Rams break the gate. Levies with ladders climb in ${siegeRules.climbSeconds}s at the wall (at most ${siegeRules.ladderCap} at once). Sally opens the gate for ${siegeRules.sallySeconds}s and draws tower fire toward rams. A camp forms after ${siegeRules.campSeconds}s nearby.</p>
    <button data-siege="sally" ${sallyLeft || fort.gate.hp <= 0 ? 'disabled' : ''}>Sally${sallyLeft ? ` · ${sallyLeft}s` : ''}</button>
    <button data-siege-ladder="${levy?.id ?? ''}" ${!yard || !levy || hasLadder ? 'disabled' : ''}>Fit ladders · ${siegeRules.ladderTimber} timber<small>${levy ? 'Selected Levy' : 'Select a Levy'}${yard ? '' : ' · Need Siege yard'}</small></button>
    <footer>Walls make towers shoot harder. Attack from the flanks to bring towers down. Rebuild with timber and stone when rivals are clear.</footer>`;
}

export function siegeKeepNote(info: Senses) {
  if (!info.siege) return '';
  return ` · ${siegeCaption(info)}`;
}
