import assert from 'node:assert/strict'
import { createCallVisualService } from '../packages/dsh-call/dsh/visual-service.js'

const voiceListeners = new Set(), commands = [], errors = []
let state = { phase: 'active', remoteLevel: .3, tasks: [{ id: 'task', status: 'running' }], taskCounts: { active: 1 } }, mainOpened = 0
const client = {
  snapshot: () => state,
  subscribe: listener => { voiceListeners.add(listener); return () => voiceListeners.delete(listener) },
}
for (const name of ['start', 'stop', 'mic', 'mute', 'setAttention', 'control']) {
  client[name] = function (...args) { assert.equal(this, client); commands.push({ name, args }); return Promise.resolve(name) }
}
const visual = createCallVisualService(client, () => { mainOpened++ }, error => errors.push(error))
const api = visual.service
assert.equal(api.version, 3)
assert.equal(api.getSnapshot(), api.getSnapshot(), 'external-store reads stay referentially stable')
assert.throws(() => { api.getSnapshot().tasks[0].status = 'canceled' }, TypeError)
assert.throws(() => { api.getSnapshot().taskCounts.active = 0 }, TypeError)
assert.equal(state.tasks[0].status, 'running')
let painted = 0
const removeBroken = api.subscribe(() => { throw new Error('renderer failed') })
const removeVisual = api.subscribe(() => { painted++ })
state = { ...state, remoteLevel: .8 }
for (const listener of voiceListeners) listener()
assert.equal(painted, 1, 'a broken visual subscriber cannot block the other observers')
assert.equal(errors.length, 1)
assert.equal(api.getSnapshot().remoteLevel, .8)
const actualNow = Date.now
try {
  let localNow = 5000000
  Date.now = () => localNow
  state = { ...state, playbackMeterSupported: true, playbackLevel: .25, playbackLevelAt: 500 }
  for (const listener of voiceListeners) listener()
  assert.equal(api.getSnapshot().playbackReceivedAt, localNow, 'Host and browser wall clocks need not agree')
  assert.equal(state.playbackReceivedAt, undefined, 'local visual freshness never changes original voice state')
  localNow += 1000
  state = { ...state, error: 'unrelated update' }
  for (const listener of voiceListeners) listener()
  assert.equal(api.getSnapshot().playbackReceivedAt, localNow - 1000, 'repeated samples and unrelated updates do not extend freshness')
  state = { ...state, playbackLevelAt: 501 }
  for (const listener of voiceListeners) listener()
  assert.equal(api.getSnapshot().playbackReceivedAt, localNow, 'only a new Host sample receives a new local timestamp')
  state = { ...state, playbackLevelAt: 0 }
  for (const listener of voiceListeners) listener()
  assert.equal(api.getSnapshot().playbackReceivedAt, 0, 'expired Host telemetry remains expired in the browser')
  state = { ...state, playbackLevelAt: 600, playbackMeterSupported: false }
  for (const listener of voiceListeners) listener()
  assert.equal(api.getSnapshot().playbackReceivedAt, 0, 'legacy media never acquires a synthetic fresh sample')
} finally { Date.now = actualNow }
removeBroken(); removeVisual()
const finalPaints = painted
for (const listener of voiceListeners) listener()
assert.equal(painted, finalPaints)
assert.deepEqual(commands, [], 'subscribing and unsubscribing never controls voice')
await api.start(); await api.start('listening'); await api.mic(); await api.mute(); await api.setAttention('conversation'); await api.control('cancel'); await api.stop(); api.openMain()
assert.deepEqual(commands, [
  { name: 'start', args: ['conversation'] }, { name: 'start', args: ['listening'] },
  { name: 'mic', args: [] }, { name: 'mute', args: [] },
  { name: 'setAttention', args: ['conversation'] }, { name: 'control', args: ['cancel', {}] }, { name: 'stop', args: [] },
])
assert.equal(mainOpened, 1)
visual.dispose(); visual.dispose()
assert.equal(voiceListeners.size, 0)
assert.equal(commands.length, 7, 'visual disposal never stops the call')
await assert.rejects(api.start(), /接口已关闭/)
api.openMain(); assert.equal(mainOpened, 1)
assert.deepEqual(Object.keys(api).sort(), ['version', 'getSnapshot', 'subscribe', 'start', 'stop', 'mic', 'mute', 'setAttention', 'control', 'openMain'].sort(), 'the visual interface exposes no media owner or question surface')
console.log('call visual checks passed: isolated observers, immutable snapshots, original command delegation and unload cleanup')
