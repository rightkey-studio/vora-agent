/**
 * What the user sent and the Host has not shown yet. A message stands here from the moment it is sent, so its bubble needs no answer to
 * appear; it leaves once the conversation read from the Host has it. It outlives the page that sent it: another conversation may be open
 * by the time it arrives. Tried again it is the same message, by its `clientId`, so it is never there twice.
 */
import { ApiError } from '../../../packages/client-api/index.mjs'
import { sentReference } from '../../../packages/partners/core/conversations/link.js'

/** Codes that say a message was not taken. After any other failure the Host is asked what became of it. */
export const REFUSED = new Set(['invalid-argument', 'access-denied', 'unsupported-operation', 'not-found', 'invalid-input', 'invalid-attachment', 'partner-unavailable', 'model-unavailable'])

export const withoutMeta = file => file.conversation ? sentReference(file) : ({ name: file.name, ...(file.id ? { id: file.id } : { data: file.data }), ...(file.mediaType ? { mediaType: file.mediaType } : {}) })

const boxes = new Map()
const keyOf = id => 'outbox:' + id

/** Words and quotes are kept over a restart; files are not, and such a message can only be written again. */
function restore(id) {
  let rows
  try { rows = JSON.parse(localStorage.getItem(keyOf(id))) } catch { /* SyntaxError: nothing usable is kept. */ }
  return Array.isArray(rows) ? rows.map(row => ({ ...row, images: [], files: [], state: 'failed' })) : []
}

/** The Host's answer to a message: whether it has it, or `false` when it does not or cannot be asked. */
async function arrived(ask, clientId) {
  for (;;) {
    try { return (await ask(clientId)).status !== 'unknown' }
    catch (error) { if (error.code !== 'timeout') return false }
  }
}

function open(id, { deliver, ask }) {
  let rows = restore(id)
  let working = false
  let count = 0
  const watchers = new Set()
  function set(next, result) {
    rows = next
    const kept = rows.filter(row => row.state !== 'sent').map(({ clientId, text, quote, at, steer, begins, images, files, lost }) => ({ clientId, text, quote, at, steer, ...(begins && { begins }), lost: lost || images.length + files.length > 0 }))
    if (kept.length) localStorage.setItem(keyOf(id), JSON.stringify(kept))
    else localStorage.removeItem(keyOf(id))
    for (const watcher of [...watchers]) watcher(result)
  }
  const change = (clientId, patch, result) => set(rows.map(row => row.clientId === clientId ? { ...row, ...patch } : row), result)
  // One at a time, in the order they were sent.
  async function work() {
    if (working) return
    working = true
    for (let row; (row = rows.find(item => item.state === 'sending'));) {
      let result, failure = null
      try { result = await deliver(row) }
      catch (error) {
        if (REFUSED.has(error.code)) failure = { reason: new ApiError(error.code).message }
        else if (!ask || !await arrived(ask, row.clientId)) failure = { reason: '' }
      }
      change(row.clientId, failure ? { state: 'failed', ...failure } : { state: 'sent', order: ++count }, failure ? undefined : result ?? {})
    }
    working = false
  }
  return {
    get rows() { return rows },
    /** How many the Host took so far: a conversation read from now on has all of these. */
    get taken() { return count },
    /** @returns {string} The `clientId` of the message, whose bubble may appear at once. */
    add(message) {
      const clientId = crypto.randomUUID()
      set([...rows, { images: [], files: [], quote: null, ...message, clientId, at: Date.now(), state: 'sending' }])
      void work()
      return clientId
    },
    /** Sends one that failed again; false when its files are gone. */
    again(clientId) {
      const row = rows.find(item => item.clientId === clientId)
      if (row?.state !== 'failed') return true
      if (row.lost) return false
      change(clientId, { state: 'sending', reason: undefined })
      void work()
      return true
    },
    /** @returns {object | undefined} The message, taken out: it is given up, or written again. */
    drop(clientId) {
      const row = rows.find(item => item.clientId === clientId)
      if (row) set(rows.filter(item => item !== row))
      return row
    },
    /** The conversation was cleared: what did not go out belonged to it. */
    clear() {
      const next = rows.filter(row => row.state !== 'failed')
      if (next.length !== rows.length) set(next)
    },
    /**
     * What a reading of the conversation holds.
     * @param {Set<string>} ids The `clientId`s in it.
     * @param {number} [taken] `taken` when it was asked for: whatever was sent before that is in it, or gone for good.
     */
    settle(ids, taken = 0) {
      const next = rows.filter(row => !ids.has(row.clientId) && !(row.state === 'sent' && row.order <= taken))
      if (next.length !== rows.length) set(next)
    },
    /** @param {(result?: object) => void} watcher Told of every change, with the Host's answer when a message was taken, empty when it was lost. */
    watch(watcher) {
      watchers.add(watcher)
      return () => watchers.delete(watcher)
    },
  }
}

/**
 * @param {string} id The conversation's.
 * @param {{ deliver: (message: object) => Promise<object>, ask?: (clientId: string) => Promise<{ status: string }> }} host How messages go
 *   out and how to ask for one whose answer was lost. Without `ask` it counts as failed until the conversation has it.
 */
export function outboxOf(id, host) {
  if (!boxes.has(id)) boxes.set(id, open(id, host))
  return boxes.get(id)
}

/** Nothing of a deleted conversation is sent or kept. */
export function forgetOutbox(id) {
  boxes.delete(id)
  localStorage.removeItem(keyOf(id))
}
