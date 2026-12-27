// Project tasks a partner does: who works them, what they are told, and what stays when the partner goes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PartnerRegistry } from './registry.js'
import { PartnerConductor } from '../engine/conductor.js'
import { PartnerFeed } from '../engine/feed.js'
import { PartnerSettings } from '../engine/settings.js'
import { partnerTools } from '../engine/tools.js'
import { createPartnerRpc } from '../../partner-rpc.js'

const settled = () => new Promise(resolve => setTimeout(resolve, 20))

// Answers every input at once; `hold` keeps the next turn open until `finish`.
function scriptedEngine(id) {
  const started = []
  const engine = {
    id, hold: false,
    capabilities: { steer: false, imageInput: false, nativeCompaction: false, nativeSubagents: false, mcp: false, plan: false },
    async catalog() { return { sources: [{ id, models: [{ id: 'm1', name: 'M1' }, { id: 'm2', name: 'M2' }] }], fallback: { provider: id, model: 'm1' }, failures: [] } },
    async describeModel() { return { efforts: [] } },
    async completeText() { return 'ok' },
    async permissionModes() { return ['ask', 'full'] },
    async workModes() { return [] },
    async sharedSkills() { return [] },
    async close() {},
    async start(spec) {
      const session = { id: `${id}-${started.length + 1}`, spec, sent: [], running: false, closed: false }
      started.push(session)
      let primed = null
      session.finish = text => {
        spec.onEvent({ type: 'message', role: 'assistant', clientId: `reply:${session.id}:${session.sent.length}`, content: { text } })
        session.running = false
        spec.onEvent({ type: 'turn-end', outcome: 'completed' })
        spec.onEvent({ type: 'status', running: false })
      }
      return {
        id: session.id,
        get running() { return session.running },
        prime(text) { primed = text },
        send(input) {
          session.running = true
          session.sent.push({ text: input.text, handoff: primed })
          primed = null
          if (!engine.hold) queueMicrotask(() => session.finish(`${id}:${input.text}`))
        },
        interrupt() {}, refresh() {}, routeChanged() {},
        async whenIdle() {},
        async close() { session.closed = true },
      }
    },
    async resume(spec) { return engine.start(spec) },
  }
  return { engine, started }
}

function setup(t) {
  const dir = name => { const path = mkdtempSync(join(tmpdir(), name)); t.after(() => rmSync(path, { recursive: true, force: true })); return path }
  const [site, notes] = [dir('site-'), dir('notes-')]
  const registry = new PartnerRegistry(dir('partners-'))
  const [dsh, codex] = [scriptedEngine('dsh'), scriptedEngine('codex')]
  const conductor = new PartnerConductor({
    registry, engines: [dsh.engine, codex.engine], defaultRoute: { engine: 'dsh' }, rules: () => ({ partnerPersona: 'PERSONA', partnerMemory: 'MEMORY', mainRules: 'MAIN' }),
    projects: { list: () => [{ id: 's', name: 'site', path: site }, { id: 'n', name: 'notes', path: notes }] }, report: error => { throw error },
  })
  const memory = () => ({ read: () => ({ favorites: [], recents: [] }), noteChosen() {}, setFavorite() {} })
  const settings = new PartnerSettings({ registry, conductor, picks: memory(), defaultChoice: { read: () => null, write() {} }, lastChoice: { read: () => ({ model: null, permission: null }), noteModel() {}, notePermission() {} } })
  const feed = new PartnerFeed(conductor)
  const rpc = createPartnerRpc({ registry, conductor, settings, feed, suggestions: {}, engines: {} })
  t.after(async () => { feed.close(); await conductor.close(); registry.close() })
  const vora = registry.create({ name: 'Vora', kind: 'default' })
  const lin = registry.create({ name: '林舟', avatar: 'gallery:mochi' })
  const qiao = registry.create({ name: '老乔' })
  const project = registry.createProject({ name: '官网', folders: [site], partners: [lin.id] })
  registry.createProject({ name: '笔记', folders: [notes], partners: [lin.id] })
  const say = async (chatId, text) => { await rpc('partners/send', { chatId, clientId: text, text }); await settled() }
  const switches = id => registry.messages(id).filter(row => row.role === 'agent_switch').map(row => row.content)
  return { registry, conductor, settings, rpc, dsh, codex, vora, lin, qiao, project, site, notes, say, switches }
}

