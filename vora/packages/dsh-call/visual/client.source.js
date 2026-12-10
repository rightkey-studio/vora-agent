import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Dialog } from 'radix-ui'
import { Presence } from 'radix-ui/internal'
import { CallEnd01Icon, Moon02Icon, Refresh01Icon } from '@hugeicons/core-free-icons'
import { createPortal } from 'react-dom'
import { DEFAULT_VIEW } from './preferences.js'
import { skinManifest, skinOf } from './skins.js'
import { FloatSurface, Tip } from '../dsh/tooltip.js'
import { useLiveTranscript } from '../dsh/live-transcript.js'
import { voiceLevel, voicePhase } from '../dsh/voice-phase.js'
import { CSS } from './styles.js'
import { icon } from './icons.js'
import { sceneTheme } from './scene-theme.js'

export const inject = ['slots', 'connection', 'remote', 'remote.session', 'sessions', 'callPresentation']
const h = React.createElement
const BASE = '/dsh-call-visual/assets/'
const Button = React.forwardRef(function Button({ name, label, onClick, active, disabled, className = '', children, ...props }, ref) {
  return h(Tip, { text: label }, h('button', { ref, type: 'button', className: 'eva-button ' + className, 'aria-label': label, 'aria-pressed': active, onClick, disabled, ...props }, icon(name), children))
})

function createRuntimeLoader() {
  const scripts = new Set()
  let pending
  let disposed = false
  function script(file, ready) {
    if (ready()) return Promise.resolve()
    return new Promise((resolve, reject) => {
      const node = document.createElement('script')
      const timer = setTimeout(() => finish(new Error('角色引擎加载超时，请重试')), 20000)
      const finish = error => { clearTimeout(timer); node.onload = node.onerror = null; error ? (node.remove(), scripts.delete(node), reject(error)) : resolve() }
      node.src = BASE + file
      node.onload = () => finish(ready() ? null : new Error('角色引擎未能初始化'))
      node.onerror = () => finish(new Error('无法加载角色引擎，请检查插件安装'))
      node.cancel = () => finish(new Error('桌宠插件已关闭'))
      scripts.add(node); document.head.appendChild(node)
    })
  }
  return {
    load() {
      if (disposed) return Promise.reject(new Error('桌宠插件已关闭'))
      if (!pending) pending = (async () => {
        if (disposed) throw new Error('桌宠插件已关闭')
        await script('renderer.js', () => !!window.EVAImmersiveRenderer?.createStage)
        return window.EVAImmersiveRenderer
      })().catch(error => { pending = null; throw error })
      return pending
    },
    dispose() { disposed = true; for (const node of scripts) { node.cancel?.(); node.remove() }; scripts.clear() },
  }
}

function Stage({ host, presentation, runtime, voice, view, controller, retry, manifest, modelBase, updateView, setStatus, setError, onActivate }) {
  const canvas = useRef(null), current = useRef({ voice, view, updateView, presentation, onActivate })
  if (!canvas.current) canvas.current = document.createElement('canvas')
  current.current = { voice, view, updateView, presentation, onActivate }
  useEffect(() => {
    const node = canvas.current
    node.className = 'eva-canvas'
    node.setAttribute('role', 'img')
    const keys = event => {
      if (current.current.presentation !== 'immersive') return
      const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
      if (!direction) return
      event.preventDefault(); const step = event.shiftKey ? 5 : 1, value = current.current.view
      current.current.updateView({ x: Math.max(-45, Math.min(45, value.x + direction[0] * step)), y: Math.max(-40, Math.min(40, value.y + direction[1] * step)) })
    }
    node.addEventListener('keydown', keys)
    return () => { node.removeEventListener('keydown', keys); node.remove() }
  }, [])
  useEffect(() => {
    const node = canvas.current
    node.tabIndex = presentation === 'immersive' ? 0 : -1
    node.setAttribute('aria-label', presentation === 'immersive' ? 'Vora 全身立绘，可拖动人物调整位置，方向键微调' : 'Vora 悬浮角色，单击互动，双击进入沉浸体验，拖动移动助手')
    if (host) host.appendChild(node)
    return () => { if (node.parentNode === host) node.remove() }
  }, [host, presentation])
  useEffect(() => {
    if (!manifest) return
    let gone = false, stage
    const abort = new AbortController()
    setStatus('loading'); setError('')
    runtime.load().then(engine => {
      if (gone) return
      return engine.createStage({ canvas: canvas.current, assetBase: modelBase, manifest,
        signal: abort.signal, getVoiceState: () => current.current.voice, getSettings: () => ({ ...current.current.view, presentation: current.current.presentation }),
        onPositionChange: position => { if (!gone && current.current.presentation === 'immersive') current.current.updateView(position) },
        onActivate: () => { if (!gone && current.current.presentation === 'floating') current.current.onActivate?.() },
        onStatus: value => { if (!gone) setStatus(value) },
        onError: error => { if (!gone) { setStatus('error'); setError(error.message || String(error)) } },
        onMetrics: metrics => {
          if (gone || !canvas.current) return
          for (const [key, value] of Object.entries(metrics)) if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') canvas.current.dataset[key] = String(value)
          // The pedestal lies where the stage says the character stands.
          const scene = current.current.presentation === 'immersive' && Number.isFinite(metrics.footX) ? canvas.current.closest('.eva-experience') : null
          if (scene) { scene.style.setProperty('--eva-foot-x', metrics.footX + 'px'); scene.style.setProperty('--eva-foot-y', metrics.footY + 'px'); scene.style.setProperty('--eva-figure-width', metrics.figureWidth + 'px') }
        },
      })
    }).then(value => { if (!value) return; stage = value; if (gone) stage.dispose(); else { controller.current = stage; stage.setView?.({ ...current.current.view, presentation: current.current.presentation }) } })
      .catch(error => { if (!gone) { setStatus('error'); setError(error.message || String(error)) } })
    return () => { gone = true; abort.abort(); stage?.dispose(); if (controller.current === stage) controller.current = null }
  }, [runtime, retry, manifest, modelBase, presentation])
  useEffect(() => { controller.current?.setView?.({ ...view, presentation }) }, [view, presentation, controller])
  return null
}

