import { ACTION_IDS } from './model-manifest.js'
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const number = (value, fallback) => Number.isFinite(value) ? value : fallback

export function viewSettings(settings = {}) {
  return {
    presentation: settings.presentation === 'floating' ? 'floating' : 'immersive',
    x: clamp(number(settings.x, 0), -45, 45),
    y: clamp(number(settings.y, 0), -40, 40),
    scale: clamp(number(settings.scale, 1), .5, 1.8),
    tracking: settings.tracking !== false,
    motion: settings.motion !== false,
    action: ACTION_IDS.includes(settings.action) ? settings.action : 'idle',
  }
}

export function stageLayout(width, height, modelWidth, modelHeight, settings = {}) {
  const view = viewSettings(settings), w = Math.max(1, number(width, 1)), h = Math.max(1, number(height, 1))
  if (view.presentation === 'floating') {
    const scale = Math.min(w * .94 / Math.max(1, number(modelWidth, 1)), h * .94 / Math.max(1, number(modelHeight, 1)))
    return { x: w / 2, y: h / 2, scale, width: modelWidth * scale, height: modelHeight * scale }
  }
  const scale = h * 1.03 / Math.max(1, number(modelHeight, 1)) * view.scale
  return { x: w * (.5 + view.x / 100), y: h * (.5 + view.y / 100), scale, width: Math.max(1, number(modelWidth, 1)) * scale, height: Math.max(1, number(modelHeight, 1)) * scale }
}

export function dragPosition(start, point, viewport) {
  const view = viewSettings({ ...start.view, x: start.view.x + (point.x - start.point.x) * 100 / Math.max(1, viewport.width), y: start.view.y + (point.y - start.point.y) * 100 / Math.max(1, viewport.height) })
  return { x: view.x, y: view.y }
}

export function canAnimateSpeech(state = {}) {
  return state.phase === 'active' && state.attention === 'conversation' && !state.attentionChanging && !state.muted && !state.autoplay && !state.connectionUnavailable && ['answerStart', 'answering', 'llmOutput'].includes(state.activity)
}

export function mouthTarget(state, seconds, now = Date.now()) {
  if (!canAnimateSpeech(state)) return 0
  if (!state.playbackMeterSupported || !Number.isFinite(state.playbackReceivedAt) || state.playbackReceivedAt <= 0 || Math.abs(now - state.playbackReceivedAt) > 600) return 0
  const level = clamp(number(state.playbackLevel, 0), 0, 1)
  if (level < .002) return 0
  // The output meter tracks sound energy; articulation is visual modulation, not phoneme timing.
  const articulation = .82 + .18 * Math.sin(number(seconds, 0) * Math.PI * 8.6)
  return clamp((Math.sqrt(level) - .035) * 2.2, 0, 1) * articulation
}

export function canvasPoint(pointer, bounds, viewport) {
  return {
    x: (pointer.x - bounds.left) * viewport.width / Math.max(1, bounds.width),
    y: (pointer.y - bounds.top) * viewport.height / Math.max(1, bounds.height),
  }
}
