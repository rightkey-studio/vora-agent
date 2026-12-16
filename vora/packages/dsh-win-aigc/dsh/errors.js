// Domain errors, path redaction, and lossless-JSON normalization for dsh-win-aigc Host.

const WIN_ABS_PATH_RE = /(?<![A-Za-z0-9_])[A-Za-z]:(?:\\|\/(?!\/))[^\s"'<>|;；,，）)\]]*/gu
const UNC_PATH_RE = /\\\\[^\s"'<>|;；,，）)\]]+/gu
const POSIX_ABS_PATH_RE = /(?<![A-Za-z0-9_.:/-])\/(?:Users|home|tmp|var|private|opt|etc|mnt|Volumes)\/[^\s"'<>|;；,，）)\]]+/gu

export class WinAigcError extends Error {
  constructor(code, message, details = {}) {
    super(sanitizeText(message))
    this.name = 'WinAigcError'
    this.code = typeof code === 'string' && code ? code : 'win_aigc_error'
    this.details = isPlainObject(details) ? sanitizeDetails(details) : {}
  }
}

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function sanitizeText(value) {
  return String(value ?? '')
    .replace(WIN_ABS_PATH_RE, '<local-path>')
    .replace(UNC_PATH_RE, '<local-path>')
    .replace(POSIX_ABS_PATH_RE, '<local-path>')
}

export function sanitizeDetails(value) {
  if (typeof value === 'string') return sanitizeText(value)
  if (Array.isArray(value)) return value.map((item) => sanitizeDetails(item))
  if (isPlainObject(value)) {
    const out = {}
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) continue
      out[key] = sanitizeDetails(item)
    }
    return out
  }
  return value
}

/**
 * Convert a value into canonical lossless JSON (no undefined keys, no non-finite numbers)
 * so DSH tool output validation never rejects a response (KB-020 / KB-075).
 */
export function toLosslessJson(value) {
  if (value === null || value === undefined) return null
  if (typeof value === 'boolean' || typeof value === 'string') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (Array.isArray(value)) return value.map((item) => toLosslessJson(item))
  if (typeof value === 'object') {
    const out = {}
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) continue
      out[key] = toLosslessJson(item)
    }
    return out
  }
  return String(value)
}
