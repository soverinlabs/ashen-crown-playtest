import './year-relics.css';
import type { Senses } from '../brain';
import { location, ruins, shards, treasures } from '../sim/relics';
import { SEASON } from '../sim/year';

type MapView = NonNullable<Senses['relics']>;

export function relicPanel(state: MapView, tick: number, selected: boolean) {
  const { sites, items } = state;
  const visit = (key: string) =>
    `<button data-ruin="${key}">View</button>${selected ? `<button data-search="${key}">Send</button>` : ''}`;
  const places = sites.map((site, index) => {
    const status = site.search
      ? `${site.search.name} searching · ${5 * site.search.progress}%`
      : !site.known
        ? 'Unexplored'
        : site.guards.length
          ? `${site.guards.length} tomb guard${site.guards.length === 1 ? '' : 's'} · ${Math.ceil(site.guards.reduce((sum, guard) => sum + guard.hp, 0))} health`
          : 'Safe to search';
    const found = items
      .filter((item) => item.origin === index)
      .map((item) => treasures[item.id][0]);
    return `<article class="ruin-row"><div>${visit(String(index))}</div><strong>${site.z < 0 ? 'North' : 'South'} · ${ruins[site.kind]}</strong><br>${found.length ? `Searched · ${found.join(', ')}` : status}</article>`;
  });
  function list(pieces: boolean) {
    return items
      .filter((item) => shards.includes(item.id) === pieces)
      .map((item) => {
        const { id, holder, drop, pickup, until, used } = item;
        const [name, rules] = treasures[id];
        const status = holder
          ? `${holder.side === 'player' ? 'Yours' : 'Veyra’s'} · ${holder.name}`
          : drop
            ? `Fallen · ${location(drop)}${pickup ? ` · ${pickup.name} ${pickup.progress}/10s` : ''}`
            : 'Not found';
        let action = drop ? visit(id) : '';
        if ((id === 'horn' || id === 'veil') && holder?.side === 'player') {
          const shining =
            id === 'veil' &&
            items.some(
              (piece) =>
                shards.includes(piece.id) &&
                piece.holder?.side === 'player' &&
                piece.holder.army === holder.army,
            );
          action =
            until && until > tick
              ? `Active · ${until - tick}s`
              : used === Math.floor(tick / SEASON)
                ? 'Used this season'
                : shining
                  ? 'Shard shines'
                  : `<button data-use="${id}">${id === 'horn' ? 'Sound horn' : 'Hide army'}</button>`;
        }
        return `<article class="ruin-row"><div>${action}</div><strong>${name}</strong><br>${status}${rules ? `<p>${rules}</p>` : ''}</article>`;
      })
      .join('');
  }
  return `<button class="dismiss" data-act="close" aria-label="Close ledger">×</button><h2>Relics</h2>
    <p>Hold a ruin alone for 20s, or 10s with Scouts. Beat its guards first. Pick a captain to send squads.</p>
    <h3>Three shards of the crown</h3>
    <p>Shard armies shine for both sides. From 16:00, hold all three for 60s to win. One or two earn 1 Word when the season turns.</p>
    ${list(true)}<h3>Ruins in the wilds</h3>${places.join('')}
    <h3>Eight relics</h3><p>One per captain, along with any shards. When an army breaks or dies, hold its fallen treasures for 10s to take them.</p>${list(false)}`;
}

export function relicDestination(state: MapView, key: string) {
  return state.sites[Number(key)] ?? state.items.find((item) => item.id === key)?.drop;
}

export function relicDock(root: HTMLElement, state: MapView, tick: number) {
  for (const card of root.querySelectorAll<HTMLElement>('#armies [data-army]')) {
    const held = state.items.filter(
      (item) => item.holder?.side === 'player' && item.holder.army === Number(card.dataset.army),
    );
    const badge = card.querySelector('.relic-badge');
    const label = held.map((item) => treasures[item.id][0]).join(' · ');
    if (badge?.getAttribute('title') === label) continue;
    badge?.remove();
    if (!held.length) continue;
    const symbol = held.map((item) => (shards.includes(item.id) ? '♛' : '◆')).join('');
    card.insertAdjacentHTML(
      'beforeend',
      `<i class="relic-badge" title="${label}" aria-label="${label}">${symbol}</i>`,
    );
  }
  const meter = root.querySelector<HTMLElement>('#reforging')!;
  const bearers = state.items
    .filter((item) => shards.includes(item.id))
    .map((item) => item.holder?.side);
  const waiting = tick < 2 * SEASON && !!bearers[0] && bearers.every((side) => side === bearers[0]);
  meter.hidden = !state.crown && !waiting;
  if (waiting) {
    meter.style.setProperty('--filled', '0%');
    meter.textContent = 'The crown can be reforged from 16:00';
  }
  if (!state.crown) return;
  const elapsed = tick - state.crown.start;
  meter.style.setProperty('--filled', `${(elapsed / 60) * 100}%`);
  meter.textContent = `${state.crown.side === 'player' ? 'You win' : 'Veyra wins'} in ${60 - elapsed}s`;
}
