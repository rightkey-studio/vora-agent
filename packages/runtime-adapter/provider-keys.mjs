/** The user's API keys, as DSH keeps them, for an engine other than DSH to run on. */

export const OFFICIAL_PROVIDER = 'deepseek-official'
/** How the user's two DeepSeek sources are told apart: the account they sign in with, and their own key. */
export const SOURCE_NAMES = Object.freeze({ 'deepseek-account': 'DeepSeek', [OFFICIAL_PROVIDER]: 'DeepSeek API' })
/** Vora's own models (apps/host/vora-models.mjs): no key of the user's. */
export const VORA_MODELS = 'vora'
export const OFFICIAL_KEY = 'DEEPSEEK_API_KEY'
const OFFICIAL_ORIGIN = 'https://api.deepseek.com'
const PROTOCOLS = new Set(['openai-completions', 'openai-responses', 'anthropic-messages'])

/** Where the key of a provider added in Settings → Model engines is kept. */
export const providerKey = name => 'VORA_MODEL_' + Buffer.from(name).toString('hex').toUpperCase()

const isOfficial = url => !url || (URL.canParse(url) && new URL(url).origin === OFFICIAL_ORIGIN)

// As DSH reads it: from the environment it was launched with, its `.env` files included.
const endpointOf = ctx => (ctx.get('launchEnvironment') ? ctx.get('launchEnvironment').get('DEEPSEEK_BASE_URL')?.value : process.env.DEEPSEEK_BASE_URL)

/**
 * @param {object} ctx - the Host's services: `settings` and `credentials`.
 * @returns what an engine needs of each key, without the key itself: DeepSeek's own, and the providers the user added.
 */
export function keySources(ctx) {
  const rows = ctx.settings.describe()
  const { providers = {} } = rows.find(row => row.ns === 'llm-pi-ai')?.value ?? {}
  // Known by the key it uses: DSH's DeepSeek adapters are named differently from release to release.
  const official = rows.find(row => row.ns.startsWith('llm-deepseek') && row.value.apiKeyEnv === OFFICIAL_KEY)
  const added = Object.entries(providers).filter(([name, { apiKeyEnv, api, baseURL, models }]) => apiKeyEnv === providerKey(name) && PROTOCOLS.has(api) && baseURL && models?.length)
  return [
    // A key for another endpoint than DeepSeek's own must not be sent to DeepSeek.
    ...(official && isOfficial(official.value.baseURL ?? endpointOf(ctx)) ? [{ id: OFFICIAL_PROVIDER, name: SOURCE_NAMES[OFFICIAL_PROVIDER], ref: OFFICIAL_KEY, catalog: 'deepseek' }] : []),
    ...added.map(([name, { displayName, apiKeyEnv, api, baseURL, models, defaultContextWindow, defaultMaxTokens, defaultInput }]) => ({
      id: name, name: displayName ?? name, ref: apiKeyEnv, api, url: baseURL,
      models: models.map(({ id, name: label, contextWindow, maxTokens, input }) => ({ id, name: label ?? id, contextWindow: contextWindow ?? defaultContextWindow, maxTokens: maxTokens ?? defaultMaxTokens, input: input?.length ? input : defaultInput })),
    })),
  ]
}

/** The sources whose key is there, each with it. */
export async function resolvedKeys(ctx, sources) {
  const keys = await Promise.all(sources.map(async ({ ref, ...source }) => ({ ...source, key: (await ctx.credentials.resolve(ref))?.value })))
  return keys.filter(source => source.key)
}
