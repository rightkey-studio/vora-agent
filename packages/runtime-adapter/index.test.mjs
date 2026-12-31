/** Isolated transfer and Session ownership checks. */
import assert from 'node:assert/strict'
import { linkSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { DshEngine } from './dsh-engine.mjs'
import { createWorkspace } from './index.mjs'
import { createTerminalService } from './terminal.mjs'
import { toWebStream } from '../client-api/web-stream.mjs'
import { PartnerConductor } from '../partners/core/engine/conductor.js'
import { composeProjectPrompt } from '../partners/core/engine/prompt.js'
import { PartnerRegistry } from '../partners/core/partners/registry.js'

test('window grants bound transfers, range reads and cleanup', async t => {
  const root = mkdtempSync(join(tmpdir(), 'vora-files-'))
  const project = join(root, 'project')
  const file = join(root, 'large.mp4')
  mkdirSync(project)
  writeFileSync(file, Buffer.alloc(8 * 1024 * 1024, 42))
  const workspace = createWorkspace()
  t.after(() => {
    workspace.close()
    rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  })
  const projectId = workspace.grantDirectory(project)
  const { fileId, size } = workspace.grantFile(file)
  const input = { projectId, fileId, name: 'copy.mp4' }
  for (const name of ['../sample', 'x/y', 'x\\y', '..', 'NUL', 'file:stream']) {
    await assert.rejects(workspace.request('files/upload', { ...input, name }), { code: 'invalid-argument' })
  }
  const other = createWorkspace()
  await assert.rejects(other.request('files/upload', input), { code: 'forbidden' })
  assert.equal((await other.media(fileId)).status, 403)
  other.close()
  const controller = new AbortController()
  const pending = workspace.request('files/upload', input, { signal: controller.signal })
  controller.abort()
  await assert.rejects(pending, { code: 'cancelled' })
  assert.deepEqual(readdirSync(project), [])
  assert.deepEqual(await workspace.request('files/upload', input), { name: input.name, size })
  await assert.rejects(workspace.request('files/upload', input), { code: 'transfer-failed' })
  assert.deepEqual(await workspace.request('files/list', { projectId }), [input.name])
  const copy = await workspace.request('files/download', { projectId, name: input.name })
  assert.deepEqual(await workspace.request('files/read', { fileId: copy.fileId, offset: size - 2, length: 10 }), new Uint8Array([42, 42]))
  for (const range of ['bytes=-3', 'bytes=0-2', 'bytes=' + (size - 3) + '-']) {
    const response = await workspace.media(copy.fileId, range)
    assert.equal(response.status, 206)
    assert.equal(response.headers.get('content-length'), '3')
    assert.equal((await response.arrayBuffer()).byteLength, 3)
  }
  assert.equal((await workspace.media(copy.fileId, 'bytes=4-1')).status, 416)
  linkSync(file, join(project, 'linked'))
  await assert.rejects(workspace.request('files/download', { projectId, name: 'linked' }), { code: 'forbidden' })
  workspace.close()
  assert.equal((await workspace.media(copy.fileId)).status, 403)
})

test('leaving a video while a read is in flight ends its stream without an uncaught error', async t => {
  const root = mkdtempSync(join(tmpdir(), 'vora-media-'))
  const file = join(root, 'clip.mp4')
  writeFileSync(file, Buffer.alloc(1024 * 1024, 42))
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))
  // The test runner fails this test on any exception thrown from a stream event.
  for (const leave of ['seek', 'close window']) {
    for (let round = 0; round < 10; round++) {
      const workspace = createWorkspace()
      const { body } = await workspace.media(workspace.grantFile(file).fileId)
      const reader = body.getReader()
      assert.equal((await reader.read()).done, false)
      // Let the file refill its buffer, so the next read has data queued when the page leaves.
      await delay(3)
      const pending = reader.read().catch(error => error)
      if (leave === 'seek') await reader.cancel()
      workspace.close()
      await pending
      await delay(1)
    }
  }
})

