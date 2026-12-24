/** Application-owned page registrations. Each installation owns exactly one disposer. */
export function createRegistry() {
  const listeners = new Set()
  let pages = Object.freeze([])
  function publish(next) {
    pages = Object.freeze(next)
    for (const notify of [...listeners]) notify()
  }
  return {
    getSnapshot: () => pages,
    subscribe(notify) {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    register(page) {
      if (!/^[a-z][a-z0-9-]{0,63}$/.test(page.id) || typeof page.id !== 'string' ||
          pages.some(item => item.id === page.id)) throw Error('Invalid or duplicate page ID')
      const entry = Object.freeze({ ...page })
      publish([...pages, entry])
      return () => {
        if (pages.includes(entry)) publish(pages.filter(item => item !== entry))
      }
    },
  }
}

/**
 * Preserve registration order for pages the user has never arranged.
 * @param {Array} pages Registered pages.
 * @param {object} prefs Saved navigation preferences.
 * @returns {Array} Pages including those currently hidden by the user; `home` is where a page is until the user moves it.
 */
export function arrange(pages, prefs) {
  const { order = [], placement = {} } = prefs?.apps ?? {}
  const rank = id => order.includes(id) ? order.indexOf(id) : order.length
  return pages.map(page => ({
    ...page, home: page.placement ?? 'top', placement: Object.hasOwn(placement, page.id) ? placement[page.id] : page.placement ?? 'top',
  })).sort((a, b) => rank(a.id) - rank(b.id))
}
