import { convoy } from '../../sim/convoy';
import { district } from '../../sim/intake-road';
import { freightWork, payrollContact } from './payrollContact';
import { riversideReaction } from './director';
import { splitOrders } from './split-orders';
import type { OperationSave, restoreOperation } from './operation-save';
import { directionTo } from './navigation';
import { helenaPresent } from '../world/helena';
import { hasFamilyProof } from '../../sim/ardea-evidence';
import { Vector3 } from 'three/webgpu';
import {
  canBargain,
  canReadSlip,
  familyContact,
  serviceSlip,
  caseWitness,
  familyMatch,
  focusedPayrollActions,
  jailerWatching,
  keyProgress,
  newPayroll,
  westCrossing,
  payrollActions,
  cancelReach,
  stepPayroll,
  warehouseTarget,
  searchingYard,
  forkLead,
  needsList,
  intakeCase,
  payrollArea,
  payrollYard,
  startBooking,
  bookingPhase,
  arrivalsLeft,
  bookingTicks,
  payrollObjective,
  payrollOutcome,
  type Payroll,
  type Point,
  type OpeningEntry,
} from '../../sim/payroll';
import type { FrontierContext } from '../types';
import type { Hero } from '../ride';
import { movementKey } from '../ride/controls';
import { purseTake } from '../ride/actor';
import {
  canRecover,
  loadSeconds,
  merchantHandoff,
  watchFork,
  newRoute,
  routeActions,
  routeObjective,
  stepRoute,
  transferring,
  type RouteOperation,
} from '../../sim/route-operation';
import { shipmentScene } from '../world/shipment';
import { shipmentReply } from '../../sim/shipment';
import { routeOperationWorld } from '../world/route-operation';
import { routeCargo } from '../world/route-cargo';
import { payrollScene, preparePayroll } from '../world/payroll';
import type { rig } from './camera';
import {
  brothers,
  newSignal,
  signalObjective,
  signalActions,
  stepSignal,
  winches,
  type Signal,
} from '../../sim/south-hollow';
import { signalRoad } from '../world/signal-road';
import { familyRoad } from '../world/family-road';
import { warningBell } from '../world/warning-bell';
import { hollowGate } from '../world/hollow-gate';
import { harborCommand } from './harbor-operation';
import './payroll.css';

// State the opportunity the player is about to keep or lose while the crate is still open.
export function proofTerms(s: Payroll) {
  const witness = caseWitness(s);
  if (s.entry && s.freed) {
    if (witness) return 'Marcus is clear. His witness can sign for the families.';
    if (s.crewTicks !== undefined)
      return 'Marcus is clear. His porter gave up the gate pass to cover the yard.';
    return s.caseOwner === 'player'
      ? 'Verify the shipment here. Marcus must stay hidden.'
      : 'Get the list at intake. Marcus must stay hidden.';
  }
  if (witness)
    return (
      witness +
      ' can sign for the families. Marcus ' +
      (s.entry ? 'stays in custody.' : 'must hide.')
    );
  if (s.booked)
    return s.caseOwner === 'player'
      ? 'Verify the shipment here. Tomas can no longer sign for the families.'
      : 'Recover the case at intake. Tomas can no longer sign for you.';
  if (s.captured) return 'Free Tomas before booking or lose his signature. Marcus must hide.';
  if (s.caseOwner === 'player')
    return 'Verify the shipment here. Marcus ' + (s.entry ? 'stays in custody.' : 'must hide.');
  if (s.entry) return 'Check the number with the clerk. Marcus stays in custody.';
  return 'Identify the signer. Marcus must stay hidden.';
}

export function payrollCustody(s: Payroll, purses = s.purses) {
  if (s.impounded) return 'Army holds ' + s.intakeGold;
  if (s.delivered) return 'Watch holds ' + s.watchGold;
  return purses * 8 + ' on wagon';
}

// Keep the yard as the main destination. A nearby witness offers a detour.
export function recordsLead(state: Payroll, p: Point, present = true) {
  if (needsList(state)) return;
  if (canReadSlip(state) && Math.hypot(p.x - serviceSlip.x, p.z - serviceSlip.z) < 9)
    return 'Clerk: “Got a crossed number? Check the red seal on the street desk.”';
  if (canBargain(state)) {
    const mum = familyContact(state);
    const place = mum.x < -250 ? 'kitchen' : mum.x < -230 ? 'grain crossing' : 'gate';
    const distance = Math.hypot(mum.x - p.x, mum.z - p.z);
    if (distance <= 1.6)
      return present
        ? 'Ask Mum for a pilot or keep your proof.'
        : 'Mum is on her way. You can still leave with the proof.';
    return (
      'Meet Mum for a pilot before opening the crate · ' +
      place +
      ' · ' +
      Math.round(distance) +
      ' m ' +
      directionTo(p, mum)
    );
  }
}

// The shipment result can contain the disclosure between two unrelated facts.
// Split it out without losing either fact or repeating the substitution.
export function payrollReceipt(message: string, showMatch: boolean) {
  const family = showMatch || message.includes(familyMatch);
  return {
    family: family ? familyMatch : '',
    shipment: family ? message.replace(familyMatch, '').replace('  ', ' ').trim() : message,
  };
}

// Keep the rider's bearing when Tomas calls across the street. Looking back at the
// warehouse from a tactical pullback swings through the roof and reverses steering.
export function frameTow(view: FrontierContext['camera'], tow: number, answer: number) {
  const crop = 0.4 * answer;
  const size = 1 - crop;
  view.setViewOffset(
    view.aspect,
    1,
    0.5 * crop * view.aspect,
    0.5 * crop + 0.14 * tow * size,
    view.aspect * size,
    size,
  );
}

export function prepareRouteScenery(ctx: FrontierContext) {
  const drawRoute = routeOperationWorld(ctx);
  const drawShipment = shipmentScene(ctx);
  const drawGate = hollowGate(ctx);
  const road = signalRoad(ctx);
  // Build these once under the detached convoy for the covered loading draw.
  const site = preparePayroll(ctx);
  const drawCargo = routeCargo(ctx, site);
  const drawBell = warningBell(ctx, site);
  const drawBrothers = familyRoad(ctx, drawGate.signer, site);
  // Road collisions follow visibility even while the group is detached.
  road.visible = false;
  site.add(road);
  return () => {
    road.visible = true;
    ctx.scene.add(road);
    return { drawRoute, drawGate, drawShipment, drawCargo, drawBell, drawBrothers };
  };
}

