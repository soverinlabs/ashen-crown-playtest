import { firstSteps } from './firstSteps';
import {
  claimTime,
  improvement,
  improveReason,
  production,
  reach,
  stewardAt,
  villageYield,
  type Village,
} from '../../sim/holdings';
import { capacity, upkeep, resources, type Resource } from '../../sim/keep';
import { unavailable } from '../../sim/loyalty';
import { courtYield } from '../../sim/politics';
import { voteDeadline, span, clock, count, season } from '../../sim/year';
import type { Source } from '../../sim/war-record';
import type { FrontierContext } from '../types';
import type { Intel } from './survey';
import { treasures } from '../../sim/relics';

export const action = (key: string, label: string, selected = false) =>
  `<button data-act="${key}"${selected ? ' class="fr-chosen"' : ''}>${label}</button>`;
export const number = (value: number) => Number(value.toFixed(3));
export const owner = { player: 'Ardea', enemy: 'Pharah', neutral: 'Unclaimed' };
export const shards = (info: Intel) =>
  info.relics?.items.filter((item) => ['dawn', 'night', 'dusk'].includes(item.id)) ?? [];

export function shardPoint(info: Intel, item: ReturnType<typeof shards>[number]) {
  if (!item.holder) return item.drop;
  const { side, army } = item.holder;
  if (side === 'enemy') return info.foes.find((unit) => unit.captain?.army === army);
  const banner = info.realm.captains?.[army].banner;
  return info.own.find((unit) => unit.id === banner) ?? info.own.find((unit) => unit.army === army);
}

export function winterCrown(info: Intel) {
  if (info.tick >= 2 * span(info)) return '';
  for (const side of ['player', 'enemy'] as const) {
    if (shards(info).filter((item) => item.holder?.side === side).length === 3)
      return side === 'player'
        ? 'Protect all three through the first minute of winter'
        : 'Pharah holds all three pieces';
  }
  return '';
}

export function crownPage(info: Intel) {
  const settings = shards(info).map((item) => {
    const name = item.id[0].toUpperCase() + item.id.slice(1);
    const state = item.holder ? owner[item.holder.side] : item.drop ? 'Dropped' : 'Unclaimed';
    const look = shardPoint(info, item)
      ? action(`trail:${item.id}`, item.drop ? 'Recover' : 'Captain ' + item.holder!.name)
      : item.holder
        ? '· out of sight'
        : '';
    return `<p>${name} piece · ${state} ${look}</p>`;
  });
  const finds = info
    .relics!.items.filter((item) => item.origin !== undefined && !shards(info).includes(item))
    .map((item) => action(`trail:${item.id}`, treasures[item.id][0]))
    .join('');
  return `<small>The broken crown</small><h2>${winterCrown(info) || 'Unite the crown'}</h2><p>Hold all three pieces for 60 seconds in winter to win. Defeat a captain carrying one to stop the countdown.</p>${settings.join('')}${finds ? `<nav>${finds}</nav>` : ''}<nav>${action('ruins', 'Find ruins on the map')}</nav>`;
}
export function reckoning(info: Intel) {
  const dawn = count(info.seats, 'player');
  const dusk = count(info.seats, 'enemy');
  const lead =
    dawn === dusk
      ? `Tied ${dawn}–${dusk}`
      : dawn > dusk
        ? `Ardea leads ${dawn}–${dusk}`
        : `Pharah leads ${dusk}–${dawn}`;
  const crown = info.relics?.crown;
  const stones = shards(info)
    .map(
      (item) =>
        `<path class="${item.holder?.side ?? 'empty'}" d="M6 0L11 6L7 17L1 9Z M6 0L6 10L11 6M1 9L6 10L7 17" transform="translate(${['dawn', 'night', 'dusk'].indexOf(item.id) * 14 + 1} 2)"/>`,
    )
    .join('');
  const minute =
    crown && crown.start + 60 <= voteDeadline(info)
      ? `${owner[crown.side]} · ${60 + crown.start - info.tick}s`
      : '';
  return `<div class="fr-binding">${action('year', `Votes · ${lead}`)}${action('date', `${season(info.tick, info)} ${clock(info.tick)}`)}</div><div>${action('yard', `Ardea ${Math.ceil(info.home)}`)}${action('shards', `<svg viewBox="0 0 43 21" aria-label="Three crown pieces">${stones}</svg>${minute}`)}${action('dusk', `Pharah ${info.rivalKeep === null ? 'unseen' : Math.ceil(info.rivalKeep)}`)}</div>`;
}

