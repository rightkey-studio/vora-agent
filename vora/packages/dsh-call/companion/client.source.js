import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { CallEnd01Icon, DeepseekIcon, MaximizeScreenIcon, ViewOffIcon } from '@hugeicons/core-free-icons'
import { CallCapsule } from '../dsh/capsule.js'
import { MessageBubble } from '../dsh/message-bubble.js'
import { useLiveTranscript } from '../dsh/live-transcript.js'
import { setHiddenEdges } from '../dsh/safe-area.js'
import { phaseLabel } from '../dsh/voice-phase.js'
import { CSS } from '../dsh/styles.js'
import { createCallVisualService } from '../dsh/visual-service.js'
import { skinManifest, skinOf } from '../visual/skins.js'
import { createStage } from '../visual/renderer.source.js'

const h = React.createElement, post = value => window.webkit.messageHandlers.companion.postMessage(value)
const openMain = () => post({ type: 'main' })
const listeners = new Set(), pending = new Map()
let snapshot = { state: { phase: 'idle', autoListen: false }, run: null }, presentation = { view: {} }, config = { characterEnabled: true }, generation = '', sequence = 0, commandSequence = 0
let activeStage = null
let visible = true, companionError = '', commandError = '', pointerRevision = 0
let hoverTarget = null, reportInside = () => {}, setMenu = () => {}
const notify = () => { for (const listener of listeners) listener() }
const remote = {
  subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener) }, snapshot: () => snapshot.state,
  start: attention => command('voice/start', { attention }), stop: () => command('voice/stop'), mic: () => command('voice/microphone'), mute: () => command('voice/mute'), setAttention: attention => command('voice/attention', { attention }),
  resumeAudio: () => command('voice/resume', {}, { expectResult: true }), selectMicrophone: deviceId => command('voice/select-microphone', { deviceId }, { expectResult: true }), inputDevices: () => command('voice/devices', {}, { expectResult: true }),
}
function command(endpoint, payload = {}, { expectResult = false } = {}) {
  if (!generation) return expectResult ? Promise.reject(new Error('悬浮程序尚未准备')) : Promise.resolve()
  commandError = ''; notify()
  const id = String(++commandSequence)
  let resolve, reject
  const result = new Promise((next, fail) => { resolve = next; reject = fail })
  const timeout = setTimeout(() => {
    pending.delete(id)
    // The next snapshot resolves uncertainty. Never replay a toggle after a lost receipt.
    const error = Error('操作回执未收到，请核对当前状态后继续')
    commandError = error.message; notify(); expectResult ? reject(error) : resolve()
  }, endpoint === 'voice/start' || endpoint === 'voice/attention' ? 25000 : 5000)
  pending.set(id, { timer: timeout, resolve, reject, expectResult })
  post({ type: 'control', id, endpoint, payload, generation, run: snapshot.run })
  return result
}
window.DSHCompanion = {
  receive(value) {
    if (value.protocol !== 'companion/1') return
    if (value.type === 'snapshot') {
      if (generation === value.generation && value.sequence <= sequence) return
      if (generation !== value.generation) {
        for (const entry of pending.values()) { clearTimeout(entry.timer); entry.expectResult ? entry.reject(Error('悬浮程序已重新连接')) : entry.resolve() }
        pending.clear(); commandSequence = 0
      }
      generation = value.generation; sequence = value.sequence; snapshot = value.voice; presentation = value.presentation; config = value.config; visible = value.visible; companionError = value.reason || ''
      notify()
    } else if (value.type === 'receipt') {
      const entry = pending.get(value.id)
      if (!entry) return
      clearTimeout(entry.timer); pending.delete(value.id)
      if (!value.ok) {
        const error = Error(value.error || '悬浮控制失败')
        commandError = error.message; notify(); entry.expectResult ? entry.reject(error) : entry.resolve()
      } else entry.resolve(value.value)
    }
  }, pointer(x, y, inside) {
    activeStage?.setPointer({ x, y })
    const root = document.querySelector('.companion')
    if (!root) return
    const revision = ++pointerRevision
    root.dataset.pointerInside = inside ? 'true' : 'false'
    reportInside(inside)
    const updateHover = () => {
      if (revision !== pointerRevision) return
      const target = inside ? document.elementFromPoint(x, y) : null, hovered = target?.closest?.('button') ?? null
      bridgeHover(target, x, y)
      for (const button of document.querySelectorAll('[data-pointer-hover]')) {
        if (button !== hovered) button.removeAttribute('data-pointer-hover')
      }
      if (hovered && root.contains(hovered)) hovered.setAttribute('data-pointer-hover', 'true')
    }
    updateHover()
    if (inside) requestAnimationFrame(updateHover)
  },
  // The room the window keeps around the character for floating layers, and how much of
  // the window hangs over each screen edge.
  viewport(roomTop, roomSide, top, right, bottom, left) {
    document.documentElement.style.setProperty('--room-top', roomTop + 'px')
    document.documentElement.style.setProperty('--room-side', roomSide + 'px')
    setHiddenEdges({ top, right, bottom, left })
  },
  // A right click on the character opens the menu; a click anywhere outside the window closes it.
  menu() { setMenu(true) }, dismiss() { setMenu(false) }, stop: remote.stop,
  diagnostics: () => ({ generation, sequence, pending: pending.size, commandError, state: snapshot.state, model: presentation.view?.model, visible, canvas: !!document.querySelector('canvas'), hitRegion: window.DSHCompanion.hitRegion || [] }),
}
// The window never becomes key, so WebKit reports no hover of its own. The native shell
// reports the pointer instead, and the element under it receives the pointer events a
// real mouse would send, which is what the tooltip and menu primitives listen for.
function bridgeHover(next, x, y) {
  const event = (type, relatedTarget) => new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, relatedTarget })
  if (next !== hoverTarget) {
    if (hoverTarget?.isConnected) hoverTarget.dispatchEvent(event('pointerout', next))
    next?.dispatchEvent(event('pointerover', hoverTarget))
    hoverTarget = next
  }
  next?.dispatchEvent(event('pointermove', null))
}
const visual = createCallVisualService(remote, () => post({ type: 'ui' }))
const style = document.createElement('style')
style.textContent = CSS + `@media(prefers-color-scheme:dark){:root{--dsw-alias-bg-layer-3:#262a35;--dsw-alias-label-primary:#eceef5;--dsw-alias-label-secondary:#a3a9ba;--dsw-alias-border-l2:#3d4352;--dsw-alias-state-business-primary:#a3a9e6;--dsw-alias-state-error:#ff8f9d}}html,body{margin:0;background:transparent;overflow:hidden}*{box-sizing:border-box}.companion{position:relative;width:100vw;height:100vh;display:flex;align-items:center;flex-direction:column;justify-content:flex-end;padding:10px 10px 40px;gap:8px}.companion-figure{--figure-height:calc(100vh - 120px - var(--room-top,0px));position:relative;display:grid;place-items:center;width:min(calc(100vw - 20px - 2*var(--room-side,0px)),calc(var(--figure-height)*.8));height:var(--figure-height)}.companion canvas{width:100%;height:100%;touch-action:none;clip-path:var(--eva-hit-region,inset(50%))}.companion .dsh-call-controls{position:relative;top:auto;left:auto;transform:translateY(6px);background:var(--call-bg);border-radius:999px;padding:5px;box-shadow:0 0 0 1px var(--call-line),0 3px 14px #0002;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .16s ease,transform .16s ease,visibility 0s .16s}.companion[data-pointer-inside=true] .dsh-call-controls,.companion .dsh-call-controls[data-menu=open]{opacity:1;visibility:visible;pointer-events:auto;transform:none;transition-delay:0s}.companion .dsh-call-controls:before{content:none}.companion .dsh-call-control{opacity:1;visibility:visible;pointer-events:auto}.companion .dsh-call-control[data-pointer-hover=true]:not(:disabled){background:var(--call-wash)}.companion .dsh-call-message-layer{top:var(--head-top,0%)}:is(.dsh-message-bubble,.dsh-call-menu){background:var(--call-bg);-webkit-backdrop-filter:none;backdrop-filter:none}.companion .orb{width:100px;height:100px;background:var(--call-bg);color:var(--call-dim);box-shadow:0 0 0 1px var(--call-line);border-radius:50%;display:grid;place-items:center;cursor:grab}`
document.head.appendChild(style)
function App() {
  const voice = useSyncExternalStore(visual.service.subscribe, visual.service.getSnapshot)
  const canvas = useRef(null), stage = useRef(null), latest = useRef({ voice, view: presentation.view })
  const [error, setError] = useState(''), [ready, setReady] = useState(false), [menuOpen, setMenuOpen] = useState(false)
  const [inside, setInside] = useState(false)
  // Where the painted character begins, as a share of the figure's height: the highest point any pose has reached,
  // so the bubble rests above the tallest pose instead of bobbing with each frame.
  const [headTop, setHeadTop] = useState(1)
  const transcript = useLiveTranscript(voice)
  useEffect(() => { reportInside = setInside; setMenu = setMenuOpen; return () => { reportInside = () => {}; setMenu = () => {} } }, [])
  latest.current = { voice, view: presentation.view }
  const preset = skinOf(presentation.view?.model), synced = generation !== '', enabled = synced && config.characterEnabled !== false && visible
  const statusVisible = voice.phase !== 'idle' || voice.autoListen
  useEffect(() => { post({ type: 'ready' }) }, [])
  const mask = useRef([])
  function sendRegion(rows = mask.current) {
    const node = canvas.current, bounds = node?.getBoundingClientRect()
    const rectangles = bounds ? rows.map(([x, y, width, height]) => [x + bounds.left, y + bounds.top, width, height]) : []
    for (const control of document.querySelectorAll('button,[role=alert],[role=menu],[role=slider]')) { const rect = control.getBoundingClientRect(); if (rect.width && rect.height) rectangles.push([rect.x, rect.y, rect.width, rect.height]) }
    window.DSHCompanion.hitRegion = rectangles
    post({ type: 'hit-region', rectangles })
  }
  useEffect(() => { const timer = setInterval(() => sendRegion(), 200); return () => clearInterval(timer) }, [])
  useEffect(() => {
    if (!enabled || !canvas.current) { setReady(false); mask.current = []; sendRegion([]); return }
    const abort = new AbortController(); let engine
    setReady(false); setError(''); setHeadTop(1)
    const base = '/dsh-call-visual/assets/', modelBase = base + preset.base
    fetch(base + preset.manifest, { signal: abort.signal }).then(res => { if (!res.ok) throw Error('角色资源加载失败'); return res.json() }).then(value => skinManifest(preset, value)).then(manifest => createStage({
      canvas: canvas.current, assetBase: modelBase, manifest, signal: abort.signal,
      getVoiceState: () => latest.current.voice, getSettings: () => ({ ...latest.current.view, presentation: 'floating' }),
      onActivate: () => post({ type: 'ui' }), onStatus: state => { if (!abort.signal.aborted) setReady(state === 'ready') }, onError: error => { if (!abort.signal.aborted) setError(error.message) },
      onMetrics: value => { if (!abort.signal.aborted) post({ type: 'metrics', value: { model: preset.id, ...value } }) }, onHitRegion: rows => { if (!abort.signal.aborted) { mask.current = rows; sendRegion(rows); if (rows.length) setHeadTop(top => Math.min(top, Math.min(...rows.map(row => row[1])) / canvas.current.clientHeight)) } },
    })).then(value => { engine = value; if (abort.signal.aborted) engine.dispose(); else { stage.current = engine; activeStage = engine } }).catch(error => { if (!abort.signal.aborted) setError(error.message) })
    return () => { abort.abort(); engine?.dispose(); if (stage.current === engine) stage.current = null; if (activeStage === engine) activeStage = null; mask.current = [] }
  }, [preset.id, enabled])
  const startDrag = event => { if (event.button === 0 && (event.defaultPrevented || event.target.closest('.orb'))) { event.currentTarget.setPointerCapture?.(event.pointerId); post({ type: 'drag', active: true }) } }
  // A failure stays up until it is gone; the status line is a hint for the pointer.
  const failure = error || voice.error || commandError || companionError
  const hint = inside && !menuOpen && statusVisible ? phaseLabel(voice) : ''
  const drag = { onPointerDown: startDrag, onPointerUp: () => post({ type: 'drag', active: false }), onPointerCancel: () => post({ type: 'drag', active: false }) }
  const entries = [
    { id: 'scene', label: '沉浸界面', icon: MaximizeScreenIcon, onSelect: () => post({ type: 'ui' }) },
    { id: 'main', label: '打开 DSH', icon: DeepseekIcon, onSelect: openMain },
    { id: 'hide', label: '隐藏助手', icon: ViewOffIcon, onSelect: () => post({ type: 'visibility', hidden: true }) },
    ...(voice.phase === 'idle' ? [] : [{ id: 'stop', label: '关闭语音', icon: CallEnd01Icon, danger: true, onSelect: () => remote.stop() }]),
  ]
  return h('main', { className: 'companion dsh-call-surface' },
    h('div', { className: 'companion-figure', style: { '--head-top': (headTop < 1 ? headTop * 100 : 0).toFixed(1) + '%' } },
      enabled && h('canvas', { key: preset.id, ref: canvas, 'aria-label': 'Vora 系统悬浮角色', ...drag }),
      (!enabled || error) && h('div', { className: 'orb', onDoubleClick: () => post({ type: 'ui' }), ...drag }, 'Vora'),
      h('div', { className: 'dsh-call-message-layer' },
        h(MessageBubble, { tone: 'error', role: 'alert' }, failure || null),
        h(MessageBubble, { tail: Boolean(transcript) }, failure ? null : transcript || hint || null))),
    h(CallCapsule, { state: voice, client: remote, menuOpen, onMenuOpenChange: setMenuOpen, entries, clearance: Math.max(8, 80 * (presentation.appScale || 1) - 44),
      look: { model: presentation.view?.model, onModel: model => post({ type: 'view', model }), scale: presentation.appScale || 1, onScale: scale => post({ type: 'view', scale }) } }))
}
createRoot(document.getElementById('root')).render(h(App))
