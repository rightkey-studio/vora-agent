/** Order of the navigation editor: one list of page IDs, cut by a divider into the sidebar and 「更多」. */
export const DIVIDER = 'divider'
export const EMPTY_TOP = 'empty-top'
export const EMPTY_MORE = 'empty-more'

/** @returns {string[]} The sidebar pages, the divider, then every other page. */
export const readOrder = pages => [
  ...pages.filter(page => page.placement === 'top').map(page => page.id), DIVIDER,
  ...pages.filter(page => page.placement !== 'top').map(page => page.id),
]

/**
 * @param {string[]} items Order with its divider.
 * @param {string} active Page being dragged.
 * @param {string} over Page, divider or empty region under it.
 * @returns {string[]} The next order; the same array when nothing changes.
 */
export function place(items, active, over) {
  const from = items.indexOf(active)
  const cut = items.indexOf(DIVIDER)
  let to = items.indexOf(over)
  if (over === EMPTY_TOP) to = 0
  if (over === EMPTY_MORE) to = items.length - 1
  // An empty region has a landing place of its own. Entering it from the divider would undo itself at once.
  if (over === DIVIDER && (from < cut ? cut === items.length - 1 : cut === 0)) return items
  if (from < 0 || to < 0 || from === to) return items
  const next = items.filter(id => id !== active)
  next.splice(to, 0, active)
  return next
}

/** @returns {string | undefined} What one step up (-1) or down (1) moves the page onto. */
export function neighbour(items, active, step) {
  const id = items[items.indexOf(active) + step]
  if (id !== DIVIDER) return id
  if (step > 0 && items.at(-1) === DIVIDER) return EMPTY_MORE
  if (step < 0 && items[0] === DIVIDER) return EMPTY_TOP
  return id
}

/**
 * @param {object} saved Saved `{ order, placement }`, which may name pages of stopped plugins.
 * @param {object[]} pages Pages offered in the editor, with their current and default places.
 * @param {string[] | null} items Edited order, or null to restore the defaults.
 * @returns {object} The next `{ order, placement }`. Only what differs from the defaults is kept, so a page the user
 *   left alone follows a later default.
 */
export function writeOrder(saved, pages, items) {
  const known = new Set(pages.map(page => page.id))
  const placement = { ...saved.placement }
  if (!items) {
    for (const id of known) delete placement[id]
    return { order: saved.order.filter(id => !known.has(id)), placement }
  }
  const cut = items.indexOf(DIVIDER)
  for (const { id, home } of pages) {
    const location = items.indexOf(id) < cut ? 'top' : 'more'
    if (location === home) delete placement[id]
    else placement[id] = location
  }
  const start = readOrder(pages)
  if (items.every((id, index) => id === start[index])) return { order: saved.order, placement }
  const ids = items.filter(id => id !== DIVIDER)
  const rest = [...ids]
  return { order: [...saved.order.map(id => known.has(id) ? rest.shift() : id), ...rest], placement }
}
