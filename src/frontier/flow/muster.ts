import { hobble } from '../../sim/soldiers';
import { healthPercent, troops } from '../../sim/troops';
import { keeps, type Squad } from '../../sim/year';
import type { Intel } from './survey';
import { ford, near } from './campaign';
import { fork } from './stitch';

export const devices = {
  kiln: 'M-7 8Q-13 1 -4 -5L-5 0Q1 -4 0 -11Q12 0 6 8Q7 2 3 0Q4 5 -1 9L-3 4Z',
  warden: 'M-9 -8Q0 -6 9 -8L7 3L0 11L-7 3ZM-6 -5L-5 2L-1 7V-4Z',
  moth: 'M0 -2Q-4 -9 -11 -8L-7 1L-3 2Q-10 3 -6 9L-1 5L0 10L1 5L6 9Q10 3 3 2L7 1L11 -8Q4 -9 0 -2',
  commander: 'M-9 10L4 -6L4 -9L11 -11L8 -4L5 -4L-8 11ZM1 -4L-9 -4L-5 -1L-10 2L-4 2Z',
  levy: 'M-1 11V-4L-4 -3L0 -11L4 -3L1 -4V11ZM-9 -2H-6V8H-9ZM6 -2H9V8H6Z',
  archer: 'M-7 -10Q9 0 -7 10Q14 0 -7 -10M-9 1V-1H6L5 -4L11 0L5 4L6 1Z',
  scout: 'M-11 0Q0 -13 11 0Q0 13 -11 0M-6 0Q0 9 6 0Q0 -9 -6 0M-2 0L0 -3L2 0L0 3Z',
  ram: 'M-10 -3H5V-7L11 -3V4H-10ZM-7 5H-3V9H-7ZM4 5H8V9H4Z',
};

export function absence(kind: keyof typeof devices, stars: string) {
  return `<svg viewBox="-15 -16 30 32"><defs><pattern id="${stars}" width="24" height="24" patternUnits="userSpaceOnUse" x="-12" y="-12"><rect width="24" height="24" fill="#020914"/><g fill="#c0e5ff">${Array.from({ length: 37 }, (_, index) => `<circle cx="${(index * 7.87) % 24}" cy="${(index * 17.33) % 24}" r="${0.19 + (index % 4) * 0.083}"/>`).join('')}</g><path fill="#fffcee" d="M15 8L15.5 11L18 11.5L15.5 12L15 15L14.5 12L12 11.5L14.5 11Z"/></pattern></defs><path d="${devices[kind]}" fill-rule="evenodd" fill="url(#${stars})" stroke="#d2b680" stroke-width=".7" stroke-dasharray="4 .6 1 .6"/><path d="M-7 -8L-11 -13M-6 -8L-7 -15M6 5L12 12M7 3L14 8M-3 6L-6 14" fill="none" stroke="#eed5a1" stroke-width=".46"/></svg>`;
}

export function attention(units: Squad[]) {
  return (
    units.find((unit) => unit.repeat || unit.caution === -1) ??
    units.find((unit) => unit.pending?.length)
  );
}

export function readback(info: Intel, units: Squad[]) {
  const waiting = units.filter(
    (unit) => !unit.pending?.length && (unit.repeat || unit.caution === -1),
  );
  const lead = waiting[0];
  if (!lead) return;
  const sites = places(info);
  const target = (unit: Squad) =>
    unit.repeat ? 'Ardea' : sites.find((site) => near(site, unit.goal) < 4.1)?.name;
  const place = target(lead);
  const stance = lead.repeat ? 'back' : lead.stance;
  const wing = waiting.filter(
    (unit) =>
      unit.army === lead.army &&
      !!unit.repeat === !!lead.repeat &&
      (lead.repeat ||
        (unit.stance === stance &&
          (place ? target(unit) === place : near(unit.goal, lead.goal) < 0.1))),
  );
  const order =
    stance === 'back'
      ? 'Retreat to Ardea'
      : `${stance === 'press' ? 'Press' : 'Hold'} ${place ?? 'marked ground'}`;
  const signature = JSON.stringify([
    stance,
    units.map((unit) => unit.id),
    wing.map((unit) => [unit.id, unit.goal.x, unit.goal.z, unit.repeat]),
  ]);
  return { signature, ids: wing.map((unit) => unit.id), stance, order, lead };
}

