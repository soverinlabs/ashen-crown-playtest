import { aims } from '../brain/guess/features';
import { blankProfile, clip, commonAim, type Profile, type Score } from '../brain/guess/learning';
import type { Guess } from '../brain/guess/policy';
import { regions, rulers } from '../sim/courts';

export const profileKey = 'ashen.veyra.v1';
type StorageAccess = () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined;
const browserStore = () => localStorage;

export function readProfile(store: StorageAccess = browserStore): Profile | undefined {
  try {
    const raw = store()?.getItem(profileKey);
    if (!raw) return;
    const profile: Profile = JSON.parse(raw);
    const { first, counts, wars, right, fooled, adjustment } = profile;
    if (first !== undefined && !regions.includes(first)) return;
    const numbers = [wars, right, fooled, ...aims.map((aim) => counts[aim])];
    if (!wars || numbers.some((value) => !Number.isSafeInteger(value) || value < 0)) return;
    const shape = blankProfile().adjustment;
    for (const head of ['aim', 'target'] as const) {
      const rows = adjustment[head];
      if (!Array.isArray(rows) || rows.length !== shape[head].length) return;
      for (const row of rows) {
        if (!Array.isArray(row) || row.length !== shape[head][0].length) return;
        if (row.some((value) => !Number.isFinite(value) || Math.abs(value) > clip)) return;
      }
    }
    return profile;
  } catch {
    return;
  }
}

export function writeProfile(profile?: Profile, store: StorageAccess = browserStore) {
  try {
    const storage = store();
    if (!storage) return false;
    if (profile) storage.setItem(profileKey, JSON.stringify(profile));
    else storage.removeItem(profileKey);
    return true;
  } catch {
    return false;
  }
}

export function opening(profile: Profile) {
  if (profile.first)
    return `Veyra: Last time you claimed ${rulers[profile.first].realm} first. Will you try that again?`;
  if (profile.fooled)
    return `Veyra: You’ve fooled me ${profile.fooled} ${profile.fooled === 1 ? 'time' : 'times'}. I’m watching.`;
  return `Veyra: We’ve fought ${profile.wars === 1 ? 'once' : `${profile.wars} times`} before. I remember.`;
}

export function theory(voice: NonNullable<Guess['voiced']>) {
  const confidence =
    voice.confidence >= 0.85 ? 'sure' : voice.confidence >= 0.7 ? 'fairly sure' : 'unsure';
  return `Veyra thinks: you want ${voice.name} · ${voice.aim} · ${confidence}`;
}

function score({ right, fooled }: Score) {
  return right + fooled ? `${right} of ${right + fooled} right` : 'no oaths to judge';
}

const habits = {
  force: 'taking courts by force',
  friends: 'winning friends',
  keep: 'marching on her keep',
};

export function memories(profile: Profile) {
  const aim = commonAim(profile);
  const facts = [`${profile.wars} ${profile.wars === 1 ? 'war' : 'wars'} · ${score(profile)}`];
  if (profile.first) facts.push(`First claim last war: ${rulers[profile.first].realm}.`);
  if (aim) facts.push(`Most common move: ${habits[aim]}.`);
  return facts.join('\n');
}

export function learned(guess: Guess, remembered: boolean, saved = true) {
  const { seasons, profile } = guess.learning;
  const totals = seasons.reduce((total, part) => ({
    right: total.right + part.right,
    fooled: total.fooled + part.fooled,
  }));
  const aim = commonAim(profile);
  const fact = profile.first
    ? `you claimed ${rulers[profile.first].realm} first`
    : aim
      ? `your most common move was ${habits[aim]}`
      : 'you claimed no court this year';
  return `<aside id="veyra-learned"><strong>Veyra’s guesses: ${score(totals)}</strong>
    <div>Spring: ${score(seasons[0])} · Winter: ${score(seasons[2])}</div>
    ${remembered ? `She’ll remember${saved ? '' : ' in this session'}: ${fact}.` : 'No memory saved for next year.'}</aside>`;
}
