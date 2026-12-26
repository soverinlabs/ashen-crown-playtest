const lamps = [27, 52, 80, 105];
const bridge = `<path d="M16 54L28 51Q66 43 104 51L116 54V68H103C102 49 84 49 82 68H78C77 45 55 45 54 68H50C49 49 31 49 29 68H16Z"/>
  <path d="M18 51Q66 38 114 51M19 49Q66 36 113 49" fill="none" stroke="currentColor" stroke-width="1"/>
  <path d="M20 54Q66 41 112 54" fill="none" stroke="#431f17" stroke-width="1" stroke-dasharray="1 2"/>
  ${lamps
    .map(
      (horizontal) => `<path d="M${horizontal - 3} 53v-6l2-3v-6h2v6l2 3v6z"/>
    <path d="M${horizontal - 2} 38l2-6 2 6-2 3Z" fill="#ffdf8b"/><circle cx="${horizontal}" cy="38" r="1.4" fill="#fffbe0"/>`,
    )
    .join('')}`;

export const definitions = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <radialGradient id="wax"><stop stop-color="#a33624"/><stop offset=".76" stop-color="#602018"/><stop offset=".84" stop-color="#541810"/><stop offset=".89" stop-color="#bd5033"/><stop offset=".96" stop-color="#8b2b1b"/><stop offset="1" stop-color="#46130e"/></radialGradient>
    <linearGradient id="river" x2="0" y2="1"><stop stop-color="#141b29"/><stop offset=".56" stop-color="#234056"/><stop offset="1" stop-color="#091929"/></linearGradient>
    <clipPath id="imprint"><circle cx="66" cy="67" r="48"/></clipPath>
    <path id="rim" d="M65 5Q78 7 88 10T107 20Q109 25 117 32T124 51Q131 66 125 78T118 96Q117 105 104 113T87 121Q75 130 58 126T39 121Q19 115 18 105Q4 92 7 83Q0 62 8 51Q6 39 20 28Q29 14 43 14Q49 6 65 5Z"/>
  </defs></svg>`;
export const seal = `<svg viewBox="0 0 134 145" class="dispatch-wax" aria-hidden="true">
  <use href="#rim" fill="#48160f" y="4"/><use href="#rim" fill="url(#wax)" stroke="#be7651"/>
  <circle cx="66" cy="67" r="54" fill="none" stroke="#ffb673" stroke-dasharray=".8 3.2" stroke-width="2"/>
  <circle cx="66" cy="67" r="49" fill="none" stroke="#e18453"/>
  <g clip-path="url(#imprint)" fill="currentColor" color="#d27b46">
    <circle class="wet" cx="66" cy="67" r="48" fill="url(#river)"/>
    <g opacity=".85">${bridge}</g>
    <g class="wet" stroke="#ffd88e" stroke-linecap="round">
      ${lamps.map((horizontal, index) => `<path class="lamp" style="animation-delay:-${index * 0.42}s" stroke-dasharray="6 2 1 2 9 1" d="M${horizontal} 43l-.6-9 1-5-1-10m-2 21v-9m4 5v-5M${horizontal} 66l1-7-1-9"/>`).join('')}
      <path opacity=".55" d="M14 68h32m8-1h13m-4 2h51M32 46h9m16-11h18m15 10h15M19 60h6m51-5h21M40 72h18m7-8h8m6 7h19"/>
      <circle cx="66" cy="67" r="7" fill="#091624" stroke="#ffdfa4"/>
      <path d="M66 56v5m0 12v5M55 67h3m16 0h3"/>
    </g>
    <g class="inverted"><g transform="translate(0 134) scale(1 -1)" color="#ffda8c">${bridge}</g></g>
  </g>
  <path class="wet" d="M65 113q-3 13 1 18q5-4-1-18" fill="#152333"/>
