/** Independent desktop adapters for Vora settings and the engine model catalog. */
import { readChangelog } from '../../packages/changelog/index.mjs'
import { OFFICIAL_KEY as ref, OFFICIAL_PROVIDER as builtin, providerKey } from '../../packages/runtime-adapter/provider-keys.mjs'
import { failure } from './state.mjs'
import { hub } from './hub.mjs'

const metadata = () => ({ locale: 'zh-CN', version: process.env.DSH_CLIENT_VERSION, timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60 })
const pending = new Set(['initializing', 'waiting-browser', 'exchanging', 'committing'])

/**
 * @param {object} owner Live desktop Profile and install root.
 * @returns {Function} Operation dispatcher for the validated preferences namespace.
 */
export function createPreferences({ ctx, runtime, partners, voraModels = null }) {
  const describe = ns => ctx.settings.describe({ redactSecrets: true }).find(row => row.ns === ns)
  const account = ctx.deepseekAccount
  const presets = ctx.agentPresets
  const conductor = partners?.conductor ?? ctx.assistantPartners?.conductor
  if (conductor) conductor.defaultRoute.preset = presets.defaultId
  async function models() {
    const { value, revision } = describe('llm-pi-ai')
    const entries = await Promise.all(Object.entries(value.providers).map(async ([name, profile]) => ({
      name, label: profile.displayName ?? name, models: profile.models?.map(item => item.id) ?? [],
      managed: profile.apiKeyEnv === providerKey(name),
      configured: profile.apiKeyEnv ? (await ctx.credentials.describe(profile.apiKeyEnv)).configured : null,
    })))
    const { configured, source } = await ctx.credentials.describe(ref)
    const { status, attempt } = await account.getState()
    if (ctx.llm.listProviders().some(item => item.id === builtin)) entries.unshift({
      name: builtin, label: 'DeepSeek', managed: false, configured, models: [],
    })
    // Only a key another engine can run on says which one does.
    const movable = partners?.keys.movable() ?? []
    for (const entry of entries) if (entry.configured && movable.includes(entry.name)) entry.engine = partners.keys.engineOf(entry.name)
    const waiting = pending.has(attempt?.phase)
    // A source that just became usable may be the one new and open conversations without a model of their own take.
    const vora = Boolean(voraModels?.open)
    if (partners && !waiting && (configured || vora || status !== 'signed-out')) await partners.settings.defaultModel()
    return { attemptId: attempt?.id, revision, entries, configured, source, status, vora, chosen: partners?.settings.defaultChoice.read() ?? null,
      phase: attempt?.phase, waiting }
  }
  // What the default model can be and is: the model lists of every engine, the user's choice and the one new tasks take,
  // and the starred models, which the model menu of a conversation shares.
  async function defaultModel() {
    const { chosen, current } = await partners.settings.defaultModel()
    const { sources } = await partners.settings.catalog()
    return { chosen, current, favorites: partners.settings.picks.read().favorites, sources: sources.filter(source => source.models.length)
      .map(({ engine, id, name, models }) => ({ engine, id, name, models: models.map(({ id, name, description }) => ({ id, name, ...(description ? { description } : {}) })) })) }
  }
  const isDefault = name => {
    const chosen = partners.settings.defaultChoice.read()
    return chosen?.engine === partners.keys.engineOf(name) && chosen?.provider === name
  }
  return async function preferences(operation, payload, signal) {
    const { id, name, revision } = payload
    switch (operation) {
      case 'preferences/plugins': return hub(ctx, signal)
      case 'preferences/configure': return hub(ctx, signal, { action: 'save-config', ...payload })
      case 'preferences/changes': return readChangelog()
      case 'preferences/presets': return presets.remoteExportList()
      case 'preferences/preset/read': return presets.readDocument(id)
      case 'preferences/preset/default': {
        const row = describe('agent-preset-registry')
        if (!row || (await presets.resolve(id)).broken) throw failure('invalid-argument')
        await ctx.settings.update(row.ns, { selectedDefault: id }, row.revision)
        if (presets.defaultId !== id) throw failure('conflict')
        conductor.defaultRoute.preset = id
        return presets.remoteExportList()
      }
      case 'preferences/models': return models()
      case 'preferences/default-model': return defaultModel()
      case 'preferences/vora': return await voraModels?.view() ?? { state: 'closed', usage: null }
      case 'preferences/key':
        if (payload.key) await ctx.credentials.set(ref, payload.key)
        else await ctx.credentials.unset(ref)
        partners?.keys.changed(builtin, { removed: !payload.key })
        return models()
      case 'preferences/provider/add':
      case 'preferences/provider/remove': {
        const row = ctx.settings.describe().find(row => row.ns === 'llm-pi-ai')
        if (revision !== row.revision) throw failure('conflict')
        const providers = { ...row.user?.providers }
        const key = providerKey(name)
        if (operation.endsWith('/remove')) {
          if (providers[name]?.apiKeyEnv !== key || isDefault(name)) throw failure('access-denied')
          delete providers[name]
          await ctx.settings.replace(row.ns, { ...row.user, providers }, revision)
          await ctx.credentials.unset(key)
          partners.keys.changed(name, { removed: true })
        } else {
          if (Object.hasOwn(row.value.providers, name) || ctx.llm.listProviders().some(item => item.id === name)) throw failure('conflict')
          providers[name] = { apiKeyEnv: key, api: payload.api, baseURL: payload.url, models: payload.models.map(id => ({ id })) }
          await ctx.settings.replace(row.ns, { ...row.user, providers }, revision)
          try { await ctx.credentials.set(key, payload.key) }
          catch (error) {
            await ctx.settings.replace(row.ns, row.user ?? {}, revision + 1)
            throw error
          }
        }
        return models()
      }
      case 'preferences/provider/engine': {
        try { await partners.keys.assign(name, payload.engine) }
        catch (error) { throw error?.code === 'engine-unavailable' ? failure('invalid-argument') : error }
        return models()
      }
      case 'preferences/model/select': {
        try { await partners.settings.chooseDefaultModel(payload) }
        catch (error) { throw error?.code === 'invalid-route' ? failure('invalid-argument') : error }
        return models()
      }
      case 'preferences/deepseek/details': {
        const [profile, balance] = await Promise.all([account.getProfile(metadata()), account.getBalance(metadata())])
        return { links: (await account.getState()).links, profile: profile?.status === 'ready' ? profile.value : 'failed',
          balance: balance?.status === 'ready' ? { wallets: balance.value, bonus: balance.bonusWallets } : 'failed' }
      }
      case 'preferences/deepseek/start': {
        // The system browser must not activate the machine's legacy dsh:// handler.
        await account.startSignIn(metadata(), ctx.webServer.getOrigin(), 'web')
        return models()
      }
      case 'preferences/deepseek/authorize': {
        const { attempt } = await account.getState()
        return attempt?.phase === 'waiting-browser' ? attempt.authorizeUrl : null
      }
      case 'preferences/deepseek/cancel': {
        const { attempt } = await account.getState()
        if (attempt) await account.cancelSignIn(attempt.id)
        return models()
      }
      case 'preferences/deepseek/sign-out': {
        await account.signOut(metadata())
        return models()
      }
      default: throw failure('unsupported-operation')
    }
  }
}
