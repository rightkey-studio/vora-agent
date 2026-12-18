/** Vora Desktop. The primary main frame owns a single Host supervisor and workspace. */
import { app, BrowserWindow, dialog, ipcMain, protocol, screen, session, shell } from 'electron'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import {
  PRODUCT_APP_ID,
  PRODUCT_FEED_URL_ENV,
  PRODUCT_HOME_DIRECTORY,
  PRODUCT_PLUGIN_STAGING_DIRECTORY,
  PRODUCT_PLUGIN_STAGING_ENV,
  PRODUCT_PROFILE_NAME,
  PRODUCT_SHELL_VERSION_ENV,
  PRODUCT_UPDATE_FEED_OVERRIDE_ENV,
} from '../../independent/brand.mjs'
import { createSupervisor } from '../host/supervisor.mjs'
import { runMigration } from '../../packages/migration/index.mjs'
import { createWorkspace } from '../../packages/runtime-adapter/index.mjs'
import { openSettingsDocument } from './settings-document.mjs'
import { createBridge } from './bridge.mjs'
import { cleanStagedBundles, macAppBundle, macInstallBlocker, markLaunchHealthy, prepareMacInstall, readSwapResult, startMacSwap } from './mac-install.mjs'
import { installMenu, messages } from './menu.mjs'
import { applyStagedPluginUpdate } from './plugin-updates.mjs'
import { bounds, entry, failure, isOpenLink, resource } from './security.mjs'
import { createUpdateService } from './update-service.mjs'
import { createDesktopUpdater, createUpdateLock, resolveFeedUrl } from './updater.mjs'

const testDirectory = process.env.VORA_DESKTOP_TEST
const testMode = testDirectory !== undefined
const independentHomeOverride = !testMode && process.env.VORA_INDEPENDENT_HOME?.trim()
  ? resolve(process.env.VORA_INDEPENDENT_HOME.trim())
  : undefined
const report = { ok: false, phase: 'initializing', checks: [] }
const appRoot = resolve(import.meta.dirname, '../..')
const client = resolve(import.meta.dirname, '../client')
const icon = resolve(import.meta.dirname, '../../icon.png')
const runtime = join(process.resourcesPath, 'runtime')
const appManifest = (() => {
  try { return JSON.parse(readFileSync(join(appRoot, 'package.json'), 'utf8')) }
  catch { return {} }
})()
const shellVersion = typeof appManifest.version === 'string' && /^\d+\.\d+\.\d+$/u.test(appManifest.version)
  ? appManifest.version
  : '0.0.0'
let window, supervisor, workspace, bridge, tray, timeout, updates
const updateLock = createUpdateLock()
let stopping = false
let finished = false
let linkPending = process.argv.some(isOpenLink)

function resolvePaths() {
  if (testMode) {
    if (!isAbsolute(testDirectory)) throw Error('Invalid desktop test directory')
    const root = realpathSync(testDirectory)
    const marker = join(root, '.vora-desktop-test')
    if (!readdirSync(root).length) writeFileSync(marker, 'isolated\n', { flag: 'wx' })
    if (readFileSync(marker, 'utf8') !== 'isolated\n') throw Error('Desktop test requires an isolated directory')
    const home = join(root, 'home')
    const userData = join(root, 'desktop')
    return { root, home, pluginsHome: join(home, 'plugins'), userData, isolateUserData: true }
  }
  if (independentHomeOverride) {
    const home = process.env.DSH_HOME?.trim() ? resolve(process.env.DSH_HOME.trim()) : join(independentHomeOverride, 'home')
    const pluginsHome = process.env.DSH_PLUGINS_HOME?.trim() ? resolve(process.env.DSH_PLUGINS_HOME.trim()) : join(independentHomeOverride, 'plugins')
    const userData = join(independentHomeOverride, 'desktop')
    return { root: independentHomeOverride, home, pluginsHome, userData, isolateUserData: true }
  }
  const home = process.env.DSH_HOME?.trim() ? resolve(process.env.DSH_HOME.trim()) : join(homedir(), PRODUCT_HOME_DIRECTORY)
  const pluginsHome = process.env.DSH_PLUGINS_HOME?.trim() ? resolve(process.env.DSH_PLUGINS_HOME.trim()) : join(homedir(), '.dsh-plugins')
  const userData = app.getPath('userData')
  return { root: home, home, pluginsHome, userData, isolateUserData: false }
}

