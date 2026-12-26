import type { Senses } from '../brain';
import { buildings, type Building } from '../sim/keep';
import { glow, line, oval, shape, type Ink } from './year-land';

const places: Record<Building, [number, number]> = {
  fletcher: [-70, 130],
  siegeYard: [210, 35],
  kilnYard: [-150, 20],
  mothLoft: [100, -40],
  granary: [-125, 80],
  market: [115, 50],
  walls: [0, 36],
};

function facade(ink: Ink, id: Building, trim: string) {
  if (id === 'walls') {
    for (const offset of [-1, 1]) {
      ink.save();
      ink.scale(offset, 1);
      shape(ink, '#84766b', 0, 0, 48, -14, 48, -34, 0, -19);
      for (let index = 0; index < 6; index++) {
        ink.fillStyle = '#dfcda4';
        ink.fillRect(index * 8, -23 - index * 2.5, 5, 7);
      }
      line(ink, '#554840', 2, 0, -7, 47, -21);
      ink.restore();
    }
    oval(ink, 0, -9, 8, 11, '#241f22');
    line(ink, trim, 3, -9, -1, -9, -15, 0, -22, 9, -15, 9, -1);
  } else if (id === 'fletcher') {
    for (const offset of [-10, 10]) line(ink, '#704428', 4, offset, 0, 0, -31);
    oval(ink, 0, -24, 16, 17, '#e6c792');
    oval(ink, 0, -24, 11, 12, '#ab4128');
    oval(ink, 0, -24, 6, 7, '#f6de9c');
    line(ink, '#553924', 2, 0, -24, 19, -44);
    line(ink, trim, 4, 13, -38, 19, -44);
  } else if (id === 'siegeYard') {
    for (const offset of [-15, 15]) line(ink, '#684024', 5, offset, 0, offset, -31);
    shape(ink, trim, -23, -28, 0, -46, 23, -28);
    line(ink, '#cf9253', 9, -20, -13, 20, -13);
    for (const offset of [-13, 13]) {
      oval(ink, offset, -5, 7, 7, '#322921');
      oval(ink, offset, -5, 3, 3, '#c59457');
    }
  } else if (id === 'kilnYard') {
    for (const offset of [-12, 9]) {
      shape(ink, '#ad5b39', offset - 12, 0, offset - 6, -34, offset + 5, -34, offset + 12, 0);
      oval(ink, offset, -34, 7, 3, '#391e1c');
      oval(ink, offset, -6, 5, 7, '#ff962e');
      glow(ink, offset, -5, 16, '#ff852acc');
      oval(ink, offset + 3, -41, 6, 4, '#cec1aab0');
    }
  } else if (id === 'market') {
    for (let index = -2; index <= 2; index++) {
      const edge = index * 9;
      line(ink, '#583521', 3, edge, 0, edge, -23);
      shape(
        ink,
        index % 2 ? '#b13e29' : '#f8d995',
        edge - 5,
        -15,
        edge - 4,
        -30,
        edge + 4,
        -30,
        edge + 5,
        -15,
      );
      oval(ink, edge, -6, 5, 4, index % 2 ? '#ffbc48' : '#8bae57');
    }
  } else if (id === 'granary') {
    for (const offset of [-10, 10]) {
      ink.fillStyle = '#cf913a';
      ink.fillRect(offset - 10, -23, 20, 23);
      shape(ink, '#ffe195', offset - 13, -23, offset, -37, offset + 13, -23);
      for (const band of [-18, -6]) line(ink, '#7c4522', 3, offset - 10, band, offset + 10, band);
    }
  } else {
    for (const offset of [-9, 9]) line(ink, '#604029', 4, offset, 0, offset, -22);
    ink.fillStyle = '#e6cea2';
    ink.fillRect(-14, -34, 28, 20);
    shape(ink, '#60598e', -20, -33, 0, -53, 20, -33);
    for (const offset of [-7, 7]) oval(ink, offset, -24, 4, 5, '#30243a');
    line(ink, trim, 3, -17, -14, 17, -14);
  }
}

// With models on (the valley's 3D view), the buildings themselves are drawn by year-works.ts and
// only the progress bar of a building on the rise is drawn here.
export function keepWorks(ink: Ink, info: Senses, home: boolean, trim: string, models = false) {
  const keep = info.realm.keep!;
  const work = home ? keep.work : info.rivalWork;
  for (const { id, seconds } of buildings) {
    const built = home ? keep.built.includes(id) : keep.seen[id]?.complete;
    const visible = work?.id === id;
    if (!built && !visible && (home || !keep.seen[id])) continue;
    const wide = id === 'walls' ? 48 : 24;
    ink.save();
    const flip = !home && id !== 'walls' ? -1 : 1;
    ink.translate(places[id][0] * flip, places[id][1] * flip);
    if (!home && info.rivalKeep === null) ink.globalAlpha = 0.6;
    if (models) {
      if (!built && visible) {
        const progress = 1 - (work.finish - info.tick) / seconds;
        ink.fillStyle = '#1b201ec9';
        ink.fillRect(-wide - 1, 5, 2 * wide + 2, 6);
        ink.fillStyle = trim;
        ink.fillRect(-wide, 6, 2 * wide * progress, 4);
      }
      ink.restore();
      continue;
    }
    oval(ink, 0, 0, wide + 3, 9, '#1b201ec9');
    line(ink, trim, 2, -wide, 2, 0, 6, wide, 2);
    if (!built) {
      const progress = visible ? 1 - (work.finish - info.tick) / seconds : 0;
      for (const offset of [-wide, wide]) line(ink, '#cf9861', 4, offset, 1, offset, -42);
      line(ink, '#f5cf8a', 3, -wide, -36, wide, -36, -wide, 0, wide, 0, -wide, -36);
      ink.fillStyle = trim;
      ink.fillRect(-wide, 6, 2 * wide * progress, 4);
      ink.scale(1, 0.15 + 0.85 * progress);
    }
    facade(ink, id, trim);
    ink.restore();
  }
}
