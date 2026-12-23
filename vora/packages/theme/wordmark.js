/**
 * The Vora Agent wordmark, drawn once for every place that shows it: the new-conversation page, the entry stage and
 * the files under brand/ (scripts/render-brand-assets.mjs). VORA takes the text colour. The block hanging in the V and
 * the AGENT tag are the same 30 degree form in the brand colour; the tag is that block enlarged.
 */

/** Brand cobalt per theme; the dark step keeps the small block in the V visible on dark surfaces. */
export const BRAND_COLORS = { light: '#1E3FC4', dark: '#4468E8' }

const BRAND = `var(--vora-brand,${BRAND_COLORS.light})`
const VORA = `
  <path fill="currentColor" d="M20 34 L74 34 L128 127.53 L182 34 L213 34 L143.5 154.38 L148.5 163.04 L223 34 L236 34 L128 221.06 Z"/>
  <path fill="${BRAND}" d="M92.08 48 L163.92 48 L144.29 82 L111.71 82 Z"/>
  <path fill="currentColor" fill-rule="evenodd" d="M224 127.53 A95.53 95.53 0 1 1 415.06 127.53 A95.53 95.53 0 1 1 224 127.53 Z M270 127.53 A49.53 49.53 0 1 0 369.06 127.53 A49.53 49.53 0 1 0 270 127.53 Z M358.28 54.66 A82.53 82.53 0 0 1 358.28 200.4 L354.21 192.75 A73.87 73.87 0 0 0 354.21 62.31 Z"/>
  <path fill="currentColor" fill-rule="evenodd" d="M439.06 34 H505.06 A60 60 0 0 1 505.06 154 H439.06 Z M485.06 72 H505.06 A22 22 0 0 1 505.06 116 H485.06 Z"/>
  <path fill="currentColor" d="M439.06 34 L485.06 34 L485.06 221.06 L439.06 221.06 Z M473.06 135 L525.06 135 L574.75 221.06 L522.75 221.06 Z"/>
  <path fill="currentColor" d="M588.75 221.06 L642.75 221.06 L696.75 127.53 L750.75 221.06 L804.75 221.06 L696.75 34 Z M660.83 207.06 L732.67 207.06 L713.04 173.06 L680.46 173.06 Z"/>
`
const TAG = `
  <path fill="${BRAND}" d="M826 52.53 L1322.42 52.53 L1235.82 202.53 L912.6 202.53 Z"/>
  <path fill="#fff" transform="translate(917.1 127.53) scale(0.3504) translate(-588.75 -127.53)" d="M588.75 221.06 L642.75 221.06 L696.75 127.53 L750.75 221.06 L804.75 221.06 L696.75 34 Z M660.83 207.06 L732.67 207.06 L713.04 173.06 L680.46 173.06 Z"/>
  <g transform="translate(994.62 127.53) scale(1.36) translate(-993.99 -168.69)">
    <g transform="translate(993.99 144.59) scale(0.26) translate(0 -34)"><path fill="#fff" d="M191.06 127.53 A95.53 95.53 0 1 1 159.45 56.54 L128.67 90.72 A49.53 49.53 0 1 0 145.06 127.53 Z M105.44 127.53 L191.06 127.53 A95.53 95.53 0 0 1 186.99 155.13 L105.44 155.13 Z"/><path fill="${BRAND}" d="M160.57 178.34 A82.53 82.53 0 0 1 112.69 208.26 L110.89 199.79 A73.87 73.87 0 0 0 153.74 173.01 Z"/></g>
    <path fill="#fff" d="M1049.48 144.59 L1079.35 144.59 L1079.35 157.6 L1062.49 157.6 L1062.49 163.22 L1076.36 163.22 L1076.36 174.15 L1062.49 174.15 L1062.49 179.77 L1079.35 179.77 L1079.35 192.78 L1049.48 192.78 Z"/>
    <path fill="#fff" d="M1085.62 144.59 L1100.64 144.59 L1127.07 192.78 L1112.05 192.78 Z"/>
    <path fill="#fff" d="M1085.62 144.59 L1098.63 144.59 L1098.63 192.78 L1085.62 192.78 Z"/>
    <path fill="#fff" d="M1114.06 144.59 L1127.07 144.59 L1127.07 192.78 L1114.06 192.78 Z"/>
    <path fill="#fff" d="M1133.33 144.59 L1168.03 144.59 L1168.03 157.6 L1157.19 157.6 L1157.19 192.78 L1144.17 192.78 L1144.17 157.6 L1133.33 157.6 Z"/>
  </g>
`

/** Wordmark proportions: the row for headings, the stack for narrow columns. */
export const WORDMARK_SIZE = { width: 1311, height: 195 }

const svg = (viewBox, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`

/** VORA and the AGENT tag on one line. */
export const WORDMARK = svg(`16 30 ${WORDMARK_SIZE.width} ${WORDMARK_SIZE.height}`, VORA + TAG)

/** VORA above the AGENT tag, centred. */
export const WORDMARK_STACKED = svg('16 30 792 342', `${VORA}<g transform="translate(-446.99 207.98) scale(0.8)">${TAG}</g>`)

/**
 * Resolve the wordmark's colours for files used outside the app, which have no theme variables.
 * @param {'light' | 'dark'} theme Background the file is made for.
 * @returns {string} Standalone SVG.
 */
export const wordmarkFile = theme => WORDMARK
  .replaceAll(BRAND, BRAND_COLORS[theme])
  .replaceAll('currentColor', theme === 'dark' ? '#EEEEEE' : '#111111')