const { root, home, pluginsHome, userData, isolateUserData } = resolvePaths()
const stateFile = join(userData, 'window.json')
const pluginStagingDir = join(home, PRODUCT_PLUGIN_STAGING_DIRECTORY)
const updateDir = join(userData, 'desktop-updates')
const macApp = process.platform === 'darwin' && app.isPackaged ? macAppBundle(process.execPath) : undefined
const swapFiles = {
  healthPath: join(updateDir, 'healthy.json'),
  resultPath: join(updateDir, 'swap-result.json'),
  logPath: join(updateDir, 'update.log'),
}
const managedProfileDir = join(home, 'profiles', PRODUCT_PROFILE_NAME)
mkdirSync(userData, { recursive: true, mode: 0o700 })
if (isolateUserData) {
  app.setPath('userData', userData)
  app.setPath('sessionData', userData)
}
if (process.platform === 'win32') app.setAppUserModelId(PRODUCT_APP_ID)
app.enableSandbox()
protocol.registerSchemesAsPrivileged([{ scheme: 'vora-ui', privileges: {
  standard: true, secure: true, supportFetchAPI: true, stream: true,
} }])

function saveState() {
  if (!window || window.isDestroyed()) return
  const state = { ...window.getNormalBounds(), maximized: window.isMaximized() }
  writeFileSync(stateFile + '.next', JSON.stringify(state), { mode: 0o600 })
  renameSync(stateFile + '.next', stateFile)
}

function loadState() {
  if (!existsSync(stateFile)) return {}
  try {
    return JSON.parse(readFileSync(stateFile, 'utf8'))
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return {}
  }
}

function send(event) {
  if (!window || window.isDestroyed() || window.webContents.isDestroyed()) return
  if (window.webContents.getURL().split('#')[0] === entry) window.webContents.send('vora:event', event)
}

