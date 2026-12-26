import type { Senses } from '../brain';
import { keeps, SEASON, type YearOrder } from '../sim/year';
import type { YearField } from '../view/year-field';

export const lessons = {
  captain: [
    'Pick a captain · Press 1 for Bran.',
    'Or click a captain below to select their squads.',
  ],
  villages: [
    'Claim a village · Click Hazelwick near Dawn Keep.',
    'Choose Send to hold. Stay alone for 15s to claim it.',
  ],
  courts: [
    'Read a court card · Click Redreach above.',
    'See what its ruler wants. Earn favor and do a deed.',
  ],
  troops: [
    'Recruit · Pick a captain, then choose Recruit.',
    'Raise a squad at Dawn Keep. Levies cost the least.',
  ],
  keep: ['Build · Press K for Dawn Keep.', 'Start a workshop to unlock new squads.'],
  materials: [
    'Timber & stone · R shows what comes in.',
    'Hold woods and quarries to build and improve.',
  ],
  market: [
    'Market · K → Market trades lots of 20.',
    'Both sides move the same prices. Check before buying.',
  ],
  hunger: [
    'Upkeep · R tracks food. Each squad eats every 5s.',
    'At zero food, squads deal 25% less damage.',
  ],
  ranks: [
    'Captain ranks · A shows traits and XP.',
    '16 XP earns a trait. 41 adds 10% damage and stops routs.',
  ],
  loyalty: [
    'Loyalty · A shows who might waver.',
    'At 3 or less, orders lag. Reward a captain for 30 gold.',
  ],
  roads: [
    'Bandits & caravans · H holds your ground.',
    'Guard threatened villages or follow a wagon for gold.',
  ],
  weather: [
    'Weather · Space pauses to plan a route.',
    'Rain slows marches and shortens bow range. Snow cuts sight.',
  ],
  parley: [
    'Parley · V opens talks with Veyra.',
    'Trade, call a truce or split courts. Breaking terms costs Word.',
  ],
  spies: [
    'Spies & rumours · I opens What we know.',
    'Send a spy from a court or keep. Capture exposes stores.',
  ],
  memory: [
    'The realm remembers · C shows court memories.',
    'Choose a past war or No memory in the title Chronicle.',
  ],
};
type Topic = keyof typeof lessons;

export function lessonQueue() {
  const seen = new Set<Topic>();
  const waiting = new Set<Topic>();
  let current: { topic: Topic; start: number } | undefined;
  function complete(topic: Topic) {
    seen.add(topic);
    waiting.delete(topic);
    if (current?.topic === topic) current = undefined;
  }
  function offer(topic: Topic) {
    if (seen.has(topic) || waiting.has(topic)) return;
    try {
      if (localStorage.getItem(`ashen.lesson.${topic}`)) seen.add(topic);
    } catch {}
    if (!seen.has(topic)) waiting.add(topic);
  }
  function next(blocked: boolean) {
    if (blocked) return;
    const topic = waiting.values().next().value;
    if (!topic) return;
    complete(topic);
    try {
      localStorage.setItem(`ashen.lesson.${topic}`, '1');
    } catch {}
    return topic;
  }
  function update(tick: number, blocked: boolean) {
    if (
      current &&
      (tick - current.start >= 20 ||
        Math.floor(current.start / SEASON) !== Math.floor(tick / SEASON))
    )
      current = undefined;
    if (blocked) return;
    if (!current) {
      const topic = next(false);
      if (topic) current = { topic, start: tick };
    }
    return current?.topic;
  }
  function order(command: YearOrder) {
    if (command.type === 'raise') complete('troops');
    if (command.type === 'build' && command.place === 'keep') complete('keep');
    if (current?.topic === 'roads' && command.type === 'field' && command.stance === 'hold')
      complete('roads');
    if (command.type === 'trade') complete('market');
    if (command.type === 'reward') complete('loyalty');
    if (command.type === 'spy') complete('spies');
    if (command.type === 'parley' || command.type === 'answer') complete('parley');
  }
  function dismiss() {
    current = undefined;
  }
  function observe(info: Senses, panel: string, army: number, legacy: boolean) {
    const { tick, realm, world } = info;
    const leaders = realm.captains!;
    if (army >= 0) complete('captain');
    const claimed = info.villages!.some((site) => site.owner === 'player');
    if (claimed) complete('villages');
    if (info.seats.some((seat) => seat.id === panel)) complete('courts');
    if (panel === 'Realm') {
      complete('materials');
      complete('hunger');
    }
    if (panel === 'Army') {
      complete('ranks');
      complete('loyalty');
    }
    if (panel === 'Courts') complete('memory');
    if (panel === 'market') complete('market');
    if (panel === 'knowledge') complete('spies');
    if (panel === 'parley') complete('parley');
    for (const topic of ['captain', 'villages', 'courts', 'troops', 'keep'] as const) offer(topic);
    if (legacy || tick >= 960) offer('memory');
    if (claimed || panel === 'keep' || tick >= 90) offer('materials');
    if (realm.keep!.built.includes('market')) offer('market');
    if (realm.food < 40 || tick >= 120) offer('hunger');
    if (leaders.some((leader) => leader.xp)) offer('ranks');
    if (leaders.some((leader) => leader.reason !== 'At muster')) offer('loyalty');
    if (world?.raid || world?.incoming || world?.wagon) offer('roads');
    if (
      world?.rain ||
      world?.blizzard ||
      (world?.next && world.next.announce <= tick && ['rain', 'blizzard'].includes(world.next.kind))
    )
      offer('weather');
    if (info.parley?.sequence) offer('parley');
    if (info.knowledge?.spy || tick >= 120) offer('spies');
  }
  return { offer, next, update, observe, order, dismiss };
}

