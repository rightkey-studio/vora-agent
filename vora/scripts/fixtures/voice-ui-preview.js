import React, { useState, useSyncExternalStore } from 'react'
import * as JSX from 'react/jsx-runtime'
import * as ReactDOM from 'react-dom'
import { createRoot } from 'react-dom/client'

const h = React.createElement, plugins = {}, services = {}, registrations = new Map(), listeners = new Set(), disposers = new Map()
let revision = 0
const notify = () => { revision++; for (const listener of listeners) listener() }
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }
const useSlots = () => useSyncExternalStore(subscribe, () => revision)
const PreviewButton = React.forwardRef(({ label, children, ...props }, ref) => h('button', { ...props, ref, 'aria-label': label }, label, children))
function outlet(name, props = {}) {
  let rows = [...registrations.values()].filter(row => row.meta.name === name).sort((a, b) => (a.meta.priority ?? a.meta.order ?? 0) - (b.meta.priority ?? b.meta.order ?? 0))
  if (name === 'dsh-call.character') rows = rows.slice(0, 1)
  return h('div', { 'data-slot': name, style: { display: 'contents' } }, rows.map(({ meta, Component }) => h(Component, { key: meta.id, ...props, renderSlot: outlet })))
}
function apply(id) {
  const cleanups = []
  const ctx = {
    ...services,
    plugin(plugin) { plugin.apply(this) },
    slots: {
      inject(name, factory) { const value = factory(); if (value?.next) { for (const dispose of value) cleanups.push(dispose) } else if (value) cleanups.push(value) },
      register(meta, Component) { const key = meta.name + ':' + meta.id; registrations.set(key, { meta, Component }); notify(); return () => { registrations.delete(key); notify() } },
    },
    inject(names, callback) { if (names.every(name => services[name])) callback({ ...ctx, ...services }) },
    provide(name, value) { services[name] = value; ctx[name] = value; cleanups.push(() => { delete services[name] }) },
    effect(callback) { const dispose = callback(); if (dispose) cleanups.push(dispose) },
    connection: { rpc: { async call(namespace, endpoint, payload, signal) {
      const response = await fetch('/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ namespace, endpoint, payload }), signal })
      return response.json()
    } } },
    sessions: { open() { document.getElementById('preview-main').focus() } },
    remote: { session: { async prompt() { return { ok: true, value: {} } } } },
  }
  plugins[id].apply(ctx)
  disposers.set(id, () => { for (const dispose of cleanups.reverse()) dispose(); disposers.delete(id) })
}
window.__ModuleLoader__ = { load({ id, factory }) { plugins[id] = factory(name => {
  if (name === 'react') return React
  if (name === 'react/jsx-runtime') return JSX
  if (name === 'react-dom') return ReactDOM
  if (name === '@deepseek-ai/dsh-client-ui-primitives') return { DisclosureRow: () => null }
  throw Error('Unexpected dependency: ' + name)
}) } }
const script = src => new Promise((resolve, reject) => { const node = document.createElement('script'); node.src = src; node.onload = resolve; node.onerror = reject; document.head.appendChild(node) })
await script('/client-call.js')
apply('@dsh-plugins/dsh-call')
const initialSettings = await (await fetch('/metrics')).json()
function Preview() {
  useSlots()
  const [eva, setEva] = useState(true), [autoListen, setAutoListen] = useState(initialSettings.autoListen)
  const [changing, setChanging] = useState(false), [error, setError] = useState('')
  const scenario = async action => {
    const response = await fetch('/fixture', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) })
    if (!response.ok) throw Error('预览场景切换失败，请重试')
    return response.json()
  }
  const toggleDefault = async () => {
    setChanging(true); setError('')
    try { const result = await scenario(autoListen ? 'auto-off' : 'auto-on'); setAutoListen(result.autoListen) }
    catch (failure) { setError(failure.message) }
    finally { setChanging(false) }
  }
  return h(React.Fragment, null,
    h('header', { className: 'preview-banner' }, h('strong', null, '语音助手 · 隔离预览'), h('span', null, '模拟音频与云端服务 · 不使用麦克风'),
      h('button', { onClick: () => scenario('wake').catch(failure => setError(failure.message)) }, '模拟唤醒'),
      h('button', { onClick: () => scenario('speak').catch(failure => setError(failure.message)) }, '模拟播报'),
      outlet('dsh-call.actions', { Button: PreviewButton }),
      h('button', { disabled: changing, onClick: toggleDefault }, autoListen ? '默认进入聆听：开' : '默认进入聆听：关'),
      h('button', { onClick: () => { scenario(eva ? 'visual-off' : 'visual-on').then(() => { services.callPresentation.rpc('companion/ensure', {}).then(companion => services.callPresentation.update({ companion })) }); setEva(!eva) } }, eva ? '关闭角色显示' : '打开角色显示')),
    error && h('p', { role: 'alert' }, error),
    h('main', { id: 'preview-main', tabIndex: -1 }, h('header', null, h('span', null, 'Assistant'), outlet('conversation.session.header.actions')),
      h('section', null, h('span', { className: 'preview-avatar' }, 'A'), h('div', null, h('h1', null, '随时和我聊聊'), h('p', null, '本地聆听时，呼叫名字即可开始通话。'), h('p', null, '形象与控件来自实际插件构建产物。'))),
      h('div', { className: 'preview-composer' }, '有什么想一起做的？')),
    outlet('shell.overlay'))
}
createRoot(document.getElementById('root')).render(h(Preview))
