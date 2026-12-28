import { walkHarbor } from '../../sim/harbor-walk';
import { Vector3 } from 'three/webgpu';
import {
  canHoldPost,
  canLand,
  onApron,
  canLeadRescue,
  canSendMillCrew,
  escortRescue,
  newHarbor,
  stepHarbor,
  harborActions,
  harborObjective,
  type Harbor,
} from '../../sim/harbor-operation';
import type { Signal } from '../../sim/south-hollow';
import type { FrontierContext } from '../types';
import { harborOperation } from '../world/harbor-operation';

export function harborArrival(source: Signal, state: Harbor) {
  if (state.brothersTogether)
    return 'Marcus and Tomas are with the families. They need seats together.';
  if (state.marcus) return 'Marcus is waiting by the gangway to lead the rescue.';
  const { entry, start } = source.route;
  if (start === 'intercept')
    return state.wasCaptive
      ? 'Marcus is in the prison column.'
      : 'Marcus reached the quay on foot.';
  if (entry === 'trade')
    return state.wasCaptive
      ? 'You kept the docket. Marcus is still in chains.'
      : 'You resealed the crate. The guard freed Marcus.';
  if (entry) return 'Marcus is in the prison column.';
  if (state.wasCaptive) return 'Posting the docket put Marcus back in chains.';
  return start === 'passage'
    ? 'The merchants brought Marcus to the quay.'
    : 'Marcus reached the quay in hiding.';
}

export function harborDeparture(state: Harbor) {
  if (state.flee) return 'Escaping inland.';
  if (state.sail) return state.boarded ? 'Families are boarding.' : 'Boarding the pilot boat.';
  if (state.rescued) return 'The prisoners are escaping.';
  return state.wasCaptive && !state.captive ? 'Marcus leaves the prison line.' : 'Staying in Vera.';
}

