import { PartnerError } from '../partners/errors.js'
import { partnerLanguage, partnerSpeaker, partnerVoice, withPartnerLanguage, withPartnerSpeaker, withPartnerVoice } from './capabilities.js'
import { partnerPromptParts } from './prompt.js'

// What a voice reply carries back: the conclusion, read aloud by the voice model.
export const VOICE_RESULT_MAX_LENGTH = 2000
// How much of the partner's chat a voice conversation is told about when it opens.
const CONVERSATION_ROWS = 20

// What a live call speaks through. The voice speaks as the partner called and works
// through it: a task the voice model hands over is the partner's input like a typed
// one, and the reply of the turn that took it is the task's result.
//
// Tasks queue: one spoken while the partner works waits for its own turn rather than
// joining the running one, so every task gets its own conclusion. What was said
// in the call is recorded in the partner's timeline (recordCall) and reaches its model
// with its next input.
export class VoicePort {
  constructor({ registry, conductor }) {
    Object.assign(this, { registry, conductor })
    // By canonical session: the last row a finished turn was read up to, and the tasks waiting on a turn.
    this.watching = new Map()
  }

  // Who the voice speaks as: the partner's profile, its memory index and the user's profile.
  identity(partnerId) {
    const { name, jobTitle, description, soul, user, memoryEnabled, memoryIndex } = partnerPromptParts(this.registry, partnerId, null)
    return { name, jobTitle, description, persona: soul, userProfile: user, memory: memoryEnabled ? memoryIndex : '', voice: partnerVoice(this.registry.capabilities(partnerId)), language: this.language(partnerId) }
  }

  /** @param {{ id: string, name: string } | null} voice What it sounds like in a call; null is the voice service's own choice. */
  setVoice(partnerId, voice) {
    this.registry.update(partnerId, { capabilities: capabilities => withPartnerVoice(capabilities, voice) })
    return partnerVoice(this.registry.capabilities(partnerId))
  }

  /** Who says the partner's voice messages. */
  speaker(partnerId) { return partnerSpeaker(this.registry.capabilities(partnerId), this.registry.get(partnerId).avatar) }

  setSpeaker(partnerId, speaker) {
    this.registry.update(partnerId, { capabilities: capabilities => withPartnerSpeaker(capabilities, speaker) })
    return this.speaker(partnerId)
  }

  /** The language it speaks in voice messages and calls; null follows the conversation. Its next model request is told of a change (prompt.js). */
  language(partnerId) { return partnerLanguage(this.registry.capabilities(partnerId)) }

  setLanguage(partnerId, language) {
    this.registry.update(partnerId, { capabilities: capabilities => withPartnerLanguage(capabilities, language) })
    return this.language(partnerId)
  }

  // The newest lines of the partner's own chat with the user, oldest first.
  recentConversation(partnerId) {
    const partner = this.registry.get(partnerId)
    if (!partner.canonicalSessionId) return []
    return this.conductor.suggestionMaterial(partner.id, CONVERSATION_ROWS).messages
      .map(message => ({ role: message.role, text: typeof message.content.text === 'string' ? message.content.text.trim() : '' }))
      .filter(line => line.text)
  }

  // Runs one spoken task as the partner's input and resolves with `{ result }` once
  // the turn that took it ends. `id` is the voice model's delegation ID;
  // the same ID never runs twice. Aborting with reason 'cancel' stops the partner's
  // turn (or withdraws the task while it waits); any other abort (the call
  // ended, or it ran too long to wait for) only stops waiting: the partner finishes
  // and its reply stays in the chat. `onWaiting` hears that the task's turn needs
  // an answer in the chat, an `approval` or a `question`.
  async delegate({ partnerId, id, objective, signal = null, onWaiting = () => {} }) {
    if (typeof id !== 'string' || !id || typeof objective !== 'string' || !objective.trim()) throw new PartnerError('invalid-input', '语音任务格式错误')
    const partner = this.registry.get(partnerId)
    const clientId = `voice:${id}`
    if (signal?.aborted) throw stopped(signal)
    const watch = this.watch(partner)
    if (watch.tasks.has(clientId)) return watch.tasks.get(clientId).promise
    const task = Object.assign(deferred(), { onWaiting })
    watch.tasks.set(clientId, task)
    try {
      const { duplicate } = await this.conductor.send(partner.id, { text: objective.trim(), voice: true, clientId })
      // Handed over before (a Host restart since): its turn is over unless it still waits or runs.
      const earlier = duplicate ? this.registry.findMessage(watch.sessionId, clientId) : null
      if (earlier && earlier.seq <= watch.seq) throw new PartnerError('duplicate', '这件事已经处理过了，结果在聊天里')
    } catch (error) {
      watch.tasks.delete(clientId)
      throw error
    }
    // Aborted while the input was on its way: no listener would hear it any more.
    if (signal?.aborted) this.abandon(partner, watch, clientId, signal)
    else signal?.addEventListener('abort', () => this.abandon(partner, watch, clientId, signal), { once: true })
    return task.promise
  }

