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
    const goods = [
      [
        /apple/i,
        'M12 8C0 1 2 21 9 21l3-1 3 1C22 21 24 1 12 8ZM12 8Q12 2 7 2M12 7Q14 1 19 3Q18 7 12 7Z',
      ],
      [
        /loaf|bread/i,
        'M2 15Q2 5 12 5T22 15Q22 19 17 19H7Q2 19 2 15ZM6 7L9 12M11 5L14 10M16 6L19 11',
      ],
      [/jug/i, 'M9 3h6v5q10 9 1 13H8Q-1 17 9 8ZM15 8q10-2 4 7M8 6h8M5 16h14'],
      [/cup/i, 'M4 6h13v8q0 5-6 5h-1q-6 0-6-5ZM17 7q10 0 0 7M3 21h15'],
      [
        /oats/i,
        'M12 22V6M12 17Q6 17 5 12Q11 12 12 17ZM12 12Q17 12 19 7Q14 7 12 12ZM12 8Q8 5 10 2Q14 4 12 8Z',
      ],
      [/sail/i, 'M2 17h20l-4 4H6ZM12 17V2L4 14h8M15 6l5 8h-5Z'],
    ] as const;
    const icon =
      goods.find(([match]) => match.test(offer.label))?.[1] ??
      (offer.label.startsWith('Mark ')
        ? 'M12 22S4 13 4 9a8 8 0 1116 0c0 4-8 13-8 13Z M15 9a3 3 0 11-6 0 3 3 0 016 0'
        : offer.label.startsWith('Sell ')
          ? 'M2 8a10 4 0 1020 0 10 4 0 10-20 0 M2 8v8a10 4 0 0020 0V8 M2 12a10 4 0 0020 0'
          : /stone|iron/i.test(offer.label)
            ? 'M2 16l5-9 9-3 6 12-5 4H6z M7 7l6 9 3-12M2 16h20'
            : /wood|timber/i.test(offer.label)
              ? 'M3 15L15 3l6 6-12 12H3z M3 15l6 6m-3-9 6 6'
              : 'M3 12h18q-2 9-9 9T3 12z M7 9Q4 6 7 3m5 6q-3-3 0-6m5 6q-3-3 0-6');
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
