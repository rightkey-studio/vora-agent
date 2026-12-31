import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { codexContext } from '../codex/context.js'
import { piContext } from '../pi/context.js'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { settled } from '../groups/test-kit.mjs'
import { PartnerRegistry } from '../partners/registry.js'
import { withQuickModel } from './capabilities.js'
import { PartnerConductor } from './conductor.js'
import { SentContexts, arrange, sentBlocks, speakerKey } from './message-context.js'

const brief = rows => rows.map(({ section, kind, name, text }) => [section, kind, ...(name ? [name] : []), text])
const lines = records => records.map(record => JSON.stringify(record)).join('\n')

test('what Vora sent is kept once per text and survives a cut line', t => {
  const root = mkdtempSync(join(tmpdir(), 'vora-contexts-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const blocks = text => sentBlocks({ prompt: { persona: [{ kind: 'soul', text: 'SOUL' }], memory: [{ kind: 'memory', text: ' ' }] }, text, timeZone: 'Asia/Shanghai', attachments: [{ name: 'a.png' }] })
  assert.deepEqual(blocks('hi').map(block => block.kind), ['soul', 'clock', 'attachment', 'input'], 'an empty part is no part')
  const contexts = new SentContexts(root)
  contexts.add({ clientId: 'one', engine: 'e', nativeId: 'n', inputId: 'one', blocks: blocks('hi') })
  appendFileSync(contexts.path, '\n{"clientId":"cut')
  contexts.add({ clientId: 'two', engine: 'e', nativeId: 'n', inputId: 'two', blocks: blocks('again') })
  assert.equal(readFileSync(contexts.path, 'utf8').match(/SOUL/g).length, 1)
  const reopened = new SentContexts(root)
  assert.deepEqual(['one', 'two'].map(id => reopened.get(id).blocks.at(-1).text), ['hi', 'again'])
  assert.equal(reopened.get('cut'), null)
})

test('a mixed text is split into what Vora wrote and what the engine did', () => {
  const own = [{ kind: 'soul', text: 'NEW SOUL' }, { kind: 'tool', name: 'memory_read', text: 'reads' }, { kind: 'input', text: 'hi' }]
  const rows = arrange(own, [...own, { kind: 'soul', text: 'OLD SOUL' }], { entries: [
    { section: 'before', kind: 'instructions', text: 'engine says\n\nOLD SOUL', mixed: true },
    { section: 'before', kind: 'instructions', text: 'NEW SOUL', mixed: true },
    { section: 'before', kind: 'tool', name: 'mcp__vora__memory_read', text: 'reads' },
    { section: 'before', kind: 'tool', name: 'read', text: 'a file' },
    { section: 'now', kind: 'clock', text: '<current-time />' },
    { section: 'now', kind: 'input', text: 'hi', mixed: true },
  ] })
  assert.deepEqual(rows.map(row => [row.kind, row.source, row.stale ?? false, row.text]), [
    ['tool', 'vora', false, 'reads'], ['instructions', 'engine', false, 'engine says'], ['soul', 'vora', true, 'OLD SOUL'], ['soul', 'vora', false, 'NEW SOUL'],
    ['tool', 'engine', false, 'a file'], ['clock', 'vora', false, '<current-time />'], ['input', 'vora', false, 'hi'],
  ])
  assert.deepEqual(arrange(own, own, null).map(row => row.source), ['vora', 'vora', 'vora'], 'without a record there is Vora\'s part')
})

test('a tool of Vora is told from one the engine leaves for later, and from one it describes inside another', () => {
  const tool = (name, text) => ({ section: 'now', kind: 'tool', name, text })
  const own = ['listed', 'nested', 'later'].map(name => ({ kind: 'tool', name, text: `Does ${name}.\n\n{}` }))
  const rows = arrange(own, own, { entries: [tool('mcp__vora.listed', 'Does listed.'), tool('exec', 'Runs code. nested(): Does nested.')] })
  assert.deepEqual(rows.map(row => [row.name, row.source, row.deferred ?? false]), [['listed', 'vora', false], ['exec', 'engine', false], ['later', 'vora', true]])
  assert.ok(arrange(own, own, { entries: [] }).every(row => !row.deferred), 'an engine that records no tools says nothing of ours')
})

test('a Codex thread is read up to the first output, from where a compaction left it', () => {
  const item = (role, text, kind) => ({ type: 'response_item', payload: { type: 'message', role, content: [{ type: role === 'assistant' ? 'output_text' : 'input_text', text }], internal_chat_message_metadata_passthrough: { content_item_kinds: [kind] } } })
  const event = payload => ({ type: 'event_msg', payload })
  const input = id => event({ type: 'item_completed', item: { type: 'UserMessage', client_id: id } })
  const turn = (id, answer) => [event({ type: 'task_started' }), { type: 'turn_context', payload: { model: 'gpt' } }, item('user', id, 'user.text'), input(id), item('assistant', answer), event({ type: 'token_count', info: { last_token_usage: { input_tokens: 9 } } }), event({ type: 'task_complete' })]
  const rollout = lines([
    { type: 'session_meta', payload: { base_instructions: { text: 'BASE' } } }, item('developer', 'RULES', 'generic.developer_instructions'), ...turn('one', 'A1'),
    { type: 'compacted', payload: { replacement_history: [item('user', 'one', 'user.text').payload, { type: 'compaction' }] } }, ...turn('two', 'A2'), ...turn('three', 'A3'),
  ]) + '\n{"type":"resp'
  assert.deepEqual(brief(codexContext(rollout, 'one').entries), [['before', 'base', 'BASE'], ['before', 'instructions', 'RULES'], ['now', 'input', 'one'], ['after', 'assistant', 'A1']])
  const second = codexContext(rollout, 'two')
  assert.deepEqual(brief(second.entries), [['before', 'base', 'BASE'], ['before', 'input', 'one'], ['before', 'summary', ''], ['now', 'input', 'two'], ['after', 'assistant', 'A2']])
  assert.deepEqual([second.model, second.inputTokens], ['gpt', 9])
  assert.equal(codexContext(rollout, 'gone'), null)
})

test('a Pi session is read by the words and the time of the input', () => {
  let last = null
  const entry = fields => { const id = `e${Number(last?.slice(1) ?? 0) + 1}`; const row = { id, parentId: last, ...fields }; last = id; return row }
  const message = (role, content, timestamp, extra = {}) => entry({ type: 'message', message: { role, content, timestamp, ...extra } })
  const user = (text, at) => message('user', [{ type: 'text', text: `<current-time time-zone="x">now</current-time>\n\n${text}` }], at)
  const reply = (text, at) => message('assistant', [{ type: 'text', text }], at, { model: 'm1', usage: { input: 3, cacheRead: 2, cacheWrite: 0 } })
  const tool = name => ({ name, description: name, parameters: {} })
  const first = [
    { type: 'session', id: 'head' }, message('system', '', 1, { sections: { preamble: 'BASE', partner: '<partner>\nOLD\n</partner>' }, toolsAdded: [tool('read'), tool('bash')] }),
    user('go on', 10), reply('A1', 11), message('system', '', 19, { sections: { partner: '<partner>\nNEW\n</partner>' }, toolsRemoved: [{ name: 'bash' }] }),
  ]
  const kept = user('go on', 20)
  const failed = reply('broken', 21)
  const rows = [...first, kept, failed, entry({ type: 'context_edit', targetId: failed.id, replacement: null }), reply('A2', 22),
    entry({ type: 'compaction', summary: 'SUM', firstKeptEntryId: kept.id, systemMessage: { role: 'system', content: '', sections: { preamble: 'BASE2' } } }), user('last', 30), reply('A3', 31)]
  const read = (text, at) => piContext(lines(rows), { text, at })
  const words = context => brief(context.entries.filter(row => row.kind !== 'clock' && row.kind !== 'tool'))
  assert.deepEqual(words(read('go on', 9)), [['before', 'base', 'preamble', 'BASE'], ['before', 'instructions', 'OLD'], ['now', 'input', 'go on'], ['after', 'assistant', 'A1']])
  const second = read('go on', 20)
  assert.deepEqual(words(second).slice(0, 5), [['before', 'base', 'preamble', 'BASE'], ['before', 'instructions', 'NEW'], ['before', 'input', 'go on'], ['before', 'assistant', 'A1'], ['now', 'input', 'go on']])
  assert.deepEqual(second.entries.filter(row => row.kind === 'tool').map(row => row.name), ['read'])
  const third = read('last', 30)
  assert.deepEqual(words(third), [['before', 'base', 'preamble', 'BASE2'], ['before', 'summary', 'SUM'], ['before', 'input', 'go on'], ['before', 'assistant', 'A2'], ['now', 'input', 'last'], ['after', 'assistant', 'A3']])
  assert.deepEqual([third.model, third.inputTokens], ['m1', 5])
  assert.equal(read('never said', 30), null)
})

test('a chat lists the messages of each of its models with what they took', async t => {
  const root = mkdtempSync(join(tmpdir(), 'vora-lanes-'))
  const registry = new PartnerRegistry(root)
  const engine = scriptedEngine({ steer: true })
  const reports = []
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id, provider: 'hx-source', model: 'hx-model-a' }, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report: error => reports.push(error.message) })
  t.after(async () => { await conductor.close(); registry.close(); rmSync(root, { recursive: true, force: true }) })
  const { id } = registry.create({ name: '林舟' })
  const { contexts } = conductor
  assert.deepEqual(await contexts.lanes(id), [])
  let count = 0
  const say = async text => { void conductor.converse(id, { clientId: `c${count += 1}`, text }); await settled() }
  const main = () => engine.handles.findLast(handle => !handle.spec.chatOnly)
  const quick = () => engine.handles.findLast(handle => handle.spec.chatOnly)
  const answer = async (handle, text, usage) => { handle.emit({ type: 'usage', ...usage }); handle.emit({ type: 'message', role: 'assistant', clientId: `r${count += 1}`, content: { text }, model: 'm' }); handle.finish(); await settled() }

  await say('你好')
  await answer(main(), '在的', { used: 110, window: 1000, input: 100, cached: 0, output: 10 })
  // What the engine still counts after the turn belongs to no message.
  main().emit({ type: 'usage', used: 5 })
  await say('再看一下')
  let [work] = await contexts.lanes(id)
  assert.deepEqual([work.id, work.engine, work.model, work.tidying], ['work', engine.id, 'hx-model-a', null])
  assert.deepEqual(work.messages.map(row => [row.number, row.title, row.usage?.used ?? null]), [[1, '你好', 110], [2, '再看一下', null]], 'the last one is there while its turn runs')
  await answer(main(), '好了', { used: 220, input: 200, cached: 100, output: 20 })
  const read = await contexts.read(id, work.messages[1].id)
  assert.deepEqual([read.model, read.usage.used, read.recorded, read.complete], ['hx-model-a', 220, true, false])

  registry.update(id, { capabilities: capabilities => withQuickModel(capabilities, { enabled: true, route: null }) })
  await say('在吗')
  await answer(quick(), '在', { used: 30, window: 500, input: 25, cached: 0, output: 5 })
  await say('忙吗')
  await answer(quick(), '不忙', { used: 50, window: 500, input: 45, cached: 30, output: 5 })
  const lanes = await contexts.lanes(id)
  assert.deepEqual(lanes.map(lane => [lane.id, lane.messages.map(row => row.title)]), [['work', ['你好', '再看一下']], ['quick', ['在吗', '忙吗']]])
  const talk = await contexts.read(id, lanes[1].messages[1].id)
  const words = talk.rows.filter(row => ['input', 'assistant', 'quick-rules'].includes(row.kind)).map(row => [row.section, row.kind, row.kind === 'quick-rules' ? '' : row.text])
  assert.deepEqual([talk.complete, words], [true, [['now', 'quick-rules', ''], ['before', 'input', '在吗'], ['before', 'assistant', '在'], ['now', 'input', '忙吗'], ['after', 'assistant', '不忙']]])
  // No message of the user's opens these turns: the quick model passes one on, the clock brings the other.
  const sessionId = conductor.sessionIdOf(id)
  conductor.handOver(id, sessionId, [{ message: { id: lanes[1].messages[0].id, content: { text: '写周报' } } }])
  await settled()
  await answer(main(), '写好了', { used: 300, input: 280, cached: 0, output: 20 })
  conductor.takeGroupWork(id, sessionId, { clientId: 'fired', content: { text: '到点了，看一下天气', scheduled: { taskId: 't', title: '看天气' } } })
  await settled()
  await answer(main(), '晴', { used: 330, input: 310, cached: 0, output: 20 })
  const [later] = await contexts.lanes(id)
  assert.deepEqual(later.messages.slice(-2).map(row => [row.title, row.usage?.used]), [['写周报', 300], ['看天气', 330]])
  assert.equal((await contexts.read(id, later.messages.at(-1).id)).usage.used, 330)
  // What each request sent and what was written, in the hour it was counted; nothing of another day.
  const now = new Date(), hours = contexts.today([id, speakerKey('0'.repeat(8), id)], now)
  assert.deepEqual([hours.length, hours.reduce((sum, value) => sum + value)], [24, 110 + 220 + 30 + 50 + 300 + 330])
  assert.equal(contexts.today([id], new Date(now.getTime() + 24 * 3_600_000)).some(Boolean), false)
  assert.deepEqual(await contexts.lanes(speakerKey('0'.repeat(8), id)), [])
  await conductor.clear(id)
  assert.deepEqual([await contexts.lanes(id), reports], [[], []])
})
