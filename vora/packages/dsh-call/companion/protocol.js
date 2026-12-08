export const COMPANION_PROTOCOL = 'companion/1'
export const CONTROL_ENDPOINTS = new Set(['voice/start', 'voice/stop', 'voice/microphone', 'voice/mute', 'voice/attention', 'voice/devices', 'voice/select-microphone', 'voice/resume'])
export function decodeMessage(line) {
  if (Buffer.byteLength(line) > 1048576) throw Error('悬浮程序消息超过限制')
  const value = JSON.parse(line)
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.protocol !== COMPANION_PROTOCOL) throw Error('悬浮程序协议不匹配，要求 companion/1')
  return value
}
export function sameRun(left, right) {
  return left?.callId === right?.callId && left?.runtimeRevision === right?.runtimeRevision && left?.epoch === right?.epoch
}
