import { Vector3 } from 'three/webgpu';
import { issue } from '../../sim/year';
import { rig } from '../flow/camera';
import { fen, ford } from '../flow/campaign';
import type { FrontierContext } from '../types';

export function muster({ sim }: Pick<FrontierContext, 'sim'>, until: number) {
  const { year } = sim;
  while (year.tick < until && !year.winner) {
    if (!year.tick || year.tick % 15 === 1 || year.tick === 115) {
      for (const unit of year.units) {
        const flank = Number(unit.id.replace(/\D/g, '')) - 4;
        const offset = (year.tick < 115 ? 5.5 : 1) + (unit.kind === 'kiln' ? 2 : 0);
        issue(year, unit.side, {
          type: 'field',
          ids: [unit.id],
          stance: 'hold',
          pos: { x: 12 + (unit.side === 'player' ? -offset : offset), z: -8 + flank * 1.65 },
        });
      }
    }
    sim.skip(1);
  }
}

export function moments(ctx: FrontierContext, companies: ReadonlyMap<string, { center: Vector3 }>) {
  const { sim, camera } = ctx;
  const host = sim.year.units.filter((unit) => unit.side === 'player');
  function deploy() {
    for (const [index, unit] of host.entries()) {
      const pos = { x: -46 + (index % 3) * 2.6, z: (unit.army - 1) * 3.5 };
      sim.order({ type: 'field', ids: [unit.id], stance: 'hold', pos });
    }
    sim.skip(16);
  }
  function approach() {
    deploy();
    const ids = host.map((unit) => unit.id);
    const { x, z } = fen(sim.senses());
    sim.order({ type: 'field', ids, stance: 'hold', pos: { x, z } });
    sim.skip(52);
    return ids;
  }
  ctx.moment('clearance', () => {
    ctx.emit('replace', 'camera');
    ctx.emit('time', 6.4);
    const view = rig(ctx);
    const ids = approach();
    sim.skip(7);
    sim.order({ type: 'field', ids, stance: 'press', pos: ford });
    sim.skip(6);
    const wounded = sim.senses().own.find((unit) => unit.hit === sim.year.tick);
    if (!wounded || sim.order({ type: 'field', ids: [wounded.id], stance: 'back' }))
      throw new Error('No retreat at the crossing');
    ctx.emit('select', [wounded.id]);
    sim.speed = 0.566;
    view.reset({ x: -4, z: -68, height: 7.5, yaw: 1.02 });
    view.update(0, ctx.time);
    ctx.frame((dt, time) => view.update(dt, time));
  });
  const target = new Vector3(),
    center = new Vector3();
  function shot(
    id: string,
    eye: [number, number, number],
    focus: [number, number, number],
    fov: number,
  ) {
    ctx.emit('replace', 'camera');
    ctx.mode = 'cinematic';
    camera.fov = fov;
    camera.updateProjectionMatrix();
    const subject = sim.year.units.find((unit) => unit.id === id);
    ctx.frame(() => {
      const formation = companies.get(id);
      if (formation) center.copy(formation.center);
      else if (!center.lengthSq() && subject) ctx.toWorld(sim.at(subject), 0, center);
      camera.position.set(...eye).add(center);
      camera.position.y = Math.max(
        camera.position.y,
        ctx.terrain.heightAt(camera.position.x, camera.position.z) + 1.45,
      );
      camera.lookAt(target.set(...focus).add(center));
    });
  }
  ctx.moment('flank', () => {
    const id = 'player3';
    const march = (x: number, z: number) =>
      sim.order({ type: 'field', ids: [id], stance: 'hold', pos: { x, z } });
    march(-36, 0);
    sim.skip(42);
    march(-36, -18);
    sim.onTick(({ tick }) => {
      if (tick === 45) march(-36, 16);
      if (tick === 48) march(-24, -12);
    });
    shot(id, [3, 19, 14], [0, 0, 0], 46);
  });
  ctx.moment('host', () => {
    for (const unit of host)
      sim.order({
        type: 'field',
        ids: [unit.id],
        stance: 'hold',
        pos: { x: unit.x + 10, z: unit.z },
      });
    sim.skip(21);
    shot('player3', [10.2, 1.7, 5.1], [-3, 2.95, -2], 48);
  });
  ctx.moment('march', () => {
    for (const unit of host)
      sim.order({ type: 'field', ids: [unit.id], stance: 'press', pos: { x: -13, z: unit.z + 2 } });
    sim.skip(8);
    ctx.emit('select', ['player3']);
    shot('player3', [-15, 6.5, 2.1], [6, 3.9, 0], 49);
  });
  ctx.moment('charge', () => {
    sim.order({ type: 'field', ids: ['player6'], stance: 'press', pos: { x: -10, z: 10 } });
    sim.skip(6);
    for (const unit of host)
      if (unit.id !== 'player6')
        sim.order({
          type: 'field',
          ids: [unit.id],
          stance: 'press',
          pos: { x: -10, z: unit.z + 4 },
        });
    sim.skip(11);
    shot('player6', [17.6, 1.28, -8.1], [4.5, 2.65, -0.8], 44);
  });
  ctx.moment('clash', () => {
    muster(ctx, 118);
    sim.speed = 0.56;
    shot('player7', [6.7, 4.75, 11.2], [6.3, 1.68, -5], 48);
  });
  ctx.moment('battle', () => {
    muster(ctx, 123);
    sim.speed = 0.7;
    shot('player3', [-57, 60, 16], [5, 1, 11], 49);
  });
  function loss(speed: number) {
    muster(ctx, 124);
    sim.speed = speed;
    shot('player7', [-8.25, 2.08, -3.4], [4.5, 4.03, 0.33], 45);
  }
  ctx.moment('rout', () => loss(0.927));
  ctx.moment('unpick', () => loss(1.151));
  ctx.moment('handover', () => {
    deploy();
    const error = sim.order({ type: 'hero', army: 0, action: 'move', id: 'player1' });
    if (error) throw new Error(error);
    sim.skip(6);
    shot('player1', [19, 9, 14], [0, 3, 0], 53);
  });
  ctx.moment('runner', () => {
    muster(ctx, 124);
    sim.skip(24);
    const ids = ['player8'];
    const error = sim.order({ type: 'field', ids, stance: 'hold', pos: ford });
    if (error) throw new Error(error);
    ctx.emit('select', ids);
    sim.speed = 0.45;
    shot(ids[0], [6.23, 4.32, 1.49], [1.88, 1.24, -0.22], 46);
  });
  ctx.moment('returned', () => {
    muster(ctx, 124);
    sim.skip(93);
    sim.speed = 0.47;
    shot('player8', [7.23, 2.37, -4.22], [2.12, 1.82, -0.33], 49);
  });
  for (const [name, repeat] of [
    ['litter', 0],
    ['saved', 124],
    ['scrape', 125],
    ['caught', 126],
  ] as const) {
    ctx.moment(name, () => {
      muster(ctx, 124);
      const ids = ['player7'];
      const back = () => sim.order({ type: 'field', ids, stance: 'back' });
      ctx.emit('select', ids);
      if (back() || !sim.senses().own.find((unit) => unit.id === ids[0])?.repeat)
        throw new Error('No second order requested');
      if (repeat === 124) back();
      else if (repeat) {
        const stop = sim.onTick((year) => {
          if (year.tick === repeat) {
            stop();
            if (back()) throw new Error('Retreat refused');
          }
        });
      }
      sim.speed = name === 'caught' ? 0.93 : 0.86;
      if (name === 'scrape') shot(ids[0], [6.16, 3.72, 5.26], [4.94, 1.36, 0.21], 45);
      else shot(ids[0], [2.18, 4.89, 4.72], [3.06, 1.19, -0.33], 47);
    });
  }
  for (const close of [false, true]) {
    const suffix = close ? '-file' : '';
    ctx.moment(`second-thought${suffix}`, () => {
      deploy();
      const wing = (army: number) =>
        host.filter((unit) => unit.army === army).map((unit) => unit.id);
      sim.order({ type: 'field', ids: wing(1), stance: 'press', pos: ford });
      sim.skip(42);
      sim.order({ type: 'field', ids: wing(0), stance: 'hold', pos: sim.senses().seats[0] });
      sim.skip(10);
      ctx.emit('select', wing(0));
      const checked = sim.senses().own.find((unit) => unit.caution === -1);
      if (!checked) throw new Error('Moths did not check');
      const stop = sim.onTick((year) => {
        if (year.tick < 72) return;
        stop();
        const error = sim.order({ type: 'field', ids: [checked.id], stance: checked.stance });
        if (error) throw new Error(error);
      });
      sim.speed = 0.5;
      shot('player5', close ? [7, 3.6, 8] : [-37, 39, 23], close ? [0, 2.7, 0] : [-12, 0, 0], 52);
    });
    for (const [name, tick] of [
      ['in-hand', 128],
      ['broken-wing', 133],
      ['back-in-hand', 148],
    ] as const) {
      ctx.moment(name + suffix, () => {
        muster(ctx, 124);
        sim.order({ type: 'field', ids: ['player7'], stance: 'back' });
        sim.skip(tick - 124);
        ctx.emit('select', ['player8']);
        sim.speed = 0.115;
        shot(
          'player8',
          close ? [-9, 3.6, 7] : [-25, 32, 19],
          close ? [0, 2.18, 0] : [4, 0, -3],
          51,
        );
      });
    }
  }
  for (const kind of ['warden', 'moth', 'matchup'] as const) {
    ctx.moment(kind === 'matchup' ? kind : `${kind}-first`, () => {
      const ids = approach();
      const rider = sim.senses().foes.find((unit) => unit.kind === 'commander');
      if (!rider) throw new Error('No visible Lancers');
      ctx.emit('select', ids);
      ctx.emit('hover', rider.id);
      if (kind === 'matchup') {
        sim.speed = 0.2;
        shot('player5', [-30, 26, 26], [-5, 0, -4], 54);
      } else {
        ctx.emit('hover', null);
        const lead = host.filter((unit) => unit.kind === kind).map((unit) => unit.id);
        ctx.emit('select', lead);
        sim.order({ type: 'field', ids: lead, stance: 'press', pos: ford });
        sim.skip(9);
        sim.speed = 0.73;
        shot(lead[1], [-5, 7.4, 12], [4, 1.7, -1], 54);
      }
    });
  }
  for (const name of ['levies', 'first-sight', 'lost-contact'] as const) {
    ctx.moment(name, () => {
      const levy = name === 'levies';
      const before = new Set(host.map((unit) => unit.id));
      const error = sim.order({ type: 'raise', army: 0, kind: levy ? 'levy' : 'scout' });
      const fresh = sim.senses().own.find((unit) => !before.has(unit.id));
      if (!fresh || error) throw new Error(error ?? 'No recruit');
      const send = (x: number, z: number) =>
        sim.order({ type: 'field', ids: [fresh.id], stance: 'hold', pos: { x, z } });
      send(9, -14);
      ctx.emit('select', [fresh.id]);
      if (!levy) {
        sim.skip(60);
        if (name === 'lost-contact') {
          send(-42, -19);
          sim.skip(7);
        }
      }
      sim.speed = levy ? 0.95 : 0.56;
      shot(fresh.id, levy ? [10, 2.35, 5] : [-13, 7.6, 9], levy ? [1, 2.86, 0] : [4, 2, -2], 52);
    });
  }
  function breach(aftermath: boolean) {
    const { year } = sim;
    const order = (command: Parameters<typeof sim.order>[0]) => {
      const refusal = sim.order(command);
      if (refusal) throw new Error(refusal);
    };
    order({ type: 'field', ids: ['player1'], pos: { x: -41, z: -12 }, stance: 'hold' });
    order({ type: 'field', ids: ['player5'], pos: { x: -26, z: 20 }, stance: 'hold' });
    while (year.tick < 484 && !year.winner) {
      if (!year.tick || year.tick % 15 === 1)
        for (const unit of year.units) {
          if (unit.side === 'enemy')
            issue(year, 'enemy', {
              type: 'field',
              ids: [unit.id],
              stance: 'hold',
              pos: { x: 10, z: 29 },
            });
        }
      if (year.tick === 105) order({ type: 'build', place: 'keep', work: 'siegeYard' });
      if (year.tick === 165) order({ type: 'raise', army: 1, kind: 'ram' });
      if (year.tick === 300)
        order({ type: 'field', ids: ['player9'], stance: 'hold', pos: { x: 42.5, z: 0 } });
      sim.skip(1);
    }
    sim.speed = aftermath ? 0.61 : 0.386;
    ctx.emit('time', 17.9);
    shot('player9', aftermath ? [-6.8, 4.6, -10.5] : [-1.88, 2.54, -8.3], [0.72, 2.27, 0], 56);
  }
  ctx.moment('siege', () => breach(false));
  ctx.moment('ram-through', () => breach(true));
  ctx.moment('volley', () => {
    sim.order({ type: 'field', ids: ['player1'], pos: { x: -41, z: -12 }, stance: 'hold' });
    while (sim.year.tick < 128 && !sim.year.winner) {
      const { tick } = sim.year;
      if (!tick || tick % 15 === 1)
        issue(sim.year, 'enemy', {
          type: 'field',
          ids: ['enemy3'],
          pos: { x: -35, z: -14 },
          stance: 'hold',
        });
      if (tick === 45) sim.order({ type: 'build', place: 'keep', work: 'fletcher' });
      if (tick === 90) {
        sim.order({ type: 'raise', army: 1, kind: 'archer' });
        sim.order({ type: 'field', ids: ['player9'], pos: { x: -15, z: -14 }, stance: 'hold' });
      }
      sim.skip(1);
    }
    sim.speed = 0.446;
    shot('player9', [-4.6, 2.32, -8.9], [3.1, 2.51, -1.41], 55);
  });
}
