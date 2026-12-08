// Whether the user has any model to talk to, read the way the official Models page reads it (dsh-client-ui-settings-
// models, Web 0.1.5-rc.2, KB-263): the provider directory joined with the settings mirror and the credential store. A
// provider counts when its route is registered and whatever key its profile names is stored; a profile that names no
// key authenticates on its own path. That page's join is private to it, so this is the same rule over the same public
// remotes, not a second policy.

const credentialRef = (provider) => `${provider.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_API_KEY`

function valueAt(value, path) {
  let node = value
  for (const key of path) {
    if (typeof node !== 'object' || node === null) return undefined
    node = node[key]
  }
  return node
}

function apiKeyEnvOf(namespace, path) {
  if (namespace === undefined) return undefined
  const ref = valueAt(namespace.value, path)?.apiKeyEnv
  return typeof ref === 'string' && ref.length > 0 ? ref : undefined
}

// Declared providers keep their settings address; a registered route nobody declared is live and owes no key.
export function joinProviders(registered, declared, namespaces) {
  const active = new Set(registered.map(provider => provider.id))
  const named = new Set(declared.map(entry => entry.provider))
  const byNs = new Map(namespaces.map(view => [view.ns, view]))
  const rows = declared.map(entry => ({
    provider: entry.provider,
    active: active.has(entry.provider),
    apiKeyEnv: apiKeyEnvOf(byNs.get(entry.settingsNs), entry.settingsPath),
  }))
  for (const provider of registered) if (!named.has(provider.id)) rows.push({ provider: provider.id, active: true, apiKeyEnv: undefined })
  return rows
}

export const keyRefs = (rows) => [...new Set(rows.map(row => row.apiKeyEnv ?? credentialRef(row.provider)))]

export const anyUsable = (rows, credentials) =>
  rows.some(row => row.active && (row.apiKeyEnv === undefined || credentials[row.apiKeyEnv]?.configured === true))

const unwrap = (reply) => { if (!reply?.ok) throw new Error(reply?.error?.message ?? 'no reply'); return reply.value }

// status: 'loading' until the first answer, then 'ready' (a model is usable), 'missing' (none is), or 'unknown' when
// the facts could not be read. Only 'missing' asks the user for anything; an unreadable state stays quiet, as the
// official step does. The remotes arrive through `connect` once injected; reads before that wait for them.
export function createModelReadiness() {
  let state = { status: 'loading' }
  let source = null
  let generation = 0
  const listeners = new Set()
  const publish = (next) => { state = next; for (const listener of listeners) listener() }
  async function load() {
    if (source === null) return
    const { llm, credentials, describe } = source
    const current = ++generation
    try {
      const [registered, declared] = await Promise.all([llm.listProviders().then(unwrap), llm.listConfigurableProviders().then(unwrap), describe.ensure()])
      const view = describe.getSnapshot().view
      if (view === undefined) throw new Error('settings unavailable')
      const rows = joinProviders(registered, declared, view.namespaces)
      const refs = keyRefs(rows)
      const stored = refs.length > 0 ? unwrap(await credentials.describe(refs)) : {}
      if (current === generation) publish({ status: anyUsable(rows, stored) ? 'ready' : 'missing' })
    } catch (error) {
      if (current !== generation) return
      console.error('[dsh-vora] model readiness', error)
      publish({ status: 'unknown' })
    }
  }
  return {
    load,
    connect(remotes) {
      source = remotes
      load()
      return () => { source = null; generation++; publish({ status: 'loading' }) }
    },
    getSnapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
  }
}
