/**
 * Whole-app updates as the window shows them: the card above the account seat, the line in Settings › 更新日志,
 * the banner and page for a version below `minimumVersion`, and the 更新公告 the first time a new version opens.
 * The desktop owns checking, downloading and installing (apps/desktop/update-service.mjs); this module reads its
 * `desktop.update` view and sends `desktop/update/*` requests.
 */
import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { ChangelogList, compareVersions, UPDATES_CSS } from 'vora-preferences:changes'
import { SETTINGS_CSS } from 'vora-preferences:controls'
import { version as running } from '../../../release.json'
import { Button, Dialog, Select, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import './updates.css'

// The Hub stylesheets define their colour variables on these classes, so every surface here carries one of them.
const STYLES = SETTINGS_CSS + UPDATES_CSS
const DISMISSED_KEY = 'vora-agent.update-card.dismissed'
const SEEN_KEY = 'vora-agent.whats-new.seen'
// The login stage covers the window; a dialog opened under it would take its pointer and focus (dsh-vora contract.js).
const GATE_BOOT_ID = 'vora-gate-boot'
const GATE_OPEN_ATTRIBUTE = 'data-vora-gate'

const labels = {
  zh: {
    newVersion: version => `新版本 ${version}`,
    ready: '新版本已就绪',
    published: '新版本已发布',
    failed: '自动更新失败',
    restart: '重启更新',
    installer: '下载安装包',
    check: '检查更新',
    retry: '重试',
    later: '暂不更新',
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
    actionFailed: '操作失败，请重试。',
  },
  en: {
    newVersion: version => `Version ${version}`,
    ready: 'Update ready',
    published: 'New version available',
    failed: 'Automatic update failed',
    restart: 'Restart',
    installer: 'Download',
    check: 'Check',
    retry: 'Retry',
    later: 'Not now',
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
    actionFailed: 'Something went wrong. Please try again.',
  },
}

let view = null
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

function writeStorage(key, value) {
  try { localStorage.setItem(key, value) } catch (error) { console.error('[updates] storage:', error) }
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
  if (!kind) return null
  const label = kind === 'install' ? t.restart : kind === 'installer' ? t.installer : update.phase === 'error' ? t.retry : t.check
  return <Button size="sm" variant={kind === 'check' && update.phase !== 'error' ? 'secondary' : variant}
    onClick={() => run(kind, () => notify?.(t.actionFailed))}>{label}</Button>
}

/** The card above the account seat: a downloaded version, or one this copy cannot install by itself. */
export function UpdateCard({ lang, collapsed, notify }) {
  const t = labels[lang]
  const update = useUpdate()
  const [dismissed, setDismissed] = useState(() => readStorage(DISMISSED_KEY))
  if (collapsed || !update || update.required || !update.version || dismissed === update.version) return null
  if (update.phase !== 'ready' && update.phase !== 'manual') return null
  const failed = update.manualReason === 'install-failed'
  const note = update.deferred ? t.deferred : t.reasons[update.manualReason]
  const dismiss = () => {
    setDismissed(update.version)
    writeStorage(DISMISSED_KEY, update.version)
  }
  return <section className="update-card dshp-update-card" role="status" aria-label={t.newVersion(update.version)}>
    <style>{STYLES}</style>
    <div className="dshp-update-card-head">
      <span>{t.newVersion(update.version)}</span>
      <Tooltip label={t.later}><Button variant="ghost" size="icon" className="update-card-close" aria-label={t.later} onClick={dismiss}>
        <Icon name="close" size={14} absoluteStrokeWidth={false} /></Button></Tooltip>
    </div>
    <p className="dshp-update-card-title">{update.phase === 'ready' ? t.ready : failed ? t.failed : t.published}</p>
    {note && <p className="dshp-update-card-note">{note}</p>}
    <div className="dshp-update-card-actions"><ActionButton {...{ update, t, notify }} /></div>
  </section>
}

function describe(update, t) {
  switch (update.phase) {
    case 'checking': return { text: t.checking }
    case 'latest': return { text: t.latest }
    case 'downloading': return { text: t.downloading(update.version, update.progress) }
    case 'ready': return update.deferred ? { text: t.deferred, tone: 'warn' } : { text: t.downloaded(update.version) }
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
    : update.phase === 'ready' ? (update.deferred ? t.deferred : t.requiredReady(update.version))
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

/**
 * The 更新公告 once after the running version moved past the last one shown; a first install records the version
 * without showing it.
 */
export function WhatsNew({ lang }) {
  const t = labels[lang]
  const gateClear = useGateClear()
  const [entries, setEntries] = useState(null)
  const [version, setVersion] = useState(null)
  useEffect(() => {
    const seen = readStorage(SEEN_KEY)
    if (seen === null) return void writeStorage(SEEN_KEY, running)
    if (compareVersions(seen, running) >= 0) return
    let live = true
    window.vora.request('preferences/changes', {}).then(all => {
      const unseen = all.filter(entry => compareVersions(entry.version, seen) > 0 && compareVersions(entry.version, running) <= 0)
      if (!live) return
      if (!unseen.length) return void writeStorage(SEEN_KEY, running)
      setEntries(unseen)
      setVersion(unseen[0].version)
    }, error => console.error('[updates] changelog:', error))
    return () => { live = false }
  }, [])
  if (!entries || !gateClear) return null
  const close = () => {
    writeStorage(SEEN_KEY, running)
    setEntries(null)
  }
  const entry = entries.find(item => item.version === version) ?? entries[0]
  return <Dialog open onOpenChange={open => { if (!open) close() }} className="update-whats-new" title={t.whatsNew} closeLabel={t.gotIt}
    headerAction={entries.length > 1 ? <Select aria-label={t.version} value={entry.version} onValueChange={setVersion}
      options={entries.map(item => ({ value: item.version, label: item.version }))} /> : null}
    closeButton footer={<Button size="sm" onClick={close}>{t.gotIt}</Button>}>
    <style>{STYLES}</style>
    <div className="dshp-section"><ChangelogList entries={[entry]} /></div>
  </Dialog>
}
