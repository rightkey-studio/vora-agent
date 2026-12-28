/** The partner interface is the real one with a scripted engine; Vora, the relay, the key store and the computer's power are made up. */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { RemoteClient, createIdentity } from '../../../packages/remote-link/src/index.js'
import { ApiError, validate } from '../../../packages/client-api/index.mjs'
import { PartnerConductor } from '../../../packages/partners/core/engine/conductor.js'
import { PartnerFeed } from '../../../packages/partners/core/engine/feed.js'
import { PartnerRegistry } from '../../../packages/partners/core/partners/registry.js'
import { createPartnerRpc } from '../../../packages/partners/partner-rpc.js'
import { FakeRelay, sleep, until } from '../../../packages/remote-link/test/fake-relay.mjs'
import { createCheckEnvironment } from '../../../scripts/isolated-environment.mjs'
import { scriptedEngine } from '../../../scripts/partner-scripted-engine.mjs'
import { readDeviceKey } from './device-key.mjs'
import { createRemote } from './index.mjs'
import { findAndroid } from './android.mjs'
import { createKeepAwake, createLoginItem } from './power.mjs'

const isolation = createCheckEnvironment('check-remote-desktop')
const computers = []
// Windows refuses to delete a database that is still open.
after(async () => {
  for (const mac of computers) await mac.close()
  isolation.remove()
})
const flip = data => Buffer.from(data.map(byte => byte ^ 0xff))
const cipher = { isEncryptionAvailable: () => true, encryptString: text => flip(Buffer.from(text)), decryptString: data => flip(data).toString() }
let homes = 0

/** The partners of one computer behind the operations the supervisor passes on. */
function computer() {
  const registry = new PartnerRegistry(join(isolation.pluginsHome, 'home-' + ++homes))
  const engine = scriptedEngine()
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: '', partnerMemory: '' }), report: error => { throw error } })
  let feed = new PartnerFeed(conductor, { holdMs: 50, capacity: 40 })
  const rpc = () => createPartnerRpc({ registry, conductor, feed })
  const host = {
    asked: [], down: false,
    async request(operation, payload = {}, signal) {
      validate(operation, payload)
      if (operation === 'host/status') return { state: host.down ? 'disconnected' : 'ready' }
      if (host.down) throw new ApiError('host-closed')
      host.asked.push(operation)
      try { return structuredClone(await rpc()(operation, payload, signal)) } catch (error) { throw new ApiError(error.code) }
    },
  }
  const partner = registry.create({ name: '小林' })
  const mac = {
    registry, engine, conductor, host, partner,
    restart() { feed.close(); feed = new PartnerFeed(conductor, { holdMs: 50, capacity: 40 }) },
    async close() { feed.close(); await conductor.close(); registry.close() },
  }
  computers.push(mac)
  return mac
}

