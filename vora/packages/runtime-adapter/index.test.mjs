/** Isolated transfer and Session ownership checks. */
import assert from 'node:assert/strict'
import { linkSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createWorkspace } from './index.mjs'
import { createTerminalService } from './terminal.mjs'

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
