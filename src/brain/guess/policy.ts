import type { Senses } from '../index';
import { distance } from '../../sim/data';
import { keeps, type Year } from '../../sim/year';
import { features, motion, type Observation } from './features';
import { learning, reveal, type Learning, type Profile } from './learning';
import { predict } from './model';
import weights from './weights.json' with { type: 'json' };

const runtime = globalThis as { process?: { env: Record<string, string | undefined> } };
export const guessEnabled =
  (import.meta.env?.VITE_ASHEN_GUESS ?? runtime.process?.env.VITE_ASHEN_GUESS) === '1';

export type Guess = {
  history: Observation[];
  learning: Learning;
  notices: News;
  moment?: News[number];
  prediction?: ReturnType<typeof predict>;
  voiced?: {
    tick: number;
    court: string;
    name: string;
    text: string;
    aim: string;
    confidence: number;
  };
  said?: number;
  guard?: string;
};

export function newGuess(profile?: Profile): Guess {
  return { history: [], learning: learning(profile), notices: [] };
}

export function completedProfile(guess: Guess): Profile {
  const profile = guess.learning.profile;
  return { ...profile, wars: profile.wars + 1 };
}

function announce(guess: Guess, tick: number, text: string) {
  const notice = { tick, text, side: 'player' as const };
  guess.notices.push(notice);
  if (guess.notices.length > 3) guess.notices.shift();
  return notice;
}

export function witness(info: Senses, guess: Guess) {
  if (info.side !== 'enemy') return;
  const outcomes = reveal(info, guess.learning, guess.voiced?.court);
  if (outcomes.length) guess.moment = announce(guess, info.tick, outcomes.join(' '));
}

export function observe(info: Senses, guess: Guess) {
  if (info.side !== 'enemy') return;
  if (guess.history.at(-1)?.tick !== info.tick) {
    witness(info, guess);
    const values = features(info, guess.history);
    guess.prediction = predict(weights, values, guess.learning.profile.adjustment);
    guess.learning.samples.push({ tick: info.tick, values });
    guess.history.push(info);
    if (guess.history.length > 3) guess.history.shift();
  }
  return confidentCourt(info, guess);
}

function confidentCourt(info: Observation, guess: Guess) {
  const target = guess.prediction?.target;
  if (target && target.label !== 'none' && target.confidence >= 0.7)
    return info.seats.find((seat) => seat.id === target.label);
}

export function homeGuard(info: Senses, guess: Guess) {
  const { own } = info;
  const aim = guess.prediction?.aim;
  if (
    !own.length ||
    aim?.label !== 'keep' ||
    aim.confidence < 0.7 ||
    !motion(info, guess.history).inbound
  ) {
    guess.guard = undefined;
    return;
  }
  const guard =
    own.find((unit) => unit.id === guess.guard) ??
    own.reduce((best, unit) =>
      distance(unit, keeps.enemy) < distance(best, keeps.enemy) ? unit : best,
    );
  guess.guard = guard.id;
  return guard;
}

type News = Year['news'];
const remarks = new WeakMap<News, News>();
const intent = {
  force: ['taking ground by force', 'By force, I’d wager.'],
  friends: ['winning friends', 'Buying friends, are you?'],
  keep: ['marching on my keep', 'And then my keep?'],
};

// Veyra says what she guesses, never what she has done. A new guess can be voiced after a minute; the same court again only after three.
const lines = [
  (court: string) => `Veyra: You want ${court}. You’ll pay more for it than I will.`,
  (court: string) => `Veyra: Your eyes keep drifting to ${court}. So do mine.`,
  (court: string) => `Veyra: ${court} again? You are easy to read.`,
  (court: string) => `Veyra: Reach for ${court}, then. I’ll be watching.`,
  (court: string) => `Veyra: Everyone can see you want ${court}. Hiding it isn’t your gift.`,
];

export function speak(news: News, guess: Guess) {
  const latest = guess.history.at(-1);
  if (!latest) return;
  const court = confidentCourt(latest, guess);
  if (!court || !guess.prediction) return;
  const wait = court.id === guess.voiced?.court ? 180 : 60;
  if (latest.tick - (guess.voiced?.tick ?? -wait) < wait) return;
  const said = guess.said ?? 0;
  const { aim, target } = guess.prediction;
  const [description, line] = intent[aim.label];
  const text = `${lines[said % lines.length](court.name)} ${line}`;
  guess.voiced = {
    tick: latest.tick,
    court: court.id,
    name: court.name,
    text,
    aim: description,
    confidence: Math.min(target.confidence, aim.confidence),
  };
  guess.said = said + 1;
  announce(guess, latest.tick, text);
  remarks.set(news, guess.notices);
}

export function playerNews(news: News, visible: News) {
  const remark = remarks.get(news);
  if (!remark) return visible;
  return [...visible, ...remark].sort((first, second) => first.tick - second.tick).slice(-3);
}