/** A computer with the phone connection, and a phone. The relay stands for the service; `answers` are what Vora replies. */
function setup(t, { enabled = true, account: signedIn = { id: 'u1' }, issued = true, ...options } = {}) {
  const mac = options.mac ?? computer()
  const relay = options.relay ?? new FakeRelay()
  const home = join(isolation.root, 'desktop-' + ++homes)
  const files = { settings: join(home, 'remote.json'), key: join(home, 'key.json') }
  const who = { account: signedIn, issued, token: 'desktop', error: null }
  const account = {
    view: () => who.account ? { status: 'signed-in', account: who.account } : { status: 'signed-out' },
    issued: () => who.issued,
    async accessToken({ rejected } = {}) {
      if (who.error) throw Object.assign(new Error(who.error), { code: who.error })
      if (rejected === who.token) who.token += '+'
      return who.token
    },
  }
  const monitor = Object.assign(new EventEmitter(), { battery: false, isOnBatteryPower: () => monitor.battery })
  const blocker = { held: new Set(), next: 0, start: kind => { assert.equal(kind, 'prevent-app-suspension'); blocker.held.add(++blocker.next); return blocker.next }, stop: id => blocker.held.delete(id) }
  const loginItem = { state: { enabled: false, blocked: false }, read: () => loginItem.state, set: enabled => { loginItem.state = { enabled, blocked: false } }, settings: 'x-system:login' }
  const views = [], opened = [], sent = []
  const devices = []
  const fetch = async (url, init) => {
    sent.push([init.method, new URL(url).pathname, init.headers.Authorization])
    if (init.method === 'DELETE') devices.splice(devices.findIndex(device => url.endsWith(device.id)), 1)
    return { status: 200, json: async () => ({ code: 0, data: init.method === 'DELETE' ? {} : { devices } }) }
  }
  const remote = createRemote({
    files, account, cipher, host: mac.host, loginItem, version: '1.2.3', origin: 'http://vora.test', fetch,
    power: { monitor, blocker, findBattery: async () => true }, openExternal: async url => { opened.push(url) }, emit: event => views.push(event.view),
    linkOptions: { WebSocket: relay.WebSocket, minDelay: 20, maxDelay: 60 }, ...options.remote,
  })
  remote.start()
  t.after(() => remote.close())
  const ask = (name, payload = {}) => remote.request(name, payload)
  const world = { ...mac, mac, relay, files, who, monitor, blocker, loginItem, views, opened, sent, devices, remote, ask, view: () => ask('get') }
  world.online = () => until(async () => (await world.view()).state === 'online', 'online')
  world.phone = async () => {
    const identity = createIdentity()
    const link = relay.link(identity, 'phone')
    const client = new RemoteClient({ link, handshakeTimeout: 150 })
    link.start()
    await until(() => [...link.peers.values()].some(peer => peer.role === 'desktop' && peer.online), 'the computer')
    const desk = client.computer([...link.peers.values()].find(peer => peer.role === 'desktop' && peer.online).id)
    t.after(() => { desk.close(); link.stop() })
    return { identity, link, desk }
  }
  return enabled ? ask('set', { enabled: true }).then(async () => { if (options.wait !== false) await world.online(); return world }) : world
}

/** What a phone keeps of a topic. */
function watch(desk, topic, params) {
  const seen = { snapshots: [], events: [], cursor: null }
  const keep = list => (data, cursor) => { if (data !== undefined) list.push(data); seen.cursor = cursor }
  seen.stop = desk.subscribe(topic, params, { onSnapshot: keep(seen.snapshots), onEvent: keep(seen.events), onEnd: error => { seen.ended = error } })
  return seen
}
const texts = seen => seen.events.flatMap(event => event.events ?? []).filter(event => event.type === 'delta').map(event => event.text).join('')

test('Off at first: nothing connects, no key is made and nothing keeps the computer awake', async t => {
  const world = setup(t, { enabled: false })
  await sleep(30)
  assert.equal(world.relay.dials, 0)
  assert(!existsSync(world.files.key))
  assert.equal(world.blocker.held.size, 0)
  assert.deepEqual(await world.view(), { enabled: false, awakeOnPower: true, awakeOnBattery: false, state: 'off', signedIn: true, hasBattery: true, openAtLogin: false, loginBlocked: false })
})

test('A phone lists the partners, sends a message and reads the reply as it is written', async t => {
  const world = await setup(t)
  const { desk } = await world.phone()
  const { id } = world.partner
  const { partners } = await desk.call('partners/list')
  assert(partners.some(partner => partner.id === id && partner.name === '小林'))
  const chat = watch(desk, 'chat', { chatId: id })
  await until(() => chat.snapshots.length === 1, 'the conversation')
  await desk.call('partners/send', { chatId: id, clientId: 'c1', text: '你好' })
  await until(() => world.engine.handles[0]?.running, 'the turn')
  const [handle] = world.engine.handles
  handle.emit({ type: 'delta', block: 'text', text: '你' })
  handle.emit({ type: 'delta', block: 'text', text: '好呀' })
  await until(() => texts(chat) === '你好呀', 'the text')
  handle.emit({ type: 'message', role: 'assistant', content: { text: '你好呀' } })
  handle.finish()
  await until(() => chat.events.some(event => event.events?.some(({ message }) => message?.role === 'assistant')), 'the reply')
  await until(() => chat.events.at(-1).state && !chat.events.at(-1).state.replying, 'the end')
  const { messages } = await desk.call('partners/chat', { chatId: id })
  assert.deepEqual(messages.filter(row => ['user', 'assistant'].includes(row.role)).map(row => row.content.text), ['你好', '你好呀'])
})

