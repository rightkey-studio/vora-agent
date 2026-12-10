// Vora Agent's updates in the browser (vora/docs/dsh-plugin/updates.md): a settings section with the running
// version, the plugin update state and every changelog entry; a one-time 「更新了什么」 dialog after the running
// version moved past the last one shown; and the 「重启生效」 notice once a plugin update is staged.
// Data comes from the Host route /dsh-plugins/hub/updates (./updates.js, ./plugin-updates.js).
import { createElement as h, useCallback, useEffect, useState } from 'react'
import { Dialog, Tooltip } from 'radix-ui'
import { HugeiconsIcon } from '@hugeicons/react'
import { Cancel01Icon, PackageAddIcon, SparklesIcon, Wrench01Icon } from '@hugeicons/core-free-icons'

const ROUTE = '/dsh-plugins/hub/updates'
// The login stage of dsh-vora covers the whole window; a modal opened under it would take its pointer and focus.
// Its contract: the first-frame cover carries this id, and the live stage marks <html> while it is on screen.
const GATE_BOOT_ID = 'vora-gate-boot'
const GATE_OPEN_ATTRIBUTE = 'data-vora-gate'
// The Host checks the feed itself; the page only re-reads its state.
const STATE_POLL_MS = 60 * 1000

const TYPES = {
  feature: { label: '新功能', icon: PackageAddIcon },
  improvement: { label: '体验优化', icon: SparklesIcon },
  fix: { label: '问题修复', icon: Wrench01Icon },
}