  // One stretch of the call, recorded in the partner's timeline: `id` is the stretch's
  // first line, so recording it again changes nothing.
  recordCall({ partnerId, id, lines }) {
    if (typeof id !== 'string' || !id) throw new PartnerError('invalid-input', '通话记录格式错误')
    return this.conductor.recordVoiceCall(partnerId, { clientId: `voice-call:${id}`, lines }) !== null
  }

  abandon(partner, watch, clientId, signal) {
    const task = watch.tasks.get(clientId)
    if (!task) return
    watch.tasks.delete(clientId)
    task.reject(stopped(signal))
    if (signal.reason !== 'cancel') return
    const queued = this.conductor.queue(partner.id).inputs.find(input => input.clientId === clientId)
    if (queued) this.conductor.removeQueued(partner.id, queued.id)
    // Only this task stops: what waits behind it in the queue still goes.
    else if (this.registry.findMessage(watch.sessionId, clientId)) this.conductor.interrupt(partner.id, { holdQueue: false }).catch(error => this.conductor.report(error, '停止语音任务失败'))
  }

  // One subscription to each partner's events, kept once it was given a task. It reads
  // the timeline when a turn ends, so it does not depend on the order in which
  // the input row and the engine's first events were reported.
  watch(partner) {
    const sessionId = partner.canonicalSessionId ?? this.registry.restoreCanonical(partner.id).session.id
    const known = this.watching.get(sessionId)
    if (known) return known
    const watch = { sessionId, seq: this.conductor.latestSeq(sessionId), tasks: new Map(), unsubscribe: null }
    watch.unsubscribe = this.conductor.subscribe(partner.id, event => {
      if (event.type === 'turn-end') this.turnEnded(watch, event)
      else if (event.type === 'interaction') this.waiting(watch, event.interaction)
    })
    this.watching.set(sessionId, watch)
    return watch
  }

  // The tasks the turn under way took, among the rows since the turn before it.
  taken(watch, rows) {
    return rows.filter(row => row.role === 'user' && watch.tasks.has(row.clientId)).map(row => [row.clientId, watch.tasks.get(row.clientId)])
  }

  waiting(watch, { kind }) {
    for (const [, task] of this.taken(watch, this.registry.messagesAfter(watch.sessionId, watch.seq))) task.onWaiting(kind)
  }

  turnEnded(watch, event) {
    const rows = this.registry.messagesAfter(watch.sessionId, watch.seq)
    watch.seq = rows.at(-1)?.seq ?? watch.seq
    const taken = this.taken(watch, rows)
    if (!taken.length) return
    for (const [clientId] of taken) watch.tasks.delete(clientId)
    if (event.outcome !== 'completed') {
      const error = new PartnerError('turn-failed', event.outcome === 'interrupted' ? '这件事被停下了' : `这一轮出错：${event.error?.message || event.error?.code || '未知错误'}`)
      for (const [, task] of taken) task.reject(error)
      return
    }
    // A task typed into the chat can join a voice task's turn; the turn's reply still answers it.
    const reply = rows.findLast(row => row.role === 'assistant' && typeof row.content.text === 'string' && row.content.text.trim())?.content.text.trim()
    for (const [, task] of taken) {
      if (reply) task.resolve({ result: conclusion(reply) })
      else task.reject(new PartnerError('no-reply', '这一轮没有给出文字回复，请在聊天里查看'))
    }
  }

  close() {
    for (const { unsubscribe, tasks } of this.watching.values()) {
      unsubscribe()
      for (const task of tasks.values()) task.reject(new PartnerError('runtime-closed', '伙伴运行时已停止'))
    }
    this.watching.clear()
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
