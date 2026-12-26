import { voiceClient, VoiceQueue, type VoiceLine } from '../ai/voice';
import { captains } from '../sim/year';
import { rulers } from '../sim/courts';

const preference = 'ashen.demo.voices';

export function attributed(text: string): VoiceLine | undefined {
  const split = text.indexOf(': ');
  if (split < 0) return;
  const name = text.slice(0, split);
  const words = text.slice(split + 2);
  if (name === 'Veyra') return { speaker: 'veyra', text: words };
  for (const speaker of ['bran', 'nessa', 'tove'] as const)
    if (speaker === name.toLowerCase()) return { speaker, text: words };
  for (const speaker of Object.keys(rulers) as (keyof typeof rulers)[])
    if (rulers[speaker].name === name) return { speaker, text: words };
}

export function speakerName({ speaker }: VoiceLine) {
  if (speaker === 'narrator') return 'Narrator';
  if (speaker === 'bran' || speaker === 'nessa' || speaker === 'tove')
    return captains.find((person) => person.name.toLowerCase() === speaker)!.name;
  return rulers[speaker].name;
}

export function demoAudio(
  root: HTMLElement,
  clicked: boolean,
  heard: (line: VoiceLine, ms: number, engine: string) => void,
) {
  const client = voiceClient();
  let enabled = true;
  try {
    enabled = sessionStorage.getItem(preference) !== 'off';
  } catch {}
  let audio: AudioContext | undefined;
  let music: GainNode | undefined;
  let muted = false;
  let speaking = false;
  function mix() {
    if (music && audio)
      music.gain.setTargetAtTime(muted ? 0 : speaking ? 0.002 : 0.012, audio.currentTime, 0.06);
  }

  const queue = new VoiceQueue(async (line, signal) => {
    const context = audio;
    if (!context || context.state !== 'running') return;
    const began = performance.now();
    const wav = await client.speak(line, signal);
    if (!wav || signal.aborted) return;
    const ms = performance.now() - began;
    const buffer = await context.decodeAudioData(wav);
    if (context.state !== 'running') return;
    return () => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      const stop = () => source.stop();
      const ended = new Promise<void>((resolve) => {
        source.onended = () => {
          signal.removeEventListener('abort', stop);
          source.disconnect();
          speaking = false;
          mix();
          resolve();
        };
      });
      source.start();
      signal.addEventListener('abort', stop, { once: true });
      speaking = true;
      mix();
      heard(line, ms, client.engine());
      return ended;
    };
  }, false);

  async function wake() {
    if (!window.AudioContext) return;
    try {
      if (!audio) {
        audio = new AudioContext();
        music = audio.createGain();
        music.gain.value = 0;
        music.connect(audio.destination);
        for (const frequency of [65.41, 98, 130.81, 155.56]) {
          const note = audio.createOscillator();
          note.frequency.value = frequency;
          note.connect(music);
          note.start();
        }
        mix();
      }
      if (audio.state === 'suspended') await audio.resume();
      if (audio.state === 'running') queue.unlock();
    } catch {}
  }
  if (clicked) void wake();
  document.addEventListener(
    'click',
    (event) => {
      if (event.isTrusted && audio?.state !== 'running') void wake();
    },
    true,
  );

  const button = document.createElement('button');
  button.id = 'voices-toggle';
  button.textContent = 'Voices';
  button.setAttribute('aria-pressed', String(enabled));
  button.onclick = () => {
    enabled = !enabled;
    if (!enabled) queue.clear();
    button.setAttribute('aria-pressed', String(enabled));
    try {
      sessionStorage.setItem(preference, enabled ? 'on' : 'off');
    } catch {}
  };
  const musicButton = root.querySelector<HTMLButtonElement>('[data-act=sound]')!;
  musicButton.title = 'Music and battle sounds';
  musicButton.after(button);
  return {
    healthy: client.healthy,
    mute(value: boolean) {
      muted = value;
      mix();
    },
    clear: () => queue.clear(),
    say(line?: VoiceLine) {
      if (enabled && line?.text) queue.enqueue(line);
    },
  };
}

export type DemoAudio = ReturnType<typeof demoAudio>;
