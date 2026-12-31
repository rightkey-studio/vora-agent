/** Which web addresses the workspace browser opens, and which only the system browser does. */

const parsed = input => typeof input === 'string' && input.length <= 8192 && URL.canParse(input) ? new URL(input) : null

/**
 * @param {string} input Untrusted web address.
 * @returns {boolean} Whether a guest may request this HTTPS resource.
 */
export function publicAddress(input) {
  const url = parsed(input)
  if (!url) return false
  const host = url.hostname.replace(/\.$/u, '')
  // The parser writes every IPv4 spelling as four numbers and every IPv6 one in brackets.
  return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
    host.includes('.') && !/^[\d.]+$/u.test(host) && !host.startsWith('[') && !/\.(?:localhost|local|internal|lan|home|test|invalid)$/iu.test(host)
}

/**
 * @param {string} input Untrusted web address.
 * @returns {URL | null} The address when it is written as a literal loopback HTTP(S) URL.
 */
export function localAddress(input) {
  const url = parsed(input)
  if (!url || !/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?(?:[/?#]|$)/iu.test(input)) return null
  return url.username || url.password || url.port === '0' ? null : url
}

/**
 * @param {string} input Untrusted web address.
 * @returns {URL | null} The address when the system browser may be handed it: HTTP(S) without credentials.
 */
export function webLink(input) {
  const url = parsed(input)
  return url && /^https?:$/u.test(url.protocol) && url.hostname && !url.username && !url.password ? url : null
}
