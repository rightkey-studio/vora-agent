/** How to reach Vora: what the console keeps for the website, which shows the same (micro-service docs/frontend-api/support.md). */

const TIMEOUT_MS = 10_000
/** A code is drawn at 512 px; anything near this size is not one. */
const PICTURE_BYTES = 2 * 1024 * 1024
const PICTURES = new Set(['image/png', 'image/jpeg', 'image/webp'])
/** A contact meant for another product can stand in the list as well; its code begins with that product's name. */
const OWN = 'vora_'

/**
 * @param {object} options
 * @param {string} options.origin Vora's address.
 * @param {typeof fetch} options.fetch Goes through the system's proxy.
 * @returns {() => Promise<Array<{ code: string, kind: 'email' | 'qr', label: string, description: string, value: string, image: string | null }>>}
 *   In the console's order. A picture comes along as a data URL, for the page reads nothing from the network; null when it could not be read. Rejects without the list.
 */
export function createContacts({ origin, fetch }) {
  const secure = new URL(origin).protocol === 'https:'
  const read = async url => {
    const response = await fetch(url, { credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!response.ok) throw new Error(`contacts: ${response.status}`)
    return response
  }
  async function picture(address) {
    try {
      if (secure && new URL(address).protocol !== 'https:') return null
      const response = await read(address), type = response.headers.get('content-type')?.split(';')[0].trim()
      if (!PICTURES.has(type) || Number(response.headers.get('content-length')) > PICTURE_BYTES) return null
      const bytes = Buffer.from(await response.arrayBuffer())
      return bytes.length <= PICTURE_BYTES ? `data:${type};base64,${bytes.toString('base64')}` : null
    } catch { return null } // The page offers to read it again.
  }
  return async () => {
    const { data } = await (await read(new URL('/api/v1/public/support/contacts?product=vora', origin).href)).json()
    if (!Array.isArray(data?.contacts)) throw new Error('contacts: no list')
    const own = data.contacts.filter(item => typeof item?.code === 'string' && item.code.startsWith(OWN) && (item.kind === 'EMAIL' ? item.value : item.kind === 'QRCODE' && item.image_url))
    return Promise.all(own.map(async ({ code, kind, label = '', description = '', value = '', image_url: address }) => ({
      code, kind: kind === 'EMAIL' ? 'email' : 'qr', label, description, value, image: kind === 'EMAIL' ? null : await picture(address),
    })))
  }
}
