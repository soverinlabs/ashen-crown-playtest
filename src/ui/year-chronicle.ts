import { traits } from '../sim/captains';
import { regions } from '../sim/courts';
import { legacyRules, type Legacy } from '../sim/legacy';
import { patient } from '../sim/polish';
import {
  BASE_VERSION,
  clock,
  finalCouncil,
  replayYear,
  sides,
  THAW,
  title,
  type Pace,
  type Year,
} from '../sim/year';

export const warGoal =
  'Hold more oaths than Veyra at the thaw, take her keep, or reforge the crown in winter.';
export const patientPace = `Patient: Veyra starts at ${clock(patient.start)} and plans every ${patient.interval} seconds instead of 15.`;
const endings = {
  oaths: 'Oaths at the thaw',
  keep: 'Keep fell',
  crown: 'Crown reforged',
} satisfies Record<NonNullable<Year['end']>, string>;

const key = 'ashen.base.chronicle';
const paceKey = 'ashen.base.pace';
let pace: Pace = 'Fair';
export const selectedPace = () => pace;

function paceChoice(wars: Element) {
  try {
    if (localStorage.getItem(paceKey) === 'Patient') pace = 'Patient';
  } catch {}
  const choice = document.createElement('div');
  choice.className = 'war-pace';
  choice.setAttribute('role', 'radiogroup');
  choice.setAttribute('aria-label', 'Veyra’s pace');
  choice.textContent = 'Veyra’s pace';
  for (const name of ['Fair', 'Patient'] as const) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'pace';
    radio.checked = name === pace;
    radio.onchange = () => {
      pace = name;
      try {
        localStorage.setItem(paceKey, pace);
      } catch {}
    };
    label.append(radio, name);
    choice.append(label);
  }
  const detail = document.createElement('small');
  detail.textContent = patientPace;
  choice.append(detail);
  wars.append(choice);
}
type Entry = { date: string; legacy: Legacy; length?: number };
let selection: Legacy | undefined;
let latest: Legacy | undefined;
export const selectedLegacy = () => ({ legacy: selection, useSpoil: selection === latest });

function valid({ date, legacy }: Entry) {
  const { opening, captains, courts, lines, ruins, winner, end } = legacy;
  return (
    Number.isFinite(Date.parse(date)) &&
    (winner === 'draw' || sides.includes(winner)) &&
    Object.hasOwn(endings, end) &&
    Array.isArray(lines) &&
    typeof lines[0] === 'string' &&
    Array.isArray(ruins) &&
    (opening.squad === undefined || Object.hasOwn(legacyRules.workshop, opening.squad)) &&
    (opening.building === undefined || Object.hasOwn(legacyRules.answer, opening.building)) &&
    (opening.village === undefined || Object.hasOwn(legacyRules.village, opening.village)) &&
    sides.every(
      (side) =>
        Array.isArray(captains[side]) &&
        captains[side].every(
          ({ rank, trait }) =>
            rank === 'Captain' ||
            ((rank === 'Veteran' || rank === 'Lord') && trait && Object.hasOwn(traits, trait)),
        ) &&
        regions.every((id) =>
          Object.values(courts[id][side]).every(
            (amount) => Number.isSafeInteger(amount) && amount >= 0,
          ),
        ),
    )
  );
}

export function pastWars(): Entry[] {
  try {
    const entries: Entry[] = JSON.parse(localStorage.getItem(key) ?? '[]');
    return entries.filter(valid).slice(0, legacyRules.history);
  } catch {
    return [];
  }
}

export function archive(legacy: Legacy, length?: number) {
  const entries = [{ date: new Date().toISOString(), legacy, length }, ...pastWars()];
  try {
    localStorage.setItem(key, JSON.stringify(entries.slice(0, legacyRules.history)));
  } catch {}
}

export function warDate(value: string) {
  const date = new Date(value);
  const day = date
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(',', '');
  const time = date
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toLowerCase();
  return `${day} · ${time}`;
}

export function warLength({ length, legacy }: Pick<Entry, 'length' | 'legacy'>) {
  if (length && Number.isSafeInteger(length) && length > 0 && length <= THAW) return clock(length);
  if (legacy.end === 'oaths') return clock(THAW);
  return legacy.lines[0].match(/^(\d+:\d\d) · .*(?:keep|crown)/i)?.[1] ?? 'Length unknown';
}