test('a partner chosen for a new project task answers as itself, in that project only, with its own model', async t => {
  const { registry, rpc, codex, dsh, lin, project, site, notes, say, switches } = setup(t)
  await rpc('partners/model/set', { chatId: lin.id, engine: 'codex', provider: 'codex', model: 'm2' })
  await rpc('partners/permission/set', { chatId: lin.id, mode: 'full' })
  const draft = await rpc('tasks/draft', { projectId: project.id })
  assert.equal(draft.partner, null, 'the plain Agent does a task until someone is chosen')
  const chosen = await rpc('tasks/assign', { sessionId: draft.id, partnerId: lin.id })
  assert.deepEqual([chosen.partner.name, chosen.kind, chosen.project.name], ['林舟', 'project', '官网'])
  const { route } = await rpc('partners/model', { chatId: draft.id })
  assert.deepEqual([route.engine, route.model, route.permission], ['codex', 'm2', undefined], 'the model is the partner\'s, the approval mode is not')
  assert.equal((await rpc('tasks/draft', { projectId: project.id })).partner.id, lin.id, 'the draft keeps the choice')

  await say(draft.id, '回归一遍')
  assert.equal(dsh.started.length, 0)
  const { spec, sent } = codex.started[0]
  assert.deepEqual([spec.partnerId, spec.projectId, spec.workingDir, spec.writableRoots(), sent[0].handoff], [lin.id, project.id, site, [], null])
  const prompt = spec.prompt()
  assert.ok(prompt.persona.includes('林舟') && prompt.memory.includes('MEMORY') && prompt.project.includes('官网'))
  assert.ok(!JSON.stringify(prompt).includes(notes), 'no folder of the partner\'s other projects')
  assert.equal(prompt.mainRules, '')
  assert.ok(spec.tools().some(tool => tool.name === 'memory_write'))
  assert.deepEqual(switches(draft.id), [], 'nothing changed hands')
  assert.deepEqual((await rpc('partners/folders', { chatId: draft.id })).folders.map(row => row.path), [site])

  await rpc('partners/model/set', { chatId: draft.id, engine: 'codex', provider: 'codex', model: 'm1' })
  assert.equal((await rpc('partners/model', { chatId: lin.id })).route.model, 'm2', 'a model chosen in the task is the task\'s own')
  assert.equal((await rpc('tasks/list', {})).tasks[0].partner.id, lin.id)
  assert.equal(registry.sessions(lin.id).length, 2)
})

test('the draft goes back to the default model with the plain Agent, and Vora gets no main rules in a project', async t => {
  const { rpc, dsh, lin, vora, project, say } = setup(t)
  await rpc('partners/model/set', { chatId: lin.id, engine: 'codex', provider: 'codex', model: 'm2' })
  const { id } = await rpc('tasks/draft', { projectId: project.id })
  await rpc('partners/model/set', { chatId: id, engine: 'codex', provider: 'codex', model: 'm1' })
  await rpc('tasks/assign', { sessionId: id, partnerId: vora.id })
  assert.equal((await rpc('partners/model', { chatId: id })).route.model, 'm1', 'a partner nobody chose a model for takes the one in use')
  await rpc('tasks/assign', { sessionId: id, partnerId: lin.id })
  assert.equal((await rpc('tasks/assign', { sessionId: id, partnerId: null })).partner, null)
  assert.deepEqual((await rpc('partners/model', { chatId: id })).route, { engine: 'dsh' })
  await rpc('tasks/assign', { sessionId: id, partnerId: vora.id })
  assert.deepEqual((await rpc('projects/list', {})).projects.find(row => row.id === project.id).partners.map(row => row.name).sort(), ['Vora', '林舟'], 'choosing a partner links it to the project')
  await say(id, '看看')
  assert.equal(dsh.started[0].spec.prompt().mainRules, '')
  await say(vora.id, '早')
  assert.equal(dsh.started[1].spec.prompt().mainRules, 'MAIN')
  assert.equal(dsh.started[1].spec.projectId, null)
})

