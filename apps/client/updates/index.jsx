/**
 * Whole-app updates as the window shows them: the floating card once a version is ready, the row above the account
 * seat after 稍后, the line in Settings › 更新日志, the banner and page for a version below `minimumVersion`, and the 更新公告 the first time a new version opens.
 * The desktop owns checking, downloading and installing (apps/desktop/update-service.mjs); this module reads its
 * `desktop.update` view and sends `desktop/update/*` requests.
 */
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ChangelogList, compareVersions, UPDATES_CSS } from '../preferences/changes.js'
import { SETTINGS_CSS } from '../preferences/controls.js'
import { version as running } from '../../../release.json'
import { Button, Dialog, Select } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { useGateClear } from '../gate.mjs'
import { tour } from '../tour/state.mjs'
import { SEEN_KEY, guide } from '../whats-new/state.mjs'
import './updates.css'

// The Hub stylesheets define their colour variables on these classes, so every surface here carries one of them.
const STYLES = SETTINGS_CSS + UPDATES_CSS
const MEDIA_URL = '/update/highlight'
const DISMISSED_KEY = 'vora-agent.update-card.dismissed'

const labels = {
  zh: {
    newVersion: version => `新版本 ${version}`,
    ready: '新版本已就绪',
    published: '新版本已发布',
    failed: '自动更新失败',
    restart: '立即重启',
    log: '更新日志',
    notInstalled: '没有装上，请重试',
    installer: '下载安装包',
    check: '检查更新',
    retry: '重试',
    later: '稍后',
    deferred: '有任务正在进行，完成后再重启',
    reasons: {
      'not-in-applications': '把 Vora Agent 移到「应用程序」文件夹后可自动更新',
      translocated: '把 Vora Agent 移到「应用程序」文件夹后可自动更新',
      'not-writable': '没有权限替换当前应用，需要手动安装',
    },
    checking: '正在检查更新…',
    latest: '已是最新版本',
    downloading: (version, progress) => `正在下载 ${version} · ${progress}%`,
    downloaded: version => `${version} 已下载，重启后生效`,
    needsInstaller: version => `${version} 需要新的安装包`,
    checkFailed: '无法连接更新服务',
    downloadFailed: '下载没有完成',
    installing: '正在重启…',
    unsupported: '当前版本已停止支持，更新后才能继续使用',
    requiredDownloading: (version, progress) => `当前版本已停止支持，正在下载 ${version} · ${progress}%`,
    requiredOffline: '当前版本已停止支持，暂时连不上更新服务',
    requiredTitle: '需要更新 Vora Agent',
    requiredReady: version => `${version} 已下载好，重启后继续使用。`,
    requiredManual: version => `当前版本已停止支持，请下载 ${version} 的安装包，装好后继续使用。`,
    requiredFailed: '下载没有完成，请检查网络后重试。',
    whatsNew: '更新公告',
    version: '选择版本',
    gotIt: '我知道了',
    close: '关闭',
    actionFailed: '操作失败，请重试。',
  },
  en: {
    newVersion: version => `Version ${version}`,
    ready: 'Update ready',
    published: 'New version available',
    failed: 'Automatic update failed',
    restart: 'Restart now',
    log: 'Changelog',
    notInstalled: 'It did not install. Try again.',
    installer: 'Download',
    check: 'Check',
    retry: 'Retry',
    later: 'Later',
    deferred: 'Tasks are running. Restart when they finish.',
    reasons: {
      'not-in-applications': 'Move Vora Agent to Applications to update automatically',
      translocated: 'Move Vora Agent to Applications to update automatically',
      'not-writable': 'No permission to replace this copy. Install it manually.',
    },
    checking: 'Checking for updates…',
    latest: 'Up to date',
    downloading: (version, progress) => `Downloading ${version} · ${progress}%`,
    downloaded: version => `${version} is ready after a restart`,
    needsInstaller: version => `${version} needs a new installer`,
    checkFailed: 'Cannot reach the update service',
    downloadFailed: 'Download did not finish',
    installing: 'Restarting…',
    unsupported: 'This version is no longer supported. Update to keep using Vora Agent.',
    requiredDownloading: (version, progress) => `This version is no longer supported. Downloading ${version} · ${progress}%`,
    requiredOffline: 'This version is no longer supported. The update service cannot be reached.',
    requiredTitle: 'Update Vora Agent',
    requiredReady: version => `${version} is downloaded. Restart to continue.`,
    requiredManual: version => `This version is no longer supported. Install ${version} to continue.`,
    requiredFailed: 'The download did not finish. Check your connection and try again.',
    whatsNew: 'What’s new',
    version: 'Choose version',
    gotIt: 'Got it',
    close: 'Close',
    actionFailed: 'Something went wrong. Please try again.',
  },
}

