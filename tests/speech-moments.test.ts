import { expect, test } from 'vitest';
import { studentFacts } from '../brain/speech/lib.mjs';
import { extractMoments } from '../brain/speech/moments.mjs';
import { SpeechMoments, userContent, type Moment } from '../src/ai/speech-moments';
import { senses } from '../src/brain';
import { trial } from '../src/brain/trials';
import { finalCouncil, newYear, recordYear, replayYear } from '../src/sim/year';

test.each([0, 1, 2, 3, 4])('recorded war %i matches the visible training prompts', (war) => {
  const recording = recordYear(trial(war).year);
  const year = replayYear(recording);
  const info = senses(year, 'player');
  const journal = recording.commands.filter((row) => row.side === 'player');
  const news = year.news.filter((item) => item.side !== 'enemy');
  const reference = extractMoments({ ...year, news, journal }, war)
    .filter(
      (moment: Moment) =>
        info.rivalKeep !== null ||
        moment.speaker !== 'veyra' ||
        !['final_council', 'keep_fell'].includes(moment.event),
    )
    .map(
      ({ speaker, event, facts }: Moment) =>
        `${speaker}\n${event}\n${JSON.stringify(studentFacts(facts))}`,
    );
  const moments = new SpeechMoments().collect({ ...info, news }, journal, finalCouncil(year));
  expect(moments.filter((entry) => entry.event === 'final_council')).toHaveLength(
    info.rivalKeep === null ? 5 : 6,
  );
  expect(moments.map(userContent)).toEqual(reference);
  expect(recordYear(year)).toEqual(recording);
});

test('live calls remember only past events and merge repeats within 90 ticks', () => {
  const year = newYear(17);
  const info = senses(year, 'player');
  const moments = new SpeechMoments();
  const gift = (tick: number) =>
    moments.collect(info, [
      { tick, command: { type: 'court', place: 'elderfen', deal: 'gift' } },
    ])[0];
  const first = gift(470);
  expect(gift(560).facts).toMatchObject({
    time: '9:20',
    season: 'Spring',
    count: 2,
    history: ['7:50 · gift_sent'],
  });
  expect(gift(651).facts).toMatchObject({
    count: 1,
    history: ['7:50 · gift_sent', '9:20 · gift_sent'],
  });
  expect(first.facts).toMatchObject({ history: [], count: 1 });
});

test('no opposing view or private news can enter prompts or history', () => {
  const year = newYear(17);
  const moments = new SpeechMoments();
  year.news.push({ tick: 0, side: 'enemy', text: 'Promise kept at Elderfen.' });
  expect(moments.collect(senses(year, 'enemy'))).toEqual([]);
  const info = senses(year, 'player');
  expect(
    moments.collect({ ...info, news: year.news }, [
      { side: 'enemy', tick: 0, command: { type: 'court', deal: 'pledge', place: 'elderfen' } },
    ]),
  ).toEqual([]);
  year.news.push({ tick: 1, side: 'player', text: 'Veyra broke a grain promise to Elderfen.' });
  const lines = moments.collect(senses(year, 'player'));
  expect(lines.map((entry) => entry.speaker)).toEqual(['elderfen', 'veyra']);
  for (const entry of lines) expect(entry.facts.history).toEqual([]);
});
