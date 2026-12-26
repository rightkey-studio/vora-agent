// The sub-agents a Codex thread sends off, each a thread of its own on the
// same connection. Every turn of one is a `subagent` call in the timeline: its
// work is the rows that name the call in `content.agent`, its last words are
// the result. Codex names a sub-agent in one of two items by model:
// `collabAgentToolCall` (with the prompt, without a name) or `subAgentActivity`
// (with a name, without the prompt). Codex reports each thread on its own, so
// a sub-agent's first turn may start, and ask, before the item that names it
// (KB-374). A sub-agent may send off its own, whose calls then belong to its call.

import { STOPPED, SubAgentRows, nameFrom } from '../engine/sub-agent-rows.js'
import { classifyCodexError, CodexTranslator } from './translator.js'
import { Notification } from './app-server/protocol.js'

/** One turn of a sub-agent. */
class SubAgentRun extends SubAgentRows {
  constructor(agent, turnId, emit) {
    super({ id: `agent:${turnId}`, name: agent.name, prompt: agent.prompt, emit, translate: write => new CodexTranslator({ threadId: agent.threadId, emit: write, model: () => agent.model }) })
    this.agent = agent
    this.turnId = turnId
    this.error = null
  }

  begin() {
    const { prompt, model, parent } = this.agent
    this.emit({
      type: 'message', clientId: `${this.agent.threadId}:${this.id}:call`, role: 'tool_use', toolUseId: this.id,
      content: { name: 'subagent', arguments: { description: this.name, ...(prompt ? { prompt } : {}), ...(model ? { model } : {}) }, ...(parent ? { agent: parent } : {}) },
    })
  }

  end({ status, error }) {
    let result
    if (status === 'interrupted') {
      this.cutOff()
      result = { text: STOPPED, isError: true }
    } else if (status === 'failed') {
      this.translator.finish()
      this.flushWords()
      result = { text: classifyCodexError(error ?? this.error).message, isError: true }
    } else result = { text: this.finish(), isError: false }
    const { parent, threadId } = this.agent
    this.emit({ type: 'message', clientId: `${threadId}:${this.id}:result`, role: 'tool_result', toolUseId: this.id, content: { ...result, ...(parent ? { agent: parent } : {}) } })
  }
}

export class CodexSubAgents {
  /**
   * @param {object} options
   * @param {(threadId: string, subscriber: import('./app-server/host.js').ThreadSubscriber) => () => void} options.subscribe
   * @param {(event: import('../engine/interface.js').EngineEvent) => void} options.emit
   * @param {(rootTurnId: string | undefined) => boolean} options.admits - whether a sub-agent's turn that started belongs to the running turn.
   * @param {(method: string, params: any, run: SubAgentRun) => Promise<unknown>} options.answer - answers what one asks.
   * @param {(run: SubAgentRun) => void} options.ended - a turn of one ended or was stopped.
   * @param {(threadId: string, turnId: string) => void} options.interrupt
   */
  constructor({ subscribe, emit, admits, answer, ended, interrupt }) {
    Object.assign(this, { subscribe, emit, admits, answer, ended, interrupt })
    // Thread ID → what is known of the sub-agent. Kept between turns: the partner may give one more to do.
    this.threads = new Map()
  }

  get running() { return [...this.threads.values()].some(agent => agent.run) }

  /** An item of the partner's thread, or of the sub-agent whose call is `parent`. */
  item(method, item, parent = null) {
    if (item?.type === 'subAgentActivity') {
      if (item.kind === 'started' || item.kind === 'interacted') {
        this.know(item.agentThreadId, { parent, name: item.agentPath?.split('/').at(-1), model: item.model })
      }
      return
    }
    // Waiting for one, listing or closing them shows nothing its own turn does not.
    if (item?.type !== 'collabAgentToolCall' || !['spawnAgent', 'sendInput', 'resumeAgent', 'sendMessage', 'followupTask'].includes(item.tool)) return
    for (const threadId of item.receiverThreadIds ?? []) this.know(threadId, { parent, prompt: item.prompt, model: item.model })
    if (item.tool === 'spawnAgent' && item.status === 'failed' && method === Notification.ItemCompleted) {
      const id = `agent:${item.id}`
      const within = parent ? { agent: parent } : {}
      this.emit({ type: 'message', clientId: `${item.senderThreadId}:${id}:call`, role: 'tool_use', toolUseId: id, content: { name: 'subagent', arguments: { description: nameFrom(item.prompt), ...(item.prompt ? { prompt: item.prompt } : {}) }, ...within } })
      this.emit({ type: 'message', clientId: `${item.senderThreadId}:${id}:result`, role: 'tool_result', toolUseId: id, content: { text: '子 Agent 没能启动。', isError: true, ...within } })
    }
  }