test('a converted stream reads on demand, reports source failures and releases its source', async () => {
  let produced = 0
  const endless = new Readable({
    highWaterMark: 4096,
    read() {
      produced += 1024
      this.push(Buffer.alloc(1024))
    },
  })
  const reader = toWebStream(endless).getReader()
  await reader.read()
  await delay(20)
  const buffered = produced
  assert.ok(buffered <= 3 * 4096, 'an idle page stops the source: ' + buffered)
  await delay(20)
  assert.equal(produced, buffered)
  await reader.cancel()
  assert.equal(endless.destroyed, true)

  const unread = new Readable({ read() {} })
  await toWebStream(unread).cancel()
  assert.equal(unread.destroyed, true, 'cancelling before the first read releases the source')

  // A read still waiting for data ends at once when the page leaves.
  const stalled = new Readable({ read() {} })
  const waiting = toWebStream(stalled).getReader()
  const pending = waiting.read()
  await waiting.cancel()
  assert.equal((await pending).done, true)
  assert.equal(stalled.destroyed, true)

  const failed = new Readable({ read() {} })
  const body = toWebStream(failed)
  failed.destroy(new Error('disk removed'))
  await delay(1)
  await assert.rejects(body.getReader().read(), /disk removed/u)

  const partial = new Readable({ read() {} })
  const cut = toWebStream(partial).getReader()
  partial.push('abc')
  assert.equal(Buffer.from((await cut.read()).value).toString(), 'abc')
  partial.destroy(new Error('connection lost'))
  await assert.rejects(cut.read(), /connection lost/u)

  assert.equal(await new Response(toWebStream(Readable.from([Buffer.from('a'), Buffer.from('b')]))).text(), 'ab')
})

test('terminal frames stay bound to the authorized workspace and live agent', async () => {
  const owner = { chatId: 'chat', workspaceId: 'project' }
  const agent = { ctx: { get: () => ({ resolve: () => ({ mode: 'workspace-write' }) }) } }
  let text = ''
  let closed = false
  const handle = {
    id: 'pty', revision: 0, info: { state: 'running' },
    write(data) { text += data; this.revision++ },
    drain() {}, read: () => ({ text, truncated: false }),
    changed: (_, signal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
    close() { closed = true },
  }
  const ctx = { get: () => ({ openForAgent: async (_, spec) => {
    assert.equal(spec.policy.mode, process.platform === 'win32' ? 'danger-full-access' : 'workspace-write')
    return handle
  } }) }
  const service = createTerminalService({ ownerFor: () => ({ ctx, agent, workspace: { path: tmpdir() } }) })
  const { terminalId } = await service.request('terminal/open', owner)
  const input = { ...owner, terminalId }
  await assert.rejects(service.request('terminal/read', { ...input, workspaceId: 'another' }), { code: 'access-denied' })
  await service.request('terminal/send', { ...input, text: 'x', submit: true })
  assert.equal((await service.request('terminal/read', input)).text, 'x\r')
  const controller = new AbortController()
  const waiting = service.request('terminal/read', { ...input, after: 1 }, { signal: controller.signal })
  await Promise.resolve()
  controller.abort()
  await assert.rejects(waiting, { code: 'cancelled' })
  await service.request('terminal/close', input)
  assert.ok(closed)
  await service.close()
})

test('DshEngine.catalog returns fallback only when its provider lists the selected model', async () => {
  let listed = []
  const engine = new DshEngine({
    llm: {
      listProviders: () => [{ id: 'deepseek-official', name: 'DeepSeek' }],
      listModels: async () => listed,
    },
    agentDefaultModel: {
      currentSelection: () => ({ provider: 'deepseek-official', model: 'deepseek-v4-flash' }),
    },
  })

  const empty = await engine.catalog()
  assert.equal(empty.fallback, null)
  assert.deepEqual(empty.sources, [{ id: 'deepseek-official', name: 'DeepSeek API', models: [] }])

  listed = [{ id: 'deepseek-v4-flash', name: 'DeepSeek-V4-Flash' }]
  const ready = await engine.catalog()
  assert.deepEqual(ready.fallback, { provider: 'deepseek-official', model: 'deepseek-v4-flash' })
})

test('DshEngine.catalog tells the DeepSeek account from its key and keeps the names of added providers', async () => {
  const engine = new DshEngine({
    llm: {
      listProviders: () => [{ id: 'deepseek-account', name: 'DeepSeek Account' }, { id: 'deepseek-official', name: 'DeepSeek' }, { id: 'my-provider', name: 'my-provider' }],
      listModels: async id => { if (id === 'my-provider') throw new Error('offline'); return [] },
    },
    agentDefaultModel: { currentSelection: () => null },
  })
  const { sources, failures } = await engine.catalog()
  assert.deepEqual(sources.map(source => source.name), ['DeepSeek', 'DeepSeek API'])
  assert.deepEqual(failures, [{ id: 'my-provider', name: 'my-provider', message: 'offline' }])
})

test('on a DeepSeek account the quick model is the Flash model the account lists, whatever the chat runs on', async t => {
  const engine = new DshEngine({
    llm: {
      listProviders: () => [{ id: 'deepseek-account', name: 'DeepSeek Account' }, { id: 'deepseek-official', name: 'DeepSeek' }],
      listModels: async id => (id === 'deepseek-account' ? [{ id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }, { id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro' }] : []),
      resolveModelInfo: async () => ({}),
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'deepseek-account', model: 'deepseek-v4-pro' }) },
  })
  assert.deepEqual((await engine.catalog()).small, { provider: 'deepseek-account', model: 'deepseek-flash' })
  const root = mkdtempSync(join(tmpdir(), 'vora-quick-account-'))
  const registry = new PartnerRegistry(root)
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: 'dsh' } })
  t.after(async () => {
    await conductor.close()
    registry.close()
    rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  })
  const task = registry.createTask({ kind: 'dialogue', title: '', route: { engine: 'dsh', provider: 'deepseek-account', model: 'deepseek-v4-pro' } })
  const { route, available } = await conductor.quickRoute(task.id)
  assert.deepEqual([route.provider, route.model, available], ['deepseek-account', 'deepseek-flash', true])
})

