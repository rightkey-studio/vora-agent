/** The platforms' own pages: where they may go, what they may do, and when they show. */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import { createSites } from './sites.mjs'

function setup() {
  const attached = [], sessions = new Map()
  const window = { isDestroyed: () => false, getContentSize: () => [1200, 900], contentView: {
    addChildView: view => { if (attached.includes(view)) attached.splice(attached.indexOf(view), 1); attached.push(view) },
    removeChildView: view => attached.splice(attached.indexOf(view), 1),
  } }
  const session = partition => {
    if (!sessions.has(partition)) sessions.set(partition, Object.assign(new EventEmitter(), {
      cleared: 0, setPermissionRequestHandler(ask) { this.ask = ask }, setPermissionCheckHandler(check) { this.check = check }, setDevicePermissionHandler() {},
      async clearStorageData() { this.cleared++ }, async clearCache() {},
    }))
    return sessions.get(partition)
  }
  const views = []
  class WebContentsView {
    constructor({ webPreferences }) {
      this.preferences = webPreferences
      this.webContents = Object.assign(new EventEmitter(), {
        closed: false, url: '', zoom: 1, reloads: 0, answer: async () => 'ok', isDestroyed() { return this.closed }, close() { this.closed = true; this.emit('destroyed') },
        setAudioMuted() {}, setWindowOpenHandler(open) { this.openWindow = open }, setZoomFactor(zoom) { this.zoom = zoom }, reload() { this.reloads++ }, getURL() { return this.url },
        async loadURL(url) { this.url = url; setImmediate(() => (this.fails ? this.emit('did-fail-load', {}, -106, '', url, true) : this.emit('dom-ready'))) },
        mainFrame: { executeJavaScript: code => this.webContents.answer(code) },
      })
      views.push(this)
    }
    setVisible(visible) { this.visible = visible }
    getVisible() { return this.visible }
    setBounds(bounds) { this.bounds = bounds }
    getBounds() { return this.bounds }
  }
  const sites = createSites({ window, electron: async () => ({ WebContentsView, session: { fromPartition: session } }) })
  const douyin = { platform: 'douyin' }
  return { sites, attached, views, session, host: (operation, more) => sites.host('site/' + operation, { ...douyin, ...more }), page: (operation, more) => sites.request('desktop/site/' + operation, { ...douyin, ...more }) }
}

test('a platform page keeps to its platform and is granted nothing', async () => {
  const { host, views, session } = setup()
  await Promise.all([host('open'), host('open')])
  assert.equal(views.length, 1)
  const [{ webContents: contents, preferences }] = views, own = session('persist:vora-content-douyin')
  assert.deepEqual([preferences.sandbox, preferences.contextIsolation, preferences.nodeIntegration, preferences.backgroundThrottling], [true, true, false, false])
  own.ask(contents, 'openExternal', allowed => assert.equal(allowed, false))
  assert.equal(own.check(), false)
  assert.equal(contents.openWindow().action, 'deny')
  for (const [url, stopped] of [['https://www.douyin.com/user/self', false], ['https://sso.douyin.com/', false], ['https://douyin.com.evil.test/', true], ['http://www.douyin.com/', true], ['snssdk1128://', true]]) {
    let prevented = false
    contents.emit('will-navigate', { url, isMainFrame: true, preventDefault: () => { prevented = true } })
    assert.equal(prevented, stopped, url)
  }
  await assert.rejects(host('visit', { url: 'https://example.org/' }), { code: 'access-denied' })
  await assert.rejects(host('open', { platform: 'other' }), { code: 'access-denied' })
})

test('the Host visits and runs in the page, and hears when it is unreachable, moved or gone', async () => {
  const { host, views } = setup()
  await assert.rejects(host('run', { code: '1' }), { code: 'site-closed' })
  await host('open')
  const { webContents: contents } = views[0]
  assert.deepEqual(await host('visit', { url: 'https://www.douyin.com/' }), { url: 'https://www.douyin.com/' })
  assert.deepEqual(await host('run', { code: '1' }), { value: 'ok', url: 'https://www.douyin.com/' })
  contents.answer = () => new Promise(() => {})
  const lost = host('run', { code: '1' })
  contents.emit('did-navigate')
  await assert.rejects(lost, { code: 'site-moved' })
  contents.fails = true
  await assert.rejects(host('visit', { url: 'https://www.douyin.com/' }), { code: 'site-unreachable' })
  const dying = host('run', { code: '1' })
  contents.emit('render-process-gone')
  await assert.rejects(dying, { code: 'site-closed' })
  await assert.rejects(host('run', { code: '1' }), { code: 'site-closed' })
})

test('it shows where the window says, small enough to be whole, and signing out forgets its storage', async () => {
  const { sites, host, page, views, attached, session } = setup()
  const bounds = { x: 100, y: 50, width: 550, height: 700 }
  assert.deepEqual(page('place', { bounds: null }), {}, 'nothing to hide')
  assert.throws(() => page('place', { bounds }), { code: 'not-found' })
  await host('open')
  assert.equal(views[0].visible, false)
  page('place', { bounds })
  assert.deepEqual([views[0].visible, views[0].bounds, views[0].webContents.zoom], [true, bounds, .5])
  assert.throws(() => page('place', { bounds: { ...bounds, y: 0 } }))
  page('reload')
  assert.equal(views[0].webContents.reloads, 1)
  page('place', { bounds: null })
  assert.equal(views[0].visible, false)
  await host('clear')
  assert.deepEqual([views[0].webContents.closed, attached.length, session('persist:vora-content-douyin').cleared], [true, 0, 1])
  await host('open')
  sites.close()
  assert.deepEqual([views[1].webContents.closed, attached.length], [true, 0])
  await assert.rejects(host('open'), { code: 'access-denied' })
})
