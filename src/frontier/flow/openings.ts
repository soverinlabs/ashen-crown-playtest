import type { FrontierContext } from '../types';
import type { hud } from './hud';
import type { rig } from './camera';
import { campaign, fen } from './campaign';
import { gates } from './engrave';
import { buildings } from '../../sim/keep';
import { baseKinds } from '../../sim/troops';
import { SimBridge } from '../sim';
import { bind, deploy, warKey, reportKey } from './journal';
import { THAW } from '../../sim/year';

export const prelude = [
  'patient',
  'bound-war',
  'continue-war',
  'continue-watch',
  'continue-winter',
  'resumed-yard',
  'replace-war',
  'last-report',
  'begin-again',
  'return-title',
];
export function savedOpening(moment: string): () => Pick<Storage, 'getItem' | 'setItem'> {
  if (!prelude.includes(moment) || moment === 'patient') return () => localStorage;
  const sim = new SimBridge();
  deploy(sim, moment === 'continue-watch' ? 'Fair' : 'Patient');
  const info = sim.senses();
  const ids = info.own.filter((unit) => unit.army === 0).map((unit) => unit.id);
  const arc = campaign();
  if (moment === 'continue-watch') {
    const index = info.relics!.sites.findIndex((site) => site.kind === 0 && site.z > 0);
    const { x, z } = info.relics!.sites[index];
    arc.search.choose(info, index);
    sim.order({ type: 'field', ids, pos: { x, z }, stance: 'hold' });
    sim.skip(64);
  } else if (moment === 'continue-winter') {
    sim.skip(950 - sim.year.tick);
    sim.order({ type: 'court', place: 'highmere', deal: 'store' });
    sim.skip(10);
    arc.choose(info.seats[4]);
  } else {
    const { x, z } = info.villages![0];
    sim.order({ type: 'field', ids, pos: { x, z }, stance: 'hold' });
    sim.skip(44);
    sim.order({ type: 'build', place: 'keep', work: 'fletcher' });
    sim.order({ type: 'court', place: 'glasscourt', deal: 'pledge' });
    arc.choose(info.seats[2]);
  }
  const records = new Map([
    [
      warKey,
      bind(sim.year, {
        groups: [['1', ids]],
        assigned: [],
        ordered: true,
        selected: ids,
        lesson: arc.save(),
        unpaid: sim.year.tick === 60 ? [{ type: 'raise', kind: 'archer', army: 1 }] : [],
      }),
    ],
  ]);
  if (['last-report', 'begin-again', 'return-title'].includes(moment)) {
    sim.skip(THAW - sim.year.tick);
    records.set(reportKey, bind(sim.year));
  }
  return () => ({
    getItem: (key) => records.get(key) ?? null,
    setItem(key, value) {
      if (moment === 'replace-war') throw new DOMException('Quota', 'QuotaExceededError');
      records.set(key, value);
    },
  });
}

export const reports = new Map([
  ['river-frost', 'victory'],
  ['before-frost', 'victory'],
  ['river-lead', 'victory'],
  ['river-salt', 'ending'],
  ['river-breach', 'breach'],
  ['river-promise', 'breach'],
  ['river-witness', 'victory'],
]);