test('a task changing hands says so once and tells the next one who said what', async t => {
  const { registry, rpc, dsh, lin, qiao, project, say, switches } = setup(t)
  const { id } = await rpc('tasks/draft', { projectId: project.id })
  await say(id, '第一件事')
  await rpc('tasks/assign', { sessionId: id, partnerId: lin.id })
  assert.ok(dsh.started[0].closed)
  const [first] = switches(id)
  assert.deepEqual([first.reason, first.cause, first.from, first.to.name], ['partner-change', 'chosen', null, '林舟'])
  await say(id, '第二件事')
  assert.equal(switches(id).length, 1, 'the engine session that starts adds no row of its own')
  assert.equal(dsh.started[1].sent[0].handoff, first.handoff)
  assert.match(first.handoff, /现在由你接着做[\s\S]*### 助手\ndsh:第一件事/)

  await rpc('tasks/assign', { sessionId: id, partnerId: qiao.id })
  assert.match(switches(id)[1].handoff, /### 助手\ndsh:第一件事[\s\S]*### 林舟\ndsh:第二件事/)
  await rpc('tasks/assign', { sessionId: id, partnerId: qiao.id })
  assert.equal(switches(id).length, 2, 'choosing whoever does it already changes nothing')
  assert.equal(registry.sessions(lin.id).length, 1)

  dsh.engine.hold = true
  await say(id, '第三件事')
  await assert.rejects(rpc('tasks/assign', { sessionId: id, partnerId: null }), { code: 'busy' })
  assert.equal(registry.task(id).partnerId, qiao.id)
  await assert.rejects(rpc('tasks/assign', { sessionId: id, partnerId: 'nobody' }))
  const dialogue = await rpc('tasks/draft', {})
  await assert.rejects(rpc('tasks/assign', { sessionId: dialogue.id, partnerId: lin.id }), { code: 'invalid-session' })
})

test('a handoff is still told after the Host restarts before anyone answered', async t => {
  const { conductor, rpc, dsh, lin, project, say, switches } = setup(t)
  const { id } = await rpc('tasks/draft', { projectId: project.id })
  await say(id, '第一件事')
  await rpc('tasks/assign', { sessionId: id, partnerId: lin.id })
  await conductor.open(id)
  await conductor.release(id)
  await say(id, '接着做')
  assert.equal(switches(id).length, 1)
  assert.equal(dsh.started.at(-1).sent[0].handoff, switches(id)[0].handoff)
})

test('a partner recalls its project tasks from its own chat, and no other partner does', async t => {
  const { registry, settings, rpc, lin, qiao, project, say } = setup(t)
  const { id } = await rpc('tasks/draft', { projectId: project.id })
  await rpc('tasks/assign', { sessionId: id, partnerId: lin.id })
  await say(id, '更新日志弹窗回归')
  const search = partnerId => partnerTools(registry, partnerId, () => {}, settings).find(tool => tool.name === 'history_search').execute({ query: '弹窗' })
  assert.deepEqual((await search(lin.id)).hits.map(hit => [hit.sessionId, hit.task]), Array(2).fill([id, { project: '官网', title: '更新日志弹窗回归' }]))
  assert.deepEqual((await search(qiao.id)).hits, [])
})

test('deleting a partner or taking it off the project keeps its tasks and hands them to the plain Agent', async t => {
  const { registry, rpc, dsh, lin, qiao, project, say, switches } = setup(t)
  const { id } = await rpc('tasks/draft', { projectId: project.id })
  await rpc('tasks/assign', { sessionId: id, partnerId: lin.id })
  dsh.engine.hold = true
  await say(id, '做到一半')
  await rpc('partners/send', { chatId: id, clientId: 'later', text: '还有一件' })
  await rpc('projects/update', { projectId: project.id, partners: [qiao.id] })
  assert.ok(dsh.started[0].closed)
  let chat = await rpc('partners/chat', { chatId: id })
  assert.deepEqual([chat.task.partner, chat.task.running, chat.queue.paused, chat.queue.inputs.length], [null, false, true, 1])
  assert.deepEqual([switches(id)[0].cause, switches(id)[0].from.name], ['unlinked', '林舟'])
  assert.deepEqual((await rpc('projects/list', {})).projects.find(row => row.id === project.id).partners.map(row => row.name), ['老乔'])

  dsh.engine.hold = false
  await rpc('partners/queue/resume', { chatId: id })
  await settled()
  assert.equal(dsh.started.at(-1).spec.partnerId, null)
  assert.equal(dsh.started.at(-1).spec.tools, null)

  await rpc('tasks/assign', { sessionId: id, partnerId: qiao.id })
  await say(id, '你来')
  await rpc('partners/delete', { partnerId: qiao.id })
  chat = await rpc('partners/chat', { chatId: id })
  assert.equal(chat.task.partner, null)
  assert.deepEqual([switches(id).at(-1).cause, switches(id).at(-1).from.name], ['deleted', '老乔'])
  assert.ok(chat.messages.some(row => row.content.text === 'dsh:你来'), 'what the partner said stays')
  assert.throws(() => registry.get(qiao.id), { code: 'not-found' })

  await rpc('tasks/assign', { sessionId: id, partnerId: lin.id })
  await rpc('partners/projects/set', { partnerId: lin.id, projectId: project.id, linked: false })
  assert.equal(registry.task(id).partnerId, null)
})

test('pausing a partner stops its project tasks too', async t => {
  const { rpc, dsh, lin, project, say } = setup(t)
  const { id } = await rpc('tasks/draft', { projectId: project.id })
  await rpc('tasks/assign', { sessionId: id, partnerId: lin.id })
  await say(id, '开始')
  await rpc('partners/pause', { partnerId: lin.id, paused: true })
  assert.equal((await rpc('partners/chat', { chatId: id })).task.partner.status, 'paused')
  await assert.rejects(rpc('partners/send', { chatId: id, clientId: 'x', text: '再来' }), { code: 'partner-unavailable' })
  await rpc('partners/pause', { partnerId: lin.id, paused: false })
  await say(id, '继续')
  assert.equal(dsh.started[0].sent.length, 2)
})

test('another conversation goes along with a message as a file the engine reads, and stays through an edit', async t => {
  const { conductor, rpc, dsh, project, say } = setup(t)
  const first = await rpc('tasks/draft', { projectId: project.id })
  await say(first.id, '登录页点了没反应')
  const { conversations: [found] } = await rpc('conversations/search', { query: '登录页' })
  assert.deepEqual([found.id, found.project], [first.id, '官网'])
  assert.match((await rpc('conversations/markdown', { chatId: first.id })).markdown, /登录页点了没反应/)
  const next = await rpc('tasks/draft', { projectId: project.id })
  const staged = []
  const start = dsh.engine.start
  dsh.engine.start = async spec => Object.assign(await start(spec), { async stageFiles(files) { staged.push(...files); return files.map(({ name }) => ({ name })) } })
  dsh.engine.hold = true
  await say(next.id, '先看一眼')
  await rpc('partners/send', { chatId: next.id, clientId: 'b', text: '看下这个会话，继续做', files: [{ conversation: first.id }] })
  const { inputs: [waiting] } = conductor.queue(next.id)
  assert.deepEqual(waiting.content.files[0].conversation, { id: first.id, title: first.title || '登录页点了没反应' })
  const [{ id, name, conversation }] = waiting.content.files
  await rpc('partners/queue/edit', { chatId: next.id, inputId: waiting.id, text: '接着做', files: [{ id, name, conversation }] })
  assert.deepEqual(conductor.queue(next.id).inputs[0].content.files, waiting.content.files)
  dsh.started.at(-1).finish('好')
  await settled()
  assert.equal(staged.length, 1)
  assert.match(Buffer.from(staged[0].data, 'base64').toString(), /登录页点了没反应/)
})
