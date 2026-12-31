/** Window-local shell routing and PTY lifetime, without launching a user's shell. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createUserTerminals } from './user-terminal.mjs'

const size = { cols: 96, rows: 30 }
const path = join(homedir(), 'project')
const projects = [{ id: 'p', folders: [{ path }, { path: join(path, 'second') }] }, { id: 'empty', folders: [] }]

function fixture() {
  const shells = []
  const supervisor = { request: async operation => {
    assert.equal(operation, 'projects/list')
    return { projects }
  } }
  const service = createUserTerminals({ supervisor, spawn(_runtime, cwd, cols, rows) {
    const shell = {
      cwd, cols, rows, calls: [],
      onData(fn) { this.output = fn },
      onExit(fn) { this.exit = fn },
      write(data) { this.calls.push(data) },
      resize(cols, rows) { this.calls.push([cols, rows]) },
      pause() { this.calls.push('pause') },
      resume() { this.calls.push('resume') },
      kill() { this.calls.push('kill') },
    }
    shells.push(shell)
    return shell
  } })
  const request = (op, payload, signal = new AbortController().signal) => service.request('desktop/terminal/' + op, payload, signal)
  return { request, shells, close: service.close, open: projectId => request('open', { projectId, ...size }) }
}

test('new chats start at home, registered projects use their first folder and clients cannot supply a cwd', async () => {
  const { shells, request, open } = fixture()
  await open(null)
  await open('p')
  await open('empty')
  assert.deepEqual(shells.map(item => item.cwd), [homedir(), path, homedir()])
  await assert.rejects(open('missing'), { code: 'access-denied' })
  await assert.rejects(request('open', { ...size, projectId: null, cwd: path }), { code: 'invalid-argument' })
  await assert.rejects(request('open', { ...size, projectId: null, cols: -1 }), { code: 'invalid-argument' })
  assert.equal(shells.length, 3)
})

test('PTY carries control sequences, resize, backpressure and final output without sending commands by line', async () => {
  const { shells, request, open } = fixture()
  const handle = await open(null)
  const [pty] = shells
  const pending = request('read', handle)
  await assert.rejects(request('read', handle), { code: 'terminal-busy' })
  pty.output('\x1b[31m')
  pty.output('你好\x1b[0m')
  assert.deepEqual(await pending, { data: '\x1b[31m你好\x1b[0m', ended: false })
  await request('write', { ...handle, data: '\x1b[A\x03' })
  await request('resize', { ...handle, ...size })
  const burst = 'x'.repeat(256 * 1024)
  pty.output(burst)
  assert.equal((await request('read', handle)).data, burst)
  pty.output('bye')
  pty.exit()
  assert.deepEqual(await request('read', handle), { data: 'bye', ended: true })
  await request('close', handle)
  assert.deepEqual(pty.calls, ['\x1b[A\x03', [96, 30], 'pause', 'resume'])
})

test('project removal cancels pending startup and closes only its own sessions, including blocked reads', async () => {
  const { shells, request, open, close } = fixture()
  const home = await open(null)
  const project = await open('p')
  close('p', path)
  const reading = request('read', project)
  const opening = open('p')
  close('p')
  await assert.rejects(opening, { code: 'cancelled' })
  assert.deepEqual(await reading, { data: '', ended: true })
  assert.equal(shells.length, 2)
  assert.deepEqual(shells[1].calls, ['kill'])
  await assert.rejects(request('read', project), { code: 'not-found' })
  const controller = new AbortController()
  const cancelled = request('read', home, controller.signal)
  controller.abort()
  await assert.rejects(cancelled, { name: 'AbortError' })
  const waiting = request('read', home)
  close()
  assert.equal((await waiting).ended, true)
  assert.deepEqual(shells[0].calls, ['kill'])
})
