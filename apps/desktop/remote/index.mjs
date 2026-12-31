/** Vora 移动端: lets the phones of the signed-in account use the partners on this computer. */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { voraOrigin } from '../../../packages/account/config.js'
import { RelayLink, RemoteHost } from '../../../packages/remote-link/src/index.js'
import { failure } from '../../host/state.mjs'
import { createVora } from '../canvas/vora.mjs'
import { findAndroid } from './android.mjs'
import { readDeviceKey } from './device-key.mjs'
import { createOffer } from './offer.mjs'
import { createKeepAwake } from './power.mjs'

/** Off until the user turns it on; the others only count while it is. */
const defaults = { enabled: false, awakeOnPower: true, awakeOnBattery: false }
const MIN_DELAY = 1000
const MAX_DELAY = 30_000
/** Why this computer's own keys are out of reach; only the user can change that. */
const withholding = ['locked', 'key-unavailable']
/** What the page shows for a connection that ended for good (packages/remote-link, FINAL). */
const ended = { signed_out: 'sign-in', removed: 'sign-in', replaced: 'replaced', version: 'outdated', protocol: 'failed' }

function readSettings(file) {
  let kept = {}
  try { kept = JSON.parse(readFileSync(file, 'utf8')) } catch (error) {
    if (error.code !== 'ENOENT') console.error('remote: unreadable settings ignored')
  }
  return Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, typeof kept?.[key] === 'boolean' ? kept[key] : value]))
}

/**
 * @param {object} options
 * @param {{ settings: string, key: string }} options.files Where the settings and the encrypted device key are kept.
 * @param {ReturnType<import('../canvas/token.mjs').createInterfaceToken>} options.account Who is signed in and their interface token. The Host's own token is
 *   never used: agents on this computer can read it.
 * @param {object} options.cipher System encryption (keychain.mjs).
 * @param {object} options.host Host supervisor.
 * @param {{ monitor: Electron.PowerMonitor, blocker: Electron.PowerSaveBlocker, findBattery: () => Promise<boolean> }} options.power
 * @param {ReturnType<import('./power.mjs').createLoginItem>} options.loginItem
 * @param {(url: string) => Promise<void>} options.openExternal
 * @param {string} options.version App version, which phones see.
 * @param {(event: object) => void} options.emit Tells the page `{ type: 'desktop.remote', view }`.
 * @param {string} [options.origin] Vora web origin.
 */
