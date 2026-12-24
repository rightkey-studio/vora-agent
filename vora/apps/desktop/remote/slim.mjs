/** Conversations as phones get them: what tools were given and returned is cut short, and read whole on request. */

const TOOL_TEXT = 2048
const PREVIEW = 200
// `agent_switch` carries the text written for the next engine, which no page shows.
const CUT_ROLES = new Set(['tool_use', 'tool_result', 'agent_switch'])
/** What ends the text streamed so far without a message taking its place (core/engine/feed.js). */
const clears = event => ['turn-end', 'assigned'].includes(event.type) || (event.type === 'quick' && !event.running)

const cutText = (text, length) => text.length > length ? text.slice(0, length).toWellFormed() : text

function cutValue(value, cut) {
  if (typeof value === 'string') {
    const short = cutText(value, TOOL_TEXT)
    if (short !== value) cut.any = true
    return short
  }
  if (Array.isArray(value)) return value.map(item => cutValue(item, cut))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cutValue(item, cut)]))
  return value
}

/** @returns {object} The row, with `cut: true` when some of its text was left out. */
export function slimRow(row) {
  if (!CUT_ROLES.has(row.role)) return row
  const cut = { any: false }
  const content = cutValue(row.content, cut)
  return cut.any ? { ...row, content, cut: true } : row
}

/** @returns {object} A partner of the list, with the beginning of what was said last. */
export const slimPartner = partner => partner.preview
  ? { ...partner, preview: { ...partner.preview, text: cutText(partner.preview.text, PREVIEW) } } : partner

/** @returns {object} A `partners/chat` answer, whole or an older page. */
export const slimChat = page => ({
  ...page, messages: page.messages.map(slimRow),
  ...(page.partner && { partner: slimPartner(page.partner) }),
  ...(page.work && { work: page.work.map(task => task.steps ? { ...task, steps: task.steps.map(slimRow) } : task) }),
})

/** @returns {object} What a conversation is besides its messages: the partner, its queue, tasks and open confirmations. */
export function chatState(page) {
  const { messages, hasMore, cursor, streaming, ...state } = slimChat({ ...page, messages: [] })
  return state
}

/**
 * @param {{ event: object }[]} entries Events of `partners/events`.
 * @returns {{ events: object[], changed: boolean }} `events` are `delta` (adjacent ones joined), `message` and `clear`;
 *   `changed` says that something else happened, which the conversation's state tells.
 */
export function slimEvents(entries) {
  const events = []
  let changed = false
  for (const { event } of entries) {
    const last = events.at(-1)
    if (event.type === 'delta') {
      if (last?.type === 'delta' && last.block === event.block) last.text += event.text
      else events.push({ type: 'delta', block: event.block, text: event.text })
    } else if (event.type === 'message') events.push({ type: 'message', message: slimRow(event.message) })
    else {
      changed = true
      if (clears(event)) events.push({ type: 'clear' })
    }
  }
  return { events, changed }
}
