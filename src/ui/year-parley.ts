import './year-parley.css';
import { regions, rulers, type Region } from '../sim/courts';
import { distance } from '../sim/data';
import { resources, type Resource } from '../sim/keep';
import { describe, parleyRules as rules, termsError, type Offer, type Terms } from '../sim/parley';
import { keeps, type Year, type YearOrder } from '../sim/year';
import { effigy } from './year-faces';

const options = (values: readonly (number | string)[], selected: string | number) =>
  values
    .map((value) => `<option ${value === selected ? 'selected' : ''}>${value}</option>`)
    .join('');
const amounts = Array.from(
  { length: rules.maximum / rules.lot },
  (_, index) => (index + 1) * rules.lot,
);
const courts = (selected: Region) =>
  regions
    .map(
      (id) =>
        `<option value="${id}" ${id === selected ? 'selected' : ''}>${rulers[id].realm}</option>`,
    )
    .join('');
const cost = (kind: 'share' | 'truce') => `${rules[kind].word} Word and ${rules[kind].favor} favor`;

export function parleyPanel(
  root: HTMLElement,
  current: () => Year,
  submit: (order: YearOrder, text: string | (() => string)) => void,
) {
  const panel = document.createElement('aside');
  panel.id = 'parley';
  panel.hidden = true;
  panel.innerHTML = `<section id="incoming" hidden>
    <header class="parley-face"><span class="parley-portrait"></span><b>Veyra offers · <time></time></b></header><p></p>
    <button id="accept-offer">Accept</button> <button id="decline-offer">Decline</button><small></small>
  </section>
  <section id="bargain" hidden>
    <button id="close-parley" aria-label="Close parley">×</button><header class="parley-face"><span class="parley-portrait"></span><div><small>Queen Veyra · Dusk Keep</small><h2>Parley with Veyra</h2></div></header>
    <p id="active-terms"></p>
    <nav><button data-term="truce">Truce</button><button data-term="trade">Trade</button><button data-term="share">Share</button></nav>
    <div data-choice="truce">
      <label>Stop fighting <select id="duration">${options(rules.truce.durations, rules.truce.durations[0])}</select> seconds</label>
      <label>Pay <input type="number" min="0" max="${rules.maximum}" value="0" id="payment" aria-label="Payment amount"><select aria-label="Payment resource" id="currency">${options(resources, 'gold')}</select></label>
      <p>March, guard courts and claim neutral villages. Press breaks the truce: lose ${cost('truce')} with every court.</p>
    </div>
    <div data-choice="trade">
      <label>Give <select id="give-amount" aria-label="Give amount">${options(amounts, rules.defaultGive)}</select><select id="give-resource" aria-label="Give resource">${options(resources, 'timber')}</select></label>
      <label>Receive <select id="get-amount" aria-label="Receive amount">${options(amounts, rules.lot)}</select><select id="get-resource" aria-label="Receive resource">${options(resources, 'gold')}</select></label>
      <p>Exchange immediately if both stores have room. Veyra wants goods she needs at a profit.</p>
    </div>
    <div data-choice="share">
      <label>You keep <select id="mine">${courts('redreach')}</select></label>
      <label>Veyra keeps <select id="yours">${courts('highmere')}</select></label>
      <p>Stay more than ${rules.share.radius} away from each other’s court for ${rules.share.duration}s. Entering costs ${cost('share')} there.</p>
    </div>
    <p id="offer-cost"></p><button id="send-offer">Send offer</button>
    <small id="offer-state"></small><p id="parley-reply" role="status"></p>
    <small>Offers last ${rules.lifetime}s. Propose every ${rules.cooldown}s. Keep a truce or share for +${rules.reward} Word each.</small>
  </section>`;
  const confirm = document.createElement('dialog');
  confirm.id = 'break-terms';
  confirm.innerHTML =
    '<h2>Break your word?</h2><p></p><button>Keep terms</button> <button>Confirm order</button>';
  root.append(panel, confirm);
  const get = (selector: string) => panel.querySelector<HTMLElement>(selector)!;
  const incoming = get('#incoming'),
    form = get('#bargain');
  const value = (id: string) => (get(`#${id}`) as HTMLInputElement).value;
  const goods = (key: string) => ({
    resource: value(`${key}-resource`) as Resource,
    amount: Number(value(`${key}-amount`)),
  });
  let kind: Terms['kind'] = 'truce';
  function terms(): Terms {
    if (kind === 'trade') return { kind, give: goods('give'), get: goods('get') };
    if (kind === 'share')
      return { kind, mine: value('mine') as Region, yours: value('yours') as Region };
    const amount = Number(value('payment'));
    return {
      kind,
      duration: Number(value('duration')) as (typeof rules.truce.durations)[number],
      ...(amount && { payment: { amount, resource: value('currency') as Resource } }),
    };
  }
  // Veyra's face follows her last answer: pleased when she accepts or offers, cold when she refuses.
  let mood = NaN;
  let dismissed: Offer | undefined;
  function face(next: number) {
    if (next === mood) return;
    mood = next;
    for (const spot of panel.querySelectorAll('.parley-portrait')) spot.innerHTML = effigy(5, mood);
  }
  function render() {
    const year = current();
    const table = year.parley!;
    const offer = table.open.find((item) => item.side === 'enemy');
    incoming.hidden = !offer || (form.hidden && dismissed === offer);
    panel.hidden = !!year.winner || (incoming.hidden && form.hidden);
    if (panel.hidden) return;
    if (offer) {
      get('time').textContent = `${offer.expires - year.tick}s`;
      get('#incoming p').textContent = describe(offer.terms, true);
      const error = termsError(year, 'enemy', offer.terms, true);
      (get('#accept-offer') as HTMLButtonElement).disabled = !!error;
      get('#incoming small').textContent = error ?? '';
      for (const accept of [true, false]) {
        get(accept ? '#accept-offer' : '#decline-offer').onclick = () =>
          submit(
            { type: 'answer', offer: offer.id, accept },
            `You ${accept ? 'accepted' : 'declined'} the ${offer.terms.kind}.`,
          );
      }
    }
    if (form.hidden) return face(1);
    const { share, truce } = table;
    get('#active-terms').textContent = [
      truce &&
        `Truce · ${truce.until - year.tick}s left${truce.payment ? ` · ${truce.payer === 'player' ? 'You' : 'Veyra'} paid ${truce.payment.amount} ${truce.payment.resource}` : ''}.`,
      share &&
        `Share · ${share.until - year.tick}s left. You keep ${rulers[share.courts.player].realm}. Stay more than ${rules.share.radius} away from ${rulers[share.courts.enemy].realm}.`,
    ]
      .filter(Boolean)
      .join(' ');
    for (const button of panel.querySelectorAll<HTMLElement>('[data-term]'))
      button.setAttribute('aria-pressed', String(button.dataset.term === kind));
    for (const section of panel.querySelectorAll<HTMLElement>('[data-choice]'))
      section.hidden = section.dataset.choice !== kind;
    const draft = terms();
    const wait = table.player.next - year.tick;
    const error = termsError(year, 'player', draft);
    get('#offer-cost').textContent = error ?? describe(draft);
    get('#offer-state').textContent = wait > 0 ? `Another offer in ${wait}s` : '';
    (get('#send-offer') as HTMLButtonElement).disabled = !!error || wait > 0;
    get('#parley-reply').textContent = table.player.reply;
    const reply = table.player.reply;
    face(offer || /accepted/i.test(reply) ? 1 : /declined|refus|broke/i.test(reply) ? -1 : 0);
  }
  for (const button of panel.querySelectorAll<HTMLElement>('[data-term]'))
    button.onclick = () => {
      kind = button.dataset.term as Terms['kind'];
      render();
    };
  panel.oninput = render;
  get('#send-offer').onclick = () =>
    submit(
      { type: 'parley', terms: terms() },
      () => current().parley!.player.reply || 'Offer sent.',
    );
  function close() {
    form.hidden = true;
    render();
  }
  get('#close-parley').onclick = close;
  const [cancel, proceed] = confirm.querySelectorAll('button');
  cancel.onclick = () => confirm.close();
  function check(order: YearOrder, send: () => void) {
    const year = current();
    const { share, truce } = year.parley!;
    const warnings: string[] = [];
    if (truce && order.type === 'field' && order.stance === 'press')
      warnings.push(`Press ends the truce. Lose ${cost('truce')} with every court.`);
    if (share && (order.type === 'field' || order.type === 'raise')) {
      const court = year.seats.find((seat) => seat.id === share.courts.enemy)!;
      const dest =
        order.type === 'raise'
          ? year.villages!.find((site) => site.id === order.place)
          : order.stance === 'back'
            ? keeps.player
            : order.pos;
      if (dest && distance(dest, court) <= rules.share.radius)
        warnings.push(`Entering ${court.name} ends the share. Lose ${cost('share')} there.`);
      else if (order.type === 'field') order.avoidRing = true;
    }
    if (!warnings.length) return false;
    confirm.querySelector('p')!.textContent = warnings.join(' ');
    proceed.onclick = () => {
      confirm.close();
      send();
    };
    confirm.showModal();
    return true;
  }
  return {
    get open() {
      return !form.hidden;
    },
    dismissOffer() {
      if (incoming.hidden) return false;
      dismissed = current().parley!.open.find((item) => item.side === 'enemy');
      return true;
    },
    render,
    close,
    confirm,
    check,
    toggle() {
      form.hidden = !form.hidden;
      render();
    },
  };
}
