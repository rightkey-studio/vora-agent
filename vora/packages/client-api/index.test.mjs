/** Every public operation crosses the same validation, deadline and cancellation boundaries. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClient, operations, validate } from './index.mjs'

const chat = { chatId: 'chat' }
const queued = { ...chat, inputId: 'input' }
const model = { ...chat, provider: 'example', model: 'model' }
const owner = { ...chat, workspaceId: 'project' }
const terminal = { ...owner, terminalId: 'pty' }
const examples = {
  'host/status': {}, 'partners/list': {}, 'partners/create': { name: '伙伴' }, 'partners/chat': chat,
  'partners/status': { ...chat, clientId: 'a' }, 'partners/send': { ...chat, clientId: 'a', text: '你好' },
  'partners/respond': { ...chat, interactionId: 'approval', answer: { decision: 'reject' } },
  'partners/events': { ...chat, cursor: { seq: 0, epoch: 'e' } },
  'partners/attachment': { ...chat, id: 'a', mediaType: 'image/png' },
  'partners/interrupt': chat, 'partners/compact': chat, 'partners/queue/resume': chat,
  'partners/queue/remove': queued, 'partners/queue/edit': { ...queued, text: '补充' },
  'partners/queue/hold': queued, 'partners/queue/release': queued,
  'partners/model': chat, 'partners/model/describe': model, 'partners/model/set': model,
  'partners/permission/set': { ...chat, mode: 'ask' }, 'partners/projects': chat,
  'partners/profile': { partnerId: 'p' }, 'partners/profile/update': { partnerId: 'p', expectedVersion: 1, name: '测试' },
  'partners/history/search': { partnerId: 'p', query: '关键词' }, 'partners/engines': {},
  'tasks/list': {}, 'tasks/draft': {}, 'tasks/rename': { sessionId: 's', title: '任务' }, 'tasks/delete': { sessionId: 's' },
  'navigation/get': {}, 'navigation/set': { collapsed: { partners: false, projects: false, dialogues: false }, apps: { order: [], placement: {} } },
  'draft/get': chat, 'draft/save': { ...chat, text: '', revision: 0 }, 'models/list': {}, 'settings/list': {},
  'plugins/list': {}, 'workspaces/list': {}, 'dsh-vora/session/get': {}, 'dsh-content/social/status': {},
  'dsh-news/changes/version': {}, 'dsh-organizer/shell/get': {},
  'files/list': { projectId: 'p' }, 'files/upload': { projectId: 'p', fileId: 'f', name: 'a' },
  'files/download': { projectId: 'p', name: 'a' }, 'files/read': { fileId: 'f', offset: 0, length: 1 },
  'terminal/open': owner, 'terminal/send': { ...terminal, text: 'hello', submit: true },
  'terminal/read': terminal, 'terminal/close': terminal,
}

test('only explicit operations and fields cross IPC', () => {
  assert.deepEqual(Object.keys(examples).sort(), [...operations].sort())
  for (const op of ['__proto__', 'constructor', 'raw/fetch']) assert.throws(() => validate(op, {}), { code: 'unsupported-operation' })
  assert.throws(() => validate('partners/respond', { ...examples['partners/respond'], answer: { decision: 'grant-all' } }))
  assert.throws(() => validate('partners/events', { ...chat, cursor: { seq: -1, epoch: 'x' } }))
})

for (const [op, input] of Object.entries(examples)) test(op + ' supports success, invalid input, abort and timeout', async () => {
  const client = createClient((operation, payload) => ({ operation, payload }))
  assert.deepEqual(await client.request(op, input), { operation: op, payload: input })
  await assert.rejects(client.request(op, { ...input, secret: 'invalid' }), { code: 'invalid-argument' })
  const signals = []
  const pending = createClient((_, __, { signal }) => {
    signals.push(signal)
    return new Promise(() => {})
  })
  const abort = new AbortController()
  const result = pending.request(op, input, { signal: abort.signal })
  abort.abort()
  await assert.rejects(result, { code: 'cancelled' })
  await assert.rejects(pending.request(op, input, { timeoutMs: 1 }), { code: 'timeout' })
  assert.deepEqual(signals.map(s => s.aborted), [true, true])
})
