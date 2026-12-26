import { rank } from '../sim/captains';
import { distance } from '../sim/data';
import type { WarRecord } from '../sim/war-record';
import { clock, count, keeps, sides, title, type finalCouncil, type Year } from '../sim/year';

function breachLine({ text, word, favor }: WarRecord['breaches'][number]) {
  const cost = [word && `−${word} Word`, favor && `−${favor} favor`].filter(Boolean).join(', ');
  return `${text}: ${cost || 'no further loss'}.`;
}

function decisions(year: Year, { oaths, losses, breaches }: WarRecord) {
  let swing = 0;
  let turn = 'No court changed the oath lead.';
  let first = 0;
  for (const oath of oaths) {
    while (oaths[first].tick <= oath.tick - 30) first++;
    const change = oath.lead - (oaths[first - 1]?.lead ?? 0);
    if (Math.abs(change) <= swing) continue;
    swing = Math.abs(change);
    turn = `${clock(oath.tick)} · Oath margin swung ${swing} toward ${change > 0 ? 'you' : 'Veyra'} in 30s.`;
  }
  let cost = 0;
  let fight = 'No fight cost a squad.';
  const places = [
    ...year.seats,
    ...year.villages!,
    { ...keeps.player, name: 'Dawn Keep' },
    { ...keeps.enemy, name: 'Dusk Keep' },
  ];
  let start = 0;
  for (const loss of losses) {
    while (losses[start].tick < loss.tick) start++;
    const fallen = { player: 0, enemy: 0 };
    for (let next = start; next < losses.length && losses[next].tick < loss.tick + 20; next++) {
      if (distance(loss, losses[next]) <= 12) fallen[losses[next].side]++;
    }
    if (fallen.player + fallen.enemy <= cost) continue;
    cost = fallen.player + fallen.enemy;
    const near = places.reduce((best, place) =>
      distance(loss, place) < distance(loss, best) ? place : best,
    );
    const casualties = (amount: number) =>
      amount ? `${amount} ${amount === 1 ? 'squad' : 'squads'}` : 'none';
    const ours = `you lost ${casualties(fallen.player)}`;
    const theirs = `Veyra lost ${casualties(fallen.enemy)}`;
    fight = `${clock(loss.tick)} · Near ${near.name}, ${fallen.player ? `${ours} and ${theirs}` : `${theirs} and ${ours}`}.`;
  }
  const worst = [...breaches].sort(
    (left, right) => right.word + right.favor - left.word - left.favor,
  )[0];
  return [
    turn,
    fight,
    worst
      ? `${clock(worst.tick)} · ${breachLine(worst)}`
      : 'No grain promise, truce or court share was broken.',
  ];
}

export function warReport(year: Year) {
  const facts = year.facts!;
  const marks: { tick: number; kind: string; text: string }[] = [];
  for (const { tick, mark, text, side, world, caught } of year.news) {
    const kind = world ? 'world' : caught ? 'spy' : mark;
    if (!kind) continue;
    marks.push({ tick, kind, text: `${side ? title(side) + ' · ' : ''}${text}` });
  }
  for (const { tick, text } of facts.oaths) marks.push({ tick, kind: 'oath', text });
  for (const { tick, name, text, points } of facts.deeds)
    marks.push({ tick, kind: 'deed', text: `${name} · ${text} · +${points} XP` });
  for (const breach of facts.breaches)
    marks.push({ tick: breach.tick, kind: 'breach', text: breachLine(breach) });
  marks.sort((left, right) => left.tick - right.tick);
  const series = (key: 'villages' | 'strength') =>
    facts.samples.map((sample) => ({ tick: sample.tick, ...sample[key] }));
  const captains = sides.flatMap((side) =>
    year.realms[side].captains!.map((leader) => {
      const best = facts.deeds
        .filter((deed) => deed.name === leader.name)
        .sort((left, right) => right.points - left.points)[0];
      return {
        side,
        name: leader.name,
        rank: rank(leader.xp),
        trait: leader.specialty ?? leader.nature,
        loyalty: leader.loyalty,
        deed: best ? `${clock(best.tick)} · ${best.text}` : 'No deed recorded',
      };
    }),
  );
  return {
    marks,
    villages: series('villages'),
    strength: series('strength'),
    decisions: decisions(year, facts),
    captains,
  };
}

