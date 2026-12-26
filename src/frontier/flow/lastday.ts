import { streetPreview } from './journal';
import { streetKey } from './streetKey';
import { contestedTurn } from './kitchenTurn';
import { canRedirect, crossingSeconds, marcusReply, returnSeconds } from '../../sim/ardea';
import { serviceNumber } from '../../sim/ardea-evidence';
import {
  canReadKitchenCopy,
  copyCue,
  handclasp,
  harborEnd,
  kitchenCopy,
  readKitchenCopy,
} from './kitchenCopy';
import { convoy, pursuitAction, leverBend } from '../../sim/convoy';
import { arrestShot, harborFlight, kitchenShot, storyTime } from './harbor';
import { Group, Vector3, MathUtils } from 'three/webgpu';
import type { FrontierContext } from '../types';
import { payWagon, streetLedger, streetPayroll } from '../world/payroll';
import { escortAt, escortCorner } from '../../sim/street-turn';
import { newPayroll, type OpeningEntry } from '../../sim/payroll';
import {
  cartWage,
  saveKitchen,
  prisonBend,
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
  [3.3, 6.9, 'Helena · Your mother', 'The army’s taken our flour. They’re coming for Marcus.'],
  [7, 10.5, 'Veyra', 'Those guards haven’t been paid in weeks.'],
  [10.7, 14.9, 'Marcus · Your oldest friend', 'See that cart? The army’s holding their pay right here.'],
  [16.7, 19.8, 'Helena', 'The king’s dead. They’re lowering his flag.'],
  [20.2, 22.33, 'Marcus', 'Enemy ships in the harbor! Who let them in?'],
  [23.5, 26.8, 'Officer', 'Clear the road for General Valerius!'],
  [27, 30.2, 'Helena', 'They’re clearing our street. We need to get out!'],
  [30.5, 33.7, 'Officer', 'Mark this kitchen. Shut the gate.'],
  [34, 37.4, 'Marcus', 'Take your hand off that door. They live here.'],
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
  const clasp = handclasp();
  const greeting = document.createElement('button');
  greeting.type = 'button';
  greeting.className = 'ard-clasp-mark';
  greeting.innerHTML = 'Hold <kbd>E</kbd> or click to take Marcus’s hand';
  const copy = kitchenCopy(() => readKitchenCopy(sim));
  const mark = document.createElement('button');
  mark.type = 'button';
  mark.className = 'ard-copy-mark';
  const readMark = '<span>Hold <kbd>E</kbd> or click to read the notice</span>';
  mark.innerHTML = readMark;
  const paper = document.createElement('div');
  paper.className = 'ard-kitchen-copy';
  paper.setAttribute('role', 'status');
  paper.innerHTML = `Kitchen copy
    <div>Service ${serviceNumber}
      <strong>▰ ▰ ▰　✕</strong>
      <em>The ink has been scraped away.</em>
      Look for ${serviceNumber} in the clerk’s case.
    </div>`;
  greeting.hidden = mark.hidden = paper.hidden = true;
  field.parentElement!.querySelector('.fr-cinema')!.append(caption, greeting, mark, paper);
  const door = ctx.scene.getObjectByName('HelenaKitchen')
    ? { x: -256.54, z: 6.067 }
    : { x: -257.2, z: 5.48 };
  let inputs: AbortController | undefined;
  let passedMarcus = false;
  let greetingAge = 0;
  let focusMark = false;
  function startPull(button: HTMLButtonElement, action: ReturnType<typeof handclasp>) {
    inputs = new AbortController();
    const { signal } = inputs;
    button.hidden = false;
    if (button === greeting) button.focus({ preventScroll: true });
    else focusMark = true;
    button.onclick = () => action.click();
    button.onkeydown = (e) => {
      if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
    };
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code !== 'KeyE' || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
        if (document.querySelector('dialog[open]')) return;
        e.preventDefault();
        action.hold(true);
      },
      { signal },
    );
    window.addEventListener(
      'keyup',
      (e) => {
        if (e.code === 'KeyE') action.hold(false);
      },
      { signal },
    );
    window.addEventListener('blur', action.release, { signal });
    document.addEventListener('visibilitychange', action.release, { signal });
  }
  function advanceIntro(seconds: number, dt: number) {
    if (turn.live || turn.returning) return seconds;
    if (day().turn?.aid) {
      passedMarcus = true;
      seconds = Math.max(seconds, copyCue);
    }
    if (clasp.waiting && !passedMarcus && !document.querySelector('dialog[open]')) {
      greetingAge += dt;
      if ((greetingAge >= 3 && !clasp.progress) || walkStart !== undefined) {
        clasp.release();
        inputs?.abort();
        greeting.hidden = true;
        passedMarcus = true;
      }
    }
    const action = clasp.taken || passedMarcus ? copy : clasp;
    const button = action === clasp ? greeting : mark;
    if (action.waiting && document.querySelector('dialog[open]')) {
      action.release();
      return seconds;
    }
    if (copy.waiting) {
      const p = ctx.commander.position;
      const readable = canReadKitchenCopy(door.x - p.x, door.z - p.z);
      if (!readable) copy.release();
      if (mark.disabled === readable) {
        mark.disabled = !readable;
        mark.innerHTML = readable
          ? readMark
          : '<span>WASD · Return to the red cross on the kitchen door</span>';
      }
    }
    const next = action.advance(seconds, dt);
    if (action.waiting && button.hidden && !(action === clasp && walkStart !== undefined))
      startPull(button, action);
    if (clasp.waiting) greeting.style.setProperty('--grip', clasp.progress * 100 + '%');
    if (action.taken && !button.hidden) {
      inputs?.abort();
      button.hidden = true;
      if (action === copy) {
        paper.classList.add('ard-read');
      }
    }
    return next;
  }
  function showCopy(time: number) {
    const age = time - copyCue;
    if (age < 0 || (age >= 4.15 && paper.hidden)) return;
    paper.hidden = !copy.progress || age >= 4.15;
    if (!copy.waiting && paper.hidden) return;
    const v = project(door, 1.26);
    const x = (1 + v.x) * 50;
    const y = (1 - v.y) * 50;
    mark.style.setProperty('--offset', 50 - x + 'vw');
    mark.style.left = x + '%';
    mark.style.top = y + '%';
    if (focusMark) {
      focusMark = false;
      mark.focus({ preventScroll: true });
    }
    const p = MathUtils.smoothstep(copy.progress, 0, 1);
    // Keep the rotated paper inside the frame even on a small landscape phone.
    // The posted warning is on the right next to Helena. Keep her face and
    // the arrest in view while the player handles the paper.
    const left =
      camera.aspect < 1 ? 50 : Math.min(50, Math.max(13, (175 / window.innerWidth) * 100));
    paper.style.left = MathUtils.lerp(x, left, p) + '%';
    paper.style.top = MathUtils.lerp(y, camera.aspect < 1 ? 24 : 26, p) + '%';
    paper.style.transform = `translate(-50%, -50%) rotate(${16 * p - 19}deg) scale(${0.08 + 0.92 * p})`;
    paper.style.opacity = String((1 - MathUtils.smoothstep(age, 3.65, 4.15)) * Math.min(1, 3 * p));
  }
  const escortArrival = 23;
  let previousTime = 0;
  let walkStart: number | undefined;
  let stepView: { from: Vector3; facing: typeof camera.quaternion } | undefined;
  function cinema(
    time: number,
    harbor: (s: number) => void,
    audio: Pick<ReturnType<typeof import('./sound').sound>, 'claim' | 'street'>,
  ) {
    const street = turn.live ? turn.encounter : undefined;
    if (street && turn.live) {
      // Continue resumes the physical attempt, including any stock already lost.
      const point = street.phase + ':' + street.custody;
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
    const t = day().turn?.aid ? 45 : Math.min(45, storyTime(time));
    const walkable = t >= escortArrival || walkStart !== undefined;
    if (t >= escortArrival) turn.restore();
    else if (walkable) turn.contactsAtTurn();
    scene.draw(t, walkable, turn.live ? turn.aid : undefined, turn.body, street, turn.guard);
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
    const line = turn.live || day().turn?.aid ? undefined : exchange.find(([start, end]) => t >= start && t < end);
    actFaces(ctx.scene, t, line);
    if (turn.live) wages.visible = true;
    if (turn.live || day().turn) stageWages(t);
    if (walkable && wages.visible) ctx.terrain.solids?.wagon(wages.position, contacts, false);
    const label =
      turn.live || turn.returning
        ? street?.phase === 'done' ? turn.label() + ' · End of street preview' : turn.label()
        : time < harborEnd
          ? 'Ardea · The harbor'
          : (line?.[3] ?? '');
    caption.classList.toggle('ard-lift', turn.live);
    if ((caption.firstChild?.nodeValue ?? '') !== label) {
      caption.textContent = label;
      if (streetPreview && street?.phase === 'done') {
        const back = document.createElement('a');
        back.className = 'fr-mode-link';
        back.href = location.pathname;
        back.textContent = 'Back to campaign';
        caption.append(back);
      }
      if (line) caption.dataset.speaker = line[2];
      else delete caption.dataset.speaker;
    }
    if (turn.live) {
      const speech = !street || street.age > 3.5 ? ''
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
    if (street) {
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
    if (!street && t >= 20 && t < 23 && walkStart === undefined) harborFlight(camera, time);
    camera.updateMatrixWorld();
    showCopy(time);
    if (t < 45 || (day().turn?.aid && time < 55)) return;
    if (!day().arrestSeen)
      commit('day-street', () => {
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
  const street = { payroll, follow: scene.prisoner, deal: officer, home: cartHandle };
  const opportunities = Object.keys(street) as (keyof typeof street)[];
  let focus: keyof typeof street = 'follow';
  // The pay wagon starts in reach. Keep the arrest in focus until the player acts.
  let inspecting = true;
  function lookAround() {
    focus = opportunities[(opportunities.indexOf(focus) + 1) % opportunities.length];
    inspecting = true;
  }
  function objective() {
    const { stage } = day();
    const { canHear, canAsk, blocked, canBlock, stopped, parked } = convoy(day(), sim.year.tick);
    if (stage === 'choice' && day().arrestSeen) {
      const [title, detail, verb] = streetCues[focus];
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
      return [street[focus], title, detail, verb, focus] as const;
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
          'Return and ' + saveKitchen + '. Marcus stays in custody.',
          'Discuss the price',
          'day-pay',
        ] as const;
      case 'follow': {
        if (parked) {
          const outside = ctx.commander.position.x < -230;
          return [
            outside ? post : scene.keyGuard.position,
            'Riverside prison · Intake',
            outside
              ? 'They’ve stopped Marcus at intake. Ask the guard at the barrier about his transfer.'
              : 'Marcus is still chained to the cart. Speak to the guard beside him.',
            'Ask about Marcus',
            'day-learn',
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
    if (!action || distance(p) > 2.35) return;
    if (action === 'key' || action === 'lock') return rescue.take(action === 'lock');
    if (action === 'payroll') return intercept();
    if (action === 'follow') {
      commit('day-follow', () => face(1.61));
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
    if (action === 'day-learn' && convoy(day(), sim.year.tick).parked) {
      face(Math.atan2(p.x - ctx.commander.position.x, p.z - ctx.commander.position.z));
      commit(action, () => {
        ctx.handling = { action: 'greet', start: ctx.time };
      });
      return;
    }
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
  const mother = { x: -258.15, z: 3.3 };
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
      d.releasedAt !== undefined ||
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
    if (code !== 'KeyR' && code !== 'KeyT') return false;
    if (
      streetLive() &&
      distance(lever) <= 2.35 &&
      commit(code === 'KeyR' ? 'day-grain-watch' : 'day-grain-mill')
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
    if (route === 'safe' && grainControl()) {
      const impounded = convoy(d, sim.year.tick).impounded;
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
          ? 'The guard wants 2 gold. You can still send the grain back.'
          : '<b><button type="button" class="ard-look" data-grain="KeyR"><kbd>R</kbd> Supply Watch · ' +
            (impounded ? '2 gold' : 'permit') +
            '</button></b>Clear the army road. Deliver a full load with proof to keep guards at port.';
      const html =
        '<strong>' +
        (impounded ? 'The guard seized Livia’s grain' : 'Get Livia’s grain past the guard') +
        '</strong>' +
        (dist > 2.35
          ? 'Reach the gate lever. Supply the Watch or trade with the mill.<b>' +
            arrow +
            ' · ' +
            Math.round(dist) +
            ' m</b>'
          : watch +
            '<b><button type="button" class="ard-look" data-grain="KeyT"><kbd>T</kbd> Return grain to the mill</button></b>' +
            'Evade inspection. Deliver arms to the mill for 8 gold and a family ferry.');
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
          ? !!d.grainOrder && sim.year.tick - d.grainReleasedAt! >= 6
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
        intercept(d.grainOrder);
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
                : 'Hide the shipment. Two gold and I let Marcus go.',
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
                'They’re shipping Marcus out with the weapons. Get to the warehouse!',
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
                'I saw the list! They’re shipping Marcus out with the warehouse weapons.',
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
        'Marcus is still in custody. Bring the guard 4 food to free him.',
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
    scene.draw(45, true, undefined, turn.body);
    rescue.update(visible && streetLive());
    if (!deskPlaced && day().evidence?.sources.kitchen) {
      streetLedger(ctx, scene.group, day().evidence);
      deskPlaced = true;
    }
    streetCrew.visible = wages.visible = day().stage === 'choice';
    if (wages.visible) {
      if (day().turn) stageWages();
      ctx.terrain.solids?.wagon(wages.position, contacts, ctx.commander.mounted);
      // Keep an inspected target until reached. Otherwise favor close interactions.
      if (!inspecting && distance(street[focus]) > 2.35)
        for (const key of opportunities)
          if (distance(street[key]) <= 2.35 && distance(street[key]) < distance(street[focus]))
            focus = key;
      if (distance(street[focus]) <= 2.35) inspecting = false;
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
    if (step && step !== 'lever') return afterStreet(step.route, step.age, visible, yaw);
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
          (stage === 'choice' && focus === 'home')) &&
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
                      : action && dist <= 2.35
                        ? stage === 'choice' || task[4] === 'key' || task[4] === 'lock'
                          ? '<button type="button" class="ard-act"><kbd>R</kbd> ' +
                            action +
                            '</button>'
                          : '<kbd>R</kbd> ' + action
                        : (transit ? 'Esc to hide　' : 'Arrows to move　') +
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
    walkAtArrest() {
      if (turn.live && turn.encounter) return false;
      if (previousTime < escortArrival && !turn.leaveHandles()) return false;
      if (previousTime < escortArrival)
        stepView ??= { from: camera.position.clone(), facing: camera.quaternion.clone() };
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
    streetElapsed: scene.streetElapsed,
    crossing(dt: number, crew?: Parameters<typeof scene.crossing>[1]) {
      turn.restore();
      if (scene.retained)
        scene.crossing(document.hidden || document.querySelector('dialog[open]') ? 0 : dt, crew);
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
    update,
    offer,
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
