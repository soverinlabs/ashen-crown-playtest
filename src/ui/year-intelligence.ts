import type { Senses } from '../brain';
import { distance } from '../sim/data';
import { design } from '../sim/keep';
import { spyRules, type Fact, type SpyTarget } from '../sim/spies';
import type { Pos } from '../sim/types';
import { clock, keeps, mills, troops } from '../sim/year';

function describe(info: Senses, fact: Fact) {
  const places = [
    ...info.seats,
    ...info.villages!,
    { ...keeps.player, name: 'Dawn Keep' },
    { ...keeps.enemy, name: 'Dusk Keep' },
    { ...mills.player, name: 'West mill' },
    { ...mills.enemy, name: 'East mill' },
  ];
  const near = (goal: Pos) =>
    places.reduce((best, site) => (distance(site, goal) < distance(best, goal) ? site : best)).name;
  const court = (id: string) => info.seats.find((site) => site.id === id)!.name;
  switch (fact.type) {
    case 'sighting':
      return `${fact.captain} · ${troops[fact.kind].name} near ${near(fact.pos)} · ${Math.ceil(fact.hp)} health`;
    case 'raise':
      return `Raised ${troops[fact.kind].name}`;
    case 'build':
      return `Began ${design(fact.building).name}`;
    case 'offer':
      return `Offer at ${court(fact.court)} · ${fact.deal.replace('_', ' ')}`;
    case 'improve':
      return `Improved ${fact.name}`;
    case 'quiet':
      return 'No unseen offers, musters or new work.';
    case 'stores':
      return `${fact.intercepted ? 'Caught spy · ' : ''}Stores: ${Object.entries(fact.stores)
        .map(([key, amount]) => `${Math.floor(amount)} ${key}`)
        .join(' · ')}`;
    case 'keep':
      return `Buildings: ${fact.built.map((id) => design(id).name).join(', ') || 'none'}<br>Under way: ${fact.work ? `${design(fact.work.id).name} until ${clock(fact.work.finish)}` : 'none'}`;
    case 'march':
      return fact.armies
        .map((army) => {
          const goals = [...new Set(army.goals.map(near))];
          return `${army.name} → ${goals.join(', ') || 'no squads'}`;
        })
        .join('<br>');
    case 'court': {
      const deeds = [...new Set([fact.proof, fact.deed].filter(Boolean))];
      return `${court(fact.court)} · Veyra’s favor ${fact.favor}<br>Deeds: ${deeds.join('; ') || 'none'}<br>Pledges kept: ${fact.pledges}${fact.due ? ` · next due ${clock(fact.due)}` : ''}`;
    }
  }
}

export function spyCard(info: Senses, target: SpyTarget) {
  const { spy, facts } = info.knowledge!;
  const place = (id: SpyTarget) =>
    id === 'keep' ? 'Dusk Keep' : info.seats.find((seat) => seat.id === id)!.name;
  if (!spy)
    return `<button data-spy="${target}" title="Report for ${spyRules.duration}s. If caught, lose ${spyRules.word} Word and expose your stores once." ${info.realm.gold < spyRules.gold ? 'disabled' : ''}>Spy on ${place(target)}<small>${spyRules.gold} gold · ${spyRules.travel}s away</small></button>`;
  const travelling = info.tick < spy.arrives;
  if (travelling || target !== spy.target)
    return `<div class="spy-report">Spy ${travelling ? 'travelling to' : 'at'} ${place(spy.target)} · ${(travelling ? spy.arrives : spy.ends) - info.tick}s</div>`;
  const report = target === 'keep' ? [facts.stores, facts.keep, facts.march] : [facts[target]];
  return `<div class="spy-report"><strong>Spy report · ${spy.ends - info.tick}s left</strong><br>${report.map((fact) => describe(info, fact)).join('<br>')}</div>`;
}

export function knowledgePanel(info: Senses) {
  const facts = Object.values(info.knowledge!.facts).sort(
    (first, second) => second.tick - first.tick,
  );
  const items = facts.map((fact) => {
    const opacity = Math.max(spyRules.minimumOpacity, 1 - (info.tick - fact.tick) / spyRules.fade);
    return `<section class="intelligence ${fact.source}" style="opacity:${opacity}"><small>${fact.source} · ${clock(fact.tick)}</small>${describe(info, fact)}</section>`;
  });
  return `<button class="dismiss" data-act="close" aria-label="Close intelligence">×</button>
    <small>Veyra · I</small><h2>What we know</h2>
    <button data-act="keep">Dawn Keep <small>Send a spy · K</small></button>
    ${items.join('') || 'No reports yet. Send scouts to the front or a spy to a court or Dusk Keep.'}`;
}
