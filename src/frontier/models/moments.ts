import { waitForField } from '../flow/openings';
import type { FrontierContext } from '../types';
import type { Recognition } from './feather';

export const stages: Record<string, string> = {
  'm5-verbs': 'zoom-high',
  'm5-sight': 'start',
  'm5-oath': 'start',
  'm5-fold': 'start',
  'm5-cancel': 'start',
  'm5-redreach': 'start',
  'm5-trained': 'title',
  'm5-ruin': 'start',
  'm5-guards': 'start',
  'm5-search': 'start',
  'm5-broken': 'start',
  'm5-find': 'start',
  'm5-chapel': 'start',
  'm5-name': 'start',
  'm5-drop': 'start',
  'm5-lost': 'start',
  'm5-trained-ruin': 'title',
  'm5-council': 'river-witness',
  'm5-salt': 'river-salt',
  'm5-frost': 'river-frost',
  'm5-promise': 'river-promise',
  'm5-breach': 'river-breach',
  'm5-last': 'last-report',
  'm5-low': 'zoom-low',
  'm5-high': 'zoom-high',
  'm5-crowd': 'full-host',
  'm5-field': 'start',
  'm4-changed': 'zoom-low',
  'm4-race': 'title',
  'm4-amend': 'zoom-high',
  'm4-hold': 'start',
  'm4-press': 'start',
  'm4-fold': 'zoom-low',
  'm4-unfold': 'zoom-low',
  'm4-crossing': 'zoom-low',
  'm4-clean': 'start',
  'm4-stop': 'zoom-low',
  'm4-history': 'riders',
  'm4-archers': 'archer-born',
  'm4-levies': 'full-host',
  'm4-split': 'split',
  'm4-withdrawal': 'withdrawal',
  'm4-homeward': 'homeward',
  'm4-denied': 'start',
  'm4-reconfirm': 'zoom-high',
  'm4-tower': 'zoom-low',
  'm4-edit': 'start',
  'm4-witness': 'start',
  'm4-replace': 'riders',
  'm4-live-score': 'title',
  'm4-courts': 'audience',
  'm4-warning': 'start',
  orders: 'title',
  voices: 'zoom-low',
  disarm: 'start',
  dictation: 'start',
  correction: 'start',
  'no-mic': 'start',
  'm4-march': 'start',
  moths: 'riders',
  seal: 'zoom-low',
  'm4-released': 'zoom-low',
  refused: 'start',
  cancelled: 'zoom-low',
  handoff: 'audience',
  'live-reader': 'title',
  'long-dispatch': 'start',
  'long-road': 'start',
};

let engine: InstanceType<Recognition> | undefined;
export function fixture(name: string): Recognition | undefined {
  if (
    ![
      'dictation',
      'correction',
      'no-mic',
      'disarm',
      'm4-march',
      'handoff',
      'live-reader',
      'm4-live-score',
      'm4-amend',
      'm4-denied',
      'm5-trained',
      'm5-trained-ruin',
      'm5-find',
      'm5-low',
      'm5-high',
      'm5-crowd',
      'm5-field',
    ].includes(name)
  )
    return;
  return class {
    static async available() {
      return name === 'no-mic' ? 'unavailable' : 'available';
    }
    processLocally = false;
    lang = '';
    continuous = false;
    interimResults = false;
    start() {
      if (!this.processLocally || name === 'no-mic') throw Error('Unsafe recognition');
      engine = this;
    }
    abort() {}
  };
}

function transcript(words: string) {
  engine?.onresult?.({ results: [[{ transcript: words }]] });
}

