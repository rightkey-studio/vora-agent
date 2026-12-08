import React from 'react'
import { MessageBubble } from './message-bubble.js'
const h = React.createElement
export function PresentationNotice({ display, recover, reload }) {
  const companion = display.companion || {}, busy = display.recovering || ['preparing', 'starting'].includes(companion.phase)
  const detail = display.recoveryError || companion.reason
  if (busy || detail) return h(MessageBubble, { tone: 'error', role: busy ? 'status' : 'alert' },
    h('div', null, busy ? companion.phase === 'starting' ? '正在打开桌面悬浮…' : '正在准备桌面悬浮…' : '桌面悬浮暂时不可用，助手已显示在应用内。'),
    detail && h('details', null, h('summary', null, '查看详情'), h('div', null, detail)),
    companion.canRecover && h('button', { type: 'button', disabled: busy, onClick: recover }, busy ? '正在恢复…' : '恢复桌面悬浮'))
  if (display.error) return h(MessageBubble, { tone: 'error', role: 'alert' },
    h('div', null, '助手显示设置暂时无法同步。'),
    h('details', null, h('summary', null, '查看详情'), h('div', null, display.error)),
    h('button', { type: 'button', disabled: display.reloading, onClick: reload }, display.reloading ? '正在同步…' : '重新同步'))
  return null
}
