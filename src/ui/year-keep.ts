import type { Senses } from '../brain';
import { marketRate } from '../sim/politics';
import {
  buildings,
  buildReason,
  lot,
  priceTag,
  quote,
  resources,
  startingPrices,
  tradeReason,
} from '../sim/keep';
import { clock } from '../sim/year';
import { spyCard } from './year-intelligence';

export function keepPanel(info: Senses, market: boolean) {
  const { realm, tick } = info;
  const { built, work, tradeAt, seen } = realm.keep!;
  const prices = info.prices!;
  const project = work && buildings.find((item) => item.id === work.id);
  const progress =
    work && project
      ? `<strong>${project.name} · Building · ${work.finish - tick}s left</strong>
    <progress aria-label="${project.name}" max="${project.seconds}" value="${project.seconds - work.finish + tick}"></progress>`
      : '';
  const tabs = `<button class="dismiss" data-act="close" aria-label="Close keep">×</button>
    <small>Dawn Keep · ${Math.ceil(info.home)} health</small>
    <nav><button data-act="keep" aria-pressed="${!market}">Buildings</button>
    ${built.includes('market') ? `<button data-act="market" aria-pressed="${market}">Market</button>` : ''}</nav>${progress}`;
  const board = resources
    .map((key) => {
      const delta = (prices[key] / startingPrices[key] - 1) * 100;
      return `<div>${key}<b>${Math.round(prices[key] * 100)}</b><span class="${delta < 0 ? 'enemy' : 'player'}">${Math.round(delta) > 0 ? '+' : ''}${Math.round(delta)}%</span></div>`;
    })
    .join('');
  const rates = `<small>Shared prices per 100 · change since spring</small><div class="rates">${board}</div>`;
  if (market) {
    const rate = marketRate(info.seats, info.side);
    const lots = resources
      .map((give) => {
        const choices = resources
          .filter((key) => key !== give)
          .map((get) => {
            const reason = tradeReason(realm, tick, prices, give, get, rate);
            const amount = quote(prices, give, get, rate);
            return `<button data-give="${give}" data-get="${get}" aria-label="Trade ${lot} ${give} for ${amount} ${get}" ${reason ? `disabled title="${reason}"` : ''}>${amount} ${get}</button>`;
          })
          .join('');
        return `<section><b>Give ${lot} ${give} for</b><div class="lots">${choices}</div></section>`;
      })
      .join('');
    return `${tabs}${rates}${lots}<footer>${tradeAt > tick ? `Trade again in ${tradeAt - tick}s.` : 'One lot every 5s. Leave room for the full lot.'} Selling lowers a price by 5%; buying raises it by 5%. Prices stay between half and twice their starting value.</footer>`;
  }
  const rows = buildings
    .map((item) => {
      const { id, name, seconds, effect } = item;
      const reason = buildReason(realm, tick, id);
      const status = built.includes(id) ? 'Built' : work ? '' : 'Build';
      return `<section><button data-build="${id}" aria-label="${status} ${name}" ${reason ? 'disabled' : ''}><b>${name}</b>${status}</button>
      <small>${priceTag(item)} · ${seconds}s</small>${effect}
      ${status === 'Build' && reason ? `<div class="blocked">${reason}</div>` : ''}</section>`;
    })
    .join('');
  const reports = buildings.flatMap(({ id, name }) => {
    const sight = seen[id];
    return sight ? [`${name} · ${clock(sight.first)}${sight.complete ? '' : ' (scaffold)'}`] : [];
  });
  return `${tabs}${spyCard(info, 'keep')}<button data-act="knowledge" aria-keyshortcuts="I">What we know <small>I</small></button>${rows}${rates}${reports.length ? `<footer>First seen at Dusk Keep<br>${reports.join('<br>')}</footer>` : ''}`;
}
