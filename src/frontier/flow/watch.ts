import { aidReason, canClaim, workshopOffer } from '../../sim/trades';
import {
  business,
  dispute,
  nextBuyer,
  hasCatch,
  backedBySeller,
  isFruit,
  validLot,
} from '../../sim/market';
import { crownWarning, progress, permissions, lesson } from './progress';
import { standing, authorityReason } from '../../sim/authority';
import type { Place } from './arrival';
import { destination, jobs, foodPrice } from '../../sim/routes';
import { clock, voteDeadline } from '../../sim/year';
import type { Year, YearOrder } from '../../sim/year';
import type { HouseholdOrder } from '../../sim/household';

const tabs = {
  Pay: 'M3 6a7 3 0 1 0 14 0 7 3 0 1 0-14 0v8c0 4 14 4 14 0V6M3 10c0 4 14 4 14 0',
  Towns: 'M2 7l8-5 8 5H2ZM4 9v6m4-6v6m4-6v6m4-6v6M2 18h16',
  History: 'M2 4v5h5M2 9a8 8 0 1 1 1 6M10 6v5l4 2',
};

export function choices(y: Year, id: string, army?: number) {
  const h = y.household!;
  const list: { key: string; label: string; order: YearOrder }[] = [];
  const add = (key: string, label: string, action: HouseholdOrder['action']) =>
    list.push({ key, label, order: { type: 'household', action } });
  if (dispute(y)) {
    if (id === 'fish') {
      add('J', 'Lift the cart · defy the guards', 'cart-lift');
      add('Y', 'Pay for her · 4 gold', 'cart-pay');
      if (!h.checking) add('U', 'Look for proof she paid', 'cart-check');
      add('I', 'Steal her purse · 6 gold', 'cart-steal');
      add('O', 'Leave it to her', 'cart-leave');
      return list;
    }
    if (id === 'office' && h.checking) add('U', 'Check the toll book', 'cart-proof');
  }
  if (id.startsWith('trade-') && h.localStart && !h.cargo && !h.mission) {
    const lot = Number(id.slice(6));
    if (h.porter === 'walking' && h.day?.shipment && lot === (h.day.shipment === 'crew' ? 5 : 1))
      return list;
    if (
      lot === 1 &&
      (h.baked || (h.day?.shipment === 'baker' && h.day.paidAt !== undefined)) &&
      !h.done?.includes('carrier')
    )
      add('J', 'Carry grain from Nysa farm to Tegea quarry · 24 gold', 'carrier');
    if (lot === 5 && h.sharedMeal && !h.done?.includes('courier'))
      add('J', 'Take mail from Nysa farm to Kyrene docks · 18 gold', 'courier');
    if (lot === 1 && hasCatch(y) && !h.traded?.includes(1))
      add('Y', 'Sell the catch · 7 gold', 'trade-bake');
    if (lot === 5 && !h.traded?.includes(5)) {
      if (y.realms.player.food >= 6) {
        add(
          'J',
          h.done?.length ? 'Share 6 food · gain trust' : 'Share 6 food · earn a cloak',
          'trade-meal',
        );
        add('Y', 'Sell 6 food · 4 gold', 'trade-sale');
      }
      return list;
    }
    if (validLot(y, lot) && !h.traded?.includes(lot)) add('J', business(lot).label, `trade-${lot}`);
  }
  if (id === 'guards' && !h.fed.every(Boolean)) {
    add('Y', 'Hire 3 guards · 6 gold', (army ?? Number(h.fed[0])) === 1 ? 'second' : 'first');
    if (h.writ && y.breakfast === 'waiting') add('O', 'Hire on credit · owe 18 gold', 'pledge');
  }
  if (y.breakfast === 'waiting') {
    if (
      id === 'office' &&
      !h.writ &&
      !h.fed.every(Boolean) &&
      y.realms.player.gold < 6 &&
      (!h.localStart || h.fed.some(Boolean) || h.done?.length)
    )
      add('R', 'Borrow to hire more guards', 'writ');
    if (id === 'fenacre' && !h.localStart) {
      list.push({
        key: 'R',
        label: 'Borrow families’ flour · −1 trust',
        order: { type: 'breakfast', choice: 'credit' },
      });
      add('T', 'Divert buyer’s flour · −1 trust', 'buyer');
    }
  } else {
    if (id === 'fish' && h.hinge) add('R', 'Repair the gate · 24 gold', 'repair');
    if (h.debt && id === (['families', 'buyer'].includes(h.debt) ? 'fenacre' : 'fish'))
      add('T', id === 'fish' ? 'Repay 18 gold' : 'Return 12 food', 'settle');
  }
  if (h.cargo || h.mission) {
    if (id === destination(y))
      add(
        'J',
        h.mission
          ? 'Complete operation'
          : h.cargo?.job === 'courier'
            ? h.cargo.stage
              ? 'Hand over mail'
              : 'Take mail'
            : h.cargo?.job === 'stone'
              ? h.cargo.stage
                ? 'Unload stone at the farm'
                : 'Load stone for Nysa'
              : h.cargo?.job === 'carrier'
                ? h.cargo.stage
                  ? 'Give grain to the foreman'
                  : 'Pick up grain'
                : h.cargo?.job === 'collector'
                  ? h.cargo.stage
                    ? 'Hand over the money'
                    : h.quarry === 'seized'
                      ? 'Recover the collection'
                      : 'Take payment from the miners'
                  : h.cargo?.job === 'protector'
                    ? h.cargo.stage
                      ? 'See the workers across · 36 gold'
                      : 'Meet the workers'
                    : h.cargo?.stage
                      ? 'Finish job'
                      : 'Collect delivery',
        h.mission ? 'finish' : 'deliver',
      );
    if (id) add('K', h.cargo?.stage ? 'Cancel delivery · lose 1 trust' : 'Cancel trip', 'cancel');
  } else if (
    id === 'slateford' &&
    h.localStart &&
    h.done?.includes('carrier') &&
    !h.done.includes('collector')
  ) {
    if (h.quarry === 'backed') {
      if (!h.done.includes('stone')) add('J', 'Take stone to Nysa farm · 30 gold', 'stone');
    } else {
      add(
        'J',
        h.quarry === 'seized'
          ? 'Resume collection · 42 gold'
          : 'Collect debts for the pay office · 42 gold · −2 support in Lerna',
        'collector',
      );
      if (!h.quarry) add('Y', 'Pay their debt · 12 gold · unlock stone work', 'cover');
    }
  } else if (id === 'office') {
    add('J', 'Deliver mail to Kyrene · earn 18 gold', 'courier');
    if (y.breakfast !== 'waiting' || (h.localStart && h.fed.some(Boolean))) {
      add('Y', 'Deliver goods via Nysa farm · 24 gold', 'carrier');
      add('U', 'Escort workers via Petra quarry · 36 gold', 'protector');
      if (h.quarry !== 'backed' && !(h.localStart && h.done?.includes('collector')))
        add('I', 'Collect debts in Tegea quarry · 42 gold · −2 support', 'collector');
      add('O', 'Steal at North Bridge · 55 gold · −2 trust', 'raid');
    }
  } else if (id === 'fenacre' && !h.result && y.breakfast !== 'waiting') {
    add('Y', 'Steal Pharah’s payroll · lose 1 trust', 'intercept');
    add('U', 'Buy river access · 20 gold', 'access');
    add('I', 'Secure Nysa · gain 20 food', 'secure');
  }
  const buyer = nextBuyer(y);
  if (
    id === 'fish' &&
    buyer &&
    h.freight &&
    h.freight.trips < 4 &&
    !h.restock &&
    !h.cargo &&
    !h.mission
  )
    add('J', 'Send next catch to the ' + buyer.name + ' · +' + buyer.extra + ' gold', 'dispatch');
  if (id === 'fish' && h.fed.some(Boolean) && !h.delivery && !h.supplied) {
    const price = foodPrice(y);
    if (y.realms.player.gold >= price)
      add('Y', 'Buy 30 food · ' + price + ' gold', price === 8 ? 'send' : 'fund');
  }
  return list.filter((c) => !authorityReason(y, c.order));
}

