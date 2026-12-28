import type { Year } from '../../sim/year';
import { ardeaTrial, reportKey, streetPreview, unbind, warKey } from './journal';
import './threshold.css';

export function threshold(
  root: HTMLElement,
  load: (saved: ReturnType<typeof unbind>) => void,
  report: (year: Year) => void,
  storage: () => Pick<Storage, 'getItem'>,
  start: (expected: string | null) => void,
  prepareStreet: () => void,
) {
  const enter = root.querySelector<HTMLButtonElement>('.fr-enter')!;
  if (streetPreview) enter.textContent = 'Start street preview';
  enter.onclick = () => start(null);
  const switchMode = document.createElement('a');
  switchMode.className = 'fr-mode-link';
  const target = new URL(location.href);
  if (ardeaTrial) target.pathname = '/';
  if (streetPreview) target.searchParams.delete('street');
  else target.searchParams.set('street', '1');
  switchMode.href = target.href;
  switchMode.textContent = streetPreview ? 'Back to campaign' : 'Street preview · Separate save';
  enter.after(switchMode);
  enter.insertAdjacentHTML(
    'afterend',
    '<nav class="fr-pace" aria-label="Campaign difficulty"><button aria-pressed="true" title="Standard opponent speed">Standard</button><button aria-pressed="false" title="More time between enemy orders">Relaxed</button></nav>',
  );
  enter.insertAdjacentHTML(
    'afterend',
    `<div class="fr-bound-war"><button class="fr-continue" hidden></button><span></span><button class="fr-last" hidden>Last battle report</button></div>`,
  );
  const message = root.querySelector<HTMLElement>('.fr-bound-war span')!;
  const last = root.querySelector<HTMLButtonElement>('.fr-last')!;
  const back = root.querySelector<HTMLButtonElement>('.fr-continue')!;
  const choices = root.querySelectorAll<HTMLButtonElement>('.fr-pace button');
  let pace: 'Fair' | 'Patient' = 'Fair';
  for (const button of choices)
    button.onclick = () => {
      pace = button === choices[0] ? 'Fair' : 'Patient';
      for (const other of choices) other.setAttribute('aria-pressed', String(other === button));
    };
  function read() {
    try {
      last.hidden = !storage().getItem(reportKey);
      const raw = storage().getItem(warKey);
      if (raw === null) {
        message.textContent = '';
        // Fresh campaigns use the same cast as Continue. Warm it behind the loader.
        return true;
      }
      const saved = unbind(raw);
      back.hidden = false;
      back.textContent = `${saved.year.winner ? 'Open report' : 'Continue'} · ${saved.summary}`;
      message.textContent = saved.business;
      enter.textContent = streetPreview ? 'Restart street preview' : 'New campaign';
      enter.onclick = () => {
        if (storage().getItem(warKey) !== raw) {
          message.textContent = 'Your save changed. Reload before starting.';
          return;
        }
        const confirmText = streetPreview
          ? 'Replace your street preview save? Your campaign will stay intact.'
          : 'Replace your saved campaign when the opening decision appears?';
        if (window.confirm(confirmText)) start(raw);
      };
      back.onclick = () => {
        try {
          if (storage().getItem(warKey) !== raw)
            throw Error('The local record changed. Reload the title.');
          if (saved.year.winner) report(saved.year);
          else load(saved);
        } catch (error) {
          message.textContent = error instanceof Error ? error.message : 'Cannot read this war.';
        }
      };
      return !saved.year.winner && !!saved.year.household?.day;
    } catch (error) {
      message.textContent =
        error instanceof DOMException ? 'Local storage unavailable.' : (error as Error).message;
    }
  }
  last.onclick = () => {
    try {
      const { year } = unbind(storage().getItem(reportKey) ?? '');
      if (!year.winner) throw Error('No finished war.');
      report(year);
    } catch {
      message.textContent = 'Last report missing, damaged or obsolete.';
    }
  };
  if (read()) {
    try {
      prepareStreet();
    } catch (error) {
      console.warn('Street will load on campaign entry', error);
    }
  }
  return () => pace;
}

export function stopped(field: HTMLElement, unpaid: number, resume: () => void) {
  const pause = document.createElement('dialog');
  pause.className = 'fr-stopped';
  pause.innerHTML = `<small>Paused</small><button class="fr-return">Resume campaign</button><i>${unpaid ? 'Some orders need payment. ' : ''}Reissue any plans you sent to your captains.</i>`;
  pause.oncancel = (event) => event.preventDefault();
  pause.querySelector('button')!.onclick = () => {
    pause.close();
    pause.remove();
    resume();
  };
  field.append(pause);
  pause.showModal();
}
