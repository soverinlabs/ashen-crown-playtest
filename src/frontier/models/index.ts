import { commandReason } from '../../sim/authority';
import { valleyNames } from '../../sim/valley';
import { parseShe } from '../../ai/she-reader';
import { giveWord } from '../../brain/carry2';
import { captains, describeIntent } from '../../sim/year';
import { treasures } from '../../sim/relics';
import { distance } from '../../sim/data';
import type { FrontierContext, Moment } from '../types';
import { eclipse, filigree } from '../flow/insignia';
import { localProvider, written, type Provider, type RequestLine, type Speaker } from './provider';
import {
  confirm,
  execute,
  gates,
  interpret,
  preview,
  remaining,
  type Dispatch,
  type Proposal,
} from './dispatch';
import { departure, fieldReports, progress, whereabouts, witness, timeOf } from './field';
import { amend, places, split } from './address';
import { feather, type Recognition } from './feather';
import { performanceDesk } from './voice';
import { definitions, miniature, seal, wordMark } from './seal';
import { fixture, stage, stages } from './moments';
import { account } from './relic';
import { engraving } from './engraving';
import './style.css';

const quill = `<svg viewBox="0 0 64 64" aria-hidden="true" fill="currentColor">
  <g fill="none" stroke="currentColor"><circle cx="30" cy="32" r="22" stroke-dasharray="1 3"/><circle cx="30" cy="32" r="19" opacity=".6"/>
  <path d="M3 52H57M17 56H49M30 2V14M2 32H14"/></g>
  <path d="M7 57Q20 35 48 14Q25 34 21 42L35 38L31 37L44 32L50 23L43 25L52 19L59 4Q35 8 25 23L25 30L23 27L19 32L17 41ZM12 22L13 16L17 15L13 14L12 9L11 14L7 15L11 16Z"/></svg>`;

