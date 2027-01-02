/**
 * 桌面伙伴: Vora as a small figure on the desktop, in a clear window over the others (docs/desktop-companion).
 *
 * The window lets the mouse through wherever nothing is drawn. The page knows where that is, so it is told where the
 * pointer is and answers whether it lies on something.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import catalog from '../../../packages/companion/catalog.json' with { type: 'json' }
import { wearOf } from '../../../packages/companion/wear.mjs'
import { seasonAt } from '../../../packages/theme/season/calendar.mjs'
import { clearWindow } from './clear-window.mjs'
import { labels } from './labels.mjs'
import { createMenuWindow } from './menu.mjs'
import { place, sizes } from './place.mjs'
import { createWatch } from './watch.mjs'

export const companionEntry = 'vora-ui://app/companion.html'
/** Off until the user turns it on. */
const defaults = { enabled: false, outfit: catalog.outfits[0].id, accessory: true, scale: 100, follow: true, greeted: false, at: null }
const POLL_MS = 33
const DAY_CHECK_MS = 10 * 60_000
/** Switching windows back and forth is not leaving the chat. */
const LEAVE_MS = 600

const point = value => value && Number.isFinite(value.x) && Number.isFinite(value.y) ? { x: Math.round(value.x), y: Math.round(value.y) } : null
const valid = {
  enabled: value => typeof value === 'boolean',
  accessory: value => typeof value === 'boolean',
  follow: value => typeof value === 'boolean',
  greeted: value => typeof value === 'boolean',
  outfit: value => catalog.outfits.some(row => row.id === value),
  scale: value => Number.isInteger(value) && value >= catalog.scale.min && value <= catalog.scale.max,
  at: value => value === null || point(value) !== null,
}
const OPEN_TO_PAGE = ['enabled', 'outfit', 'accessory', 'scale', 'follow']

/** @returns {typeof defaults} What was kept, with the defaults for what is missing or makes no sense. */
export function readSettings(file) {
  let kept = {}
  try { kept = JSON.parse(readFileSync(file, 'utf8')) } catch (error) {
    if (error.code !== 'ENOENT') console.error('companion: unreadable settings ignored')
  }
  return Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, kept && Object.hasOwn(kept, key) && valid[key](kept[key]) ? kept[key] : value]))
}

/** @returns {string | null} The season of a day, if she has something to wear in it. */
export function dressedFor(date) {
  const id = seasonAt(date)?.id
  return wearOf(id) ? id : null
}

/**
 * @param {object} options
 * @param {object} options.electron `BrowserWindow`, `screen` and `ipcMain`.
 * @param {Electron.BrowserWindow} options.main The main window. While it has the focus and shows Vora's chat, she tells nothing of it.
 * @param {string} options.file Where the settings are kept.
 * @param {Electron.Session} options.session Session that serves the page.
 * @param {'zh' | 'en'} options.lang
 * @param {object} options.host Host supervisor.
 * @param {() => void} options.openChat Shows Vora's chat in the main window.
 * @param {() => void} options.openSettings
 * @param {(event: object) => void} options.emit Tells the main page `{ type: 'desktop.companion', view }` when a setting changed, and
 *   `{ type: 'desktop.companion.play', chatId, id }` when the user pressed a voice message on her bubble.
 * @param {() => void} [options.onChange] A setting changed.
 * @param {NodeJS.Platform} [options.platform]
 */
