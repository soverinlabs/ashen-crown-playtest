import { islandCustomer, islandResident } from './islandLife.js';
import { workFor, senderKind } from './districtWork.js';
import { dialogue } from './dialogue.js';
import { browse } from '../src/frontier/flow/counter.ts';
// Preview trades last for this walk only. One purchase per counter.
export function visits(
  player,
  cast,
  horses,
  touch,
  talk,
  transfer,
  seed,
  district,
  sellers = [],
  survey = () => false,
) {
  const action = document.querySelector('#action'),
    note = document.querySelector('#reply');
  const stock = new Map([
    [30, 'an apple'],
    [31, 'a loaf'],
    [28, 'a cup'],
    [34, 'oats'],
    [32, 'a jug'],
  ]);
  const work = workFor(player);
  const pack = work.pack,
    served = new Set();
  const actors = cast
    .map(({ m, mode }) => ({
      m,
      root: m.root,
      get id() {
        return m.visitId ?? m.person.id;
      },
      mode,
    }))
    .concat(horses);
  const canShare = (a) =>
    pack.has('a loaf') && (a.mode !== 'carry' || a.m.motion.route?.grip === 0);
  const line = dialogue(seed, district);
  let weather;
  let target,
    until = 0,
    time = 0;
  work.seed = seed;
  const wants = new Map([
    [7, 'a cup'],
    [62, 'a cup'],
    [9, 'a jug'],
  ]);
  if (district) for (const id of [3, 4]) wants.set(id, 'a jug');
  // Both purchases have a local, single-use buyer. The jug seller and
  // collector share a job rig, so only the unstaffed-counter workbench buys.
  for (const a of actors) {
    const town = islandResident(a.id);
    if (town?.id !== 'sabratha' || a.mode !== 'work' || a.m.counterSide) continue;
    const request = town.work.find(([job]) => job === a.m.job);
    if (request) wants.set(a.id, request[1]);
  }
  const stalls = {
    30: 'Fruit stand',
    31: 'Bakery',
    28: 'Potter',
    34: 'Grain stall',
    32: 'Jug seller',
  };
  const uses = {
    30: 'Feed a horse at the orchard.',
    31: 'Share with someone on the road.',
    28: 'The infirmary needs a cup. A passerby will also pay for one.',
    34: 'Feed a horse at the orchard.',
    32: 'The dockworker needs a water jug.',
  };
  if (district) uses[30] = uses[34] = 'Feed a horse in Aulon or at South Docks.';
  // Keep receipts and stock separate for sellers who offer the same goods.
  const counterparts = Object.fromEntries(sellers.map((s) => [s.id, s.stock]));
  for (const [seller, original] of Object.entries(counterparts)) {
    stock.set(Number(seller), stock.get(original));
    stalls[seller] = stalls[original];
    uses[seller] =
      islandResident(Number(seller))?.id === 'sabratha'
        ? original === 34
          ? 'The stable worker in the square buys oats.'
          : 'The tax collector needs a jug for the drivers.'
        : uses[original];
  }
  const guide = document.querySelector('#guide');
  let order;
  function clearOrder() {
    order = null;
    guide.hidden = true;
  }
  guide.onclick = clearOrder;
  function track(dir) {
    if (!order) return;
    const { supplier, buyer, need } = order;
    const returning = pack.has(need);
    if (!returning && served.has(supplier.id)) return clearOrder();
    const dest = returning ? buyer : supplier;
    const x = dest.root.position.x - player.position.x,
      z = dest.root.position.z - player.position.z;
    const angle = Math.atan2(x * -dir.z + z * dir.x, x * dir.x + z * dir.z);
    guide.firstElementChild.style.transform = 'rotate(' + angle + 'rad)';
    const name = returning
      ? islandResident(buyer.id)?.id === 'sabratha'
        ? need === 'oats'
          ? 'Stable worker'
          : 'Tax collector'
        : need === 'a jug'
          ? 'Dockworker'
          : buyer.id === 62
            ? 'Infirmary worker'
            : 'Cup buyer'
      : stalls[supplier.id];
    const label = name + ' · ' + Math.round(Math.hypot(x, z)) + ' m';
    if (guide.lastElementChild.textContent !== label) guide.lastElementChild.textContent = label;
    guide.hidden = talk.active || transfer.active;
  }
  let panel,
    credit = false;
  function say(event, receipt = '', model, item, exchange) {
    const [question, answer] =
      exchange ??
      line(target.id, event, time, weather, {
        stock: counterparts[target.id],
        done: work.completed(islandCustomer(target.id)),
        job: target.m.job,
        mode: target.mode,
        grip: target.m.motion.route?.grip,
        x: target.root.position.x,
        z: target.root.position.z,
      });
    until = talk.begin(
      target.m,
      time,
      question,
      answer,
      receipt,
      model,
      item,
      event === 'buy' || event === 'collect',
    );
    note.textContent = question;
    note.hidden = false;
    action.hidden = true;
  }
  function use() {
    if (survey() || !target || time < until || panel?.open || transfer.active) return;
    document.querySelector('#hint').style.opacity = 0;
    if (target.update) {
      const feed = pack.has('an apple') ? 'an apple' : pack.has('oats') ? 'oats' : null;
      if (feed) pack.delete(feed);
      target.start = time;
      note.textContent = feed
        ? target.name + ' takes the ' + (feed === 'oats' ? 'oats' : 'apple') + '.'
        : target.name + ' leans in.';
      until = talk.feed(target, time, feed);
      action.hidden = true;
      note.hidden = false;
      return;
    }
    const { m, id } = target;
    const customer = islandCustomer(id);
    const item = stock.get(id);
    const choices = [];
    if (item) {
      const free = credit && item === 'a loaf';
      const cost = free ? 0 : 1;
      choices.push({
        label: free ? 'Collect a loaf for helping' : 'Buy ' + item + ' for 1 gold',
        detail: pack.has(item)
          ? 'Already in your bag.'
          : work.coins < cost
            ? 'Need 1 gold'
            : uses[id],
        disabled: pack.has(item) || work.coins < cost,
        confirm: () =>
          transfer.start(
            m,
            item,
            (model) => {
              served.add(id);
              pack.add(item);
              work.coins -= cost;
              if (free) credit = false;
              say(
                free ? 'collect' : 'buy',
                (free ? 'Collected ' : 'Bought ') + item + ' · ' + work.coins + ' gold left',
                model,
                item,
              );
            },
            true,
          ),
      });
    } else {
      const parcel = work.active;
      if (parcel?.goal.id === id) {
        choices.push({
          label: 'Deliver ' + parcel.item + ' · Earn 1 gold',
          detail: parcel.reason,
          confirm: () =>
            transfer.start(m, parcel.item, (model) => {
              if (work.deliver(parcel, id))
                say('delivery', 'Delivered · ' + work.coins + ' gold', model, parcel.item, [
                  'Did you need ' + parcel.item + '?',
                  parcel.reply,
                ]);
            }),
        });
      }
      if (district && target.mode === 'work' && m.job === 7) {
        choices.push({
          label: work.sail ? 'Sail purchased' : 'Buy a sail for 3 gold',
          detail: work.sail
            ? 'Fitted to the merchant at Deep pier.'
            : work.coins < 3
              ? 'You need 3 gold.'
              : 'For the merchant at Deep pier.',
          disabled: work.sail || work.coins < 3,
          confirm: () => {
            if (work.buySail())
              say('sail', 'Sail purchased · ' + work.coins + ' gold left', null, null, [
                'Can you supply a sail?',
                weather === 'rain'
                  ? 'Look for the new canvas above the gangway at Deep pier.'
                  : 'The crew will rig it at Deep pier. Walk up the gangway to board.',
              ]);
          },
        });
      }
      const local = islandResident(id);
      const kind =
        district &&
        target.mode === 'work' &&
        (local ? m.job === 6 && 'fisher' : senderKind(m.job, m.root.position.z));
      if (kind || customer?.localWork) {
        if (kind && local)
          target.localWork = [
            [
              7,
              'a jug',
              'Take fresh water to the shipwright working across the square.',
              'Good. Tell the fisher I’ve finished the repairs.',
            ],
          ];
        const offer = work.offer(
          customer ??
            Object.assign(target, {
              kind,
              village: local?.id,
              x: m.root.position.x,
              z: m.root.position.z,
            }),
        );
        if (offer)
          choices.push({
            label:
              'Take ' + offer.item + ' to the ' + offer.goal.name.toLowerCase() + ' · Earn 1 gold',
            detail: offer.reason,
            confirm: () => {
              if (!customer) return work.take(offer);
              transfer.start(
                m,
                offer.item,
                (model) => {
                  if (work.take(offer))
                    say('collect', 'Delivery · ' + offer.item, model, offer.item, [
                      'Where should I take this?',
                      offer.reason,
                    ]);
                },
                true,
              );
            },
          });
      }
      const need = wants.get(id);
      if (need) {
        const aid = id === 62;
        const missing = !pack.has(need);
        const distance = ({ root }) =>
          Math.hypot(root.position.x - player.position.x, root.position.z - player.position.z);
        const supplier = actors
          .filter((a) => stock.get(a.id) === need && !served.has(a.id))
          .sort((a, b) => distance(a) - distance(b))[0];
        const soldOut = missing && !supplier;
        const gift =
          aid &&
          [...stock].some(([seller, product]) => product === 'a loaf' && !served.has(seller));
        choices.push({
          label: aid ? 'Give a cup to the infirmary' : 'Sell ' + need + ' for 2 gold',
          disabled: missing,
          detail: soldOut
            ? 'Already sold out for this visit.'
            : missing
              ? stalls[supplier.id] + ' · ' + Math.round(distance(supplier)) + ' m'
              : gift
                ? 'Collect a loaf at the bakery for helping.'
                : undefined,
          confirm: () =>
            transfer.start(m, need, (model) => {
              if (order?.need === need) clearOrder();
              pack.delete(need);
              wants.delete(id);
              if (gift) credit = true;
              if (!aid) work.coins += 2;
              say(
                gift ? 'credit' : aid ? 'donate' : 'sell',
                aid ? 'Cup donated' : 'Sold ' + need + ' · ' + work.coins + ' gold left',
                model,
                need,
              );
            }),
        });
        if (missing && !soldOut) {
          const buyer = target;
          choices.push({
            label: 'Mark ' + stalls[supplier.id],
            detail: 'Follow the arrow back here after buying.',
            confirm: () => {
              order = { supplier, buyer, need };
            },
          });
        }
      }
      if (canShare(target))
        choices.push({
          label: 'Share bread',
          confirm: () =>
            transfer.start(m, 'a loaf', (model) => {
              pack.delete('a loaf');
              say('share', '', model, 'a loaf');
            }),
        });
      const ask = () => say('ask');
      if (!choices.length) return ask();
      choices.push({ label: 'Ask about work', confirm: ask });
    }
    panel = browse(
      customer
        ? 'Sabratha · Caravan yard'
        : stalls[id] || district?.[m.job]?.[0] || 'On the waterfront',
      work.coins,
      choices,
      [...pack, ...(work.active ? ['Delivery · ' + work.active.item] : [])].join(', ') ||
        'Empty bag',
    );
  }
  action.onpointerdown = (e) => e.stopPropagation();
  action.onclick = use;
  function leave() {
    if (!talk.active) return;
    talk.finish();
    until = 0;
  }
  document.querySelector('#moves').addEventListener('click', leave);
  addEventListener('keydown', (e) => {
    if (['Escape', 'KeyM', 'KeyG', 'KeyB', 'KeyJ', 'KeyC'].includes(e.code)) leave();
  });
  addEventListener('keydown', (e) => {
    if ((e.code === 'KeyE' || e.code === 'KeyR') && !e.repeat) use();
  });
  function update(t, dir, conditions) {
    weather = conditions;
    time = t;
    if (panel?.open || transfer.active) {
      action.hidden = true;
      return;
    }
    if (!survey()) track(dir);
    for (const h of horses) {
      if (!h.root.visible) continue;
      const u = t - (h.start ?? -10);
      h.update(t, Math.max(0, Math.min(1, u * 2, (2.7 - u) * 1.5)));
      talk.tend(h);
    }
    if (survey()) {
      target = null;
      action.hidden = note.hidden = guide.hidden = true;
      return;
    }
    if (t < until && talk.active) return;
    until = 0;
    note.hidden = true;
    target = null;
    let best = -Infinity;
    for (const a of actors) {
      if (served.has(a.id)) continue;
      const stall = stock.has(a.id),
        p = a.root.position;
      const side = a.m?.counterSide;
      if (side && (player.position.x - p.x) * side < 1.15) continue;
      const x = p.x + (stall ? (side ?? -Math.sign(p.x)) * 1.16 : 0) - player.position.x,
        z = p.z - player.position.z;
      const d = Math.hypot(x, z),
        dot = (dir.x * x + dir.z * z) / d;
      if (d > (stall ? 3.35 : a.update ? 2.95 : 2.05) || dot < 0.84) continue;
      const score =
        dot -
        0.043 * d +
        (stall && dot > 0.94 ? 0.13 : 0) +
        (a.id === work.active?.goal.id ? 0.36 : 0);
      if (score > best) {
        target = a;
        best = score;
      }
    }
    action.hidden = !target;
    if (!target) return;
    const item = stock.get(target.id);
    const customer = islandCustomer(target.id);
    const label = target.update
      ? (pack.has('an apple') || pack.has('oats') ? 'Feed ' : 'Pet ') + target.name
      : item
        ? credit && item === 'a loaf'
          ? 'Collect a loaf'
          : 'Buy ' + item + ' · 1 gold'
        : work.active?.goal.id === target.id
          ? 'Deliver ' + work.active.item
          : customer?.localWork && !work.active && !work.completed(customer)
            ? 'Help with a delivery'
            : district && target.mode === 'work' && target.m.job === 7 && !work.sail
              ? 'Talk or buy a sail'
              : wants.has(target.id)
                ? 'Talk or trade'
                : canShare(target)
                  ? 'Share bread'
                  : 'Ask about work';
    const text = (touch ? '' : 'E  ·  ') + label;
    if (action.textContent !== text) action.textContent = text;
  }
  update.paused = () => panel?.open || transfer.active;
  update.waiting = () => (update.paused() ? target?.m : null);
  update.setTime = (t) => {
    time = t;
  };
  return update;
}
