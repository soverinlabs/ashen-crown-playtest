import { speechClient } from '../ai/speech';
import { SpeechMoments, type Council, type Moment, type Notice } from '../ai/speech-moments';
import type { Senses } from '../brain';
import { captains, stand, type Seat, type YearOrder } from '../sim/year';
import { attributed, type DemoAudio } from './demo-audio';
import type { VoiceLine } from '../ai/voice';
import { effigy } from './year-faces';

function tagged(node: HTMLElement, line: string, reason?: string) {
  const tag = document.createElement('small');
  tag.className = 'spoken';
  tag.textContent = 'spoken';
  node.replaceChildren(tag, ' ', line);
  if (!reason) return;
  // At the crowning the written line is the ruler's real reason, so it stays under the spoken one.
  const why = document.createElement('small');
  why.className = 'reason';
  why.textContent = reason;
  node.append(why);
}

export function yearSpeech(root: HTMLElement, render: () => void, audio?: DemoAudio) {
  const ask = speechClient();
  const hint = root.querySelector<HTMLElement>('#year-hint')!;
  let moments = new SpeechMoments();
  let recent: Moment[] = [];
  let active: Moment | undefined;
  let answer: string | undefined;
  let witness: HTMLElement | null = null;
  let lastCourt = '';
  let crowned = false;

  function deliver(
    moment: Moment,
    written: VoiceLine | undefined,
    current: () => boolean,
    show: (line: string) => void,
  ) {
    const start = performance.now();
    void ask(moment).then((line) => {
      if (!current()) return;
      if (!line) return audio?.say(written);
      const modelMs = performance.now() - start;
      show(line);
      audio?.say({ speaker: moment.speaker, text: line, modelMs });
    });
  }

  function observe(before: Senses, info: Senses, order?: YearOrder, council?: Council) {
    if (before.winner && !info.winner) {
      moments = new SpeechMoments();
      active = answer = undefined;
      witness = null;
      lastCourt = '';
      crowned = false;
    }
    if (info.winner) active = answer = undefined;
    const prior = [...before.news];
    const news = info.news.filter((item) => {
      const index = prior.findIndex(
        (old) => old.tick === item.tick && old.text === item.text && old.side === item.side,
      );
      if (index < 0) return true;
      prior.splice(index, 1);
      return false;
    });
    const retreat = order?.type === 'field' && order.stance === 'back';
    const eligible =
      !retreat ||
      (!info.trained && info.own.some((unit) => unit.army === 2 && order.ids.includes(unit.id)));
    const orders = order && eligible ? [{ tick: info.tick, command: order }] : [];
    recent = moments.collect({ ...info, news }, orders, council);
  }

  function say(info: Senses, source?: Notice | YearOrder, text = '') {
    active = answer = undefined;
    if (info.winner) return;
    let written = attributed(text);
    if (!source) return audio?.say(written);
    let moment = recent.find((entry) => entry.source === source);
    if ('type' in source && source.type === 'court') {
      moment ??= recent.find((entry) => entry.speaker === source.place);
      const seat = info.seats.find((site) => site.id === source.place);
      if (seat && moment) written ??= { speaker: seat.id, text };
    }
    if (!moment) return audio?.say(written);
    active = moment;
    deliver(
      moment,
      written,
      () => active === moment && root.isConnected,
      (line) => {
        answer = line;
        render();
      },
    );
  }

  function audience(seat?: Seat) {
    if (!audio) return;
    const text = seat ? stand(seat) : '';
    const key = seat ? `${seat.id}:${text}` : '';
    if (seat && lastCourt !== key && active?.speaker !== seat.id)
      audio.say({ speaker: seat.id, text });
    lastCourt = key;
  }

  function paint(info: Senses, showing: boolean) {
    if (!showing) active = answer = undefined;
    if (!answer || !active) return;
    const { speaker } = active;
    const court = info.seats.findIndex((seat) => seat.id === speaker);
    const captain = captains.findIndex((person) => person.name.toLowerCase() === speaker);
    const portrait = court >= 0 ? court : speaker === 'veyra' ? 5 : 6 + captain;
    const name = info.seats[court]?.ruler ?? captains[captain]?.name ?? 'Queen Veyra';
    hint.innerHTML = effigy(portrait);
    const text = document.createElement('span');
    tagged(text, `${name}: ${answer}`);
    hint.append(text);
  }

  function rival(node: HTMLElement, text: string) {
    const written = { speaker: 'veyra', text } as const;
    const moment = recent.find((entry) => entry.speaker === 'veyra');
    if (!moment || moment === active) return audio?.say(written);
    deliver(
      moment,
      written,
      () => node.isConnected && !witness,
      (line) => tagged(node, `Queen Veyra: ${line}`),
    );
  }

  function crown(info: Senses, stage: number) {
    if (stage >= info.seats.length) {
      if (!crowned) {
        crowned = true;
        audio?.clear();
        audio?.say({
          speaker: 'narrator',
          text: root.querySelector('#thaw h1')?.textContent ?? '',
        });
      }
      return;
    }
    const paragraph = root.querySelector<HTMLElement>('#thaw .witness p');
    if (!paragraph || paragraph === witness) return;
    witness = paragraph;
    audio?.clear();
    const written = { speaker: info.seats[stage].id, text: paragraph.textContent ?? '' };
    const moment = recent.find(
      (entry) => entry.event === 'final_council' && entry.speaker === info.seats[stage]?.id,
    );
    if (!moment) return audio?.say(written);
    deliver(
      moment,
      written,
      () => paragraph.isConnected,
      (line) => tagged(paragraph, line, written.text),
    );
  }

  return {
    observe,
    say,
    paint,
    rival,
    crown,
    audience,
    court: (id: string) => (active?.speaker === id ? answer : undefined),
  };
}
