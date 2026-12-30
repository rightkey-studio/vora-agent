// A partner session on an agent that speaks the Agent Client Protocol: its
// updates, permission requests and question forms.

import { CANCELLED, ProgramSession } from '../engine/program-session.js'
import { askedBy } from '../engine/sub-agent-rows.js'
import { AcpError } from './client.js'
import { formContent, questionsOf } from './elicitation.js'
import { isWork } from './translator.js'

const STOPPED_REASONS = Object.freeze({
  refusal: ['refusal', '拒绝了这次请求。'],
  max_tokens: ['max-tokens', '的回复达到长度上限，没有写完。'],
  max_turn_requests: ['max-requests', '这一轮的步骤达到上限，没有做完。'],
})

export const optionOf = (options, id) => options?.find(option => option.id === id)

/**
 * Beside what ProgramSession asks for, a subclass gives `noted(update)`, what an
 * update says of the session itself, `ownsCall(call)`, whether a call is one of
 * the partner's own tools, `concernOf(call)`, why a call needs an answer, '' when there is nothing
 * to add to the call itself and null when the agent's sandbox keeps it within what needs none, and `otherSuffix` (elicitation.js).
 */
export class AcpSession extends ProgramSession {
  noted() {}
  concernOf() { return '' }
  /** Whether an update says that the agent has likely finished a turn it opened itself. */
  replied(update) { return update.sessionUpdate === 'usage_update' }

  /** The end of the turn's last prompt, by the reason the agent gave. */
  finishTurn(turn, stopReason) {
    if (stopReason === 'cancelled' || turn.interruptRequested) this.endTurn(turn, 'interrupted')
    else if (Object.hasOwn(STOPPED_REASONS, stopReason)) this.endTurn(turn, 'error', { code: `${this.engine.id}-${STOPPED_REASONS[stopReason][0]}`, message: `${this.name} ${STOPPED_REASONS[stopReason][1]}` })
    else this.endTurn(turn, 'completed')
  }

  update(update) {
    if (this.closed || !update) return
    const counted = update.sessionUpdate === 'usage_update' && update.size > 0 && Number.isFinite(update.used)
    if (counted) this.contextUse = { used: update.used, window: update.size }
    this.noted(update)
    if (this.turn?.kind === 'compaction') return
    if (counted && update.used > 0) this.emit({ type: 'usage', ...this.contextUse })
    if (isWork(update)) {
      this.wake()
      this.handed(this.turn)
    }
    ;(this.agentOf(update) ?? this).translator?.update(update)
    this.keepWake(this.replied(update))
    // A background command that just ended is about to make the model speak.
    this.awaitIdle()
  }

  async request(method, params) {
    if (this.closed) throw new Error('session closed')
    const approval = method === 'session/request_permission'
    if (!approval && method !== 'elicitation/create') throw Object.assign(new Error(`${method} is not supported`), { rpcCode: AcpError.methodNotFound })
    if (this.turn?.kind === 'compaction' || this.turn?.interruptRequested) return approval ? { outcome: { outcome: 'cancelled' } } : { action: 'cancel' }
    this.wake()
    try {
      return approval ? await this.approve(params) : await this.question(params)
    } finally {
      this.keepWake()
    }
  }

  /**
   * The sub-agent a call belongs to, `{ translator, label }`; null for the session's own. Without a `translator` its
   * calls have no rows.
   */
  agentOf() { return null }

  async approve({ toolCall, options = [] }) {
    const { toolCallId: id } = toolCall
    const agent = this.agentOf(toolCall)
    const { translator } = agent ?? this
    translator?.update({ ...toolCall, sessionUpdate: 'tool_call' })
    const call = translator?.calls.get(id) ?? toolCall
    const paths = (toolCall.locations ?? []).map(location => location.path)
    const decision = await this.decide({ ...(translator ? { id } : {}), ...(agent ? { asker: askedBy(agent.label) } : {}), call: this.translator.describe(call), title: toolCall.title, own: this.ownsCall(call), concern: this.concernOf(toolCall), reads: call.kind === 'read' ? paths : [] })
    // Only this one call: what the user allows for good is Vora's own to keep.
    const option = decision === CANCELLED ? null : options.find(row => row.kind === `${decision}_once`) ?? options.find(row => row.kind?.startsWith(decision))
    return { outcome: option ? { outcome: 'selected', optionId: option.optionId } : { outcome: 'cancelled' } }
  }

  async question(params) {
    const questions = this.spec.chatOnly ? null : questionsOf(this.otherSuffix, params)
    if (!questions) return { action: 'decline' }
    const answer = await this.ask({ kind: 'question', questions })
    return answer === CANCELLED ? { action: 'cancel' } : { action: 'accept', content: formContent(this.otherSuffix, params, answer) }
  }
}
