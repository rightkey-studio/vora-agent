import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mock, test } from 'node:test'
import { accessoryOn, createCompanion, readSettings } from './index.mjs'
import { place, sizes } from './place.mjs'
import { createWatch } from './watch.mjs'

const area = { x: 0, y: 25, width: 1512, height: 900 }
const settled = () => new Promise(resolve => setImmediate(resolve))

test('all of her stays on the screen, and her bubble has room', () => {
  for (const scale of [50, 100, 200]) {
    const { width, window } = sizes(scale)
    for (const at of [null, { x: -900, y: -900 }, { x: 9000, y: 9000 }, { x: 700, y: 500 }]) {
      const spot = place(at, scale, area)
      assert(spot.at.x - width / 2 >= area.x && spot.at.x + width / 2 <= area.x + area.width)
      assert(spot.at.y <= area.y + area.height)
      assert.deepEqual([spot.bounds.width, spot.bounds.height], [window.width, window.height])
    }
    // Beside her the widest bubble (256) starts at .24 of her height from the middle.
    assert(window.width / 2 >= .24 * sizes(scale).height + 256)
  }
  assert.equal(place(null, 100, area).side, 'above')
  assert.equal(place({ x: 80, y: 600 }, 100, area).side, 'right')
  assert.equal(place({ x: 1430, y: 600 }, 100, area).side, 'left')
  assert.equal(place({ x: 700, y: 30 }, 100, area).side, 'right')
})

test('another size leaves her standing where she stood', () => {
  const at = { x: 700, y: 700 }
  for (const scale of [50, 100, 150]) assert.deepEqual(place(at, scale, area).at, at)
})

test('the hat is for Christmas', () => {
  assert.equal(accessoryOn(new Date(2026, 11, 25))?.id, 'santa')
  assert.equal(accessoryOn(new Date(2026, 6, 1)), null)
})

