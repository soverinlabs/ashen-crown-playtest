import type { Senses } from '../../brain';
import { distance } from '../../sim/data';
import { relicIds, ruins, treasures, type Treasure } from '../../sim/relics';
import type { Pos } from '../../sim/types';
import type { Choice } from './address';

export type Ground = { site: number } | { item: Treasure; trail: 'drop' | 'bearer' };
type Site = NonNullable<Senses['relics']>['sites'][number];
export const siteName = (site: Site) =>
  `${site.z > 0 ? 'Southern' : 'Northern'} ${ruins[site.kind].replace(/\b\w/g, (letter) => letter.toUpperCase())}`;
const coordinates = (point: Pos) =>
  `${Math.abs(Math.round(point.x))} ${point.x < 0 ? 'west' : 'east'}, ${Math.abs(Math.round(point.z))} ${point.z < 0 ? 'north' : 'south'}`;

export function groundAt(view: Senses, target: Ground) {
  const relics = view.relics;
  if (!relics) return;
  if ('site' in target) {
    const site = relics.sites[target.site];
    if (site) return { x: site.x, z: site.z, name: siteName(site) };
    return;
  }
  const item = relics.items.find((item) => item.id === target.item);
  if (item?.origin === undefined) return;
  const title = treasures[item.id][0];
  if (target.trail === 'drop') {
    if (!item.drop) return;
    const site = relics.sites.find((site) => distance(site, item.drop!) < 1);
    return {
      ...item.drop,
      name: `where the ${title} fell · ${site ? siteName(site) + ' · ' : ''}${coordinates(item.drop)}`,
    };
  }
  const holder = item.holder;
  if (!holder) return;
  const unit =
    holder.side === 'player'
      ? view.own.find((unit) => unit.army === holder.army)
      : view.foes.find((unit) => unit.captain?.army === holder.army);
  if (unit)
    return {
      x: unit.x,
      z: unit.z,
      name: `${holder.name}’s position · ${coordinates(unit)}`,
      id: unit.id,
    };
}

export function groundWords(
  view: Senses,
  action: string,
):
  { ask: string; choices: Choice[] } | { target: Ground; index: number; tail: string } | undefined {
  const tail = action.match(/,? (?:on|until) my word$/i)?.[0] ?? '';
  const words = action.slice(0, action.length - tail.length);
  const match =
    / (?:the )?(?:(north(?:ern)?|south(?:ern)?) )?(fallen watchtower|watchtower|drowned chapel|standing stones|sealed cave|old battlefield)$/i.exec(
      words,
    );
  if (match) {
    const kind = ruins.indexOf(match[2].toLowerCase().replace(/^watchtower$/, 'fallen watchtower'));
    const options = (view.relics?.sites ?? []).flatMap((site, index) =>
      site.kind === kind ? [{ site, index }] : [],
    );
    const found = options.find(({ site }) =>
      siteName(site).toLowerCase().startsWith(match[1]?.toLowerCase()),
    );
    if (!found)
      return {
        ask: 'North or south?',
        choices: options.map(({ site }) => ({
          label: site.z > 0 ? 'South' : 'North',
          words: `${words.slice(0, match.index)} ${siteName(site)}${tail}`,
        })),
      };
    return { target: { site: found.index }, index: match.index + 1, tail };
  }
  const trail = / where (?:the )?(.+?) (fell|is|stands)$/i.exec(words);
  if (!trail) return;
  const item = relicIds.find(
    (id) =>
      treasures[id][0].toLowerCase().replaceAll('’', "'") ===
      trail[1].toLowerCase().replaceAll('’', "'"),
  );
  const target: Ground | undefined = item && {
    item,
    trail: trail[2].toLowerCase() === 'fell' ? 'drop' : 'bearer',
  };
  if (!target || !groundAt(view, target))
    return { ask: 'No current trail to that ground. Nothing sent.', choices: [] };
  return { target, index: trail.index + 1, tail };
}

export function account(view: Senses, index: number, interrupted = false) {
  const site = view.relics?.sites[index];
  if (!site) return;
  const finds = view.relics!.items.filter((item) => item.origin === index);
  const witnessed = (point: Pos, claim?: Site['search']) =>
    claim &&
    (claim.side === 'player' ||
      view.foes.some((unit) => unit.captain?.army === claim.army && distance(unit, point) <= 4));
  const search = site.known && witnessed(site, site.search) ? site.search : undefined;
  const bearer = finds.find(
    (item) => item.holder?.side === 'player' && groundAt(view, { item: item.id, trail: 'bearer' }),
  )?.holder;
  const dropped = finds.find((item) => item.drop);
  const details = finds.map((item) => {
    const name = treasures[item.id][0];
    if (item.drop) {
      const pickup = witnessed(item.drop, item.pickup) ? item.pickup : undefined;
      return `${name} fell at ${coordinates(item.drop)}.${pickup ? ` ${pickup.name} recovering it · ${pickup.progress}/10.` : ''}`;
    }
    const point = groundAt(view, { item: item.id, trail: 'bearer' });
    return point
      ? `${item.holder!.name} carries the ${name}.`
      : `${name} · trail lost. No bearer in sight.`;
  });
  const together =
    bearer &&
    finds.length > 1 &&
    finds.every((item) => item.holder?.side === bearer.side && item.holder.army === bearer.army);
  const state = together
    ? `${bearer.name} carries the ${finds.map((item) => treasures[item.id][0]).join(' and the ')}.`
    : details.length
      ? details.join(' ')
      : !site.known
        ? 'We know the ruin. No eyes inside yet.'
        : search
          ? `${search.name} is searching · ${search.progress}/20. Nothing found yet.`
          : interrupted
            ? 'Search broken. We left empty-handed.'
            : !view.view.some((eye) => distance(eye, site) <= eye.radius)
              ? 'The ruin is out of sight. No fresh report.'
              : `${site.guards.length || 'No'} ${site.guards.length === 1 ? 'sentry' : 'sentries'} at the ruin. No search in sight.`;
  const news =
    bearer || (dropped && !dropped.pickup)
      ? view.news
          .slice()
          .reverse()
          .find(
            (entry) =>
              entry.relic &&
              finds.some(
                (item) =>
                  entry.text.includes(treasures[item.id][0]) &&
                  (item.drop
                    ? entry.text.includes('fell')
                    : entry.text.includes('found') || entry.text.includes('recovered')),
              ),
          )
      : undefined;
  return {
    site,
    search,
    bearer,
    dropped,
    finds,
    date: news?.tick,
    text: `${siteName(site)} · ${state}`,
  };
}
