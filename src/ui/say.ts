import './say.css';
import { planReader } from '../ai/plan-reader2';
import { giveWord, startPlan, stepPlan, type PlanState } from '../brain/carry2';
import { issue, type Year } from '../sim/year';
import { captainReading, demoPanel } from './demo';
import type { DemoBrain } from './demo-brain';
import { attributed } from './demo-audio';

export function mountPlans(
  root: HTMLElement,
  current: () => Year,
  demo = false,
  brain?: DemoBrain,
) {
  const panel = document.createElement('section');
  panel.id = 'say';
  panel.setAttribute('aria-label', 'Battle plans');
  panel.innerHTML = `
    <div class="say-draft">
      <header><label for="say-input">Battle plan</label>
        <label><input type="checkbox" disabled> ${demo ? 'Plan language' : 'English'} <span>· checking</span></label></header>
      <textarea id="say-input" spellcheck="false" autocapitalize="off" rows="3" maxlength="1200"></textarea>
      <footer><button id="say-give" disabled>Give</button>
        <button id="say-word" disabled>Give the word</button><button id="say-stop" disabled>Stop plan</button></footer>
    </div>
    <div><header>Meaning</header><output aria-live="polite"></output></div>
    <div><header>In the field</header><ol></ol><div role="log"></div></div>`;
  root.after(panel);
  const fit = () =>
    root.style.setProperty('--say-scale', String(1 - panel.offsetHeight / innerHeight));
  new ResizeObserver(fit).observe(panel);
  window.addEventListener('resize', fit);
  fit();

  const input = panel.querySelector('textarea')!;
  const toggle = panel.querySelector('input')!;
  const health = panel.querySelector('span')!;
  const preview = panel.querySelector('output')!;
  const give = panel.querySelector<HTMLButtonElement>('#say-give')!;
  const word = panel.querySelector<HTMLButtonElement>('#say-word')!;
  const stop = panel.querySelector<HTMLButtonElement>('#say-stop')!;
  const steps = panel.querySelector('ol')!;
  const log = panel.querySelector<HTMLElement>('[role=log]')!;
  const port = Number(new URLSearchParams(location.search).get('sayPort'));
  const reader = planReader(
    Number.isInteger(port) && port > 0 && port <= 65535
      ? `http://127.0.0.1:${port}/v1/chat/completions`
      : undefined,
  );
  let plan: PlanState | undefined;
  let descriptions: string[] = [];
  let reading: AbortController | undefined;
  let checked = '';
  let online: boolean | undefined;
  let english = demo;
  let englishDraft = '';
  let languageDraft = '';
  const tour = demo
    ? demoPanel(panel, (words, language) => {
        input.value = english ? words : language;
        check();
        input.focus();
      })
    : undefined;

  function switchMode(useEnglish: boolean) {
    if (demo) {
      if (english) englishDraft = input.value;
      else languageDraft = input.value;
      input.value = useEnglish ? englishDraft : checked || languageDraft;
    }
    english = useEnglish;
    toggle.checked = demo ? !english : english;
    check();
  }

  function availability(ready: boolean) {
    if (online === ready) return;
    online = ready;
    tour?.reader(ready);
    health.textContent = ready ? '' : demo ? '· reader offline' : '· offline';
    toggle.disabled = !ready;
    if (!ready && english) switchMode(false);
    else if (ready && demo && !english && !input.value) switchMode(true);
    else check();
  }

  async function refreshHealth() {
    if (!panel.isConnected) return;
    void tour?.voices();
    if (brain) void brain.audio.healthy().then((ready) => tour?.aloud(ready));
    availability(await reader.healthy());
    if (tour) window.setTimeout(refreshHealth, 10_000);
  }
  void refreshHealth();

  let previous: string[] = [];
  function update() {
    word.disabled =
      !plan ||
      plan.word ||
      !plan.steps.some(
        (step) =>
          (step.status === 'waiting' && step.start.fact === 'my_word') ||
          (['running', 'saving', 'retrying'].includes(step.status) &&
            step.until.fact === 'my_word'),
      );
    stop.disabled = !plan;
    const lines =
      plan?.steps.map(
        (step, index) =>
          `${step.status} · ${descriptions[index]}${step.reason ? ' — ' + step.reason : ''}`,
      ) ?? [];
    if (plan?.rules.length) lines.push(...descriptions.slice(plan.steps.length));
    if (plan?.ask) lines.push(plan.ask);
    if (plan?.word) lines.push('Word given.');
    while (steps.children.length > lines.length) steps.lastElementChild!.remove();
    lines.forEach((text, index) => {
      const item = steps.children[index] ?? steps.appendChild(document.createElement('li'));
      if (item.textContent !== text) item.textContent = text;
    });
    const reports = plan?.reports.join('\n') ?? 'No plan running.';
    if (brain && plan && (previous.length === 0 || reports !== log.textContent)) {
      const current = plan.reports;
      let common = previous.length;
      while (common && !previous.slice(-common).every((line, index) => current[index] === line))
        common--;
      for (const line of current.slice(common)) brain.audio.say(attributed(line));
      previous = [...current];
    }
    if (reports !== log.textContent) {
      log.textContent = reports;
      log.scrollTop = log.scrollHeight;
    }
  }

  const isGo = () => input.value.trim().toLowerCase() === 'go';
  function showReading(text: string) {
    const result = captainReading(text, demo);
    preview.textContent = result.meaning;
    checked = result.order;
    if (checked) {
      give.textContent = 'Give';
      give.disabled = false;
    }
    return result.steps ?? 0;
  }

  function check() {
    reading?.abort();
    reading = undefined;
    checked = '';
    input.placeholder = english
      ? 'Tell the captains what to do…'
      : 'bran hold north_crossing start=my_word until=done\nend';
    give.textContent = 'Give';
    give.disabled = true;
    preview.classList.remove('error');
    if (isGo()) {
      give.disabled = word.disabled;
      preview.textContent = word.disabled
        ? 'No plan awaiting your word.'
        : 'Give the word to the captains.';
    } else if (english) {
      give.textContent = 'Read';
      give.disabled = !online || !input.value.trim();
      preview.textContent = demo
        ? 'Press Enter to see what the captains understood. Press Enter again to give the plan.'
        : 'Read the local translation before giving orders.';
    } else if (!input.value.trim()) {
      preview.textContent =
        demo && !online
          ? 'Plan reader offline. Use plan language to give orders.'
          : 'Write up to five lines in plan language. Type go and press Enter to give the word.';
    } else {
      try {
        showReading(input.value);
      } catch (error) {
        preview.textContent = (error as Error).message;
        preview.classList.add('error');
      }
    }
  }

  async function translate() {
    const request = new AbortController();
    reading = request;
    give.disabled = true;
    preview.textContent = demo ? 'Bran, Nessa and Tove are listening…' : 'Reading locally…';
    try {
      const words = input.value;
      const start = performance.now();
      const result = await reader.read(words, request.signal);
      const elapsed = performance.now() - start;
      if (request.signal.aborted) return;
      const steps = showReading(result);
      brain?.read(words, steps, elapsed);
    } catch (error) {
      if (request.signal.aborted) return;
      const ready = await reader.healthy();
      if (request.signal.aborted) return;
      availability(ready);
      check();
      if (demo && !ready) return;
      preview.textContent = `${(error as Error).message} ${ready ? 'Try rephrasing the order.' : 'Use plan language instead.'}`;
      preview.classList.add('error');
    }
  }

  function signal() {
    if (!plan || word.disabled) return;
    giveWord(plan);
    update();
    if (isGo()) {
      input.value = '';
      check();
    }
  }

  function stopPlan() {
    plan = undefined;
    descriptions = [];
    englishDraft = languageDraft = '';
    input.value = '';
    update();
    check();
  }

  panel.onkeydown = (event) => {
    if (event.target !== input && event.key.toLowerCase() === 'b') return;
    event.stopPropagation();
    if (event.target !== input || event.key !== 'Enter' || event.isComposing) return;
    if (isGo() || (demo && english && !event.shiftKey)) {
      event.preventDefault();
      if (event.repeat) return;
      if (isGo()) signal();
      else give.click();
    }
  };
  input.oninput = check;
  toggle.onchange = () => switchMode(demo ? !toggle.checked : toggle.checked);
  give.onclick = () => {
    if (isGo()) return signal();
    if (!checked && english) return void translate();
    if (!checked || current().winner) return;
    previous = [];
    plan = startPlan(current(), 'player', checked, {});
    descriptions = preview.textContent!.split('\n');
    if (tour) {
      tour.examples.hidden = true;
      give.disabled = true;
    }
    update();
  };
  word.onclick = signal;
  stop.onclick = stopPlan;
  stopPlan();
  return {
    reset() {
      stopPlan();
      if (tour) {
        tour.examples.hidden = false;
        switchMode(!!online);
      }
    },
    step() {
      const year = current();
      if (tour && year.tick + 1 === 120) tour.examples.hidden = true;
      if (!plan) return false;
      const before = year.journal.length;
      stepPlan(year, 'player', plan, issue);
      update();
      return year.journal.slice(before).some((row) => row.command.type === 'field');
    },
  };
}
