import assert from 'node:assert/strict'
import { readFileSync, symlinkSync, unlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { scriptedEngine } from './partner-scripted-engine.mjs'

const NO_SHORTCUTS = Object.freeze([])

// The partner chat end to end without DSH: the generated client bundle is
// mounted in jsdom against the real partner RPC, store, conductor and feed,
// driven by a scripted engine. Host contracts the chat relies on (images,
// quotes, queue edits, the live feed, timeline accounting) are checked first.
const isolation = createCheckEnvironment('check-partner-chat')
const require = createRequire(import.meta.url)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64').toString('base64')

const settle = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms))
async function until(predicate, label, ms = 5000) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > ms) throw Error(`timed out waiting for ${label}`)
    await settle(10)
  }
}

try {
  const { PartnerRegistry } = await import('../packages/dsh-assistant/core/partners/registry.js')
  const { PartnerConductor, modelText } = await import('../packages/dsh-assistant/core/engine/conductor.js')
  const { PartnerFeed } = await import('../packages/dsh-assistant/core/engine/feed.js')
  const { createPartnerRpc, isPartnerEndpoint } = await import('../packages/dsh-assistant/dsh/partner-rpc.js')
  const { buildTimeline, plainText } = await import('../packages/dsh-assistant/dsh/ui/timeline.js')

  const registry = new PartnerRegistry(join(isolation.pluginsHome, 'assistant'))
  const engine = scriptedEngine()
  const reports = []
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: '', partnerMemory: '' }), report: error => reports.push(error) })
  const feed = new PartnerFeed(conductor, { holdMs: 40, capacity: 50 })
  const rpc = createPartnerRpc({ registry, conductor, feed })

  // Attachments: stored by content hash in the partner home, read back as given;
  // a foreign type, broken base64 and a planted link are refused.
  const a = registry.create({ name: 'hx-test-图' })
  const attachments = registry.home(a.id).attachments
  const image = attachments.save({ mediaType: 'image/png', data: PNG, name: 'dot\u0007.png' })
  assert.deepEqual(attachments.save({ mediaType: 'image/png', data: PNG, name: 'dot.png' }).id, image.id, 'the same bytes are stored once')
  assert.equal(image.name, 'dot.png')
  assert.equal(attachments.read(image), PNG)
  assert.deepEqual(attachments.ref({ id: image.id, mediaType: 'image/png' }).bytes, Buffer.from(PNG, 'base64').length)
  assert.throws(() => attachments.save({ mediaType: 'image/svg+xml', data: PNG }), /只支持/)
  assert.throws(() => attachments.save({ mediaType: 'image/png', data: '@@@' }), /base64/)
  assert.throws(() => attachments.ref({ id: '0'.repeat(64), mediaType: 'image/png' }), /不存在/)
  assert.throws(() => attachments.read({ id: '../x', mediaType: 'image/png' }), /标识无效/)
  const stored = join(registry.home(a.id).root, 'attachments', `${image.id}.png`)
  unlinkSync(stored)
  symlinkSync(join(isolation.root, 'outside.png'), stored)
  assert.throws(() => attachments.read(image), /链接/)
  unlinkSync(stored)

  // Inputs: words, images and a quote are stored apart; the model reads the
  // quote before the words. Sending queues the input before the engine is
  // attached; a send into a held, empty queue is the user carrying on.
  const b = registry.create({ name: 'hx-test-乙' })
  const sessionB = b.canonicalSessionId
  const quoted = registry.appendMessage(sessionB, { role: 'assistant', content: { text: `**旧回答**${'长'.repeat(700)}` }, source: 'hx' })
  let releaseStart
  const realStart = engine.start
  engine.start = spec => new Promise(resolve => { releaseStart = () => resolve(realStart(spec)) })
  const sending = conductor.send(b.id, { text: '问一下', images: [{ mediaType: 'image/png', data: PNG, name: 'p.png' }], quote: { messageId: quoted.id }, clientId: 'hx-1' })
  await settle()
  const [queued] = registry.queue(sessionB).inputs
  assert.equal(queued.clientId, 'hx-1', 'the input is queued while the engine attaches')
  assert.equal(queued.content.quote.text.length, 601, 'a quote keeps the head of the message')
  assert.deepEqual(queued.content.images.map(row => row.mediaType), ['image/png'])
  releaseStart()
  await sending
  engine.start = realStart
  await until(() => engine.handles[0]?.sent.length === 1, 'the first send')
  const handleB = engine.handles[0]
  assert.match(handleB.sent[0].text, /^（引用你之前的回复）\n> \*\*旧回答\*\*长+…\n\n问一下$/)
  assert.deepEqual(handleB.sent[0].staged, { images: [{ staged: 'image/png', bytes: PNG.length }], files: [] })
  assert.equal(registry.findMessage(sessionB, 'hx-1').content.text, '问一下', 'the timeline keeps the words apart from the quote')
  assert.throws(() => conductor.inputContent(b.id, sessionB, { text: 'x', quote: { messageId: 'nope' } }), /只能引用/)
  assert.throws(() => conductor.inputContent(b.id, sessionB, { text: ' ' }), /不能为空/)
  assert.throws(() => conductor.inputContent(b.id, sessionB, { text: '', images: Array(5).fill({ mediaType: 'image/png', data: PNG }) }), /最多/)
  assert.equal(modelText({ text: '只有字' }), '只有字')

  // The queue while a turn runs: edit (with an image) and delete; a stop holds
  // it, a new send with nothing else waiting carries on.
  await conductor.send(b.id, { text: '排队一', clientId: 'hx-2' })
  await conductor.send(b.id, { text: '排队二', clientId: 'hx-3' })
  const [first, second] = registry.queue(sessionB).inputs
  conductor.editQueued(b.id, first.id, { text: '排队一（改过）', images: [{ id: image.id, mediaType: 'image/png' }] })
  assert.throws(() => conductor.editQueued(b.id, first.id, { text: '', images: [{ id: 'f'.repeat(64), mediaType: 'image/png' }] }), /不存在/)
  conductor.removeQueued(b.id, second.id)
  assert.deepEqual(registry.queue(sessionB).inputs.map(row => [row.content.text, row.content.images?.length ?? 0]), [['排队一（改过）', 1]])
  assert.throws(() => conductor.editQueued(b.id, 'missing', { text: 'x' }), { code: 'not-found', message: '这条消息已被删除' })
  await conductor.interrupt(b.id)
  assert.equal(registry.queue(sessionB).paused, true)
  assert.equal(handleB.sent.length, 1, 'a stopped queue holds')
  await conductor.resumeQueue(b.id)
  await until(() => handleB.sent.length === 2, 'the resumed input')
  assert.equal(handleB.sent[1].text, '排队一（改过）')
  assert.deepEqual(await conductor.interrupt(b.id), { interrupted: true })
  assert.deepEqual(registry.queue(sessionB), { paused: true, inputs: [] })
  await conductor.send(b.id, { text: '停了之后接着说', clientId: 'hx-4' })
  await until(() => handleB.sent.length === 3, 'a send into an empty held queue')
  handleB.finish()

  // An image the engine refuses leaves the input first in a held queue, with the failure on the timeline.
  engine.stage = async () => { throw Object.assign(Error('图片太大'), { code: 'invalid-image' }) }
  await conductor.send(b.id, { text: '带图', images: [{ id: image.id, mediaType: 'image/png' }], clientId: 'hx-5' })
  await until(() => registry.queue(sessionB).paused, 'the refused image')
  assert.deepEqual(registry.queue(sessionB).inputs.map(row => row.clientId), ['hx-5'])
  assert.deepEqual(registry.messages(sessionB).at(-1).content, { kind: 'send-failed', clientId: 'hx-5', message: '图片太大' })
  // An input edited while its images were staged is not sent as staged.
  let releaseStage
  engine.stage = images => new Promise(resolve => { releaseStage = () => resolve(images.map(() => ({ staged: 'old' }))) })
  await conductor.resumeQueue(b.id)
  await until(() => releaseStage, 'staging')
  const pending = registry.queue(sessionB).inputs[0]
  conductor.editQueued(b.id, pending.id, { text: '带图（改过）', images: [{ id: image.id, mediaType: 'image/png' }] })
  engine.stage = async images => images.map(() => ({ staged: 'new' }))
  releaseStage()
  await until(() => handleB.sent.length === 4, 'the edited input')
  assert.deepEqual([handleB.sent[3].text, handleB.sent[3].staged.images], ['带图（改过）', [{ staged: 'new' }]])
  handleB.finish()

  // Editing holds a queued input: the turn ending meanwhile does not send it,
  // nothing queued after it overtakes it, and it goes out as edited, in its
  // place. Once it has left the queue the refusal tells sent from deleted.
  const c = registry.create({ name: 'hx-test-丙' })
  const sessionC = c.canonicalSessionId
  await conductor.send(c.id, { text: '先跑的一轮', clientId: 'hx-c0' })
  const handleC = engine.handles.at(-1)
  const sentC = () => handleC.sent.map(row => row.text)
  await until(() => sentC().length === 1, 'the running turn')
  await conductor.send(c.id, { text: '要改的', clientId: 'hx-c1' })
  await conductor.send(c.id, { text: '后面的', clientId: 'hx-c2' })
  const [edited, behind] = registry.queue(sessionC).inputs
  assert.deepEqual(conductor.holdQueued(c.id, edited.id), { heldMs: conductor.editHoldMs })
  handleC.finish()
  await settle(30)
  assert.deepEqual(sentC(), ['先跑的一轮'], 'a held input is not sent when the turn ends, nor is the one behind it')
  conductor.editQueued(c.id, edited.id, { text: '要改的（改好了）' })
  await until(() => sentC().length === 2, 'the edited input')
  assert.equal(sentC()[1], '要改的（改好了）')
  assert.equal(registry.findMessage(sessionC, 'hx-c1').id, edited.id, 'an input keeps its id in the timeline')
  assert.throws(() => conductor.holdQueued(c.id, edited.id), { code: 'input-sent' })
  assert.throws(() => conductor.editQueued(c.id, edited.id, { text: 'x' }), { code: 'input-sent' })
  // A cancelled edit lets the input go as it was.
  conductor.holdQueued(c.id, behind.id)
  handleC.finish()
  await settle(30)
  assert.equal(sentC().length, 2)
  assert.deepEqual(conductor.releaseQueued(c.id, behind.id), { released: true })
  await until(() => sentC().length === 3, 'the released input')
  assert.equal(sentC()[2], '后面的')
  // Deleting ends the hold; a hold nobody renews lapses and the input goes on.
  await conductor.send(c.id, { text: '要删的', clientId: 'hx-c3' })
  const doomed = registry.queue(sessionC).inputs[0]
  conductor.holdQueued(c.id, doomed.id)
  conductor.removeQueued(c.id, doomed.id)
  assert.equal(conductor.isHeld(sessionC, doomed.id), false)
  assert.throws(() => conductor.editQueued(c.id, doomed.id, { text: 'x' }), { code: 'not-found' })
  const leaseMs = conductor.editHoldMs
  conductor.editHoldMs = 150
  await conductor.send(c.id, { text: '没人续的', clientId: 'hx-c4' })
  conductor.holdQueued(c.id, registry.queue(sessionC).inputs[0].id)
  handleC.finish()
  await settle(30)
  assert.equal(sentC().length, 3, 'held while the lease runs')
  await until(() => sentC().length === 4, 'the lapsed hold')
  assert.equal(sentC()[3], '没人续的')
  conductor.editHoldMs = leaseMs
  handleC.finish()
  // An input that starts being edited while its images are staged is not taken; its edit is.
  const imageC = registry.home(c.id).attachments.save({ mediaType: 'image/png', data: PNG, name: 'c.png' })
  let releaseStaging
  let stagings = 0
  engine.stage = images => new Promise(resolve => { stagings += 1; releaseStaging = () => resolve(images.map(() => ({ staged: 'first' }))) })
  await conductor.send(c.id, { text: '带图要改', images: [{ id: imageC.id, mediaType: 'image/png' }], clientId: 'hx-c5' })
  await until(() => releaseStaging, 'staging the images')
  const staging = registry.queue(sessionC).inputs[0]
  conductor.holdQueued(c.id, staging.id)
  engine.stage = async images => { stagings += 1; return images.map(() => ({ staged: 'second' })) }
  releaseStaging()
  await settle(30)
  assert.equal(sentC().length, 4, 'an input held while its images were staged is not taken')
  await conductor.resumeQueue(c.id)
  assert.equal(stagings, 1, 'nor are its images staged again while it is held')
  conductor.editQueued(c.id, staging.id, { text: '带图改好了', images: [{ id: imageC.id, mediaType: 'image/png' }] })
  await until(() => sentC().length === 5, 'the edited input with images')
  assert.deepEqual([handleC.sent[4].text, handleC.sent[4].staged.images], ['带图改好了', [{ staged: 'second' }]])
  handleC.finish()
  // Quoting a message with images says so, to the model as well.
  const pictured = registry.findMessage(sessionC, 'hx-c5')
  assert.equal(conductor.quoteOf(sessionC, { messageId: pictured.id }).images, 1)
  assert.equal(modelText({ text: '这张', quote: { role: 'user', text: '', images: 2 } }), '（引用我之前说的）\n> （2 张图片）\n\n这张')
  registry.setHidden(c.id, true)

  // The feed: events after a cursor, held until one arrives; a cursor from
  // another process or older than what is kept asks for a fresh snapshot.
  const watched = feed.watch(b.id)
  assert.deepEqual((await feed.wait(b.id, watched.cursor)).events, [], 'an idle hold ends empty')
  const waiting = feed.wait(b.id, watched.cursor)
  handleB.emit({ type: 'delta', block: 'text', text: '流' })
  const woken = await waiting
  assert.deepEqual(woken.events.map(row => row.event.type), ['delta'])
  assert.equal(feed.watch(b.id).streaming.text, '流')
  assert.deepEqual(await feed.wait(b.id, { epoch: 'other', seq: 0 }), { reset: true })
  for (let index = 0; index < 60; index += 1) handleB.emit({ type: 'delta', block: 'text', text: '.' })
  assert.deepEqual(await feed.wait(b.id, woken.cursor), { reset: true }, 'a cursor older than the kept events resets')
  const aborted = new AbortController()
  const held = feed.wait(b.id, feed.watch(b.id).cursor, aborted.signal)
  aborted.abort()
  assert.deepEqual((await held).events, [])
  handleB.emit({ type: 'message', clientId: 'reply', role: 'assistant', content: { text: '流式之后的正文' } })
  assert.equal(feed.watch(b.id).streaming.text, '', 'a stored reply replaces what was streamed')

  // RPC: unknown fields are refused; the roster leaves hidden partners out.
  assert.ok(isPartnerEndpoint('partners/chat') && !isPartnerEndpoint('partners/resolve'))
  await assert.rejects(rpc('partners/list', { extra: 1 }), /不接受参数/)
  await assert.rejects(rpc('partners/send', { chatId: b.id }), /缺少参数 clientId/)
  await assert.rejects(rpc('partners/chat', { chatId: b.id, beforeSeq: 0 }), /正整数/)
  registry.setEngineHandle(registry.get(a.id).canonicalSessionId, { engine: engine.id, engineSessionId: 'hx-native-a' })
  registry.setHidden(a.id, true)
  const roster = await rpc('partners/list', {})
  assert.deepEqual(roster.partners.map(row => row.name), ['hx-test-乙'])
  assert.equal(roster.partners[0].preview.text, '流式之后的正文')
  const snapshot = await rpc('partners/chat', { chatId: b.id })
  assert.deepEqual(snapshot.messages.map(row => row.seq), registry.messages(sessionB).map(row => row.seq))
  assert.equal((await rpc('partners/attachment', { chatId: b.id, id: image.id, mediaType: 'image/png' })).data, PNG, "the image is read from the sender's home")

  // Timeline accounting: every stored row is shown by exactly one item, in the stored order, for any mix of roles.
  const roles = ['user', 'assistant', 'thinking', 'tool_use', 'tool_result', 'approval', 'ask_user', 'notice', 'error', 'agent_switch', 'plan']
  for (let round = 0; round < 300; round += 1) {
    const rows = Array.from({ length: 1 + Math.floor(Math.random() * 40) }, (_, index) => {
      const role = roles[Math.floor(Math.random() * roles.length)]
      return { id: `m${index}`, seq: index + 1, role, toolUseId: role.startsWith('tool') || role === 'approval' ? `t${Math.floor(Math.random() * 4)}` : null, content: { text: 'x' } }
    })
    const seqs = buildTimeline(rows).flatMap(item => item.seqs)
    assert.deepEqual(seqs, rows.map(row => row.seq), JSON.stringify(rows.map(row => row.role)))
  }
  const approvalTurn = buildTimeline([
    { id: '1', seq: 1, role: 'tool_use', toolUseId: 't', content: { name: 'x' } },
    { id: '2', seq: 2, role: 'approval', toolUseId: 't', content: { outcome: 'allowed' } },
    { id: '3', seq: 3, role: 'tool_result', toolUseId: 't', content: { text: 'ok' } },
  ])
  assert.equal(approvalTurn.length, 1, 'an approval for a call in flight stays with that call')
  assert.equal(approvalTurn[0].steps[0].result.seq, 3)
  assert.deepEqual(approvalTurn[0].seqs, [1, 2, 3])
  assert.equal(approvalTurn[0].decisions.length, 0, 'a granted approval leaves no line: the call shows what ran')
  const refusedTurn = buildTimeline([
    { id: '1', seq: 1, role: 'tool_use', toolUseId: 't', content: { name: 'x' } },
    { id: '2', seq: 2, role: 'approval', toolUseId: 't', content: { outcome: 'rejected' } },
    { id: '3', seq: 3, role: 'tool_result', toolUseId: 't', content: { text: 'no' } },
    { id: '4', seq: 4, role: 'approval', toolUseId: 't', content: { outcome: 'allowed' } },
  ])
  assert.equal(refusedTurn.length, 1)
  assert.deepEqual(refusedTurn[0].decisions.map(row => row.message.seq), [2], 'a refusal stays visible; an approval settled after its call is still counted there')
  assert.deepEqual(buildTimeline([{ id: '1', seq: 1, role: 'approval', content: { outcome: 'allowed' } }]).map(item => item.kind), ['approval'], 'an approval with no call beside it stands alone')
  assert.equal(plainText('**粗体**\n\n```js\ncode()\n```'), '粗体 code()')

  // The client: the generated bundle mounted in jsdom against this RPC.
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'http://127.0.0.1:19431/', pretendToBeVisual: true })
  const globals = ['window', 'document', 'navigator', 'HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement', 'Element', 'Node', 'Event', 'KeyboardEvent', 'InputEvent', 'CompositionEvent', 'MouseEvent', 'FocusEvent', 'PointerEvent', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'FileReader', 'File', ...Object.getOwnPropertyNames(dom.window).filter(key => /^(HTML.*Element|SVG.*Element)$/.test(key))]
  for (const key of globals) if (dom.window[key]) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true })
  globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window)
  globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window)
  globalThis.CSS = { escape: value => value }
  // Like Chromium (152), removing the focused element fires focusout on it first; jsdom fires nothing.
  const removeChild = dom.window.Node.prototype.removeChild
  dom.window.Node.prototype.removeChild = function (child) {
    const active = dom.window.document.activeElement
    if (active && active !== dom.window.document.body && child.contains(active)) active.dispatchEvent(new dom.window.FocusEvent('focusout', { bubbles: true, relatedTarget: null }))
    return removeChild.call(this, child)
  }
  dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  HTMLElement.prototype.scrollIntoView = function () {}
  const React = require('react')
  const { createRoot } = require('react-dom/client')
  // The chat updates from a long poll, so the check lets React schedule as in a browser and waits for the DOM.
  const act = async action => { await action(); await settle(5) }
  const h = React.createElement

  const rpcCalls = []
  // The next call to this endpoint fails as if the Host could not be reached.
  let failing = null
  // While set, live events (or the chat snapshot) reach the page only once it resolves.
  let eventsGate = null
  let snapshotGate = null
  const connection = {
    rpc: {
      async call(_channel, endpoint, payload, signal) {
        rpcCalls.push(endpoint)
        if (endpoint === failing) {
          failing = null
          return { ok: false, error: { code: 'command-error', message: 'hx 连接中断', details: {} } }
        }
        if (!isPartnerEndpoint(endpoint)) {
          const values = { 'navigation/get': { collapsed: { partners: false, apps: false } } }
          return { ok: true, value: values[endpoint] ?? {} }
        }
        try {
          const value = await rpc(endpoint, structuredClone(payload), signal)
          if (endpoint === 'partners/events') await eventsGate?.promise
          if (endpoint === 'partners/chat') await snapshotGate?.promise
          return { ok: true, value }
        } catch (error) { return { ok: false, error: { code: error.code ?? 'error', message: error.message, details: {} } } }
      },
    },
  }
  const registrations = []
  const selected = []
  const disposers = []
  const scope = {
    connection,
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {}, current: null }), subscribe: () => () => {} }, refresh: async () => {} },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
    layout: { beginNavigation: () => new AbortController().signal, selectPanel: id => selected.push(id) },
    shortcuts: { catalog: { subscribe: () => () => {}, getSnapshot: () => NO_SHORTCUTS } },
    locale: { bind: () => key => key },
    remote: { session: {}, agentPresets: {} },
    slots: {
      entries: () => [],
      subscribe: () => () => {},
      inject(name, install) { if (name === 'main') [...install()] },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
    get: () => undefined,
    effect(register) { disposers.push(register()) },
  }
  let definition
  dom.window.__ModuleLoader__ = { load(value) { definition = value } }
  new Function('window', readFileSync(new URL('../packages/dsh-assistant/dsh/client.js', import.meta.url), 'utf8'))(dom.window)
  // Like the official primitive, Markdown without its labels cannot render a code block.
  const Markdown = props => {
    if (!props.labels?.code?.copyLabel) throw Error('MarkdownText rendered without labels')
    return h('div', { 'data-markdown': true }, props.text)
  }
  const primitives = { MarkdownText: Markdown, Tooltip: props => props.children, Menu: () => null, Modal: () => null, Toast: () => null }
  definition.factory(name => (name === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(name))).apply({ provide() {}, inject(_names, activate) { activate(scope) } })
  const panel = registrations.find(entry => entry.options.name === 'main' && entry.options.key === 'assistant-partner')
  assert.ok(panel, 'the chat is a main panel of its own')

  // Until a chat's first snapshot arrives it shows the roster's name and that it is loading.
  const root = createRoot(document.getElementById('app'))
  snapshotGate = Promise.withResolvers()
  await act(async () => root.render(h(panel.component)))
  const $ = selector => document.querySelector(selector)
  const $$ = selector => [...document.querySelectorAll(selector)]
  const shown = () => $$('.pc-scroll [data-seq],.pc-scroll [data-seqs]').flatMap(element => (element.dataset.seq ? [Number(element.dataset.seq)] : element.dataset.seqs.split(' ').map(Number)))
  await act(async () => { await until(() => $('.dshp-partner-chat[data-partner]'), 'the first partner to open') })
  assert.equal($('.dshp-partner-chat').dataset.partner, b.id, 'a panel without a choice opens the first partner of the roster')
  assert.ok($('.pc-pending[data-loading="true"]'), 'the chat shows it is loading')
  assert.equal($('.pc-title').textContent, 'hx-test-乙', 'the roster names the partner before the snapshot')
  assert.equal($('.pc-input').getAttribute('placeholder'), '给 hx-test-乙 发消息')
  snapshotGate.resolve()
  snapshotGate = null
  await act(async () => { await until(() => shown().length === registry.messages(sessionB).length, 'the timeline') })
  assert.deepEqual(shown(), registry.messages(sessionB).map(row => row.seq), 'every stored row is shown once, in order')

  // Work folds by default and opens on request.
  handleB.emit({ type: 'message', clientId: 'w1', role: 'thinking', content: { text: '先想一想' } })
  handleB.emit({ type: 'message', clientId: 'w2', role: 'tool_use', toolUseId: 'call-1', content: { name: 'hx_lookup', arguments: '{"q":1}' } })
  handleB.emit({ type: 'message', clientId: 'w3', role: 'tool_result', toolUseId: 'call-1', content: { text: '{"found":true}', isError: false } })
  await act(async () => { await until(() => $$('.pc-work-head').length > 0 && shown().length === registry.messages(sessionB).length, 'the work item') })
  const workHead = $$('.pc-work-head').at(-1)
  assert.equal(workHead.getAttribute('aria-expanded'), 'false')
  assert.equal(document.body.textContent.includes('先想一想'), false, 'thinking is folded')
  await act(async () => workHead.click())
  assert.ok(document.body.textContent.includes('先想一想'))
  await act(async () => $$('.pc-step-head').find(button => button.textContent.includes('hx_lookup')).click())
  assert.ok($$('.pc-code').some(element => element.textContent.includes('"q": 1')), 'the call arguments open under the tool')

  // Streaming, then the stored reply.
  const input = $('.pc-input')
  const type = async text => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const enter = async () => act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
  // An IME composes in the field itself: every composing input keeps its text, and the committed word stays.
  await act(async () => { input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' })) })
  for (const composing of ['n', 'ni', 'ni h', 'ni hao']) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, composing)
      input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, inputType: 'insertCompositionText', data: composing }))
    })
    assert.equal(input.value, composing, 'the composing text stays in the field')
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, '你好')
    input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, inputType: 'insertCompositionText', data: '你好' }))
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '你好' }))
  })
  assert.equal(input.value, '你好', 'the committed word stays after the composition ends')
  await type('')
  await type('界面发的一句')
  await enter()
  await act(async () => { await until(() => handleB.sent.length === 5, 'the composer send') })
  assert.equal(input.value, '', 'the composer empties at once')
  handleB.emit({ type: 'delta', block: 'text', text: '正在流' })
  await act(async () => { await until(() => $('[data-live="true"]')?.textContent.includes('正在流'), 'streamed text') })
  assert.ok($('button[aria-label="停止这一轮"]'), 'a running turn can be stopped')

  // Pressing on the composer's own surface writes in it. A press in a menu it portals out (the new conversation's
  // folder picker) reaches the same handler through the React tree; taking focus there would close the menu before
  // it selects, so focus stays where the press put it.
  const composerBox = $('.pc-composer')
  // The composer is glass: its hover, press and soft keys are ink washes, never the solid overlay (DESIGN.md §2.4).
  const { PARTNER_CHAT_CSS } = await import('../packages/dsh-assistant/dsh/ui/chat-styles.js')
  assert.ok(PARTNER_CHAT_CSS.includes('.pc-composer{--pc-hover:color-mix(in srgb,var(--pc-t1) 8%,transparent);--pc-press:color-mix(in srgb,var(--pc-t1) 12%,transparent)}'))
  const pressOn = (target) => {
    let prevented = false
    composerBox[Object.keys(composerBox).find((key) => key.startsWith('__reactProps'))].onMouseDown({ currentTarget: composerBox, target, preventDefault: () => { prevented = true } })
    return prevented
  }
  const portaled = document.createElement('div')
  document.body.append(portaled)
  input.blur()
  assert.equal(pressOn(portaled), false, 'a press in a portaled menu is not a press on the composer')
  assert.notEqual(document.activeElement, input)
  assert.equal(pressOn(composerBox), true, 'a press on the composer surface writes in it')
  assert.equal(document.activeElement, input)
  portaled.remove()

  // Queue: what is sent while a turn runs waits, can be edited (an image added) or deleted, and goes when the turn ends.
  await type('排队的甲')
  await enter()
  await type('排队的乙')
  await enter()
  await act(async () => { await until(() => $$('.pc-queue-item').length === 2, 'two queued inputs') })
  await act(async () => $$('.pc-queue-item')[0].querySelector('button[aria-label="编辑这条消息"]').click())
  assert.equal($('.pc-composer').dataset.editing, 'true')
  assert.equal(input.value, '排队的甲')
  // jsdom has no DataTransfer; the picker only needs its files to be iterable.
  const picker = $('.pc-composer input[type=file]')
  Object.defineProperty(picker, 'files', { value: [new File([Buffer.from(PNG, 'base64')], 'hx.png', { type: 'image/png' })], configurable: true })
  await act(async () => { picker.dispatchEvent(new Event('change', { bubbles: true })); await until(() => $$('.pc-composer .pc-thumb').length === 1, 'the attached image') })
  await type('排队的甲（改过）')
  await enter()
  await act(async () => { await until(() => registry.queue(sessionB).inputs[0]?.content.images?.length === 1, 'the saved edit') })
  assert.equal(registry.queue(sessionB).inputs[0].content.text, '排队的甲（改过）')
  await act(async () => { await until(() => $$('.pc-queue-item')[0]?.querySelector('img.pc-thumb'), 'the queued thumbnail') })
  // A browser focuses a clicked button; jsdom does not, so the checks focus it first.
  await act(async () => { const remove = $$('.pc-queue-item')[1].querySelector('button[aria-label="删除这条消息"]'); remove.focus(); remove.click() })
  await settle(30)
  await act(async () => { await until(() => $$('.pc-queue-item').length === 1, 'the deleted input') })
  assert.ok(document.activeElement === input, 'a removed queue row hands focus to the composer')
  handleB.emit({ type: 'message', clientId: 'r5', role: 'assistant', content: { text: '第五轮答完' } })
  handleB.finish()
  await act(async () => { await until(() => handleB.sent.length === 6, 'the queued input after the turn') })
  assert.equal(handleB.sent[5].text, '排队的甲（改过）')
  assert.equal($$('.pc-queue-item').length, 0)

  // Approval and question cards answer through the conductor.
  handleB.emit({ type: 'interaction', interaction: { id: 'ap-1', kind: 'approval', toolName: 'hx_tool', reason: '要写文件' } })
  await act(async () => { await until(() => $('.pc-card'), 'the approval card') })
  await act(async () => { const reject = $$('.pc-card button').find(button => button.textContent === '拒绝'); reject.focus(); reject.click() })
  await act(async () => { await until(() => !$('.pc-card'), 'the settled approval') })
  await settle(30)
  assert.ok(document.activeElement === input, 'focus goes to the composer, not the page, once the card is answered')
  assert.deepEqual(handleB.answers.at(-1), ['ap-1', { decision: 'reject' }])
  handleB.emit({ type: 'interaction', interaction: { id: 'q-1', kind: 'question', questions: [{ id: 'color', question: '哪个颜色？', options: [{ label: '蓝' }, { label: '橙' }], multiSelect: false }] } })
  await act(async () => { await until(() => $('.pc-card'), 'the question card') })
  const submit = () => $$('.pc-card button').find(button => button.textContent === '提交回答')
  assert.equal(submit().getAttribute('aria-disabled'), 'true', 'nothing chosen, nothing to submit')
  await act(async () => submit().click())
  assert.equal(handleB.answers.at(-1)[0], 'ap-1', 'an unavailable submit sends nothing')
  await act(async () => $$('.pc-option').find(button => button.textContent.includes('蓝')).click())
  assert.equal($$('.pc-option').find(button => button.textContent.includes('蓝')).getAttribute('aria-pressed'), 'true')
  await act(async () => submit().click())
  assert.deepEqual(handleB.answers.at(-1), ['q-1', { answers: [{ id: 'color', selected: ['蓝'] }] }])

  // Stop: the turn ends as stopped and a queued input waits behind 继续发送.
  await type('停之前排的')
  await enter()
  await act(async () => { await until(() => $$('.pc-queue-item').length === 1, 'the input queued before the stop') })
  const interruptsBefore = handleB.interrupts
  await act(async () => { const stop = $('button[aria-label="停止这一轮"]'); stop.focus(); stop.click() })
  await act(async () => { await until(() => $('.pc-queue-title')?.textContent.startsWith('已暂停'), 'the held queue') })
  await settle(30)
  assert.ok(document.activeElement === $('.pc-composer-main') && $('.pc-composer-main').dataset.mode === 'call', 'the stop button turns into the call button in place and keeps focus')
  assert.equal(handleB.interrupts, interruptsBefore + 1)
  assert.ok($$('.pc-divider').some(element => element.textContent === '已停止这一轮'))
  await act(async () => $$('.pc-queue button').find(button => button.textContent === '继续发送').click())
  await act(async () => { await until(() => handleB.sent.length === 7, 'the resumed input') })
  handleB.emit({ type: 'message', clientId: 'r7', role: 'assistant', content: { text: '可以引用的一句' } })
  handleB.finish()

  // Quote reply: the quoted message shows in the bubble and reaches the model before the words.
  await act(async () => { await until(() => $$('.pc-row[data-role="assistant"]').some(row => row.textContent.includes('可以引用的一句')), 'the reply to quote') })
  await act(async () => $$('.pc-row[data-role="assistant"]').find(row => row.textContent.includes('可以引用的一句')).querySelector('button[aria-label="引用回复"]').click())
  assert.ok($('.pc-composer-quote').textContent.includes('可以引用的一句'))
  await type('就这句')
  await enter()
  await act(async () => { await until(() => handleB.sent.length === 8, 'the quoting send') })
  assert.match(handleB.sent[7].text, /^（引用你之前的回复）\n> 可以引用的一句\n\n就这句$/)
  await act(async () => { await until(() => $$('.pc-quote').some(element => element.textContent.includes('可以引用的一句')), 'the quote in the bubble') })
  handleB.finish()

  // Editing from the chat holds the input on the Host, renewed while the
  // edit is open: the turn ending meanwhile sends nothing. A save that fails
  // keeps the edit open to retry; a saved edit goes out and the composer gets
  // back what it held before the edit.
  const composerEditing = () => $('.pc-composer').dataset.editing === 'true'
  const chip = () => $('.pc-composer-chip:not([data-kind="quote"])')
  const editButton = index => $$('.pc-queue-item')[index].querySelector('button[aria-label="编辑这条消息"]')
  const sendButton = () => $('.pc-composer-main')
  await type('编辑前跑的一轮')
  await enter()
  await act(async () => { await until(() => handleB.sent.length === 9, 'the running turn') })
  await type('编辑中排队的')
  await enter()
  await act(async () => { await until(() => $$('.pc-queue-item').length === 1, 'the queued input') })
  await type('还没发的草稿')
  conductor.editHoldMs = 120
  await act(async () => editButton(0).click())
  await act(async () => { await until(() => composerEditing() && input.value === '编辑中排队的', 'the edit') })
  assert.equal($('.pc-queue-item').dataset.editing, 'true')
  await type('编辑中排队的（改过）')
  await settle(400)
  await act(async () => handleB.finish())
  await settle(40)
  assert.equal(handleB.sent.length, 9, 'the turn ending while an edit is open sends nothing, past the lease thanks to renewals')
  assert.equal(input.value, '编辑中排队的（改过）')
  failing = 'partners/queue/edit'
  await enter()
  await act(async () => { await until(() => $('.pc-dock .pc-error')?.textContent.includes('hx 连接中断'), 'the failed save') })
  assert.ok(composerEditing() && input.value === '编辑中排队的（改过）', 'a failed save keeps the edit open')
  assert.equal(handleB.sent.length, 9)
  await enter()
  await act(async () => { await until(() => handleB.sent.length === 10, 'the saved edit') })
  conductor.editHoldMs = leaseMs
  assert.equal(handleB.sent[9].text, '编辑中排队的（改过）')
  await act(async () => { await until(() => !composerEditing() && input.value === '还没发的草稿', 'the draft from before the edit') })

  // Cancelling leaves the input as it was; it goes when the turn ends.
  await enter()
  await act(async () => { await until(() => $$('.pc-queue-item').length === 1, 'the draft queued') })
  await act(async () => editButton(0).click())
  await act(async () => { await until(composerEditing, 'the second edit') })
  await type('不要的修改')
  await act(async () => chip().querySelector('button[aria-label="取消编辑"]').click())
  assert.ok(!composerEditing() && input.value === '')
  await act(async () => handleB.finish())
  await act(async () => { await until(() => handleB.sent.length === 11, 'the input as it was') })
  assert.equal(handleB.sent[10].text, '还没发的草稿')

  // The input leaves the queue under an open edit (its hold lapsed): the
  // changes stay as a new message to send or drop. An edit without changes just closes.
  await type('会被发走的')
  await enter()
  await act(async () => { await until(() => $$('.pc-queue-item').length === 1, 'the input to lose') })
  await act(async () => editButton(0).click())
  await act(async () => { await until(composerEditing, 'the third edit') })
  await type('会被发走的（改过）')
  conductor.releaseQueued(b.id, registry.queue(sessionB).inputs[0].id)
  await act(async () => handleB.finish())
  await act(async () => { await until(() => chip()?.dataset.kind === 'detached', 'the detached draft') })
  assert.equal(handleB.sent[11].text, '会被发走的')
  assert.equal(input.value, '会被发走的（改过）', 'the changes are kept')
  assert.equal(chip().textContent, '原消息已发出，修改可作为新消息发送')
  assert.notEqual(sendButton().getAttribute('aria-label'), '保存修改', 'a detached draft goes as a new message')
  await enter()
  await act(async () => { await until(() => $$('.pc-queue-item').length === 1 && !composerEditing(), 'the changes queued as a new message') })
  await act(async () => handleB.finish())
  await act(async () => { await until(() => handleB.sent.length === 13, 'the new message') })
  assert.equal(handleB.sent[12].text, '会被发走的（改过）')
  await type('再来一条')
  await enter()
  await act(async () => { await until(() => $$('.pc-queue-item').length === 1, 'one more input') })
  await act(async () => editButton(0).click())
  await act(async () => { await until(composerEditing, 'the fourth edit') })
  conductor.releaseQueued(b.id, registry.queue(sessionB).inputs[0].id)
  await act(async () => handleB.finish())
  await act(async () => { await until(() => !composerEditing() && $('.pc-dock .pc-error')?.textContent.includes('这条消息已经发出'), 'the unchanged edit closing') })
  assert.equal(handleB.sent[13].text, '再来一条')

  // A save that reaches the Host after the input went, before the page heard
  // of it: the refusal itself detaches the changes, which can be dropped.
  await type('最后一条')
  await enter()
  await act(async () => { await until(() => $$('.pc-queue-item').length === 1, 'the last input') })
  await act(async () => editButton(0).click())
  await act(async () => { await until(composerEditing, 'the fifth edit') })
  await type('最后一条（改过）')
  conductor.releaseQueued(b.id, registry.queue(sessionB).inputs[0].id)
  eventsGate = Promise.withResolvers()
  await act(async () => handleB.finish())
  assert.equal(handleB.sent[14].text, '最后一条')
  await enter()
  await act(async () => { await until(() => chip()?.dataset.kind === 'detached', 'the save refused as sent') })
  assert.equal($$('.pc-queue-item').length, 1, 'the page has not heard the input went')
  assert.equal(input.value, '最后一条（改过）')
  eventsGate.resolve()
  eventsGate = null
  await act(async () => { await until(() => $$('.pc-queue-item').length === 0, 'the events let through') })
  assert.equal(chip()?.dataset.kind, 'detached')
  await act(async () => chip().querySelector('button[aria-label="放弃修改"]').click())
  assert.ok(!composerEditing() && input.value === '')
  await act(async () => handleB.finish())

  // No focus rings anywhere (U-034): after a pointer focus and any key, nothing in the plugin's styles draws an outline.
  const css = [...document.querySelectorAll('style')].map(element => element.textContent).join('\n')
  const rings = [...css.matchAll(/([^{}]*:focus(?:-visible|-within)?[^{}]*)\{([^}]*)\}/g)].filter(match => /(?:^|;)\s*outline:\s*(?!none)/.test(match[2]) || /box-shadow:\s*0 0 0 2px/.test(match[2]))
  assert.deepEqual(rings.map(match => match[1].trim()).filter(selector => /pc-|dshp-/.test(selector)), [], 'the plugin draws no focus ring')

  // A remount (a page refresh) shows the stored timeline again, row for row:
  // the newest 200 first, the rest after 更早的消息.
  await act(async () => root.unmount())
  const quotedEarly = registry.findMessage(sessionB, 'r7')
  for (let index = 0; index < 120; index += 1) {
    registry.appendMessage(sessionB, { role: 'user', content: { text: `旧问 ${index}` }, source: 'user' })
    registry.appendMessage(sessionB, { role: 'assistant', content: { text: `旧答 ${index}` }, source: 'hx' })
  }
  registry.appendMessage(sessionB, { role: 'user', content: { text: '引用很早的那句', quote: { messageId: quotedEarly.id, role: 'assistant', text: quotedEarly.content.text } }, source: 'user' })
  const storedSeqs = registry.messages(sessionB).map(row => row.seq)
  const again = createRoot(document.getElementById('app'))
  await act(async () => again.render(h(panel.component)))
  await act(async () => { await until(() => shown().length === 200, 'the newest page') })
  assert.deepEqual(shown(), storedSeqs.slice(-200))
  await act(async () => $$('.pc-older').at(0).click())
  await act(async () => { await until(() => shown().length === storedSeqs.length, 'the older rows') })
  assert.deepEqual(shown(), storedSeqs)
  assert.equal($$('.pc-older').length, 0, 'nothing older is left to load')
  await act(async () => again.unmount())
  // A quote whose message is older than the rows shown brings it in to jump to it.
  const third = createRoot(document.getElementById('app'))
  await act(async () => third.render(h(panel.component)))
  await act(async () => { await until(() => shown().length === 200, 'the newest page again') })
  assert.equal(document.getElementById(`pc-message-${quotedEarly.id}`), null)
  await act(async () => $$('.pc-quote').find(element => element.textContent.includes('可以引用的一句')).click())
  await act(async () => { await until(() => document.getElementById(`pc-message-${quotedEarly.id}`)?.dataset.flash === 'true', 'the jump to an older message') })
  await act(async () => third.unmount())

  // Without its engine (the Host lacks an interface it needs) the chat still
  // shows every stored row, says why it cannot reply, and does not send.
  await conductor.detachEngine(engine.id)
  conductor.unavailable = () => 'hx 引擎缺少接口 hx.missing'
  const fourth = createRoot(document.getElementById('app'))
  await act(async () => fourth.render(h(panel.component)))
  await act(async () => { await until(() => shown().length === 200 && $('.pc-error[data-kind="engine"]'), 'the chat without its engine') })
  assert.equal($('.pc-error[data-kind="engine"]').getAttribute('role'), 'status')
  assert.equal($('.pc-error[data-kind="engine"]').textContent, 'hx 引擎缺少接口 hx.missing')
  const offline = $('.pc-input')
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(offline, '没有引擎时发')
    offline.dispatchEvent(new Event('input', { bubbles: true }))
  })
  assert.equal($('button[aria-label="发送"]').getAttribute('aria-disabled'), 'true', 'sending waits for the engine')
  const sendsBefore = rpcCalls.filter(name => name === 'partners/send').length
  await act(async () => offline.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
  assert.equal(rpcCalls.filter(name => name === 'partners/send').length, sendsBefore, 'Enter sends nothing either')
  await assert.rejects(rpc('partners/send', { chatId: b.id, clientId: 'hx-offline', text: '绕过界面' }), error => error.code === 'engine-unavailable' && error.message === 'hx 引擎缺少接口 hx.missing')
  assert.equal(registry.queue(sessionB).inputs.length, 0, 'a refused input is not left waiting')
  await act(async () => fourth.unmount())
  conductor.attachEngine(engine)
  const fifth = createRoot(document.getElementById('app'))
  await act(async () => fifth.render(h(panel.component)))
  await act(async () => { await until(() => shown().length === 200, 'the chat with its engine back') })
  assert.equal($('.pc-error[data-kind="engine"]'), null, 'the notice leaves with the cause')
  await act(async () => fifth.unmount())

  // The client's lifecycle ends like a plugin unload: its polls stop and the page closes.
  for (const dispose of disposers.reverse()) dispose?.()
  dom.window.close()
  feed.close()
  await conductor.close()
  registry.close()
  assert.deepEqual(reports.map(error => error.message), ['图片太大'])
  console.log('partner chat passed: partner-owned images, quotes before the words, queue before attach, edits and deletions, held and resumed queues, staged images re-checked, edit holds (turn end, staging, cancel, deletion, lapse), live feed with reset, roster leaving hidden partners out, timeline accounting in order, and the mounted chat streaming, folding work, queueing, editing with an image, edits racing the turn (renewed hold, failed save retried, cancel, detached changes sent or dropped), answering approvals and questions, stopping, quoting, no focus rings, showing every stored row after a remount, older pages included, and without its engine saying why and sending nothing')
} finally { isolation.remove() }
