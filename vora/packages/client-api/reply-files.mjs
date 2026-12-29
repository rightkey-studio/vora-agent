/** Files an answer names, or a message of a group brings. The page repeats the message's own words; only the Host turns them into a place on disk. */
const id = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 512 && !value.includes('\0')
const shape = fields => value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
  Object.keys(value).length === Object.keys(fields).length &&
  Object.entries(fields).every(([key, check]) => Object.hasOwn(value, key) && check(value[key]))

const address = value => typeof value === 'string' && value.length > 0 && value.length <= 4096 && !value.includes('\0')
const hash = value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value)
const picture = shape({ id: hash, mediaType: value => ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(value) })
const named = shape({ chatId: id, messageId: id, href: address })
const stored = shape({ chatId: id, image: picture })
const planned = shape({ chatId: id, planId: id })
const file = [picture, shape({ id: hash }), shape({ path: address })]
const attached = shape({ groupId: id, messageId: id, attachment: value => file.some(check => check(value)) })

/**
 * @returns {boolean} Whether this names a file of an answer (`messageId` and `href`), a picture kept with the conversation (`image`), the file of
 *   a plan (`planId`) or what a message of a group brings (`groupId`, `messageId` and `attachment`: a picture, a file kept with the group, or one a partner names by its path).
 */
export const replyFile = value => named(value) || stored(value) || planned(value) || attached(value)

/**
 * A Windows path as the target of a Markdown link loses the backslashes before punctuation: `C:\\me\\.out` is read as
 * `C:\\me.out`. The page and the Host both write it with slashes first.
 * @param {string} text Markdown of an answer.
 * @returns {string}
 */
export const slashed = text => text.replace(/(\]\(\s*<|\]:[ \t]*<)([a-z]:\\[^<>\n]*)(?=>)|(\]\(\s*|\]:[ \t]*)([a-z]:\\[^\s<>)]*)/giu,
  (_match, open, wrapped, start, bare) => (open ?? start) + (wrapped ?? bare).replaceAll('\\', '/'))

/**
 * The desktop process alone asks these of the Host; the page has `reply-files/look` and the actions after it. `shrink` makes a copy of a picture
 * for a phone, no longer than `edge` pixels on either side, once the desktop process checked the file.
 */
export const operations = {
  'reply-files/locate': replyFile,
  'reply-files/shrink': shape({ path: address, edge: value => Number.isSafeInteger(value) && value > 0 && value <= 8192 }),
}
