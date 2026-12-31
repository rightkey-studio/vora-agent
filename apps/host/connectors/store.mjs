/** The user's connectors with their keys, in one file only this Host reads. */
import { randomUUID } from 'node:crypto'
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const FORMAT = 1
const text = value => typeof value === 'string'
const pairs = value => value !== null && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every(text)
const readable = row => text(row?.id) && text(row.name) && text(row.prefix) && typeof row.enabled === 'boolean' &&
  (row.kind === 'remote' ? text(row.url) && text(row.key) && pairs(row.headers) : row.kind === 'local' && text(row.command) && Array.isArray(row.args) && row.args.every(text) && pairs(row.env))

/**
 * @param {string} file
 * @returns {{ connectors: object[], disconnected: string[] }} `disconnected` names the built-in connectors the user switched off.
 */
export function readConnectors(file) {
  let source
  try { source = readFileSync(file, 'utf8') } catch (error) {
    if (error.code === 'ENOENT') return { connectors: [], disconnected: [] }
    throw error
  }
  try {
    const { format, connectors, disconnected } = JSON.parse(source)
    if (format !== FORMAT || !Array.isArray(connectors) || !connectors.every(readable) || !Array.isArray(disconnected) || !disconnected.every(text)) throw new Error('unknown format')
    return { connectors, disconnected }
  } catch (error) {
    // Kept beside the new file: it may hold keys the user cannot get again.
    const kept = file + '.unreadable-' + Date.now()
    renameSync(file, kept)
    console.error(`connectors: ${file} could not be read and was kept as ${kept}: ${error.message}`)
    return { connectors: [], disconnected: [] }
  }
}

/** Replaces the file whole, so an interrupted write leaves the previous one. */
export function writeConnectors(file, { connectors, disconnected }) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const temporary = `${file}.${randomUUID()}.tmp`
  try {
    const handle = openSync(temporary, 'wx', 0o600)
    try { writeFileSync(handle, JSON.stringify({ format: FORMAT, disconnected, connectors }, null, 2) + '\n'); fsyncSync(handle) } finally { closeSync(handle) }
    renameSync(temporary, file)
  } catch (error) {
    rmSync(temporary, { force: true })
    throw error
  }
}