export const UPDATES_CSS = [
  '.dshp-log{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}',
  '.dshp-log-entry{display:flex;flex-direction:column;gap:6px;padding:14px 0}',
  '.dshp-log-entry+.dshp-log-entry{border-top:1px solid color-mix(in srgb,var(--dshp-border) 72%,transparent)}',
  '.dshp-log-meta{display:flex;align-items:center;gap:8px;font-size:12px;line-height:18px;color:var(--dshp-text-3)}',
  '.dshp-log-version{font-variant-numeric:tabular-nums;color:var(--dshp-text-2);font-weight:500}',
  '.dshp-log-type{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 8px 0 6px;border-radius:var(--dshp-radius-pill);background:var(--dshp-hover);color:var(--dshp-text-2);font-weight:500}',
  '.dshp-log-type[data-type=feature]{background:var(--vora-accent-soft,color-mix(in srgb,var(--dshp-accent) 14%,transparent));color:var(--vora-accent-text,var(--dshp-accent))}',
  '.dshp-log-title{margin:0;font-size:15px;font-weight:600;line-height:22px;color:var(--dshp-text);overflow-wrap:anywhere}',
  '.dshp-log-body{display:flex;flex-direction:column;gap:4px;font-size:13px;line-height:20px;color:var(--dshp-text-2);overflow-wrap:anywhere}',
  '.dshp-log-body p{margin:0}.dshp-log-body ul{margin:0;padding-left:18px}.dshp-log-body li+li{margin-top:2px}',
  '.dshp-whatsnew-scrim{position:fixed;inset:0;z-index:2147482000;background:var(--vora-scrim,var(--dsw-alias-bg-mask-1,rgba(0,0,0,.4)));-webkit-backdrop-filter:var(--vora-scrim-filter,none);backdrop-filter:var(--vora-scrim-filter,none)}',
  '.dshp-whatsnew{position:fixed;left:50%;top:50%;z-index:2147482001;box-sizing:border-box;display:flex;flex-direction:column;width:min(460px,calc(100vw - 32px));max-height:min(640px,calc(100vh - 32px));padding:20px 20px 6px;transform:translate(-50%,-50%);border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1,rgba(127,127,127,.22)));border-radius:var(--vora-radius-composer,16px);background:var(--vora-elevate,var(--dsw-alias-bg-layer-1,#fff));color:var(--dshp-text);box-shadow:var(--dshp-shadow-menu)}',
  '.dshp-whatsnew-head{display:flex;align-items:center;justify-content:space-between;gap:12px}',
  '.dshp-whatsnew-title{margin:0;font-size:16px;font-weight:600;line-height:24px}',
  '.dshp-whatsnew-close{display:inline-grid;place-items:center;flex:none;width:28px;height:28px;min-height:28px;padding:0;border:0;border-radius:var(--dshp-radius-sm);background:transparent;color:var(--dshp-text-2);cursor:pointer;transition:background-color var(--dshp-motion-fast),color var(--dshp-motion-fast)}',
  '.dshp-whatsnew-close:hover{background:var(--dshp-hover);color:var(--dshp-text)}.dshp-whatsnew-close:focus,.dshp-whatsnew-close:focus-visible{outline:none}',
  '.dshp-whatsnew .dshp-log{overflow-y:auto;margin:4px -20px 0;padding:0 20px;scrollbar-width:none}.dshp-whatsnew .dshp-log::-webkit-scrollbar{display:none}',
  '.dshp-whatsnew-scrim[data-state=open]{animation:dshp-fade-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}.dshp-whatsnew-scrim[data-state=closed]{animation:dshp-fade-out 130ms cubic-bezier(.4,0,1,1) forwards}',
  '.dshp-whatsnew[data-state=open]{animation:dshp-dialog-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}.dshp-whatsnew[data-state=closed]{animation:dshp-dialog-out 130ms cubic-bezier(.4,0,1,1) forwards}',
  '@keyframes dshp-fade-in{from{opacity:0}}@keyframes dshp-fade-out{to{opacity:0}}',
  '@keyframes dshp-dialog-in{from{opacity:0;transform:translate(-50%,calc(-50% + 8px))}}@keyframes dshp-dialog-out{to{opacity:0;transform:translate(-50%,-50%) scale(.95)}}',
  '@media (prefers-reduced-motion:reduce){.dshp-whatsnew[data-state=open]{animation:dshp-fade-in 150ms linear}.dshp-whatsnew[data-state=closed]{animation:dshp-fade-out 130ms linear forwards}}',
  '[data-platform=win32] .dshp-whatsnew-scrim{-webkit-backdrop-filter:none;backdrop-filter:none}',
  '.dshp-update{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:32px}',
  '.dshp-update-state{display:flex;align-items:baseline;gap:8px;min-width:0;font-size:13px;color:var(--dshp-text-2)}',
  '.dshp-update-state strong{flex:none;font-size:15px;font-weight:600;color:var(--dshp-text);font-variant-numeric:tabular-nums}',
  '.dshp-update-state span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dshp-update-state span[data-tone=warn]{color:var(--dshp-warn)}',
  '.dshp-update-actions{display:flex;flex:none;gap:8px}',
  '.dshp-notice{position:fixed;right:20px;bottom:20px;z-index:2147481000;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;width:min(320px,calc(100vw - 40px));padding:14px 16px;border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1,rgba(127,127,127,.22)));border-radius:var(--vora-radius-card,12px);background:var(--dshp-float-surface);-webkit-backdrop-filter:var(--dshp-float-filter);backdrop-filter:var(--dshp-float-filter);color:var(--dshp-text);box-shadow:var(--dshp-shadow-menu);transform-origin:bottom right;animation:dshp-notice-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}',
  '.dshp-notice-title{margin:0;font-size:14px;font-weight:600;line-height:20px}.dshp-notice-text{margin:2px 0 0;font-size:12px;line-height:18px;color:var(--dshp-text-2)}',
  '.dshp-notice-actions{display:flex;justify-content:flex-end;gap:8px}.dshp-whatsnew .dshp-notice-actions{padding:16px 0 14px}',
  '@keyframes dshp-notice-in{from{opacity:0;transform:scale(.9)}}',
  '@media (prefers-reduced-motion:reduce){.dshp-notice{animation:dshp-fade-in 150ms linear}}',
  '[data-platform=win32] .dshp-notice{background:var(--vora-elevate,var(--dsw-alias-bg-layer-1,#fff));-webkit-backdrop-filter:none;backdrop-filter:none}',
].join('\n')

export async function loadUpdates() {
  const response = await fetch(ROUTE)
  const body = await response.json()
  if (!response.ok) throw Error(body.error || '读取更新日志失败')
  return body
}

function markSeen(version) {
  return fetch(ROUTE, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'seen', version }) })
}

function requestCheck() {
  return fetch(ROUTE, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'check' }) })
    .then(response => response.json()).then(body => body.update)
}

// The Desktop's own bridge; absent outside the Desktop, where plugin updates are off anyway.
const desktop = () => globalThis.dshDesktop
const relaunch = () => desktop()?.relaunch?.()
const openInstallerUpdate = () => desktop()?.updates?.open?.()

