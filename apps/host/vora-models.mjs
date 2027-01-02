/**
 * Vora's own models as one more provider of DeepSeek Harness, there only for an account they are open to. They are not
 * written to its settings: the address and the key change at every start, and the user has no key to manage.
 */
import { readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writePrivateFile } from '../../packages/account/files.js'
import { VORA_MODELS } from '../../packages/runtime-adapter/provider-keys.mjs'

const TIMEOUT_MS = 10_000
const KEY_NAME = 'VORA_MODELS'
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 128
const count = value => Number.isSafeInteger(value) && value > 0
const isModel = row => text(row?.id) && text(row.name) && count(row.context_window) && count(row.max_output) && typeof row.vision === 'boolean' && Array.isArray(row.efforts) && row.efforts.every(text)

/** One model as the adapter describes it. `none` is how the API spells thinking turned off. */
const describe = ({ id, name, context_window: contextWindow, max_output: maxTokens, vision, efforts }) => ({
  id, name, contextWindow, maxTokens, input: vision ? ['text', 'image'] : ['text'],
  reasoningEfforts: Object.fromEntries(efforts.map(effort => [effort === 'none' ? 'off' : effort, effort])),
  // Both vendors want the reasoning of earlier steps back, and refuse the developer role.
  compat: { thinkingFormat: 'openai', requiresReasoningContentOnAssistantMessages: true, supportsDeveloperRole: false, supportsStore: false },
})

/** Mounts the adapter of `@deepseek-ai/dsh-llm-pi-ai` a second time, with a configuration and a key of its own. */
async function mount(ctx, runtime) {
  const anchor = join(runtime, 'node_modules/@deepseek-ai/dsh/package.json')
  const { apply, Config } = await import(pathToFileURL(createRequire(anchor).resolve('@deepseek-ai/dsh-llm-pi-ai')))
  let providers, key, adapter, registration
  const nothing = () => {}
  const own = {
    fiber: {}, logger: ctx.logger, inject: nothing, on: nothing, waterfall: (_name, ...rest) => rest.at(-1)(),
    get: name => name === 'credentials' ? { resolve: async () => ({ value: key }), listRecords: async () => [] } : ctx.get(name),
    llm: { registerConfigurableProviders: () => ({ replace: nothing }), registerModelDiscovery: nothing,
      registerAdapter(_routes, made) { adapter = made; return { replace: nothing } } },
  }
  return {
    async set(models, relay) {
      if (!models) {
        const fiber = registration
        registration = undefined
        return fiber?.fiber.dispose()
      }
      key = relay.key
      providers = Config({ providers: { [VORA_MODELS]: {
        displayName: 'Vora', api: 'openai-completions', baseURL: relay.url, apiKeyEnv: KEY_NAME, reasoning: 'high', models: models.map(describe),
      } } }).providers.get()
      if (!adapter) apply(own, { providers: { get: () => providers } })
      if (registration) return registration.handle.replace([VORA_MODELS])
      const next = {}
      next.fiber = ctx.plugin({ name: 'vora-models', inject: ['llm'], apply(scope) { next.handle = scope.llm.registerAdapter([VORA_MODELS], adapter) } })
      await next.fiber
      registration = next
    },
  }
}

/**
 * @typedef {'signed-out' | 'closed' | 'sign-in' | 'open' | 'unknown'} State `closed`: not open to this account.
 *   `sign-in`: signed in before the app asked for the token this needs. `unknown`: Vora has not answered yet.
 * @param {object} options
 * @param {object} options.ctx Live Profile.
 * @param {string} options.runtime
 * @param {{ signedIn: boolean, view(): object, accessToken(): Promise<string> }} options.account The Vora session; its token only reads here.
 * @param {(operation: string, payload: object) => Promise<object>} options.desktop Answers `models/relay` (apps/desktop/models-relay.mjs).
 * @param {string} options.dataHome Keeps the last list, so that a conversation can go on before Vora has answered.
 * @param {string} options.origin
 * @param {typeof globalThis.fetch} [options.fetch]
 */
export async function createVoraModels({ ctx, runtime, account, desktop, dataHome, origin, fetch = globalThis.fetch }) {
  const file = join(dataHome, 'vora-models.json')
  const source = await mount(ctx, runtime)
  const closing = new AbortController()
  const owner = () => account.signedIn ? account.view().account?.id ?? null : null
  // Whose models are shown, and which.
  let state = 'unknown', holder = null, shown = null, work = null, again = false

  async function read(path) {
    const answer = await fetch(origin + '/api/v1/vora/llm/' + path, { headers: { authorization: 'Bearer ' + await account.accessToken() },
      redirect: 'error', signal: AbortSignal.any([closing.signal, AbortSignal.timeout(TIMEOUT_MS)]) })
    if (!answer.ok) throw Object.assign(Error('refused'), { code: 'HTTP_' + answer.status })
    return (await answer.json()).data
  }

  async function show(models, relay) {
    const now = models && JSON.stringify([models, relay.url])
    if (now === shown) return
    await source.set(models, relay)
    shown = now
  }
  const hide = async next => {
    state = next
    await show(null)
  }

  async function update() {
    const user = owner()
    if (!user) return hide('signed-out')
    if (holder !== user) { await hide('unknown'); holder = user }
    const { available, models } = await read('models')
    const relay = await desktop('models/relay', {})
    // Someone else, or nobody, may be signed in by now: that change asks again.
    if (closing.signal.aborted || owner() !== user) return
    if (!available || !Array.isArray(models) || !models.length || !models.every(isModel)) {
      rmSync(file, { force: true })
      return hide('closed')
    }
    writePrivateFile(file, JSON.stringify({ owner: user, models }) + '\n')
    if (!relay.signedIn) return hide('sign-in')
    await show(models, relay)
    state = 'open'
  }

  // What was last known stays while Vora cannot be reached.
  function refresh() {
    if (work) { again = true; return work }
    work = (async () => {
      do {
        again = false
        await update().catch(error => { if (!closing.signal.aborted) console.warn('Vora models could not be read:', error.code ?? error) })
      } while (again && !closing.signal.aborted)
    })().finally(() => { work = null })
    return work
  }

  try {
    const kept = JSON.parse(readFileSync(file, 'utf8'))
    if (kept.owner === owner() && kept.models.every(isModel)) {
      const relay = await desktop('models/relay', {})
      if (relay.signedIn) { await show(kept.models, relay); holder = kept.owner; state = 'open' }
    }
  } catch (error) { if (error.code !== 'ENOENT') console.warn('Vora models: the last list was not used:', error.code ?? error) }
  void refresh()

  return {
    get open() { return state === 'open' },
    /** Someone signed in or out: nothing of the one before may stay. */
    accountChanged() {
      if (closing.signal.aborted) return
      if (!owner()) { state = 'signed-out'; rmSync(file, { force: true }) }
      void refresh()
    },
    /** @returns {Promise<{ state: State, usage: { usedPercent: number, resetsAt: number } | null }>} Read anew. */
    async view() {
      await refresh()
      if (state !== 'open') return { state, usage: null }
      const usage = await read('usage').catch(() => null)
      return { state, usage: usage?.limit_cny > 0 ? { usedPercent: Math.min(100, usage.spent_cny / usage.limit_cny * 100), resetsAt: usage.resets_at * 1000 } : null }
    },
    async close() {
      closing.abort()
      await work
    },
  }
}
