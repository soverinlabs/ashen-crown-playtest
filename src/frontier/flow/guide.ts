import { span, clock, type Seat } from '../../sim/year';
import { claimTime } from '../../sim/holdings';
import { fen, near, score, requirement, posted } from './campaign';
import type { Intel } from './survey';
import type { FrontierContext } from '../types';
import './guide.css';

export function guide(field: HTMLElement, training: boolean, visit: (seat: Seat) => void) {
  const bar = document.createElement('section');
  bar.className = 'fr-guide';
  bar.innerHTML = `<button class="fr-goal" aria-expanded="true"></button>
    <button class="fr-practice">${training ? 'Restart drill' : 'Practice'}</button>
    <div><span></span><button class="fr-step"></button></div>`;
  field.append(bar);
  const [goal, practice, step] = bar.querySelectorAll('button');
  const detail = bar.querySelector('span')!;
  goal.onclick = () => {
    const open = goal.getAttribute('aria-expanded') !== 'true';
    goal.setAttribute('aria-expanded', String(open));
    detail.parentElement!.hidden = !open;
  };
  function show(text: string, label: string, act: () => void) {
    if (detail.textContent !== text) detail.textContent = text;
    if (step.textContent !== label) step.textContent = label;
    step.onclick = act;
    step.hidden = !label;
  }
  return {
    practice,
    update(
      info: Intel,
      ids: string[],
      choose: () => void,
      march: (point: Intel['own'][number]['goal']) => void,
      look: () => void,
      hungry = false,
      hold = false,
      local = false,
      lead = false,
    ) {
      if (info.winner) {
        goal.textContent = 'Campaign over · ' + clock(info.tick);
        goal.title = 'Final result';
        return show('Explore the map. Press R for results.', '', () => {});
      }
      if (local) {
        goal.title = 'Press C to return to Veyra.';
        goal.textContent = lead ? 'Your guards' : 'Explore Ardea';
        return show(
          lead
            ? 'Select your guards and right-click to move. Press C to return.'
            : 'Press C to return to Veyra. Find paid work at the market.',
          '',
          () => {},
        );
      }
      goal.title = info.openCampaign
        ? 'Win the backing of three towns, capture Pharah’s keep or hold all three crown pieces for 60 seconds in winter.'
        : `Five town councils choose the next ruler. Each gets one vote. Lead at ${clock(3 * span(info))}, destroy Pharah Keep with a siege camp and a working village east of the river, or hold all three crown pieces for 60 seconds in winter. Click to toggle tips.`;
      goal.textContent = info.openCampaign
        ? `Three towns to win · ${score(info)}`
        : `${training ? 'Practice · ' : 'Crown · '}${score(info)} · ${clock(3 * span(info) - info.tick)} left`;
      if (hungry) {
        goal.textContent = hold
          ? 'Win the crown · Gate safe'
          : 'Win the crown · Gate weakens in ' + clock(Math.max(0, 300 - info.tick));
        return show(
          hold
            ? 'Your captain stopped the sale. Get food at the striped stall so your guards can leave town.'
            : 'Hungry guards will sell the gate’s iron for food, cutting its strength in half. Stop them at the pay office.',
          '',
          () => {},
        );
      }
      const farm = fen(info);
      const candidates = info.seats.filter((s) => s.oath !== 'player');
      const court =
        candidates.find((s) => posted(info, s)) ??
        candidates.find((s) => info.own.some((u) => near(u.goal, s) < 2.2)) ??
        candidates[0];
      const enemy = info.foes.find((u) => near(u, farm) < 6);
      const bound = (site: typeof farm | NonNullable<typeof court>) =>
        info.own.some(
          (u) =>
            near(u.goal, site) < 2.2 || u.pending?.some((o) => o.pos && near(o.pos, site) < 2.2),
        );
      if (
        farm.owner !== 'player' &&
        info.tick < 120 &&
        farm.burnedUntil <= info.tick &&
        !info.seats.some((s) => s.oath === 'player')
      ) {
        if (enemy)
          return show(
            'Pharah’s troops reached Nysa. Send help to clear the farm.',
            ids.length ? 'Reinforce' : 'Select troops',
            ids.length ? () => march(farm) : choose,
          );
        if (farm.taking === 'player')
          return show(
            `Stay here for ${claimTime(farm) - farm.seconds}s to secure food.`,
            'Follow',
            look,
          );
        if (bound(farm))
          return show('Marching to Nysa. Hold the farm to feed your army.', 'Follow', look);
        if (!ids.length)
          return show('Click a blue flag or press 1 to select troops.', 'Select army 1', choose);
        return show('Right-click Nysa to capture your first food supply.', 'Send troops', () =>
          march(farm),
        );
      }
      if (!court)
        return show('All five votes are yours. Protect your allies until time runs out.', '', look);
      const enemyNear = info.foes.find((u) => near(u, court) < 6);
      if (posted(info, court) || bound(court))
        return show(`${court.name} · ${requirement(info, court)}`, 'Negotiate', () => visit(court));
      const tip = enemyNear
        ? 'Pharah has troops here.'
        : court.oath === 'enemy'
          ? 'Pharah holds this vote.'
          : farm.owner === 'player' && info.tick < 120
            ? 'Food secured.'
            : 'Five town councils choose the next ruler. Each gets one vote.';
      show(
        `${tip} Send troops to ${court.name} to earn its support.`,
        ids.length ? 'March' : 'Select troops',
        ids.length ? () => march(court) : choose,
      );
    },
  };
}

// Run the same game in an isolated frame. Keep the campaign and camera in memory.
export function practiceRoom(ctx: FrontierContext, suspend: (paused: boolean) => void) {
  const room = document.createElement('dialog');
  room.className = 'fr-room';
  room.innerHTML = '<button>Exit practice · Return</button><p>Preparing the training ground…</p>';
  document.body.append(room);
  const exit = room.querySelector('button')!;
  exit.onclick = () => room.close();
  room.onclose = () => {
    room.querySelector('iframe')?.remove();
    suspend(false);
    ctx.emit('practice', false);
  };
  return () => {
    if (room.open) return;
    suspend(true);
    ctx.emit('practice', true);
    room.showModal();
    const frame = document.createElement('iframe');
    frame.name = 'frontier-practice';
    frame.title = 'Practice against Pharah';
    frame.src = location.pathname + '?practice=1';
    frame.onload = () => {
      if (room.open) frame.contentWindow?.focus();
    };
    room.append(frame);
  };
}
