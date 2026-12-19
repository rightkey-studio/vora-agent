import { createElement as h, useEffect, useId, useState, useSyncExternalStore } from 'react'
import { Switch } from 'radix-ui'
import { ArrowDown01Icon, UserCircleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { Avatar } from './avatar.js'
import { formatWallet } from './deepseek-account.js'

// Settings → Models keeps DeepSeek Harness' provider list (API keys, other providers) and adds, through the page's
// `settings.models.footer` slot, one list of the sources that bring their own models without a key (U-090): the
// DeepSeek account, the local Codex and Vora credits. One row per source: mark, name, status, and one button at the
// same place on the right; clicking the row opens its details in place. The list declares `vora.models.sources` so the
// plugin that owns a source adds its row with the shell handed down as `SourceRow`; plugins never import each other.

export const SOURCES_SLOT = 'vora.models.sources'
export const SOURCE_ORDER = { deepseek: 10, codex: 20, antigravity: 25, vora: 30 }

const icon = (glyph, size = 16) => h(HugeiconsIcon, { icon: glyph, size, strokeWidth: 1.5, absoluteStrokeWidth: true, 'aria-hidden': true })

// status: [text, tone] with tone ok | off | warn. action: { label, run, primary, busy, disabled, hint }; a disabled
// action says why in its tooltip (U-125). `children` are the
// details; a row without them does not open.
export function SourceRow({ mark, name, sub, status, action, children, initiallyOpen = false }) {
  const [open, setOpen] = useState(initiallyOpen)
  const detailsId = useId()
  const [text, tone] = status
  const expandable = children != null && children !== false
  const head = [
    h('span', { key: 'mark', className: 'vora-source-mark', 'aria-hidden': true }, mark),
    h('span', { key: 'name', className: 'vora-source-name' }, h('span', { className: 'vora-source-title' }, name), sub ? h('span', { className: 'vora-source-sub' }, sub) : null),
    h('span', { key: 'status', className: 'vora-source-status', 'data-tone': tone }, h('i', { 'aria-hidden': true }), text),
    expandable ? h('span', { key: 'chevron', className: 'vora-source-chevron', 'aria-hidden': true }, icon(ArrowDown01Icon, 14)) : null,
  ]
  return h('div', { className: 'vora-source', 'data-open': open && expandable ? '' : undefined },
    h('div', { className: 'vora-source-row' },
      expandable
        ? h('button', { type: 'button', className: 'vora-source-toggle', 'aria-expanded': open, 'aria-controls': detailsId, onClick: () => setOpen(value => !value) }, head)
        : h('div', { className: 'vora-source-toggle' }, head),
      action ? h(Tooltip, { label: action.hint ?? '', side: 'top', delayMs: 150, disabled: !action.hint },
        h('button', { type: 'button', className: 'vora-source-action', 'data-variant': action.primary ? 'primary' : undefined, 'aria-busy': action.busy || undefined,
          'aria-disabled': action.disabled || action.busy || undefined,
          onClick: () => { if (!action.disabled && !action.busy) action.run() } }, action.label)) : null),
    expandable && open ? h('div', { id: detailsId, className: 'vora-source-details' }, children) : null)
}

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

export function SwitchRow({ label, note, checked, busy, onCheckedChange }) {
  const id = useId()
  return h('div', { className: 'vora-source-switch' },
    h('label', { htmlFor: id, className: 'vora-source-switch-text' }, label, note ? h('span', { className: 'vora-source-switch-note' }, note) : null),
    h(Switch.Root, { id, className: 'vora-switch', checked, 'aria-busy': busy || undefined, onCheckedChange: value => { if (!busy) onCheckedChange(value) } },
      h(Switch.Thumb, { className: 'vora-switch-thumb' })))
}

// What a source row may use, handed to every entry of the list as owner props.
const SHELL = Object.freeze({ SourceRow, Fact, Meter, SwitchRow })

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
      : { label: '登录', primary: true, run: account.signIn }
  const balance = state.balance === 'failed' ? '暂时读不到' : state.balance ? formatWallet(state.balance.wallets) ?? '¥ 0.00' : '…'
  const bonus = state.balance && state.balance !== 'failed' ? formatWallet(state.balance.bonus) : null
  const open = url => window.open(url, '_blank', 'noopener')
  return h(Row, {
    key: state.status, name: 'DeepSeek 账号', status, action,
    mark: signedIn ? h(Avatar, { account: { name: profile?.name ?? profile?.contact ?? 'D', avatar: profile?.avatarUrl ?? null } }) : icon(UserCircleIcon),
    sub: signedIn ? [profile?.name ?? profile?.contact, '用自己账号的额度'].filter(Boolean).join('，') : '在浏览器里登录 DeepSeek，用自己账号的模型和额度',
    initiallyOpen: signedIn,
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

function SourcesList({ renderSlot }) {
  return h('section', { className: 'vora-sources', 'aria-labelledby': 'vora-sources-title' },
    h('h3', { id: 'vora-sources-title', className: 'vora-sources-title' }, '账号与本机引擎'),
    h('div', { className: 'vora-sources-list' }, renderSlot(SOURCES_SLOT, SHELL)))
}

export function registerModelSources(ctx, { account, session }) {
  ctx.slots.inject('settings.models.footer', () => ctx.slots.register({
    name: 'settings.models.footer', id: 'vora-model-sources', label: '账号与本机引擎',
    children: { [SOURCES_SLOT]: { kind: 'list', scope: 'root' } },
  }, SourcesList))
  ctx.slots.inject(SOURCES_SLOT, function* () {
    yield ctx.slots.register({ name: SOURCES_SLOT, id: 'deepseek-account', order: SOURCE_ORDER.deepseek, label: 'DeepSeek 账号' }, props => h(DeepSeekRow, { ...props, account }))
    yield ctx.slots.register({ name: SOURCES_SLOT, id: 'vora-credits', order: SOURCE_ORDER.vora, label: 'Vora 积分' }, props => h(VoraRow, { ...props, session }))
  })
}
