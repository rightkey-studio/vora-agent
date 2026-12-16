/** Exercise the interval between durable inbox insertion and user message persistence. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { scheduling } from './schedules.mjs'

function setup() {
  const message = { id: 'scheduled', source: { kind: 'schedule' } }
  const receipt = { messageId: message.id, targetSessionId: 'agent' }
  const schedule = {
    view: () => ({ target: { kind: 'session', sessionId: 'agent' } }),
    history: () => ({ records: [receipt] }),
  }
  const events = [{ type: 'agent/inbox/spliced', data: { inserted: [message] } }]
  const sessionPersistence = { open: () => ({ read: () => ({ events }), close() {} }) }
  const agent = {
    inbox: { nextTurn: [message], nextStep: [] }, status: 'idle',
    session: { snapshotEvents: () => events },
  }
  const services = { schedule, sessionPersistence, workspaceRegistry: { list: () => [] } }
  const ctx = { agents: new Map([['agent', agent]]), get: key => services[key], on() {} }
  const registry = {
    list: () => [],
    tasks: () => [{ id: 'chat', engine: 'dsh', engineSessionId: 'agent' }],
  }
  const api = scheduling({ ctx, registry, home: '/fixture' })
  const read = (messageId = message.id) => api.request('automation/execution',
    { id: 'schedule', messageId }, AbortSignal.timeout(1000))
  return { read, message, agent, events }
}

test('the receipt is pending before the turn persists the scheduled message', async () => {
  const { read, message, agent, events } = setup()
  const pending = { status: 'pending', text: '', chatId: 'chat' }
  assert.deepEqual(await read(), pending)
  agent.inbox.nextTurn = []
  agent.status = 'running'
  assert.deepEqual(await read(), pending)
  const accepted = { type: 'user/message', data: message }
  agent.status = 'idle'
  agent.session.snapshotEvents = () => [...events, accepted]
  assert.deepEqual(await read(), pending)
  events.push(accepted,
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'ready' }] } } },
    { type: 'turn/end', data: { reason: { kind: 'completed' } } })
  assert.deepEqual(await read(), { status: 'completed', text: 'ready', chatId: 'chat' })
})

test('a foreign receipt, discarded input or unrelated inbox event cannot expose a result', async () => {
  const { read, agent, events } = setup()
  await assert.rejects(read('foreign'), { code: 'not-found' })
  agent.inbox.nextTurn = []
  await assert.rejects(read(), { code: 'not-found' })
  agent.status = 'running'
  events[0].data.inserted = [{ id: 'other', source: { kind: 'schedule' } }]
  await assert.rejects(read(), { code: 'not-found' })
})
