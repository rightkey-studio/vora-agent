import * as React from 'react'
import { AntigravityMark } from './avatars.js'
import { resetText } from './codex-source.js'

// The local Antigravity CLI as a row of Settings → Models, beside the local Codex (the row shell comes down as owner
// props). The desktop app ships no CLI, so the row installs `agy` with Google's own script on the user's click (on
// Windows it copies the PowerShell command instead), updates it, signs in through `agy login`, which opens the browser
// itself, shows the plan's quota, disconnects and restores it, and decides whether its sessions take the user's own
// Antigravity setup, as the Codex row does. It never reads Antigravity's credentials.

const h = React.createElement

const NAME = 'Antigravity'
const STATUS = Object.freeze({
  connected: ['已连接', 'ok'], disconnected: ['已断开', 'off'], 'signed-out': ['要登录', 'warn'], 'signing-in': ['登录中', 'off'], outdated: ['要更新', 'warn'],
  updating: ['更新中', 'off'], missing: ['未安装', 'off'], installing: ['安装中', 'off'], unavailable: ['没有响应', 'warn'],
})
// Polled only while a task the user started runs, to show its step and notice it finishing without a window focus.
const RUNNING = new Set(['installing', 'updating', 'signing-in'])
const TASK_POLL_MS = 1000

const mark = h(AntigravityMark)

function useAntigravity(call) {
  const [state, setState] = React.useState(null)
  const [error, setError] = React.useState('')
  const load = React.useCallback(() => call('partners/engines/antigravity', {}).then(value => { setState(value); setError('') }, failure => setError(failure?.message ?? String(failure))), [call])
  React.useEffect(() => {
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])
  React.useEffect(() => {
    if (!RUNNING.has(state?.state)) return undefined
    const timer = window.setInterval(load, TASK_POLL_MS)
    return () => window.clearInterval(timer)
  }, [state?.state, load])
  return { state, error, setState, load }
}

export function AntigravitySource({ call, SourceRow, Meter, SwitchRow }) {
  const { state, error, setState, load } = useAntigravity(call)
  const [busy, setBusy] = React.useState(false)
  // '' | 'copied' | 'failed': the button says what happened; on failure its tooltip still shows the command to copy by hand.
  const [copied, setCopied] = React.useState('')
  if (state === null) return h(SourceRow, { key: 'loading', mark, name: NAME, sub: error ? `读取失败：${error}` : '正在查找…', status: error ? ['读取失败', 'warn'] : ['查找中', 'off'], action: { label: '重新检查', run: load } })
  async function request(endpoint, payload, kind) {
    setBusy(true)
    try {
      setState(await call(endpoint, payload))
    } catch (failure) {
      setState({ ...state, failure: { kind, message: failure?.message ?? String(failure) } })
    } finally {
      setBusy(false)
    }
  }
  const start = task => request('partners/engines/antigravity/start', { task }, task)
  const flash = result => { setCopied(result); window.setTimeout(() => setCopied(''), 1500) }
  const copy = () => navigator.clipboard.writeText(state.command).then(() => flash('copied'), () => flash('failed'))
  const failed = kind => state.failure?.kind === kind ? state.failure.message : null
  const cancel = { label: '取消', busy, run: () => request('partners/engines/antigravity/cancel', {}, null) }
  const action = {
    connected: { label: '断开', busy, run: () => request('partners/engines/antigravity/disconnect', {}, null) },
    disconnected: { label: '恢复使用', busy, run: () => request('partners/engines/antigravity/restore', {}, null) },
    'signed-out': { label: '登录', busy, run: () => start('login') },
    'signing-in': cancel,
    outdated: { label: '更新', busy, run: () => start('update') },
    updating: cancel,
    missing: state.installable
      ? { label: '安装', busy, hint: '从 Google 官方下载安装', run: () => start('install') }
      : { label: ({ copied: '已复制', failed: '复制失败' })[copied] ?? '复制安装命令', hint: state.command, run: copy },
    installing: cancel,
    unavailable: { label: '重新检查', run: load },
  }[state.state]
  const sub = {
    connected: `agy ${state.version}`,
    disconnected: 'Antigravity 自己的登录和对话历史都还在',
    'signed-out': failed('login') ?? '用 Google 账号登录后即可使用',
    'signing-in': '在打开的浏览器里完成登录',
    outdated: failed('update') ? `更新失败：${failed('update')}` : `当前 ${state.version}，需要 ${state.minimum} 以上`,
    updating: '正在更新…',
    missing: failed('install') ? `安装失败：${failed('install')}`
      : !state.installable ? '在 PowerShell 里运行安装命令'
        : state.app ? '桌面版不含命令行工具，需单独安装' : '安装后用 Google 账号登录即可使用',
    installing: `${state.step ?? '准备中'}…`,
    unavailable: state.message,
  }[state.state]
  const details = state.state === 'connected' ? [
    ...(state.usage ?? []).map((meter, index) => h(Meter, { key: index, label: meter.label, usedPercent: meter.usedPercent, note: resetText(meter.resetsAt) })),
    h(SwitchRow, {
      key: 'own-config', label: '沿用我的 Antigravity 配置', checked: state.ownConfig, busy,
      note: failed('own-config') ?? (state.ownConfig ? '带上你在 Antigravity 里装的技能、MCP 和规则' : '不带你的技能、MCP 和规则'),
      onCheckedChange: enabled => request('partners/engines/antigravity/own-config', { enabled }, 'own-config'),
    }),
  ] : null
  return h(SourceRow, { key: state.state, mark, name: NAME, sub, status: STATUS[state.state], action }, details)
}
