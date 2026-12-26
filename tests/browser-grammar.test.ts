// @vitest-environment node
// The order reader forces its answers to follow the plan grammar. In a browser that job falls to WebLLM's grammar
// engine (@mlc-ai/web-xgrammar, already a dependency through @mlc-ai/web-llm). This test compiles the game's own
// grammar in that engine and checks it accepts every exam A answer and refuses what the plan language refuses, so a
// grammar change can't quietly break the browser build. It uses a one-character-per-token vocabulary, so no model
// files are needed. On 16 December 2026 the same check against the reader's real 248,320-token vocabulary compiled in
// 1.6 s and accepted 58 of 58. The "name her plan" grammar gets the same check.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { compileFunction, constants } from 'node:vm';
import { expect, test } from 'vitest';
import { parseShe } from '../src/ai/she-reader';
import { GBNF, valid } from '../src/brain/plan2';
import {
  SHE_AIMS,
  SHE_COURTS,
  SHE_GBNF,
  SHE_REGEX,
  SHE_SHOTS,
  sheMessages,
} from '../src/brain/she';
import { validIntent } from '../src/sim/year';

type Matcher = {
  _acceptString(text: string): boolean;
  acceptToken(id: number): boolean;
  isTerminated(): boolean;
  dispose(): void;
};

// The package ships one UMD file under "type": "module", which Node can't load either way, so run it as CommonJS.
function loadXGrammar() {
  const require = createRequire(import.meta.url);
  const file = require.resolve('@mlc-ai/web-xgrammar');
  const module = { exports: {} as Record<string, any> };
  compileFunction(
    readFileSync(file, 'utf8'),
    ['exports', 'module', 'require', '__filename', '__dirname'],
    { filename: file, importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER },
  )(module.exports, module, require, file, dirname(file));
  return module.exports;
}

const exam: [string, string[]][] = JSON.parse(
  readFileSync(new URL('../brain/exam-a/exam-a.json', import.meta.url), 'utf8'),
).items;

const finished = (answer: string) =>
  (answer.trim() === 'ask' ? 'ask Which court do you mean?' : answer.trim())
    .split('\n')
    .map((line) => `${line.trim()}\n`)
    .join('') + 'end';

// Compiles a grammar for a vocabulary of single printable characters, newline and a stop token.
async function charGrammar(grammar: string) {
  const xg = loadXGrammar();
  const vocab = [
    ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)),
    '\n',
    '<stop>',
  ];
  const stop = vocab.length - 1;
  const info = await xg.TokenizerInfo.createTokenizerInfo(vocab, 'raw', false, vocab.length, [
    stop,
  ]);
  const compiled = await (
    await xg.GrammarCompiler.createGrammarCompiler(info)
  ).compileGrammar(grammar);
  return async (text: string) => {
    const matcher: Matcher = await xg.GrammarMatcher.createGrammarMatcher(compiled);
    const ok = matcher._acceptString(text) && matcher.acceptToken(stop) && matcher.isTerminated();
    matcher.dispose();
    return ok;
  };
}

test('the plan grammar compiles in the browser grammar engine and agrees with the plan language', async () => {
  const accepts = await charGrammar(GBNF);

  // Exam A was written for 2.0, so add plan language 2.1's engage by hand.
  const answers = [
    ...exam.flatMap(([, golds]) => golds.map(finished)),
    'everyone engage redreach start=now until=never\nend',
    'bran engage glasscourt start=next until=done\nalways retreat_hurt\nend',
  ];
  expect(answers.length).toBeGreaterThanOrEqual(56);
  for (const text of answers) {
    expect(valid(text), text).toBe(true);
    expect(await accepts(text), text).toBe(true);
  }

  const lines = answers
    .filter((text) => !text.startsWith('ask'))
    .map((text) => text.split('\n')[0]);
  for (const text of [
    'ask why\nend',
    'always keep_food 0\nend',
    'we recruit frogs start=now until=done\nend',
    'bran fly saltmere start=now until=done\nend',
    'we give gold nowhere start=now until=done\nend',
    `${lines.slice(0, 6).join('\n')}\nend`,
  ]) {
    expect(valid(text), text).toBe(false);
    expect(await accepts(text), text).toBe(false);
  }
});

test('the her-plan grammar compiles in the browser grammar engine and agrees with the game', async () => {
  const accepts = await charGrammar(SHE_GBNF);
  const pattern = new RegExp(`^${SHE_REGEX}$`);

  // Every reading the game can score: 3 aims, each with no court or one of 5.
  const readings = SHE_AIMS.flatMap((aim) =>
    [undefined, ...SHE_COURTS].map((focus) => ({ aim, ...(focus && { focus }) })),
  );
  expect(readings).toHaveLength(18);
  for (const reading of readings) {
    const text = `she ${reading.aim}${reading.focus ? ` ${reading.focus}` : ''}\nend`;
    expect(validIntent(reading), text).toBe(true);
    expect(parseShe(text), text).toEqual(reading);
    expect(pattern.test(text), text).toBe(true);
    expect(await accepts(text), text).toBe(true);
  }
  for (const text of [
    ...SHE_SHOTS.map(([, answer]) => answer),
    'ask Which court?\nend',
    "ask Who do you think she's after?\nend",
  ]) {
    expect(parseShe(text), text).toBeDefined();
    expect(pattern.test(text), text).toBe(true);
    expect(await accepts(text), text).toBe(true);
  }

  for (const text of [
    'she keep',
    'she force\nend\nend',
    'she keep\nend\n',
    'she raid\nend',
    'she friends taren\nend',
    'she friends veyra\nend',
    'she friends redreach saltmere\nend',
    'she force\nshe keep\nend',
    'she  keep\nend',
    'she FORCE\nend',
    ' she force\nend',
    'she force\nend extra',
    'ask \nend',
    'ask why\nend',
    'ask <b>What?</b>\nend',
    'ask What?\nshe friends\nend',
    `ask ${'a'.repeat(220)}?\nend`,
  ]) {
    expect(parseShe(text), text).toBeUndefined();
    expect(pattern.test(text), text).toBe(false);
    expect(await accepts(text), text).toBe(false);
  }

  const chat = sheMessages(`she is buying off taren ${'x'.repeat(400)}`);
  expect(chat.map((message) => message.role)).toEqual([
    'system',
    ...SHE_SHOTS.flatMap(() => ['user', 'assistant']),
    'user',
  ]);
  expect(chat.at(-1)!.content).toHaveLength(300);
});
