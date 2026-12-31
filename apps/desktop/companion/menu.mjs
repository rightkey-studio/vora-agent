/** The window of the companion's own menu. It covers the screen she stands on while the menu is open. */
import { clearWindow } from './clear-window.mjs'

const menuEntry = 'vora-ui://app/companion-menu.html'
/** The menu fades out before its window goes. */
const LEAVE_MS = 200

/**
 * @param {object} options
 * @param {{ chat: () => void, settings: () => void, away: () => void, set: (changes: object) => void }} options.chosen What the user picked.
 * @param {() => void} options.onClose The menu closed and gives the keys back.
 */
export function createMenuWindow({ BrowserWindow, session, platform, chosen, onClose }) {
  let window = null
  let ready = false
  let asked = null
  let leaving = null
  let opened = false

  const send = event => { if (ready) window.webContents.send('vora:companion', event) }
  function show() {
    clearTimeout(leaving)
    opened = true
    const { area, content } = asked
    asked = null
    window.setBounds(area)
    window.setIgnoreMouseEvents(false)
    // It takes the keys: Escape and the arrows work, and losing them closes it.
    window.show()
    window.moveTop()
    send({ type: 'open', ...content })
  }
  function close() {
    if (!opened) return
    opened = false
    window.setIgnoreMouseEvents(true)
    leaving = setTimeout(() => window?.hide(), LEAVE_MS)
    onClose()
  }
  function prepare() {
    if (window) return
    const own = window = clearWindow(BrowserWindow, { bounds: { x: 0, y: 0, width: 400, height: 300 }, session, focusable: true, level: 'pop-up-menu', platform })
    window.on('blur', () => { if (opened) send({ type: 'close' }) })
    window.webContents.on('render-process-gone', () => { if (window === own) dismiss() })
    window.loadURL(menuEntry).catch(error => {
      if (window !== own) return
      console.error('companion: the menu did not load', error.code)
      dismiss()
    })
  }
  function dismiss() {
    clearTimeout(leaving)
    const old = window
    window = asked = null
    ready = opened = false
    if (old && !old.isDestroyed()) old.destroy()
  }

  return {
    /** Whether it is open, and so has the keys. */
    get opened() { return opened },
    /** Loads the page ahead of the first right click. */
    prepare,
    /**
     * @param {object} area Work area of the screen she stands on.
     * @param {object} content What the page shows; `figure` is where she is in `area`.
     */
    open(area, content) {
      prepare()
      asked = { area, content }
      if (ready) show()
    },
    /** @returns {boolean} Whether a message came from the menu's page. */
    hear(event, message) {
      if (!window || event.sender !== window.webContents) return false
      if (event.senderFrame !== window.webContents.mainFrame) return true
      if (message?.type === 'ready') {
        ready = true
        if (asked) show()
      } else if (message?.type === 'closed') close()
      else if (opened && message?.type === 'set') chosen.set(message.changes)
      else if (['chat', 'settings', 'away'].includes(message?.type)) {
        close()
        chosen[message.type]()
      }
      return true
    },
    dismiss,
  }
}
