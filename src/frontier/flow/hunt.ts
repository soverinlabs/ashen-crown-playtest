import { ruins, treasures, type Treasure } from '../../sim/relics';
import { span } from '../../sim/year';
import { action, owner, shardPoint, winterCrown } from './reckoning';
import type { Intel } from './survey';
import type { Point } from './camera';
import { compass } from './engrave';

type Site = NonNullable<Intel['relics']>['sites'][number];
export const ruinName = (site: Site) => `${site.z < 0 ? 'North' : 'South'} · ${ruins[site.kind]}`;
export const labelDepth = (site: Site) =>
  site.z - Math.sign(site.z) * (site.x === compass.x && site.z === compass.z ? 9 : 4.2);
const cuts = [
  'M-12 11L-9 5L-8 -13L-5 -13V-9L-1 -10V-14L3 -13V-5L8 -7L7 1L11 11ZM-5 8H0V1Q-3 -3 -5 1ZM-6 -5V-1H-4V-5ZM3 2V6H5V2Z',
  'M-13 6V-1L-6 -7L-5 -12L-3 -16L0 -11V-6L7 -3L11 5H3V-1Q0 -6 -2 -1V6ZM-14 8Q-10 5 -4 8T12 8L13 10Q5 13 -2 10T-14 11Z',
  'M-13 9L-12 -5L-8 -8L-7 9ZM-4 11L-4 -12L1 -14L3 10ZM6 8L7 -7L11 -4L13 8ZM-14 -9L-9 -12L-6 -11L-6 -8Z',
  'M-15 9L-11 -3L-7 -5L0 -13L6 -7L8 -2L12 0L15 9ZM-8 7H7L4 -1L0 -5L-5 -1ZM-3 6V1L0 -2L3 1V6Z',
  'M-11 11L-4 2L-8 -2L-5 -4L-2 -1L6 -13L10 -15L9 -9L1 1L5 4L3 6L-1 4L-7 12ZM-13 -9L-11 -13L-4 -6L-7 -4ZM4 8L7 5L13 11L8 12Z',
];

export function ruinSeal(site: Site) {
  const charge = site.search?.progress ?? 0;
  return `<svg viewBox="-34 -34 68 68" fill="none" stroke="currentColor" aria-hidden="true">
  <circle r="24" fill="#101e29"/><circle r="21" stroke-dasharray=".7 2" stroke-width="2"/>
  <circle r="27" pathLength="20" stroke-width="3" transform="rotate(-90)" stroke-dasharray="${charge} 20" stroke="${site.search?.side === 'enemy' ? '#d96950' : '#ffe0a4'}"/>
  <path d="M-33 0H-22M33 0H22M0 -33V-22M-3 25L0 33L3 25"/>
  <path d="${cuts[site.kind]}" fill="currentColor" stroke="none" fill-rule="evenodd"/></svg>`;
}

export function ruinPrint(kind: number) {
  const rays = Array.from(
    { length: 48 },
    (_, index) => `<path transform="rotate(${index * 7.5})" d="M0 30V${index % 3 ? 45 : 55}"/>`,
  ).join('');
  return `<svg class="fr-print" viewBox="0 0 144 202" fill="currentColor"><g transform="translate(72 83)" stroke="currentColor" fill="none" stroke-width=".7"><circle r="63"/><circle r="60"/><circle r="47"/>${rays}<circle r="31" fill="currentColor"/><path d="M-70 0H70M0 -75V70"/></g>
  <path transform="translate(72 83) scale(1.6)" fill="#f4d18a" fill-rule="evenodd" d="${cuts[kind]}"/>
  <path d="M0 114L10 122L15 118L24 131L36 126L45 139L78 151L91 143L110 133L120 135L144 110V202H0Z"/>
  <g stroke="#e9bc76" fill="none">${Array.from({ length: 14 }, (_, index) => `<path d="M${index * 11} 202Q${index * 8 + 17} 169 74 150"/>`).join('')}<path d="M4 4H140V198H4Z"/></g></svg>`;
}

const stamps: Path2D[] = [];
export function markRuin(
  pen: CanvasRenderingContext2D,
  site: Site,
  left: number,
  top: number,
  size: number,
  chosen: boolean,
) {
  pen.save();
  pen.translate(left, top);
  pen.scale(size, size);
  pen.strokeStyle = '#48321c';
  pen.fillStyle = site.found ? '#937249' : '#f5daa2';
  pen.lineWidth = 1.5;
  pen.beginPath();
  pen.arc(0, 0, 19, 0, Math.PI * 2);
  pen.fill();
  pen.stroke();
  pen.fillStyle = site.search ? ownerColour(site.search.side) : '#332213';
  pen.fill((stamps[site.kind] ??= new Path2D(cuts[site.kind])), 'evenodd');
  pen.strokeStyle = chosen ? '#183a58' : '#55391f';
  pen.lineWidth = chosen ? 3 : 1;
  pen.setLineDash([4, 2, 1, 2]);
  pen.beginPath();
  pen.arc(0, 0, 23, 0, 2 * Math.PI);
  pen.stroke();
  if (site.search) {
    pen.setLineDash([]);
    pen.lineWidth = 4;
    pen.strokeStyle = ownerColour(site.search.side);
    pen.beginPath();
    pen.arc(0, 0, 21, -Math.PI / 2, Math.PI * (site.search.progress / 10 - 0.5));
    pen.stroke();
  }
  pen.restore();
}
const ownerColour = (side: string) => (side === 'player' ? '#163f68' : '#8e231b');

