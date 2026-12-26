import { clock, type Year } from '../../sim/year';
import { current, east, south, gates, nameX } from './engrave';
import { device, frontispiece } from './dies';
import { absence } from './muster';
import { allegianceAt, history, type Change } from './history';
import type { Point } from './camera';
import './river.css';

function night(paper: HTMLCanvasElement) {
  const plate = document.createElement('canvas');
  plate.width = paper.width;
  plate.height = paper.height;
  const pen = plate.getContext('2d')!;
  pen.drawImage(paper, 0, 0);
  const image = pen.getImageData(0, 0, plate.width, plate.height);
  const pixels = image.data;
  for (let index = 0; index < pixels.length; index += 4) {
    const red = pixels[index],
      green = pixels[index + 1],
      blue = pixels[index + 2];
    const gold = Math.min(1, Math.max(0, (177 - green) / 137));
    const cut = gold * gold;
    if (blue > red) {
      pixels[index] = green * 0.34;
      pixels[index + 1] = green * 0.83;
      pixels[index + 2] = green * 0.99;
    } else {
      pixels[index] = 12 + 225 * cut;
      pixels[index + 1] = 28 + 174 * cut;
      pixels[index + 2] = 40 + 93 * cut;
    }
  }
  pen.putImageData(image, 0, 0);
  return plate;
}

function upstream() {
  const threads = Array.from({ length: 31 }, (_, strand) => {
    const points = Array.from({ length: 151 }, (_, index) => {
      const down = 900 - index * 6;
      const left =
        current(down) +
        Math.sin(index * 0.25 + strand) * 2 +
        Math.sin(index * 0.053 + strand * 0.02) * 5 +
        (strand - 15) * 1.46;
      return `${left.toFixed(1)} ${down}`;
    });
    return `<path d="M${points.join('L')}" style="--lag:${(strand % 7) * 0.07}s" stroke-width="${0.45 + (strand % 4) * 0.26}" stroke-dasharray="${11 + (strand % 5) * 3} ${32 + (strand % 7) * 5}"/>`;
  });
  return `<svg class="fr-counterflow" viewBox="0 0 1440 900" fill="none" stroke="#ffda8a">${threads.join('')}</svg>`;
}

function position(point: Point) {
  return `left:${east(point) / 14.4}%;top:${south(point) / 9}%`;
}
function memorials(fallen: Change[], year: Year, changes: Change[]) {
  const occupied: Point[] = [];
  const towns = [...year.seats, ...(year.villages ?? [])];
  const leaders: string[] = [];
  const holes = fallen.map((loss, slot) => {
    if (!loss.point || !loss.device) return '';
    const origin = loss.point;
    let spot = origin;
    for (let step = 0; step < 72; step++) {
      const radius = step === 0 ? 0 : 6 + Math.floor((step - 1) / 12) * 2;
      const angle = (step * Math.PI) / 6;
      const trial = {
        x: origin.x + Math.cos(angle) * radius,
        z: origin.z + Math.sin(angle) * radius,
      };
      if (Math.abs(trial.x) > 64 || Math.abs(trial.z) > 26) continue;
      if (occupied.some((point) => Math.hypot(point.x - trial.x, point.z - trial.z) < 7.4))
        continue;
      if (
        towns.some(
          (site) =>
            (Math.abs(nameX(site) - east(trial)) < ('oath' in site ? 88 : 68) &&
              Math.abs(south(site) + 26 - south(trial)) < 36) ||
            Math.hypot(trial.x - site.x, trial.z - site.z + ('oath' in site ? 4 : 1)) <
              ('oath' in site ? 7.6 : 4),
        )
      )
        continue;
      spot = trial;
      break;
    }
    occupied.push(spot);
    leaders.push(
      `<path d="M${east(origin)} ${south(origin)}L${east(spot)} ${south(spot)}"/><circle cx="${east(origin)}" cy="${south(origin)}" r="3.4"/>`,
    );
    return `<button class="fr-hole" title="${clock(loss.tick)} · ${loss.text}" aria-label="${loss.text}" data-fall="${changes.indexOf(loss)}" style="${position(spot)}">${absence(loss.device, `fall-${slot}`)}</button>`;
  });
  return `<svg class="fr-sutures" viewBox="0 0 1440 900" stroke="#f7ca81" fill="#101920">${leaders.join('')}</svg>${holes.join('')}`;
}
const ring = `<svg class="fr-dial" viewBox="-100 -100 200 200" stroke="currentColor" fill="none"><circle r="60" stroke-width=".7"/><circle r="63" stroke-dasharray=".8 3"/><circle r="77" stroke-width=".45"/>${Array.from({ length: 72 }, (_, step) => `<path transform="rotate(${step * 5})" d="M0 -66V-${step % 9 ? (step % 3 ? 69 : 74) : 86}"/>`).join('')}<path d="M-100 0H-53M53 0H100M0 -100V-53M0 53V100"/></svg>`;