function chart(label: string, series: ReturnType<typeof warReport>['villages']) {
  const last = series.at(-1)!;
  const peak = Math.ceil(Math.max(1, ...series.flatMap((row) => [row.player, row.enemy])));
  const lines = sides.map((side) => {
    const points = series
      .map((row) => `${(row.tick * 400) / last.tick},${64 - (row[side] * 60) / peak}`)
      .join(' ');
    return `<polyline class="${side}" points="${points}" />`;
  });
  return `<figure><figcaption>${label} <span class="player">You ${Math.round(last.player)}</span> · <span class="enemy">Veyra ${Math.round(last.enemy)}</span></figcaption>
    <svg viewBox="0 0 400 68" role="img" aria-label="${label}, 0 to ${peak}, through ${clock(last.tick)}">${lines.join('')}</svg>
    <div class="chart-axis"><time>0:00</time><span>Scale: 0–${peak}</span><time>${clock(last.tick)}</time></div></figure>`;
}

function escapeText(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
}

export function inspectTimeline(container: HTMLElement) {
  const inspect = (event: Event) => {
    const mark = (event.target as Element).closest('.war-mark');
    if (mark) container.querySelector('output')!.textContent = mark.getAttribute('aria-label');
  };
  container.addEventListener('pointerover', inspect);
  container.addEventListener('focusin', inspect);
}

export function reportPage(year: Year, { cause, speeches }: ReturnType<typeof finalCouncil>) {
  const report = warReport(year);
  const lanes: number[] = [];
  const marks = report.marks.map(({ tick, kind, text }) => {
    const left = (tick * 100) / year.tick;
    let lane = lanes.findIndex((end) => left - end >= 1.1);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = left;
    const line = escapeText(`${clock(tick)} · ${text}`);
    return `<button class="war-mark ${kind}" style="left:${left}%;top:${lane * 9}px" aria-label="${line}" title="${line}"></button>`;
  });
  return `<section class="war-report"><small>The war’s chronicle · ${clock(year.tick)}</small>
    <h1>${year.winner === 'player' ? 'The crown is yours' : 'Veyra takes the crown'}</h1>
    <div>${escapeText(cause)} · Oaths: You ${count(year.seats, 'player')} · Veyra ${count(year.seats, 'enemy')}</div>
    <div class="timeline"><time>0:00</time><div style="height:${Math.max(1, lanes.length) * 9}px">${marks.join('')}</div><time>${clock(year.tick)}</time></div>
    <output>${marks.length ? 'Hover over a mark or use Tab to read the timeline.' : 'No events before the keep fell.'}</output>
    <div class="war-charts">${chart('Villages held', report.villages)}${chart('Army strength · health', report.strength)}</div>
    <div class="war-summary"><div><h3>What decided it</h3>${report.decisions.map((line) => `<p>${escapeText(line)}</p>`).join('')}</div>
    <div><h3>Captains’ fates</h3>${report.captains.map((leader) => `<div class="fate"><b class="${leader.side}">${leader.name}</b><span>${leader.rank} · ${escapeText(leader.trait)} · ${leader.loyalty}/10 loyalty</span><span>${escapeText(leader.deed)}</span></div>`).join('')}</div></div>
    <div class="first-ruler"><h2>${year.seats[0].ruler}</h2> · ${year.seats[0].name} · ${escapeText(speeches[0])}</div>
    <footer><button data-act="save">Save replay</button><button data-act="next">Hear the next ruler →</button><button data-act="title">Title screen</button></footer></section>`;
}
