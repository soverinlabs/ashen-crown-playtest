import type { Region } from '../../sim/courts';

export const eventKinds = ['bandits', 'fair', 'famine', 'flood', 'fog', 'deserters'] as const;
export type EventKind = (typeof eventKinds)[number];
export const courts = [
  'redreach',
  'elderfen',
  'glasscourt',
  'saltmere',
  'highmere',
] as const satisfies readonly Region[];
export const crossings = ['north', 'south'] as const;
export const peaks = ['west', 'east'] as const;
export const places = {
  bandits: courts,
  fair: courts,
  famine: courts,
  flood: crossings,
  fog: ['everywhere'],
  deserters: [...crossings, ...peaks],
} as const;
export type EventSpec = {
  kind: EventKind;
  place: (typeof places)[EventKind][number];
  warn: number;
  last: number;
};

export function parseEvent(line: string): EventSpec | null {
  const match = /^event ([a-z]+) ([a-z]+) warn=(\d{2}) last=(\d{2})$/.exec(line);
  if (!match) return null;
  const kind = eventKinds.find((item) => item === match[1]);
  if (!kind) return null;
  const place = places[kind].find((item) => item === match[2]);
  const warn = Number(match[3]);
  const last = Number(match[4]);
  if (!place || warn < 20 || warn > 60 || last < 30 || last > 90) return null;
  return { kind, place, warn, last };
}

export const eventLine = ({ kind, place, warn, last }: EventSpec) =>
  `event ${kind} ${place} warn=${warn} last=${last}`;
