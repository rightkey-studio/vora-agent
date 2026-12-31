/** The partner interface is the real one with a scripted engine; Vora, the relay, the key store and the computer's power are made up. */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import fs, { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { RemoteClient, createIdentity } from '../../../packages/remote-link/src/index.js'
import { ApiError, validate } from '../../../packages/client-api/index.mjs'
import { PartnerConductor } from '../../../packages/partners/core/engine/conductor.js'
import { PartnerFeed } from '../../../packages/partners/core/engine/feed.js'
import { PartnerRegistry } from '../../../packages/partners/core/partners/registry.js'
import { createPartnerRpc } from '../../../packages/partners/partner-rpc.js'
import { openRuntime } from '../../../packages/partners/test-runtime.mjs'
import { FakeRelay, sleep, until } from '../../../packages/remote-link/test/fake-relay.mjs'
import { createCheckEnvironment } from '../../../scripts/isolated-environment.mjs'
import { scriptedEngine } from '../../../scripts/partner-scripted-engine.mjs'
import { readDeviceKey } from './device-key.mjs'
import { createRemote } from './index.mjs'
import { createOffer } from './offer.mjs'
import { waitOf, workSteps } from './slim.mjs'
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
  const registry = new PartnerRegistry(join(isolation.dataHome, 'home-' + ++homes))
  const engine = scriptedEngine()
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: '', partnerMemory: '' }), report: error => { throw error } })
  let feed = new PartnerFeed(conductor, { holdMs: 50, capacity: 40 })
  const rpc = () => createPartnerRpc({ registry, conductor, feed })
  const host = {
    asked: [], down: false, voices: new Map(), session: { status: 'signed-out' }, pictures: new Map(),
    async request(operation, payload = {}, signal) {
      validate(operation, payload)
      if (operation === 'host/status') return { state: host.down ? 'disconnected' : 'ready' }
      if (host.down) throw new ApiError('host-closed')
      host.asked.push(operation)
      if (operation === 'dsh-vora/session/get') return host.session
      if (operation === 'account/avatar') return host.pictures.get(payload.ticket) ?? null
      if (operation === 'voice/message/audio') return { audio: new Uint8Array(host.sound), mediaType: payload.small ? 'audio/mp4' : 'audio/wav' }
      if (operation === 'voice/message/heard') { host.voices.get(payload.id).heard = true; return {} }
      try {
        const reply = structuredClone(await rpc()(operation, payload, signal))
        // As the Host adds how the sound of a voice message stands (host/voice/messages.mjs).
        if (operation === 'partners/chat') for (const row of reply.messages) if (host.voices.has(row.id)) row.voice = structuredClone(host.voices.get(row.id))
        return reply
      } catch (error) { throw new ApiError(error.code) }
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
  assert.deepEqual([...new Set(world.host.asked)], ['partners/list', 'partners/chat'], 'no more than whose conversation it is')
  const chat = watch(desk, 'chat', { chatId: 'someone-else' })
  await until(() => chat.ended?.code === 'access-denied', 'the refusal')
  await assert.rejects(desk.call('partners/chat', { chatId: id, limit: 0 }), { code: 'invalid-argument' })
})

test('A phone sees whose computer it is, name and picture alone', async t => {
  const world = await setup(t)
  const { desk } = await world.phone()
  const { host } = world
  await assert.rejects(desk.call('account/me'), { code: 'not-found' })
  const ticket = '11111111-1111-4111-8111-111111111111'
  host.session = { status: 'signed-in', provider: 'vora', credits: 900, account: { id: 'u1', name: '小夏', email: 'me@example.com', avatar: null } }
  assert.deepEqual(await desk.call('account/me'), { name: '小夏', picture: null })
  host.session.account.avatar = ticket
  assert.deepEqual(await desk.call('account/me'), { name: '小夏' }, 'one that cannot be read now is not said to be none')
  host.pictures.set(ticket, 'data:image/png;base64,AA')
  assert.deepEqual(await desk.call('account/me'), { name: '小夏', picture: 'data:image/png;base64,AA' })
})

