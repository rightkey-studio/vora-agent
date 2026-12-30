/** Run the partner workflow against a packaged Host and the offline test model. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, realpathSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createService } from '../../host/service.mjs'
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'

async function prepare(request, root) {
  // A new partner answers from its quick model first, which has no tools; the offline model never passes a message on.
  const create = async name => {
    const partner = await request('partners/create', { name })
    await request('partners/quick-model/set', { partnerId: partner.id, enabled: false })
    return partner
  }
  const first = await create('Alpha')
  const second = await create('Beta')
  const ordinary = await request('tasks/draft', {})
  const paths = ['a', 'b'].map(name => join(root, name))
  const projects = []
  for (const [i, path] of paths.entries()) {
    mkdirSync(path)
    await request('workspace/register', { path })
    projects.push(await request('projects/create', { name: 'proj-' + i, folders: [path] }))
  }
  const pair = [first.id, second.id]
  await request('partners/user/set', { name: 'smoke', about: 'user' })
  assert.equal((await request('partners/user', {})).about, 'user')
  for (const [i, partnerId] of pair.entries()) {
    await request('partners/projects/set', { partnerId, projectId: projects[i].id, linked: true })
    const project = await request('tasks/draft', { projectId: projects[i].id })
    assert.equal(project.project.folders[0].path, paths[i])
    assert.notEqual(project.id, ordinary.id)
  }
  for (const [i, partnerId] of pair.entries()) {
    const { folders } = await request('partners/folders', { chatId: partnerId })
    assert.deepEqual(folders.map(item => item.path), [paths[i]])
  }
  writeFileSync(join(root, 'chat.id'), first.id)
  return first.id
}

async function check({ request }, root, stage) {
  const signal = AbortSignal.timeout(30000)
  const chatId = stage === 'seed' ? await prepare(request, root) : readFileSync(join(root, 'chat.id'), 'utf8')
  const chat = () => request('partners/chat', { chatId }, signal)
  const send = (text, extra = {}) => request('partners/send', { chatId, text, clientId: randomUUID(), ...extra }, signal)
  const idle = state => !state.partner.running && !state.queue.inputs.length
  async function until(predicate) {
    while (true) {
      const state = await chat()
      if (predicate(state)) return state
      await request('partners/events', { chatId, cursor: state.cursor }, signal)
    }
  }
  if (stage === 'resume') {
    const model = await request('partners/model', { chatId })
    assert.equal(model.engine, 'codex')
    assert.equal(model.route.model, 'gpt-5.5-mini')
    await send('after-restart [plain]')
    const restarted = await until(state => idle(state) && state.messages.some(row => row.content.text === 'after-restart [plain]'))
    assert.equal(restarted.messages.at(-1).engine, 'codex')
    const pending = await request('partners/model/set', { chatId, engine: 'dsh', provider: 'vora-offline', model: 'vora-smoke' })
    assert.equal(pending.pending, true)
    await send('return-to-dsh')
    const final = await until(state => idle(state) && state.messages.some(row => row.content.text === 'return-to-dsh'))
    assert.equal(final.messages.at(-1).engine, 'dsh')
    assert.equal(final.messages.at(-1).content.text, 'offline-ok')
    const switches = final.messages.filter(row => row.role === 'agent_switch')
    assert.deepEqual(switches.map(row => row.content.route.engine), ['codex', 'dsh'])
    assert.ok(switches[0].content.handoff.includes('after-compact'))
    assert.ok(switches[1].content.handoff.includes('after-restart'))
    assert.equal(final.messages.filter(row => row.content.text === 'secret-phrase').length, 1)
    await send('#慢')
    await until(state => state.partner.running && state.messages.some(row => row.content.text === '#慢'))
    const steer = { chatId, text: 'steering', clientId: randomUUID() }
    assert.equal((await request('partners/steer', steer)).duplicate, false)
    assert.equal((await request('partners/steer', steer)).duplicate, true)
    // The slow reply is still being written, so the model has not read the steered input: it waits in the queue,
    // a stop leaves it there, and resuming the queue sends it once.
    const waiting = state => state.queue.inputs.map(input => [input.clientId, input.content.text, input.steering ?? false])
    const arrived = state => state.messages.filter(row => row.content.text === 'steering').map(row => row.clientId)
    const steered = await chat()
    assert.deepEqual([waiting(steered), arrived(steered)], [[[steer.clientId, 'steering', true]], []])
    assert.ok((await request('partners/interrupt', { chatId })).interrupted)
    const stopped = await until(state => !state.partner.running)
    assert.deepEqual([stopped.queue.paused, waiting(stopped), arrived(stopped)], [true, [[steer.clientId, 'steering', false]], []])
    await request('partners/queue/resume', { chatId })
    const resumed = await until(state => idle(state) && arrived(state).length > 0)
    assert.deepEqual([resumed.queue.paused, arrived(resumed)], [false, [steer.clientId]])
    assert.equal(resumed.messages.at(-1).content.text, 'offline-ok')
    console.log('Codex session restored; handoff back to DSH, steering, replay, interruption and queue resume passed')
    return
  }
  // A linked project's folder is writable for the partner; the folder of a project it is not linked to is refused.
  const written = async folder => {
    const target = join(root, folder, 'partner.txt')
    const { cursor } = await chat()
    await send('#写入 ' + target)
    await until(state => state.cursor !== cursor && idle(state) && state.messages.findLast(row => row.role === 'user')?.content.text === '#写入 ' + target)
    return existsSync(target)
  }
  assert.deepEqual([await written('a'), await written('b')], [true, false])
  const { projects } = await request('projects/list', {})
  const other = projects.find(item => item.folders.some(folder => folder.path === join(root, 'b'))).id
  await request('partners/projects/set', { partnerId: chatId, projectId: other, linked: true })
  assert.equal(await written('b'), true, 'a project linked during the conversation is writable from the next turn')
  await request('partners/projects/set', { partnerId: chatId, projectId: other, linked: false })
  rmSync(join(root, 'b/partner.txt'))
  assert.equal(await written('b'), false, 'and no longer once it is taken off')
  console.log('Linked project folders are writable, others are not')
  const sent = state => buildTimeline(state.messages).filter(item => item.kind === 'user').length
  const earlier = sent(await chat())
  await send('secret-phrase')
  const start = await until(state => idle(state) && state.messages.some(row => row.role === 'assistant'))
  const beta = (await request('partners/list', {})).partners.find(row => row.name === 'Beta').id
  const find = partnerId => request('partners/history/search', { partnerId, query: 'secret-phrase' })
  assert.equal((await find(chatId)).hits.length, 1)
  assert.equal((await find(beta)).hits.length, 0)
  const messageId = start.messages.find(row => row.role === 'assistant').id
  await send('#审批')
  const waiting = await until(state => state.interactions.some(row => row.kind === 'approval'))
  const id = waiting.interactions[0].id
  await send('queued', { files: [{ name: 'readme.txt', data: 'Zm9v' }], quote: { messageId } })
  const queue = (await chat()).queue
  const { id: inputId, content } = queue.inputs[0]
  const file = content.files[0]
  const input = { chatId, inputId }
  assert.ok((await request('partners/queue/hold', input)).heldMs > 0)
  await request('partners/queue/edit', { ...input, text: 'edited', files: [{ id: file.id, name: file.name }], quote: { messageId } })
  assert.equal((await request('partners/file', { chatId, id: file.id })).data, 'Zm9v')
  await assert.rejects(request('partners/file', { chatId: beta, id: file.id }))
  await send('removed')
  const remove = (await chat()).queue.inputs.at(-1)
  await request('partners/queue/remove', { chatId, inputId: remove.id })
  const answer = { chatId, interactionId: id, answer: { decision: 'reject' } }
  await request('partners/respond', answer)
  const finished = await until(state => idle(state) && state.messages.some(row => row.content.text === 'edited'))
  assert.equal(finished.messages.find(row => row.content.text === 'edited').content.quote.messageId, messageId)
  assert.equal(finished.messages.filter(row => row.content.text === 'removed').length, 0)
  assert.equal(sent(finished) - earlier, 3)
  const { compacted } = await request('partners/compact', { chatId }, signal)
  assert.equal(compacted, true)
  await send('after-compact')
  await until(state => idle(state) && state.messages.some(row => row.content.text === 'after-compact'))
  console.log('Conversation workflow completed; native compaction performed:', compacted)
  const model = await request('partners/model', { chatId })
  assert.ok(model.catalog.sources.some(source => source.engine === 'codex'))
  const next = await request('partners/model/set', { chatId, engine: 'codex', provider: 'codex', model: 'gpt-5.5-mini' })
  assert.equal(next.pending, true)
  assert.equal(next.engine, 'dsh')
  assert.equal(next.route.engine, 'codex')
  await send('to-codex [plain]')
  const switched = await until(state => idle(state) && state.messages.some(row => row.content.text === 'to-codex [plain]'))
  assert.equal(switched.messages.at(-1).engine, 'codex')
  assert.equal((await request('partners/compact', { chatId }, signal)).compacted, true)
  console.log('Codex model handoff and compact passed')

  const repo = join(root, 'changes-repo')
  mkdirSync(repo)
  const runGit = args => {
    const out = spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
    if (out.error) throw out.error
    assert.equal(out.status, 0, out.stderr || out.stdout)
  }
  runGit(['init'])
  runGit(['config', 'user.email', 'smoke@vora.test'])
  runGit(['config', 'user.name', 'Vora Smoke'])
  writeFileSync(join(repo, 'note.txt'), 'before\n')
  runGit(['add', 'note.txt'])
  runGit(['commit', '-m', 'init'])
  await request('workspace/register', { path: repo })
  const smokeProject = await request('projects/create', { name: 'smoke-repo', folders: [repo] })
  const projectChat = await request('tasks/draft', { projectId: smokeProject.id })
  const projectChatId = projectChat.id
  await request('partners/send', { chatId: projectChatId, text: '#审批', clientId: randomUUID() }, signal)
  let projectState
  while (true) {
    projectState = await request('partners/chat', { chatId: projectChatId }, signal)
    if (projectState.interactions.some(row => row.kind === 'approval')) break
    await request('partners/events', { chatId: projectChatId, cursor: projectState.cursor }, signal)
  }
  const diffSecret = 'smoke-secret-value-never-leak'
  writeFileSync(join(repo, 'note.txt'), `before\nexternal-cmd-change\nAuthorization: Bearer ${diffSecret}\n`)
  await request('partners/respond', {
    chatId: projectChatId, interactionId: projectState.interactions[0].id, answer: { decision: 'reject' },
  })
  while (true) {
    projectState = await request('partners/chat', { chatId: projectChatId }, signal)
    const running = projectState.partner?.running ?? projectState.task?.running
    if (!running && !projectState.queue.inputs.length) break
    await request('partners/events', { chatId: projectChatId, cursor: projectState.cursor }, signal)
  }
  const summary = await request('workspace/changes', { chatId: projectChatId }, signal)
  assert.equal(summary.turns.length, 1)
  assert.equal(summary.turns[0].files[0].path, 'note.txt')
  assert.equal(summary.turns[0].files[0].added, 2)
  assert.ok(projectState.messages.some(row => row.seq === summary.turns[0].anchorSeq))
  const fileDiff = await request('workspace/changes/diff', { chatId: projectChatId, seq: summary.turns[0].seq, index: 0 }, signal)
  assert.equal(fileDiff.kind, 'text')
  const diffText = fileDiff.hunks.flatMap(hunk => hunk.lines).join('\n')
  assert.ok(diffText.includes('+external-cmd-change'))
  assert.ok(diffText.includes('+Authorization: [redacted]'))
  assert.ok(!diffText.includes(diffSecret))
  await assert.rejects(request('workspace/changes/diff', { chatId: projectChatId, seq: summary.turns[0].seq, index: 9 }, signal), { code: 'not-found' })
  await request('projects/delete', { projectId: smokeProject.id })
  await assert.rejects(request('workspace/changes', { chatId: projectChatId }, signal), { code: 'not-found' })
  await assert.rejects(request('workspace/changes/diff', { chatId: projectChatId, seq: summary.turns[0].seq, index: 0 }, signal), { code: 'not-found' })
  console.log('Workspace snapshot changes and external command diff passed')
}

const runtime = realpathSync(process.argv[2])
const stage = process.argv[3]
if (stage) {
  const root = process.cwd()
  const home = join(root, 'home')
  assert.equal(process.env.DSH_HOME, home)
  assert.equal(process.env.HOME, root)
  assert.equal(process.env.DSH_VORA_PROVIDER, 'mock')
  const { start } = await import(pathToFileURL(join(runtime, 'boot.mjs')))
  const app = await start({ home, port: 0 })
  let code = 1
  try {
    const service = await createService({ ctx: app.ctx, home, runtime, testMode: true })
    try { await check(service, root, stage) } finally { await service.close() }
    writeFileSync(join(root, stage + '.ok'), 'ok')
    code = 0
  } catch (error) { console.error(error) }
  finally { await app.shutdown.shutdown(code) }
} else {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'vora-conversation-')))
  try {
    mkdirSync(join(root, 'home'))
    // The sandbox lets every task write in the temporary directory, so the project folders are kept out of it.
    mkdirSync(join(root, 'tmp'))
    const stub = resolve(import.meta.dirname, '../../../scripts/codex-app-server-stub.mjs')
    if (process.platform === 'win32') {
      copyFileSync(process.execPath, join(root, 'codex.exe'))
      writeFileSync(join(root, 'app-server'), 'import(' + JSON.stringify(pathToFileURL(stub).href) + ')\n')
    } else {
      writeFileSync(join(root, 'codex'), '#!/bin/sh\nexec "$VORA_NODE" "$VORA_STUB" "$@"\n', { mode: 0o700 })
    }
    writeFileSync(join(root, 'home/settings.yaml'), 'agent-default-model:\n  provider: vora-offline\n  model: vora-smoke\n')
    for (const stage of ['seed', 'resume']) {
      const args = [process.execPath, import.meta.filename, runtime, stage]
      if (process.platform === 'darwin') args.unshift('/usr/bin/sandbox-exec', '-D', 'ROOT=' + root,
        '-p', '(version 1)(allow default)(deny file-write*)(allow file-write* (subpath (param "ROOT")) (literal "/dev/null"))')
      const proc = spawnSync(args[0], args.slice(1), {
        cwd: root, timeout: 45000, killSignal: 'SIGKILL', stdio: 'inherit',
        env: {
          PATH: process.platform === 'win32'
            ? [root, process.env.PATH].filter(Boolean).join(delimiter)
            : [root, '/usr/bin', '/bin'].join(delimiter),
          ...(process.platform === 'win32'
            ? { PATHEXT: process.env.PATHEXT, ComSpec: process.env.ComSpec, WINDIR: process.env.WINDIR }
            : {}),
          VORA_NODE: process.execPath, VORA_STUB: stub,
          CODEX_STUB_LOG: join(root, 'stub.log'), CODEX_STUB_MODE: 'ready',
          SystemRoot: process.env.SystemRoot, HOME: root, USERPROFILE: root,
          TMPDIR: join(root, 'tmp'), TEMP: join(root, 'tmp'), TMP: join(root, 'tmp'), APPDATA: root, LOCALAPPDATA: root, CODEX_HOME: join(root, '.codex'),
          DSH_HOME: join(root, 'home'), VORA_DATA_HOME: join(root, 'data'), DSH_VORA_PROVIDER: 'mock' },
      })
      if (proc.error) throw proc.error
      assert.equal(proc.status, 0)
      assert.equal(readFileSync(join(root, stage + '.ok'), 'utf8'), 'ok')
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
}