test('settings that make no sense fall back to the defaults', t => {
  const dir = mkdtempSync(join(tmpdir(), 'vora-companion-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const file = join(dir, 'companion.json')
  assert.equal(readSettings(file).enabled, false)
  writeFileSync(file, JSON.stringify({ enabled: true, scale: 900, outfit: 'armour', at: { x: 'a', y: 1 } }))
  assert.deepEqual(readSettings(file), { enabled: true, outfit: 'tee', accessory: true, scale: 100, follow: true, greeted: false, at: null })
})

test('the watch follows her own chat only', async t => {
  mock.timers.enable({ apis: ['setTimeout'] })
  t.after(() => mock.timers.reset())
  const asked = [], heard = []
  let away = false
  const watch = createWatch({
    host: { async request(operation) {
      asked.push(operation)
      if (away) throw Object.assign(new Error('unavailable'), { code: 'unavailable' })
      return operation === 'partners/list' ? { partners: [{ id: 'p2', kind: 'own' }, { id: 'vora', kind: 'default' }], hidden: [] } : { messages: [] }
    } },
    onChat: chat => heard.push(chat),
  })
  watch.hostEvent({ type: 'chat-changed', chatId: 'vora' })
  assert.equal(asked.length, 0)
  watch.start()
  await settled()
  assert.deepEqual(asked.splice(0), ['partners/list', 'partners/chat'])
  for (const event of [{ chatId: 'p2' }, { chatId: 'vora', kind: 'delta' }]) watch.hostEvent({ type: 'chat-changed', ...event })
  mock.timers.tick(1000)
  await settled()
  assert.equal(asked.length, 0)
  for (let i = 0; i < 5; i++) watch.hostEvent({ type: 'chat-changed', chatId: 'vora', kind: 'reply' })
  mock.timers.tick(200)
  await settled()
  assert.deepEqual(asked.splice(0), ['partners/chat'])
  // The Host went away: she shows nothing, and asks again later.
  away = true
  watch.hostEvent({ type: 'host.status', state: 'restarting' })
  assert.equal(heard.at(-1), null)
  watch.hostEvent({ type: 'host.status', state: 'ready' })
  mock.timers.tick(200)
  await settled()
  away = false
  mock.timers.tick(3000)
  await settled()
  assert.deepEqual(heard.at(-1), { messages: [] })
  watch.stop()
  asked.length = 0
  watch.hostEvent({ type: 'chat-changed', chatId: 'vora', kind: 'reply' })
  mock.timers.tick(5000)
  assert.equal(asked.length, 0)
})

/** The parts of Electron she uses, with a pointer the test moves. */
function desk(t, platform = 'darwin') {
  const dir = mkdtempSync(join(tmpdir(), 'vora-companion-'))
  const windows = [], did = []
  const main = Object.assign(new EventEmitter(), { focused: false, isFocused() { return this.focused }, turn(focused) { this.focused = focused; this.emit(focused ? 'focus' : 'blur') } })
  const cursor = { x: 0, y: 0 }
  class BrowserWindow extends EventEmitter {
    constructor(options) {
      super()
      Object.assign(this, { options, sent: [], through: null, gone: false, shown: null, everywhere: false })
      this.box = { x: options.x, y: options.y, width: options.width, height: options.height }
      this.webContents = Object.assign(new EventEmitter(), { mainFrame: {}, setWindowOpenHandler() {}, send: (_channel, value) => this.sent.push(value), setZoomMode: mode => { this.zoom = { mode } }, setZoomLevel: level => { this.zoom.level = level } })
      windows.push(this)
    }
    setAlwaysOnTop(enabled, level) { this.topLevel = enabled ? level : null }
    setVisibleOnAllWorkspaces() { this.everywhere = true }
    setIgnoreMouseEvents(value) { this.through = value }
    setBounds(box) { this.box = { ...box } }
    getBounds() { return this.box }
    loadURL(url) { this.url = url; return Promise.resolve() }
    show() { this.shown = 'active' }
    showInactive() { this.shown = 'inactive' }
    hide() { this.shown = null }
    moveTop() { this.raises = (this.raises ?? 0) + 1 }
    isDestroyed() { return this.gone }
    destroy() { this.gone = true }
  }
  const ipcMain = new EventEmitter()
  const screen = Object.assign(new EventEmitter(), { getCursorScreenPoint: () => ({ ...cursor }), getPrimaryDisplay: () => ({ workArea: area }), getDisplayNearestPoint: () => ({ workArea: area }) })
  mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  const file = join(dir, 'companion.json')
  const companion = createCompanion({
    electron: { BrowserWindow, screen, ipcMain }, main, file, session: {}, lang: 'zh', platform,
    host: { request: async operation => operation === 'partners/list' ? { partners: [{ id: 'vora', kind: 'default' }], hidden: [] } : { messages: [] } },
    openChat: () => did.push('chat'), openSettings: () => did.push('settings'), emit: event => did.push(event.view ?? event), onChange() {},
  })
  t.after(() => { companion.close(); mock.timers.reset(); rmSync(dir, { recursive: true }) })
  const say = (message, window = windows[0], from = {}) => ipcMain.emit('vora:companion', { sender: window.webContents, senderFrame: window.webContents.mainFrame, ...from }, message)
  return { companion, main, windows, did, cursor, say, kept: () => JSON.parse(readFileSync(file, 'utf8')), tick: (ms = 40) => mock.timers.tick(ms) }
}

test('she is away until turned on, and comes without taking the focus', t => {
  const { companion, windows, say } = desk(t)
  companion.start()
  assert.equal(windows.length, 0)
  companion.request('set', { enabled: true })
  const [window] = windows
  assert.equal(window.options.focusable, false)
  assert.equal(window.through, true)
  assert.equal(window.shown, null)
  say({ type: 'ready' })
  assert.equal(window.shown, 'inactive')
  assert(window.sent.some(event => event.type === 'greet'))
  companion.request('set', { enabled: false })
  assert(window.gone)
  companion.request('set', { enabled: true })
  say({ type: 'ready' }, windows[1])
  assert(!windows[1].sent.some(event => event.type === 'greet'))
})

test('the mouse goes through except where she is drawn, and she can be carried', t => {
  const { companion, windows, say, cursor, tick, kept } = desk(t)
  companion.request('set', { enabled: true })
  say({ type: 'ready' })
  const [window] = windows
  say({ type: 'over', over: true })
  assert.equal(window.through, false)
  const before = { ...window.box }
  Object.assign(cursor, { x: 1300, y: 700 })
  say({ type: 'drag', on: true })
  Object.assign(cursor, { x: 1000, y: 600 })
  tick()
  assert.deepEqual([window.box.x - before.x, window.box.y - before.y], [-300, -100])
  assert.deepEqual([window.box.width, window.box.height], [before.width, before.height])
  say({ type: 'over', over: false })
  assert.equal(window.through, false, 'she is still in the hand')
  say({ type: 'drag', on: false })
  assert.equal(window.through, true)
  assert(kept().at.x > 0)
})

for (const platform of ['darwin', 'win32']) test(`her menu opens beside her, changes what it says and closes (${platform})`, t => {
  const { companion, windows, say, did, tick } = desk(t, platform)
  companion.request('set', { enabled: true })
  say({ type: 'ready' })
  say({ type: 'over', over: true })
  const [her, menu] = windows
  assert.equal(her.topLevel, platform === 'win32' ? 'pop-up-menu' : 'floating')
  assert.equal(menu.topLevel, 'pop-up-menu')
  assert.match(menu.url, /companion-menu\.html$/)
  assert.deepEqual([menu.options.focusable, menu.shown, menu.through], [true, null, true])
  // Asked for before its page is there, it opens as soon as it is.
  say({ type: 'menu' })
  assert.equal(menu.shown, null)
  say({ type: 'ready' }, menu)
  assert.equal(menu.raises, 1)
  assert.deepEqual([menu.shown, menu.through, menu.box], ['active', false, area])
  const { figure, view, accessory } = menu.sent.at(-1)
  assert.equal(figure.x + area.x + figure.width / 2, her.box.x + her.box.width / 2)
  assert.equal(figure.y + area.y + figure.height, her.box.y + her.box.height)
  assert.equal(view.outfit, 'tee')
  assert.equal(accessory, accessoryOn(new Date())?.id ?? null)

  say({ type: 'set', changes: { outfit: 'hoodie' } }, menu)
  say({ type: 'set', changes: { scale: 150 } }, menu)
  say({ type: 'set', changes: { follow: false } }, menu)
  for (const changes of [{ scale: 900 }, { at: null }, {}, null]) say({ type: 'set', changes }, menu)
  assert.deepEqual(companion.request('get', {}), { enabled: true, outfit: 'hoodie', accessory: true, scale: 150, follow: false })
  assert.equal(her.box.height, sizes(150).window.height)

  // The user went to another window: the page closes the menu, and the mouse goes through at once.
  menu.emit('blur')
  assert.equal(menu.sent.at(-1).type, 'close')
  say({ type: 'closed' }, menu)
  assert.equal(menu.through, true)
  tick(200)
  assert.equal(menu.shown, null)
  say({ type: 'set', changes: { outfit: 'tee' } }, menu)
  assert.equal(companion.request('get', {}).outfit, 'hoodie')

  say({ type: 'menu' })
  assert.equal(windows.length, 2)
  assert.equal(menu.raises, 2)
  say({ type: 'chat' }, menu)
  assert.equal(did.at(-1), 'chat')
  say({ type: 'menu' })
  say({ type: 'away' }, menu)
  assert.equal(companion.enabled, false)
  assert(her.gone && menu.gone)
})

test('she knows when the user is in her chat: it is on the page and the window has the focus', async t => {
  const { companion, main, windows, say, tick } = desk(t)
  companion.request('set', { enabled: true })
  say({ type: 'ready' })
  const told = () => windows[0].sent.filter(event => event.type === 'here').map(event => event.here)
  main.turn(true)
  companion.request('sight', { chatIds: ['p2', 'vora'] })
  await settled()
  assert.deepEqual(told(), [false, true])
  // Switching away and straight back is not leaving.
  main.turn(false)
  tick(300)
  main.turn(true)
  tick(2000)
  assert.deepEqual(told(), [false, true])
  // Another chat in the same window is.
  companion.request('sight', { chatIds: ['p2'] })
  tick(700)
  assert.deepEqual(told(), [false, true, false])
  companion.request('sight', { chatIds: ['vora'] })
  // Her own menu takes the focus only for a while.
  say({ type: 'over', over: true })
  say({ type: 'menu' })
  say({ type: 'ready' }, windows[1])
  main.turn(false)
  tick(2000)
  assert.equal(told().at(-1), true)
  say({ type: 'closed' }, windows[1])
  tick(700)
  assert.equal(told().at(-1), false)
  assert.throws(() => companion.request('sight', {}), { code: 'invalid-argument' })
})

test('a voice message on her bubble is played by the main window, which tells how far it is', async t => {
  const { companion, windows, say, did } = desk(t)
  companion.request('set', { enabled: true })
  await settled()
  say({ type: 'ready' })
  did.length = 0
  say({ type: 'voice', id: 'm1' })
  say({ type: 'voice', id: 7 })
  assert.deepEqual(did, [{ type: 'desktop.companion.play', chatId: 'vora', id: 'm1' }])
  companion.request('sound', { id: 'm1', playing: true, at: .5 })
  assert.deepEqual(windows[0].sent.at(-1), { type: 'sound', id: 'm1', playing: true, at: .5 })
})

test('zooming the main window leaves her and her menu as they are', t => {
  const { companion, windows, say } = desk(t)
  companion.request('set', { enabled: true })
  say({ type: 'ready' })
  say({ type: 'over', over: true })
  assert.deepEqual(windows.map(window => window.zoom), [{ mode: 'manual', level: 0 }, { mode: 'manual', level: 0 }])
})

test('what differs between the systems is set for each', t => {
  const mac = desk(t)
  mac.companion.request('set', { enabled: true })
  assert.equal(mac.windows[0].options.type, 'panel')
  assert.equal(mac.windows[0].everywhere, true)
  mock.timers.reset()
  const windows = desk(t, 'win32')
  windows.companion.request('set', { enabled: true })
  const { options, everywhere } = windows.windows[0]
  assert.deepEqual([options.type, options.thickFrame, options.roundedCorners, everywhere], [undefined, false, false, false])
})

test('only her own page is heard, and only settings of the page are taken', t => {
  const { companion, windows, say, did } = desk(t)
  companion.request('set', { enabled: true })
  did.length = 0
  say({ type: 'chat' }, windows[0], { sender: {} })
  say({ type: 'chat' }, windows[0], { senderFrame: {} })
  say({ type: 'constructor' })
  say(null)
  assert.deepEqual(did, [])
  for (const bad of [{}, { greeted: true }, { at: { x: 1, y: 1 } }, { scale: 20 }, { outfit: 'x' }]) assert.throws(() => companion.request('set', bad), { code: 'invalid-argument' })
  assert.throws(() => companion.request('open', {}), { code: 'invalid-argument' })
})
