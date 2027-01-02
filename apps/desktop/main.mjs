/** Vora Desktop. The primary main frame owns a single Host supervisor and workspace. */
import { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain, nativeTheme, net, powerMonitor, powerSaveBlocker, protocol, safeStorage, screen, session, shell, systemPreferences } from 'electron'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import {
  PRODUCT_APP_ID,
  PRODUCT_HOME_DIRECTORY,
  PRODUCT_PROFILE_NAME,
  PRODUCT_UPDATE_FEED_OVERRIDE_ENV,
} from '../../independent/brand.mjs'
import { createSupervisor } from '../host/supervisor.mjs'
import { createWorkspace } from '../../packages/runtime-adapter/index.mjs'
import { openSettingsDocument } from './settings-document.mjs'
import { createBridge } from './bridge.mjs'
import { linkedConversation } from '../../packages/partners/core/conversations/link.js'
import { createCanvas } from './canvas/index.mjs'
import { createSites } from './sites.mjs'
import { createCompanion } from './companion/index.mjs'
import { createInterfaceToken } from './canvas/token.mjs'
import { createKeychain, inspectKeychain } from './keychain.mjs'
import { DATA_DIRECTORY, FORMER_DATA_HOME, resolveDataHome } from '../../packages/data-home/index.mjs'
import { settleDataHome } from '../../packages/migration/data-home.mjs'
import { voraOrigin } from '../../packages/account/config.js'
import { LEGAL } from '../../packages/account/legal.js'
import { createVoraProvider } from '../../packages/account/vora-provider.js'
import { cleanStagedBundles, macAppBundle, macInstallBlocker, markLaunchHealthy, prepareMacInstall, readSwapResult, startMacSwap } from './mac-install.mjs'
import { pageScheme } from './local-page.mjs'
import { installMenu, messages } from './menu.mjs'
import { createModelsRelay } from './models-relay.mjs'
import { createRemote } from './remote/index.mjs'
import { SURVEY_OPEN, createSurvey } from './first-run.mjs'
import { followFullScreen } from './fullscreen.mjs'
import { createRegion } from './region.mjs'
import { createContacts } from './contacts.mjs'
import { createLoginItem, findBattery } from './remote/power.mjs'
import { bounds, entry, failure, isOpenLink, resource, updateMedia } from './security.mjs'
import { installPermissions } from './permissions.mjs'
import { createUpdateService, UPDATE_MEDIA_PATH } from './update-service.mjs'
import { createDesktopUpdater, createUpdateLock } from './updater.mjs'
import { isVoiceRequest, relayVoice } from './voice-relay.mjs'
import { windowsInstallOptions } from './windows-install.mjs'

const testDirectory = process.env.VORA_DESKTOP_TEST
const testMode = testDirectory !== undefined
const independentHomeOverride = !testMode && process.env.VORA_INDEPENDENT_HOME?.trim()
  ? resolve(process.env.VORA_INDEPENDENT_HOME.trim())
  : undefined
const report = { ok: false, phase: 'initializing', checks: [], startupMs: {} }
const mark = phase => { report.startupMs[phase] ??= Math.round(process.uptime() * 1000) }
const startupPage = new URL('startup.html', entry).href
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
let window, supervisor, modelsRelay, canvas, sites, companion, remote, workspace, bridge, tray, timeout, updates
const updateLock = createUpdateLock()
let stopping = false
let finished = false
// How long quitting waits for the page to save what was typed last.
const LAST_WORDS = 2000
let linkPending = process.argv.find(isOpenLink)
let clientReady = false
let foregroundRequested = false

