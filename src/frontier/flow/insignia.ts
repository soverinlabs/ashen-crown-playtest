const rays = Array.from({ length: 32 }, (_, index) => {
  const length = index % 8 === 0 ? 35 : index % 4 === 0 ? 29 : index % 2 === 0 ? 23 : 19;
  return `<path transform="rotate(${index * 11.25})" d="M-1.25 -16L0 -${length}L1.25 -16Z"/>`;
}).join('');

export const eclipse = `<svg viewBox="-36 -36 72 72" fill="currentColor" aria-hidden="true">${rays}
  <circle r="13.8" stroke="currentColor" fill="none" stroke-width="1.6"/>
  <path d="M-10 -7A12 12 0 0 0 10 7A13 13 0 0 1 -10 -7M-6 2L-9 -5L-3 -1L0 -8L3 -1L9 -5L6 2ZM-5 4H5V5H-5Z"/></svg>`;

const degrees = Array.from(
  { length: 144 },
  (_, index) =>
    `<path transform="rotate(${index * 2.5})" d="M0 -117v${index % 12 === 0 ? 13 : index % 3 === 0 ? 7 : 3}"/>`,
).join('');
export const orrery = `<svg class="fr-orrery" viewBox="-360 -175 720 350" aria-hidden="true" fill="none" stroke="currentColor" stroke-width=".6">
  <defs><radialGradient id="fr-limb"><stop offset=".58" stop-color="#000" stop-opacity="0"/><stop offset=".6" stop-color="#edc998" stop-opacity=".19"/><stop offset="1" stop-color="#ba8355" stop-opacity="0"/></radialGradient></defs>
  <circle r="165" fill="url(#fr-limb)" stroke="none"/>
  <g opacity=".4"><path d="M-350 0H350M0 -175V175M-303 -120L303 120M-303 120L303 -120"/>
  <ellipse rx="286" ry="74"/><ellipse rx="282" ry="71" stroke-dasharray="1 4"/>
  <circle r="126"/><circle r="154" stroke-dasharray="1 5"/><circle r="118"/>${degrees}</g>
  <g class="fr-orbit" opacity=".7"><circle r="137" stroke-width=".4"/><circle cx="-137" r="4" fill="currentColor"/>
  <circle cx="137" r="9" fill="#0c0c0c"/><path d="M137 -9a9 9 0 0 1 0 18a12 12 0 0 0 0 -18" fill="currentColor"/></g>
  <path d="M-298 0L-286 -4L-274 0L-286 4ZM274 0L286 -4L298 0L286 4Z" fill="currentColor"/>
  <circle r="98" fill="#06090d"/><circle r="94" opacity=".32"/></svg>`;

export const standard = `<svg class="fr-standard" viewBox="0 0 90 135" aria-hidden="true">
  <defs>
    <linearGradient id="fr-silk">
      <stop stop-color="#101c32"/><stop offset=".19" stop-color="#355480"/><stop offset=".46" stop-color="#18345a"/><stop offset=".77" stop-color="#2a486a"/><stop offset="1" stop-color="#101f36"/>
    </linearGradient>
    <linearGradient id="fr-rod" x2="0" y2="1"><stop stop-color="#806034"/><stop offset=".35" stop-color="#ffecae"/><stop offset="1" stop-color="#73522b"/></linearGradient>
    <pattern id="fr-stitch" width="2" height="3" patternUnits="userSpaceOnUse"><path d="M0 0L2 3" stroke="#c4d5ef" stroke-opacity=".14" stroke-width=".65"/></pattern>
    <path id="fr-tail" d="M10 9H80V122L67 108L45 132L23 108L10 122Z"/>
  </defs>
  <use href="#fr-tail" fill="url(#fr-silk)" stroke="#ad8d56"/><use href="#fr-tail" fill="url(#fr-stitch)"/>
  <path d="M14 10V112L23 102L45 126L67 102L76 112V10M17 10V104L23 98L45 121L67 98L73 104V10" fill="none" stroke="#e1c48b" stroke-width=".8"/>
  <path d="M23 19L45 30L67 19L45 26ZM23 89L45 101L67 89L45 105ZM42 110L45 106L48 110L45 115Z" fill="#dab476"/>
  <g transform="translate(45 59) scale(.85)" fill="#fff4d9">${rays}<circle r="13" fill="none" stroke="#fff4d9" stroke-width="2"/><path d="M-7 3L-10 -6L-4 -2L0 -9L4 -2L10 -6L7 3ZM-6 5H6V7H-6Z"/></g>
  <path fill="url(#fr-rod)" d="M0 7L6 3L10 5H80L84 3L90 7L84 11L80 9H10L6 11Z"/>
</svg>`;

const emblems = {
  gold: '<ellipse cx="12" cy="8" rx="8" ry="4"/><path d="M4 8v7c0 5 16 5 16 0V8M4 12c0 5 16 5 16 0M8 12v6m4 -6v7m4 -7v6M10 8l2 -1 2 1-2 1Z"/>',
  food: '<path d="M9 22L15 3M11 17Q4 16 6 10Q11 12 11 17M12 12Q6 10 9 5Q13 8 12 12M13 9Q11 4 16 1Q18 6 13 9M11 17Q14 12 19 13Q18 18 11 17M13 12Q15 7 21 7Q20 12 13 12"/>',
};
export const supplies =
  `<svg class="fr-clasp" viewBox="0 0 196 48" aria-hidden="true">
<defs><linearGradient id="fr-gilt" x2="0" y2="1"><stop stop-color="#fff1be"/><stop offset=".32" stop-color="#a37136"/><stop offset=".54" stop-color="#ffe4a5"/><stop offset="1" stop-color="#956130"/></linearGradient>
<path id="fr-brooch" d="M1 24L12 16Q22 2 39 9H81L98 4L115 9H157Q174 2 184 16L195 24L184 32Q174 46 157 39H115L98 44L81 39H39Q22 46 12 32Z"/>
<g id="fr-leaf" fill="url(#fr-gilt)"><path d="M3 24Q21 20 23 11Q23 21 13 24Q23 27 23 37Q21 28 3 24M29 10Q52 12 86 12Q52 14 29 10M29 38Q52 36 86 36Q52 34 29 38"/></g></defs>
<use href="#fr-brooch" fill="#15191c" stroke="url(#fr-gilt)" stroke-width="2"/><use href="#fr-leaf"/><use href="#fr-leaf" transform="translate(196 0) scale(-1 1)"/><path fill="url(#fr-gilt)" fill-rule="evenodd" d="M98 5L101 17L106 24L101 31L98 43L95 31L90 24L95 17ZM98 17L94 24L98 31L102 24Z"/></svg>` +
  Object.entries(emblems)
    .map(
      ([name, path]) =>
        `<span title="${name[0].toUpperCase() + name.slice(1)}"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" fill="none">${path}</svg><b data-stock="${name}"></b></span>`,
    )
    .join('');
export const filigree = `<svg viewBox="0 0 220 12" aria-hidden="true" class="fr-filigree"><path fill="currentColor" d="M0 6L86 5L99 6L86 7ZM220 6L134 5L121 6L134 7ZM94 6L100 4L104 6L100 8ZM126 6L120 4L116 6L120 8ZM105 6L110 0L115 6L110 12Z"/></svg>`;