test('What tools return is cut short, and one message can be read whole', async t => {
  const world = await setup(t)
  const { desk } = await world.phone()
  const { id, canonicalSessionId } = world.partner
  const long = '长'.repeat(50_000)
  const list = Array.from({ length: 80 }, (_, index) => ({ step: `第 ${index} 步，把这一批文件整理好`, status: 'pending' }))
  const { seq: planned } = world.registry.appendMessage(canonicalSessionId, { role: 'tool_use', content: { name: 'update_plan', arguments: JSON.stringify({ plan: list }) }, source: 'hx' })
  const { seq } = world.registry.appendMessage(canonicalSessionId, { role: 'tool_result', content: { text: long }, source: 'hx' })
  world.registry.appendMessage(canonicalSessionId, { role: 'assistant', content: { text: long }, source: 'hx' })
  const { messages: [plan, result, reply] } = await desk.call('partners/chat', { chatId: id })
  assert.equal(plan.seq, planned)
  assert.deepEqual(JSON.parse(plan.content.arguments).plan, list)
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

test('A picture an answer shows is read by the words of the answer, and nothing but a picture', async () => {
  const folder = join(isolation.root, 'pictures-' + ++homes)
  mkdirSync(folder, { recursive: true })
  const at = name => join(folder, name)
  writeFileSync(at('beach.png'), 'picture')
  writeFileSync(at('notes.txt'), 'words')
  writeFileSync(at('huge.jpg'), Buffer.alloc(6 * 1024 * 1024))
  if (process.platform === 'win32') linkSync(at('notes.txt'), at('dressed.png'))
  else symlinkSync(at('notes.txt'), at('dressed.png'))
  const found = { 'beach.png': { path: at('beach.png') }, 'kept.png': { path: at('gone.png'), kept: at('beach.png') }, 'huge.jpg': { path: at('huge.jpg') }, 'dressed.png': { path: at('dressed.png') }, 'notes.txt': { path: at('notes.txt') }, 'folder.png': { path: null } }
  const asked = []
  const { methods } = createOffer({ request: async (operation, payload) => {
    if (operation === 'partners/list') return { partners: [{ id: 'p' }], hidden: [] }
    if (operation === 'partners/chat') return { task: { errand: null } }
    asked.push([operation, payload])
    return found[payload.href]
  } })
  const read = (href, chatId = 'p') => methods['partners/picture']({ chatId, messageId: 'm', href })
  assert.deepEqual(await read('beach.png'), { mediaType: 'image/png', data: Buffer.from('picture').toString('base64') })
  assert.deepEqual(asked, [['reply-files/locate', { chatId: 'p', messageId: 'm', href: 'beach.png' }]])
  assert.equal((await read('kept.png')).mediaType, 'image/png')
  await assert.rejects(read('huge.jpg'), { code: 'unsupported-operation' })
  await assert.rejects(read('notes.txt'), { code: 'access-denied' })
  await assert.rejects(read('dressed.png'), { code: 'access-denied' })
  await assert.rejects(read('folder.png'), { code: 'not-found' })
  await assert.rejects(read('beach.png', 'someone-else'), { code: 'access-denied' })
})

test('A phone gets a small copy of a picture and the whole one in parts, by the same rules as before', async () => {
  const folder = join(isolation.root, 'pictures-' + ++homes)
  mkdirSync(folder, { recursive: true })
  const at = name => join(realpathSync(folder), name)
  const whole = Buffer.from(Array.from({ length: 1_000_001 }, (_, index) => index * 7 % 251))
  writeFileSync(at('large.png'), whole)
  writeFileSync(at('little.webp'), 'little')
  writeFileSync(at('enormous.jpg'), Buffer.alloc(20 * 1024 * 1024 + 1))
  writeFileSync(at('clip.mp4'), 'film')
  const asked = []
  let fails = false
  const { methods } = createOffer({ request: async (operation, payload = {}) => {
    validate(operation, payload)
    if (operation === 'partners/list') return { partners: [{ id: 'p' }], hidden: [] }
    asked.push([operation, payload])
    if (operation !== 'reply-files/shrink') return { path: at(payload.href ?? 'large.png') }
    if (fails) throw new ApiError('request-failed')
    return { data: new Uint8Array([1, 2, 3]), mediaType: 'image/webp' }
  } })
  const read = (href, want) => methods['partners/picture']({ chatId: 'p', messageId: 'm', href, ...want })
  assert.deepEqual(await read('large.png', { small: true }), { mediaType: 'image/webp', data: 'AQID', bytes: whole.length, small: true })
  assert.deepEqual(asked.at(-1), ['reply-files/shrink', { path: at('large.png'), edge: 960 }])
  assert.deepEqual(await read('little.webp', { small: true }), { mediaType: 'image/webp', data: Buffer.from('little').toString('base64') })
  const parts = []
  for (let from = 0; from !== undefined; from = parts.at(-1).next) parts.push(await read('large.png', { from }))
  assert.equal(parts.length, 3)
  assert.equal(new Set(parts.map(part => part.stamp)).size, 1)
  assert(Buffer.from(parts.map(part => part.data).join(''), 'base64').equals(whole))
  // Too large to be kept by a phone: a copy, still large.
  assert.equal((await read('enormous.jpg', { from: 0 })).small, true)
  assert.equal(asked.at(-1)[1].edge, 3072)
  for (const from of [-3, 1, 1.5, '0', whole.length + 1]) await assert.rejects(read('large.png', { from }), { code: 'invalid-argument' }, String(from))
  for (const want of [{ small: true }, { from: 0 }, {}]) await assert.rejects(read('clip.mp4', want), { code: 'access-denied' })
  // One kept with the conversation is found by the Host too.
  const image = { id: 'a'.repeat(64), mediaType: 'image/png' }
  assert.equal((await methods['partners/picture']({ chatId: 'p', image, small: true })).small, true)
  assert.deepEqual(asked.at(-2), ['reply-files/locate', { chatId: 'p', image }])
  // What cannot be made smaller travels as it is.
  fails = true
  assert.equal((await read('large.png', { small: true })).data, whole.toString('base64'))
})

test('A picture of a group is told by its name where the file lies without one, and nothing but a picture is read', async () => {
  const folder = join(isolation.root, 'pictures-' + ++homes)
  mkdirSync(folder, { recursive: true })
  const path = join(folder, 'a1b2')
  writeFileSync(path, 'picture')
  writeFileSync(join(folder, 'notes.txt'), 'words')
  const found = { kept: { path, stored: true, name: 'report.png' }, words: { path, stored: true, name: 'report.txt' }, bare: { path, name: 'report.png' }, dressed: { path: join(folder, 'notes.txt'), stored: true, name: 'notes.png' }, gone: { path: null } }
  const asked = []
  const { methods } = createOffer({ request: async (operation, payload) => { asked.push([operation, payload]); return found[payload.attachment.id] } })
  const read = id => methods['groups/picture']({ groupId: 'g', messageId: 'm', attachment: { id } })
  assert.deepEqual(await read('kept'), { mediaType: 'image/png', data: Buffer.from('picture').toString('base64') })
  assert.deepEqual(asked, [['reply-files/locate', { groupId: 'g', messageId: 'm', attachment: { id: 'kept' } }]])
  for (const id of ['words', 'bare', 'dressed']) await assert.rejects(read(id), { code: 'access-denied' }, id)
  await assert.rejects(read('gone'), { code: 'not-found' })
})

test('A voice message is heard on a phone: how its sound stands is told as it changes, the sound is read on request', async t => {
  const world = await setup(t)
  const { desk } = await world.phone()
  const { host, registry, partner: { id, canonicalSessionId } } = world
  const chat = watch(desk, 'chat', { chatId: id })
  await until(() => chat.snapshots.length === 1, 'the conversation')
  assert.equal(chat.snapshots[0].sounds, true)
  await desk.call('partners/send', { chatId: id, clientId: 'c1', text: '说句话' })
  await until(() => world.engine.handles[0]?.running, 'the turn')
  const told = () => chat.events.flatMap(event => event.voices ?? [])
  const stands = (message, view) => { host.voices.set(message, view); world.remote.hostEvent({ type: 'voice.message', chatId: id, id: message, view }) }
  // As the conductor says a voice message: a row of its own, whose sound is on its way.
  const message = registry.appendMessage(canonicalSessionId, { role: 'assistant', content: { text: '在呢。', spoken: { speaker: 'serena', language: 'zh' } }, source: 'hx' })
  host.voices.set(message.id, { phase: 'making' })
  world.conductor.emit(id, { type: 'message', message })
  const came = () => chat.events.flatMap(event => event.events ?? []).find(event => event.message?.id === message.id)?.message
  await until(came, 'the message')
  assert.deepEqual(came().voice, { phase: 'making' })
  const ready = { phase: 'ready', seconds: 2, levels: [0.5, 1], heard: false }
  stands(message.id, ready)
  world.remote.hostEvent({ type: 'voice.message', chatId: 'someone-else', id: 'm', view: ready })
  await until(() => told().length, 'the sound')
  assert.deepEqual(told(), [{ id: message.id, view: ready }])

  host.sound = [1, 2, 3]
  assert.deepEqual(await desk.call('partners/voice', { chatId: id, id: message.id }), { mediaType: 'audio/mp4', data: 'AQID' })
  await desk.call('partners/voice/heard', { chatId: id, id: message.id })
  assert.equal(host.voices.get(message.id).heard, true)
  host.sound = 6 * 1024 * 1024
  await assert.rejects(desk.call('partners/voice', { chatId: id, id: message.id }), { code: 'unsupported-operation' })
  await assert.rejects(desk.call('partners/voice', { chatId: 'someone-else', id: message.id }), { code: 'access-denied' })

  // Heard at the computer while the phone was away.
  const before = told().length
  world.relay.cut([...world.relay.online.values()].find(({ peer }) => peer.role === 'phone').peer.id)
  await until(() => told().length > before, 'how it stands by now')
  assert.deepEqual(told().at(-1), { id: message.id, view: { ...ready, heard: true } })
  assert.equal(chat.snapshots.length, 1)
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

/** A computer whose partners talk in groups, as `script` says (partners/test-runtime.mjs). */
function groupComputer(t, script) {
  const runtime = openRuntime(t, join(isolation.root, 'groups-' + ++homes), script)
  const host = {
    asked: [],
    async request(operation, payload = {}, signal) {
      validate(operation, payload)
      if (operation === 'host/status') return { state: 'ready' }
      host.asked.push(operation)
      if (operation === 'reply-files/locate') return host.located
      try { return structuredClone(await runtime.rpc(operation, payload, signal)) } catch (error) { throw new ApiError(error.code) }
    },
  }
  return { ...runtime, host }
}

test('A phone follows a group from a message to the work it begins, answers what the work asks and sees what was done', async t => {
  const mac = groupComputer(t, {
    judge: async () => { throw new Error('nobody is judged here') },
    speak: async (name, { text }, use) => {
      if (text.includes('做完了。结果')) return '测完了'
      await use('start_work', { title: '测登录', brief: '手机号登录' })
      return '好，我去测登录'
    },
  })
  const world = await setup(t, { mac })
  mac.partners.groups.coordinator.observe(() => world.remote.hostEvent({ type: 'groups.changed' }))
  const [lin, ming] = await Promise.all(['林一', '周明澈'].map(async name => (await mac.rpc('partners/create', { name })).id))
  const { desk } = await world.phone()
  const list = watch(desk, 'groups', {})
  await until(() => list.snapshots.length === 1, 'the list')
  assert.deepEqual(list.snapshots, [{ groups: [] }])
  const { id: groupId } = await mac.rpc('groups/create', { name: '登录测试', members: [lin, ming], answers: 'mentioned', waitMinutes: 0 })
  const row = () => list.events.at(-1)?.groups[0]
  await until(() => row()?.name === '登录测试', 'the new group')
  assert.deepEqual([row().members.map(member => member.name), row().last, row().waits], [['林一', '周明澈'], null, null])

  const group = watch(desk, 'group', { groupId })
  await until(() => group.snapshots.length === 1, 'the group')
  const events = () => group.events.flatMap(event => event.events ?? [])
  const came = (check, what) => until(() => events().find(check), what)
  const sent = { groupId, clientId: 'm1', text: '@林一 测一下登录页' }
  assert.deepEqual(await desk.call('groups/status', { groupId, clientId: 'm1' }), { status: 'unknown' })
  const { message } = await desk.call('groups/send', sent)
  assert.equal((await desk.call('groups/send', sent)).message.id, message.id)
  assert.deepEqual(await desk.call('groups/status', { groupId, clientId: 'm1' }), { status: 'accepted' })
  await came(event => event.type === 'read' && event.read.state === 'typing', 'who answers')
  await came(event => event.message?.content.text === '好，我去测登录', 'the reply')
  await came(event => event.type === 'work' && event.work.state === 'running', 'the work')
  const { work } = events().find(event => event.type === 'work')
  assert.deepEqual([work.title, 'request' in work, 'result' in work], ['测登录', false, false])
  // The conversation it is done in, from the group and from the partner's list. The user's own on the computer stay there.
  assert.deepEqual((await desk.call('partners/chat', { chatId: lin })).errands.map(({ id, title, group, state }) => [id, title, group.name, state]), [[work.id, '测登录', '登录测试', 'running']])
  assert.deepEqual((await desk.call('partners/chat', { chatId: work.id })).task.errand, { groupName: '登录测试', by: null })
  assert.equal((await desk.call('partners/chat', { chatId: ming })).greeting, 'due')
  await desk.call('partners/greet', { chatId: ming, lang: 'zh' })
  await until(async () => (await desk.call('partners/chat', { chatId: ming })).greeting === null, 'the greeting')
  await assert.rejects(desk.call('partners/chat', { chatId: mac.partners.registry.createTask({ kind: 'dialogue', route: { engine: 'hx-scripted' } }).id }), { code: 'access-denied' })
  await until(() => row().last?.text === '好，我去测登录', 'the preview')
  assert.equal(row().last.author.name, '林一')

  await until(() => mac.workers().length, 'the work reaching its engine')
  const [worker] = mac.workers()
  worker.emit({ type: 'message', role: 'tool_use', toolUseId: 'u1', content: { name: 'bash', arguments: '{"command":"npm test"}' } })
  worker.emit({ type: 'message', role: 'tool_result', toolUseId: 'u1', content: { text: '长'.repeat(5000) } })
  worker.emit({ type: 'interaction', interaction: { id: 'i1', kind: 'approval', toolName: 'bash', reason: '运行测试' } })
  await came(event => event.type === 'attention' && event.attention?.interactions[0].id === 'i1', 'what the work asks')
  await until(() => row().waits?.kind === 'approval', 'the list saying so')
  assert.equal(row().waits.by, lin)
  const { steps } = await desk.call('groups/work', { groupId, workId: work.id })
  assert.deepEqual(steps.map(step => step.role), ['tool_use', 'tool_result'])
  assert.equal(steps[1].cut, true)
  assert.equal((await desk.call('groups/work/message', { groupId, workId: work.id, seq: steps[1].seq })).message.content.text.length, 5000)
  const answer = { decision: 'allow' }
  await assert.rejects(desk.call('groups/respond', { groupId, workId: work.id, interactionId: 'other', answer }), { code: 'not-found' })
  await assert.rejects(desk.call('groups/respond', { groupId, workId: 'other', interactionId: 'i1', answer }), { code: 'not-found' })
  await desk.call('groups/respond', { groupId, workId: work.id, interactionId: 'i1', answer })
  await until(() => row().waits === null, 'that nothing is asked')
  assert.deepEqual(worker.answers, [['i1', answer]])
  assert.equal(mac.partners.registry.messagePage(work.id, { limit: 50 }).messages.find(({ role }) => role === 'approval').content.by, 'phone')
  await assert.rejects(desk.call('groups/work/resume', { groupId, workId: work.id }), { code: 'not-found' })
  await desk.call('groups/work/stop', { groupId, workId: work.id })
  await came(event => event.type === 'work' && event.work.state === 'stopped', 'the stop')

  // Of the settings only who answers.
  await desk.call('groups/answers', { groupId, answers: 'one', answererId: ming, name: '别的名字', members: [] })
  await came(event => event.type === 'group' && event.group.answererId === ming, 'who answers from now on')
  assert.deepEqual([row().name, row().members.length], ['登录测试', 2])
  for (const operation of ['groups/update', 'groups/delete', 'groups/create', 'groups/avatar/upload', 'groups/search']) await assert.rejects(desk.call(operation, { groupId }), { code: 'UNKNOWN_METHOD' }, operation)

  const page = await desk.call('groups/open', { groupId, beforeSeq: events().findLast(event => event.message).message.seq, limit: 1 })
  assert.equal(page.messages.length, 1)
  await assert.rejects(desk.call('groups/send', { groupId: 'none', clientId: 'x', text: 'x' }), { code: 'not-found' })
  const none = watch(desk, 'group', { groupId: 'none' })
  await until(() => none.ended?.code === 'not-found', 'the refusal')
  await mac.rpc('groups/delete', { groupId })
  await until(() => group.events.at(-1).removed || events().at(-1).type === 'deleted', 'the end')
  await until(() => list.events.at(-1).groups.length === 0, 'the empty list')
})

/** Uses a tool of the turn an engine is at, as a partner does. */
const useOf = handle => (name, args) => handle.spec.tools().find(tool => tool.name === name).execute(args, { callId: 'c', turn: () => ({ id: 't', inputs: [{ grants: { userTask: true } }] }) })

test('A phone answers what a partner asks for with a system ability', async t => {
  const mac = groupComputer(t, {})
  const world = await setup(t, { mac })
  const [lin, ming] = await Promise.all(['林一', '周明澈'].map(async name => (await mac.rpc('partners/create', { name })).id))
  const { desk } = await world.phone()
  const chat = watch(desk, 'chat', { chatId: lin })
  await until(() => chat.snapshots.length === 1, 'the conversation')
  const [first] = chat.snapshots
  assert.deepEqual([first.cards, first.requests], [true, []])
  const state = () => chat.events.findLast(event => event.state)?.state
  await desk.call('partners/send', { chatId: lin, clientId: 'c1', text: '登录今天测完' })
  await until(() => mac.workers().length === 1, 'the turn')
  const [worker] = mac.workers(), use = useOf(worker)

  await use('group_open', { name: '登录测试', goal: '22 条跑完', reason: '要有人写用例', members: [{ name: '周明澈', duty: '写用例' }], quotes: ['登录今天测完'] })
  await until(() => state()?.requests.length === 1, 'the request')
  const [request] = state().requests
  assert.deepEqual([request.ability, request.name, request.members.map(row => row.duty)], ['groups', '登录测试', ['写用例']])
  await assert.rejects(desk.call('partners/decide', { chatId: ming, requestId: request.id, decision: 'once' }), { code: 'not-found' })
  await assert.rejects(desk.call('partners/decide', { chatId: lin, requestId: request.id, decision: 'yes' }), { code: 'invalid-argument' })
  await desk.call('partners/decide', { chatId: lin, requestId: request.id, decision: 'refuse', folders: ['/'] })
  await until(() => state().requests.length === 0, 'the answer')
  await assert.rejects(desk.call('partners/decide', { chatId: lin, requestId: request.id, decision: 'once' }), { code: 'not-found' })
})

test('In a group a phone reads a plan and lets it go ahead', async () => {
  const calls = []
  const group = { id: 'g', name: '登录测试', members: [], halt: null, goal: null }
  const attention = { chatId: 'talk', interactions: [], plan: { id: 'plan', title: '先看再测', text: '# 先看再测\n\n全文' }, held: null }
  const page = {
    group, messages: [{ id: 'm' }], hasMore: false, reporting: [], asking: null, cursor: { epoch: 'e', seq: 0 },
    work: [{ id: 'talk', sessionId: 'talk', messageId: 'm', partnerId: 'p', title: '测登录', state: 'running', createdAt: 1, request: { continues: 'before' }, result: null, attention },
      { id: 'stuck', messageId: 'm', state: 'failed', request: {}, result: { text: '密码在钥匙串里', stuck: 'tool' } }, { id: 'ended', messageId: 'm', state: 'done', request: {}, result: { text: '跑了', unsure: true } }, { id: 'done', messageId: 'm', state: 'done', request: {}, result: { text: '都过了' } }],
  }
  const { methods, topics } = createOffer({ async request(operation, payload = {}) {
    validate(operation, payload)
    if (operation === 'host/status') return { state: 'ready' }
    if (operation === 'groups/open') return structuredClone(page)
    if (operation === 'groups/events') return new Promise(() => {})
    calls.push([operation, payload])
    return {}
  } })
  const { data } = await topics.group({ groupId: 'g' }, { signal: AbortSignal.timeout(1000), emit() {} })
  assert.deepEqual([data.cards, 'request' in data.work[0]], [true, false])
  // How an end is short of done, and that work was taken up again, are told without what it was told.
  assert.deepEqual(data.work.map(({ again, result }) => [again, result]), [[true, undefined], [undefined, { stuck: 'tool' }], [undefined, { unsure: true }], [undefined, undefined]])
  const work = { groupId: 'g', workId: 'talk' }
  assert.deepEqual(await methods['groups/plan']({ ...work, planId: 'plan' }), { text: '# 先看再测\n\n全文' })
  for (const operation of ['groups/plan', 'groups/plan/start']) await assert.rejects(methods[operation]({ ...work, planId: 'old' }), { code: 'not-found' })
  await methods['groups/plan/start']({ ...work, planId: 'plan' })
  assert.deepEqual(calls, [['partners/plan/start', { chatId: 'talk', planId: 'plan' }]])
})

test('A group that talked on by itself says for how long, and a phone too far behind gets it anew', async () => {
  const group = { id: 'g', halt: 'asking' }
  const pages = [{ cursor: { epoch: 'e', seq: 2 }, events: [{ seq: 2, event: { type: 'group', group } }] }, { reset: true }]
  const asking = { partners: ['p', 'q'], count: 30 }
  const { topics } = createOffer({ async request(operation, _payload, signal) {
    if (operation === 'host/status') return { state: 'ready' }
    if (operation === 'groups/open') return { group, messages: [], hasMore: false, work: [], reporting: [], asking, cursor: { epoch: 'e', seq: 9 } }
    return pages.shift() ?? new Promise((_done, fail) => signal.addEventListener('abort', () => fail(new ApiError('cancelled')), { once: true }))
  } })
  const phone = new AbortController()
  const told = []
  const from = await topics.group({ groupId: 'g' }, { cursor: { epoch: 'e', seq: 1 }, signal: phone.signal, emit: (data, cursor) => told.push([data, cursor.seq]) })
  assert.deepEqual(from, { cursor: { epoch: 'e', seq: 1 } })
  await until(() => told.length === 2, 'both')
  phone.abort()
  assert.deepEqual(told[0], [{ events: [{ type: 'group', group }], asking }, 2])
  assert.deepEqual([told[1][0].group.asking, told[1][1]], [asking, 9])
})

test('What a group waits for names who asks, and the steps of a piece of work leave out what else is said beside it', () => {
  const quiet = { work: [], asking: null }
  const attention = { interactions: [], plan: null, held: null }
  assert.equal(waitOf(quiet), null)
  assert.deepEqual(waitOf({ ...quiet, asking: { partners: [], count: 9 } }), { kind: 'asking', by: null })
  assert.deepEqual(waitOf({ ...quiet, work: [{ createdAt: 2, partnerId: 'q', attention: { ...attention, held: {} } }, { createdAt: 1, partnerId: 'p', attention: { ...attention, plan: {} } }] }), { kind: 'plan', by: 'p' })

  const row = (id, role, content = {}) => ({ id, role, content })
  const given = (id, workId, more) => row(id, 'notice', { kind: 'group-work', group: { workId }, ...more })
  const ids = ({ steps }) => steps.map(step => step.id)
  const rows = [given('a', 'w0'), row('b', 'assistant'), given('c', 'w1', { again: true }), row('d', 'tool_use'), row('e', 'user', { steer: true }), row('f', 'tool_use'), row('g', 'user'), row('h', 'assistant'), given('i', 'w2', { again: true }), row('j', 'assistant')]
  assert.deepEqual([ids(workSteps(rows, 'w1')), ids(workSteps(rows, 'w2'))], [['d', 'f', 'h'], ['j']])
  assert.deepEqual([workSteps(rows, 'w1').whole, workSteps(rows.slice(2, 8), 'w1').whole, workSteps([given('c', 'w1')], 'w1').whole], [true, false, true])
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

/** Makes one operation of the file system fail for one file, on every system alike: Windows does not look at permission bits. */
function failing(t, operation, file, code) {
  const real = fs[operation]
  const mocked = t.mock.method(fs, operation, (path, ...rest) => {
    if (path === file) throw Object.assign(new Error(code), { code })
    return real(path, ...rest)
  })
  syncBuiltinESMExports()
  const restore = () => { mocked.mock.restore(); syncBuiltinESMExports() }
  t.after(restore)
  return restore
}

test('The device key lasts, is written encrypted, and is kept while the system withholds its own', () => {
  const file = join(isolation.root, 'device', 'key.json')
  const first = readDeviceKey({ file, cipher })
  assert(!readFileSync(file, 'utf8').includes(Buffer.from(first.secretKey).toString('base64').slice(0, 20)))
  const again = readDeviceKey({ file, cipher })
  assert.equal(again.id, first.id)
  assert.deepEqual([...again.secretKey], [...first.secretKey])
  assert.throws(() => readDeviceKey({ file, cipher: { ...cipher, isEncryptionAvailable: () => false } }), { code: 'locked' })
  assert.equal(readDeviceKey({ file, cipher }).id, first.id, 'withheld, it is kept')
  assert.deepEqual(readdirSync(dirname(file)), ['key.json'])
})

test('A device key that cannot be read right now stays as it is', t => {
  const file = join(isolation.root, 'device-unread', 'key.json')
  const first = readDeviceKey({ file, cipher })
  const written = readFileSync(file, 'utf8')
  for (const code of ['EACCES', 'EPERM', 'EBUSY', 'EIO']) {
    const restore = failing(t, 'readFileSync', file, code)
    assert.throws(() => readDeviceKey({ file, cipher }), { code: 'key-unavailable' }, code)
    restore()
    assert.equal(readFileSync(file, 'utf8'), written, code)
  }
  assert.deepEqual(readdirSync(dirname(file)), ['key.json'])
  assert.equal(readDeviceKey({ file, cipher }).id, first.id)
})

test('A damaged device key makes way for a new one and is kept beside it', t => {
  const damage = {
    'cut short': text => text.slice(0, 20), empty: () => '', 'not an object': () => 'null', 'without a key': () => '{}',
    'not a key': () => JSON.stringify({ sealed: cipher.encryptString('c2hvcnQ=').toString('base64') }), 'of another system user': text => text,
  }
  for (const [name, spoil] of Object.entries(damage)) {
    const file = join(isolation.root, 'device ' + name, 'key.json')
    const first = readDeviceKey({ file, cipher })
    const spoilt = spoil(readFileSync(file, 'utf8'))
    writeFileSync(file, spoilt)
    const reading = name === 'of another system user' ? { ...cipher, decryptString: () => { throw new Error('other key') } } : cipher
    // Where the old one cannot be put aside, it is not replaced either.
    const restore = failing(t, 'renameSync', file, 'EPERM')
    assert.throws(() => readDeviceKey({ file, cipher: reading }), { code: 'key-unavailable' }, name)
    restore()
    assert.equal(readFileSync(file, 'utf8'), spoilt, name)
    const next = readDeviceKey({ file, cipher: reading })
    assert.notEqual(next.id, first.id, name)
    assert.equal(readDeviceKey({ file, cipher }).id, next.id, name)
    const kept = readdirSync(dirname(file)).filter(entry => entry !== basename(file))
    assert.equal(kept.length, 1, name)
    assert.match(kept[0], /^key\.json\.unreadable-\d+$/u)
    assert.equal(readFileSync(join(dirname(file), kept[0]), 'utf8'), spoilt, name)
  }
})

test('While the device key cannot be read the app goes on, says so, and is the same computer after a retry', async t => {
  const world = await setup(t)
  const [id] = world.relay.online.keys()
  const { dials } = world.relay
  const restore = failing(t, 'readFileSync', world.files.key, 'EACCES')
  world.who.account = { id: 'u2' }
  world.remote.accountChanged({ owner: 'u2', credentials: {} })
  assert.equal((await world.view()).state, 'key-unavailable')
  assert.equal(world.views.at(-1).state, 'key-unavailable')
  assert.equal((await world.ask('retry')).state, 'key-unavailable')
  assert.equal(world.relay.dials, dials)
  restore()
  await world.ask('retry')
  await world.online()
  assert.deepEqual([...world.relay.online.keys()], [id])
})

test('A new device key that cannot be written is not used', t => {
  const file = join(isolation.root, 'device-unwritten', 'key.json')
  const restore = failing(t, 'writeFileSync', file + '.tmp', 'ENOSPC')
  assert.throws(() => readDeviceKey({ file, cipher }), { code: 'key-unavailable' })
  restore()
  assert.equal(readDeviceKey({ file, cipher }).id, readDeviceKey({ file, cipher }).id)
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
