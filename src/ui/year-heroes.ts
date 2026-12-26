import './year-heroes.css';
import type { Senses } from '../brain';
import { captains, type Captain } from '../sim/captains';
import { distance } from '../sim/data';
import { duelChance, heroLines, heroRules, pairKey, type HeroOrder } from '../sim/heroes';
import { loyaltyRules, unavailable } from '../sim/loyalty';
import { clock, keeps, SEASON, THAW, type Year } from '../sim/year';
import type { Pos } from '../sim/types';
import { effigy } from './year-faces';

export function mountHeroes(root: HTMLElement) {
  root
    .querySelector('#active-terms')!
    .insertAdjacentHTML('afterend', '<div id="hero-terms"></div>');
}

function status(leader: Captain, tick: number) {
  const { away, moving } = leader;
  if (away?.kind === 'wounded') return `Wounded · ${away.until - tick}s`;
  if (away?.kind === 'captive') return `Captive · ${away.price} gold`;
  if (away?.kind === 'fallen') return `⚑ ${away.heir.name} in ${away.until - tick}s`;
  if (moving) return `Moving banner · ${moving.until - tick}s`;
  return '';
}

export function heroDock(root: HTMLElement, info: Senses, army: number) {
  const heroes = info.heroes;
  if (!heroes) return;
  const leaders = info.realm.captains!;
  const cost = loyaltyRules.reward.gold / (heroes.half ? 2 : 1);
  for (const [index, leader] of leaders.entries()) {
    const card = root.querySelector<HTMLButtonElement>(`#armies [data-army="${index}"]`)!;
    const reward = root.querySelector<HTMLButtonElement>(`#armies [data-reward="${index}"]`)!;
    const wait = leader.rewardAt - info.tick;
    reward.disabled =
      !!leader.away ||
      leader.fighting ||
      wait > 0 ||
      leader.asideUntil > info.tick ||
      leader.loyalty === loyaltyRules.max ||
      info.realm.gold < cost;
    reward.textContent = `Reward · ${cost} gold${wait > 0 ? ` · ${wait}s` : ''}`;
    const previous = card.dataset.rider;
    card.dataset.rider = leader.away?.kind ?? (leader.moving ? 'moving' : 'riding');
    card.querySelector('b')!.firstChild!.textContent = `${leader.name} `;
    card.querySelector('small')!.textContent = `${index + 1} · ${leader.nature}`;
    card.title = card.title.replace(captains[index].trait, leader.trait);
    const details = card.querySelector('span')!;
    const state = status(leader, info.tick);
    if (state) details.textContent = state;
    else if (
      (previous && previous !== 'riding') ||
      captains.some((person) => person.trait === details.textContent)
    )
      details.textContent = leader.trait;
    const group = info.own.filter((unit) => unit.army === index);
    card
      .querySelectorAll('.vitals i')
      .forEach((bar, slot) => bar.classList.toggle('standard', group[slot]?.id === leader.banner));
  }
  for (const sway of root.querySelectorAll<HTMLButtonElement>('[data-sway]')) {
    const rival = Number(sway.dataset.sway);
    sway.hidden =
      info.foes.some((foe) => foe.captain?.army === rival && foe.captain.absent) ||
      heroes.challenges.some((match) => match.ring && match.armies.enemy === rival);
  }
  if (army < 0) return;
  const leader = leaders[army];
  const locate = root.querySelector<HTMLButtonElement>('#orders [data-act="locate"]');
  if (locate) locate.textContent = locate.textContent!.replace(captains[army].name, leader.name);
  const standard = root.querySelector<HTMLButtonElement>(`#orders [data-unit="${leader.banner}"]`);
  if (standard && !standard.classList.contains('standard')) {
    standard.classList.add('standard');
    standard.insertAdjacentHTML('afterbegin', effigy(6 + army));
    standard.title = `${leader.name} rides here · +10% damage. ${standard.title}`;
  }
}

