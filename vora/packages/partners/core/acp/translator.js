// One session's ACP updates as timeline rows. How an agent names its tools and
// words their results is its engine's: `describe(call)`, `resultOf(call)` and
// `isHidden(call)` of a subclass.

import { ProgramTranslator } from '../engine/program-translator.js'

const SETTLED = new Set(['completed', 'failed'])
const textOf = content => (content?.type === 'text' ? content.text : '')

/** The text of a call's content parts, one after another. */
export const contentText = call => (call.content ?? []).map(part => (part?.type === 'content' ? textOf(part.content) : '')).filter(Boolean).join('\n')

/** Whether an update is work of the model's, which a turn must hold. */
export const isWork = update => ['agent_message_chunk', 'agent_thought_chunk', 'tool_call'].includes(update.sessionUpdate)

export class AcpTranslator extends ProgramTranslator {
  /** Whether a call is shown some other way, as a question is by its own card. */
  isHidden() { return false }
  /** Whether a call says enough to be shown; until then its row waits. */
  isTold() { return true }

  update(update) {
    switch (update.sessionUpdate) {
      case 'agent_message_chunk':
        this.say(textOf(update.content), update.messageId)
        return
      case 'agent_thought_chunk':
        this.think(textOf(update.content))
        return
      case 'tool_call':
      case 'tool_call_update':
        this.call(update)
        return
      default:
    }
  }

  call(update) {
    const { toolCallId: id } = update
    if (!id) return
    const known = this.calls.get(id)
    // A result of a call this translator never saw begin (before a restart) has no row to join.
    if (!known && update.sessionUpdate === 'tool_call_update') return
    const call = { ...known, ...update }
    if (this.isHidden(call)) return
    const settled = SETTLED.has(call.status)
    if (!known?.shown && (settled || this.isTold(call))) {
      call.shown = true
      this.callRow(id, this.describe(call))
    }
    this.calls.set(id, call)
    if (!settled) return
    this.calls.delete(id)
    this.settled(id, call)
  }

  /** A call returned; one that sent off a sub-agent has its result when that one is done (sub-agents.js). */
  settled(id, call) { this.resultRow(id, this.resultOf(call)) }

  dropCall(id) {
    const { shown } = this.calls.get(id)
    this.calls.delete(id)
    if (!shown) return
    this.resultRow(id, { text: '已停止。', isError: true })
  }
}
