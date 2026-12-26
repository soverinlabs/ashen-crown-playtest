import type { account } from './relic';

const pines = Array.from({ length: 24 }, (_, index) => {
  const scale = 0.24 + ((index * 17) % 13) * 0.044;
  return `<use href="#fir-cut" transform="translate(${index * 19} ${7 + 11 * Math.sin(index * 1.4)}) scale(${scale})"/>`;
}).join('');
const sparks = Array.from(
  { length: 78 },
  (_, index) =>
    `<circle cx="${(index * 193) % 446}" cy="${(index * 61) % 129}" r="${index % 8 === 0 ? 1 : 0.48}"/>`,
).join('');

export function engraving(report: NonNullable<ReturnType<typeof account>>, broken: boolean) {
  const { finds, search, bearer, dropped } = report;
  const eclipse =
    bearer && finds.some((item) => item.id === 'dusk' && item.holder?.side === 'player');
  const amount = bearer || dropped ? 1 : (search?.progress ?? 0) / 20;
  const name = bearer?.name;
  const fingers = [0, 1, 2, 3]
    .map(
      (
        index,
      ) => `<g transform="translate(${258 + index * 11} ${61 + index * 3}) rotate(${index * 7 - 17 - amount * (58 + index * 5)})">
    <path d="M-9 0L-7 19L-17 33L-32 36L-35 32L-24 23L-21 8L-17 -2Z" fill="#243038" stroke="#ddba78"/>
    <path d="M-9 1L-10 17L-20 28L-32 34L-23 23L-21 8L-17 -2Z" fill="url(#rock-cut)"/><path d="M-18 9L-12 11M-22 24L-17 26M-13 1L-17 16" stroke="#ebd19b" fill="none"/>
  </g>`,
    )
    .join('');
  return `<svg viewBox="0 0 448 142" aria-hidden="true" class="burial ${broken ? 'broken' : ''}">
    <defs>
      <radialGradient id="dawn-cut" cx="54%" cy="51%" r="57%"><stop stop-color="#fff4c1"/><stop offset=".18" stop-color="#eab16a"/><stop offset=".39" stop-color="#697378"/><stop offset=".69" stop-color="#253947"/><stop offset="1" stop-color="#091523"/></radialGradient>
      <linearGradient id="rock-cut" x2=".27" y2="1"><stop stop-color="#172431"/><stop offset=".48" stop-color="#495558"/><stop offset=".82" stop-color="#ad9065"/><stop offset="1" stop-color="#f9dca1"/></linearGradient>
      <pattern id="cut-lines" width="3.5" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(31)"><path stroke="#070f1a" stroke-width="1.1" d="M1 0V6"/></pattern>
      <clipPath id="grave-cut"><path d="M1 11L26 9L37 5L118 9L177 4L248 8L305 5L413 9L446 6L440 24L446 55L442 75L447 126L401 128L350 134L312 130L230 137L190 133L125 137L93 131L7 135L10 112L4 108L7 73L2 48L6 28Z"/></clipPath>
      <path id="fir-cut" d="M0 -9L3 1L7 5L2 4L5 10L10 14L4 13L11 22L5 20L9 30L4 26L6 36L2 33L0 49L-4 32L-7 35L-4 24L-10 28L-4 16L-10 18L-5 8L-8 8L-2 2Z"/>
    </defs>
    <path d="M0 9L172 2L293 6L448 4M3 138L163 135L226 140L447 130" fill="none" stroke="#77532a"/>
    <g clip-path="url(#grave-cut)">
      <path fill="url(#dawn-cut)" d="M0 0H448V142H0Z"/>
      <g fill="#ffebbc" class="cinders">${sparks}</g>
      <g fill="none" stroke="#fee4ae" opacity=".55"><circle cx="241" cy="74" r="44" stroke-dasharray="1 4"/><circle cx="241" cy="74" r="55" stroke-width=".65"/><path d="M155 75H343M241 0V142M211 105L273 43"/></g>
      <path fill="#182633" opacity=".75" d="M0 115L68 89L117 119L164 99L182 110L199 104L235 123L270 110L308 115L343 89L386 98L448 69V142H0Z"/>
      <g stroke="#e5c183" stroke-width=".7" fill="none"><path d="M166 96L182 110L198 104L220 117M274 110L309 115L343 89L354 93M398 90L420 83L449 67M318 49H372M324 52H350M372 56H395M344 108H407M326 111H375"/><path d="M329 79L365 43L401 79L365 115Z" opacity=".36"/></g>
      <path fill="#0e1d27" d="M0 6H448V44L423 54L389 38L353 47L313 25L276 34L234 18L193 28L130 19L64 37L0 22Z"/>
      <g fill="#101c26">${pines}</g>
      <g stroke="#0c1821" stroke-linejoin="round">
        <path fill="url(#rock-cut)" d="M-15 12L40 -8L114 1L159 23L168 46L144 70L110 78L72 50L58 27L31 28L56 64L49 83L8 106L-6 89L23 61L-9 33Z"/>
        <path fill="#17242f" d="M0 14L35 7L68 18L93 43L135 61L122 72L74 59L56 33L38 30L61 64L44 79L16 87L37 64L9 36Z"/>
        <path fill="url(#cut-lines)" d="M0 0H111L172 52L114 73L68 41L49 72L0 99Z"/>
        <path fill="url(#rock-cut)" d="M96 36L136 30L162 37L205 22L231 35L263 27L288 42L297 57L289 81L267 88L237 80L221 56L166 64L139 58L111 63Z"/>
        <path fill="#12222d" d="M131 44L161 49L216 31L234 42L252 36L271 46L244 47L226 55L202 51L152 62Z"/>
        <path d="M167 35L178 58L198 57L189 28ZM207 26L219 55L226 52L215 28Z" fill="url(#cut-lines)" stroke="#c9ad77"/>
        <path fill="url(#rock-cut)" d="M99 48L115 60L146 55L159 65L161 76L170 82L158 87L157 98L141 105L109 95L91 70Z"/>
        <path fill="#14212a" d="M89 58L101 49L124 73L129 91L150 103L111 97L105 86L83 75L96 74L78 64Z"/>
        <path fill="#202e36" d="M145 91L154 84L158 90ZM153 72L161 74L153 76L139 72Z"/>
        <path fill="#c9a56a" d="M100 90L155 102L164 125L146 110L139 130L134 119L136 102L131 105L126 115L112 125L115 104L96 112Z"/>
        <path fill="none" stroke="#ffe3a0" stroke-width="1.2" d="M101 90L112 100L116 94L127 103L133 98L144 106L150 102M137 88L150 92L156 89M132 86L141 92M127 77L131 85M93 53L106 56L111 64M27 45L44 69L26 79M27 29L54 17L71 26L89 48M78 12L89 22L94 18L103 31L135 33"/>
        <path fill="none" stroke="#f6d592" d="M92 85L156 98M104 95L155 105M107 60L118 82L138 97M99 63L114 88M83 62L106 75M131 56L138 69L151 69M144 81L136 86L154 94M167 43L193 36M63 18L82 34M35 69L15 93"/>
      </g>
      <g fill="#112029">${[168, 180, 192, 205, 213].map((left, index) => `<use href="#fir-cut" transform="translate(${left} 60) scale(${[0.4, 0.85, 0.62, 0.96, 0.5][index]})"/>`).join('')}</g>
      <circle cx="246" cy="71" r="${3 + amount * 22}" fill="#fff1bd" opacity=".82"/>
      ${eclipse ? '<circle cx="246" cy="71" r="20" fill="#091421" stroke="#fff6ca" stroke-width="2"/><circle cx="246" cy="71" r="29" fill="none" stroke="#ffedb0" stroke-dasharray="1 3" stroke-width="4"/>' : ''}
      ${fingers}
      <path fill="url(#rock-cut)" stroke="#1b2527" d="M219 47L212 64L219 79L230 85L${240 - amount * 15} ${77 + amount * 12}L230 67L232 56Z"/>
      <path fill="#0a1620" d="M0 119L43 115L85 128L163 133L198 126L232 135L296 112L342 121L400 112L448 108V142H0Z"/>
      <g fill="#0a1620" transform="translate(0 139) scale(1 -.36)">${pines}</g>
      ${name ? `<g fill="#ffdf9e" font-family="var(--serif)" font-size="35" font-style="italic"><text x="${name === 'Bran' ? 353 : 315}" y="95">${name === 'Bran' ? 'ran' : name}</text>${name === 'Bran' ? '<path fill="none" stroke="#ffe3a2" stroke-width="2.5" d="M337 72Q366 68 340 82Q364 91 332 95"/>' : ''}</g>` : ''}
      ${dropped || name === 'Bran' ? `<path class="sliver ${dropped ? 'earth' : eclipse ? 'ink' : 'still'}" fill="#ffe19a" stroke="#fff5cf" d="M0 0L5 -3L2 9L-5 23L-4 13Z"/>` : ''}
      <path d="M4 15H444M4 128H444" stroke="#c89b57" stroke-width=".55" opacity=".7"/>
    </g>
  </svg>`;
}