test('Conductor.send rejects with model-unavailable and leaves queue empty when engine has no fallback', async t => {
  const root = mkdtempSync(join(tmpdir(), 'vora-conductor-no-model-'))
  const registry = new PartnerRegistry(root)
  t.after(() => {
    registry.close()
    rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  })
  const task = registry.createTask({ kind: 'dialogue', title: 'No model', route: { engine: 'dsh' } })
  const emptyEngine = {
    id: 'dsh',
    capabilities: { steer: true, imageInput: true, nativeCompaction: false, nativeSubagents: false, mcp: false, plan: false },
    start: async () => { throw new Error('unexpected start') },
    resume: async () => { throw new Error('unexpected resume') },
    catalog: async () => ({ sources: [], fallback: null, failures: [] }),
    describeModel: async () => ({ efforts: [] }),
    workModes: async () => [],
    permissionModes: async () => [],
    sharedSkills: async () => [],
    completeText: async () => '',
  }
  const conductor = new PartnerConductor({ registry, engines: [emptyEngine], defaultRoute: { engine: 'dsh' } })
  t.after(() => conductor.close())

  await assert.rejects(
    conductor.send(task.id, { text: '你好' }),
    error => error.code === 'model-unavailable',
  )
  assert.deepEqual(conductor.queue(task.id).inputs, [])
})

