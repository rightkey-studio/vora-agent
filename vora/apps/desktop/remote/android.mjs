/** The Android app that can be downloaded now, from the list of releases the website offers its own downloads from. */
import { failure } from '../../host/state.mjs'

const TIMEOUT_MS = 10_000
const TAG = /^mobile-v(\d+)\.(\d+)\.(\d+)$/u

/**
 * @param {{ origin: string, fetch?: typeof globalThis.fetch, signal?: AbortSignal }} options `origin` is Vora's web origin.
 * @returns {Promise<{ version: string, size: string } | null>} The newest published app, or null while there is none. A release still being uploaded does not count.
 */
export async function findAndroid({ origin, fetch = globalThis.fetch, signal }) {
  const timer = AbortSignal.timeout(TIMEOUT_MS)
  let list
  try {
    const response = await fetch(origin + '/agent/releases.json', { method: 'GET', redirect: 'error', headers: { Accept: 'application/json' }, signal: signal ? AbortSignal.any([signal, timer]) : timer })
    if (response.status === 200) list = await response.json()
  } catch { throw failure(signal?.aborted ? 'cancelled' : 'offline') /* No answer, or one that is no JSON. */ }
  if (!Array.isArray(list)) throw failure('vora-unavailable')
  const found = list.flatMap(release => {
    const numbers = !release?.draft && TAG.exec(release?.tag_name)?.slice(1).map(Number)
    const file = numbers && release.assets?.find(asset => asset.state === 'uploaded' && asset.name.endsWith('.apk'))
    return file ? [{ numbers, size: `${Math.round(file.size / 1e6)} MB` }] : []
  }).sort(({ numbers: a }, { numbers: b }) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])
  return found.length ? { version: found[0].numbers.join('.'), size: found[0].size } : null
}
