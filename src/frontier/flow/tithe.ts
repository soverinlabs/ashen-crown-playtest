import type { FrontierContext } from '../types';
import type { Intel } from './survey';
import { devices } from './muster';
import type { Troop } from '../../sim/troops';
import type { WarRecord } from '../../sim/war-record';

const repeat = (count: number, carve: (index: number) => string) =>
  Array.from({ length: count }, (_, index) => carve(index)).join('');
const rays = repeat(
  80,
  (index) =>
    `<path transform="rotate(${index * 4.5} 76 58)" d="M76 34l.8 -${index % 3 ? 18 : 36} 1 18Z"/>`,
);
const furrows = repeat(
  41,
  (index) =>
    `<path d="M${index * 7 - 66} 216 Q${index * 2 + 15} 181 76 142 Q${index * 2 + 18} 181 ${index * 7 - 63} 216Z"/>`,
);
const forest = repeat(
  27,
  (index) =>
    `<path transform="translate(${index * 6 - 3} ${131 + 11 * Math.sin(index * 0.61)}) scale(${0.45 + ((index * 13) % 17) / 24})" d="M0 -38L-6 -16L-3 -19L-9 -6L-5 -9L-11 2H11L5 -9L9 -6L3 -19L6 -16Z"/>`,
);
const tower = `<path d="M27 144L33 71H37L33 144H54L49 71H54L61 144ZM23 72L36 55L43 27L50 55L63 72L54 68L44 71L31 68ZM30 97H56V101H30ZM36 86Q40 85 39 77Q43 70 47 77Q46 85 51 86Z"/><path fill="none" stroke="currentColor" stroke-width="2" d="M32 100L56 130M54 101L31 130M43 49V18L58 21L48 24L57 26L43 27"/>`;
const castle = `<path d="M11 145V111L8 109V102H14V106H20V102H25V106H30V102H34V109L31 111V119H41V95L35 96L49 72L61 96L56 95V111H67V98L62 99L76 80L90 99L85 98V111H97V95L91 96L103 72L117 96L111 95V119H121V111L118 109V102H123V106H128V102H134V106H139V102H144V109L141 111V145Z"/>
<g fill="#d2a769"><path d="M14 112H21V137H14ZM42 96H48V132H42ZM39 94L49 76L46 93ZM70 99H76V111H70ZM65 98L76 83L73 97ZM94 94L103 76L101 93ZM98 96H104V132H98ZM122 112H129V137H122Z"/>
${repeat(4, (index) => `<path d="M${30 + index * 29} 122v5h3v-5zM${25 + index * 29} 129v5h3v-5z"/>`)}
<path d="M61 144V124Q76 99 91 124V144H88V125Q76 104 64 125V144ZM69 144V128Q76 112 83 128V144Z"/></g>
<path fill="none" stroke="#392a1b" d="M45 101v7M101 101v7M17 114v6M125 114v6M49 73V56l-16 4 8 2-8 5 16-3M103 73V56l16 4-8 2 8 5-16-3"/>
<path stroke="#e2ba79" fill="none" d="M8 110H33M118 110H144M37 95H60M92 95H115M56 112H96M50 117H66M86 117H102"/>`;
const road = `<path d="M69 143L37 210H122L83 143Z" fill="#e6be7b"/>${repeat(13, (index) => `<path d="M${69 - index * 2.4} ${145 + index * index * 0.43}h${12 + index * 5}l-6 1.1Z"/>`)}<path d="M68 143L17 210H31ZM84 143L127 210H144Z"/>`;
const cart = `<g stroke="#221e17" stroke-width="2" fill="#e1bd7b"><path d="M78 170l-25 -8M84 172H120L128 153H75Z"/>${[86, 114].map((left) => `<circle cx="${left}" cy="175" r="10"/><path d="M${left} 165v20m-10 -10h20m-17 -7l14 14m-14 0l14 -14"/>`).join('')}<path d="M76 158H125M78 163H123M80 168H121M84 154L89 168M113 154L110 168"/></g>`;
const grain = `<circle cx="36" cy="173" r="20" fill="#281f12" stroke="#f6d798"/><g transform="translate(36 173)" fill="#f6d798">${[-32, 0, 32].map((angle) => `<path transform="rotate(${angle} 0 8)" d="M-1 14V-10H1V14M0-7Q-5-9 0-16Q5-9 0-7M0-1Q-6-4-5-9Q0-7 0-1Q6-4 5-9Q0-7 0-1M0 5Q-6 2-5-3Q0-1 0 5Q6 2 5-3Q0-1 0 5"/>`).join('')}</g>`;
const pines = repeat(
  5,
  (index) =>
    `<path transform="translate(${index * 25 + 22} 148) scale(${0.46 + (index % 3) * 0.24})" d="M-3 3V-36L-23-28L-12-54L-19-49L-8-81L-13-76L0-132L13-76L8-81L19-49L12-54L23-28L3-36V3Z"/>`,
);
const quarry = `<path d="M0 129L27 93L37 91L58 67L65 80L83 91L101 74L120 92L152 116V150H0Z"/><path fill="#dbb26e" d="M0 129L27 93L37 91L58 67L31 117L27 105ZM58 67L63 86L81 92L76 103L62 94L51 111ZM101 74L120 92L110 86L122 107L99 88L87 110Z"/>`;