let view = null
let dismissed = readStorage(DISMISSED_KEY)
let started = false
const listeners = new Set()

function set(next) {
  view = next
  for (const listener of listeners) listener()
}

function start() {
  if (started) return
  started = true
  window.vora.subscribe(event => { if (event.type === 'desktop.update') set(event.update) })
  window.vora.request('desktop/update/status', {}).then(value => { if (view === null) set(value) },
    error => console.error('[updates] status:', error))
}

function subscribe(listener) {
  start()
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** @returns {object | null} The desktop's update view, or null before it answers or outside a packaged desktop. */
export function useUpdate() {
  return useSyncExternalStore(subscribe, () => view)
}

function run(action, notify) {
  return window.vora.request('desktop/update/' + action, {}).then(value => {
    if (value && typeof value === 'object') set(value)
  }, () => notify?.())
}

function readStorage(key) {
  try { return localStorage.getItem(key) } catch { return null }
}

/** Whether the app never ran in this data folder before; read before `WhatsNew` notes this version. */
export const firstRun = readStorage(SEEN_KEY) === null

function writeStorage(key, value) {
  try { localStorage.setItem(key, value) } catch (error) { console.error('[updates] storage:', error) }
}

/** The one action an update view calls for, or null while the desktop is busy with it. */
function action(update) {
  switch (update.phase) {
    case 'ready': return 'install'
    case 'manual': return 'installer'
    case 'error': return 'check'
    case 'latest': case 'idle': return 'check'
    default: return null
  }
}

function ActionButton({ update, t, variant = 'primary', notify }) {
  const kind = action(update)
  if (update.phase === 'installing') return <Button size="sm" variant={variant} busy>{t.restart}</Button>
  if (!kind) return null
  const label = kind === 'install' ? t.restart : kind === 'installer' ? t.installer : update.phase === 'error' ? t.retry : t.check
  return <Button size="sm" variant={kind === 'check' && update.phase !== 'error' ? 'secondary' : variant}
    onClick={() => run(kind, () => notify?.(t.actionFailed))}>{label}</Button>
}

function useDismissed() {
  return useSyncExternalStore(subscribe, () => dismissed)
}

function dismiss(version) {
  dismissed = version
  writeStorage(DISMISSED_KEY, version ?? '')
  for (const listener of listeners) listener()
}

/** Whether an update waits for the user: ready to restart into, or to be installed by hand. */
const offered = update => Boolean(update?.version) && !update.required && ['ready', 'manual', 'installing'].includes(update.phase)

/** Controls at the bottom of the stage that the floating card must not cover. */
const KEEP_CLEAR = '.canvas-area :is(.task-entry, .pc-composer, .orb-ball[data-shown], .content-dock-slot > *)'
const CARD_MARGIN = 20
const CLEAR_GAP = 12

/** Keep the card in the bottom right corner, raised above the composer or button it would otherwise cover. */
function useClearCorner(card) {
  useLayoutEffect(() => {
    const node = card.current
    let frame = 0
    const place = () => {
      frame = 0
      const { left, height } = node.getBoundingClientRect()
      let bottom = CARD_MARGIN
      for (const control of document.querySelectorAll(KEEP_CLEAR)) {
        const box = control.getBoundingClientRect()
        const overlaps = box.width > 0 && box.right > left && box.bottom > window.innerHeight - bottom - height
        if (overlaps) bottom = Math.max(bottom, window.innerHeight - box.top + CLEAR_GAP)
      }
      // A window too low for both keeps the card whole; 稍后 clears the control again.
      node.style.bottom = Math.min(bottom, Math.max(CARD_MARGIN, window.innerHeight - CARD_MARGIN - height)) + 'px'
    }
    const schedule = () => { frame ||= requestAnimationFrame(place) }
    const stage = document.querySelector('.canvas-area')
    const resized = new ResizeObserver(schedule)
    const changed = new MutationObserver(schedule)
    resized.observe(node)
    if (stage) {
      resized.observe(stage)
      changed.observe(stage, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'style', 'data-large', 'data-shown'] })
    }
    // The ball glides to its place.
    stage?.addEventListener('transitionend', schedule)
    window.addEventListener('resize', schedule)
    place()
    return () => {
      cancelAnimationFrame(frame)
      resized.disconnect()
      changed.disconnect()
      stage?.removeEventListener('transitionend', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [])
}

/** The new version's highlight clip: a silent loop, or its first picture when motion is reduced. */
function Highlight({ type }) {
  const [state, setState] = useState('loading')
  if (state === 'failed') return null
  const still = document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches
  const events = { onError: () => setState('failed') }
  return <div className="update-card-media" data-state={state} aria-hidden="true">
    {type.startsWith('video/')
      ? <video src={MEDIA_URL} muted loop playsInline autoPlay={!still} preload="auto" onLoadedData={() => setState('shown')} {...events} />
      : <img src={MEDIA_URL} alt="" onLoad={() => setState('shown')} {...events} />}
  </div>
}

function FloatingCard({ update, t, leaving, onLeft, onLog, notify }) {
  const card = useRef(null)
  useClearCorner(card)
  const [latest] = update.changes
  const failed = update.manualReason === 'install-failed'
  const title = failed ? t.failed : latest?.summary ?? (update.phase === 'manual' ? t.published : t.ready)
  const note = update.deferred ? t.deferred : update.failed ? t.notInstalled : t.reasons[update.manualReason]
  return <section ref={card} className="update-card" role="status" aria-label={t.newVersion(update.version)}
    data-state={leaving ? 'closed' : 'open'} onAnimationEnd={event => { if (leaving && event.target === card.current) onLeft() }}>
    {update.media && <Highlight key={update.version} type={update.media} />}
    <div className="update-card-text">
      <span className="update-card-version">{t.newVersion(update.version)}</span>
      <h2>{title}</h2>
      {latest && !failed && <ul>{latest.sections.slice(0, 3).map(section => <li key={section.title}>
        <span aria-hidden="true">{section.emoji}</span>{section.title}</li>)}</ul>}
      {note && <p className="update-card-note">{note}</p>}
    </div>
    <footer>
      {latest && <Button size="sm" variant="ghost" className="update-card-log" onClick={onLog}>{t.log}</Button>}
      <Button size="sm" disabled={update.phase === 'installing'} onClick={() => dismiss(update.version)}>{t.later}</Button>
      <ActionButton {...{ update, t, notify }} />
    </footer>
  </section>
}

/** The card that floats over the bottom right corner once a new version is ready, or has to be installed by hand. */
export function UpdateCard({ lang, notify }) {
  const t = labels[lang]
  const update = useUpdate()
  const gateClear = useGateClear()
  const later = useDismissed()
  const open = gateClear && offered(update) && later !== update.version
  const [shown, setShown] = useState(null)
  const [log, setLog] = useState(false)
  useEffect(() => { if (open) setShown(update) }, [open, update])
  const current = open ? update : shown
  return <>
    {current && <FloatingCard key={current.version} {...{ t, notify }} update={current} leaving={!open} onLeft={() => setShown(null)}
      onLog={() => { writeStorage(SEEN_KEY, current.version); setLog(true) }} />}
    {log && update?.changes.length > 0 && <Announcement title={t.log} entries={update.changes} t={t} onClose={() => setLog(false)} />}
  </>
}

/** The row above the account seat that brings the card back after 稍后. */
export function UpdateRow({ lang }) {
  const t = labels[lang]
  const update = useUpdate()
  const later = useDismissed()
  if (!offered(update) || later !== update.version) return null
  return <Button variant="ghost" className="update-row" onClick={() => dismiss(null)}>
    <Icon name="refresh" size={16} /><span>{t.newVersion(update.version)}</span></Button>
}

function describe(update, t) {
  switch (update.phase) {
    case 'checking': return { text: t.checking }
    case 'latest': return { text: t.latest }
    case 'downloading': return { text: t.downloading(update.version, update.progress) }
    case 'ready': return update.deferred ? { text: t.deferred, tone: 'warn' } : update.failed ? { text: t.notInstalled, tone: 'warn' } : { text: t.downloaded(update.version) }
    case 'manual': return update.manualReason === 'install-failed' ? { text: t.failed, tone: 'warn' } : { text: t.needsInstaller(update.version) }
    case 'error': return { text: update.error === 'CHECK_FAILED' ? t.checkFailed : t.downloadFailed, tone: 'warn' }
    case 'installing': return { text: t.installing }
    default: return { text: '' }
  }
}

/** Settings › 更新日志: the running version, what the update is doing, and its one action. */
export function UpdateStatus({ lang, label, notify }) {
  const t = labels[lang]
  const update = useUpdate()
  const line = update ? describe(update, t) : null
  return <div className="dshp-update">
    <div className="dshp-update-state" aria-live="polite">{label} <strong>{update?.current ?? running}</strong>
      {line?.text && <span data-tone={line.tone}>{line.text}</span>}</div>
    {update && <div className="dshp-update-actions"><ActionButton {...{ update, t, notify }} /></div>}
  </div>
}

/** The banner across the stage while the running version is below `minimumVersion`; it cannot be closed. */
export function RequiredBanner({ lang, notify }) {
  const t = labels[lang]
  const update = useUpdate()
  if (!update?.required || update.blocking) return null
  const line = update.phase === 'downloading' ? t.requiredDownloading(update.version, update.progress)
    : update.phase === 'error' ? (update.error === 'CHECK_FAILED' ? t.requiredOffline : t.requiredFailed)
    : update.deferred ? t.deferred : t.unsupported
  return <div role="alert" className="update-required">
    <Icon name="alert" size={16} absoluteStrokeWidth={false} /><span>{line}</span>
    <ActionButton {...{ update, t, notify }} />
  </div>
}

/** The page that holds the window when the last launch already knew this version is below `minimumVersion`. */
export function RequiredPage({ lang, notify }) {
  const t = labels[lang]
  const update = useUpdate()
  if (!update?.blocking) return null
  const text = update.phase === 'downloading' ? t.requiredDownloading(update.version, update.progress)
    : update.phase === 'ready' ? (update.deferred ? t.deferred : update.failed ? t.notInstalled : t.requiredReady(update.version))
    : update.phase === 'manual' ? t.requiredManual(update.version)
    : update.phase === 'error' ? t.requiredFailed
    : update.phase === 'installing' ? t.installing : t.checking
  const kind = action(update)
  return <Dialog open dismissible={false} className="update-page" title={t.requiredTitle}
    footer={kind && kind !== 'check' || update.phase === 'error' ? <ActionButton {...{ update, t, notify }} /> : null}>
    <p className="update-page-text" aria-live="polite">{text}</p>
    {update.phase === 'downloading' && <div className="update-page-bar" role="progressbar" aria-valuenow={update.progress}
      aria-valuemin={0} aria-valuemax={100}><span style={{ width: update.progress + '%' }} /></div>}
  </Dialog>
}

/** Changelog entries in a dialog, one version at a time. */
function Announcement({ title, entries, t, footer, onClose }) {
  const [version, setVersion] = useState(entries[0].version)
  const entry = entries.find(item => item.version === version) ?? entries[0]
  return <Dialog open onOpenChange={open => { if (!open) onClose() }} className="update-whats-new" title={title} closeLabel={t.close}
    headerAction={entries.length > 1 ? <Select aria-label={t.version} value={entry.version} onValueChange={setVersion}
      options={entries.map(item => ({ value: item.version, label: item.version }))} /> : null}
    closeButton footer={footer}>
    <style>{STYLES}</style>
    <div className="dshp-section"><ChangelogList entries={[entry]} /></div>
  </Dialog>
}

/**
 * The 更新公告 once after the running version moved past the last one shown; a first install records the version
 * without showing it, and entries already read from the update card are not shown again. A version with a guide of its own
 * (whats-new) has none: the guide shows the same, and leads to the changelog.
 */
export function WhatsNew({ lang }) {
  const t = labels[lang]
  // A release may send everybody through the first-run pages and the tour again; they come first.
  const gateClear = useGateClear(), touring = useSyncExternalStore(tour.subscribe, tour.isAhead)
  const { due: guided, ended } = useSyncExternalStore(guide.subscribe, guide.getSnapshot)
  const [entries, setEntries] = useState(null)
  useEffect(() => {
    if (guided) return
    const seen = readStorage(SEEN_KEY)
    if (seen === null) return void writeStorage(SEEN_KEY, running)
    if (compareVersions(seen, running) >= 0) return
    if (ended) return void writeStorage(SEEN_KEY, running)
    let live = true
    window.vora.request('preferences/changes', {}).then(all => {
      const unseen = all.filter(entry => compareVersions(entry.version, seen) > 0 && compareVersions(entry.version, running) <= 0)
      if (!live) return
      if (!unseen.length) return void writeStorage(SEEN_KEY, running)
      setEntries(unseen)
    }, error => console.error('[updates] changelog:', error))
    return () => { live = false }
  }, [guided])
  if (!entries || !gateClear || touring) return null
  const close = () => {
    writeStorage(SEEN_KEY, running)
    setEntries(null)
  }
  return <Announcement title={t.whatsNew} entries={entries} t={t} onClose={close} footer={<Button size="sm" onClick={close}>{t.gotIt}</Button>} />
}
