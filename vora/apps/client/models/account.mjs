/** A window owns sign-in polling. Closing the provider page only detaches its view. */
const emptyDetails = { profile: null, balance: null, links: null }
const initial = { status: 'unavailable', attempt: null, ...emptyDetails, catalog: null, error: null, requestError: null }

/**
 * @param {object} options Desktop request function.
 * @returns {object} A window-scoped store for the provider page and composer availability.
 */
export function modelAccount({ request }) {
  let state = initial
  const listeners = new Set()
  const availability = new Set()
  let timer, openedAttempt, writing
  let generation = 0
  const emit = next => {
    const previous = state.status
    state = { ...state, ...next }
    for (const listener of listeners) listener()
    if (previous !== state.status && state.status !== 'unavailable') {
      for (const listener of availability) listener()
    }
  }

  async function sync(operation, payload) {
    const id = ++generation
    clearTimeout(timer)
    try {
      const catalog = await request('preferences/' + operation, payload)
      if (id !== generation) return
      const signedIn = !catalog.waiting && ['credential-stored', 'signed-in'].includes(catalog.status)
      const error = ['expired', 'failed'].includes(catalog.phase) ? catalog.phase : null
      const attempt = catalog.waiting ? { phase: catalog.phase } : null
      const changed = state.catalog?.attemptId !== catalog.attemptId
      emit({ catalog, status: signedIn ? 'signed-in' : 'signed-out', error, attempt, requestError: null,
        ...((!signedIn || changed) && emptyDetails) })
      if (catalog.waiting) {
        const attemptId = catalog.attemptId ?? 'pending'
        if (catalog.phase === 'waiting-browser' && openedAttempt !== attemptId) {
          openedAttempt = attemptId
          try { await request('desktop/deepseek/authorize', {}) }
          catch (failure) {
            if (openedAttempt === attemptId) openedAttempt = null
            throw failure
          }
          if (generation !== id) return
        }
        timer = setTimeout(refresh, 900)
      } else {
        openedAttempt = null
        if (!listeners.size) return catalog
        const providers = []
        if (catalog.configured) providers.push('deepseek-official')
        if (signedIn) providers.push('deepseek-account')
        // A provider from the configuration file may leave its models to the engine.
        for (const entry of catalog.entries) {
          if (entry.name !== 'deepseek-official' && entry.configured !== false && !entry.models.length) providers.push(entry.name)
        }
        const entries = [...catalog.entries]
        const models = providers.map(async provider => {
          const models = await request('execution/models', { provider }).catch(() => [])
          if (!models.length) return
          const index = entries.findIndex(entry => entry.name === provider)
          if (index < 0) entries.push({ name: provider, label: 'DeepSeek 账号', managed: false, configured: true, models })
          else entries[index] = { ...entries[index], models }
        })
        const readDetails = signedIn && (operation === 'models' || changed || !state.balance || state.balance === 'failed')
        const details = readDetails && request('preferences/deepseek/details', {})
          .catch(() => ({ profile: 'failed', balance: 'failed' }))
          .then(value => {
            if (generation === id) emit({ profile: value.profile, balance: value.balance, links: Boolean(value.links) })
          })
        await Promise.all(models)
        if (generation === id && providers.length) emit({ catalog: { ...catalog, entries } })
        await details
      }
      return catalog
    } catch (error) {
      if (generation === id) emit({ error: 'failed', requestError: error.code || 'failed' })
    }
  }

  // A remount must not replace an in-flight authorization request with a stale catalog read.
  function refresh() { return writing ?? sync('models', {}) }
  function update(operation, payload = {}) {
    const work = sync(operation, payload).finally(() => { if (writing === work) writing = null })
    writing = work
    return work
  }
  function reset() {
    generation++
    clearTimeout(timer)
    writing = null
    openedAttempt = null
  }
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    onAvailability(listener) {
      availability.add(listener)
      return () => availability.delete(listener)
    },
    handle(event) {
      if (event.type === 'deepseek.signed-out') {
        reset()
        const catalog = state.catalog && { ...state.catalog, status: 'signed-out', phase: null, waiting: false, attemptId: null,
          entries: state.catalog.entries.filter(entry => entry.name !== 'deepseek-account') }
        emit({ ...initial, status: 'signed-out', catalog })
      }
      if (event.type === 'host.status' && event.state === 'disconnected') {
        reset()
        emit(initial)
      }
      if (event.type === 'host.status' && event.state === 'ready' && listeners.size) void refresh()
    },
    dispose() { reset(); state = initial },
    getSnapshot: () => state,
    clearError() { if (state.requestError) emit({ requestError: null }) },
    refresh, update,
    signIn: () => update('deepseek/start'),
    cancel: () => update('deepseek/cancel'),
    signOut: () => update('deepseek/sign-out'),
    open: action => request('desktop/deepseek/' + action, {}).catch(() => emit({ requestError: 'failed' })),
  }
}
