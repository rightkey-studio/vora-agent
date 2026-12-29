/** Where this computer's network comes out, as Vora's server sees it: some engines are not offered everywhere, and their rows say so. */

const TIMEOUT_MS = 6000

/**
 * @param {object} options
 * @param {string} options.origin Vora's address.
 * @param {typeof fetch} options.fetch Goes through the system's proxy, as the browser the user signs in with does.
 * @returns {() => Promise<string | null>} The two-letter code of the country or region (`CN` is the mainland alone), null when it is not known. Nothing goes along but the request itself.
 */
export function createRegion({ origin, fetch }) {
  return async () => {
    try {
      const response = await fetch(new URL('/api/v1/vora/network-region', origin).href, { credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) })
      if (!response.ok) return null
      const { data } = await response.json()
      return /^[A-Z]{2}$/u.test(data?.region) ? data.region : null
    } catch { return null } // Offline, or a server that does not know the question yet: then nothing is said.
  }
}
