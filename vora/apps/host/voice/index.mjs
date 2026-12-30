/** Voice input and live calls: the user's MOSS key, what a call is told, and the matters it hands to the partner. */
import { randomUUID } from 'node:crypto'
import { failure } from '../state.mjs'
import { callSession, GREETING } from './context.mjs'
import { createMoss, LIVE_MODEL } from './moss.mjs'
import { CALL_DEFAULTS, changeEvents, openingEvents } from './settings.mjs'

/** Where the key is kept among the Host's credentials. */
export const MOSS_KEY = 'VORA_MOSS_API_KEY'
// A matter that takes a while gets one spoken word that it is still going; one that takes too long to wait for is closed
// in the call, and the partner goes on.
export const TASK_TIMINGS = Object.freeze({ progressMs: 45_000, limitMs: 600_000 })
const STILL_WORKING = '这件事还在处理，需要多一点时间'
const LEFT_IN_CHAT = '这件事比较久，还没做完；做完的结果会留在聊天里'
const UNNAMED = '未命名音色'
// What MOSS calls the languages of its voices (platform.moss.cn/docs/reference/voices-public).
const VOICE_LANGUAGES = { zh: 'zh-CN', en: 'en-US', ja: 'ja-JP', ko: 'ko-KR' }
const WAITING = { approval: '这件事需要用户批准，请用户到聊天里确认', question: '这件事需要用户做个选择，请用户到聊天里回答' }

/**
 * @param {object} options
 * @param {object} options.credentials The Host's credential store.
 * @param {import('../../../packages/partners/core/engine/voice-port.js').VoicePort} options.port Reaches the partner called.
 * @param {ReturnType<import('./settings.mjs').openCallSettings>} options.settings How calls are held.
 * @param {ReturnType<import('./log.mjs').openCallLog>} options.log What each call was told and what came of it.
 * @param {(event: object) => void} options.emit Tells the page how a delegated matter goes, as `voice.task` events.
 * @returns {{ request: Function, close: () => void }}
 */