function button(order: HeroOrder, label: string, disabled = false) {
  return `<button data-hero="${order.action}" data-order='${JSON.stringify(order)}' ${disabled ? 'disabled' : ''}>${label}</button>`;
}
function focus(pos: Pos, label: string) {
  return `<button data-hero-focus="${pos.x},${pos.z}">${label} ↗</button>`;
}
export function heroCommands(info: Senses, army: number, selected: string[]) {
  if (!info.heroes) return '';
  const leader = info.realm.captains![army];
  const { away, banner, moving } = leader;
  const standard = info.own.find((unit) => unit.id === banner);
  const choices: string[] = [];
  if (away) {
    choices.push('No leader · orders take 2s longer');
    if (away.kind === 'wounded') {
      const litter = info.heroes.litters.find((item) => item.name === leader.name);
      if (litter) choices.push(focus(litter.pos, 'Litter'));
      choices.push('<button data-act="keep">Visit healer</button>');
    }
    if (away.kind === 'captive') choices.push('<button data-act="parley">Parley · V</button>');
    if (away.kind === 'fallen') {
      const site = info.heroes.cairns.find((item) => item.name === leader.name);
      if (site) choices.push(focus(site, `${leader.name}’s cairn`));
    }
  } else if (standard && !unavailable(leader, info.tick)) {
    choices.push(focus(standard, '⚑ +10% damage'));
    if (moving) choices.push(`Moving · ${moving.until - info.tick}s`);
    else if (!info.heroes.challenges.some((match) => match.armies.player === army)) {
      if (selected.length === 1 && selected[0] !== standard.id)
        choices.push(
          button({ type: 'hero', action: 'move', army, id: selected[0] }, 'Move banner here · 10s'),
        );
      else if (info.own.filter((unit) => unit.army === army).length > 1)
        choices.push('Pick another squad to move the banner');
      for (const foe of info.foes) {
        const rival = foe.captain;
        if (
          !rival?.banner ||
          rival.banner.busy ||
          rival.aside ||
          rival.fleeing ||
          distance(foe, standard) > heroRules.reach ||
          info.tick + heroRules.answer + heroRules.duel > THAW ||
          info.heroes.challenges.some((match) => match.armies.enemy === rival.army) ||
          info.heroes.used[pairKey('player', army, rival.army)] === Math.floor(info.tick / SEASON)
        )
          continue;
        choices.push(
          button(
            { type: 'hero', action: 'challenge', army, rival: rival.army },
            `Challenge ${rival.name} · ${duelChance(leader, rival.banner)}% to win`,
          ),
        );
      }
    }
  }
  return choices.length ? `<div class="banner-orders">${choices.join(' ')}</div>` : '';
}

export function heroCards(info: Senses, selected: string[] = []) {
  if (!info.heroes) return '';
  const { challenges, prisoners, offer } = info.heroes;
  const cards: string[] = [];
  for (const { armies, by, until, ring, rival, chance } of challenges) {
    const army = armies.player;
    const leader = info.realm.captains![army];
    const pair = `${leader.name} vs ${rival}`;
    const left = `${until - info.tick}s`;
    if (ring) cards.push(focus(ring, `Duel · ${left}<small>${pair}</small>`));
    else if (by === 'enemy')
      cards.push(`<section class="hero-card">Challenge · ${left}<small>${pair} · ${100 - chance}% to win. Both armies stop for 15s. Refuse or wait: −1 Word${leader.temper === 2 ? ', −1 loyalty' : ''}.</small>
      ${button({ type: 'hero', action: 'accept', army }, 'Accept')} ${button({ type: 'hero', action: 'refuse', army }, 'Refuse')}</section>`);
    else
      cards.push(
        `<section class="hero-card">${pair}<small>Awaiting reply · ${left}</small></section>`,
      );
  }
  if (offer?.by === 'enemy')
    cards.push(
      `<button data-act="parley">Captive offer · ${offer.until - info.tick}s<small>Answer in parley ↗</small></button>`,
    );
  for (const [army, { away, name }] of info.realm.captains!.entries()) {
    if (away?.kind === 'captive')
      cards.push(`<section class="hero-card">${name} · Dusk Keep
      <small>Hold the gate alone · ${away.rescue}/20s. Free at thaw · ${clock(THAW - info.tick)}. Paying gives Veyra 1 Word.</small>
      ${button({ type: 'hero', action: 'pay', army }, `Ransom · ${away.price} gold`, info.realm.gold < away.price)}
      ${focus(keeps.enemy, 'Gate')} <button data-act="parley">Parley</button>
      <button data-rescue="gate" ${selected.length ? '' : 'disabled'}>${selected.length ? `Send ${selected.length} to hold the gate` : 'Select squads to rescue'}</button></section>`);
  }
  if (prisoners.length)
    cards.push(
      `<button data-act="parley">Your captives · ${prisoners.length}<small>${prisoners.map((item) => item.name).join(', ')} · Parley ↗</small></button>`,
    );
  return cards.length ? `<div class="hero-cards">${cards.join('')}</div>` : '';
}