export function createCompanion({ electron, main, file, session, lang, host, openChat, openSettings, emit, onChange = () => {}, platform = process.platform }) {
  const { BrowserWindow, screen, ipcMain } = electron
  const settings = readSettings(file)
  let window = null
  let ready = false
  let chat = null
  let hasChat = false
  let chatId = null
  let inSight = []
  let here = false
  let leaving = null
  let poll = null
  let day = null
  let cursor = null
  let drag = null
  let over = false
  let side = 'above'
  let closed = false

  const send = event => { if (ready && window && !window.isDestroyed()) window.webContents.send('vora:companion', event) }
  const menu = createMenuWindow({ BrowserWindow, session, platform, chosen: {
    chat: () => openChat(),
    settings: () => openSettings(),
    away: () => set({ enabled: false }),
    set(changes) { if (allowed(changes)) set(changes) },
  }, onClose: () => consider() })
  const watch = createWatch({ host, onChat(next, id) {
    chat = next
    hasChat = true
    if (id) {
      chatId = id
      consider()
    }
    send({ type: 'chat', chat })
  } })
  const view = () => Object.fromEntries(OPEN_TO_PAGE.map(key => [key, settings[key]]))

  /** Whether the user is in Vora's chat: coming there counts at once, leaving it a moment later. */
  function consider() {
    clearTimeout(leaving)
    const now = main.isFocused() && inSight.includes(chatId)
    if (now === here) return
    const settle = () => {
      here = now
      send({ type: 'here', here })
    }
    if (now) settle()
    // Her own menu takes the keys for a while; it asks again when it closes.
    else leaving = setTimeout(() => { if (!menu.opened) settle() }, LEAVE_MS)
  }
  for (const name of ['focus', 'blur']) main.on(name, consider)

  function save(changes) {
    const next = { ...settings, ...changes }
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    writeFileSync(file + '.tmp', JSON.stringify(next) + '\n', { mode: 0o600 })
    renameSync(file + '.tmp', file)
    Object.assign(settings, next)
  }

  function look() {
    send({ type: 'look', lang, outfit: settings.outfit, season: settings.accessory ? dressedFor(new Date()) : null, follow: settings.follow, height: sizes(settings.scale).height, side })
  }
  const areaAt = at => (at ? screen.getDisplayNearestPoint(at) : screen.getPrimaryDisplay()).workArea
  /** Puts the window where she stands. The whole box is set each time: moving alone changes its size on scaled Windows displays. */
  function stand(at = settings.at) {
    const spot = place(at, settings.scale, areaAt(at))
    window.setBounds(spot.bounds)
    if (spot.side !== side) {
      side = spot.side
      look()
    }
    return spot.at
  }
  const letThrough = () => window.setIgnoreMouseEvents(!over && !drag)

  function track() {
    if (!window || window.isDestroyed()) return
    const now = screen.getCursorScreenPoint()
    if (cursor && now.x === cursor.x && now.y === cursor.y) return
    cursor = now
    if (drag) return void (drag.at = stand({ x: now.x + drag.dx, y: now.y + drag.dy }))
    const { x, y } = window.getBounds()
    send({ type: 'cursor', x: now.x - x, y: now.y - y })
  }
  const heard = {
    ready() {
      ready = true
      look()
      send({ type: 'here', here })
      if (hasChat) send({ type: 'chat', chat })
      if (!settings.greeted) {
        send({ type: 'greet' })
        save({ greeted: true })
      }
      cursor = null
      window.showInactive()
    },
    over(message) {
      over = message.over === true
      // Her menu is ready by the time the user asks for it.
      if (over) menu.prepare()
      letThrough()
    },
    drag({ on }) {
      if (on === true) {
        const from = screen.getCursorScreenPoint()
        const { x, y } = window.getBounds()
        const { foot } = sizes(settings.scale)
        drag = { dx: x + foot.x - from.x, dy: y + foot.y - from.y, at: null }
      } else if (drag) {
        const { at } = drag
        drag = null
        if (at) save({ at })
      }
      letThrough()
    },
    chat: () => openChat(),
    voice({ id }) { if (chatId && typeof id === 'string') emit({ type: 'desktop.companion.play', chatId, id }) },
    menu: () => openMenu(),
  }
  function hear(event, message) {
    if (menu.hear(event, message)) return
    if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) return
    if (typeof message?.type === 'string' && Object.hasOwn(heard, message.type)) heard[message.type](message)
  }
  ipcMain.on('vora:companion', hear)

  function openMenu() {
    const { width, height } = sizes(settings.scale)
    const box = window.getBounds()
    const figure = { x: Math.round(box.x + (box.width - width) / 2), y: box.y + box.height - height, width, height }
    const workArea = areaAt({ x: figure.x + Math.round(width / 2), y: figure.y + height })
    menu.open(workArea, {
      lang, view: view(), season: dressedFor(new Date()),
      figure: { ...figure, x: figure.x - workArea.x, y: figure.y - workArea.y },
    })
  }

  const again = () => { if (window && !window.isDestroyed()) stand() }
  function open() {
    if (window || closed) return
    const spot = place(settings.at, settings.scale, areaAt(settings.at))
    side = spot.side
    window = clearWindow(BrowserWindow, { bounds: spot.bounds, session, focusable: false, platform })
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', event => event.preventDefault())
    const opened = window
    window.webContents.on('render-process-gone', (_event, { reason }) => {
      console.error('companion: the page ended', reason)
      if (window === opened) set({ enabled: false })
    })
    window.loadURL(companionEntry).catch(error => { if (window === opened) console.error('companion: the page did not load', error.code) })
    poll = setInterval(track, POLL_MS)
    day = setInterval(look, DAY_CHECK_MS)
    for (const name of ['display-removed', 'display-added', 'display-metrics-changed']) screen.on(name, again)
    watch.start()
  }
  function dismiss() {
    if (!window) return
    watch.stop()
    menu.dismiss()
    clearInterval(poll)
    clearInterval(day)
    for (const name of ['display-removed', 'display-added', 'display-metrics-changed']) screen.off(name, again)
    const old = window
    window = null
    ready = hasChat = over = false
    chat = drag = cursor = null
    if (!old.isDestroyed()) old.destroy()
  }

  const allowed = changes => {
    const keys = Object.keys(changes ?? {})
    return keys.length > 0 && keys.every(key => OPEN_TO_PAGE.includes(key) && valid[key](changes[key]))
  }
  /** Applies and keeps changes, wherever they were made. */
  function set(changes) {
    save(changes)
    if ('enabled' in changes) settings.enabled ? open() : dismiss()
    if (window && ('outfit' in changes || 'accessory' in changes || 'follow' in changes || 'scale' in changes)) {
      if ('scale' in changes) stand()
      look()
    }
    emit({ type: 'desktop.companion', view: view() })
    onChange()
  }

  return {
    label: labels[lang].show,
    get enabled() { return settings.enabled },
    start() { if (settings.enabled) open() },
    toggle: () => set({ enabled: !settings.enabled }),
    hostEvent: watch.hostEvent,
    /** `get` and `set` of the settings page; `sight` names the chats the main window shows, `sound` tells how the voice message she was asked for plays. */
    request(operation, payload) {
      if (operation === 'get' && !Object.keys(payload).length) return view()
      if (operation === 'set' && allowed(payload)) {
        set(payload)
        return view()
      }
      if (operation === 'sight' && Array.isArray(payload.chatIds)) {
        inSight = payload.chatIds
        consider()
        return true
      }
      if (operation === 'sound' && typeof payload.id === 'string') {
        send({ ...payload, type: 'sound' })
        return true
      }
      throw Object.assign(new Error('invalid-argument'), { code: 'invalid-argument' })
    },
    close() {
      closed = true
      clearTimeout(leaving)
      for (const name of ['focus', 'blur']) main.off(name, consider)
      dismiss()
      ipcMain.off('vora:companion', hear)
    },
  }
}
