/** Isolated web preview. Guest pages never inherit the main renderer's preload or session. */
import { randomUUID } from 'node:crypto'
import { localAddress, publicAddress, webLink } from '../../packages/client-api/addresses.mjs'
import { createLocalPage, pageAddress, pageResource, pageScheme } from './local-page.mjs'

function reject() { throw Object.assign(new Error('access-denied'), { code: 'access-denied' }) }

// A page asks for another window only right after the user acted in it.
const GESTURE_MS = 1000
const gestures = new Set(['mouseDown', 'mouseUp', 'rawKeyDown', 'keyDown', 'gestureTap'])

/**
 * @param {object} window BrowserWindow a page is shown in.
 * @param {object} bounds Where the renderer wants it.
 * @returns {object} The same place, when it lies inside the window and below the band that moves it.
 */
export function stageArea(window, bounds) {
  const { x, y, width, height } = bounds ?? {}
  const [w, h] = window.getContentSize()
  if (![x,y,width,height].every(n => Number.isSafeInteger(n) && n >= 0) ||
    x + width > w + 1 || y + height > h + 1 || y < 44) reject()
  return { x, y, width, height }
}

/**
 * @param {object} services BrowserWindow and lazy Electron loader, injected for policy tests.
 * @returns {object} Isolated guests with one visible view per window.
 */
export function createPreview({ window, electron = () => import('electron') }) {
  const guests = new Map()
  const pages = new WeakMap()
  let attached
  let generation = 0

  function detach(view) {
    if (attached !== view) return
    if (!window.isDestroyed()) window.contentView.removeChildView(view)
    attached = undefined
  }

  function release(id) {
    const view = guests.get(id)
    if (!view) return
    guests.delete(id)
    detach(view)
    // Gone with its process, a view has no contents left to close.
    if (view.webContents && !view.webContents.isDestroyed()) view.webContents.close({ waitForBeforeUnload: false })
  }

  function close() {
    generation++
    for (const id of guests.keys()) release(id)
  }

  function place(view, bounds) {
    if (bounds === null) return detach(view)
    view.setBounds(stageArea(window, bounds))
    if (attached !== view) {
      if (attached) detach(attached)
      window.contentView.addChildView(view)
      attached = view
    }
  }

  async function request(operation, payload, signal) {
    const current = guests.get(payload.id)
    if (operation === 'desktop/previewClose') {
      release(payload.id)
      return {}
    }
    if (operation === 'desktop/previewBounds') {
      if (!current) reject()
      place(current, payload.bounds)
      return {}
    }
    if (operation === 'desktop/previewNavigate') {
      if (!current) reject()
      const contents = current.webContents
      const history = contents.navigationHistory
      if (payload.action === 'back' && history.canGoBack()) history.goBack()
      else if (payload.action === 'forward' && history.canGoForward()) history.goForward()
      else if (payload.action === 'reload') contents.reload()
      else if (payload.action === 'outside') {
        const { shell } = await electron()
        const url = contents.getURL(), page = pages.get(current)
        if (page) { if (await shell.openPath(await page.file(url))) reject() }
        else if (webLink(url)) await shell.openExternal(url)
        else reject()
      }
      return {}
    }
    const page = payload.page ? createLocalPage(payload.page) : null
    const address = page?.url ?? payload.url
    const local = localAddress(address)
    const allowed = page ? pageAddress : url => local ? localAddress(url)?.origin === local.origin : publicAddress(url)
    const loadable = page ? pageResource : allowed
    if (operation !== 'desktop/previewWeb' || !allowed(address) ||
      typeof payload.id !== 'string' || !/^[\w-]{1,128}$/u.test(payload.id)) reject()
    const version = generation
    const { WebContentsView, session } = await electron()
    if (generation !== version || guests.has(payload.id) || signal.aborted || window.isDestroyed()) reject()
    const profile = session.fromPartition('vora-preview-' + randomUUID(), { cache: false })
    profile.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
    profile.setPermissionCheckHandler(() => false)
    profile.setDevicePermissionHandler(() => false)
    profile.on('will-download', event => event.preventDefault())
    profile.webRequest.onBeforeRequest(({ url }, callback) => callback({ cancel: !loadable(url) }))
    if (page) profile.protocol.handle(pageScheme, page.respond)
    const view = new WebContentsView({ webPreferences: {
      session: profile, sandbox: true, nodeIntegration: false, contextIsolation: true,
      webSecurity: true, webviewTag: false, plugins: false, navigateOnDragDrop: false,
      devTools: false, disableDialogs: true, allowRunningInsecureContent: false,
    } })
    guests.set(payload.id, view)
    if (page) pages.set(view, page)
    const contents = view.webContents
    const tell = event => { if (guests.get(payload.id) === view) window.webContents.send('vora:event', { ...event, id: payload.id }) }
    let acted = -Infinity
    // Where this guest may not go itself, the user may still want to: the workspace opens it beside.
    // An address a page on this computer has put together could carry what it read: the user sees it before it is asked for.
    // A page of the public web gets nowhere but to other such pages.
    const elsewhere = async url => {
      if (Date.now() - acted > GESTURE_MS || !webLink(url) || !page && !local && !publicAddress(url)) return
      acted = -Infinity
      const held = page ? !await page.links(contents.getURL(), url) : false
      tell({ type: 'preview.open', url, ...(held && { held }) })
    }
    if (page) contents.once('destroyed', page.close)
    const abort = () => { if (guests.get(payload.id) === view) release(payload.id) }
    try {
      signal.addEventListener('abort', abort, { once: true })
      contents.on('input-event', (_event, input) => { if (gestures.has(input.type)) acted = Date.now() })
      contents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')
      contents.setWindowOpenHandler(({ url }) => {
        void elsewhere(url)
        return { action: 'deny' }
      })
      contents.on('will-attach-webview', event => event.preventDefault())
      for (const name of ['will-navigate', 'will-redirect']) {
        contents.on(name, (event, url) => {
          if (allowed(url)) return
          event.preventDefault()
          if (name === 'will-navigate') void elsewhere(url)
        })
      }
      contents.on('did-navigate', (_event, url) => {
        if (allowed(url)) tell({ type: 'preview.url', url: page ? page.name(url) : url })
      })
      contents.on('page-title-updated', (_event, title) => tell({ type: 'preview.title', title: title.slice(0, 200) }))
      place(view, payload.bounds)
      await contents.loadURL(address)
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