export function river(curtain: HTMLElement, year: Year, paper: HTMLCanvasElement) {
  const ledger = history(year);
  const { changes, council } = ledger;
  const final = changes.length - 1;
  const page = document.createElement('section');
  page.className = 'fr-river';
  page.hidden = true;
  const portraits = year.seats
    .map(
      (seat, index) =>
        `<button data-ruler="${index}" title="Ask ${seat.ruler} about ${seat.name}">${frontispiece(seat).replaceAll('fr-burin', `fr-burin-${index}`)}${seat.ruler}</button>`,
    )
    .join('');
  page.innerHTML = `<div class="fr-leaf"><div class="fr-plate"></div><div class="fr-imprint"></div>
    <header><small></small><h2></h2><p></p></header><nav aria-label="Final council"><small>Ask the five councils</small>${portraits}</nav>
    <footer><div class="fr-hours">${changes.map((change) => `<span style="left:${(change.tick / year.tick) * 100}%" class="fr-${change.kind}-mark"></span>`).join('')}
    <input type="range" aria-label="War clock" min="0" max="${year.tick}"></div>
    <button data-step="-1">Earlier</button><button class="fr-before">Before</button><time></time><button class="fr-after">After</button><button data-step="1">Later</button>
    <button class="fr-verdict-back">Verdict</button><button class="fr-again">Begin again</button></footer></div>`;
  curtain.append(page);
  const get = (selector: string) => page.querySelector<HTMLElement>(selector)!;
  const slider = page.querySelector('input')!;
  let selected = final;
  let timer = 0;
  let lastFocus: HTMLElement | null = null;
  let printed = false;
  function print(index: number, date?: number, ruler?: number) {
    clearTimeout(timer);
    selected = Math.max(0, Math.min(final, index));
    const change = changes[selected];
    const tick = date ?? change.tick;
    const state = ledger.impression(change, tick);
    const seat = ruler === undefined ? undefined : year.seats[ruler];
    const point =
      seat ??
      (change.place === 'Ardea Keep'
        ? gates.player
        : change.place === 'Pharah Keep'
          ? gates.enemy
          : change.point);
    const seals = state.seats.map(
      (site) =>
        `<button class="fr-wax ${site.oath}" style="${position(site)}" data-seat="${site.id}" aria-label="${site.name} · ${allegianceAt(site)}"><svg viewBox="-25 -25 50 50"><circle r="23"/><circle r="20" stroke-dasharray="1 2"/><path d="${device(site)}" fill-rule="evenodd"/></svg></button>`,
    );
    get('.fr-imprint').innerHTML =
      `${point ? `<div class="fr-focus" style="${position(point)}">${ring}</div>` : ''}${seals.join('')}${memorials(state.fallen, year, changes)}`;
    get('header small').textContent = seat
      ? `Final council · ${seat.name} · ${allegianceAt(seat)}`
      : `${clock(change.tick)} · ${change.place ?? 'The valley'} · ${change.kind === 'end' ? 'Verdict' : change.kind}`;
    get('h2').textContent = seat ? seat.ruler : change.text;
    get('p').textContent = seat ? `“${council.speeches[ruler!]}”` : state.consequence;
    get('time').textContent = clock(tick);
    get('time').setAttribute('data-score', `Votes · ${state.balance}`);
    slider.value = String(tick);
    slider.setAttribute('aria-valuetext', clock(tick));
    for (const button of page.querySelectorAll<HTMLElement>('[data-ruler]'))
      button.setAttribute('aria-pressed', String(Number(button.dataset.ruler) === ruler));
    for (const button of page.querySelectorAll<HTMLButtonElement>('[data-step]'))
      button.disabled = Number(button.dataset.step) < 0 ? selected === 0 : selected === final;
    get('.fr-before').setAttribute('aria-pressed', String(tick === change.tick - 1));
    get('.fr-after').setAttribute('aria-pressed', String(tick === change.tick));
  }
  function close() {
    clearTimeout(timer);
    page.hidden = true;
    curtain.classList.remove('fr-reading');
    lastFocus?.focus({ preventScroll: true });
  }
  function testify(index: number) {
    print(final, year.tick, index);
  }
  page.onclick = (event) => {
    const button = (event.target as Element).closest('button');
    if (!button) return;
    const { step, ruler, seat, fall } = button.dataset;
    if (step) return print(selected + Number(step));
    if (ruler) return testify(Number(ruler));
    if (seat) return testify(year.seats.findIndex((site) => site.id === seat));
    if (fall) return print(Number(fall));
    if (button.matches('.fr-before'))
      return print(selected, Math.max(0, changes[selected].tick - 1));
    if (button.matches('.fr-after')) return print(selected);
    if (button.matches('.fr-verdict-back')) return close();
    if (button.matches('.fr-again')) location.assign(location.pathname);
  };
  slider.oninput = () => {
    clearTimeout(timer);
    const tick = slider.valueAsNumber;
    get('time').textContent = clock(tick);
    timer = window.setTimeout(() => {
      const next = changes.findIndex((change) => change.tick > tick);
      print(next < 0 ? final : Math.max(0, next - 1), tick);
    }, 80);
  };
  window.addEventListener('keydown', (event) => {
    if (page.hidden) return;
    if (event.code === 'Escape') close();
    else if (event.code === 'ArrowLeft' || event.code === 'ArrowRight')
      print(selected + (event.code === 'ArrowLeft' ? -1 : 1));
    else if (event.code === 'Home' || event.code === 'End')
      print(event.code === 'Home' ? 0 : final);
    else return;
    event.preventDefault();
  });
  return (tick?: number, text?: string) => {
    if (!printed) {
      get('.fr-plate').append(night(paper));
      get('.fr-plate').insertAdjacentHTML('beforeend', upstream());
      printed = true;
    }
    lastFocus = document.activeElement as HTMLElement;
    const match = changes.findIndex(
      (change) => change.tick === tick && text?.includes(change.text),
    );
    print(match < 0 ? final : match);
    page.hidden = false;
    curtain.classList.add('fr-reading', 'fr-read');
    slider.focus({ preventScroll: true });
  };
}
