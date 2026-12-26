// Saves, recorded commands and the shared simulation use the original place IDs.
const towns: Record<string, string> = {
  Redreach: 'Argos',
  Elderfen: 'Lerna',
  Glasscourt: 'Kyrene',
  Saltmere: 'Thasos',
  Highmere: 'Larisa',
  Hazelwick: 'Pella',
  Ryefold: 'Eleusis',
  Greycut: 'Petra',
  Slateford: 'Tegea',
  Fenacre: 'Nysa',
  'Barley End': 'Enna',
  Chalkwell: 'Paros',
  Alderholt: 'Delphi',
  Thornwood: 'Dodona',
  Goldwold: 'Cumae',
};
const oldNames = new RegExp(`\\b(${Object.keys(towns).join('|')})\\b`, 'g');
export function valleyNames(text: string) {
  return text.replace(oldNames, (name) => towns[name]);
}
const ids = new Map(
  Object.entries(towns).map(([old, name]) => [
    name.toLowerCase(),
    old.toLowerCase().replace(' ', ''),
  ]),
);
export function placeId(name: string) {
  return ids.get(name.toLowerCase()) ?? name.toLowerCase();
}