export function instruction(unit: Squad, tick: number) {
  const queued = unit.pending?.at(-1);
  if (queued)
    return `${{ hold: 'Hold', press: 'Press', back: 'Retreat' }[queued.stance]} queued · ${queued.due - tick}s`;
  if (unit.repeat) return 'Retreat not confirmed · Repeat to withdraw';
  if (unit.caution === -1) return 'Outnumbered · Awaiting confirmation';
  if (unit.stance === 'back')
    return near(unit, keeps.player) <= 0.6 ? 'At Ardea' : 'Falling back to Ardea';
  if (unit.stance === 'press') return 'Pressing the attack';
  return Math.hypot(unit.x - unit.goal.x, unit.z - unit.goal.z) > 0.5
    ? 'March and hold'
    : 'Holding ground';
}

function places(info: Intel) {
  return [
    ...info.seats,
    ...info.villages!,
    { ...ford, name: 'North Bridge' },
    { ...keeps.player, name: 'Ardea' },
    { ...keeps.enemy, name: 'Pharah' },
  ];
}

export function orders(info: Intel, units: Squad[]) {
  const sites = places(info);
  const groups: { lead: Squad; place?: string; count: number; moving: boolean }[] = [];
  for (const unit of units) {
    const place = sites.find((site) => near(site, unit.goal) < 4.1)?.name;
    let group = groups.find((item) => item.lead.stance === unit.stance && item.place === place);
    if (!group) {
      group = { lead: unit, place, count: 0, moving: false };
      groups.push(group);
    }
    group.count++;
    group.moving ||= near(unit, unit.goal) > 0.6;
  }
  const split = groups.length > 1;
  return groups
    .map(({ lead, place, count, moving }) => {
      const press = lead.stance === 'press';
      if (split) {
        if (lead.stance === 'back') return `${count} retreating`;
        if (place) return `${count} ${press ? 'press' : moving ? 'to' : 'at'} ${place}`;
        return `${count} ${press ? 'attacking' : moving ? 'marching' : 'holding'}`;
      }
      if (lead.stance === 'back') return instruction(lead, info.tick);
      if (!place)
        return press
          ? 'Pressing the attack'
          : moving
            ? 'Marching to hold ground'
            : 'Holding ground';
      return `${press ? 'Pressing' : moving ? 'Marching to' : 'Holding'} ${place}`;
    })
    .join(' · ');
}

// Keep one receipt for one command even when formation slots straddle a town boundary.
export function groupOrder(units: Squad[], label: string) {
  const slots = units.map(({ id, goal, stance }) => ({ id, x: goal.x, z: goal.z, stance }));
  return (current: Squad[]) => {
    if (
      current.length !== slots.length ||
      current.some((unit, i) => {
        const slot = slots[i];
        return unit.id !== slot.id || unit.stance !== slot.stance || near(unit.goal, slot) > 0.001;
      })
    )
      return;
    const arrived = current.filter((unit) => near(unit, unit.goal) < 0.6).length;
    return arrived === slots.length
      ? label + ' · In position'
      : label + ' · ' + arrived + '/' + slots.length + ' in position';
  };
}

// The first two watch groups keep their original roster IDs through splits and reloads.
function unitName(unit: Squad) {
  if (unit.guard) {
    const name = ['Titus', 'Felix', 'Gaius', 'Nero', 'Cato', 'Silas'][Number(unit.id.slice(6))];
    return name ? name + ' · Guard' : 'Guard';
  }
  return troops[unit.kind].name;
}

