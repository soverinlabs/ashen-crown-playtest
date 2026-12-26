import './year-ashen.css';
import type { Senses } from '../brain';
import { sanctuary } from '../sim/ashen';
import { clock, title, type Year, type YearOrder } from '../sim/year';

export function mountAshen(root: HTMLElement) {
  root
    .querySelector('#world-line')!
    .insertAdjacentHTML(
      'afterbegin',
      '<button id="ash-marker" data-ledger="ashen" title="See barrows and threatened villages"></button>',
    );
  root.querySelector('#active-terms')!.insertAdjacentHTML('afterend', '<div id="ash-terms"></div>');
}

export function ashMarker(info: Senses) {
  const { barrows, routes, ended } = info.ashen!;
  const seals = barrows.reduce((sum, tomb) => sum + tomb.seals, 0);
  return `◇ Ashen · ${ended ? 'Gone' : `${routes.length} ${routes.length === 1 ? 'band' : 'bands'}`} · ${seals}/6 seals`;
}

export function ashTerms(info: Senses) {
  const { offer, peace, ended, nextTruce, exhausted } = info.ashen!;
  if (ended || info.tick < 300) return '';
  if (!peace && exhausted) return '<small>All three Ashen truces have been used.</small>';
  if (!peace && nextTruce > info.tick)
    return `<small>Next Ashen truce at ${clock(nextTruce)}.</small>`;
  const wait = info.parley!.player.next - info.tick;
  const terms = 'Truce against the Ashen';
  const actions = peace
    ? `<b>${terms} · ${peace - info.tick}s left</b>`
    : offer
      ? `<b>${terms} · ${offer.expires - info.tick}s to answer</b>${
          offer.side === 'enemy'
            ? '<button data-ash="accept">Accept</button> <button data-ash="decline">Decline</button>'
            : ''
        }`
      : `<button data-ash="offer" ${wait > 0 ? 'disabled' : ''}>${terms} · 120s</button>`;
  return `${actions}<small>Squads ignore each other within 9 steps of barrows and fallen villages. Hold to fight wraiths. Press there breaks the truce: −3 Word and −2 favor at every court.</small>`;
}

export function ashRequests(info: Senses) {
  const ash = info.ashen;
  if (!ash) return '';
  const offer =
    ash.offer?.side === 'enemy'
      ? `<button data-act="parley">Veyra · ${ash.offer.expires - info.tick}s<small>Truce against the Ashen ↗</small></button>`
      : '';
  return (
    offer +
    ash.pleas
      .map(
        (plea, index) =>
          `<button data-plea="${index}">${info.seats.find((seat) => seat.id === plea.court)!.ruler} · ${plea.expires - info.tick}s<small>Send a squad to ${plea.name} or lose 2 favor</small></button>`,
      )
      .join('')
  );
}

const close = '<button class="dismiss" data-act="close" aria-label="Close">×</button>';
export function ashVillage(info: Senses, id: string, selected: string[]) {
  const blight = info.ashen?.blight[id];
  if (!blight) return;
  const site = info.villages!.find((village) => village.id === id)!;
  const state = blight.fallen
    ? `Fallen · no yield. Next band in ${blight.next - info.tick}s.`
    : `Blighted · ${title(site.owner)} · half yield.`;
  return `${close}<small>${info.seats.find((seat) => seat.id === site.region)!.name} · ${site.kind}</small>
    <h2>${site.name}</h2><b>${state}</b><p>Clear the wraiths, then hold alone for 20s to cleanse. Kilns deal double damage.</p>
    <button data-act="send" ${selected.length ? '' : 'disabled'}>Send to cleanse · ${blight.seconds}/20s<small>${selected.length || 'No'} squads selected</small></button>
    <footer>+2 favor with this court and +1 Word.</footer>`;
}

export function ashPanel(info: Senses, selected: string[]) {
  const ash = info.ashen!,
    tick = info.tick;
  if (ash.ended) return `${close}<h2>The Ashen are gone</h2>Both barrows are closed for the war.`;
  const tombs = ash.barrows
    .map((tomb, index) => {
      const state =
        tomb.seals === 3
          ? 'Closed'
          : tick < 360
            ? 'Wakes at 6:00'
            : tomb.until > tick
              ? `Sealed · ${tomb.until - tick}s`
              : tomb.seconds
                ? `Sealing · ${tomb.seconds}/30s`
                : `Next band · ${tomb.next - tick}s`;
      return `<div class="ash-row"><button data-tomb="${index}">${tomb.name} barrow ↗<small>${state} · ${tomb.seals}/3</small></button>
      <button data-seal="${index}" ${!selected.length || tomb.seals === 3 ? 'disabled' : ''}>Send ${selected.length || 'squads'}</button></div>`;
    })
    .join('');
  const villages = info
    .villages!.map((site) => {
      const blight = ash.blight[site.id];
      const routes = ash.routes.filter((route) => route.target === site.id);
      const arrival = routes.length
        ? Math.min(...routes.map((route) => route.arrival)) - tick
        : null;
      const state = blight?.fallen
        ? 'Fallen'
        : blight
          ? 'Blighted'
          : arrival === null
            ? ''
            : arrival > 0
              ? `Wraiths · ${clock(arrival)}`
              : `Blight in ${20 + arrival}s`;
      return state ? `<button data-ash-site="${site.id}">${site.name} · ${state} ↗</button>` : '';
    })
    .join('');
  return `${close}<small>${tick >= 960 ? 'Ash storm · half sight near both edges' : tick >= 360 ? 'The barrows are awake' : tick >= 300 ? 'The barrows stir' : 'Sleeping until 6:00'}</small>
    <h2>The Ashen</h2>${tombs}<p>Hold an awake barrow with three squads for 30s, clear of wraiths and rivals. Each seal lasts 3 minutes and earns 1 favor at every court. The third closes it for good.</p>
    ${villages}<p>Bring kilns for double damage. Wraiths blight a village in 20s and take it 40s later. Clear them and hold for 20s to cleanse.</p>`;
}

export function confirmAsh(
  year: Year,
  order: YearOrder,
  dialog: HTMLDialogElement,
  send: () => void,
) {
  if (!year.ashen?.peace || order.type !== 'field' || order.stance !== 'press') return false;
  if (
    !(order.pos
      ? sanctuary(year, order.pos)
      : year.units.some((unit) => order.ids.includes(unit.id) && sanctuary(year, unit)))
  )
    return false;
  dialog.querySelector('p')!.textContent =
    'Press here breaks the Ashen truce. Lose 3 Word and 2 favor at every court.';
  dialog.querySelectorAll('button')[1].onclick = () => {
    dialog.close();
    send();
  };
  dialog.showModal();
  return true;
}
