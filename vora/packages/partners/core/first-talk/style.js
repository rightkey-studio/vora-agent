// How a partner talks to the user, kept as the last section of its SOUL.md: there the user and the partner can both
// change it, and every engine reads it with the rest.

const HEADING = '## 跟用户说话的方式'
const SECTION = new RegExp(`\\n*^${HEADING}\\n+([\\s\\S]*?)(?=\\n## |$(?![\\s\\S]))`, 'mu')

/** @returns {string} The style by its name, '' when none was chosen. */
export const styleOf = soul => (SECTION.exec(soul)?.[1] ?? '').split('：')[0].trim()

/**
 * @param {string} soul
 * @param {string} name - as the user chose or wrote it; '' takes the section away.
 * @param {string} [detail] - what it means, for the ones the product offers.
 */
export function withStyle(soul, name, detail = '') {
  const rest = soul.replace(SECTION, '').trimEnd()
  return `${rest}${name ? `\n\n${HEADING}\n\n${name}${detail && `：${detail}`}` : ''}\n`
}
