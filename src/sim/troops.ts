import type { Kind } from './types';
import { spyRules } from './spies';

export const kinds: Kind[] = ['warden', 'kiln', 'moth', 'commander'];
const standard = { gold: 40, food: 20, timber: 0, stone: 0, damage: 1, siege: 1 / 3 };
export const troops = {
  warden: { ...standard, name: 'Wardens', beats: 'commander', range: 5, speed: 1.35, stone: 8 },
  kiln: { ...standard, name: 'Kilns', beats: 'warden', range: 8, speed: 1.2, timber: 10, stone: 4 },
  moth: { ...standard, name: 'Moths', beats: 'kiln', range: 5, speed: 1.8, timber: 12 },
  commander: { ...standard, name: 'Lancers', beats: 'moth', range: 6, speed: 1.5, also: 'archer' },
  levy: {
    ...standard,
    name: 'Levies',
    beats: null,
    range: 4,
    speed: 1.4,
    gold: 20,
    food: 10,
    damage: 0.6,
  },
  archer: {
    ...standard,
    name: 'Archers',
    beats: 'moth',
    also: 'levy',
    range: 10,
    speed: 1.25,
    timber: 12,
  },
  ram: {
    ...standard,
    name: 'Rams',
    beats: null,
    range: 2,
    speed: 0.8,
    gold: 60,
    timber: 20,
    stone: 10,
    siege: 4,
    limit: 2,
  },
  scout: spyRules.scout,
} as const;
export type Troop = keyof typeof troops;
export const baseKinds = Object.keys(troops) as Troop[];
export const maxHealth = (kind: Troop) => (kind === 'scout' ? troops.scout.health : 100);
export const healthPercent = ({ kind, hp }: { kind: Troop; hp: number }) =>
  kind === 'scout' ? (100 * hp) / maxHealth(kind) : hp;

export function counters(kind: Troop, target: Troop) {
  const stats = troops[kind];
  return stats.beats === target || ('also' in stats && stats.also === target);
}