type Choice = ReturnType<typeof choices>[number];

export function watch(
  field: HTMLElement,
  issue: (choice: Choice) => void,
  enter: (place: Place) => void,
  plan: () => void,
  crown: () => void,
  defend: () => void,
  campaign: () => void,
  tradeAt: (id: number) => void,
  escortPlan: () => void,
) {
  const card = document.createElement('aside');
  card.className = 'fr-watch';
  card.hidden = true;
  card.innerHTML =
    '<header><button class="fr-fold" aria-expanded="true" aria-controls="fr-missions">Missions</button><button class="fr-book" aria-pressed="false"><svg viewBox="0 0 24 20" width="19" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 5Q8 2 2 3v13q6-1 10 2 4-3 10-2V3q-6-1-10 2v13"/></svg>Journal</button></header><section id="fr-missions"><small></small><b></b><h3></h3><strong></strong><output role="status"></output><article></article><footer></footer></section>';
  field.append(card);
  const toggle = card.querySelector('button')!,
    panel = card.querySelector('section')!,
    body = card.querySelector('article')!;
  const book = card.querySelector<HTMLButtonElement>('.fr-book')!;
  const warningButton = document.createElement('button');
  warningButton.className = 'fr-crown-alert';
  warningButton.onclick = crown;
  warningButton.hidden = true;
  panel.querySelector('strong')!.after(warningButton);
  let health: number | undefined,
    attackedUntil = 0;
  let journal = false,
    pin = '',
    purpose = '',
    tab = 'Pay';
  let priorSquads = 0,
    priorTrade = false;
  let prior: ReturnType<typeof permissions> | undefined;
  let hint = '',
    hintUntil = 0;
  function read(open: boolean) {
    journal = open;
    tab = 'Pay';
    book.setAttribute('aria-pressed', String(open));
    book.lastChild!.textContent = open ? 'Back' : 'Journal';
    if (panel.hidden) toggle.click();
    card.scrollTop = 0;
  }
  book.onclick = () => read(!journal);
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    card.classList.toggle('folded', panel.hidden);
  };
  let last = '',
    more = false;
  let lastCart: HouseholdOrder['action'] | undefined;
  let status = '',
    until = 0,
    nearbyOpen = false,
    options = false,
    lastSquads = 0,
    lastId = '';
  return {
    close: () => read(false),
    open: () => read(true),
    passingStop: (id: string, shop: boolean) =>
      !!pin && id !== pin && (shop || pin.startsWith('trade-')),
    extraChoices: () => options && !card.hidden && !panel.hidden,
    folded: () => panel.hidden,
    pinned: () => !!pin,
    reading: () => journal && !panel.hidden && !card.hidden,
    target(y: Year) {
      const h = y.household!,
        squads = h.fed.filter(Boolean).length;
      if (
        pin &&
        ((h.checking && dispute(y)) ||
          h.cargo ||
          h.mission ||
          (pin.startsWith('trade-') &&
            h.traded?.includes(Number(pin.slice(6))) &&
            !choices(y, pin).length &&
            !(h.restock && pin === nextBuyer(y)?.shop)) ||
          (pin === 'guards' && priorSquads !== squads) ||
          (pin === 'fish' && !!h.freight !== priorTrade))
      )
        pin = '';
      priorSquads = squads;
      priorTrade = !!h.freight;
      return pin || progress(y).target;
    },
    notice(text: string, tick: number) {
      status = text;
      until = tick + 4;
    },
    update(
      y: Year,
      place: Place | undefined,
      visible: boolean,
      direction: string,
      shop?: number,
      approach = '',
    ) {
      const h = y.household;
      if (health !== undefined && y.keeps.player < health) attackedUntil = y.tick + 15;
      health = y.keeps.player;
      const attacked = y.tick < attackedUntil;
      card.hidden = !visible || !h;
      if (card.hidden || !h || panel.hidden) return;
      const id = place?.id ?? '',
        hungry = y.breakfast === 'waiting',
        cargo = h.cargo,
        mission = h.mission;
      const { votes, trust, title, lead, known, backed } = standing(y),
        squads = h.fed.filter(Boolean).length,
        rival = y.seats.filter((s) => s.oath === 'enemy').length;
      const update = (tag: string, text: string) => {
        const el = panel.querySelector(tag)!;
        if (el.textContent !== text) el.textContent = text;
      };
      if (id !== lastId || squads !== lastSquads || lastCart !== h.cart) {
        lastCart = h.cart;
        if (id !== lastId) status = '';
        lastSquads = squads;
        nearbyOpen = false;
        options = false;
        lastId = id;
      }
      if (shop !== undefined && !journal && !attacked) {
        const offer = workshopOffer(shop);
        if (offer) {
          const complete = !!h.workshops?.includes(shop);
          const free = canClaim(shop, h.aidFrom);
          const helped = h.aided?.includes(shop);
          const collected = h.claimed?.includes(shop);
          const key = [shop, complete, approach, h.aidFrom, helped, collected].join(':');
          if (last === key) return;
          last = key;
          body.replaceChildren();
          warningButton.hidden = true;
          update('small', '');
          update('b', '');
          update('h3', offer.name);
          update('strong', approach || (complete ? 'Trade complete' : 'Local trade'));
          update('output', '');
          update('footer', '');
          const { count, item, cost } = offer;
          const amount = `${Math.abs(count)} ${item} for ${Math.abs(cost)} gold`;
          if (helped && h.aidFrom === shop) {
            row('Another town owes you 4 food. Look for the gold marker.');
            row('Mark a granary or vineyard', () => tradeAt(shop), 'R');
          } else if (helped) row('You helped here. The supplies are in use.');
          else if (collected) {
            row('You collected 4 food here.');
            row('Mark the way back to Ardea', () => tradeAt(shop), 'R');
          } else if (!complete && free)
            row(
              'Collect 4 food free or pay to save the favor',
              approach ? undefined : () => tradeAt(shop),
              approach ? undefined : 'R',
            );
          else if (!complete && count < 0 && h.aidFrom === undefined) {
            row(aidReason(shop) + ' or sell for gold.');
            row(
              'Bring ' + -count + ' ' + item + ' · Choose',
              approach ? undefined : () => tradeAt(shop),
              approach ? undefined : 'R',
            );
          } else if (approach)
            row((count > 0 ? 'Buy ' : 'Sell ') + amount + ' at the striped awning.');
          else if (complete) row((count > 0 ? 'Bought ' : 'Sold ') + amount + '.');
          else row((count > 0 ? 'Buy ' : 'Sell ') + amount, () => tradeAt(shop), 'R');
          return;
        }
      }
      const localOnly = h.localStart && !h.atWar && !(lead && known);
      const now = permissions(y);
      const change = prior && lesson(prior, now, !h.localStart);
      prior = now;
      if (change) {
        hint = change;
        hintUntil = y.tick + 12;
      }
      const receipt = h.receipts?.[0];
      const handover = cargo && id === destination(y);
      const notice =
        receipt &&
        y.tick - receipt.tick < 15 &&
        receipt.text.includes('at Helena’s kitchen.') &&
        h.day?.workersFedAt === undefined
          ? 'The Petra workers are waiting at Helena’s kitchen.'
          : h.localStart &&
              receipt &&
              y.tick - receipt.tick < 6 &&
              receipt.text.startsWith('Earned ') &&
              receipt.text.includes('Kyrene support +2.')
            ? 'Kyrene appreciates the delivery. Support +2.'
            : y.tick < until &&
                !status.startsWith('Reach ') &&
                !(handover && status.includes('complete. Continue'))
              ? status
              : receipt &&
                  !/^(Earned |Shipment .*paid |Took .* gold)/.test(receipt.text) &&
                  y.tick - receipt.tick < 6 &&
                  !receipt.text.startsWith('Reach ') &&
                  !(handover && receipt.text.includes('complete. Continue'))
                ? receipt.text
                : '';
      const crisis = attacked || !!y.relics?.crown;
      update(
        'output',
        y.winner ? '' : notice || (!journal && !crisis && y.tick < hintUntil ? hint : ''),
      );
      const finalMinute = voteDeadline(y) - y.tick <= 60;
      update(
        'small',
        y.winner
          ? 'Campaign over'
          : localOnly || (!journal && !finalMinute)
            ? ''
            : y.openCampaign
              ? `Town support · You ${votes}/3 · Pharah ${rival}/3`
              : `Votes   You ${votes}  ·  Pharah ${rival}  ·  ${clock(voteDeadline(y) - y.tick)} left`,
      );
      update(
        'b',
        y.winner || !journal
          ? ''
          : title +
              ' · ' +
              y.realms.player.gold +
              ' gold · ' +
              trust +
              ' trust · ' +
              squads +
              '/2 guard squads',
      );
      const step = progress(y),
        r = y.realms.player,
        f = h.freight,
        promise = r.promise;
      const dueTown = y.seats.find((s) => s.id === promise?.place);
      if (id === 'guards' && pin.startsWith('trade-') && h.day?.paidAt !== undefined) pin = '';
      const arrived = pin && id === pin;
      if (arrived && h.restock && id === nextBuyer(y)?.shop) pin = '';
      if (!step.target && !place && !pin && !journal && !attacked && !y.winner) {
        card.hidden = true;
        return;
      }
      const localFocus =
        (!pin || arrived) && (place?.kind === 'shop' || (dispute(y) && id === 'fish'));
      const quarry =
        id === 'slateford' && !cargo && !mission && h.done?.includes('carrier') && h.localStart;
      const localTitle = quarry
        ? 'Miners in Lerna'
        : place?.kind === 'shop'
          ? place.name
          : dispute(y) && id === 'office' && h.checking
            ? 'Check her payment'
            : id === 'guards'
              ? 'Hire guards'
              : id === 'fish'
                ? 'Fish market'
                : id === 'office'
                  ? 'Find paid work'
                  : !localOnly && place?.kind === 'court'
                    ? 'Meet the council'
                    : '';
      // Keep the next stop visible when an interaction changes the closest
      // person or leaves Veyra standing inside the previous location.
      const guiding =
        !quarry &&
        ((id === 'fish' && dispute(y) && !!h.checking) ||
          (h.localStart &&
            !!place &&
            !pin &&
            place.kind !== 'shop' &&
            !cargo &&
            !mission &&
            !!step.detail &&
            id !== step.target &&
            lead &&
            (!h.atWar || step.target === 'guards' || step.target === 'office')));
      const passing =
        guiding ||
        (place && localOnly && !localTitle && !cargo && !mission && !pin && id !== step.target);
      update(
        'h3',
        y.winner
          ? 'Results'
          : journal
            ? 'Journal'
            : pin && !localFocus
              ? purpose
              : guiding
                ? step.title
                : place && localOnly && !cargo && !mission && !localTitle
                  ? passing
                    ? step.title
                    : place.name
                  : !cargo && !mission && localTitle && (step.target !== id || id === 'office')
                    ? localTitle
                    : step.title,
      );
      update(
        'strong',
        y.winner
          ? ''
          : journal
            ? ''
            : (passing ||
              (pin && !arrived && !localFocus) ||
              ((cargo || mission) && id !== step.target)
                ? direction
                : place && localOnly && !localTitle && !cargo && !mission
                  ? ''
                  : place?.kind === 'shop'
                    ? 'Local trade'
                    : place?.name || direction) || '',
      );

      const due = cargo?.due ?? mission?.due;
      const timing = y.winner
        ? ''
        : due
          ? 'Time left on this job · ' + clock(due - y.tick)
          : h.delivery
            ? 'Supply team · ' + clock(h.delivery.due - y.tick) + ' left'
            : h.debt
              ? ['families', 'buyer'].includes(h.debt)
                ? 'Return 12 food to Nysa.'
                : 'Repay 18 gold at the fish stall.'
              : h.hinge
                ? 'Repair the gate at the fish stall for 24 gold.'
                : '';
      const urgent = promise
        ? 'Keep 30 food for ' +
          dueTown?.name +
          ' · ' +
          r.food +
          ' stored · auto-delivery in ' +
          clock(promise.due - y.tick)
        : '';
      const trade =
        f && f.trips < 4
          ? 'Shipping · ' +
            (f.blocked || f.trips + '/4 delivered · next in ' + clock(Math.max(0, f.next - y.tick)))
          : '';
      const warning = crownWarning(y);
      warningButton.hidden = !warning;
      if (warning) update('.fr-crown-alert', warning + ' View pieces ›');
      // Keep the full ledger in the journal. In the field, surface the next deadline.
      const reminder = promise && (!due || promise.due <= due) ? urgent : timing;
      update(
        'footer',
        y.winner
          ? ''
          : journal
            ? [urgent, timing, trade].filter(Boolean).join(' • ')
            : reminder || (f?.blocked ? trade : ''),
      );
      const local = choices(y, id, place?.army);
      const offers = (id === 'office' ? local : []).filter(
        (c) => c.order.type === 'household' && Object.hasOwn(jobs, c.order.action),
      );
      const key = [
        r.food >= 6,
        place?.army,
        receipt?.tick,
        receipt?.text,
        id,
        journal,
        tab,
        pin,
        purpose,
        !!warning,
        crisis,
        finalMinute,
        attacked,
        step.title,
        step.detail,
        votes,
        h.debt,
        f?.kind,
        f?.trips,
        f?.blocked,
        h.reported,
        h.report,
        promise?.place,
        ...(journal ? y.seats.map((s) => s.favor + s.oath) : []),
        hungry,
        squads,
        known,
        backed,
        trust,
        h.holdIron,
        h.hinge,
        h.writ,
        h.done?.length,
        cargo?.job,
        cargo?.stage,
        mission?.kind,
        h.result,
        y.winner,
        more,
        nearbyOpen,
        options,
        ...local.map((c) => c.label),
      ].join('|');
      if (key === last) return;
      last = key;
      body.replaceChildren();
      function row(label: string, action?: () => void, shortcut?: string) {
        const el = document.createElement(action ? 'button' : 'div');
        el.textContent = label;
        if (label.includes('\n')) el.className = 'fr-town-row';
        if (action) {
          el.onclick = action;
          const path = label.includes('Hire')
            ? 'M10 1L18 4V9Q18 15 10 19Q2 15 2 9V4Z'
            : label.includes('job') || label.includes('mail')
              ? 'M2 4H18V16H2ZM2 4L10 11L18 4'
              : label.includes('gold') || label.includes('fish')
                ? tabs.Pay
                : '';
          if (path)
            el.insertAdjacentHTML(
              'afterbegin',
              `<svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor"><path d="${path}"/></svg> `,
            );
        }
        if (shortcut) {
          const cap = document.createElement('kbd');
          cap.textContent = shortcut;
          el.prepend(cap);
        }
        body.append(el);
      }
      if (y.winner) {
        update('footer', '');
        return row(
          (y.winner === 'player'
            ? 'Veyra became king.'
            : y.winner === 'draw'
              ? 'Both bases fell.'
              : 'Pharah won.') + ' Press R for results.',
        );
      }
      if (attacked) {
        row('Ardea Keep took damage. If it falls, Pharah wins.');
        if (lead) row('Command troops at Ardea Keep', defend);
      }

      const track = (name: string, target: string) =>
        row('Track ' + name, () => {
          pin = target;
          purpose = name.split(' ·')[0];
          read(false);
        });
      const tradeMenu = () => {
        if (h.cart === 'cart-steal') {
          row('The seller won’t ship fish with you after the theft.');
          return;
        }
        if (f) {
          row(
            'River trade · ' +
              f.trips +
              '/4 shipments · ' +
              f.earned +
              ' gold received' +
              (f.kind === 'invest' ? ' · 8 invested' : ''),
          );
          if (f.trips < 4 && lead) row('Command troops at Nysa', plan);
          return;
        }
        if (dispute(y)) {
          row('The guards are demanding a second toll. Meet the seller before trading.');
          return;
        }
        if (id !== 'fish') {
          if (!cargo && !mission) track('river trade · Fish stall', 'fish');
          return;
        }
        row('Four shipments via Nysa farm. A blocked route pauses pay.');
        const offer = (label: string, action: HouseholdOrder['action']) =>
          row(label, () => issue({ key: '', label, order: { type: 'household', action } }));

        if (backedBySeller(y) || (h.done?.includes('courier') && trust >= 2))
          offer(
            backedBySeller(y)
              ? 'No deposit · 3 gold per shipment'
              : 'Use your reputation · 3 per shipment',
            'partner',
          );

        offer('Invest 8 gold · receive 5 per shipment', 'invest');
        if (lead) offer('Guard Nysa · 6 per protected shipment', 'escort');
      };
      if (journal) {
        const pages = document.createElement('nav');
        for (const [page, path] of Object.entries(tabs)) {
          const button = document.createElement('button');
          button.innerHTML = `<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>${page}`;
          button.setAttribute('aria-pressed', String(tab === page));
          button.onclick = () => {
            tab = page;
            card.scrollTop = 0;
          };
          pages.append(button);
        }
        body.append(pages);
        if (tab === 'Pay') {
          if (cargo || mission) {
            const cancel = choices(y, 'office').find((c) => c.key === 'K');
            if (cancel) row(cancel.label, () => issue(cancel));
          }
          if (!h.localStart || h.atWar) row('Campaign and saves', campaign);
          if ((!h.localStart || h.atWar) && !warning) row('Crown pieces · Who holds them?', crown);
          if (!localOnly)
            row(
              'Gold pays for guards and supplies. Trust affects deals across all towns and breaks tied votes.',
            );
          if (now.horse) row('Horse · E to ride or call it.');
          if (now.train || now.build)
            row(
              'Ardea Keep · ' +
                [now.train ? 'Train troops' : '', now.build ? 'Build defenses' : '']
                  .filter(Boolean)
                  .join(' · '),
            );
          if (now.backed)
            row(
              'Diplomacy · Send spies or negotiate treaties.' +
                (lead ? ' Your third company is available.' : ''),
            );
          tradeMenu();
          if (!cargo && !mission) {
            if (id !== 'office') track('paid work · Courier', 'office');
            if (!lead && id !== 'guards') track('guards · Market', 'guards');
          }
          return;
        }
        if (tab === 'Towns') {
          if (localOnly) {
            row('Ardea · West bank');
            row('Pharah’s kingdom · East bank');
            for (const s of y.seats) row(s.name + ' · ' + (s.x < 0 ? 'Ardea' : 'Pharah'));
            return;
          }
          row(
            'Each town has one vote. Reach 4 support and meet its request.' +
              (cargo || mission ? '' : ' Select a town to find its council.'),
          );
          for (const s of y.seats) {
            const text =
              s.name +
              ' · ' +
              s.ruler +
              '\n' +
              s.favor +
              ' support · ' +
              (s.oath === 'neutral'
                ? 'Undecided'
                : s.oath === 'player'
                  ? 'Backs you'
                  : 'Backs Pharah');
            if (cargo || mission || s.id === id) row(text);
            else
              row(text + '  ›', () => {
                pin = s.id;
                purpose = 'Meet the council';
                read(false);
              });
          }
          return;
        }
        row(h.receipts?.length ? 'Recent activity' : 'Your jobs and payments will appear here.');
        for (const entry of h.receipts ?? []) row(clock(entry.tick) + ' · ' + entry.text);
        return;
      }
      if (pin && !arrived && !localFocus) {
        const seat = y.seats.find((s) => s.id === pin);
        const delivery =
          h.day?.paidAt !== undefined &&
          pin === (h.day.shipment === 'crew' ? 'trade-5' : 'trade-1');
        row(
          seat
            ? seat.ruler +
                ' leads ' +
                seat.name +
                '. Meet the council to learn how to earn its vote.'
            : delivery
              ? pin === 'trade-5'
                ? 'Meet the dock crew to take a mail job for 18 gold.'
                : 'Meet the baker to take a grain job for 24 gold.'
              : h.restock && pin === nextBuyer(y)?.shop
                ? h.restock === 'delivered'
                  ? 'The fish arrived. Visit the counter.'
                  : 'Follow the marker to see who gets the next catch.'
                : pin === 'trade-5'
                  ? 'Bring 6 food to the dock crew. Choose a cloak or 4 gold.'
                  : pin === 'trade-1'
                    ? hasCatch(y)
                      ? 'Sell the fish for 7 gold. The crew will miss lunch.'
                      : 'The baker sells 6 food for 2 gold.'
                    : pin === 'fish'
                      ? backedBySeller(y)
                        ? 'Meet Livia at the striped stall. She’ll cover your share.'
                        : 'Meet the fish seller. Put in 8 gold and earn 5 per shipment.'
                      : pin === 'guards'
                        ? 'Talk to the guards near the fish stall.'
                        : 'Find the courier by the market.',
        );
        row('Stop tracking', () => {
          pin = '';
        });
        if (!place || pin.startsWith('trade-') || place.kind === 'shop') return;
      }
      if (!pin) {
        if (!place) {
          if (step.detail && !crisis) row(step.detail);
        }
      }
      const show = (c: Choice) => row(c.label, () => issue(c), c.key);
      if (dispute(y) && id === 'fish') {
        row(
          h.checking
            ? 'Walk to the gold ring. Press U there to check her payment.'
            : 'Livia already paid the market fee. A guard wants 4 more gold.',
        );
        local.filter((c) => options || !['I', 'O'].includes(c.key)).forEach(show);
        row(options ? 'Fewer choices' : 'Other choices  +', () => {
          options = !options;
        });
        return;
      }
      if (dispute(y) && h.checking && id === 'office') {
        row('The courier can prove she paid.');
        local.forEach(show);
        return;
      }
      if (
        id === 'fish' &&
        h.day?.shipment &&
        h.day.paidAt !== undefined &&
        !pin &&
        !lead &&
        !f &&
        !cargo &&
        !mission &&
        !known
      ) {
        const crew = h.day.shipment === 'crew';
        if (!h.done?.includes(crew ? 'courier' : 'carrier'))
          track(
            crew ? 'dock crew · mail work' : 'baker · grain work',
            crew ? 'trade-5' : 'trade-1',
          );
        if (r.gold >= 6) track('guards · hire three for 6 gold', 'guards');
        row(options ? 'Hide trade' : 'Regular shipments  +', () => {
          options = !options;
        });
        if (options) tradeMenu();
        return;
      }
      const kitchenOpen = h.localStart && !h.traded?.includes(5) && !cargo && !mission;
      const pointToKitchen = () => track('workers’ kitchen', 'trade-5');
      if (
        kitchenOpen &&
        r.food >= 6 &&
        id === 'fish' &&
        h.cart === 'cart-lift' &&
        !lead &&
        !f &&
        !pin
      ) {
        row('Feed the dock crew for a cloak or 4 gold.');
        pointToKitchen();
        if (!h.traded?.includes(1)) track('baker · 7 gold', 'trade-1');
        row(options ? 'Hide trade' : 'Ship fish  +', () => {
          options = !options;
        });
        if (options) tradeMenu();
        return;
      }
      if (place?.kind === 'shop' && !cargo && !mission) {
        if (
          h.day?.shipment &&
          h.porter === 'walking' &&
          id === (h.day.shipment === 'crew' ? 'trade-5' : 'trade-1')
        ) {
          row('Your delivery is on the way. Look for the worker in yellow.');
          return;
        }
        if (
          h.day?.shipment &&
          id === (h.day.shipment === 'crew' ? 'trade-5' : 'trade-1') &&
          h.day.paidAt !== undefined &&
          local.length
        ) {
          row(
            h.day.shipment === 'crew'
              ? 'The dock crew needs someone to carry mail.'
              : 'The baker needs a grain delivery.',
          );
          local.forEach(show);
          return;
        }
        const buyer = nextBuyer(y);
        if (h.restock === 'promised' && id === buyer?.shop) {
          row(
            f?.blocked ||
              (h.porter === 'walking'
                ? 'Waiting for Livia’s worker in yellow.'
                : 'Waiting for Livia’s next shipment.'),
          );
          return;
        }
        if (h.restock === 'delivered' && id === buyer?.shop) {
          row(
            h.baked
              ? 'Livia’s worker delivered the fish. The crew has dinner.'
              : 'The baker made pies with your second catch.',
          );
          return;
        }
        if (buyer && id === buyer.shop && !h.restock && (!f || f.trips < 4)) {
          row('The ' + buyer.name + ' will pay ' + buyer.extra + ' extra gold for the next catch.');
          local.forEach(show);
          track('Livia at the fish stall', 'fish');
          return;
        }
        if (h.baked && (id === 'trade-1' || id === 'trade-5')) {
          row(
            id === 'trade-1'
              ? h.done?.includes('carrier')
                ? 'Tegea received the grain. The oven is full.'
                : 'The oven is full. Tegea’s miners need grain before they lose their pay.'
              : 'The crew missed lunch. They can’t vouch for you.',
          );
          local.forEach(show);
          if (!f) {
            if (id !== 'trade-1') row('The crew will pay 2 extra gold for the next catch.');
            track('fish shipments · 8 gold', 'fish');
          }
          return;
        }
        if (id === 'trade-1' && hasCatch(y) && !h.traded?.includes(1)) {
          row('The baker can make pies or bread. Sell the fish and the dock crew goes hungry.');
          local.forEach(show);
          pointToKitchen();
          return;
        }
        if (id === 'trade-5') {
          if (!kitchenOpen) {
            local.forEach(show);
            if (h.sharedMeal && h.cart === 'cart-lift' && !f) {
              row(
                'The crew vouched for you. Livia will ship your fish without the 8 gold deposit.',
              );
              track('Livia’s offer', 'fish');
              return;
            }
            row(
              h.sharedMeal
                ? 'The crew remembers you. Press G to change clothes.'
                : 'The crew bought your food. Lunch is served.',
            );
          } else if (r.food < 6) {
            row('The dock crew missed lunch. Bring 6 food for a cloak or 4 gold.');
            if (!h.traded?.includes(1)) track('bakehouse · 2 gold', 'trade-1');
          } else {
            row(
              h.cart === 'cart-lift' && !f
                ? 'Share lunch and the crew will vouch for you with Livia. Sell it for cash now.'
                : 'The dock crew missed lunch. Share your food to earn their trust or sell it.',
            );
            local.forEach(show);
          }
          return;
        }
        if (isFruit(Number(id.slice(6))) && h.day) {
          const fed = h.day.familyAt !== undefined || h.day.bread === 'share';
          const free = h.day.releasedAt !== undefined;
          if (fed !== free && (fed || h.day.bread || h.day.rationsAt !== undefined)) {
            if (r.food >= 4)
              row(fed ? 'Take 4 food to the guard to free Marcus.' : 'Take 4 food to the family.');
            else if (!local.length) row('Sold out. Try another fruit stand.');
            else row(fed ? 'The guard wants 4 food to free Marcus.' : 'The family needs 4 food.');
            local.forEach(show);
            return;
          }
        }
        if (isFruit(Number(id.slice(6))) && kitchenOpen) {
          if (local.length) row('The dock crew needs lunch. One basket feeds everyone.');
          else
            row(
              r.food >= 6
                ? 'Keep the fruit, share it with the crew or sell it for 4 gold.'
                : 'This stand is sold out.',
            );
          local.forEach(show);
          if (r.food >= 6) pointToKitchen();
          return;
        }
        if (id === 'trade-1' && kitchenOpen && r.food >= 6 && !local.length) {
          row('Keep the bread or take it to the dock crew for a cloak or 4 gold.');
          pointToKitchen();
          return;
        }
        row(local.length ? business(Number(id.slice(6))).why : 'You’ve already traded here.');
        local.forEach(show);
        return;
      }
      if (quarry && !pin) {
        row(
          h.quarry === 'backed'
            ? h.done?.includes('stone')
              ? 'The crew is still working. Nysa has the stone for its mill.'
              : 'The miners kept their wages. Nysa needs stone for its mill.'
            : h.quarry === 'seized' || h.done?.includes('collector')
              ? 'The miners walked off the job. The hoist stands idle.'
              : 'The miners owe 12 gold. Take their wages and work stops, or clear the debt yourself.',
        );
        local.forEach(show);
        if (!local.length && !lead) track('guards · hire three for 6 gold', 'guards');
        return;
      }
      if (cargo?.job === 'protector' && squads)
        row('Plan escort · pause and give orders', escortPlan);
      const handoff = (cargo || mission) && local.find((c) => c.key === 'J');
      if (handoff) {
        if (cargo?.job === 'stone')
          row(
            cargo.stage
              ? 'The mill pays 30 gold for the stone.'
              : 'The crew set aside a load for the mill.',
          );
        if (cargo?.job === 'carrier')
          row(
            cargo.stage
              ? 'Find the foreman in yellow. He pays 24 gold.'
              : 'Take this grain to the miners at Tegea.',
          );
        if (cargo?.job === 'collector' && !cargo.stage)
          row(
            h.quarry === 'seized'
              ? 'Take the money to the pay office.'
              : 'The miners will lose their pay. Press K to back out.',
          );
        if (cargo?.job === 'courier')
          row(
            cargo.stage
              ? (h.sharedMeal
                  ? 'The crew remembers your meal. They’ll pay 18 gold'
                  : 'The dock worker will pay you 18 gold') +
                  (now.horse ? '.' : ' and give you a horse.')
              : 'The farm worker has the letters for Kyrene.',
          );
        show(handoff);
      } else if (cargo && !crisis) {
        const [from, to, , pay] = jobs[cargo.job];
        row(
          (cargo.stage
            ? 'Finish in ' + to
            : 'Start at ' +
              from +
              (from === 'Nysa' ? ' farm' : from === 'Tegea' || from === 'Petra' ? ' quarry' : '') +
              ', then go to ' +
              to) +
            ' for ' +
            pay +
            ' gold. ' +
            (cargo.job === 'protector' ? 'Bring a squad to both stops. ' : '') +
            (cargo.stage && cargo.job === 'courier'
              ? 'Swim across the river or take the bridge. '
              : '') +
            'Stop in the gold circle and press J.',
        );
      } else if (mission) row('Send a squad to Nysa. Go to North Bridge yourself and press J.');
      const nearby = place && (cargo || mission || guiding) && id !== step.target;
      if (guiding && !crisis) row(step.detail);
      if (nearby)
        row(
          (nearbyOpen ? 'Hide options · ' : 'Nearby · ') + place.name + (nearbyOpen ? '' : '  +'),
          () => {
            nearbyOpen = !nearbyOpen;
          },
        );
      const showLocal = !nearby || nearbyOpen;
      if (place && showLocal) {
        if (
          (passing && !guiding) ||
          (!pin &&
            !cargo &&
            !mission &&
            id === step.target &&
            (id === 'fish' || place.kind === 'court'))
        )
          row(step.detail);
        else if ((!pin || arrived) && !cargo && !mission)
          row(
            localOnly && !['office', 'guards', 'dealer'].includes(place.kind)
              ? place.x < 0
                ? 'Ardea · West bank'
                : 'Pharah’s kingdom · East bank'
              : {
                  shop: 'Trade at the door.',
                  office: 'Pick up letters at Nysa farm. Take them to Kyrene across the river.',
                  guards: 'Hire them to collect supplies and protect shipments.',
                  dealer:
                    lead && !h.delivery && !h.supplied
                      ? y.realms.player.gold < foodPrice(y)
                        ? 'You need ' + foodPrice(y) + ' gold for 30 food.'
                        : 'Your guards will go to Nysa to collect the food.'
                      : f
                        ? f.trips === 4
                          ? 'All four shipments arrived. Check Pay in the journal.'
                          : 'Shipments pay automatically. Check Pay in the journal.'
                        : h.cart === 'cart-steal'
                          ? 'Ask the courier for paid work.'
                          : backedBySeller(y)
                            ? h.sharedMeal && h.cart === 'cart-lift'
                              ? 'You fed her crew. Livia will cover the deposit.'
                              : 'Livia offers you a share of each shipment.'
                            : 'The seller needs 8 gold to ship fish. You get 5 per shipment.',
                  court: 'Help the town and its council can back you as ruler.',
                  village:
                    hungry && !h.localStart && id === 'fenacre'
                      ? 'Borrow food here to recruit guards without spending gold.'
                      : 'Control this village to supply your army.',
                  bridge: 'Hold the bridge to protect the route across the river.',
                  home: 'Recruit troops and improve Ardea’s defenses.',
                  rival: 'Destroy Pharah’s base to win the war.',
                  ruin: 'Find all three pieces of the crown and hold them for one minute in winter to win.',
                }[place.kind],
          );
        if (place.kind !== 'shop' && !localOnly && !['office', 'fish', 'guards'].includes(id))
          row(
            place.kind === 'court' ? 'Meet the council' : 'View ' + place.name,
            () => enter(place),
            'P',
          );
      }
      const actions = (showLocal ? local : [])
        .filter((c) => c !== handoff && !offers.some((o) => o.label === c.label) && c.key !== 'K')
        .sort((a, b) => Number(b.key === 'J') - Number(a.key === 'J'));
      actions.forEach(show);
      if (showLocal && id === 'fish' && h.restock) {
        const buyer = nextBuyer(y);
        if (buyer) track(buyer.name + ' delivery', buyer.shop);
      }
      if (showLocal && id === 'fish' && !f && h.cart !== 'cart-steal') {
        row(options ? 'Hide trade' : 'Ship fish  +', () => {
          options = !options;
        });
        if (options) tradeMenu();
      }
      if (!cargo && !mission) {
        if (
          (!finalMinute || id === 'office') &&
          (!pin || id === 'office') &&
          (!hungry || !place || id === 'office') &&
          offers[0]
        )
          row(
            'Deliver mail · 18 gold · 4 min',
            () => issue(offers[0]),
            id === 'office' ? 'J' : undefined,
          );
        if (h.localStart && !place && !pin && !lead && !h.debt && !h.writ && !finalMinute) {
          if (dispute(y)) {
            if (!h.checking) track('paid work', 'office');
          } else if (kitchenOpen && r.food >= 6) pointToKitchen();
          else if (!f && h.cart !== 'cart-steal' && r.gold >= 8) track('fish shipments', 'fish');
          else if (known) track('mail delivery', 'office');
        }
        if (!place && known && !lead && !pin && step.target !== 'guards') track('guards', 'guards');
        if (lead && finalMinute) {
          if (!attacked) row('Defend Ardea Keep', defend);
        } else if (lead && !attacked && h.atWar && !cargo && !mission)
          row('Command troops at Nysa', plan);

        const escort = squads && !more && offers.find((c) => c.key === 'U');
        if (escort) show(escort);
        if (offers.length > 1 && (!finalMinute || id === 'office'))
          row(more ? 'Hide side jobs' : 'Side jobs  +', () => {
            more = !more;
          });
        if (more && offers.length > 1 && (!finalMinute || id === 'office'))
          offers
            .slice(1)
            .forEach((c) => row(c.label, () => issue(c), id === 'office' ? c.key : undefined));
      }
    },
  };
}
