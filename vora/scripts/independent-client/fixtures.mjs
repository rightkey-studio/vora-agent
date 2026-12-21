/** Builds synthetic Vora Assistant data and resumes a copied project through the Codex protocol stub. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCheckEnvironment } from '../isolated-environment.mjs'
import { PNG, until } from '../partner-settings-fixture.mjs'

const keep = process.argv[2] === '--keep'
assert.ok(process.argv.length === (keep ? 3 : 2), 'usage: node fixtures.mjs [--keep]')
const isolation = createCheckEnvironment('vora-m0-assistant')
const { root, pluginsHome } = isolation
const project = join(root, 'project')
const note = Buffer.from('样本项目的验收说明。\n')
const digest = value => createHash('sha256').update(Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex')
let passed = false

async function turn(conductor, chatId, text, extra = {}) {
  let outcome
  const unsubscribe = conductor.subscribe(chatId, event => {
    if (event.type === 'turn-end') outcome = event.outcome
  })
  try {
    await conductor.send(chatId, { text, ...extra })
    await until(() => outcome && !conductor.activity(chatId).running, text)
    assert.equal(outcome, 'completed')
  } finally {
    unsubscribe()
  }
}

function snapshot(registry) {
  const partners = registry.list({ includeHidden: true })
  assert.equal(partners.length, 1)
  const [partner] = partners
  const memories = registry.memory(partner.id).list()
  assert.equal(memories.length, 1)
  const sessions = registry.sessions(partner.id)
  assert.deepEqual(sessions.map(s => s.id), [partner.canonicalSessionId])
  const tasks = registry.tasks().sort((a, b) => a.taskKind.localeCompare(b.taskKind))
  assert.deepEqual(tasks.map(t => t.taskKind), ['dialogue', 'project'])
  assert.equal(registry.taskWorkingDir(tasks[1].id), project)
  const chats = [...sessions, ...tasks].map(session => {
    const { id, engineSessionId, engine, partnerId, taskKind } = session
    assert.equal(engine, 'codex')
    assert.ok(engineSessionId)
    const messages = registry.messages(id)
    const turns = taskKind ? 1 : 2
    for (const role of ['user', 'assistant']) assert.equal(messages.filter(m => m.role === role).length, turns)
    const store = partnerId ? registry.home(partnerId).attachments : registry.taskAttachments(id)
    const images = messages.flatMap(m => m.content.images ?? []).map(ref => digest(Buffer.from(store.read(ref), 'base64')))
    const files = messages.flatMap(m => m.content.files ?? []).map(ref => digest(store.readFile(ref)))
    assert.deepEqual(images, partnerId ? [digest(Buffer.from(PNG, 'base64'))] : [])
    assert.deepEqual(files, taskKind === 'project' ? [digest(note)] : [])
    const compactions = messages.filter(m => m.content.kind === 'compacted').length
    assert.equal(compactions, taskKind === 'project' ? 1 : 0)
    return { id, partnerId, taskKind, engine, engineSessionId, messages: messages.length, images, files, compactions, sha256: digest({ session, messages }) }
  })
  assert.equal(new Set(chats.map(c => c.engineSessionId)).size, 3)
  const profile = registry.version(partner.id, partner.version)
  const soul = registry.home(partner.id).readSoul()
  return { partner: { id: partner.id, memories: memories.length, sha256: digest({ partner, profile, soul, memories }) }, chats }
}

async function check() {
  Object.assign(process.env, { HOME: root, USERPROFILE: root, CODEX_HOME: join(root, 'codex') })
  const { PartnerRegistry } = await import('../../packages/dsh-assistant/core/partners/registry.js')
  const { PartnerConductor } = await import('../../packages/dsh-assistant/core/engine/conductor.js')
  const { CodexEngine, CODEX_ENGINE_ID } = await import('../../packages/dsh-assistant/core/codex/engine.js')
  const { createStdioTransport } = await import('../../packages/dsh-assistant/core/codex/app-server/stdio-transport.js')
  const route = { engine: CODEX_ENGINE_ID, provider: 'codex', model: 'gpt-5.5-codex' }
  mkdirSync(project)
  // The transport passes app-server as argv[1]. Node can run that file directly on both platforms.
  const stub = new URL('../codex-app-server-stub.mjs', import.meta.url)
  writeFileSync(join(root, 'app-server'), 'import(' + JSON.stringify(stub.href) + ')\n')
  const log = join(root, 'stub.log')
  async function open(plugins, run) {
    process.env.DSH_PLUGINS_HOME = plugins
    const registry = new PartnerRegistry(join(plugins, 'assistant'))
    const engine = new CodexEngine({
      createTransport: () => createStdioTransport({
        binaryPath: process.execPath, cwd: root,
        env: { HOME: root, USERPROFILE: root, CODEX_STUB_LOG: log, CODEX_STUB_MODE: 'ready' },
      }),
    })
    const conductor = new PartnerConductor({
      registry, engines: [engine], defaultRoute: route,
      rules: () => ({ partnerPersona: '', partnerMemory: '', mainRules: '' }),
    })
    try {
      return await run(registry, conductor)
    } finally {
      try { await conductor.close() } finally {
        try { await engine.shutdown() } finally { registry.close() }
      }
    }
  }

  const baseline = await open(pluginsHome, async (registry, conductor) => {
    const partner = registry.create({ name: '样本伙伴', soul: '请使用简短的中文。', capabilities: { models: [route] } })
    registry.memory(partner.id).write({ type: 'user', name: 'format', title: '格式偏好', description: '输出格式', body: '用户喜欢表格。' })
    await turn(conductor, partner.id, '请查看图片。', { images: [{ name: '样本.png', mediaType: 'image/png', data: PNG }] })
    await turn(conductor, partner.id, '记录图片说明。')
    const dialogue = registry.createTask({ kind: 'dialogue', route })
    await turn(conductor, dialogue.id, '明天有哪些安排？')
    const createdProject = registry.createProject({ name: '样本项目', folders: [project] })
    const task = registry.createTask({ kind: 'project', projectId: createdProject.id, route })
    await turn(conductor, task.id, '请查看项目说明。', { files: [{ name: '说明.md', data: note.toString('base64') }] })
    assert.equal((await conductor.compact(task.id)).compacted, true)
    return snapshot(registry)
  })

  const copy = join(root, 'restored')
  const source = join(root, 'original')
  cpSync(pluginsHome, copy, { recursive: true })
  renameSync(pluginsHome, source)
  const task = baseline.chats.find(c => c.taskKind === 'project')
  await open(copy, async (registry, conductor) => {
    assert.deepEqual(snapshot(registry), baseline)
    await turn(conductor, task.id, '请继续项目任务。')
    assert.equal(registry.task(task.id).engineSessionId, task.engineSessionId)
  })
  await open(copy, registry => {
    const added = registry.messages(task.id).slice(task.messages)
    assert.deepEqual(added.map(row => row.role), ['user', 'assistant'])
    assert.match(added[1].content.text, /请继续项目任务/)
  })
  const resumed = readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line).received)
    .some(request => request?.method === 'thread/resume' && request.params.threadId === task.engineSessionId)
  assert.ok(resumed, 'expected thread/resume on the original Codex thread')
  await open(source, registry => assert.deepEqual(snapshot(registry), baseline))
  rmSync(log)
  rmSync(join(root, 'app-server'))
  if (keep) writeFileSync(join(root, 'manifest.json'), JSON.stringify(baseline, null, 2) + '\n')
  console.log(JSON.stringify({ ...baseline, resumed: task.id, ...(keep && { root }) }, null, 2))
}

try {
  await check()
  passed = true
} finally {
  if (!keep || !passed) isolation.remove()
}
