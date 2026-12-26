import type { Owner } from './types';

export const patient = { start: 120, interval: 60 } as const;

export function feudReady(weight: number, home: Owner, away: Owner) {
  const opposed = home !== 'neutral' && away !== 'neutral' && home !== away;
  return Math.round(weight * 100) >= (opposed ? 190 : 195);
}

export const wallApproach = { reach: 22, health: 65 } as const;
