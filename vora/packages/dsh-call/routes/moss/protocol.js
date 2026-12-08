// Wire format of MOSS-Live (moss-live-1.0). Client frames are flat `{ action, ...fields }`;
// server frames are `{ action, data }`. Audio travels as binary frames beside them.

export const INPUT_RATE = 16000
export const OUTPUT_RATE = 48000
export const RESULT_LIMIT = 2000
export const PROGRESS_LIMIT_BYTES = 600
export const PERSONA_LIMIT = 8000
export const INSTRUCTIONS_LIMIT = 16000

const length = text => Array.from(text).length

export function realtimeURL(base) {
  const url = new URL(base)
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'wss:' && !(url.protocol === 'ws:' && loopback)) throw new Error('MOSS 地址必须使用 wss')
  if (url.username || url.password) throw new Error('MOSS 地址不能包含凭据')
  url.search = ''
  url.searchParams.set('model', 'moss-live-1.0')
  return url
}

export function attachFrame(sessionId) {
  return { action: 'attach_session', session_id: sessionId || null, memory_scope: 'session', delegation: { type: 'client' } }
}

export function sessionFrame({ persona, instructions, tools }) {
  const session = {}
  if (persona) {
    if (typeof persona.name !== 'string' || !persona.name.trim()) throw new Error('人设缺少名字')
    if (typeof persona.prompt !== 'string' || length(persona.prompt) > PERSONA_LIMIT) throw new Error(`人设提示词不能超过 ${PERSONA_LIMIT} 字`)
    session.persona = { name: persona.name, aliases: persona.aliases ?? [], prompt: persona.prompt }
  }
  if (instructions) {
    if (length(instructions) > INSTRUCTIONS_LIMIT) throw new Error(`会话说明不能超过 ${INSTRUCTIONS_LIMIT} 字`)
    session.instructions = instructions
  }
  if (tools?.length) session.tools = tools.map(tool => ({ type: 'function', name: tool.name, description: tool.description, parameters: tool.parameters ?? { type: 'object', properties: {}, additionalProperties: false } }))
  return { action: 'session.update', session }
}

// Progress is informational, so an over-long line is cut at a character boundary
// instead of failing the task it reports on.
export function clipProgress(text) {
  let clipped = ''
  for (const character of text) {
    if (Buffer.byteLength(clipped + character) > PROGRESS_LIMIT_BYTES) break
    clipped += character
  }
  return clipped
}

export function appendFrame({ eventId, delegationId, content, status, spoken }) {
  if (typeof content !== 'string' || !content.trim()) throw new Error('委托回传内容不能为空')
  if (length(content) > RESULT_LIMIT) throw new Error(`委托回传内容不能超过 ${RESULT_LIMIT} 字`)
  return { action: spoken ? 'session.commentary.append' : 'session.thinking.append', event_id: eventId, delegation_id: delegationId, content, status }
}

const text = (value, limit) => typeof value === 'string' && value.length <= limit ? value : null

// Translates one server frame into route events. Unknown actions yield nothing:
// the service already sends actions that its published field table does not list.
export function routeEvents(action, data) {
  switch (action) {
    case 'input.speech.started': return [{ type: 'input-start' }]
    case 'input.transcript.updated': return [{ type: 'input', text: String(data.text ?? ''), final: false }]
    case 'input.transcript.done':
    case 'input.transcript.revised': return [{ type: 'input', text: String(data.text ?? ''), final: true, turn: String(data.turn ?? ''), revised: action.endsWith('revised') }]
    case 'output.transcript.updated': return [{ type: 'output', text: String(data.text ?? ''), final: false, runId: data.run_id }]
    case 'output.transcript.done': return [{ type: 'output', text: String(data.text ?? ''), final: true, runId: data.run_id }]
    case 'response.audio.started': return [{ type: 'audio-start', runId: data.run_id, turnId: data.turn_id }]
    case 'response.audio.done': return [{ type: 'audio-end', runId: data.run_id, turnId: data.turn_id }]
    case 'response.audio.stop': return [{ type: 'audio-stop', runId: data.run_id, turnId: data.turn_id, reason: String(data.reason ?? '') }]
    case 'response.interrupted': return [{ type: 'interrupted', runId: data.run_id, text: String(data.text ?? '') }]
    case 'session.delegation.created': {
      const id = text(data.delegation?.id, 256), objective = text(data.objective, 8000)
      if (!id || !objective?.trim()) throw new Error('MOSS 发来的委托格式无效')
      const context = Array.isArray(data.context) ? data.context.filter(line => typeof line?.role === 'string' && typeof line?.content === 'string').map(line => ({ role: line.role, content: line.content })) : []
      return [{ type: 'delegation', id, objective, purpose: data.purpose === 'reasoning' ? 'reasoning' : 'task', context, timeoutMs: Number.isFinite(data.timeout_ms) ? data.timeout_ms : null }]
    }
    case 'session.delegation.cancelled': return [{ type: 'delegation-cancelled', id: String(data.delegation_id ?? ''), reason: String(data.reason ?? '') }]
    case 'response.function_call_arguments.done': {
      const callId = text(data.call_id, 256), name = text(data.name, 128)
      if (!callId || !name) throw new Error('MOSS 发来的工具调用格式无效')
      return [{ type: 'tool', callId, name, arguments: typeof data.arguments === 'string' ? data.arguments : '{}' }]
    }
    default: return []
  }
}
