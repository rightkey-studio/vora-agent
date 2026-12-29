import assert from 'node:assert/strict'
import { test } from 'node:test'
import { batchTotal } from './batch.mjs'

const ready = ['a', 'b', 'c'].map(id => ({ id, priced: {} }))

test('A batch has no total until every price is known', () => {
  assert.equal(batchTotal(ready, null).amount, null)
  const { amount, unread, send } = batchTotal(ready, new Map([['a', { amount: 4 }], ['b', null], ['c', { amount: 2 }]]))
  assert.deepEqual([amount, unread, send.length], [null, true, 3])
  assert.equal(batchTotal([], new Map()).amount, 0)
})

test('A node whose price is refused is left out, with the reason', () => {
  const refusal = { reason: 'input' }
  const sum = batchTotal(ready, new Map([['a', { amount: 4 }], ['b', { refusal }], ['c', { amount: 2.5 }]]))
  assert.deepEqual(sum, { send: [{ id: 'a', price: { amount: 4 } }, { id: 'c', price: { amount: 2.5 } }], refused: [{ id: 'b', refusal }], unread: false, amount: 6.5 })
})
