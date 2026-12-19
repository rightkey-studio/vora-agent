import { PartnerError } from '../partners/errors.js'

// What a voice reply carries back: the conclusion, read aloud by the voice model.
export const VOICE_RESULT_MAX_LENGTH = 2000
// How much of Vora's chat a voice conversation is told about when it opens.
const CONVERSATION_ROWS = 20

// `assistantVoice`, the contract dsh-call speaks through (dsh-call-moss-plan §4.2).
// Voice speaks as Vora and works through her: a task the voice model hands over
// is Vora's input like a typed one, and the reply of the turn that took it is
// the task's result. Vora is the default partner; voice never uses another.
//
// Tasks queue: one spoken while Vora works waits for its own turn rather than
// joining the running one, so every task gets its own conclusion. What was said
// in the call is recorded in Vora's timeline (recordCall) and reaches her model
// with her next input.
export class VoicePort {
  constructor({ registry, conductor }) {
    Object.assign(this, { registry, conductor })
    // Per Vora session: the last row a finished turn was read up to, and the tasks waiting on a turn.
    this.watching = null
  }

  eva() {
    const partner = this.registry.getDefault()
    if (!partner) throw new PartnerError('not-found', '还没有默认伙伴 Vora')
    return partner
  }

  // Who the voice speaks as: Vora's name, persona and what she knows about the user.
  identity() {
    const partner = this.eva()
    const home = this.registry.home(partner.id)
    return { name: partner.name, persona: home.readSoul().trim(), userProfile: home.memory.readUser().trim() }
  }

  // The newest lines of Vora's own chat with the user, oldest first.
  recentConversation() {
    const partner = this.eva()
    if (!partner.canonicalSessionId) return []
    return this.conductor.suggestionMaterial(partner.id, CONVERSATION_ROWS).messages
      .map(message => ({ role: message.role, text: typeof message.content.text === 'string' ? message.content.text.trim() : '' }))
      .filter(line => line.text)
  }

  // Runs one spoken task as Vora's input and resolves with `{ result }` once
  // the turn that took it ends. `id` is the voice model's delegation ID;
  // the same ID never runs twice. Aborting with reason 'cancel' stops Vora's
  // turn (or withdraws the task while it waits); any other abort (the call
  // ended, or it ran too long to wait for) only stops waiting: Vora finishes
  // and her reply stays in the chat.
  async delegate({ id, objective, signal = null }) {
    if (typeof id !== 'string' || !id || typeof objective !== 'string' || !objective.trim()) throw new PartnerError('invalid-input', '语音任务格式错误')
    const partner = this.eva()
    const clientId = `voice:${id}`
    if (signal?.aborted) throw stopped(signal)
    const watch = this.watch(partner)
    if (watch.tasks.has(clientId)) return watch.tasks.get(clientId).promise
    const task = deferred()
    watch.tasks.set(clientId, task)
    try {
      const { duplicate } = await this.conductor.send(partner.id, { text: objective.trim(), voice: true, clientId })
      // Handed over before (a Host restart since): its turn is over unless it still waits or runs.
      const earlier = duplicate ? this.registry.findMessage(watch.sessionId, clientId) : null
      if (earlier && earlier.seq <= watch.seq) throw new PartnerError('duplicate', '这件事已经交给 Vora 处理过了，结果在聊天里')
    } catch (error) {
      watch.tasks.delete(clientId)
      throw error
    }
    // Aborted while the input was on its way: no listener would hear it any more.
    if (signal?.aborted) this.abandon(partner, watch, clientId, signal)
    else signal?.addEventListener('abort', () => this.abandon(partner, watch, clientId, signal), { once: true })
    return task.promise
  }

  // One stretch of the call, recorded in Vora's timeline: `id` is the stretch's
  // first line, so recording it again changes nothing.
  recordCall({ id, lines }) {
    if (typeof id !== 'string' || !id) throw new PartnerError('invalid-input', '通话记录格式错误')
    return this.conductor.recordVoiceCall(this.eva().id, { clientId: `voice-call:${id}`, lines }) !== null
  }

