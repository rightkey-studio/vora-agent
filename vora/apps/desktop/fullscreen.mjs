/**
 * Tells the page whether its window fills the screen. The page keeps its clearance for the window's own buttons until it hears.
 * A page that has just loaded is told as well: the change may have come while another page was up.
 * @param {import('electron').BrowserWindow} window
 * @param {(event: { type: 'desktop.fullscreen', fullscreen: boolean }) => void} send
 */
export function followFullScreen(window, send) {
  const tell = fullscreen => send({ type: 'desktop.fullscreen', fullscreen })
  window.on('enter-full-screen', () => tell(true))
  window.on('leave-full-screen', () => tell(false))
  window.webContents.on('dom-ready', () => tell(window.isFullScreen()))
}