test('Only what is named may be asked for, and only of partners', async t => {
  const world = await setup(t)
  const { desk } = await world.phone()
  const { id } = world.partner
  for (const operation of ['partners/delete', 'partners/engines', 'partners/profile/update', 'connectors/list', 'settings/set', 'account/get', 'desktop/openExternal', 'project-files/list', 'host/status', 'constructor']) {
    await assert.rejects(desk.call(operation, { chatId: id }), { code: 'UNKNOWN_METHOD' }, operation)
  }
  world.host.asked.length = 0
  await assert.rejects(desk.call('partners/send', { chatId: 'someone-else', clientId: 'x', text: 'hi' }), { code: 'access-denied' })
  await assert.rejects(desk.call('partners/send', {}), { code: 'invalid-argument' })
  await assert.rejects(desk.call('partners/chat', null), { code: 'invalid-argument' })
  await assert.rejects(desk.call('partners/avatar', { partnerId: 'someone-else' }), { code: 'access-denied' })
  assert.deepEqual([...new Set(world.host.asked)], ['partners/list'])
  const chat = watch(desk, 'chat', { chatId: 'someone-else' })
  await until(() => chat.ended?.code === 'access-denied', 'the refusal')
  await assert.rejects(desk.call('partners/chat', { chatId: id, limit: 0 }), { code: 'invalid-argument' })
})

test('What tools return is cut short, and one message can be read whole', async t => {
  const world = await setup(t)
  const { desk } = await world.phone()
  const { id, canonicalSessionId } = world.partner
  const long = '长'.repeat(50_000)
  const { seq } = world.registry.appendMessage(canonicalSessionId, { role: 'tool_result', content: { text: long }, source: 'hx' })
  world.registry.appendMessage(canonicalSessionId, { role: 'assistant', content: { text: long }, source: 'hx' })
  const { messages: [result, reply] } = await desk.call('partners/chat', { chatId: id })
  assert.equal(result.content.text.length, 2048)
  assert.equal(result.cut, true)
  assert.equal(reply.content.text, long)
  assert.equal('cut' in reply, false)
  const { message } = await desk.call('partners/message', { chatId: id, seq })
  assert.equal(message.content.text, long)
  await assert.rejects(desk.call('partners/message', { chatId: id, seq: 999_999 }), { code: 'not-found' })
  const { partners } = await desk.call('partners/list')
  assert.equal(partners.find(partner => partner.id === id).preview.text.length <= 200, true)
})

test('The first answer to a confirmation counts, and the conversation tells which phone gave it', async t => {
  const world = await setup(t)
  const { desk } = await world.phone()
  const { id } = world.partner
  const chat = watch(desk, 'chat', { chatId: id })
  await until(() => chat.snapshots.length === 1, 'the conversation')
  await desk.call('partners/send', { chatId: id, clientId: 'c1', text: '删掉它' })
  await until(() => world.engine.handles[0]?.running, 'the turn')
  const [handle] = world.engine.handles
  const ask = name => handle.emit({ type: 'interaction', interaction: { id: name, kind: 'approval', toolName: 'bash', reason: 'rm ' + name } })
  const waiting = async () => (await desk.call('partners/list')).partners.find(partner => partner.id === id).waiting
  assert.equal(await waiting(), null)
  ask('a1')
  await until(() => chat.events.some(event => event.state?.interactions.some(row => row.id === 'a1')), 'the confirmation')
  assert.equal(await waiting(), 'approval')
  await desk.call('partners/respond', { chatId: id, interactionId: 'a1', answer: { decision: 'allow' }, by: '别人的手机' })
  await until(() => chat.events.at(-1).state?.interactions.length === 0, 'the settlement')
  assert.equal(await waiting(), null)
  await assert.rejects(world.host.request('partners/respond', { chatId: id, interactionId: 'a1', answer: { decision: 'reject' } }), { code: 'not-found' })
  ask('a2')
  await world.host.request('partners/respond', { chatId: id, interactionId: 'a2', answer: { decision: 'reject' } })
  await assert.rejects(desk.call('partners/respond', { chatId: id, interactionId: 'a2', answer: { decision: 'allow' } }), { code: 'not-found' })
  assert.deepEqual(handle.answers, [['a1', { decision: 'allow' }], ['a2', { decision: 'reject' }]])
  const { messages } = await desk.call('partners/chat', { chatId: id })
  // The relay calls every phone "phone".
  assert.deepEqual(messages.filter(row => row.role === 'approval').map(({ content }) => [content.outcome, content.by]), [['allowed', 'phone'], ['rejected', undefined]])
})