// Vora's chat is Assistant's to draw: it provides the component (assistantEvaChat) and
// the scene mounts it. Null while Assistant's partner UI is not there.
const NO_CHAT = { subscribe: () => () => {}, getSnapshot: () => null }
// One thing to subscribe to, whichever service is behind it at the moment.
function createChatSource() {
  let service = NO_CHAT, release = () => {}
  const listeners = new Set(), notify = () => { for (const listener of listeners) listener() }
  return {
    use(next) { release(); service = next; release = next.subscribe(notify); notify() },
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener) },
    getSnapshot: () => service.getSnapshot(),
  }
}

function Experience({ voiceApi, ctx, runtime, chatService = NO_CHAT, close, open = true, characterHost = null, onStatus = () => {}, trigger, onActivate }) {
  const [immersiveHost, setImmersiveHost] = useState(null), [sceneNode, setSceneNode] = useState(null)
  const voice = useSyncExternalStore(voiceApi.subscribe, voiceApi.getSnapshot)
  const display = useSyncExternalStore(ctx.callPresentation.subscribe, ctx.callPresentation.snapshot)
  const view = display.view
  const [chatVisible, setChatVisible] = useState(false)
  const EvaChat = useSyncExternalStore(chatService.subscribe, chatService.getSnapshot)
  const [error, setError] = useState(''), [dismissedError, setDismissedError] = useState(''), [renderError, setRenderError] = useState(''), [status, setStatus] = useState('loading'), [retry, setRetry] = useState(0)
  const [loadedModel, setLoadedModel] = useState(null), [mainId, setMainId] = useState(voice.sessionId || null)
  const controller = useRef(null), mounted = useRef(true)
  const preset = skinOf(view.model), modelBase = BASE + preset.base
  const manifest = loadedModel?.id === preset.id ? loadedModel.manifest : null
  const sessionId = voice.sessionId || mainId
  const updateView = patch => ctx.callPresentation.set({ view: patch }).catch(e => setError(e.message))
  const active = voice.phase === 'active'
  const transcript = useLiveTranscript(voice), caption = active && voice.attention === 'conversation' ? transcript : ''
  // The session marks who spoke; the scene shows the user's words under a quiet 我 and the assistant's as they are.
  const mine = caption.startsWith('我：'), words = caption.replace(/^(我|助理)：/, '')
  const invoke = async task => { try { setError(''); await task() } catch (e) { if (mounted.current) setError(e.message || String(e)) } }
  useEffect(() => { onStatus(status) }, [status, onStatus])
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => {
    const abort = new AbortController()
    setLoadedModel(null); setStatus('loading'); setRenderError('')
    fetch(BASE + preset.manifest, { signal: abort.signal }).then(res => { if (!res.ok) throw new Error('角色资源未安装完整'); return res.json() }).then(value => skinManifest(preset, value)).then(value => { if (!abort.signal.aborted) setLoadedModel({ id: preset.id, manifest: value }) }).catch(e => { if (!abort.signal.aborted) { setLoadedModel(null); setStatus('error'); setRenderError(e.message) } })
    return () => { abort.abort() }
  }, [retry, preset.id])
  useEffect(() => {
    const abort = new AbortController()
    const refresh = async () => {
      if (document.hidden) return
      try {
        const result = await ctx.connection.rpc.call('/dsh-assistant', 'status', {}, abort.signal)
        if (!abort.signal.aborted) setMainId(result.ok && result.value.enabled ? result.value.sessionId : null)
      } catch { /* Calls provide their own authoritative session while connected. */ }
    }
    refresh()
    return () => { abort.abort() }
  }, [ctx])
  const returnMain = () => { close(); if (sessionId) { const navigation = ctx.get('uiWorkspace'); if (navigation) navigation.openSession(sessionId); else ctx.sessions.open(sessionId) } else voiceApi.openMain() }
  const theme = sceneTheme(preset, view.theme)
  // Menus and tips float inside the scene and take its look.
  const surface = { className: 'eva-float', ...theme, container: sceneNode }
  const look = { model: view.model, onModel: model => updateView({ model }), scale: view.scale, onScale: scale => updateView({ scale }), minScale: .5, maxScale: 1.8 }
  const entries = [
    { id: 'reset', label: '复位人物', icon: Refresh01Icon, onSelect: () => updateView({ x: DEFAULT_VIEW.x, y: 0, scale: 1 }) },
    { id: 'theme', label: '深色场景', icon: Moon02Icon, checked: view.theme === 'dark', onSelect: () => updateView({ theme: view.theme === 'dark' ? 'light' : 'dark' }) },
    ...(voice.phase === 'idle' ? [] : [{ id: 'stop', label: '关闭语音', icon: CallEnd01Icon, danger: true, onSelect: () => invoke(() => voiceApi.stop()) }]),
  ]
  const content = h('div', { ref: setSceneNode, className: 'eva-experience', ...theme, style: { ...theme.style, '--eva-level': voiceLevel(voice) }, 'data-chat': chatVisible, 'data-stage': status, 'data-model': preset.id, 'data-phase': voicePhase(voice) },
    h('div', { className: 'eva-scene', 'aria-hidden': true }),
    h('div', { className: 'eva-pedestal', 'aria-hidden': true }, h('i', { className: 'eva-pedestal-disc' }), h('i', { className: 'eva-pedestal-rim' }), h('i', { className: 'eva-pedestal-shadow' }), ...['a', 'b', 'c'].map(name => h('i', { key: name, className: 'eva-pedestal-ring eva-pedestal-ring-' + name }))),
    h('div', { className: 'eva-stage-host', ref: setImmersiveHost }),
    h('div', { className: 'eva-corner eva-corner-start' }, h('button', { type: 'button', className: 'eva-back', onClick: returnMain }, icon('back'), '主会话')),
    h('div', { className: 'eva-corner eva-corner-end' }, h(Button, { name: 'exit', label: '退出沉浸界面', onClick: close })),
    (status === 'loading' || renderError) && h('div', { className: 'eva-model-status', role: renderError ? 'alert' : 'status' }, renderError || '正在加载 ' + preset.name + '…', renderError && h('button', { onClick: () => setRetry(n => n + 1) }, '重新加载角色')),
    h(Presence.Root, { present: chatVisible }, h('section', { id: 'eva-chat-panel', className: 'eva-chat-panel', 'data-state': chatVisible ? 'open' : 'closed', 'aria-label': '与 Vora 的聊天' },
      EvaChat ? h(EvaChat) : h('p', { className: 'eva-chat-missing' }, '启用个人助理插件后，这里是和 Vora 的聊天'))),
    h('div', { className: 'eva-caption', role: 'status', 'aria-live': 'off', 'data-on': Boolean(caption) }, h('div', null, mine && h('span', { className: 'eva-caption-who' }, '我　'), words)),
    h('div', { className: 'eva-dock dsh-call-surface' }, h(voiceApi.Dock, { surface, look, entries, chatOpen: chatVisible, onChat: () => setChatVisible(visible => !visible), chatId: 'eva-chat-panel' })),
    (error || (voice.error && voice.error !== dismissedError)) && h('div', { className: 'eva-toast', role: 'alert' }, error || voice.error, h('button', { onClick: () => { setError(''); setDismissedError(voice.error) } }, '关闭')),
    h('span', { className: 'eva-attribution' }, preset.credit))
  return h(FloatSurface.Provider, { value: surface },
    display.companion?.characterEnabled !== false && (open || characterHost) && h(Stage, { key: preset.id + ':' + retry, host: open ? immersiveHost : characterHost, presentation: open ? 'immersive' : 'floating', runtime, voice, view, controller, retry, manifest, modelBase, updateView, setStatus, setError: setRenderError, onActivate }),
    !open && characterHost && createPortal(h('div', { className: 'eva-floating-status', 'data-stage': status },
      status === 'loading' && h('span', { role: 'status' }, '加载角色…'),
      renderError && h(Tip, { text: renderError }, h('button', { type: 'button', onClick: () => setRetry(n => n + 1) }, '重新加载角色'))), characterHost),
    h(Dialog.Root, { open, onOpenChange: value => { if (!value) close() } }, h(Dialog.Portal, null,
      h(Dialog.Overlay, { className: 'eva-dialog-backdrop' }),
      h(Dialog.Content, { className: 'eva-dialog', 'aria-describedby': undefined,
        onEscapeKeyDown: event => {
          const modal = event.target.closest?.('dialog[open]')
          if (modal) { event.preventDefault(); modal.requestClose() }
        },
        // The scene itself takes focus: no control is lit, and Esc still closes it.
        onOpenAutoFocus: event => { event.preventDefault(); event.currentTarget.focus() },
        onCloseAutoFocus: event => { event.preventDefault(); if (trigger?.current?.isConnected) trigger.current.focus() } },
        h(Dialog.Title, { className: 'eva-sr-only' }, 'Vora 精灵'), content))))
}

