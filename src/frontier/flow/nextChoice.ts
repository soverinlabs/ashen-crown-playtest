import { Vector3 } from 'three/webgpu';
import type { FrontierContext } from '../types';
import './nextChoice.css';

const icons = {
  bread: 'M3 16c-2-4 2-10 8-12s10 0 11 4-2 8-8 11S5 20 3 16Z M7 6l3 4m1-6 3 4m1-5 3 4',
  guard: 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6L12 2Z M12 3v17M4 9h16',
  fish: 'M2 7l5 3q8-9 15 2-7 11-15 2l-5 3 1-5-1-5Z M16 7q-4 5 0 10M18 11v1',
};
type Item = {
  id: string;
  title: string;
  detail: string;
  icon: keyof typeof icons;
  at: { x: number; z: number };
};

export function nextChoice(ctx: FrontierContext, select: (id: string) => void) {
  const panel = document.createElement('dialog');
  panel.className = 'ard-choice ard-next';
  panel.setAttribute('aria-label', 'Choose what to do next');
  panel.innerHTML =
    '<section></section><footer><span><kbd>←</kbd> <kbd>→</kbd> Choose　<kbd>Enter</kbd> Confirm</span><button><kbd>Esc</kbd> Walk away</button></footer>';
  const row = panel.querySelector('section')!;
  const leave = panel.querySelector('button')!;
  let cards: { button: HTMLButtonElement; anchor: Vector3; screen: Vector3 }[] = [];
  function close() {
    panel.close();
    panel.remove();
  }
  function choose(id: string) {
    if (!panel.open) return;
    close();
    select(id);
  }
  leave.onclick = () => choose('leave');
  panel.oncancel = (event) => {
    event.preventDefault();
    choose('leave');
  };
  panel.onkeydown = (event) => {
    event.stopPropagation();
    const key = event.key;
    if (event.repeat && (key === 'Enter' || key === ' ')) event.preventDefault();
    if (!key.startsWith('Arrow')) return;
    event.preventDefault();
    const buttons = [...row.querySelectorAll('button'), leave];
    const i = buttons.findIndex((b) => b === document.activeElement);
    const step = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
    buttons[(i + step + buttons.length) % buttons.length].focus();
  };

  // Keep the whole group together if even one target is offscreen or obscured by a card.
  function update() {
    if (!panel.open) return;
    const w = panel.clientWidth,
      h = panel.clientHeight;
    const width = cards[0].button.offsetWidth;
    const height = Math.max(...cards.map((c) => c.button.offsetHeight));
    const anchored =
      w >= 700 &&
      cards.every(({ anchor, screen }, i) => {
        screen.copy(anchor).project(ctx.camera);
        screen.x = ((1 + screen.x) * w) / 2;
        screen.y = ((1 - screen.y) * h) / 2;
        if (
          Math.abs(screen.z) > 1 ||
          Math.min(screen.x, w - screen.x) < width / 2 + 16 ||
          screen.y < height + 52 ||
          screen.y > h - 74
        )
          return false;
        for (let j = 0; j < i; j++) {
          const other = cards[j].screen;
          if (
            Math.abs(screen.x - other.x) < width + 18 &&
            Math.abs(screen.y - other.y) < height + 48
          )
            return false;
        }
        return true;
      });
    panel.classList.toggle('anchored', anchored);
    if (anchored)
      for (const { button, screen } of cards) {
        button.style.setProperty('--anchor-x', Math.round(screen.x) + 'px');
        button.style.setProperty('--anchor-y', Math.round(screen.y) + 'px');
      }
  }

  function show(items: Item[]) {
    if (panel.open || !items.length) return;
    panel.classList.remove('anchored');
    row.replaceChildren();
    cards = items.map(({ id, title, detail, icon, at: { x, z } }) => {
      const button = document.createElement('button');
      button.innerHTML =
        '<i><svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
        icons[icon] +
        '"/></svg></i><strong></strong><span></span>';
      button.querySelector('strong')!.textContent = title;
      const line = button.querySelector('span')!;
      for (const part of detail.split(/([+−-]?\d+ (?:gold|food|meals)\b)/i)) {
        if (/^[+−-]?\d/.test(part)) {
          const amount = document.createElement('b');
          amount.textContent = part;
          line.append(amount);
        } else line.append(part);
      }
      button.onclick = () => choose(id);
      row.append(button);
      return {
        button,
        anchor: new Vector3(x, ctx.terrain.heightAt(x, z) + 2.2, z),
        screen: new Vector3(),
      };
    });
    document.body.append(panel);
    panel.showModal();
    cards[0].button.focus({ preventScroll: true });
    update();
  }
  return { show, update, close, isOpen: () => panel.open };
}
