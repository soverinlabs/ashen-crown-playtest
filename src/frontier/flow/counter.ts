import './counter.css';

export type CounterOffer = {
  label: string;
  detail?: string;
  disabled?: boolean;
  confirm: () => void;
};

export function browse(name: string, gold: number, offers: CounterOffer[], stock?: string) {
  if (!offers.length || document.querySelector('.fr-counter[open]')) return;
  const panel = document.createElement('dialog');
  panel.className = 'fr-counter';
  panel.setAttribute('aria-label', name);
  panel.innerHTML = `<header><span>Street trade</span><span>◉ ${gold} gold</span></header><h2></h2><footer><button>Leave · Esc</button></footer>`;
  panel.querySelector('h2')!.textContent = name;
  if (stock) panel.querySelector('header span')!.textContent = stock;
  panel.querySelector('button')!.onclick = () => panel.close();
  for (const offer of offers) {
    const button = document.createElement('button');
    const icon = offer.label.startsWith('Mark ')
      ? 'M12 22S4 13 4 9a8 8 0 1116 0c0 4-8 13-8 13Z M15 9a3 3 0 11-6 0 3 3 0 016 0'
      : offer.label.startsWith('Sell ')
        ? 'M2 8a10 4 0 1020 0 10 4 0 10-20 0 M2 8v8a10 4 0 0020 0V8 M2 12a10 4 0 0020 0'
        : /stone|iron/i.test(offer.label)
          ? 'M2 16l5-9 9-3 6 12-5 4H6z M7 7l6 9 3-12M2 16h20'
          : /wood|timber/i.test(offer.label)
            ? 'M3 15L15 3l6 6-12 12H3z M3 15l6 6m-3-9 6 6'
            : 'M3 12h18q-2 9-9 9T3 12z M7 9Q4 6 7 3m5 6q-3-3 0-6m5 6q-3-3 0-6';
    button.innerHTML = `<svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="${icon}"/></svg><span></span>`;
    button.querySelector('span')!.textContent = offer.label;
    if (offer.detail) {
      const detail = document.createElement('small');
      detail.textContent = offer.detail;
      button.querySelector('span')!.append(detail);
    }
    button.disabled = !!offer.disabled;
    button.onclick = () => {
      if (!panel.open) return;
      panel.close();
      offer.confirm();
    };
    panel.insertBefore(button, panel.lastElementChild);
  }
  panel.onclose = () => panel.remove();
  panel.onkeydown = (event) => {
    event.stopPropagation();
    if (event.repeat && ['Enter', 'Space'].includes(event.code)) event.preventDefault();
    if (event.code === 'Escape') panel.close();
    if (['ArrowDown', 'ArrowUp'].includes(event.code)) {
      event.preventDefault();
      const rows = Array.from(panel.querySelectorAll<HTMLButtonElement>('button:enabled'));
      const i = rows.indexOf(document.activeElement as HTMLButtonElement);
      rows[(i + rows.length + (event.code === 'ArrowDown' ? 1 : -1)) % rows.length].focus();
    }
  };
  document.body.append(panel);
  panel.showModal();
  return panel;
}
