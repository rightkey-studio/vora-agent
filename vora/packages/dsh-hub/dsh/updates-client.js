// Vora Agent's updates in the browser (vora/docs/dsh-plugin/updates.md):
// - the 更新公告 dialog: one version's summary and its topics (emoji and title, @authors, detail), with a version
//   switcher; it opens once after the running version moved past the last one shown;
// - the update card above the account seat: a new version and the one step it needs;
// - Settings › 更新日志: the running version and every entry.
// The changelog comes from the Host route /dsh-plugins/hub/updates (./updates.js); updates from the Desktop
// bridge (dshDesktop.updates), whose own indicator Vora Agent does not show. Plugins ship only inside the app.
import { createElement as h, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Dialog, DropdownMenu, Tooltip } from 'radix-ui'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowDown01Icon, Cancel01Icon } from '@hugeicons/core-free-icons'

const ROUTE = '/dsh-plugins/hub/updates'
// The login stage of dsh-vora covers the whole window; a modal opened under it would take its pointer and focus.
// Its contract: the first-frame cover carries this id, and the live stage marks <html> while it is on screen.
const GATE_BOOT_ID = 'vora-gate-boot'
const GATE_OPEN_ATTRIBUTE = 'data-vora-gate'
// dsh-vora's account seat leaves this empty box above itself for the update card (DESIGN.md §7.1).
const CARD_ANCHOR = '[data-vora-account-above]'
// A dismissed card stays away for that version only.
const DISMISSED_KEY = 'vora-agent.update-card.dismissed'