test('After a lost connection a phone goes on where it was; too far behind, it gets the conversation anew', async t => {
  const world = await setup(t)
  const { desk, identity } = await world.phone()
  const { id } = world.partner
  const chat = watch(desk, 'chat', { chatId: id })
  await until(() => chat.snapshots.length === 1, 'the conversation')
  await desk.call('partners/send', { chatId: id, clientId: 'c1', text: '数数' })
  await until(() => world.engine.handles[0]?.running, 'the turn')
  const [handle] = world.engine.handles
  const say = text => handle.emit({ type: 'delta', block: 'text', text })
  const phoneId = [...world.relay.online.values()].find(({ peer }) => peer.role === 'phone').peer.id
  say('1')
  await until(() => texts(chat) === '1', 'the first')
  world.relay.cut(phoneId)
  say('2')
  await until(() => texts(chat) === '12', 'the missed one')
  assert.equal(chat.snapshots.length, 1)
  // More than the Host keeps.
  world.relay.up = false
  world.relay.cut(phoneId)
  await until(() => desk.state === 'offline', 'offline')
  for (let n = 0; n < 60; n++) say('.')
  world.relay.up = true
  await until(() => chat.events.some(event => event.chat), 'the conversation anew')
  assert.equal(chat.events.find(event => event.chat).chat.streaming.text, '12' + '.'.repeat(60))
  // A Host that started again.
  const before = chat.events.length
  world.mac.restart()
  await until(() => chat.events.slice(before).some(event => event.chat), 'the restarted Host')
  assert(identity)
})

test('A phone waits for a Host that starts again, and hears of new partners', async t => {
  const world = await setup(t)
  const { desk } = await world.phone()
  world.host.down = true
  const list = watch(desk, 'partners', {})
  await sleep(50)
  assert.equal(list.snapshots.length, 0)
  world.host.down = false
  world.remote.hostEvent({ type: 'host.status', state: 'ready' })
  await until(() => list.snapshots.length === 1, 'the list')
  world.registry.create({ name: '新来的' })
  world.remote.hostEvent({ type: 'partners.changed' })
  await until(() => list.events.some(event => event.partners.some(partner => partner.name === '新来的')), 'the new partner')
  const count = list.events.length
  world.remote.hostEvent({ type: 'partners.changed' })
  await sleep(40)
  assert.equal(list.events.length, count, 'nothing changed, nothing is sent')
})

test('Switched off, phones are cut off at once and stay off after a restart', async t => {
  const world = await setup(t)
  const { desk, link } = await world.phone()
  await until(() => desk.state === 'ready', 'ready')
  assert.equal(world.blocker.held.size, 1)
  await world.ask('set', { enabled: false })
  await until(() => desk.state === 'offline', 'offline', 1000)
  assert.equal([...link.peers.values()][0].reason, 'disabled')
  assert.equal(world.blocker.held.size, 0)
  const dials = world.relay.dials
  world.monitor.emit('suspend')
  world.monitor.emit('resume')
  world.remote.accountChanged({ owner: 'u1' })
  await sleep(50)
  assert.equal(world.relay.dials, dials)
  assert.equal(JSON.parse(readFileSync(world.files.settings, 'utf8')).enabled, false)
})

test('A removed phone is cut off without waiting for the service', async t => {
  const world = await setup(t)
  const { desk, link } = await world.phone()
  await until(() => desk.state === 'ready', 'ready')
  const { id } = [...world.relay.online.values()].find(({ peer }) => peer.role === 'phone').peer
  world.devices.push({ id, role: 'phone', name: 'iPhone', online: true, last_seen_at: 1_700_000_000 }, { id: 'f'.repeat(32), role: 'desktop', name: 'Mac', online: true, last_seen_at: 1 })
  assert.deepEqual(await world.ask('devices'), [{ id, name: 'iPhone', online: true, lastSeenAt: 1_700_000_000_000 }])
  assert.deepEqual(await world.ask('remove', { id }), [])
  assert.deepEqual(world.sent.map(([method, path]) => [method, path]), [['GET', '/api/v1/vora/remote/devices'], ['DELETE', '/api/v1/vora/remote/devices/' + id], ['GET', '/api/v1/vora/remote/devices']])
  await assert.rejects(desk.call('partners/list', {}, { timeout: 200 }))
  assert.notEqual(link.state, 'stopped')
  for (const wrong of ['../../auth', '', 'F'.repeat(32), null]) await assert.rejects(world.ask('remove', { id: wrong }), { code: 'invalid-argument' })
})