function resolvePaths() {
  if (testMode) {
    if (!isAbsolute(testDirectory)) throw Error('Invalid desktop test directory')
    const root = realpathSync(testDirectory)
    const marker = join(root, '.vora-desktop-test')
    if (!readdirSync(root).length) writeFileSync(marker, 'isolated\n', { flag: 'wx' })
    if (readFileSync(marker, 'utf8') !== 'isolated\n') throw Error('Desktop test requires an isolated directory')
    const home = join(root, 'home')
    const userData = join(root, 'desktop')
    return { root, home, former: join(home, 'plugins'), userData, isolateUserData: true }
  }
  if (independentHomeOverride) {
    const home = process.env.DSH_HOME?.trim() ? resolve(process.env.DSH_HOME.trim()) : join(independentHomeOverride, 'home')
    const userData = join(independentHomeOverride, 'desktop')
    return { root: independentHomeOverride, home, former: join(independentHomeOverride, 'plugins'), userData, isolateUserData: true }
  }
  const home = process.env.DSH_HOME?.trim() ? resolve(process.env.DSH_HOME.trim()) : join(homedir(), PRODUCT_HOME_DIRECTORY)
  const userData = app.getPath('userData')
  return { root: home, home, former: FORMER_DATA_HOME, userData, isolateUserData: false }
}

const { root, home, former, userData, isolateUserData } = resolvePaths()
/** Where the data was up to 0.1.13. */
const legacyData = process.env.DSH_PLUGINS_HOME?.trim() ? resolve(process.env.DSH_PLUGINS_HOME.trim()) : former

/** @returns {string} The data directory, moved into the product home when it still lies where 0.1.13 left it. */
function findData() {
  if (process.env.VORA_DATA_HOME !== undefined && !testMode) return resolveDataHome()
  // Another product home was named for this start only: the data is not taken there.
  if (process.env.DSH_HOME?.trim() && !testMode && existsSync(legacyData)) return legacyData
  return settleDataHome({ home, legacy: legacyData, report: error => console.warn('desktop: data stays where it was', error) })
}
const stateFile = join(userData, 'window.json')
const updateDir = join(userData, 'desktop-updates')
const macApp = process.platform === 'darwin' && app.isPackaged ? macAppBundle(process.execPath) : undefined
const swapFiles = {
  healthPath: join(updateDir, 'healthy.json'),
  resultPath: join(updateDir, 'swap-result.json'),
  logPath: join(updateDir, 'update.log'),
}
const managedProfileDir = join(home, 'profiles', PRODUCT_PROFILE_NAME)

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
  if (existsSync(managedProfileDir) || existsSync(join(home, DATA_DIRECTORY))) return false
  return existsSync(join(home, 'profiles', 'desktop'))
    || existsSync(join(home, 'sessions'))
    || existsSync(join(legacyData, 'assistant'))
}

/**
 * Run user-data migration synchronously in an ELECTRON_RUN_AS_NODE child BEFORE
 * `requestSingleInstanceLock()` and `app.whenReady()`. On Windows, Chromium opens
 * exclusive handles inside `userData` once Electron starts its browser/GPU processes,
 * which makes both snapshot copies and cutover directory renames fail with EBUSY/EPERM.
 */
function runPreReadyMigration() {
  if (testMode || !needsStartupMigration()) return null
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
  for (const key of ['NODE_OPTIONS', 'NODE_PATH', 'VORA_DESKTOP_TEST', 'DSH_CLIENT_VERSION', 'DSH_PRIMARY_RUNTIME']) {
    delete env[key]
  }
  const migrationCli = join(appRoot, 'packages', 'migration', 'index.mjs')
  const result = spawnSync(
    process.execPath,
    [migrationCli, 'migrate', '--user-data', userData, '--home', home, '--plugins', legacyData, '--runtime', runtime],
    { env, encoding: 'utf8', windowsHide: true },
  )
  if (!result.error && result.status === 0) return null
  let code = 'MIGRATION_ERROR'
  let message = result.error?.message || result.stderr?.trim() || `Migration process exited with status ${result.status ?? result.signal}`
  const stderr = result.stderr?.trim()
  if (stderr) {
    try {
      const parsed = JSON.parse(stderr)
      if (typeof parsed?.code === 'string' && parsed.code) code = parsed.code
      if (typeof parsed?.message === 'string' && parsed.message) message = parsed.message
    } catch {
      // Keep raw stderr message when the worker failed before writing structured JSON.
    }
  }
  return Object.assign(new Error(message), { code, stateDir: join(dirname(home), '.vora-migration') })
}