export function apply(ctx) {
  const runtime = createRuntimeLoader()
  ctx.effect(() => {
    const style = document.createElement('style'); style.dataset.plugin = 'dsh-call-scene'; style.textContent = CSS; document.head.appendChild(style)
    return () => { runtime.dispose(); style.remove() }
  })
  // Assistant's chat comes and goes with that plugin.
  const chat = createChatSource()
  ctx.inject(['assistantEvaChat'], scope => {
    if (scope.assistantEvaChat.version !== 1) return
    chat.use(scope.assistantEvaChat)
    scope.effect(() => () => chat.use(NO_CHAT))
  })
  ctx.inject(['dshCallVisual'], scope => {
    const voiceApi = scope.dshCallVisual
    if (voiceApi.version !== 3 || typeof voiceApi.Dock !== 'function') return
    let state = { open: false, host: null, status: 'loading' }
    const listeners = new Set(), trigger = { current: null }
    const update = patch => {
      if (Object.entries(patch).every(([key, value]) => state[key] === value)) return
      state = { ...state, ...patch }; for (const fn of listeners) fn()
    }
    const setHost = host => update({ host }), setStatus = status => update({ status })
    const close = () => { update({ open: false }); ctx.callPresentation.setImmersive(false).catch(() => {}) }
    const activate = async () => { try { await ctx.callPresentation.setImmersive(true); update({ open: true }) } catch (error) { console.error('[dsh-call scene]', error) } }
    scope.effect(() => ctx.callPresentation.onOpen(() => update({ open: true })))
    const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn) }
    const snapshot = () => state
    function Entry({ Button }) {
      const { open } = useSyncExternalStore(subscribe, snapshot)
      return h(Button, { ref: trigger, label: '开启 Vora 精灵', 'aria-expanded': open, onClick: activate }, icon('immersive'))
    }
    function Character({ onStatus }) {
      const { status, open } = useSyncExternalStore(subscribe, snapshot)
      const display = useSyncExternalStore(ctx.callPresentation.subscribe, ctx.callPresentation.snapshot)
      useEffect(() => { onStatus(status) }, [status, onStatus])
      if (display.companion?.characterEnabled === false) return h('span', { className: 'dsh-call-character-fallback', onPointerDown: event => { if (event.button === 0) { event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault() } }, onDoubleClick: activate }, 'Vora')
      return h('div', { className: 'eva-character-slot', ref: setHost, 'data-stage': status, 'aria-hidden': open || undefined })
    }
    function Overlay() {
      const { open, host } = useSyncExternalStore(subscribe, snapshot)
      const display = useSyncExternalStore(ctx.callPresentation.subscribe, ctx.callPresentation.snapshot)
      return h(Experience, { voiceApi, ctx, runtime, chatService: chat, close, open, characterHost: display.companion?.phase === 'running' ? null : host, onStatus: setStatus, trigger, onActivate: activate })
    }
    scope.slots.inject('dsh-call.character', function* () { yield scope.slots.register({ name: 'dsh-call.character', id: 'dsh-call-scene', priority: 0 }, Character) })
    scope.slots.inject('dsh-call.actions', function* () { yield scope.slots.register({ name: 'dsh-call.actions', id: 'dsh-call-scene', order: 0 }, Entry) })
    scope.slots.inject('shell.overlay', function* () { yield scope.slots.register({ name: 'shell.overlay', id: 'dsh-call-scene', order: 1100 }, Overlay) })
    scope.effect(() => () => { close(); listeners.clear() })
  })
}
