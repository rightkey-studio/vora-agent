/** One call over MOSS, from opening the microphone to writing down what was said. */
import { createMeter } from '../voice/meter.mjs'

const CONTENT_LIMIT = 2000
/** Milliseconds: how long nobody may speak, how long a goodbye still sounds after its last word was sent, and how long a change of voice may hold the greeting back. */
export const CALL_TIMINGS = Object.freeze({ silence: 180_000, farewell: 2500, voice: 3000 })
const GONE = new Set(['relay_unavailable', 'rtc_connect_timeout'])

/** @returns {string} Why the line could not be opened, as a code of voice/reasons.mjs. */
export function refusal(error) {
  const { code = '', status, message = '' } = error ?? {}
  if (code === 'microphone_unavailable') return 'microphone-lost'
  if (code === 'delegation_unavailable') return 'voice-delegation'
  if (/^(?:voice|microphone)-/u.test(code) || code === 'timeout') return code
  if (/balance|insufficient_(?:funds|quota|credit)/iu.test(code + ' ' + message)) return 'voice-balance'
  if (status === 429) return 'voice-busy'
  return error instanceof TypeError || GONE.has(code) || GONE.has(message) ? 'voice-offline' : 'voice-refused'
}

/** What was said since it was last written down, in the order it began. */
function transcript() {
  const lines = new Map()
  let written = new Set()
  return {
    say(role, key, text) {
      const id = role + key
      if (written.has(id)) return
      if (text?.trim()) lines.set(id, { role, text: text.trim() })
      else lines.delete(id)
    },
    take() {
      const said = [...lines.values()]
      written = new Set([...written, ...lines.keys()])
      lines.clear()
      return said
    },
  }
}

/**
 * @param {object} on What a call stands on: `request` and `subscribe` of the Host, `hasKey`, `openMicrophone`, `createAudio`, `connect` of the SDK, `ring`, which sounds until what it returns is called, and `trace`, which is told what the call was given and keeps its events (trace.mjs).
 * @returns {(partnerId: string, hear: (news: { state: 'talking', id: string, reason?: string } | { speaking: boolean } | { state: 'failed', reason: string } | { state: 'over' }) => void) => { mute: (muted: boolean) => void, interrupt: () => void, tune: (settings: object, events: object[]) => void, send: (event: object) => boolean, end: () => void }}
 *   Rings a partner. `hear` is told when it answers, when its voice begins and stops, why it failed or broke off, and when the partner hung up. After `end` nothing more is heard.
 *   `tune` takes changed settings and the events that bring MOSS up to date; `send` passes on any event as it is and throws what the SDK does not let through.
 */
