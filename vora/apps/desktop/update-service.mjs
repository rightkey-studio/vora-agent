/**
 * When the desktop checks, downloads and installs whole-app updates, and the one update state the window shows.
 * Rules: vora/docs/Knowledge/development/independent-client-updates.md#用户体验.
 */
import { compareVersions } from './update-manifest.mjs'
import { releasePage } from './updater.mjs'

export const FIRST_CHECK_DELAY_MS = 10_000
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000
/** How often a restart held back by running work looks again, to drop the note once the work is done. */
export const DEFERRED_RECHECK_MS = 5_000
const PROGRESS_EMIT_MS = 250

/**
 * The window's view of an updater state.
 * `blocking` holds the window behind the update page: the last launch already knew this version is below
 * `minimumVersion`, and the feed was reachable this time (an offline launch still opens).
 * @param {ReturnType<ReturnType<typeof import('./updater.mjs').createDesktopUpdater>['snapshot']>} state
 * @param {{ deferred: boolean, startupRequired: boolean }} flags
 * @returns {{
 *   phase: 'idle' | 'checking' | 'latest' | 'downloading' | 'ready' | 'manual' | 'error' | 'installing',
 *   current: string, version: string | null, required: boolean, blocking: boolean, progress: number,
 *   manualReason: string | null, deferred: boolean, error: string | null,
 * }}
 */
export function updateView(state, { deferred, startupRequired }) {
  const phase = (() => {
    switch (state.phase) {
      case 'idle': return 'idle'
      case 'checking': return 'checking'
      case 'up-to-date': return 'latest'
      case 'available': case 'downloading': return 'downloading'
      case 'verified': case 'deferred': return 'ready'
      case 'manual-required': return 'manual'
      case 'applying': case 'applied': return 'installing'
      case 'error': return state.errorCode === 'DOWNLOAD_ABORTED' ? 'downloading' : 'error'
      case 'rolled-back': return 'error'
      default: return 'idle'
    }
  })()
  const offline = state.phase === 'error' && state.errorCode === 'CHECK_FAILED'
  return {
    phase,
    current: state.currentVersion,
    version: state.availableVersion,
    required: state.required,
    blocking: startupRequired && state.required && !offline,
    progress: phase === 'downloading' && state.total > 0 ? Math.min(99, Math.floor(state.received / state.total * 100)) : 0,
    manualReason: phase === 'manual' ? state.manualReason : null,
    deferred: phase === 'ready' && deferred,
    error: phase === 'error' ? state.errorCode : null,
  }
}

/**
 * @param {{
 *   updater: ReturnType<typeof import('./updater.mjs').createDesktopUpdater>,
 *   busy: () => Promise<boolean>,
 *   quit: () => Promise<void> | void,
 *   openExternal: (url: string) => Promise<void>,
 *   emit: (view: ReturnType<typeof updateView>) => void,
 *   timers?: { setTimeout: typeof setTimeout, clearTimeout: typeof clearTimeout, setInterval: typeof setInterval, clearInterval: typeof clearInterval },
 * }} options `busy` reports running tasks, approvals or other work that a restart would cut off; `quit` exits
 *   the app once the swap has been handed off.
 */
export function createUpdateService({ updater, busy, quit, openExternal, emit, timers = globalThis }) {
  const startupRequired = updater.snapshot().required
  let download = null
  let cycle = null
  let deferred = false
  let installing = false
  let firstCheck, interval, deferredTimer, emitTimer
  let lastEmit = 0

  const view = () => updateView(updater.snapshot(), { deferred, startupRequired })

  function publish() {
    timers.clearTimeout(emitTimer)
    emitTimer = undefined
    lastEmit = Date.now()
    emit(view())
  }

  /**
   * Updater state changed; download progress is sent at most every quarter second.
   * @param {{ phase: string }} state The updater's new state, as its `onChange` passes it.
   */
  function changed(state) {
    if (state.phase !== 'downloading') return publish()
    if (emitTimer) return
    const wait = PROGRESS_EMIT_MS - (Date.now() - lastEmit)
    if (wait <= 0) return publish()
    emitTimer = timers.setTimeout(publish, wait)
  }

  function startDownload(version) {
    const controller = new AbortController()
    const promise = updater.downloadUpdate({ signal: controller.signal })
      .catch(error => console.error('desktop: update download failed', error))
      .finally(() => { if (download?.controller === controller) download = null })
    download = { version, controller, promise }
  }

  /**
   * Check the feed and download what it offers. During a download only a newer version interrupts it.
   * @returns {Promise<ReturnType<typeof updateView>>}
   */
  function check() {
    cycle ??= (async () => {
      if (installing) return
      if (download) {
        let feed
        try { feed = await updater.readFeed() }
        catch { return }
        if (compareVersions(feed.version, download.version) <= 0) return
        download.controller.abort()
        await download.promise
      }
      const result = await updater.checkForUpdates()
      if (result.phase === 'available') startDownload(result.availableVersion)
    })().catch(error => console.error('desktop: update check failed', error)).finally(() => { cycle = null })
    return cycle.then(view)
  }

  function watchDeferred() {
    timers.clearInterval(deferredTimer)
    deferredTimer = timers.setInterval(async () => {
      if (await busy().catch(() => false)) return
      timers.clearInterval(deferredTimer)
      deferred = false
      publish()
    }, DEFERRED_RECHECK_MS)
  }

  /**
   * Restart into the downloaded version, unless work is running; then it waits for the user to try again.
   * @returns {Promise<ReturnType<typeof updateView>>}
   */
  async function install() {
    const phase = updater.snapshot().phase
    if (installing || (phase !== 'verified' && phase !== 'deferred')) return view()
    if (await busy()) {
      deferred = true
      watchDeferred()
      publish()
      return view()
    }
    installing = true
    deferred = false
    const result = await updater.installUpdate()
    if (result.ok) {
      publish()
      await quit()
      return view()
    }
    installing = false
    if (result.status === 'deferred') {
      deferred = true
      watchDeferred()
    }
    publish()
    return view()
  }

  /**
   * Install a version an earlier run downloaded, before the window opens.
   * @returns {Promise<boolean>} True when the swap was handed off and the app must exit now.
   */
  async function installPending() {
    if (!updater.pendingInstall()) return false
    installing = true
    const result = await updater.installUpdate()
    installing = result.ok
    return result.ok
  }

  /** Open the release page for the installer the user downloads by hand. */
  async function openInstaller() {
    const { manualUrl, availableVersion } = updater.snapshot()
    const url = manualUrl ?? (availableVersion ? releasePage(availableVersion) : null)
    if (!url) return false
    await openExternal(url)
    return true
  }

  function start() {
    firstCheck = timers.setTimeout(check, startupRequired ? 0 : FIRST_CHECK_DELAY_MS)
    interval = timers.setInterval(check, CHECK_INTERVAL_MS)
  }

  function dispose() {
    timers.clearTimeout(firstCheck)
    timers.clearInterval(interval)
    timers.clearInterval(deferredTimer)
    timers.clearTimeout(emitTimer)
    download?.controller.abort()
  }

  return { view, changed, check, install, installPending, openInstaller, start, dispose }
}
