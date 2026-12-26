// The sub-agents of a session on an ACP agent. The call that sends one off is
// written by the translator of whoever sent it and returns at once; its row
// stays open here until the sub-agent is done. How an agent tells whose work
// an update is, and that a sub-agent is done, is its engine's.

import { STOPPED, SubAgentRows } from '../engine/sub-agent-rows.js'

/** The work one `subagent` call sent off. */
class AcpSubAgentRun extends SubAgentRows {
  /** @param {ConstructorParameters<typeof SubAgentRows>[0] & { sender: import('./translator.js').AcpTranslator }} options - `sender`: who writes the call's rows. */
  constructor({ sender, ...options }) {
    super(options)
    this.sender = sender
    this.done = false
  }

  /** Writes the result; what the sub-agent does later still reads under its call. */
  end({ text, isError = false }) {
    if (this.done) return
    this.done = true
    this.sender.resultRow(this.id, { text, isError })
  }

  stop() {
    this.cutOff()
    this.end({ text: STOPPED, isError: true })
  }
}

export class AcpSubAgents {
  /**
   * @param {object} options
   * @param {(event: import('../engine/interface.js').EngineEvent) => void} options.emit
   * @param {(emit: (event: import('../engine/interface.js').EngineEvent) => void) => import('./translator.js').AcpTranslator} options.translate
   */
  constructor({ emit, translate }) {
    this.emit = emit
    this.translate = translate
    // Call ID → what it sent off. Kept between turns: a sub-agent may be given more to do.
    this.runs = new Map()
  }

  /** Whether one of them has a call without a result; background commands do not count. */
  get working() { return [...this.runs.values()].some(run => run.translator.working) }
  /** Whether a call still waits for its sub-agent. */
  get open() { return [...this.runs.values()].some(run => !run.done) }

  /** A call sent off a sub-agent. `sender`: the translator that wrote the call. */
  sentOff(id, { description, prompt }, sender) {
    const run = new AcpSubAgentRun({ id, name: description, prompt, sender, emit: this.emit, translate: this.translate })
    this.runs.set(id, run)
    return run
  }

  /** The turn is over, so those not reported done are: nothing more is told of them. */
  settle() {
    for (const run of this.runs.values()) if (!run.done) run.end({ text: run.finish() })
  }

  /** The user stopped them. The last sent off ends first, so it reads before its sender's end. */
  stop() {
    for (const run of [...this.runs.values()].reverse()) if (!run.done) run.stop()
  }

  /** Their process is gone, with the background commands they left running. */
  drop() {
    this.stop()
    for (const run of this.runs.values()) run.translator.dropCalls()
    this.runs.clear()
  }
}