export function woodcut(kind: string, troop?: Troop) {
  return `<svg class="fr-print" viewBox="0 0 152 210" aria-hidden="true" fill="currentColor">
  <path opacity=".3" d="M0 0H152V210H0Z" fill="#ffdf99"/><g opacity=".39">${rays}</g>
  <circle cx="76" cy="58" r="23" fill="none" stroke="currentColor"/><circle cx="76" cy="58" r="20"/>
  ${troop ? `<path fill="#ffe0a0" fill-rule="evenodd" transform="translate(76 58) scale(1.4)" d="${devices[troop]}"/>` : '<path fill="#ffe1a7" d="M57 59Q76 92 95 59Q76 85 57 59"/>'}
  <path opacity=".45" d="M0 106L14 94L32 107L64 88L85 106L124 85L152 102V151H0Z"/>
  <g opacity=".77">${forest}</g><path d="M0 129Q56 140 152 124V145H0Z"/>
  <g opacity=".67">${furrows}</g>${kind === 'keep' ? castle + road : kind === 'wood' ? pines : kind === 'quarry' ? quarry : tower}
  <path d="M0 154Q53 129 152 146Q77 134 0 149ZM0 161Q66 133 152 147Q76 138 0 157Z"/>
  ${kind === 'keep' ? '' : cart}${kind === 'farm' ? grain : ''}<path fill="none" stroke="currentColor" d="M4 205V5H148V205ZM8 205V78A68 68 0 0 1 144 78V205"/>
  </svg>`;
}

export function farmCredit(info: Intel, income: WarRecord['income']) {
  const amount = income.reduce(
    (sum, row) => (row.tick === info.tick && row.source === 'farm' ? sum + row.amount : sum),
    0,
  );
  if (amount <= 0) return;
  const farms = info.villages!.filter(
    (site) => site.kind === 'farm' && site.owner === 'player' && site.burnedUntil < info.tick,
  );
  if (!farms.length) return;
  const single = farms.length === 1 ? farms[0] : undefined;
  return {
    farm: single?.id ?? '',
    text: `${single?.name ?? 'Ardea’s farms'}  +${Number(amount.toFixed(3))} food`,
  };
}

