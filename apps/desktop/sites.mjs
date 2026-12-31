/**
 * The platforms' own pages, one per platform, each on a profile of its own that outlives the app. Host opens them, sends
 * them to an address and runs its reading in them; the window only says where one shows and asks it to load again.
 */
import { stageArea } from './preview.mjs'

const DOMAINS = { douyin: 'douyin.com', xiaohongshu: 'xiaohongshu.com' }
// The sign-in panel is laid out for a desktop window. A narrower stage shows the page smaller, never cut.
const WIDE = 1100
// A page nobody looks at still lays itself out, so what it renders can be read.
const UNSEEN = { x: 0, y: 0, width: 1280, height: 800 }

function fail(code) { return Object.assign(new Error(code), { code }) }

function belongs(platform, value) {
  if (!URL.canParse(value)) return false
  const { protocol, hostname, username, password } = new URL(value)
  return protocol === 'https:' && !username && !password && (hostname === DOMAINS[platform] || hostname.endsWith('.' + DOMAINS[platform]))
}

/**
 * @param {object} services The window that shows them, and a lazy Electron loader injected for policy tests.
 * @returns {{ host: (operation: string, payload: object) => Promise<unknown>, request: (operation: string, payload: object) => object, close: () => void }}
 *   `host` serves the Host's calls, `request` the renderer's.
 */
export function createSites({ window, electron = () => import('electron') }) {
  const views = new Map()
  const opening = new Map()
  let closed = false

  function release(platform) {
    const view = views.get(platform)
    if (!view) return
    views.delete(platform)
    if (!window.isDestroyed()) window.contentView.removeChildView(view)
    // Gone with its process, a view has no contents left to close.
    if (view.webContents && !view.webContents.isDestroyed()) view.webContents.close({ waitForBeforeUnload: false })
  }

  const profile = async platform => (await electron()).session.fromPartition('persist:vora-content-' + platform)

  async function create(platform) {
    const { WebContentsView } = await electron()
    const session = await profile(platform)
    if (closed || window.isDestroyed()) throw fail('site-closed')
    session.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
    session.setPermissionCheckHandler(() => false)
    session.setDevicePermissionHandler(() => false)
    session.removeAllListeners('will-download')
    session.on('will-download', event => event.preventDefault())
    const view = new WebContentsView({ webPreferences: {
      session, sandbox: true, nodeIntegration: false, contextIsolation: true, webSecurity: true, webviewTag: false,
      plugins: false, navigateOnDragDrop: false, devTools: false, disableDialogs: true, allowRunningInsecureContent: false,
      // Covered by another window, a throttled page stops painting and its sign-in code stays blank.
      backgroundThrottling: false,
    } })
    const contents = view.webContents
    contents.setAudioMuted(true)
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-attach-webview', event => event.preventDefault())
    for (const name of ['will-navigate', 'will-redirect']) {
      contents.on(name, event => { if (event.isMainFrame !== false && !belongs(platform, event.url)) event.preventDefault() })
    }
    contents.on('dom-ready', () => fit(view))
    contents.on('render-process-gone', () => { if (views.get(platform) === view) release(platform) })
    view.setVisible(false)
    view.setBounds(UNSEEN)
    window.contentView.addChildView(view)
    views.set(platform, view)
  }

  function fit(view) {
    if (!view.webContents.isDestroyed()) view.webContents.setZoomFactor(Math.min(1, view.getBounds().width / WIDE))
  }

  function contentsOf(platform) {
    const contents = views.get(platform)?.webContents
    if (!contents || contents.isDestroyed()) throw fail('site-closed')
    return contents
  }

  /** Settles with `work`, or fails once the document it runs in is gone: such a call would never answer. */
  function during(contents, events, work) {
    return new Promise((resolve, reject) => {
      const listeners = [...events, ['render-process-gone', () => fail('site-closed')], ['destroyed', () => fail('site-closed')]].map(([name, reason]) => [name, (...args) => {
        const error = reason(...args)
        if (error) finish(reject, error)
      }])
      function finish(settle, value) {
        for (const [name, listener] of listeners) contents.off(name, listener)
        settle(value)
      }
      for (const [name, listener] of listeners) contents.on(name, listener)
      work(value => finish(resolve, value), error => finish(reject, error))
    })
  }

  // The page is there once its document is: pictures may still be on their way. A first visit answers with a stub that
  // reloads itself, which aborts the load it interrupts without failing the visit.
  const visit = (contents, url) => during(contents, [
    ['did-fail-load', (_event, code, _why, _url, isMainFrame) => isMainFrame && code !== -3 && fail('site-unreachable')],
  ], done => {
    contents.once('dom-ready', () => done(null))
    contents.loadURL(url).catch(() => { /* Told by did-fail-load. */ })
  })

  const run = (contents, code) => during(contents, [['did-navigate', () => fail('site-moved')]],
    (done, failed) => { contents.mainFrame.executeJavaScript(code).then(done, () => failed(fail('site-script'))) })

  async function host(operation, { platform, url, code }) {
    if (closed || !Object.hasOwn(DOMAINS, platform)) throw fail('access-denied')
    if (operation === 'site/open') {
      if (!views.has(platform)) {
        if (!opening.has(platform)) opening.set(platform, create(platform).finally(() => opening.delete(platform)))
        await opening.get(platform)
      }
      return null
    }
    if (operation === 'site/close') { release(platform); return null }
    if (operation === 'site/clear') {
      release(platform)
      const session = await profile(platform)
      await Promise.all([session.clearStorageData(), session.clearCache()])
      return null
    }
    const contents = contentsOf(platform)
    if (operation === 'site/visit') {
      if (!belongs(platform, url)) throw fail('access-denied')
      await visit(contents, url)
      return { url: contents.getURL() }
    }
    if (operation === 'site/run' && typeof code === 'string') return { value: await run(contents, code), url: contents.getURL() }
    throw fail('unsupported-operation')
  }

  function request(operation, { platform, bounds }) {
    if (operation === 'desktop/site/place') {
      const view = views.get(platform)
      if (!view) { if (bounds === null) return {}; throw fail('not-found') }
      if (bounds === null) { view.setVisible(false); return {} }
      view.setBounds(stageArea(window, bounds))
      fit(view)
      if (!view.getVisible()) {
        // Above whatever the workspace attached since.
        window.contentView.addChildView(view)
        view.setVisible(true)
      }
      return {}
    }
    if (operation === 'desktop/site/reload') { contentsOf(platform).reload(); return {} }
    throw fail('unsupported-operation')
  }

  return { host, request, close() { closed = true; for (const platform of [...views.keys()]) release(platform) } }
}
