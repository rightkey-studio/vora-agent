/**
 * When the desktop checks, downloads and installs whole-app updates, and the one update state the window shows.
 * Rules: vora/docs/Knowledge/development/independent-client-updates.md#用户体验.
 */
import { compareVersions } from './update-manifest.mjs'
import { releasePage } from './updater.mjs'

/** Where the window loads the offered version's highlight clip from. */
export const UPDATE_MEDIA_PATH = '/update/highlight'
export const FIRST_CHECK_DELAY_MS = 10_000
export const CHECK_INTERVAL_MS = 60 * 60 * 1000
/** Coming back to the app or waking the computer checks again once this much time has passed since the last answer. */
export const NUDGE_INTERVAL_MS = 30 * 60 * 1000
/** The same after a check that could not reach the feed. */
export const NUDGE_RETRY_MS = 60 * 1000
/** Waits before an interrupted download continues by itself; afterwards the next check picks it up. */
export const DOWNLOAD_RETRY_DELAYS_MS = Object.freeze([30_000, 2 * 60_000, 10 * 60_000])
/** How often a restart held back by running work looks again, to drop the note once the work is done. */
export const DEFERRED_RECHECK_MS = 5_000
const PROGRESS_EMIT_MS = 250
/** Updater phases with a staged version that a restart can install; `rolled-back` is one whose last try failed. */
const INSTALLABLE = new Set(['verified', 'deferred', 'rolled-back'])

/**
 * The window's view of an updater state.
 * `blocking` holds the window behind the update page: the last launch already knew this version is below
 * `minimumVersion`, and the feed was reachable this time (an offline launch still opens).
 * @param {ReturnType<ReturnType<typeof import('./updater.mjs').createDesktopUpdater>['snapshot']>} state
 * @param {{ deferred: boolean, startupRequired: boolean }} flags
 * @returns {{
 *   phase: 'idle' | 'checking' | 'latest' | 'downloading' | 'ready' | 'manual' | 'error' | 'installing',
 *   current: string, version: string | null, required: boolean, blocking: boolean, progress: number,
 *   manualReason: string | null, deferred: boolean, failed: boolean, error: string | null, changes: object[], media: string | null,
 * }} `failed` says the last restart did not install the version that is ready. `changes` are the changelog entries
 *   newer than the running version, newest first; `media` is the MIME type of the new version's highlight clip,
 *   served at UPDATE_MEDIA_PATH.
 */
export function updateView(state, { deferred, startupRequired }) {
  const phase = (() => {
    switch (state.phase) {
      case 'idle': return 'idle'
      case 'checking': return 'checking'
      case 'up-to-date': return 'latest'
      case 'available': case 'downloading': return 'downloading'
      case 'verified': case 'deferred': case 'rolled-back': return 'ready'
      case 'manual-required': return 'manual'
      case 'applying': case 'applied': return 'installing'
      case 'error': return state.errorCode === 'DOWNLOAD_ABORTED' ? 'downloading' : 'error'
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
    failed: state.phase === 'rolled-back' || (phase === 'ready' && state.journal?.state === 'install-failed'
      && state.journal.version === state.availableVersion),
    error: phase === 'error' ? state.errorCode : null,
    changes: state.changes,
    media: state.media?.type ?? null,
  }
}

/**
 * @param {{
 *   updater: ReturnType<typeof import('./updater.mjs').createDesktopUpdater>,
 *   busy: () => Promise<boolean>,
 *   quit: () => Promise<void> | void,
 *   openExternal: (url: string) => Promise<void>,
 *   emit: (view: ReturnType<typeof updateView>) => void,
 *   now?: () => number,
 *   timers?: { setTimeout: typeof setTimeout, clearTimeout: typeof clearTimeout, setInterval: typeof setInterval, clearInterval: typeof clearInterval },
 * }} options `busy` reports running tasks, approvals or other work that a restart would cut off; `quit` exits
 *   the app once the swap has been handed off.
 */
export function createUpdateService({ updater, busy, quit, openExternal, emit, now = Date.now, timers = globalThis }) {
  const startupRequired = updater.snapshot().required
  let download = null
  let cycle = null
  let deferred = false
  let installing = false
  let firstCheck, interval, deferredTimer, emitTimer, retryTimer
  let lastEmit = 0
  let started = false
  let retries = 0
  let checkedAt = 0
  let reached = false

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
      .finally(() => {
        if (download?.controller !== controller) return
        download = null
        const { phase, errorCode } = updater.snapshot()
        if (phase === 'verified') retries = 0
        else if (errorCode === 'DOWNLOAD_INTERRUPTED' && retries < DOWNLOAD_RETRY_DELAYS_MS.length) {
          retryTimer = timers.setTimeout(check, DOWNLOAD_RETRY_DELAYS_MS[retries++])
        }
      })
    download = { version, controller, promise }
  }

  /** The feed's answer while a version is downloading or on offer, without disturbing what the window shows. */
  async function peek() {
    checkedAt = now()
    reached = false
    const feed = await updater.readFeed()
    reached = true
    return feed
  }

  /**
   * Check the feed and download what it offers. During a download only a newer version interrupts it, and a version
   * already on offer stays on screen until the feed names another one.
   * @returns {Promise<ReturnType<typeof updateView>>}
   */
  function check() {
    cycle ??= (async () => {
      if (installing) return
      timers.clearTimeout(retryTimer)
      const { phase, availableVersion } = updater.snapshot()
      const offered = INSTALLABLE.has(phase) || phase === 'manual-required'
      if (download || offered) {
        let feed
        try { feed = await peek() }
        catch (error) {
          console.warn('desktop: update feed not read', error)
          return
        }
        if (installing || feed.version === (download?.version ?? availableVersion)) return
        if (download) {
          if (compareVersions(feed.version, download.version) < 0) return
          download.controller.abort()
          await download.promise
        }
      }
      checkedAt = now()
      const result = await updater.checkForUpdates()
      reached = result.errorCode !== 'CHECK_FAILED'
      if (result.phase === 'available') startDownload(result.availableVersion)
    })().catch(error => console.error('desktop: update check failed', error)).finally(() => { cycle = null })
    return cycle.then(view)
  }

  /** The app came to the front or the computer woke up: check now unless the last answer is recent. */
  function nudge() {
    if (!started || now() - checkedAt < (reached ? NUDGE_INTERVAL_MS : NUDGE_RETRY_MS)) return
    void check()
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
    const offered = updater.snapshot()
    if (installing || !INSTALLABLE.has(offered.phase)) return view()
    const running = await busy()
    const current = updater.snapshot()
    if (installing || !INSTALLABLE.has(current.phase) || current.availableVersion !== offered.availableVersion) return view()
    if (running) {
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
    } else if (result.status === 'error') void check() // The staged file was damaged and is gone: download it again.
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

  /** @returns {{ path: string, type: string } | null} The offered version's highlight clip on disk. */
  const media = () => updater.snapshot().media

  function start() {
    started = true
    checkedAt = now()
    reached = true
    firstCheck = timers.setTimeout(check, startupRequired ? 0 : FIRST_CHECK_DELAY_MS)
    interval = timers.setInterval(check, CHECK_INTERVAL_MS)
  }

  function dispose() {
    started = false
    timers.clearTimeout(retryTimer)
    timers.clearTimeout(firstCheck)
    timers.clearInterval(interval)
    timers.clearInterval(deferredTimer)
    timers.clearTimeout(emitTimer)
    download?.controller.abort()
  }

  return { view, changed, check, nudge, install, installPending, openInstaller, media, start, dispose }
}
