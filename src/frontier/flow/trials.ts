import { waitForField } from './openings';
import type { FrontierContext } from '../types';
import type { hud } from './hud';
import { labelDepth } from './hunt';
import { campaign, fen } from './campaign';
import { deploy, writeWar } from './journal';
import { SimBridge } from '../sim';

export const trials = new Map(
  [
    'ruins',
    'watch-guards',
    'other-find',
    'hunt-return',
    'river-witness',
    'winter-store',
    'hunt-drop',
    'watch-search',
    'archer-born',
    'lost-request',
    'first-orders',
    'controls',
    'lost-trail',
    'deed-refusal',
    'fletcher',
    'continue-watch',
    'watch-find',
    'ink-orders-in',
    'ink-orders-out',
    'patient',
    'supply-road',
  ].map((name) => ['c10-' + name, name]),
);
for (const name of [
  'vows',
  'trident',
  'home',
  'heir',
  'first',
  'bell',
  'winter',
  'bill',
  'date',
  'promise',
  'ledger',
  'road',
  'draw',
  'compare',
  'call',
  'court',
  'clasp',
  'recruit',
  'after',
])
  trials.set('c10-' + name, 'start');
trials.set('c10-wing', 'archer-born');
trials.set('c10-alone', 'archer-born');
trials.set('c10-foe', 'table');
for (const name of ['pickup', 'bearer', 'high', 'low']) trials.set('c10-' + name, 'hunt-drop');
trials.set('c10-stores', 'winter-store');
trials.set('c10-hands', 'start');
trials.set('c10-paid', 'start');
trials.set('c10-missed', 'start');
trials.set('c10-cap', 'start');
for (const name of ['title', 'skip', 'rejoin', 'relief']) trials.set('c10-' + name, 'title');
trials.set('c10-turn', 'continue-winter');
trials.set('c10-cut', 'start');

export const patientTrials = new Set([
  'c10-vows',
  'c10-trident',
  'c10-home',
  'c10-heir',
  'c10-ledger',
  'c10-clasp',
  'c10-recruit',
  'c10-after',
]);

export function interrupted() {
  const records = new Map<string, string>();
  const storage = {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => {
      records.set(key, value);
    },
  };
  const sim = new SimBridge();
  deploy(sim, 'Fair');
  const guide = campaign();
  let last = sim.senses();
  const ids = last.own.filter((unit) => unit.army === 0).map((unit) => unit.id);
  const hold = ({ x, z }: { x: number; z: number }) => {
    if (sim.order({ type: 'field', ids, stance: 'hold', pos: { x, z } }))
      throw Error('March refused');
    guide.read(sim.senses(), sim.year);
  };
  sim.onTick(() => {
    const info = sim.senses();
    guide.advance(last, info);
    guide.receipt(info, sim.year);
    last = info;
  });
  hold(fen(last));
  sim.skip(59);
  hold(last.seats[0]);
  for (const tick of [75, 107]) {
    sim.skip(tick - sim.year.tick);
    sim.order({ type: 'court', place: 'redreach', deal: 'gift' });
  }
  sim.skip(194);
  guide.choose();
  hold(last.villages!.find((site) => site.id === 'hazelwick')!);
  writeWar(
    storage,
    sim.year,
    {
      selected: ids,
      groups: [['1', ids]],
      assigned: [],
      ordered: true,
      lesson: guide.save(),
      unpaid: [],
    },
    null,
  );
  return () => storage;
}

export function profile(ctx: FrontierContext) {
  const record: string[] = [];
  const api = (window as unknown as { __FRONTIER__: { info: () => object } }).__FRONTIER__;
  const read = api.info;
  const register = ctx.frame;
  let total = 0,
    frames = 0,
    peak = 0,
    first = 0,
    frameTime = -1,
    elapsed = 0;
  ctx.frame = (callback) =>
    register((dt, time) => {
      if (time !== frameTime) {
        frameTime = time;
        frames++;
        elapsed = 0;
      }
      const start = performance.now();
      callback(dt, time);
      const cost = performance.now() - start;
      elapsed += cost;
      if (frames === 1) first = elapsed;
      total += cost;
      peak = Math.max(peak, elapsed);
    });
  api.info = () => ({ ...read(), record, flowMs: total / Math.max(1, frames), peak, first });
  return {
    record,
    finish: () => {
      ctx.frame = register;
    },
  };
}