function show() {
  if (!window || window.isDestroyed()) return
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

function openLink(value) {
  if (!isOpenLink(value)) return false
  if (!window || window.webContents.isLoadingMainFrame()) linkPending = true
  else {
    show()
    send({ type: 'desktop.link', action: 'open' })
  }
  return true
}

function exit(code) {
  finished = true
  clearTimeout(timeout)
  tray?.destroy()
  if (testMode) {
    report.ok = code === 0
    writeFileSync(join(root, 'desktop.json'), JSON.stringify(report, null, 2) + '\n')
  }
  app.exit(code)
}

async function shutdown(code) {
  if (finished || stopping) return
  stopping = true
  const releaseShutdown = updateLock.acquire('shutdown', 'app-exit')
  try {
    updates?.dispose()
    bridge?.close()
    await workspace?.close()
    await supervisor?.stop()
    if (window && !window.isDestroyed()) {
      saveState()
      await window.webContents.session.flushStorageData()
    }
    if (code === 0 && testMode) report.phase = 'closed'
    releaseShutdown()
    exit(code)
  } catch (error) {
    releaseShutdown()
    if (testMode) {
      report.error = failure(error).code
      exit(1)
    } else {
      stopping = false
      dialog.showErrorBox('Vora Agent', messages().stop)
    }
  }
}

function startupFailure(error) {
  report.error = failure(error).code
  if (!testMode) {
    const detail = typeof error?.startupMessage === 'string' && error.startupMessage
      ? error.startupMessage
      : messages().failed
    dialog.showErrorBox('Vora Agent', detail)
  }
  void shutdown(1)
}

function hasPendingMigrationJournal() {
  const journalPath = join(dirname(home), '.vora-migration', 'migration-journal.json')
  if (!existsSync(journalPath)) return false
  try {
    const journal = JSON.parse(readFileSync(journalPath, 'utf8'))
    return Boolean(journal && journal.state !== 'committed' && journal.state !== 'rolled-back')
  } catch {
    return true
  }
}

function needsStartupMigration() {
  if (hasPendingMigrationJournal()) return true
  if (existsSync(managedProfileDir)) return false
  return existsSync(join(home, 'profiles', 'desktop'))
    || existsSync(join(home, 'sessions'))
    || existsSync(join(pluginsHome, 'assistant'))
}

async function runStartupMigration() {
  if (!needsStartupMigration()) return
  const release = updateLock.acquire('migration', 'startup')
  try {
    await runMigration({
      userDataDir: userData,
      homeDir: home,
      pluginsDir: pluginsHome,
      runtimeDir: runtime,
    })
  } catch (error) {
    const code = typeof error?.code === 'string' ? error.code : 'MIGRATION_ERROR'
    const message = typeof error?.message === 'string' && error.message ? error.message : 'Unknown migration error'
    const stateDir = join(dirname(home), '.vora-migration')
    error.startupMessage = `${messages().failed}\n\n[${code}] ${message}\nMigration state: ${stateDir}`
    throw error
  } finally {
    release()
  }
}

/** Work a restart would cut off: a running task or partner turn (approvals wait inside one), migration or exit. */
async function busy() {
  if (updateLock.isLocked()) return true
  if (!supervisor) return false
  try {
    const [{ partners }, { tasks }] = await Promise.all([
      supervisor.request('partners/list', {}), supervisor.request('tasks/list', {}),
    ])
    return [...partners, ...tasks].some(item => item.running)
  } catch (error) {
    console.warn('desktop: running work unknown, update not held back', error)
    return false
  }
}

/** @returns {Promise<boolean>} True when an update downloaded earlier was handed off and the app must exit. */
async function prepareUpdates() {
  const updater = createDesktopUpdater({
    currentVersion: shellVersion,
    manifest: appManifest,
    stagingDir: updateDir,
    lock: updateLock,
    installBlocker: () => macApp ? macInstallBlocker(macApp) : 'unsupported',
    onChange: state => updates?.changed(state),
    ...(macApp && {
      applyInstall: async ({ filePath, version }) => {
        const blocker = macInstallBlocker(macApp)
        if (blocker) throw new Error(`desktop: cannot replace ${macApp} in place (${blocker})`)
        const stagedApp = await prepareMacInstall({ zipPath: filePath, appPath: macApp, version, bundleId: PRODUCT_APP_ID })
        startMacSwap({ appPath: macApp, stagedApp, version, ...swapFiles })
      },
      rollbackInstall: () => { cleanStagedBundles(macApp) },
      installOutcome: () => readSwapResult(swapFiles.resultPath),
    }),
  })
  updates = createUpdateService({
    updater, busy,
    quit: () => shutdown(0),
    openExternal: url => shell.openExternal(url),
    emit: update => send({ type: 'desktop.update', update }),
  })
  const recovered = await updater.recover()
  if (recovered.installFailed) console.warn('desktop: update did not install', recovered.installFailed)
  if (await updates.installPending()) return true
  try {
    applyStagedPluginUpdate(managedProfileDir, pluginStagingDir, shellVersion, { lock: updateLock })
  } catch (error) {
    console.error('desktop: staged plugin update failed', error)
  }
  return false
}

function createWindow() {
  const state = loadState()
  const partition = session.fromPartition('persist:vora-ui')
  partition.setPermissionRequestHandler((_owner, _permission, callback) => callback(false))
  partition.setPermissionCheckHandler(() => false)
  partition.setDevicePermissionHandler(() => false)
  partition.on('will-download', event => event.preventDefault())
  partition.protocol.handle('vora-ui', request => resource(client, workspace, request, supervisor))
  const primary = new BrowserWindow({
    ...bounds(state, screen.getAllDisplays().map(display => display.workArea)),
    minWidth: 640, minHeight: 440, title: 'Vora Agent', icon, show: false,
    ...(process.platform === 'darwin' && {
      titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 18 },
      vibrancy: 'sidebar', visualEffectState: 'active', backgroundColor: '#00000000',
    }),
    webPreferences: {
      session: partition, preload: join(import.meta.dirname, 'preload.cjs'), webSecurity: true,
      sandbox: true, nodeIntegration: false, contextIsolation: true, webviewTag: false,
      devTools: false, navigateOnDragDrop: false,
    },
  })
  const contents = primary.webContents
  contents.setWindowOpenHandler(({ url }) => {
    if (['https://vora.rightkey.studio/legal/terms', 'https://vora.rightkey.studio/legal/privacy'].includes(url)) {
      void shell.openExternal(url).catch(() => send({ type: 'desktop.error' }))
    }
    return { action: 'deny' }
  })
  contents.on('will-attach-webview', event => event.preventDefault())
  contents.on('will-navigate', event => event.preventDefault())
  contents.on('will-redirect', event => event.preventDefault())
  let recovered = false
  contents.on('render-process-gone', (_event, { reason, exitCode }) => {
    if (stopping) return
    try {
      writeFileSync(join(userData, 'renderer-exit.json'), JSON.stringify({
        time: new Date().toISOString(), reason, exitCode, recovered,
      }), { mode: 0o600 })
    } catch (error) {
      console.warn('Renderer diagnostic unavailable', error.code)
    }
    if (recovered) return startupFailure(new Error('Renderer exited'))
    recovered = true
    void primary.loadURL(entry).catch(startupFailure)
  })
  primary.on('close', event => {
    if (finished) return
    event.preventDefault()
    primary.hide()
  })
  if (state?.maximized === true) primary.maximize()
  return primary
}

