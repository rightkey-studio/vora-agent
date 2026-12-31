// Which Vora the Agent signs in to, and how. Production is the default; a local stack sets DSH_VORA_ORIGIN to the
// Vora web origin it serves (http://127.0.0.1:5392), which is also the OAuth issuer. DSH_VORA_PROVIDER=mock keeps the
// offline sign-in for working on the UI without a Vora server.
export const DEFAULT_ORIGIN = 'https://vora.rightkey.studio'

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])

export function voraOrigin(value = process.env.DSH_VORA_ORIGIN) {
  if (value === undefined || value.trim() === '') return DEFAULT_ORIGIN
  let url
  try { url = new URL(value.trim()) } catch { throw new Error('DSH_VORA_ORIGIN must be a URL such as https://vora.rightkey.studio') }
  // Tokens only travel over TLS, except to a Vora running on this computer.
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK.has(url.hostname))) {
    throw new Error('DSH_VORA_ORIGIN must be https, or http on this computer')
  }
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) throw new Error('DSH_VORA_ORIGIN must be an origin, without a path')
  return url.origin
}

export function providerName(value = process.env.DSH_VORA_PROVIDER) {
  const name = (value ?? '').trim() || 'vora'
  if (name !== 'vora' && name !== 'mock') throw new Error('DSH_VORA_PROVIDER must be vora or mock')
  return name
}
