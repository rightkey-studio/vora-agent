import * as React from 'react'
import { AntigravityMark, OpencodeMark, PiMark } from './avatars.js'
import { resetText } from './codex-source.js'

// The official programs the user installs, as rows of Settings → Model engines beside the local Codex (the row shell comes
// down as owner props): installed and updated with the publisher's own script on the user's click, or by a command to
// copy where Vora cannot run it (Windows), signed in by the program itself, with the plan's quota, disconnected and
// restored, and with or without the user's own setup of it; Pi, which runs on the user's API keys, is only installed and
// updated here. A row never reads the program's credentials.

const h = React.createElement

const STATUS = Object.freeze({
  connected: ['已连接', 'ok'], disconnected: ['已断开', 'off'], 'signed-out': ['要登录', 'warn'], 'signing-in': ['登录中', 'off'], outdated: ['要更新', 'warn'],
  updating: ['更新中', 'off'], missing: ['未安装', 'off'], installing: ['安装中', 'off'], unavailable: ['没有响应', 'warn'],
})
// Polled only while a task the user started runs, to show its step and notice it finishing without a window focus.
const RUNNING = new Set(['installing', 'updating', 'signing-in'])
const TASK_POLL_MS = 1000
const NODE_DOWNLOAD = 'https://nodejs.org/zh-cn/download'

