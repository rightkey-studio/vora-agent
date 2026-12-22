/** Persist overrides in the running Profile's config editor and resolve secrets entirely inside the Host. */
import { executionFields, executionOperations } from '../../../packages/client-api/execution.mjs'
import { failure } from '../state.mjs'

const legacy = 'web-search-deepseek'
const selection = 'subagent-model-selection-settings'
// The key entered on the model page; a Profile may point web search at another one.
const modelKey = 'DEEPSEEK_API_KEY'
const credentialsRef = document => document.value.apiKeyEnv || modelKey
const keysOf = document => Object.keys(executionFields[document.ns])
const project = (data, keys) => Object.fromEntries(keys.filter(key => Object.hasOwn(data, key)).map(key => [key, data[key]]))

/**
 * @param {object} profile Running Host context. No caller-supplied path or credential reference is accepted.
 * @returns {Function} Read current effective values or apply one revision-checked namespace edit.
 */
export function createExecution({ ctx }) {
  const read = () => Object.fromEntries(ctx.settings.describe({ redactSecrets: true })
    .filter(row => Object.hasOwn(executionFields, row.ns)).map(row => [row.ns, row]))
  const providers = () => ctx.llm.listProviders().map(row => row.id)
  const permissions = () => ctx.get('permissionPresets').catalog()
  const web = () => ctx.get('web').listProviders()

  async function snapshot() {
    const docs = read()
    const sections = {}
    for (const [ns, row] of Object.entries(docs)) {
      const keys = keysOf(row)
      const value = project(row.value, keys)
      if (ns === 'permission') value.defaultPreset ??= permissions().defaultPreset
      sections[ns] = { value, revision: row.revision, base: project(row.base, keys), overridden: keys.filter(key => Object.hasOwn(row.user, key)) }
    }
    const key = docs[legacy] && await ctx.credentials.describe(credentialsRef(docs[legacy]))
    const api = docs['web-deepseek-api']?.value
    const available = docs.web && web()
    return {
      writable: ctx.settings.writable, sections,
      permissions: docs.permission ? permissions().defaultOptions.map(row => ({ value: row.value, label: row.name ?? row.value })) : [],
      search: available?.search.map(row => row.id) ?? [], fetch: available?.fetch.map(row => row.id) ?? [],
      credential: { configured: Boolean(key?.configured), writable: Boolean(key?.writable),
        shared: !docs[legacy] || credentialsRef(docs[legacy]) === modelKey },
      providers: providers(), maxTimeoutMs: (docs['pwsh-sandbox'] ?? docs['bash-sandbox'])?.value.maxTimeoutMs,
      billingLocked: ['search', 'fetch'].filter(id => api?.[id + 'BaseURL'] || api?.[id + 'ApiKeyEnv']),
    }
  }

  return async (operation, payload, signal) => {
    signal.throwIfAborted()
    if (!Object.hasOwn(executionOperations, operation)) throw failure('unsupported-operation')
    if (!executionOperations[operation](payload)) throw failure('invalid-argument')
    if (operation === 'execution/get') return snapshot()
    if (operation === 'execution/models') {
      if (!providers().includes(payload.provider)) throw failure('not-found')
      return (await ctx.llm.listModels(payload.provider)).map(row => row.id)
    }
    if (!ctx.settings.writable) throw failure('access-denied')
    const ns = operation === 'execution/credential' ? legacy : payload.ns
    const row = read()[ns]
    if (!row) throw failure('not-found')
    if (row.revision !== payload.revision) throw failure('conflict')
    if (operation === 'execution/credential') {
      const ref = credentialsRef(row)
      if (!(await ctx.credentials.describe(ref)).writable) throw failure('access-denied')
      signal.throwIfAborted()
      if (read()[ns]?.revision !== row.revision) throw failure('conflict')
      if (payload.key === null) await ctx.credentials.unset(ref)
      else await ctx.credentials.set(ref, payload.key)
    } else {
      const { patch } = payload
      if (ns === 'permission' && patch.defaultPreset != null &&
        !permissions().defaultOptions.some(option => option.value === patch.defaultPreset)) throw failure('invalid-argument')
      if (ns === 'web') {
        for (const id of ['search', 'fetch']) {
          const value = patch[id + 'Provider']
          if (value != null && !web()[id].some(row => row.id === value)) throw failure('invalid-argument')
        }
      }
      if (ns === selection) {
        const next = key => Object.hasOwn(patch, key) ? patch[key] ?? row.base[key] : row.value[key]
        if (next('enabled') && !next('allowedModels').length) throw failure('invalid-argument')
      }
      const edits = Object.entries(patch).map(([key, value]) =>
        value === null ? { op: 'unset', path: [key] } : { op: 'set', path: [key], value })
      try {
        await ctx.settings.mutate(ns, edits, payload.revision)
      } catch (error) {
        if (error?.code === 'SETTINGS_CONFLICT') throw failure('conflict')
        throw failure('request-failed')
      }
    }
    return snapshot()
  }
}
