/** Drive the real broker and a separate disposable Host. Never use a desktop user's data. */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { createSupervisor } from './supervisor.mjs'

const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-ipc-')))
const runtime = realpathSync(process.argv[2])
const home = join(root, 'data')
const config = { runtime, home, testMode: true }
Object.assign(process.env, { HOME: root, USERPROFILE: root, APPDATA: join(root, 'appdata'), LOCALAPPDATA: join(root, 'local'),
  TMPDIR: root, TMP: root, TEMP: root, CODEX_HOME: join(root, 'codex') })
for (const key of Object.keys(process.env)) if (/KEY|TOKEN|PASSWORD|SECRET|^DSH_/i.test(key)) delete process.env[key]
const events = []
const supervisor = createSupervisor({ ...config, stableMs: 100, emit: event => events.push(event) })
const { request } = supervisor
async function until(label, check) {
  const end = Date.now() + 30000
  do {
    const value = await check()
    if (value) return value
    await delay(60)
  } while (Date.now() < end)
  throw Error('Timed out: ' + label)
}
try {
  const initial = await supervisor.start()
  assert.equal(initial.state, 'ready')
  assert.equal(initial.protocol, 1)
  assert(initial.capabilities.includes('partners/send'))
  const competitor = createSupervisor(config)
  try { await assert.rejects(competitor.start(), { code: 'home-in-use' }) }
  finally { await competitor.stop() }
  await assert.rejects(request('raw/rpc'), { code: 'unsupported-operation' })
  await assert.rejects(request('partners/list', {}, AbortSignal.abort()), { code: 'cancelled' })
  const { id: chatId } = await request('tasks/draft')
  assert(chatId, 'draft id')
  const chat = () => request('partners/chat', { chatId })
  const send = text => ({ chatId, text, clientId: randomUUID() })
  const draft = await request('draft/save', { chatId, text: '保存草稿', revision: 0 })
  const first = send('首次发送')
  await request('partners/send', first)
  await until('first response', async () => (await chat()).messages.some(m => m.role === 'assistant'))
  const retry = await request('partners/send', first)
  assert.equal(retry.duplicate, true)
  const second = send('#审批')
  await request('partners/send', second)
  const pending = () => chat().then(c => c.interactions[0])
  const approval = await until('approval', pending)
  await request('partners/respond', { chatId, interactionId: approval.id, answer: { decision: 'allow' } })
  await until('approved', async () => !(await pending()) && (await chat()).messages.filter(m => m.role === 'assistant').length >= 2)
  await request('partners/send', send('#审批'))
  await until('second approval', pending)
  await request('partners/interrupt', { chatId })
  await until('interrupt', async () => !(await pending()))
  const slow = send('#慢')
  await request('partners/send', slow)
  const pid = supervisor.testPid()
  process.kill(pid, 'SIGKILL')
  await until('reconnect', async () => {
    const s = await request('host/status')
    return s.state === 'ready' && s.generation !== initial.generation
  })
  assert.deepEqual(await request('draft/get', { chatId }), draft)
  const status = await request('partners/status', { chatId, clientId: slow.clientId })
  assert(['accepted', 'queued', 'unknown'].includes(status.status))
  assert.equal((await request('partners/status', { chatId, clientId: first.clientId })).status, 'accepted')
  assert.equal((await request('partners/send', first)).duplicate, true)
  assert.equal((await chat()).messages.filter(m => m.content?.text === first.text).length, 1)
  assert(events.some(event => event.state === 'disconnected'))
  // Exits long after one another never use up the three restarts.
  for (let exit = 0; exit < 4; exit++) {
    await delay(150)
    const { generation } = await request('host/status')
    process.kill(supervisor.testPid(), 'SIGKILL')
    await until('restart ' + exit, async () => {
      const s = await request('host/status')
      return s.state === 'ready' && s.generation !== generation
    })
  }
  assert(!/set-cookie|bearer |\?token=/i.test(JSON.stringify(events)))
  console.log('Host IPC, exclusive data, cancellation, deduplication, approval, interruption, crash recovery and a restart count that starts anew passed', status.status)
} finally {
  const pid = supervisor.testPid()
  await supervisor.stop()
  if (pid) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' })
  rmSync(root, { recursive: true, force: true, maxRetries: 4 })
}
