import { randomUUID } from 'node:crypto'

const CAPACITY = 4000
const HOLD_MS = 20_000

// The conductor's live events for clients that can only ask, never be told:
// per chat, every event after a cursor, held until one arrives or the hold
// ends. A cursor names the process it came from, so one kept across a Host
// restart, or one older than the events still kept, asks the client for a
// fresh snapshot instead of silently skipping events. The text and reasoning
// streamed so far in the running step are kept too, so a snapshot taken
// mid-stream shows them.
export class PartnerFeed {
  constructor(conductor, { capacity = CAPACITY, holdMs = HOLD_MS } = {}) {
    this.conductor = conductor
    this.capacity = capacity
    this.holdMs = holdMs
    this.epoch = randomUUID()
    this.channels = new Map()
    this.closed = false
  }

  channel(chatId) {
    let channel = this.channels.get(chatId)
    if (!channel) {
      channel = { events: [], first: 1, last: 0, waiters: new Set(), streaming: { text: '', reasoning: '' } }
      channel.stop = this.conductor.subscribe(chatId, event => this.push(channel, event))
      this.channels.set(chatId, channel)
    }
    return channel
  }

  push(channel, event) {
    const { streaming } = channel
    if (event.type === 'delta') streaming[event.block === 'reasoning' ? 'reasoning' : 'text'] += event.text
    // What a task under way adds is no part of the reply being streamed (quick.js).
    else if (event.type === 'message' && event.message.content.work) { /* nothing streamed ends */ }
    else if (event.type === 'message' && event.message.role === 'assistant') streaming.text = ''
    else if (event.type === 'message' && event.message.role === 'thinking') streaming.reasoning = ''
    else if (event.type === 'turn-end' || event.type === 'quick' && !event.running || event.type === 'assigned') Object.assign(streaming, { text: '', reasoning: '' })
    channel.last += 1
    // What a client has of a chat that was cleared is gone, so it loads the chat again.
    if (event.type === 'cleared') {
      Object.assign(streaming, { text: '', reasoning: '' })
      channel.events = []
      channel.first = channel.last + 1
    } else channel.events.push({ seq: channel.last, event })
    if (channel.events.length > this.capacity) {
      channel.events.shift()
      channel.first += 1
    }
    for (const wake of channel.waiters) wake()
  }

  // Where a client that has just read the snapshot continues, and what was streamed so far.
  watch(chatId) {
    const channel = this.channel(chatId)
    return { cursor: { epoch: this.epoch, seq: channel.last }, streaming: { ...channel.streaming } }
  }

  // Events after `cursor`, waiting up to the hold for the first one. An empty
  // list means the hold ended; `reset` means the client must reload.
  async wait(chatId, cursor, signal) {
    const channel = this.channel(chatId)
    const after = () => {
      if (cursor?.epoch !== this.epoch || !Number.isSafeInteger(cursor.seq) || cursor.seq > channel.last || cursor.seq < channel.first - 1) return { reset: true }
      const events = channel.events.slice(cursor.seq - channel.first + 1)
      return { cursor: { epoch: this.epoch, seq: channel.last }, events }
    }
    const ready = after()
    if (ready.reset || ready.events.length > 0 || this.closed || signal?.aborted) return ready
    await new Promise(resolve => {
      const done = () => {
        clearTimeout(timer)
        channel.waiters.delete(done)
        signal?.removeEventListener('abort', done)
        resolve()
      }
      const timer = setTimeout(done, this.holdMs)
      channel.waiters.add(done)
      signal?.addEventListener('abort', done, { once: true })
    })
    return after()
  }

  close() {
    this.closed = true
    for (const channel of this.channels.values()) {
      channel.stop()
      for (const wake of channel.waiters) wake()
    }
    this.channels.clear()
  }
}