const startupMigrationError = runPreReadyMigration()
mkdirSync(userData, { recursive: true, mode: 0o700 })
if (isolateUserData) {
  app.setPath('userData', userData)
  app.setPath('sessionData', userData)
}
if (process.platform === 'win32') app.setAppUserModelId(PRODUCT_APP_ID)
app.enableSandbox()
// Two ways out of a page on this computer that no request filter sees: names looked up ahead of a click, and WebRTC,
// which keeps to the list `local-page.mjs` sends with each file.
app.commandLine.appendSwitch('blink-settings', 'dnsPrefetchingEnabled=false')
app.commandLine.appendSwitch('enable-features', 'ConnectionAllowlists')
// Chromium 152 leaves the display's scale out of a `clip-path` that the compositor animates: on a Retina screen it clips half as
// far, with half the radius, until the animation ends. Drawn by the page it is right.
app.commandLine.appendSwitch('disable-blink-features', 'CompositeClipPathAnimation')
protocol.registerSchemesAsPrivileged(['vora-ui', pageScheme].map(scheme => ({ scheme, privileges: {
  standard: true, secure: true, supportFetchAPI: true, stream: true,
} })))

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
  if (stopping) return
  if (!window) { foregroundRequested = true; return }
  if (window.isDestroyed()) return
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