export function probe(
  name: string,
  ctx: FrontierContext,
  display: ReturnType<typeof hud>,
  record: string[],
) {
  const { sim } = ctx;
  const key = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  const press = (selector: string, detail = 1, context = false) => {
    const target = display.root.querySelector<HTMLElement>(selector)!;
    const box = target.getBoundingClientRect();
    const init = {
      bubbles: true,
      detail,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    };
    const hit = document.elementFromPoint(init.clientX, init.clientY)!;
    if (!target.contains(hit)) throw Error(`covered ${selector}: ${hit.outerHTML.slice(0, 120)}`);
    if (context)
      hit.dispatchEvent(new PointerEvent('contextmenu', { ...init, button: 2, altKey: true }));
    else
      for (const type of ['pointerdown', 'pointerup', 'click'])
        hit.dispatchEvent(new PointerEvent(type, init));
  };
  const act = (name: string) => press(`[data-act="${name}"]`);
  const deal = (name: string) => press(`[data-deal="${name}"]`);
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = (tick: number) => sim.skip(tick - sim.year.tick);
  if (name === 'c10-ledger') {
    for (const deal of ['gift', 'gift', 'marriage', 'call_banners'] as const) {
      const refusal = sim.order({ type: 'court', place: 'saltmere', deal });
      if (refusal) throw Error(refusal);
      if (sim.year.tick === 16) until(31);
    }
    until(1440);
    display.root.querySelector<HTMLButtonElement>('.fr-ending .fr-return')!.click();
    const slider = display.root.querySelector<HTMLInputElement>('.fr-hours input')!;
    slider.value = '151';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  if (['c10-winter', 'c10-bill', 'c10-draw', 'c10-compare'].includes(name)) until(950);
  if (name === 'c10-cap') until(920);
  if (name === 'c10-missed') {
    until(950);
    for (let index = 0; index < 3; index++) sim.order({ type: 'raise', army: 0, kind: 'levy' });
    until(1190);
  }
  setTimeout(
    async () => {
      const before = sim.year.journal.length;
      if (name === 'c10-skip') {
        press('.fr-pace button:first-child');
        press('.fr-enter');
        for (const code of ['Space', 'Escape', 'Enter']) {
          key(code);
          if (!display.field.hidden) throw Error(code + ' skipped the campaign opening');
        }
        await waitForField(display.field);
        record.push(
          `${sim.year.pace} ${sim.year.tick} · ${sim.year.journal.filter((row) => row.side === 'player' && row.tick === 0 && row.command.type === 'field').length} deployed`,
        );
        return;
      }
      if (name === 'c10-rejoin' || name === 'c10-relief') {
        press('.fr-continue');
        await pause(300);
        const orders = sim.year.journal.length;
        press('.fr-stopped button');
        sim.speed = 0;
        record.push(`${sim.year.tick} · ${display.bearing.innerText}`);
        if (
          sim.year.tick !== 301 ||
          sim.year.journal.length !== orders ||
          !display.bearing.innerText.includes('Pella')
        )
          throw Error('Diversion lost');
        if (name === 'c10-relief') {
          act('help');
          act('site:fenacre');
          act('march');
          until(401);
          record.push(`${sim.year.tick} · ${fen(sim.senses()).owner}`);
        }
        return;
      }
      if (name === 'c10-turn') {
        press('.fr-stopped button');
        sim.speed = 0;
        act('date');
        act('winter');
        until(965);
        record.push(display.root.querySelector('.fr-deed section')!.textContent!);
        return;
      }
      if (name === 'c10-cut') {
        act('date');
        press('[data-turn="960"]');
        act('plan:granary');
        act('date');
        if (!display.root.querySelector('.fr-deed h2')!.textContent!.includes('16:00'))
          throw Error('Lost date');
        const slider = display.root.querySelector<HTMLInputElement>('.fr-date input')!;
        slider.focus();
        slider.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }));
        slider.stepUp();
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        if (sim.year.journal.length !== before || sim.year.tick !== 16) throw Error('Spent a day');
        return;
      }
      if (name === 'c10-paid' || name === 'c10-missed' || name === 'c10-cap') {
        const store = name === 'c10-cap';
        const due = store ? 965 : sim.year.tick + 30;
        act('year');
        act(store ? 'court:highmere' : 'court:glasscourt');
        deal(store ? 'store' : 'pledge');
        press('.fr-leave');
        await pause(70);
        sim.speed = 0;
        act('date');
        const slider = display.root.querySelector<HTMLInputElement>('.fr-date input')!;
        slider.value = String(due);
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        until(due);
        record.push(display.root.querySelector('.fr-deed section')!.textContent!);
        return;
      }
      if (['c10-pickup', 'c10-bearer', 'c10-low', 'c10-high'].includes(name)) {
        act('expedition');
        until(name === 'c10-bearer' ? 526 : 521);
        act('hunt');
        act('ground');
        if (name === 'c10-bearer') {
          const point = sim.senses().villages![0];
          const bounds = display.map.canvas.getBoundingClientRect();
          const clientX = bounds.left + bounds.width * (0.5 + (point.x * 1.94) / 246),
            clientY = bounds.top + bounds.height * (0.5 + (point.z * 1.94) / 144 / 1.23);
          document
            .elementFromPoint(clientX, clientY)!
            .dispatchEvent(new PointerEvent('pointerdown', { button: 2, clientX, clientY }));
          until(532);
          act('hunt');
          act('ground');
        }
        if (name === 'c10-low' || name === 'c10-high')
          for (let step = 0; step < 5; step++)
            ctx.canvas.dispatchEvent(
              new WheelEvent('wheel', {
                deltaY: name === 'c10-low' ? -175 : 175,
                clientX: 720,
                clientY: 450,
              }),
            );
        return;
      }
      if (name === 'c10-hands') {
        key('Digit1');
        key('Space');
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
        for (let step = 0; step < 9; step++)
          ctx.canvas.dispatchEvent(
            new WheelEvent('wheel', { deltaY: 175, clientX: 720, clientY: 450 }),
          );
        await pause(1900);
        const marks = sim.senses().own.map((unit) => display.table.position(unit.id)!);
        const point = marks[0];
        function hit(type: string, clientX: number, clientY: number) {
          const target = document.elementFromPoint(clientX, clientY)!;
          if (target !== ctx.canvas) throw Error('selection covered');
          target.dispatchEvent(new PointerEvent(type, { clientX, clientY, bubbles: true }));
        }
        hit('pointerdown', point.x, point.y);
        hit('pointerup', point.x, point.y);
        const count = () => display.field.querySelectorAll('.fr-tab').length;
        record.push(`single ${count()}`);
        hit('dblclick', point.x, point.y);
        record.push(`double ${count()}`);
        hit(
          'pointerdown',
          Math.min(...marks.map((mark) => mark.x)) - 14,
          Math.min(...marks.map((mark) => mark.y)) - 18,
        );
        const right = Math.max(...marks.map((mark) => mark.x)) + 14,
          bottom = Math.max(...marks.map((mark) => mark.y)) + 18;
        hit('pointermove', right, bottom);
        hit('pointerup', right, bottom);
        record.push(`box ${count()}`);
        act('help');
        act('guide');
        act('help');
        act('guide');
        if (sim.year.journal.length !== before || count() !== 9)
          throw Error('selection changed orders');
        return;
      }
      if (name === 'c10-foe') {
        sim.speed = 0;
        key('Digit2');
        const foe = sim.senses().foes.find((unit) => display.table.position(unit.id))!;
        const point = display.table.position(foe.id)!;
        const target = document.elementFromPoint(point.x, point.y);
        if (target !== ctx.canvas) throw Error('Foe covered');
        target.dispatchEvent(
          new PointerEvent('pointerdown', { button: 2, clientX: point.x, clientY: point.y }),
        );
        const order = sim.year.journal.at(-1)?.command;
        record.push(JSON.stringify(order));
        if (
          sim.year.journal.length !== before + 1 ||
          order?.type !== 'field' ||
          order.stance !== 'press'
        )
          throw Error('Attack missed');
        return;
      }
      if (name === 'c10-wing' || name === 'c10-alone') {
        await pause(1600);
        sim.speed = 0;
        press('.fr-bearing');
        record.push(display.root.querySelector('.fr-deed section')!.textContent!);
        if (name === 'c10-wing') act('wing:1');
        else {
          act('march');
          const order = sim.year.journal.at(-1)?.command;
          record.push(JSON.stringify(order));
          if (order?.type !== 'field' || order.ids.length !== 1 || order.stance !== 'hold')
            throw Error('Archer selection changed');
        }
        return;
      }
      if (
        [
          'c10-date',
          'c10-call',
          'c10-promise',
          'c10-draw',
          'c10-bill',
          'c10-winter',
          'c10-compare',
        ].includes(name)
      ) {
        if (name === 'c10-promise') {
          act('year');
          act('court:glasscourt');
          deal('pledge');
          press('.fr-leave');
          await pause(75);
          sim.speed = 0;
        }
        if (sim.year.tick === 950) {
          act('year');
          act('court:highmere');
          deal('store');
          press('.fr-leave');
          await pause(75);
          sim.speed = 0;
          act('yard');
          act('raise');
          act('kind:levy');
          act('add');
          if (name === 'c10-bill') return;
          if (name === 'c10-compare') act('seal');
        }
        act('date');
        if (name === 'c10-date') {
          act('later');
          act('earlier');
          act('nearest');
          if (before !== sim.year.journal.length || sim.year.tick !== 16)
            throw Error('Browsing changed the war');
        }
        if (name === 'c10-call') {
          act('court:redreach');
          deal('answer');
          return;
        }
        if (name === 'c10-promise') act('later');
        if (sim.year.tick === 950) {
          act('winter');
          if (name !== 'c10-winter') {
            until(965);
            act('today');
          }
        }
        record.push(display.root.querySelector('.fr-deed section')!.textContent!);
        return;
      }
      if (patientTrials.has(name)) {
        sim.speed = 0;
        const talk = () => {
          act('year');
          act('court:saltmere');
        };
        talk();
        deal('gift');
        record.push(display.root.querySelector('.fr-audience output')!.textContent!);
        press('.fr-leave');
        await pause(70);
        sim.speed = 0;
        until(31);
        talk();
        deal('gift');
        record.push(display.root.querySelector('.fr-audience output')!.textContent!);
        press('.fr-turn');
        if (name === 'c10-vows') return;
        deal('marriage');
        press('.fr-leave');
        await pause(70);
        sim.speed = 0;
        talk();
        press('.fr-turn');
        deal('call_banners');
        const { realm, own } = sim.senses();
        record.push(
          `${realm.gold}/${realm.word} ${own.length} ${own.filter((unit) => unit.house).map((unit) => unit.hp)}`,
        );
        if (name === 'c10-heir') return;
        press('.fr-leave');
        await pause(70);
        sim.speed = 0;
        if (name === 'c10-recruit') {
          const borrowed = own.filter((unit) => unit.house);
          act('recruit:' + borrowed[0].id);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit4', ctrlKey: true }));
          key('Escape');
          key('Digit4');
          const target = display.map.canvas.getBoundingClientRect();
          const init = {
            button: 2,
            clientX: target.left + target.width * 0.5,
            clientY: target.top + target.height * 0.32,
          };
          document
            .elementFromPoint(init.clientX, init.clientY)!
            .dispatchEvent(new PointerEvent('pointerdown', init));
          record.push(JSON.stringify(sim.year.journal.at(-1)?.command));
          return;
        }
        key('Digit1');
        if (display.field.querySelectorAll('.fr-tab[data-house]').length !== 2)
          throw Error('Missing loan in company');
        if (name === 'c10-after') {
          until(391);
          talk();
          press('.fr-turn');
          return;
        }
        if (name === 'c10-home') {
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit4', ctrlKey: true }));
          until(151);
          key('Escape');
          key('Digit4');
          if (display.field.querySelectorAll('.fr-tab').length !== 3)
            throw Error('Group retained departed levy');
        }
        if (name === 'c10-clasp') {
          act('date');
          return;
        }
        for (let step = 0; step < 8; step++)
          ctx.canvas.dispatchEvent(
            new WheelEvent('wheel', { deltaY: 175, clientX: 720, clientY: 450 }),
          );
        return;
      }
      if (['c10-first', 'c10-bell', 'c10-road', 'c10-court'].includes(name)) {
        sim.speed = 0;
        press('.fr-bearing');
        act('wing:0');
        if (name === 'c10-first') return;
        act('march');
        until(name === 'c10-bell' ? 75 : 38);
        if (name === 'c10-court') {
          until(75);
          display.bearing.dispatchEvent(new MouseEvent('contextmenu', { button: 2 }));
          until(140);
          await pause(1400);
          press('.fr-bearing > svg:last-child');
          deal('gift');
          record.push(display.root.querySelector('.fr-audience output')!.textContent!);
        }
        return;
      }
      if (name === 'c10-winter-store' || name === 'c10-stores') {
        press('[data-act="court:highmere"]');
        press('[data-deal="store"]');
        sim.skip(1);
        press('[data-deal="store"]', 2);
        const { food, reserve } = sim.senses().realm;
        record.push(
          `${sim.year.journal.length - before}: ${food}/${reserve} ${display.root.querySelector('.fr-audience output')?.textContent}`,
        );
        const repeat = new KeyboardEvent('keydown', {
          code: 'Enter',
          repeat: true,
          cancelable: true,
          bubbles: true,
        });
        display.root.querySelector('[data-deal="store"]')!.dispatchEvent(repeat);
        if (!repeat.defaultPrevented || reserve !== 60 || food !== 360)
          throw Error('Repeated purchase');
        if (name === 'c10-stores') {
          for (let index = 0; index < 2; index++) {
            await pause(520);
            deal('store');
          }
          press('[data-deal="store"]', 2);
          if (sim.senses().realm.reserve !== 180 || sim.senses().realm.food !== 280)
            throw Error('Deliberate store');
        }
      }
      if (name === 'c10-ruins') {
        key('Digit1');
        const site = sim.senses().relics!.sites.find((site) => site.kind === 0 && site.z > 0)!;
        const aim = (mark: { x: number; y: number }, altKey = true) => {
          const hit = document.elementFromPoint(mark.x, mark.y)!;
          const start = sim.year.journal.length;
          hit.dispatchEvent(
            new PointerEvent('pointerdown', {
              bubbles: true,
              button: 2,
              altKey,
              clientX: mark.x,
              clientY: mark.y,
            }),
          );
          record.push(
            `${hit.tagName} ${sim.year.journal.length - start}: ${JSON.stringify(sim.year.journal.at(-1)?.command)} ${display.bearing.innerText}`,
          );
        };
        aim(display.table.project(site));
        aim(display.table.project({ ...site, z: labelDepth(site) - 0.45 }));
        aim(display.table.project(site), false);
        press('[data-act="hunt"]');
        press('[data-act="ground"]');
        press('[data-act="close"]');
        setTimeout(() => {
          const inset = display.map.canvas.getBoundingClientRect();
          const mark = {
            x: inset.left + inset.width * (0.5 + (site.x * 1.94) / 246),
            y: inset.top + inset.height * (0.5 + (site.z * 1.94) / 144 / 1.23),
          };
          aim(mark);
          aim(mark, false);
          press('.fr-bearing > svg:last-child', 1, true);
          record.push(JSON.stringify(sim.year.journal.at(-1)?.command));
          key('Escape');
          aim(mark);
        }, 1600);
      }
    },
    name === 'c10-ruins' ? 1450 : 450,
  );
}
