import { streetAccount } from '../../sim/ardea';
import { carry, dyes, metals, outfits, shields, standing, titles, type Gear } from '../ride/gear';
import { goods, type HouseholdOrder } from '../../sim/household';
import type { FrontierContext } from '../types';

export function wardrobe(
  anchor: HTMLButtonElement,
  gear: Gear,
  ctx: FrontierContext,
  stop: () => void,
  stamina: () => number,
  pages: Record<string, () => void>,
  save: (replace: boolean) => string,
  recall: () => void,
) {
  const button = document.createElement('button');
  const field = anchor.closest<HTMLElement>('.fr-field')!;
  const paths = {
    gold: 'M10 1a9 9 0 1 0 .01 0M10 5l4 5-4 5-4-5Z',
    food: 'M4 18L15 3M10 11Q2 10 4 4Q10 5 10 11ZM7 14Q13 18 16 12L7 14Z',
    timber: 'M2 12L12 2Q18 1 18 8L8 18Q1 19 2 12ZM2 12Q8 11 8 18',
    stone: 'M2 14L5 5L13 3L19 12L14 17H6ZM5 5L11 10L13 3M11 10L14 17',
  };
  const icon = (g: keyof typeof paths) =>
    `<svg viewBox="0 0 20 20" width="18" height="18" stroke="currentColor" stroke-width="1.5" fill="none" aria-hidden="true"><path d="${paths[g]}"/></svg>`;
  button.innerHTML =
    icon('gold') + '<b></b><kbd>G</kbd><output aria-live="polite"></output><i></i>';
  button.title = 'Gold · Open menu (G)';
  button.className = 'fr-wallet';
  field.append(button);
  const amount = button.querySelector('b')!,
    gain = button.querySelector('output')!,
    meter = button.querySelector('i')!;
  let previous: number | undefined,
    energy = -1;
  ctx.frame(() => {
    const gold = ctx.sim.year.realms.player.gold;
    if (previous !== gold && !panel.open) {
      if (previous !== undefined && !field.hidden && field.classList.contains('roaming')) {
        const change = gold - previous;
        for (const animation of gain.getAnimations()) animation.cancel();
        gain.classList.toggle('spent', change < 0);
        gain.textContent = (change > 0 ? '+' : '−') + Math.abs(change);
        const lift = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 6;
        const flash = gain.animate(
          [
            { opacity: 1, transform: `translateY(${lift}px)` },
            { opacity: 1, transform: 'none', offset: 0.08 },
            { opacity: 1, transform: 'none', offset: 0.8 },
            { opacity: 0, transform: `translateY(${-lift}px)` },
          ],
          { duration: 2200 },
        );
        flash.onfinish = () => {
          if (flash.playState === 'finished') gain.textContent = '';
        };
      }
      amount.textContent = String(gold);
      button.title = gold+' gold · Open menu (G)';
      previous = gold;
    }
    const value = Math.round(stamina() * 100);
    if (value !== energy) {
      meter.hidden = value === 100;
      meter.style.transform = 'scaleX(' + value / 100 + ')';
      energy = value;
    }
  });
  const panel = document.createElement('dialog');
  panel.className = 'fr-gear';
  panel.setAttribute('aria-label', 'Veyra’s menu');
  anchor.parentElement!.after(panel);
  let speed: number | undefined;
  let next: (() => void) | undefined;
  panel.onclose = () => {
    if (panel.open || speed === undefined) return;
    ctx.sim.speed = speed;
    speed = undefined;
    button.blur();
    const go = next;
    next = undefined;
    go?.();
  };
  window.addEventListener(
    'keydown',
    (e) => {
      if (!panel.open) return;
      if (e.code === 'KeyG' && !e.repeat) {
        e.stopPropagation();
        panel.close();
      }
    },
    true,
  );
  button.onclick = () => {
    if (panel.open || speed !== undefined) return;
    stop();
    speed = ctx.sim.speed;
    ctx.sim.speed = 0;
    const rank = standing(ctx.sim.year);
    function draw(tab = 'Bag', message = '') {
      const y = ctx.sim.year,
        h = y.household,
        r = y.realms.player;
      const home =
        Math.hypot(ctx.commander.position.x + 257.2, ctx.commander.position.z - 4.5) < 2.95;
      panel.innerHTML =
        '<form method="dialog"><button aria-label="Close menu">Close ×</button></form><small>VEYRA · ' + r.gold + ' gold</small><h2></h2>';
      panel.querySelector('h2')!.textContent =
        rank === 1 && !h?.done?.length ? 'Ardea resident' : titles[rank];
      function action(label: string, click: () => void, parent: HTMLElement = panel) {
        const item = document.createElement('button');
        item.textContent = label;
        item.onclick = click;
        parent.append(item);
        return item;
      }
      const nav = document.createElement('nav');
      panel.append(nav);
      for (const name of h ? ['Bag', 'Clothes', 'Home', 'More'] : ['Clothes', 'More'])
        action(name, () => draw(name), nav).setAttribute('aria-pressed', String(tab === name));
      const note = (text: string) => {
        const p = document.createElement('p');
        p.textContent = text;
        panel.append(p);
      };
      if (tab === 'More') {
        for (const [label, go] of Object.entries({ ...pages, Practice: () => anchor.click() })) {
          if ((label === 'Command' || label === 'Orders') && h && !h.fed.some(Boolean)) continue;
          if (label === 'Campaign' && h?.localStart && !h.atWar) continue;
          action(label, () => {
            next = go;
            panel.close();
          });
        }
        if (h)
          action(message.startsWith('Replace') ? 'Confirm replacement' : 'Save and quit', () =>
            draw(tab, save(message.startsWith('Replace'))),
          );
        if (message) note(message);
        return;
      }
      if (h && tab !== 'Clothes') {
        const house = tab === 'Home';
        if (h.day) {
          if (house) note('Home key · Helena’s kitchen');
          else {
            note(streetAccount(h.day));
            if (!h.atWar && !h.mission && !h.cargo && !ctx.sim.year.winner)
              action('Mark the way back', () => {
                next = recall;
                panel.close();
              });
          }
          if (h.report) note(h.report);
        }
        const run = (action: HouseholdOrder['action']) => {
          const error = ctx.sim.order({ type: 'household', action });
          if (!error) ctx.handling = { action, start: ctx.time };
          draw(tab, error ?? '');
        };
        if (house)
          note(
            home
              ? 'Bag / Chest · Move up to 5 at a time.'
              : 'Return to your front door by the market.',
          );
        for (const g of goods) {
          const line = document.createElement('div');
          line.className = 'fr-item';
          const n = r[g] ?? 0,
            s = h.chest?.[g] ?? 0;
          line.innerHTML =
            icon(g) +
            '<span>' +
            g +
            '</span><b>' +
            (house && home ? n + ' / ' + s : house ? s : n) +
            '</b>';
          if (house && home) {
            action('Store', () => run(('store-' + g) as HouseholdOrder['action']), line).disabled =
              !n;
            action('Take', () => run(('take-' + g) as HouseholdOrder['action']), line).disabled =
              !s;
          }
          panel.append(line);
        }
        if (house && home && !h.awning)
          action('Add a canvas awning · 10 timber', () => run('awning'));
        if (house && h.awning) note('Canvas awning fitted');
        if (!house) note(home ? 'At home · Open Home to use your chest.' : 'Trust · ' + r.word);
        if (message) note(message);
        return;
      }
      function choose(
        key: 'carry' | 'outfit' | 'dye' | 'metal' | 'shield',
        name: string,
        names: string[],
      ) {
        const label = document.createElement('label'),
          select = document.createElement('select');
        label.textContent = name;
        if (key === 'outfit') select.add(new Option('Automatic · ' + outfits[rank], '-1'));
        names.forEach((text, i) => {
          const locked = key === 'outfit' && i > rank;
          const option = new Option(
            text + (locked ? ' · ' + (i === 1 ? 'Kitchen or delivery' : titles[i]) : ''),
            String(i),
          );
          option.disabled = locked;
          select.add(option);
        });
        select.value = String(gear[key]);
        select.onchange = () => {
          gear[key] = Number(select.value);
        };
        label.append(select);
        panel.append(label);
      }
      choose('outfit', 'Clothing', outfits);
      choose('carry', 'Carry', carry);
      choose('dye', 'Dye', Object.keys(dyes));
      choose('metal', 'Blade', Object.keys(metals));
      choose('shield', 'Shield', Object.keys(shields));
      for (const key of ['swordDrawn', 'shieldRaised'] as const) {
        const toggle = document.createElement('button');
        const update = () => {
          toggle.textContent =
            key === 'swordDrawn'
              ? gear[key]
                ? 'Sheathe sword · Q'
                : 'Draw sword · Q'
              : gear[key]
                ? 'Stow shield · Shift + Q'
                : 'Ready shield · Shift + Q';
        };
        toggle.onclick = () => {
          gear[key] = !gear[key];
          update();
        };
        update();
        panel.append(toggle);
      }
      const detail = document.createElement('p');
      detail.textContent = [
        'Share food at the workers’ kitchen or finish a delivery to earn a travel cloak.',
        h?.localStart && !h.atWar
          ? h.sharedMeal
            ? 'The dock crew gave you this cloak for sharing your food.'
            : 'You earned a travel cloak on your first delivery.'
          : 'Win two towns’ votes to wear the command mantle.',
        'Win the crown to wear royal robes.',
        'Your crown and robes are yours to wear.',
      ][rank];
      panel.append(detail);
    }
    draw(ctx.sim.year.household ? 'Bag' : 'Clothes');
    panel.showModal();
  };
  return button;
}