</svg>`;

export const wordMark = `<svg viewBox="0 0 190 52" aria-hidden="true"><text x="12" y="28" textLength="163" lengthAdjust="spacingAndGlyphs">Give the word</text>
<path class="ink-thread" pathLength="1" d="M174 12Q159 36 175 27C191 19 184 49 137 41C67 31 63 49 18 38S-36 32-53 -7"/>
<path class="ink-bead" d="M175 25q-5 8 0 9t0-9"/></svg>`;

const timber = `<path d="M42 54V31H38L53 21V11L58 16L66 1L74 16L79 11V21L94 31H90V54Z" fill="#cb9154"/>
  <path d="M39 31L66 9L93 31M47 31L66 13L85 31M43 31H89M43 35H89M44 52L55 35V52L44 35M88 52L77 35V52L88 35M66 5V28M61 18L57 28M71 18L75 28" stroke="#482f27" stroke-width="2" fill="none"/>
  <path d="M57 54V41Q66 30 75 41V54" fill="#0e1a27"/><path d="M38 54H94M38 57H94M40 32H92M66 3V-6M62 -3H70" stroke="#ffe4a1" stroke-width="1.5"/>`;
const stars = `<g fill="#fff3c2">${Array.from({ length: 36 }, (_, index) => {
  const angle = index * 2.4;
  const radius = Math.sqrt(index) * 7.6;
  return `<circle cx="${66 + Math.sin(angle) * radius}" cy="${65 + Math.cos(angle) * radius}" r="${index % 5 === 0 ? 1.25 : 0.63}"/>`;
}).join('')}<path d="M64 46L67 61L83 64L67 66L64 82L62 66L48 64L62 61Z"/></g>`;
const well = `<path d="M19 46Q65 32 113 46L110 50Q65 41 22 50Z" fill="#d19754"/>
  <path d="M23 43Q65 31 110 43M20 51Q65 44 112 51M29 54H48M84 54H109M37 59H47M91 61H102M34 72H43M87 78H101M48 95H55" stroke="#ecce91" fill="none"/>
  <g transform="translate(0 103) scale(1 -1)">${timber}
    <g class="bell"><path d="M66 52V48M59 41Q60 44 60 46Q66 53 72 46L73 41L77 38H55Z" fill="#ffcb70" stroke="#ffe7a2"/><circle cx="66" cy="36" r="2" fill="#ffd794"/></g>
  </g><path d="M66 0V53" stroke="#efc376" stroke-width="1.5"/>
  ${[36, 96].map((horizontal) => `<g transform="translate(${horizontal} 52)"><path d="M0 -11V0M-4 2L0 -3L4 2L2 8H-2Z" stroke="#be7434" fill="#ffb52b"/><path class="lamp" d="M0 2V7M0 12V28M-2 12V20M3 15V24" stroke="#ffedac" stroke-width="2.5" stroke-dasharray="6 2 2 1"/></g>`).join('')}`;

const fallen = `<g stroke-linejoin="round">
  <circle cx="79" cy="45" r="16" fill="#101e29" stroke="#f7d389" stroke-width="2"/>
  <path d="M23 89L38 85L36 71L44 62L45 38L53 35L55 46L61 45L65 53L70 51L68 63L78 68L80 89L98 80L114 93V118H18Z" fill="#a4734c"/>
  <path d="M30 87L43 82L45 38L53 35L50 73L61 80L70 74L75 90L102 86L107 99L58 104Z" fill="#c59763"/>
  <path d="M52 87L54 66Q60 52 66 65L67 86ZM53 46L55 38L60 42L60 48ZM18 98L43 85L62 96L89 84L117 93V112H13" fill="#0b1d2b"/>
  <path d="M29 85L43 82L45 38L53 35L55 46L61 45L65 53L70 51M42 62H51M45 54H59M57 50V54M50 69H43M72 71L82 70M73 76H78M27 99L44 91L60 98L92 88L114 94" stroke="#ffe1a4" stroke-width="1.8" fill="none"/>
  <path d="M94 83L84 82L90 72L85 73L94 60L90 61L96 46L102 62L99 61L106 73L102 72L109 84Z" fill="#081826" stroke="#8a9e96"/></g>`;
const keep = `<path d="M39 92V62H50V47L59 36L66 23L74 37L83 49V62H94V92Z" fill="#a56f45"/>
  <g fill="#dea35e" stroke="#ffe2a3" stroke-width="1.2">${[32, 66, 100].map((left, index) => `<g transform="translate(${left} ${index === 1 ? 41 : 59})"><path d="M-13 0V-8H-8V-4H-3V-8H3V-4H8V-8H13V1L10 5V34H-10V5Z"/><path d="M-11 2H11M-10 10H10M-7 15H6M-10 23H10" stroke="#88502d"/><path d="M-4 19V11Q0 4 4 11V19Z" fill="#162332"/></g>`).join('')}</g>
  <path d="M38 89V66H94V89M20 92H112M22 97H108" fill="#9b6540" stroke="#f6cc84" stroke-width="2"/>
  <path d="M56 92V80Q66 64 76 80V92Z" fill="#0c1a29" stroke="#ffe5a4" stroke-width="2"/>`;

export function miniature(place: string, state: 'ink' | 'sent' | 'lost' | 'rung', farm = false) {
  const crossing = place.includes('Bridge');
  const scene =
    state === 'lost'
      ? `<path d="M66 0V37L60 47M66 37L69 43M66 133V94L70 87M66 95L62 89" stroke="#f3ba68" stroke-width="2" fill="none"/>${stars}`
      : crossing
        ? `<g color="#ce9355" fill="currentColor">${bridge}</g><g transform="translate(0 136) scale(1 -1)" fill="currentColor" color="#81a0a4" opacity=".52">${bridge}</g>
    <path class="rope" pathLength="1" d="${state === 'sent' ? 'M66 0V23Q66 31 29 43L29 68C30 48 48 48 50 68H54C55 45 77 45 78 68H82C83 48 103 48 103 68Q104 79 66 90V134' : 'M66 0V38Q66 50 59 38Q55 29 66 34'}" fill="none" stroke="#ffdf92" stroke-width="2.4"/>`
        : farm
          ? well
          : /^(Northern|Southern) /.test(place)
            ? fallen
            : place.endsWith('Keep')
              ? keep
              : `<g transform="translate(0 22)">${timber}<path d="M46 58H86V83H46Z" fill="#956746"/><path d="M46 59L86 82M86 59L46 82M45 80H87M42 58H90" stroke="#eabc79" stroke-width="3"/><path d="M62 50V41Q66 35 70 41V50Z" fill="#ffde89"/></g>`;
  return `<svg viewBox="0 0 138 134" aria-hidden="true" class="engraving ${state}">
    <path d="M8 66H130M66 3V131M17 17L114 114M114 17L17 114" stroke="#946d42"/>
    <circle cx="66" cy="67" r="56" fill="none" stroke="#8d5a2d" stroke-dasharray="1 3" stroke-width="3"/>
    <circle cx="66" cy="67" r="51" fill="#b48445" stroke="#4b3122" stroke-width="2"/>
    <circle cx="66" cy="67" r="48" fill="url(#river)" stroke="#ffe6a1" stroke-width="2"/>
    <g clip-path="url(#imprint)">${scene}</g>
    ${farm ? `<path fill="#202b34" d="M104 31Q116 15 125 20L110 97Q107 114 131 91Q124 113 106 114Q91 115 96 94Z"/><path d="M119 25L103 97Q101 110 115 105" fill="none" stroke="#d8a85c" stroke-width="2"/>` : ''}
    <path d="M66 3L70 11L66 18L62 11ZM66 116L70 123L66 131L62 123Z" fill="#a37438" stroke="#60432d"/>
  </svg>`;
}
