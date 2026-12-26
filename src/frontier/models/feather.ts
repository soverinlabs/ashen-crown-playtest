type Engine = {
  lang: string;
  processLocally: boolean;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  abort(): void;
  onresult?: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend?: () => void;
  onerror?: (event: { error: string }) => void;
};

export type Recognition = {
  new (): Engine;
  available(options: { langs: string[]; processLocally: true }): Promise<string>;
};

export function installed() {
  const browser = window as Window & {
    SpeechRecognition?: Recognition;
    webkitSpeechRecognition?: Recognition;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

export function feather(
  button: HTMLButtonElement,
  input: HTMLInputElement,
  reset: (message?: string) => void,
  quiet: (value: boolean) => void,
  api = installed(),
) {
  type Session = { source: number | 'F2'; engine?: Engine };
  let active: Session | undefined;
  let timer = 0;
  const missing = 'Local English dictation isn’t installed here. Write your order by hand.';
  function release(message = '') {
    if (!active) return;
    const { engine } = active;
    active = undefined;
    clearTimeout(timer);
    engine?.abort();
    button.setAttribute('aria-pressed', 'false');
    quiet(false);
    reset(message);
  }
  async function hold(source: number | 'F2') {
    if (active) return;
    const session: Session = { source };
    active = session;
    const draft = input.value;
    quiet(true);
    button.setAttribute('aria-pressed', 'true');
    reset('Checking for installed English dictation…');
    timer = window.setTimeout(
      () => release('Dictation paused. Check the words or type instead.'),
      20000,
    );
    try {
      if (!api?.available) return release(missing);
      const lang = 'en-US';
      const state = await api.available({ langs: [lang], processLocally: true });
      if (active !== session) return;
      if (state !== 'available') return release(missing);
      const engine = new api();
      if (!('processLocally' in engine)) return release(missing);
      engine.processLocally = true;
      if (engine.processLocally !== true) return release(missing);
      session.engine = engine;
      engine.lang = lang;
      engine.continuous = true;
      engine.interimResults = true;
      engine.onresult = (event) => {
        if (active !== session) return;
        const words = Array.from(event.results, (result) => result[0]?.transcript.trim()).join(' ');
        input.value = [draft.trim(), words].filter(Boolean).join(' ').slice(0, input.maxLength);
        input.scrollLeft = input.scrollWidth;
      };
      engine.onerror = (event) => {
        if (active === session)
          release(
            event.error === 'not-allowed'
              ? 'Microphone denied. Type instead.'
              : 'Dictation interrupted. Check the draft or type instead.',
          );
      };
      engine.onend = () => {
        if (active === session) release('Listening ended. Check the draft or type instead.');
      };
      reset('Listening on this device · Release to edit');
      engine.start();
    } catch {
      if (session === active) release('Local dictation unavailable. Type instead.');
    }
  }
  button.onpointerdown = (event) => {
    if (event.button !== 0 || active) return;
    event.preventDefault();
    input.focus();
    if (event.isTrusted) button.setPointerCapture(event.pointerId);
    void hold(event.pointerId);
  };
  function finish() {
    release(
      input.value.trim()
        ? 'Check the ink, then read it back.'
        : 'No words heard. Hold again or type instead.',
    );
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    window.addEventListener(
      name,
      (event) => {
        if (active?.source === event.pointerId) finish();
      },
      true,
    );
  window.addEventListener(
    'keyup',
    (event) => {
      if (event.key === 'F2' && active?.source === 'F2') finish();
    },
    true,
  );
  const interrupt = () => release('Listening stopped. Check your draft.');
  window.addEventListener('blur', interrupt);
  window.addEventListener('pagehide', interrupt);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) interrupt();
  });
  return { release, hold, listening: () => !!active };
}
