/**
 * A window of which only what its page draws is seen. Everything that differs between macOS and Windows is here; the
 * rest of the companion is the same on both.
 */
import { join } from 'node:path'

/**
 * @param {typeof Electron.BrowserWindow} BrowserWindow
 * @param {{ bounds: object, session: object, focusable: boolean, level?: string, platform: NodeJS.Platform }} options
 *   `level` selects the macOS window level. Windows raises the menu above the companion with `moveTop()`.
 * @returns {Electron.BrowserWindow} Not shown yet, and letting the mouse through.
 */
export function clearWindow(BrowserWindow, { bounds, session, focusable, level = 'floating', platform }) {
  const window = new BrowserWindow({
    ...bounds, show: false, transparent: true, backgroundColor: '#00000000', frame: false, hasShadow: false, resizable: false, minimizable: false, maximizable: false,
    fullscreenable: false, skipTaskbar: true, focusable, alwaysOnTop: true, title: 'Vora',
    // A panel takes clicks and keys without bringing the app forward, and may reach past the edge of the screen.
    ...(platform === 'darwin' && { type: 'panel', enableLargerThanScreen: true }),
    // Windows 11 rounds and outlines even a frameless window; the thick frame brings a shadow and an opening animation.
    ...(platform === 'win32' && { thickFrame: false, roundedCorners: false }),
    webPreferences: { session, preload: join(import.meta.dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  })
  // On Windows Electron's floating level leaves WS_EX_TOPMOST unset.
  window.setAlwaysOnTop(true, platform === 'win32' ? 'pop-up-menu' : level)
  // Windows shows a window on the virtual desktop it was opened on; there is nothing to set.
  if (platform === 'darwin') window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true })
  window.setIgnoreMouseEvents(true)
  // Pages of one address share their zoom: zoomed with the main window, she would no longer be where the pointer is looked for.
  window.webContents.setZoomMode('manual')
  window.webContents.setZoomLevel(0)
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', event => event.preventDefault())
  return window
}