type Cost = Partial<Record<Resource, number>>;
export function purse(info: Intel, cost: Cost) {
  return `<div class="fr-price">${resources
    .filter((key) => cost[key])
    .map((key) => {
      const have = info.realm[key]!;
      const need = cost[key]!;
      return `<span${have < need ? ' class="fr-short"' : ''}>${need} ${key} <i>of ${number(have)}</i></span>`;
    })
    .join('')}</div>`;
}
export function supply(info: Intel, need: Resource, exclude?: Village) {
  const places = info.villages!.filter(
    (site) =>
      site.id !== exclude?.id &&
      production[site.kind].resource === need &&
      site.burnedUntil <= info.tick &&
      !info.ashen?.blight[site.id],
  );
  return (
    places.find((item) => item.owner === 'player') ??
    places.find((item) => item.owner === 'neutral') ??
    places[0]
  );
}
export function relief(info: Intel, current?: Village) {
  const farm = supply(info, 'food', current);
  return farm
    ? action(`site:${farm.id}`, `Find food · ${farm.name}`)
    : action('year', 'Check stores');
}
export function source(info: Intel, cost: Cost, current?: Village, payment = false) {
  const need = resources.find((key) => info.realm[key]! < (cost[key] ?? 0));
  if (!need) return '';
  if (need === 'gold') return action('year', `Next tax · ${5 - (info.tick % 5)}s`);
  const site = supply(info, need);
  if (site && site === current)
    return `<i>${number(cost[need]! - info.realm[need]!)} ${need} short</i>`;
  return site
    ? action(
        `site:${site.id}`,
        payment && site.owner === 'player'
          ? `${site.name} · ${need} in ${15 - (info.tick % 15)}s`
          : `Find ${need} · ${site.name}`,
      )
    : action('year', 'Check stores');
}

export function holding(info: Intel, site: Village, send = 'March here') {
  const { realm, tick } = info;
  const { resource } = production[site.kind];
  const ours = site.owner === 'player';
  const steward = ours && stewardAt(site, info.own, realm);
  const bonus = courtYield(site, info.seats);
  const next = tick + 15 - (tick % 15);
  const base = villageYield(site, season(next, info), steward) * bonus;
  const blight = info.ashen?.blight[site.id];
  const seal = info.relics?.items.find((item) => item.id === 'seal')?.holder;
  const extra =
    ours &&
    seal?.side === 'player' &&
    !unavailable(realm.captains![seal.army], tick) &&
    info.own.some(
      (unit) => unit.army === seal.army && Math.hypot(unit.x - site.x, unit.z - site.z) <= reach,
    );
  const due = blight ? base / 2 : base;
  const room = capacity(realm, resource) - realm[resource]!;
  const siege = ours && info.siege?.home.camp;
  const cut = siege ? (villageYield(site, season(next, info)) * bonus) / 2 : 0;
  const reason = improveReason(site, realm, tick, 'player');
  const burning = site.burnedUntil > tick;
  const afterCut = Math.max(-realm[resource]!, Math.min(room, due) - cut);
  const credit = extra ? Math.min(room, afterCut + base / 4) : afterCut;
  const income =
    burning || (blight && site.owner === 'neutral')
      ? 'No yield'
      : ours
        ? `Due in ${next - tick}s · ${number(credit)} ${resource}`
        : `${number(due)} ${resource} every 15s`;
  const threat = burning
    ? `Burned · ${site.burnedUntil - tick}s`
    : blight
      ? 'Blighted · Clear the wraiths'
      : site.raidSeconds
        ? `Raid · ${site.raidLimit - site.raidSeconds}s to burn`
        : site.taking !== 'neutral'
          ? `${owner[site.taking]} claims in ${claimTime(site) - site.seconds}s`
          : ours
            ? `${number(realm[resource]!)} / ${capacity(realm, resource)} stored`
            : `Hold alone for ${claimTime(site)}s`;
  return `<small>${owner[site.owner]} · ${site.kind} · Level ${site.level}</small><h2>${site.name}</h2>
    <p>${income} · ${threat}</p><i>${season(next, info)} · ${number(due)} per 15s${steward ? ' · Steward' : ''}${bonus > 1 ? ' · court bonus' : ''}${extra ? ' · Seal bonus' : ''}${siege ? ' · siege cut' : ''}${ours && room <= 0 ? ' · store full' : ''}</i>
    ${site.level === 1 ? `<p>${ours ? 'Improvement' : 'After claiming, improve'} · ${number((due + (extra ? base / 4 : 0) - cut) * 1.5)} ${resource} per yield & local Levies</p>${purse(info, improvement)}` : ''}
    <nav>${action('look', 'Look')}${action('march', send)}${!reason ? action('improve', 'Improve now') : ours && site.level === 1 ? source(info, improvement, site) : ''}${ours && !burning && site.level === 2 ? action('raise', 'Raise Levies') : ''}${action('year', 'Upkeep')}</nav>`;
}

