const people = [
  {
    coat: '#a84c37',
    hair: '#d6c3a0',
    skin: '#bd8051',
    width: 22,
    shoulders: 47,
    cut: 'M26 61L24 31Q47 8 75 32L72 62L64 40L35 38Z',
    beard: 'M29 55L43 66H57L71 54L67 79L51 92L33 78Z',
  },
  {
    coat: '#398273',
    hair: '#302331',
    skin: '#aa6343',
    width: 16,
    shoulders: 37,
    cut: 'M19 97Q18 20 47 21Q84 13 79 96L63 76L66 43L55 33L32 51L35 74Z',
  },
  {
    coat: '#437fb3',
    hair: '#efad58',
    skin: '#f1b582',
    width: 18,
    shoulders: 41,
    cut: 'M21 74L27 29L57 19L78 39L76 88L66 65L67 46L40 34L30 54L33 80Z',
  },
  {
    coat: '#a9773d',
    hair: '#412b26',
    skin: '#8d5038',
    width: 21,
    shoulders: 48,
    cut: 'M26 52L24 34L36 23L68 26L76 41L69 55L62 38L34 40Z',
    beard: 'M29 56L42 68H59L71 55L66 73L54 83L38 77Z',
  },
  {
    coat: '#805999',
    hair: '#eee3ce',
    skin: '#c18a64',
    width: 17,
    shoulders: 38,
    cut: 'M23 90L20 45Q25 12 50 19Q83 12 80 65L72 92L62 76L67 48L50 32L33 48L37 76Z',
  },
  {
    coat: '#982f45',
    hair: '#191c2a',
    skin: '#d08c6d',
    width: 18,
    shoulders: 44,
    cut: 'M13 89L26 26L53 14L75 35L88 91L63 75L68 40L39 35L33 64L37 81Z',
  },
  {
    coat: '#357988',
    hair: '#ac4c23',
    skin: '#e1a277',
    width: 21,
    shoulders: 48,
    cut: 'M26 49L21 27L34 30L33 13L48 23L59 9L62 24L78 25L70 52L63 38L32 41Z',
    beard: 'M29 57L43 65H57L70 58L64 79L47 86L33 75Z',
  },
  {
    coat: '#35715c',
    hair: '#3a2520',
    skin: '#96583c',
    width: 17,
    shoulders: 38,
    cut: 'M19 89L24 39Q43 2 72 32L81 97L64 76L68 39L37 47L35 77Z',
  },
  {
    coat: '#49638a',
    hair: '#e6c998',
    skin: '#efb991',
    width: 19,
    shoulders: 45,
    cut: 'M22 80L22 44Q23 20 46 19Q79 12 77 49L81 94L66 77L66 37L48 44L38 39L30 59L33 78Z',
  },
];

const regalia = [
  'M28 37L24 16L34 22L40 13L50 20L60 13L66 22L76 16L72 37Z',
  'M30 37L25 22L39 28L50 11L61 28L75 22L70 37Q50 32 30 37Z',
  'M30 37L25 12L42 26L50 5L58 26L75 12L70 37Z',
  'M27 36L24 21H35V27H43V17H57V27H65V21H76L73 36Z',
  'M29 37Q17 24 30 10Q31 26 43 26L50 14L57 26Q69 26 70 10Q83 24 71 37Z',
  'M30 37L17 5L39 23L50 1L61 23L83 5L70 37L50 42Z',
];

