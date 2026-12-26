import { afterEach, expect, test, vi } from 'vitest';
import { rulers } from '../../sim/courts';
import { systemVoice } from './voice';

afterEach(() => vi.unstubAllGlobals());

function speech() {
  const voices = [{ name: 'Daniel', lang: 'en-US', localService: false }];
  const speak = vi.fn<(line: SpeechSynthesisUtterance) => void>();
  const cancel = vi.fn();
  vi.stubGlobal('window', { speechSynthesis: { speak, cancel, getVoices: () => voices } });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(public text: string) {}
    },
  );
  return { voice: systemVoice(), speak, cancel, voices };
}

test('remote-only voices stay silent; every ruler and captain uses a consistent installed voice', () => {
  const { voice, speak, voices } = speech();
  expect(voice.name).toBe('Captions only');
  voice.speak('Bran', 'Not on a remote service.');
  expect(speak).not.toHaveBeenCalled();
  voices.push(
    ...['Arthur', 'Alex', 'Moira', 'Samantha', 'Victoria', 'Karen'].map((name) => ({
      name,
      lang: 'en-GB',
      localService: true,
    })),
  );
  const speakers = [
    'Bran',
    'Nessa',
    'Tove',
    'Veyra',
    'Chronicler',
    ...Object.values(rulers)
      .map((ruler) => ruler.name)
      .filter((name) => name !== 'Queen Veyra'),
  ] as const;
  for (const speaker of speakers) {
    voice.speak(speaker, 'The first line.');
    const first = speak.mock.lastCall![0];
    expect(first.voice?.localService).toBe(true);
    voice.speak(speaker, 'A second line.');
    const second = speak.mock.lastCall![0];
    expect([second.voice, second.rate, second.pitch]).toEqual([
      first.voice,
      first.rate,
      first.pitch,
    ]);
  }
});

test('a cancelled utterance cannot finish its replacement', () => {
  const { voice, speak, cancel, voices } = speech();
  voices.push({ name: 'Alex', lang: 'en-US', localService: true });
  const first = vi.fn();
  const second = vi.fn();
  voice.speak('Tove', 'Marching.', first);
  voice.speak('Bran', 'Bring a squad within 7 of town.', second);
  expect(cancel).toHaveBeenCalledOnce();
  for (const [line] of speak.mock.calls) line.onend?.({} as SpeechSynthesisEvent);
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledWith('end');
});

test('a successor speaks under the name on the page, not the seat’s old title', () => {
  const { voice, voices, speak } = speech();
  for (const name of ['Daniel', 'Moira', 'Rishi'])
    voices.push({ name, lang: 'en-GB', localService: true });
  for (const speaker of ['King Marek', 'Ilyen', 'Queen Ilyen', 'Rheda'])
    voice.speak(speaker, 'The same seat.');
  expect(speak.mock.calls.map(([line]) => line.voice!.name)).toEqual([
    'Rishi',
    'Moira',
    'Moira',
    'Daniel',
  ]);
});

test('a warning interrupted during native cancellation can be replayed without a stale callback', () => {
  const { voice, speak, cancel, voices } = speech();
  voices.push({ name: 'Karen', lang: 'en-US', localService: true });
  const warning = 'Moths outnumbered. We’re waiting for confirmation.';
  const interrupted = vi.fn();
  voice.speak('Nessa', warning, interrupted);
  const original = speak.mock.lastCall![0];
  cancel.mockImplementation(() =>
    original.onerror?.({ error: 'interrupted' } as SpeechSynthesisErrorEvent),
  );
  voice.stop();
  const replayed = vi.fn();
  voice.speak('Nessa', warning, replayed);
  const replay = speak.mock.lastCall![0];
  expect(replay.text).toBe(warning);
  expect(replay.voice).toBe(original.voice);
  replay.onend?.({} as SpeechSynthesisEvent);
  expect(interrupted).not.toHaveBeenCalled();
  expect(replayed).toHaveBeenCalledExactlyOnceWith('end');
});