export function almanac(ctx: Pick<FrontierContext, 'sim'>, info: Intel) {
  const { tick, realm, own } = info;
  const winter = tick >= span(info) * 2;
  const turn = (Math.floor(tick / span(info)) + 1) * span(info);
  const last = tick - (tick % 5);
  const income = ctx.sim.year.facts?.income ?? [];
  function paid(source: Source) {
    for (let index = income.length - 1; index >= 0 && income[index].tick >= last; index--)
      if (income[index].tick === last && income[index].source === source)
        return number(income[index].amount);
    return 0;
  }
  const mouths = own.length;
  const storing = !winter && realm.reserve < 180;
  const millStatus = !realm.mill
    ? 'Mill ruined'
    : !paid('Mill') && realm.food < capacity(realm, 'food')
      ? 'Mill interrupted'
      : `Mill ${realm.mill}%`;
  const mill =
    (season(turn, info) === 'Summer' ? 20 : 10) *
    (realm.keep?.built.includes('granary') ? 1.25 : 1);
  const sites = info.seats
    .map((seat) => {
      const vote =
        seat.oath === 'neutral' ? 'Undecided' : seat.oath === 'player' ? 'You' : 'Pharah';
      return action(`court:${seat.id}`, seat.name + ' · ' + vote, seat.oath === 'player');
    })
    .join('');
  const farm = supply(info, 'food');
  return `<small>${info.openCampaign ? 'Three towns to win' : 'Vote in ' + clock(voteDeadline(info) - tick)} · You ${count(info.seats, 'player')} · Pharah ${count(info.seats, 'enemy')}</small>
    <h2>Who will rule the valley?</h2>
    <p>${info.openCampaign ? 'Once the conflict begins, the first side backed by three of the five towns wins.' : 'Five towns get one vote each. Lead when winter ends to win the crown. Three votes guarantee victory if you keep them. Trust breaks a tie first.'}</p>
    <p>Helping a town builds support. Select its council to see how to secure its vote.</p>
    <nav>${sites}</nav>
    <details class="fr-supplies"><summary>Ardea’s supplies · ${number(realm.food)} food</summary>
    <p>Ardea’s ${mouths} squads use ${upkeep(mouths, winter)} food every 5s. Storage holds ${capacity(realm, 'food')} food.</p>
    <p>Last 5s · ${realm.gold === capacity(realm, 'gold') && !paid('Tax') ? 'Tax capped' : `Tax +${paid('Tax')} gold`} · Mill +${paid('Mill')} · Ate ${-paid('Upkeep')}</p>
    <p>Reserve ${realm.reserve} · Drew ${paid('Reserve')} · ${millStatus}</p>
    <i>${winter ? (info.openCampaign ? 'Protect your allies.' : 'The final vote decides who wins.') : `${season(turn, info)}: ${upkeep(mouths, turn >= 2 * span(info))} upkeep · mill ${mill} if safe.`} Villages pay every 15s.</i>
    <nav>${storing ? action('court:highmere', `Larisa · 40 food for 60 reserve`) : ''}${farm ? action(`site:${farm.id}`, farm.name) : ''}${action('yard', 'Ardea Keep')}</nav></details>`;
}

