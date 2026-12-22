import { createElement as h, useEffect, useState, useSyncExternalStore } from 'react'
import { DeepseekIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Avatar } from './avatar.js'
import { formatWallet } from './deepseek-account.js'

// The rows of Settings → Models for sources that need no key. The page hands down the row shell (`SourceRow`: mark,
// name, sub, status, action and details opened in place), so every source on the page looks the same.

// An account without a picture, or one that cannot be read, wears its provider's mark: a letter says nothing here.
const deepseekMark = h(HugeiconsIcon, { icon: DeepseekIcon, size: 16, strokeWidth: 1.5, 'aria-hidden': true })

export function Fact({ label, value }) {
  return h('div', { className: 'vora-source-fact' },
    h('span', { className: 'vora-source-fact-label' }, label),
    h('span', { className: 'vora-source-fact-dots', 'aria-hidden': true }),
    h('span', { className: 'vora-source-fact-value' }, value))
}

// A usage window: what share is gone and when it comes back (U-012: the bar has its label).
export function Meter({ label, usedPercent, note }) {
  const used = Math.max(0, Math.min(100, Math.round(usedPercent)))
  return h('div', { className: 'vora-source-meter' },
    h('div', { className: 'vora-source-meter-head' }, h('span', null, label), h('span', null, note ? `已用 ${used}%，${note}` : `已用 ${used}%`)),
    h('div', { className: 'vora-source-meter-track', role: 'progressbar', 'aria-label': label, 'aria-valuenow': used, 'aria-valuemin': 0, 'aria-valuemax': 100 },
      h('span', { className: 'vora-source-meter-fill', style: { width: `${used}%` } })))
}

function DeepSeekRow({ account, SourceRow: Row }) {
  const state = useSyncExternalStore(account.subscribe, account.getSnapshot)
  const [busy, setBusy] = useState(false)
  useEffect(() => { account.refresh() }, [account])
  if (state.status === 'unavailable') return null
  const signedIn = state.status === 'signed-in'
  const waiting = state.attempt !== null
  const profile = state.profile && state.profile !== 'failed' ? state.profile : null
  const run = async (task) => { setBusy(true); try { await task() } finally { setBusy(false) } }
  const status = signedIn ? ['已登录', 'ok'] : waiting ? ['等待浏览器授权', 'warn'] : state.error ? ['登录没有完成', 'warn'] : ['未登录', 'off']
  const action = signedIn
    ? { label: '退出登录', busy, run: () => run(account.signOut) }
    : waiting
      ? { label: '取消', run: account.cancel }
      : { label: '登录', run: account.signIn }
  const balance = state.balance === 'failed' ? '暂时读不到' : state.balance ? formatWallet(state.balance.wallets) ?? '¥ 0.00' : '…'
  const bonus = state.balance && state.balance !== 'failed' ? formatWallet(state.balance.bonus) : null
  const open = url => window.open(url, '_blank', 'noopener')
  return h(Row, {
    key: state.status, name: 'DeepSeek 账号', status, action,
    mark: signedIn ? h(Avatar, { account: { name: profile?.name ?? profile?.contact ?? 'D', avatar: profile?.avatarUrl ?? null }, fallback: deepseekMark }) : deepseekMark,
    sub: signedIn ? [profile?.name ?? profile?.contact, `余额 ${balance}`].filter(Boolean).join('，') : '在浏览器里登录，用自己账号的额度',
  }, signedIn ? [
    h(Fact, { key: 'balance', label: '充值余额', value: balance }),
    bonus ? h(Fact, { key: 'bonus', label: '赠送余额', value: bonus }) : null,
    state.links ? h('div', { key: 'links', className: 'vora-source-links' },
      h('button', { type: 'button', className: 'vora-source-link', onClick: () => open(state.links.usageUrl) }, '用量明细'),
      h('button', { type: 'button', className: 'vora-source-link', onClick: () => open(state.links.topUpUrl) }, '充值')) : null,
  ] : null)
}

// Signed in to Vora, the row wears that account's picture; otherwise the source's own letter.
function VoraRow({ session, SourceRow: Row }) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const account = state.session?.status === 'signed-in' ? state.session.account : null
  return h(Row, {
    mark: account ? h(Avatar, { account }) : h('span', { className: 'vora-source-glyph' }, 'V'), name: 'Vora 积分', sub: '用 Vora 账号的积分调用模型',
    status: ['未开放', 'off'], action: { label: '开通', disabled: true, hint: '暂未开放', run: () => {} },
  })
}