export function createVoice({ credentials, port, settings, log, emit, moss = createMoss({ readKey: async () => (await credentials.resolve(MOSS_KEY))?.value }), timings = TASK_TIMINGS }) {
  const previews = new Map()
  let call = null, began = Promise.resolve()
  const current = callId => {
    if (call?.id !== callId) throw failure('not-found')
    return call
  }
  function end() {
    // What is under way stays with the partner; only the call stops waiting.
    for (const controller of call?.tasks.values() ?? []) controller.abort('closed')
    call = null
  }
  const state = async () => ({ configured: (await credentials.describe(MOSS_KEY)).configured })

  async function saveKey(key, signal) {
    if (key === null) await credentials.unset(MOSS_KEY)
    else {
      await moss.check(key, signal)
      signal.throwIfAborted()
      await credentials.set(MOSS_KEY, key)
    }
    return state()
  }

  const labels = (tags, own, other) => (tags ?? []).map(tag => tag[own] ?? tag[other]).filter(Boolean)
  async function voices({ language, ...asked }, signal) {
    const { data = [], has_more: more, next_cursor: next } = await moss.voices({ ...asked, ...(language ? { language: VOICE_LANGUAGES[language] } : {}) }, { signal })
    return {
      voices: data.map(({ id, name, gender, voice_tags: tags, preview_audio_url: address }) => {
        if (address) previews.set(id, address)
        return { id, name: name || UNNAMED, gender: gender ?? '', tags: { zh: labels(tags, 'label_zh', 'label_en'), en: labels(tags, 'label_en', 'label_zh') }, preview: Boolean(address) }
      }),
      next: more && next || null,
    }
  }

  // The voice of a partner may have been listed in an earlier run, and the address of a sample holds only for a while: MOSS finds a voice by its ID too.
  async function preview(id, signal) {
    try { if (previews.has(id)) return await moss.preview(previews.get(id), signal) } catch (error) { if (error.code !== 'voice-refused') throw error }
    const { data = [] } = await moss.voices({ keyword: id, language: '' }, { signal })
    const address = data.find(voice => voice.id === id)?.preview_audio_url
    if (address) previews.set(id, address)
    return moss.preview(address, signal)
  }

  async function open({ partnerId }, signal) {
    const { voice, language, ...identity } = port.identity(partnerId)
    // The partner's own language comes before the one set for every call.
    const held = language ? { language } : {}, chosen = { ...settings.get(), ...held }
    const session = callSession(identity, port.recentConversation(partnerId), chosen)
    // MOSS wants a name for whoever calls. It is made up for this one call and says nothing of the user.
    const user = 'vora-' + randomUUID()
    const grant = await moss.grant(user, signal)
    signal.throwIfAborted()
    end()
    call = { id: randomUUID(), partnerId, user, held, tasks: new Map() }
    const told = { id: call.id, partnerId, name: identity.name, at: Date.now(), model: LIVE_MODEL, voice, settings: chosen, session, greeting: GREETING }
    // A call does not wait for its log, nor fail with it.
    began = log.begin(told).catch(error => console.error('voice: this call is not logged:', error.message))
    return { grant, told, events: openingEvents(chosen) }
  }

  // Runs beside the request that handed it over: a matter may take longer than any request waits.
  async function work(owner, { id, objective }) {
    const controller = new AbortController(), { signal } = controller
    owner.tasks.set(id, controller)
    const tell = (status, text, spoken = true) => { if (call === owner) emit({ type: 'voice.task', callId: owner.id, id, status, text, spoken }) }
    const progress = setTimeout(() => tell('in_progress', STILL_WORKING), timings.progressMs)
    const limit = setTimeout(() => controller.abort('timeout'), timings.limitMs)
    try {
      const { result } = await port.delegate({ partnerId: owner.partnerId, id, objective, signal, onWaiting: kind => tell('in_progress', WAITING[kind] ?? WAITING.question) })
      tell('completed', result)
    } catch (error) {
      if (signal.reason === 'timeout') tell('completed', LEFT_IN_CHAT)
      else tell('failed', signal.reason === 'cancel' ? '已取消' : '这件事没有办成：' + error.message, signal.reason !== 'cancel')
    } finally {
      clearTimeout(progress)
      clearTimeout(limit)
      owner.tasks.delete(id)
    }
  }

  return {
    async request(operation, payload, signal) {
      switch (operation) {
        case 'voice/get': return state()
        case 'voice/key': return saveKey(payload.key, signal)
        case 'voice/transcribe': return { text: (await moss.transcribe(payload.audio, signal)).trim() }
        case 'voice/voices': return voices(payload, signal)
        case 'voice/preview': return preview(payload.id, signal)
        case 'voice/partner': return { voice: port.identity(payload.partnerId).voice }
        case 'voice/partner/set': return { voice: port.setVoice(payload.partnerId, payload.voice) }
        case 'voice/speaker': return { speaker: port.speaker(payload.partnerId) }
        case 'voice/speaker/set': return { speaker: port.setSpeaker(payload.partnerId, payload.speaker) }
        case 'voice/language': return { language: port.identity(payload.partnerId).language }
        case 'voice/language/set': return { language: port.setLanguage(payload.partnerId, payload.language) }
        case 'voice/settings': return { settings: settings.get(), defaults: CALL_DEFAULTS }
        case 'voice/settings/set': {
          const before = settings.get(), after = settings.set(payload.patch)
          return { settings: after, events: changeEvents({ ...before, ...call?.held }, { ...after, ...call?.held }) }
        }
        case 'voice/calls': return { calls: await log.list() }
        case 'voice/calls/get': return log.read(payload.id)
        case 'voice/calls/clear': return log.clear().then(() => ({}))
        // The last of it arrives after the call is closed.
        case 'voice/call/log': return began.then(() => log.add(payload.callId, payload.entries)).then(() => ({}))
        case 'voice/call/open': return open(payload, signal)
        case 'voice/call/renew': return moss.renew({ user: current(payload.callId).user, sessionId: payload.sessionId, credential: payload.credential }, signal)
        case 'voice/call/record': return { recorded: port.recordCall({ partnerId: current(payload.callId).partnerId, id: payload.id, lines: payload.lines }) }
        case 'voice/call/delegate': {
          const owner = current(payload.callId)
          if (!owner.tasks.has(payload.id)) void work(owner, payload)
          return {}
        }
        case 'voice/call/cancel': {
          const { tasks } = current(payload.callId)
          const stopping = payload.id ? [tasks.get(payload.id)].filter(Boolean) : [...tasks.values()]
          for (const controller of stopping) controller.abort('cancel')
          return { cancelled: stopping.length }
        }
        case 'voice/call/close':
          if (call?.id === payload.callId) end()
          return {}
        default: throw failure('unsupported-operation')
      }
    },
    close: end,
  }
}
