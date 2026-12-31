import { PartnerError } from '../partners/errors.js'

// The time zone of the device a person wrote an input on. Engines give the
// model the current time in it, so "today" and "tomorrow" mean the person's
// days. A zone is stored and read again by another process, so only its
// canonical name is kept: UTC or an IANA Area/Location name, as DSH accepts
// a browser's zone at its own prompt boundary.
const IANA_TIME_ZONE = /^[A-Za-z][A-Za-z0-9_+.-]*(?:\/[A-Za-z0-9_+.-]+)+$/

/**
 * @param {unknown} value - the zone a client reported, or nothing.
 * @returns {string | undefined} the canonical zone; undefined when none was given.
 * @throws {PartnerError} `invalid-time-zone` for a value that names no usable zone.
 */
export function inputTimeZone(value) {
  if (value === undefined || value === null) return undefined
  const invalid = () => new PartnerError('invalid-time-zone', '时区必须是 UTC 或有效的 IANA 时区名')
  if (typeof value !== 'string' || !value || value.trim() !== value || (value !== 'UTC' && !IANA_TIME_ZONE.test(value))) throw invalid()
  let canonical
  try { canonical = new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone } catch { throw invalid() }
  if (canonical !== 'UTC' && !IANA_TIME_ZONE.test(canonical)) throw invalid()
  return canonical
}
