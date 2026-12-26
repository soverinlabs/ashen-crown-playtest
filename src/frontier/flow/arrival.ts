import type { FrontierContext } from '../types';
import type { Point } from './camera';
import type { Intel } from './survey';
import { near, ford } from './campaign';
import { keeps } from '../../sim/year';
import { ruinName } from './hunt';
import { dealer, farmStop, riverStop } from '../world/dealer';

export type Place = Point & {
  name: string;
  kind:
    | 'shop'
    | 'village'
    | 'court'
    | 'bridge'
    | 'home'
    | 'rival'
    | 'ruin'
    | 'office'
    | 'guards'
    | 'dealer';
  id: string;
  army?: number;
};
export function places(info: Intel): Place[] {
  return [
    { x: -253 / 5, z: -4 / 5, kind: 'guards', name: 'Market guards', id: 'guards' },
    { x: -264 / 5, z: -1, kind: 'office', name: 'Market courier', id: 'office' },
    { ...dealer, kind: 'dealer', name: 'Fish stall', id: 'fish' },
    ...info.villages!.map((v) => ({
      kind: 'village' as const,
      name: v.name,
      id: v.id,
      ...(v.id === 'fenacre' ? farmStop(v) : { x: v.x + Math.sign(v.x) * 0.52, z: v.z }),
    })),
    ...info.seats.map((s) => ({
      kind: 'court' as const,
      name: s.name,
      id: s.id,
      ...(s.id === 'glasscourt' ? riverStop(s) : { x: s.x, z: s.z }),
    })),
    ...(info.relics?.sites ?? []).map((r, i) => ({
      kind: 'ruin' as const,
      name: ruinName(r),
      id: String(i),
      x: r.x,
      z: r.z,
    })),
    { ...ford, kind: 'bridge', name: 'North Bridge', id: 'north' },
    { x: 0, z: 14, kind: 'bridge', name: 'South Bridge', id: 'south' },
    { ...keeps.player, kind: 'home', name: 'Ardea Keep', id: 'home' },
    { ...keeps.enemy, kind: 'rival', name: 'Pharah Keep', id: 'rival' },
  ];
}

// Both endpoints are world metres. Probe the same masonry as movement,
// including streamed districts, without treating a passing shopper as a wall.
export function shopReachable(ctx: FrontierContext, door: Point): boolean {
  const grid = ctx.terrain.solids;
  if (!grid) return true;
  const p = ctx.commander.position;
  const dx = door.x - p.x,
    dz = door.z - p.z;
  const steps = Math.ceil(Math.hypot(dx, dz) / 0.16);
  // Fruit merchants put the trade point inside their own solid counter.
  const counter = grid.nearest(door.x, door.z, 0, 1.2, undefined, undefined, true);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const wall = grid.nearest(p.x + dx * t, p.z + dz * t, 0.06, 1.2, undefined, undefined, true);
    if (wall && !(wall === counter && wall.kind === 'fence')) return false;
  }
  return true;
}

// Enter on a deliberate stop. Riding through, opening a map or returning from a
// conversation must never select troops or reopen a panel.
export function arrivals(sites: Place[], accessible?: (site: Place) => boolean) {
  let spent: Place | undefined,
    target: Place | undefined,
    dwell = 0,
    moved = false;
  return (
    pos: Point,
    dt: number,
    enabled: boolean,
    moving: boolean,
    resting: boolean,
    hungry: boolean,
    household = false,
    canTrade = true,
  ) => {
    if (spent && near(pos, spent) > 3.6) spent = undefined;
    let place: Place | undefined,
      distance = 4.8;
    if (enabled)
      for (const site of sites) {
        if ((site.kind === 'office' || site.kind === 'guards') && !household) continue;
        if (site.kind === 'dealer' && !hungry && !household) continue;
        if (
          hungry &&
          !household &&
          site.kind !== 'dealer' &&
          site.kind !== 'office' &&
          site.id !== 'fenacre'
        )
          continue;
        const d = near(pos, site);
        if (
          site.kind === 'shop' &&
          (!canTrade || !household || d >= 0.48 || accessible?.(site) === false)
        )
          continue;
        if (d < distance && (hungry || d < 2.6)) {
          distance = d;
          place = site;
        }
      }
    if (place !== target || !enabled) {
      dwell = 0;
      moved = false;
      target = place;
    }
    if (!place || (!household && spent === place)) return;
    if (moving) moved = true;
    const close =
      distance <
      (household &&
      (['shop', 'dealer', 'office', 'guards'].includes(place.kind) ||
        place.id === 'slateford' ||
        place.id === 'fenacre' ||
        place.id === 'glasscourt')
        ? place.kind === 'dealer'
          ? 0.69
          : 0.57
        : place.kind === 'dealer'
          ? 1.24
          : place.kind === 'office'
            ? 0.82
            : 1.8);
    dwell = close && moved && resting ? dwell + Math.min(dt, 0.08) : 0;
    const ready = spent !== place && dwell >= 0.65;
    if (ready && !(hungry && (place.kind === 'dealer' || place.id === 'fenacre'))) spent = place;
    return { place, close, ready };
  };
}
