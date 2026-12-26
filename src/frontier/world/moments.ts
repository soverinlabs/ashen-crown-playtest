import { campaign } from '../flow/campaign';
import { bind, deploy, warKey } from '../flow/journal';
import { SimBridge } from '../sim';
import type { FrontierContext, Moment } from '../types';
import { play } from './forks';
import type { Point } from './paint';

export function moments(ctx: FrontierContext, threshold: Point) {
  const register = ctx.moment;
  const openings = new Map<string, Moment>();
  if (new URLSearchParams(location.search).get('moment')?.startsWith('a8-')) {
    ctx.moment = (name, run) => {
      if (name === 'start' || name === 'title' || name === 'outnumbered') openings.set(name, run);
      register(name, run);
      if (openings.size === 3) ctx.moment = register;
    };
  }
  for (const side of ['forward', 'reverse', 'follow'])
    register('a8-' + side, async () => {
      await openings.get('outnumbered')!(ctx);
      if (side === 'reverse') {
        for (const [type, clientX] of [
          ['pointerdown', 952],
          ['pointermove', 428],
          ['pointerup', 428],
        ] as const)
          ctx.canvas.dispatchEvent(new PointerEvent(type, { button: 1, clientX, clientY: 480 }));
      }
      if (side === 'follow') window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    });
  const stage = (
    name: string,
    path: string,
    tick: number,
    eye: Point,
    target: Point,
    lens = 51,
    restore = 0,
  ) => {
    register('a8-' + name, async () => {
      if (restore) {
        const saved = new SimBridge();
        deploy(saved, 'Fair');
        play(saved, path, restore);
        if (localStorage.getItem(warKey) !== null)
          throw Error('Use an empty test profile for the journal fork.');
        localStorage.setItem(
          warKey,
          bind(saved.year, {
            groups: [],
            selected: [],
            assigned: [],
            ordered: true,
            unpaid: [],
            lesson: campaign().save(),
          }),
        );
        try {
          await openings.get('title')!(ctx);
          ctx.ui.querySelector<HTMLButtonElement>('.fr-continue')!.click();
          if (ctx.sim.year.tick !== restore) throw Error('Continue failed');
          if (tick > restore)
            ctx.ui.querySelector<HTMLButtonElement>('.fr-stopped button')!.click();
        } finally {
          localStorage.removeItem(warKey);
        }
      } else await openings.get('start')!(ctx);
      play(ctx.sim, path, tick);
      ctx.sim.speed = 0;
      const compose = () => {
        ctx.camera.fov = lens;
        ctx.camera.position.set(...eye);
        ctx.camera.lookAt(...target);
        ctx.camera.updateProjectionMatrix();
      };
      compose();
      ctx.frame(compose);
    });
  };
  for (const [name, path, tick, restore] of [
    ['twins', 'crown', 85],
    ['third', 'crown', 92],
    ['apart', 'crown', 955],
    ['rite', 'crown', 970],
    ['whole', 'crown', 1019],
    ['verdict', 'crown', 1020],
    ['continued', 'drop', 970, 970],
    ['thirteen', 'drop', 974, 970],
    ['pickup', 'drop', 985],
    ['rusk', 'drop', 989],
  ] as const)
    stage(name, path, tick, [-64, 12, 97], [45, 31, 54], 61, restore);
  for (const [name, tick] of [
    ['fall', 974],
    ['lift', 985],
    ['taken', 989],
  ] as const)
    stage(name, 'drop', tick, [-17, 7, 90], [-4, 2.6, 74], 44, 970);
  for (const [name, tick] of [
    ['search', 80],
    ['abandoned', 86],
  ] as const)
    stage(name, 'abandon', tick, [-269, 25, 182], [-252, 16, 169], 54);
  for (const [index, site] of (ctx.sim.senses().relics?.sites ?? []).entries()) {
    const { x, y, z } = ctx.toWorld(site);
    const side = x < 0 ? 1 : -1;
    const eye: Point =
      site.kind === 4
        ? [x - side * 9, y + 11, z + side * 13]
        : [x - side * 14, y + 9, z + side * 19];
    stage('ruin-' + index, 'idle', 16, eye, [x, y + 3, z]);
  }
  for (const [name, tick] of [
    ['trestle', 66],
    ['jig', 79],
    ['flights', 86],
  ] as const)
    stage(name, 'fletcher', tick, [-229, 20, 8], [-267, 18, 20], 44);
  stage('works', 'works', 766, [-212, 45, -5], [-266, 16, 0], 55);
  stage('walls', 'trade', 345, [-210, 38, 14], [-273, 18, 0], 59);
  stage('saw', 'trade', 93, [-169, 19, -71], [-194, 9, -60], 51);
  stage('crane', 'trade', 93, [-108, 23, 77], [-128, 12, 91], 56);
  const [east, base, north] = threshold;
  for (const [name, path, tick] of [
    ['claimed', 'return', 74],
    ['gallery', 'return', 76],
    ['raid', 'raid', 179],
    ['burned', 'return', 185],
    ['cold', 'return', 241],
    ['taking', 'return', 249],
    ['again', 'return', 258],
    ['away', 'away', 258],
  ] as const) {
    stage(name, path, tick, [east - 5, base + 3, north - 13], [east, base + 1.8, north], 51);
    stage('high-' + name, path, tick, [-97, 43, -17], [-35, 6, -40]);
  }
  for (const [name, restore] of [
    ['held', 0],
    ['restore', 100],
  ] as const)
    stage(name, 'claim', 100, [-48, 10.6, -42], [-35, 9.7, -45], 43, restore);
  for (const [name, restore] of [
    ['held-burn', 0],
    ['restore-burn', 100],
  ] as const)
    stage(
      name,
      'claim',
      668,
      [east - 5, base + 3, north - 13],
      [east, base + 1.8, north],
      51,
      restore,
    );
  stage('unseen', 'idle', 156, [-48, 10.6, -42], [-35, 9.7, -45], 43);
  stage('deluge', 'idle', 906, [-138, 149, 6], [0, 0, 0], 60);
  for (const [name, path, tick] of [
    ['wicks', 'burn', 662],
    ['breach', 'burn', 666],
    ['flood', 'burn', 682],
    ['mended', 'mend', 682],
    ['stranded', 'burn', 739],
    ['south', 'south', 681],
    ['open', 'reopen', 326],
    ['rain', 'idle', 699],
    ['night', 'idle', 432],
    ['snow', 'idle', 1150],
    ['clear', 'idle', 1187],
  ] as const) {
    const side = path === 'south' ? 1 : -1;
    stage(name, path, tick, [-21, 7, side * 93], [4, 3, side * 69], 54);
  }
  for (const [name, path, tick] of [
    ['strain', 'ice', 1028],
    ['broken', 'ice', 1033],
    ['sealed', 'ice', 1091],
    ['scattered', 'disperse', 1028],
    ['escaped', 'escape', 1033],
  ] as const) {
    stage(name, path, tick, [-24, 19, -19], [0, 1, 1]);
    stage('high-' + name, path, tick, [-71, 123, -36], [0, 0, 0], 67);
  }
}