export function tithe(ctx: FrontierContext, field: HTMLElement) {
  let first = true;
  let start = -Infinity;
  let paidAt = -Infinity;
  let text = '';
  let farm = '';
  let last = ctx.sim.year.facts?.income.length ?? 0;
  function witness(info: Intel) {
    const income = ctx.sim.year.facts?.income;
    if (!first || !income || last === income.length) return;
    const payment = farmCredit(info, income.slice(last));
    last = income.length;
    if (!payment) return;
    first = false;
    farm = payment.farm;
    text = payment.text;
    start = ctx.time;
    paidAt = info.tick;
  }
  const active = () => ctx.time - start < 8 && ctx.sim.year.tick - paidAt < 8;
  function draw(pen: CanvasRenderingContext2D) {
    const age = ctx.time - start;
    if (!active()) return;
    const plate =
      farm &&
      field
        .querySelector<SVGElement>(`.fr-deed[data-site="${farm}"]:not([hidden]) .fr-print`)
        ?.getBoundingClientRect();
    const rect = plate && plate.width ? plate : null;
    const edge = field.querySelector('.fr-edge')!.getBoundingClientRect();
    const origin = rect ? rect.left + rect.width * 0.66 : edge.left + edge.width / 2;
    const map = field.querySelector('.fr-survey')!.getBoundingClientRect();
    const printOnMap = !rect && map.width > 0 && !field.classList.contains('fr-unfolded');
    const foot = rect ? rect.top + rect.height * 0.73 : printOnMap ? map.bottom - 6 : edge.top - 10;
    const height = Math.min(foot - 64, rect ? 335 : printOnMap ? map.height * 0.68 : 135);
    const grow = Math.sin((Math.min(1, age / 2.1) * Math.PI) / 2);
    pen.save();
    pen.translate(origin, foot);
    pen.globalAlpha = Math.min(1, 8 - age);
    if (rect) {
      const halo = pen.createRadialGradient(0, -height * 0.8, 0, 0, -height * 0.8, 125);
      halo.addColorStop(0, '#ffe1a085');
      halo.addColorStop(1, '#f5bf7100');
      pen.fillStyle = halo;
      pen.globalAlpha *= Math.min(grow, Math.max(0, 6.4 - age));
      pen.fillRect(-125, -height * 0.8 - 125, 250, 250);
      pen.globalAlpha = Math.min(1, 8 - age);
    }
    pen.lineWidth = 0.9;
    pen.fillStyle = '#100f0c';
    for (let stalk = 0; stalk < 11; stalk++) {
      const lean = (stalk - 5) / 5;
      const fold = Math.max(0, Math.min(1, (age - 4.3 - stalk * 0.14) / 1.3));
      if (fold === 1) continue;
      const rise =
        height *
        grow *
        (1 - 0.26 * Math.abs(lean) + 0.05 * Math.sin(stalk * 9)) *
        (1 - fold * fold);
      const drift = Math.sin(age * 1.9 + stalk * 0.45) * 7;
      const across = (lean * height * 0.29 + drift) * grow * (1 - fold);
      const end = fold * fold * (rect ? -rect.width * 0.423 : edge.width * 0.22);
      const down = fold * fold * (rect ? rect.height * 0.094 : 0);
      pen.beginPath();
      pen.moveTo(end, down);
      pen.bezierCurveTo(
        end + drift,
        -rise * 0.45 + down,
        across * 0.56 + end,
        -rise * 0.63 + down,
        across + end,
        down - rise,
      );
      pen.strokeStyle = '#ffdf9a90';
      pen.lineWidth = 2.4;
      pen.stroke();
      pen.strokeStyle = '#14110b';
      pen.lineWidth = 1.2;
      pen.stroke();
      for (let seed = 0; seed < 10; seed++) {
        const side = seed % 2 ? 1 : -1;
        const lift = Math.sin(age * 1.7 + seed + stalk) * Math.max(0, 1 - Math.abs(age - 4) / 2);
        const left = end + across * (1 - seed * 0.017) + side * (4 + lift * 8);
        const top = down - rise + seed * rise * 0.017 - lift * 13;
        pen.beginPath();
        pen.ellipse(
          left,
          top,
          rect ? 2.55 : 1.4,
          (rect ? 6.5 : 3.8) * grow * (1 - fold),
          side * 0.62 + lean * 0.5,
          0,
          Math.PI * 2,
        );
        pen.fill();
        pen.strokeStyle = '#f7d48c';
        pen.lineWidth = 0.48;
        pen.stroke();
      }
    }
    pen.textAlign = 'center';
    pen.font = 'italic 21px Baskerville, Georgia, serif';
    pen.shadowColor = '#140e06';
    pen.shadowBlur = 5;
    pen.fillStyle = '#fff2c9';
    pen.strokeStyle = '#251907';
    pen.lineWidth = 2;
    pen.strokeText(text, 0, -height - 27);
    pen.fillText(text, 0, -height - 27);
    pen.restore();
  }
  return {
    witness,
    active,
    draw,
    resume() {
      const income = ctx.sim.year.facts?.income ?? [];
      last = income.length;
      first = !income.some((row) => row.source === 'farm' && row.amount > 0);
    },
  };
}
