export const SPEAKERS = [
  'veyra',
  'redreach',
  'elderfen',
  'glasscourt',
  'saltmere',
  'highmere',
  'bran',
  'nessa',
  'tove',
];

export const RULER_NAMES = {
  redreach: 'Emperor Oran',
  elderfen: 'Queen Ilyen',
  glasscourt: 'Empress Sava',
  saltmere: 'King Marek',
  highmere: 'Empress Taren',
  veyra: 'Queen Veyra',
};

export const PLACE_NAMES = {
  redreach: 'Redreach',
  elderfen: 'Elderfen',
  glasscourt: 'Glasscourt',
  saltmere: 'Saltmere',
  highmere: 'Highmere',
};

export const CAPTAIN_NAMES = { bran: 'Bran', nessa: 'Nessa', tove: 'Tove' };

export function displayName(speaker) {
  if (RULER_NAMES[speaker]) return RULER_NAMES[speaker];
  if (CAPTAIN_NAMES[speaker]) return CAPTAIN_NAMES[speaker];
  return speaker;
}

export function wordCount(line) {
  return line.trim().split(/\s+/).filter(Boolean).length;
}

/** Facts shown to the student model (training user JSON). Drops internal war and court ids. */
export function studentFacts(facts) {
  if (!facts || typeof facts !== 'object') return facts;
  const out = {};
  for (const [key, value] of Object.entries(facts)) {
    if (key === 'war' || key === 'court') continue;
    out[key] = value;
  }
  return out;
}