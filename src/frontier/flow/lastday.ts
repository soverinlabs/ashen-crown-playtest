import { flourDelivery } from './flourDelivery';
import { guardPledge } from './guardPledge';
import { streetDirector, prisonView } from './director';
import { streetGrip } from './streetGrip';
import { streetPreview } from './journal';
import { streetKey } from './streetKey';
import { contestedTurn } from './kitchenTurn';
import { canRedirect, crossingSeconds, marcusReply, returnSeconds } from '../../sim/ardea';
import { bookingTicks } from '../../sim/payroll';
import { serviceNumber } from '../../sim/ardea-evidence';
import {
  canReadKitchenCopy,
  copyCue,
  handclasp,
  harborEnd,
  steadyLoaf,
  streetStart,
  type IntroSnapshot,
  kitchenCopy,
  readKitchenCopy,
} from './kitchenCopy';
import { convoy, grainRun, grainMove, leftLever, pursuitAction, leverBend } from '../../sim/convoy';
import { arrestShot, harborFlight, kitchenShot, storyTime } from './harbor';
import { Group, Vector3, MathUtils } from 'three/webgpu';
import type { FrontierContext } from '../types';
import { payWagon, streetLedger, streetPayroll } from '../world/payroll';
import { escortAt, escortCorner, lanes, streetDeparture } from '../../sim/street-turn';
import { newPayroll, type OpeningEntry } from '../../sim/payroll';
import {
  cartWage,
  saveKitchen,
  prisonBend,
  intakeApproach,
  streetCues,
  warehouseChoices,
  warehousePlans,
  warehouseStep,
} from './firstSteps';
import { nextChoice } from './nextChoice';
import { kitchenFamilyWalkTicks, type HouseholdOrder } from '../../sim/household';
import { business, isFruit, liviaOffer } from '../../sim/market';
import { dock } from '../world/work';
import { cartHandle, liftDuration } from '../world/handcart';
import { seizure, family, officer, post, lane, homecoming } from '../world/seizure';
import { actFaces } from '../world/faces';
import { wagonControl } from './wagon';
import { speakToGuard } from './guard';
import './lastday.css';

// Times follow the physical beats in seizure.draw. Leave the bell and arrest room to play.
const exchange: [number, number, string, string][] = [
  [3.1, 6.35, 'Helena · Your mother', 'Veyra, back from the docks already? Steady this for me.'],
  [6.5, 10.25, 'Veyra · Dockworker', 'They’ve stopped the unloading, Mum. Look at the flag.'],
  [10.5, 12.08, 'Marcus · Your oldest friend in the Watch', 'Veyra. Here, before they see.'],
  [12.1, 15.48, 'Marcus', 'I took the pay key. Valerius has our wages.'],
  [15.55, 19.9, 'Marcus', 'The king died last night. Valerius wants Captain Lucan to hand him the port.'],
  [20, 22.95, 'Helena', 'Warships. If Lucan gives up Vera, they’ll sail straight in.'],
  [23.5, 26.8, 'Officer', 'Count the dockhands onto the wagon. One at a time!'],
  [27, 30.2, 'Helena', 'That last sack is tomorrow’s bread.'],
  [30.5, 33.7, 'Officer', 'Seize the flour. Post the order on this door.'],
  [34, 37.4, 'Marcus', 'Let him go. I’m Watch. You’ll have to take me first.'],
  [37.7, 40.3, 'Officer', 'Chain him to the cart.'],
  [41.4, 44.6, 'Marcus', 'Veyra! Stay with your mum!'],
];

