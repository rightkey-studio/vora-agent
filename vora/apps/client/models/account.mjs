/** The browser handoff belongs to the desktop. Only attempt state and sanitized account details reach the renderer. */
let openedAttempt

/**
 * @param {object} options Desktop request function and a localized failure callback.
 * @returns {object} A source row store shared with the provider configuration controls.
 */
export function modelAccount({ request, failed }) {
  let state = { status: 'unavailable', attempt: null, profile: null, balance: null, links: null, catalog: null, error: null }
  const listeners = new Set()
  let timer
  let generation = 0
  const emit = next => {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  async function update(operation = 'models', payload = {}) {
    const id = ++generation
    clearTimeout(timer)
    try {
      const catalog = await request('preferences/' + operation, payload)
      if (id !== generation) return
      const signedIn = catalog.status === 'credential-stored' || catalog.status === 'signed-in'
      const error = ['expired', 'failed'].includes(catalog.phase) ? catalog.phase : null
      const attempt = catalog.waiting ? { phase: catalog.phase } : null
      emit({ catalog, status: signedIn ? 'signed-in' : 'signed-out', error, attempt,
        ...(!signedIn && { profile: null, balance: null, links: null }) })
      if (catalog.waiting) {
        const attemptId = catalog.attemptId ?? 'pending'
        if (catalog.phase === 'waiting-browser' && openedAttempt !== attemptId) {
          openedAttempt = attemptId
          await request('desktop/deepseek/authorize', {})
        }
        if (generation === id) timer = setTimeout(() => refresh(), 900)
      } else {
        openedAttempt = null
        const providers = []
        if (catalog.configured) providers.push('deepseek-official')
        if (signedIn) providers.push('deepseek-account')
        if (providers.length) {
          const entries = [...catalog.entries]
          await Promise.all(providers.map(async provider => {
            const models = await request('execution/models', { provider }).catch(() => [])
            if (!models.length) return
            const index = entries.findIndex(entry => entry.name === provider)
            if (index < 0) entries.push({ name: provider, label: 'DeepSeek 账号', managed: false, configured: true, models })
            else entries[index] = { ...entries[index], models }
          }))
          if (id !== generation) return
          emit({ catalog: { ...catalog, entries } })
        }
        if (signedIn && !state.balance) {
          const details = await request('preferences/deepseek/details', {}).catch(() => ({ profile: 'failed', balance: 'failed' }))
          if (generation === id) emit({ profile: details.profile, balance: details.balance, links: Boolean(details.links) })
        }
      }
      return catalog
    } catch (error) {
      if (generation === id) {
        emit({ error: 'failed' })
        failed(error.code)
      }
    }
  }
  function refresh() { return update() }
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (!listeners.size) {
          generation++
          clearTimeout(timer)
        }
      }
    },
    getSnapshot: () => state,
    refresh, update,
    signIn: () => update('deepseek/start'),
    cancel: () => update('deepseek/cancel'),
    signOut: () => update('deepseek/sign-out'),
    open: action => request('desktop/deepseek/' + action, {}).catch(() => failed()),
  }
}