export function readReport(requested: string, display: ReturnType<typeof hud>) {
  const click = (selector: string) =>
    display.root
      .querySelector<HTMLButtonElement>(selector)!
      .dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  const key = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  if (requested === 'river-promise') {
    click('.fr-ending .fr-return');
    key('Home');
    click('[data-step="1"]');
    click('[data-step="-1"]');
  } else if (requested === 'river-breach') click('.fr-ending .fr-return');
  else if (requested === 'river-witness' || requested === 'river-salt') {
    click('.fr-ending .fr-return');
    for (const index of [0, 1, 2, 4, 3]) click(`[data-ruler="${index}"]`);
    key('Escape');
    click('.fr-ending .fr-return');
    click('[data-seat="saltmere"]');
  } else {
    click('.fr-ending li:first-child button');
    if (requested === 'river-lead') {
      click('.fr-verdict-back');
      click('.fr-ending li:last-child button');
      key('ArrowLeft');
      key('ArrowRight');
      if (!display.root.querySelector('.fr-wax.player[data-seat="saltmere"]'))
        throw Error('Thasos impression');
    } else {
      click('.fr-before');
      const earlier = display.root.querySelectorAll('.fr-hole').length;
      click('.fr-after');
      if (display.root.querySelectorAll('.fr-hole').length !== earlier + 2)
        throw Error('Frost register');
      if (requested === 'before-frost') click('.fr-before');
      else {
        click('.fr-hole');
        const slider = display.root.querySelector<HTMLInputElement>('.fr-hours input')!;
        slider.value = '1359';
        slider.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  }
}

export function gestures(
  moment: string,
  ctx: FrontierContext,
  display: ReturnType<typeof hud>,
  ordered: () => boolean,
) {
  const { canvas, sim } = ctx;
  const red = sim.senses().seats[0];
  const inset = display.map.canvas;
  const ink = moment.startsWith('ink');
  const key = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  const count = () => sim.year.journal.length;
  const check = (pass: boolean, message: string) => {
    if (!pass) console.error(`${moment}: ${message}`);
  };
  function pointer(
    element: Element,
    point: { x: number; y: number },
    button: number,
    altKey = false,
  ) {
    const options = {
      clientX: point.x,
      clientY: point.y,
      button,
      altKey,
      bubbles: true,
      cancelable: true,
    };
    element.dispatchEvent(
      new PointerEvent(element === display.bearing ? 'contextmenu' : 'pointerdown', options),
    );
    if (!button) element.dispatchEvent(new PointerEvent('pointerup', options));
  }
  const click = (selector: string) =>
    display.root.querySelector<HTMLButtonElement>(selector)!.click();
  const flag = display.map.endpoint(red);
  const before = count();
  if (moment === 'first-orders') {
    pointer(inset, flag, 0);
    click('.fr-release');
    pointer(inset, flag, 2, true);
    check(!ordered() && count() === before, 'release or refusal spent first order');
    key('Escape');
    pointer(inset, flag, 0);
    const audience = display.root.querySelector<HTMLDialogElement>('.fr-audience')!;
    key('Escape');
    audience.requestClose();
    key('Digit1');
    check(
      !audience.open && !ordered() && display.bearing.classList.contains('fr-farm'),
      'cancel kept pin',
    );
    key('Escape');
  }
  if (ink) {
    const farm = fen(sim.senses());
    pointer(canvas, display.project(farm), 0);
    check(!!display.root.querySelector('.fr-deed[data-site="fenacre"]:not([hidden])'), 'ink farm');
    key('Escape');
    if (display.table.written(gates.player)) {
      pointer(canvas, display.project(gates.player), 0);
      check(
        !!display.root.querySelector('.fr-deed:not([hidden]) [data-act="plan:fletcher"]'),
        'ink gate',
      );
      key('Escape');
    }
    const piece = sim
      .senses()
      .own.map((unit) => display.table.position(unit.id))
      .find(Boolean);
    if (piece) {
      pointer(canvas, piece, 0);
      check(display.root.querySelectorAll('.fr-tab').length === 1, 'nearby piece');
      canvas.dispatchEvent(new MouseEvent('dblclick', { clientX: piece.x, clientY: piece.y }));
      check(display.root.querySelectorAll('.fr-tab').length > 0, 'kind selection');
    }
    key('Digit1');
  }
  const ground = display.project(red);
  if (ink) pointer(canvas, ground, 0);
  else pointer(inset, flag, 0);
  click('.fr-leave');
  if (moment === 'first-orders') {
    check(!ordered(), 'pin spent first order');
    key('Digit1');
  }
  check(count() === before, 'left click sent a wing');
  for (const element of ink ? [canvas] : [canvas, inset, display.bearing]) {
    for (const alt of [true, false]) {
      const start = count();
      pointer(element, element === inset ? flag : ground, 2, alt);
      const command = sim.year.journal.at(-1)?.command;
      check(
        count() === start + 1 &&
          command?.type === 'field' &&
          command.stance === (alt ? 'press' : 'hold') &&
          command.pos?.x === red.x &&
          command.pos.z === red.z,
        `${element.className} Alt=${alt} got ${JSON.stringify(command)}`,
      );
      if (moment === 'first-orders' && start === before)
        check(
          display.root.querySelector('.fr-notice')?.textContent?.includes('Space') ?? false,
          'first follow',
        );
    }
  }
  if (ink) {
    const land = { x: -9, z: 8 };
    pointer(canvas, display.project(land), 2);
    const command = sim.year.journal.at(-1)?.command;
    check(
      command?.type === 'field' &&
        command.stance === 'hold' &&
        Math.abs((command.pos?.x ?? 0) - land.x) < 0.2,
      'bare ground',
    );
  }
}

export const openings = [
  ...prelude,
  'save-input',
  'ruins',
  'watch-guards',
  'watch-search',
  'watch-find',
  'other-find',
  'veil-found',
  'broken-search',
  'lost-trail',
  'hunt-return',
  'hunt-drop',
  'deed-refusal',
  'strike-name',
  'first-tithe',
  'fletcher',
  'market',
  'levy-born',
  'archer-born',
  'lost-request',
  'full-host',
  'winter-store',
  'winter-draw',
  'controls',
  'commission',
  'tenth',
  'supply-road',
];

// Diagnostic moments run the strategy opening without a rider. The field is
// shown by the normal animation loop, which starts after moment setup returns.
export async function waitForField(field: HTMLElement) {
  const deadline = performance.now() + 150000;
  field.dataset.awaitingOpening = '';
  try {
    while (field.hidden) {
      if (performance.now() > deadline) throw Error('Campaign opening did not reach the field');
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
  } finally {
    delete field.dataset.awaitingOpening;
  }
}

export function exercise(
  moment: string,
  ctx: FrontierContext,
  display: ReturnType<typeof hud>,
  camera: ReturnType<typeof rig>,
) {
  const { sim } = ctx;
  const key = (code: string, shiftKey = false) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { code, shiftKey }));
  const press = (name: string, detail = 1) => {
    const button = display.root.querySelector<HTMLButtonElement>(
      name.startsWith('[') || name.startsWith('.') ? name : `[data-act="${name}"]`,
    );
    if (!button || button.disabled || button.hidden) throw Error(`${moment}: unavailable ${name}`);
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
  };
  const until = (tick: number) => sim.skip(tick - sim.year.tick);
  const check = (pass: boolean, reason: string) => {
    if (!pass) throw Error(`${moment}: ${reason}`);
  };
  const map = (point: { x: number; z: number }, button: number) => {
    const canvas = display.map.canvas;
    const bounds = canvas.getBoundingClientRect();
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', {
        button,
        clientX: bounds.left + bounds.width * (0.5 + (point.x * 1.94) / 246),
        clientY: bounds.top + bounds.height * (0.5 + (point.z * 1.94) / 144),
      }),
    );
  };
  const yard = () => camera.reset({ x: -243, z: 3, height: 30, yaw: 2.94 });
  if (moment === 'save-input') {
    key('Digit1');
    map(sim.senses().villages![0], 2);
    until(60);
    press('yard');
    press('build');
    press('raise');
    press('captain:1');
    press('add');
    press('year');
    press('court:glasscourt');
    press('[data-deal="pledge"]');
    press('.fr-leave');
    press('year');
    press('save');
    return;
  }
  if (prelude.includes(moment)) {
    if (['last-report', 'begin-again', 'return-title'].includes(moment)) {
      press('.fr-last');
      key('End');
      check(
        !sim.year.tick && !sim.speed && !!display.root.querySelector('.fr-reading'),
        'report issued orders',
      );
      if (moment === 'begin-again') press('.fr-again');
      if (moment === 'return-title') {
        key('Escape');
        press('.fr-title-back');
      }
      return;
    }
    if (moment === 'replace-war') {
      press('.fr-pace button:first-child');
      press('.fr-enter');
      return waitForField(display.field).then(() => {
        press('year');
        press('save');
        check(!!display.root.querySelector('[data-act="replace"]'), 'no replacement warning');
        press('replace');
        check(
          display.root.querySelector('output')?.textContent?.includes('still running') === true &&
            sim.year.tick === 16,
          'write failure',
        );
      });
    }
    if (moment === 'patient') {
      press('.fr-pace button:last-child');
      check(!sim.year.tick, 'deployment before pace');
      press('.fr-enter');
      return waitForField(display.field).then(() => {
        check(
          sim.year.pace === 'Patient' && sim.year.tick === 16 && !sim.book.turn,
          'patient opening',
        );
      });
    }
    if (moment === 'bound-war') return;
    press('.fr-continue');
    if (moment === 'continue-watch') {
      check(
        !sim.speed && sim.year.tick === 80 && !!display.bearing.textContent?.includes('12/20'),
        'search lost',
      );
      press('.fr-stopped button');
      until(88);
      sim.speed = 0;
      check(!!display.bearing.textContent?.includes('Bran found Dawn shard'), 'shard lost');
      return;
    }
    if (moment === 'continue-winter') {
      check(
        !sim.speed && sim.year.tick === 960 && sim.senses().realm.reserve === 56,
        'winter reserve',
      );
      return;
    }
    check(
      sim.year.tick === 60 &&
        !sim.speed &&
        sim.senses().realm.keep?.work?.id === 'fletcher' &&
        !!sim.senses().realm.promise,
      'continue',
    );
    if (moment === 'resumed-yard') {
      press('.fr-stopped button');
      press('job');
      press('list');
      until(105);
      check(sim.senses().realm.kept === 1 && sim.senses().own.length === 9, 'one delivery');
      press('seal');
      check(sim.senses().own.at(-1)?.kind === 'archer', 'one raise');
      press('find');
    }
    return;
  }
  if (moment === 'lost-trail' || moment === 'hunt-drop') {
    sim.speed = 0;
    key('Digit1');
    until(moment === 'hunt-drop' ? 408 : 330);
    press('shards');
    const item = sim
      .senses()
      .relics!.items.find((item) =>
        moment === 'hunt-drop' ? item.drop : item.holder?.side === 'enemy',
      );
    if (!item) throw Error('No witnessed trail');
    press(`trail:${item.id}`);
    if (moment === 'hunt-drop') {
      press('ground');
      press('company:1');
      return;
    }
    press('close');
    const count = sim.year.journal.length;
    display.bearing.dispatchEvent(new MouseEvent('contextmenu', { button: 2 }));
    check(count === sim.year.journal.length && display.bearing.disabled, 'unseen march');
    press('hunt');
    press('close');
    return;
  }
  if (
    [
      'ruins',
      'watch-guards',
      'watch-search',
      'watch-find',
      'other-find',
      'veil-found',
      'broken-search',
      'hunt-return',
    ].includes(moment)
  ) {
    sim.speed = 0;
    const before = sim.year.journal.length;
    if (moment === 'hunt-return') {
      press('year');
      press('court:redreach');
      press('.fr-leave');
    }
    press('shards');
    press('ruins');
    if (moment === 'ruins') return;
    setTimeout(() => {
      const site = sim
        .senses()
        .relics!.sites.find((site) =>
          moment === 'veil-found'
            ? site.z < 0 && site.kind === 3
            : site.z > 0 && site.kind === (moment === 'other-find' ? 1 : 0),
        )!;
      const mark = display.table.project(site);
      for (const kind of ['pointerdown', 'pointerup'])
        ctx.canvas.dispatchEvent(new PointerEvent(kind, { clientX: mark.x, clientY: mark.y }));
      press('ground');
      press('company:0');
      if (moment === 'hunt-return') {
        press(`ruin:1`);
        press(`ruin:0`);
        press('release');
        check(display.bearing.dataset.seal === 'redreach', 'pin lost on release');
        return;
      }
      check(sim.year.journal.length === before, 'inspection sent an order');
      press('expedition');
      const order = sim.year.journal.at(-1)!;
      check(
        order.tick === 16 &&
          order.command.type === 'field' &&
          order.command.ids.length === 3 &&
          order.command.pos?.z === site.z,
        'expedition',
      );
      if (moment === 'veil-found') {
        until(78);
        press('hunt');
        press('use:veil');
        check(
          sim.senses().relics!.items.some((item) => item.id === 'veil' && item.until === 123),
          'Veil effect',
        );
        return;
      }
      until(37);
      if (moment !== 'other-find')
        check(sim.senses().relics!.sites[0].guards.length === 2, 'two guards');
      if (moment === 'watch-guards') return;
      until(80);
      if (moment !== 'other-find')
        check(sim.senses().relics!.sites[0].search?.progress === 12, 'search');
      if (moment === 'watch-search') return;
      if (moment === 'broken-search') {
        key('Digit1');
        display.map.canvas.dispatchEvent(
          new PointerEvent('pointerdown', {
            clientX: display.map.canvas.getBoundingClientRect().left + 18,
            clientY: display.map.canvas.getBoundingClientRect().top + 65,
            button: 2,
          }),
        );
        until(87);
        check(!sim.senses().relics!.sites[0].search, 'broken search');
        return;
      }
      until(88);
      if (moment !== 'other-find')
        check(
          sim
            .senses()
            .relics!.items.some((item) => item.id === 'dusk' && item.holder?.name === 'Bran'),
          'Pharah',
        );
      press('hunt');
      if (moment === 'watch-find') {
        press('bearer');
        press('hunt');
      }
    }, 850);
    return;
  }
  function inspect(point: { x: number; z: number }, lift: number) {
    camera.update(0, ctx.time);
    const mark = display.fieldPoint(point, lift);
    for (const kind of ['pointerdown', 'pointerup'])
      ctx.canvas.dispatchEvent(
        new PointerEvent(kind, { button: 0, clientX: mark.x, clientY: mark.y }),
      );
  }
  if (moment.startsWith('winter-')) {
    yard();
    press('year');
    if (moment === 'winter-store') return;
    press('court:highmere');
    const food = sim.senses().realm.food;
    press('[data-deal="store"]');
    check(
      sim.senses().realm.food === food - 40 && sim.senses().realm.reserve === 60,
      'storage debit',
    );
    press('.fr-release');
    until(961);
    press('year');
    check(
      sim.senses().realm.reserve === 56 &&
        !display.root.querySelector('[data-deal="store"]:not([hidden])')?.closest('dialog[open]'),
      'winter reserve',
    );
    return;
  }
  if (moment === 'deed-refusal') {
    const before = sim.year.journal.length;
    const wood = sim.senses().villages![0];
    map(wood, 0);
    const visible = () => display.field.querySelector('.fr-deed output')?.textContent;
    ctx.canvas.dispatchEvent(
      new PointerEvent('pointerdown', { button: 2, clientX: 720, clientY: 500 }),
    );
    const field = visible();
    map(wood, 2);
    const inset = visible();
    press('march');
    check(
      !!field && field === inset && inset === visible() && before === sim.year.journal.length,
      `field ${field}, inset ${inset}, deed ${visible()}`,
    );
    return;
  }
  key('Digit1');
  if (moment === 'strike-name') {
    press('yard');
    press('raise');
    press('kind:levy');
    for (const index of [0, 1, 2]) {
      press(`captain:${index}`);
      press('add');
    }
    const strike = (detail: number) =>
      display.field
        .querySelector('[data-act^="strike:"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
    strike(1);
    sim.skip(1);
    strike(2);
    const queue = display.field.querySelector('.fr-queue')!;
    check(
      queue.children.length === 2 && !!queue.textContent?.includes('Nessa'),
      `after double strike: ${queue.textContent}`,
    );
    press('add');
    press('first:2');
    sim.skip(1);
    press('first:1', 2);
    check(
      display.field.querySelector('.fr-queue')?.textContent?.startsWith('1. Tove') ?? false,
      'double first',
    );
    press('strike:2');
    press('strike:1', 2);
    check(
      display.field.querySelectorAll('.fr-queue > div').length === 2 &&
        sim.senses().own.length === 9,
      'identical requests',
    );
    press('seal');
    press('seal', 2);
    check(
      sim.senses().own.length === 10 && sim.senses().own.at(-1)?.army === 1,
      'seal visible head',
    );
    return;
  }
  if (moment === 'supply-road') {
    const before = sim.year.journal.length;
    press('help');
    press('close');
    press('shards');
    press('close');
    press('dusk');
    yard();
    inspect(gates.player, 6);
    for (const item of buildings) press(`plan:${item.id}`);
    press('look');
    press('raise');
    for (const troop of baseKinds) press(`kind:${troop}`);
    press('kind:archer');
    press('plan:fletcher');
    press('site:hazelwick');
    press('look');
    check(sim.year.journal.length === before, 'preview sent an order');
    press('march');
    const order = sim.year.journal.at(-1)?.command;
    check(
      order?.type === 'field' && order.ids.length === 3 && order.pos?.x === -41,
      'supply march',
    );
    until(60);
    press('yard');
    press('build');
    press('close');
    press('job');
    press('close');
    map(sim.senses().villages![0], 0);
    camera.reset({ x: -205, z: -60, height: 28, yaw: 0.09 });
    return;
  }
  if (moment === 'controls') {
    const before = sim.year.journal.length;
    key('Slash', true);
    const beyond = Array.from({ length: 90 }, (_, index) => index * 6).find((top) => {
      const point = camera.groundAt(720, top);
      return point && (Math.abs(point.x) > 60 || Math.abs(point.z) > 48);
    });
    if (beyond === undefined) throw Error('Expected distant ground');
    for (const [top, reason] of [
      [-5000, 'Aim at ground inside the valley.'],
      [beyond, 'Stay in the valley.'],
    ] as const) {
      ctx.canvas.dispatchEvent(
        new PointerEvent('pointerdown', { clientX: 720, clientY: top, button: 2 }),
      );
      const reply = display.field.querySelector('.fr-deed output')?.textContent;
      check(
        reply === reason && sim.year.journal.length === before,
        `expected ${reason} got ${reply}`,
      );
    }
    key('Escape');
    check(
      display.root.querySelectorAll('.fr-tab').length === 3 &&
        !!display.root.querySelector('.fr-deed[hidden]'),
      'help lost selection',
    );
    key('Slash', true);
    map(sim.senses().villages![0], 2);
    check(
      sim.year.journal.length === before + 1 && !!display.field.querySelector('.fr-deed[hidden]'),
      'legal march',
    );
    key('Slash', true);
    return;
  }
  key('Digit2', true);
  key('Digit3', true);
  if (['market', 'archer-born', 'fletcher', 'commission'].includes(moment)) {
    const wood = sim.senses().villages![0];
    map(wood, 2);
    until(60);
    check(sim.senses().realm.timber === 40, 'Pella payments');
    press('yard');
    if (moment === 'market') press('plan:market');
    press('build');
    yard();
    if (moment === 'commission') return;
    if (moment === 'market') {
      until(100);
      press('market');
      press('give:food');
      press('get:stone');
      press('give:gold');
      press('get:timber');
      const before = sim.senses().realm;
      press('trade');
      check(
        sim.senses().realm.gold === before.gold - 20 && sim.senses().realm.timber! > before.timber!,
        'exchange',
      );
      return;
    }
    until(85);
    press('raise');
    press('captain:1');
    press('add');
    check(!display.field.querySelector('[data-act="seal"]'), 'early seal');
    check(sim.senses().own.length === 9 && sim.senses().realm.timber === 5, 'unpaid Archers');
    if (moment === 'fletcher') return;
    until(105);
    setTimeout(() => {
      press('seal');
      check(
        sim.senses().own.at(-1)?.kind === 'archer' && sim.senses().realm.timber === 3,
        'Archers raised',
      );
      press('find');
    }, 1200);
    return;
  }
  const farm = fen(sim.senses());
  map(farm, 2);
  until(70);
  camera.reset({ x: -32, z: -37, height: 18, yaw: -0.56 });
  if (moment === 'first-tithe') {
    inspect({ x: farm.x + 2.8, z: farm.z + 2.4 }, 15);
    check(
      !!display.root.querySelector('.fr-deed[data-site="fenacre"]:not([hidden])'),
      'bell missed',
    );
    until(73);
    return;
  }
  map(farm, 0);
  camera.reset({ x: -32, z: -37, height: 18, yaw: -0.56 });
  press('improve');
  check(sim.senses().realm.timber === 0 && sim.senses().realm.stone === 5, 'village price');
  press('raise');
  press('captain:1');
  press('add');
  if (moment === 'lost-request') {
    map({ x: -46, z: 0 }, 2);
    until(190);
    press('list');
    check(!display.field.querySelector('[data-act="seal"]'), 'lost site seal');
    check(
      fen(sim.senses()).owner !== 'player' && sim.senses().own.length === 9,
      'lost levy refused',
    );
    return;
  }
  press('captain:0');
  press('add');
  press('first:1');
  press('captain:2');
  press('add');
  press('strike:2');
  const before = sim.senses().realm;
  press('seal');
  press('seal', 2);
  check(
    sim.senses().own.length === 10 &&
      sim.senses().realm.gold === before.gold - 20 &&
      sim.senses().realm.food === before.food - 10,
    'double seal',
  );
  if (moment === 'full-host') {
    press('add');
    press('add');
    for (const delay of [1300, 2200, 3100])
      setTimeout(() => {
        if (delay === 3100) {
          check(
            sim.senses().own.length === 12 && !display.field.querySelector('[data-act="seal"]'),
            'full host',
          );
          press('muster');
          check(display.field.querySelectorAll('.fr-tab').length === 12, 'find twelve');
          press('list');
        } else press('seal');
      }, delay);
    return;
  }
  press('strike:0');
  if (moment === 'levy-born') {
    press(`recruit:${sim.senses().own.at(-1)!.id}`);
    key('Digit1');
    check(display.root.querySelectorAll('.fr-tab').length === 4, 'captain line');
    key('Escape');
    map(farm, 0);
    press('raise');
    camera.reset({ x: -32, z: -37, height: 18, yaw: -0.56 });
    return;
  }
  press('find');
  map({ x: -46, z: 0 }, 2);
  const order = sim.year.journal.at(-1)?.command;
  check(
    order?.type === 'field' &&
      order.ids.length === 1 &&
      order.ids[0] === sim.senses().own.at(-1)?.id,
    'only the tenth marches',
  );
}