function useProgram(call, base) {
  const [state, setState] = React.useState(null)
  const [error, setError] = React.useState('')
  const load = React.useCallback(() => call(base, {}).then(value => { setState(value); setError('') }, failure => setError(failure?.message ?? String(failure))), [call, base])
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

/**
 * `program` says what differs: `id` (the engine), `name`, `mark`, `installHint`, what its setup is made of (`setup`), and
 * the sentences for `connected(state)`, `signedOut`, `signingIn(state)` and `missing(state)`. `ready` is the status of a
 * program without an account, which has nothing to disconnect.
 */
function ProgramSource({ program, call, SourceRow, Meter, SwitchRow, ActionRow }) {
  const { name, mark } = program
  const base = `partners/engines/${program.id}`
  const { state, error, setState, load } = useProgram(call, base)
  const [busy, setBusy] = React.useState(false)
  // '' | 'copied' | 'failed': the button says what happened; on failure its tooltip still shows the command to copy by hand.
  const [copied, setCopied] = React.useState('')
  if (state === null) return h(SourceRow, { key: 'loading', mark, name, sub: error ? `读取失败：${error}` : '正在查找…', status: error ? ['读取失败', 'warn'] : ['查找中', 'off'], action: { label: '重新检查', run: load } })
  async function request(path, payload, kind) {
    setBusy(true)
    try {
      setState(await call(`${base}/${path}`, payload))
    } catch (failure) {
      setState({ ...state, failure: { kind, message: failure?.message ?? String(failure) } })
    } finally {
      setBusy(false)
    }
  }
  const start = task => request('start', { task }, task)
  const flash = result => { setCopied(result); window.setTimeout(() => setCopied(''), 1500) }
  const copy = () => navigator.clipboard.writeText(state.command).then(() => flash('copied'), () => flash('failed'))
  const failed = kind => state.failure?.kind === kind ? state.failure.message : null
  const cancel = { label: '取消', busy, run: () => request('cancel', {}, null) }
  const signIn = { label: '登录', busy, run: () => start('login') }
  const copyCommand = label => ({ label: ({ copied: '已复制', failed: '复制失败' })[copied] ?? label, hint: state.command, run: copy })
  const action = {
    connected: program.ready ? null : { label: '断开', busy, run: () => request('disconnect', {}, null) },
    disconnected: { label: '恢复使用', busy, run: () => request('restore', {}, null) },
    'signed-out': signIn,
    'signing-in': cancel,
    outdated: state.installable === false ? copyCommand('复制更新命令') : { label: '更新', busy, run: () => start('update') },
    updating: cancel,
    missing: state.node && !state.node.ready ? { label: '下载 Node.js', run: () => call('desktop/openExternal', { url: NODE_DOWNLOAD }) }
      : state.installable ? { label: '安装', busy, hint: program.installHint, run: () => start('install') } : copyCommand('复制安装命令'),
    installing: cancel,
    unavailable: { label: '重新检查', run: load },
  }[state.state]
  // Only the shown state is put into words: a state's fields are there in that state alone.
  const sub = {
    connected: () => failed('login') ?? program.connected(state),
    disconnected: () => `${name} 自己的登录和对话历史都还在`,
    'signed-out': () => failed('login') ?? program.signedOut,
    'signing-in': () => program.signingIn(state),
    outdated: () => failed('update') ? `更新失败：${failed('update')}` : `当前 ${state.version}，需要 ${state.minimum} 以上`,
    updating: () => `${state.step ?? '正在更新'}…`,
    missing: () => failed('install') ? `安装失败：${failed('install')}` : !state.installable && state.node?.ready !== false ? '在 PowerShell 里运行安装命令' : program.missing(state),
    installing: () => `${state.step ?? '准备中'}…`,
    unavailable: () => state.message,
  }[state.state]()
  const details = state.state === 'connected' && !program.ready ? [
    ...(state.usage ?? []).map((meter, index) => h(Meter, { key: index, label: meter.label, usedPercent: meter.usedPercent, note: resetText(meter.resetsAt) })),
    // Only a program that also runs without an account says whether it has one.
    state.account === false ? h(ActionRow, { key: 'account', label: `${name} 账号`, note: program.accountNote, action: signIn }) : null,
    h(SwitchRow, {
      key: 'own-config', label: `沿用我的 ${name} 配置`, checked: state.ownConfig, busy,
      note: failed('own-config') ?? (state.ownConfig ? `带上你在 ${name} 里${program.setup}` : `不带你的${program.setupLeftOut}`),
      onCheckedChange: enabled => request('own-config', { enabled }, 'own-config'),
    }),
  ] : null
  return h(SourceRow, { key: state.state, mark, name, sub, status: state.state === 'connected' && program.ready ? program.ready : STATUS[state.state], action }, details)
}

const ANTIGRAVITY = Object.freeze({
  id: 'antigravity', name: 'Antigravity CLI', mark: h(AntigravityMark), installHint: '从 Google 官方下载安装',
  setup: '装的技能、MCP 和规则', setupLeftOut: '技能、MCP 和规则',
  connected: state => `agy ${state.version}`,
  signedOut: '用 Google 账号登录后即可使用',
  signingIn: () => '在打开的浏览器里完成登录',
  // The desktop app ships no CLI.
  missing: state => (state.app ? '找到了桌面版，还需要安装命令行工具 agy' : '安装命令行工具 agy，再用 Google 账号登录'),
})

const OPENCODE = Object.freeze({
  id: 'opencode', name: 'OpenCode', mark: h(OpencodeMark), installHint: '从 OpenCode 官方下载安装',
  setup: '配的提供商、技能、MCP 和规则', setupLeftOut: '自定义提供商、技能、MCP 和规则',
  accountNote: '登录后可用你的套餐和余额',
  connected: state => (state.names.length ? `已接入 ${state.names.join('、')}` : '正在用免费模型，登录后可选更多模型'),
  signedOut: '用 OpenCode 账号登录后即可使用',
  signingIn: state => `${state.step ?? '正在打开浏览器'}…`,
  missing: () => '自带免费模型，登录后可用你的套餐和余额',
})

const PI = Object.freeze({
  id: 'pi', name: 'Pi', mark: h(PiMark), installHint: '从 Pi 官方下载安装',
  ready: ['已安装', 'ok'],
  // Pi runs on a Node.js that is the user's own to install or update.
  missing: ({ node }) => (node.ready ? '没有自带额度，安装后可运行你的密钥' : node.version ? `当前 Node.js ${node.version}，需要 22.19 或更高版本` : '需要先安装 Node.js 22.19 或更高版本'),
})

export const AntigravitySource = props => h(ProgramSource, { ...props, program: ANTIGRAVITY })
export const OpencodeSource = props => h(ProgramSource, { ...props, program: OPENCODE })
// `keys` is how many of the user's API keys run on Pi.
export const PiSource = ({ keys = 0, ...props }) => h(ProgramSource, { ...props, program: { ...PI, connected: () => (keys ? `运行 ${keys} 个密钥` : '在下方选择由它运行的密钥') } })
