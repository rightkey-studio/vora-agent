/** Files an answer names. The page repeats the answer's own words; only the Host turns them into a place on disk. */
const id = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 512 && !value.includes('\0')
const shape = fields => value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
  Object.keys(value).length === Object.keys(fields).length &&
  Object.entries(fields).every(([key, check]) => Object.hasOwn(value, key) && check(value[key]))

const named = shape({ chatId: id, messageId: id, href: value => typeof value === 'string' && value.length > 0 && value.length <= 4096 && !value.includes('\0') })
const stored = shape({ chatId: id, image: shape({ id: value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value),
  mediaType: value => ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(value) }) })
const planned = shape({ chatId: id, planId: id })

/** @returns {boolean} Whether this names a file of an answer (`messageId` and `href`), a picture kept with the conversation (`image`) or the file of a plan (`planId`). */
export const replyFile = value => named(value) || stored(value) || planned(value)

/**
 * A Windows path as the target of a Markdown link loses the backslashes before punctuation: `C:\\me\\.out` is read as
 * `C:\\me.out`. The page and the Host both write it with slashes first.
 * @param {string} text Markdown of an answer.
 * @returns {string}
 */
export const slashed = text => text.replace(/(\]\(\s*<|\]:[ \t]*<)([a-z]:\\[^<>\n]*)(?=>)|(\]\(\s*|\]:[ \t]*)([a-z]:\\[^\s<>)]*)/giu,
  (_match, open, wrapped, start, bare) => (open ?? start) + (wrapped ?? bare).replaceAll('\\', '/'))

/** The desktop process alone asks this of the Host; the page has `reply-files/look` and the actions after it. */
export const operations = { 'reply-files/locate': replyFile }