test('DshEngine wiring tells a task of no partner of the user and its project, and grants writableRoots', async t => {
  const folderA = mkdtempSync(join(tmpdir(), 'eng-a-'))
  const folderB = mkdtempSync(join(tmpdir(), 'eng-b-'))
  t.after(() => {
    rmSync(folderA, { recursive: true, force: true })
    rmSync(folderB, { recursive: true, force: true })
  })
  const projectPrompt = composeProjectPrompt({ name: 'Dual', folders: [folderA, folderB] })
  const sections = []
  const granted = new Set()
  let roots = [folderB, join(folderB, 'missing')]
  const fakeAgentCtx = {
    get(key) {
      if (key === 'systemPrompt') return { getSectionOrder: () => 10, section: s => sections.push(s) }
      if (key === 'sandboxPolicy') return { registerWritableRoot: (session, dir) => { granted.add(dir); return () => granted.delete(dir) } }
      return null
    },
    on() { return () => {} },
  }
  const fakeCtx = {
    agentPresets: { resolve: async () => ({ id: 'base' }), mount: async () => {} },
    agents: {
      create: async ({ sessionId, setup }) => {
        const agent = { id: sessionId, session: { id: sessionId }, status: 'idle' }
        await setup(fakeAgentCtx, agent)
        return { agent, dispose: async () => {} }
      },
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm' }) },
    sessionController: { rename: async () => {} },
    on: () => () => {},
    get: () => null,
  }
  const dsh = new DshEngine(fakeCtx)
  dsh.mountClock = async () => {}
  const handle = await dsh.start({
    partnerId: null,
    sessionId: 's1',
    title: 'Dual',
    workingDir: folderA,
    writableRoots: () => roots,
    route: { engine: 'dsh' },
    currentRoute: () => ({ engine: 'dsh' }),
    prompt: () => ({ memory: 'user profile', project: projectPrompt }),
    onEvent: () => {},
  })
  // DSH refuses every sandboxed operation while a granted folder is missing, so only real folders are granted.
  assert.deepEqual([...granted], [realpathSync.native(folderB)])
  roots = [folderA]
  handle.refresh()
  assert.deepEqual([...granted], [realpathSync.native(folderA)], 'a running session follows its folders')
  await handle.close()
  assert.deepEqual(sections.map(({ name, text }) => [name, text()]), [['assistant:partner-memory', 'user profile'], ['vora:project-folders', projectPrompt]])
})

// The parts of DSH that plan mode goes through: its /plan command, the session's sandbox, and the review that ends a turn.
function planningDsh({ ask = null } = {}) {
  const calls = []
  const listeners = new Map()
  const answerers = new Map()
  let agent = null
  let plan = false
  let sandbox = 'workspace-write'
  let held = null
  const policy = { registerWritableRoot: () => () => {}, overrideOf: () => sandbox }
  const registered = []
  const tools = { get: () => ask, register: definition => { registered.push(definition); return () => {} } }
  const agentCtx = { get: key => (key === 'sandboxPolicy' ? policy : key === 'tools' ? tools : null), on: (event, handler) => { answerers.set(event, handler); return () => {} } }
  const ctx = {
    agentPresets: { resolve: async () => ({ id: 'base' }), mount: async () => {} },
    agents: {
      create: async ({ sessionId, setup }) => {
        agent = {
          id: sessionId, status: 'idle', cancel() { calls.push('cancel') }, whenIdle: async () => {},
          session: { id: sessionId, append: (type, data) => { calls.push([type, data.mode]); sandbox = data.mode } },
          followup: message => { calls.push(['turn', message.content[0].text]) },
        }
        await setup(agentCtx, agent)
        return { agent, dispose: async () => {} }
      },
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm' }) },
    sessionController: { rename: async () => {} },
    sessionProjections: { stateOf: (_session, key) => (key === 'plan' ? { active: plan } : undefined) },
    commands: { execute: async (_agent, command) => { await held; calls.push(command); plan = command === '/plan'; return { result: { kind: 'success', text: '' } } } },
    on: (event, handler) => { listeners.set(event, handler); return () => {} },
    get: key => (key === 'permissionPresets' ? {
      names: ['workspace-write', 'danger-full-access'],
      resolve: name => (name === 'workspace-write' ? { sandbox: name, approval: 'ask' } : { sandbox: name, approval: 'never' }),
      set: (_session, name) => { calls.push(['preset', name]); sandbox = name },
    } : null),
  }
  return { ctx, calls, answerers, registered, event: event => listeners.get('session/event')({ id: agent.id }, event), hold: promise => { held = promise } }
}

test('a DSH question brings its examples, and what was skipped goes back as nothing chosen', async t => {
  const option = { type: 'object', additionalProperties: true, properties: { label: { type: 'string' } } }
  const ask = { name: 'ask_user_question', parameters: { type: 'object', properties: { questions: { items: { properties: { options: { type: 'array', items: option } } } } } }, execute() {} }
  const host = planningDsh({ ask }), dsh = new DshEngine(host.ctx), events = []
  dsh.mountClock = async () => {}
  const route = { engine: 'dsh' }
  const handle = await dsh.start({ partnerId: null, sessionId: 's1', title: '', workingDir: tmpdir(), writableRoots: () => [], route, currentRoute: () => route, prompt: () => ({}), onEvent: event => events.push(event) })
  t.after(() => handle.close())
  const [offered] = host.registered
  assert.deepEqual([host.registered.length, offered.name, offered.execute, offered.parameters.properties.questions.items.properties.options.items.properties.preview.type], [1, ask.name, ask.execute, 'string'])
  assert.deepEqual(Object.keys(option.properties), ['label'], 'the definition every session shares is left as it is')

  const answered = host.answerers.get('user-questions/request')({ questions: [
    { id: 'layout', question: '哪种布局？', options: [{ label: '左右', preview: '┌┬┐' }, { label: '上下 (Recommended)', description: '窄屏', preview: ' ' }] }, { id: 'name', question: '叫什么？' }] })
  const { interaction } = events.find(event => event.type === 'interaction')
  assert.deepEqual(interaction.questions, [
    { id: 'layout', question: '哪种布局？', options: [{ label: '左右', preview: '┌┬┐' }, { label: '上下 (Recommended)', description: '窄屏' }], multiSelect: false },
    { id: 'name', question: '叫什么？', options: [], multiSelect: false }])
  const answers = [{ id: 'layout', selected: ['上下 (Recommended)'] }, { id: 'name', selected: [] }]
  handle.respond(interaction.id, { answers })
  assert.deepEqual(await answered, { answers })
})

test('a DSH turn that plans runs in /plan with a sandbox that writes nothing, and its review becomes the plan', async t => {
  const host = planningDsh()
  const dsh = new DshEngine(host.ctx)
  dsh.mountClock = async () => {}
  const events = []
  let route = { engine: 'dsh', permission: 'full' }
  const handle = await dsh.start({ partnerId: null, sessionId: 's1', title: '', workingDir: tmpdir(), writableRoots: () => [], route, currentRoute: () => route, prompt: () => ({}), onEvent: event => events.push(event) })
  t.after(() => handle.close())
  const send = async text => { host.calls.length = 0; handle.send({ clientId: text, text }); await new Promise(resolve => setTimeout(resolve, 5)); return [...host.calls] }

  assert.deepEqual(await send('一'), [['preset', 'danger-full-access'], ['turn', '一']], 'a session that never planned starts at once')
  route = { ...route, plan: true }
  assert.deepEqual(await send('二'), ['/plan', ['preset', 'workspace-write'], ['sandbox/mode', 'read-only'], ['turn', '二']])
  assert.deepEqual(await send('三'), [['turn', '三']], 'the next one is in plan mode already')

  const review = { id: 'plan-review', question: 'Approve?', detail: '# 计划\n\n做一件事。', options: [], intent: { kind: 'plan-review', approve: 'Approve', callId: 'c1' } }
  await assert.rejects(host.answerers.get('user-questions/request')({ questions: [review] }), { name: 'UserQuestionError', code: 'ASK_CANCELLED' })
  const plan = events.find(event => event.role === 'plan')
  assert.deepEqual(plan.content, { text: '# 计划\n\n做一件事。' })
  assert(!events.some(event => event.type === 'interaction'))
  const before = events.length
  host.event({ type: 'assistant/message', seq: 5, data: { message: { id: 'm', content: [{ type: 'tool-call', id: 'c1', name: 'exit_plan_mode', arguments: '{}' }] } } })
  host.event({ type: 'tool/result', seq: 6, data: { message: { id: 'r', toolCallId: 'c1', content: [{ type: 'text', text: 'dismissed' }] } } })
  assert.equal(events.length, before, 'how the plan was handed over does not show')

  route = { ...route, plan: false }
  assert.deepEqual(await send('四'), ['/plan off', ['preset', 'danger-full-access'], ['turn', '四']])

  // Stopped while plan mode is still being switched: nothing reaches the model.
  let release
  host.hold(new Promise(resolve => { release = resolve }))
  route = { ...route, plan: true }
  host.calls.length = 0
  handle.send({ clientId: '五', text: '五' })
  assert.equal(handle.running, true)
  handle.interrupt()
  release()
  await handle.whenIdle()
  assert.deepEqual(host.calls, ['/plan'])
  assert.equal(events.findLast(event => event.type === 'turn-end').outcome, 'interrupted')
  assert.equal(handle.running, false)
})
