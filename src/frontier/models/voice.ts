import type { Provider, Speaker } from './provider';
import { recordings } from '../flow/story';
import { timeOf } from './field';

const cast = {
  Bran: [/Daniel|Alex|David|Fred/i, 0.76, 0.97],
  Nessa: [/Karen|Samantha|Zira/i, 1.02, 0.92],
  Tove: [/Oliver|Tom|George|Arthur/i, 0.89, 0.87],
  Veyra: [/Serena|Moira|Samantha|Karen|Victoria|Zira|Hazel/i, 0.82, 0.78],
  'Emperor Oran': [/Arthur|George|Daniel/i, 0.69, 0.86],
  'Queen Ilyen': [/Moira|Karen/i, 0.93, 0.82],
  'Empress Sava': [/Fiona|Samantha/i, 1.09, 0.96],
  'King Marek': [/Rishi|Alex/i, 0.84, 0.9],
  'Empress Taren': [/Tessa|Victoria/i, 0.97, 1.03],
  Chronicler: [/Daniel|Fred/i, 0.81, 0.81],
} as const;

const roles = Object.keys(cast) as (keyof typeof cast)[];

export function systemVoice(): Provider['voice'] {
  const synth = window.speechSynthesis;
  const voices = () =>
    synth?.getVoices().filter((item) => item.localService && /^en[-_]/i.test(item.lang)) ?? [];
  let current: SpeechSynthesisUtterance | undefined;
  function stop() {
    if (!current) return;
    current = undefined;
    synth.cancel();
  }
  return {
    system: true,
    get name() {
      return voices().length ? 'System voice' : 'Captions only';
    },
    stop,
    speak(speaker, line, done) {
      stop();
      const role = roles.find((role) => role === speaker || role.endsWith(` ${speaker}`));
      const [preferred, pitch, rate] = cast[role ?? 'Chronicler'];
      const local = voices();
      const voice = local.find((item) => preferred.test(item.name)) ?? local[0];
      if (!voice) return;
      const words = new SpeechSynthesisUtterance(line);
      Object.assign(words, { voice, lang: voice.lang, pitch, rate });
      const finish = (result: string) => {
        if (current === words) {
          current = undefined;
          done?.(result);
        }
      };
      words.onend = () => finish('end');
      words.onerror = (event) => finish(event.error);
      current = words;
      try {
        synth.speak(words);
      } catch {
        finish('unavailable');
      }
    },
  };
}

export function recordedVoice(): Provider['voice'] {
  const fallback = systemVoice();
  let clip: HTMLAudioElement | undefined;
  const stop = () => {
    fallback.stop();
    clip?.pause();
    clip = undefined;
  };
  return {
    name: 'Recorded narration',
    stop,
    speak(_speaker, line, done) {
      stop();
      const id = recordings.indexOf(line);
      if (id < 0) return fallback.speak(_speaker, line, done);
      const audio = new Audio('/voices/' + id + '.wav');
      clip = audio;
      audio.onended = () => done?.('end');
      void audio.play().catch(() => done?.('unavailable'));
    },
  };
}

type Line = { speaker: Speaker; text: string; urgent?: boolean; ids?: string[]; retired?: boolean };

