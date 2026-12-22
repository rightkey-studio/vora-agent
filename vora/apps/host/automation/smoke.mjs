// Exercise the independently built Host across a process restart, without a desktop or real account.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, mkdirSync, realpathSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { createService } from '../service.mjs'
import { setTimeout as delay } from 'node:timers/promises'

async function wait(read, check) {
  let state
  for (let i = 0; i < 90; i++) {
    state = await read()
    if (check(state)) return state
    await delay(125)
  }
  throw Error('Timed out ' + JSON.stringify(state).slice(-1500))
}

async function verify({ request }, root, mode, ctx) {
  const file = join(root, 'task.json')
  const values = mode === 'seed' ? {} : JSON.parse(readFileSync(file, 'utf8'))
  const chatId = values.chatId ?? (await request('tasks/draft', {})).id
  const action = (operation, payload = {}) => request('automation/' + operation, payload)
  const run = (operation, payload) => action(operation, { chatId, ...payload })
  const progress = () => run('progress')
  const catalog = () => action('list')
  const version = row => ({ id: row.id, expectedUpdatedAt: row.updatedAt ?? null })
  const edit = (row, patch) => action('edit', { ...version(row), patch })
  const prompt = 'scheduled-offline-check'
  if (mode === 'seed') {
    await request('partners/send', { chatId, clientId: randomUUID(), text: 'hello' })
    await wait(() => request('partners/chat', { chatId }), chat => !chat.task.running && chat.messages.some(row => row.content.text === 'offline-ok'))
    assert.equal((await run('plan', { enabled: true })).status, 'committed')
    assert.equal((await progress()).plan.active, true)
    await run('plan', { enabled: false })
    const goal = await run('goal/create', { objective: 'Test goal' })
    await run('goal/change', { id: goal.id, revision: goal.revision, action: 'pause' })
    await assert.rejects(run('goal/change', { id: goal.id, revision: goal.revision, action: 'resume' }), { code: 'conflict' })
    assert.equal((await run('team', { enabled: true })).enabled, true)
    const task = await run('team/create', { subject: 'Test', description: 'Test team tasks' })
    await run('team/update', { taskId: task.id, revision: task.revision, action: 'claim' })
    await assert.rejects(run('team/update', { taskId: task.id, revision: task.revision, action: 'release' }), { code: 'conflict' })
    const { childId } = await run('delegate', { prompt: 'hello', label: 'child' })
    await wait(progress, p => p.children.some(child => child.id === childId && child.text === 'offline-ok'))
    const slow = await run('delegate', { prompt: '#慢', label: 'cancel' })
    await assert.rejects(run('interrupt', { childId: 'unowned' }), { code: 'access-denied' })
    await run('interrupt', { childId: slow.childId })
    await wait(progress, p => p.children.some(child => child.id === slow.childId && child.status === 'aborted'))
    const flow = await run('workflow', { title: 'workflow', steps: ['one', 'two'] })
    await wait(progress, p => p.workflows.some(row => row.id === flow.runId && row.status === 'completed'))
    // Hold the slow step before prompt decorators can append a team notification
    // that the offline model would otherwise treat as the last input.
    const release = ctx.on('agent/pre-step', async ({ messages, signal }, next) => {
      const decision = await next()
      if (messages.some(row => row.content.some(block => block.type === 'text' && block.text.includes('#慢')))) {
        await delay(30000, null, { signal }).catch(error => { if (!signal.aborted) throw error })
      }
      return decision
    })
    const failing = await run('workflow', { title: 'failed step', steps: ['one', '#慢'] })
    const active = await wait(progress, p => p.workflows.some(row => row.id === failing.runId && row.completed === 1) &&
      p.children.some(row => row.activity === 'running'))
    await run('interrupt', { childId: active.children.find(row => row.activity === 'running').id })
    await wait(progress, p => p.workflows.some(row => row.id === failing.runId && row.completed === 1 && row.status === 'failed'))
    const slowFlow = await run('workflow', { title: 'checkpoint', steps: ['one', '#慢'] })
    await wait(progress, p => p.workflows.some(row => row.id === slowFlow.runId && row.completed === 1))
    assert((await run('job/output', { jobId: slowFlow.jobId })).text.includes('1/2'))
    await assert.rejects(run('job/kill', { jobId: 'unowned' }), { code: 'access-denied' })
    assert.equal((await run('job/kill', { jobId: slowFlow.jobId })).outcome, 'requested')
    await wait(progress, p => p.workflows.some(row => row.id === slowFlow.runId && row.status === 'killed'))
    release()
    const schedule = { title: 'timer', prompt, timing: { kind: 'after', after_seconds: 3600 }, target: { kind: 'session', chatId } }
    await assert.rejects(action('create', { ...schedule, target: { kind: 'new', workspaceId: 'unowned' } }), { code: 'access-denied' })
    let item = await action('create', schedule)
    const native = await action('create', { ...schedule, target: { kind: 'new_once' } })
    const manual = await action('run', { id: native.id })
    assert.equal(manual.target.kind, 'native')
    const execution = { id: native.id, messageId: manual.lastDelivery.messageId }
    await wait(() => action('execution', execution), row => row.text === 'offline-ok')
    await assert.rejects(action('execution', { id: native.id, messageId: 'unowned' }), { code: 'not-found' })
    await action('delete', version(manual))
    const stale = version(item)
    item = await edit(item, { title: 'updated', active: false })
    assert.equal(item.status, 'paused')
    await assert.rejects(action('delete', stale), { code: 'conflict' })
    item = await edit(item, { timing: { kind: 'after', after_seconds: 5 }, active: true })
    assert.equal(item.status, 'active')
    writeFileSync(file, JSON.stringify({ chatId, id: item.id, childId, taskId: task.id, slowFlow }))
    return
  }
  const { id, childId, taskId, slowFlow } = values
  // Wait for the timer before opening this chat through the UI or a progress read.
  const delivered = await wait(() => action('history', { id }), x => x.records.length === 1)
  const receipt = { id, messageId: delivered.records[0].messageId }
  const reply = await wait(() => action('execution', receipt), row => row.text === 'offline-ok')
  assert.equal(reply.chatId, chatId)
  const p = await progress()
  assert(p.history.some(event => event.jobId === slowFlow.jobId && event.status === 'killed'))
  assert(p.children.some(row => row.id === childId && row.text === 'offline-ok'))
  assert(p.tasks.some(row => row.id === taskId))
  assert.equal(p.goal.phase, 'paused')
  assert(p.workflows.some(row => row.id === slowFlow.runId && row.status === 'killed'))
  const store = new DatabaseSync(join(root, 'plugins', 'assistant', 'partners.db'), { readOnly: true })
  const { engine_session_id: engineSessionId } = store.prepare('SELECT engine_session_id FROM sessions WHERE id = ?').get(chatId)
  store.close()
  const agent = ctx.agents.get(engineSessionId)
  assert(agent, 'the chat runs on the stored engine session')
  assert.equal(agent.session.snapshotEvents().filter(e => e.type === 'user/message' && e.data.id === delivered.records[0].messageId).length, 1)
  const item = (await catalog()).items.find(row => row.id === id)
  assert.equal(item.title, 'updated')
  assert.equal(item.status, 'ended')
  if (mode === 'resume') {
    const next = await run('workflow/resume', { runId: slowFlow.runId })
    await assert.rejects(run('workflow/resume', { runId: slowFlow.runId }), { code: 'conflict' })
    assert((await progress()).workflows.some(row => row.id === next.runId && row.completed === 1))
    await run('job/kill', { jobId: next.jobId })
    await wait(progress, p => p.workflows.some(row => row.id === next.runId && row.status === 'killed'))
  } else {
    await action('delete', version(item))
    assert(!(await catalog()).items.some(row => row.id === id))
  }
}
const runtime = realpathSync(process.argv[2])
const mode = process.argv[3]
if (mode) {
  const root = process.cwd()
  const home = join(root, 'home')
  assert.equal(process.env.DSH_HOME, home)
  const { start } = await import(pathToFileURL(join(runtime, 'boot.mjs')))
  const app = await start({ home, port: 0 })
  let code = 1
  try {
    const service = await createService({ ctx: app.ctx, home, runtime, testMode: true })
    await app.ctx.agentDefaultModel.saveSelection({ provider: 'vora-offline', model: 'vora-smoke' })
    assert.equal(app.ctx.agentDefaultModel.currentSelection().provider, 'vora-offline')
    try { await verify(service, root, mode, app.ctx) } finally { await service.close() }
    writeFileSync(join(root, mode + '.ok'), 'ok')
    code = 0
  } catch (error) { console.error(error) }
  finally { await app.shutdown.shutdown(code) }
} else {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'vora-automation-')))
  try {
    mkdirSync(join(root, 'home'))
    for (const stage of ['seed', 'resume', 'verify']) {
      const args = [process.execPath, import.meta.filename, runtime, stage]
      const proc = spawnSync(args[0], args.slice(1), {
        cwd: root, timeout: 45000, killSignal: 'SIGKILL', stdio: 'inherit',
        env: { PATH: process.env.PATH, SHELL: process.platform === 'darwin' ? '/bin/bash' : undefined, SystemRoot: process.env.SystemRoot, HOME: root, USERPROFILE: root,
          TMPDIR: root, TEMP: root, TMP: root, APPDATA: root, LOCALAPPDATA: root, CODEX_HOME: join(root, '.codex'),
          DSH_HOME: join(root, 'home'), DSH_PLUGINS_HOME: join(root, 'plugins'), DSH_VORA_PROVIDER: 'mock' },
      })
      if (proc.error) throw proc.error
      assert.equal(proc.status, 0)
      assert.equal(readFileSync(join(root, stage + '.ok'), 'utf8'), 'ok')
      console.log('service ' + stage + ' passed')
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
}
