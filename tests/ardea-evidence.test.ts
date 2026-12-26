import { expect, it } from 'vitest';
import {
  decideEvidence,
  discoverEvidence,
  hasFamilyProof,
  newEvidence,
  validEvidence,
  serviceNumber,
} from '../src/sim/ardea-evidence';

it('requires the kitchen names and a separate matching number, in either discovery order', () => {
  for (const pair of [
    ['case', 'kitchen'],
    ['kitchen', 'slip'],
  ] as const) {
    const e = newEvidence();
    expect(discoverEvidence(e, pair[0], serviceNumber)).toBe(true);
    expect(discoverEvidence(e, pair[0], serviceNumber)).toBe(false);
    expect(hasFamilyProof(e)).toBe(false);
    expect(decideEvidence(e, 'reveal', 'marcus')).toBe(false);
    expect(discoverEvidence(e, pair[1], serviceNumber)).toBe(true);
    expect(hasFamilyProof(e)).toBe(true);
    expect(e.recipient).toBeNull();
  }
});

it('two service records without the kitchen copy cannot identify the substitution', () => {
  const e = newEvidence();
  discoverEvidence(e, 'slip', serviceNumber);
  discoverEvidence(e, 'case', serviceNumber);
  expect(hasFamilyProof(e)).toBe(false);
  expect(decideEvidence(e, 'exemption', null)).toBe(false);
  discoverEvidence(e, 'kitchen', serviceNumber);
  expect(e.origin).toBe('slip');
  expect(decideEvidence(e, 'exemption', null)).toBe(true);
  expect(e.recipient).toBeNull();
});

it('rejects invalid numbers and preserves a mismatch until the other source corroborates', () => {
  const e = newEvidence();
  for (const n of [NaN, Infinity, -1, 0, 1.5]) expect(discoverEvidence(e, 'case', n)).toBe(false);
  expect(e).toEqual(newEvidence());
  discoverEvidence(e, 'kitchen', serviceNumber);
  discoverEvidence(e, 'case', serviceNumber + 1);
  expect(discoverEvidence(e, 'case', serviceNumber)).toBe(false);
  expect(hasFamilyProof(e)).toBe(false);
  discoverEvidence(e, 'slip', serviceNumber);
  expect(hasFamilyProof(e)).toBe(true);
  expect(e.origin).toBe('slip');
});

it('only a present recipient can receive the proof and a failed transfer costs nothing', () => {
  const e = newEvidence();
  discoverEvidence(e, 'kitchen', serviceNumber);
  discoverEvidence(e, 'case', serviceNumber);
  const saved = JSON.stringify(e);
  for (const [choice, recipient, absent] of [
    ['reveal', 'marcus', 'helena'],
    ['bargain', 'helena', 'marcus'],
  ] as const) {
    const run = JSON.parse(saved);
    expect(decideEvidence(run, choice, absent)).toBe(false);
    expect(decideEvidence(run, choice, null)).toBe(false);
    expect(run).toEqual(e);
    expect(decideEvidence(run, choice, recipient)).toBe(true);
    expect(run).toMatchObject({ decision: choice, recipient, origin: 'case' });
    const restored = JSON.parse(JSON.stringify(run));
    expect(decideEvidence(restored, choice, recipient)).toBe(false);
    expect(decideEvidence(restored, 'exemption', null)).toBe(false);
    expect(restored).toEqual(run);
  }
  expect(decideEvidence(e, 'conceal', 'marcus')).toBe(true);
  expect(e.recipient).toBeNull();
  expect(decideEvidence(e, 'reveal', 'marcus')).toBe(false);
  expect(newEvidence()).toEqual({ sources: {}, origin: null, recipient: null, decision: null });
});

it('ignores invented sources and decisions from replay data', () => {
  const e = newEvidence();
  const invalid = JSON.parse('{"source":"rumor","decision":"forgive"}');
  expect(discoverEvidence(e, invalid.source, serviceNumber)).toBe(false);
  discoverEvidence(e, 'kitchen', serviceNumber);
  expect(hasFamilyProof(e)).toBe(false);
  discoverEvidence(e, 'case', serviceNumber);
  expect(decideEvidence(e, invalid.decision, 'marcus')).toBe(false);
  expect(e.decision).toBeNull();
});

it('rejects disclosures without matching records or the actual recipient on reload', () => {
  const e = newEvidence();
  discoverEvidence(e, 'kitchen', 417);
  expect(validEvidence({ ...e, origin: 'kitchen' as never })).toBe(false);
  discoverEvidence(e, 'case', 417);
  decideEvidence(e, 'reveal', 'marcus');
  expect(validEvidence(e)).toBe(true);
  expect(validEvidence({ ...e, recipient: 'helena' })).toBe(false);
  expect(validEvidence({ ...e, sources: { kitchen: 417, case: 418 } })).toBe(false);
  expect(validEvidence({ ...e, decision: 'conceal' })).toBe(false);
});
