import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { assistantAppsFixture } from './assistant-apps-fixture.mjs'

const dom = new JSDOM('', { pretendToBeVisual: true })
globalThis.document = dom.window.document
const window = dom.window
const scheduled = new Map()
let timerId = 0, visibility = 'visible'
window.setTimeout = fn => { scheduled.set(++timerId, fn); return timerId }
window.clearTimeout = id => scheduled.delete(id)
Object.defineProperty(document, 'visibilityState', { get: () => visibility })
const apps = await assistantAppsFixture(window)
const settle = () => new Promise(resolve => setImmediate(resolve))
const tick = async () => { const tasks = [...scheduled.values()]; scheduled.clear(); tasks.forEach(fn => fn()); await settle() }
let version = 0, rendered = [], probes = 0, failures = 0, failRefresh = false, failProbe = false, duringRefresh = null
const stop = apps.watchChanges({
  readVersion: async () => { probes++; if (failProbe) throw new Error('offline'); return version },
  refresh: async (signal, { initial }) => {
    if (failRefresh) throw new Error('read failed after version probe')
    if (duringRefresh) { const next = duringRefresh; duringRefresh = null; next() }
    signal.throwIfAborted()
    rendered.push({ version, initial })
  },
  onError: () => { failures++ },
})
await settle()
assert.deepEqual(rendered, [{ version: 0, initial: true }])
await tick()
assert.equal(rendered.length, 1, 'unchanged state must not reload or flash')
failProbe = true
await tick()
failProbe = false
await tick()
assert.equal(rendered.length, 2, 'recovery must clear errors even without another write')
version = 1; failRefresh = true
await tick()
assert.equal(failures, 2)
failRefresh = false
await tick()
assert.equal(rendered.at(-1).version, 1, 'failed refresh must not acknowledge the version')
version = 2; duringRefresh = () => { version = 3 }
await tick()
const count = rendered.length
await tick()
assert.equal(rendered.length, count + 1, 'writes during a refresh must be revisited')
version = 0
await tick()
assert.equal(rendered.at(-1).version, 0, 'a replaced database may move the cursor backwards')
visibility = 'hidden'; document.dispatchEvent(new window.Event('visibilitychange'))
const hiddenProbes = probes
await tick()
assert.equal(probes, hiddenProbes)
version = 4; visibility = 'visible'; document.dispatchEvent(new window.Event('visibilitychange'))
await settle()
assert.equal(rendered.at(-1).version, 4, 'visibility recovery refreshes immediately')
stop()
assert.equal(scheduled.size, 0)
let resolveVersion, signal, staleRefreshes = 0
const stopPending = apps.watchChanges({
  readVersion: current => { signal = current; return new Promise(resolve => { resolveVersion = resolve }) },
  refresh: async () => { staleRefreshes++ },
})
window.dispatchEvent(new window.Event('focus'))
stopPending(); resolveVersion(99)
await settle()
assert.equal(signal.aborted, true)
assert.equal(staleRefreshes, 0, 'unmounted or switched app cannot apply a late response')
assert.equal(scheduled.size, 0)
dom.window.close()
console.log('app live sync passed: commit watermark, failed-read retry, concurrent writes, reset, visibility, cancellation and no stale refresh')