  know(threadId, { parent, ...facts }) {
    const agent = this.threads.get(threadId) ?? this.join(threadId)
    agent.parent = parent
    for (const [key, value] of Object.entries(facts)) if (value) agent[key] = value
    this.catchUp(agent)
  }

  /**
   * A thread nobody knows starts a turn for the running one: a sub-agent no item has named yet. What it reports and
   * asks waits, in order, until one does (know) or the turn is over (stop). One the turn no longer admits is not
   * waited for: its start is handled at once, which asks it to stop.
   */
  hold(threadId, rootTurnId) {
    const agent = this.join(threadId)
    if (this.admits(rootTurnId)) agent.waiting = []
  }

  join(threadId) {
    // `waiting` holds what came from it before its name; null once it is known.
    const agent = { threadId, parent: null, name: '', prompt: '', model: null, run: null, waiting: null }
    this.threads.set(threadId, agent)
    agent.unsubscribe = this.subscribe(threadId, {
      notify: (method, params) => {
        if (agent.waiting) agent.waiting.push(() => this.notify(agent, method, params))
        else this.notify(agent, method, params)
      },
      request: (method, params) => agent.waiting
        ? new Promise((resolve, reject) => { agent.waiting.push(() => this.request(agent, method, params).then(resolve, reject)) })
        : this.request(agent, method, params),
      disconnected: () => {},
    })
    return agent
  }

  catchUp(agent) {
    const { waiting } = agent
    agent.waiting = null
    for (const handle of waiting ?? []) handle()
  }

  async request(agent, method, params) {
    if (!agent.run || params.turnId !== agent.run.turnId) throw new Error(`no running sub-agent turn ${params.turnId}`)
    return this.answer(method, params, agent.run)
  }

  notify(agent, method, params) {
    if (method === Notification.TurnStarted) {
      const { id, rootTurnId } = params.turn
      // One that goes on after the turn it was for ended would work unseen, on the user's quota.
      if (!this.admits(rootTurnId)) {
        this.interrupt(agent.threadId, id)
        return
      }
      agent.run = new SubAgentRun(agent, id, this.emit)
      agent.run.begin()
      return
    }
    const { run } = agent
    if (!run || (params.turnId ?? params.turn?.id ?? run.turnId) !== run.turnId) return
    switch (method) {
      case Notification.TurnCompleted:
        agent.run = null
        run.end(params.turn)
        this.ended(run)
        return
      case Notification.Error:
        if (!params.willRetry) run.error = params.error
        return
      case Notification.TurnPlanUpdated:
        // Its own list of steps; the one the user follows is the partner's.
        return
      default:
        run.translator.notify(method, params)
        this.item(method, params.item, run.id)
    }
  }

  /**
   * Stops those at work, once the running turn admits none. Their calls get no result, as any call a stop cuts off;
   * one still without a name is asked to stop when its start is handled, and what it asks is refused.
   */
  stop() {
    for (const agent of this.threads.values()) {
      this.catchUp(agent)
      const { run } = agent
      if (!run) continue
      agent.run = null
      run.cutOff()
      this.interrupt(agent.threadId, run.turnId)
      this.ended(run)
    }
  }

  /** Lets go of all of them; their turns are over or ended with the process. @returns {string[]} Their threads. */
  release() {
    const ids = [...this.threads.keys()]
    for (const agent of this.threads.values()) {
      agent.run?.flushReply()
      agent.unsubscribe()
    }
    this.threads.clear()
    return ids
  }
}