export function effigy(index: number, mood = 0) {
  const { coat, hair, skin, width, shoulders, cut, beard } = people[index];
  const expression = Math.sign(mood);
  const metal = index === 5 ? '#f6aa75' : '#efcd86';
  const brow = (index === 3 || index === 5 ? 48 : 46) - expression * 3;
  const gaze = [41, 39, 41, 40, 40, 42, 40, 39, 42][index];
  const eyes = [
    '#483325',
    '#20634f',
    '#295979',
    '#231e25',
    '#685171',
    '#6f2830',
    '#334955',
    '#423221',
    '#276b74',
  ][index];
  const jaw = index === 0 || index === 3 || index === 6 ? 14 : 9;
  return `<svg viewBox="0 0 100 128" aria-hidden="true" class="effigy">
    <circle cx="50" cy="53" r="45" fill="#12282f" stroke="${metal}"/>
    <circle cx="50" cy="53" r="40" fill="${coat}" stroke="#fce0a3" stroke-opacity="0.42" stroke-width="4" stroke-dasharray="1 4"/>
    ${index === 4 || index === 7 ? `<circle cx="66" cy="23" r="17" fill="${hair}"/>` : ''}
    <path fill="${coat}" stroke="${metal}" d="M${50 - shoulders} 124L${55 - shoulders} 94L38 78H62L${45 + shoulders} 94L${50 + shoulders} 124Z"/>
    <path fill="#142432" d="M14 79L50 96L86 79L68 124H32Z"/>
    <path fill="#ffffff" opacity="0.13" d="M${50 - shoulders} 124L${55 - shoulders} 94L31 89L15 124Z"/>
    <path fill="#130f23" opacity="0.31" d="M${50 + shoulders} 124L${45 + shoulders} 94L69 89L85 124Z"/>
    <path fill="${skin}" d="M43 71H57L61 85L50 96L39 85Z"/>
    <path fill="${skin}" d="M${50 - width} 34H${50 + width}V58L${50 + jaw} 72L50 79L${50 - jaw} 72L${50 - width} 58Z"/>
    <path fill="#532334" opacity="0.29" d="M51 32H${50 + width}V58L${50 + jaw} 72L50 79V62L56 60L51 50Z"/>
    <path fill="${hair}" d="${cut}"/>${beard ? `<path fill="${hair}" d="${beard}"/>` : ''}
    ${index < 6 ? `<path fill="${metal}" stroke="#653f29" d="${regalia[index]}"/><path fill="#825025" d="M29 31L50 34L71 31L70 36L50 38L30 36Z"/><path fill="${coat}" stroke="#ffefbc" d="M45 30L50 21L55 30L50 36Z"/>` : ''}
    ${index === 1 || index === 4 || index === 5 ? `<path d="M29 57V66L26 71L29 75L32 71L29 66M71 57V66L68 71L71 75L74 71L71 66" stroke="${metal}" fill="${coat}"/>` : ''}
    ${index === 6 || index === 8 ? `<path d="M6 108L9 92L22 88L30 100L21 115Z M94 108L91 92L78 88L70 100L79 115Z" fill="#637681" stroke="${metal}" stroke-width="2"/>` : ''}
    ${[false, true]
      .map(
        (flip) => `<g transform="${flip ? 'translate(100 0) scale(-1 1)' : ''}">
      <path d="M34 45L46 ${brow}" stroke="#3e2926" stroke-width="2.6"/>
      <path d="M34 51Q39 ${index === 4 || index === 0 ? 47 : 44} 46 51Q41 57 34 51" fill="#fff0cb" stroke="#542d28" stroke-width="0.6"/>
      <g transform="translate(${flip ? 40 - gaze : gaze - 40} 0)"><circle cx="40" cy="51" r="2.8" fill="${eyes}"/><circle cx="40" cy="51" r="1.6" fill="#151921"/><circle cx="${flip ? 41 : 39}" cy="50" r="0.8" fill="white"/></g>
      ${index === 0 || index === 4 ? '<path d="M33 55L39 57M33 58L37 59" stroke="#754738" fill="none"/>' : ''}</g>`,
      )
      .join('')}
    <path d="M50 51L47 60L52 61M43 ${66 - expression * 2}Q50 ${66 + expression * 3} 57 ${66 - expression * 2}" stroke="#673328" stroke-width="1.8" fill="none"/>
    ${index === 3 || index === 8 ? '<path d="M59 40L56 47M55 55L52 65" stroke="#ffccac" stroke-width="1.6"/>' : ''}
    <path fill="none" stroke="${metal}" stroke-width="2" d="M19 91Q50 123 81 91M22 98Q50 127 78 98"/>
    <path fill="${metal}" d="M43 105L50 96L57 105L50 116Z"/><circle cx="50" cy="105" r="3.5" fill="${coat}"/></svg>`;
}
