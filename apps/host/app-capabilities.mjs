/** What Vora's built-in Apps, which import neither Cordis nor DSH services, give the partners: tools and skills, whichever engine runs them. */

/**
 * @param {{ products: { provide: Function } }} partners
 * @returns {{ provideCapabilities(owner: string, capabilities: { id?: string, description?: string, tools?: object[], skills?: string[] }): () => void }}
 */
export function createAppCapabilities({ products }) {
  return { provideCapabilities: (owner, capabilities) => products.provide(owner, capabilities) }
}
