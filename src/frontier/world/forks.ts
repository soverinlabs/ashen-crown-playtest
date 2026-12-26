import type { YearOrder } from '../../sim/year';
import type { SimBridge } from '../sim';

export function play(sim: SimBridge, path: string, tick: number) {
  const march = (army: number, east: number, north: number) => {
    const ids = sim
      .senses()
      .own.filter((unit) => army < 0 || unit.army === army)
      .map((unit) => unit.id);
    issue({ type: 'field', ids, stance: 'hold', pos: { x: east, z: north } });
  };
  function issue(command: YearOrder) {
    const error = sim.order(command);
    if (error) throw Error(error);
  }
  function at(date: number, action: () => void) {
    if (date < sim.year.tick || date > tick) return;
    sim.skip(date - sim.year.tick);
    action();
  }
  switch (path) {
    case 'crown':
    case 'drop':
    case 'abandon':
      at(16, () => {
        march(0, -51, 34);
        if (path !== 'abandon') {
          march(1, -30, 39);
          march(2, -51, -34);
        }
      });
      if (path === 'abandon') at(74, () => march(0, -41, 12));
      at(110, () => march(-1, -56, 0));
      if (path === 'drop') at(870, () => march(1, 0, 14));
      break;
    case 'claim':
    case 'raid':
    case 'return':
    case 'away':
      at(16, () => march(0, -7, -9));
      if (path !== 'claim')
        at(75, () => {
          issue({ type: 'build', place: 'fenacre', work: 'improve' });
          march(0, -43, -2);
          if (path === 'raid')
            issue({ type: 'field', ids: ['player1'], stance: 'hold', pos: { x: -12, z: -14 } });
        });
      if (path === 'return') at(181, () => march(0, -7, -9));
      break;
    case 'fletcher':
      at(16, () => march(-1, -41, -12));
      at(60, () => issue({ type: 'build', place: 'keep', work: 'fletcher' }));
      break;
    case 'trade':
    case 'works':
      at(16, () => {
        march(0, -41, -12);
        march(1, -26, 20);
        march(2, -21, -23);
      });
      if (path === 'trade') {
        at(36, () => issue({ type: 'build', place: 'hazelwick', work: 'improve' }));
        at(90, () => issue({ type: 'build', place: 'greycut', work: 'improve' }));
        at(285, () => issue({ type: 'build', place: 'keep', work: 'walls' }));
      } else
        for (const [date, work] of [
          [60, 'fletcher'],
          [240, 'siegeYard'],
          [360, 'kilnYard'],
          [510, 'mothLoft'],
          [600, 'granary'],
          [720, 'market'],
        ] as const)
          at(date, () => issue({ type: 'build', place: 'keep', work }));
      break;
    case 'burn':
    case 'mend':
    case 'south':
    case 'reopen': {
      const crossing = path === 'south' ? 14 : -14;
      const start = path === 'reopen' ? 180 : 580;
      at(start, () => march(0, 0, crossing));
      at(start + 75, () => issue({ type: 'bridge', crossing, repair: false }));
      if (path === 'mend') at(678, () => issue({ type: 'bridge', crossing, repair: true }));
      break;
    }
    case 'ice':
    case 'disperse':
    case 'escape':
      at(960, () => march(-1, 0, 0));
      if (path !== 'ice') at(path === 'disperse' ? 1017 : 1025, () => march(-1, -12, 0));
  }
  sim.skip(tick - sim.year.tick);
}
