/** Exercise two real DSH projects, Git, a live PTY and workspace removal using a disposable home. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, realpathSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createSupervisor } from '../../apps/host/supervisor.mjs'

const runtime = realpathSync(process.argv[2])
const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'vora-project-')))
const home = join(root, 'home')
const win = process.platform === 'win32'
for (const key of Object.keys(process.env)) {
  if (!/^(PATH|SYSTEMROOT|WINDIR|PATHEXT)$/iu.test(key)) delete process.env[key]
}
Object.assign(process.env, {
  HOME: root, USERPROFILE: root, APPDATA: root, LOCALAPPDATA: root, TMPDIR: root, TEMP: root, TMP: root,
  CODEX_HOME: join(root, 'codex'), GIT_CONFIG_NOSYSTEM: '1',
})
if (!win) process.env.SHELL = '/bin/bash'
const host = createSupervisor({ runtime, home, testMode: true })
async function request(operation, ...args) {
  try { return await host.request(operation, ...args) }
  catch (error) { error.message = operation + ': ' + error.message; throw error }
}
try {
  const first = join(root, 'one')
  const second = join(root, 'two')
  mkdirSync(first)
  mkdirSync(second)
  const git = (...args) => execFileSync('git', ['-C', first, ...args], { stdio: 'pipe' })
  git('init', '-b', 'main')
  writeFileSync(join(first, 'note.txt'), 'one')
  git('add', 'note.txt')
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'fixture')
  git('branch', 'review')
  await host.start()
  const project = await request('workspace/register', { path: first })
  const other = await request('workspace/register', { path: second })
  const owner = { workspaceId: project.id }
  assert.equal((await request('workspace/branches', owner)).current, 'main')
  assert.equal((await request('workspace/switch', { ...owner, branch: 'review' })).current, 'review')
  assert.equal((await request('workspace/branches', { workspaceId: other.id })).repository, false)
  const { id: chatId } = await request('tasks/draft', { workingDir: first, engine: 'dsh' })
  const task = { ...owner, chatId }
  await request('draft/save', { chatId, text: 'first project', revision: 0 })
  await assert.rejects(request('terminal/open', { chatId, workspaceId: other.id }), { code: 'access-denied' })
  const { terminalId } = await request('terminal/open', task)
  const target = { ...task, terminalId }
  await request('terminal/resize', { ...target, cols: 92, rows: 26 })
  const signal = AbortSignal.timeout(15000)
  const send = (text, submit = true) => request('terminal/send', { ...target, text, submit }, signal)
  async function observe(marker) {
    let screen = await request('terminal/read', target, signal)
    while (!screen.text.includes(marker)) {
      assert.equal(screen.state, 'running')
      screen = await request('terminal/read', { ...target, after: screen.revision }, signal)
    }
  }
  if (!win) {
    await send('stty size')
    await observe('26 92')
  }
  await send(win ? 'echo vora-^started & ping -n 45 127.0.0.1 > nul' : "printf '%s%s\\n' vora- started; sleep 45")
  await observe('vora-started')
  await send('\x03', false)
  await send(win ? 'echo vora-^stopped' : "printf '%s%s\\n' vora- stopped")
  await observe('vora-stopped')
  assert.equal((await request('workspace/remove', owner)).removed, true)
  await assert.rejects(request('terminal/read', target), { code: 'access-denied' })
  assert.equal(readFileSync(join(first, 'note.txt'), 'utf8'), 'one')
  await request('workspace/register', { path: first })
  assert.equal((await request('draft/get', { chatId })).text, 'first project')
  await host.stop()
  await host.start()
  const { workspaces } = await request('workspaces/list')
  assert.equal(workspaces.filter(row => row.path === first || row.path === second).length, 2)
  assert.equal((await request('draft/get', { chatId })).text, 'first project')
  console.log('Project identity, local branches, terminal resize, interrupt, removal and recovery passed')
} finally {
  await host.stop()
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
}
