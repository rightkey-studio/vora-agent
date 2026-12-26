// The sub-agents of one `agy` session, each a conversation of its own. Over
// ACP `agy` 1.6.4 tells only their tool calls, with the conversation's ID
// before the call's, and neither which call sent one off nor what it came back
// with. Both are in the messages `agy` keeps for each conversation in the
// session's data: the task a sub-agent was given names the call, and its
// report is a message to whoever sent it. Without them its calls read as the
// partner's own when several are at work, and the result stays empty.

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { AcpSubAgents } from '../acp/sub-agents.js'

const SUB_AGENT_CALL_RE = /^([\da-f]{8}-[\da-f-]{27}):/i
const ID_RE = /^[\w-]+$/
// The sub-agent whose call it is; null for the partner's own.
export const conversationOf = callId => SUB_AGENT_CALL_RE.exec(callId ?? '')?.[1] ?? null
const READ_MARKS = 'read.json'

export class AntigravitySubAgents extends AcpSubAgents {
  /** @param {ConstructorParameters<typeof AcpSubAgents>[0] & { sessionId: string, brainDir: string }} options - `brainDir`: where `agy` keeps what belongs to each conversation. */
  constructor({ sessionId, brainDir, ...options }) {
    super(options)
    this.sessionId = sessionId
    this.brainDir = brainDir
    // Conversation ID → its run, or null for one whose call is unknown.
    this.conversations = new Map()
    this.seen = new Set()
  }

  /** The sub-agent a call belongs to; null for the partner's own. */
  runOf(toolCallId) {
    const id = conversationOf(toolCallId)
    if (!id) return null
    if (!this.conversations.has(id)) {
      const waiting = [...this.runs.values()].filter(run => !run.done)
      this.conversations.set(id, this.senderOf(id) ?? (waiting.length === 1 ? waiting[0] : null))
    }
    return this.conversations.get(id)
  }

  // The run of the call that sent a conversation off, by the task it was given.
  senderOf(id) {
    for (const { sourceMetadata } of this.messages(id)) {
      const { conversationId, toolCall } = sourceMetadata?.tool ?? {}
      const run = this.runs.get(conversationId === this.sessionId ? toolCall?.id : `${conversationId}:${toolCall?.id}`)
      if (run) return run
    }
    return null
  }

  // The messages a conversation received, but those in `except`.
  messages(id, except = new Set()) {
    if (!ID_RE.test(id)) return []
    const dir = join(this.brainDir, id, '.system_generated', 'messages')
    let names
    try { names = readdirSync(dir) } catch { return [] } // It received none yet.
    return names.filter(name => name.endsWith('.json') && name !== READ_MARKS && !except.has(name)).flatMap(name => {
      try { return [{ ...JSON.parse(readFileSync(join(dir, name), 'utf8')), name }] } catch { return [] } // Still being written; it is read the next time.
    }).sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)))
  }

  /** Writes what sub-agents reported since the last time. */
  collect() {
    if (!this.runs.size) return
    for (const id of [this.sessionId, ...this.conversations.keys()]) {
      for (const { name, sender, content } of this.messages(id, this.seen)) {
        this.seen.add(name)
        const run = this.conversations.get(sender) ?? this.senderOf(sender ?? '')
        // Only to whoever sent it off: what it tells a sub-agent of its own is no report.
        if (!run || conversationOf(run.id) !== (id === this.sessionId ? null : id) || typeof content !== 'string') continue
        run.finish()
        // A first report is the result; what it reports after that reads under its call.
        if (run.done) run.translator.note(content)
        else run.end({ text: content })
      }
    }
  }
}