export function hunt() {
  let index = -1;
  let trail: Treasure | undefined;
  let broken = '';
  let discovery = '';
  const active = () => index >= 0;
  function choose(info: Intel, next: number, item?: Treasure) {
    if (!info.relics?.sites[next]) return;
    if (next !== index) broken = discovery = '';
    index = next;
    trail = item;
  }
  function release() {
    index = -1;
    trail = undefined;
    broken = discovery = '';
  }
  function advance(last: Intel, info: Intel) {
    if (!active()) return;
    const before = last.relics!.sites[index],
      site = info.relics!.sites[index];
    if (before.search && !site.found && (!site.search || site.search.name !== before.search.name))
      broken = `${before.search.name}’s search broke at ${before.search.progress}/20`;
    if (site.search) broken = '';
    if (!before.found && site.found) {
      const finds = info.relics!.items.filter((item) => item.origin === index);
      const name = before.search?.name ?? finds[0]?.holder?.name;
      discovery = `${name ? name + ' found' : 'Found'} ${finds.map((item) => treasures[item.id][0]).join(' & ')}`;
      trail = finds[0]?.id;
    }
  }
  function bearing(info: Intel) {
    if (!active()) return;
    const site = info.relics!.sites[index];
    const item = info.relics!.items.find((item) => item.id === trail);
    const point = item ? shardPoint(info, item) : site;
    const name = item ? treasures[item.id][0] : ruinName(site);
    const progress = item
      ? item.holder
        ? `${owner[item.holder.side]} · ${item.holder.name}${point ? ' bears it' : ' · Trail lost'}`
        : item.pickup
          ? `${item.pickup.name} recovering · ${item.pickup.progress}/10`
          : 'Dropped · Hold alone for 10s'
      : site.search
        ? `${owner[site.search.side]} · ${site.search.name} searching · ${site.search.progress}/20`
        : site.found
          ? 'Searched · Inspect the finds'
          : broken ||
            (!site.known
              ? 'Unseen · Scouts search twice as fast'
              : site.guards.length
                ? `Clear ${site.guards.length} ${site.guards.length === 1 ? 'guard' : 'guards'} · Then hold alone`
                : 'Hold alone · 20s or 10s with scouts');
    return {
      point: point ?? site,
      title: discovery || name,
      progress: winterCrown(info) || progress,
      blocked: !point,
      detail: progress,
      site,
      item,
    };
  }
  function cloth(info: Intel, selected: string[]) {
    const target = bearing(info)!;
    const sites = info.relics!.sites;
    const items = info.relics!.items.filter((item) => item.origin === index);
    const buttons =
      items.length === 1 && trail
        ? ''
        : items
            .map((item) => action(`trail:${item.id}`, treasures[item.id][0], item.id === trail))
            .join('');
    const wing = info.own.filter((unit) => selected.includes(unit.id));
    const leader =
      wing.length && wing.every((unit) => unit.army === wing[0].army)
        ? info.realm.captains![wing[0].army]
        : undefined;
    const companies = info.realm
      .captains!.map((captain, army) =>
        info.own.some((unit) => unit.army === army)
          ? action(`company:${army}`, captain.name, captain === leader)
          : '',
      )
      .join('');
    const send = wing.length
      ? action('expedition', `Send ${leader ? leader.name + ' · ' : ''}${wing.length} to hold`)
      : 'Select a group';
    const orders = target.item?.holder
      ? target.item.holder.side === 'player' && !target.blocked
        ? action('bearer', `Find ${target.item.holder.name}`)
        : ''
      : !target.site.found || target.item?.drop
        ? companies + send
        : '';
    const effect = target.item && treasures[target.item.id][1];
    const use =
      target.item?.holder?.side === 'player' && (trail === 'horn' || trail === 'veil')
        ? (target.item.until ?? 0) > info.tick
          ? `Active · ${target.item.until! - info.tick}s`
          : target.item.used === Math.floor(info.tick / span(info))
            ? 'Used this season'
            : action(`use:${trail}`, `Use ${trail}`)
        : '';
    return `<small>${ruinName(target.site)}</small><h2 class="${items.length > 1 && discovery ? 'fr-pair' : ''}">${discovery || (target.item ? target.title : target.site.found ? 'The ground is searched' : 'The crown hunt')}</h2>
      <p>${target.detail}</p>${buttons ? `<nav>${buttons}</nav>` : ''}
      <i>${winterCrown(info) || effect || (target.site.found ? 'Keep all three through one winter minute.' : 'Clear the guards. Hold alone for 20s, or 10s with scouts.')}</i>
      <nav>${action('ruins', 'Ink map')}${action(`ruin:${(index + sites.length - 1) % sites.length}`, 'Previous')}${action(`ruin:${(index + 1) % sites.length}`, 'Next ruin')}${!target.blocked ? action('ground', 'Look') : ''}</nav>
      <nav>${orders}${use}${action('release', 'Leave hunt')}</nav>`;
  }
  return {
    active,
    choose,
    release,
    advance,
    bearing,
    cloth,
    index: () => index,
    save: () => ({ index, trail }),
    at(info: Intel, point: Point, labels = false) {
      return active()
        ? info.relics!.sites.findIndex(
            (site) =>
              Math.hypot(site.x - point.x, site.z - point.z) < 2.8 ||
              (labels &&
                Math.abs(point.x - site.x) < ruins[site.kind].length * 0.37 &&
                Math.abs(point.z - labelDepth(site) + 0.45) < 1),
          )
        : -1;
    },
  };
}
export type Hunt = ReturnType<typeof hunt>;
