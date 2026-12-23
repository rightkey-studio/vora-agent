/** Connector drafts and operations shared by the settings page, the desktop broker and the Host. */

export const CONNECTOR_NAME_MAX = 40
export const CONNECTORS_PER_ADD = 32
const LINE_MAX = 8192
const SECRET_MAX = 16384

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/u
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/u
// Header values travel in one line; anything else would let a value add headers of its own.
const HEADER_VALUE = /^[\t\x20-\x7e\x80-\xff]*$/u

/** @returns {boolean} Whether a remote connector may use this address: https, or http on this computer. */
export function isServiceUrl(value) {
  if (typeof value !== 'string' || value.length > LINE_MAX || !URL.canParse(value)) return false
  const url = new URL(value)
  if (url.username || url.password || url.hash) return false
  return url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK.has(url.hostname))
}

/**
 * Split a start command the way a shell groups words. Backslashes stay literal, as Windows paths need; nothing is expanded.
 * @param {string} line
 * @returns {string[] | null} The program and its arguments, or null while a quote is open.
 */
export function splitCommand(line) {
  const words = []
  let word = null
  let quote = ''
  for (const char of line) {
    if (quote) {
      if (char === quote) quote = ''
      else word += char
    } else if (char === '"' || char === "'") {
      quote = char
      word ??= ''
    } else if (/\s/u.test(char)) {
      if (word !== null) words.push(word)
      word = null
    } else word = (word ?? '') + char
  }
  if (quote) return null
  if (word !== null) words.push(word)
  return words
}

/** The inverse of {@link splitCommand}. */
export function joinCommand(words) {
  return words.map(word => {
    if (word && !/[\s"']/u.test(word)) return word
    if (!word.includes('"')) return '"' + word + '"'
    return word.split("'").map(part => part && "'" + part + "'").join('"\'"')
  }).join(' ')
}

/**
 * Environment variables typed one `NAME=value` per line.
 * @returns {{ rows: { name: string, value: string }[] } | { error: 'env-line' | 'env-repeat', name: string }}
 */
export function parseEnvironment(text) {
  const rows = []
  for (const line of text.split(/\r?\n/u).map(row => row.trim()).filter(row => row && !row.startsWith('#'))) {
    const at = line.indexOf('=')
    const name = line.slice(0, at).trim()
    if (at < 1 || !ENV_NAME.test(name)) return { error: 'env-line', name: line.split('=')[0].slice(0, 40) }
    if (rows.some(row => row.name === name)) return { error: 'env-repeat', name }
    const value = line.slice(at + 1).trim()
    rows.push({ name, value: /^(["']).*\1$/u.test(value) && value.length > 1 ? value.slice(1, -1) : value })
  }
  return { rows }
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const pairs = value => value === undefined ? [] : record(value) && Object.values(value).every(item => ['string', 'number', 'boolean'].includes(typeof item))
  ? Object.entries(value).map(([name, item]) => ({ name, value: String(item) })) : null

/**
 * Connectors out of the `mcpServers` block other clients document.
 * @param {string} text
 * @returns {{ found: object[] } | { error: 'json' | 'servers' | 'server', name?: string }} Drafts ready to add, or what is wrong.
 */
export function readMcpConfig(text) {
  let value
  try { value = JSON.parse(text) } catch { return { error: 'json' } }
  if (!record(value)) return { error: 'servers' }
  const named = value.mcpServers ?? value.servers
  const servers = named ?? value
  if (!record(servers)) return { error: 'servers' }
  const entries = Object.entries(servers)
  const known = entries.filter(([, row]) => record(row) && (typeof row.command === 'string' || typeof (row.url ?? row.serverUrl) === 'string'))
  if (!known.length || (!named && known.length !== entries.length)) return { error: 'servers' }
  const found = []
  for (const [key, row] of entries) {
    const name = key.trim()
    const draft = typeof row?.command === 'string'
      ? { name, command: joinCommand([row.command, ...(Array.isArray(row.args) ? row.args.map(String) : [])]), env: pairs(row.env) }
      : { name, url: row?.url ?? row?.serverUrl, headers: pairs(row?.headers) }
    if (!isDraft(draft)) return { error: 'server', name }
    found.push(draft)
  }
  return { found }
}

const text = max => value => typeof value === 'string' && value.length <= max && !value.includes('\0')
const connectorName = value => text(CONNECTOR_NAME_MAX)(value) && value === value.trim() && value.length > 0 && !/[\x00-\x1f\x7f]/u.test(value)
const commandLine = value => text(LINE_MAX)(value) && Boolean(splitCommand(value)?.[0])
const unique = rows => new Set(rows.map(row => row.name.toLowerCase())).size === rows.length
const values = (name, value, keep) => rows => Array.isArray(rows) && rows.length <= 64 &&
  rows.every(row => record(row) && Object.keys(row).length === 2 && typeof row.name === 'string' && name.test(row.name) && ((keep && row.value === null) || value(row.value))) && unique(rows)
const headerValue = value => text(SECRET_MAX)(value) && HEADER_VALUE.test(value)
const only = (value, required, optional) => record(value) && required.every(key => Object.hasOwn(value, key)) &&
  Object.keys(value).every(key => required.includes(key) || optional.includes(key))

/**
 * One connector as the user describes it. `key` is sent as a bearer token.
 * @param {unknown} value
 * @param {{ keep?: boolean }} [options] `keep` lets an edit name an environment variable with `null` for its saved value.
 */
export function isDraft(value, { keep = false } = {}) {
  if (record(value) && Object.hasOwn(value, 'command')) {
    return only(value, ['name', 'command'], ['env']) && connectorName(value.name) && commandLine(value.command) &&
      (value.env === undefined || values(ENV_NAME, text(SECRET_MAX), keep)(value.env))
  }
  return only(value, ['name', 'url'], ['key', 'headers']) && connectorName(value.name) && isServiceUrl(value.url) &&
    (value.key === undefined || (typeof value.key === 'string' && value.key.length > 0 && headerValue(value.key) && !/\s/u.test(value.key))) &&
    (value.headers === undefined || values(HEADER_NAME, headerValue, false)(value.headers))
}

const connectorId = value => typeof value === 'string' && /^(?:vora|[0-9a-f-]{36})$/u.test(value)
const target = value => only(value, ['id'], []) && connectorId(value.id)

export const connectorOperations = {
  'connectors/list': value => only(value, [], []),
  'connectors/add': value => only(value, ['connectors'], []) && Array.isArray(value.connectors) && value.connectors.length > 0 &&
    value.connectors.length <= CONNECTORS_PER_ADD && value.connectors.every(row => isDraft(row)),
  'connectors/update': value => only(value, ['id', 'connector'], []) && connectorId(value.id) && isDraft(value.connector, { keep: true }),
  'connectors/connect': target,
  'connectors/disconnect': target,
  'connectors/remove': target,
}