export function harborCommand(ctx: FrontierContext, panel: HTMLElement, replay: () => void) {
  const draw = harborOperation(ctx);
  const view = ctx.camera;
  const aim = new Vector3();
  const quay = new Vector3(-8, 2, -86);
  const actions = panel.querySelector('nav')!;
  const goal = panel.querySelector('strong')!;
  const cash = panel.querySelector('b')!;
  const receipt = panel.querySelector('header small')!;
  const help = panel.querySelector('footer')!;
  const pause = panel.querySelector('dialog small')!;
  const previous = pause.innerHTML;
  const pins = ['KeyE', 'KeyF', 'KeyG'].map((code) => {
    const button = document.createElement('button');
    button.className = 'ard-pin';
    button.hidden = true;
    button.textContent = code.slice(-1);
    button.onclick = () => key(code);
    panel.append(button);
    return { code, pin: button };
  });
  let state: ReturnType<typeof newHarbor>,
    source: Signal,
    rook: boolean,
    fov: number,
    canReplay = false,
    last = '';
  function start(signal: Signal, available: boolean, saved?: Harbor) {
    source = signal;
    rook = available;
    ctx.shadowFocus = quay;
    fov = view.fov;
    view.clearViewOffset();
    view.fov = 46;
    restart(saved);
  }
  const focus = quay.clone();
  let follow = 0;
  let actor: ReturnType<typeof ctx.scene.getObjectByName>;
  function restart(saved?: Harbor) {
    follow = 0;
    focus.copy(quay);
    state = saved ?? newHarbor(source, rook);
    canReplay = false;
    last = '';
    update(0);
  }
  function key(code: string) {
    if (state.phase === 'done') {
      if (!canReplay) return;
      if (code === 'KeyE') restart();
      if (code === 'KeyF') {
        canReplay = false;
        draw(undefined, 0);
        ctx.shadowFocus = undefined;
        view.fov = fov;
        view.updateProjectionMatrix();
        pause.innerHTML = previous;
        replay();
      }
    } else stepHarbor(state, 0, code);
  }
  function update(dt: number, direction = 0) {
    if (canReplay) walkHarbor(state, dt, direction);
    stepHarbor(state, dt);
    const endingReady = draw(state, dt);
    const scale = Math.max(1, 1.2 / view.aspect);
    if (endingReady && state.walk !== undefined) {
      actor ??= ctx.scene.getObjectByName('HarborVeyra');
      if (actor) {
        follow = Math.min(1, follow + dt * 1.25);
        focus.lerp(actor.position, 1 - Math.exp(-6 * dt));
      }
    }
    view.position.set(
      focus.x - follow * 4,
      focus.y + (19 - 10 * follow) * scale,
      focus.z + (17 - 10 * follow) * scale,
    );
    view.lookAt(focus);
    view.updateProjectionMatrix();
    view.updateMatrixWorld();
    const done = state.phase === 'done';
    canReplay = done && endingReady;
    const orders = harborActions(state);
    for (const { code, pin } of pins) {
      const order = state.phase !== 'settle' && orders.find((a) => a.key === code);
      if (pin.hidden === !!order) pin.hidden = !order;
      if (!order) continue;
      const { target, label } = order;
      aim.set(target.x, 2.7, target.z).project(view);
      if (pin.title !== label) {
        pin.title = label;
        pin.setAttribute('aria-label', label);
      }
      pin.style.left = 50 + aim.x * 50 + '%';
      pin.style.top = 50 - aim.y * 50 + '%';
    }
    const text = harborObjective(state)[0];
    const signature = [
      text,
      state.phase,
      canReplay,
      state.message,
      state.order,
      state.ally.strength,
      state.enemy.strength,
      ...orders.map((a) => a.label + a.detail),
    ].join('|');
    if (signature === last) return;
    last = signature;
    const rescue = escortRescue(state);
    pause.textContent = onApron(state)
      ? 'Stay with the pilot until he reaches the ramp. E or F abandons him for good.'
      : state.phase === 'deploy' && !canLand(state) && orders.some((a) => a.key === 'KeyG')
        ? state.helenaPilot
          ? 'G escorts Mum’s pilot. Once he reaches the ramp, send your guards for the prisoners.'
          : 'G sends your guards to escort the pilot. Families get seats, prisoners stay behind.'
        : canLand(state)
          ? 'G commits at the signal. E or F cancels before contact.'
          : orders.some((a) => a.key === 'KeyG') && state.phase === 'counter'
            ? canLeadRescue(state)
              ? 'G sends Marcus inland with the prisoners. E or F recalls him before contact.'
              : canSendMillCrew(state)
                ? 'G sends the ferry crew to the jailer. E or F recalls them before contact.'
                : state.secured === 'quay'
                  ? 'G sends the inspector to the jailer. Hold the quay.'
                  : 'G hires the dockhands for the rescue. E or F cancels before contact.'
            : rescue
              ? state.order
                ? 'Your crew is intercepting the prison column.'
                : 'Press E or click the E marker to send your guards.'
              : 'E or F · Give an order. Change your target while the squad moves.';
    cash.textContent = done
      ? 'Port controlled by the ' + state.city
      : orders.some((a) => /gold|hire|pay /i.test(a.label + a.detail))
        ? state.gold + ' gold'
        : '';
    if (done && !canReplay) {
      goal.textContent = harborDeparture(state);
      receipt.textContent = state.flee ? 'The army blocks the ships.' : state.message;
      help.textContent = 'Esc · Pause';
      actions.replaceChildren();
      return;
    }
    goal.textContent = done ? state.personal : text;
    const entry = source.route.entry;
    const home = entry === 'watch' || entry === 'mill' || entry === 'impounded' || entry === 'recovered';
    const crossing = entry === 'escort' || entry === 'barricade';
    const origin = home
      ? 'Mum kept the kitchen.'
      : crossing
        ? 'Mum crossed safely.'
        : harborArrival(source, state);
    if (done) {
      receipt.textContent =
        (home || crossing ? origin + ' ' : '') +
        (source.route.evidence?.decision === 'exemption' ? 'Tomas owes your service. ' : '') +
        state.message +
        (state.rescued ? ' Prisoners freed.' : ' Other prisoners held.');
    } else if (state.phase === 'deploy' && !state.order) {
      const backing =
        state.sabinaBerth && state.families
          ? 'Sabina reserves a family berth even if you rescue the prisoners.'
          : state.cargo === 'watch'
            ? 'Your weapons armed one extra Watch guard.'
            : state.cargo === 'army'
              ? 'Your weapons armed one extra enemy.'
              : state.fedMill && !state.insider
                ? 'Your grain staffed the ferry. Hold the quay to send its crew after Marcus.'
                : state.dockhands && !state.familyDeal
                  ? state.gold >= 8
                    ? 'Take the signal to hire two dockhands for 8 gold.'
                    : 'The dockhands want 8 gold to hold the signal during a rescue.'
                  : state.familyDeal
                    ? 'Trade the prison route for family seats or rescue the prisoners.'
                    : 'Your seal buys passage. Families need a held berth.';
      receipt.textContent =
        origin +
        ' ' +
        backing +
        (state.register && state.captive && canHoldPost(state, 'signal')
          ? ' Hold the port to free Marcus.'
          : state.proof
            ? ' Your proof won a guard.'
            : '');
    } else receipt.textContent = state.message;
    help.textContent = done
      ? (state.sail ? 'W S · Walk the deck' : 'W S · Walk the shore') +
        '    Enter · Finish    Esc · Pause'
      : rescue
        ? state.order
          ? 'Esc · Pause'
          : 'Click the marker or press E    Esc · Pause'
        : state.phase === 'settle'
          ? 'Choose your terms    Esc · Pause'
          : (state.ally.moving
              ? 'Click another target to redirect'
              : 'Click a target or choose an order') + '    Esc · Pause';
    const choices = done
      ? [
          {
            key: 'KeyE',
            label: 'Replay the harbor',
            detail: 'Restore the allies and gold you arrived with.',
          },
          { key: 'KeyF', label: 'Replay from the road', detail: 'Change who gets the weapons.' },
        ]
      : orders;
    actions.replaceChildren(
      ...choices.map((a) => {
        const button = document.createElement('button');
        button.className = 'ard-major';
        if (!done) button.setAttribute('aria-pressed', String(state.order === a.key));
        const k = document.createElement('kbd'),
          small = document.createElement('small');
        k.textContent = a.key.slice(-1);
        small.textContent = a.detail;
        button.append(k, a.label, small);
        button.onclick = () => key(a.key);
        return button;
      }),
    );
  }
  return {
    start,
    key,
    update,
    position: () => (canReplay && actor && state.walk !== undefined ? actor.position : state.ally),
    target: () => (canReplay ? undefined : harborObjective(state)[2]),
    canFinish: () => canReplay,
    save: () => state,
  };
}
