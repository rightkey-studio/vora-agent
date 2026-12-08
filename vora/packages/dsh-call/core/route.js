// The contract every voice route implements. The session talks to a route only
// through these members, so it never needs to know which route it is driving.
//
// Calls
//   start({ persona, instructions, tools, sessionId, onEvent }) -> { sessionId }
//   stop()
//   audio(pcm)                 16-bit mono PCM at CAPTURE_RATE, one 20 ms frame
//   microphone(on)
//   played({ runId, turnId, chunkId })
//   playbackDone({ runId, turnId })
//   playbackStopped({ runId, turnId, playedMs, reason })
//   progress(delegationId, text, { spoken })
//   settle(delegationId, { result } | { error } | { result, silent: true })
//   toolResult(callId, output, { respond })   respond: false keeps the route from speaking again
//
// Events (passed to onEvent)
//   input-start
//   input        { text, final, turn?, revised? }
//   output       { text, final, runId }
//   audio-start  { runId, turnId }
//   audio        { pcm, runId, turnId, chunkId }   16-bit mono PCM at PLAYBACK_RATE
//   audio-end    { runId, turnId }                 the route has sent every chunk
//   audio-stop   { runId, turnId, reason }         stop playing this run now
//   interrupted  { runId, text }                   what had been said before the cut
//   delegation   { id, objective, purpose, context, timeoutMs }
//   delegation-cancelled { id, reason }
//   tool         { callId, name, arguments }
//   error        { code }                          the conversation continues
//   failure      { error }                         the route is closed; no events follow

export const CAPTURE_RATE = 16000
export const PLAYBACK_RATE = 48000

const CALLS = ['start', 'stop', 'audio', 'microphone', 'played', 'playbackDone', 'playbackStopped', 'progress', 'settle', 'toolResult']

export function assertRoute(route) {
  for (const name of CALLS) if (typeof route?.[name] !== 'function') throw new Error(`语音线路缺少 ${name}`)
  if (route.inputRate !== CAPTURE_RATE || route.outputRate !== PLAYBACK_RATE) throw new Error('语音线路的采样率与播放层不一致')
  return route
}