export function performanceDesk(root: HTMLElement, voice: Provider['voice'], tick: () => number) {
  const ui = root.closest('.fr-flow')!;
  const field = root.parentElement!;
  const opening = ui.querySelector<HTMLElement>('.fr-cinema')!;
  const court = ui.querySelector<HTMLDialogElement>('.fr-audience')!;
  const caption = root.querySelector('aside')!;
  const controls = document.createElement('div');
  controls.className = 'dispatch-listen';
  controls.innerHTML = `<button data-replay>Hear again</button><button data-mute></button>`;
  const replay = controls.querySelector('button')!;
  const mute = controls.querySelectorAll('button')[1];
  const backlog: Line[] = [];
  const history = root.querySelector<HTMLDetailsElement>('.dispatch-history')!;
  const archive = history.querySelector('div')!;
  const entries: { line: Line; time: string }[] = [];
  function list() {
    history.hidden = !entries.length;
    archive.replaceChildren(
      ...entries.map(({ line, time }) => {
        const entry = document.createElement(available() && !muted && !listening ? 'button' : 'p');
        entry.textContent = `${time} · ${line.speaker}${line.retired ? ' · Superseded' : ''} — “${line.text}”`;
        if (entry instanceof HTMLButtonElement) {
          entry.type = 'button';
          entry.onclick = () => {
            if (muted || listening || !available()) return;
            clear();
            show(line, false, true);
          };
        }
        return entry;
      }),
    );
  }
  function remember(line: Line) {
    entries.unshift({ line, time: timeOf(tick()) });
    entries.length = Math.min(10, entries.length);
    if (history.open) list();
    history.hidden = false;
  }
  history.ontoggle = () => {
    if (history.open) list();
  };
  let current: Line | undefined;
  let reading: Line | undefined;
  let last: Line | undefined;
  let muted = false;
  let listening = false;
  let timer = 0;
  let ticket = 0;
  let scene = '';
  const available = () => voice.name !== 'Captions only';
  function buttons() {
    controls.hidden = !opening.hidden || !available();
    replay.hidden = !last || muted || listening;
    const action = muted ? 'Enable speech' : 'Mute speech';
    if (mute.textContent !== action) mute.textContent = action;
    mute.title = `${voice.name} · Written dialogue`;
    const parent = court.open
      ? court.querySelector('blockquote')
      : (ui.querySelector('.fr-river:not([hidden]) header') ??
        ui.querySelector('.fr-ending article') ??
        (!opening.hidden
          ? opening
          : !caption.hidden && root.querySelector('form')!.hidden
            ? caption
            : root));
    if (parent && controls.parentElement !== parent) {
      if (parent.tagName === 'BLOCKQUOTE') {
        if (parent.nextElementSibling !== controls) parent.after(controls);
      } else parent.append(controls);
    }
  }
  function clear() {
    ticket++;
    clearTimeout(timer);
    current = undefined;
    voice.stop();
    caption.hidden = true;
  }
  function show(line: Line, external = false, replaying = false) {
    if (!replaying) remember(line);
    current = last = line;
    const id = ++ticket;
    if (!external) {
      caption.toggleAttribute('data-urgent', !!line.urgent);
      caption.querySelector('small')!.textContent = line.speaker;
      caption.querySelector('i')!.textContent = `“${line.text}”`;
      caption.hidden = false;
    }
    buttons();
    const end = () => {
      if (id !== ticket) return;
      current = undefined;
      if (backlog.length) return next();
      if (!external)
        timer = window.setTimeout(() => {
          caption.hidden = true;
          buttons();
        }, 5600);
    };
    const start = performance.now();
    const finish = () => {
      if (id !== ticket) return;
      clearTimeout(timer);
      timer = window.setTimeout(end, Math.max(0, 2400 - (performance.now() - start)));
    };
    timer = window.setTimeout(
      end,
      muted || !available() || listening ? 3300 : Math.max(6200, line.text.length * 115),
    );
    if (!muted && !listening && available()) voice.speak(line.speaker, line.text, finish);
  }
  function next() {
    if (current || scene !== 'field' || !backlog.length) return;
    clearTimeout(timer);
    show(backlog.shift()!, false, true);
  }
  function say(speaker: Speaker, text: string, urgent = false, ids?: string[]) {
    if (scene !== 'field' || document.hidden) return;
    const line = { speaker, text, urgent, ids };
    remember(line);
    // Routine movement reports stay in the journal until the player asks to hear them.
    if (!urgent && ids) return;
    for (let index = backlog.length - 1; index >= 0; index--) {
      const prior = backlog[index];
      if (prior.urgent) continue;
      const updated = prior.ids?.some((id) => ids?.includes(id));
      const interrupted =
        urgent && (prior.speaker === speaker || (ids?.length && prior.ids?.length));
      if (updated || interrupted) {
        prior.retired = true;
        backlog.splice(index, 1);
      }
    }
    if (urgent && !current?.urgent) {
      clear();
    }
    if (urgent) backlog.splice(backlog.filter((item) => item.urgent).length, 0, line);
    else backlog.push(line);
    next();
  }
  replay.onclick = () => {
    if (!last || muted || listening) return;
    clear();
    show(last, scene !== 'field', true);
  };
  mute.onclick = () => {
    muted = !muted;
    if (muted) {
      voice.stop();
      window.speechSynthesis?.cancel();
    }
    list();
    buttons();
  };
  let speechTimer = 0;
  let selection = '';
  const riverObserver = new MutationObserver(() => sync());
  let river: Element | null = null;
  function retirePage() {
    clearTimeout(speechTimer);
    selection = '';
    clear();
    last = undefined;
    buttons();
  }
  ui.addEventListener(
    'input',
    (event) => {
      if ((event.target as Element).matches('.fr-river input')) retirePage();
    },
    true,
  );
  ui.addEventListener(
    'click',
    (event) => {
      if ((event.target as Element).closest('.fr-again,.fr-title-back,.fr-verdict-back'))
        retirePage();
    },
    true,
  );
  window.addEventListener('pagehide', retirePage);
  function sync() {
    const verdict = ui.querySelector('.fr-verdict');
    const report = ui.querySelector('.fr-river');
    if (river !== report) {
      riverObserver.disconnect();
      river = report;
      if (river) {
        riverObserver.observe(river, { attributeFilter: ['hidden'] });
        for (const part of river.querySelectorAll('header small,h2,header p,time'))
          riverObserver.observe(part, { childList: true });
      }
    }
    const mode =
      river && !river.hasAttribute('hidden')
        ? 'report'
        : verdict
          ? 'ending'
          : court.open
            ? 'court'
            : !opening.hidden
              ? 'opening'
              : !field.hidden
                ? 'field'
                : 'title';
    if (scene !== mode) {
      if (scene === 'report' || mode === 'report') retirePage();
      clear();
      backlog.length = 0;
      if (mode === 'title') {
        entries.length = 0;
        list();
        last = undefined;
      }
      if (scene === 'court' || mode === 'ending' || mode === 'court') last = undefined;
      scene = mode;
    }
    const quote = (node: Element | null | undefined) =>
      node?.textContent?.replace(/^“|”$/g, '') ?? '';
    if (mode === 'report' && river) {
      const name = quote(river.querySelector('h2'));
      const detail = quote(river.querySelector('header p'));
      const title = quote(river.querySelector('header small'));
      const time = quote(river.querySelector('time'));
      const portrait = river.querySelector('[data-ruler][aria-pressed="true"]');
      const speaker = portrait ? (name as Speaker) : 'Chronicler';
      const oath = Array.from(river.querySelectorAll('.fr-wax'))
        .map((node) => node.getAttribute('aria-label') ?? '')
        .find((label) => title.includes(label.split(' · ')[0]));
      const text = portrait
        ? detail
        : [title, name, detail, oath && `At ${time}: ${oath}`]
            .filter(Boolean)
            .join('. ')
            .replaceAll('..', '.');
      const key = JSON.stringify([title, name, time, text]);
      if (selection !== key) {
        retirePage();
        selection = key;
        speechTimer = window.setTimeout(
          () => {
            if (selection === key && !document.hidden && scene === 'report')
              show({ speaker, text }, true, true);
          },
          portrait ? 60 : 240,
        );
      }
    } else if (mode === 'court' || (verdict && !verdict.closest('.fr-read'))) {
      const speaker = verdict ? 'Chronicler' : (court.querySelector('h2')!.textContent as Speaker);
      const deciding = [...ui.querySelectorAll('.fr-ending li')].find((item) =>
        item.textContent?.includes('took the lead'),
      );
      const text = verdict
        ? [
            quote(verdict.querySelector('strong')),
            quote(verdict.querySelector('small')),
            quote(deciding),
            quote(verdict.querySelector('i')),
          ]
            .filter(Boolean)
            .join('. ')
            .replaceAll('..', '.')
        : quote(court.querySelector('blockquote'));
      if (text && (last?.text !== text || last.speaker !== speaker)) {
        clear();
        show({ speaker, text }, true);
      }
    }
    buttons();
  }
  const observer = new MutationObserver(sync);
  for (const element of [opening, field])
    observer.observe(element, { attributeFilter: ['hidden'] });
  observer.observe(court, { attributeFilter: ['open'], childList: true, subtree: true });
  observer.observe(ui, { childList: true });
  new MutationObserver(buttons).observe(root.querySelector('form')!, {
    attributeFilter: ['hidden'],
  });
  window.speechSynthesis?.addEventListener('voiceschanged', () => {
    if (controls.hidden && available() && current && !listening && !muted) {
      const line = current;
      clear();
      show(line, scene !== 'field', true);
    } else buttons();
    if (history.open) list();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clear();
      backlog.length = 0;
      buttons();
    }
  });
  sync();
  return {
    say,
    retire(ids: string[]) {
      const stale = (line?: Line) => line?.ids?.some((id) => ids.includes(id));
      for (const { line } of entries) if (stale(line)) line.retired = true;
      for (let index = backlog.length - 1; index >= 0; index--)
        if (stale(backlog[index])) backlog.splice(index, 1);
      if (stale(current) || stale(last)) {
        clear();
        last = undefined;
        buttons();
        next();
      }
      if (history.open) list();
    },
    read(speaker: Speaker, text: string, ids?: string[]) {
      if (scene !== 'field' || listening || document.hidden) return;
      clear();
      reading = { speaker, text, ids };
      show(reading);
    },
    finishReading(superseded = false) {
      if (reading && superseded) {
        reading.retired = true;
        if (history.open) list();
      }
      if (reading && last === reading) {
        clear();
        if (superseded) last = undefined;
        next();
        buttons();
      }
      reading = undefined;
    },
    retireRefusal() {
      if (!last?.urgent) return;
      clear();
      last = undefined;
      buttons();
      next();
    },
    quiet(value: boolean) {
      listening = value;
      if (history.open) list();
      if (value) {
        voice.stop();
        window.speechSynthesis?.cancel();
      }
      buttons();
    },
  };
}
