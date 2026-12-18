/**
 * Engine-neutral capability interface for Vora built-in Apps.
 *
 * Bridges Vora Apps (which must never import Cordis or DSH services) to Vora's
 * main assistant tools/skills registry and single-shot model completion across
 * whichever engine runs Vora (DSH or Codex).
 */

/**
 * Create the Vora App capability host backed by `assistantPartners`.
 * @param {{ products: { provide: Function }, conductor: { mainModelRoute: Function, completeMainText: Function } }} partners
 * @returns {{
 *   provideCapabilities(owner: string, capabilities: { tools?: object[], skills?: string[] }): () => void,
 *   resolveMainModel(): { engine: string, provider?: string, model: string, reasoningEffort?: string },
 *   completeMainText(request: { system: string, prompt: string, maxTokens?: number, temperature?: number, signal: AbortSignal }): Promise<{ text: string, model: string }>,
 * }}
 */
export function createAppCapabilities(partners) {
  if (!partners?.products || !partners?.conductor) {
    throw new TypeError('app-capabilities requires assistantPartners with products and conductor')
  }
  const { products, conductor } = partners
  return {
    provideCapabilities(owner, capabilities) {
      return products.provide(owner, capabilities)
    },
    resolveMainModel() {
      return conductor.mainModelRoute()
    },
    completeMainText(request) {
      return conductor.completeMainText(request)
    },
  }
}
