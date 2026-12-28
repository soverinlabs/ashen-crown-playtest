import { advanceDay, cityClose, dayEnd } from '../../sim/ardea-day';
import { closeHarbor } from '../../sim/harbor-operation';
import { dayNotice, dayAccount } from './day-account';
import { prepareRouteScenery, robbery } from './payroll';
import { prepareHarbor } from '../world/harbor-operation';
import { preparePayroll } from '../world/payroll';
import { introHeading, kitchenCrateHeight, prisonRail } from '../world/seizure';
import { storyTime } from './harbor';
import { browse, type CounterOffer } from './counter';
import { lots, settlements } from '../world/island';
import { aidReason, canClaim, hasClaimSite, trades, workshopOffer } from '../../sim/trades';
import { hasCatch } from '../../sim/market';
import { lastDay } from './lastday';
import { marketOpens } from '../world/handcart';
import { commandReason, localOnly } from '../../sim/authority';
import { wardrobe } from './wardrobe';
import { watch, choices } from './watch';

import { arrivals, shopReachable, places, type Place } from './arrival';
import { movementKey } from '../ride/controls';
import { Vector3 } from 'three/webgpu';
import { keeps, THAW, type Seat } from '../../sim/year';
import { SCALE, type FrontierContext } from '../types';
import { duration, rig, type Point } from './camera';
import { guide, practiceRoom } from './guide';
import { hud } from './hud';
import { allegiance, campaign, fen, ford, near } from './campaign';
import { sound } from './sound';
import { signal } from './signal';
import { audience, ending } from './council';
import { attention, readback } from './muster';
import { gates, nameX, east } from './engrave';
import { deeds } from './deed';
import {
  openings,
  exercise,
  gestures,
  prelude,
  savedOpening,
  reports,
  readReport,
} from './openings';
import { bind, deploy, reportKey, resume, storageFailure, streetPreview, warKey, writeWar } from './journal';
import { stopped, threshold } from './threshold';
import { interrupted, patientTrials, profile, trials, probe } from './trials';

type Army = {
  pick(x: number, y: number): string | null;
  center?(id: string): (Point & { y: number }) | undefined;
};

