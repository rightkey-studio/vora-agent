// The ChatGPT account behind the local Codex in words: who is signed in and how much of the plan's usage is gone.

const PLAN_NAMES = Object.freeze({ free: 'ChatGPT Free', go: 'ChatGPT Go', plus: 'ChatGPT Plus', pro: 'ChatGPT Pro', prolite: 'ChatGPT Pro Lite', team: 'ChatGPT Team', business: 'ChatGPT Business', enterprise: 'ChatGPT Enterprise', edu: 'ChatGPT Edu' })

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