function openLink(value) {
  if (!isOpenLink(value)) return false
  show()
  if (!clientReady || window.webContents.isLoadingMainFrame()) {
    linkPending = value
  } else {
    const conversation = linkedConversation(value)
    send({ type: 'desktop.link', action: 'open', ...(conversation && { conversation }) })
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

let asking = false
/** Quitting gives up the files a canvas is still sending, so that is asked first. */
async function quit() {
  const count = testMode || stopping ? 0 : canvas?.uploading() ?? 0
  if (count) {
    if (asking) return
    asking = true
    const text = messages()
    show()
    const { response } = await dialog.showMessageBox(window, { type: 'warning', message: text.uploading(count), detail: text.uploadingHint, buttons: [text.stay, text.leave], defaultId: 0, cancelId: 0, noLink: true })
      .finally(() => { asking = false })
    if (response === 0) return
  }
  await shutdown(0)
}

/** What was typed into a field and not left yet is saved by the page itself (packages/ui/saving.jsx), while the Host still answers. */
async function lastWords() {
  if (!clientReady || window.isDestroyed()) return
  let timer
  await Promise.race([
    window.webContents.executeJavaScript('globalThis.voraLeave?.()').catch(() => {}),
    new Promise(resolve => { timer = setTimeout(resolve, LAST_WORDS) }),
  ])
  clearTimeout(timer)
}

async function shutdown(code) {
  if (finished || stopping) return
  stopping = true
  const releaseShutdown = updateLock.acquire('shutdown', 'app-exit')
  // Ending the engines takes seconds, and what they were asked for is called off: nobody has to watch that. Hiding a
  // window in macOS full screen would leave a black space instead.
  const hidden = Boolean(window && !window.isDestroyed() && window.isVisible() && !window.isFullScreen())
  try {
    if (hidden) {
      saveState()
      window.hide()
    }
    updates?.dispose()
    await lastWords()
    // Asked while the page can still reach the network through the bridge.
    await canvas?.settle()
    bridge?.close()
    sites?.close()
    canvas?.close()
    companion?.close()
    remote?.close()
    await workspace?.close()
    await supervisor?.stop()
    modelsRelay?.close()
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
      if (hidden && !window.isDestroyed()) window.show()
      dialog.showErrorBox('Vora Agent', messages().stop)
    }
  }
}

function startupFailure(error) {
  if (stopping || finished) return
  console.error('desktop: startup failed', error)
  report.error = failure(error).code
  if (!testMode) {
    const detail = typeof error?.startupMessage === 'string' && error.startupMessage
      ? error.startupMessage
      : messages().failed
    dialog.showErrorBox('Vora Agent', detail)
  }
  void shutdown(1)
}

function checkStartupMigration() {
  if (!startupMigrationError) return
  const code = typeof startupMigrationError.code === 'string' ? startupMigrationError.code : 'MIGRATION_ERROR'
  const message = startupMigrationError.message || 'Unknown migration error'
  startupMigrationError.startupMessage = `${messages().failed}\n\n[${code}] ${message}\nMigration state: ${startupMigrationError.stateDir}`
  throw startupMigrationError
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

/** Start the app again. @returns {Promise<boolean>} False while work is running that this would cut off. */
async function relaunch() {
  if (await busy()) return false
  app.relaunch()
  void shutdown(0)
  return true
}

/** @returns {Promise<boolean>} True when an update downloaded earlier was handed off and the app must exit. */
async function prepareUpdates() {
  const updater = createDesktopUpdater({
    currentVersion: shellVersion,
    stagingDir: updateDir,
    lock: updateLock,
    onChange: state => updates?.changed(state),
    ...(macApp ? {
      installBlocker: () => macInstallBlocker(macApp),
      applyInstall: async ({ filePath, version }) => {
        const blocker = macInstallBlocker(macApp)
        if (blocker) throw new Error(`desktop: cannot replace ${macApp} in place (${blocker})`)
        const stagedApp = await prepareMacInstall({ zipPath: filePath, appPath: macApp, version, bundleId: PRODUCT_APP_ID })
        startMacSwap({ appPath: macApp, stagedApp, version, ...swapFiles })
      },
      rollbackInstall: () => { cleanStagedBundles(macApp) },
      installOutcome: () => readSwapResult(swapFiles.resultPath),
    } : process.platform === 'win32' && app.isPackaged
      ? windowsInstallOptions(process.execPath, updateDir)
      : { installBlocker: () => 'unsupported' }),
  })
  updates = createUpdateService({
    updater, busy,
    quit: () => shutdown(0),
    openExternal: url => shell.openExternal(url),
    emit: update => send({ type: 'desktop.update', update }),
  })
  const recovered = await updater.recover()
  if (recovered.installFailed) console.warn('desktop: update did not install', recovered.installFailed)
  return updates.installPending()
}

const WINDOWS_TITLEBAR_HEIGHT = 44
const windowsBackground = dark => dark ? '#111115' : '#f9f9f9'
const windowsOverlay = dark => ({
  height: WINDOWS_TITLEBAR_HEIGHT,
  color: '#00000000',
  symbolColor: dark ? '#eeeeee' : '#111111',
})

function createWindow() {
  const state = loadState()
  const partition = session.fromPartition('persist:vora-ui')
  installPermissions(partition, {
    primary: () => window?.webContents,
    ask: async () => process.platform !== 'darwin' || systemPreferences.askForMediaAccess('microphone'),
  })
  partition.on('will-download', event => event.preventDefault())
  partition.protocol.handle('vora-ui', request => isVoiceRequest(request) ? relayVoice(request) : new URL(request.url).pathname === UPDATE_MEDIA_PATH
    ? updateMedia(updates?.media(), request) : resource(client, workspace, request, { request: (operation, ...rest) =>
    operation.startsWith('canvas/') ? canvas(operation, ...rest) : supervisor.request(operation, ...rest) }))
  const winDark = nativeTheme.shouldUseDarkColors
  const primary = new BrowserWindow({
    ...bounds(state, screen.getAllDisplays().map(display => display.workArea)),
    minWidth: 640, minHeight: 440, title: 'Vora Agent', icon, show: false,
    ...(process.platform === 'darwin' && {
      titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 18 },
      vibrancy: 'sidebar', visualEffectState: 'active', backgroundColor: '#00000000',
    }),
    ...(process.platform === 'win32' && {
      titleBarStyle: 'hidden',
      titleBarOverlay: windowsOverlay(winDark),
      backgroundColor: windowsBackground(winDark),
      autoHideMenuBar: true,
    }),
    webPreferences: {
      session: partition, preload: join(import.meta.dirname, 'preload.cjs'), webSecurity: true,
      sandbox: true, nodeIntegration: false, contextIsolation: true, webviewTag: false,
      devTools: false, navigateOnDragDrop: false,
    },
  })
  if (process.platform === 'win32') {
    primary.setMenuBarVisibility(false)
    ipcMain.on('vora:win-theme', (event, dark) => {
      if (primary.isDestroyed() || event.senderFrame !== primary.webContents.mainFrame || typeof dark !== 'boolean') return
      primary.setTitleBarOverlay(windowsOverlay(dark))
      primary.setBackgroundColor(windowsBackground(dark))
    })
  }
  // macOS hides the traffic lights in full screen, so the renderer drops their clearance.
  if (process.platform === 'win32' || process.platform === 'darwin') followFullScreen(primary, send)
  const contents = primary.webContents
  contents.setWindowOpenHandler(({ url }) => {
    if (Object.values(LEGAL).includes(url)) {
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
    bridge?.resetTerminals()
    try {
      writeFileSync(join(userData, 'renderer-exit.json'), JSON.stringify({
        time: new Date().toISOString(), reason, exitCode, recovered,
      }), { mode: 0o600 })
    } catch (error) {
      console.warn('Renderer diagnostic unavailable', error.code)
    }
    if (!clientReady || recovered) return startupFailure(new Error('Renderer exited'))
    recovered = true
    void primary.loadURL(entry).catch(startupFailure)
  })
  primary.on('close', event => {
    if (finished) return
    event.preventDefault()
    primary.hide()
  })
  if (state?.maximized === true) primary.once('show', () => primary.maximize())
  return primary
}

async function showStartup(background) {
  await window.loadURL(startupPage)
  if (stopping || finished) return
  if (!background || foregroundRequested || linkPending) show()
  mark('feedback')
  if (report.startupMs.verified !== undefined) window.webContents.send('vora:verified')
  if (testMode) {
    const { checkStartup } = await import('./self-test.mjs')
    await checkStartup(window)
    report.checks.push('startup-feedback')
  }
}

async function start() {
  mark('electron')
  checkStartupMigration()
  const loginItem = createLoginItem(app)
  const background = !testMode && loginItem.startedByIt()
  workspace = createWorkspace()
  window = createWindow()
  const [, test] = await Promise.all([showStartup(background), startServices(loginItem)])
  if (stopping || finished) return
  await openClient(test)
}

async function startServices(loginItem) {
  if (!testMode) {
    report.phase = 'updates'
    if (await prepareUpdates()) return exit(0)
    if (stopping) return
  }
  report.phase = 'host'
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const dataHome = findData()
  mkdirSync(dataHome, { recursive: true, mode: 0o700 })
  const keychain = createKeychain({
    cipher: safeStorage, file: join(userData, 'keychain.json'), emit: send,
    seen: process.platform === 'darwin' && !app.commandLine.hasSwitch('use-mock-keychain')
      ? await inspectKeychain({ service: app.getName() + ' Safe Storage', executable: process.execPath }) : null,
    onOpen() { token.keep(); remote?.unlocked() },
  })
  if (stopping) return
  // The interface token can spend and delete: it stays in this process, and only 画布, the phone connection and Vora's models use it.
  const token = createInterfaceToken({
    file: join(userData, 'interface-token.json'), cipher: keychain, refresh: createVoraProvider({ origin: voraOrigin() }).refreshInterface,
  })
  canvas = createCanvas({
    account: token, folder: join(userData, 'canvas-thumbnails'), emit: send, lease: () => updateLock.acquire('upload', 'canvas'),
    async choosePath(defaultPath) {
      const { canceled, filePath } = await dialog.showSaveDialog(window, { defaultPath })
      return canceled || !filePath ? null : filePath
    },
    async copy(words, picture) {
      if (await clipboard.readText() !== words) return
      await clipboard.write([new ClipboardItem({ 'text/plain': words, 'image/png': new Blob([picture], { type: 'image/png' }) })])
    },
  })
  modelsRelay = createModelsRelay({ origin: voraOrigin(), account: token, fetch: (url, init) => net.fetch(url, init),
    onLocked: () => send({ type: 'desktop.keychain.needed', reason: 'models' }) })
  supervisor = createSupervisor({ runtime, home, dataHome, testMode,
    emit(event) { send(event); remote?.hostEvent(event); companion?.hostEvent(event) },
    onVerified() {
      if (clientReady || stopping) return
      mark('verified')
      if (window.webContents.getURL() === startupPage) window.webContents.send('vora:verified')
    },
    onInterface(change) { token.accept(change); canvas.accountChanged(change); remote?.accountChanged(change) },
    desktop: async (operation, payload) => {
      if (operation === 'folder/downloads') return app.getPath('downloads')
      if (operation === 'models/relay') return modelsRelay.address()
      if (!sites) throw Object.assign(new Error('site-closed'), { code: 'site-closed' })
      return sites.host(operation, payload)
    } })
  mark('hostStart')
  await supervisor.start()
  mark('hostReady')
  if (stopping) return
  sites = createSites({ window })
  const command = id => () => { show(); send({ type: 'desktop.command', command: id }) }
  companion = createCompanion({
    electron: { BrowserWindow, screen, ipcMain }, main: window, file: join(userData, 'companion.json'),
    session: session.fromPartition('persist:vora-ui'), lang: app.getLocale().startsWith('zh') ? 'zh' : 'en', host: supervisor,
    openChat: command('vora'), openSettings: command('companion'), emit: send, onChange: () => tray.refresh(),
  })
  tray = installMenu({ icon, show, send, companion })
  remote = createRemote({
    files: { settings: join(userData, 'remote.json'), key: join(userData, 'remote-device.json') },
    account: token, cipher: keychain, host: supervisor, loginItem, version: shellVersion, emit: send,
    power: { monitor: powerMonitor, blocker: powerSaveBlocker, findBattery }, openExternal: url => shell.openExternal(url),
  })
  remote.start()
  // An app started on a folder of its own is a development one, unless it was given a server to talk to.
  const survey = createSurvey({ file: join(userData, 'survey.json'), origin: voraOrigin(), version: shellVersion,
    enabled: SURVEY_OPEN && !testMode && (!independentHomeOverride || Boolean(process.env.DSH_VORA_ORIGIN)) })
  void survey.flush()
  const test = testMode ? await import('./self-test.mjs') : undefined
  bridge = createBridge({ window, workspace, supervisor, canvas, sites, runtime, show, updates, relaunch, remote, companion, keychain, survey,
    region: testMode ? async () => null : createRegion({ origin: voraOrigin(), fetch: (url, init) => net.fetch(url, init) }),
    contacts: testMode ? async () => [] : createContacts({ origin: voraOrigin(), fetch: (url, init) => net.fetch(url, init) }),
    openSettings: signal => openSettingsDocument(home, signal),
    choose: test ? test.picker(root) : dialog.showOpenDialog,
    saveAs: test ? async (_window, { defaultPath }) => ({ canceled: false, filePath: join(root, 'saved-' + defaultPath) }) : dialog.showSaveDialog })
  ipcMain.handle('vora:request', bridge.request)
  ipcMain.handle('vora:drop', bridge.drop)
  return test
}

async function openClient(test) {
  report.phase = 'page'
  await window.loadURL(entry)
  if (stopping) return
  clientReady = true
  mark('client')
  companion.start()
  if (macApp && !testMode) {
    try {
      markLaunchHealthy({ appPath: macApp, version: shellVersion, ...swapFiles })
    } catch (error) {
      console.error('desktop: launch health marker failed', error)
    }
  }
  if (app.isPackaged || process.env[PRODUCT_UPDATE_FEED_OVERRIDE_ENV]?.trim()) {
    updates?.start()
    app.on('browser-window-focus', () => updates?.nudge())
    powerMonitor.on('resume', () => updates?.nudge())
  }
  if (linkPending) {
    const link = linkPending
    linkPending = undefined
    openLink(link)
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
    void quit()
  })
  app.whenReady().then(start).catch(startupFailure)
}
