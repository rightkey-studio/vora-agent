/** An image element does not say why it failed. Asking for the address once more does. */

const WAITS_MS = [2000, 8000, 30_000]

const pause = (ms, signal) => new Promise(resolve => {
  const timer = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(timer); resolve() }, { once: true })
})

/**
 * Wait until a picture that failed to draw can be read again.
 * @param {string} src Same-origin address of the picture.
 * @param {number} failures How often it failed to draw, this time included. A file that keeps failing is given up.
 * @param {{ signal?: AbortSignal, fetch?: typeof globalThis.fetch, waits?: number[] }} [options]
 * @returns {Promise<boolean>} Whether to draw it again; false when it is gone, cancelled or out of tries.
 */
export async function recover(src, failures, { signal, fetch = globalThis.fetch, waits = WAITS_MS } = {}) {
  for (const wait of waits.slice(failures - 1)) {
    await pause(wait, signal)
    if (signal?.aborted) return false
    try {
      const response = await fetch(src, { signal })
      void response.body?.cancel().catch(() => {})
      if (response.ok) return true
      if (response.status < 500) return false
    } catch { /* No answer at all: the next wait decides. */ }
  }
  return false
}