export const UPDATES_CSS = [
  // One entry: the version and date, the summary, then each topic.
  '.dshp-log{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}',
  '.dshp-log-entry{display:flex;flex-direction:column;padding:16px 0}',
  '.dshp-log-entry+.dshp-log-entry{border-top:1px solid color-mix(in srgb,var(--dshp-border) 72%,transparent)}',
  '.dshp-log-meta{display:flex;align-items:center;gap:10px;font-size:12px;line-height:18px;color:var(--dshp-text-3)}',
  '.dshp-log-version{display:inline-flex;align-items:center;height:22px;padding:0 10px;border-radius:var(--dshp-radius-pill);background:var(--dshp-hover);color:var(--dshp-text-2);font-weight:500;font-variant-numeric:tabular-nums}',
  '.dshp-log-summary{margin:10px 0 0;font-size:13px;line-height:20px;color:var(--dshp-text-2);overflow-wrap:anywhere}',
  '.dshp-log-topic{display:flex;flex-direction:column;gap:4px;margin-top:16px}',
  '.dshp-log-topic-head{display:flex;align-items:baseline;justify-content:space-between;gap:16px;min-width:0}',
  '.dshp-log-title{display:flex;align-items:baseline;gap:6px;min-width:0;margin:0;font-size:14px;font-weight:600;line-height:22px;color:var(--dshp-text);overflow-wrap:anywhere}',
  '.dshp-log-emoji{flex:none;font-weight:400}',
  '.dshp-log-authors{flex:none;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;line-height:18px;color:var(--dshp-text-3)}',
  '.dshp-log-body{display:flex;flex-direction:column;gap:4px;font-size:13px;line-height:20px;color:var(--dshp-text-2);overflow-wrap:anywhere}',
  '.dshp-log-body p{margin:0}.dshp-log-body ul{margin:0;padding-left:18px;list-style:disc}.dshp-log-body li::marker{color:var(--dshp-text-3)}.dshp-log-body li+li{margin-top:4px}',
  // The 更新公告 dialog.
  '.dshp-whatsnew-scrim{position:fixed;inset:0;z-index:2147482000;background:var(--vora-scrim,var(--dsw-alias-bg-mask-1,rgba(0,0,0,.4)));-webkit-backdrop-filter:var(--vora-scrim-filter,none);backdrop-filter:var(--vora-scrim-filter,none)}',
  '.dshp-whatsnew{position:fixed;left:50%;top:50%;z-index:2147482001;box-sizing:border-box;display:flex;flex-direction:column;width:min(560px,calc(100vw - 32px));max-height:min(680px,calc(100vh - 32px));transform:translate(-50%,-50%);border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1,rgba(127,127,127,.22)));border-radius:var(--vora-radius-composer,16px);background:var(--vora-elevate,var(--dsw-alias-bg-layer-1,#fff));color:var(--dshp-text);box-shadow:var(--dshp-shadow-menu)}',
  '.dshp-whatsnew-head{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid var(--dshp-border)}',
  '.dshp-whatsnew-title{grid-column:2;margin:0;font-size:15px;font-weight:600;line-height:22px}',
  '.dshp-whatsnew-head>:last-child{justify-self:end}',
  '.dshp-whatsnew .dshp-log{flex:1;min-height:0;overflow-y:auto;padding:4px 24px;scrollbar-width:none}.dshp-whatsnew .dshp-log::-webkit-scrollbar{display:none}',
  '.dshp-whatsnew-foot{display:flex;justify-content:center;gap:8px;padding:12px 16px 14px;border-top:1px solid var(--dshp-border)}',
  '.dshp-version-trigger{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 8px 0 10px;border:1px solid var(--dshp-border);border-radius:var(--dshp-radius-pill);background:transparent;color:var(--dshp-text-2);font:inherit;font-size:12px;font-variant-numeric:tabular-nums;cursor:pointer;transition:background-color var(--dshp-motion-fast)}',
  '.dshp-version-trigger[data-static]{padding:0 10px;cursor:default}',
  '.dshp-version-trigger:not([data-static]):hover,.dshp-version-trigger[data-state=open]{background:var(--dshp-hover);color:var(--dshp-text)}.dshp-version-trigger:focus{outline:none}',
  '.dshp-version-menu{z-index:2147482002;box-sizing:border-box;min-width:120px;max-height:min(320px,var(--radix-dropdown-menu-content-available-height));overflow-y:auto;padding:4px;border-radius:var(--dshp-radius-card);background:var(--dshp-float-surface);-webkit-backdrop-filter:var(--dshp-float-filter);backdrop-filter:var(--dshp-float-filter);color:var(--dshp-text);box-shadow:var(--dshp-shadow-menu);scrollbar-width:none}',
  '.dshp-version-item{display:flex;align-items:center;height:30px;padding:0 10px;border-radius:var(--dshp-radius-inner);font-size:13px;font-variant-numeric:tabular-nums;cursor:pointer;outline:none;user-select:none}',
  '.dshp-version-item[data-highlighted]{background:var(--dshp-hover)}.dshp-version-item[data-state=checked]{font-weight:600}',
  '.dshp-whatsnew-scrim[data-state=open]{animation:dshp-fade-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}.dshp-whatsnew-scrim[data-state=closed]{animation:dshp-fade-out 130ms cubic-bezier(.4,0,1,1) forwards}',
  '.dshp-whatsnew[data-state=open]{animation:dshp-dialog-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}.dshp-whatsnew[data-state=closed]{animation:dshp-dialog-out 130ms cubic-bezier(.4,0,1,1) forwards}',
  '@keyframes dshp-fade-in{from{opacity:0}}@keyframes dshp-fade-out{to{opacity:0}}',
  '@keyframes dshp-dialog-in{from{opacity:0;transform:translate(-50%,calc(-50% + 8px))}}@keyframes dshp-dialog-out{to{opacity:0;transform:translate(-50%,-50%) scale(.95)}}',
  '@media (prefers-reduced-motion:reduce){.dshp-whatsnew[data-state=open]{animation:dshp-fade-in 150ms linear}.dshp-whatsnew[data-state=closed]{animation:dshp-fade-out 130ms linear forwards}}',
  '.dshp-notice-text{margin:6px 0 0;font-size:13px;line-height:20px;color:var(--dshp-text-2)}',
  '.dshp-whatsnew-plain{padding:20px 20px 0}',
  // Settings › 更新日志.
  '.dshp-update{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:32px}',
  '.dshp-update-state{display:flex;align-items:baseline;gap:8px;min-width:0;font-size:13px;color:var(--dshp-text-2)}',
  '.dshp-update-state strong{flex:none;font-size:15px;font-weight:600;color:var(--dshp-text);font-variant-numeric:tabular-nums}',
  '.dshp-update-state span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dshp-update-state span[data-tone=warn]{color:var(--dshp-warn)}',
  '.dshp-update-actions{display:flex;flex:none;gap:8px}',
  // The update card: a floating card in the box above the account seat; the seat keeps its full width.
  '.dshp-update-card{box-sizing:border-box;display:flex;flex-direction:column;gap:4px;width:100%;padding:10px 12px 12px;border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1,rgba(127,127,127,.22)));border-radius:var(--dshp-radius-card);background:var(--dshp-float-surface);-webkit-backdrop-filter:var(--dshp-float-filter);backdrop-filter:var(--dshp-float-filter);color:var(--dshp-text);box-shadow:var(--dshp-shadow-menu);transform-origin:bottom center;animation:dshp-card-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}',
  '.dshp-update-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;line-height:18px;color:var(--dshp-text-3);font-variant-numeric:tabular-nums}',
  '.dshp-update-card-close{display:inline-grid;place-items:center;flex:none;width:22px;height:22px;margin:-2px -4px -2px 0;padding:0;border:0;border-radius:var(--dshp-radius-sm);background:transparent;color:var(--dshp-text-3);cursor:pointer;transition:background-color var(--dshp-motion-fast),color var(--dshp-motion-fast)}',
  '.dshp-update-card-close:hover{background:var(--dshp-hover);color:var(--dshp-text)}.dshp-update-card-close:focus{outline:none}',
  '.dshp-update-card-title{margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:600;line-height:20px}',
  '.dshp-update-card-note{margin:0;font-size:12px;line-height:18px;color:var(--dshp-warn)}',
  '.dshp-update-card-actions{display:grid;grid-auto-columns:minmax(0,1fr);grid-auto-flow:column;gap:6px;margin-top:6px}',
  '.dshp-update-card-actions .dshp-btn{width:100%;min-width:0}',
  '.dshp-update-card-bar{height:3px;margin-top:8px;overflow:hidden;border-radius:var(--dshp-radius-pill);background:var(--dshp-hover)}',
  '.dshp-update-card-bar>span{display:block;height:100%;border-radius:inherit;background:var(--dshp-accent);transition:width var(--dshp-motion-base) var(--dshp-ease-move)}',
  '@keyframes dshp-card-in{from{opacity:0;transform:translateY(6px) scale(.98)}}',
  '@media (prefers-reduced-motion:reduce){.dshp-update-card{animation:dshp-fade-in 150ms linear}}',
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

/** Negative when `a` is the older `x.y.z`; anything unparsable sorts first. */
export function compareVersions(a, b) {
  const parse = value => (/^\d+\.\d+\.\d+$/.test(value ?? '') ? value.split('.').map(Number) : [-1, -1, -1])
  const left = parse(a)
  const right = parse(b)
  for (let index = 0; index < 3; index++) if (left[index] !== right[index]) return left[index] - right[index]
  return 0
}

// The Desktop's own bridge; absent outside the Desktop.
const desktop = () => globalThis.dshDesktop
const openInstallerUpdate = () => desktop()?.updates?.open?.()
const installerBridge = () => (desktop()?.protocolVersion === 1 ? desktop().updates : undefined)

/** The Host's version and changelog summary. */
function useUpdates() {
  const [state, setState] = useState({ summary: null, error: '' })
  useEffect(() => {
    let live = true
    loadUpdates().then(summary => { if (live) setState({ summary, error: '' }) }, error => { if (live) setState(now => ({ ...now, error: error.message })) })
    return () => { live = false }
  }, [])
  return state
}

/** The Desktop's installer update, as its bridge presents it: `{ phase, version?, percent?, failure? }`. */
function useInstallerUpdate() {
  const [state, setState] = useState(null)
  useEffect(() => {
    const bridge = installerBridge()
    if (bridge === undefined) return undefined
    let live = true
    bridge.status().then(value => { if (live) setState(value) }, error => console.error('[dsh-hub] installer update:', error))
    const stop = bridge.subscribe(value => { if (live) setState(value) })
    return () => { live = false; stop() }
  }, [])
  return state
}

/**
 * The update card's content, or null: a newer version from the Desktop than the running one.
 * @returns {{ version: string, action?: string, progress?: number, note?: string } | null}
 */
export function updateCard(summary, installer) {
  const current = summary?.current
  const version = installer?.version
  if (!version || !current || compareVersions(version, current) <= 0) return null
  const base = { version }
  switch (installer.phase) {
    case 'available': return { ...base, action: 'installer' }
    case 'downloading': case 'verifying': return { ...base, progress: Math.max(0, Math.min(100, Math.round(installer.percent ?? 0))) }
    case 'ready': return { ...base, action: 'install' }
    case 'installing': return { ...base, progress: 100 }
    case 'error': return { ...base, action: 'retry', note: '更新没有完成' }
    default: return null
  }
}

// Labels are standard actions of at most four characters (U-165).
const ACTIONS = {
  installer: { label: '下载安装包', variant: 'primary', run: openInstallerUpdate },
  install: { label: '安装更新', variant: 'primary', run: openInstallerUpdate },
  retry: { label: '重试', variant: 'primary', run: openInstallerUpdate },
}

function UpdateAction({ action }) {
  const { label, variant, run } = ACTIONS[action]
  return h('button', { type: 'button', className: `dshp-btn dshp-btn-sm dshp-btn-${variant}`, onClick: () => { void run() } }, label)
}

// An entry's text: bullets written as「- 」lines, and in the earlier format also paragraphs.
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

const longDate = date => {
  const [year, month, day] = date.split('-').map(Number)
  return `${year}年${month}月${day}日`
}

function Topic({ emoji, title, authors, children }) {
  return h('div', { className: 'dshp-log-topic' },
    h('div', { className: 'dshp-log-topic-head' },
      h('h4', { className: 'dshp-log-title' }, emoji ? h('span', { className: 'dshp-log-emoji', 'aria-hidden': true }, emoji) : null, h('span', null, title)),
      authors?.length ? h('span', { className: 'dshp-log-authors' }, authors.map(name => '@' + name).join(' · ')) : null),
    children)
}

function Entry({ entry }) {
  return h('li', { className: 'dshp-log-entry' },
    h('div', { className: 'dshp-log-meta' },
      h('span', { className: 'dshp-log-version' }, entry.version),
      h('time', { dateTime: entry.date }, longDate(entry.date))),
    entry.format === 2
      ? [h('p', { key: 'summary', className: 'dshp-log-summary' }, entry.summary),
          ...entry.sections.map((section, index) => h(Topic, { key: index, ...section },
            h(Body, { text: section.detail })))]
      : h(Topic, { title: entry.title }, h(Body, { text: entry.body })))
}

export function ChangelogList({ entries }) {
  return h('ul', { className: 'dshp-log' }, entries.map(entry => h(Entry, { key: entry.version, entry })))
}

function VersionMenu({ entries, version, onChange }) {
  if (entries.length < 2) return h('span', { className: 'dshp-version-trigger', 'data-static': '' }, version)
  return h(DropdownMenu.Root, { modal: false },
    h(DropdownMenu.Trigger, { className: 'dshp-version-trigger', 'aria-label': '选择版本' }, version,
      h(HugeiconsIcon, { icon: ArrowDown01Icon, size: 12, strokeWidth: 1.5, 'aria-hidden': true })),
    h(DropdownMenu.Portal, null,
      h(DropdownMenu.Content, { className: 'dshp-version-menu', align: 'end', sideOffset: 6, collisionPadding: 12 },
        h(DropdownMenu.RadioGroup, { value: version, onValueChange: onChange },
          entries.map(entry => h(DropdownMenu.RadioItem, { key: entry.version, value: entry.version, className: 'dshp-version-item' }, entry.version))))))
}

/**
 * 更新公告: one version at a time, switched in the corner; `actions` fill the footer.
 * @param {{ entries: object[], initial: string, onClose: () => void, actions: unknown }} props
 */
function Announcement({ entries, initial, onClose, actions }) {
  const [version, setVersion] = useState(initial)
  const entry = entries.find(item => item.version === version) ?? entries[0]
  return h(Dialog.Root, { open: true, onOpenChange: open => { if (!open) onClose() } },
    h(Dialog.Portal, null,
      h(Dialog.Overlay, { className: 'dshp-whatsnew-scrim' }),
      h(Dialog.Content, { className: 'dshp-whatsnew', 'aria-describedby': undefined, onPointerDownOutside: event => event.preventDefault(), onOpenAutoFocus: event => event.preventDefault() },
        h('div', { className: 'dshp-whatsnew-head' },
          h(Dialog.Title, { className: 'dshp-whatsnew-title' }, '更新公告'),
          h(VersionMenu, { entries, version: entry.version, onChange: setVersion })),
        h(ChangelogList, { entries: [entry] }),
        h('div', { className: 'dshp-whatsnew-foot' }, actions))))
}

/** Settings › 更新日志: the running version and every changelog entry up to it, newest first. */
export function UpdatesSection({ renderSlot }) {
  const { summary, error } = useUpdates()
  return h('div', { className: 'dshp-section' },
    h('h2', { className: 'dshp-heading' }, '更新日志'),
    error ? h('p', { className: 'dshp-alert', role: 'alert' }, error) : null,
    summary ? h('div', { className: 'dshp-update' },
      h('div', { className: 'dshp-update-state' }, '当前版本', h('strong', null, summary.current))) : null,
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

/** The once-per-version 更新公告 after an update; closing it records the running version as shown. */
export function WhatsNew() {
  const [summary, setSummary] = useState(null)
  const [open, setOpen] = useState(true)
  const gateClear = useGateClear()
  useEffect(() => {
    let live = true
    loadUpdates().then(value => { if (live) setSummary(value) }, error => console.error('[dsh-hub] changelog:', error))
    return () => { live = false }
  }, [])
  if (!open || !summary || summary.unseen.length === 0 || !gateClear) return null
  const close = () => {
    setOpen(false)
    markSeen(summary.current).catch(error => console.error('[dsh-hub] changelog seen:', error))
  }
  return h(Announcement, { entries: summary.entries, initial: summary.unseen[0].version, onClose: close,
    actions: h(Dialog.Close, { className: 'dshp-btn dshp-btn-sm dshp-btn-ghost' }, '我知道了') })
}

function useCardAnchor() {
  const [anchor, setAnchor] = useState(() => document.querySelector(CARD_ANCHOR))
  useEffect(() => {
    const find = () => setAnchor(document.querySelector(CARD_ANCHOR))
    const observer = new MutationObserver(find)
    observer.observe(document.body, { childList: true, subtree: true })
    find()
    return () => observer.disconnect()
  }, [])
  return anchor
}

function readDismissed() {
  try { return localStorage.getItem(DISMISSED_KEY) } catch { return null }
}

/** The update card above the account seat. */
export function UpdateNotice() {
  const { summary } = useUpdates()
  const installer = useInstallerUpdate()
  const anchor = useCardAnchor()
  const gateClear = useGateClear()
  const [dismissed, setDismissed] = useState(readDismissed)
  if (!gateClear) return null
  const card = updateCard(summary, installer)
  if (!card || dismissed === card.version) return null
  const dismiss = () => {
    setDismissed(card.version)
    try { localStorage.setItem(DISMISSED_KEY, card.version) } catch (error) { console.error('[dsh-hub] update card:', error) }
  }
  const view = h('section', { className: 'dshp-update-card', role: 'status', 'aria-label': `新版本 ${card.version}` },
    h('div', { className: 'dshp-update-card-head' },
      h('span', null, card.progress === undefined ? `新版本 ${card.version}` : `正在下载 ${card.version} · ${card.progress}%`),
      h(Tooltip.Provider, { delayDuration: 300 },
        h(Tooltip.Root, null,
          h(Tooltip.Trigger, { asChild: true },
            h('button', { type: 'button', className: 'dshp-update-card-close', 'aria-label': '暂不更新', onClick: dismiss },
              h(HugeiconsIcon, { icon: Cancel01Icon, size: 14, strokeWidth: 1.5, 'aria-hidden': true }))),
          h(Tooltip.Portal, null, h(Tooltip.Content, { className: 'dshp-tooltip', side: 'top', sideOffset: 6 }, '暂不更新'))))),
    h('p', { className: 'dshp-update-card-title' }, `Vora Agent ${card.version}`),
    card.note ? h('p', { className: 'dshp-update-card-note' }, card.note) : null,
    card.progress !== undefined
      ? h('div', { className: 'dshp-update-card-bar', role: 'progressbar', 'aria-valuenow': card.progress, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span', { style: { width: `${card.progress}%` } }))
      : h('div', { className: 'dshp-update-card-actions' }, card.action ? h(UpdateAction, { action: card.action }) : null))
  return anchor ? createPortal(view, anchor) : null
}