export function createRemote({ files, account, cipher, host, power, loginItem, openExternal, version, emit, origin = voraOrigin(), linkOptions = {}, ...transport }) {
  const settings = readSettings(files.settings)
  const vora = createVora({ account, origin, ...transport })
  const offer = createOffer(host)
  const awake = createKeepAwake(power)
  let link = null
  let linkOwner = null
  let withheld = null
  let asleep = false
  let closed = false
  let hasBattery = false
  let login = { enabled: false, blocked: false }

  const owner = () => account.view().account?.id ?? null

  // Someone who signed in before the app asked for an interface token is signed in without one.
  const signedIn = () => owner() !== null && account.issued()

  function state() {
    if (!settings.enabled) return 'off'
    if (!signedIn()) return 'sign-in'
    if (withheld) return withheld
    if (!link) return 'off'
    if (link.state === 'stopped') return ended[link.stopReason] ?? 'off'
    return link.state !== 'online' && link.failures > 1 ? 'offline' : link.state
  }
  const view = () => ({ ...settings, state: state(), signedIn: signedIn(), hasBattery, openAtLogin: login.enabled, loginBlocked: login.blocked })
  const changed = () => { if (!closed) emit({ type: 'desktop.remote', view: view() }) }

  async function getToken({ rejected }) {
    try { return await account.accessToken({ rejected }) } catch (error) {
      withheld = error.code === 'locked' ? 'locked' : null
      // Refused by the system or by Vora, asking again cannot help; anything else is tried again.
      throw withheld || error.code === 'signed-out' ? Object.assign(new Error(error.code), { code: 'SIGNED_OUT' }) : error
    }
  }

  function createLink() {
    const url = origin.replace(/^http/u, 'ws') + '/api/v1/vora/remote/ws'
    link = new RelayLink({ url, identity: readDeviceKey({ file: files.key, cipher }), getToken, app: version, platform: process.platform, minDelay: MIN_DELAY, maxDelay: MAX_DELAY, ...linkOptions })
    linkOwner = owner()
    new RemoteHost({ link, methods: offer.methods, topics: offer.topics,
      onError: (error, operation) => console.warn(`remote: ${operation} answered ${error?.code ?? 'an unexpected failure'}`) })
    link.listen(changed)
  }

  /**
   * Makes the connection what the settings, the account and the computer's sleep ask for.
   * @param {{ reason?: string, again?: boolean }} [options] `reason` tells phones why it ends; `again` also tries a
   *   connection that had ended for good.
   */
  function sync({ reason = 'quit', again = false } = {}) {
    if (closed) return
    const wanted = settings.enabled && !asleep && signedIn()
    if (link && (!wanted || linkOwner !== owner())) {
      link.stop(reason)
      // One link per account: it remembers what phones asked, also over a sleep.
      if (linkOwner !== owner()) link = null
    }
    if (again) withheld = null
    if (wanted && !withheld) {
      try {
        if (!link) createLink()
        if (link.state === 'stopped' && (again || !link.stopReason)) link.start()
      } catch (error) {
        if (!withholding.includes(error.code)) throw error
        withheld = error.code
      }
    }
    awake.apply({ onPower: settings.enabled && settings.awakeOnPower, onBattery: settings.enabled && settings.awakeOnBattery })
    changed()
  }

  const slept = () => { asleep = true; sync({ reason: 'sleep' }) }
  const woke = () => {
    asleep = false
    // The system does not always say that it is about to sleep; what is left of a connection then is no good.
    if (link && link.state !== 'stopped') link.kick()
    sync({ again: true })
  }
  power.monitor.on('suspend', slept)
  power.monitor.on('resume', woke)
  void power.findBattery().then(found => { hasBattery = found; changed() })

  function save(changes) {
    const next = { ...settings, ...changes }
    mkdirSync(dirname(files.settings), { recursive: true, mode: 0o700 })
    writeFileSync(files.settings + '.tmp', JSON.stringify(next) + '\n', { mode: 0o600 })
    renameSync(files.settings + '.tmp', files.settings)
    Object.assign(settings, next)
  }

  async function devices(signal) {
    const { devices: all = [] } = await vora.request('/remote/devices', { signal })
    return all.filter(device => device.role === 'phone').map(({ id, name, online, last_seen_at }) => ({ id, name, online, lastSeenAt: last_seen_at * 1000 }))
  }

  const operations = {
    get() { login = loginItem.read(); return view() },
    set({ openAtLogin, ...changes }) {
      if (openAtLogin !== undefined) {
        try { loginItem.set(openAtLogin) } finally { login = loginItem.read() }
      }
      if (Object.keys(changes).length) {
        save(changes)
        sync({ reason: 'disabled', again: changes.enabled === true })
      }
      return view()
    },
    retry() { sync({ again: true }); return view() },
    android: (_payload, signal) => findAndroid({ origin, signal, ...transport }),
    devices: (_payload, signal) => devices(signal),
    async remove({ id }, signal) {
      await vora.request('/remote/devices/' + id, { method: 'DELETE', signal })
      // The service cuts the phone off as well; its session here ends without waiting for that.
      if (link?.peers.delete(id)) link.tell('peers')
      return devices(signal)
    },
    async 'login-settings'() { await openExternal(loginItem.settings); return true },
  }
  const flag = value => typeof value === 'boolean'
  const settable = ['enabled', 'awakeOnPower', 'awakeOnBattery', 'openAtLogin']
  const valid = {
    set: payload => Object.keys(payload).length > 0 && Object.entries(payload).every(([key, value]) => settable.includes(key) && flag(value)),
    remove: ({ id, ...rest }) => typeof id === 'string' && /^[0-9a-f]{32}$/u.test(id) && !Object.keys(rest).length,
  }

  return {
    /** Page operations under `desktop/remote/`. */
    async request(name, payload, signal) {
      if (!Object.hasOwn(operations, name)) throw failure('unsupported-operation')
      if (!(valid[name] ?? (value => !Object.keys(value).length))(payload)) throw failure('invalid-argument')
      return operations[name](payload, signal)
    },
    hostEvent: offer.hostEvent,
    /** Who is signed in changed, or was told again by a Host that started anew. */
    accountChanged: ({ credentials } = {}) => sync({ again: Boolean(credentials) }),
    start: () => sync(),
    /** The key store, out of reach before, can be read now. */
    unlocked: () => sync({ again: true }),
    close() {
      if (closed) return
      closed = true
      power.monitor.removeListener('suspend', slept)
      power.monitor.removeListener('resume', woke)
      link?.stop('quit')
      awake.close()
    },
  }
}
