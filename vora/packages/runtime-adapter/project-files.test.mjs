/** Real filesystem and native action probes with isolated folders. */
import assert from 'node:assert/strict'
import { linkSync, mkdirSync, mkdtempDisposableSync, readFileSync, realpathSync, renameSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createWorkspace } from './index.mjs'
import { createProjectFiles } from './project-files.mjs'
import { validate } from '../client-api/index.mjs'

function fixture(t) {
  const dir = mkdtempDisposableSync(join(tmpdir(), 'vora-subtree-'))
  const root = realpathSync.native(dir.path)
  const project = join(root, 'project')
  const folder = join(project, '子目录')
  mkdirSync(folder, { recursive: true })
  const file = join(folder, '笔记.txt')
  writeFileSync(file, '\uFEFF原文\r\n')
  const opened = []
  const workspace = createWorkspace()
  const files = createProjectFiles({
    workspace,
    lookup: async id => {
      assert.equal(id, 'project')
      return project
    },
    shell: async () => ({
      openPath: path => { opened.push(path); return '' },
      showItemInFolder: path => { opened.push(path) },
    }),
  })
  t.after(() => {
    files.revoke()
    workspace.close()
    dir.remove()
  })
  const call = (operation, path, options, signal = new AbortController().signal) =>
    files.request('project-files/' + operation, { workspaceId: 'project', path, ...options }, signal)
  return { root, project, folder, file, opened, workspace, files, call }
}

test('nested text is editable, stale saves and moved files require recovery', async t => {
  const { file, call, opened } = fixture(t)
  const path = '子目录/笔记.txt'
  assert.equal((await call('tree', ''))[0].directory, true)
  const [item] = await call('tree', '子目录')
  const before = await call('preview', path)
  assert.equal(before.text, '\uFEFF原文\r\n')
  assert.equal(before.version, item.version)
  const updated = await call('save', path, { revision: before.revision, text: 'edited' })
  assert.equal(readFileSync(file, 'utf8'), updated.text)
  assert.notEqual(updated.revision, before.revision)
  writeFileSync(file, 'outside change')
  await assert.rejects(call('save', path, { revision: updated.revision, text: 'late' }), { code: 'conflict' })
  assert.equal(readFileSync(file, 'utf8'), 'outside change')
  await call('open', path)
  await call('reveal', path)
  assert.deepEqual(opened, [file, file])
  renameSync(file, file + '.moved')
  await assert.rejects(call('preview', path), { code: 'not-found' })
  assert.equal((await call('tree', '子目录'))[0].name, '笔记.txt.moved')
})

test('project tree denies links, secret files, traversal, scripts and non-UTF8 edits', async t => {
  const { root, project, call, opened } = fixture(t)
  writeFileSync(join(root, 'private.txt'), 'private')
  linkSync(join(root, 'private.txt'), join(project, 'linked.txt'))
  symlinkSync(root, join(project, 'escape'), 'junction')
  writeFileSync(join(project, '.env'), 'key')
  writeFileSync(join(project, 'binary'), Buffer.of(0, 255))
  writeFileSync(join(project, 'script.exe'), 'untrusted')
  for (const path of ['../private.txt','escape/private.txt','linked.txt','.env','./file','C:\\name','/etc/passwd','file:stream','NUL','aux.txt']) {
    await assert.rejects(call('preview', path), { code: 'access-denied' })
  }
  assert.deepEqual((await call('tree', '')).map(item => item.name), ['子目录', 'binary', 'script.exe'])
  await assert.rejects(call('open', 'script.exe'), { code: 'access-denied' })
  assert.equal(opened.length, 0)
  await assert.rejects(call('preview', 'binary'), { code: 'unsupported-operation' })
  await assert.rejects(call('save', 'binary', { revision: 'fake', text: 'text' }), { code: 'unsupported-operation' })
})

test('media grants are released independently and revoked on project removal', async t => {
  const { project, workspace, files, call } = fixture(t)
  writeFileSync(join(project, 'clip.mp4'), 'media')
  const saved = await call('grant', 'clip.mp4')
  const { fileId, kind } = await call('preview', 'clip.mp4')
  assert.equal(kind, 'video')
  const response = await workspace.media(fileId, 'bytes=1-3')
  assert.equal(await response.text(), 'edi')
  await call('release', '', { fileId })
  assert.equal((await workspace.media(fileId)).status, 403)
  assert.equal(await (await workspace.media(saved.fileId)).text(), 'media')
  files.revoke('project')
  assert.equal((await workspace.media(saved.fileId)).status, 403)
})

test('native watches observe external changes and abort promptly', async t => {
  const { project, call } = fixture(t)
  const timer = setInterval(() => writeFileSync(join(project, 'added.txt'), 'updated'), 40)
  try {
    const signal = AbortSignal.timeout(5000)
    let result
    do { result = await call('watch', '', {}, signal) }
    while (!(await call('tree', '')).some(item => item.name === 'added.txt'))
    assert.equal(result.changed, true)
  } finally { clearInterval(timer) }
  const pending = new AbortController()
  const wait = call('watch', '', {}, pending.signal)
  pending.abort()
  await assert.rejects(wait, { code: 'cancelled' })
})

test('registration, Git and PTY actions reject malformed requests', () => {
  for (const [operation, value] of [
    ['workspace/register', { path: '../other' }],
    ['workspace/switch', { workspaceId: 'one', branch: '--orphan' }],
    ['terminal/resize', { workspaceId: 'one', chatId: 'chat', terminalId: 'pty', cols: 0, rows: 12 }],
  ]) assert.throws(() => validate(operation, value), { code: 'invalid-argument' })
})

test('removing a project during shell startup closes its pending terminal', async () => {
  const { createTerminalService } = await import('./terminal.mjs')
  const agent = { ctx: { get: () => ({ resolve: () => ({ mode: 'workspace-write' }) }) } }
  let registered = true
  let closed = false
  const opening = Promise.withResolvers()
  const starting = Promise.withResolvers()
  const ctx = { get: () => ({ openForAgent: () => {
    starting.resolve()
    return opening.promise
  } }) }
  const terminals = createTerminalService({
    ownerFor() {
      if (!registered) throw Object.assign(new Error(), { code: 'access-denied' })
      return { ctx, agent, workspace: { path: tmpdir() } }
    },
  })
  const pending = terminals.request('terminal/open', { workspaceId: 'one', chatId: 'first' })
  await starting.promise
  await terminals.closeWorkspace('one', () => { registered = false })
  opening.resolve({ close() { closed = true } })
  await assert.rejects(pending, { code: 'access-denied' })
  assert(closed)
  await terminals.close()
})

test('reveal can locate a registered project root but cannot launch a directory or reveal a parent', async t => {
  const { project, opened, call } = fixture(t)
  await call('reveal', '')
  await assert.rejects(call('reveal', '..'), { code: 'access-denied' })
  await assert.rejects(call('reveal', '子目录'), { code: 'access-denied' })
  await assert.rejects(call('open', ''), { code: 'access-denied' })
  assert.deepEqual(opened, [project])
})