export function mount(ctx: FrontierContext, hero?: import('../ride').Hero) {
  const { canvas, sim } = ctx;
  let army: Army | undefined;
  ctx.on('army-api', (api) => {
    army = api as Army;
  });
  ctx.emit('army-api-request');
  const film = new Map([
    ['dusk', 3.8],
    ['opening', 7.65],
    ['crossing', 10.7],
    ['descent', 13.4],
  ]);
  const moments = [
    ...trials.keys(),
    ...reports.keys(),
    'title',
    'first-orders',
    'split-orders',
    'ink-orders-in',
    'ink-orders-out',
    ...openings,
    'audience',
    'table',
    'ink-out',
    'ink-in',
    'late',
    'ending',
    'victory',
    'breach',
    'start',
    'command',
    'zoom-high',
    'zoom-low',
    ...film.keys(),
    'claim',
    'riders',
    'ford',
    'withdrawal',
    'rearguard',
    'split',
    'redirect',
    'outnumbered',
    'homeward',
    'ridge',
    'oath-high',
    'oath-table',
    'guard',
    'red-oath',
    'reversal',
    'oath',
    'patrol',
    'proof',
    'bargain',
    'waiting',
    'receipt',
    'revisit',
    'turncoat',
    'torn',
    'stalled',
    'fold',
    'ruling',
  ];
  for (const name of moments) ctx.moment(name, () => play(name));

  function play(requested: string) {
    const trial = requested;
    const evidence = trials.has(trial) ? profile(ctx) : undefined;
    requested = trials.get(trial) ?? requested;
    const moment = reports.get(requested) ?? requested;
    ctx.emit('replace', 'camera');
    ctx.emit('time', 6.4);
    const camera = rig(ctx);
    const audio = sound(ctx);
    const query = new URLSearchParams(location.search);
    const training = query.has('practice') || window.name === 'frontier-practice';
    const title =
      moment === 'title' ||
      prelude.includes(moment) ||
      (!query.has('moment') && !query.has('hold'));
    if (!title)
      deploy(sim, patientTrials.has(trial) ? 'Patient' : 'Fair', moment === 'victory' ? 1310 : 16);
    const chart = ['table', 'ink-out', 'ink-in', 'ink-orders-in', 'ink-orders-out'].includes(
      moment,
    );
    const late = ['late', 'ridge', 'oath-high', 'oath-table', 'red-oath', 'guard'].includes(moment);
    if (late || ['ending', 'victory', 'breach'].includes(moment) || chart) {
      const troops = sim.senses().own;
      const [red, elder, glass, salt, high] = sim.year.seats;
      const third = moment === 'victory' ? salt : moment === 'breach' ? high : glass;
      const fronts = chart ? [red, fen(sim.senses()), elder] : [red, elder, third];
      for (const [army, seat] of fronts.entries()) {
        const ids = troops.filter((unit) => unit.army === army).map((unit) => unit.id);
        const refusal = sim.order({
          type: 'field',
          ids,
          stance: 'hold',
          pos: { x: seat.x, z: seat.z },
        });
        if (refusal) throw new Error(refusal);
      }
      if (moment === 'breach') {
        for (const [place, deal] of [
          ['redreach', 'gift'],
          ['glasscourt', 'pledge'],
        ] as const) {
          const refusal = sim.order({ type: 'court', place, deal });
          if (refusal) throw new Error(refusal);
        }
      }
      const date = moment === 'red-oath' ? 287 : moment === 'guard' ? 124 : 900;
      sim.skip((late ? date : chart ? 62 : THAW) - sim.year.tick);
    }
    if (moment.startsWith('winter-')) sim.skip(950 - sim.year.tick);
    let info = sim.senses();
    let smoke = signal(ctx, fen(info));
    const display = hud(ctx, camera, info);
    const trail = document.createElement('div'),
      locator = document.createElement('div'),
      shoulder = new Vector3(),
      projected = new Vector3();
    let streetPress: { target: Point; until: number } | undefined;
    const heldAtArrest = new Set<string>();
    // Direction held as the cart stops goes straight to foot movement.
    const heldAtCart = new Set<string>();
    if (hero) {
      trail.className = 'fr-trail';
      locator.className = 'fr-queen';
      locator.textContent = 'Veyra';
      locator.hidden = true;
      display.field.append(trail, locator);
      camera.center(true);
      window.addEventListener('keyup', (e) => {
        heldAtCart.delete(e.code);
        heldAtArrest.delete(e.code);
        opening?.turn.key(e.code, false);
        hero.keys.release(e.code);
        if (ctx.wagonPush && (e.code === 'ArrowUp' || e.code === 'KeyW')) {
          // Normal walking buffers taps. A wagon stops the moment its pusher stops.
          hero.keys.clear();
          opening?.wagon.flush();
        }
      });
      const stop = () => {
        heldAtArrest.clear();
        heldAtCart.clear();
        opening?.turn.clear();
        streetPress = undefined;
        if (ctx.wagonPush) opening?.wagon.flush(true);
        hero.stop();
      };
      window.addEventListener('blur', stop);
      document.addEventListener('visibilitychange', stop);
      ctx.on('practice', stop);
    }
    let scene: 'enter' | 'cinema' | 'field' | 'ending' = film.has(moment)
      ? 'cinema'
      : !title
        ? 'field'
        : 'enter';
    let began = 0;
    let previousShot: ReturnType<typeof camera.flight> = 'keep';
    let selected: string[] = [];
    let hovered: string | null = null;
    let ordered = late || chart;
    const arc = campaign();
    let sighting: { id: string; expires: number } | undefined;
    let drag:
      | {
          x: number;
          y: number;
          button: number;
          last: number;
          top: number;
          pan: boolean;
          moved: boolean;
        }
      | undefined;
    let wound: Point | undefined;
    const pullout = ['withdrawal', 'rearguard', 'homeward', 'torn'].includes(moment);
    const speed = sim.speed * (moment === 'claim' ? 0.45 : pullout ? 0.42 : 1);
    const groups = new Map<string, string[]>();
    for (const unit of info.own) {
      const key = String(unit.army + 1);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(unit.id);
    }
    let recalled = '';
    let recalledAt = -Infinity;
    const storage = training
      ? () => sessionStorage
      : trial === 'c10-rejoin' || trial === 'c10-relief'
        ? interrupted()
        : savedOpening(moment);
    let previousSave: string | null = null;
    let paused = false;
    let planning = false;
    const clock = document.createElement('button');
    clock.className = 'fr-reunite fr-planning';
    clock.hidden = true;
    clock.title = 'Pause to give orders. Resume to watch them unfold.';
    display.field.querySelector('.fr-actions')!.before(clock);
    function setPlanning(active: boolean) {
      planning = active;
      clock.textContent = active ? 'Resume · P' : 'Pause to plan · P';
      clock.setAttribute('aria-pressed', String(active));
      if (scene === 'field' && !paused && !court.active()) sim.speed = active ? 0 : speed;
    }
    clock.onclick = () => {
      if (!paused && !court.active() && !clock.hidden) setPlanning(!planning);
    };
    const rendezvous = document.createElement('button');
    rendezvous.className = 'fr-reunite';
    rendezvous.hidden = true;
    clock.after(rendezvous);
    function escortStop() {
      const cargo = sim.year.household?.cargo;
      if (cargo?.job !== 'protector') return;
      return locations.find((site) => site.id === (cargo.stage ? 'north' : 'greycut'));
    }
    rendezvous.onclick = () => {
      const stop = escortStop();
      if (stop && selected.length && scene === 'field' && !court.active() && !paused)
        send(stop, false, 'Protect workers at ' + stop.name);
    };
    let activeSeconds = 0;
    const notice = document.createElement('output');
    notice.className = 'ard-day';
    notice.hidden = true;
    ctx.ui.append(notice);
    let closed = false;
    const account = document.createElement('dialog');
    account.className = 'ard-account';
    account.innerHTML =
      '<strong>The last day in Vera</strong><p></p><button autofocus>Return to title</button>';
    account.oncancel = (e) => e.preventDefault();
    account.querySelector('button')!.onclick = () => location.reload();
    ctx.ui.append(account);
    let introSeconds = 0;
    let raid: ReturnType<typeof robbery> | undefined;
    let activateRoute: ReturnType<typeof prepareRouteScenery> | undefined;
    let opening: ReturnType<typeof lastDay> | undefined;
    let checkpointSave: string | null = null;
    let prepared: ReturnType<typeof lastDay> | undefined;
    let warmStreet: (() => void) | undefined;
    function finishDay() {
      if (account.open) return;
      closed = true;
      hero?.stop();
      sim.speed = 0;
      activeSeconds = dayEnd;
      notice.hidden = true;
      account.querySelector('p')!.textContent = dayAccount(raid?.save(), sim.year.household?.day?.street?.free);
      account.showModal();
      const error = save(true, true);
      if (error) account.querySelector('p')!.append(' ' + error);
    }
    window.addEventListener(
      'keydown',
      (e) => {
        if (!closed || e.ctrlKey || e.metaKey || e.altKey) return;
        if (account.open) {
          e.stopImmediatePropagation();
          return;
        }
        if (document.querySelector('dialog[open]')) return;
        const port = raid?.save().harbor;
        if (raid && (e.code === 'Escape' || e.code === 'KeyM' || (port && movementKey(e.code))))
          return;
        e.stopImmediatePropagation();
        e.preventDefault();
        if (e.repeat) return;
        if (e.code === 'Enter') finishDay();
        else if (e.code === 'KeyM') display.navigate?.toggle.click();
        else if (e.code === 'Escape') {
          hero?.stop();
          stopped(ctx.ui, 0, () => {});
        } else if (movementKey(e.code)) hero?.press(e.code);
      },
      true,
    );
    function street() {
      return (opening ??= prepared ?? createStreet());
    }
    function beginOperation(
      entry: Parameters<typeof robbery>[4],
      saved?: Parameters<typeof robbery>[6],
    ) {
      if (!hero || !opening || raid) return;
      audio.skip();
      sim.speed = 0;
      display.root.classList.remove('ard-film');
      display.show('field');
      display.field.hidden = true;
      opening.retire(saved?.streetElapsed, entry === 'trade');
      raid = robbery(
        ctx,
        hero,
        camera,
        audio.claim,
        entry,
        activateRoute,
        saved,
        () => save(true, true),
        display.navigate,
        finishDay,
        opening.prisoner,
      );
      // The choice transfers custody of the street to the operation.
      if (!saved) checkpointStreet();
    }
    function checkpointStreet() {
      const error = save(true, true);
      if (error) display.message(error, 4);
    }
    let streetReady = false;
    function createStreet() {
      return lastDay(
        ctx,
        display.field,
        checkpointStreet,
        () => {
          const stage = sim.year.household!.day!.stage;
          hero?.face(
            stage === 'home' ? -2.616 : stage === 'follow' || stage === 'choice' ? 1.61 : 0.68,
          );
          streetReady = true;
        },
        (yaw) => hero?.face(yaw),
        beginOperation,
        (held) => {
          if (!hero || !held) return hero?.keys.release('KeyR');
          const stage = sim.year.household?.day?.stage;
          if (
            !raid &&
            !paused &&
            hero.resting() &&
            opening &&
            (stage === 'home' || stage === 'choice' || stage === 'lead')
          ) {
            hero.keys.press('KeyR');
            opening.act(hero.approachCart, hero.face);
          }
        },
        () => hero,
      );
    }
    window.addEventListener('pagehide', () => {
      if (raid) {
        save(true, true);
        return;
      }
      if (scene === 'cinema' && opening?.turn.live && opening.turn.encounter) {
        save(true, true);
        return;
      }
      if (ctx.wagonPush) opening?.wagon.flush(true);
      const day = sim.year.household?.day;
      // Keep the escort and wagon at the point the player left the street.
      if (
        scene === 'field' &&
        opening &&
        day &&
        (day.resolved === undefined ||
          !!day.shipment ||
          sim.year.household?.cargo?.job === 'protector' ||
          sim.year.tick - day.resolved <= 24)
      )
        save(true, true);
    });
    function save(replace: boolean, checkpoint = false) {
      if (training) return 'Practice does not change your saved campaign.';
      try {
        if (!replace) {
          previousSave = storage().getItem(warKey);
          if (previousSave !== null) return 'Replace your saved campaign?';
        }
        writeWar(
          storage(),
          sim.year,
          {
            selected,
            groups: [...groups],
            assigned: [...assigned],
            ordered,
            lesson: arc.save(),
            unpaid: deed.unpaid(),
            calendar: deed.calendar(),
            journey: hero?.save(),
            streetTurn: scene === 'cinema' ? opening?.snapshot(introSeconds) : undefined,
            activeSeconds: opening ? activeSeconds : undefined,
            operation: raid && { ...raid.save(), streetElapsed: opening?.streetElapsed() },
          },
          checkpoint ? checkpointSave : previousSave,
        );
        if (checkpoint) {
          checkpointSave = storage().getItem(warKey);
          return '';
        }
        sim.speed = 0;
        location.assign(location.pathname + (streetPreview ? '?street=1' : ''));
        return 'War saved.';
      } catch (error) {
        return error instanceof DOMException ? storageFailure : (error as Error).message;
      }
    }
    const deed = deeds(ctx, display.field, {
      save,
      search: arc.search,
      quiet: arc.quiet,
      toggle: arc.toggle,
      table: () => camera.table(),
      company: (army) =>
        select(info.own.filter((unit) => unit.army === army).map((unit) => unit.id)),
      surveyed: arc.surveyed,
      focus: (point) => camera.focus(point),
      explore: camera.explore,
      march: (point) => send(point),
      visit,
      refresh: () => {
        info = sim.senses();
        refresh();
      },
      born: (id, army) => {
        const line = groups.get(String(army + 1));
        if (line && !assigned.has(String(army + 1))) line.push(id);
      },
      find: (id) => {
        select([id]);
        const unit = info.own.find((unit) => unit.id === id);
        if (unit && arc.search.active()) camera.explore(unit);
        else follow();
      },
      selected: () => selected,
      muster() {
        select(info.own.map((unit) => unit.id));
        camera.frameHost(info.own);
      },
    });
    const assigned = new Set<string>();
    let journalLength = 0;
    function readOrders() {
      journalLength = sim.year.journal.length;
      if (arc.read(info, sim.year)) {
        ordered = true;
      }
    }
    const coach = guide(display.field, training, visit);
    const gearButton =
      hero &&
      wardrobe(
        coach.practice,
        hero.gear,
        ctx,
        () => {
          hero.stop();
          camera.stop();
        },
        hero.stamina,
        {
          Missions: () => {
            select([]);
            camera.center();
            ledger.close();
          },
          Journal: () => {
            select([]);
            camera.center();
            ledger.open();
          },
          Controls: () => deed.help(),
          Orders: () => document.querySelector<HTMLButtonElement>('.dispatch-open')?.click(),
          Command: () => plan(keeps.player, 'Ardea'),
          Campaign: () => deed.open('year'),
        },
        save,
        () => {
          const at = opening?.recall();
          if (!at) return;
          select([]);
          if (!camera.followingQueen()) camera.center();
          ledger.close();
          travel = streetPin = ctx.toSim(at);
          display.message('Follow the gold marker · Esc to clear', 3);
        },
      );
    if (hero && !training && sim.year.household) {
      const goal = display.field.querySelector<HTMLButtonElement>('.fr-goal')!;
      goal.click();
      goal.hidden = true;
    }
    const refresh = () => {
      readOrders();
      const stop = selected.length ? escortStop() : undefined;
      rendezvous.hidden = !stop;
      if (stop && rendezvous.textContent !== 'Send to ' + stop.name)
        rendezvous.textContent = 'Send to ' + stop.name;
      for (const unit of info.own) {
        if (!unit.house) continue;
        const key = String(unit.army + 1);
        if (assigned.has(key)) continue;
        const members = groups.get(key) ?? [];
        if (!members.includes(unit.id)) members.push(unit.id);
        groups.set(key, members);
      }
      display.refresh(info, selected, arc, ordered);
      deed.render(info);
      coach.update(
        info,
        selected,
        () => select(info.own.filter((u) => u.army === info.own[0]?.army).map((u) => u.id)),
        (point) => send(point),
        () => (selected.length ? follow(true) : camera.focus(fen(info))),
        sim.year.breakfast === 'waiting',
        sim.year.household?.holdIron,
        !!sim.year.household?.localStart && !sim.year.household.atWar,
        sim.year.household?.fed.some(Boolean),
      );
    };
    const court = audience(
      ctx,
      display.root,
      () => {
        info = sim.senses();
        refresh();
        if (scene === 'field') sim.speed = planning ? 0 : speed;
      },
      (seat) => {
        const refusal = send(seat);
        if (!refusal) camera.focus(seat);
        return refusal ?? null;
      },
      () => selected.length,
      () => {
        const unit = info.own.find((unit) => selected.includes(unit.id)) ?? info.own[0];
        if (unit) camera.focus(unit);
        display.message('Select troops, then right-click the marker to move', 5);
      },
      () => arc.resume(info),
    );
    function counter(suggest = false, includeBusy = false) {
      const h = sim.year.household;
      if (
        !sim.year.openCampaign ||
        !h?.localStart ||
        (!includeBusy && (h.cargo || h.mission)) ||
        h.atWar ||
        sim.year.winner ||
        training ||
        camera.surveying() ||
        camera.wide() ||
        !camera.followingQueen()
      )
        return;
      const p = ctx.commander.position;
      let best = suggest ? 75 * 75 : 3 * 3,
        nearest;
      const r = sim.year.realms.player;
      for (const door of ctx.terrain.island?.workshops ?? []) {
        const d = (door.x - p.x) ** 2 + (door.z - p.z) ** 2;
        if (d < best) {
          if (!suggest && !shopReachable(ctx, door)) continue;
          if (suggest) {
            const offer = workshopOffer(door.id);
            if (!offer || h.workshops?.includes(door.id)) continue;
            // At the storefront, the player can ask where to get missing supplies.
            const stock = (r[offer.item] ?? 0) + offer.count;
            if (
              (r.gold < offer.cost && !canClaim(door.id, h.aidFrom)) ||
              (stock < 0 && d > 8 * 8) ||
              stock > 500 ||
              r.gold - offer.cost > 500 ||
              (offer.item === 'food' && hasCatch(sim.year) && stock < 6)
            )
              continue;
          }
          best = d;
          nearest = door;
        }
      }
      return nearest;
    }
    function browseWorkshop(id: number) {
      const offer = workshopOffer(id);
      if (!offer) return;
      const h = sim.year.household;
      if (h?.workshops?.includes(id)) {
        if (counter()?.id !== id || (!h.claimed?.includes(id) && h.aidFrom !== id)) return;
        if (h.aidFrom === id) travel = aidPin = markFood(id, h.workshops);
        else if (h.claimed?.includes(id))
          travel = ctx.toSim(opening?.returnPoint() ?? { x: -258, z: 3 });
        if (travel) display.message('Follow the gold marker · Esc to clear', 3);
        return;
      }
      const { count, item, cost } = offer;
      const from = sim.year.household?.aidFrom;
      const { gold } = sim.year.realms.player;
      const held = sim.year.realms.player[item] ?? 0;
      const reserve = count < 0 && item === 'food' && hasCatch(sim.year) ? 6 : 0;
      const short = held + count < reserve;
      const claim = canClaim(id, from);
      const last = claim && from !== undefined && !hasClaimSite(from, h?.workshops, id);
      const full = held + count > 500;
      const reason = last
        ? 'Last place to collect your food'
        : full || gold - cost > 500
          ? 'Make room in your chest first'
          : short
            ? `Need ${reserve - count - held} more ${item}` +
              (reserve ? ' · Keep 6 for the crew' : '')
            : gold < cost
              ? `Need ${cost - gold} more gold`
              : undefined;
      const options: CounterOffer[] = [
        {
          disabled: !!reason,
          detail: reason,
          label:
            (count > 0 ? 'Buy ' : 'Sell ') +
            Math.abs(count) +
            ' ' +
            item +
            ' for ' +
            Math.abs(cost) +
            ' gold',
          confirm: () => trade(id, 'workshop'),
        },
      ];
      if (short) {
        const supplier = findWorkshop(h?.workshops ?? [], (other) => {
          const supply = workshopOffer(other);
          return supply?.item === item && supply.count > 0;
        });
        if (supplier) {
          const supply = workshopOffer(supplier.id)!;
          options.unshift({
            label: 'Mark ' + supply.name.toLowerCase(),
            detail: supply.count + ' ' + item + ' for ' + supply.cost + ' gold',
            confirm: () => {
              const door = counter();
              if (door?.id !== id) return;
              supplyTrip = { item, buyer: id, point: ctx.toSim(door) };
              travel = supplier.point;
              display.message('Follow the gold marker · Esc to clear', 3);
            },
          });
        }
      }
      if (count < 0 && from === undefined && hasClaimSite(id, h?.workshops))
        options.push({
          label: aidReason(id),
          disabled: short,
          detail:
            `Give ${-count} ${item} · Collect 4 food elsewhere` +
            (!h?.aided?.length && sim.year.realms.player.word < 10 ? ' · Earn trust' : ''),
          confirm: () => trade(id, 'aid'),
        });
      if (claim)
        options.unshift({
          disabled: full,
          detail: full ? 'Make room in your chest first' : undefined,
          label: 'Collect 4 food free for helping',
          confirm: () => trade(id, 'claim'),
        });
      const door = counter();
      const panel = browse(offer.name, gold, options, `Carrying ${held} ${item}`);
      if (panel && door?.id === id) {
        ctx.customerAt = door;
        panel.addEventListener(
          'close',
          () => {
            if (ctx.customerAt === door) ctx.customerAt = undefined;
          },
          { once: true },
        );
      }
    }
    function trade(id: number, kind: 'workshop' | 'aid' | 'claim'): void {
      const door = counter();
      if (
        !hero?.resting() ||
        paused ||
        selected.length ||
        display.table.active() ||
        ledger.reading() ||
        door?.id !== id ||
        sim.year.household?.workshops?.includes(id)
      )
        return;
      const error = sim.order({ type: 'household', action: `${kind}-${id}` });
      if (error) return display.message(error, 3);
      if (kind === 'aid' || supplyTrip?.buyer === id) supplyTrip = undefined;
      const purchased = workshopOffer(id);
      if (supplyTrip && purchased?.item === supplyTrip.item && purchased.count > 0) {
        travel = supplyTrip.point;
        display.message('Supplies ready · Follow the gold marker back', 4);
        supplyTrip = undefined;
      }
      ctx.handling = {
        action: 'workshop',
        start: ctx.time,
        workshop: { id, x: door.x, z: door.z, kind },
      };
      if (sim.year.household?.day && !training) {
        const failure = save(true, true);
        if (failure) display.message(failure, 4);
      }
      info = sim.senses();
      refresh();
    }
    function canVisit() {
      return !localOnly(sim.year);
    }
    function visit(seat: Seat) {
      if (!canVisit()) return;
      arc.search.release();
      deed.close();
      arc.choose(seat);
      camera.stop();
      sim.speed = 0;
      court.open(seat);
    }
    let reserve: string[] = [];
    let host: string[] = [];
    function select(ids: string[], extend = false, preserve = false, casualty = false) {
      if (!casualty) deed.close();
      if (!casualty) display.clearLosses();
      if (!preserve) host = [];
      reserve = [];
      camera.unfollow();
      const next = new Set(extend ? selected : []);
      for (const id of ids) {
        if (extend && ids.length === 1 && next.has(id)) next.delete(id);
        else next.add(id);
      }
      const picked = info.own.filter((unit) => next.has(unit.id));
      selected = picked
        .filter((unit) => !commandReason(sim.year, unit.army))
        .map((unit) => unit.id);
      if (picked.length && !selected.length)
        display.message(commandReason(sim.year, picked[0].army)!, 5);
      if (!ordered && selected.length) display.message('', 0);
      clock.hidden = !sim.year.household?.day || !selected.length;
      if (clock.hidden && planning) setPlanning(false);
      if (!clock.hidden && !clock.textContent) setPlanning(false);
      ctx.emit('select', selected);
      refresh();
    }

    function change(mode: typeof scene) {
      streetPress = undefined;
      if (scene === 'enter' && (mode === 'cinema' || mode === 'field') && !sim.year.tick) {
        deploy(sim, training ? 'Patient' : pace(), marketOpens, !training);
        if (title && !training && hero && mode === 'cinema' && sim.year.openCampaign) {
          const error = sim.order({ type: 'household', action: 'day-begin' });
          if (error) throw Error(error);
          street();
        }
        info = sim.senses();
        refresh();
      }
      hero?.stop();
      hero?.show(mode === 'field' || mode === 'cinema', training, mode === 'cinema');
      if (hero && mode === 'field') camera.center(true);
      scene = mode;
      began = ctx.time;
      sim.speed = scene === 'field' && !paused ? speed : 0;
      camera.stop();
      display.root.classList.toggle('ard-film', !!opening && mode === 'cinema');
      display.show(mode);
      if (mode === 'enter') audio.prelude();
      if (mode === 'ending') {
        release();
        audio.skip();
        audio.finale(info.winner === 'player');
        select([]);
        wound = ending(
          display.root,
          sim.year,
          display.table.paper,
          hero
            ? () => {
                change('field');
                sim.speed = 0;
                display.message('Campaign over. Explore Ardea and Nysa. Press R for results.', 8);
              }
            : undefined,
        );
        setTimeout(() => {
          try {
            const archive = storage();
            if (training) return;
            if (title || moment === 'start' || !archive.getItem(reportKey))
              archive.setItem(reportKey, bind(sim.year));
          } catch {
            display.root
              .querySelector('.fr-ending article')
              ?.insertAdjacentHTML('beforeend', '<p>Cannot keep this report in local storage.</p>');
          }
        }, 0);
        if (wound && sim.year.end === 'keep') {
          smoke(true, 10);
          smoke = signal(ctx, { x: wound.x - Math.sign(wound.x) * 5, z: wound.z }, 9);
        }
        camera.horizon(0, wound);
        return;
      }
      if (mode === 'field') {
        audio.skip();
        ctx.emit('time', 6.4);
      }
      if (mode === 'field') camera.update(0, ctx.time);
      else if (mode === 'enter') camera.horizon(0);
      else camera.flight(0);
    }
    const pace = title
      ? threshold(
          display.root,
          (saved) => {
            const settings = saved.settings!;
            resume(sim, saved.year);
            activeSeconds = settings.activeSeconds ?? 0;
            if (settings.journey) hero?.restore(settings.journey);
            info = sim.senses();
            groups.clear();
            for (const [key, ids] of settings.groups) groups.set(key, ids);
            for (const key of settings.assigned) assigned.add(key);
            ordered = settings.ordered;
            arc.restore(info, settings.lesson);
            arc.seen(sim.year);
            deed.restore(settings.unpaid, info);
            deed.bookmark(info, settings.calendar);
            display.harvest.resume();
            if (sim.year.household?.day) {
              checkpointSave = storage().getItem(warKey);
              street();
              if (settings.operation && hero && settings.journey) {
                change('field');
                beginOperation(settings.operation.state.entry, settings.operation);
                return;
              }
              if (sim.year.household.day.stage === 'choice' && !sim.year.household.day.arrestSeen) {
                if (settings.streetTurn && opening)
                  introSeconds = opening.resumeIntro(settings.streetTurn);
                change('cinema');
                return;
              }
            }
            paused = true;
            change('field');
            select(settings.selected);
            const living = info.own.filter((unit) => selected.includes(unit.id));
            if (hero) camera.center(true);
            else if (!living.length) camera.returnHome();
            else if (
              arc.search.active() &&
              Math.abs(living[0].z) > 30 &&
              living.every((unit) => near(unit, living[0]) < 5)
            )
              camera.explore(living[0]);
            else camera.frameHost(living);
            stopped(display.field, settings.unpaid.length, () => {
              paused = false;
              sim.speed = speed;
            });
          },
          (year) => {
            scene = 'ending';
            display.show('ending');
            audio.skip();
            wound = ending(display.root, year, display.table.paper);
            display.root.querySelector<HTMLButtonElement>('.fr-ending .fr-return')!.click();
          },
          storage,
          (existing) => {
            checkpointSave = existing;
            change('cinema');
          },
          () => {
            if (!hero || training || prepared) return;
            prepared = createStreet();
            warmStreet = prepared.prepare();
            hero.prepareStages(preparePayroll(ctx), prepareHarbor(ctx));
            activateRoute = prepareRouteScenery(ctx);
          },
        )
      : () => 'Fair' as const;
    if (training) {
      coach.practice.onclick = () => location.reload();
    } else {
      const open = practiceRoom(ctx, (held) => {
        camera.stop();
        if (held) {
          audio.suspend();
          audio.skip();
        } else audio.resume();
      });
      coach.practice.onclick = open;
      const button = document.createElement('button');
      button.textContent = 'Guided practice';
      button.className = 'fr-drill';
      button.onclick = open;
      display.enter.after(button);
      window.addEventListener('keydown', (event) => {
        if (event.code !== 'F1' || event.repeat || display.root.querySelector('.fr-brief[open]'))
          return;
        event.preventDefault();
        open();
      });
    }
    if (!title) display.enter.onclick = () => change('cinema');
    display.controls.highlight = hover;
    display.controls.host = () => {
      const survivors = host.filter((id) => info.own.some((unit) => unit.id === id));
      return survivors.some((id) => !selected.includes(id)) ? survivors.length : 0;
    };
    display.controls.wing = (ids) => {
      if (!host.length) host = [...selected];
      select(ids, false, true);
    };
    display.controls.reunite = () => select(host);
    display.controls.find = () => {
      const units = info.own.filter((unit) => selected.includes(unit.id));
      if (!units.length) return;
      camera.frameHost(units);
    };
    display.controls.repeat = (signature) => {
      if (scene !== 'field' || court.active()) return;
      const live = sim.senses();
      const waiting = readback(
        live,
        live.own.filter((unit) => selected.includes(unit.id)),
      );
      if (!waiting || waiting.signature !== signature) return;
      const error = sim.order({ type: 'field', ids: waiting.ids, stance: waiting.stance });
      display.reply(error ?? '');
      info = sim.senses();
      refresh();
      if (error) return;
      const lead = info.own.find((unit) => unit.id === waiting.lead.id);
      if (!lead || lead.pending?.length) return;
      if (lead.stance === 'back' && waiting.ids.length === 1) display.map.track(lead);
      audio.order(waiting.stance === 'press');
    };
    display.controls.isolate = (id) => {
      if (!host.length) host = [...selected];
      const others = selected.filter((item) => item !== id);
      select([id], false, true);
      reserve = others;
      if (info.own.find((unit) => unit.id === id)?.house) follow();
      refresh();
    };
    display.controls.remainder = () =>
      reserve.filter((id) => info.own.some((unit) => unit.id === id)).length;
    display.controls.restore = () => {
      select(reserve, false, true);
    };
    display.controls.track = () => {
      const unit = info.own.find((unit) => unit.id === selected[0]);
      if (unit?.stance === 'back' && near(unit, ford) < 9) camera.turnTo(2.24);
      follow(true);
    };
    display.controls.regroup = () => {
      if (scene === 'field' && !court.active() && hero && selected.length)
        send(ctx.toSim(ctx.commander.position), false, 'Regroup at Veyra');
    };
    display.controls.command = (stance) => {
      if (scene === 'field' && selected.length > 1 && stance === 'hold' && !court.active()) {
        const guards = info.own.filter((u) => selected.includes(u.id));
        if (guards.some((u) => !u.guard) || attention(guards)) return;
        // A hold without a target stops each guard on their own ground.
        const error = sim.order({ type: 'field', ids: [...selected], stance });
        display.reply(error ?? '');
        if (error) return;
        info = sim.senses();
        display.controls.ordered(
          info.own.filter((u) => selected.includes(u.id)),
          'Hold here',
        );
        refresh();
        display.cancelRoute();
        audio.order(false);
        return display.message('', 0);
      }
      if (scene !== 'field' || selected.length !== 1 || court.active()) return;
      const here = info.own.find((unit) => unit.id === selected[0]);
      if (!here) return;
      const refusal = sim.order({
        type: 'field',
        ids: [...selected],
        stance,
        ...(stance === 'hold' && { pos: { x: here.x, z: here.z } }),
      });
      display.reply(refusal ?? '');
      if (refusal) return display.message('', 0);
      info = sim.senses();
      refresh();
      const unit = info.own.find((item) => item.id === selected[0]);
      if (!unit) return;
      display.cancelRoute();
      if (stance === 'back' && !unit.repeat) display.map.track(unit);
      if (attention([unit])) return display.message('', 0);
      audio.order(false);
      display.message('', 0);
    };
    display.sighting.onclick = () => {
      const rider = info.foes.find((foe) => foe.id === sighting?.id);
      if (rider) camera.watch(rider, ford);
      sighting = undefined;
      display.sighting.hidden = true;
    };
    canvas.oncontextmenu = display.map.canvas.oncontextmenu = (event) => event.preventDefault();
    function underInk(left: number, top: number) {
      if (!display.table.active()) return;
      const point = display.table.locate(left, top);
      const gate = Object.values(gates).find((site) => near(site, point) < 3.8);
      return gate ?? (display.table.written(point) ? point : undefined);
    }
    canvas.onwheel = display.bearing.onwheel = (event) => {
      if (scene === 'field') {
        camera.zoom(event, underInk(event.clientX, event.clientY));
      }
    };
    function send(point: Point | null, attack = false, label = '') {
      function refuse(reason: string) {
        if (deed.active()) deed.refuse(reason);
        else if (selected.length) {
          display.message('', 0);
          display.reply(reason);
        } else display.message(reason);
        return reason;
      }
      if (!selected.length) return refuse('Select a blue flag first.');
      if (!point) return refuse('Aim at ground inside the valley.');
      const gate =
        near(point, gates.enemy) < 3.8
          ? 'enemy'
          : near(point, gates.player) < 3.8
            ? 'player'
            : undefined;
      if (gate && !label) point = keeps[gate];
      const site = [...(info.villages ?? []), ...info.seats, keeps.enemy, ford].find(
        (site) => near(site, point) < 2.2,
      );
      const { x, z } = attack || label ? point : (site ?? point);
      attack ||= !label && (site === keeps.enemy || site === ford);
      const error = sim.order({
        type: 'field',
        ids: [...selected],
        stance: attack ? 'press' : 'hold',
        pos: { x, z },
      });
      if (error) return refuse(error);
      display.reply('');
      const first = !ordered;
      deed.close();
      info = sim.senses();
      const moved = info.own.filter((unit) => selected.includes(unit.id));
      if (moved.every((u) => u.guard))
        display.controls.ordered(moved, label || (attack ? 'Attack' : 'Move and hold'));
      refresh();
      display.cancelRoute();
      const waiting = attention(info.own.filter((unit) => selected.includes(unit.id)));
      if (waiting && (waiting.repeat || waiting.caution === -1)) return display.message('', 0);
      audio.order(attack);
      display.order(gate && !label ? gates[gate] : { x, z }, selected, attack);
      display.message(
        first && !arc.search.active() ? 'Hold Space to follow the march' : '',
        first ? 4 : 0,
      );
    }
    display.bearing.onclick = () => {
      if (arc.search.active() && !info.relics?.crown) {
        deed.open('hunt');
        return camera.explore(display.goal());
      }
      const seat = info.seats.find((item) => item === display.goal());
      if (seat) visit(seat);
      else {
        const village = info.villages!.find((site) => site === display.goal());
        if (village) inspect(village.id);
        camera.focus(display.goal());
      }
    };
    display.bearing.oncontextmenu = (event) => {
      event.preventDefault();
      if (display.bearing.disabled) return;
      send(display.goal(), event.altKey || display.goal() === ford);
    };
    display.map.canvas.onpointermove = (event) => {
      const court = display.map.flagAt(display.map.locate(event), info.seats);
      const title = court
        ? `${court.name} · ${allegiance(court)} · Click for talks. Right-click to march.`
        : 'Click to look here. Right-click to send selected regiments.';
      if (display.map.canvas.title !== title) display.map.canvas.title = title;
    };
    display.map.canvas.onpointerdown = (event) => {
      const point = display.map.locate(event);
      if (ruinAt(point, event.button, event.altKey)) return;
      const court = display.map.flagAt(point, info.seats);
      if (court && event.button === 0) return visit(court);
      if (court && event.button === 2) return send(court, event.altKey);
      if (event.button === 0) {
        const village = info.villages!.find((site) => near(site, point) < 3);
        if (village) inspect(village.id);
        else if (near(point, keeps.player) < 4) inspect('keep');
        camera.focus(village ?? point);
      }
      if (event.button === 2) {
        const foe = info.foes.find((unit) => near(unit, point) < 2.4);
        send(foe ?? point, !!foe || event.altKey);
      }
    };
    function ruinAt(point: Point, button: number, press = false) {
      if (button !== 0 && button !== 2) return false;
      const index = arc.search.at(info, point, display.table.active());
      if (index < 0) return false;
      if (button === 2 && index === arc.search.index() && arc.search.bearing(info)?.blocked) {
        display.message('Trail lost · Look for a sighting first.');
        return true;
      }
      arc.search.choose(info, index);
      refresh();
      if (button === 2) send(info.relics!.sites[index], press);
      else deed.open('hunt');
      return true;
    }
    function pick(left: number, top: number) {
      if (display.table.active()) {
        const piece = display.table.pick(left, top);
        if (piece || display.table.written(display.table.locate(left, top))) return piece;
      }
      const visible = [...info.own, ...info.foes];
      if (army) {
        const hit = army.pick(left, top);
        return hit && !display.table.position(hit) && visible.some((unit) => unit.id === hit)
          ? hit
          : null;
      }
      let best = Infinity;
      let found: string | null = null;
      for (const unit of sim.year.units) {
        if (!visible.some((item) => item.id === unit.id)) continue;
        const pin = display.project(sim.at(unit));
        if (pin.depth < 1) continue;
        const size = Math.min(1.55, Math.max(0.43, 64 / pin.depth));
        const offset = size * 14;
        const distance = Math.min(
          Math.hypot(pin.x - left, pin.y - top),
          Math.hypot(pin.x + offset - left, pin.y - offset * 3.35 - top),
        );
        if (distance < Math.max(13, size * 22) && distance < best) {
          found = unit.id;
          best = distance;
        }
      }
      return found;
    }
    let travel: Point | undefined;
    let streetPin: Point | undefined;
    let aidPin: Point | undefined;
    let lastAid: number | undefined;
    let lastSales = 0;
    let supplyTrip: { item: string; buyer: number; point: Point } | undefined;
    function markFood(from: number, used: number[]) {
      return findWorkshop(used, (id) => canClaim(id, from))?.point;
    }
    function findWorkshop(used: number[], accepts: (id: number) => boolean) {
      const field = ctx.terrain.island;
      if (!field) return;
      const p = ctx.commander.position;
      const distance = (site: (typeof settlements)[number]) =>
        Math.hypot(site.x - p.x, site.z - p.z);
      for (const site of [...settlements].sort((a, b) => distance(a) - distance(b))) {
        const eligible = (trade: number) => {
          const id = site.id * trades.length + trade;
          return accepts(id) && !used.includes(id);
        };
        if (!trades.some((_, i) => eligible(i))) continue;
        const door = lots(field, site, ctx.terrain.heightAt).find(
          (b) => b.trade !== undefined && eligible(b.trade),
        );
        if (door?.trade === undefined) continue;
        return {
          id: site.id * trades.length + door.trade,
          point: ctx.toSim({
            x: door.u + Math.sin(door.yaw) * 5 * door.size,
            z: door.v + Math.cos(door.yaw) * 5 * door.size,
          }),
        };
      }
    }
    const islandView = () =>
      ctx.terrain.island &&
      !selected.length &&
      (camera.surveying() || (camera.followingQueen() && camera.wide()));
    canvas.onpointerdown = (event) => {
      if (scene !== 'field') return;
      event.preventDefault();
      const { clientX: left, clientY: top, button } = event;
      if (button === 2) {
        if (islandView()) {
          const point = camera.groundAt(left, top);
          if (!point) return;
          const ground = ctx.toWorld(point);
          if (ground.y <= 0) return display.message('Mark a place on land.');
          supplyTrip = undefined;
          travel = point;
          return;
        }
        if (display.table.active() && ruinAt(display.table.locate(left, top), button, event.altKey))
          return;
        const hit = pick(left, top);
        const foe = info.foes.find((unit) => unit.id === hit);
        const seat = !hit ? seatAt(left, top) : undefined;
        const holding = !hit && !seat ? holdingAt(left, top) : undefined;
        const ground = underInk(left, top) ?? camera.groundAt(left, top);
        return send(foe ?? seat ?? holding ?? ground, !!foe || event.altKey);
      }
      if (event.isTrusted) canvas.setPointerCapture(event.pointerId);
      drag = {
        x: left,
        y: top,
        button,
        last: left,
        top,
        moved: false,
        pan: button === 0 && !event.shiftKey && !display.table.active() && !pick(left, top),
      };
    };
    const locations = places(info);
    if (!training && ctx.shops) locations.push(...ctx.shops);
    const guardSite = locations.find((site) => site.kind === 'guards')!;
    const approach = arrivals(locations, (site) => shopReachable(ctx, ctx.toWorld(site)));
    function issue(choice: ReturnType<typeof choices>[number]) {
      if (
        choice.key !== 'K' &&
        (!nearby ||
          !hero?.resting() ||
          (choice.key &&
            !choices(sim.year, nearby.id, nearby.army).some(
              (c) =>
                c.label === choice.label &&
                (c.order.type !== 'household' ||
                  (choice.order.type === 'household' && c.order.action === choice.order.action)),
            )) ||
          (!choice.key && nearby.id !== 'fish'))
      )
        return;
      if (choice.order.type === 'household' && choice.order.action === 'cart-lift' && hero) {
        if (ctx.commander.mounted)
          return ledger.notice('Dismount beside the cart first.', sim.year.tick);
        return hero.approachCart((ok) => {
          if (!ok) return ledger.notice('Move closer to the handles.', sim.year.tick);
          complete(choice);
        });
      }
      if (
        nearby?.kind === 'shop' &&
        choice.order.type === 'household' &&
        choice.order.action.startsWith('trade-')
      ) {
        const site = nearby.id;
        const offers = choices(sim.year, site).filter(
          (c) => c.order.type === 'household' && c.order.action.startsWith('trade-'),
        );
        return browse(
          nearby.name,
          sim.year.realms.player.gold,
          offers
            .sort((a, b) => Number(b.key === choice.key) - Number(a.key === choice.key))
            .map((c) => ({
              label: c.label,
              confirm: () => {
                if (
                  nearby?.id === site &&
                  hero?.resting() &&
                  !paused &&
                  choices(sim.year, site).some((x) => x.label === c.label && x.key === c.key)
                )
                  complete(c);
              },
            })),
        );
      }
      complete(choice);
    }
    function complete(choice: ReturnType<typeof choices>[number]) {
      const refusal = sim.order(choice.order);
      if (!refusal && choice.order.type === 'household') {
        const action = choice.order.action;
        if (
          /^(cart-(pay|lift|proof|steal)|trade-|cover$|deliver$|invest$|partner$|fund$|send$)/.test(
            action,
          )
        )
          ctx.handling = { action: action === 'cover' ? 'deliver' : action, start: ctx.time };
        if (action === 'first' || action === 'second' || action === 'pledge') {
          for (const unit of sim.year.units) {
            if (
              unit.side !== 'player' ||
              !unit.guard ||
              !sim.year.household!.fed[unit.army] ||
              (action !== 'pledge' && unit.army !== Number(action === 'second'))
            )
              continue;
            sim.order({
              type: 'field',
              ids: [unit.id],
              stance: 'hold',
              pos: { x: -47 + (unit.x + 50.6) * 0.5, z: unit.army * 0.65 + unit.z },
            });
          }
          info = sim.senses();
          refresh();
          if (sim.year.household?.day && !training) {
            const error = save(true, true);
            if (error) display.message(error, 4);
          }
          return plan(ctx.toSim(ctx.commander.position), 'Guards hired');
        }
        const mill = info.villages!.find((v) => v.id === 'fenacre')!;
        if (action === 'send' || action === 'fund') {
          const error = sim.order({
            type: 'field',
            ids: sim.year.household!.delivery!.ids,
            stance: 'hold',
            pos: { x: mill.x, z: mill.z },
          });
          info = sim.senses();
          refresh();
          if (error) return display.message(error + ' Send the guards to Nysa manually.', 6);
          return display.message('Guards sent to Nysa. You can travel while they work.', 5);
        }
        if (['secure', 'intercept', 'access'].includes(action))
          return plan(mill, 'Station troops here. Ride to North Bridge');
      }
      if (
        !refusal &&
        sim.year.household?.day &&
        !training &&
        choice.order.type === 'household' &&
        (choice.order.action.startsWith('trade-') ||
          ['protector', 'deliver', 'cancel'].includes(choice.order.action))
      ) {
        const error = save(true, true);
        if (error) display.message(error, 4);
      }
      info = sim.senses();
      refresh();
      if (refusal) ledger.notice(refusal, sim.year.tick);
      return;
    }
    const ledger = watch(
      display.field,
      issue,
      enterPlace,
      () =>
        plan(
          info.villages!.find((v) => v.id === 'fenacre')!,
          'Send a squad to Nysa',
        ),
      () => deed.open('shards'),
      () => plan(keeps.player, 'Defend Ardea Keep'),
      () => deed.open('year'),
      browseWorkshop,
      () => {
        const stop = escortStop();
        if (!stop) return;
        plan(stop, 'Escort to ' + stop.name);
        if (selected.length) setPlanning(true);
      },
    );

    let nearby: Place | undefined;
    let inspected = '';
    function doorstep() {
      if (
        !hero?.resting() ||
        ctx.commander.mounted ||
        ctx.wagonPush ||
        !sim.year.household ||
        sim.year.winner ||
        training ||
        camera.wide() ||
        !camera.followingQueen() ||
        ledger.reading() ||
        nearby?.kind === 'shop' ||
        nearby?.id === 'guards'
      )
        return;
      const target = opening?.target();
      if (target && near(ctx.commander.position, ctx.toWorld(target)) <= 2.35) return;
      const { x, z } = ctx.commander.position;
      return ctx.terrain.island?.nearestDoor(x, z);
    }
    function plan(point: Point, name: string) {
      if (sim.year.breakfast === 'waiting' && !sim.year.household?.fed.some(Boolean))
        return display.message('Talk to the guards by the market to hire them.');
      const ready = info.own.filter((u) => !commandReason(sim.year, u.army));
      if (!ready.length)
        return display.message(
          'No troops available. Hire guards near the market or train more at Ardea.',
        );
      const lead = ready.reduce((a, b) => (near(a, point) < near(b, point) ? a : b));
      const units = info.own.filter((u) => u.army === lead.army);
      select(units.map((u) => u.id));
      camera.frameHost(units, point);
      display.message(name + ' · Right‑click to send troops · C to return', 7);
    }
    function enterPlace(site: Place) {
      hero?.stop();
      const { kind, id, name } = site;
      if (kind === 'court') return visit(info.seats.find((s) => s.id === id)!);
      if (kind === 'home') return inspect('keep');
      if (kind === 'ruin') {
        arc.search.choose(info, Number(id));
        refresh();
        return deed.open('hunt');
      }
      if (kind === 'village') {
        const village = info.villages!.find((v) => v.id === id)!;
        if (village.owner === 'player') return inspect(id);
        return plan(village, name);
      }
      plan(site, name);
    }
    function inspect(id: string) {
      if (!canVisit()) return;
      if (id === 'keep') deed.open('yard');
      else deed.open('site', id);
    }
    function holdingAt(left: number, top: number) {
      const point = display.table.locate(left, top);
      for (const site of [...info.villages!, { ...gates.player, id: 'keep', name: 'Ardea Keep' }]) {
        const keep = site.id === 'keep';
        if (display.table.written(site)) {
          const down = point.z - site.z;
          if (
            near(site, point) < (keep ? 4 : 1.9) ||
            (down < 0 &&
              down > (keep ? -7 : -3.2) &&
              point.x - site.x >= -0.5 &&
              point.x - site.x < (keep ? 3.6 : 2)) ||
            (down > 0 && down < 3.6 && Math.abs(east(point) - nameX(site)) < 42)
          )
            return site;
          continue;
        }
        if (display.table.written(point)) continue;
        const bell = site.id === 'fenacre';
        const base = bell ? { x: site.x + 2.8, z: site.z + 2.4 } : site;
        const foot = display.fieldPoint(base);
        if (foot.depth < 1) continue;
        if (
          ctx.camera.position.y >= 185 &&
          Math.abs(foot.x - left) < (keep ? 60 : 38) &&
          Math.abs(foot.y + (keep ? 58 : 20) - top) < 12
        )
          return site;
        if (bell && nearScreen(display.fieldPoint(site), left, top)) return site;
        const radius = Math.max(
          13,
          Math.min(keep ? 125 : 55, (keep ? 13500 : bell ? 3600 : 6000) / foot.depth),
        );
        if (Math.abs(foot.x - left) > radius || top > foot.y + 9) continue;
        const height = keep ? 26 : bell ? 24 : 12;
        const roof = display.fieldPoint(base, height);
        if (top > roof.y - 9 && camera.crest(base, height) === base) return site;
      }
    }
    function nearScreen(mark: { x: number; y: number }, left: number, top: number) {
      return Math.hypot(mark.x - left, mark.y - top) < 17;
    }
    function seatAt(left: number, top: number) {
      if (display.table.active()) {
        const point = display.table.locate(left, top);
        const printed = info.seats.find(
          (seat) => display.table.written(seat) && display.table.contains(seat, point),
        );
        if (printed || display.table.written(point)) return printed;
      }
      return info.seats.find((seat) => {
        if (display.table.written(seat)) return false;
        const base = display.project(seat);
        if (base.depth < 1 || camera.crest(seat) !== seat) return false;
        if (ctx.camera.position.y >= 185)
          return (
            Math.hypot(left - base.x, top - base.y) < 20 ||
            (left >= base.x + 10 &&
              left <= base.x + (seat.guard === 'neutral' ? 50 : 28) &&
              Math.abs(top - base.y + 7) < 13)
          );
        const roof = display.project(seat, 16);
        const radius = Math.min(86, Math.max(19, 8600 / base.depth));
        return (
          Math.abs(base.x - left) <= radius &&
          top >= Math.min(roof.y, base.y) - radius &&
          top <= base.y + 8
        );
      });
    }
    function hover(id: string | null) {
      if (hovered === id) return;
      hovered = id;
      display.controls.point(id);
      ctx.emit('hover', id);
      canvas.style.cursor = id
        ? info.foes.some((foe) => foe.id === id)
          ? 'crosshair'
          : 'pointer'
        : '';
    }
    canvas.onpointermove = (event) => {
      if (scene !== 'field') return;
      const { clientX: left, clientY: top } = event;
      if (!drag) {
        const hit = pick(left, top);
        hover(hit);
        const court = !hit && seatAt(left, top);
        const holding = !hit && !court && holdingAt(left, top);
        canvas.title = court
          ? `${court.name} · ${allegiance(court)}`
          : holding
            ? `${holding.name} · Inspect`
            : '';
        if (!hit) canvas.style.cursor = court || holding ? 'pointer' : '';
        return;
      }
      if (drag.pan) {
        if (!drag.moved && Math.hypot(left - drag.x, top - drag.y) < 5) return;
        drag.moved = true;
        camera.pan(left - drag.last, top - drag.top);
        drag.last = left;
        drag.top = top;
        canvas.style.cursor = 'grabbing';
      } else if (drag.button === 1) {
        camera.rotate(drag.last - left);
        drag.last = left;
      } else if (Math.hypot(left - drag.x, top - drag.y) > 5) {
        Object.assign(display.box.style, {
          display: 'block',
          left: `${Math.min(left, drag.x)}px`,
          top: `${Math.min(top, drag.y)}px`,
          width: `${Math.abs(left - drag.x)}px`,
          height: `${Math.abs(top - drag.y)}px`,
        });
      }
    };
    function release() {
      display.box.style.display = 'none';
      if (drag?.moved) canvas.style.cursor = '';
      drag = undefined;
      hover(null);
    }
    canvas.onpointerleave = () => hover(null);
    canvas.onlostpointercapture = release;
    function inBox(left: number, top: number, right: number, bottom: number) {
      return sim.year.units.filter((unit) => {
        if (unit.side !== 'player') return false;
        const center = army?.center?.(unit.id);
        const pin =
          display.table.position(unit.id) ??
          display.fieldPoint(center ? ctx.toSim(center) : sim.at(unit), army ? 1.5 : 0);
        const rise = army ? 0 : Math.min(74, Math.max(20, 3000 / pin.depth));
        return (
          pin.depth > 0 &&
          pin.x >= Math.min(left, right) &&
          pin.x <= Math.max(left, right) &&
          pin.y >= Math.min(top, bottom) &&
          pin.y - rise <= Math.max(top, bottom)
        );
      });
    }
    canvas.onpointerup = (event) => {
      if (!drag) return;
      const start = drag;
      release();
      if (start.button !== 0 || start.moved) return;
      const { clientX: left, clientY: top } = event;
      if (Math.hypot(left - start.x, top - start.y) < 5) {
        const hit = pick(left, top);
        if (!hit && display.table.active() && ruinAt(display.table.locate(left, top), 0)) return;
        const seat = !hit && seatAt(left, top);
        if (seat) return visit(seat);
        const holding = !hit && holdingAt(left, top);
        if (holding) return inspect(holding.id);
        return select(hit ? [hit] : [], event.shiftKey);
      }
      const boxed = inBox(start.x, start.y, left, top).map((unit) => unit.id);
      select(event.shiftKey ? [...selected, ...boxed] : boxed);
    };
    canvas.ondblclick = (event) => {
      if (scene !== 'field' || event.button !== 0) return;
      const hit = pick(event.clientX, event.clientY);
      const lead = info.own.find((unit) => unit.id === hit);
      if (!lead) return;
      const peers = inBox(0, 0, innerWidth, innerHeight).filter((unit) => unit.kind === lead.kind);
      select([
        ...new Set([...(event.shiftKey ? selected : []), ...peers.map((unit) => unit.id), lead.id]),
      ]);
    };
    function follow(lock = false) {
      const lead = sim.year.units.find((unit) => unit.id === selected[0]);
      if (!lead) return;
      const center = army?.center?.(lead.id);
      camera.focus(center ? ctx.toSim(center) : sim.at(lead), true, lock);
    }
    window.addEventListener('keydown', (event) => {
      if (!event.repeat) streetPress = undefined;
      if (
        document.querySelector('.fr-room[open], .fr-brief[open], .fr-gear[open]') ||
        court.active() ||
        scene === 'ending' ||
        paused
      )
        return;
      if (scene === 'field' && event.code === 'KeyP' && !clock.hidden && !deed.active()) {
        event.preventDefault();
        if (!event.repeat) clock.click();
        return;
      }
      if (scene === 'field' && (event.key === '?' || (event.code === 'Slash' && event.shiftKey))) {
        if (!event.repeat) deed.help();
        event.preventDefault();
        return;
      }
      if (event.code === 'Escape' && deed.active()) {
        if (!event.repeat) deed.escape();
        return;
      }
      if (scene === 'cinema' && opening?.director.blocking && !document.querySelector('dialog[open]')) {
        if (['Space', 'Enter', 'Escape'].includes(event.code)) {
          event.preventDefault();
          if (!event.repeat) opening.director.close();
        }
        return;
      }
      if (event.target instanceof HTMLButtonElement && ['Space', 'Enter'].includes(event.code))
        return;
      if (scene === 'field' && /^Digit\d$/.test(event.code) && !event.altKey) {
        event.preventDefault();
        if (event.repeat) return;
        const key = event.code.slice(-1);
        if (event.metaKey || event.ctrlKey) {
          groups.set(key, [...selected]);
          assigned.add(key);
          recalled = '';
          display.message(selected.length ? `Group ${key} assigned` : `Group ${key} cleared`, 1.5);
        } else {
          const ids = groups.get(key)?.filter((id) => info.own.some((unit) => unit.id === id));
          if (!ids?.length)
            return display.message(`Select troops, then press Ctrl + ${key} to assign them.`);
          select(ids, event.shiftKey);
          if (recalled === key && ctx.time - recalledAt < 0.38) follow();
          recalledAt = ctx.time;
          recalled = key;
        }
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (scene !== 'field') {
        // Players can move as the escort arrives. The arrest and camera stay on this street.
        if (
          scene === 'cinema' &&
          opening &&
          !event.repeat &&
          movementKey(event.code) &&
          !document.hidden &&
          !paused &&
          !document.querySelector('dialog[open]') &&
          opening.walkAtArrest()
        ) {
          heldAtArrest.add(event.code);
          hero?.press(event.code);
          event.preventDefault();
        }
        if (scene === 'cinema' && !event.repeat && opening) {
          if (!opening.turn.encounter && opening.turn.live && movementKey(event.code) && event.code !== 'KeyS')
            heldAtCart.add(event.code);
          if (movementKey(event.code) || event.code === 'KeyE') opening.turn.key(event.code, true);
        }
        if (!event.repeat && ['Space', 'Escape', 'Enter'].includes(event.code)) {
          event.preventDefault();
          if (scene === 'enter') {
            if (event.code !== 'Escape') display.enter.click();
          }
        }
        return;
      }
      if (hero && !deed.active()) {
        if (
          event.target instanceof HTMLInputElement ||
          event.target instanceof HTMLTextAreaElement ||
          (event.target instanceof HTMLElement && event.target.isContentEditable)
        )
          return;
        const code = event.code;
        if (
          opening &&
          !display.navigate?.panel.hidden &&
          (code === 'KeyM' ||
            (code === 'Escape' && display.navigate?.panel.classList.contains('fr-chart')))
        ) {
          event.preventDefault();
          if (!event.repeat) display.navigate?.toggle.click();
          return;
        }
        if (ctx.wagonPush && (code === 'Escape' || code === 'KeyR')) {
          event.preventDefault();
          if (!event.repeat) {
            if (code !== 'KeyR' || !opening?.wagon.brake()) opening?.wagon.flush(true);
            hero.stop();
          }
          return;
        }
        if (ledger.reading() && code === 'Escape') {
          ledger.close();
          return;
        }
        if (
          ledger.reading() &&
          ['KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyH', 'KeyJ', 'KeyK', 'KeyP'].includes(
            code,
          )
        )
          return;
        if (code === 'Escape' && travel && !selected.length) {
          supplyTrip = undefined;
          travel = undefined;
          return;
        }
        if (
          !event.repeat &&
          !paused &&
          !display.table.active() &&
          !display.field.querySelector('.fr-gear[open]') &&
          (hero.resting() || opening?.canOrderGrain(code)) &&
          camera.followingQueen() &&
          !selected.length &&
          opening?.offer(code)
        )
          return;
        if (
          code === 'KeyR' &&
          !event.repeat &&
          !selected.length &&
          !display.table.active() &&
          !counter()
        ) {
          const door = doorstep();
          if (
            door &&
            !paused &&
            !court.active() &&
            !deed.active() &&
            !display.field.querySelector('.fr-gear[open]')
          ) {
            inspected = door.id;
            hero.face(door.yaw + Math.PI);
            ctx.handling = { action: 'greet', start: ctx.time };
            return;
          }
        }
        if (
          (opening?.pending() || opening?.showing()) &&
          ['KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyH', 'KeyJ', 'KeyK', 'KeyP'].includes(
            code,
          )
        ) {
          if (
            opening.pending() &&
            code === 'KeyR' &&
            !event.repeat &&
            !paused &&
            !display.table.active() &&
            !display.field.querySelector('.fr-gear[open]') &&
            !selected.length &&
            camera.followingQueen() &&
            !camera.wide()
          ) {
            const stage = sim.year.household?.day?.stage;
            if (stage === 'home' || stage === 'choice' || stage === 'lead') hero.keys.press(code);
            if (hero.resting()) opening.act(hero.approachCart, hero.face);
            else {
              // Let a tap just before stopping reach only the current street objective.
              const target = opening.target();
              if (target && near(ctx.commander.position, ctx.toWorld(target)) <= 2.35)
                streetPress = { target, until: performance.now() + 350 };
            }
          }
          return;
        }
        if (code === 'KeyG') {
          if (!event.repeat) gearButton?.click();
          return;
        }
        if (
          code === 'KeyR' &&
          !event.repeat &&
          !display.table.active() &&
          !selected.length &&
          hero.resting()
        ) {
          const id = counter()?.id;
          if (id !== undefined) return browseWorkshop(id);
        }
        if (sim.year.winner && code === 'KeyR') {
          if (!event.repeat) change('ending');
          return;
        }
        if (
          !sim.year.winner &&
          sim.year.household &&
          nearby &&
          !event.repeat &&
          hero.resting() &&
          camera.followingQueen() &&
          !paused &&
          !court.active() &&
          !display.table.active() &&
          !selected.length
        ) {
          if (
            code === 'KeyP' &&
            nearby.kind !== 'shop' &&
            canVisit() &&
            !['office', 'fish', 'guards'].includes(nearby.id)
          )
            return enterPlace(nearby);
          if (
            nearby.id === 'fish' &&
            (code === 'KeyI' || code === 'KeyO') &&
            !ledger.extraChoices()
          )
            return;
          const choice = choices(sim.year, nearby.id, nearby.army).find(
            (a) => 'Key' + a.key === code,
          );
          if (choice) {
            if (ledger.passingStop(nearby.id, nearby.kind === 'shop')) return;
            return issue(choice);
          }
        }
        if (
          !event.repeat &&
          !sim.year.household &&
          nearby &&
          !sim.year.winner &&
          sim.year.breakfast === 'waiting' &&
          hero.resting() &&
          camera.followingQueen() &&
          !paused &&
          !court.active() &&
          !display.table.active()
        ) {
          const choice =
            nearby.kind === 'dealer'
              ? code === 'KeyR'
                ? 'pay'
                : code === 'KeyT'
                  ? 'sell'
                  : null
              : nearby.id === 'fenacre' && code === 'KeyR'
                ? 'credit'
                : null;
          if (choice) {
            const refusal = sim.order({ type: 'breakfast', choice });
            info = sim.senses();
            refresh();
            display.message(
              refusal ??
                sim.year.news.find((n) => n.tick === info.tick && n.text.startsWith('Guards fed'))
                  ?.text ??
                'Guards fed',
              5,
            );
            if (!refusal) nearby = undefined;
            return;
          }
        }

        if (code === 'KeyC') {
          if (selected.length) {
            select([]);
            display.message('', 0);
          }
          camera.center();
          return;
        }
        if (['KeyZ', 'KeyX', 'KeyV', 'KeyB', 'KeyM'].includes(code)) {
          camera.scale(['KeyZ', 'KeyX', 'KeyV', 'KeyB', 'KeyM'].indexOf(code));
          return;
        }
        const move = movementKey(code);
        if (
          move ||
          ['ShiftLeft', 'ShiftRight', 'KeyE', 'KeyQ', 'KeyN', 'KeyF', 'Space'].includes(code)
        ) {
          if (code === 'Space' && selected.length) {
            /* Follow selected troops below. */
          } else {
            if (!code.startsWith('Shift')) event.preventDefault();
            if (event.repeat) return;
            if (move || code === 'KeyE' || code === 'KeyF' || code === 'Space') {
              if (selected.length) select([]);
              camera.trackMovement();
            }
            hero.press(code);
            return;
          }
        }
      }
      camera.keys.add(event.code);
      if (event.repeat) return;
      if (event.code === 'Escape') select([]);
      if (event.code === (hero ? 'KeyL' : 'KeyF') && sighting) display.sighting.click();
      if (event.code === 'Space') {
        event.preventDefault();
        if (selected.length) follow();
        else camera.returnHome();
      }
    });

    sim.onTick(() => {
      if (scene === 'enter') return;
      const last = info;
      info = sim.senses();
      if (info.winner) return change('ending');
      display.harvest.witness(info);
      const returned = deed.witness(last, info);
      if (returned) display.table.home(returned, ctx.time);
      readOrders();
      const { claimed, rider, clash, secured } = arc.advance(last, info);
      arc.receipt(info, sim.year);
      const verdict = display.witness(last, info);
      if (verdict) {
        audio.skip();
        audio.oath();
        if (verdict.broken) {
          const { seat } = verdict;
          display.message(
            `${seat.name} switched its vote to ${seat.oath === 'player' ? 'you' : 'Pharah'}`,
            5,
          );
        }
      }
      audio.contact(info, clash);
      if (claimed) audio.claim();
      if (fen(info).owner !== 'player') sighting = undefined;
      const outcome = display.map.advance(info);
      if (rider && !arc.search.active()) {
        sighting = { id: rider.id, expires: info.tick + 7 };
        audio.riders(rider);
      }
      if (
        sighting &&
        (clash ||
          info.tick >= sighting.expires ||
          !info.foes.some((foe) => foe.id === sighting?.id && foe.x > 0))
      )
        sighting = undefined;
      display.sighting.hidden = !sighting;
      if (clash || (info.shots.length && !last.shots.length)) camera.strike();
      if (clash && !arc.search.active()) display.message('Steel at the north bridge!', 3);
      if (secured && !arc.search.active()) display.message('The crossing is ours.', 3);
      if (outcome) display.message(outcome, 6);
      if (last.relics?.crown && !info.relics?.crown)
        display.message('A captain dropped a crown piece. The countdown stopped.', 5);
      display.mourn(last, info, selected);
      if (last.own.length > info.own.length) {
        const living = new Set(info.own.map((unit) => unit.id));
        for (const [key, ids] of groups)
          groups.set(
            key,
            ids.filter((id) => living.has(id)),
          );
        host = host.filter((id) => living.has(id));
        reserve = reserve.filter((id) => living.has(id));
      }
      if (
        selected.some(
          (id) => !info.own.some((unit) => unit.id === id && !commandReason(sim.year, unit.army)),
        )
      ) {
        const survivors = [selected, reserve, host].find((group) =>
          group.some((id) => info.own.some((unit) => unit.id === id)),
        );
        select(survivors ?? [], false, true, true);
      } else refresh();
    });
    if (moment === 'zoom-high' || moment === 'oath-high') camera.overview();
    if (moment === 'oath-table') camera.table();
    if (moment === 'guard' || moment === 'red-oath') {
      const seat = info.seats[moment === 'guard' ? 0 : 4];
      arc.choose(seat);
      camera.reset({
        x: seat.x * 5,
        z: seat.z * 5,
        height: 19,
        yaw: moment === 'red-oath' ? 2.82 : -0.08,
      });
    }
    if (moment === 'zoom-low') {
      camera.reset({ x: -199, z: -6, height: 1.72, yaw: 0.08 });
      const { x, z } = fen(info);
      const ids = info.own.map((unit) => unit.id);
      const refusal = sim.order({ type: 'field', ids, stance: 'hold', pos: { x, z } });
      if (refusal) throw new Error(refusal);
      ordered = true;
      sim.skip(6);
    }
    if (['outnumbered', 'split', 'split-orders', 'stalled'].includes(moment)) {
      select(groups.get('2')!);
      send(ford, true);
      if (moment !== 'outnumbered') {
        sim.skip(42);
        select(groups.get('1')!);
        send(info.seats[0]);
        select([...selected, ...groups.get('2')!]);
      }
      sim.skip(68 - info.tick);
      if (moment === 'stalled')
        display.root.querySelector<HTMLButtonElement>('.fr-question button:nth-child(2)')!.click();
      if (moment.startsWith('split')) camera.reset({ x: -125, z: -65, height: 47, yaw: 0.18 });
      else camera.reset({ x: -37, z: -66, height: 21, yaw: 0.28 });
    }
    if (['command', 'redirect'].includes(moment)) {
      camera.reset({ x: -136, z: -32, height: 16, yaw: 0.09 });
      select(info.own.filter((unit) => unit.army === 0).map((unit) => unit.id));
      send(fen(info));
      if (moment !== 'command') {
        camera.reset({ x: -149, z: -62, height: 44, yaw: 0.21 });
        const first = selected;
        select(groups.get('2')!);
        send(info.seats[0]);
        select([...first, ...selected]);
      }
      sim.skip(14);
      if (moment === 'redirect') {
        display.controls.wing(groups.get('2')!);
        send(info.seats[1]);
        sim.skip(5);
      }
    }
    if (pullout || ['claim', 'riders', 'ford', 'oath'].includes(moment)) {
      select(info.own.map((unit) => unit.id));
      send(fen(info));
      sim.skip(51);
      camera.reset({ x: -32, z: -37, height: 15, yaw: -0.56 });
      if (moment === 'riders') {
        sim.skip(1);
        camera.reset({ x: -10, z: -71, height: 24, yaw: 0.08 });
      }
      if (pullout || moment === 'ford' || moment === 'oath') {
        sim.skip(8);
        send(ford, true);
        camera.reset({ x: -4, z: -68, height: 7.5, yaw: 1.02 });
        if (pullout) {
          sim.skip(6);
          const wounded = info.own.find((unit) => unit.hit === info.tick);
          if (!wounded) throw new Error('No regiment under fire');
          display.controls.isolate(wounded.id);
          display.controls.command('back');
          camera.reset({ x: -14, z: -68, height: 11, yaw: 2.24 });
          if (moment === 'withdrawal') display.controls.track();
          else {
            sim.skip(4);
            display.controls.restore();
            if (selected.length !== 8 || selected.includes(wounded.id))
              throw new Error('Remainder lost');
            if (moment !== 'rearguard') send(ford);
            camera.reset({ x: -4, z: -68, height: 7.5, yaw: 1.02 });
            if (moment === 'torn') {
              sim.skip(32);
              camera.reset({ x: -13, z: -68, height: 64, yaw: 0.7 });
            }
            if (moment === 'homeward') {
              sim.skip(57);
              camera.reset({ x: -227, z: 0, height: 14, yaw: 3.02 });
            }
          }
        }
        if (moment === 'oath') {
          sim.skip(21);
          camera.reset({ x: 12, z: -47, height: 41, yaw: 0.8 });
        }
      }
    }
    if (
      [
        'audience',
        'patrol',
        'proof',
        'bargain',
        'waiting',
        'receipt',
        'revisit',
        'turncoat',
        'fold',
        'reversal',
        'ruling',
      ].includes(moment)
    ) {
      camera.reset({ x: -151, z: -111, height: 18, yaw: -0.08 });
      if (moment !== 'audience') {
        select(
          ['reversal', 'turncoat'].includes(moment)
            ? info.own.map((unit) => unit.id)
            : groups.get('1')!,
        );
        arc.choose(info.seats[0]);
        send(info.seats[0]);
        sim.skip((moment === 'patrol' ? 36 : 53) - info.tick);
        if (moment === 'turncoat') {
          sim.skip(300 - info.tick);
          arc.choose(info.seats[4]);
          send(info.seats[4]);
          select([]);
          const store = sim.order({ type: 'court', place: 'highmere', deal: 'store' });
          if (store) throw new Error(store);
          for (const tick of [300, 315, 330, 345, 360]) {
            sim.skip(tick - info.tick);
            const refusal = sim.order({ type: 'court', place: 'highmere', deal: 'gift' });
            if (refusal) throw new Error(refusal);
            info = sim.senses();
          }
          sim.skip(386 - info.tick);
          camera.reset({ x: 155, z: 90, height: 21, yaw: -0.04 });
        }
        if (['revisit', 'fold', 'ruling', 'reversal'].includes(moment)) {
          for (const tick of [53, 76]) {
            sim.skip(tick - info.tick);
            const refusal = sim.order({ type: 'court', place: 'redreach', deal: 'gift' });
            if (refusal) throw new Error(refusal);
          }
          if (moment === 'reversal') {
            sim.skip(230 - info.tick);
            send({ x: -44, z: 0 });
            select([]);
            sim.skip(477 - info.tick);
          } else sim.skip((moment === 'revisit' ? 134 : moment === 'fold' ? 121 : 120) - info.tick);
        }
      }
    }
    if (moment === 'late') camera.reset({ x: -46, z: 17, height: 23, yaw: -0.24 });
    if (moment === 'ridge') camera.reset({ x: -24, z: -9, height: 23, yaw: 0.24 });
    if (chart) {
      select(groups.get('3')!);
      camera.table(moment.endsWith('-in') ? 'in' : moment.endsWith('-out') ? 'out' : undefined);
    }
    change(training ? 'field' : info.winner ? 'ending' : scene);
    if (reports.has(requested)) readReport(requested, display);
    if (moment === 'audience' || moment === 'bargain') visit(info.seats[0]);
    if (moment === 'receipt' || moment === 'waiting') {
      visit(info.seats[0]);
      display.root.querySelector<HTMLButtonElement>('[data-deal="gift"]')!.click();
      if (moment === 'waiting') display.root.querySelector<HTMLButtonElement>('.fr-leave')!.click();
    }
    refresh();
    if (openings.includes(moment)) exercise(moment, ctx, display, camera);
    if (evidence) {
      if (moment === 'start') sim.speed = 0;
      probe(trial, ctx, display, evidence.record);
    }
    if (moment.includes('orders'))
      setTimeout(() => gestures(moment, ctx, display, () => ordered), 1250);
    let titleFrames = 0;
    ctx.frame((dt, time) => {
      opening?.restorePledge();
      ctx.terrain.solids?.beginScene();
      // Change camera and HUD on the first field update, never the last cinema draw.
      if (streetReady) {
        streetReady = false;
        if (scene === 'cinema') {
          change('field');
          if (!document.hidden && !paused && !document.querySelector('dialog[open]'))
            for (const code of heldAtArrest) hero?.press(code);
        }
        heldAtArrest.clear();
      }
      if (scene === 'field' && opening && hero && sim.year.household?.day?.arrestSeen) {
        const frozen =
          paused ||
          planning ||
          document.hidden ||
          !!ctx.decisionFrozen ||
          !!document.querySelector('dialog[open]:not(.fr-gear)');
        activeSeconds = advanceDay(activeSeconds, dt, frozen);
        const chart = display.navigate?.panel;
        if (chart && !chart.classList.contains('ard-map')) chart.classList.add('ard-map');
        if (!closed && !frozen && activeSeconds >= cityClose) {
          closed = true;
          sim.speed = 0;
          if (ctx.wagonPush) opening.wagon.flush(true);
          hero.stop();
          const port = raid?.save().harbor;
          if (port) closeHarbor(port);
          raid?.settle();
          if (!port) {
            display.field.hidden = true;
            if (chart) ctx.ui.append(chart);
          }
          save(true, true);
        }
        if (activeSeconds >= dayEnd) return closed ? finishDay() : undefined;
        const label = dayNotice(
          activeSeconds,
          !!chart?.classList.contains('fr-chart'),
          !!raid?.inPort(),
        );
        if (notice.textContent !== label) {
          notice.textContent = label;
          notice.hidden = !label;
        }
        if (closed && !raid?.inPort()) {
          if (!frozen) {
            hero.update(dt, time, camera.yaw(), true);
            camera.update(dt, time);
            display.navigate?.(true);
          }
          return;
        }
      }
      if (raid) {
        if (account.open) return;
        opening?.crossing(dt, raid.crew);
        return raid.update(dt, time);
      }
      if (scene === 'field' && !court.active() && journalLength !== sim.year.journal.length) {
        info = sim.senses();
        refresh();
      }
      smoke(sim.year.end !== 'keep' && fen(info).owner === 'player', dt);
      const elapsed = film.get(moment) ?? time - began;
      if (scene === 'ending' && display.root.querySelector('.fr-reading')) return;
      if (scene !== 'field') display.motes(time);
      if (scene === 'ending') return camera.horizon(elapsed, wound);
      audio.update(info);
      if (scene === 'enter') {
        // Warm after scene batches have populated and before the loading screen lifts.
        if (++titleFrames === 3 && ctx.terrain.island && hero) {
          camera.center(true);
          camera.update(0, time);
          warmStreet?.();
          return;
        }
        if (titleFrames === 5 && ctx.terrain.island) {
          camera.flight(0, true);
          hero?.warmEquipment();
          // Leave the harbor pose for the next frame's camera-dependent world updates.
          return;
        }
        return camera.horizon(elapsed);
      }
      if (scene === 'cinema') {
        if (opening && hero) {
          if (opening.director.blocking) {
            opening.cinema(introSeconds, (s) => camera.flight(s, true), audio);
            return;
          }
          // A background tab or a shader stall cannot consume the introduction.
          if (!document.hidden)
            introSeconds = opening.advanceIntro(introSeconds, Math.min(dt, 0.1));
          const beat = storyTime(introSeconds);
          display.show('cinema', 3);
          if (
            !opening.walkingAtArrest &&
            !opening.turn.live &&
            !opening.turn.returning &&
            beat >= 3 &&
            beat < 14 &&
            (beat < 9 ? opening.loafAccepted || beat <= 6.9 : opening.greetingAccepted || beat <= 11)
          ) {
            ctx.handling =
              beat < 9
                ? { action: 'deliver', start: time - (beat - 3) * 0.175 }
                : { action: 'clasp', start: time - beat + 11 };
          } else ctx.handling = undefined;
          const steering = opening.turn.update(
            introSeconds,
            document.hidden ? 0 : Math.min(dt, 0.1),
          );
          if (opening.turn.returning && heldAtCart.size && opening.walkAtArrest()) {
            for (const code of heldAtCart) {
              heldAtArrest.add(code);
              hero.press(code);
            }
            heldAtCart.clear();
          }
          if (steering !== undefined && opening.turn.live && opening.turn.cart.gripped) {
            const { speed, guard, travel } = opening.turn.cart;
            ctx.handling = {
              action: guard - travel < 1.2 && Math.abs(speed) < 0.1 ? 'wagon-strain' : 'wagon-push',
              start: time - 1,
              cartSpeed: speed,
              cartOffset: opening.turn.cartOffset,
              cartOpposed: guard - travel <= 1.18,
            };
          }
          if (steering !== undefined && opening.turn.walking)
            ctx.handling = {
              action: 'return-walk',
              start: time,
              walkSpeed: opening.turn.walkSpeed,
              cartOffset: opening.turn.cartOffset,
            };
          const street = opening.turn.live && opening.turn.encounter;
          if (street && street.duty?.stage === 'work' && street.duty.shared) {
            const { x, z } = street.worker;
            ctx.handling = {
              action: 'break-hold',
              start: time - 0.56,
              walkSpeed: street.speed,
              castSource: shoulder.set(x - 0.93, ctx.terrain.heightAt(x, z) + kitchenCrateHeight(street.duty.progress) + 0.16, z),
            };
          } else if (street && street.follow === 'wheel' && (street.rail || street.raised)) {
            const { x, z } = street.cage;
            ctx.handling = {
              action: 'break-hold',
              start: time - (street.rail ? 0.56 : 0.4),
              walkSpeed: 0,
              castSource: shoulder.set(
                x,
                ctx.terrain.heightAt(x, z) + prisonRail.height,
                z + (street.player.z < z ? -prisonRail.offset : prisonRail.offset),
              ),
            };
          } else if (street && !opening.turn.cart.gripped && (street.pull || street.shield || street.recoil)) {
            const target = street.pull || (street.recoil && street.follow !== 'wheel') ? street.holder : street.lead;
            const force = street.pull || street.recoil || street.shield;
            ctx.handling = {
              action: 'break-hold',
              start: time - force,
              walkSpeed: street.speed,
              castSource: shoulder.set(target.x, ctx.terrain.heightAt(target.x, target.z) + 1.33, target.z)
                .lerp(ctx.commander.position, 0.18 + 0.08 * force),
            };
            shoulder.y += 0.25 * force;
          }
          if (opening.walkingAtArrest) {
            ctx.camera.getWorldDirection(projected);
            if (dt) hero.update(dt, time, Math.atan2(projected.z, projected.x), false);
          } else {
            hero.face(steering ?? introHeading(beat));
            if (dt) hero.update(dt, time, camera.yaw(), camera.steering());
          }
          opening.cinema(introSeconds, (s) => camera.flight(s, true), audio);
          return;
        }
        if (elapsed < (sim.year.openCampaign ? 13 : duration)) {
          hero?.update(dt, time, camera.yaw(), camera.steering());
          const shot = camera.flight(elapsed);
          if (shot !== previousShot) {
            ctx.emit('time', shot === 'river' && !sim.year.openCampaign ? 18.2 : 6.4);
            if (shot === 'crown' || shot === 'river') audio.crossing(shot === 'river');
            previousShot = shot;
          }
          display.show(scene, elapsed);
          return;
        }
        change('field');
      }
      if (hero) {
        const blocked =
          !!display.field.querySelector('.fr-gear[open]') ||
          paused ||
          court.active() ||
          deed.active() ||
          !!document.querySelector('.dispatch form:not([hidden])');
        if (blocked) {
          if (scene === 'cinema' && opening?.turn.live && opening.turn.encounter) {
        save(true, true);
        return;
      }
      if (ctx.wagonPush) opening?.wagon.flush(true);
          hero.stop();
        }
        const hint = hero.update(blocked ? 0 : dt, time, camera.yaw(), camera.steering());
        const hungry = sim.year.breakfast === 'waiting';
        const available =
          !blocked &&
          !selected.length &&
          !display.table.active() &&
          camera.followingQueen() &&
          !camera.wide() &&
          !training;
        display.field.classList.toggle(
          'civil',
          !!sim.year.household?.localStart && !sim.year.household.atWar,
        );
        display.field.classList.toggle(
          'roaming',
          !!sim.year.household &&
            (camera.followingQueen() || camera.surveying()) &&
            !selected.length,
        );
        if (sim.year.household) {
          const pos = ctx.toSim(ctx.commander.position);
          let unit: (typeof sim.year.units)[number] | undefined;
          for (const candidate of sim.year.units) {
            if (
              !candidate.guard ||
              candidate.side !== 'player' ||
              sim.year.household.fed[candidate.army]
            )
              continue;
            if (!unit || near(pos, candidate) < near(pos, unit)) unit = candidate;
          }
          guardSite.army = unit?.army;
          guardSite.x = unit?.x ?? 1000;
          guardSite.z = unit?.z ?? 1000;
        }
        const streetPosition = ctx.toSim(ctx.commander.position);
        const stop = approach(
          streetPosition,
          dt,
          available,
          ctx.commander.speed > 0.5,
          hero.resting(),
          hungry,
          !!sim.year.household,
          !!sim.year.openCampaign && !sim.year.household?.cargo && !sim.year.household?.mission,
        );
        nearby =
          stop?.close &&
          (canVisit() ||
            !['home', 'rival', 'ruin', 'bridge'].includes(stop.place.kind) ||
            stop.place.id === ledger.target(sim.year))
            ? stop.place
            : undefined;
        const id = nearby && hero.resting() ? nearby.id : '';

        const bargain =
          nearby?.kind === 'office' ||
          nearby?.kind === 'dealer' ||
          (hungry && nearby?.id === 'fenacre') ||
          !!(sim.year.household && id && choices(sim.year, id).length);
        if (!sim.year.household && !sim.year.winner && stop?.ready && !bargain)
          enterPlace(stop.place);
        const destination = stop ? stop.place : undefined;
        let cue = hungry ? 'Arrows  Move   ·   Find the striped stall or Nysa’s bell' : '';
        if (destination)
          cue = 'Arrows  Move   ·   ' + destination.name + '   ·   Stop by the marker';
        if (cue) cue += '   ·   ' + hint + '   ·   ?  Controls';
        if (bargain && hero.resting() && sim.year.household) cue = nearby!.name + '   ·   ' + hint;
        else if (bargain && hero.resting()) {
          cue =
            nearby?.kind === 'dealer'
              ? 'Fish stall   ·   R  Pay 12 gold   ·   T  Trade gate iron for food (half gate strength)'
              : 'Nysa   ·   R  Borrow six meals (−1 trust)';
          cue += '   ·   ' + hint;
        }
        const household = sim.year.household;
        const from = household?.aidFrom;
        const sales = household?.workshops?.length ?? 0;
        if (from !== lastAid || (from !== undefined && sales !== lastSales)) {
          if (travel === aidPin) travel = undefined;
          if (from !== undefined && (!travel || lastAid === undefined)) {
            aidPin = markFood(from, household?.workshops ?? []);
            if (aidPin) {
              travel = aidPin;
              display.message('4 food waiting · Follow the gold marker', 4);
            }
          }
          lastAid = from;
          lastSales = sales;
        }
        const target = household && ledger.target(sim.year);
        const waypoint = target
          ? locations.reduce<(typeof locations)[number] | undefined>(
              (best, p) =>
                p.id === target && (!best || Math.abs(p.z) < Math.abs(best.z)) ? p : best,
              undefined,
            )
          : undefined;
        const redirect = target && nearby?.id !== target;
        let direction = '';
        if (waypoint && (!id || !bargain || redirect) && !sim.year.winner) {
          const pos = ctx.toSim(ctx.commander.position);
          // Follow the market street around the sawmill on both legs of the trip.
          // The distance still measures the destination, not the bend in the road.
          const x = pos.x * 5;
          const via =
            (target === 'trade-5' || (target === 'trade-1' && x < -251)) && x >= -270 && x < -232
              ? x < -251
                ? -248
                : -229
              : target === 'fish' && x > -243 && x < -220
                ? x > -232
                  ? -235
                  : -248
                : undefined;
          // Leave the fish stall on the open side of the guard line.
          const exit = via === -248 && x >= -260 && x < -253 && pos.z * 5 < -2.5;
          const aim = exit
            ? { x: -254.4 / 5, z: 0.8 / 5 }
            : via === undefined
              ? waypoint
              : { x: via / 5, z: 0 };
          const bearing = Math.atan2(aim.x - pos.x, aim.z - pos.z) - Math.PI / 2 + camera.yaw();
          direction =
            waypoint.name +
            ' · ' +
            ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'][
              ((Math.round((bearing * 4) / Math.PI) % 8) + 8) % 8
            ] +
            ' ' +
            Math.round(near(pos, waypoint) * 5) +
            ' m';
        }
        const shop = available ? counter()?.id : undefined;
        const door = available && shop === undefined ? doorstep() : undefined;
        if (door?.id !== inspected) inspected = '';
        const local =
          available &&
          !door &&
          shop === undefined &&
          !travel &&
          !bargain &&
          !ledger.pinned() &&
          (Math.abs(ctx.commander.position.x) > 385 || Math.abs(ctx.commander.position.z) > 280)
            ? counter(true)
            : undefined;
        let shopDirection = '';
        if (local) {
          const dx = local.x - ctx.commander.position.x,
            dz = local.z - ctx.commander.position.z;
          const angle = Math.atan2(dx, dz) - Math.PI / 2 + camera.yaw();
          shopDirection =
            ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'][
              ((Math.round((angle * 4) / Math.PI) % 8) + 8) % 8
            ] +
            ' ' +
            Math.round(Math.hypot(dx, dz)) +
            ' m';
        }
        if (household) {
          ledger.update(
            sim.year,
            id ? nearby : undefined,
            available,
            direction,
            local?.id ?? (hero.resting() ? shop : undefined),
            shopDirection,
          );
          cue = '';
        }
        if (sim.year.winner) cue = 'Explore · Arrows to move · R for results';
        if (
          travel &&
          near(ctx.toSim(ctx.commander.position), travel) <
            (travel === streetPin ? 2.35 / SCALE : 1.4)
        )
          travel = undefined;
        display.marker(
          available &&
            !local &&
            shop === undefined &&
            !opening?.showing() &&
            !opening?.pending() &&
            !sim.year.winner
            ? bargain && !redirect
              ? nearby
              : waypoint || destination
            : undefined,
          undefined,
          opening?.target(),
          travel,
        );
        if (available && household && !cue) {
          cue =
            hint === 'Shift  Run' ? (info.tick < 30 ? 'Arrows  Move   ·   Shift  Run' : '') : hint;
        }
        if (shop !== undefined)
          cue = !hero.resting() ? 'Stop to trade' : ledger.folded() ? 'Open Missions to trade' : '';
        if (door)
          cue =
            door.kind === 'home'
              ? 'Private Residence — Access Restricted' +
                (inspected ? '   ·   No answer' : '   ·   R  Knock')
              : door.name + '   ·   ' + (inspected ? door.description : 'R  Inspect');
        // Keep the active job in view when the simulation blocks trade.
        const closed =
          available &&
          hero.resting() &&
          !door &&
          !ctx.wagonPush &&
          (opening?.pending() || household?.cargo || household?.mission) &&
          nearby?.kind !== 'guards'
            ? ((nearby?.kind === 'shop' ? nearby.name : undefined) ??
              ctx.shops?.find(
                (site) =>
                  near(streetPosition, site) < 0.48 && shopReachable(ctx, ctx.toWorld(site)),
              )?.name ??
              workshopOffer(counter(false, true)?.id ?? -1)?.name)
            : undefined;
        if (closed)
          cue =
            closed +
            (opening?.pending()
              ? '   ·   Trade after the street emergency'
              : '   ·   Finish your job to trade');
        const text = islandView()
          ? innerWidth < 700
            ? 'Drag to pan · Scroll to zoom · Right-click to mark · C to return'
            : 'Island map　·　Drag to pan　·　Scroll to zoom　·　Right-click to mark　·　C to return'
          : camera.surveying()
            ? 'Drag  Pan   ·   Scroll  Zoom   ·   C  Return to Veyra'
            : camera.wide() && camera.followingQueen() && ctx.terrain.island
              ? 'Drag  Pan   ·   Scroll over a place to zoom in   ·   C  Return to Veyra'
              : available && household
                ? cue
                : camera.followingQueen()
                  ? cue && !hint.startsWith('Swimming') && !hint.startsWith('Boundary')
                    ? cue
                    : hint.startsWith('Swimming') || hint.startsWith('Boundary mist')
                      ? 'Arrows  Steer   ·   ' + hint + '   ·   ?  Controls'
                      : 'Arrows  Move   ·   ' +
                        (hint === 'Shift  Run' ? '' : 'Shift  Run   ·   ') +
                        hint +
                        '   ·   F  Strike   ·   N  Block   ·   ?  Controls'
                  : 'C   Return to Veyra';
        if (trail.textContent !== text) trail.textContent = text;
        trail.hidden =
          (!!opening?.showing() && !door && !closed) ||
          !text ||
          blocked ||
          !!selected.length ||
          display.table.active();
      }
      if (camera.keys.has('Space') || camera.locked()) follow(camera.locked());
      camera.update(dt, time);
      if (hero) {
        opening?.update(
          !paused &&
            (opening.pending() ||
              !hero.resting() ||
              (nearby?.id !== 'guards' && nearby?.kind !== 'shop' && !counter() && !doorstep())) &&
            !ledger.reading() &&
            !selected.length &&
            !display.table.active() &&
            !deed.active() &&
            !display.field.querySelector('.fr-gear[open]') &&
            camera.followingQueen() &&
            !camera.wide(),
          camera.yaw(),
        );
        if (streetPress) {
          const target = opening?.target();
          if (
            !target ||
            !opening?.pending() ||
            performance.now() > streetPress.until ||
            near(target, streetPress.target) > 0 ||
            near(ctx.commander.position, ctx.toWorld(target)) > 2.35
          ) {
            streetPress = undefined;
          } else if (hero.resting()) {
            streetPress = undefined;
            opening.act(hero.approachCart, hero.face);
          }
        }
        locator.hidden = !camera.wide() || camera.ink() > 0 || trail.hidden;
        if (!locator.hidden) {
          projected.copy(ctx.commander.position);
          projected.y += 2.6;
          projected.project(ctx.camera);
          locator.hidden =
            projected.z > 1 ||
            projected.z < -1 ||
            Math.abs(projected.x) > 0.94 ||
            Math.abs(projected.y) > 0.9;
          locator.style.left = 50 + 50 * projected.x + '%';
          locator.style.top = 50 - 50 * projected.y + '%';
        }
      }
      if (court.active() && !display.table.active()) return;
      const retiring =
        selected.length === 1 &&
        info.own.find((unit) => unit.id === selected[0] && unit.stance === 'back');
      const standard = retiring && army?.center?.(retiring.id);
      display.draw(
        info,
        selected,
        hovered,
        army,
        time,
        sighting?.id,
        standard && retiring ? { point: ctx.toSim(standard), kind: retiring.kind } : undefined,
      );
    });
    if (hero) ctx.frame((dt) => hero.render(dt));
    evidence?.finish();
  }
}