async function start() {
  if (!testMode) {
    report.phase = 'migration'
    await runStartupMigration()
    if (stopping) return
    report.phase = 'updates'
    if (await prepareUpdates()) return exit(0)
    if (stopping) return
  }
  report.phase = 'host'
  mkdirSync(home, { recursive: true, mode: 0o700 })
  mkdirSync(pluginsHome, { recursive: true, mode: 0o700 })
  const extraEnv = {
    [PRODUCT_SHELL_VERSION_ENV]: shellVersion,
    [PRODUCT_FEED_URL_ENV]: resolveFeedUrl(),
    [PRODUCT_PLUGIN_STAGING_ENV]: pluginStagingDir,
  }
  supervisor = createSupervisor({ runtime, home, pluginsHome, extraEnv, emit: send, testMode })
  await supervisor.start()
  if (stopping) return
  report.phase = 'window'
  workspace = createWorkspace()
  window = createWindow()
  tray = installMenu({ icon, show, send })
  const test = testMode ? await import('./self-test.mjs') : undefined
  bridge = createBridge({ window, workspace, supervisor, show, updates,
    openSettings: signal => openSettingsDocument(home, signal),
    choose: test ? test.picker(root) : dialog.showOpenDialog,
    saveAs: test ? async (_window, { defaultPath }) => ({ canceled: false, filePath: join(root, 'saved-' + defaultPath) }) : dialog.showSaveDialog })
  ipcMain.handle('vora:request', bridge.request)
  ipcMain.handle('vora:drop', bridge.drop)
  report.phase = 'page'
  await window.loadURL(entry)
  show()
  if (macApp && !testMode) {
    try {
      markLaunchHealthy({ appPath: macApp, version: shellVersion, ...swapFiles })
    } catch (error) {
      console.error('desktop: launch health marker failed', error)
    }
  }
  if (app.isPackaged || process.env[PRODUCT_UPDATE_FEED_OVERRIDE_ENV]?.trim()) updates?.start()
  if (linkPending) {
    linkPending = false
    openLink('vora-agent://open')
  }
  if (test) {
    await test.run({ window, tray, root, report, openLink, bridge, saveState, loadState, testPid: supervisor.testPid })
    await shutdown(0)
  }
}

if (!app.requestSingleInstanceLock()) {
  app.exit(0)
} else {
  if (testMode) timeout = setTimeout(() => {
    report.error = 'timeout'
    if (stopping) exit(1)
    else {
      void shutdown(1)
      setTimeout(() => exit(1), 8000).unref()
    }
  }, 90000)
  app.on('open-url', (event, value) => {
    event.preventDefault()
    openLink(value)
  })
  app.on('second-instance', (_event, argv) => {
    if (!argv.some(openLink)) show()
  })
  app.on('activate', show)
  app.on('before-quit', event => {
    if (finished) return
    event.preventDefault()
    void shutdown(0)
  })
  app.whenReady().then(start).catch(startupFailure)
}