function panel(root: HTMLElement, heading: string, action: string) {
  const dialog = document.createElement('dialog');
  dialog.className = 'war-book';
  dialog.setAttribute('aria-label', heading);
  const name = document.createElement('h2');
  name.textContent = heading;
  const pages = document.createElement('div');
  const close = document.createElement('button');
  close.textContent = action;
  close.onclick = () => dialog.close();
  dialog.append(name, pages, close);
  root.append(dialog);
  return { dialog, pages };
}

function replayPicker(pages: HTMLElement) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  label.append('Open saved replay', input);
  const error = document.createElement('div');
  error.setAttribute('role', 'alert');
  pages.append(label, error);
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    error.textContent = '';
    try {
      const data = JSON.parse(await file.text());
      if (data.version !== BASE_VERSION) throw Error();
      const year = replayYear(data);
      const council = finalCouncil(year);
      const [{ reportPage, inspectTimeline }] = await Promise.all([
        import('./year-report'),
        import('./year.css'),
        import('./year-ledgers.css'),
      ]);
      const viewer = document.createElement('dialog');
      viewer.className = 'year replay-book';
      viewer.setAttribute('aria-label', 'Saved war');
      const thaw = document.createElement('div');
      thaw.id = 'thaw';
      thaw.innerHTML = reportPage(year, council);
      inspectTimeline(thaw);
      const back = document.createElement('button');
      back.textContent = 'Back to Chronicle';
      back.onclick = () => viewer.close();
      thaw.querySelector('footer')!.replaceChildren(back);
      viewer.append(thaw);
      document.body.append(viewer);
      viewer.onclose = () => viewer.remove();
      viewer.showModal();
    } catch {
      error.textContent = 'Choose a completed replay from The next war (format 9).';
    }
  };
}

export function mountChronicle(root: HTMLElement) {
  queueMicrotask(() => {
    const line = root.querySelector('.title-description');
    const wars = root.querySelector('.title-wars');
    if (line && wars) {
      line.textContent = warGoal;
      paceChoice(wars);
    }
  });
  const entries = pastWars();
  latest = entries[0]?.legacy;
  const button = document.createElement('button');
  button.id = 'chronicle';
  button.setAttribute('aria-label', 'Chronicle');
  button.setAttribute('aria-haspopup', 'dialog');
  root.append(button);
  const { dialog, pages } = panel(root, 'Chronicle', 'Return to title');
  button.onclick = () => dialog.showModal();
  const hint = document.createElement('p');
  hint.textContent = entries.length
    ? 'Choose what the Vale remembers in The next war.'
    : 'Finish The next war to write the first entry on this device.';
  pages.append(hint);
  replayPicker(pages);
  function option(label: string, detail: string, entry?: Entry) {
    const choice = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'legacy';
    const text = document.createElement('span');
    text.textContent = label;
    const excerpt = document.createElement('small');
    excerpt.textContent = detail;
    text.append(excerpt);
    choice.append(radio, text);
    pages.append(choice);
    const select = () => {
      selection = entry?.legacy;
      button.textContent = `Chronicle · ${entry ? warDate(entry.date) : 'No memory'}`;
    };
    radio.onchange = select;
    if (entry === entries[0]) {
      radio.checked = true;
      select();
    }
  }
  option('No memory', 'Start with a clean slate.');
  for (const entry of entries) {
    const { winner, end, lines } = entry.legacy;
    const result = winner === 'draw' ? 'Draw' : `${title(winner)} won`;
    option(
      `${warDate(entry.date)} · ${warLength(entry)} · ${result} · ${endings[end]}`,
      lines[0],
      entry,
    );
  }
}

export function showMemories(root: HTMLElement, year: Year, done: () => void) {
  const { dialog, pages } = panel(root, 'The realm remembers', 'To the valley · Paused');
  for (const line of year.news.filter((item) => item.legacy)) {
    const row = document.createElement('p');
    row.textContent = line.text;
    pages.append(row);
  }
  dialog.onclose = () => {
    dialog.remove();
    done();
  };
  dialog.showModal();
}
