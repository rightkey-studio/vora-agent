// Which account a model request is charged to, as far as the host can tell: providers count requests by account,
// and one account may serve several partners, groups and engines (AccountLimiter).

// Engines that ask with the API keys the user gave Vora.
const VORA_KEYS = new Set(['dsh', 'pi'])
// Engines signed in to one account of their own.
const OWN_ACCOUNT = new Set(['codex', 'antigravity'])

/**
 * @param {import('./interface.js').EngineRoute} route
 * @param {{ provider?: string } | null} [fallback] - the model the engine takes when the route names none.
 * @returns {string}
 */
export function accountOf(route, fallback = null) {
  if (OWN_ACCOUNT.has(route.engine)) return route.engine
  const provider = route.provider ?? fallback?.provider ?? ''
  return `${VORA_KEYS.has(route.engine) ? 'key' : route.engine}:${provider}`
}