export function robbery(
  ctx: FrontierContext,
  hero: Hero,
  camera: ReturnType<typeof rig>,
  ring: () => void,
  entry?: OpeningEntry,
  activateRoute = prepareRouteScenery(ctx),
  saved?: ReturnType<typeof restoreOperation>,
  checkpoint?: () => string | undefined,
  compass?: ReturnType<typeof import('./navigation').navigation>,
  finish?: () => void,
  prisoner?: Point,
) {
  const opening = ctx.sim.year.household?.day;
  const openingEvidence = opening?.evidence;
  const escapeAge =
    ctx.sim.year.tick + ctx.sim.alpha - (ctx.sim.year.household?.day?.unlockedAt ?? -Infinity);
  const openingGold = entry ? ctx.sim.year.realms.player.gold : 4;
  const fromStreet = !entry && !!ctx.sim.year.household?.day?.arrestSeen;
  let state =
    saved?.state ??
    newPayroll(
      entry,
      openingGold,
      openingEvidence,
      fromStreet,
      ctx.sim.year.household?.day?.leadSource,
      ctx.sim.year.household?.day?.turn,
      opening?.unlockedAt !== undefined || !!opening?.street?.free,
      escapeAge,
    );
  const gateAge = (!saved || saved.state.booking) && opening?.street && !opening.street.free && opening.unlockedAt === undefined
    ? convoy(opening, ctx.sim.year.tick + ctx.sim.alpha).intakeTicks
    : undefined;
  if (!saved && gateAge !== undefined) startBooking(state, gateAge);
  const { intakeDesk, warehouseGate, yardTurn, warehouseApproach, warehouseLoad, roadTurn } =
    payrollYard(state);
  const parked = state.booking ? district(-214, -13) : { x: -214, z: -13 };
  let takeOnArrival = saved?.takeOnArrival ?? fromStreet;
  let started = saved?.started ?? !!entry;
  const start = saved?.start ?? hero.save();
  function resetRider() {
    hero.stop();
    if (fromStreet || (entry && ctx.sim.year.household?.day?.arrestSeen)) {
      // The arrest and wagon share a street. Retain the actual rider and mare.
      hero.restore(start);
      hero.show(true);
      return;
    }
    // Meet the horse on the street alongside the completed task, facing the warehouse turn.
    const x = entry ? Math.min(start.x, warehouseGate.x - 3) : state.wagon.x;
    // Keep the horse alongside the open chest, clear of both shaft contacts.
    const z = entry ? 0 : state.wagon.z - 1.44;
    hero.restore({
      ...start,
      x,
      z,
      hx: x,
      hz: z,
      mounted: true,
      hasHorse: true,
      facing: Math.PI / 2,
      horseHeading: Math.PI / 2,
    });
    hero.show(true);
    camera.center(true, true);
    camera.update(0, ctx.time);
  }
  if (!saved) resetRider();
  const draw = payrollScene(ctx, state.entry);
  const { drawRoute, drawGate, drawShipment, drawCargo, drawBell, drawBrothers } = activateRoute();
  let route: RouteOperation | undefined = saved?.route;
  let signal: Signal | undefined = saved?.signal;
  const p = ctx.commander.position;
  const panel = document.createElement('section');
  panel.className = 'ard-raid';
  panel.innerHTML =
    '<header><b></b><strong></strong><small></small></header><aside></aside><nav></nav><footer></footer>';
  ctx.ui.append(panel);
  const intakeView = riversideReaction(ctx.ui, ctx.camera);
  const contacts = payrollContact(panel, ctx.camera, draw, (offer, work) => {
    if (route || raised || pause.open || intakeView.active || document.hidden ||
        compass?.panel.classList.contains('fr-chart')) return;
    const fresh = focusedPayrollActions(state, p).find((a) => a.key === offer.key);
    if (fresh && fresh.target === offer.target && freightWork(state, fresh) === work) act(fresh.key, true);
  }, () => hero.stop());
  const tactics = splitOrders(ctx.ui, overview, p);
  if (compass) {
    panel.append(compass.panel);
    if (saved?.trail) compass.trail.splice(0, compass.trail.length, ...saved.trail);
  }
  const goal = panel.querySelector('strong')!,
    cash = panel.querySelector('b')!,
    receipt = panel.querySelector('small')!,
    actions = panel.querySelector('nav')!,
    marker = panel.querySelector('aside')!;
  const payment = document.createElement('output');
  payment.className = 'ard-payment';
  payment.hidden = true;
  panel.append(payment);
  const disclosure = document.createElement('span');
  disclosure.className = 'ard-family-match';
  const shipment = document.createTextNode('');
  let disclosureLeft: number | undefined =
    saved && state.evidence && hasFamilyProof(state.evidence) ? 0 : undefined;
  let paymentLeft = 0,
    lastGold = route?.gold ?? state.gold;
  const help = panel.querySelector('footer')!;
  const aim = new Vector3();
  const guide = document.createElement('output');
  guide.className = 'ard-guide';
  const pointer = document.createElement('i'),
    where = document.createElement('span');
  guide.append(pointer, where);
  panel.querySelector('header')!.append(guide);
  function destination(
    [, label, target]: ReturnType<typeof payrollObjective>,
    hasActions: boolean,
  ): [string, Point] | undefined {
    if (signal && (signal.outcome || hasActions)) return;
    if (label && target) return [label, target];
    if (!route && state.informed) {
      const next = warehouseTarget(state, p);
      if (!next) return;
      const name =
        next === warehouseGate
          ? 'Striped gate'
          : next === yardTurn
            ? 'Yard turn'
            : next === warehouseApproach
              ? 'Weapons crate'
              : next === state.tomas
                ? 'Tomas'
                : next === state.clerk
                  ? 'Clerk'
                  : next.z === roadTurn.z
                    ? 'Street turn'
                    : 'Intake';
      return [name, next];
    }
  }
  function navigate(next?: [string, Point]) {
    if (!next) {
      if (!guide.hidden) guide.hidden = true;
      return;
    }
    const [name, target] = next,
      dx = target.x - p.x,
      dz = target.z - p.z;
    const distance = Math.hypot(dx, dz);
    const hidden = distance < (state.informed || name === 'Register' ? 0.32 : 2.2);
    if (guide.hidden !== hidden) guide.hidden = hidden;
    if (hidden) return;
    const right = ctx.camera.matrixWorld.elements;
    const side = dx * right[0] + dz * right[2],
      forward = dx * right[2] - dz * right[0];
    pointer.style.transform = 'rotate(' + Math.atan2(side, forward) + 'rad)';
    const label = name + ' · ' + (distance < 2 ? distance.toFixed(1) : Math.round(distance)) + ' m';
    if (where.textContent !== label) where.textContent = label;
  }
  const pause = document.createElement('dialog');
  pause.className = 'fr-stopped';
  pause.innerHTML =
    '<small>W S · Ride and reverse &nbsp; A D · Turn &nbsp; C · Walk &nbsp; Shift · Gallop<br>R · Mount or dismount while unhitched &nbsp; Hold Space · Orders<br>Drag the object along its arrow, then release. Or hold its key and steer with the arrows. Esc lets go.</small><button autofocus>Resume</button><button>Leave for title</button>';
  const details = document.createElement('p');
  pause.prepend(details);
  panel.append(pause);
  pause.querySelector('button')!.onclick = () => pause.close();
  pause.querySelectorAll('button')[1].onclick = () => location.reload();
  let held: string | undefined;
  // The offers redraw mid-pull. Keep capture on the stable navigation element.
  let holdPointer: number | undefined;
  actions.onlostpointercapture = (event) => {
    if (event.pointerId === holdPointer) releaseHold();
  };
  function releaseHold() {
    contacts.cancel();
    const id = holdPointer;
    holdPointer = undefined;
    if (id !== undefined && actions.hasPointerCapture(id)) actions.releasePointerCapture(id);
    if (!route && held === 'KeyE') stepPayroll(state, p, 0);
    held = undefined;
  }
  function stop() {
    releaseHold();
    hero.stop();
    tactics.close();
    overview(false);
    if (!pause.open) {
      const port = commanding ? harbor!.save() : undefined;
      const balance = port?.gold ?? route?.gold ?? state.gold;
      const captive = port ? port.captive : !state.freed;
      details.textContent = [
        balance + ' gold',
        captive ? 'Marcus in custody' : 'Marcus free',
        !port && !entry && payrollCustody(state),
        port?.brothersTogether ? 'Tomas with Marcus' : state.booked && 'Tomas was booked',
        state.evidence && hasFamilyProof(state.evidence) && 'Service records matched',
      ]
        .filter(Boolean)
        .join(' · ');
      pause.showModal();
      const error = checkpoint?.();
      if (error) {
        const warning =
          pause.querySelector('output') ?? pause.appendChild(document.createElement('output'));
        warning.textContent = error;
      } else pause.querySelector('output')?.remove();
    }
  }
  window.addEventListener('blur', stop);
  let raised = false;
  function overview(value: boolean) {
    if (value === raised) return;
    releaseHold();
    raised = value;
    camera.orders(raised);
  }
  window.addEventListener('keyup', (e) => {
    contacts.release(e.code);
    if (e.code === held) releaseHold();
    if (e.code === 'Space' && !tactics.open) overview(false);
  });
  let harbor: ReturnType<typeof harborCommand> | undefined;
  let commanding = false;
  let crossing = false;
  function command(resume?: typeof saved) {
    if (!signal?.outcome || crossing || commanding || pause.open) return;
    hero.stop();
    releaseHold();
    overview(false);
    guide.hidden = marker.hidden = payment.hidden = true;
    for (const pin of pins) pin.hidden = true;
    commanding = true;
    harbor ??= harborCommand(ctx, panel, replay);
    harbor.start(signal, state.ally && !state.favor, resume?.harbor);
  }
  function replay() {
    if (!signal?.outcome || pause.open) return;
    commanding = false;
    last = '';
    signal = undefined;
    route = undefined;
    started = !!entry;
    takeOnArrival = fromStreet;
    overview(false);
    state = newPayroll(
      entry,
      openingGold,
      openingEvidence,
      fromStreet,
      ctx.sim.year.household?.day?.leadSource,
      ctx.sim.year.household?.day?.turn,
      opening?.unlockedAt !== undefined || !!opening?.street?.free,
      escapeAge,
    );
    if (gateAge !== undefined) startBooking(state, gateAge);
    checkpointWarning = '';
    paymentLeft = 0;
    lastGold = openingGold;
    close = tow = reaction = lane = 0;
    ctx.camera.clearViewOffset();
    resetRider();
  }
  // Write at the irreversible choices, never in the middle of a drag.
  let checkpointWarning = '';
  function keepBooking() {
    checkpointWarning = checkpoint?.() || '';
  }
  function act(key: string, physical = false) {
    if (intakeView.active || pause.open || (route && transferring(route))) return;
    if (state.untieBy) releaseHold();
    if (key === 'KeyR') {
      if (signal?.outcome === 'exemption' && crossing) return;
      if (!state.driving && !route?.carrying && !pullingPurse()) hero.toggleMount();
      return;
    }
    if (!visibleKeys.has(key) && !(route?.carrying && key === 'KeyQ')) return;
    if (signal) {
      const offer = signalActions(signal, p).find((a) => a.key === key);
      if (!offer) return;
      if (winches(offer.outcome)) {
        held = key;
        return;
      }
      held = undefined;
      const before = signal.alarm;
      stepSignal(signal, p, 0, key);
      if (signal.outcome === 'exemption') crossing = true;
      if (before === null && signal.alarm) ring();
    } else if (route) {
      const before = route.millGuard?.action;
      stepRoute(route, p, 0, key, undefined, ctx.commander.mounted);
      if (
        key === 'KeyG' &&
        ctx.commander.mounted &&
        before === 'close' &&
        route.millGuard?.action === 'yield'
      ) {
        ctx.handling = { action: 'clear-wheel', start: ctx.time };
      }
      if (route.result) signal = newSignal(route);
    } else {
      const offer = payrollActions(state, p).find((a) => a.key === key);
      if (offer && freightWork(state, offer) && !physical) return;
      if (offer) started = true;
      if (offer?.target === warehouseLoad) visibleKeys.clear();
      if (offer?.target === state.tomas && offer.hold && !state.covered && ctx.commander.mounted) {
        state.message = 'Dismount beside Tomas to reach his wrists.';
        return;
      }
      if (offer?.hold) held = key;
      stepPayroll(state, p, 0, key, held === 'KeyE');
      if (
        offer?.target === warehouseLoad &&
        state.freed &&
        (!state.entry || state.entry === 'trade') &&
        (state.load === 'passage' || state.load === 'evidence')
      ) {
        reaction = state.load === 'passage' ? 3.4 : 2.95;
      }
      if (payrollOutcome(state)) {
        route = newRoute(state, ctx.sim.year.household?.day);
        if (
          (state.guardTrade || state.entry === 'records') &&
          (offer?.target === warehouseLoad || (state.booking && offer?.target === state.booking.guard)) && prisoner &&
          Math.hypot(prisoner.x - parked.x, prisoner.z - parked.z) < 0.5 &&
          (state.load === 'evidence' || (state.guardTrade && state.freed))
        ) {
          hero.stop();
          releaseHold();
          overview(false);
          intakeView.start(state.freed);
          reaction = 0;
        }
      }
      if (state.booking && offer && (route || state.load === 'passage')) keepBooking();
    }
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.stopImmediatePropagation();
      if (pause.open) return;
      e.preventDefault();
      if (e.repeat) return;
      if (intakeView.active) {
        intakeView.close();
        if (!movementKey(e.code)) return;
      }
      if (!commanding && !route && !raised && !compass?.panel.classList.contains('fr-chart') &&
        contacts.press(e.code)) return;
      if (!commanding && tactics.key(e.code)) return;
      if (
        e.code === 'KeyM' ||
        (e.code === 'Escape' && compass?.panel.classList.contains('fr-chart'))
      )
        compass?.toggle.click();
      else if (e.code === 'Escape') stop();
      else if (commanding && movementKey(e.code)) hero.press(e.code);
      else if (commanding && e.code === 'Enter' && harbor!.canFinish()) finish?.();
      else if (commanding) harbor!.key(e.code);
      else if (signal?.outcome && (e.code === 'Enter' || e.code === 'KeyE')) command();
      else if (e.code === 'Space') overview(true);
      else if (movementKey(e.code) || e.code === 'KeyC' || e.code.startsWith('Shift')) {
        if (movementKey(e.code)) {
          started = true;
          cancelReach(state);
        }
        hero.press(e.code);
      } else act(e.code);
    },
    true,
  );
  function project(tag: HTMLElement, target: Point, height: number) {
    const { x, z } = target;
    aim.set(x, ctx.terrain.heightAt(x, z) + height, z).project(ctx.camera);
    const visible = Math.abs(aim.z) < 1 && Math.abs(aim.x) < 0.94 && aim.y < 0.6 && aim.y > -0.65;
    if (tag.hidden === visible) tag.hidden = !visible;
    if (visible) {
      tag.style.left = 50 + 50 * aim.x + '%';
      tag.style.top = 50 - 50 * aim.y + '%';
    }
  }
  const pins = [1, 2, 3].map((n) => {
    const pin = document.createElement('button');
    pin.className = 'ard-pin';
    pin.hidden = true;
    pin.textContent = String(n);
    pin.onclick = () => act('Digit' + n);
    panel.append(pin);
    return pin;
  });
  // Frame the seal, weapons and rider together without moving through nearby roofs.
  const rideAngle = ctx.camera.quaternion.clone();
  let close = 0,
    tow = 0,
    answer = 0,
    reaction = 0,
    lane = 0;
  let focus = warehouseLoad;
  const deskEye = new Vector3(), deskAim = new Vector3();
  function frameLoad(dt: number, inspecting: boolean, dispatch: boolean, target?: Point) {
    // Keep the current object in view through release, including the ease back to walking.
    if (inspecting) {
      if (target && (target === intakeCase(state) || target === state.booking?.guard) &&
          (focus !== target || close === 0)) {
        // Hold a side view across both hands until the handoff has eased out.
        const hand = target === intakeCase(state) ? intakeDesk : target;
        const dx = p.x - hand.x, dz = p.z - hand.z;
        const span = Math.hypot(dx, dz);
        // Look over the handle from the receiving side so the case cannot hide the palm.
        const offset = target === state.booking?.guard ? -3 : state.booking ? -2.45 : 3;
        const side = (dz < 0 ? -offset : offset) / Math.max(span, 0.01);
        deskAim.set(hand.x + dx / 2, ctx.terrain.heightAt(target.x, target.z) + 1.04, hand.z + dz / 2);
        deskEye.copy(deskAim);
        deskEye.x += span < 0.12 ? offset : dz * side;
        deskEye.z -= span < 0.12 ? 0 : dx * side;
        deskEye.y += state.booking && target === intakeCase(state) ? 2.12 : 1.42;
      }
      focus = target ?? warehouseLoad;
    }
    const view = ctx.camera;
    if (close || tow || answer) view.clearViewOffset();
    // Keep the trailer above the action buttons without pushing through a wall.
    const frameCart =
      route?.carrying ||
      (route?.result && Math.hypot(p.x - route.cargo.x, p.z - route.cargo.z) < 6);
    tow += (Number(!!frameCart && !raised) - tow) * (1 - Math.exp(-5 * dt));
    if (tow < 0.001) tow = 0;
    answer += (Number(dispatch && !raised) - answer) * (1 - Math.exp(-5 * dt));
    if (answer < 0.001) answer = 0;
    close += (Number(inspecting && !raised) - close) * (1 - Math.exp(-8 * dt));
    if (close < 0.001) {
      close = 0;
      if (tow || answer) frameTow(view, tow, answer);
      return;
    }
    const { x, z } = focus;
    // Look along the lane from above the cart, clear of the striped awning.
    const ground = ctx.terrain.heightAt(x, z);
    rideAngle.copy(view.quaternion);
    if (focus === intakeCase(state) || focus === state.booking?.guard) {
      view.position.lerp(deskEye, close);
      view.lookAt(deskAim);
      view.quaternion.slerp(rideAngle, 1 - close);
      view.updateMatrixWorld();
      return;
    }
    view.position.lerp(aim.set(x + 5.35, ground + 7.6, z + 1.3 + lane * 2.6), close);
    view.lookAt(x - 0.3, ground + 0.85, z + 0.45 + lane * 2.6);
    view.quaternion.slerp(rideAngle, 1 - close);
    view.updateMatrixWorld();
    // The raised lid swings toward screen right. Keep its wax, both
    // docket grips and the player inside the frame on narrow displays.
    const crop = Math.min(0.34 - lane * 0.19, 1 - 0.61 / view.aspect) * close;
    const size = 1 - crop;
    view.setViewOffset(
      view.aspect,
      1,
      0.5 * crop * view.aspect,
      0.47 * crop,
      view.aspect * size,
      size,
    );
  }
  function controlHint(hasOrders: boolean, gateActions?: ReturnType<typeof signalActions>) {
    if (tactics.open) return 'Click an order or press its key    V or Esc · Return to rider';
    if (
      raised &&
      !hasOrders &&
      !signal &&
      route?.carrying &&
      route.start === 'verified' &&
      !route.order &&
      state.booked
    )
      return 'Tomas was booked. He cannot vouch at the mill.    Release Space · Return to rider';
    if (raised)
      return hasOrders
        ? 'Click an order or press its key    Release Space · Return to rider'
        : 'Release Space · Return to rider';
    if (crossing)
      return signal?.outcome === 'exemption'
        ? 'Show the clerk service number 417'
        : signal?.outcome === 'proof'
          ? 'Watch the clerk.'
          : 'Keep the road clear';
    if (signal?.outcome) return 'Enter · Take command at the harbor';
    if (signal && hasOrders) return 'Hold Space · Send the Watch to the harbor instead';
    if (gateActions?.some((a) => winches(a.outcome)))
      return 'Hold the marked key or button to crank. Release to stop.';
    if (route?.convoy?.phase === 'hauling' && hasOrders)
      return 'Hold Space · Give orders    Move ahead of the cart to block it yourself';
    if (!ctx.commander.mounted)
      return 'W S · Walk and reverse    A D · Turn    R · Call horse or mount';
    if (!started)
      return (
        'Press E or click the prompt to steal the gold.' +
        (hasOrders ? '    Hold Space · Orders' : '')
      );
    if (!route && state.taken && !state.ally && !state.freed)
      return (
        'W · Ride forward    A D · Turn    S · Back up' +
        (hasOrders ? '    Hold Space · Orders' : '')
      );
    if (route?.carrying && route.loading) return 'Loading weapons…';
    if (route && transferring(route)) return '';
    if (route?.carrying && route.branch === 'yard' && !route.loading &&
        (!route.riverside || Math.abs(p.z - yardTurn.z) < 4) && p.x < yardTurn.x - 1) {
      // The cart yaws as the mare backs. Point down the actual lane so the
      // turn instruction doesn't reverse partway through the manoeuvre.
      const facing = ctx.commander.heading;
      const delta = Math.atan2(yardTurn.x - p.x, yardTurn.z - p.z) - facing;
      const arc = Math.atan2(Math.sin(delta), Math.cos(delta));
      if (Math.abs(arc) > 0.38 && ctx.terrain.solids) {
        const key = arc < 0 ? 'D' : 'A';
        return ctx.terrain.solids.canTurn(p, facing, facing + arc, 0)
          ? key + ' · Turn down the lane    W · Lead cart'
          : 'S · Back a step from the wall    ' + key + ' · Turn down the lane';
      }
    }
    if (route?.carrying && (route.inspection === 'closing' || canRecover(route, p)))
      return 'W · Lead cart    A D · Turn' + (hasOrders ? '    Hold Space · Orders' : '');
    if (route?.carrying)
      return (
        'W · Lead cart    A D · Turn    Q · Unhitch' + (hasOrders ? '    Hold Space · Orders' : '')
      );
    if (hasOrders && route && !signal) return 'Hold Space · Crew orders';
    if (hasOrders && state.ally && !state.favor && !state.freed)
      return 'Hold Space · See orders    Press a key or click a target';
    if (state.freed && !state.informed) return 'S · Back up    A D · Turn    W · Ride to Marcus';
    return 'W S · Ride and reverse    A D · Turn    R · Mount or dismount    Hold C · Walk';
  }
  function pullingPurse() {
    return (
      ctx.handling?.action.startsWith('purse-take-') &&
      ctx.time - ctx.handling.start < purseTake.receive
    );
  }
  function rideLimit() {
    if (route && transferring(route)) return 0;
    if (
      (crossing && signal?.outcome === 'exemption') ||
      (route?.carrying && route.loading) ||
      pullingPurse()
    )
      return 0;
    if (ctx.handling?.receiver && ctx.time - ctx.handling.start < 0.44) return 0;
    if (hero.keys.down('KeyC')) return 1.65;
    if (state.driving) return 3.6;
    if (route?.carrying) return 4.5;
  }
  // A rider approaching from the street can be facing into the shafts.
  // Turn while the chest is overhead. Steering or a blocked arc cancels the assist.
  let hitchFrom: number | undefined;
  function alignHitch(route: RouteOperation) {
    if (
      hitchFrom === undefined ||
      !ctx.commander.mounted ||
      hero.keys.down('KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight')
    ) {
      hitchFrom = undefined;
      return;
    }
    const t = 1 - route.loading / loadSeconds;
    const delta = route.heading - hitchFrom;
    let arc = Math.atan2(Math.sin(delta), Math.cos(delta));
    // For a near U-turn, keep the camera over the street, clear of the hoist.
    if (arc > (5 * Math.PI) / 6) arc -= 2 * Math.PI;
    const next = hitchFrom + arc * t * t * (3 - 2 * t);
    // Sweep the continuous angle before returning to the cart's canonical heading.
    if (ctx.terrain.solids?.canTurn(p, ctx.commander.heading, next, 0))
      hero.face(t === 1 ? route.heading : next);
    else hitchFrom = undefined;
  }
  const visibleKeys = new Set<string>();
  let last = '';
  if (saved?.harbor) command(saved);
  function save(): OperationSave {
    const data: OperationSave = {
      state,
      start,
      started,
      takeOnArrival,
      trail: compass?.trail,
      route,
      harbor: commanding ? harbor?.save() : undefined,
    };
    if (signal) {
      const { route: _route, ...gate } = signal;
      data.signal = gate;
    }
    return data;
  }
  let rescueSpeed = 0;
  function prepareRescue(dt: number) {
    if (!state.untieBy) return;
    const onFoot = state.untieBy === 'veyra';
    if (
      (onFoot && ctx.commander.mounted) ||
      hero.keys.down(
        'KeyW',
        'KeyS',
        'KeyA',
        'KeyD',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'KeyF',
      )
    ) {
      releaseHold();
      return;
    }
    if (!onFoot) return;
    if (state.untieTicks) return;
    const dx = state.tomas.x - p.x,
      dz = state.tomas.z - p.z;
    const angle = Math.atan2(dx, dz);
    const diff = angle - ctx.commander.heading;
    const delta = Math.atan2(Math.sin(diff), Math.cos(diff));
    const turn = Math.min(dt * 7, Math.abs(delta));
    hero.face(ctx.commander.heading + Math.sign(delta) * turn);
    const gap = Math.hypot(dx, dz) - 0.82;
    if (Math.abs(delta) > 0.12 || Math.abs(gap) < 0.01) return;
    const amount = Math.min(Math.abs(gap), dt * 1.65);
    const travel = hero.stepOnFoot(gap > 0 ? angle : angle + Math.PI, amount);
    rescueSpeed = dt ? (Math.sign(gap) * travel) / dt : 0;
    if (travel < amount * 0.1 && Math.abs(gap) > 0.012) releaseHold();
  }
  function update(dt: number, time: number) {
    if (pause.open) return;

    if (commanding) {
      const walk =
        Number(hero.keys.down('KeyW', 'ArrowUp')) - Number(hero.keys.down('KeyS', 'ArrowDown'));
      hero.keys.advance(dt);
      harbor!.update(dt, walk);
      if (commanding) compass?.(true, harbor!.target(), false, harbor!.position());
      return;
    }
    // Let players read the first move without losing the clerk.
    rescueSpeed = 0;
    prepareRescue(dt);
    const before = bookingPhase(state);
    if (started)
      stepPayroll(state, p, dt, undefined, !route && held === 'KeyE', ctx.commander.heading);
    // A sealed claim can lapse en route to the guard, without a second action.
    if (before !== 'secured' && bookingPhase(state) === 'secured') {
      if (!route && payrollOutcome(state)) {
        releaseHold();
        route = newRoute(state, ctx.sim.year.household?.day);
        if (!ctx.commander.mounted && Math.hypot(p.x - parked.x, p.z - parked.z) < 4) {
          hero.stop();
          overview(false);
          intakeView.start(false, true);
        }
      } else if (route && !route.result) route.message = state.message;
      keepBooking();
    }
    if (!route && state.keyTicks === null && !state.untieBy) held = undefined;
    const action = state.untieBy === 'rook' ? 'signal-rook' : 'untie-tomas';
    if (state.untieBy) {
      if (ctx.handling?.action !== action) ctx.handling = { action, start: ctx.time };
      ctx.handling.start = ctx.time - (state.untieTicks ?? 0) / 60;
      ctx.handling.walkSpeed = rescueSpeed;
    } else if (ctx.handling?.action === 'untie-tomas' || ctx.handling?.action === 'signal-rook') {
      ctx.handling = undefined;
    }
    if (
      ctx.handling?.action === 'clear-wheel' &&
      (!ctx.commander.mounted || ctx.time - ctx.handling.start >= 0.88)
    ) {
      ctx.handling = undefined;
    }
    // Register both carts and the cast after the town clears its pedestrian list.
    if (route) {
      const loading = route.carrying ? route.loading : 0;
      if (loading === loadSeconds) hitchFrom = ctx.commander.heading;
      stepRoute(route, p, dt, undefined, drawCargo.clear);
      if (!signal && route.result) signal = newSignal(route);
    }
    if (signal) {
      stepSignal(signal, p, dt, held);
      if (held && !signalActions(signal, p).some((a) => a.key === held)) held = undefined;
    }
    drawBell(signal?.alarm === true, dt);
    drawBrothers(signal, dt);
    crossing = drawGate(signal?.lift ?? 0, signal?.outcome ?? null, dt, signal,route?.split);
    const preview =
      !route && !state.booking && state.informed && !state.inspectedLots && state.load === 'sealed' && p.x > -218;
    const crateMotion = draw(
      state,
      dt,
      preview || route?.loaded,
      route?.order,
      signal && brothers(signal),
      signal?.route.witness === 'Tomas' && signal.escortOrder === 'signal',
      raised,
      route?.split,
    );
    // Draw the full wagon once so the hand animation sees the purse leave it.
    let taking = false;
    if (takeOnArrival) {
      takeOnArrival = false;
      const theft = payrollActions(state, p).find(
        (a) => a.key === 'KeyE' && a.target === state.wagon,
      );
      if (theft) {
        stepPayroll(state, p, 0, theft.key);
        taking = true;
        started = true;
      }
    }
    drawCargo(route, dt, preview, !!state.booking);
    drawRoute(route, dt, drawCargo.body, preview);
    drawShipment(route, dt, drawCargo.body, preview);
    // Sweep against the newly drawn cast and wagon, including the last hitch frame.
    if (route?.carrying && hitchFrom !== undefined) {
      alignHitch(route);
      if (route.loading === 0) hitchFrom = undefined;
    }
    if (crossing && signal?.outcome === 'exemption') hero.stop();
    hero.update(dt, time, camera.yaw(), true, rideLimit());
    const handoff = draw.handoff();
    const exchange = draw.syncPurse() || (taking ? 'taking' : undefined);
    drawCargo.hitch();
    const rescue =
      !route &&
      state.captured &&
      state.covered &&
      Math.hypot(p.x - state.tomas.x, p.z - state.tomas.z) <= 7;
    const encounter = rescue
      ? state.tomas
      : !fromStreet || route || state.informed
        ? undefined
        : !state.taken || exchange === 'taking'
          ? state.wagon
          : !state.ally || exchange === 'paying'
            ? state.rook
            : !state.freed || handoff === 'grille'
              ? state.prison
              : undefined;
    camera.update(dt, time, encounter);
    ctx.camera.updateMatrixWorld();
    // Commands settle immediately in the simulation. Announce them when the new hand closes.
    const gold = exchange ? lastGold : (route?.gold ?? state.gold);
    if (gold !== lastGold) {
      const change = gold - lastGold;
      payment.textContent = (change > 0 ? '+' : '−') + Math.abs(change) + ' gold';
      paymentLeft = 1.3;
      lastGold = gold;
    }
    paymentLeft = Math.max(0, paymentLeft - dt);
    if (paymentLeft > 0) {
      project(payment, p, 3.4 - paymentLeft * 0.48);
      payment.style.opacity = String(Math.min(1, paymentLeft * 3));
    } else if (!payment.hidden) payment.hidden = true;
    const gateActions = signal && signalActions(signal, p);
    const all =
      gateActions ??
      (route ? routeActions(route, p, ctx.commander.mounted) : payrollActions(state, p));
    const orders = all.filter(
      (a) =>
        a.key.startsWith('Digit') ||
        (!route && a.target === state.wagon && a.key === 'KeyQ' && !state.driving),
    );
    const takingDocket = state.load === 'evidence' && crateMotion < 1;
    const handlingCrate =
      takingDocket ||
      (state.load === 'open' && crateMotion < 1) ||
      (state.load === 'passage' && crateMotion > 0);
    reaction = Math.max(0, reaction - dt);
    const nearby = Math.hypot(p.x - warehouseLoad.x, p.z - warehouseLoad.z) <= 3.8;
    if (!nearby) reaction = 0;
    const dispatch = handoff === 'dispatch' && nearby;
    const responding = reaction > 0;
    lane +=
      (Number(responding && (entry === 'trade' || !handlingCrate)) - lane) *
      (1 - Math.exp(-5 * dt));
    const offers =
      responding || handlingCrate || exchange
        ? []
        : raised && orders.length
          ? orders
          : signal
            ? all.filter((a) => !a.key.startsWith('Digit'))
            : route
              ? all.filter(
                  (a) =>
                    !a.key.startsWith('Digit') &&
                    !(
                      route?.carrying &&
                      route.inspection !== 'closing' &&
                      a.key === 'KeyQ' &&
                      !canRecover(route, p)
                    ),
                )
              : focusedPayrollActions(state, p)
                  .filter(
                    (a) =>
                      a.key !== 'KeyG' || a.target === serviceSlip || helenaPresent(ctx, state),
                  )
                  .map((a) =>
                    a.hold && a.target === state.tomas && !state.covered && ctx.commander.mounted
                      ? { ...a, key: 'KeyR', label: 'Dismount to untie Tomas', hold: undefined }
                      : a,
                  );
    visibleKeys.clear();
    for (const a of offers) visibleKeys.add(a.key);
    const physical = !route && (state.guardTrade || state.entry === 'records')
      ? offers.filter((a) => freightWork(state, a)) : [];
    const available = physical.length ? offers.filter((a) => !physical.includes(a)) : offers;
    // Resolve once per simulation snapshot so the guide, compass and world marker agree.
    const guidance = signal
      ? signalObjective(signal, p)
      : route
        ? routeObjective(route, p)
        : payrollObjective(
            state,
            p,
            raised,
            ctx.commander.mounted ? 'mounted' : hero.atKitchen() ? 'hitch' : 'foot',
          );
    const next = destination(guidance, all.length > 0);
    const objective =
      rescue && !raised && !exchange
        ? state.untieBy || Math.hypot(p.x - state.tomas.x, p.z - state.tomas.z) <= 2.5
          ? 'Hold E to have Rook free Tomas.'
          : 'Ride to Tomas while Rook blocks the guard.'
        : handlingCrate
          ? takingDocket
            ? 'The shipping number is visible.'
            : state.load === 'open'
              ? 'Opening the weapons crate…'
              : 'Resealing the crate…'
          : responding
            ? state.load === 'passage'
              ? entry === 'trade'
                ? 'The guard releases Marcus.'
                : 'Marcus crosses under the merchant seal.'
              : 'Marcus has to turn back.'
            : crossing
              ? signal?.outcome === 'exemption'
                ? 'The clerk checks your paper. Only you have passage.'
                : signal?.outcome === 'proof'
                  ? 'The clerk posts the register. Families stay behind.'
                  : 'The barrier is open. Families are crossing.'
              : guidance[0];
    const matched = !!state.evidence && hasFamilyProof(state.evidence);
    const guidingCrew = state.crewTicks !== undefined && state.crewTicks < 900;
    const crewOffer =
      !route &&
      forkLead(state, p) &&
      p.x > (state.guardTrade || state.entry === 'records' ? -209 : -224) &&
      !needsList(state) &&
      !(matched && disclosureLeft !== 0) &&
      !guidingCrew &&
      !available.some(
        (a) => a.key === 'KeyQ' && (a.target === intakeCase(state) || a.target === warehouseGate),
      );
    const message = responding
      ? state.message
      : exchange === 'taking'
        ? 'Pulling the purse free…'
        : exchange === 'paying'
          ? 'Passing the gold to Rook…'
          : crewOffer
            ? 'Sabina’s crew: “Guard our load to the mill and we’ll save your family a berth.”'
            : !route && searchingYard(state, p) && !state.inspectedLots
              ? 'Three seals. Read a stamp quietly or risk breaking the wrong seal.'
              : (signal?.message ??
                (route && shipmentReply(route, p)) ??
                route?.message ??
                state.message);
    const inspecting =
      responding ||
      takingDocket ||
      (state.load === 'open' && all.some((a) => a.target === warehouseLoad));
    tactics.update(route, signal, dt);
    const lot = !intakeView.active && !compass?.panel.classList.contains('fr-chart')
      ? physical[0]?.target : undefined;
    frameLoad(dt, inspecting || !!lot || (handlingCrate && state.load === 'open'), dispatch, lot);
    if (intakeView.active) intakeView.frame(dt, ctx.terrain.heightAt(parked.x, parked.z + 1));
    panel.hidden = intakeView.active;
    contacts.update(state, raised || intakeView.active || compass?.panel.classList.contains('fr-chart') ? [] : physical, dt);
    navigate(exchange || inspecting || physical.length || state.keyTicks !== null ? undefined : next);
    const hint = exchange ? '' : controlHint(orders.length > 0, gateActions);
    const signature = [
      hint,
      gold,
      matched,
      inspecting && proofTerms(state),
      paymentLeft > 0,
      message,
      objective,
      route?.result,
      ...offers.map((a) => a.key + a.label),
    ].join('|');
    if (signature !== last) {
      const weighing = offers.some((a) => /gold|pay |bribe|hire|sell |buy /i.test(a.label));
      cash.textContent = paymentLeft > 0 || weighing ? gold + ' gold' : '';
      help.textContent = hint + '    Esc · Controls';
      actions.replaceChildren(
        ...available.map((offer) => {
          const { key, label, target } = offer;
          const button = document.createElement('button');
          const k = document.createElement('kbd');
          k.textContent = key.replace(/^(Key|Digit)/, '');
          button.append(k, label);
          const detail =
            'detail' in offer
              ? String(offer.detail)
              : inspecting && target === warehouseLoad
                ? key !== 'KeyQ'
                  ? proofTerms(state)
                  : entry === 'trade'
                    ? state.guardTrade
                      ? 'Spend 2 gold to free Marcus. Lose the proof.'
                      : 'The guard releases Marcus. Lose the proof.'
                    : entry
                      ? 'Keep the cargo for sale. Lose the proof.'
                      : 'Protect Marcus. Give up the signature.'
                : key === 'KeyQ'
                  ? ''
                  : target === merchantHandoff && key === 'KeyE'
                    ? 'Use the ferry to get families out.'
                    : !route && target === watchFork
                      ? 'Deliver the full load to the mill for family passage. The yard evidence stays behind.'
                      : target === watchFork && key === 'KeyF'
                        ? 'Protect families while you seize the register.'
                        : target === watchFork && key === 'KeyE'
                          ? 'Enter South Hollow disguised as a collector.'
                          : '';
          if (detail) {
            button.className = 'ard-major';
            const line = document.createElement('small');
            line.textContent = detail;
            button.append(line);
          }
          if (
            ('outcome' in offer && winches(String(offer.outcome))) ||
            ('hold' in offer && offer.hold)
          ) {
            if ('outcome' in offer) k.textContent = 'Hold ' + k.textContent;
            button.onpointerdown = (e) => {
              if (e.button !== 0 || held || holdPointer !== undefined) return;
              act(key);
              if (held === key) {
                holdPointer = e.pointerId;
                actions.setPointerCapture(e.pointerId);
              }
            };
          } else button.onclick = () => act(key);
          return button;
        }),
      );
      if (signal?.outcome && route && !crossing) {
        const next = document.createElement('button');
        next.className = 'ard-major';
        const key = document.createElement('kbd');
        key.textContent = 'Enter';
        const detail = document.createElement('small');
        detail.textContent = 'The army is taking the last berth. Lead your allies to the ship.';
        next.append(key, 'Command the harbor', detail);
        next.onclick = () => command();
        actions.append(next);
      }
      last = signature;
    }
    const progress = keyProgress(state);
    const hideReceipt = progress > 0 || !!exchange;
    if (receipt.hidden !== hideReceipt) receipt.hidden = hideReceipt;
    // A quick second action can replace the receipt before the player has read the match.
    // Leave its controls and its own instructions in place while the disclosure finishes.
    if (!matched) disclosureLeft = undefined;
    else if (!receipt.hidden) disclosureLeft = Math.max(0, (disclosureLeft ?? 5) - dt);
    const lead =
      !route &&
      !exchange &&
      !searchingYard(state, p) &&
      !crewOffer &&
      !guidingCrew &&
      !offers.some((a) => a.key !== 'KeyG')
        ? recordsLead(state, p, helenaPresent(ctx, state))
        : undefined;
    const lifting = route?.split?.phase === 'loading';
    const ferry = route?.ferry;
    // Older saves keep the previous delivery instruction in the receipt.
    const duplicate =
      lifting ||
      ferry !== undefined ||
      (route?.split && message === 'One case away. Take the balance to the mill for 4 gold.');
    const phase = bookingPhase(state);
    const ahead = arrivalsLeft(state);
    const queue = !route && state.booking
      ? phase === 'secured'
        ? message === state.message && message.startsWith('The inner gate') ? '' : 'Marcus in holding · Pay key logged. '
        : (ahead ? ahead + ' ahead of Marcus' : 'Searching Marcus') + ' · ' +
          Math.ceil((bookingTicks - state.booking.ticks) / 60) + 's to lockup. '
      : '';
    const lines = payrollReceipt(queue + (checkpointWarning || (lead ?? (duplicate ? '' : message))), !!disclosureLeft);
    // The harbor reuses the receipt and replaces its children during command.
    if (disclosure.parentNode !== receipt) receipt.replaceChildren(disclosure, shipment);
    if (disclosure.textContent !== lines.family) disclosure.textContent = lines.family;
    if (shipment.data !== lines.shipment) shipment.data = lines.shipment;
    const status =
      signal?.lift && !signal.outcome && available.length
        ? 'Barrier raised ' + Math.round(signal.lift * 100) + '% · Hold to finish'
        : progress > 0
          ? 'Marcus reaching · ' + Math.round(progress * 100) + '%'
          : objective;
    const instruction = lifting
      ? 'Hold still while the porter lifts the case. Ride away to cancel.'
      : ferry !== undefined && ferry >= 1.8 && guidance[0].startsWith('Guard')
        ? 'Stay by the hoist until the boat lands.'
        : status;
    const work = physical.length && freightWork(state, physical[0]);
    const gesture = work === 'present'
      ? 'Slide the claim to the escort. Release to pay 2 gold and unchain Marcus.'
      : work ? work !== 'take'
      ? state.load === 'open'
        ? state.guardTrade && phase === 'secured'
          ? 'Marcus is in holding. Match the papers for proof.'
          : state.guardTrade && state.booking && state.gold >= 2
          ? 'Match for proof or reseal and bring 2 gold to the escort before lockup.'
          : state.guardTrade && state.gold >= 2
          ? 'Match the papers for proof or pull the lid shut to free Marcus for 2 gold.'
          : state.guardTrade ? 'Match the papers. You need 2 gold to free Marcus.'
          : state.caseOwner === 'player'
            ? 'Match the papers for proof or shut the lid to sell the cargo.'
            : 'Slide the docket to read the number for intake or shut the lid for sale.'
        : !physical.some(a => a.key === 'KeyE')
          ? 'Check the stamp again or move to the next crate.'
          : physical.some(a => a.key === 'KeyQ')
          ? 'Wipe the stamp quietly or lift the lid and risk breaking the seal.'
          : 'Lift the lid. Release when the grip turns green.'
      : 'Drag the red case toward you. Release to take the prison list.'
      : undefined;
    const currentGoal = exchange ? message : (hero.notice() ?? gesture ?? instruction);
    if (goal.textContent !== currentGoal) goal.textContent = currentGoal;
    const alternative =
      !route && !signal && (guidance[1] === 'Register' || guidance[2] === state.tomas);
    const primary =
      available.find(
        (a) =>
          (a.key === 'KeyE' || a.key === 'KeyR' || a.key === 'KeyG') &&
          !(alternative && 'hold' in a && a.hold && a.target !== state.tomas),
      ) ??
      (!route && !state.inspecting && available.find((a) => a.key === 'KeyQ'));
    const searching = !route && searchingYard(state, p);
    compass?.(
      true,
      searching ? undefined : primary ? primary.target : next?.[1],
      false,
      undefined,
      searching ? payrollArea(state) : undefined,
    );
    const [, name, target] = guidance;
    const handsBusy =
      state.untieBy ||
      exchange ||
      state.reachTicks !== undefined ||
      state.keyTicks != null ||
      state.unlocking > 0;
    if (physical.length || handsBusy || handoff === 'grille' || dispatch) {
      marker.hidden = true;
    } else if (!searching && primary && !raised && state.load !== 'open') {
      project(marker, primary.target, 2.3);
      const label =
        'hold' in primary && primary.hold && primary.target !== state.tomas && jailerWatching(state)
          ? '!'
          : primary.key.slice(-1);
      if (marker.textContent !== label) marker.textContent = label;
    } else if (
      !exchange &&
      !route &&
      !raised &&
      !state.informed &&
      !primary &&
      !state.driving &&
      target &&
      name &&
      (state.inspecting ||
        target === state.rook ||
        target === state.tomas ||
        target === state.prison ||
        name === 'Register' ||
        (state.freed && target === westCrossing))
    ) {
      project(
        marker,
        target === westCrossing ? state.marcus : target,
        name === 'Register' ? 0.55 : 2.35,
      );
      const label = target === westCrossing ? 'Marcus' : name;
      if (marker.textContent !== label) marker.textContent = label;
    } else if (!marker.hidden) marker.hidden = true;
    for (const [i, pin] of pins.entries()) {
      const offer = raised && available.find((a) => a.key === 'Digit' + (i + 1));
      if (!offer) {
        if (!pin.hidden) pin.hidden = true;
      } else {
        if (pin.title !== offer.label) {
          pin.title = offer.label;
          pin.setAttribute('aria-label', offer.label);
        }
        project(pin, offer.target, 2.25);
      }
    }
  }
  function settle() {
    intakeView.close();
    panel.hidden = false;
    releaseHold();
    overview(false);
    panel.classList.add('ard-settled');
    if (!commanding) {
      guide.hidden = marker.hidden = payment.hidden = true;
      cash.textContent = '';
      goal.textContent = 'The army kept the port. The ships have left.';
      receipt.textContent = state.freed ? 'Marcus is free.' : 'Marcus remains in custody.';
      panel.querySelector('footer')!.textContent = 'W A S D · Return along the road    Esc · Pause';
    }
  }
  return {
    update,
    save,
    settle,
    inPort: () => commanding,
    get crew() {
      return state.booking || (state.entry === 'expose' && state.freed) ? state : undefined;
    },
  };
}
