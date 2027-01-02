import { createElement as h, useSyncExternalStore } from 'react'
import { Avatar } from './avatar.js'

// Parts of Settings → Model engines. The page hands down the row shell (`SourceRow`: mark, name, sub, status, action and
// details opened in place), so every row on the page looks the same.

// A usage window: what share is gone and when it comes back (U-012: the bar has its label).
export function Meter({ label, usedPercent, note, lang = 'zh' }) {
  const used = Math.max(0, Math.min(100, Math.round(usedPercent)))
  const words = [lang === 'en' ? `${used}% used` : `已用 ${used}%`, note].filter(Boolean).join(lang === 'en' ? ', ' : '，')
  return h('div', { className: 'vora-source-meter' },
    h('div', { className: 'vora-source-meter-head' }, h('span', null, label), h('span', null, words)),
    h('div', { className: 'vora-source-meter-track', role: 'progressbar', 'aria-label': label, 'aria-valuenow': used, 'aria-valuemin': 0, 'aria-valuemax': 100 },
      h('span', { className: 'vora-source-meter-fill', style: { width: `${used}%` } })))
}

// Signed in to Vora, the row wears that account's picture; otherwise the source's own letter.
export function VoraRow({ session, SourceRow: Row }) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const account = state.session?.status === 'signed-in' ? state.session.account : null
  return h(Row, {
    mark: account ? h(Avatar, { account }) : h('span', { className: 'vora-source-glyph' }, 'V'), name: 'Vora 积分', sub: '用 Vora 账号的积分调用模型',
    status: ['未开放', 'off'], action: { label: '开通', disabled: true, hint: '暂未开放', run: () => {} },
  })
}