/** The Host's summary, re-read every minute so a finished download shows without a reload. */
function useUpdates() {
  const [state, setState] = useState({ summary: null, error: '' })
  useEffect(() => {
    let live = true
    const read = () => loadUpdates().then(summary => { if (live) setState({ summary, error: '' }) }, error => { if (live) setState(now => ({ ...now, error: error.message })) })
    read()
    const timer = setInterval(read, STATE_POLL_MS)
    return () => { live = false; clearInterval(timer) }
  }, [])
  const check = useCallback(() => {
    setState(now => now.summary ? { ...now, summary: { ...now.summary, update: { ...now.summary.update, phase: 'checking' } } } : now)
    return requestCheck().then(update => setState(now => ({ ...now, summary: { ...now.summary, update } })), error => setState(now => ({ ...now, error: error.message })))
  }, [])
  return { ...state, check }
}

function percent(update) {
  return update.total > 0 ? Math.min(99, Math.floor(update.received / update.total * 100)) : 0
}

/** What the plugin update is doing, in one line, and the one action it calls for. */
function describe(update) {
  switch (update.phase) {
    case 'checking': return { text: '正在检查更新…' }
    case 'latest': return { text: '已是最新版本', action: 'check' }
    case 'downloading': return { text: `正在下载 ${update.version} · ${percent(update)}%` }
    case 'ready': return { text: `${update.version} 已下载，重启后生效`, action: 'relaunch' }
    case 'installer': return { text: `${update.version} 需要下载新的安装包`, action: 'installer' }
    case 'error': return { text: update.error, tone: 'warn', action: 'check' }
    default: return { text: '', action: 'check' }
  }
}

// Entries are plain text: paragraphs, and bullets written as「- 」lines.
function Body({ text }) {
  const blocks = []
  for (const line of text.split('\n').map(item => item.trim()).filter(Boolean)) {
    if (line.startsWith('- ')) {
      const last = blocks.at(-1)
      if (last?.list) last.items.push(line.slice(2))
      else blocks.push({ list: true, items: [line.slice(2)] })
    } else blocks.push({ list: false, text: line })
  }
  return h('div', { className: 'dshp-log-body' }, blocks.map((block, index) => block.list
    ? h('ul', { key: index }, block.items.map((item, at) => h('li', { key: at }, item)))
    : h('p', { key: index }, block.text)))
}

function Entry({ entry }) {
  const type = TYPES[entry.type]
  return h('li', { className: 'dshp-log-entry' },
    h('div', { className: 'dshp-log-meta' },
      h('span', { className: 'dshp-log-type', 'data-type': entry.type },
        h(HugeiconsIcon, { icon: type.icon, size: 14, strokeWidth: 1.5, 'aria-hidden': true }), type.label),
      h('span', { className: 'dshp-log-version' }, entry.version),
      h('time', { dateTime: entry.date }, entry.date.replaceAll('-', '.'))),
    h('h4', { className: 'dshp-log-title' }, entry.title),
    h(Body, { text: entry.body }))
}

export function ChangelogList({ entries }) {
  return h('ul', { className: 'dshp-log' }, entries.map(entry => h(Entry, { key: entry.version, entry })))
}

const ACTIONS = {
  check: { label: '检查更新', variant: 'ghost' },
  relaunch: { label: '重启生效', variant: 'primary' },
  installer: { label: '下载新安装包', variant: 'primary' },
}

function UpdateAction({ action, check }) {
  const { label, variant } = ACTIONS[action]
  const run = action === 'check' ? check : action === 'relaunch' ? relaunch : openInstallerUpdate
  return h('button', { type: 'button', className: `dshp-btn dshp-btn-sm dshp-btn-${variant}`, onClick: () => { void run() } }, label)
}

/** Settings › 更新日志: the running version, the plugin update state, the update channel and every changelog entry up to it, newest first. */
export function UpdatesSection({ renderSlot }) {
  const { summary, error, check } = useUpdates()
  const update = summary?.update
  const line = update && update.phase !== 'off' ? describe(update) : null
  return h('div', { className: 'dshp-section' },
    h('h2', { className: 'dshp-heading' }, '更新日志'),
    error ? h('p', { className: 'dshp-alert', role: 'alert' }, error) : null,
    summary ? h('div', { className: 'dshp-update' },
      h('div', { className: 'dshp-update-state', 'aria-live': 'polite' }, '当前版本', h('strong', null, summary.current),
        line?.text ? h('span', { 'data-tone': line.tone }, line.text) : null),
      line?.action ? h('div', { className: 'dshp-update-actions' }, h(UpdateAction, { action: line.action, check })) : null) : null,
    // The host's update channel row sits under the running version.
    h('div', { className: 'dshp-update-items' }, renderSlot('settings.updates.item', {})),
    summary ? h('section', { 'aria-label': '更新日志' }, h(ChangelogList, { entries: summary.entries })) : null)
}

