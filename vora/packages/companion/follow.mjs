/** Where the head points while it follows the pointer: nine directions on a 3 × 3 grid, one step at a time. */
const same = (a, b) => a.x === b.x && a.y === b.y
const apart = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
// A direction is entered further out than it is left, so a pointer on the line between two does not make her nod.
const ENTER = .38
const LEAVE = .24

/** @returns {-1 | 0 | 1} The step on one axis for a pointer at `value`, coming from `current`. */
export function axisStep(value, current) {
  if (!Number.isFinite(value)) return 0
  if (current && value * current > LEAVE) return current
  return value < -ENTER ? -1 : value > ENTER ? 1 : 0
}

/**
 * The clock every clip runs on, and the turns of the head on top of it. She turns between blinks only: the frames in
 * between two directions have open eyes.
 */
export class Follow {
  /**
   * @param {{ frames?: number, ms: number, blink: [number, number], turnMs: number, ready?: (point: { x: number, y: number }) => boolean }} options
   *   `ready` tells whether the frames of a direction can be shown yet.
   */
  constructor({ frames = 16, ms, blink, turnMs, ready = () => true }) {
    Object.assign(this, { frames, ms, turnMs, ready, cycle: frames * ms, blinkStart: blink[0] * ms, blinkEnd: blink[1] * ms })
    this.clock = 0
    this.current = { x: 0, y: 0 }
    this.target = { x: 0, y: 0 }
    this.turn = null
  }

  aim(x, y) {
    this.target = { x: axisStep(x, this.target.x), y: axisStep(y, this.target.y) }
    const { turn } = this
    // Called back halfway, the head goes back the way it came.
    if (turn && apart(this.target, turn.from) < apart(this.target, turn.to)) this.turn = { from: turn.to, to: turn.from, elapsed: this.turnMs - turn.elapsed }
  }

  get phase() { return this.clock % this.cycle }
  get frame() { return Math.floor(this.phase / this.ms) }
  /** Whether she looks straight ahead and stays so. */
  get settled() { return !this.turn && same(this.current, { x: 0, y: 0 }) && same(this.target, this.current) }
  get canTurn() {
    const { phase } = this
    return phase >= this.blinkEnd || this.blinkStart - phase > this.turnMs + 20
  }

  /** Lets `ms` go by, in steps small enough that a late frame skips neither a blink nor a turn. */
  tick(ms) {
    for (let left = Math.min(ms, 250); left > 0;) {
      const step = Math.min(left, 10)
      left -= step
      const { phase } = this
      // A turn that took longer holds the blink back until the head stands still.
      this.clock += this.turn && phase < this.blinkStart && phase + step >= this.blinkStart ? Math.max(0, this.blinkStart - phase - .001) : step
      if (this.turn) {
        this.turn.elapsed += step
        if (this.turn.elapsed >= this.turnMs) {
          this.current = this.turn.to
          this.turn = null
        }
      }
      if (!this.turn && !same(this.current, this.target) && this.canTurn) {
        const to = { x: this.current.x + Math.sign(this.target.x - this.current.x), y: this.current.y + Math.sign(this.target.y - this.current.y) }
        if (this.ready(to)) this.turn = { from: this.current, to, elapsed: 0 }
      }
    }
  }

  /** @returns {{ point: { x: number, y: number }, between: boolean }} Where the head is; `between` is the frame halfway of two directions. */
  sample() {
    if (!this.turn) return { point: this.current, between: false }
    const { from, to, elapsed } = this.turn
    const done = elapsed / this.turnMs
    if (done < .23) return { point: from, between: false }
    if (done > .77) return { point: to, between: false }
    return { point: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, between: true }
  }
}