export function lastDay(
  ctx: FrontierContext,
  field: HTMLElement,
  checkpoint: () => void,
  resume: () => void,
  turnTo: (yaw: number) => void,
  intercept: (entry?: OpeningEntry) => void,
  holdAction: (held: boolean) => void,
  player: () => import('../ride').Hero | undefined = () => undefined,
) {
  const scene = seizure(ctx),
    { sim, camera } = ctx;
  const turn = contestedTurn(ctx, scene.group, streetPreview);
  let contestSaved = false;
  let streetCheckpoint = '';
  const dialog = document.createElement('dialog'),
    card = document.createElement('aside'),
    pointer = document.createElement('div');
  dialog.className = 'ard-choice ard-opening';
  card.className = 'ard-task';
  pointer.className = 'ard-target';
  card.hidden = pointer.hidden = true;
  card.setAttribute('aria-live', 'polite');
  card.onpointerdown = (e) => {
    if (
      !e.isPrimary ||
      e.button !== 0 ||
      !(
        card.classList.contains('ard-lift') ||
        (e.target instanceof Element && e.target.closest('.ard-act'))
      )
    )
      return;
    e.preventDefault();
    card.setPointerCapture(e.pointerId);
    holdAction(true);
  };
  card.onlostpointercapture = () => holdAction(false);
  const alternative = document.createElement('div');
  alternative.className = 'ard-alternative';
  alternative.hidden = true;
  field.append(card, pointer, alternative);
  document.body.append(dialog);
  const day = () => sim.year.household!.day!;
  const project = (p: { x: number; z: number }, h = 2) =>
    new Vector3(p.x, ctx.terrain.heightAt(p.x, p.z) + h, p.z).project(camera);
  const viewIntake = prisonView(field, camera);
  const director = streetDirector(field.parentElement!.querySelector<HTMLElement>('.fr-cinema')!, camera);
  const showGrip = streetGrip(field.parentElement!.querySelector<HTMLElement>('.fr-cinema')!, turn, project);
  function labelMarcus() {
    const v = scene.marcusHead.project(camera);
    alternative.hidden = Math.abs(v.x) > 0.88 || Math.abs(v.y) > 0.88 || Math.abs(v.z) > 1;
    if (alternative.textContent !== 'Marcus') alternative.textContent = 'Marcus';
    alternative.style.left = (1 + v.x) * 50 + '%';
    alternative.style.top = (1 - v.y) * 50 + '%';
  }
  const commit = (action: HouseholdOrder['action'], after?: () => void) => {
    if (sim.order({ type: 'household', action })) return false;
    target = undefined;
    after?.();
    checkpoint();
    return true;
  };
  const intakeLead = () => day().leadSource === 'guard' || (day().leadSource === 'marcus' &&
    !!day().street && !day().street!.free && day().unlockedAt === undefined && convoy(day(), sim.year.tick).parked);
  const pledge = guardPledge(ctx, field, scene, (result, p) => {
    if (!streetLive() || distance(p) > 2.35) return;
    const pos = ctx.commander.position;
    turnTo(Math.atan2(p.x - pos.x, p.z - pos.z));
    if (result === 'learn') {
      const state = convoy(day(), sim.year.tick);
      if (!state.parked || state.age < 12) return;
      if (day().stage === 'choice' && p === scene.keyGuard.position && focus === 'follow' &&
        distance(scene.prisoner) <= 2.35) commit('day-follow');
      if (convoy(day(), sim.year.tick).canAsk)
        commit('day-learn', () => { ctx.handling = { action: 'greet', start: ctx.time }; });
    } else if (day().stage === 'lead' && intakeLead()) intercept(result);
  }, () => !!day().street && convoy(day(), sim.year.tick).intakeTicks * 60 >= bookingTicks);
  const rescue = streetKey(ctx, scene, player, commit);
  let handoff: { from: Vector3; aim: Vector3; fov: number; start: number } | undefined;
  const reply = document.createElement('div');
  reply.className = 'ard-caption ard-response';
  field.append(reply);
  const openingRow = document.createElement('section');
  const hint = document.createElement('footer');
  dialog.append(openingRow, hint);
  function showChoices(next: keyof typeof warehouseChoices) {
    dialog.setAttribute('aria-label', 'Choose a plan for the warehouse');
    hint.innerHTML = '<span><kbd>←</kbd> <kbd>→</kbd> Choose　<kbd>Enter</kbd> Select</span>';
    openingRow.replaceChildren();
    for (const [action, title, benefit, risk, path] of warehousePlans(next, day().leadSource)) {
      const b = document.createElement('button');
      b.className = 'ard-' + action;
      b.innerHTML =
        '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
        path +
        '"/></svg></i><strong>' +
        title +
        '</strong><span>' +
        benefit +
        '</span><small>' +
        risk +
        '</small>';

      b.onclick = () => {
        dialog.close();
        ctx.decisionFrozen = false;
        intercept(action);
      };
      openingRow.append(b);
    }
  }
  dialog.oncancel = (e) => e.preventDefault();
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    const buttons = openingRow.querySelectorAll('button');
    const current = Array.from(buttons).findIndex((b) => b === document.activeElement);
    buttons[current < 0 ? 0 : current ^ 1].focus();
  });
  const caption = document.createElement('div');
  caption.className = 'ard-caption';
  const loaf = steadyLoaf();
  const clasp = handclasp();
  const copy = kitchenCopy(() => readKitchenCopy(sim));
  const actions = { loaf, clasp, copy };
  type Contact = keyof typeof actions;
  const mark = document.createElement('button');
  mark.type = 'button';
  mark.className = 'ard-copy-mark';
  mark.setAttribute('aria-keyshortcuts', 'E');
  const hintGrip = document.createElement('span');
  mark.append(hintGrip);
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'ard-skip-view ard-skip-intro';
  skip.textContent = 'Skip introduction';
  const decline = document.createElement('button');
  decline.type = 'button';
  decline.className = 'ard-skip-view ard-decline';
  const paper = document.createElement('div');
  paper.className = 'ard-kitchen-copy';
  paper.setAttribute('role', 'status');
  paper.innerHTML = `Kitchen copy
    <div>Service ${serviceNumber}
      <strong>▰ ▰ ▰　✕</strong>
      <em>The ink has been scraped away.</em>
      Look for ${serviceNumber} in the clerk’s case.
    </div>`;
  mark.hidden = paper.hidden = skip.hidden = decline.hidden = true;
  field.parentElement!.querySelector('.fr-cinema')!.append(caption, mark, paper, skip, decline);
  const hand = new Vector3();
  let active: Contact | undefined;
  let idle = 0;
  let skipped = false;
  let writeIntro = false;
  let inputs: AbortController | undefined;
  let drag: { id: number; y: number } | undefined;

  function release() {
    if (active) actions[active].release();
    drag = undefined;
  }
  function closeContact() {
    release();
    inputs?.abort();
    active = undefined;
    mark.hidden = decline.hidden = true;
    writeIntro = true;
  }
  skip.onclick = () => {
    skipped = true;
    closeContact();
  };
  decline.onclick = () => {
    if (!active) return;
    actions[active].settle(false);
    closeContact();
  };
  function offerIntro(kind: Contact) {
    active = kind;
    idle = 0;
    writeIntro = true;
    const action = actions[kind];
    mark.dataset.contact = kind;
    mark.hidden = decline.hidden = false;
    mark.disabled = false;
    const instruction = kind === 'loaf' ? 'Draw the loaf down to steady it'
      : kind === 'clasp' ? 'Draw Marcus’s hand down to yours'
      : 'Pull down the loose corner';
    hintGrip.textContent = instruction + ' · or hold E';
    mark.setAttribute('aria-label', instruction);
    decline.textContent = kind === 'loaf' ? 'Leave it with Mum' : kind === 'clasp' ? 'Pass by' : 'Leave unread';
    inputs = new AbortController();
    const { signal } = inputs;
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
      if (e.code === 'Escape') return decline.click();
      if (mark.disabled || !(e.code === 'KeyE' || (e.target === mark && ['Space', 'Enter'].includes(e.code)))) return;
      e.preventDefault();
      action.hold(true);
    }, { signal });
    window.addEventListener('keyup', (e) => {
      if (['KeyE', 'Enter', 'Space'].includes(e.code)) action.hold(false);
    }, { signal });
    window.addEventListener('blur', release, { signal });
    document.addEventListener('visibilitychange', release, { signal });
  }
  mark.onpointerdown = (e) => {
    if (!active || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    mark.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, y: e.clientY };
    actions[active].pull(0);
  };
  const dragDistance = () => Math.max(36, Math.min(92, innerHeight * 0.11));
  mark.onpointermove = (e) => {
    if (!active || !drag || drag.id !== e.pointerId) return;
    actions[active].pull((e.clientY - drag.y) / dragDistance());
  };
  mark.onpointerup = (e) => {
    if (!active || !drag || drag.id !== e.pointerId) return;
    // Preserve a complete swipe even when both endpoints arrive in one frame.
    if (!mark.disabled && e.clientY - drag.y >= dragDistance()) {
      actions[active].pull(1);
      drag = undefined;
    } else release();
  };
  mark.onpointercancel = mark.onlostpointercapture = (e) => {
    if (e.pointerId === drag?.id) release();
  };

  function advanceIntro(seconds: number, dt: number) {
    if (turn.live || turn.returning) return seconds;
    if (day().turn) return Math.max(seconds, streetStart) + dt;
    if (skipped) return streetStart;
    if (document.querySelector('dialog[open]')) {
      release();
      return seconds;
    }
    const kind = loaf.result === null ? 'loaf' : clasp.result === null ? 'clasp' : 'copy';
    const action = actions[kind];
    if (kind === 'copy' && active) {
      const p = ctx.commander.position;
      const door = scene.introContact('copy', hand);
      mark.disabled = !canReadKitchenCopy(door.x - p.x, door.z - p.z);
      if (mark.disabled) release();
    }
    const next = action.advance(seconds, dt);
    if (action.waiting && !active) offerIntro(kind);
    if (active) {
      idle = action.engaged || action.progress ? 0 : idle + dt;
      if (action.taken) closeContact();
      else if (idle >= 5.5 || walkStart !== undefined) decline.click();
    }
    if (copy.result === false) return streetStart;
    return next;
  }
  function snapshot(seconds: number) {
    if (turn.live) return turn.snapshot();
    if (day().turn || seconds >= streetStart) return;
    return { intro: active ? actions[active].cue : seconds, loaf: loaf.result, clasp: clasp.result, copy: copy.result };
  }
  function resumeIntro(data: IntroSnapshot | ReturnType<typeof turn.snapshot>) {
    if (!data || typeof data !== 'object') return 0;
    if (!('intro' in data)) {
      if (!turn.resume(data)) return 0;
      director.resume(turn.encounter);
      return streetStart;
    }
    if (!Number.isFinite(data.intro) || data.intro < 0 || data.intro > streetStart) return 0;
    for (const key of ['loaf', 'clasp', 'copy'] as const) {
      const value = data[key];
      if (value !== null && (typeof value !== 'boolean' || data.intro < actions[key].cue)) return 0;
      if (value === null && data.intro > actions[key].cue) return 0;
    }
    if (data.copy && day().evidence?.sources.kitchen !== serviceNumber) return 0;
    for (const key of ['loaf', 'clasp', 'copy'] as const) {
      const value = data[key];
      if (value !== null) actions[key].settle(value);
    }
    previousTime = storyTime(data.intro);
    return data.intro;
  }
  function showCopy(time: number) {
    const age = time - copyCue;
    paper.hidden = !copy.progress || age >= 4.15 || skip.hidden;
    if (!active && paper.hidden) return;
    const v = scene.introContact(active ?? 'copy', hand).project(camera);
    const x = (1 + v.x) * 50;
    const y = (1 - v.y) * 50;
    mark.style.left = x + '%';
    mark.style.top = y + '%';
    mark.style.setProperty('--offset', MathUtils.clamp(x, 26, 74) - x + 'vw');
    mark.style.setProperty('--grip', (active ? actions[active].progress : 0) * 100 + '%');
    if (paper.hidden) return;
    paper.classList.toggle('ard-read', copy.taken);
    const p = MathUtils.smoothstep(copy.progress, 0, 1);
    paper.style.left = MathUtils.lerp(x, 50, p) + '%';
    paper.style.top = MathUtils.lerp(y, 53, p) + '%';
    paper.style.transform = `translate(-50%, -50%) rotate(${16 * p - 19}deg) scale(${0.08 + 0.92 * p})`;
    paper.style.opacity = String((1 - MathUtils.smoothstep(age, 3.65, 4.15)) * Math.min(1, 3 * p));
  }
  const escortArrival = 23;
  let previousTime = 0;
  let pendingDeparture: ReturnType<typeof streetDeparture>;
  let walkStart: number | undefined;
  let cartOutcome: string | undefined;
  let stepView: { from: Vector3; facing: typeof camera.quaternion } | undefined;
  function cinema(
    time: number,
    harbor: (s: number) => void,
    audio: Pick<ReturnType<typeof import('./sound').sound>, 'claim' | 'street'>,
  ) {
    const street = turn.live ? turn.encounter : undefined;
    const duty = street?.duty;
    const working = duty && duty.stage !== 'done';
    if (street && turn.live) {
      // Continue resumes the physical attempt, including any stock already lost.
      const crossing = street.follow === 'wheel' && street.phase === 'follow'
        ? [street.witness, street.lead.z < 0, street.rail].join(':')
        : '';
      const point = [street.phase, street.custody, crossing, duty?.stage, duty?.shared, duty?.released].join(':');
      if (streetCheckpoint !== point) {
        streetCheckpoint = point;
        checkpoint();
      }
    } else if (turn.live && turn.aid.phase === 'contest' && !contestSaved) {
      contestSaved = true;
      checkpoint();
    }
    if (contestSaved && day().turn?.aid) {
      contestSaved = false;
      stepView = { from: camera.position.clone(), facing: camera.quaternion.clone() };
      walkStart = ctx.time;
      checkpoint();
    }
    if (writeIntro && !turn.live) {
      writeIntro = false;
      checkpoint();
    }
    const t = day().turn?.aid ? 45 : Math.min(45, storyTime(day().turn ? time : Math.min(time, copyCue)));
    scene.introduction.loaf = loaf.progress;
    scene.introduction.passedHand = clasp.result === false;
    const walkable = t >= escortArrival || walkStart !== undefined;
    if (!turn.live && t >= escortArrival) turn.restore();
    else if (walkable) turn.contactsAtTurn();
    scene.draw(t, walkable, turn.live ? turn.aid : undefined, turn.body, street, turn.guard, director.costAge);
    const at = day().decoyAt;
    if (at !== undefined && previousTime < at + 0.001 && t >= at + 0.001) audio.street('whistle');
    if (t < 45) {
      const crossed = (cue: number) => previousTime < cue && t >= cue;
      if (crossed(15)) audio.claim();
      if (t > 24 && t < 29 && crossed(24 + Math.floor((t - 24) / 0.4) * 0.4)) audio.street('step');
      if (crossed(33.25) || crossed(34.46)) audio.street('paint');
      if (crossed(41.6)) audio.street('cart');
    }
    previousTime = t;
    const outcome = walkStart !== undefined && ctx.time - walkStart < 2.25 ? cartOutcome : undefined;
    const line = turn.live || outcome || day().turn?.aid ? undefined : exchange.find(([start, end]) => t >= start && t < end);
    actFaces(ctx.scene, t, line);
    if (turn.live) streetCrew.visible = wages.visible = !working;
    if (turn.live || day().turn) stageWages(t);
    if (walkable && wages.visible) ctx.terrain.solids?.wagon(wages.position, contacts, false);
    const label =
      duty && street?.phase !== 'done' ? '' : turn.live || turn.returning
        ? turn.label()
        : outcome ?? (time < 8 ? 'Vera · Port of Ardea' : (line?.[3] ?? ''));
    caption.classList.toggle('ard-lift', turn.live);
    if ((caption.firstChild?.nodeValue ?? '') !== label) {
      caption.textContent = label;
      if (time < 8) caption.dataset.speaker = 'Veyra · Dockworker';
      else if (line) caption.dataset.speaker = line[2];
      else delete caption.dataset.speaker;
    }
    if (turn.live) {
      const speech = street?.follow === 'push' && turn.aid.helper && street.phase === 'follow' && turn.cart.speed < 0.15
        ? (street.custody === 'aboard' ? 'Porter' : 'Marcus') + ' · I’ve got this side. Push again!'
        : working || !street || street.age > 3.5 ? ''
        : street.phase === 'lift' ? 'Mum · Help Marcus get our flour through!'
        : street.phase === 'contest' ? street.age < 1.45
          ? 'Officer · Watch! Seize the flour.'
          : 'Guard · You withhold our wages and want us to rob Helena?'
        : street.phase === 'run' ? 'Marcus · Keep him off me!'
        : street.phase === 'escort' ? 'Officer · Get him aboard!'
        : street.phase === 'follow' && street.follow === 'cross' ? 'Marcus · Hold him there! I’ll get the flour.'
        : street.phase === 'follow' && street.stock === 'taken' ? 'Mum · They took our flour!'
        : '';
      if (caption.dataset.speaker !== speech) caption.dataset.speaker = speech;
    }
    skip.hidden = time >= streetStart || !!day().turn;
    if (time < harborEnd) return harbor(time);
    ctx.mode = 'cinematic';
    camera.fov = 49 - 4 * copy.progress * (1 - MathUtils.smoothstep(time - copyCue, 0, 0.8));
    camera.updateProjectionMatrix();
    // Stay on the street side of the action. Track the arrest into the playable frame.
    const ease = (a: number, b: number) => MathUtils.smoothstep(t, a, b);
    const yard = ctx.terrain.heightAt(-257, 3);
    function shot(x: number, z: number, d: number, slide: number, height = 1.1, pitch = 0.58) {
      camera.position.set(x + slide, yard + d * pitch, z - d);
      camera.lookAt(x, yard + height, z);
    }
    if (street && working) {
      // Keep the counter, cart handles and both ends of the load in view.
      const span = Math.max(4.5, 8 / camera.aspect);
      const focus = MathUtils.smoothstep(street.player.z, 1.85, 3.23);
      const x = MathUtils.lerp(-256.65, (street.player.x + street.worker.x) / 2, focus);
      const z = MathUtils.lerp(0.12, 2.85, focus);
      const d = MathUtils.lerp(Math.max(6.1, 10.9 / camera.aspect), span, focus);
      camera.position.set(x + d * 0.65, yard + d * (1.48 - 0.6 * focus), z - d);
      camera.lookAt(x, yard + 0.9, z);
    } else if (street) {
      // Look across the arrest instead of lining up the two soldiers behind Veyra.
      const span = Math.max(6.1, 10.9 / camera.aspect);
      // Track the escort, then the player closing the gap. Keep the road axis
      // fixed so steering never reverses as the player rounds the wagon.
      const escort = street.phase === 'escort' || street.custody === 'aboard'
        ? MathUtils.smoothstep(street.marcus.x, -257.5, -252.2) : 0;
      const close = escort * MathUtils.smoothstep(street.player.x, -257, -250);
      const x = MathUtils.lerp(-256.65, street.cage.x - 2.2 + close * 2.1, escort);
      const z = 0.12 + close * street.player.z * 0.37;
      const contest = street.phase === 'contest' ? MathUtils.smoothstep(street.age, 0, 1.3) :
        street.phase === 'run' || street.phase === 'escort' && street.held > 0.58
          ? 1 - MathUtils.smoothstep(street.age, 0, 1.3) : 0;
      const d = span * (1 - 0.2 * contest - 0.28 * close);
      camera.position.set(x + d * (0.65 - 0.48 * contest - 0.54 * close),
        yard + d * (1.48 + 0.17 * close), z - d * (1 - 0.73 * close));
      camera.lookAt(x, yard + 0.9, z);
    } else if (turn.live || turn.returning) {
      const followX = ctx.commander.position.x + (turn.cartOffset?.x ?? 0);
      const x = MathUtils.clamp(followX + 1.8, -259.6, -257.6);
      const close = MathUtils.smoothstep(turn.aid.restraint, 0, 1);
      const contest = turn.aid.phase === 'lift' ? 0
        : turn.aid.phase === 'contest' ? MathUtils.smoothstep(turn.aid.age, 0, 1.5) : 1;
      shot(MathUtils.lerp(x, -256.6, close), 0.65 - 0.55 * contest,
        7.25 + 0.7 * contest + 1.45 * close, -1, 0.88, 0.86);
    } else if (walkStart !== undefined && stepView) {
      // Keep the road and the approaching prisoner in view when leaving the
      // handles. Never fly away over the harbor while the player is steering.
      const walking = ctx.time - walkStart;
      arrestShot(
        camera,
        t,
        yard,
        ctx.commander.position,
        Math.max(1.57, walking),
        scene.marcusPosition,
      );
      const blend = 1 - MathUtils.smoothstep(walking, 0, 0.82);
      camera.position.lerp(stepView.from, blend);
      camera.quaternion.slerp(stepView.facing, blend);
    } else if (t < 15) {
      kitchenShot(camera, t, yard);
    } else if (t < 20) {
      const drop = ease(15, 20);
      shot(-259.5 + 1.3 * drop, 4.6, 6 + drop, 0.8 - drop, 3.6 - 2.25 * drop);
    } else {
      const walking = walkStart === undefined ? 0 : ctx.time - walkStart;
      arrestShot(camera, t, yard, ctx.commander.position, walking, scene.marcusPosition);
    }
    if (!street && (time < 8 || (t >= 20 && t < 23)) && walkStart === undefined) harborFlight(camera, time);
    // Hiding the grip releases pointer capture. Preserve the choice made on that frame.
    pendingDeparture ??= street && streetDeparture(street, turn.cart);
    const departure = pendingDeparture;
    director.frame(street, !!departure, ctx.time, yard, scene.marcusPosition);
    caption.hidden = director.blocking;
    camera.updateMatrixWorld();
    showGrip(turn.live && !departure && !director.blocking);
    showCopy(time);
    if (director.blocking) return;
    if (!departure && (t < 45 || (day().turn?.aid && time < 55))) return;
    if (!day().arrestSeen)
      commit(departure ?? 'day-street', () => {
        if (departure) {
          pendingDeparture = undefined;
          turn.finish();
          // Even zero cart speed takes control away from the walking controller.
          ctx.handling = undefined;
        }
        const from = camera.position.clone();
        const aim = camera
          .getWorldDirection(new Vector3())
          .multiplyScalar(from.distanceTo(ctx.commander.position))
          .add(from);
        handoff = { from, aim, fov: camera.fov, start: ctx.time };
        resume();
      });
  }
  const wagon = wagonControl(ctx, lane, checkpoint);
  let intakeSaved = false,
    lifting = false,
    last = '',
    checked = -1;
  const lever = { x: -230, z: 2.25 };
  const staged = newPayroll(undefined, 4, undefined, true);
  const payroll = staged.wagon;
  const payCart = payWagon();
  const wages = payCart.body;
  wages.position.set(payroll.x, ctx.terrain.heightAt(payroll.x, payroll.z) + 0.5, payroll.z);
  wages.rotation.y = Math.PI / 2;
  wages.visible = false;
  const streetCrew = new Group();
  scene.group.add(wages, streetCrew);
  let placeCrew: ReturnType<typeof streetPayroll> | undefined;
  let deskPlaced = false;
  function stageWages(t = 45) {
    placeCrew ??= streetPayroll(ctx, streetCrew, staged, wages);
    // Keep the soldier at the shafts until Marcus passes the driver.
    if (turn.live || day().turn?.aid) {
      staged.tomas.x = -254;
      staged.tomas.z = -2.45;
    }
    staged.escort = escortAt(
      Math.min(turn.escortDistance, escortCorner + Math.max(0, t - 9.8) * 1.35),
    );
    if (turn.live && turn.encounter) {
      const { pay } = turn.encounter;
      staged.wagon = pay;
      staged.escort = { x: pay.x - 1.47, z: pay.z - 0.23 };
      wages.position.set(pay.x, ctx.terrain.heightAt(pay.x, pay.z) + 0.5, pay.z);
      payCart.roll(pay.x - payroll.x);
    }
    placeCrew(ctx.time);
  }
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  const mother = { x: -258.15, z: 3.3 };
  const street = { payroll, follow: scene.prisoner, deal: officer, home: cartHandle, flour: mother };
  const choices = Object.keys(street) as (keyof typeof street)[];
  function available(key: keyof typeof street) {
    const result = day().street;
    return key === 'flour' ? result?.flour
      : !result?.free || (key !== 'follow' && key !== 'payroll');
  }
  let focus: keyof typeof street = 'follow';
  const canDeliver = () => streetLive() && day().stage === 'choice' && focus === 'flour' &&
    !!day().street?.flour && !ctx.commander.mounted && distance(mother) <= 2.35;
  const flour = flourDelivery(ctx, scene, field, canDeliver, () => canDeliver() &&
    commit('day-flour', () => {
      const {x,z} = ctx.commander.position;
      turnTo(Math.atan2(mother.x - x, mother.z - z));
      ctx.handling = { action: 'workshop', start: ctx.time };
    }));
  let openedStreet = false;
  // The pay wagon starts in reach. Keep the arrest in focus until the player acts.
  let inspecting = true;
  let lastX: number | undefined, lastZ: number | undefined;
  function lookAround() {
    const options = choices.filter(available);
    focus = options[(options.indexOf(focus) + 1) % options.length];
    inspecting = true;
  }
  function objective() {
    const { stage } = day();
    const { earlyHearing, canHear, canAsk, blocked, canBlock, stopped, parked, intakeTicks } = convoy(day(), sim.year.tick);
    const booked = !!day().street && intakeTicks * 60 >= bookingTicks;
    if (stage === 'choice' && day().arrestSeen) {
      const result = day().street;
      if (!result && !openedStreet && day().turn) {
        openedStreet = true;
        const held = lanes(day().turn!);
        if (held.pay && !held.prison) focus = 'payroll';
      }
      if (result && !openedStreet) {
        openedStreet = true;
        if (result.flour) focus = 'flour';
        else if (result.free) focus = 'home';
      }
      if (focus === 'flour')
        return [mother, result?.free ? 'Marcus is free · Flour saved' : 'Marcus detained · Flour saved',
          'Offer the flour to keep the kitchen. The last load will be gone.',
          'Trade flour for the kitchen', 'day-flour'] as const;
      const [title, detail, verb] = streetCues[focus];
      if (focus === 'follow' && result && day().trailedAt !== undefined && !parked)
        return [scene.prisoner, 'Marcus saw you at the rail',
          'The guard knows your side. Reach the other wheel to hear Marcus.',
          'Take up the pursuit', 'pursue'] as const;
      if (focus === 'follow' && result && !result.free) {
        const path = intakeApproach(ctx.commander.position);
        if (path && (parked || scene.prisoner.x > ctx.commander.position.x + 3 ||
            (ctx.commander.position.z < -3 && distance(scene.prisoner) > 4))) {
          return [path.point, 'Follow Marcus', path.cue, '', ''] as const;
        }
        if (parked && ctx.commander.position.x > -229.15)
          return [scene.prisoner, 'Riverside prison · Intake',
            booked ? 'The gate closed. Ask the escort for the prison list.'
              : 'The clerk is searching the queue. Reach the escort before Marcus goes inside.',
            'Check on Marcus', 'follow'] as const;
      }
      if (focus === 'follow' && distance(scene.prisoner) > 2.35) {
        const bend = prisonBend(ctx.commander.position);
        if (bend)
          return [
            bend,
            title,
            'Go around the pay wagon. Reach the cage to follow Marcus.',
            '',
            '',
          ] as const;
      }
      return [street[focus], result?.free ? 'Marcus is free · ' + title : title, detail, verb, focus] as const;
    }
    if (
      blocked &&
      stage === 'lead' &&
      day().turn &&
      day().leadSource === 'marcus' &&
      distance(lever) > 2.35
    ) {
      const d = day();
      if (d.unlockedAt === undefined) {
        const lock = d.keyTakenAt !== undefined;
        if (!lock && !rescue.active) {
          const hip = rescue.stance(false);
          if (rescue.watched && distance(hip) <= 2.35)
            return [
              hip,
              'The guard can see you',
              'Circle behind him. The key hangs from his belt.',
              'Try to grab the key',
              'key',
            ] as const;
          if (!rescue.inReach && !ctx.commander.mounted)
            return [hip, 'Get behind the guard', 'Move close to the key on his belt.', '', ''] as const;
        }
        return [
          rescue.stance(lock),
          lock ? 'Free Marcus from the chain' : 'Take the brass key',
          lock
            ? 'Reach the lock behind the cage.'
            : 'Lift the key from his belt. Let go to back off.',
          lock ? 'Hold to turn the key' : 'Hold to take the key',
          lock ? 'lock' : 'key',
        ] as const;
      }
      if (d.coveredAt === undefined && sim.year.tick + sim.alpha - d.unlockedAt < 3.6) {
        return [
          { x: -235.55, z: 1.55 },
          'Keep the guard off Marcus',
          'Cut in behind Marcus. Block the guard on foot.',
          '',
        ] as const;
      }
      const corner = leverBend(ctx.commander.position, d.coveredAt !== undefined);
      if (corner)
        return [
          corner,
          'Reach the grain lever',
          'Go around the wheels to open the road for Livia.',
          '',
        ] as const;
    }
    if (blocked && (stage === 'lead' || distance(lever) <= 2.35))
      return [
        lever,
        day().coveredAt !== undefined
          ? 'Marcus can guide the yard crew'
          : day().unlockedAt !== undefined
            ? 'The guard cut Marcus off'
            : stage === 'lead'
              ? 'Livia’s grain is held up'
              : 'Grain delivery on hold',
        stage === 'lead'
          ? day().unlockedAt !== undefined
            ? 'Open the barrier to move the grain.'
            : 'Open for Livia, or go behind the cage to take the key.'
          : 'Get close to Marcus to hear him, or let both carts through.',
        'Open the road',
        'day-unblock',
      ] as const;
    switch (stage) {
      case 'home':
        return [
          cartHandle,
          `Save the kitchen · ${sim.year.realms.player.gold} of 10 gold`,
          'Help Livia, the fish seller · ' + cartWage,
          'Hold to lift Livia’s cart',
          'day-lift',
        ] as const;
      case 'pay':
        return [
          officer,
          'Keep our home',
          'Return and ' + saveKitchen + (day().street?.free ? '. Marcus is free.' : '. Marcus stays in custody.'),
          'Discuss the price',
          'day-pay',
        ] as const;
      case 'follow': {
        if (parked) {
          const outside = !day().street && ctx.commander.position.x < -230;
          const path = day().street && !outside && intakeApproach(ctx.commander.position);
          if (path) return [path.point, 'Follow Marcus', path.cue, '', ''] as const;
          return [
            outside ? post : scene.keyGuard.position,
            outside ? 'Ask at the checkpoint' : 'Riverside prison · Intake',
            outside
              ? 'They’ve stopped Marcus at intake. Ask the guard at the barrier about his transfer.'
              : booked ? 'Marcus is in holding. Ask for his transfer record.'
                : 'Marcus is still chained to the cart. Speak to the guard beside him.',
            'Ask about Marcus',
            'day-learn',
          ] as const;
        }
        if (earlyHearing) {
          const side = ctx.commander.position.z < scene.prisoner.z ? -1 : 1;
          return [
            { x: scene.prisoner.x - 0.68, z: scene.prisoner.z + side * 1.57 },
            'The guard followed the wages', 'Walk beside either wheel before the guard catches up.', '', '',
          ] as const;
        }
        const side = day().guardedSide;
        if (side && !blocked && (!canAsk || canHear) && !(canBlock && distance(lever) <= 2.35)) {
          const wheel = { x: scene.prisoner.x - 0.68, z: -side * 1.57 };
          return [
            wheel,
            day().decoyAt !== undefined ? 'The guard took the bait' : 'The escort spotted you',
            side === 1
              ? 'Reach the left wheel. Stay alongside Marcus through the gate.'
              : 'Reach the right wheel. Stay alongside Marcus through the gate.',
            '',
            '',
          ] as const;
        }
        if (canBlock)
          return [
            lever,
            'Follow Marcus',
            'Stay close, or sprint to the lever (Shift + ↑). Talking at a stop alerts the mill guard.',
            'Stop both carts',
            'day-block',
          ] as const;
        if (blocked) {
          const wheel = {
            x: scene.prisoner.x - 0.68,
            z: scene.prisoner.z + (ctx.commander.position.z < scene.prisoner.z ? -1.57 : 1.57),
          };
          return [
            wheel,
            'Move beside either wheel',
            stopped
              ? 'Get close to hear Marcus. The escort will warn the mill.'
              : 'Stay beside Marcus when the prison cart stops.',
            '',
            '',
          ] as const;
        }
        return !canAsk || canHear || ctx.commander.position.x > post.x
          ? ([scene.prisoner, 'Follow Marcus', 'Stay close to the prison cart', '', ''] as const)
          : ([
              post,
              'Follow Marcus',
              'Ask the guard at the barrier where they’re taking Marcus',
              'Ask about Marcus',
              'day-learn',
            ] as const);
      }
      case 'deal':
        return [
          officer,
          'Get Mum out',
          'Ask the officer to let Mum through Ardea’s gate.',
          'Ask for passage',
          'day-accept',
        ] as const;
      case 'move':
        return [
          wagon.handle(),
          'Make room for Mum',
          ctx.wagonPush
            ? ctx.wagonPush.ready
              ? wagon.atBrake()
                ? 'The wheel caught. Hold ↑ to clear the army’s way or jam it for the neighbors.'
                : day().wagonBrake
                  ? 'Push to the mark to get Mum through.'
                  : 'Push to the axle stop. You can block the army there.'
              : 'Taking hold of the wagon…'
            : day().wagonBrake === 'jam'
              ? 'Axle jammed. Take hold again and push to the mark. Mum can pass, the army will stall.'
              : day().wagonBrake === 'clear'
                ? 'Axle free. Push to the mark. The army can follow Mum.'
                : 'Stand behind the supply wagon.',
          day().wagonBrake ? 'Grip again' : 'Take hold',
          'day-grip',
        ] as const;
    }
  }
  const distance = (p: { x: number; z: number }) =>
    Math.hypot(p.x - ctx.commander.position.x, p.z - ctx.commander.position.z);
  function act(
    lift: (finish: (ok: boolean) => void, raising: boolean) => void,
    face: (a: number) => void,
  ) {
    const step = warehouseRoute();
    if (step && step !== 'lever') return;
    const task = objective();
    if (!task || lifting) return;
    const [p, , , , action] = task;
    if (!action || (action !== 'pursue' && distance(p) > 2.35)) return;
    if (action === 'key' || action === 'lock') return rescue.take(action === 'lock');
    if (action === 'day-flour') return;
    if (action === 'payroll') return intercept();
    if (action === 'follow' || action === 'pursue') {
      const atIntake = day().street && convoy(day(), sim.year.tick).parked;
      const { x, z } = ctx.commander.position;
      commit('day-follow', () => face(atIntake ? Math.atan2(p.x - x, p.z - z) : 1.61));
      return;
    }
    if (
      ctx.commander.mounted &&
      (action === 'home' || action === 'day-grip' || action === 'day-lift')
    )
      return;
    if (action === 'day-block' || action === 'day-unblock') {
      if (commit(action)) {
        face(Math.atan2(p.x - ctx.commander.position.x, p.z - ctx.commander.position.z));
        ctx.handling = { action: 'workshop', start: ctx.time };
      }
      return;
    }
    if (action === 'day-grip') return wagon.take();
    if (action === 'day-learn' && convoy(day(), sim.year.tick).parked) return;
    if (action === 'deal' || action === 'day-accept' || action === 'day-learn' || action === 'day-pay') {
      const { x, z } = ctx.commander.position;
      face(Math.atan2(p.x - x, p.z - z));
      speakToGuard(ctx, action === 'deal' ? 'day-accept' : action, (answer) => {
        // Walking away from an offer leaves every intervention available.
        if (action === 'deal' && !commit('day-deal')) return;
        commit(answer, () => {
          // Face the chosen route before saving so forward works after Continue too.
          if (answer === 'day-accept' || answer === 'day-pass') face(1.75);
          if (answer === 'day-bargain') face(-2.616);
          if (answer === 'day-pay') face(Math.atan2(lever.x - x, lever.z - z));
          ctx.handling = { action: 'greet', start: ctx.time };
        });
      });
      return;
    }
    if (action === 'home' || action === 'day-lift') {
      lifting = true;
      lift((ok) => {
        lifting = false;
        if (!ok || (action === 'home' && !commit('day-home'))) return;
        commit('day-lift');
      }, true);
    }
  }
  const alley = { x: -264.98, z: 6.5 };
  const familyStop = () => (day().stage === 'safe' ? alley : family);
  function faceRecipient(feed: boolean) {
    const at = feed ? familyStop() : post;
    const p = ctx.commander.position;
    turnTo(Math.atan2(at.x - p.x, at.z - p.z));
  }
  const plans = nextChoice(ctx, (id) => {
    ctx.decisionFrozen = false;
    if (id === 'pack-family' || id === 'pack-guard') {
      const feed = id === 'pack-family';
      commit(feed ? 'day-rations-family' : 'day-rations', () => {
        ctx.handling = { action: 'workshop', start: ctx.time };
        faceRecipient(feed);
      });
      return;
    }
    if (id === 'leave' && day().stage !== 'safe') return;
    if (id !== 'work' && id !== 'marcus' && id !== 'family' && id !== 'leave') return;
    commit(`day-plan-${id}`, () => {
      if (id === 'leave') return;
      const at = id === 'work' ? cartHandle : mother;
      const p = ctx.commander.position;
      turnTo(Math.atan2(at.x - p.x, at.z - p.z));
    });
  });
  // Keep an existing household or delivery in progress on its saved path.
  function warehouseRoute() {
    const h = sim.year.household!;
    const d = day();
    if (
      d.resolved === undefined ||
      h.atWar ||
      h.mission ||
      h.cargo ||
      sim.year.winner ||
      d.plan ||
      d.bread ||
      d.shipment ||
      d.rationsAt !== undefined ||
      d.toldHelenaAt !== undefined ||
      d.listedAt !== undefined ||
      (d.releasedAt !== undefined && !d.street?.free) ||
      d.familyAt !== undefined
    )
      return;
    return warehouseStep(d, sim.year.tick);
  }
  function streetLive() {
    return (
      sim.speed > 0 &&
      !document.hidden &&
      !ctx.decisionFrozen &&
      !document.querySelector('dialog[open]')
    );
  }
  function grainControl() {
    const d = day();
    return d.stage === 'safe' && d.arrestSeen && !d.grainOrder && scene.paymentComplete;
  }
  function grainOrder(code: string) {
    const {x,z}=ctx.commander.position;
    if (code !== 'KeyR' && code !== 'KeyT') return false;
    if (
      streetLive() &&
      distance(lever) <= 2.35 &&
      commit(`day-grain-${code === 'KeyR' ? 'watch' : 'mill'}:${Math.round(x*100)}:${Math.round(z*100)}`)
    ) {
      const p = ctx.commander.position;
      turnTo(Math.atan2(lever.x - p.x, lever.z - p.z));
      ctx.handling = { action: 'workshop', start: ctx.time };
    }
    return true;
  }
  function afterStreet(
    route: keyof typeof warehouseChoices,
    age: number,
    visible: boolean,
    yaw: number,
  ) {
    const d = day();
    const crossing = route === 'passage';
    const run = route === 'safe' ? grainRun(d, sim.year.tick) : undefined;
    if (run && run.phase !== 'lost' && run.phase !== 'recovered' && !(run.phase === 'protected' && run.age >= 10)) {
      const { x, z } = ctx.commander.position;
      const cx = Math.round(x * 100), cz = Math.round(z * 100);
      if (visible && streetLive() && grainMove(d, sim.year.tick, cx / 100, cz / 100))
        commit(`day-grain-at:${cx}:${cz}`);
      const covering = run.phase === 'cover';
      const mill = d.grainOrder === 'mill';
      const around = mill && covering && x < -229.6;
      const goal = around ? {x: -230, z: 3.65} : covering ? run.cover : run.landing;
      const dist = distance(goal);
      const bearing = Math.atan2(goal.x-x,goal.z-z) - Math.PI/2 + yaw;
      const arrow = ['↑','↖','←','↙','↓','↘','→','↗'][Math.round(bearing * 4/Math.PI + 8) % 8];
      const protectedLoad = run.phase === 'protected';
      activeStep = undefined;
      target = ctx.toSim(goal);
      card.hidden = !visible;
      alternative.hidden = true;
      field.classList.toggle('ard-active', visible);
      reply.textContent = '';
      const v = project(goal, 1.65);
      pointer.hidden = !visible || protectedLoad || Math.abs(v.x) > .94 || Math.abs(v.y) > .91 || Math.abs(v.z)>1;
      pointer.style.left = (1+v.x)*50+'%';
      pointer.style.top = (1-v.y)*50+'%';
      const recall = covering && run.age < 5 && distance(lever) <= 2.35;
      const holding = covering && dist <= 1.12 && leftLever(d, cx / 100, cz / 100);
      const title = protectedLoad
        ? mill ? 'The mill gets the grain' : 'The Watch gets the grain'
        : covering ? 'Protect the porter' : 'Recover half the grain';
      const instruction = protectedLoad
        ? mill
          ? 'Take the weapons cart to the mill. A full load earns 8 gold and a ferry for the families.'
          : 'Take the weapons cart down the army road. The Watch will help you stop the inspector.'
        : around
          ? 'Go around the end of the red rail. Get between the guard and the porter.'
          : holding
            ? 'Stay here to block the guard while the porter lifts the sack.'
            : covering
              ? 'Stand at the gold marker to stop the guard from taking the sack.'
              : 'The guard seized the sack. Meet the porter at the marker to save one family crossing.';
      // Moving a few centimetres changes the distance, not the instruction or button.
      const html = '<strong>' + title + '</strong>' + instruction +
        (protectedLoad ? '' : '<b data-bearing></b>') +
        (recall ? '<button class="ard-look" type="button" data-recall><kbd>R</kbd> ' +
          (d.grainFee ? 'Recall the driver without a refund' : 'Recall the driver to change the order') +
          '</button>' : '');
      if (last !== html) {
        card.innerHTML = last = html;
        const button = card.querySelector<HTMLButtonElement>('[data-recall]');
        if (button) button.onclick = () => offer('KeyR');
      }
      const bearingLine = card.querySelector<HTMLElement>('[data-bearing]');
      if (bearingLine) {
        const label = holding ? 'Hold your position' : arrow + ' · ' + dist.toFixed(1) + ' m';
        if (bearingLine.textContent !== label) bearingLine.textContent = label;
      }
      return;
    }
    if (route === 'safe' && grainControl()) {
      const impounded = !d.grainFee && convoy(d, sim.year.tick).impounded;
      const dist = distance(lever);
      target = ctx.toSim(lever);
      activeStep = undefined;
      alternative.hidden = true;
      card.hidden = !visible;
      field.classList.toggle('ard-active', visible);
      reply.textContent = '';
      const v = project(lever, 2.25);
      pointer.hidden =
        !visible || Math.abs(v.x) > 0.94 || Math.abs(v.y) > 0.91 || Math.abs(v.z) > 1;
      pointer.style.left = (1 + v.x) * 50 + '%';
      pointer.style.top = (1 - v.y) * 50 + '%';
      const pos = ctx.commander.position;
      const bearing = Math.atan2(lever.x - pos.x, lever.z - pos.z) - Math.PI / 2 + yaw;
      const arrow = ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'][
        ((Math.round((bearing * 4) / Math.PI) % 8) + 8) % 8
      ];
      const watch =
        impounded && sim.year.realms.player.gold < 2
          ? 'You need 2 gold to supply the Watch. You can still return the grain to the mill.'
          : '<b><button type="button" class="ard-look" data-grain="KeyR"><kbd>R</kbd> Supply the Watch · ' +
            (impounded ? '2 gold' : 'permit') +
            '</button></b>The Watch can stop the inspector. Bring proof and a full load to keep guards at the port.';
      const html =
        '<strong>' +
        (impounded ? 'Who gets Livia’s grain?' : 'Get Livia’s grain past the guard') +
        '</strong>' +
        (dist > 2.35
          ? 'Reach the gate lever to choose who gets the grain. Protect the porter once he sets out.<b>' +
            arrow +
            ' · ' +
            Math.round(dist) +
            ' m</b>'
          : watch +
            '<b><button type="button" class="ard-look" data-grain="KeyT"><kbd>T</kbd> Return grain to the mill</button></b>' +
            'Protect the ammunition on the mill road. A full delivery earns 8 gold and a ferry for the families.');
      if (last !== html) {
        card.innerHTML = last = html;
        for (const button of card.querySelectorAll<HTMLButtonElement>('[data-grain]')) {
          button.onclick = () => {
            if (!card.hidden && grainControl()) grainOrder(button.dataset.grain!);
          };
        }
      }
      return;
    }
    // Keep the street live until both halves of the bargain are visible.
    const through = crossing && scene.helenaThrough;
    const ready = crossing
      ? through && (d.wagonBrake === 'jam' ? scene.armyBlocked : scene.armyThrough)
      : route === 'safe'
        ? d.arrestSeen
          ? !!run
          : scene.paymentComplete
        : age >= 3 && (d.unlockedAt !== undefined || convoy(d, sim.year.tick).parked);
    activeStep = target = undefined;
    pointer.hidden = alternative.hidden = true;
    card.hidden = !visible || ready;
    field.classList.toggle('ard-active', !card.hidden);
    if (ready) {
      reply.textContent = '';
      if (!visible || !streetLive()) return;
      if (route === 'safe' && d.grainOrder) {
        intercept(run?.phase === 'protected' ? d.grainOrder : run?.phase === 'recovered' ? 'recovered' : 'impounded');
        return;
      }
      if (crossing && d.wagonBrake) {
        intercept(d.wagonBrake === 'jam' ? 'barricade' : 'escort');
        return;
      }
      if (route === 'lead' && d.unlockedAt !== undefined) {
        intercept(d.coveredAt !== undefined ? 'expose' : 'records');
        return;
      }
      if (route === 'lead' && intakeLead()) {
        const point = !d.street && ctx.commander.position.x < -230 ? post : scene.keyGuard.position;
        if (distance(point) <= 2.35) pledge.show(point, true);
        else {
          pledge.hide();
          card.hidden = false;
          card.textContent = 'Return to the intake guard to finish the transfer.';
          last = '';
        }
        return;
      }
      showChoices(route);
      ctx.decisionFrozen = true;
      dialog.showModal();
      return;
    }
    if (crossing && age !== checked && age % 4 === 0) {
      checked = age;
      checkpoint();
    }
    if (crossing && visible) {
      const v = project(through ? post : scene.helena, 2.12);
      alternative.hidden =
        Math.abs(v.x) > 0.88 || Math.abs(v.y) > (through ? 0.56 : 0.88) || Math.abs(v.z) > 1;
      const label = through ? 'Gate guard' : 'Helena · Mum';
      if (alternative.textContent !== label) alternative.textContent = label;
      alternative.style.left = (1 + v.x) * 50 + '%';
      alternative.style.top = (1 - v.y) * 50 + '%';
    }
    const [title, detail, speaker, words] =
      route === 'lead' && d.unlockedAt !== undefined
        ? d.coveredAt !== undefined
          ? [
              'Marcus escaped the patrol',
              'Meet his witness inside the warehouse yard.',
              'Marcus',
              'I’ll find the guard who saw them load our names onto those crates!',
            ]
          : [
              'Marcus broke for the alley',
              'Take the loading list from army intake.',
              'Marcus',
              'I can’t reach the yard. Get the list from the clerk!',
            ]
        : route === 'lead'
          ? [
              'Riverside prison',
              'Marcus’s name is on a weapons shipment. The clerk has the list.',
              d.leadSource === 'marcus' ? 'Marcus' : 'Guard',
              d.leadSource === 'marcus'
                ? 'The guard at the warehouse saw them put our names on those crates!'
                : d.street && convoy(d, sim.year.tick).intakeTicks * 60 >= bookingTicks
                  ? 'The inner gate’s shut. The clerk has his key and the list.'
                  : 'Bring me the seal and two gold before they lock him in.',
            ]
          : route === 'safe'
            ? [
                d.grainOrder === 'watch'
                  ? 'Grain released to the Watch'
                  : d.grainOrder === 'mill'
                    ? 'The mill keeps the grain'
                    : 'Kitchen saved',
                d.grainOrder === 'watch'
                  ? 'Deliver even sealed arms to the Watch at the fork.'
                  : d.grainOrder === 'mill'
                    ? 'Take the weapons to the mill for a ferry and 8 gold.'
                    : 'The gate guard is about to seize Livia’s grain. Get to the lever.',
                'Helena',
                d.street?.free ? 'Marcus got away. The weapons are still at the warehouse!'
                  : 'We kept the kitchen, but we’re out of flour. Get to the gate lever!',
              ]
            : [
                through ? 'Mum is through' : 'Wagon parked',
                through
                  ? d.wagonBrake === 'jam'
                    ? 'Watch the axle stop the army. Your neighbors will hold South Hollow.'
                    : 'The army follows. Escort its weapons for 8 gold and a pass.'
                  : d.wagonBrake === 'jam'
                    ? 'Watch Mum pass. The army will try to follow.'
                    : 'Watch the guard lift the bar for Mum. The army goes next.',
                'Helena',
                d.street?.free ? 'Marcus got away. Keep the army off our road.'
                  : 'I saw the list! They’re shipping Marcus out with the warehouse weapons.',
              ];
    if (visible && (!crossing || through)) {
      if (speaker === 'Marcus') labelMarcus();
      reply.dataset.speaker = speaker;
      if (reply.textContent !== words) reply.textContent = words;
    } else reply.textContent = '';
    const html = '<strong>' + title + '</strong>' + detail;
    if (last !== html) card.innerHTML = last = html;
  }
  function afterPayment() {
    const h = sim.year.household!,
      d = day();
    if (
      d.stage !== 'safe' ||
      d.plan ||
      d.bread ||
      d.shipment ||
      d.listedAt !== undefined ||
      h.cargo ||
      h.mission ||
      h.atWar ||
      sim.year.winner ||
      ctx.decisionFrozen ||
      distance(officer) > 8 ||
      document.querySelector('dialog[open]')
    )
      return false;
    const age = sim.year.tick - d.resolved!;
    if (age < 5 || age > 18) return false;
    const items: Parameters<typeof plans.show>[0] = [
      {
        id: 'marcus',
        title: 'Get Marcus out',
        detail: 'Pack bread for the prison guard. The family waits.',
        icon: 'guard',
        at: mother,
      },
      {
        id: 'family',
        title: 'Feed the family',
        detail: 'Serve the bread now. Find more for Marcus later.',
        icon: 'bread',
        at: { x: -261.36, z: 2.32 },
      },
    ];
    if (liviaOffer(sim.year))
      items.push({
        id: 'work',
        title: 'Work with Livia',
        detail: 'Spend 2 gold to send fish to the baker or docks.',
        icon: 'fish',
        at: cartHandle,
      });
    showPlans(items);
    return true;
  }
  function showPlans(items: Parameters<typeof plans.show>[0]) {
    card.hidden = pointer.hidden = alternative.hidden = true;
    reply.textContent = '';
    delete reply.dataset.speaker;
    target = undefined;
    ctx.decisionFrozen = true;
    plans.show(items);
  }
  let kitchenHidden = false;
  const packFirst = () =>
    day().releasedAt === undefined && day().plan === 'marcus' && sim.year.realms.player.food <= 494;
  function kitchen() {
    const h = sim.year.household!;
    return (
      !kitchenHidden &&
      h.day?.stage === 'safe' &&
      !h.day.bread &&
      !h.atWar &&
      !sim.year.winner &&
      distance(mother) <= 2.35 &&
      sim.year.tick - h.day.resolved! >= 5
    );
  }
  let declined = false,
    hiddenTransit = false,
    away = false;
  let target: ReturnType<typeof ctx.toSim> | undefined;
  function offerVisible() {
    if (distance(cartHandle) > 4) away = true;
    if (away && distance(cartHandle) <= 2.35) {
      declined = false;
      away = false;
    }
    return (
      !declined &&
      liviaOffer(sim.year) &&
      (distance(cartHandle) <= 2.35 || (day().plan === 'work' && distance(cartHandle) < 36))
    );
  }
  // Guidance and handoffs follow Helena even while she is walking.
  const helena = scene.helena;
  // Esc hides guidance until Veyra approaches an interaction again. Walking
  // from the guard straight to the family must work without leaving the street.
  let deferred: { at: typeof post; left: boolean } | undefined;
  function defer(at: typeof post) {
    deferred = { at, left: distance(at) > 2.35 };
  }
  function dismissed(at: typeof post) {
    if (!deferred) return false;
    if (distance(at) <= 2.35 && (deferred.at !== at || deferred.left)) deferred = undefined;
    return !!deferred;
  }
  function newsOffer() {
    const h = sim.year.household!;
    const d = day();
    return (
      d.stage === 'lead' &&
      d.toldHelenaAt === undefined &&
      !dismissed(helena) &&
      !h.atWar &&
      !h.cargo &&
      !h.mission &&
      distance(helena) < 35
    );
  }
  const workers = { x: -256, z: 1.9 };
  let supperHidden = false;
  function eatingNow() {
    const fed = day().workersFedAt;
    return fed !== undefined && sim.year.tick - fed < 5 && sim.year.household!.reported === fed;
  }
  function supper() {
    const h = sim.year.household!;
    return (
      !supperHidden &&
      !h.atWar &&
      !h.cargo &&
      !h.mission &&
      day().stage === 'safe' &&
      day().workersFedAt === undefined &&
      h.done?.includes('protector') &&
      distance(workers) <= 2.35 &&
      (!kitchen() || distance(workers) < distance(mother))
    );
  }
  let activeStep: ReturnType<typeof continuation>;
  const continuationRange = () => {
    const d = day();
    const fed = d.bread === 'share' || d.familyAt !== undefined;
    if (fed !== (d.releasedAt !== undefined)) return 48;
    return d.stage === 'safe' && d.bread === 'take' ? 39 : 17;
  };
  // Only registered stalls exist in the rendered district. Keep their world
  // positions stable across frames so walking away and returning works.
  let fruit: { id: number; at: Vector3 }[] | undefined;
  function continuation() {
    const h = sim.year.household!,
      d = day(),
      tick = sim.year.tick;
    if (h.cargo || h.mission || h.atWar || sim.year.winner || d.resolved === undefined) return;
    const safe = d.stage === 'safe',
      crossing = d.stage === 'passage';
    if (!safe && !crossing && d.toldHelenaAt === undefined) return;
    const near = distance(post) <= 2.35;

    if (crossing && tick - d.resolved < 13) return;
    const food = sim.year.realms.player.food;
    const step = (
      at: typeof post,
      title: string,
      text: string,
      label = '',
      key?: HouseholdOrder['action'],
    ) => ({ task: [at, title, text, label] as const, key });
    if (
      safe &&
      d.bread === 'take' &&
      tick - d.servedAt! >= kitchenFamilyWalkTicks &&
      distance(alley) <= 2.35
    ) {
      if (d.familyAt !== undefined && tick - d.familyAt < 5)
        return step(
          alley,
          'The family can eat',
          d.releasedAt === undefined ? 'The guards still have Marcus.' : 'Marcus is free, too.',
        );
      if ((d.forFamily || d.releasedAt !== undefined) && d.familyAt === undefined && food >= 4)
        return step(
          alley,
          'The family from the kitchen',
          food < 8 && d.releasedAt === undefined
            ? 'You’ll need more food to free Marcus.'
            : 'They’re still waiting for a meal.',
          'Give 4 food',
          'day-family',
        );
    }
    if (
      safe &&
      !d.bread &&
      d.releasedAt === undefined &&
      !kitchenHidden &&
      !d.shipment &&
      !near &&
      (d.plan === 'family' || d.plan === 'marcus') &&
      distance(mother) < 36
    )
      return step(
        mother,
        d.plan === 'family' ? 'Feed the family' : 'Get Marcus out',
        d.plan === 'family'
          ? 'Join Helena at the oven to serve the bread.'
          : 'Meet Helena at the oven. Take bread to the guard.',
      );
    if (
      safe &&
      !d.bread &&
      d.releasedAt === undefined &&
      !kitchenHidden &&
      !near &&
      d.paidAt !== undefined &&
      tick - d.paidAt >= 7 &&
      distance(mother) < 36
    )
      return step(
        mother,
        'Back to the kitchen',
        'Helena saved the last batch. Decide who gets it.',
      );
    if (distance(post) > continuationRange()) return;
    if (safe && !near && !d.bread && d.releasedAt === undefined) return;
    const familyFed = d.familyAt !== undefined || d.bread === 'share';
    if (d.releasedAt !== undefined) {
      const since = tick - d.releasedAt;
      if (since < returnSeconds)
        return step(
          homecoming,
          'Marcus is free',
          'Meet him at the gate. He’ll be back in ' + (returnSeconds - since) + 's.',
        );
      if (
        d.reunion &&
        tick - d.reunion.at < 6 &&
        distance(homecoming) < 5 &&
        h.reported === d.reunion.at
      )
        return step(homecoming, 'Marcus', '“' + marcusReply(d.reunion) + '”');
      if (!d.reunion && (since < returnSeconds + 8 || distance(homecoming) <= 2.35 || familyFed))
        return step(
          homecoming,
          'Marcus · Your oldest friend',
          distance(homecoming) <= 2.35
            ? '“Veyra! What happened to Helena? And the people waiting for bread?”'
            : 'Marcus is back at the gate. You can tell him about Helena and the family.',
          'Tell him what happened',
          'day-reunite',
        );
      if (familyFed) {
        if (d.familyAt !== undefined && tick - d.familyAt < 5)
          return step(safe ? alley : family, 'The family can eat', 'Marcus is free, too.');
        return;
      }
      if (safe && !d.bread) return;
      if (safe && tick - d.servedAt! < kitchenFamilyWalkTicks)
        return step(alley, 'Feed the family', 'The parent and child are walking to the alley.');
      if (!safe && d.rationsAt === undefined && food < 4)
        return step(
          helena,
          'Helena · Your mother',
          '“Marcus is safe. Take these to the family.”',
          'Collect 4 meals for the family',
          'day-rations-family',
        );
      if (food >= 4) {
        const at = safe ? alley : family;
        return step(
          at,
          'Feed the family',
          distance(at) <= 2.35
            ? '“Do you have anything left for us?”'
            : safe
              ? 'Take 4 food to the family by the kitchen.'
              : 'Take 4 food to the family by the market stalls.',
          'Give 4 food',
          'day-family',
        );
      }
    }
    if (!safe && d.releasedAt === undefined && d.rationsAt === undefined && (!near || food < 4)) {
      return step(
        helena,
        'Helena · Your mother',
        '“The guards want food for Marcus. There’s a hungry family coming too.”',
        'Choose who gets 4 meals',
        'day-rations',
      );
    }
    const arrived = crossing ? tick - d.resolved >= 18 : tick - (d.toldHelenaAt ?? Infinity) >= 6;
    if (
      !safe &&
      (d.forFamily || d.rationsAt === undefined) &&
      arrived &&
      d.familyAt === undefined &&
      food >= 4 &&
      distance(family) <= 2.35
    )
      return step(
        family,
        'A hungry family',
        '“Please. Just enough for my son.” These meals could free Marcus.',
        'Give 4 food',
        'day-family',
      );
    if (d.forFamily && d.familyAt === undefined && food >= 4)
      return step(
        familyStop(),
        'Bring the family 4 meals',
        safe
          ? 'Meet the parent and child in the alley behind the kitchen.'
          : arrived
            ? 'Find the parent and child by the market stalls.'
            : 'Wait for them by the barrier.',
      );
    if (d.familyAt !== undefined && tick - d.familyAt < 5 && !near)
      return step(
        safe ? alley : family,
        'The family can eat',
        d.street?.free ? 'Marcus got out, too.' : 'Marcus is still in custody. Bring the guard 4 food to free him.',
      );
    if (food < 4 && (familyFed || d.releasedAt !== undefined)) {
      fruit ??= (ctx.shops ?? []).flatMap((shop) => {
        const id = Number(shop.id.slice(6));
        return isFruit(id) ? [{ id, at: ctx.toWorld(shop) }] : [];
      });
      let closest: (typeof fruit)[number] | undefined;
      for (const stall of fruit) {
        if (h.traded?.includes(stall.id)) continue;
        if (Math.hypot(stall.at.x - post.x, stall.at.z - post.z) > continuationRange() - 3)
          continue;
        if (!closest || distance(stall.at) < distance(closest.at)) closest = stall;
      }
      if (!closest) return;
      const { count, cost } = business(closest.id);
      if (sim.year.realms.player.gold < cost) return;
      // The normal shop card owns J, confirmation and payment at the stall.
      return step(
        closest.at,
        d.releasedAt === undefined ? 'Get Marcus out' : 'Feed the family',
        (d.releasedAt === undefined ? 'The guard wants 4 food. ' : 'The family needs 4 food. ') +
          `Buy ${count} at the fruit stand for ${cost} gold.`,
      );
    }
    if (food < 4 && d.rationsAt !== undefined && !near) return;
    const road = convoy(d, tick);
    if (!road.atPrison)
      return step(
        post,
        road.blocked ? 'The road is blocked' : 'Prison list available in ' + road.untilIntake + 's',
        safe || d.familyAt !== undefined || d.rationsAt !== undefined
          ? 'Wait by the guard until Marcus reaches the prison.'
          : 'Wait by the guard for Marcus or feed the family by the barrier.',
      );
    if (d.listedAt === undefined)
      return step(
        post,
        'Get Marcus out',
        safe || d.familyAt !== undefined || d.rationsAt !== undefined
          ? 'Ask the guard at the barrier about Marcus.'
          : 'Take the meals to the guard for Marcus or give them to the family by the barrier.',
        'Ask about release',
        'day-list',
      );
    if (food < 4)
      return step(post, 'Guard · Prison road', '“Bring me 4 food and Marcus goes free.”');
    return step(
      post,
      'Guard · Prison road',
      '“My men haven’t eaten. Give us four meals and I’ll let Marcus go.”',
      tick > d.listedAt ? 'Free Marcus · 4 food' : '',
      'day-release',
    );
  }
  function carryingMeals() {
    const d = day();
    return canRedirect(d, sim.year.realms.player.food);
  }
  function offer(code: string) {
    if (day().stage === 'choice' && code === 'KeyT') {
      if (lifting || card.hidden) return true;
      lookAround();
      return true;
    }
    const step = warehouseRoute();
    if (step && step !== 'lever' && step.route === 'safe' && day().grainOrder && code === 'KeyR' && !card.hidden && streetLive() && distance(lever) <= 2.35) {
      commit('day-grain-recall');
      return true;
    }
    if (step && step !== 'lever' && grainControl() && !card.hidden) return grainOrder(code);
    if (step && step !== 'lever') return code === 'KeyR' || code === 'KeyT';
    // Receipts share this card, but never accept input for the next task.
    if (card.hidden || !target) return false;
    if (day().stage === 'lead' && convoy(day(), sim.year.tick).blocked) {
      // Let the key action receive the held input away from the lever.
      if (code === 'KeyR' && day().turn && distance(lever) > 2.35) return false;
      if (code === 'KeyR' && distance(lever) <= 2.35 && commit('day-unblock'))
        ctx.handling = { action: 'workshop', start: ctx.time };
      return code === 'KeyR' || code === 'KeyT';
    }
    if (eatingNow()) return code === 'KeyR' || code === 'KeyT';
    if (supper()) {
      if (code === 'Escape') supperHidden = true;
      if (code === 'KeyR' && sim.year.realms.player.gold >= 4 && commit('day-supper'))
        ctx.handling = { action: 'greet', start: ctx.time };
      return code === 'KeyR' || code === 'KeyT' || code === 'Escape';
    }
    if (newsOffer()) {
      if (code === 'Escape') {
        defer(helena);
        return true;
      }
      if (code === 'KeyR' && distance(helena) <= 2.35) {
        if (commit('day-news')) ctx.handling = { action: 'greet', start: ctx.time };
        return true;
      }
    }
    if (kitchen() && !activeStep && !(day().plan === 'work' && offerVisible())) {
      if (code === 'Escape') {
        kitchenHidden = true;
        return true;
      }
      if (code === 'KeyR' || code === 'KeyT') {
        if (commit((code === 'KeyR') === packFirst() ? 'day-take' : 'day-share'))
          ctx.handling = { action: 'workshop', start: ctx.time };
        return true;
      }
    }
    const next = activeStep;
    if (next) {
      if (code === 'KeyT' && carryingMeals()) {
        commit('day-redirect', () => faceRecipient(!!day().forFamily));
        return true;
      }
      if (code === 'Escape') {
        defer(next.task[0]);
        activeStep = undefined;
        return true;
      }
      if (code === 'KeyR') {
        if (next.key === 'day-rations' && distance(next.task[0]) <= 2.35) {
          showPlans([
            {
              id: 'pack-guard',
              title: 'Free Marcus',
              detail: 'Take 4 meals to the guard. The family waits.',
              icon: 'guard',
              at: post,
            },
            {
              id: 'pack-family',
              title: 'Feed the family',
              detail: 'Bring 4 meals to the child. Marcus stays in prison for now.',
              icon: 'bread',
              at: family,
            },
          ]);
          return true;
        }
        if (next.key && next.task[3] && distance(next.task[0]) <= 2.35 && commit(next.key))
          ctx.handling = {
            action: next.key === 'day-list' || next.key === 'day-reunite' ? 'greet' : 'workshop',
            start: ctx.time,
          };
        return true;
      }
    }
    if (code === 'Escape' && day().shipment) {
      hiddenTransit = true;
      return true;
    }
    if (!offerVisible()) return false;
    if (code === 'Escape') {
      declined = true;
      away = distance(cartHandle) > 4;
      return true;
    }
    if (distance(cartHandle) > 2.35 || (code !== 'KeyR' && code !== 'KeyT')) return false;
    if (commit(code === 'KeyR' ? 'day-baker' : 'day-crew'))
      ctx.handling = { action: 'workshop', start: ctx.time };
    return true;
  }
  function update(visible: boolean, yaw: number) {
    if (!visible || !streetLive() || plans.isOpen()) pledge.hide();
    if (!visible || plans.isOpen() || !canDeliver()) flour.hide();
    if (plans.isOpen()) return plans.update();
    if (handoff) {
      const u = MathUtils.smoothstep(ctx.time - handoff.start, 0, 0.85);
      if (!visible || u >= 1) handoff = undefined;
      else {
        const aim = camera
          .getWorldDirection(new Vector3())
          .multiplyScalar(camera.position.distanceTo(ctx.commander.position))
          .add(camera.position);
        camera.fov = MathUtils.lerp(handoff.fov, camera.fov, u);
        camera.updateProjectionMatrix();
        camera.position.lerp(handoff.from, 1 - u);
        camera.lookAt(aim.lerp(handoff.aim, 1 - u));
        camera.updateMatrixWorld();
      }
    }
    wagon.update(visible);
    turn.restore();
    scene.draw(45, true, undefined, turn.body, undefined, turn.guard);
    const result = day().street;
    viewIntake(visible && !!result && !result.free && !ctx.commander.mounted &&
      (day().stage === 'follow' || (day().stage === 'choice' && focus === 'follow')), ctx.time, ctx.commander.position);
    rescue.update(visible && streetLive());
    if (!deskPlaced && day().evidence?.sources.kitchen) {
      streetLedger(ctx, scene.group, day().evidence);
      deskPlaced = true;
    }
    streetCrew.visible = wages.visible = day().stage === 'choice';
    if (wages.visible) {
      if (day().turn) stageWages();
      ctx.terrain.solids?.wagon(wages.position, contacts, ctx.commander.mounted);
      // Walking into reach can reveal a different job. Looking around never commits it.
      const { x, z } = ctx.commander.position;
      const moved = lastX !== undefined && (lastX !== x || lastZ !== z);
      lastX = x;
      lastZ = z;
      if (distance(street[focus]) <= 2.35) inspecting = false;
      else if (day().street ? moved && !lifting
        : !inspecting && !(focus === 'follow' && day().trailedAt !== undefined)) {
        let closest = 2.35;
        for (const key of choices) {
          if (key === focus || !available(key)) continue;
          const range = distance(street[key]);
          if (range <= closest) {
            focus = key;
            closest = range;
          }
        }
      }
    }
    actFaces(ctx.scene, 45 + sim.year.tick + sim.alpha);
    // A sighting on the approach and one at the barrier establish a continuous trail.
    // Record the observations as orders so loading a save never invents a sighting.
    if (day().stage === 'follow' && visible && streetLive()) {
      const p = ctx.commander.position;
      const action = pursuitAction(
        day(),
        sim.year.tick,
        p.x - scene.prisoner.x,
        p.z - scene.prisoner.z,
      );
      if (action) commit(action);
    }
    if (deferred) {
      if (distance(deferred.at) > 2.35) deferred.left = true;
      const news = day().stage === 'lead' && day().toldHelenaAt === undefined;
      if (
        deferred.at === mother
          ? distance(mother) >= 36
          : news
            ? distance(helena) >= 35
            : distance(post) > continuationRange()
      )
        deferred = undefined;
    }
    const { resolved, stage, began, shipment, paidAt } = day();
    const step = warehouseRoute();
    if (step && step !== 'lever') {
      if (visible && streetLive() && step.route === 'lead' && intakeLead() &&
          distance(scene.keyGuard.position) <= 2.35) pledge.frame();
      return afterStreet(step.route, step.age, visible, yaw);
    }
    if (visible && stage === 'safe' && afterPayment()) return;
    if (distance(mother) > 3) kitchenHidden = false;
    if (distance(workers) > 4) supperHidden = false;
    const eating = eatingNow();
    const dinner = supper();
    const home = !dinner && !eating && kitchen() && !(day().plan === 'work' && offerVisible());
    const served =
      day().servedAt !== undefined &&
      sim.year.tick - day().servedAt! < 5 &&
      sim.year.household!.reported === day().servedAt;
    const near = distance(cartHandle) <= 2.35;
    const candidate =
      !dinner && !eating && !home && !served && !(near && offerVisible())
        ? continuation()
        : undefined;
    const next = candidate && !dismissed(candidate.task[0]) ? candidate : undefined;
    activeStep = visible ? next : undefined;
    const offerNow = !next && !dinner && !eating && !home && !served && offerVisible();
    const runner = ctx.porter ?? { x: dock[0], z: dock[1] };
    const transit =
      !served &&
      !home &&
      !hiddenTransit &&
      shipment &&
      paidAt === undefined &&
      distance(runner) < 38;
    const news = newsOffer();
    const told = day().toldHelenaAt;
    const sharedNews =
      told !== undefined && sim.year.tick - told < 5 && sim.year.household!.reported === told;
    const task =
      objective() ??
      (dinner
        ? ([
            workers,
            'Petra workers',
            'You got them across the bridge. Buy them supper?',
            sim.year.realms.player.gold >= 4 ? 'Two meals · 4 gold · Esc later' : '',
          ] as const)
        : undefined) ??
      (news
        ? ([
            helena,
            day().leadSource === 'marcus' ? 'Marcus called from the cart' : 'The guard’s report',
            'Tell Mum where to find Marcus. She’s on the road to the barrier.',
            'Tell Helena · Esc for later',
          ] as const)
        : undefined) ??
      next?.task ??
      (home
        ? ([
            mother,
            'Helena · Your mother',
            day().releasedAt === undefined
              ? 'One batch left. The family and Marcus both need it.'
              : 'Marcus is free. Can you spare this batch for the family?',
            '',
          ] as const)
        : offerNow
          ? ([
              cartHandle,
              'Livia’s next catch',
              near
                ? 'Pay a worker 2 gold to deliver the fish.'
                : 'Livia trusts you with a delivery. Meet her at the cart.',
              '',
            ] as const)
          : transit
            ? ([
                runner,
                shipment === 'crew' ? 'To the dock crew' : 'To the baker',
                'You’re free to go. You get paid on arrival.',
                '',
              ] as const)
            : undefined);
    const age = sim.year.tick - began;
    const line =
      stage === 'lead' &&
      day().leadSource === 'marcus' &&
      day().keyTakenAt === undefined &&
      resolved !== undefined &&
      sim.year.tick - resolved < 5 &&
      !sharedNews &&
      distance(scene.prisoner) <= 10
        ? ['Marcus', 'They’re taking me to the riverside prison. Tell Mum!']
        : stage === 'lead' && day().leadSource === 'guard' && resolved !== undefined &&
            sim.year.tick - resolved < 5 && !sharedNews
          ? ['Guard', 'Riverside prison. His name goes on the transfer list here.']
        : age < 4 && stage === 'follow'
          ? ['Veyra', 'Mum, meet me at the barrier! I’ll stay with Marcus.']
          : age < 4 && stage === 'home'
            ? ['Officer', 'Ten gold and I’ll leave your kitchen alone.']
            : age < 8 && stage === 'home'
              ? ['Livia · Fish seller', 'Veyra! Help me lift this. I can pay eight.']
              : age < 4 && stage === 'deal'
                ? ['Helena', 'Don’t give them our road for my sake.']
                : stage === 'move' && sim.year.tick - day().acceptedAt! < 4
                  ? ['Officer', 'Clear that wagon. Your mother passes. Nobody else.']
                  : stage === 'safe' && sim.year.tick - resolved! < 5
                    ? ['Helena', 'We can stay! But there’s only one batch left. Who gets it?']
                    : stage === 'passage' && sim.year.tick - resolved! < 5
                      ? ['Helena', 'Come with me! I saved what I could carry.']
                      : sharedNews
                        ? ['Veyra', 'Mum, the guards are taking Marcus to the riverside prison.']
                        : undefined;
    const words = visible && line ? line[1] : '';
    if (reply.textContent !== words) {
      reply.textContent = words;
      if (words) reply.dataset.speaker = line![0];
      else delete reply.dataset.speaker;
    }
    const arrived = stage === 'follow' && !intakeSaved && convoy(day(), sim.year.tick).parked;
    if (
      arrived ||
      (age !== checked &&
        ((stage === 'follow' && age > 0 && age <= 16 && age % 4 === 0) ||
          (stage === 'passage' &&
            resolved !== undefined &&
            [4, 8, 12, 16, 20, 24, 28].includes(sim.year.tick - resolved))))
    ) {
      if (arrived) intakeSaved = true;
      checked = age;
      checkpoint();
    }
    // Keep the consequence visible while the player stays to watch the crossing.
    const gateAge =
      stage === 'passage' && resolved !== undefined && distance(lane) < 10
        ? sim.year.tick - resolved
        : Infinity;
    const recent =
      eating ||
      sharedNews ||
      served ||
      (stage !== 'lead' &&
        sim.year.household!.reported === (paidAt ?? resolved) &&
        (paidAt !== undefined
          ? sim.year.tick - paidAt < 7
          : !shipment &&
            !day().plan &&
            resolved !== undefined &&
            (sim.year.tick - resolved < 7 || gateAge < crossingSeconds(day()) + 6)));
    if (paidAt !== undefined && checked !== paidAt) {
      checked = paidAt;
      checkpoint();
    }
    field.classList.toggle('ard-active', visible && (!!task || recent));
    alternative.hidden = true;
    if (visible && line?.[0] === 'Marcus' && !rescue.active && distance(scene.prisoner) > 2.9)
      labelMarcus();
    else if (
      visible &&
      next &&
      (next.task[0] === post || next.task[0] === familyStop()) &&
      carryingMeals() &&
      (stage === 'lead' ? sim.year.tick - told! >= 6 : sim.year.tick - resolved! >= 18)
    ) {
      const other = next.task[0] === post ? familyStop() : post;
      const v = project(other, 2.4);
      alternative.hidden = Math.abs(v.x) > 0.88 || Math.abs(v.y) > 0.88 || Math.abs(v.z) > 1;
      const label = other === post ? 'Guard' : 'Family';
      if (alternative.textContent !== label) alternative.textContent = label;
      alternative.style.left = (1 + v.x) * 50 + '%';
      alternative.style.top = (1 - v.y) * 50 + '%';
    }
    pointer.hidden = true;
    card.hidden = !visible || !(task || recent);
    target = task && !card.hidden ? ctx.toSim(task[0]) : undefined;
    card.classList.toggle(
      'ard-lift',
      !card.hidden && stage === 'home' && !ctx.commander.mounted && distance(cartHandle) <= 2.35,
    );
    if (!card.hidden && task?.[4] === 'day-flour' && canDeliver()) {
      card.hidden = true;
      pledge.hide();
      flour.show();
      return;
    }
    flour.hide();
    const guardInReach = task?.[4] === 'follow' && day().street && distance(scene.keyGuard.position) <= 2.35;
    if (!card.hidden && task && (task[4] === 'day-learn' || guardInReach) && convoy(day(), sim.year.tick).parked &&
      distance(task[0]) <= 2.35 && streetLive()) {
      card.hidden = true;
      pledge.show(guardInReach ? scene.keyGuard.position : task[0], false);
      return;
    }
    pledge.hide();
    if (card.hidden) return;
    let html = '';
    if (task) {
      const [p, title, goal, action] = task,
        dist = distance(p);
      const dismount =
        (stage === 'move' ||
          stage === 'home' ||
          task[4] === 'key' ||
          task[4] === 'lock' ||
          (stage === 'choice' && (focus === 'home' || focus === 'flour'))) &&
        ctx.commander.mounted &&
        dist <= 2.35;
      const pos = ctx.commander.position;
      const bearing = Math.atan2(p.x - pos.x, p.z - pos.z) - Math.PI / 2 + yaw;
      const arrow = ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'][
        ((Math.round((bearing * 4) / Math.PI) % 8) + 8) % 8
      ];
      html =
        '<strong>' +
        title +
        '</strong>' +
        goal +
        '<b>' +
        (ctx.wagonPush
          ? (wagon.atBrake()
              ? '<kbd>R</kbd> Jam axle　'
              : ctx.wagonPush.ready
                ? '<kbd>↑</kbd> Hold to push　'
                : '') + '<kbd>Esc</kbd> Let go'
          : dismount
            ? '<kbd>E</kbd> Dismount first'
            : dinner && sim.year.realms.player.gold < 4
              ? 'You need 4 gold · Esc later'
              : home
                ? (packFirst()
                    ? '<kbd>R</kbd> Pack 6 food for Marcus<br><kbd>T</kbd> Feed the family instead<br>'
                    : '<kbd>R</kbd> Feed the family<br>' +
                      (sim.year.realms.player.food <= 494
                        ? '<kbd>T</kbd> Pack 6 food' +
                          (day().releasedAt === undefined ? ' for Marcus' : '') +
                          '<br>'
                        : '')) + '<kbd>Esc</kbd> Later'
                : offerNow && near
                  ? (liviaOffer(sim.year, 'baker')
                      ? '<kbd>R</kbd> Baker · 8 gold + grain work<br>'
                      : '') +
                    (liviaOffer(sim.year, 'crew')
                      ? '<kbd>T</kbd> Crew · 4 gold + trust + mail work<br>'
                      : '') +
                    '<kbd>Esc</kbd> Later'
                  : lifting
                    ? ctx.handling?.action === 'right-cart'
                      ? '<kbd>R</kbd> Hold to lift · ' +
                        Math.min(
                          99,
                          Math.floor(((ctx.time - ctx.handling.start) / liftDuration) * 20) * 5,
                        ) +
                        '%'
                      : '<kbd>R</kbd> Keep holding · Taking grip'
                    : next && !action && dist <= 2.35
                      ? ''
                      : action && (dist <= 2.35 || task[4] === 'pursue')
                        ? stage === 'choice' || task[4] === 'key' || task[4] === 'lock'
                          ? '<button type="button" class="ard-act"><kbd>R</kbd> ' +
                            action +
                            '</button>'
                          : '<kbd>R</kbd> ' + action
                        : (transit ? 'Esc to hide　' : day().street ? 'WASD or arrows　' : 'Arrows to move　') +
                          arrow +
                          ' ' +
                          (dist < 1 ? dist.toFixed(1) : Math.round(dist)) +
                          ' m') +
        (!ctx.wagonPush &&
        !lifting &&
        resolved === undefined &&
        ctx.commander.horseHint &&
        !dismount
          ? '　<kbd>E</kbd> ' + ctx.commander.horseHint
          : '') +
        (stage === 'choice' && !lifting
          ? '　<button type="button" class="ard-look"><kbd>T</kbd> Look around</button>'
          : '') +
        (next && carryingMeals()
          ? '<br><kbd>T</kbd> Take food to the ' + (day().forFamily ? 'guard' : 'family')
          : '') +
        (next || (offerNow && !near) ? '　<kbd>Esc</kbd> Later' : '') +
        '</b>';
      const v = project(p, 2.25);
      pointer.hidden = Math.abs(v.x) > 0.94 || Math.abs(v.y) > 0.91 || Math.abs(v.z) > 1;
      pointer.style.left = (1 + v.x) * 50 + '%';
      pointer.style.top = (1 - v.y) * 50 + '%';
    } else
      html =
        '<strong>' +
        (eating
          ? 'Supper at home'
          : sharedNews
            ? 'Helena knows'
            : served
              ? 'Kitchen open'
              : paidAt !== undefined
                ? 'Fish delivered'
                : stage === 'safe'
                  ? 'Kitchen saved'
                  : stage === 'lead'
                    ? 'Marcus’s destination'
                    : 'Passage secured') +
        '</strong>' +
        (gateAge < crossingSeconds(day()) - 2
          ? day().wagonBrake === 'jam'
            ? 'Helena is walking to the gate. The army will try to follow.'
            : 'Helena is walking to the gate. The army has the same way in.'
          : gateAge < crossingSeconds(day()) + 6
            ? day().wagonBrake === 'jam'
              ? 'Helena is through. The brake stops the army. Your house is still marked.'
              : 'Helena is through. The army’s wagon follows her. Your house is still marked.'
            : sim.year.household!.report);
    if (last !== html) {
      card.innerHTML = last = html;
      const look = card.querySelector<HTMLButtonElement>('.ard-look');
      if (look) look.onclick = lookAround;
      const button = card.querySelector<HTMLButtonElement>('.ard-act');
      if (button)
        button.onclick = (e) => {
          if (e.detail !== 0) return;
          holdAction(true);
          holdAction(false);
        };
    }
  }
  return {
    turn,
    director,
    snapshot,
    resumeIntro,
    get loafAccepted() { return !!loaf.progress; },
    get greetingAccepted() { return !!clasp.progress; },
    walkAtArrest() {
      if (turn.encounter || turn.live || !day().turn) return false;
      // The escort is already on the road. Its collision blocks the old return
      // path, so release the handles even when no movement key is held.
      if (turn.returning) {
        cartOutcome = turn.label();
        if (!turn.leaveHandles()) return false;
        stepView = { from: camera.position.clone(), facing: camera.quaternion.clone() };
      }
      walkStart ??= ctx.time;
      return true;
    },
    get walkingAtArrest() {
      return walkStart !== undefined;
    },
    advanceIntro,
    cinema,
    retire(savedElapsed?: number, trade = false) {
      scene.retire(savedElapsed, trade);
      turn.retain();
    },
    prisoner: scene.prisoner,
    streetElapsed: scene.streetElapsed,
    crossing(dt: number, crew?: Parameters<typeof scene.crossing>[1]) {
      turn.restore();
      if (scene.retained)
        scene.crossing(document.hidden || document.querySelector('dialog[open]') ? 0 : dt, crew, turn.body, turn.guard);
    },
    prepare() {
      const { group } = scene;
      group.visible = false;
      return () => {
        // Frame three is covered by the loader. Draw the cast once with the
        // active lights and shadow map so Continue can reuse those pipelines.
        const origin = group.position.clone();
        group.position.set(0, 0, -6).applyQuaternion(camera.quaternion).add(camera.position);
        group.visible = true;
        // The frame loop renders synchronously after its callbacks. Restore
        // the parent before input or another frame can see this temporary pose.
        queueMicrotask(() => {
          group.visible = false;
          group.position.copy(origin);
          group.updateMatrixWorld(true);
        });
      };
    },
    act,
    restorePledge: pledge.restore,
    update,
    offer,
    canOrderGrain(code: string) {
      return (code === 'KeyR'||code === 'KeyT') && !card.hidden && warehouseRoute() && warehouseRoute() !== 'lever' &&
        grainControl() && streetLive() && distance(lever) <= 2.35;
    },
    target: () => target,
    recall() {
      deferred = undefined;
      kitchenHidden = declined = hiddenTransit = false;
      return objective()?.[0] ?? this.returnPoint();
    },
    returnPoint() {
      const d = day();
      if (d.releasedAt !== undefined && !d.reunion) return homecoming;
      if (d.stage === 'safe' && !d.bread) return mother;
      if (d.stage === 'lead' && d.toldHelenaAt === undefined) return helena;
      if (d.forFamily && carryingMeals()) return familyStop();
      if (
        d.stage !== 'safe' &&
        d.rationsAt === undefined &&
        d.familyAt === undefined &&
        (d.releasedAt === undefined || sim.year.realms.player.food < 4)
      )
        return helena;
      if (d.releasedAt === undefined) return post;
      if (d.familyAt === undefined && d.bread !== 'share')
        return d.stage === 'safe' ? alley : family;
      return d.stage === 'safe' ? mother : helena;
    },
    showing: () => !card.hidden,
    pending: () => day().resolved === undefined || !!warehouseRoute(),
    wagon,
  };
}