export function teach(root: HTMLElement) {
  const queue = lessonQueue();
  const card = document.createElement('aside');
  card.id = 'field-lesson';
  card.setAttribute('role', 'status');
  card.hidden = true;
  root.append(card);
  function dismiss() {
    queue.dismiss();
    card.hidden = true;
  }
  function update(info: Senses, panel: string, army: number, blocked: boolean, legacy: boolean) {
    if (info.winner) return dismiss();
    queue.observe(info, panel, army, legacy);
    const topic = queue.update(info.tick, blocked);
    card.hidden = !topic;
    if (!topic || card.dataset.topic === topic) return;
    card.dataset.topic = topic;
    card.style.visibility = 'hidden';
    const [heading, detail] = lessons[topic];
    card.innerHTML = `<button data-act="dismiss-lesson" aria-label="Dismiss lesson">×</button><b>${heading}</b><div>${detail}</div>`;
  }
  function place(field: YearField, info: Senses, army: number) {
    if (card.hidden) return;
    const { offsetWidth: width, offsetHeight: height } = card;
    const avoid = Array.from(
      root.querySelectorAll<HTMLElement>(
        '#court, #parley, #year-hint, #world-line, #ledger-tabs, #requests, #rival-word, #towns button',
      ),
      (node) => node.getBoundingClientRect(),
    );
    function protect({ x, y }: { x: number; y: number }, radius: number) {
      avoid.push(new DOMRect(x - radius, y - radius, radius * 2, radius * 2));
    }
    const scale = Math.max(1, field.look().scale);
    protect(field.screen(keeps.player), 110 * scale);
    for (const unit of info.own)
      if (unit.army === army) protect(field.squadScreen(unit.id) ?? field.screen(unit), 42 * scale);
    if (card.dataset.topic === 'villages') protect(field.screen(info.villages![0]), 60 * scale);
    if (card.dataset.topic === 'courts') protect(field.screen(info.seats[0]), 90 * scale);
    if (card.dataset.topic === 'roads') {
      const target = info.villages!.find((site) => site.id === info.world?.raid?.target);
      if (target) protect(field.screen(target), 60 * scale);
      if (info.world?.wagon) protect(field.screen(info.world.wagon), 42 * scale);
    }
    const bottom = root.querySelector('#controls')!.getBoundingClientRect().top - 8;
    for (let top = bottom - height; top >= 95; top -= height + 8) {
      for (const left of [(innerWidth - width) / 2, innerWidth - width - 14, 14]) {
        if (
          avoid.some(
            (box) =>
              box.width &&
              left < box.right + 5 &&
              left + width > box.left - 5 &&
              top < box.bottom + 5 &&
              top + height > box.top - 5,
          )
        )
          continue;
        card.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
        card.style.visibility = 'visible';
        return;
      }
    }
    card.style.visibility = 'hidden';
  }
  return {
    update,
    dismiss,
    place,
    order: queue.order,
    get topic() {
      return card.hidden ? undefined : card.dataset.topic;
    },
  };
}