test('Before sleep the computer says so, and on waking it connects at once with what it remembers', async t => {
  const world = await setup(t)
  const { link } = await world.phone()
  const peer = () => [...link.peers.values()][0]
  const { conn } = peer()
  world.monitor.emit('suspend')
  await until(() => !peer().online, 'asleep')
  assert.equal(peer().reason, 'sleep')
  world.monitor.emit('resume')
  await until(() => peer().online && peer().conn !== conn, 'awake')
  // Without the notice before it.
  const later = peer().conn
  world.monitor.emit('resume')
  await until(() => peer().online && peer().conn !== later, 'awake again')
})

test('What asks for the user is told apart from what only takes time', async t => {
  const world = await setup(t, { wait: false, issued: false })
  assert.equal((await world.view()).state, 'sign-in')
  assert.equal(world.relay.dials, 0)
  world.who.issued = true
  world.remote.accountChanged({ owner: 'u1', credentials: {} })
  await world.online()
  // The key store says no: only opening the app again helps, so nothing keeps asking.
  world.who.error = 'locked'
  world.relay.cut([...world.relay.online.keys()][0])
  await until(async () => (await world.view()).state === 'locked', 'locked')
  const dials = world.relay.dials
  await sleep(80)
  assert.equal(world.relay.dials, dials)
  world.who.error = null
  await world.ask('retry')
  await world.online()
  // Vora is out of reach: tried again without the user.
  world.relay.up = false
  world.relay.cut([...world.relay.online.keys()][0])
  await until(async () => (await world.view()).state === 'offline', 'offline')
  world.relay.up = true
  await world.online()
  // Another copy with the same key took over: going back and forth helps nobody.
  world.relay.online.values().next().value.ws.end(4409)
  await until(async () => (await world.view()).state === 'replaced', 'replaced')
  await sleep(80)
  assert.equal((await world.view()).state, 'replaced')
  await world.ask('retry')
  await world.online()
  // A refused token is renewed.
  world.relay.checkToken = token => token !== 'desktop'
  world.relay.cut([...world.relay.online.keys()][0])
  await world.online()
  assert.equal(world.who.token, 'desktop+')
})

test('Signing out disconnects, and another account gets a connection of its own', async t => {
  const world = await setup(t)
  const { desk } = await world.phone()
  await until(() => desk.state === 'ready', 'ready')
  world.who.account = null
  world.remote.accountChanged({ owner: null })
  assert.equal((await world.view()).state, 'sign-in')
  await until(() => desk.state === 'offline', 'offline')
  world.who.account = { id: 'u2' }
  world.remote.accountChanged({ owner: 'u2', credentials: {} })
  await world.online()
})

test('Settings are checked and last; the system owns opening at login', async t => {
  const world = await setup(t)
  for (const wrong of [{}, { enabled: 1 }, { other: true }, { state: true }]) await assert.rejects(world.ask('set', wrong), { code: 'invalid-argument' })
  await assert.rejects(world.ask('constructor'), { code: 'unsupported-operation' })
  await assert.rejects(world.ask('get', { more: 1 }), { code: 'invalid-argument' })
  assert.equal((await world.ask('set', { openAtLogin: true })).openAtLogin, true)
  assert.equal('openAtLogin' in JSON.parse(readFileSync(world.files.settings, 'utf8')), false)
  world.loginItem.set = () => { throw Object.assign(new Error('login-item-refused'), { code: 'login-item-refused' }) }
  await assert.rejects(world.ask('set', { openAtLogin: false }), { code: 'login-item-refused' })
  assert.equal((await world.view()).openAtLogin, true)
  world.monitor.battery = true
  world.monitor.emit('on-battery')
  assert.equal(world.blocker.held.size, 0)
  await world.ask('set', { awakeOnBattery: true })
  assert.equal(world.blocker.held.size, 1)
  await world.ask('login-settings')
  assert.deepEqual(world.opened, ['x-system:login'])
})

