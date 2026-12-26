// The damaged kitchen copy exposes only a number and a cross. The case or
// Tomas's slip supplies the names and identifies who changed the roll.
export const serviceNumber = 417;
const sources = ['kitchen', 'case', 'slip'] as const;
const decisions = ['reveal', 'conceal', 'bargain', 'exemption'] as const;
export type EvidenceSource = (typeof sources)[number];
export type EvidenceDecision = (typeof decisions)[number];
export type FamilyEvidence = {
  sources: Partial<Record<EvidenceSource, number>>;
  origin: 'case' | 'slip' | null;
  decision: EvidenceDecision | null;
  recipient: 'marcus' | 'helena' | null;
};

export function newEvidence(): FamilyEvidence {
  return { sources: {}, origin: null, decision: null, recipient: null };
}

// The caller checks physical access. Record only the number actually read.
export function discoverEvidence(e: FamilyEvidence, source: EvidenceSource, number: number) {
  if (!sources.includes(source)) return false;
  if (!Number.isSafeInteger(number) || number <= 0 || e.sources[source] !== undefined) return false;
  e.sources[source] = number;
  if (source !== 'kitchen' && number === serviceNumber) e.origin ??= source;
  return true;
}

export function hasFamilyProof(e: FamilyEvidence) {
  return (
    e.sources.kitchen === serviceNumber &&
    e.origin !== null &&
    e.sources[e.origin] === serviceNumber
  );
}

// Presence comes from the live encounter. A private decision never informs
// a bystander. The checkpoint itself authorizes use of the exemption.
export function decideEvidence(
  e: FamilyEvidence,
  decision: EvidenceDecision,
  present: FamilyEvidence['recipient'],
) {
  if (!decisions.includes(decision) || e.decision !== null || !hasFamilyProof(e)) return false;
  if (decision === 'reveal' && present !== 'marcus') return false;
  if (decision === 'bargain' && present !== 'helena') return false;
  e.decision = decision;
  e.recipient = decision === 'reveal' || decision === 'bargain' ? present : null;
  return true;
}

// Recheck the original records before restoring a disclosure or a private promise.
export function validEvidence(e: FamilyEvidence) {
  if (!e?.sources || typeof e.sources !== 'object' || Array.isArray(e.sources)) return false;
  for (const [key, value] of Object.entries(e.sources))
    if (!sources.includes(key as EvidenceSource) || !Number.isSafeInteger(value) || value <= 0)
      return false;
  if (e.origin === null)
    return (
      e.sources.case !== serviceNumber &&
      e.sources.slip !== serviceNumber &&
      e.decision === null &&
      e.recipient === null
    );
  if ((e.origin !== 'case' && e.origin !== 'slip') || e.sources[e.origin] !== serviceNumber)
    return false;
  if (e.decision === null) return e.recipient === null;
  const candidate = { ...e, decision: null, recipient: null } as FamilyEvidence;
  return decideEvidence(candidate, e.decision, e.recipient) && candidate.recipient === e.recipient;
}
