/** What was sent stays until the Host has it, goes out in order, and is never there twice. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'

const kept = new Map()
globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) }
const { forgetOutbox, outboxOf } = await import('./outbox.mjs')
const fail = code => Object.assign(new Error(code), { code })
const states = box => box.rows.map(row => [row.text, row.state])
let count = 0
const fresh = () => 'chat-' + ++count

test('messages show at once and go out one after another, in the order they were sent', async () => {
  const out = [], waits = []
  const box = outboxOf(fresh(), { deliver: row => { out.push(row.text); const gate = Promise.withResolvers(); waits.push(gate); return gate.promise }, ask: async () => ({ status: 'unknown' }) })
  box.add({ text: '一' })
  box.add({ text: '二' })
  assert.deepEqual(states(box), [['一', 'sending'], ['二', 'sending']])
  assert.deepEqual(out, ['一'])
  waits[0].resolve({})
  await delay(0)
  assert.deepEqual(out, ['一', '二'])
  assert.deepEqual(states(box), [['一', 'sent'], ['二', 'sending']])
})

test('a refused message says why and is the same message when it is sent again', async () => {
  const ids = []
  let refuse = true
  const box = outboxOf(fresh(), { async deliver({ clientId }) { ids.push(clientId); if (refuse) throw fail('partner-unavailable'); return {} }, ask: () => assert.fail('a refusal needs no asking') })
  const id = box.add({ text: '在吗' })
  await delay(0)
  assert.equal(box.rows[0].state, 'failed')
  assert.ok(box.rows[0].reason)
  refuse = false
  assert.equal(box.again(id), true)
  await delay(0)
  assert.deepEqual(ids, [id, id])
  assert.equal(box.rows[0].state, 'sent')
})

test('after a lost answer the Host is asked: what it has is not sent again', async () => {
  const asked = []
  let status = 'queued', gone = false
  const box = outboxOf(fresh(), { async deliver() { throw fail('timeout') }, async ask(clientId) { asked.push(clientId); if (gone) throw fail('disconnected'); if (asked.length === 1) throw fail('timeout'); return { status } } })
  const results = []
  box.watch(result => { if (result) results.push(result) })
  box.add({ text: '到了' })
  await delay(0)
  assert.equal(asked.length, 2, 'asked again while the Host is slow to answer')
  assert.deepEqual([states(box), results], [[['到了', 'sent']], [{}]])
  status = 'unknown'
  box.add({ text: '没到' })
  await delay(0)
  gone = true
  box.add({ text: '断线' })
  await delay(0)
  assert.deepEqual(states(box), [['到了', 'sent'], ['没到', 'failed'], ['断线', 'failed']])
})

test('a message leaves once the conversation has it, or was read after it was taken', async () => {
  const box = outboxOf(fresh(), { deliver: async () => ({}), ask: async () => ({ status: 'unknown' }) })
  const before = box.taken
  const [one] = [box.add({ text: '一' }), box.add({ text: '二' })]
  await delay(0)
  box.settle(new Set([one]), before)
  assert.deepEqual(states(box), [['二', 'sent']], 'a reading asked for before it was taken says nothing of it')
  box.settle(new Set(), box.taken)
  assert.deepEqual(states(box), [])
})

test('over a restart words are kept as not sent; files are gone, and such a message is written again', async () => {
  const id = fresh(), row = { clientId: 'c1', text: '看图', quote: null, at: 1 }
  kept.set('outbox:' + id, JSON.stringify([{ ...row, lost: true }, { ...row, clientId: 'c2', text: '你好' }]))
  const box = outboxOf(id, { deliver: async () => ({}), ask: async () => ({ status: 'unknown' }) })
  assert.deepEqual(states(box), [['看图', 'failed'], ['你好', 'failed']])
  assert.equal(box.again('c1'), false)
  assert.equal(box.drop('c1').text, '看图')
  assert.equal(box.again('c2'), true)
  await delay(0)
  assert.equal(kept.has('outbox:' + id), false, 'nothing is kept once it is taken')
  box.add({ text: '带图', images: [{ data: 'AAAA' }] })
  assert.doesNotMatch(kept.get('outbox:' + id), /AAAA/u)
  forgetOutbox(id)
  assert.equal(kept.has('outbox:' + id), false)
  kept.set('outbox:broken', '{')
  assert.deepEqual(outboxOf('broken', {}).rows, [])
})