function desk(
  ctx: FrontierContext,
  provider: Provider,
  api?: Recognition,
  timings?: { ticks: number; peak: number; total: number },
) {
  const field = ctx.ui.querySelector<HTMLElement>('.fr-field')!;
  const root = document.createElement('section');
  root.className = 'dispatch';
  root.innerHTML = `${definitions}
    <button class="dispatch-open" aria-expanded="false" aria-keyshortcuts="Enter">${quill}<span>Orders <kbd>Enter</kbd><small></small></span></button>
    <form hidden aria-label="War dispatch">
      <button type="button" class="dispatch-ribbon" aria-label="Hold to dictate locally" aria-keyshortcuts="F2" aria-pressed="false">${quill}Speak<br>Hold F2</button>
      <header><button type="button" data-orders>Give orders</button><button type="button" data-she>Predict Pharah’s move</button>
        <button type="button" data-close aria-label="Close orders">Esc</button></header>
      <input maxlength="500" aria-label="Your words" autocomplete="off" spellcheck="false">
      <output aria-live="polite"></output>
      <button class="dispatch-cut" type="button" hidden></button>
      <div class="dispatch-choices"></div>
      <div class="dispatch-edit" hidden><select aria-label="Change captain"></select><select aria-label="Change place"></select></div>
      <footer><span></span><button type="submit"></button></footer>
      <details class="dispatch-plan" hidden><summary></summary><p></p><div></div><button type="button" data-stop>Stop plan</button><button type="button" data-reuse>Stop & edit unsent</button></details>
      <details class="dispatch-history" hidden><summary>Voices heard</summary><div></div></details>
    </form>
    <section class="dispatch-signal" hidden aria-label="Sealed orders"><button data-unfold aria-label="Unfold the march">${seal}<span></span></button><div role="status"></div>
      <button data-word aria-label="Give the word">${wordMark}</button><button data-review>Review changes</button><button data-cancel>Stop plan</button><button data-recover hidden>Edit unsent</button></section>
    <aside role="status" hidden>${eclipse}<small></small><i></i>${filigree}</aside>`;
  field.append(root);
  const form = root.querySelector('form')!;
  const input = form.querySelector('input')!;
  const meaning = form.querySelector('output')!;
  const credit = form.querySelector('footer span')!;
  const label = root.querySelector('small')!;
  const running = form.querySelector('details')!;
  const signal = root.querySelector<HTMLElement>('.dispatch-signal')!;
  const button = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!;
  const open = button('.dispatch-open');
  const submit = button('[type=submit]');
  const word = button('[data-word]');
  const stopSignal = button('[data-cancel]');
  const cast = performanceDesk(root, provider.voice, () => ctx.sim.year.tick);
  const choices = form.querySelector<HTMLElement>('.dispatch-choices')!;
  const cut = button('.dispatch-cut');
  let ruin = -1;
  let expedition = '';
  let searching = false;
  let broken = false;
  let accountOpen = false;
  let actions = '';
  let stateTime = 0;
  let stateText = '';
  const edit = form.querySelector<HTMLElement>('.dispatch-edit')!;
  const [leader, place] = edit.querySelectorAll('select');
  const history = form.querySelector<HTMLDetailsElement>('.dispatch-history')!;
  const seen = new Map(ctx.sim.senses().own.map((unit) => [unit.id, unit]));
  const inspect = fieldReports(ctx.sim, cast.say);
  const departures = new Map<string, string>();
  let dated: { words: string; text: string; tick: number } | undefined;
  let active: Dispatch | undefined;
  let kind: RequestLine['kind'] = 'order';
  let proposal: Proposal | undefined;
  let named = false;
  let generation = 0;
  let reading = false;
  let fade = 0;
  let released: number[] = [];
  let currentStatus = 'Preset phrases';
  let focus = '';
  let clauses: string[] = [];
  let selected = 0;
  let asked = false;
  let replies: string[] = [];
  let replyLabels: string[] = [];
  let stopped = '';
  let sentBeforeStop = '';
  const pen = feather(button('.dispatch-ribbon'), input, reset, cast.quiet, api);

  function imprint(
    state: 'waiting' | 'accepted' | 'refused' | 'cancelled' | 'changed' | 'road' | 'watch',
    message: string,
    index = 0,
  ) {
    clearTimeout(fade);
    signal.hidden = false;
    signal.dataset.state = state;
    const note = signal.querySelector('div')!;
    if (note.textContent !== message) {
      note.textContent = message;
      if (state === 'watch') {
        const [watch, order] = message.split('\n');
        const eye = document.createElement('strong');
        eye.textContent = watch;
        note.replaceChildren(eye, `\n${order}`);
      }
    }
    word.hidden = state !== 'waiting';
    button('[data-review]').hidden = state !== 'changed';
    stopSignal.hidden = state === 'accepted' || state === 'cancelled';
    button('[data-recover]').hidden = state !== 'cancelled' || !stopped;
    const unfold = button('[data-unfold]');
    unfold.disabled = !active;
    const wax = unfold.querySelector<SVGElement>('svg')!;
    const art = unfold.querySelector('span')!;
    const useWax =
      state !== 'changed' &&
      (!active ||
        (active.plan.steps.length === 1 && active.destinations[index].includes('Bridge')));
    wax.style.display = useWax ? '' : 'none';
    const step = active?.plan.steps[index];
    const key = useWax ? 'wax' : `${active?.destinations[index]}:${step?.status}:${!!step?.sent}`;
    if (art.dataset.image !== key) {
      art.innerHTML = active && !useWax ? illustration(active, index) : '';
      art.dataset.image = key;
    }
    if (stopSignal.hidden) fade = window.setTimeout(() => (signal.hidden = true), 9100);
  }

  function illustration(item: Proposal, index: number) {
    const step = 'plan' in item ? (item as Dispatch).plan.steps[index] : undefined;
    const lost = step?.sent && step.status === 'failed';
    const rung = step?.sent && step.until.fact === 'my_word' && step.status === 'done';
    return miniature(
      item.destinations[index],
      lost ? 'lost' : rung ? 'rung' : step?.sent ? 'sent' : 'ink',
      !!item.bindings?.[index].village,
    );
  }
  function speaker(words: string): Speaker {
    const name = /\b(Bran|Nessa|Tove)\b/i.exec(words)?.[1].toLowerCase();
    return name === 'nessa' ? 'Nessa' : name === 'tove' ? 'Tove' : 'Bran';
  }
  function score(container: HTMLElement, item: Proposal, texts: string[], editable = false) {
    const rows = texts.map((text, index) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'dispatch-step';
      row.dataset.step = String(index);
      row.dataset.ids = item.seals[index].ids.join();
      row.innerHTML = illustration(item, index) + '<span></span>';
      row.querySelector('span')!.textContent = text;
      row.onclick = () => {
        cast.read(speaker(item.lines[index]), text, item.seals[index].ids);
        if (editable) selectStep(index);
      };
      return row;
    });
    container.replaceChildren(...rows);
    if (rows.length > 1) {
      const note = document.createElement('small');
      note.textContent = 'Next step runs even after failure or a skip.';
      container.append(note);
    }
  }
  function selectStep(index: number) {
    selected = index;
    meaning
      .querySelectorAll('button')
      .forEach((row, number) => row.setAttribute('aria-pressed', String(index === number)));
    const options = (select: HTMLSelectElement, label: string, items: string[]) => {
      select.replaceChildren(...[label, ...items].map((name) => new Option(name, name)));
      select.onchange = () => {
        if (select.selectedIndex) answer(select.value);
      };
    };
    edit.hidden = false;
    leader.hidden = !/^(bran|nessa|tove)\b/i.test(clauses[index]);
    options(leader, 'Change captain', ['Bran', 'Nessa', 'Tove']);
    options(
      place,
      'Change place',
      leader.hidden ? ctx.sim.senses().seats.map((site) => site.name) : places(ctx.sim.senses()),
    );
    input.placeholder = `Amend step ${index + 1} or send as read`;
  }
  function answer(words: string, whole = false) {
    const amendment = whole ? words : amend(ctx.sim.senses(), clauses[selected], words);
    if (!amendment) return;
    clauses[selected] = amendment;
    input.value = clauses.join(', then ');
    reset();
    void act();
  }
  function choice(label: string, action: () => void) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.onclick = action;
    choices.append(control);
  }

  function follow(index: number, leader: string) {
    if (ruin !== index) {
      searching = broken = false;
      stateText = '';
    }
    ruin = index;
    expedition = leader;
  }
  function showAccount(view: ReturnType<typeof ctx.sim.senses>, read = false) {
    const site = view.relics?.sites[ruin];
    if (!site) return;
    if (searching && site.search?.side !== 'player' && !site.found) broken = true;
    if (site.search?.side === 'player') broken = false;
    searching = site.search?.side === 'player';
    const report = account(view, ruin, broken)!;
    const { bearer, finds, dropped, text } = report;
    const who = (bearer?.name || expedition || 'Chronicler') as Speaker;
    if (stateText !== text) {
      if (!read && stateText && (finds.length || broken) && !report.dropped?.pickup)
        cast.say(who, `${timeOf(view.tick)} · ${text}`, true);
      stateText = text;
      stateTime = report.date ?? view.tick;
    }
    if (!accountOpen || form.hidden) return;
    const response = `${timeOf(stateTime)} · ${text.replace(' · ', '\n')}`;
    if (meaning.textContent !== response) {
      const heading = document.createElement('small');
      const [place, ...details] = text.split(' · ');
      heading.textContent = `${timeOf(stateTime)} · ${place}`;
      meaning.replaceChildren(heading, `\n${details.join(' · ')}`);
      cut.hidden = false;
      cut.innerHTML = engraving(report, broken);
      cut.setAttribute(
        'aria-label',
        bearer
          ? `Hear the account and write to ${who}`
          : dropped
            ? 'Hear the account and write for the fallen ground'
            : 'Hear the latest account',
      );
      const draft = (words: string) => {
        choose('order');
        input.value = words;
        reset('Unsent · read it back before sending.');
      };
      cut.onclick = () => {
        cast.read(who, response);
        if (bearer) draft(`${who}, `);
        else if (dropped) draft(`Nessa’s Moths, hold where the ${treasures[dropped.id][0]} fell`);
      };
      const next =
        bearer?.name ??
        dropped?.id ??
        (!finds.length && expedition && !broken ? `Recall ${expedition}` : 'none');
      if (actions !== next) {
        actions = next;
        choices.replaceChildren();
        if (bearer) choice(`Write to ${who}`, () => cut.click());
        else if (dropped) choice('Write for this ground', () => cut.click());
        else if (next !== 'none') {
          choice(next, () => {
            draft(`${expedition}, fall back to Ardea Keep`);
            void act();
          });
          choice('Give them time', () => toggle(false));
        }
      }
      input.placeholder = bearer ? 'Who carries it?' : 'Ask again or give an order';
    }
    if (read) cast.read(who, response);
  }

  function advance() {
    root.classList.toggle('dispatch-high', ctx.mode === 'table');
    if (ctx.sim.year.winner) {
      pen.release();
      return;
    }
    const view = ctx.sim.senses();
    if (ruin >= 0) showAccount(view);
    if (
      proposal?.bindings?.some((item) => item.ground) &&
      preview(view, proposal).signature !== proposal.signature
    ) {
      input.value = clauses.join(', then ');
      cast.finishReading(true);
      reset('The trail changed. Nothing sent. Ask for a fresh account.');
    }
    const gone = [];
    for (const [id, unit] of seen)
      if (!departures.has(id) && !view.own.some((item) => item.id === id)) {
        departures.set(id, departure(view, unit));
        gone.push(id);
      }
    if (gone.length) cast.retire(gone);
    for (const unit of view.own) seen.set(unit.id, unit);
    if (dated && dated.tick !== view.tick) {
      const earlier = dated;
      dated = undefined;
      if (
        whereabouts(view, earlier.words, seen, departures)
          ?.text.split(' · ')
          .slice(1)
          .join(' · ') !== earlier.text.split(' · ').slice(1).join(' · ')
      ) {
        cast.finishReading(true);
        reset(`Superseded · ${earlier.text}`);
        choice('Ask again', () => {
          input.value = earlier.words;
          reset();
          void act();
        });
      } else dated = earlier;
    }
    inspect(view);
    if (!active) return;
    const { plan, lines, destinations, claims, receipts, seals } = active;
    const before = plan.steps.map((step) => step.status);
    const oldClaims = claims.slice();
    const paused = !!active.changed;
    const journal = ctx.sim.year.journal.length;
    execute(ctx.sim, active, view);
    const instruction = running.querySelector('p')!;
    if (active.changed) {
      released = [];
      if (!paused) {
        const { index, message } = active.changed;
        cast.say(speaker(lines[index]), message, true);
        imprint('changed', message, index);
        instruction.textContent = message;
        running.querySelector('summary')!.textContent = message.replace('\n', ' · ');
      }
      return;
    }
    const now = journal === ctx.sim.year.journal.length ? view : ctx.sim.senses();
    const summaries = lines.map((line, index) => {
      const step = plan.steps[index];
      if (!step) return line;
      const fieldOrder = step.kind === 'field' && step.ids && step.target && step.sent;
      const status = fieldOrder
        ? progress(now, step.ids!, step.target!, departures)
        : {
            running: 'Under way',
            done: 'Finished',
            waiting: 'Waiting',
            saving: 'Saving',
            retrying: 'Refused · retrying',
            failed: 'Refused',
            skipped: 'Skipped',
          }[step.status];
      if (step.reason && before[index] !== step.status)
        cast.say(
          step.captain as Speaker,
          receipts[index] ? `${receipts[index]}. Not sent. ${step.reason}` : step.reason,
          true,
        );
      if (step.kind !== 'field' && step.sent && before[index] !== step.status)
        cast.say(step.captain as Speaker, `Accepted. ${line.replace(/^We: /, '')}.`);
      if (claims[index] && claims[index] !== oldClaims[index])
        cast.say(step.captain as Speaker, `${destinations[index]} · ${claims[index]}.`);
      const ownership = claims[index] ? ` · ${claims[index]}` : '';
      const receipt = step.sent ? (step.status === 'done' ? 'Step ended' : 'Sent') : 'Unsent';
      return `${receipt} · ${status} · ${receipts[index] ? line.split('\n')[0] + '\n' + receipts[index] : line}${ownership}${step.reason ? ` — ${step.reason}` : ''}`;
    });
    if (now !== view) inspect(now);
    const log = running.querySelector('div')!;
    const summary = running.querySelector('summary')!;
    const text = summaries.join('\n');
    const live = plan.steps.findIndex(
      (step) => !['done', 'failed', 'skipped'].includes(step.status),
    );
    const current = live < 0 ? plan.steps.length - 1 : live;
    if (text !== log.dataset.text) {
      log.dataset.text = text;
      score(log, active, summaries);
      const captain = lines[current].replace(/^Then /, '').split(':')[0];
      const standing = plan.steps[current];
      const state = standing.reason
        ? 'Refused'
        : standing.sent
          ? standing.status === 'done'
            ? 'Ended'
            : 'Sent'
          : 'Waiting';
      summary.textContent = `Standing · ${state} · ${captain}${standing.kind === 'field' ? ` · ${destinations[current]}` : ''}`;
      button('[data-reuse]').hidden = !remaining(active);
    }
    running.hidden = false;
    const waiting = gates(active, now.tick);
    const next = waiting
      .map(
        ({ index, label }) => `${label.startsWith('Start') ? 'starts' : 'ends'} step ${index + 1}`,
      )
      .join(' and ');
    const cue = next ? `Your word ${next}.` : '';
    if (instruction.textContent !== cue) instruction.textContent = cue;
    const refused = plan.steps.findIndex((step) => !step.sent && step.reason);
    if (refused >= 0 && (live === refused || live < 0)) {
      const problem = plan.steps[refused];
      const remaining = problem.refused === undefined ? 0 : 30 - (now.tick - problem.refused);
      const retry =
        problem.status === 'retrying'
          ? `Refused · retrying for ${remaining}s`
          : problem.status === 'saving'
            ? 'Saving'
            : 'Refused · stopped';
      const gate = waiting.length
        ? `\nWord ends step ${refused + 1}${waiting.length > 1 ? ` and starts ${destinations[waiting[1].index]}` : ''}.`
        : '';
      imprint(
        'refused',
        `${receipts[refused] ? `${receipts[refused]}\n` : ''}${lines[refused].split('\n')[0].replace(/, (on|until) your word/, '')}\n${retry} · ${problem.reason}${gate}`,
        refused,
      );
      word.hidden = !waiting.length;
      released = [];
      return;
    }
    if (released.length) {
      const accepted = released.filter((index) => plan.steps[index].sent);
      if (accepted.length && plan.steps.length === 1) {
        imprint(
          'accepted',
          `Word given · ${accepted.map((index) => destinations[index] || `Step ${index + 1}`).join(', ')}`,
        );
      }
      if (!accepted.length && plan.steps.length === 1)
        imprint('cancelled', 'Step ended without sending an order.');
      released = [];
    }
    const watch = seals[current].watch;
    if (watch && plan.steps[current].status === 'waiting') {
      imprint('watch', `Watch · ${watch.label}\nOrder · ${lines[current].split('\n')[0]}`, current);
    } else if (
      watch &&
      receipts[current] &&
      plan.steps[current].sent &&
      ['waiting', 'retrying', 'saving'].includes(before[current])
    ) {
      const message = `${receipts[current]}.\n${summaries[current].split('\n')[0].replace(/ · \d+\sregiments?$/, '')}`;
      imprint('accepted', message, current);
      cast.say(speaker(lines[current]), message, true, seals[current].ids);
    } else if (waiting.length) {
      const labels = waiting.map((item) =>
        item.label.replace(/^(End .+) · \d+\sregiments?$/, '$1'),
      );
      if (plan.steps.length === 1)
        labels[0] = labels[0].replace(
          /^Start 1 · ([^:]+): (.+) · (\d+\sregiments?)$/,
          (_, who, order, size) =>
            `${who} · ${size} waiting\n${order[0].toUpperCase()}${order.slice(1)}`,
        );
      imprint('waiting', labels.join('\n'), waiting[0].index);
    } else if (plan.steps.length > 1) {
      const broken = plan.steps.findIndex((step) => step.sent && step.status === 'failed');
      let lead = '';
      if (broken >= 0) {
        const who = lines[broken].replace(/^Then /, '').split(':')[0];
        const evidence = seals[broken].ids.map((id) => departures.get(id));
        lead = evidence.every((line) => line?.includes(' lost the '))
          ? `${who} lost at ${destinations[broken]}.\n`
          : `${who} · ${evidence.find(Boolean) ?? 'Contact lost.'}\n`;
      }
      const step = plan.steps[current];
      const label = step.sent ? (step.status === 'done' ? 'Finished' : 'Sent') : 'Unsent';
      const rung =
        released.length === 0 &&
        before[0] === 'running' &&
        plan.steps[0].status === 'done' &&
        plan.steps[0].until.fact === 'my_word';
      imprint(
        'road',
        `${lead}${label} · ${lines[current].replace(/^Then /, '')}`,
        broken >= 0 ? broken : current,
      );
      if (rung)
        signal
          .querySelector('[data-unfold] span')!
          .insertAdjacentHTML('beforeend', illustration(active, 0));
    }
  }
  ctx.sim.onTick(
    timings
      ? () => {
          const began = performance.now();
          advance();
          const ms = performance.now() - began;
          timings.ticks++;
          timings.total += ms;
          timings.peak = Math.max(timings.peak, ms);
        }
      : advance,
  );
  inspect();
  button('[data-unfold]').onclick = () => {
    toggle(true);
    running.open = true;
  };
  word.onclick = (event) => {
    if (event.detail > 1) return;
    if (!active || word.hidden || ctx.sim.year.winner) return;
    released = gates(active, ctx.sim.year.tick).map((gate) => gate.index);
    if (!released.length) return;
    giveWord(active.plan);
    advance();
    word.blur();
  };
  function stop() {
    if (!active) return;
    stopped = remaining(active);
    sentBeforeStop = active.plan.steps
      .flatMap((item, index) => (item.sent ? [active!.destinations[index]] : []))
      .join(', ');
    cast.retireRefusal();
    active = undefined;
    released = [];
    running.hidden = true;
    if (!signal.hidden)
      imprint(
        'cancelled',
        sentBeforeStop ? `Stopped. Sent: ${sentBeforeStop}.` : 'Stopped. Nothing sent.',
      );
    reset('Plan stopped. Orders already sent still stand.');
  }
  stopSignal.onclick = button('[data-stop]').onclick = stop;
  button('[data-review]').onclick =
    button('[data-reuse]').onclick =
    button('[data-recover]').onclick =
      () => {
        if (active) stop();
        if (!stopped) return;
        signal.hidden = true;
        toggle(true);
        choose('order');
        input.value = stopped;
        reset(
          `Stopped. ${sentBeforeStop ? `Already sent: ${sentBeforeStop}.` : 'Nothing sent.'} Read the unsent steps again.`,
        );
        stopped = '';
      };
  function reset(message = '') {
    dated = undefined;
    accountOpen = false;
    actions = '';
    cut.hidden = true;
    generation++;
    reading = named = false;
    proposal = undefined;
    edit.hidden = true;
    choices.replaceChildren();
    meaning.textContent = message;
    submit.textContent = kind === 'order' ? 'Review order' : 'Review prediction';
    submit.disabled = !input.value.trim() || pen.listening();
    credit.textContent = currentStatus;
  }
  function choose(mode: RequestLine['kind']) {
    pen.release();
    clauses = [];
    asked = false;
    kind = mode;
    button('[data-orders]').setAttribute('aria-pressed', String(mode === 'order'));
    button('[data-she]').setAttribute('aria-pressed', String(mode === 'she'));
    input.placeholder = mode === 'order' ? 'Bran, take Nysa' : 'She is buying off Larisa';
    input.value = '';
    reset();
    input.focus();
  }
  function toggle(show: boolean) {
    pen.release();
    if (!show) cast.finishReading();
    if (!show && !input.value && clauses.length) input.value = clauses.join(', then ');
    input.placeholder =
      kind !== 'order'
        ? 'She’s courting Larisa'
        : active?.plan.steps.some(
              (step, index) => step.status === 'waiting' && active?.seals[index].watch,
            )
          ? 'What are you waiting for?'
          : ruin >= 0
            ? 'What did you find?'
            : 'Bran, take Nysa';
    clauses = [];
    asked = false;
    history.open = false;
    reset();
    form.hidden = !show;
    open.setAttribute('aria-expanded', String(show));
    running.open = false;
    if (show) input.focus();
    else if (root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }
  choose('order');
  open.onclick = () => toggle(!!form.hidden);
  button('[data-close]').onclick = () => toggle(false);
  button('[data-orders]').onclick = () => choose('order');
  button('[data-she]').onclick = () => choose('she');
  input.oninput = () => {
    pen.release();
    reset();
  };
  root.addEventListener(
    'click',
    (event) => {
      if (event.detail > 1 && (event.target as Element).closest('button')) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
  async function act(byHand = false) {
    if (
      reading ||
      pen.listening() ||
      submit.disabled ||
      form.hidden ||
      field.hidden ||
      ctx.sim.year.winner
    )
      return;
    if (named) {
      choose('order');
      toggle(false);
      return;
    }
    if (proposal) {
      try {
        active = confirm(ctx.sim, proposal);
      } catch (error) {
        input.value = clauses.join(', then ');
        reset((error as Error).message);
        return;
      }
      cast.retireRefusal();
      const first = proposal.bindings?.findIndex((item) => item.ground) ?? -1;
      const ground = proposal.bindings?.[first]?.ground;
      if (ground && 'site' in ground) follow(ground.site, speaker(proposal.lines[first]));
      cast.finishReading();
      clauses = [];
      stopped = '';
      asked = false;
      released = [];
      signal.hidden = true;
      advance();
      input.value = '';
      reset();
      if (!active.plan.steps.some((step) => step.reason)) toggle(false);
      else {
        running.open = true;
        input.focus();
      }
      return;
    }
    const original = input.value.trim();
    if (
      ruin >= 0 &&
      expedition &&
      /^(?:call (?:him|her|them) back|recall (?:him|her|them))[.!]?$/i.test(original)
    ) {
      choose('order');
      input.value = `${expedition}, fall back to Ardea Keep`;
      reset();
      return act();
    }
    if (ruin >= 0 && /^give (?:him|her|them) time[.!]?$/i.test(original)) {
      choose('order');
      toggle(false);
      return;
    }
    const enquiry =
      /^(?:(bran|tove|nessa)[, ]+)?(?:what (?:did you|have you) (?:find|found)|who (?:carries|has) (?:it|the .+)|what did (?:bran|nessa|tove) find|where is the .+)[?.!]?$/i.exec(
        original,
      );
    if (enquiry) {
      const view = ctx.sim.senses();
      const relics = view.relics;
      const named = captains.findIndex((leader) =>
        new RegExp(`\\b${leader.name}\\b`, 'i').test(original),
      );
      const item = relics?.items.find(
        (item) =>
          item.origin !== undefined &&
          original.toLowerCase().includes(treasures[item.id][0].toLowerCase()),
      );
      const index =
        item?.origin ??
        (named < 0 && ruin >= 0
          ? ruin
          : (relics?.sites.findIndex((site) =>
              view.own.some(
                (unit) => (named < 0 || named === unit.army) && distance(unit.goal, site) < 4,
              ),
            ) ?? -1));
      choose('order');
      if (!relics || index < 0) {
        const text = 'Which ruin? Name a captain on the road or a known find.';
        reset(text);
        cast.read('Chronicler', text);
        return;
      }
      const unit = view.own.find(
        (unit) =>
          (named < 0 || named === unit.army) && distance(unit.goal, relics.sites[index]) < 4,
      );
      follow(index, unit ? captains[unit.army].name : index === ruin ? expedition : '');
      accountOpen = true;
      credit.textContent = 'Ardea’s reports';
      showAccount(view, true);
      return;
    }
    if (/^(?:\w+,? )?what are (?:you|we) waiting for[?.!]?$/i.test(original)) {
      const index =
        active?.plan.steps.findIndex(
          (step) => !step.sent && ['waiting', 'retrying', 'saving'].includes(step.status),
        ) ?? -1;
      const line = active?.lines[index];
      const reason = active?.plan.steps[index]?.reason;
      const witnessed = active?.receipts.findIndex(Boolean) ?? -1;
      const response =
        active?.changed?.message ??
        (line
          ? `Still unsent · ${line}${reason ? ` · ${reason}` : ''}`
          : active && witnessed >= 0
            ? `${active.receipts[witnessed]}. ${active.plan.steps[witnessed].sent ? 'Sent' : 'Not sent'} · ${active.lines[witnessed].split('\n')[0]}`
            : 'No order waiting.');
      choose('order');
      reset(response);
      cast.read(line ? speaker(line) : 'Chronicler', response);
      return;
    }
    if (asked && clauses[selected]) {
      const option = replyLabels.indexOf(original.toLowerCase().replace(/[.!]$/, ''));
      if (option >= 0) return answer(replies[option], true);
      const ordinal = ['first', 'second', 'third', 'fourth'].indexOf(
        original.toLowerCase().replace(/^the |[.!]$/g, ''),
      );
      if (replies[ordinal]) return answer(replies[ordinal], true);
    }
    const report = whereabouts(ctx.sim.senses(), original, seen, departures);
    if (report || /^who saw her[?.!]?$/i.test(original)) {
      const text = report?.text ?? witness(ctx.sim.senses(), focus);
      clauses = [];
      asked = false;
      input.value = '';
      reset(valleyNames(text));
      if (report) dated = { words: original, text, tick: ctx.sim.year.tick };
      credit.textContent = 'Ardea’s reports';
      input.placeholder = 'Ask again or give an order';
      cast.read(report?.speaker ?? 'Chronicler', text, report?.ids);
      if (report?.draft)
        choice(`Write to ${report.speaker}`, () => {
          choose('order');
          input.value = report.draft!;
          reset();
        });
      input.focus();
      return;
    }
    if (clauses[selected] && original !== clauses.join(', then ')) {
      const amended = amend(ctx.sim.senses(), clauses[selected], original);
      if (amended) {
        clauses[selected] = amended;
        input.value = clauses.join(', then ');
      } else selected = 0;
    }
    const ticket = ++generation;
    const words = input.value.trim();
    const mode = /^she(?:[’']s| is)\b/i.test(words)
      ? 'she'
      : /^(bran|nessa|tove|build)\b/i.test(words)
        ? 'order'
        : kind;
    if (mode === 'order') {
      const army = captains.findIndex(({ name }) =>
        new RegExp('^' + name + '\\b', 'i').test(words),
      );
      if (army >= 0) {
        const reason = commandReason(ctx.sim.year, army);
        if (reason) return reset(`No order sent. ${reason}`);
      }
    }
    reading = submit.disabled = true;
    meaning.textContent = 'Reading your words…';
    try {
      const readingView = ctx.sim.senses();
      const answer =
        mode === 'she'
          ? await provider.read({ kind: mode, words })
          : await interpret(readingView, words, provider, byHand);
      if (ticket !== generation || form.hidden || words !== input.value.trim()) return;
      reset();
      credit.textContent = answer.trained
        ? 'local' in answer && answer.local
          ? 'Trained · written bindings'
          : 'Trained reader'
        : 'Preset phrases';
      if ('text' in answer) {
        const exact = written({ kind: 'she', words });
        const guess = exact && answer.text !== exact ? parseShe(exact) : parseShe(answer.text);
        if (exact && answer.text !== exact) credit.textContent = 'Preset phrases';
        meaning.textContent = !guess
          ? 'Try “She is buying off Larisa”.'
          : 'ask' in guess
            ? guess.ask
            : `You think Pharah is ${valleyNames(describeIntent(guess))}.`;
        named = !!guess && 'aim' in guess;
        if (named && guess && 'aim' in guess) {
          focus = ('focus' in guess && guess.focus) || '';
          submit.textContent = 'Done';
          cast.read('Chronicler', meaning.textContent);
          if (focus)
            choice('Who saw her?', () => {
              input.value = 'Who saw her?';
              reset();
              void act();
            });
        }
      } else if (answer.draft) {
        const result = preview(readingView, answer.draft);
        const latest = preview(ctx.sim.senses(), answer.draft);
        if (
          result.signature !== latest.signature ||
          result.seals.some(
            (seal, index) => !!seal.watch?.proof !== !!latest.seals[index].watch?.proof,
          )
        )
          return reset('The banner or destination changed during the reading. Read it again.');
        clauses = split(words);
        asked = false;
        if (result.empty) {
          const missing = result.seals.findIndex((seal) => seal.empty);
          const who = speaker(clauses[missing]);
          meaning.textContent = `${who} has no matching regiments. Which living banner should go?`;
          cast.read(who, meaning.textContent);
        } else {
          proposal = result;
          score(meaning, result, result.lines, true);
          selectStep(Math.min(selected, clauses.length - 1));
          cast.read(
            speaker(result.lines[selected]),
            result.lines[selected],
            result.seals[selected].ids,
          );
          const target = result.bindings?.[selected].ground;
          if (target && 'item' in target) {
            const origin = readingView.relics?.items.find(
              (item) => item.id === target.item,
            )?.origin;
            const report = origin !== undefined && account(readingView, origin);
            if (report) {
              cut.hidden = false;
              cut.innerHTML = engraving(report, false);
              cut.setAttribute('aria-label', 'Hear the ground report');
              cut.onclick = () => cast.read('Chronicler', report.text);
            }
          }
          input.value = '';
          submit.textContent = active ? 'Replace plan' : 'Send order';
        }
      } else {
        const question = answer.ask ?? 'No order sent.';
        selected = answer.index ?? 0;
        const parts = split(words);
        const who = speaker(parts[selected]);
        asked = !!answer.choices?.length;
        if (asked) {
          clauses = parts;
          input.value = '';
          input.placeholder = 'Answer by hand or hold F2';
          submit.disabled = true;
          submit.textContent = 'Read answer';
          const text = question.startsWith('Stay')
            ? `${question} Hold keeps troops there. Press lets them chase enemies. Capture isn’t guaranteed.`
            : question;
          meaning.innerHTML = miniature('', 'ink', question.includes('farm'));
          meaning.append(`${who} · ${text}`);
          replies = answer.choices!.map((item) => item.words);
          replyLabels = answer.choices!.map((item) => item.label.toLowerCase());
          for (const item of answer.choices!) choice(item.label, () => answerChoice(item.words));
          cast.read(who, text);
        } else {
          clauses = [];
          meaning.textContent = question;
          if (answer.retryWritten) choice('Read as written', () => void act(true));
          cast.read(who, question);
        }
      }
      input.focus();
    } catch (error) {
      if (ticket === generation)
        reset(error instanceof Error ? error.message : 'No reading. Try again.');
    }
  }
  function answerChoice(words: string) {
    answer(words, true);
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    void act();
  };
  window.addEventListener(
    'keydown',
    (event) => {
      if (
        field.hidden ||
        (form.hidden &&
          ctx.sim.year.household?.localStart &&
          !ctx.sim.year.household.fed.some(Boolean)) ||
        ctx.ui.querySelector('dialog[open]')
      )
        return;
      const inside = root.contains(event.target as Node);
      if (
        !form.hidden &&
        inside &&
        (asked || accountOpen) &&
        !input.value &&
        ['1', '2', '3', '4'].includes(event.key)
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat)
          (choices.children[Number(event.key) - 1] as HTMLElement | undefined)?.click();
        return;
      }
      if (inside && event.repeat && ['Enter', ' '].includes(event.key) && event.target !== input)
        event.preventDefault();
      if (
        form.hidden &&
        ['Enter', 'F2'].includes(event.key) &&
        !event.repeat &&
        !(
          event.target instanceof HTMLElement &&
          event.target.closest('button,input,textarea,summary')
        )
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        toggle(true);
        if (event.key === 'F2') void pen.hold('F2');
      } else if (!form.hidden && (inside || event.key === 'Escape')) {
        event.stopImmediatePropagation();
        if (event.isComposing) return;
        if (
          event.key === 'F2' ||
          event.key === 'Escape' ||
          (event.key === 'Enter' && event.target === input)
        ) {
          event.preventDefault();
          if (event.repeat) return;
          if (event.key === 'F2') void pen.hold('F2');
          else if (event.key === 'Escape') toggle(false);
          else void act();
        }
      }
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!form.hidden && !root.contains(event.target as Node)) toggle(false);
    },
    true,
  );
  function status(value: string, fraction?: number) {
    open.classList.toggle('dispatch-loading', fraction !== undefined);
    open.style.setProperty('--read', `${(fraction ?? 1) * 100}%`);
    currentStatus =
      fraction === undefined ? value : `Loading reader · ${Math.floor(fraction * 100)}%`;
    label.textContent = currentStatus;
    if (!meaning.textContent) credit.textContent = currentStatus;
  }
  status(currentStatus);
  return { root, status };
}

export function mount(ctx: FrontierContext, moments: Map<string, Moment>) {
  const measurements: Record<string, unknown> = {};
  const provider = localProvider(measurements);
  ctx.on('stop-voice', () => provider.voice.stop());
  if (new URLSearchParams(location.search).has('moment')) {
    const lines: { speaker: string; text: string; callback: string }[] = [];
    const speak = provider.voice.speak;
    provider.voice.speak = (speaker, text, done) => {
      const line = { speaker, text, callback: 'pending' };
      lines.push(line);
      speak(speaker, text, (result) => {
        line.callback = result ?? 'finished';
        done?.(result);
      });
    };
    measurements.lines = lines;
    const harness = (
      window as unknown as {
        __FRONTIER__: { info(): { cpuMs: number; drawCalls: number; triangles: number } };
      }
    ).__FRONTIER__;
    const info = harness.info;
    const sample = () => ({ count: 0, cpuPeak: 0, drawPeak: 0, trianglePeak: 0, over4: 0 });
    const phases = { first: sample(), warm: sample(), shadow: sample(), cached: sample() };
    measurements.phases = phases;
    let first = true;
    let light: { shadow: { needsUpdate: boolean } } | undefined;
    ctx.scene.traverse((object) => {
      if ('isDirectionalLight' in object && object.castShadow)
        light = object as unknown as typeof light;
    });
    ctx.frame(() => {
      const phase = first
        ? 'first'
        : ctx.time < 2
          ? 'warm'
          : light?.shadow.needsUpdate
            ? 'shadow'
            : 'cached';
      first = false;
      queueMicrotask(() => {
        const result = phases[phase];
        const { cpuMs, drawCalls, triangles } = info();
        result.count++;
        if (cpuMs >= 4) result.over4++;
        result.cpuPeak = Math.max(cpuMs, result.cpuPeak);
        result.drawPeak = Math.max(drawCalls, result.drawPeak);
        result.trianglePeak = Math.max(triangles, result.trianglePeak);
      });
    });
    harness.info = () => ({ ...info(), reader: measurements });
  }
  async function setup(scene: Moment, api?: Recognition) {
    await scene(ctx);
    const timing = { ticks: 0, peak: 0, total: 0 };
    measurements.desk = timing;
    const { root, status } = desk(ctx, provider, api, measurements.phases ? timing : undefined);
    const title = ctx.ui.querySelector<HTMLElement>('.fr-title')!;
    const loaded = new Promise<void>((resolve) => {
      if (title.hidden) return resolve();
      const observer = new MutationObserver(() => {
        if (!title.hidden) return;
        observer.disconnect();
        resolve(provider.load(status));
      });
      observer.observe(title, { attributeFilter: ['hidden'] });
    });
    return { root, loaded };
  }
  const scenes = new Map(moments);
  for (const name of [
    'start',
    'title',
    'descent',
    'audience',
    'bargain',
    'receipt',
    'ending',
    'victory',
    'breach',
    'withdrawal',
    'archer-born',
    'full-host',
    'split',
    'riders',
    'ford',
    'homeward',
    'river-witness',
    'river-salt',
    'river-breach',
    'river-promise',
    'river-frost',
    'last-report',
  ]) {
    const scene = moments.get(name)!;
    ctx.moment(name, async () => {
      await setup(scene);
    });
  }
  for (const [name, scene] of Object.entries(stages))
    ctx.moment(name, async () => {
      const { root, loaded } = await setup(scenes.get(scene)!, fixture(name));
      const play = stage(ctx, name, root, loaded, measurements);
      // Title probes wait for the opening, which needs the renderer running.
      if (scene === 'title') {
        measurements.openingPending = true;
        void play.finally(() => {
          measurements.openingPending = false;
        });
      } else if (name === 'm4-archers' || name === 'm4-levies' || name === 'm5-crowd') void play;
      else await play;
    });
}
