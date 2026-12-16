/** Isolated web preview. Guest pages never inherit the main renderer's preload or session. */
import { randomUUID } from 'node:crypto'
import { isIP } from 'node:net'

function reject() { throw Object.assign(new Error('access-denied'), { code: 'access-denied' }) }

/**
 * @param {string} input Untrusted web address.
 * @returns {boolean} Whether the guest may request this HTTPS resource.
 */
export function publicAddress(input) {
  if (typeof input !== 'string' || input.length > 8192 || !URL.canParse(input)) return false
  const url = new URL(input)
  const host = url.hostname.replace(/\.$/u, '')
  return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
    host.includes('.') && !isIP(host) && !host.startsWith('[') && !/\.(?:localhost|local|internal|lan|home|test|invalid)$/iu.test(host)
}

/** Only literal loopback addresses typed as HTTP(S) URLs qualify for local preview. */
export function localAddress(input) {
  if (typeof input !== 'string' || input.length > 8192 || !URL.canParse(input) ||
    !/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?(?:[/?#]|$)/iu.test(input)) return null
  const url = new URL(input)
  if (url.username || url.password || url.port === '0') return null
  return url
}

/**
 * @param {object} services BrowserWindow and lazy Electron loader, injected for policy tests.
 * @returns {object} A single guest with explicit, owner-scoped cleanup.
 */
export function createPreview({ window, electron = () => import('electron') }) {
  let current
  let generation = 0

  function close() {
    generation++
    if (!current) return
    const { view } = current
    current = null
    if (!window.isDestroyed()) window.contentView.removeChildView(view)
    if (!view.webContents.isDestroyed()) view.webContents.close({ waitForBeforeUnload: false })
  }

  function place(view, bounds) {
    const { x, y, width, height } = bounds ?? {}
    const [w, h] = window.getContentSize()
    if (![x,y,width,height].every(n => Number.isSafeInteger(n) && n >= 0) ||
      x + width > w + 1 || y + height > h + 1 || y < 44) reject()
    view.setBounds({ x, y, width, height })
  }

  async function request(operation, payload, signal) {
    if (operation === 'desktop/previewClose') {
      if (payload.id === current?.id) close()
      return {}
    }
    if (operation === 'desktop/previewBounds') {
      if (!current || payload.id !== current.id) reject()
      place(current.view, payload.bounds)
      return {}
    }
    if (operation === 'desktop/previewNavigate') {
      if (!current || payload.id !== current.id) reject()
      const contents = current.view.webContents
      const history = contents.navigationHistory
      if (payload.action === 'back' && history.canGoBack()) history.goBack()
      else if (payload.action === 'forward' && history.canGoForward()) history.goForward()
      else if (payload.action === 'reload') contents.reload()
      return {}
    }
    const local = localAddress(payload.url)
    const allowed = url => local ? localAddress(url)?.origin === local.origin : publicAddress(url)
    if (operation !== 'desktop/previewWeb' || !allowed(payload.url) ||
      typeof payload.id !== 'string' || !/^[\w-]{1,128}$/u.test(payload.id)) reject()
    close()
    const version = generation
    const { WebContentsView, session } = await electron()
    if (generation !== version || signal.aborted || window.isDestroyed()) reject()
    const profile = session.fromPartition('vora-preview-' + randomUUID(), { cache: false })
    profile.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
    profile.setPermissionCheckHandler(() => false)
    profile.setDevicePermissionHandler(() => false)
    profile.on('will-download', event => event.preventDefault())
    profile.webRequest.onBeforeRequest(({ url }, callback) => callback({ cancel: !allowed(url) }))
    const view = new WebContentsView({ webPreferences: {
      session: profile, sandbox: true, nodeIntegration: false, contextIsolation: true,
      webSecurity: true, webviewTag: false, plugins: false, navigateOnDragDrop: false,
      devTools: false, disableDialogs: true, allowRunningInsecureContent: false,
    } })
    current = { view, id: payload.id }
    const contents = view.webContents
    const abort = () => { if (version === generation) close() }
    try {
      signal.addEventListener('abort', abort, { once: true })
      contents.setWindowOpenHandler(() => ({ action: 'deny' }))
      contents.on('will-attach-webview', event => event.preventDefault())
      for (const name of ['will-navigate', 'will-redirect']) {
        contents.on(name, (event, url) => { if (!allowed(url)) event.preventDefault() })
      }
      contents.on('did-navigate', (_event, url) => {
        if (version === generation && allowed(url)) window.webContents.send('vora:event', { type: 'preview.url', id: payload.id, url })
      })
      window.contentView.addChildView(view)
      place(view, payload.bounds)
      await contents.loadURL(payload.url)
      signal.throwIfAborted()
      return {}
    } catch (error) {
      abort()
      throw error
    } finally {
      signal.removeEventListener('abort', abort)
    }
  }
  return { request, close }
}
