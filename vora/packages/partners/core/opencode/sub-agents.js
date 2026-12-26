// The sub-agents of one OpenCode session, each a session of its own whose
// updates arrive as `child_update`. OpenCode always runs them in the
// background: the call that sends one off, or gives it more to do, returns
// with its session ID while it works. One is reported `completed` each time it
// has nothing to do, also while it waits for sub-agents of its own.

import { AcpSubAgents } from '../acp/sub-agents.js'

const AT_WORK = new Set(['created', 'running'])

export class OpencodeSubAgents extends AcpSubAgents {
  // Child session ID → { parentId, run, busy, held }. `held`: what it did before its call named it.
  sessions = new Map()

  get working() { return [...this.sessions.values()].some(agent => agent.busy) }
  /** Whether a turn has to wait for one of them. */
  get unfinished() { return this.working || this.open }

  runOf(sessionId) { return this.sessions.get(sessionId)?.run ?? null }

  agent(sessionId, parentId = null) {
    if (!this.sessions.has(sessionId)) this.sessions.set(sessionId, { parentId, run: null, busy: false, held: [] })
    return this.sessions.get(sessionId)
  }

  /** @param {{ id: string, given: any, sender: import('./translator.js').OpencodeTranslator, sessionId: string }} call */
  delegated({ id, given, sender, sessionId }) {
    const agent = this.agent(sessionId)
    // Given more to do before it was done: what it did so far belongs to the earlier call.
    if (agent.run && !agent.run.done) agent.run.end({ text: agent.run.finish() })
    agent.run = this.sentOff(id, given, sender)
    const held = agent.held.splice(0)
    for (const update of held) agent.run.translator.update(update)
    if (held.length && !agent.busy) this.idle(sessionId, agent)
  }

  /** Something it said or did. */
  update(sessionId, parentId, update) {
    const agent = this.agent(sessionId, parentId)
    if (agent.run) agent.run.translator.update(update)
    else agent.held.push(update)
  }

  /** @returns {boolean} Whether it just stopped working. */
  status(sessionId, parentId, status) {
    const agent = this.agent(sessionId, parentId)
    const worked = agent.busy
    agent.busy = AT_WORK.has(status)
    if (agent.busy) return false
    this.idle(sessionId, agent, status)
    return worked
  }

  idle(sessionId, { run }, status = 'completed') {
    if (!run) return
    const failed = status !== 'completed'
    if (!failed && [...this.sessions.values()].some(agent => agent.busy && agent.parentId === sessionId)) return
    if (run.done || failed) {
      run.translator.finish()
      run.flushWords()
      run.end({ text: '没有完成。', isError: true })
    } else run.end({ text: run.finish() })
  }

  drop() {
    super.drop()
    this.sessions.clear()
  }
}