function commandIcon(path: string) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`;
}
export const controls = (
  campaign: boolean,
  openCampaign = false,
) => `<small>Ardea &nbsp; ✦ &nbsp; Controls</small><h2>Veyra’s controls</h2>
${campaign ? `<details><summary>Your goal and first steps</summary>${firstSteps}</details>` : ''}
<div class="fr-manual">
<div><h3>${commandIcon('M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3M19 9l3 3-3 3M9 19l3 3 3-3')}Travel</h3>
<p><kbd>↑ ↓</kbd> Forward or back · <kbd>← →</kbd> Steer</p>
<p><kbd>WASD</kbd> Same controls. On the battlefield, move relative to the map.</p>
<p><kbd>Shift</kbd> Sprint or gallop · Walk to recover</p>
<p><kbd>G</kbd> Bag, clothes and menus</p>
<p><kbd>E</kbd> ${campaign && !openCampaign ? 'Finish a delivery to earn a horse. ' : ''}Call, mount or dismount</p>
<p><kbd>E</kbd> At a ferry landing, cross for free.</p>
<p><kbd>Space</kbd> Jump a barrier</p></div>
<div><h3>${commandIcon('M8 13L18 3l4-1-1 4-10 10M5 10l9 9M3 21l6-6M2 19l3 3')}Sword</h3>
<p><kbd>Q</kbd> Draw or sheathe sword</p>
<p><kbd>F</kbd> Draw and attack. Hold for combos.</p>
<p><kbd>↑</kbd> + <kbd>F</kbd> Thrust forward</p>
<p><kbd>↓</kbd> + <kbd>F</kbd> Cut and step back</p>
<p><kbd>←</kbd> / <kbd>→</kbd> + <kbd>F</kbd> Reverse / cut</p></div>
<div><h3>${commandIcon('M12 2l9 4v5q0 6-9 11Q3 17 3 11V6zM12 6v11M8 10h8')}Shield</h3>
<p><kbd>Shift + Q</kbd> Equip or stow shield</p>
<p><kbd>N</kbd> Hold to block frontal hits</p>
<p><kbd>N</kbd> + <kbd>F</kbd> Bash with shield</p>
<p>Hold guard to sidestep on foot.</p></div>
<div><h3>${commandIcon('M2 10Q12-3 22 10Q12 23 2 10ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 20h14')}View</h3>
<p><kbd>C</kbd> Follow Veyra</p>
<p>Drag to pan · Middle drag to orbit</p>
<p>Scroll or <kbd>Z X V B M</kbd> to zoom</p></div>
</div>
<p>Wade through shallows. Swim automatically in deep water. Turn back at the boundary mist.</p>
<details><summary>Army orders and victory</summary>
  <p>Each council can back you, support Pharah or stay neutral. Press M and select a town to see what its council needs. Support helps you earn a vote. The vote only counts once the town backs you.</p>
  <p>Press B to see the battlefield. Click a blue squad or hold Shift and drag to select several.</p>
  <p>Right-click the ground to move or an enemy to attack. Hold Alt to advance aggressively.</p>
  <p>1–3 captains · Ctrl + digit assigns · Tap twice to find</p>
  <p>C returns to Veyra · L finds riders · F1 opens practice</p>
  <p>Meet the market courier for jobs. Send a squad for food at the stall. At Nysa, start a river operation or press P to open the location.</p>
  <p>Select a village to manage it, a court to negotiate, or Ardea to build.</p>
  <p>Open Journal for crown pieces, votes and save options.</p>
  <i>${openCampaign ? 'Win the backing of three towns once the conflict begins.' : 'Win more votes than Pharah before winter ends.'} You can also hold all three crown pieces for 60 seconds in winter. To destroy Pharah Keep, control a working village east of the river and keep troops at the base until they build a siege camp.</i></details>`;
