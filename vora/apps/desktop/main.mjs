/** Vora Desktop. The primary main frame owns a single Host supervisor and workspace. */
import { app, BrowserWindow, dialog, ipcMain, protocol, screen, session, shell } from 'electron'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { createSupervisor } from '../host/supervisor.mjs'
import { createWorkspace } from '../../packages/runtime-adapter/index.mjs'
import { openSettingsDocument } from './settings-document.mjs'
import { createBridge } from './bridge.mjs'
import { installMenu, messages } from './menu.mjs'
import { bounds, entry, failure, isOpenLink, resource } from './security.mjs'

const testDirectory = process.env.VORA_DESKTOP_TEST
const testMode = testDirectory !== undefined
const report = { ok: false, phase: 'initializing', checks: [] }
const client = resolve(import.meta.dirname, '../client')
const icon = resolve(import.meta.dirname, '../../icon.png')
const runtime = join(process.resourcesPath, 'runtime')
let window, supervisor, workspace, bridge, tray, timeout
let stopping = false
let finished = false
let linkPending = process.argv.some(isOpenLink)

function dataRoot() {
  if (!testMode) return join(homedir(), '.vora-agent-independent')
  if (!isAbsolute(testDirectory)) throw Error('Invalid desktop test directory')
  const root = realpathSync(testDirectory)
  const marker = join(root, '.vora-desktop-test')
  if (!readdirSync(root).length) writeFileSync(marker, 'isolated\n', { flag: 'wx' })
  if (readFileSync(marker, 'utf8') !== 'isolated\n') throw Error('Desktop test requires an isolated directory')
  return root
}

const root = dataRoot()
const home = testMode ? join(root, 'home') : root
const userData = join(root, 'desktop')
const stateFile = join(userData, 'window.json')
mkdirSync(userData, { recursive: true, mode: 0o700 })
app.setPath('userData', userData)
app.setPath('sessionData', userData)
if (process.platform === 'win32') app.setAppUserModelId('studio.rightkey.vora-agent')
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
  try {
    bridge?.close()
    await workspace?.close()
    await supervisor?.stop()
    if (window && !window.isDestroyed()) {
      saveState()
      await window.webContents.session.flushStorageData()
    }
    if (code === 0 && testMode) report.phase = 'closed'
    exit(code)
  } catch (error) {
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
  if (!testMode) dialog.showErrorBox('Vora Agent', messages().failed)
  void shutdown(1)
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
  report.phase = 'host'
  mkdirSync(home, { recursive: true, mode: 0o700 })
  supervisor = createSupervisor({ runtime, home, emit: send, testMode })
  await supervisor.start()
  if (stopping) return
  report.phase = 'window'
  workspace = createWorkspace()
  window = createWindow()
  tray = installMenu({ icon, show, send })
  const test = testMode ? await import('./self-test.mjs') : undefined
  bridge = createBridge({ window, workspace, supervisor, show,
    openSettings: signal => openSettingsDocument(home, signal),
    choose: test ? test.picker(root) : dialog.showOpenDialog,
    saveAs: test ? async (_window, { defaultPath }) => ({ canceled: false, filePath: join(root, 'saved-' + defaultPath) }) : dialog.showSaveDialog })
  ipcMain.handle('vora:request', bridge.request)
  ipcMain.handle('vora:drop', bridge.drop)
  report.phase = 'page'
  await window.loadURL(entry)
  show()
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
