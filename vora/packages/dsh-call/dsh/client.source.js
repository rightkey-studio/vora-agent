import { PresentationRemote } from './presentation-remote.js'
import { PresentationNotice } from './presentation-notice.js'
import { MessageBubble } from './message-bubble.js'
import { useLiveTranscript } from './live-transcript.js'
import * as scene from '../visual/client.source.js'
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { VoiceRemote } from './voice-remote.js'
import { CallCapsule, CallDock, clampCharacterScale } from './capsule.js'
import { CallButton } from './controls.js'
import { phaseLabel } from './voice-phase.js'
import { DeepseekIcon, CallEnd01Icon } from '@hugeicons/core-free-icons'
import { CSS } from './styles.js'
import { CHAT_CSS, installCallChat } from './chat.js'
import { createCallVisualService } from './visual-service.js'
import { WakePanel, WAKE_SETTINGS_CSS } from './wake-settings.js'

export const inject = []
const h = React.createElement
// 语音通话暂未开放（macOS 与 Windows 统一锁定）；原界面装配保留在 mountCallClient 中待后续优化恢复。
export function apply() {}

export function mountCallClient(ctx) {
  installCallChat(ctx)
  const rpc = async (endpoint, payload) => {
    const result = await ctx.connection.rpc.call('/dsh-call', endpoint, payload, AbortSignal.timeout(30000))
    if (!result.ok) throw new Error(result.error?.message || '无法连接通话服务')
    return result.value
  }
  const client = new VoiceRemote(rpc)
  const presentation = new PresentationRemote(rpc)
  ctx.provide('callPresentation', presentation)
  ctx.effect(() => () => presentation.dispose())
  let closeApp = () => {}
  ctx.inject(['assistantApps'], (scope) => {
    closeApp = () => scope.assistantApps.close({ restoreFocus: false })
    scope.effect(() => () => { closeApp = () => {} })
  })
  const openMain = async () => {
    closeApp()
    let sessionId = client.state.sessionId
    if (!sessionId) {
      try {
        const result = await ctx.connection.rpc.call('/dsh-assistant', 'main/resolve', {}, AbortSignal.timeout(10000))
        if (result.ok) sessionId = result.value?.sessionId
      } catch { /* The main window remains available through the desktop launcher. */ }
    }
    if (!sessionId) return
    const navigation = ctx.get('uiWorkspace')
    if (navigation) navigation.openSession(sessionId)
    else ctx.sessions.open(sessionId)
  }
  const visual = createCallVisualService(client, openMain)
  // The scene's dock is this side's component with the voice client already in it.
  function Dock(props) {
    const state = useSyncExternalStore(client.subscribe, client.snapshot)
    return h(CallDock, { ...props, state, client })
  }
  ctx.provide('dshCallVisual', Object.freeze({ ...visual.service, Dock }))
  ctx.plugin(scene)
  ctx.effect(() => () => visual.dispose())
  function Overlay({ renderSlot }) {
    const state = useSyncExternalStore(client.subscribe, client.snapshot)
    const node = useRef(null), drag = useRef(null)
    const characterStatus = useCallback(status => client.setPageReady(status === 'ready' || status === 'error' || status === 'unavailable'), [])
    const display = useSyncExternalStore(presentation.subscribe, presentation.snapshot)
    const systemVisible = display.companion?.phase === 'running'
    const [position, setPosition] = useState(display.appPosition), [scale, setScale] = useState(display.appScale)
    useEffect(() => { if (!drag.current) setPosition(display.appPosition); setScale(display.appScale) }, [display.appPosition, display.appScale])
    const resizeCharacter = value => { const next = clampCharacterScale(value); setScale(next); presentation.set({ appScale: next }).catch(() => {}) }
    const [bounds, setBounds] = useState({ width: innerWidth, height: innerHeight, left: 0, top: 0 })
    useEffect(() => {
      const viewport = visualViewport
      const measure = () => setBounds({ width: viewport?.width || innerWidth, height: viewport?.height || innerHeight, left: viewport?.offsetLeft || 0, top: viewport?.offsetTop || 0 })
      measure(); addEventListener('resize', measure); viewport?.addEventListener('resize', measure); viewport?.addEventListener('scroll', measure)
      return () => { removeEventListener('resize', measure); viewport?.removeEventListener('resize', measure); viewport?.removeEventListener('scroll', measure) }
    }, [systemVisible])
    const shellWidth = 208, shellHeight = 280
    const width = Math.max(1, bounds.width - shellWidth - 24), height = Math.max(1, bounds.height - shellHeight - 24)
    const clamp = (n) => Math.min(1, Math.max(0, n))
    const save = value => { setPosition(value); presentation.set({ appPosition: value }).catch(() => {}) }
    const down = (event) => {
      if (event.button !== 0 || drag.current) return
      // The character renderer accepts painted pixels before this event bubbles up.
      if (!event.defaultPrevented || event.target.closest('button')) return
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: position, value: position, moved: false }
    }
    const move = (event) => {
      const d = drag.current
      if (!d || d.id !== event.pointerId) return
      const dx = event.clientX - d.x, dy = event.clientY - d.y
      if (Math.hypot(dx, dy) > 6) d.moved = true
      if (d.moved) { d.value = { x: clamp(d.origin.x + dx / width), y: clamp(d.origin.y + dy / height) }; setPosition(d.value) }
    }
    const up = (event) => { const d = drag.current; if (!d || d.id !== event.pointerId) return; drag.current = null; if (d.moved) save(d.value) }
    const keys = (e) => {
      const offset = e.shiftKey ? 40 : 10
      const moves = { ArrowLeft: [-offset / width, 0], ArrowRight: [offset / width, 0], ArrowUp: [0, -offset / height], ArrowDown: [0, offset / height] }
      if (moves[e.key]) { e.preventDefault(); const [x, y] = moves[e.key]; save({ x: clamp(position.x + x), y: clamp(position.y + y) }) }
      if (e.key === 'Home') { e.preventDefault(); save({ x: 1, y: .83 }) }
    }
    const active = state.phase !== 'idle'
    const transcript = useLiveTranscript(state)
    const [menuOpen, setMenuOpen] = useState(false), [hovered, setHovered] = useState(false)
    const hint = hovered && !menuOpen && (state.phase !== 'idle' || state.autoListen) ? phaseLabel(state) : ''
    useEffect(() => { if (systemVisible || !display.companion?.characterEnabled) client.setPageReady(true) }, [systemVisible, display.companion?.characterEnabled])
    if (systemVisible) return null
    return createPortal(h('aside', { ref: node, className: 'dsh-call', 'data-active': active, onPointerEnter: () => setHovered(true), onPointerLeave: () => setHovered(false), 'aria-label': 'DSH Call', style: { '--call-character-width': 160 * scale + 'px', '--call-character-height': 220 * scale + 'px', left: bounds.left + 12 + clamp(position.x) * width, top: bounds.top + 12 + clamp(position.y) * height } },
      h('div', { className: 'dsh-call-message-layer' },
        h(PresentationNotice, { display, recover: presentation.retry, reload: presentation.reload }),
        h(MessageBubble, { tone: 'error', role: 'alert' }, state.error ? h(React.Fragment, null, state.error, h('button', { className: 'dsh-call-dismiss', onClick: () => client.update({ error: '' }) }, '收起')) : null),
        h(MessageBubble, { tail: Boolean(active && transcript) }, state.error ? null : (active && transcript) || hint || null)),
      h('div', { className: 'dsh-call-character', tabIndex: 0, 'aria-label': '移动语音助手，方向键移动，Home 复位', onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, onLostPointerCapture: up, onKeyDown: keys }, renderSlot('dsh-call.character', { onStatus: characterStatus })),
      h('div', { className: 'dsh-call-dock' },
        h(CallCapsule, { state, client, menuOpen, onMenuOpenChange: setMenuOpen, clearance: Math.max(8, 55 * scale - 44),
          actions: renderSlot('dsh-call.actions', { Button: CallButton }),
          look: { model: display.view.model, onModel: model => presentation.set({ view: { model } }).catch(() => {}), scale, onScale: resizeCharacter },
          entries: [
            { id: 'main', label: '回主会话', icon: DeepseekIcon, onSelect: openMain },
            ...(state.phase === 'idle' ? [] : [{ id: 'stop', label: '关闭语音', icon: CallEnd01Icon, danger: true, onSelect: () => client.stop() }]),
          ] }))), document.body)
  }
  function CharacterFallback({ onStatus }) {
    useEffect(() => { onStatus('unavailable') }, [onStatus])
    return h('span', { className: 'dsh-call-character-fallback', onPointerDown: event => { if (event.button === 0) { event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault() } } }, 'Vora')
  }
  ctx.slots.inject('shell.overlay', function* () { yield ctx.slots.register({ name: 'shell.overlay', id: 'dsh-call', order: 1000, label: 'DSH Call', children: { 'dsh-call.character': { kind: 'single', scope: 'root' }, 'dsh-call.actions': { kind: 'list', scope: 'root' } } }, Overlay) })
  ctx.slots.inject('dsh-call.character', function* () { yield ctx.slots.register({ name: 'dsh-call.character', id: 'dsh-call-fallback', priority: 100 }, CharacterFallback) })
  // The Hub declares this slot on the 语音通话 settings page; without the Hub the panel simply has no host.
  ctx.slots.inject('dsh-plugins.panel.voice', function* () { yield ctx.slots.register({ name: 'dsh-plugins.panel.voice', key: 'dsh-call' }, props => h(WakePanel, { client, draft: props.draft, dirty: props.dirty, save: props.save, ui: props.ui })) })
  ctx.effect(() => {
    const style = document.createElement('style'); style.textContent = CSS + CHAT_CSS + WAKE_SETTINGS_CSS; document.head.appendChild(style)
    return () => { style.remove(); return client.dispose() }
  })
}
