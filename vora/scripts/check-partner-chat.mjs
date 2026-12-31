import assert from 'node:assert/strict'
import { symlinkSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { scriptedEngine } from './partner-scripted-engine.mjs'

// The Host half of the partner chat without DSH: the partner RPC, store,
// conductor and feed driven by a scripted engine, and what the conversation page
// relies on (images, quotes, queue edits, the live feed, timeline accounting).
// The page itself is tested in apps/client/conversation/*.test.mjs.
const isolation = createCheckEnvironment('check-partner-chat')
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64').toString('base64')

const settle = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms))
async function until(predicate, label, ms = 5000) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > ms) throw Error(`timed out waiting for ${label}`)
    await settle(10)
  }
}

{
  await using cleanup = new AsyncDisposableStack()
  cleanup.defer(() => isolation.remove())
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { PartnerConductor, modelText } = await import('../packages/partners/core/engine/conductor.js')
  const { PartnerFeed } = await import('../packages/partners/core/engine/feed.js')
  const { createPartnerRpc, isPartnerEndpoint } = await import('../packages/partners/partner-rpc.js')
  const { buildTimeline, plainText } = await import('../packages/partners/ui/timeline.js')

  const registry = new PartnerRegistry(join(isolation.dataHome, 'assistant'))
  cleanup.defer(() => registry.close())
  const engine = scriptedEngine()
  const reports = []
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: '', partnerMemory: '' }), report: error => reports.push(error) })
  cleanup.defer(() => conductor.close())
  const feed = new PartnerFeed(conductor, { holdMs: 40, capacity: 50 })
  cleanup.defer(() => feed.close())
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
  symlinkSync(join(isolation.root, 'outside.png'), stored, process.platform === 'win32' ? 'junction' : 'file')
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
  assert.deepEqual(approvalTurn[0].decisions.map(row => [row.message.id, row.call]), [['2', { name: 'x' }]], 'the latest granted approval of the work has a line, with the call it was about')
  const refusedTurn = buildTimeline([
    { id: '1', seq: 1, role: 'tool_use', toolUseId: 't', content: { name: 'x' } },
    { id: '2', seq: 2, role: 'approval', toolUseId: 't', content: { outcome: 'rejected' } },
    { id: '3', seq: 3, role: 'tool_result', toolUseId: 't', content: { text: 'no' } },
    { id: '4', seq: 4, role: 'approval', toolUseId: 't', content: { outcome: 'allowed' } },
  ])
  assert.equal(refusedTurn.length, 1)
  assert.deepEqual(refusedTurn[0].decisions.map(row => row.message.seq), [2, 4], 'a refusal stays visible, and so does the latest grant, settled after its call or not')
  const [remote] = buildTimeline([
    { id: '1', seq: 1, role: 'tool_use', toolUseId: 't', content: { name: 'write' } },
    { id: '2', seq: 2, role: 'approval', toolUseId: 't', content: { outcome: 'allowed', by: 'iPhone' } },
  ])
  assert.deepEqual(remote.decisions.map(item => item.message.content.by), ['iPhone'], 'an approval granted on a phone shows here')
  assert.deepEqual(buildTimeline([{ id: '1', seq: 1, role: 'approval', content: { outcome: 'allowed' } }]).map(item => item.kind), ['approval'], 'an approval with no call beside it stands alone')
  assert.equal(plainText('**粗体**\n\n```js\ncode()\n```'), '粗体 code()')

  await cleanup.disposeAsync()
  assert.deepEqual(reports.map(error => error.message), ['图片太大'])
  console.log('partner chat passed: partner-owned images, quotes before the words, queue before attach, edits and deletions, held and resumed queues, staged images re-checked, edit holds (turn end, staging, cancel, deletion, lapse), live feed with reset, roster leaving hidden partners out, timeline accounting in order')
}