export function heroTerms(info: Senses) {
  const { offer, prisoners } = info.heroes!;
  const leaders = info.realm.captains!;
  const lines: string[] = [];
  if (offer) {
    const { army, by, swap } = offer;
    const mine = by === 'player';
    const name = (index: number, own: boolean) =>
      own ? leaders[index].name : prisoners.find((person) => person.army === index)!.name;
    const price = mine ? leaders[army].away : prisoners.find((person) => person.army === army);
    const terms =
      swap !== undefined
        ? name(swap, !mine)
        : `${price?.kind === 'captive' ? price.price : 0} gold`;
    lines.push(`<b>${terms} for ${name(army, mine)} · ${offer.until - info.tick}s</b>`);
    if (!mine)
      lines.push(
        button({ type: 'hero', action: 'agree', army }, 'Agree'),
        button({ type: 'hero', action: 'decline', army }, 'Decline'),
      );
  } else
    for (const [army, { name, away }] of leaders.entries()) {
      if (away?.kind !== 'captive') continue;
      lines.push(
        button(
          { type: 'hero', action: 'offer', army },
          `Offer ${away.price} gold for ${name}`,
          info.realm.gold < away.price,
        ),
      );
      for (const captive of prisoners)
        lines.push(
          button(
            { type: 'hero', action: 'exchange', army, rival: captive.army },
            `Swap ${captive.name} for ${name}`,
          ),
        );
    }
  for (const { name, army, price, rescue } of prisoners)
    lines.push(
      `<small>${name} · Ransom ${price} gold · Rescue ${rescue}/20s</small>${button({ type: 'hero', action: 'execute', army }, `Execute ${name}`)}`,
    );
  if (!lines.length) return '';
  return `<strong>Captives · Thaw in ${clock(THAW - info.tick)}</strong><div>${lines.join(' ')}</div><small>A ransom earns the captor 1 Word. Execution costs 3 favor at every court and shakes the rival army.</small>`;
}

export function heroKeep(info: Senses) {
  return info.realm
    .captains!.map(({ name, away }, army) => {
      if (away?.kind !== 'wounded') return '';
      const left = away.until - info.tick;
      const heal =
        left > heroRules.treated
          ? button(
              { type: 'hero', action: 'heal', army },
              `Cut to 45s · ${heroRules.healer} gold`,
              info.realm.gold < heroRules.healer,
            )
          : '';
      return `<section class="hero-card"><b>Healer · ${name} returns in ${left}s</b>${heal}</section>`;
    })
    .join('');
}

export function heroClick(
  data: DOMStringMap,
  info: Senses,
  submit: (order: HeroOrder, text: string) => void,
  locate: (pos: Pos) => void,
) {
  if (data.heroFocus) {
    const [left, depth] = data.heroFocus.split(',').map(Number);
    locate({ x: left, z: depth });
    return true;
  }
  if (!data.hero || !data.order) return false;
  const order: HeroOrder = JSON.parse(data.order);
  if (order.action === 'execute') {
    const captive = info.heroes!.prisoners.find((person) => person.army === order.army)!;
    if (
      !window.confirm(
        `Execute ${captive.name}? Every court will take 3 favor from you. Veyra’s captains lose 1 loyalty. An heir rides in 60 seconds.`,
      )
    )
      return true;
  }
  submit(
    order,
    order.action === 'move'
      ? 'The banner moves in 10 seconds. Protect the old squad until then.'
      : 'Order sent.',
  );
  return true;
}

export function heroHistory(year: Year) {
  const lines = heroLines(year);
  if (!lines.length) return '';
  return `<details class="hero-history"><summary>Captains in the field · ${lines.length} entries</summary>${lines.map((line) => `<p>${line}</p>`).join('')}</details>`;
}

export const heroGuide = `<h3>Captains in the field</h3><p>The banner squad hits 10% harder. Select a different squad to move the banner in 10s. If the banner falls, the captain may be wounded, captured or killed. Proud captains lose 2 loyalty when their banner falls. Without a leader, orders take 2s longer.</p><p>Visit Dawn Keep to shorten recovery. Pay a ransom, hold the enemy gate alone for 20s, trade captives in parley or wait for the thaw. A fallen captain’s heir rides in 60s.</p><p>Bring banners within 8 steps for a duel, once per pair each season. You have 10s to answer. Both armies stop for 15s. Rank, nature and past wounds decide the odds. The winner gains 3 XP and 1 loyalty; the loser risks death.</p>`;
