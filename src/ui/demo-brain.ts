import type { Guess } from '../brain/guess/policy';
import type { Profile } from '../brain/guess/learning';
import type { Ending } from '../brain/story/story';
import { demoAudio, speakerName } from './demo-audio';
import { internetSummary } from './internet';
import type { EventView } from './year-events';
import { memories, theory } from './year-guess';

const duration = (ms: number) => `${Math.round(ms)} ms`;
const voiceModel = (engine: string) =>
  engine === 'kokoro-82m' ? 'Kokoro voice model on this device' : 'Mac voice';

export function demoBrain(root: HTMLElement, clicked: boolean) {
  const button = document.createElement('button');
  button.id = 'brain-toggle';
  button.textContent = 'Brain';
  button.title = 'Show or hide the brain (B)';
  button.setAttribute('aria-controls', 'brain');
  button.setAttribute('aria-expanded', 'false');
  root.querySelector('.tools')!.append(button);
  const panel = document.createElement('aside');
  panel.id = 'brain';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Brain');
  panel.innerHTML = `<header>Brain <button aria-label="Close brain">×</button></header>
    <dl><dt>Plan reader</dt><dd id="brain-plan"></dd>
    <dt>Name her plan</dt><dd id="brain-council"></dd>
    <dt>Veyra’s mind</dt><dd id="brain-mind"></dd>
    <dt>Events</dt><dd id="brain-events"></dd>
    <dt>Voices</dt><dd id="brain-voices"></dd>
    <dt>Ending</dt><dd id="brain-ending"></dd></dl>
    <footer title="From this page’s resource timings since it loaded."></footer>`;
  root.append(panel);
  const put = (selector: string, text: string) => {
    const node = panel.querySelector(selector)!;
    if (node.textContent !== text) node.textContent = text;
  };
  let timer: number | undefined;
  function toggle() {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    window.clearInterval(timer);
    if (!panel.hidden) {
      const refresh = () => put('footer', internetSummary());
      refresh();
      timer = window.setInterval(refresh, 1000);
    }
  }
  button.onclick = panel.querySelector('button')!.onclick = toggle;
  const audio = demoAudio(root, clicked, (line, ms, engine) => {
    const source =
      line.modelMs === undefined ? 'Written' : `Spoken by the model · ${duration(line.modelMs)}`;
    put(
      '#brain-voices',
      `${speakerName(line)}: “${line.text}”\n${source} · ${voiceModel(engine)} · audio ${duration(ms)}`,
    );
  });
  function reset() {
    audio.clear();
    put('#brain-plan', 'No plan read yet.');
    put('#brain-council', 'No reading yet.');
    put('#brain-voices', 'Nothing read aloud yet.');
  }
  reset();
  return {
    audio,
    toggle,
    reset,
    council(
      words: string,
      reading: string,
      source: 'Model' | 'Buttons' | 'No reading',
      ms: number,
    ) {
      put(
        '#brain-council',
        `${words ? `“${words}”\n` : ''}${reading}\n${source} · ${duration(ms)}`,
      );
    },
    read(words: string, steps: number, ms: number) {
      put(
        '#brain-plan',
        `“${words}”\n${steps} ${steps === 1 ? 'step' : 'steps'} · ${duration(ms)} · on this device`,
      );
    },
    update(
      voice: Guess['voiced'],
      profile: Profile | undefined,
      event: EventView | undefined,
      over: boolean,
      ending?: Ending,
    ) {
      const mind = voice ? theory(voice) : 'No guess voiced yet.';
      const memory = profile ? memories(profile) : 'No earlier war remembered.';
      put('#brain-mind', `${mind}\n${memory}`);
      put('#brain-events', event ? `${event.label} · ${event.countdown}` : 'No event announced.');
      const result = !over
        ? 'The war is still being fought.'
        : !ending
          ? 'Looking for the turning point…'
          : !ending.lines.length
            ? 'No clear turning point found.'
            : `${ending.verified ? 'Replay checked' : 'Likely · not replay checked'}: ${ending.lines[0]}`;
      put('#brain-ending', result);
    },
  };
}

export type DemoBrain = ReturnType<typeof demoBrain>;
