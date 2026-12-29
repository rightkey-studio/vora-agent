// Exercise the independently built Host across a process restart, without a desktop or real account.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, mkdirSync, realpathSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { settleDataHome } from '../../packages/migration/data-home.mjs'
import { createService } from './service.mjs'

async function verifyTerminal(ctx, request, root) {
  const path = join(root, 'workspace')
  mkdirSync(path)
  const workspace = await ctx.workspaceRegistry.create(path)
  const proj = await request('projects/create', { name: 'smoke-ws', folders: [workspace.path] })
  const { id: chatId } = await request('tasks/draft', { projectId: proj.id })
  const owner = { chatId, workspaceId: workspace.id }
  const signal = AbortSignal.timeout(12000)
  const { terminalId } = await request('terminal/open', owner, signal)
  const target = { ...owner, terminalId }
  try {
    await assert.rejects(request('terminal/read', { ...target, workspaceId: randomUUID() }), { code: 'access-denied' })
    // The isolated Windows environment omits ComSpec, so DSH launches cmd.exe.
    // Only the executed command removes the caret from the output marker.
    const text = process.platform === 'win32' ? 'echo vora-^ready' : "printf '%s%s\\n' vora- ready"
    await request('terminal/send', { ...target, text, submit: true }, signal)
    let view = await request('terminal/read', target, signal)
    while (!view.text.includes('vora-ready')) {
      if (view.state !== 'running') throw Error('Terminal ended before output: ' + view.state)
      view = await request('terminal/read', { ...target, after: view.revision }, signal)
    }
  } finally {
    await request('terminal/close', target)
  }
  await assert.rejects(request('terminal/read', target), { code: 'access-denied' })
}

