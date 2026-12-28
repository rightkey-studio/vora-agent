import * as React from 'react'
import { CodexMark } from './avatars.js'

// The local Codex as a row of Settings → Model engines (dsh-vora's `vora.models.sources` list; the row shell comes down as
// owner props, so this plugin imports nothing of dsh-vora). Codex is the user's own program and sign-in: the row says
// who is signed in and how much of the plan's usage is gone, disconnects and restores it, and decides whether Codex
// threads take the user's own Codex setup (KB-251). It never reads Codex's credentials.

const h = React.createElement

const PLAN_NAMES = Object.freeze({ free: 'ChatGPT Free', go: 'ChatGPT Go', plus: 'ChatGPT Plus', pro: 'ChatGPT Pro', prolite: 'ChatGPT Pro Lite', team: 'ChatGPT Team', business: 'ChatGPT Business', enterprise: 'ChatGPT Enterprise', edu: 'ChatGPT Edu' })
const CHATGPT_DOWNLOAD = 'https://chatgpt.com/download'
const STATUS = Object.freeze({ connected: ['已连接', 'ok'], 'signed-out': ['要重新登录', 'warn'], disconnected: ['已断开', 'off'], missing: ['未安装', 'off'], unavailable: ['没有响应', 'warn'] })

const mark = h(CodexMark)
// Codex ships inside ChatGPT, whose account and plan it uses; the command-line tool and its setup keep the name Codex.
const NAME = 'ChatGPT'

export const accountText = account => [account.type === 'apiKey' ? 'API Key' : PLAN_NAMES[account.plan] ?? 'ChatGPT', account.email].filter(Boolean).join('，')

// Codex reports each window by length: five hours and a week on paid plans, thirty days on Free.
export function windowLabel(minutes) {
  if (minutes === 10080) return '本周额度'
  if (minutes && minutes % 1440 === 0) return minutes === 1440 ? '今日额度' : `${minutes / 1440} 天额度`
  if (minutes && minutes % 60 === 0) return `${minutes / 60} 小时额度`
  return '用量额度'
}

// `resetsAt` is in seconds. Within a day it reads as hours from now, within a week as the weekday, further out as the date.
export function resetText(resetsAt, now = Date.now()) {
  if (!resetsAt) return null
  const ms = resetsAt * 1000 - now
  if (ms <= 0) return '即将重置'
  const hours = Math.ceil(ms / 3_600_000)
  if (hours < 24) return `${hours} 小时后重置`
  const date = new Date(resetsAt * 1000)
  if (hours < 24 * 7) return `${date.toLocaleDateString('zh-CN', { weekday: 'long' })}重置`
  return `${date.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })}重置`
}

function useEngines(call) {
  const [codex, setCodex] = React.useState(null)
  const [error, setError] = React.useState('')
  const load = React.useCallback(() => call('partners/engines', {}).then(value => { setCodex(value.codex); setError('') }, failure => setError(failure?.message ?? String(failure))), [call])
  React.useEffect(() => {
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])
  return { codex, error, setCodex, load }
}

export function CodexSource({ call, SourceRow, Meter, SwitchRow }) {
  const { codex, error, setCodex, load } = useEngines(call)
  const [busy, setBusy] = React.useState('')
  const [copied, setCopied] = React.useState(false)
  if (codex === null) return h(SourceRow, { key: 'loading', mark, name: NAME, sub: error ? `读取失败：${error}` : '正在查找…', status: error ? ['读取失败', 'warn'] : ['查找中', 'off'], action: { label: '重新检查', run: load } })
  async function run(kind, endpoint, payload = {}) {
    setBusy(kind)
    try {
      const value = await call(endpoint, payload)
      if (value?.codex) setCodex(value.codex)
      else await load()
    } finally {
      setBusy('')
    }
  }
  const copyLogin = () => navigator.clipboard.writeText(codex.program.loginCommand).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500) }, () => {})
  const action = {
    connected: { label: '断开', busy: busy === 'disconnect', run: () => run('disconnect', 'partners/engines/codex/disconnect') },
    'signed-out': codex.program?.app
      ? { label: `打开 ${codex.program.app}`, busy: busy === 'open', run: () => run('open', 'partners/engines/codex/open-app') }
      : { label: copied ? '已复制' : '复制登录命令', run: copyLogin },
    disconnected: { label: '恢复使用', busy: busy === 'restore', run: () => run('restore', 'partners/engines/codex/restore') },
    missing: { label: '下载 ChatGPT', run: () => window.open(CHATGPT_DOWNLOAD, '_blank', 'noopener') },
    unavailable: { label: '重新检查', run: load },
  }[codex.state]
  const sub = {
    connected: codex.account ? accountText(codex.account) : '不需要 OpenAI 登录',
    'signed-out': codex.program?.app ? `在 ${codex.program.app} 里登录后回到这里会自动接上` : '在终端运行登录命令，登录后回到这里会自动接上',
    disconnected: 'ChatGPT 自己的登录和对话历史都还在',
    missing: '装好 ChatGPT 桌面版或 Codex 命令行工具后回到这里',
    unavailable: codex.message,
  }[codex.state]
  const usage = codex.usage
  const details = codex.state === 'connected' ? [
    usage?.primary ? h(Meter, { key: 'primary', label: windowLabel(usage.primary.minutes), usedPercent: usage.primary.usedPercent, note: resetText(usage.primary.resetsAt) }) : null,
    usage?.secondary ? h(Meter, { key: 'secondary', label: windowLabel(usage.secondary.minutes), usedPercent: usage.secondary.usedPercent, note: resetText(usage.secondary.resetsAt) }) : null,
    h(SwitchRow, {
      key: 'own-config', label: '沿用我的 Codex 配置', checked: codex.ownConfig, busy: busy === 'own-config',
      note: codex.ownConfig ? '带上你在 Codex 里装的插件、MCP、hooks 和 Codex 记忆' : '不带你的插件、MCP、hooks 和 Codex 记忆；全局 AGENTS.md 仍会读到',
      onCheckedChange: enabled => run('own-config', 'partners/engines/codex/own-config', { enabled }),
    }),
  ] : null
  return h(SourceRow, { key: codex.state, mark, name: NAME, sub, status: STATUS[codex.state], action }, details)
}