  abandon(partner, watch, clientId, signal) {
    const task = watch.tasks.get(clientId)
    if (!task) return
    watch.tasks.delete(clientId)
    task.reject(stopped(signal))
    if (signal.reason !== 'cancel') return
    const queued = this.conductor.queue(partner.id).inputs.find(input => input.clientId === clientId)
    if (queued) this.conductor.removeQueued(partner.id, queued.id)
    // Only this task stops: what waits behind it in Vora's queue still goes.
    else if (this.registry.findMessage(watch.sessionId, clientId)) this.conductor.interrupt(partner.id, { holdQueue: false }).catch(error => this.conductor.report(error, '停止语音任务失败'))
  }

  // One subscription to Vora's events, kept while tasks wait on her. It reads
  // the timeline when a turn ends, so it does not depend on the order in which
  // the input row and the engine's first events were reported.
  watch(partner) {
    const sessionId = partner.canonicalSessionId ?? this.registry.restoreCanonical(partner.id).session.id
    if (this.watching?.sessionId === sessionId) return this.watching
    this.watching?.unsubscribe()
    const watch = { sessionId, seq: this.conductor.latestSeq(sessionId), tasks: new Map(), unsubscribe: null }
    watch.unsubscribe = this.conductor.subscribe(partner.id, event => { if (event.type === 'turn-end') this.turnEnded(watch, event) })
    this.watching = watch
    return watch
  }

  turnEnded(watch, event) {
    const rows = this.registry.messagesAfter(watch.sessionId, watch.seq)
    watch.seq = rows.at(-1)?.seq ?? watch.seq
    const taken = rows.filter(row => row.role === 'user' && watch.tasks.has(row.clientId)).map(row => [row.clientId, watch.tasks.get(row.clientId)])
    if (!taken.length) return
    for (const [clientId] of taken) watch.tasks.delete(clientId)
    if (event.outcome !== 'completed') {
      const error = new PartnerError('turn-failed', event.outcome === 'interrupted' ? '这件事被停下了' : `Vora 这一轮出错：${event.error?.message || event.error?.code || '未知错误'}`)
      for (const [, task] of taken) task.reject(error)
      return
    }
    // A task typed into the chat can join a voice task's turn; the turn's reply still answers it.
    const reply = rows.findLast(row => row.role === 'assistant' && typeof row.content.text === 'string' && row.content.text.trim())?.content.text.trim()
    for (const [, task] of taken) {
      if (reply) task.resolve({ result: conclusion(reply) })
      else task.reject(new PartnerError('no-reply', 'Vora 这一轮没有给出文字回复，请在聊天里查看'))
    }
  }

  close() {
    this.watching?.unsubscribe()
    for (const task of this.watching?.tasks.values() ?? []) task.reject(new PartnerError('runtime-closed', '伙伴运行时已停止'))
    this.watching = null
  }
}

// The conclusion of a reply within what the voice model accepts: the last
// paragraphs that fit, since a reply ends with what it concluded.
export function conclusion(reply) {
  if (reply.length <= VOICE_RESULT_MAX_LENGTH) return reply
  const kept = []
  let length = 0
  for (const paragraph of reply.split(/\n\s*\n/).reverse()) {
    if (length + paragraph.length + 2 > VOICE_RESULT_MAX_LENGTH) break
    kept.unshift(paragraph)
    length += paragraph.length + 2
  }
  return kept.length ? kept.join('\n\n') : `…${reply.slice(-(VOICE_RESULT_MAX_LENGTH - 1))}`
}

function deferred() {
  const task = {}
  task.promise = new Promise((resolve, reject) => Object.assign(task, { resolve, reject }))
  // Nobody may be waiting any more when it fails (the call already ended).
  task.promise.catch(() => {})
  return task
}

function stopped(signal) {
  return new PartnerError('aborted', signal.reason === 'cancel' ? '已取消这件事' : '语音对话已结束，结果会留在聊天里')
}
