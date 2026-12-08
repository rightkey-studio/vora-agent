import { PLAYBACK_RATE } from './route.js'

// The native player accepts at most this much audio in one buffer.
const SOURCE_SAMPLES = PLAYBACK_RATE * 4

function floatBase64(pcm) {
  const samples = pcm.length / 2, out = Buffer.allocUnsafe(samples * 4)
  for (let index = 0; index < samples; index++) out.writeFloatLE(pcm.readInt16LE(index * 2) / 32768, index * 4)
  return out.toString('base64')
}

// Feeds a route's audio to the player and tells the route what was actually heard.
// A route decides where an interrupted reply resumes from these receipts, so they
// follow the player's completion callbacks rather than the moment audio was queued.
export class Playback {
  constructor({ media, route, onIdle = () => {}, now = Date.now }) {
    Object.assign(this, { media, route, onIdle, now })
    this.runs = new Map(); this.sources = new Map(); this.order = []; this.headStartedAt = 0
  }

  get active() { return this.order.length > 0 || [...this.runs.values()].some(run => !run.closed && !run.finished) }

  begin(runId, turnId) {
    if (this.runs.size >= 64) for (const [id, run] of this.runs) if (run.closed) this.runs.delete(id)
    this.runs.set(runId, { turnId, outstanding: 0, finished: false, closed: false })
  }

  chunk({ runId, turnId, chunkId, pcm }) {
    if (!this.runs.has(runId)) this.begin(runId, turnId)
    const run = this.runs.get(runId)
    if (run.closed || !pcm.length) return
    const chunk = { runId, chunkId, pending: 0, ms: pcm.length / 2 / PLAYBACK_RATE * 1000 }
    for (let offset = 0; offset < pcm.length; offset += SOURCE_SAMPLES * 2) {
      const sourceId = this.media.play(floatBase64(pcm.subarray(offset, offset + SOURCE_SAMPLES * 2)))
      this.sources.set(sourceId, chunk); chunk.pending++
    }
    if (!this.order.length) this.headStartedAt = this.now()
    this.order.push(chunk); run.outstanding++
  }

  end(runId) {
    const run = this.runs.get(runId)
    if (!run || run.closed) return
    run.finished = true
    this.drain(runId, run)
  }

  played(sourceId) {
    const chunk = this.sources.get(sourceId)
    if (!chunk) return
    this.sources.delete(sourceId)
    if (--chunk.pending) return
    this.order.splice(this.order.indexOf(chunk), 1)
    this.headStartedAt = this.now()
    const run = this.runs.get(chunk.runId)
    run.outstanding--
    this.route.played({ runId: chunk.runId, turnId: run.turnId, chunkId: chunk.chunkId })
    this.drain(chunk.runId, run)
  }

  drain(runId, run) {
    if (!run.finished || run.outstanding) return
    run.closed = true
    this.route.playbackDone({ runId, turnId: run.turnId })
    if (!this.active) this.onIdle()
  }

  // The player has one queue, so stopping one run silences everything behind it too.
  stop(runId, reason) { this.halt(reason, runId) }
  interrupt(reason) { this.halt(reason) }
  halt(reason, runId) {
    const head = this.order[0]
    const headMs = head ? Math.min(head.ms, Math.max(0, this.now() - this.headStartedAt)) : 0
    const affected = new Set(this.order.map(chunk => chunk.runId))
    if (runId !== undefined && this.runs.has(runId) && !this.runs.get(runId).closed) affected.add(runId)
    const idle = !this.active
    this.media.clear(); this.sources.clear(); this.order = []
    for (const id of affected) {
      const run = this.runs.get(id)
      run.closed = true; run.outstanding = 0
      this.route.playbackStopped({ runId: id, turnId: run.turnId, playedMs: head?.runId === id ? headMs : 0, reason })
    }
    if (runId === undefined) for (const run of this.runs.values()) run.closed = true
    if (!idle && !this.active) this.onIdle()
  }

  // Used when the route itself is gone: nothing is left to report to.
  reset() {
    this.media.clear(); this.sources.clear(); this.order = []; this.runs.clear()
  }
}
