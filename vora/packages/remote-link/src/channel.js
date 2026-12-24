/**
 * An encrypted, ordered message channel between two devices, over frames that
 * may be lost, changed or repeated on the way. Anything of that kind ends the
 * channel (onBroken); a new handshake replaces it.
 */
import { concat, readU32, writeU32 } from './bytes.js'

const CHUNK = 0
const ACK = 1
const CHUNK_BYTES = 16 * 1024
const WINDOW = 128 * 1024
const ACK_BYTES = WINDOW / 4
const ACK_DELAY = 200
const STALL_MS = 15_000
const MAX_PARTIAL = 8

export const MAX_MESSAGE_BYTES = 8 * 1024 * 1024
/** Lower goes first. Messages of one priority keep their order. */
export const PRIORITY = { control: 0, event: 1, bulk: 2 }

/** @typedef {{ id: number, bytes: Uint8Array, at: number, tag: unknown }} Outgoing */

export class Channel {
  /**
   * @param {{
   *   tx: import('./noise.js').Cipher, rx: import('./noise.js').Cipher,
   *   send: (ciphertext: Uint8Array) => void,
   *   onMessage: (value: any) => void,
   *   onBroken: (why: string) => void,
   *   stallMs?: number,
   * }} options
   */
  constructor({ tx, rx, send, onMessage, onBroken, stallMs = STALL_MS }) {
    this.tx = tx
    this.rx = rx
    this.sendFrame = send
    this.onMessage = onMessage
    this.onBroken = onBroken
    this.stallMs = stallMs
    this.closed = false
    this.nextId = 1
    /** @type {Outgoing[][]} */
    this.queues = [[], [], []]
    this.queuedBytes = [0, 0, 0]
    this.inFlight = 0
    this.unacked = 0
    /** @type {Map<number, { parts: Uint8Array[], size: number }>} */
    this.partial = new Map()
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.ackTimer = undefined
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.stallTimer = undefined
  }

  /**
   * Queues a message. tag names a group that dropQueued can take back.
   * @param {unknown} value @param {number} priority @param {unknown} [tag]
   */
  send(value, priority, tag) {
    if (this.closed) return
    const bytes = new TextEncoder().encode(JSON.stringify(value))
    if (bytes.length > MAX_MESSAGE_BYTES) throw Object.assign(new Error('message too large'), { code: 'TOO_LARGE' })
    this.queues[priority].push({ id: this.nextId, bytes, at: 0, tag })
    this.nextId = (this.nextId + 1) >>> 0
    this.queuedBytes[priority] += bytes.length
    this.pump()
  }

  /** Bytes of a priority not handed to the network yet. @param {number} priority */
  waiting(priority) {
    return this.queuedBytes[priority]
  }

  /** Takes back what has not begun to be sent. @param {number} priority @param {unknown} tag */
  dropQueued(priority, tag) {
    this.queues[priority] = this.queues[priority].filter((m) => {
      if (m.tag !== tag || m.at > 0) return true
      this.queuedBytes[priority] -= m.bytes.length
      return false
    })
  }

  pump() {
    while (!this.closed && this.inFlight < WINDOW) {
      const priority = this.queues.findIndex((q) => q.length > 0)
      if (priority < 0) return
      const m = this.queues[priority][0]
      const data = m.bytes.subarray(m.at, m.at + CHUNK_BYTES)
      const head = new Uint8Array(6)
      head[0] = CHUNK
      writeU32(head, 1, m.id)
      m.at += data.length
      this.queuedBytes[priority] -= data.length
      if (m.at === m.bytes.length) {
        head[5] = 1
        this.queues[priority].shift()
      }
      this.inFlight += data.length
      if (this.stallTimer === undefined) this.watchStall()
      this.sendFrame(this.tx.seal(concat(head, data)))
    }
  }

  watchStall() {
    clearTimeout(this.stallTimer)
    this.stallTimer = this.inFlight > 0 && !this.closed ? setTimeout(() => this.fail('stalled'), this.stallMs) : undefined
  }

  /** @param {Uint8Array} ciphertext */
  receive(ciphertext) {
    if (this.closed) return
    let plain
    try {
      plain = this.rx.open(ciphertext)
    } catch {
      return this.fail('undecryptable') // lost, changed, repeated or reordered
    }
    if (plain[0] === ACK && plain.length === 5) {
      const n = readU32(plain, 1)
      if (n > this.inFlight) return this.fail('bad ack')
      this.inFlight -= n
      this.watchStall()
      return this.pump()
    }
    if (plain[0] !== CHUNK || plain.length < 7) return this.fail('bad frame')
    this.takeChunk(readU32(plain, 1), plain[5] === 1, plain.subarray(6))
  }

  /** @param {number} id @param {boolean} last @param {Uint8Array} data */
  takeChunk(id, last, data) {
    const m = this.partial.get(id) ?? { parts: [], size: 0 }
    m.parts.push(data)
    m.size += data.length
    this.partial.set(id, m)
    if (m.size > MAX_MESSAGE_BYTES || this.partial.size > MAX_PARTIAL) return this.fail('message too large')
    this.unacked += data.length
    if (this.unacked >= ACK_BYTES) this.ack()
    else this.ackTimer ??= setTimeout(() => this.ack(), ACK_DELAY)
    if (!last) return
    this.partial.delete(id)
    let value
    try {
      value = JSON.parse(new TextDecoder().decode(concat(...m.parts)))
    } catch {
      return this.fail('bad message')
    }
    this.onMessage(value)
  }

  ack() {
    clearTimeout(this.ackTimer)
    this.ackTimer = undefined
    if (this.closed || this.unacked === 0) return
    const frame = new Uint8Array(5)
    frame[0] = ACK
    writeU32(frame, 1, this.unacked)
    this.unacked = 0
    this.sendFrame(this.tx.seal(frame))
  }

  /** @param {string} why */
  fail(why) {
    if (this.closed) return
    this.close()
    this.onBroken(why)
  }

  close() {
    this.closed = true
    clearTimeout(this.ackTimer)
    clearTimeout(this.stallTimer)
    this.queues = [[], [], []]
    this.partial.clear()
  }
}
