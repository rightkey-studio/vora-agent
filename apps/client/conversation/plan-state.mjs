/** What became of each plan in a conversation (DESIGN.md §7.7). */

/**
 * @param {object[]} rows Timeline items or messages, in order, each with the stored row as `message` or itself.
 * @param {string} [starting] The plan whose turn is on its way to the engine.
 * @returns {Map<string, 'open' | 'old' | 'approved'>} By row ID: the newest one is `open` until the user lets it go ahead; a later version makes it `old`.
 */
export function planStates(rows, starting) {
  const states = new Map()
  let open = null
  const approve = id => {
    if (states.has(id)) states.set(id, 'approved')
    if (id === open) open = null
  }
  for (const row of rows) {
    const { id, role, content } = row.message ?? row
    if (role === 'plan') {
      if (open) states.set(open, 'old')
      states.set(id, 'open')
      open = id
    } else if (content?.kind === 'plan-approved') approve(content.planId)
  }
  if (starting) approve(starting)
  return states
}

/** @returns {object | null} The plan row waiting for the user. */
export function openPlan(messages, starting) {
  const states = planStates(messages, starting)
  return messages.findLast(row => states.get(row.id) === 'open') ?? null
}

/** The workspace page of a plan's file. Every version is the same file, so they share a tab. */
export function planPage(chatId, { id, content }) {
  const name = content.title + '.md'
  return { type: 'file', key: content.path, name, shown: name, file: { chatId, planId: id } }
}
