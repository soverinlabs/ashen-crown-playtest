import type { Household } from './household';

type Day = NonNullable<Household['day']>;
export const passageSeconds = 23;
export const approachSeconds = 18;
export const returnSeconds = 15;

// Helena can reach the near side while Veyra works, but needs the lane clear
// for the last steps. Freeze credit at resolution, including after a reload.
export function approachElapsed(d: Day, now: number) {
  if (d.acceptedAt === undefined) return 0;
  return Math.max(0, Math.min(approachSeconds, Math.min(now, d.resolved ?? now) - d.acceptedAt));
}

export function crossingSeconds(d: Day) {
  return passageSeconds - approachElapsed(d, d.resolved ?? 0);
}

export function canRedirect(d: Day, food: number) {
  return (
    (d.rationsAt !== undefined || d.bread === 'take') &&
    d.familyAt === undefined &&
    d.releasedAt === undefined &&
    food >= 4
  );
}

// Only what Veyra chooses to tell Marcus. Later events cannot rewrite the conversation.
export type Reunion = {
  at: number;
  home: 'safe' | 'passage' | 'lead';
  fed: boolean;
};

export function marcusReply({ home, fed }: Reunion) {
  const homeLine = {
    safe: 'Helena kept the oven? I thought we’d lost it.',
    passage: 'Helena made it through. I owe you for that.',
    lead: 'You got word to Helena. I was afraid she’d go looking for me alone.',
  }[home];
  return homeLine + (fed ? ' Save me a seat with that family.' : ' Let’s find food for those two.');
}

export function streetAccount(d: Day) {
  const home =
    d.stage === 'safe'
      ? 'Helena kept the kitchen.'
      : d.stage === 'passage'
        ? 'Helena has passage.'
        : d.toldHelenaAt !== undefined
          ? 'Helena knows where they took Marcus.'
          : d.stage === 'lead'
            ? 'Helena still needs word of Marcus.'
            : 'The kitchen is at risk.';
  const friend = d.reunion
    ? 'You spoke with Marcus.'
    : d.releasedAt !== undefined
      ? 'Marcus is free.'
      : 'Marcus is in custody.';
  const family =
    d.bread === 'share' || d.familyAt !== undefined
      ? ' The family ate.'
      : d.bread || d.rationsAt !== undefined
        ? ' The family is waiting.'
        : '';
  return home + ' ' + friend + family;
}
