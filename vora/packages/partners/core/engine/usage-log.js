// What each message of a chat cost its model, as the engine counted it, in a small file beside the message's context
// (message-context.js). A message takes one request or more; the last one says how full the model's window was left.

import { appendFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'

const FILE = 'usage.jsonl'

/**
 * @typedef {object} MessageUsage
 * @property {string} clientId - the message.
 * @property {boolean} [quick] - whether the quick model read it.
 * @property {string} engine
 * @property {string | null} model
 * @property {number} at - when its last request was counted, in milliseconds.
 * @property {number} used - the tokens in the model's window after that request.
 * @property {number | null} window
 * @property {number | null} input - what that request sent; null for an engine that only says how full it is.
 * @property {number | null} cached - the part of it the provider still had.
 * @property {number} output - what the model wrote in all its requests.
 * @property {number} requests - 0 for an engine that does not count them.
 * @property {{ input: number, cached: number }} total - what all its requests sent.
 */

/**
 * @param {MessageUsage | undefined} row - the message's requests so far.
 * @param {{ clientId: string, engine: string, model: string | null, at: number }} message
 * @param {{ used: number, window?: number | null, input?: number, cached?: number, output?: number }} counted - one more request.
 * @returns {MessageUsage}
 */
export function withRequest(row, message, { used, window = null, input, cached = 0, output = 0 }) {
  const counts = input !== undefined
  return {
    ...message, used, window: window ?? row?.window ?? null,
    input: counts ? input : row?.input ?? null, cached: counts ? cached : row?.cached ?? null,
    output: (row?.output ?? 0) + output, requests: (row?.requests ?? 0) + (counts ? 1 : 0),
    total: { input: (row?.total.input ?? 0) + (input ?? 0), cached: (row?.total.cached ?? 0) + (counts ? cached : 0) },
  }
}

/** The usage of one chat's messages. Requests are added in memory; a message is written once its turn is over. */
export class UsageLog {
  constructor(root) {
    this.path = join(root, FILE)
    /** @type {Map<string, MessageUsage>} */
    this.rows = new Map()
    this.unwritten = new Set()
    let lines = []
    try { lines = readFileSync(this.path, 'utf8').split('\n') } catch (error) { if (error.code !== 'ENOENT') throw error }
    for (const line of lines) {
      // The line a crash cut short is the only one that does not parse.
      try { const row = JSON.parse(line); this.rows.set(row.clientId, row) } catch { continue }
    }
  }

  get(clientId) { return this.rows.get(clientId) ?? null }

  /** The last message counted, of the working model where it has read any; null without one. */
  get latest() {
    const rows = [...this.rows.values()], working = rows.filter(row => !row.quick)
    return (working.length ? working : rows).reduce((last, row) => !last || row.at >= last.at ? row : last, null)
  }

  add(message, counted) {
    this.rows.set(message.clientId, withRequest(this.rows.get(message.clientId), message, counted))
    this.unwritten.add(message.clientId)
  }

  /** @param {MessageUsage[]} rows - as the engine's own record has them; what was counted here stays. */
  restore(rows) {
    for (const row of rows.filter(row => !this.rows.has(row.clientId))) {
      this.rows.set(row.clientId, row)
      this.unwritten.add(row.clientId)
    }
    this.settle()
  }

  /** Writes what was counted since the last time. */
  settle() {
    if (!this.unwritten.size) return
    const rows = [...this.unwritten].map(id => JSON.stringify(this.rows.get(id)))
    this.unwritten.clear()
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 })
    // The leading line break ends a line a crash cut short.
    appendFileSync(this.path, `\n${rows.join('\n')}`, { mode: 0o600 })
  }

  /** Forgets every message, on disk as well. */
  clear() {
    this.rows.clear()
    this.unwritten.clear()
    rmSync(this.path, { force: true })
  }
}
