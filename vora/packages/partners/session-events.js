// DSH Session events as partner timeline rows, as the live DSH engine records them.

const textOf = blocks => (blocks ?? []).filter(block => block.type === 'text').map(block => block.text).join('')

export function sourcePlugin(source) {
  if (source?.kind === 'plugin') return source.plugin
  return source?.kind?.startsWith('plugin:') ? source.kind.slice('plugin:'.length) : undefined
}

// What a user/message is to the person reading the conversation. The user's
// own words and a request another plugin relays for the user (the retired
// Main's voice tasks, in migrated history) open a turn; a plugin notice (a
// call transcript line, "context cleared") is shown as a note. Everything else a plugin or DSH places before
// a model step (time and runtime snapshots, skill catalogs, recalled memory,
// handoffs, instructions) is model context, not conversation.
export function userMessageKind(message) {
  const source = message?.source
  if (source?.kind === 'user') return 'user'
  const plugin = sourcePlugin(source)
  if (!plugin) return null
  if (source.form === 'relay') return 'user'
  if (source.form === 'notice') return 'notice'
  return null
}

// Session format 3 wraps a result in one `tool-result` block; format 4 puts
// the call id, the error flag and the content blocks on the message itself.
export function toolResult(message) {
  const [block] = message.content
  const { toolCallId, content, isError } = block?.type === 'tool-result' ? block : message
  return { toolCallId, text: textOf(content), isError: isError === true, attachments: imageAttachments(content) }
}

// Pruning re-appends an earlier tool result (same message ID, shortened)
// over the original's place in the model's working context. The timeline
// keeps the original (partners-plan §3.2), so the rewrite is no new row.
export function isContextRewrite(event) {
  return event.surfaceOp?.op === 'replace' && (event.type === 'tool/result' || event.type === 'assistant/message')
}

// Tools the model looks at a picture or a document with: the file is there already, the tool did not make it.
const LOOKS = new Set(['read_image', 'office_render'])

// Hands a plan over for review, which the timeline shows as the plan itself (dsh-engine.mjs).
const EXIT_PLAN = 'exit_plan_mode'

const imageAttachments = content => (content ?? []).filter(block => block.type === 'image' && block.attachment).map(block => block.attachment)

/**
 * The timeline rows one Session event yields. `clientId` keys a row to its
 * event, so the same event written twice is one row. Turn ends, approvals and
 * questions are not here: the live engine reports them through its own events.
 * @param {{ type: string, seq: number, data: any }} event
 * @param {string} nativeId - the DSH Session the event belongs to.
 * @param {{ model?: string | null, calls?: Map<string, string> }} context - running state of the session; `request/header` updates the model, `calls` names the tools still running.
 * @returns {object[]} Rows; `attachments` on one are the pictures it carries, as references into DSH's store.
 */
export function eventRows(event, nativeId, context) {
  const key = `${nativeId}:${event.seq}`
  if (isContextRewrite(event)) return []
  switch (event.type) {
    case 'request/header':
      context.model = event.data.header.config?.model ?? context.model
      return []
    case 'user/message': {
      const message = event.data
      const kind = userMessageKind(message)
      if (!kind) return []
      const plugin = sourcePlugin(message.source)
      const text = textOf(message.content)
      if (kind === 'notice') {
        // What else the plugin put on the source (Call's transcript record) stays with the note for that plugin to read back.
        const { kind: _kind, plugin: _plugin, form: _form, summary, ...meta } = message.source
        return [{ clientId: message.id, messageId: message.id, role: 'notice', source: `plugin:${plugin}`,
          content: { kind: 'plugin-notice', plugin, text, ...(typeof summary === 'string' ? { summary } : {}), ...(Object.keys(meta).length ? { meta } : {}) } }]
      }
      return [{ clientId: message.id, messageId: message.id, role: 'user', source: plugin ? `plugin:${plugin}` : 'user',
        content: { text, ...(plugin ? { via: plugin } : {}) }, attachments: imageAttachments(message.content) }]
    }
    case 'assistant/message': {
      const { message, usage, interrupted } = event.data
      const rows = []
      const reasoning = message.content.filter(block => block.type === 'reasoning').map(block => block.text).join('')
      if (reasoning) rows.push({ clientId: `${key}:thinking`, messageId: `${message.id}#thinking`, role: 'thinking', content: { text: reasoning }, model: context.model })
      const text = textOf(message.content)
      if (text || interrupted) {
        rows.push({ clientId: `${key}:text`, messageId: message.id, role: 'assistant', model: context.model,
          content: { text, ...(usage ? { usage } : {}), ...(interrupted ? { interrupted: true } : {}) } })
      }
      for (const block of message.content.filter(block => block.type === 'tool-call')) {
        (context.calls ??= new Map()).set(block.id, block.name)
        if (block.name === EXIT_PLAN) continue
        rows.push({ clientId: `${key}:call:${block.id}`, messageId: `${message.id}#call:${block.id}`, role: 'tool_use', toolUseId: block.id, content: { name: block.name, arguments: block.arguments }, model: context.model })
      }
      return rows
    }
    case 'tool/result': {
      const { message } = event.data
      const { toolCallId, text, isError, attachments } = toolResult(message)
      const name = context.calls?.get(toolCallId)
      const looked = LOOKS.has(name)
      context.calls?.delete(toolCallId)
      if (name === EXIT_PLAN) return []
      return [{ clientId: key, messageId: message.id, role: 'tool_result', toolUseId: toolCallId, content: { text, isError }, ...(attachments.length && !looked ? { attachments } : {}) }]
    }
    default:
      return []
  }
}
