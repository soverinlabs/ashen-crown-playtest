import { parse, plain } from '../brain/plan2';

export function captainReading(text: string, concise = true) {
  const { ask, steps } = parse(text);
  if (ask) return { meaning: `The captains ask: ${ask}`, order: '' };
  if (!concise) return { meaning: plain(text), order: text };
  const meaning = plain(text)
    .replaceAll(', straight away', '')
    .replaceAll(', until ', ' until ')
    .replaceAll(', after the step above', ' next')
    .replace(/^We: /gm, 'We’ll ')
    .replaceAll('the player gives the word', 'you give the word')
    .replaceAll('the player says otherwise', 'you say otherwise');
  return { meaning, order: text, steps: steps.length };
}

export const starters = [
  ['Bran, take Redreach', 'bran press redreach start=now until=done\nend'],
  [
    'Send gold to Elderfen and promise them grain',
    'we give gold elderfen start=now until=done\nwe promise_grain elderfen start=next until=done\nend',
  ],
  ['Nessa, hold our mill until winter', 'nessa hold our_mill start=now until=season:winter\nend'],
] as const;

export function demoPanel(panel: HTMLElement, fill: (words: string, language: string) => void) {
  panel.classList.add('demo');
  const examples = document.createElement('nav');
  examples.setAttribute('aria-label', 'Try a plan');
  for (const [words, language] of starters) {
    const button = document.createElement('button');
    button.textContent = words;
    button.onclick = () => fill(words, language);
    examples.append(button);
  }
  panel.prepend(examples);
  const models = document.createElement('aside');
  models.setAttribute('aria-label', 'Local models');
  models.innerHTML = `
    <span>Events, Veyra’s guesses and the ending · small models trained on simulated wars</span>
    <span id="demo-reader" title="Checking the local plan reader.">Plan reader · on this device</span>
    <span id="demo-voices" title="Checking the local voice model.">Voices · on this device</span>
    <span id="demo-aloud" title="Checking the local audio server.">Voices aloud · on this device</span>
    <button id="forget-veyra" title="Clear Veyra’s memory on this device and skip saving this war">Forget me</button>`;
  panel.append(models);

  function status(id: string, online: boolean, explanation: string) {
    const label = models.querySelector<HTMLElement>(id)!;
    label.classList.toggle('online', online);
    label.title = explanation;
    label.setAttribute('aria-label', `${label.textContent}: ${online ? 'online' : 'offline'}`);
  }

  async function voices() {
    const online = await fetch('http://127.0.0.1:5184/health', {
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: AbortSignal.timeout(2000),
    }).then(
      (response) => response.ok,
      () => false,
    );
    status(
      '#demo-voices',
      online,
      online
        ? 'A local model can rewrite some written lines in the speaker’s voice.'
        : 'The voice model is offline, so the written lines stay in place.',
    );
  }

  return {
    examples,
    voices,
    aloud(online: boolean) {
      status(
        '#demo-aloud',
        online,
        online
          ? 'The local voice server is ready.'
          : 'The voice server is offline. You can still read every line.',
      );
    },
    reader(online: boolean) {
      status(
        '#demo-reader',
        online,
        online
          ? 'A local model turns your words into a plan for you to check before giving it.'
          : 'The plan reader is offline, so you can give orders in plan language.',
      );
    },
  };
}