export function muster(card: HTMLElement) {
  let receipt: ReturnType<typeof groupOrder> | undefined;
  const tabs = card.querySelector<HTMLElement>('.fr-health')!;
  const actions = card.querySelector<HTMLElement>('.fr-actions')!;
  const reunite = document.createElement('button');
  reunite.className = 'fr-reunite';
  card.querySelector('i')!.after(reunite);
  const find = document.createElement('button');
  find.className = 'fr-find';
  card.querySelector('small')!.after(find);
  const question = document.createElement('div');
  question.className = 'fr-question';
  tabs.after(question);
  const epitaph = document.createElement('div');
  epitaph.className = 'fr-epitaph';
  epitaph.role = 'status';
  tabs.after(epitaph);
  let losses: { unit: Squad; slot: number; captain: string; until: number }[] = [];
  function mourn(last: Intel, info: Intel, selected: string[]) {
    if (info.realm.lost <= last.realm.lost) return;
    const fallen = last.own.filter((unit) => !info.own.some((live) => live.id === unit.id));
    if (fallen.length !== info.realm.lost - last.realm.lost) return;
    for (const unit of fallen) {
      if (!selected.includes(unit.id)) continue;
      const slot = [...buttons.keys()].indexOf(unit.id);
      if (slot < 0) continue;
      losses.push({
        unit,
        slot,
        captain: last.realm.captains?.[unit.army]?.name ?? 'Ardea',
        until: info.tick + 7,
      });
    }
  }
  const controls = {
    ordered(units: Squad[], label: string) {
      receipt = units.length > 1 && !attention(units) ? groupOrder(units, label) : undefined;
    },
    regroup: () => {},
    highlight: (_id: string | null) => {},
    isolate: (_id: string) => {},
    wing: (_ids: string[]) => {},
    host: () => 0,
    reunite: () => {},
    command: (_stance: 'hold' | 'back') => {},
    restore: () => {},
    track: () => {},
    find: () => {},
    repeat: (_signature: string) => {},
    remainder: () => 0,
    point(id: string | null) {
      const next = id && buttons.has(id) ? id : '';
      if (next === inspecting) return;
      inspecting = next;
      describe();
    },
  };
  const [hold, retreat, follow, rally] = actions.querySelectorAll('button');
  reunite.onclick = () => controls.reunite();
  find.onclick = () => controls.find();
  hold.onclick = () => controls.command('hold');
  rally.onclick = () => controls.regroup();
  follow.onclick = () => controls.track();
  const badge = card.querySelector('.fr-standard g path:last-child')!;
  const crown = badge.getAttribute('d')!;
  let inspecting = '';
  let refusal = '';
  let heardAt = 0;
  let roster = '';
  let layout = '';
  const buttons = new Map<string, HTMLButtonElement>();
  let describe = () => {};
  function inspect(id = '') {
    inspecting = id;
    controls.highlight(id || null);
    describe();
  }
  function refresh(info: Intel, units: Squad[]) {
    if (info.tick - heardAt > 4) refusal = '';
    if (!refusal) heardAt = info.tick;
    const host = controls.host();
    reunite.hidden = !host;
    reunite.textContent = `Rejoin all ${host}`;
    losses = losses.filter((loss) => loss.until > info.tick);
    card.hidden = !units.length && !losses.length;
    find.hidden = units.length < 2;
    find.textContent = `Find ${units.length}`;
    const warning = readback(info, units);
    if (question.dataset.order !== (warning?.signature ?? '')) {
      question.replaceChildren();
      question.dataset.order = warning?.signature ?? '';
      if (warning) {
        const repeat = document.createElement('button');
        repeat.textContent = `Repeat: ${warning.order}`;
        repeat.onclick = () => {
          if (repeat.isConnected) controls.repeat(warning.signature);
        };
        question.append(repeat);
        if (warning.ids.length < units.length) {
          const turn = document.createElement('button');
          turn.textContent =
            warning.ids.length === 1
              ? `Select ${troops[warning.lead.kind].name}`
              : `Select ${warning.ids.length} waiting`;
          turn.onclick = () => {
            if (turn.isConnected) controls.wing(warning.ids);
          };
          question.append(turn);
        }
      }
    }
    const captain = (unit: Squad) => info.realm.captains?.[unit.army]?.name ?? 'Ardea';
    const sites = places(info);
    const wings = new Map<string, Squad[]>();
    const destinations = new Set<string>();
    for (const unit of units) {
      const place =
        unit.stance === 'back'
          ? 'Ardea'
          : (sites.find((site) => near(site, unit.goal) < 4.1)?.name ?? 'Field');
      destinations.add(place);
      const name = `${captain(unit)} · ${place}`;
      if (!wings.has(name)) wings.set(name, []);
      wings.get(name)!.push(unit);
    }
    const status = receipt?.(units);
    // Inspecting an individual guard leaves the formation order intact on reselect.
    const divided = !status && destinations.size > 1;
    const key = units.map((unit) => unit.id).join(',');
    const weave =
      losses.map((loss) => loss.unit.id).join() +
      (divided
        ? [...wings].map(([name, wing]) => name + wing.map((unit) => unit.id).join()).join()
        : '');
    if (key !== roster || weave !== layout) {
      if (key !== roster) refusal = '';
      layout = weave;
      roster = key;
      // Removing a focused tab fires blur synchronously against the outgoing roster.
      describe = () => {};
      if (inspecting) inspect();
      buttons.clear();
      tabs.replaceChildren();
      epitaph.textContent = losses
        .map(({ captain, unit }) => `${captain}’s ${unitName(unit)} fell`)
        .join(' · ');
      for (const [name, wing] of divided ? wings : new Map([['', units]])) {
        const run = document.createElement('div');
        run.className = 'fr-run';
        if (divided) {
          const band = document.createElement('div');
          band.className = 'fr-wing';
          const hem = document.createElement('button');
          hem.className = 'fr-hem';
          hem.textContent = name;
          const ids = wing.map((unit) => unit.id);
          hem.title = `Select ${name} (${ids.length})`;
          hem.onclick = () => controls.wing(ids);
          band.append(run, hem);
          tabs.append(band);
        } else tabs.append(run);
        for (const unit of wing) {
          const tab = document.createElement('button');
          tab.className = 'fr-tab';
          tab.dataset.unit = unit.id;
          if (unit.house) tab.dataset.house = unit.house;
          tab.innerHTML = `<svg viewBox="-12 -12 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${devices[unit.kind]}"/></svg><span></span>`;
          if (unit.house) tab.insertAdjacentHTML('beforeend', fork);
          tab.onpointerenter = tab.onfocus = () => inspect(unit.id);
          tab.onpointerleave = tab.onblur = () => inspect();
          tab.onclick = () => (units.length === 1 ? controls.track() : controls.isolate(unit.id));
          buttons.set(unit.id, tab);
          run.append(tab);
        }
      }
      for (const { unit, slot } of losses) {
        const hole = document.createElement('span');
        hole.className = 'fr-absence';
        hole.setAttribute('aria-hidden', 'true');
        const stars = `stars-${unit.id}`;
        hole.innerHTML = absence(unit.kind, stars);
        const next = tabs.querySelectorAll('.fr-tab,.fr-absence')[slot];
        if (next) next.before(hole);
        else (Array.from(tabs.querySelectorAll('.fr-run')).at(-1) ?? tabs).append(hole);
      }
    }
    if (!units.length) {
      describe = () => {};
      actions.hidden = true;
      card.querySelector('small')!.textContent = '';
      card.querySelector('strong')!.textContent = '';
      card.querySelector('i')!.textContent = '';
      return;
    }
    const guards = units.length > 1 && units.every((unit) => unit.guard);
    actions.hidden = units.length !== 1 && !guards;
    rally.hidden = !guards;
    hold.disabled = guards && !!attention(units);
    follow.textContent = guards ? 'Follow squad' : 'Follow';
    const only = units[0];
    const returning = only.stance === 'back' && !only.repeat && !only.pending?.length;
    const remainder = controls.remainder();
    retreat.hidden = guards || !!only.repeat || (returning && !remainder);
    retreat.disabled = only.pending?.at(-1)?.stance === 'back';
    retreat.textContent = retreat.disabled
      ? 'Retreat sent'
      : returning
        ? `Select other ${remainder}`
        : 'Fall back to Ardea';
    retreat.onclick = returning ? controls.restore : () => controls.command('back');
    for (const unit of units) {
      const tab = buttons.get(unit.id)!;
      const strength = `${Math.ceil(healthPercent(unit))}%`;
      tab.style.setProperty('--strength', strength);
      tab.classList.toggle('fr-hit', unit.hit >= info.tick - 2);
      tab.classList.toggle(
        'fr-broken',
        !unit.pending?.length && (!!unit.repeat || unit.caution === -1),
      );
      tab.querySelector('span')!.textContent = strength === '100%' ? '' : strength;
      const loan = unit.house && info.seats.find((seat) => seat.id === unit.house);
      tab.title = loan
        ? `Find ${loan.name} Levy · ${unit.hp} HP`
        : units.length === 1
          ? `Follow ${captain(unit)}’s ${unitName(unit)}`
          : `Choose ${captain(unit)}’s ${unitName(unit)}`;
      tab.setAttribute(
        'aria-label',
        `${loan ? loan.name + ' Levy, ' : ''}${captain(unit)}’s ${unitName(unit)}, ${strength}, ${instruction(unit, info.tick)}`,
      );
    }
    describe = () => {
      for (const unit of units)
        buttons.get(unit.id)!.classList.toggle('fr-inspected', unit.id === inspecting);
      const lead = units.find((unit) => unit.id === inspecting) ?? units[0];
      const single = units.length === 1 || !!inspecting;
      const company = units.every((unit) => unit.army === lead.army);
      const waiting = attention(units);
      badge.setAttribute('d', single ? devices[lead.kind] : crown);
      badge.setAttribute('fill-rule', 'evenodd');
      card.querySelector('small')!.textContent = single
        ? `Captain ${captain(lead)}${lead.men ? ' · ' + lead.men.length + ' soldiers' + (hobble(lead) < 0.995 ? ' · ' + Math.round(100 * (1 - hobble(lead))) + '% slower' : '') : ''}${inspecting ? ` · ${Math.ceil(healthPercent(lead))}%` : ''}`
        : `${units.length} ${units.every((u) => u.guard) ? 'guards' : 'regiments'}`;
      card.querySelector('strong')!.textContent = single
        ? lead.house
          ? `${info.seats.find((seat) => seat.id === lead.house)?.name} Levy`
          : unitName(lead)
        : company
          ? `Captain ${captain(lead)}`
          : 'Ardea troops';
      card.querySelector('i')!.textContent =
        refusal ||
        (warning
          ? `${captain(warning.lead)} · ${warning.lead.repeat ? 'Retreat unconfirmed' : 'Outnumbered'} · ${warning.ids.length} waiting`
          : waiting
            ? `${units.length > 1 ? `${captain(waiting)} · ` : ''}${instruction(waiting, info.tick)}`
            : divided && !single
              ? 'Select a group to give separate orders'
              : (!single && status) || orders(info, single ? [lead] : units));
    };
    describe();
  }
  return {
    mourn,
    clearLosses() {
      losses = [];
    },
    controls,
    refresh,
    refused: () => !!refusal,
    reply(value: string) {
      refusal = value;
      describe();
    },
  };
}
