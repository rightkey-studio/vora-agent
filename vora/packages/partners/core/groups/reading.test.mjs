// When partners at work read the group.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readable, whoReadsNow } from './reading.js'

const MINUTE = 60_000
const at = (...ids) => id => ids.includes(id)

test('whoever is free reads at once; whoever is at work later, unless the group reads at once', () => {
  const readers = ['a', 'b', 'c']
  assert.deepEqual(whoReadsNow({ readers, busy: at('b'), waitMinutes: 5, order: readers }), { now: ['a', 'c'], later: ['b'] })
  assert.deepEqual(whoReadsNow({ readers, busy: at('a', 'b', 'c'), waitMinutes: 0, order: readers }), { now: readers, later: [] })
})

test('with everybody at work one of them reads at once: the one whose turn it is', () => {
  assert.deepEqual(whoReadsNow({ readers: ['a', 'b', 'c'], busy: () => true, waitMinutes: 5, order: ['c', 'a', 'b'] }), { now: ['c'], later: ['a', 'b'] })
  assert.deepEqual(whoReadsNow({ readers: ['a'], busy: () => true, waitMinutes: 5, order: ['a'] }), { now: ['a'], later: [] })
  assert.deepEqual(whoReadsNow({ readers: [], busy: () => true, waitMinutes: 5, order: [] }), { now: [], later: [] })
})

for (const waitMinutes of [1, 2, 5]) {
  test(`after ${waitMinutes} minutes it has waited long enough, counted from the first message`, () => {
    const unread = [['b', 0], ['b', 30_000], ['c', 20_000]].map(([partnerId, createdAt]) => ({ partnerId, late: true, message: { createdAt } }))
    const due = waitMinutes * MINUTE
    assert.deepEqual(readable(unread, { busy: at('b', 'c'), waitMinutes, now: due - 1 }), { ready: new Map(), nextAt: due })
    const { ready, nextAt } = readable(unread, { busy: at('b', 'c'), waitMinutes, now: due })
    assert.deepEqual([[...ready.keys()], ready.get('b').length, nextAt], [['b'], 2, due + 20_000])
  })
}

test('work that is over early lets it read early, all at once', () => {
  const unread = [0, 1000].map(createdAt => ({ partnerId: 'b', late: true, message: { createdAt } }))
  assert.equal(readable(unread, { busy: at(), waitMinutes: 5, now: 2000 }).ready.get('b').length, 2)
})
