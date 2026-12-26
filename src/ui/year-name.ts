import { readShe } from '../ai/she-reader';
import type { Profile } from '../brain/guess/learning';
import { regions, rulers, type Region } from '../sim/courts';
import { describeIntent, namedThisSeason, type Intent, type Year } from '../sim/year';
import type { DemoBrain } from './demo-brain';
import { effigy } from './year-faces';

export function noticeRead(profile: Profile & { timesRead?: number }) {
  const count = profile.timesRead ?? 0;
  profile.timesRead = Number.isSafeInteger(count) && count >= 0 ? count + 1 : 1;
}

const choices = { force: 'By force', friends: 'Buying friends', keep: 'My keep' };

export function nameHerPlan(
  root: HTMLElement,
  brain: DemoBrain,
  tell: (plan: Intent) => string | null,
) {
  const button = document.createElement('button');
  button.id = 'name-plan';
  button.title = 'Name her plan once per season (N)';
  button.setAttribute('aria-keyshortcuts', 'N');
  const dialog = document.createElement('dialog');
  dialog.id = 'name-council';
  dialog.setAttribute('aria-labelledby', 'name-question');
  dialog.innerHTML = `<header><label id="name-question" for="name-words">What is Veyra doing?</label>
    <button aria-label="Close council">×</button></header>
    <p>Once a season. A good read reveals her squads and earns Word. Name her court for favor.</p>
    <form><input id="name-words" maxlength="300" autocomplete="off" placeholder="She’s buying off Taren…" autofocus>
      <footer><button type="submit">Read my words</button><button type="button">Use buttons</button></footer></form>
    <output aria-live="polite"></output>
    <section hidden><div>${Object.entries(choices)
      .map(([aim, label]) => `<button data-aim="${aim}">${label}</button>`)
      .join('')}</div>
      <small>Court · optional, select again to clear</small>
      <div>${regions.map((id) => `<button data-focus="${id}">${rulers[id].realm}</button>`).join('')}</div></section>
    <footer hidden><button>Tell the council</button><button>Change</button></footer>`;
  root.append(dialog);
  const form = dialog.querySelector('form')!;
  const input = form.querySelector('input')!;
  const read = form.querySelector('button')!;
  const output = dialog.querySelector('output')!;
  const manual = dialog.querySelector('section')!;
  const confirmation = dialog.querySelector<HTMLElement>(':scope > footer')!;
  const [confirm, change] = confirmation.querySelectorAll('button');
  let request: AbortController | undefined;
  let prediction: Intent | undefined;
  let focus: Region | undefined;
  let started = 0;

  function edit() {
    prediction = undefined;
    focus = undefined;
    manual.hidden = confirmation.hidden = true;
    form.hidden = false;
    input.readOnly = false;
    read.disabled = !input.value.trim();
    output.textContent = '';
    input.focus();
  }
  function preview(intent: Intent, source: 'Model' | 'Buttons') {
    prediction = intent;
    form.hidden = true;
    confirmation.hidden = confirm.hidden = false;
    const reading = `You think she is ${describeIntent(intent)}.`;
    output.textContent = reading;
    brain.council(input.value, reading, source, performance.now() - started);
  }
  function buttons(prompt: string) {
    request?.abort();
    manual.hidden = confirmation.hidden = false;
    confirm.hidden = form.hidden = true;
    output.textContent = prompt;
    for (const option of manual.querySelectorAll('button'))
      option.setAttribute('aria-pressed', 'false');
  }
  manual.onclick = (event) => {
    const option = (event.target as HTMLElement).closest('button');
    if (!option) return;
    const court = option.dataset.focus as Region | undefined;
    if (court) focus = focus === court ? undefined : court;
    const aim = (option.dataset.aim as Intent['aim'] | undefined) ?? prediction?.aim;
    for (const choice of manual.querySelectorAll('button')) {
      const selected = choice.dataset.aim
        ? choice.dataset.aim === aim
        : choice.dataset.focus === focus;
      choice.setAttribute('aria-pressed', String(selected));
    }
    if (aim) preview({ aim, ...(focus && { focus }) }, 'Buttons');
  };
  input.oninput = () => {
    read.disabled = !input.value.trim();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (read.disabled) return;
    read.disabled = input.readOnly = true;
    output.textContent = 'Reading your words…';
    started = performance.now();
    request = new AbortController();
    const { signal } = request;
    const reading = await readShe(input.value, signal);
    if (signal.aborted || !dialog.open) return;
    if (reading && 'aim' in reading) preview(reading, 'Model');
    else {
      const prompt = reading?.ask ?? 'No clear reading. Choose her plan instead.';
      brain.council(
        input.value,
        prompt,
        reading ? 'Model' : 'No reading',
        performance.now() - started,
      );
      buttons(prompt);
    }
  };
  form.querySelector<HTMLButtonElement>('[type=button]')!.onclick = () =>
    buttons('Choose her plan.');
  confirm.onclick = () => {
    if (!prediction) return;
    const error = tell(prediction);
    if (error) output.textContent = error;
    else dialog.close();
  };
  change.onclick = edit;
  dialog.querySelector('button')!.onclick = () => dialog.close();
  dialog.onclose = () => {
    if (!dialog.open) request?.abort();
  };
  dialog.onkeydown = (event) => event.stopPropagation();
  button.onclick = () => {
    request?.abort();
    started = performance.now();
    input.value = '';
    dialog.showModal();
    edit();
  };
  return {
    dialog,
    open: () => button.click(),
    render(rival: HTMLElement, year: Year) {
      const council = year.council!;
      if (!rival.firstChild) rival.innerHTML = `${effigy(5, 0)}<div></div>`;
      if (!rival.contains(button)) rival.querySelector('div')!.append(button);
      button.disabled = namedThisSeason(year);
      const remaining = council.until - year.tick;
      const sight = remaining > 0 ? `Squads visible · ${remaining}s` : '';
      button.textContent = button.disabled
        ? sight || 'Plan named this season'
        : `Name her plan${sight ? ` · ${sight}` : ''}`;
    },
  };
}
