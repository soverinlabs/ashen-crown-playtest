// "Name her plan": the player says what they think Veyra is doing, and a language model reads it
// into one line. The game owns the prompt and the grammar, so the same reading works on our own
// server (brain/train2/she.py on brain-2 keeps a copy) and on a model running in the browser.
export const SHE_AIMS = ['force', 'friends', 'keep'] as const;
export const SHE_COURTS = ['redreach', 'elderfen', 'glasscourt', 'saltmere', 'highmere'] as const;

export const SHE_PROMPT = `You read what the player believes Veyra, the rival queen, is doing in the war game Ashen Crown. Write one line, then "end".
- she AIM, or she AIM COURT
  AIM: force (taking towns with her army), friends (winning rulers over with gifts, grain and deals), keep (marching on the player's keep).
  COURT: redreach, elderfen, glasscourt, saltmere, highmere. Only if the player names the town or its ruler: Oran (redreach), Ilyen (elderfen), Sava (glasscourt), Marek (saltmere), Taren (highmere).
If the player doesn't say what she is doing, write "ask What do you think she is doing?".`;

export const SHE_SHOTS: readonly (readonly [string, string])[] = [
  ["she's buying off highmere", 'she friends highmere\nend'],
  ['i think shes coming for my castle', 'she keep\nend'],
  ['veyra is grabbing towns with her army, marek next', 'she force saltmere\nend'],
  ['idk', 'ask What do you think she is doing?\nend'],
];

const alt = (items: readonly string[]) => items.map((word) => `"${word}"`).join(' | ');
export const SHE_GBNF = `root ::= (ask | she) "end"
ask ::= "ask " [A-Za-z0-9 ,'?]{5,90} "\\n"
she ::= "she " aim (" " court)? "\\n"
aim ::= ${alt(SHE_AIMS)}
court ::= ${alt(SHE_COURTS)}
`;

// The same language as a regular expression, matching SHE_ROOT in she.py.
export const SHE_REGEX = `(?:she (?:${SHE_AIMS.join('|')})(?: (?:${SHE_COURTS.join('|')}))?\\n|ask [A-Za-z0-9 ,'?]{5,90}\\n)end`;

export type SheMessage = { role: 'system' | 'user' | 'assistant'; content: string };

// The whole chat a model reads: instructions, four worked examples, then the player's words.
export function sheMessages(words: string): SheMessage[] {
  return [
    { role: 'system', content: SHE_PROMPT },
    ...SHE_SHOTS.flatMap(([say, answer]): SheMessage[] => [
      { role: 'user', content: say },
      { role: 'assistant', content: answer },
    ]),
    { role: 'user', content: words.slice(0, 300) },
  ];
}