export function createDial({ request, subscribe, hasKey, openMicrophone, createAudio, connect, ring, trace, timings = CALL_TIMINGS }) {
  return function dial(partnerId, hear) {
    const opening = new AbortController(), said = transcript(), matters = new Set(), used = new Set(), unsent = []
    let stream = null, audio = null, output = null, call = null, callId = null, unsubscribe = null, record = null, quieten = null, heard = null, spoken = null, instant = false, speaking = null, replied = false
    let over = false, answered = false, muted = false, ending = false, stretch = 0, quiet = null, leaving = null, voiced = null

    const setMuted = () => stream?.getAudioTracks().forEach(track => { track.enabled = answered && !muted })

    /** Sends what must not be lost; while the line is being repaired it waits. */
    function pass(event) {
      const passed = Boolean(call?.sendEvent(event))
      if (passed) record?.add('app', event)
      return passed
    }
    function send(event) {
      if (unsent.length || !pass(event)) unsent.push(event)
    }
    function resend() {
      while (unsent.length && pass(unsent[0])) unsent.shift()
    }

    const loud = value => { if (output) output.gain.value = value }
    function setSpeaking(run) {
      if (speaking === run) return
      const changed = Boolean(speaking) !== Boolean(run)
      speaking = run
      if (changed) hear({ speaking: Boolean(run) })
    }
    // Quiet at once; MOSS then ends the answer on its side.
    function interrupt() {
      if (over || !speaking) return
      loud(0)
      pass({ action: 'response.cancel', run_id: speaking })
    }

    function writeDown() {
      const lines = said.take()
      if (!callId || !lines.length) return
      request('voice/call/record', { callId, id: `${callId}:${stretch++}`, lines }).catch(error => console.error('call: could not write down what was said:', error.code))
    }

    function end() {
      if (over) return
      over = true
      quieten?.()
      opening.abort(new DOMException('Call ended', 'AbortError'))
      clearTimeout(quiet)
      clearTimeout(leaving)
      unsubscribe?.()
      writeDown()
      if (callId) request('voice/call/close', { callId }).catch(error => console.error('call: not closed in the Host:', error.code))
      // The SDK says goodbye over the open channel first, so the audio stays until it is done.
      const closed = call ? call.hangup().catch(error => console.warn('call: MOSS did not confirm the end:', error.code)) : Promise.resolve()
      stream?.getTracks().forEach(track => track.stop())
      void closed.finally(() => { audio?.close(); record?.close() })
    }
    function finish(news) {
      if (over) return
      end()
      hear(news)
    }
    const fail = reason => finish({ state: 'failed', reason })

    // A line left open costs money and keeps sending the room's sound.
    function stir() {
      clearTimeout(quiet)
      quiet = setTimeout(() => { if (matters.size) stir(); else fail('silence') }, timings.silence)
    }

    function delegate({ delegation, objective }) {
      const id = delegation?.id
      if (!id || matters.has(id)) return
      matters.add(id)
      // The partner reads what was said before the matter it is given.
      writeDown()
      request('voice/call/delegate', { callId, id, objective }).catch(({ code }) => {
        console.error('call: matter not handed over:', code)
        settle({ id, status: 'failed', text: '这件事没能交出去，请用户在聊天里再说一次', spoken: true })
      })
    }
    function settle({ id, status, text, spoken }) {
      if (over || !matters.has(id)) return
      if (status !== 'in_progress') matters.delete(id)
      stir()
      send(spoken ? { action: 'session.commentary.append', event_id: crypto.randomUUID(), delegation_id: id, status, content: text.slice(0, CONTENT_LIMIT) }
        : { action: 'session.delegation.cancel', delegation_id: id })
    }

    async function useTool({ call_id: id, name }) {
      // The same call may be announced twice.
      if (!id || used.has(id)) return
      used.add(id)
      let output = '没有这个工具'
      if (name === 'end_conversation') {
        ending = true
        leaving = setTimeout(() => finish({ state: 'over' }), timings.farewell * 2)
        // Asked to go on after a goodbye it says another one.
        if (replied) return
        output = '马上挂断，现在道别'
      } else if (name === 'cancel_task') {
        output = await request('voice/call/cancel', { callId }).then(({ cancelled }) => cancelled ? '已经停下了' : '现在没有正在处理的事', () => '没能停下，请用户到聊天里停止')
      }
      if (!over) send({ action: 'conversation.item.create', item: { type: 'function_call_output', call_id: id, output } })
    }

    function onEvent(event) {
      // The receipt comes after the call is over.
      record?.add('moss', event)
      if (over) return
      const { action, data = {} } = event
      switch (action) {
        case 'session_attached':
          if (data.delegation && (data.delegation.type ?? data.delegation) !== 'client') fail('voice-delegation')
          return
        case 'voice_changed': case 'error':
          if (action === 'error') {
            console.warn('call: MOSS refused an event:', data.error?.code)
            // It may have been the interruption.
            loud(1)
          }
          return voiced?.(action === 'voice_changed' && !data.error)
        case 'input.speech.started':
          if (instant) interrupt()
          return stir()
        case 'response.audio.started':
          loud(1)
          replied = true
          setSpeaking(data.run_id)
          if (ending) {
            // The goodbye itself: long enough to finish, should its end never be told.
            clearTimeout(leaving)
            leaving = setTimeout(() => finish({ state: 'over' }), timings.farewell * 4)
          }
          return stir()
        case 'response.audio.stop':
          if (data.run_id === speaking) setSpeaking(null)
          return
        case 'input.transcript.done': case 'input.transcript.revised':
          if (action === 'input.transcript.done') replied = false
          said.say('user', data.turn, data.text)
          return stir()
        case 'output.transcript.done': return said.say('assistant', data.run_id, data.text)
        // What it had said when it was cut short.
        case 'response.interrupted':
          if (data.run_id === speaking) setSpeaking(null)
          return said.say('assistant', data.run_id, data.text)
        case 'response.ended':
          if (data.run_id === speaking) setSpeaking(null)
          if (!ending) return
          clearTimeout(leaving)
          leaving = setTimeout(() => finish({ state: 'over' }), timings.farewell)
          return
        case 'session.delegation.created': return delegate(data)
        case 'session.delegation.cancelled': {
          const id = data.delegation_id
          if (!matters.delete(id)) return
          return void request('voice/call/cancel', { callId, id }).catch(({ code }) => console.error('call: matter not cancelled:', code))
        }
        case 'response.function_call_arguments.done': return void useTool(data)
        case 'response.done': return data.response?.output?.filter(({ type }) => type === 'function_call').forEach(useTool)
        case 'conversation.item.created':
          if (data.item?.type === 'function_call_output' || data.item?.call_id) send({ action: 'response.create', response: { call_ids: [data.item.call_id] } })
      }
    }

    function onState(state, reason) {
      if (over) return
      record?.add('app', { action: 'app.connection', data: { state, ...(reason && { reason: reason.code ?? reason.reason ?? reason.message }) } })
      if (state === 'active') resend()
      if (state === 'disconnected' || state === 'ended') {
        console.warn('call: broke off:', reason?.code ?? reason?.reason ?? state)
        const code = refusal(reason)
        fail(code === 'microphone-lost' || code === 'voice-balance' ? code : 'lost')
      }
    }

    /** Whether it now speaks in the voice chosen. The call goes on either way. */
    async function changeVoice(voice) {
      if (!voice) return true
      const { promise, resolve } = Promise.withResolvers()
      const timer = setTimeout(resolve, timings.voice, false)
      voiced = resolve
      send({ action: 'change_voice', voice_name: voice.id })
      const changed = await promise
      clearTimeout(timer)
      voiced = null
      return changed
    }

    async function open() {
      if (!await hasKey()) throw Object.assign(new Error('no key'), { code: 'voice-key-missing' })
      if (over) return
      audio = createAudio()
      output = audio.createGain()
      output.connect(audio.destination)
      spoken = createMeter(audio, output)
      const microphone = await openMicrophone()
      if (over) return microphone.getTracks().forEach(track => track.stop())
      stream = microphone
      heard = createMeter(audio, audio.createMediaStreamSource(microphone))
      // Until it is answered the microphone only hears the ringing.
      setMuted()
      quieten = ring()
      const [opened] = await Promise.all([request('voice/call/open', { partnerId }), audio.resume()])
      if (over) return void request('voice/call/close', { callId: opened.told.id }).catch(({ code }) => console.error('call: not closed in the Host:', code))
      const { told } = opened
      callId = told.id
      instant = told.settings.interrupt === 'instant'
      record = trace(told)
      unsubscribe = subscribe(event => { if (event.type === 'voice.task' && event.callId === callId) settle(event) })
      const connected = await connect(opened.grant, {
        stream, audioContext: audio, destination: output, signal: opening.signal, session: told.session, delegation: 'client', onEvent, onState,
        getResumeGrant: ({ sessionId, controlCredential }) => request('voice/call/renew', { callId, sessionId, credential: controlCredential }),
      })
      if (over) return void connected.hangup().catch(({ code }) => console.warn('call: MOSS did not confirm the end:', code))
      call = connected
      const changed = await changeVoice(told.voice)
      if (over) return
      quieten()
      answered = true
      setMuted()
      resend()
      opened.events.forEach(send)
      send({ action: 'response.create', response: { instructions: told.greeting } })
      hear({ state: 'talking', id: callId, ...(!changed && { reason: 'voice-unchanged' }) })
      stir()
    }
    open().catch(error => {
      if (over) return
      console.warn('call: not connected:', error.code ?? error.message)
      fail(refusal(error))
    })

    return {
      mute(value) { muted = value; setMuted() },
      interrupt,
      /** How loud the one is who speaks now, 0 to 1. */
      level: () => over ? 0 : (speaking ? spoken : heard)?.() ?? 0,
      tune(settings, events) {
        instant = settings.interrupt === 'instant'
        events.forEach(send)
      },
      send: event => !over && pass(event),
      end,
    }
  }
}