export async function stage(
  ctx: FrontierContext,
  name: string,
  root: HTMLElement,
  loaded: Promise<void>,
  measurements: Record<string, unknown>,
) {
  const form = root.querySelector('form')!;
  const input = root.querySelector('input')!;
  const button = (selector: string) => ctx.ui.querySelector<HTMLButtonElement>(selector)!;
  const submit = button('[type=submit]');
  const output = root.querySelector('output')!;
  const signals = root.querySelector<HTMLElement>('.dispatch-signal')!;
  const readings: unknown[] = [];
  const hits: unknown[] = [];
  measurements.hits = hits;
  measurements.readings = readings;
  const journal = () => ctx.sim.year.journal.filter((entry) => entry.side === 'player').length;
  const recipients = () =>
    Array.from(output.querySelectorAll<HTMLElement>('[data-ids]'), (row) => row.dataset.ids);
  let initial = journal();
  const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
  function press(type: string, key: string, repeat = false) {
    return (document.activeElement ?? document).dispatchEvent(
      new KeyboardEvent(type, { code: key, key, repeat, bubbles: true, cancelable: true }),
    );
  }
  function key(key: string) {
    for (const type of ['keydown', 'keyup']) press(type, key);
  }
  function type(words: string) {
    input.value = words;
    input.dispatchEvent(new InputEvent('input', { bubbles: true, data: words }));
  }
  function click(
    selector: string,
    events = ['pointerdown', 'pointerup', 'click'],
    horizontal = 0.5,
    vertical = 0.5,
  ) {
    const control = button(selector);
    const box = control.getBoundingClientRect();
    const clientX = box.x + box.width * horizontal;
    const clientY = box.y + box.height * vertical;
    const target = document.elementFromPoint(clientX, clientY);
    if (!target || !control.contains(target))
      throw Error(`${selector} covered by ${target?.outerHTML.slice(0, 120)}`);
    const count = journal();
    const { gold, food } = ctx.sim.senses().realm;
    let held: string | undefined;
    if (root.contains(control) && (name.startsWith('m5-') || name === 'm4-reconfirm')) {
      const previous = document.activeElement as HTMLElement;
      control.focus({ preventScroll: true });
      if (document.activeElement !== control || press('keydown', 'Enter', true))
        throw Error(`Held Enter escaped ${selector}`);
      held = control.tagName;
      previous.focus({ preventScroll: true });
    }
    for (const type of events)
      target.dispatchEvent(
        new PointerEvent(type, { bubbles: true, cancelable: true, clientX, clientY, pointerId: 7 }),
      );
    const after = ctx.sim.senses().realm;
    hits.push({
      selector,
      target: target.tagName,
      held,
      reply: output.textContent || signals.innerText,
      before: [count, gold, food],
      after: [journal(), after.gold, after.food],
      delta: journal() - count,
      spent: [gold - after.gold, food - after.food],
      orders: ctx.sim.year.journal
        .filter((entry) => entry.side === 'player')
        .slice(count)
        .map((entry) => entry.command),
    });
  }
  async function read(words: string) {
    if (words !== input.value) type(words);
    const count = journal();
    const { gold, food } = ctx.sim.senses().realm;
    key('Enter');
    const began = performance.now();
    while (submit.disabled && output.textContent?.includes('Reading your words')) {
      if (performance.now() - began > 18000) throw Error('Reader did not return a preview');
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    const after = ctx.sim.senses().realm;
    if (count !== journal() || gold !== after.gold || food !== after.food)
      throw Error('Preview issued a command or spent stores');
    readings.push({
      words,
      recipients: recipients(),
      delta: [journal() - count, gold - after.gold, food - after.food],
      source: form.querySelector('footer span')!.textContent,
      result: output.textContent?.replace(/\s+/g, ' ').trim(),
      ms: Math.round(performance.now() - began),
    });
    return output.textContent;
  }
  if (stages[name] === 'title') {
    click('.fr-enter');
    await waitForField(ctx.ui.querySelector<HTMLElement>('.fr-field')!);
    const deployment = ctx.sim.year.journal
      .filter((entry) => entry.side === 'player')
      .slice(initial)
      .map((entry) => entry.command);
    if (
      deployment.length !== 9 ||
      deployment.some(
        (order, index) =>
          order.type !== 'field' ||
          order.stance !== 'hold' ||
          order.ids.join() !== `player${index}`,
      )
    )
      throw Error(`Wrong deployment: ${JSON.stringify(deployment)}`);
    measurements.deployment = deployment;
    initial = journal();
  }
  if (name === 'm4-courts') {
    await wait(450);
    for (const seat of ctx.sim.senses().seats.slice(1)) {
      click('.fr-leave');
      await wait(40);
      const map = button('.fr-survey');
      const box = map.getBoundingClientRect();
      const horizontal = 0.5 + (seat.x * 1.94 + (seat.id === 'glasscourt' ? 15 : 1)) / 246;
      for (const offset of [-13, 13, -18, 18]) {
        const vertical = 0.5 + (seat.z * 1.94 + offset) / 144;
        map.dispatchEvent(
          new PointerEvent('pointermove', {
            clientX: box.left + horizontal * box.width,
            clientY: box.top + vertical * box.height,
          }),
        );
        if (!map.title.startsWith(seat.name)) continue;
        click('.fr-survey', ['pointerdown'], horizontal, vertical);
        break;
      }
      await wait(160);
      if (button('.fr-audience h2').textContent !== seat.ruler)
        throw Error(`No audience with ${seat.ruler}`);
      const spoken = (measurements.lines as { speaker: string; text: string }[]).at(-1);
      const testimony = button('.fr-audience blockquote').textContent!.replace(/^“|”$/g, '');
      if (spoken && (spoken.speaker !== seat.ruler || spoken.text !== testimony))
        throw Error(`Wrong audience: ${JSON.stringify(spoken)}`);
    }
    if (journal() !== initial) throw Error('Visits issued an order');
    return;
  }
  if (name === 'handoff') {
    await wait(450);
    measurements.request = button('blockquote').textContent;
    click('.fr-leave');
    await wait(40);
  }
  if (name === 'm4-archers' || name === 'm4-levies') {
    await wait(name === 'm4-archers' ? 1450 : 3350);
    key('Escape');
    click('.dispatch-open');
    const kind = name === 'm4-archers' ? 'archer' : 'levy';
    const troops = ctx.sim.senses().own.filter((unit) => unit.kind === kind);
    const unit =
      troops.find((item) => troops.filter((peer) => peer.army === item.army).length > 1) ??
      troops[0];
    const captain = ['Bran', 'Nessa', 'Tove'][unit.army];
    await read(`${captain}’s ${kind === 'archer' ? 'Archers' : 'Levies'}, hold North Bridge`);
    if (kind === 'levy') {
      click('.dispatch-choices button:last-child');
      await wait();
    }
    click('[type=submit]');
    const last = ctx.sim.year.journal.at(-1)?.command;
    measurements.banner = { troops: troops.map((item) => [item.id, item.army]), last };
    if (
      last?.type !== 'field' ||
      last.ids.length !== 1 ||
      !troops.some((item) => item.army === unit.army && item.id === last.ids[0])
    )
      throw Error('Wrong namesake');
    return;
  }
  if (stages[name].startsWith('river-') || name === 'm5-last') {
    const tick = ctx.sim.year.tick;
    const voice = measurements.lines as { speaker: string; text: string }[];
    const selections: unknown[] = [];
    measurements.selections = selections;
    async function hear() {
      await wait(345);
      const speaker = button('.fr-river [data-ruler][aria-pressed="true"]')
        ? button('.fr-river h2').textContent
        : 'Chronicler';
      const text = button('.fr-river header p').textContent!.replace(/^“|”$/g, '');
      const latest = voice.at(-1);
      selections.push([
        speaker,
        text,
        button('.fr-river time').textContent,
        button('.fr-wax[data-seat="saltmere"]').getAttribute('aria-label'),
      ]);
      if (
        latest &&
        (latest.speaker !== speaker ||
          (speaker === 'Chronicler' ? !latest.text.includes(text) : latest.text !== text))
      )
        throw Error(`Wrong floor: ${JSON.stringify(latest)} vs ${speaker} ${text}`);
    }
    await wait(950);
    await hear();
    if (name === 'm5-council') {
      for (const ruler of [0, 1, 2, 4, 3]) {
        click(`[data-ruler="${ruler}"]`);
        await hear();
      }
      const spoken = voice.length;
      key('Escape');
      const verdict = button('.fr-ending li:last-child button');
      for (let attempt = 0; attempt < 55; attempt++) {
        await wait(100);
        const box = verdict.getBoundingClientRect();
        if (
          verdict.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
        )
          break;
      }
      if (voice.length !== spoken) throw Error('Escape replayed the verdict');
      click('.fr-ending li:last-child button');
      await wait(920);
      click('.fr-before');
      await hear();
      const before = button('.fr-wax[data-seat="saltmere"]').getAttribute('aria-label');
      click('.fr-after');
      await hear();
      if (before === button('.fr-wax[data-seat="saltmere"]').getAttribute('aria-label'))
        throw Error('Did not compare Thasos’s oath');
      click('.fr-wax[data-seat="saltmere"]');
      await hear();
    }
    if (name === 'm5-last') {
      const slider = ctx.ui.querySelector<HTMLInputElement>('.fr-river input')!;
      const count = voice.length;
      for (const value of [100, 160, 400, 740, 890, 1160, 1440]) {
        slider.valueAsNumber = value;
        slider.dispatchEvent(new InputEvent('input', { bubbles: true }));
        await wait(24);
      }
      await hear();
      if (count && voice.length !== count + 1) throw Error('Scrub queued more than one speech');
    }
    if (voice.length) {
      const before = voice.length;
      click('.fr-river [data-replay]');
      await wait(100);
      if (voice.length !== before + 1 || voice[before - 1].text !== voice[before].text)
        throw Error('Replay changed the testimony');
    }
    if (journal() !== initial || ctx.sim.year.tick !== tick) throw Error('Report changed the war');
    return;
  }
  if (name === 'm5-crowd') {
    await wait(3350);
    key('Escape');
    initial = journal();
  }
  const began = performance.now();
  key('Enter');
  measurements.openMs = performance.now() - began;
  if (form.hidden || input !== document.activeElement) throw Error('Enter missed the order line');
  const before = ctx.sim.year.journal.length;
  if (['m5-low', 'm5-high', 'm5-crowd', 'm5-field'].includes(name)) {
    ctx.sim.speed = 0;
    click('.dispatch input');
    await read('What did Bran find?');
    if (button('.dispatch-cut').hidden) {
      await read('Bran, hold the fallen watchtower');
      key('1');
      await wait();
      if (!output.value.includes('Fallen Watchtower')) throw Error(output.value);
    } else click('.dispatch-cut');
    click('[data-she]');
    await read('She’s courting Larisa');
    click('.dispatch-choices button');
    click('[data-orders]');
    click('.dispatch-ribbon', ['pointerdown']);
    await wait();
    transcript('Bran, march to Nysa');
    click('.dispatch-ribbon', ['pointerup']);
    if (input.value !== 'Bran, march to Nysa') throw Error('Ribbon transcript');
    await read(input.value);
    click('.dispatch-choices button:first-child');
    await wait();
    click('output .dispatch-step');
    for (const selector of [
      '.dispatch-edit select:first-child',
      '.dispatch-edit select:last-child',
    ]) {
      click(selector);
      const select = ctx.ui.querySelector<HTMLSelectElement>(selector)!;
      select.value = selector.endsWith('first-child') ? 'Tove' : 'North Bridge';
      select.dispatchEvent(new Event('change'));
      await wait();
    }
    if (!output.value.includes('Tove: hold North Bridge')) throw Error(output.value);
    press('keydown', 'Enter', true);
    submit.dispatchEvent(new MouseEvent('click', { detail: 2, bubbles: true, cancelable: true }));
    if (journal() !== initial) throw Error('Repeated input sent a draft');
    await read('on my word');
    click('[type=submit]');
    click('[data-unfold]');
    click('.dispatch-plan summary');
    click('.dispatch-plan summary');
    click('.dispatch-plan button[data-step]');
    click('[data-reuse]');
    await read(input.value);
    click('[type=submit]');
    click('[data-cancel]');
    click('[data-recover]');
    await read(input.value);
    click('[type=submit]');
    click('[data-unfold]');
    click('[data-stop]');
    click('.dispatch-history summary');
    await wait();
    if (button('.dispatch-history button')) click('.dispatch-history button');
    click('.dispatch-history summary');
    await wait();
    click('[data-close]');
    click('.dispatch-open');
    if (!button('[data-mute]').closest('[hidden]')) {
      click('[data-mute]');
      click('[data-mute]');
      if (!button('[data-replay]').hidden) click('[data-replay]');
    }
    if (journal() !== initial) throw Error('Desk review issued an order');
    await read('Nessa’s Moths, hold North Bridge on my word');
    click('[type=submit]');
    click('[data-word]');
    const command = ctx.sim.year.journal.at(-1)?.command;
    if (journal() !== initial + 1 || command?.type !== 'field' || command.ids.join() !== 'player5')
      throw Error('Wrong word');
    if (name === 'm5-field') {
      key('Escape');
      key('?');
      key('Escape');
      key('Digit1');
      key('Space');
      ctx.canvas.dispatchEvent(
        new WheelEvent('wheel', { clientX: 690, clientY: 460, deltaY: -50, cancelable: true }),
      );
      const map = button('.fr-survey');
      const box = map.getBoundingClientRect();
      for (const altKey of [false, true]) {
        const clientX = box.left + box.width * 0.36,
          clientY = box.top + box.height * 0.55;
        const target = document.elementFromPoint(clientX, clientY);
        if (target !== map) throw Error(`Map covered by ${target?.tagName}`);
        const count = journal();
        const { gold, food } = ctx.sim.senses().realm;
        map.dispatchEvent(
          new PointerEvent('pointerdown', { clientX, clientY, button: 2, altKey, bubbles: true }),
        );
        const order = ctx.sim.year.journal.at(-1)?.command;
        hits.push({
          selector: altKey ? 'Alt + map' : 'map',
          target: target.tagName,
          order,
          delta: journal() - count,
          spent: [gold - ctx.sim.senses().realm.gold, food - ctx.sim.senses().realm.food],
        });
        if (
          journal() !== count + 1 ||
          order?.type !== 'field' ||
          order.stance !== (altKey ? 'press' : 'hold')
        )
          throw Error(JSON.stringify(order));
      }
    }
    return;
  }
  if (
    [
      'm5-ruin',
      'm5-guards',
      'm5-search',
      'm5-broken',
      'm5-find',
      'm5-chapel',
      'm5-name',
      'm5-drop',
      'm5-lost',
      'm5-trained-ruin',
    ].includes(name)
  ) {
    if (name === 'm5-drop' || name === 'm5-lost') {
      ctx.sim.speed = 0;
      ctx.sim.skip((name === 'm5-drop' ? 408 : 330) - ctx.sim.year.tick);
      const words =
        name === 'm5-drop'
          ? 'Nessa’s Moths, hold where the Ember Banner fell'
          : 'Who carries the Oath Ring?';
      await read(words);
      if (
        !output.value.includes(name === 'm5-drop' ? '30 east' : 'trail lost') ||
        journal() !== initial
      )
        throw Error(output.value);
      return;
    }
    const sentence =
      name === 'm5-chapel'
        ? 'Bran, hold the southern drowned chapel'
        : 'Bran, hold the southern fallen watchtower';
    if (name === 'm5-trained-ruin' || name === 'm5-find') {
      await loaded;
      press('keydown', 'F2');
      await wait();
      transcript(sentence);
      press('keyup', 'F2');
      if (input.value !== sentence) throw Error('Changed ruin transcript');
    }
    if (name === 'm5-ruin') {
      await read('Bran, hold the fallen watchtower');
      if (!output.value.includes('North or south')) throw Error(output.value);
      await read('South');
    } else await read(sentence);
    if (button('.dispatch-choices button')?.textContent === 'Read as written') {
      click('.dispatch-choices button');
      await wait();
    }
    if (
      !output.value.includes(
        name === 'm5-chapel' ? 'Drowned Chapel' : 'Southern Fallen Watchtower',
      ) ||
      journal() !== initial
    )
      throw Error(output.value);
    if (name === 'm5-trained-ruin') return;
    click('[type=submit]');
    const order = ctx.sim.year.journal.at(-1)?.command;
    if (
      order?.type !== 'field' ||
      order.ids.join() !== 'player0,player1,player2' ||
      order.stance !== 'hold' ||
      order.pos?.z !== (name === 'm5-chapel' ? 39 : 34)
    )
      throw Error(JSON.stringify(order));
    ctx.sim.speed = 0;
    key('Enter');
    await read('What did you find?');
    if (!output.value.includes('No eyes')) throw Error(output.value);
    if (name === 'm5-ruin') return;
    ctx.sim.skip(37 - ctx.sim.year.tick);
    if (name !== 'm5-chapel' && !output.value.includes('2 sentries')) throw Error(output.value);
    if (name === 'm5-guards') return;
    ctx.sim.skip(43);
    if (name !== 'm5-chapel' && !output.value.includes('12/20')) throw Error(output.value);
    if (name === 'm5-search') return;
    if (name === 'm5-broken') {
      click('.dispatch-choices button:first-child');
      await wait();
      click('[type=submit]');
      ctx.sim.skip(7);
      key('Enter');
      await read('What did you find?');
      if (!output.value.includes('broken')) throw Error(output.value);
      return;
    }
    ctx.sim.skip(8);
    if (
      name === 'm5-chapel'
        ? !output.value.includes('Road Map') || !output.value.includes('Dawn shard')
        : !output.value.includes('Dusk shard')
    )
      throw Error(output.value);
    if (name === 'm5-name' || name === 'm5-find') {
      if (name === 'm5-name') key('1');
      else click('.dispatch-cut');
      if (input.value !== 'Bran, ' || journal() !== initial + 1)
        throw Error('Bearer sent an order');
      if (name === 'm5-find') {
        await read('Who carries it?');
        if (!output.value.includes('Bran carries the Dusk shard')) throw Error(output.value);
      }
    }
    return;
  }
  if (['m5-sight', 'm5-oath', 'm5-fold', 'm5-cancel', 'm5-redreach', 'm5-trained'].includes(name)) {
    const company = () => ctx.sim.senses().own.map((unit) => unit.id);
    const court = ctx.sim.senses().seats.find((site) => site.id === 'highmere')!;
    if (name === 'm5-trained') await loaded;
    else if (name !== 'm5-redreach') {
      ctx.sim.order({
        type: 'field',
        ids: company(),
        stance: 'hold',
        pos: { x: court.x, z: court.z },
      });
      ctx.sim.skip(136 - ctx.sim.year.tick);
      ctx.sim.order({ type: 'field', ids: company(), stance: 'back' });
    }
    const count = journal();
    const words = `Tove’s Wardens, hold North Bridge when we see enemies at ${name === 'm5-redreach' ? 'Argos' : 'Larisa'}`;
    if (name === 'm5-trained') {
      press('keydown', 'F2');
      await wait();
      transcript(words);
      press('keyup', 'F2');
      if (input.value !== words) throw Error('Changed watch transcript');
    }
    await read(words);
    if (button('.dispatch-choices button')?.textContent === 'Read as written') {
      click('.dispatch-choices button');
      await wait();
    }
    if (!output.value.includes('Watch') || !output.value.includes('Wardens'))
      throw Error(output.value);
    if (name === 'm5-trained') return;
    if (name === 'm5-oath') await read('if Larisa swears to Pharah');
    click('[type=submit]');
    if (journal() !== count || signals.dataset.state !== 'watch')
      throw Error(`Early: ${signals.innerText}`);
    click('[data-unfold]');
    await read('What are you waiting for?');
    key('Escape');
    if (name === 'm5-fold') return;
    if (name === 'm5-cancel') {
      ctx.sim.skip(219 - ctx.sim.year.tick);
      click('[data-cancel]');
    }
    ctx.sim.skip((name === 'm5-sight' ? 220 : name === 'm5-oath' ? 261 : 273) - ctx.sim.year.tick);
    const issued = ctx.sim.year.journal.filter((entry) => entry.side === 'player').slice(count);
    measurements.issue = issued;
    const order = issued[0]?.command;
    if (
      ['m5-redreach', 'm5-cancel'].includes(name)
        ? issued.length
        : issued.length !== 1 ||
          issued[0].tick !== ctx.sim.year.tick ||
          order?.type !== 'field' ||
          order.ids.join() !== 'player7' ||
          order.stance !== 'hold' ||
          order.pos?.x !== 0 ||
          order.pos.z !== -14
    )
      throw Error(JSON.stringify(issued));
    return;
  }
  if (name === 'm5-verbs') {
    for (const [verb, change] of [
      ['attack', 'Hold'],
      ['defend', 'Press'],
      ['march to', 'Stay'],
    ]) {
      await read(`Bran, ${verb} Nysa`);
      if (verb === 'march to' && !output.value.includes('Stay at')) throw Error(output.value);
      await read(change);
      if (
        !output.value.includes(change === 'Press' ? 'press on to Nysa' : 'hold Nysa') ||
        recipients().join() !== 'player0,player1,player2'
      )
        throw Error(output.value);
    }
    return;
  }
  if (name === 'm4-live-score') {
    await loaded;
    await read('Bran, press Nysa');
    if (!output.value.includes('press on to Nysa')) throw Error(`Lost Press: ${output.value}`);
    type('');
    press('keydown', 'F2');
    await wait();
    const sentence =
      'Bran, hold Nysa until my word, then Nessa’s Moths, hold North Bridge, then Tove, fall back to Ardea Keep';
    transcript(sentence);
    press('keyup', 'F2');
    if (input.value !== sentence) throw Error(`Changed transcript: ${input.value}`);
    await read(input.value);
    if (root.querySelector('.dispatch-choices button')?.textContent === 'Read as written') {
      click('.dispatch-choices button');
      await wait(40);
    }
    if (
      output.querySelectorAll('[data-step]').length !== 3 ||
      recipients().join('/') !== 'player0,player1,player2/player5/player6,player7,player8' ||
      journal() !== initial
    )
      throw Error(`Lost clause: ${output.value}`);
    return;
  }
  if (name === 'm4-warning') {
    await read('Build a watchtower at Argos');
    click('[type=submit]');
    const warning = root.querySelector('aside i')!.textContent!;
    click('[data-stop]');
    await read('Nessa, where are the Moths?');
    click('.dispatch-history summary');
    await wait();
    const entries = [...root.querySelectorAll('.dispatch-history button')];
    const index = entries.findIndex((entry) => entry.textContent?.includes(warning));
    if (entries.length) {
      if (index < 0) throw Error(`Missing warning: ${warning}`);
      click(`.dispatch-history button:nth-child(${index + 1})`);
      if (root.querySelector('aside i')!.textContent !== warning) throw Error('Wrong warning');
    }
    if (journal() !== initial) throw Error('Replayed an action');
    return;
  }
  if (name === 'm4-witness') {
    await read('She’s courting Larisa');
    click('.dispatch-choices button');
    const reports = [output.value];
    key('Escape');
    const seat = ctx.sim.senses().seats.find((site) => site.id === 'highmere')!;
    const company = () => ctx.sim.senses().own.map((unit) => unit.id);
    const reply = ctx.sim.order({
      type: 'field',
      ids: company(),
      stance: 'hold',
      pos: { x: seat.x, z: seat.z },
    });
    if (reply) throw Error(reply);
    for (const tick of [114, 136, 273]) {
      ctx.sim.skip(tick - ctx.sim.year.tick);
      click('.dispatch-open');
      reports.push((await read('Who saw her?'))!);
      if (tick !== 273) key('Escape');
      if (tick === 136) ctx.sim.order({ type: 'field', ids: company(), stance: 'back' });
    }
    if (
      !reports[0].includes('No one') ||
      !reports[1].includes('now') ||
      !reports[2].includes('Last sighting') ||
      !reports[3].includes('sworn to Pharah')
    )
      throw Error(reports.join(' / '));
    measurements.witness = reports;
    return;
  }
  if (name === 'm4-replace') {
    click('[data-she]');
    click('[data-orders]');
    await read('Bran, hold Nysa on my word');
    click('[type=submit]');
    click('.dispatch-open');
    await read('Nessa’s Moths, hold North Bridge on my word');
    if (submit.textContent !== 'Replace plan') throw Error('Not a replacement');
    click('[type=submit]');
    click('[data-cancel]');
    click('[data-recover]');
    await read(input.value);
    if (!output.value.includes('Moths') || journal() !== initial)
      throw Error('Stopped work escaped');
    click('[type=submit]');
    click('[data-word]');
    const command = ctx.sim.year.journal.at(-1)?.command;
    if (command?.type !== 'field' || command.ids.join() !== 'player5' || journal() !== initial + 1)
      throw Error('Replacement escaped');
    return;
  }
  if (name === 'm4-tower') {
    await read('Build a tower at Argos until my word, then Nessa’s Moths, hold North Bridge');
    click('[type=submit]');
    if (journal() !== initial) throw Error('Refused tower spent a command');
    key('Escape');
    click('[data-word]');
    const command = ctx.sim.year.journal.at(-1)?.command;
    if (command?.type !== 'field' || command.ids.join() !== 'player5' || journal() !== initial + 1)
      throw Error('Word during refusal failed');
    click('[data-unfold]');
    return;
  }
  if (name === 'm4-edit') {
    await read('Bran, hold Nysa until my word, then Tove, hold North Bridge');
    click('output [data-step="1"]');
    for (const [name, value] of [
      ['captain', 'Nessa'],
      ['place', 'Enna'],
    ]) {
      const selector = `select[aria-label="Change ${name}"]`;
      click(selector, ['pointerdown', 'pointerup']);
      const control = form.querySelector<HTMLSelectElement>(selector)!;
      control.value = value;
      control.dispatchEvent(new Event('change', { bubbles: true }));
      await wait();
    }
    if (
      !output.value.includes('Nessa') ||
      !output.value.includes('Enna') ||
      !output.value.includes('Nysa') ||
      journal() !== initial
    )
      throw Error(`Lost edit: ${output.value}`);
    click('[type=submit]');
    click('[data-word]');
    click('[data-unfold]');
    if (journal() !== initial + 2) throw Error('Wrong number sent');
    return;
  }
  if (name === 'm4-denied') {
    press('keydown', 'F2');
    await wait();
    press('keyup', 'F2');
    if (!output.value.includes('No words')) throw Error('Missing silence');
    press('keydown', 'F2');
    await wait();
    engine?.onerror?.({ error: 'not-allowed' });
    press('keyup', 'F2');
    transcript('Send everyone');
    if (input.value || !output.value.includes('denied')) throw Error('Late speech after denial');
    return;
  }
  if (['m4-split', 'm4-withdrawal', 'm4-homeward', 'm4-history'].includes(name)) {
    await read('Nessa, where are the Moths?');
    if (name === 'm4-homeward') {
      for (let tick = 0; tick < 10; tick++) {
        const unit = ctx.sim.senses().own.find((item) => item.id === 'player5');
        if (!unit || Math.hypot(unit.x - unit.goal.x, unit.z - unit.goal.z) < 0.6) break;
        ctx.sim.skip(1);
      }
      await read('Nessa, where are the Moths?');
      if (!output.value.includes('arrived')) throw Error('No arrival at Ardea');
    }
    if (name === 'm4-history') {
      click('.dispatch-choices button');
      await read(input.value + 'hold North Bridge');
      click('.dispatch-history summary');
      await wait();
      if (root.querySelector('.dispatch-history button'))
        click('.dispatch-history button:last-child');
    }
    if (journal() !== initial) throw Error('Asked for a report, not an order');
    return;
  }
  if (name === 'm4-amend') {
    await read('Bran, take Nysa');
    press('keydown', 'F2');
    await wait();
    transcript('Stay. Only the Moths. On my word.');
    press('keyup', 'F2');
    if (input.value !== 'Stay. Only the Moths. On my word.')
      throw Error(`Changed amendment: ${input.value}`);
    await read(input.value);
    await read('Enna');
    if (
      !output.value.includes('Enna') ||
      !output.value.includes('Moths') ||
      !output.value.includes('your word') ||
      journal() !== initial
    )
      throw Error(`Lost an answer: ${output.value}`);
    return;
  }
  if (name === 'm4-hold' || name === 'm4-press') {
    await read('Bran, take Nysa');
    if (name === 'm4-hold') key('1');
    else click('.dispatch-choices button:last-child');
    await wait();
    click('[type=submit]');
    const order = ctx.sim.year.journal.at(-1)?.command;
    if (order?.type !== 'field' || order.stance !== name.slice(3) || journal() !== initial + 1)
      throw Error('Wrong answer');
    const route = [];
    for (let tick = 0; tick < 130; tick++) {
      ctx.sim.skip(1);
      const view = ctx.sim.senses();
      if ([67, 71, 92, 117, 142].includes(view.tick))
        route.push({
          tick: view.tick,
          farm: view.villages?.find((site) => site.id === 'fenacre')?.owner,
          company: view.own
            .filter((unit) => order.ids.includes(unit.id))
            .map((unit) => [unit.id, Math.round(unit.x), Math.round(unit.z)]),
        });
    }
    measurements.route = route;
    return;
  }
  if (name === 'm4-changed' || name === 'm4-reconfirm') {
    await read('Nessa, hold the North Bridge on my word');
    click('[type=submit]');
    const gold = () => ctx.sim.senses().realm.gold;
    const start = gold();
    const reply = ctx.sim.order({ type: 'raise', army: 1, kind: 'scout' });
    const spent = start - gold();
    const raised = journal();
    const company = () =>
      ctx.sim
        .senses()
        .own.filter((unit) => unit.army === 1)
        .map((unit) => unit.id);
    for (let tick = 0; tick < 30 && company().length === 3; tick++) ctx.sim.skip(1);
    const treasury = gold();
    click('[data-word]');
    measurements.change = {
      reply,
      spent,
      ids: company(),
      raised: raised - initial,
      delta: journal() - raised,
      cost: treasury - gold(),
      signal: signals.querySelector('div')!.textContent,
      last: ctx.sim.year.journal.filter((entry) => entry.side === 'player').at(-1)?.command,
    };
    if (journal() !== raised || signals.dataset.state !== 'changed') throw Error('Company widened');
    button('[data-review]').dispatchEvent(
      new MouseEvent('click', { detail: 2, bubbles: true, cancelable: true }),
    );
    if (!form.hidden) throw Error('Double-click approved a change');
    if (name === 'm4-reconfirm') {
      click('[data-review]');
      await read(input.value);
      click('[type=submit]');
      click('[data-word]');
      if (journal() !== raised + 1 || gold() !== treasury) throw Error('Changed order');
    }
    return;
  }
  if (name === 'm4-race') {
    await loaded;
    type('Bran, take Nysa');
    key('Enter');
    key('Escape');
    click('.dispatch-open');
    await read('Nessa’s Moths, hold North Bridge');
    measurements.pending = { delta: journal() - initial, result: output.value };
    if (
      journal() !== initial ||
      recipients().join() !== 'player5' ||
      !output.value.includes('hold North Bridge') ||
      (measurements.coldMs && (measurements.reuse as { requests: number }).requests !== 2)
    )
      throw Error('Lost interrupted Moth');
    return;
  }
  if (
    name.startsWith('long-') ||
    ['m4-clean', 'm4-crossing', 'm4-fold', 'm4-stop', 'm4-unfold'].includes(name)
  ) {
    await read(
      'Bran, hold Nysa until my word, then Nessa’s Moths, hold North Bridge, then Tove, fall back to Ardea Keep',
    );
    if (submit.textContent !== 'Send order') throw Error(`Sequence: ${output.value}`);
    if (name === 'long-dispatch') {
      click('output [data-step="1"]');
      return;
    }
    click('[type=submit]');
    if (name === 'm4-fold') return;
    if (name === 'm4-unfold') {
      click('[data-unfold]');
      click('.dispatch-plan [data-step="1"]');
      if (
        !button('.dispatch-plan p').textContent?.includes('ends step 1 and starts step 2') ||
        journal() !== initial + 1
      )
        throw Error('Wrong word preview');
      return;
    }
    if (name === 'm4-stop') {
      click('[data-unfold]');
      click('[data-reuse]');
      if (input.value.includes('Bran') || !input.value.startsWith('Nessa'))
        throw Error('Recalled the first step');
      await read(input.value);
      if (journal() !== initial + 1) throw Error('Replayed the first step');
      return;
    }
    if (name === 'm4-clean') ctx.sim.skip(42);
    click('[data-word]');
    if (name !== 'm4-crossing') {
      ctx.sim.skip(name === 'm4-clean' ? 60 : 74);
      const last = ctx.sim.year.journal.filter((entry) => entry.side === 'player').slice(initial);
      measurements.passage = { last, reply: signals.querySelector('div')!.textContent };
      if (last.at(-1)?.command.type !== 'field' || last.length < 3)
        throw Error('Then did not reach Tove');
      if (/lost at/i.test(signals.querySelector('div')!.textContent!) !== (name === 'long-road'))
        throw Error('Wrong outcome at the bridge');
    }
    return;
  }
  if (name === 'disarm') {
    const checks = [];
    for (const how of ['Escape', 'close', 'outside']) {
      for (const phase of ['preview', 'pending', 'listening']) {
        type('Bran, hold the north ford');
        if (phase === 'preview') await read(input.value);
        else if (phase === 'pending') key('Enter');
        else {
          press('keydown', 'F2');
          await wait();
        }
        if (how === 'Escape') key('Escape');
        else if (how === 'close') click('[data-close]');
        else click('.fr-survey', ['pointerdown']);
        if (!form.hidden) throw Error(`Missed ${how}`);
        click('.dispatch-open');
        transcript('Send now');
        await wait();
        if (submit.textContent !== 'Read order' || input.value.includes('Send'))
          throw Error(`Stale ${how} ${phase}`);
        key('Enter');
        await wait();
        checks.push([how, phase, journal() - initial]);
        if (form.hidden || journal() !== initial || !submit.textContent.includes('Send'))
          throw Error(`Armed ${how}: ${phase}`);
      }
    }
    measurements.checks = checks;
    return;
  }
  if (['dictation', 'correction', 'no-mic', 'm4-march', 'handoff'].includes(name)) {
    click('.dispatch-ribbon', ['pointerdown']);
    await wait();
    if (name === 'no-mic') {
      if (!output.value.includes('by hand')) throw Error('Missing local fallback');
      return;
    }
    transcript('Bran, take Fen');
    transcript(name === 'handoff' ? 'Bran, hold Argos' : 'Bran, take Fenaker');
    if (!input.value || journal() !== initial) throw Error('Dictation did not stay a draft');
    if (name === 'dictation') {
      transcript('Bran, take Nysa');
      return;
    }
    click('.dispatch-ribbon', ['pointerup']);
    transcript('Nessa, hold the bridge');
    if (input.value.includes('Nessa')) throw Error('Late transcript');
    await read(name === 'handoff' ? input.value : 'Bran, take Nysa');
    if (name === 'correction') return;
    if (name === 'm4-march') {
      click('.dispatch-choices button:last-child');
      await wait();
    }
    key('Enter');
    const command = ctx.sim.year.journal.at(-1)?.command;
    measurements.command = command;
    if (journal() !== initial + 1 || command?.type !== 'field' || command.ids.length !== 3)
      throw Error('Wrong company');
    if (name === 'm4-march') {
      if (command.pos?.x !== -7 || command.pos.z !== -9) throw Error('Wrong village');
      return;
    }
    ctx.sim.skip(37);
    const seat = ctx.sim.senses().seats[0];
    click(
      '.fr-survey',
      ['pointerdown'],
      0.5 + (seat.x * 1.94) / 246,
      0.5 + (seat.z * 1.94 - 13) / 144,
    );
    await wait();
    measurements.proof = button('blockquote').textContent;
    if (!String(measurements.proof).includes('patrol kept the road safe'))
      throw Error(`Missing proof: ${measurements.proof}`);
    const voices = measurements.lines as { speaker: string; text: string }[];
    const count = voices.length;
    click('[data-deal="gift"]');
    await wait();
    if (button('blockquote').textContent !== measurements.proof) throw Error('Gift changed text');
    if (voices.length !== count) throw Error('Gift repeated the request');
    return;
  }
  if (name === 'moths') {
    await read('Nessa’s Moths, hold the North Bridge');
    key('Enter');
    const command = ctx.sim.year.journal.at(-1)?.command;
    measurements.command = command;
    if (
      journal() !== initial + 1 ||
      command?.type !== 'field' ||
      command.pos?.z !== -14 ||
      command.ids.length !== 1 ||
      !ctx.sim
        .senses()
        .own.some((unit) => unit.army === 1 && unit.kind === 'moth' && unit.id === command.ids[0])
    )
      throw Error(`Wrong riders: ${output.value}`);
    return;
  }
  if (['seal', 'm4-released', 'refused', 'cancelled'].includes(name)) {
    await read(
      name === 'refused'
        ? 'Build a tower at Argos on my word'
        : 'Nessa, hold the north bridge on my word.',
    );
    click('[type=submit]');
    if (journal() !== initial || signals.dataset.state !== 'waiting' || !form.hidden)
      throw Error('Gate bypassed');
    if (name === 'cancelled') click('[data-cancel]');
    else if (name !== 'seal') {
      button('[data-word]').focus();
      if (press('keydown', 'Enter', true)) throw Error('Word repeat not blocked');
      click('[data-word]');
    }
    measurements.delta = journal() - initial;
    measurements.state = signals.dataset.state;
    if (
      measurements.delta !== (name === 'm4-released' ? 1 : 0) ||
      measurements.state !==
        (name === 'm4-released' ? 'accepted' : name === 'seal' ? 'waiting' : name)
    )
      throw Error(`Wrong word result ${measurements.state}`);
    return;
  }
  if (name === 'live-reader') {
    await loaded;
    press('keydown', 'F2');
    await wait();
    transcript('Bran, take Nysa');
    press('keyup', 'F2');
    if (String(input.value) !== 'Bran, take Nysa')
      throw Error(`Changed transcript: ${input.value}`);
    await read(input.value);
    if (!output.value.includes('Stay at the farm') || submit.textContent !== 'Read answer')
      throw Error(`Farm: ${output.value}`);
    if (measurements.coldMs) {
      const dismissed = [];
      for (const how of ['Escape', 'close', 'outside']) {
        const responses = () => (measurements.reuse as { requests: number }).requests;
        const previous = responses();
        type('Bran, take Nysa');
        key('Enter');
        if (!submit.disabled) throw Error('Expected a pending model reading');
        if (how === 'Escape') key('Escape');
        else if (how === 'close') click('[data-close]');
        else click('.fr-survey', ['pointerdown']);
        if (!form.hidden) throw Error(`Did not dismiss ${how}`);
        click('.dispatch-open');
        const began = performance.now();
        if (responses() !== previous) throw Error('First reading finished before edit');
        if (how === 'outside') {
          type('');
          press('keydown', 'F2');
          await wait();
          transcript('Nessa’s Moths, hold North Bridge');
          press('keyup', 'F2');
          if (String(input.value) !== 'Nessa’s Moths, hold North Bridge')
            throw Error(`Changed transcript: ${input.value}`);
        }
        await read('Nessa’s Moths, hold North Bridge');
        if (
          responses() !== previous + 2 ||
          !output.value.includes('North Bridge') ||
          !output.value.includes('Moths') ||
          recipients().join() !== 'player5' ||
          !submit.textContent.includes('Send') ||
          journal() !== initial
        )
          throw Error(`Stale worker result after ${how}`);
        dismissed.push({
          how,
          ms: Math.round(performance.now() - began),
          delta: journal() - initial,
        });
      }
      measurements.dismissed = dismissed;
    } else await read('Nessa’s Moths, hold North Bridge');
    key('Enter');
    const last = ctx.sim.year.journal.at(-1)?.command;
    measurements.confirmed = last;
    if (
      journal() !== initial + 1 ||
      last?.type !== 'field' ||
      last.ids.join() !== 'player5' ||
      last.stance !== 'hold' ||
      last.pos?.x !== 0 ||
      last.pos.z !== -14
    )
      throw Error('Replacement was not sent once');
    ctx.frame(() => {
      if (ctx.time < 2 || measurements.started) return;
      measurements.started = true;
      key('Enter');
      void read('Bran, hold Nysa on my word');
    });
    return;
  }
  if (!(await read('Fly to the sun'))?.includes('No order')) throw Error('Missing refusal');
  key('Escape');
  if (!form.hidden) throw Error('Escape missed');
  click('.dispatch-open');
  if (name === 'voices') {
    await read('Build a tower at Argos');
    type('Do not build');
    if (submit.textContent !== 'Read order') throw Error('Edit kept a stale proposal');
    await read('Build a tower at Argos');
    key('Enter');
    const refusal = root.querySelector('.dispatch-plan')!.textContent;
    if (!refusal?.includes('Bring a squad') || ctx.sim.year.journal.length !== before)
      throw Error(`Missing referee refusal: ${refusal}`);
    measurements.refusal = refusal;
    click('[data-stop]');
    if (!root.querySelector<HTMLElement>('.dispatch-plan')!.hidden) throw Error('Stop missed');
  }
  await loaded;
  measurements.reading = await read('Bran, hold the north crossing');
  if (submit.textContent !== 'Send order' || ctx.sim.year.journal.length !== before)
    throw Error(`Invalid preview: ${output.value}`);
  click('[type=submit]');
  if (ctx.sim.year.journal.length <= before) throw Error('No referee order');
  if (name === 'voices') {
    if (button('[data-replay]').getClientRects().length) {
      click('[data-replay]');
      click('[data-mute]');
      click('[data-mute]');
    }
    measurements.voice = root.querySelector('aside i')!.textContent;
    if (root.querySelector('aside')!.hidden) throw Error('No caption');
  } else {
    key('Enter');
    click('[data-she]');
    if (measurements.coldMs) measurements.firstAim = await read('She is coming for my castle');
    measurements.aim = await read('She’s courting Larisa');
    if (!output.value.includes('winning friends')) throw Error(`Missing aim: ${output.value}`);
    click('.dispatch-choices button');
    measurements.witness = output.value;
  }
}
