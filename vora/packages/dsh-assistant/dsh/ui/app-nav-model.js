// Where each navigation entry sits (DESIGN.md §7.1): the saved order and placement, read against the entries
// registered now. Kept apart from the components so it runs without the host's UI packages.
export const EMPTY_APP_NAVIGATION = Object.freeze({ order: Object.freeze([]), placement: Object.freeze({}) })

export const defaultPlacement = entry => (entry.placement === 'top' ? 'top' : 'more')

// Saved order first, limited to products registered now; products never placed follow in registration order.
export function orderedEntries(entries, saved) {
  const byId = new Map(entries.map(entry => [entry.id, entry]))
  const placed = saved.order.filter(id => byId.has(id))
  const rest = entries.filter(entry => !placed.includes(entry.id))
  return placed.map(id => byId.get(id)).concat(rest)
}

export function placementOf(entry, saved) {
  return saved.placement[entry.id] ?? defaultPlacement(entry)
}

export function splitEntries(entries, saved) {
  const ordered = orderedEntries(entries, saved)
  return {
    top: ordered.filter(entry => placementOf(entry, saved) === 'top'),
    more: ordered.filter(entry => placementOf(entry, saved) === 'more'),
  }
}

// What 完成 saves. Only what differs from the defaults is kept, so a later default still reaches every product the user
// never moved: a placement equal to the product's own is dropped, and an order equal to the registration order (entries
// arrive sorted by their `order`) is stored as none. Products missing from the panel (not registered right now) keep
// their saved place in the order, right after the entry that preceded them.
export function customizedNavigation(saved, entries, draft) {
  const placement = Object.fromEntries(Object.entries(saved.placement).filter(([id]) => !entries.some(entry => entry.id === id)))
  for (const entry of entries) if (draft.placement[entry.id] !== defaultPlacement(entry)) placement[entry.id] = draft.placement[entry.id]
  const order = [...draft.order]
  saved.order.forEach((id, index) => {
    if (order.includes(id)) return
    const anchor = saved.order.slice(0, index).reverse().find(before => order.includes(before))
    order.splice(anchor === undefined ? 0 : order.indexOf(anchor) + 1, 0, id)
  })
  const registered = entries.map(entry => entry.id)
  return { order: order.join() === registered.join() ? [] : order, placement }
}