async function verify(service, root, mode, ctx) {
  const { request } = service
  if (mode === 'terminal') return verifyTerminal(ctx, request, root)
  const file = join(root, 'task.json')
  const effects = () => readFileSync(join(root, 'home', 'approval-test.log'), 'utf8').trim().split('\n')
  if (mode === 'resume') {
    const payload = JSON.parse(readFileSync(file, 'utf8'))
    const { chatId, clientId, text } = payload
    assert.equal((await request('partners/status', { chatId, clientId })).status, 'accepted')
    assert((await request('partners/send', payload)).duplicate)
    assert.equal((await request('draft/get', { chatId })).text, 'draft')
    const snapshot = await request('partners/chat', { chatId })
    assert.equal(effects().length, 1)
    assert.equal(snapshot.interactions.length, 0)
    await assert.rejects(request('partners/respond', JSON.parse(readFileSync(join(root, 'closed.json'), 'utf8'))), { code: 'not-found' })
    assert.equal(snapshot.messages.filter(row => row.clientId === clientId).length, 1)
    await assert.rejects(request('partners/send', { ...payload, text: text + '?' }), { code: 'conflict' })
    const signal = AbortSignal.timeout(10000)
    const target = { chatId, seq: snapshot.messages.find(row => row.role === 'assistant').seq }
    const saved = await request('feedback/get', target)
    assert.equal(saved.rating, 'positive')
    assert.equal(await request('feedback/set', { ...target, rating: null, version: saved.version }), null)
    const before = snapshot.messages.filter(row => row.role === 'assistant').length
    await request('partners/send', { chatId, clientId: randomUUID(), text: 'continue' }, signal)
    let restored = await request('partners/chat', { chatId }, signal)
    while (restored.messages.filter(row => row.role === 'assistant').length === before) {
      await request('partners/events', { chatId, cursor: restored.cursor }, signal)
      restored = await request('partners/chat', { chatId }, signal)
    }
    assert.equal(restored.messages.filter(row => row.role === 'assistant').length, before + 1)
    assert.deepEqual(restored.messages.filter(row => row.role === 'agent_switch'), [], 'the same native session goes on')
    return
  }
  for (const operation of ['models/list', 'plugins/list', 'workspaces/list', 'settings/list', 'dsh-vora/session/get',
    'content/social/status', 'partners/list', 'tasks/list']) {
    assert(await request(operation, {}), operation)
  }
  await assert.rejects(request('projects/create', { name: 'unreg', folders: [root] }), { code: 'access-denied' })
  await assert.rejects(request('tasks/draft', { projectId: 'missing' }), { code: 'not-found' })
  const members = [(await request('partners/list', {})).partners[0].id, (await request('partners/create', { name: '周明澈' })).id]
  const { id: groupId } = await request('groups/create', { members, answers: 'mentioned' })
  const said = { groupId, clientId: 'smoke', text: 'hello' }
  assert.equal((await request('groups/send', said)).message.id, (await request('groups/send', said)).message.id)
  const { cursor, messages: [{ content }] } = await request('groups/open', { groupId })
  assert.equal(content.text, 'hello')
  await request('groups/update', { groupId, name: 'smoke' })
  assert.equal((await request('groups/events', { groupId, cursor })).events[0].event.group.name, 'smoke')
  assert.deepEqual((await request('groups/list', {})).groups.map(group => [group.name, group.asking, group.last.content.text]), [['smoke', false, 'hello']])
  await request('groups/delete', { groupId })
  await assert.rejects(request('groups/open', { groupId }), { code: 'not-found' })
  const { cursor: boardCursor, tasks } = await request('board/list', {})
  assert.deepEqual(tasks, [])
  const { id: taskId } = await request('board/add', { title: 'renew the domain' })
  assert.equal((await request('board/events', { cursor: boardCursor })).events[0].event.task.id, taskId)
  await request('board/update', { taskId, owner: { kind: 'user' } })
  assert.equal((await request('board/accept', { taskId })).column, 'done')
  await request('board/delete', { taskId })
  const { id: chatId } = await request('tasks/draft', {})
  await assert.rejects(request('terminal/open', { chatId, workspaceId: 'unknown' }), { code: 'access-denied' })
  const draft = { chatId, text: 'draft', revision: 0 }
  assert.equal((await request('draft/save', draft)).revision, 1)
  await assert.rejects(request('draft/save', draft), { code: 'conflict' })
  const wait = async predicate => {
    const signal = AbortSignal.timeout(10000)
    for (;;) {
      const snapshot = await request('partners/chat', { chatId }, signal)
      if (predicate(snapshot)) return snapshot
      await request('partners/events', { chatId, cursor: snapshot.cursor }, signal)
    }
  }
  const message = text => ({ chatId, clientId: randomUUID(), text })
  // A steered message is queued only once the conversation is open; asked before that, the Host answers when it has settled.
  const early = { ...message('early'), chatId: (await request('tasks/draft', {})).id }
  const [, asked] = await Promise.all([request('partners/steer', early), request('partners/status', { chatId: early.chatId, clientId: early.clientId })])
  assert.notEqual(asked.status, 'unknown')
  const payload = message('hello')
  assert.equal((await request('partners/status', { chatId, clientId: payload.clientId })).status, 'unknown')
  await assert.rejects(request('partners/send', payload, AbortSignal.abort()), { code: 'cancelled' })
  assert.equal((await request('partners/send', payload)).duplicate, false)
  const first = await wait(chat => !chat.task.running && chat.messages.some(row => row.content.text === 'offline-ok'))
  const target = { chatId, seq: first.messages.find(row => row.role === 'assistant').seq }
  assert.equal(await request('feedback/get', target), null)
  const rate = { ...target, rating: 'positive', version: null }
  const saved = await request('feedback/set', rate)
  assert.deepEqual(await request('feedback/set', rate), saved)
  await assert.rejects(request('feedback/set', { ...rate, rating: 'negative' }), { code: 'conflict' })
  await assert.rejects(request('feedback/get', { chatId, seq: first.messages.find(row => row.role === 'user').seq }), { code: 'not-found' })
  const { servers, tools } = await request('tools/mcp', { chatId })
  assert(Array.isArray(servers) && Array.isArray(tools))
  writeFileSync(file, JSON.stringify(payload))
  for (const decision of ['allow', 'reject', 'stop', 'timeout']) {
    await request('partners/send', message(decision === 'timeout' ? '#审批超时' : '#审批'))
    const chat = await wait(chat => chat.interactions.length === 1)
    assert.equal(chat.interactions[0].kind, 'approval')
    const answer = { chatId, interactionId: chat.interactions[0].id, answer: { decision: decision === 'reject' ? 'reject' : 'allow' } }
    if (decision === 'allow' || decision === 'reject') await request('partners/respond', answer)
    if (decision === 'stop') assert((await request('partners/interrupt', { chatId })).interrupted)
    const settled = await wait(chat => !chat.interactions.length && !chat.task.running)
    const final = settled.messages.findLast(row => row.role === 'approval')
    assert.equal(final.content.outcome, decision === 'allow' ? 'allowed' : decision === 'reject' ? 'rejected' : 'cancelled')
    await assert.rejects(request('partners/respond', answer), { code: 'not-found' })
    assert.equal(effects().length, 1, decision)
  }
  await request('partners/send', message('#提问'))
  const pending = await wait(chat => chat.interactions.length === 1)
  assert.equal(pending.interactions[0].kind, 'question')
  const answer = { chatId, interactionId: pending.interactions[0].id, answer: { answers: [{ id: 'color', selected: ['蓝色'] }] } }
  await request('partners/respond', answer)
  const replied = await wait(chat => !chat.interactions.length && !chat.task.running)
  assert.deepEqual(replied.messages.findLast(row => row.role === 'ask_user').content.answer, answer.answer)
  await assert.rejects(request('partners/respond', answer), { code: 'not-found' })
  await request('partners/send', message('#审批'))
  const closing = await wait(chat => chat.interactions.length === 1)
  const late = { chatId, interactionId: closing.interactions[0].id, answer: { decision: 'allow' } }
  writeFileSync(join(root, 'closed.json'), JSON.stringify(late))
  await service.close()
  await assert.rejects(request('partners/respond', late), { code: 'host-closed' })
  assert.equal(effects().length, 1)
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
    try { await verify(service, root, mode, app.ctx) } finally { await service.close() }
    writeFileSync(join(root, mode + '.ok'), 'ok')
    code = 0
  } catch (error) { console.error(error) }
  finally { await app.shutdown.shutdown(code) }
} else {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-service-')))
  try {
    mkdirSync(join(root, 'home'))
    for (const stage of ['seed', 'resume', 'terminal']) {
      // The conversation goes on after its folder moved with the user's data.
      if (stage === 'resume') assert.equal(settleDataHome({ home: join(root, 'home'), legacy: join(root, '.dsh-plugins'), report: error => { throw error } }), join(root, 'home', 'data'))
      const args = [process.execPath, import.meta.filename, runtime, stage]
      // The real terminal installs the DSH sandbox and calls macOS ps during teardown.
      // macOS rejects nested sandbox-exec and denies ps in the outer write-only fixture.
      if (process.platform === 'darwin' && stage !== 'terminal') args.unshift('/usr/bin/sandbox-exec', '-D', 'ROOT=' + root,
        '-p', '(version 1)(allow default)(deny file-write*)(allow file-write* (subpath (param "ROOT")) (literal "/dev/null"))')
      const proc = spawnSync(args[0], args.slice(1), {
        cwd: root, timeout: 45000, killSignal: 'SIGKILL', stdio: 'inherit',
        env: { PATH: process.env.PATH, SHELL: process.platform === 'darwin' ? '/bin/bash' : undefined, SystemRoot: process.env.SystemRoot, HOME: root, USERPROFILE: root,
          TMPDIR: root, TEMP: root, TMP: root, APPDATA: root, LOCALAPPDATA: root, CODEX_HOME: join(root, '.codex'),
          DSH_HOME: join(root, 'home'), VORA_DATA_HOME: stage === 'seed' ? join(root, '.dsh-plugins') : join(root, 'home', 'data'), DSH_VORA_PROVIDER: 'mock' },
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