function useGateClear() {
  const clear = () => document.getElementById(GATE_BOOT_ID) === null && !document.documentElement.hasAttribute(GATE_OPEN_ATTRIBUTE)
  const [isClear, setClear] = useState(clear)
  useEffect(() => {
    const observer = new MutationObserver(() => setClear(clear()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: [GATE_OPEN_ATTRIBUTE] })
    observer.observe(document.body, { childList: true })
    setClear(clear())
    return () => observer.disconnect()
  }, [])
  return isClear
}

/** The one-time 「更新了什么」 after an update; closing it records the running version as shown. */
export function WhatsNew() {
  const [summary, setSummary] = useState(null)
  const [open, setOpen] = useState(true)
  const gateClear = useGateClear()
  useEffect(() => {
    let live = true
    loadUpdates().then(value => { if (live) setSummary(value) }, error => console.error('[dsh-hub] changelog:', error))
    return () => { live = false }
  }, [])
  if (!summary || summary.unseen.length === 0 || !gateClear) return null
  const close = next => {
    if (next) return
    setOpen(false)
    markSeen(summary.current).catch(error => console.error('[dsh-hub] changelog seen:', error))
  }
  return h(Dialog.Root, { open, onOpenChange: close },
    h(Dialog.Portal, null,
      h(Dialog.Overlay, { className: 'dshp-whatsnew-scrim' }),
      h(Dialog.Content, { className: 'dshp-whatsnew', 'aria-describedby': undefined, onPointerDownOutside: event => event.preventDefault(), onOpenAutoFocus: event => event.preventDefault() },
        h('div', { className: 'dshp-whatsnew-head' },
          h(Dialog.Title, { className: 'dshp-whatsnew-title' }, 'Vora Agent 更新了'),
          h(Tooltip.Provider, { delayDuration: 150 },
            h(Tooltip.Root, null,
              h(Tooltip.Trigger, { asChild: true },
                h(Dialog.Close, { className: 'dshp-whatsnew-close', 'aria-label': '关闭' },
                  h(HugeiconsIcon, { icon: Cancel01Icon, size: 16, strokeWidth: 1.5, 'aria-hidden': true }))),
              h(Tooltip.Portal, null, h(Tooltip.Content, { className: 'dshp-tooltip', side: 'top', sideOffset: 6, style: { zIndex: 2147482002 } }, '关闭'))))),
        h(ChangelogList, { entries: summary.unseen }))))
}

/**
 * A staged plugin update: a dismissible 「重启生效」 card; marked required, it (or a required installer) blocks
 * the window until the user restarts or downloads the installer.
 */
export function UpdateNotice() {
  const { summary } = useUpdates()
  const [dismissed, setDismissed] = useState(null)
  const gateClear = useGateClear()
  const update = summary?.update
  if (!gateClear || !update || (update.phase !== 'ready' && update.phase !== 'installer')) return null
  if (update.required) {
    const installer = update.phase === 'installer'
    return h(Dialog.Root, { open: true },
      h(Dialog.Portal, null,
        h(Dialog.Overlay, { className: 'dshp-whatsnew-scrim' }),
        h(Dialog.Content, { className: 'dshp-whatsnew', 'aria-describedby': undefined, onEscapeKeyDown: event => event.preventDefault(), onPointerDownOutside: event => event.preventDefault() },
          h(Dialog.Title, { className: 'dshp-whatsnew-title' }, installer ? '需要更新 Vora Agent' : '重启以完成更新'),
          h('p', { className: 'dshp-notice-text' }, installer
            ? `当前版本已停止支持，请下载 ${update.version} 的安装包，装好后继续使用。`
            : `${update.version} 已下载好，这一版必须重启后才能继续使用。`),
          h('div', { className: 'dshp-notice-actions' },
            h(UpdateAction, { action: installer ? 'installer' : 'relaunch' })))))
  }
  // The Desktop prompts for new installers itself; the Hub only announces what it downloaded.
  if (update.phase !== 'ready' || dismissed === update.version) return null
  return h('section', { className: 'dshp-notice', role: 'status', 'aria-label': '更新已就绪' },
    h('div', null,
      h('h2', { className: 'dshp-notice-title' }, `Vora Agent ${update.version} 已就绪`),
      h('p', { className: 'dshp-notice-text' }, '重启后生效，正在进行的对话会保留。')),
    h('div', { className: 'dshp-notice-actions' },
      h('button', { type: 'button', className: 'dshp-btn dshp-btn-sm dshp-btn-quiet', onClick: () => setDismissed(update.version) }, '稍后'),
      h(UpdateAction, { action: 'relaunch' })))
}
