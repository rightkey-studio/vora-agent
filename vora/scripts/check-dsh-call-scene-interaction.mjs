import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { SKINS } from '../packages/dsh-call/visual/skins.js'
import { loadView, normalizeView } from '../packages/dsh-call/visual/preferences.js'

const repository = fileURLToPath(new URL('../', import.meta.url)), assets = join(repository, 'packages/dsh-call/assets')
const manifests = Object.fromEntries(await Promise.all(SKINS.map(async preset => [preset.id, JSON.parse(await readFile(join(assets, preset.manifest), 'utf8'))])))
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:3080/', pretendToBeVisual: true })
for (const key of ['window', 'document', 'HTMLElement', 'HTMLInputElement', 'HTMLSelectElement', 'Element', 'Node', 'NodeFilter', 'DocumentFragment', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'localStorage']) globalThis[key] = dom.window[key]
for (const key of Object.getOwnPropertyNames(dom.window).filter(key => /^(HTML.*Element|SVGElement|PointerEvent|FocusEvent)$/.test(key))) globalThis[key] = dom.window[key]
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { CallCapsule, CallDock } = await import('../packages/dsh-call/dsh/capsule.js')
const { DeepseekIcon, CallEnd01Icon } = await import('@hugeicons/core-free-icons')
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
HTMLElement.prototype.scrollIntoView = function () {}
HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); this.querySelector('button')?.focus() }
HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
HTMLDialogElement.prototype.requestClose = function () { this.dispatchEvent(new Event('cancel', { cancelable: true })); this.close() }
HTMLElement.prototype.hasPointerCapture = () => false
HTMLElement.prototype.setPointerCapture = function () {}
HTMLElement.prototype.releasePointerCapture = function () {}
const require = createRequire(import.meta.url), React = require('react'), { createRoot } = require('react-dom/client'), { act } = React
const sourcePath = join(repository, 'packages/dsh-call/visual/client.source.js')
const built = await build({ stdin: { contents: await readFile(sourcePath, 'utf8') + '\nexport { Experience };', resolveDir: dirname(sourcePath), sourcefile: 'client.source.js' }, bundle: true, write: false, format: 'cjs', external: ['react', 'react-dom', 'radix-ui'] })
const requests = [], stages = [], commands = [], intervals = new Map(), listeners = new Set()
let sequence = 0, closeCount = 0, voice = Object.freeze({ phase: 'active', attention: 'conversation', sessionId: 'main-a', micOff: false, muted: false, localLevel: 0 })
const context = {
  module: { exports: {} }, require, console, document, window, HTMLElement, AbortController, crypto, Intl,
  innerWidth: 1200, localStorage, setTimeout, clearTimeout,
  setInterval(fn) { const id = ++sequence; intervals.set(id, fn); return id }, clearInterval(id) { intervals.delete(id) },
  addEventListener: window.addEventListener.bind(window), removeEventListener: window.removeEventListener.bind(window),
  fetch(url, { signal }) { const pending = deferred(); requests.push({ url, signal, ...pending }); return pending.promise },
}
runInNewContext(built.outputFiles[0].text, context)
const voiceApi = { getSnapshot: () => voice, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) } }
for (const name of ['start', 'stop', 'mic', 'mute', 'setAttention', 'control', 'openMain']) voiceApi[name] = (...args) => commands.push({ name, args })
// The Host side renders the dock with the live voice state and its client.
function Dock(props) {
  const state = React.useSyncExternalStore(voiceApi.subscribe, voiceApi.getSnapshot)
  return React.createElement(CallDock, { ...props, state, client: { ...voiceApi, inputDevices: async () => [] } })
}
voiceApi.Dock = Dock
const runtime = { load: async () => ({ createStage(options) {
  const pending = deferred(), entry = { options, ...pending, disposals: 0, expressions: [], motions: [] }
  entry.controller = { dispose() { entry.disposals++ }, expression(id) { entry.expressions.push(id); return Promise.resolve(true) }, motion(group, index) { entry.motions.push({ group, index }); return true } }
  stages.push(entry); return pending.promise
} }) }
// Assistant provides Vora's chat as a component; the scene only mounts it.
let chatMounts = 0, chatComponent = null
const chatListeners = new Set()
const chatService = { subscribe(listener) { chatListeners.add(listener); return () => chatListeners.delete(listener) }, getSnapshot: () => chatComponent }
function EvaChat() {
  React.useEffect(() => { chatMounts++; return () => { chatMounts-- } }, [])
  return React.createElement('section', { className: 'fixture-eva-chat' }, 'Vora 的聊天')
}
let presentationValue = { view: normalizeView(), companion: { characterEnabled: true } }
const presentationListeners = new Set()
const presentation = {
 snapshot: () => presentationValue,
 subscribe(listener) { presentationListeners.add(listener); return () => presentationListeners.delete(listener) },
 async set(patch) { presentationValue = { ...presentationValue, ...patch, view: normalizeView({ ...presentationValue.view, ...patch.view }) }; for (const listener of presentationListeners) listener(); return presentationValue },
}
const props = { voiceApi, runtime, chatService, close() { closeCount++ }, ctx: { callPresentation: presentation, connection: { rpc: { call: async () => ({ ok: true, value: { enabled: true, sessionId: 'main-a' } }) } }, sessions: { open() { commands.push({ name: 'open-session' }) } } } }
const root = createRoot(document.getElementById('root'))
const node = selector => { const found = document.querySelector(selector); assert.ok(found, `missing UI: ${selector}`); return found }
const button = label => node(`button[aria-label="${label}"]`)
const settle = async () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
const click = async element => { await act(async () => element.click()); await settle() }
const tick = async () => act(async () => { for (const fn of [...intervals.values()]) await fn() })
const finishManifest = async (request, id) => act(async () => request.resolve({ ok: true, json: async () => manifests[id] }))
const finishStage = async entry => act(async () => { entry.options.onStatus('ready'); entry.resolve(entry.controller) })
async function choose(label, text) {
  const trigger = node(`[role="combobox"][aria-label="${label}"]`)
  await act(async () => { trigger.focus(); trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })) })
  assert.equal(node('.eva-choice-menu').style.getPropertyValue('--eva-accent'), node('.eva-experience').style.getPropertyValue('--eva-accent'), 'nested Select portals follow the active character')
  const option = [...document.querySelectorAll('[role="option"]')].find(element => element.textContent === text)
  assert.ok(option, `missing option: ${text}`)
  await act(async () => { option.focus(); option.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })) })
  await settle()
}
// Teardown assertions only hold after the scenario ran to the end; a failure midway keeps its own message.
let completed = false
try {
  await act(async () => root.render(React.createElement(context.module.exports.Experience, props)))
  assert.equal(requests.length, 1)
  assert.equal(document.querySelector('.eva-chat-panel'), null)
  await tick(); await tick()
  window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(chatMounts, 0, 'a hidden chat is not mounted')
  for (const label of ['打开聊天', '禁用麦克风输入', '静音助理声音', '更多', '退出沉浸界面']) assert.ok(button(label))
  assert.equal(document.querySelector('[aria-label="选择背景"]'), null, 'background follows the selected character without a competing manual override')
  assert.equal(normalizeView({ background: 'lavender' }).background, undefined, 'legacy background preferences cannot override character palettes')
  assert.equal(document.querySelectorAll('[aria-label="打开聊天"]').length, 1)
  assert.ok(button('打开聊天').closest('.eva-dock'), 'chat sits in the dock with the other controls')
  assert.equal(document.querySelector('[aria-label="动作切换"]'),null,'static immersion has no animation menu')
  for (const control of document.querySelectorAll('.eva-button')) assert.ok(control.querySelector('svg.eva-icon'), 'every visual control renders a Hugeicons SVG')
  const sceneAccent = () => node('.eva-experience').style.getPropertyValue('--eva-accent')
  const initialAccent = sceneAccent()
  const menuRow = text => [...document.querySelectorAll('[role^=menuitem]')].find(row => row.textContent.includes(text))
  await click(button('更多'))
  assert.deepEqual([...document.querySelectorAll('[role=menu] [data-row]')].map(row => row.textContent), ['输入设备', '人物形象', '复位人物', '深色场景', '关闭语音'], 'the scene adds its own commands to the shared menu, closing the voice last')
  assert.ok(document.querySelector('[role=menu] [role=slider][aria-label=人物大小]'), 'the size is a slider in the menu')
  assert.equal(document.querySelector('[aria-label="视线跟随"]'),null,'static immersion has no tracking control')
  assert.equal(node('.eva-experience .dsh-call-menu').style.getPropertyValue('--eva-accent'), initialAccent, 'the menu floats inside the scene, in the role palette')
  await click(menuRow('深色场景'))
  assert.notEqual(sceneAccent(), initialAccent, 'dark mode selects a contrasting accent')
  assert.equal(node('.dsh-call-menu').dataset.theme, 'dark')
  assert.equal(node('.dsh-call-menu').style.getPropertyValue('--eva-accent'), sceneAccent())
  assert.equal(menuRow('深色场景').getAttribute('aria-checked'), 'true')
  await click(menuRow('深色场景'))
  await click(button('更多'))
  assert.equal(document.querySelector('[role=menu]'), null)

  await finishManifest(requests[0], 'eva')
  const initial = stages[0]
  await finishStage(initial)
  assert.equal(node('.eva-experience').dataset.stage, 'ready')
  assert.deepEqual(commands, [], 'static illustration never changes voice')
  const failedCanvas = initial.options.canvas
  await act(async () => initial.options.onError(new Error('injected canvas failure')))
  await click(node('.eva-model-status button'))
  assert.equal(initial.disposals, 1)
  assert.equal(initial.options.signal.aborted, true)
  assert.notEqual(node('.eva-canvas'), failedCanvas)
  await act(async () => requests.at(-1).reject(new Error('injected resource failure')))
  assert.equal(node('.eva-experience').dataset.stage, 'error')
  await click(node('.eva-model-status button'))
  await finishManifest(requests.at(-1), 'eva')
  const pending = stages.at(-1)
  await act(async () => pending.options.onError(new Error('late stage failure')))
  await click(node('.eva-model-status button'))
  await finishManifest(requests.at(-1), 'eva')
  const retried = stages.at(-1)
  await finishStage(retried)
  await act(async () => { pending.options.onStatus('error'); pending.options.onPositionChange({ x: 44, y: 39 }); pending.options.onMetrics({ stale: true }); pending.resolve(pending.controller) })
  assert.equal(pending.disposals, 1)
  assert.equal(node('.eva-experience').dataset.stage, 'ready')
  assert.equal(node('.eva-canvas').dataset.stale, undefined)
  assert.equal(presentationValue.view.x, 0)
  assert.deepEqual(commands, [])
  await click(button('更多'))
  await click(menuRow('人物形象'))
  assert.equal(menuRow('Vora 像素').getAttribute('aria-checked'), 'true', 'the current look is shown as checked')
  await click(menuRow('Vora 插画'))
  assert.equal(menuRow('Vora 插画').getAttribute('aria-checked'), 'true')
  const paintedRequest = requests.at(-1)
  assert.equal(presentationValue.view.model, 'eva-painted')
  await finishManifest(paintedRequest, 'eva-painted')
  const paintedStage = stages.at(-1)
  assert.equal(paintedStage.options.manifest.layout.frameHeight, 416)
  await click(menuRow('Vora 像素'))
  await click(button('更多'))
  assert.equal(document.querySelector('[role=menu]'), null)
  // The floating capsule's menu lists the looks by name; choosing one reports its id, and the menu stays open.
  const switchHost = document.createElement('div'); document.body.append(switchHost)
  const switchRoot = createRoot(switchHost), switched = [], chosen = []
  const capsule = model => React.createElement(CallCapsule, {
    state: { phase: 'idle', autoListen: true }, client: { inputDevices: async () => [] }, menuOpen: true, onMenuOpenChange: () => {},
    look: { model, onModel: next => switched.push(next), scale: 1, onScale: () => {} },
    entries: [{ id: 'main', label: '回主会话', icon: DeepseekIcon, onSelect: () => chosen.push('main') }, { id: 'stop', label: '关闭语音', icon: CallEnd01Icon, danger: true, onSelect: () => chosen.push('stop') }],
  })
  await act(async () => switchRoot.render(capsule('eva')))
  assert.deepEqual([...document.querySelectorAll('[role=menu] [data-row]')].map(node => node.textContent), ['静音播报', '输入设备', '人物形象', '回主会话', '关闭语音'], 'surface commands follow the shared rows, the danger one last')
  assert.ok(document.querySelector('[role=menu] [role=slider][aria-label=人物大小]'), 'the size is a slider in the menu')
  await click(menuRow('人物形象'))
  assert.equal(menuRow('Vora 像素').getAttribute('aria-checked'), 'true')
  await click(menuRow('Vora 插画'))
  await act(async () => switchRoot.render(capsule('eva-painted')))
  assert.equal(menuRow('Vora 插画').getAttribute('aria-checked'), 'true')
  await click(menuRow('Vora 像素'))
  assert.deepEqual(switched, ['eva-painted', 'eva'], 'a look is chosen by name')
  await click(menuRow('回主会话'))
  assert.deepEqual(chosen, ['main'])
  await act(async () => switchRoot.unmount()); switchHost.remove()
  await finishManifest(requests.at(-1), 'eva')
  await finishStage(stages.at(-1))
  await finishStage(paintedStage)
  assert.equal(paintedStage.disposals, 1, 'late painted load is disposed after switching back')
  assert.equal(node('.eva-experience').dataset.model, 'eva')

  const storage = { value: JSON.stringify({ x: 20, y: -10, scale: 1.3, theme: 'dark', model: 'retired', expression: 'old', danceMode: 'loop' }), getItem() { return this.value }, setItem(_key, value) { this.value = value } }
  const migrated = loadView(storage)
  assert.equal(migrated.model, 'eva'); assert.equal(migrated.action, 'idle')
  assert.equal(migrated.danceMode, undefined); assert.equal(migrated.expression, undefined)
  assert.equal(migrated.x,20); assert.equal(migrated.scale,1.3)
  assert.deepEqual(JSON.parse(storage.value), migrated)

  await click(button('打开聊天'))
  assert.match(node('.eva-chat-panel').textContent, /启用个人助理插件/, 'without Assistant the panel says what is missing')
  await act(async () => { chatComponent = EvaChat; for (const listener of chatListeners) listener() })
  assert.equal(node('.eva-chat-panel .fixture-eva-chat').textContent, 'Vora 的聊天', 'the panel holds the chat Assistant provides, with nothing drawn around it')
  assert.equal(chatMounts, 1)
  assert.equal(node('.eva-chat-panel').children.length, 1, 'no header, composer or close button of the scene\'s own')
  assert.equal(node('.eva-experience').dataset.chat, 'true')
  await click(button('收起聊天'))
  assert.equal(button('打开聊天').getAttribute('aria-expanded'), 'false')
  assert.equal(document.querySelector('.eva-chat-panel'), null)
  assert.equal(chatMounts, 0, 'closing the panel unmounts the chat')
  await click(button('打开聊天'))
  assert.equal(chatMounts, 1)
  await act(async () => { chatComponent = null; for (const listener of chatListeners) listener() })
  assert.match(node('.eva-chat-panel').textContent, /启用个人助理插件/, 'the panel follows Assistant going away')
  await act(async () => { chatComponent = EvaChat; for (const listener of chatListeners) listener() })
  const publishVoice = async patch => act(async () => { voice = Object.freeze({ ...voice, ...patch }); for (const notify of listeners) notify() })
  await publishVoice({ autoListen: true, attention: 'listening', stage: '正在聆听' })
  assert.equal(node('.eva-dock [role="status"]').textContent, '说唤醒词', 'the dock says where the voice stands')
  await click(button('进入连续对话'))
  assert.deepEqual(commands.pop(), { name: 'setAttention', args: ['conversation'] })
  await publishVoice({ attentionChanging: true })
  assert.equal(node('.eva-dock [role="status"]').textContent, '正在关闭云端连接')
  assert.equal(button('禁用麦克风输入').disabled, true)
  await publishVoice({ attentionChanging: false, micOff: true })
  assert.equal(node('.eva-dock [role="status"]').textContent, '麦克风已关闭')
  await click(button('启用麦克风'))
  assert.deepEqual(commands.pop(), { name: 'mic', args: [] })
  await click(button('静音助理声音'))
  assert.deepEqual(commands.pop(), { name: 'mute', args: [] })
  await publishVoice({ micOff: false, inputWarning: '输入设备断开' })
  assert.equal(node('.eva-dock [role="status"]').textContent, '输入设备断开')
  await publishVoice({ connectionUnavailable: true })
  assert.equal(node('.eva-dock [role="status"]').textContent, '无法连接本机语音服务')
  assert.equal(button('静音助理声音').disabled, true)
  await publishVoice({ connectionUnavailable: false, inputWarning: '', attention: 'conversation', taskCounts: { active: 2, pendingNotification: 1 } })
  assert.equal(node('.eva-dock [role="status"]').textContent, '正在听')
  await publishVoice({ phase: 'idle', autoListen: false, taskCounts: {} })
  assert.equal(node('.eva-dock [role="status"]').textContent, '语音已关闭')
  assert.equal(button('禁用麦克风输入').disabled, true)
  await click(button('开始通话'))
  assert.deepEqual(commands.pop(), { name: 'start', args: ['conversation'] })
  await publishVoice({ phase: 'active', autoListen: true })
  await click(button('更多'))
  assert.ok(menuRow('输入设备'), 'the microphone is chosen in the menu')
  assert.ok(menuRow('关闭语音'), 'a running voice can be closed from the menu')
  await click(menuRow('关闭语音'))
  assert.deepEqual(commands.pop(), { name: 'stop', args: [] })
  assert.equal(closeCount, 0)

  await click(button('退出沉浸界面'))
  assert.equal(closeCount, 1)
  assert.deepEqual(commands, [], 'closing the visual UI never starts, stops, mutes or navigates the voice call')
  completed = true
} finally {
  await act(async () => root.unmount())
  if (completed) {
    assert.equal(intervals.size, 0); assert.equal(listeners.size, 0)
    assert.equal(chatMounts, 0, 'teardown unmounts the chat'); assert.equal(chatListeners.size, 0)
    assert.ok(requests.every(request => request.signal.aborted), 'teardown cancels manifest reads')
    assert.ok(stages.every(entry => entry.disposals === 1), 'each created or late-returned renderer has exactly one cleanup')
    assert.deepEqual(commands, [], 'visual teardown cannot end the active voice call')
  }
  dom.window.close()
}

console.log('Sprite React UI: static immersion controls, load failure and retry, late stage isolation, view persistence, presentation resource replacement, shared canvas, chat, voice independence and cleanup passed')