test('The device key lasts, is written encrypted, and is made anew only when it is lost', t => {
  const file = join(isolation.root, 'device', 'key.json')
  const first = readDeviceKey({ file, cipher })
  assert(!readFileSync(file, 'utf8').includes(Buffer.from(first.secretKey).toString('base64').slice(0, 20)))
  const again = readDeviceKey({ file, cipher })
  assert.equal(again.id, first.id)
  assert.deepEqual([...again.secretKey], [...first.secretKey])
  assert.throws(() => readDeviceKey({ file, cipher: { ...cipher, isEncryptionAvailable: () => false } }), { code: 'locked' })
  assert.equal(readDeviceKey({ file, cipher }).id, first.id, 'withheld, it is kept')
  assert.notEqual(readDeviceKey({ file, cipher: { ...cipher, decryptString: () => { throw new Error('other key') } } }).id, first.id)
})

test('The newest Android app that is really there is offered', async () => {
  const release = (tag_name, assets = [{ name: 'vora.apk', state: 'uploaded', size: 34_400_000 }], more) => ({ tag_name, draft: false, assets, ...more })
  const ask = (answer, status = 200) => findAndroid({ origin: 'https://vora.test', fetch: async url => { assert.equal(url, 'https://vora.test/agent/releases.json'); return { status, json: async () => answer } } })
  assert.deepEqual(await ask([release('mobile-v0.9.0'), release('mobile-v0.10.0'), release('v1.0.0'), release('mobile-v2.0.0', undefined, { draft: true }),
    release('mobile-v1.0.0', [{ name: 'vora.apk', state: 'starter', size: 1 }]), release('mobile-v1.1.0', [{ name: 'notes.txt', state: 'uploaded', size: 1 }])]), { version: '0.10.0', size: '34 MB' })
  assert.equal(await ask([release('v0.1.12')]), null)
  await assert.rejects(ask({}, 502), { code: 'vora-unavailable' })
  await assert.rejects(findAndroid({ origin: 'https://vora.test', fetch: async () => { throw new TypeError('fetch failed') } }), { code: 'offline' })
})

test('Keep awake follows the cable', () => {
  const monitor = Object.assign(new EventEmitter(), { battery: true, isOnBatteryPower: () => monitor.battery })
  const held = new Set()
  const awake = createKeepAwake({ monitor, blocker: { start: () => { held.add(1); return 1 }, stop: id => held.delete(id) } })
  awake.apply({ onPower: true, onBattery: false })
  assert.equal(held.size, 0)
  monitor.emit('on-ac')
  assert.equal(held.size, 1)
  monitor.battery = true
  monitor.emit('resume')
  assert.equal(held.size, 0)
  awake.apply({ onPower: true, onBattery: true })
  assert.equal(held.size, 1)
  awake.close()
  assert.equal(held.size, 0)
  assert.equal(monitor.eventNames().length, 0)
})

test('Opening at login tells what the system decided', () => {
  const app = (settings, asked = []) => ({ asked, getLoginItemSettings: options => { asked.push(options); return settings }, setLoginItemSettings: options => asked.push(options) })
  assert.deepEqual(createLoginItem(app({ openAtLogin: false, status: 'requires-approval' }), 'darwin').read(), { enabled: true, blocked: true })
  assert.deepEqual(createLoginItem(app({ openAtLogin: false, status: 'not-registered' }), 'darwin').read(), { enabled: false, blocked: false })
  assert.throws(() => createLoginItem(app({ openAtLogin: false, status: 'not-registered' }), 'darwin').set(true), { code: 'login-item-refused' })
  const windows = app({ openAtLogin: true, executableWillLaunchAtLogin: false })
  assert.deepEqual(createLoginItem(windows, 'win32').read(), { enabled: true, blocked: true })
  createLoginItem(windows, 'win32').set(true)
  assert.deepEqual(windows.asked.find(options => 'openAtLogin' in options), { args: ['--background'], openAtLogin: true })
  assert.equal(createLoginItem(windows, 'win32').startedByIt(['app.exe', '--background']), true)
  assert.equal(createLoginItem(app({ wasOpenedAtLogin: true }), 'darwin').startedByIt([]), true)
})
