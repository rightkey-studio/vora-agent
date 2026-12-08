// What the assistant is doing, as its looks show it: the dock's state, the icons
// that move, the light the character stands on.
export function voicePhase(state) {
  if (state.phase !== 'active') return 'off'
  if (state.attention !== 'conversation') return 'standby'
  if (state.activity === 'answerStart' || state.activity === 'answering') return 'speaking'
  if (state.activity === 'thinking' || state.activity === 'llmOutput') return 'thinking'
  return 'listening'
}

// A few words on where the voice stands. Something that keeps it from working comes
// before what it is doing.
export function phaseLabel(state) {
  if (state.connectionUnavailable) return '无法连接本机语音服务'
  if (state.phase === 'idle') return '语音已关闭'
  if (state.phase !== 'active') return state.stage
  if (state.micOff) return '麦克风已关闭'
  if (state.inputWarning) return state.inputWarning
  if (state.attentionChanging) return state.attention === 'listening' ? '正在关闭云端连接' : '正在连接语音'
  const name = state.wake?.names?.[0]
  return { standby: name ? `说「${name}」唤醒` : '说唤醒词', listening: '正在听', thinking: '正在想', speaking: '正在说' }[voicePhase(state)]
}

// The microphone's level as the looks use it, 0 to 1.
export const voiceLevel = state => (state.phase === 'active' && !state.micOff ? Math.min(1, (state.localLevel || 0) * 5) : 0)

// The voice is between two states, or cannot be reached: its controls wait.
export const voiceBusy = state => !['idle', 'active'].includes(state.phase) || state.attentionChanging === true || state.routeSwitching === true || state.connectionUnavailable === true
