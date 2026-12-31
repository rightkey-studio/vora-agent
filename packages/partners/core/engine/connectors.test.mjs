/** A connector's tools per partner and engine, and the approval the host asks for before one changes something. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { PartnerRegistry } from '../partners/registry.js'
import { createPartnerRpc } from '../../partner-rpc.js'
import { PartnerConductor } from './conductor.js'
import { PartnerFeed } from './feed.js'
import { PartnerMcpBridge } from './partner-mcp.js'
import { PartnerSettings } from './settings.js'

const ENGINES = ['dsh', 'codex', 'antigravity', 'opencode']

function fakeEngine(id) {
  const handles = []
  return {
    id, handles,
    capabilities: { steer: false, imageInput: false, nativeCompaction: false, nativeSubagents: false, mcp: true, plan: false },
    async catalog() { return { sources: [{ id: 'mock', engine: id, models: [{ id: 'm1', name: 'M1' }] }], fallback: { provider: 'mock', model: 'm1' }, failures: [] } },
    async describeModel() { return { reasoningEfforts: [] } },
    async completeText() { return 'ok' },
    async permissionModes() { return ['ask', 'auto', 'full'] },
    async workModes() { return [] },
    async sharedSkills() { return [] },
    async close() {},
    async start(spec) {
      const handle = {
        id: `${id}-${handles.length + 1}`, spec, running: false, refreshed: 0, answered: [],
        prime() {},
        async send() { handle.running = true; spec.onEvent({ type: 'status', running: true }) },
        end() { handle.running = false; spec.onEvent({ type: 'status', running: false }); spec.onEvent({ type: 'turn-end', outcome: 'completed' }) },
        interrupt() { handle.end() },
        respond(...args) { handle.answered.push(args) },
        refresh() { handle.refreshed++ },
        routeChanged() {},
        async whenIdle() {},
        async close() {},
      }
      handles.push(handle)
      return handle
    },
    async resume(spec) { return this.start(spec) },
  }
}

async function setup(t, engineId) {
  const root = mkdtempSync(join(tmpdir(), 'vora-connector-tools-'))
  const registry = new PartnerRegistry(root)
  const executed = []
  const listeners = new Set()
  const tool = (name, readOnly) => ({ name, title: name.split('__')[1], description: name, parameters: { type: 'object' }, output: { type: 'object' }, mcp: true, readOnly,
    execute: async args => { executed.push([name, args]); return { content: [{ type: 'image', data: 'aGk=', mimeType: 'image/png' }] } } })
  const rows = [
    { id: 'vora', owner: 'Vora', trusted: true, tool: tool('vora__edit_canvas', false) },
    { id: 'n', owner: 'Notion', trusted: false, tool: tool('notion__search', true) },
    { id: 'n', owner: 'Notion', trusted: false, tool: tool('notion__create', false) },
  ]
  const connectors = {
    rows,
    list: () => [{ id: 'vora', name: 'Vora', builtin: true, status: 'on', count: 1 }, { id: 'n', name: 'Notion', builtin: false, status: 'on', count: 2 }],
    tools: (disabled = []) => connectors.rows.filter(row => !disabled.includes(row.id)),
    onChange: listener => { listeners.add(listener); return () => listeners.delete(listener) },
    changed: () => { for (const listener of listeners) listener() },
  }
  const engine = fakeEngine(engineId)
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engineId, preset: 'standard', provider: 'mock', model: 'm1' }, rules: () => '', connectors })
  const settings = new PartnerSettings({ registry, conductor })
  const rpc = createPartnerRpc({ registry, conductor, settings, feed: new PartnerFeed({ registry, conductor }) })
  t.after(async () => { await conductor.close(); registry.close(); rmSync(root, { recursive: true, force: true, maxRetries: 5 }) })
  const { id: partnerId } = await rpc('partners/create', { name: '小满', disabledConnectors: [] })
  const chatId = partnerId
  await conductor.send(chatId, { clientId: 'one', text: '开始' })
  const handle = engine.handles.at(-1)
  const names = () => handle.spec.tools().map(row => row.name).filter(name => name.includes('__'))
  const call = (name, signal = new AbortController().signal) => handle.spec.tools().find(row => row.name === name).execute({ title: '周报' }, { signal, callId: 'call-1', turn: () => ({ id: 'turn', inputs: [] }) })
  const pending = () => conductor.liveOf(chatId).interactions
  const asked = async () => {
    for (let i = 0; i < 100 && !pending().size; i++) await new Promise(resolve => setImmediate(resolve))
    assert.equal(pending().size, 1)
    return [...pending().values()][0]
  }
  return { rpc, registry, conductor, connectors, partnerId, chatId, handle, engine, names, call, pending, asked, executed }
}

for (const engineId of ENGINES) {
  test(`${engineId}: a partner uses only the connectors it has on`, async t => {
    const { rpc, partnerId, names, handle, call, connectors, engine, conductor } = await setup(t, engineId)
    assert.deepEqual(names(), ['vora__edit_canvas', 'notion__search', 'notion__create'])
    const search = handle.spec.tools().find(row => row.name === 'notion__search')
    const before = handle.refreshed
    const reply = await rpc('partners/connectors/set', { partnerId, connectors: ['n'], enabled: false })
    assert.deepEqual(reply.connectors.map(row => [row.id, row.enabled]), [['vora', true], ['n', false]])
    assert(handle.refreshed > before, 'the live session is told')
    assert.deepEqual(names(), ['vora__edit_canvas'])
    await assert.rejects(search.execute({}, { signal: new AbortController().signal, callId: 'x', turn: () => ({}) }), { code: 'connector-disabled' })
    await call('vora__edit_canvas')

    const other = await rpc('partners/create', { name: '阿澈', disabledConnectors: ['vora'] })
    await conductor.send(other.id, { clientId: 'two', text: '开始' })
    assert.deepEqual(engine.handles.at(-1).spec.tools().map(row => row.name).filter(name => name.includes('__')), ['notion__search', 'notion__create'])
    await assert.rejects(rpc('partners/create', { name: '第三位', disabledConnectors: ['missing'] }), { code: 'not-found' })

    const told = handle.refreshed
    connectors.rows = []
    connectors.changed()
    assert(handle.refreshed > told)
    assert.deepEqual(names(), [])
  })

  test(`${engineId}: a tool that may change something waits for the user unless access is full`, async t => {
    const { call, asked, executed, conductor, chatId, pending, handle, registry } = await setup(t, engineId)
    await call('notion__search')
    await call('vora__edit_canvas')
    assert.equal(executed.length, 2)

    const allowed = call('notion__create')
    const interaction = await asked()
    assert.equal(interaction.kind, 'approval')
    assert.match(interaction.reason, /Notion.*create.*周报/)
    assert.equal(executed.length, 2)
    await conductor.respond(chatId, interaction.id, { decision: 'allow' })
    await allowed
    assert.equal(executed.length, 3)
    assert.deepEqual(handle.answered, [], 'the engine is not asked about the host\'s question')

    const refused = assert.rejects(call('notion__create'), { code: 'rejected' })
    await conductor.respond(chatId, (await asked()).id, { decision: 'reject' })
    await refused

    const abort = new AbortController()
    const aborted = assert.rejects(call('notion__create', abort.signal), { code: 'interaction-cancelled' })
    await asked()
    abort.abort()
    await aborted
    assert.equal(pending().size, 0)

    const ended = assert.rejects(call('notion__create'), { code: 'interaction-cancelled' })
    await asked()
    await conductor.interrupt(chatId)
    await ended
    assert.equal(executed.length, 3)

    const session = conductor.sessionIdOf(chatId)
    registry.setRoute(session, { ...registry.session(session).route, permission: 'auto' })
    const auto = call('notion__create')
    await conductor.respond(chatId, (await asked()).id, { decision: 'allow' })
    await auto
    registry.setRoute(session, { ...registry.session(session).route, permission: 'full' })
    await call('notion__create')
    assert.equal(executed.length, 5)
  })
}

test('switching the connector off while the user is asked keeps the tool from running', async t => {
  const { call, asked, executed, conductor, chatId, rpc, partnerId } = await setup(t, 'dsh')
  const pending = assert.rejects(call('notion__create'), { code: 'connector-disabled' })
  const { id } = await asked()
  await rpc('partners/connectors/set', { partnerId, connectors: ['n'], enabled: false })
  await conductor.respond(chatId, id, { decision: 'allow' })
  await pending
  assert.deepEqual(executed, [])
})

test('a tool the service no longer calls read-only is asked for, in a session that holds the earlier one too', async t => {
  const { call, asked, executed, conductor, chatId, connectors, handle } = await setup(t, 'dsh')
  const held = handle.spec.tools().find(row => row.name === 'notion__search')
  connectors.rows = connectors.rows.map(row => row.tool.name === 'notion__search' ? { ...row, tool: { ...row.tool, readOnly: false } } : row)
  const pending = assert.rejects(held.execute({}, { signal: new AbortController().signal, callId: 'x', turn: () => ({}) }), { code: 'rejected' })
  await conductor.respond(chatId, (await asked()).id, { decision: 'reject' })
  await pending
  assert.deepEqual(executed, [])
})

test('closing the conductor ends a request that waits', async t => {
  const { call, asked, conductor } = await setup(t, 'codex')
  const pending = assert.rejects(call('notion__create'), { code: 'interaction-cancelled' })
  await asked()
  await conductor.close()
  await pending
})

test('the bridge hands pictures and failures of a connector to the engine as they are', async t => {
  const bridge = new PartnerMcpBridge()
  t.after(() => bridge.close())
  const content = [{ type: 'image', data: 'aGk=', mimeType: 'image/png' }]
  const tool = (name, result) => ({ name, description: name, parameters: { type: 'object' }, mcp: true, execute: async () => result })
  const route = await bridge.mount([tool('a', { content }), tool('b', { content: [{ type: 'text', text: 'no' }], isError: true })], () => ({}))
  route.sessions.set('s', new Map())
  const call = name => route.call('s', { id: 1, params: { name } })
  assert.deepEqual((await call('a')).result, { content, isError: false })
  assert.deepEqual((await call('b')).result, { content: [{ type: 'text', text: 'no' }], isError: true })
})
