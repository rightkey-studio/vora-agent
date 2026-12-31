import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCanvasFollower } from './follow.mjs'
const ops = (revision, changes = []) => ({ revision, kind: 'ops', actor: { kind: 'agent', id: 'a1' }, changes })
const save = revision => ({ revision, kind: 'save', actor: { kind: 'human' }, changes: [] })
const followed = () => {
  const seen = { ops: [], own: [], reloads: [] }
  const follower = createCanvasFollower({ onOps: event => seen.ops.push(event.revision), onOwn: event => seen.own.push(event.revision), onReload: why => seen.reloads.push(why) })
  return { follower, seen }
}

test('the next ops event is handed on; older ones and duplicates are not', () => {
  const { follower, seen } = followed()
  follower.receive(ops(3))
  assert.deepEqual(seen.ops, [], 'nothing before the canvas is loaded')
  follower.loaded(2)
  follower.receive(ops(3))
  follower.receive(ops(2))
  follower.receive(ops(4))
  assert.deepEqual(seen.ops, [3, 4])
  assert.equal(follower.applied, 4)
  assert.deepEqual(seen.reloads, [])
})

test('a gap or a save from elsewhere rereads the canvas', () => {
  const { follower, seen } = followed()
  follower.loaded(1)
  follower.receive(ops(3))
  assert.deepEqual(seen.reloads, ['gap'])
  follower.loaded(3)
  follower.receive(save(4))
  assert.deepEqual(seen.reloads, ['gap', 'save'])
  assert.deepEqual(seen.ops, [])
})

test('this page\'s own save is recognised, whether its answer or its event comes first', () => {
  const { follower, seen } = followed()
  follower.loaded(5)
  // The event arrives while the PUT is still on the wire: held until the answer says whose it was.
  follower.sending()
  follower.receive(save(6))
  follower.receive(ops(7))
  assert.deepEqual(seen.ops, [])
  follower.answered(6)
  assert.deepEqual(seen.ops, [7])
  // The answer first, then the event.
  follower.sending()
  follower.answered(8)
  follower.receive(save(8))
  assert.equal(follower.applied, 8)
  assert.deepEqual(seen.reloads, [])
  // A PUT that failed leaves a held save to be someone else's.
  follower.sending()
  follower.receive(save(9))
  follower.answered(null)
  assert.deepEqual(seen.reloads, ['save'])
})

test('an event behind a write on the wire waits for its answer: older ones go first, its own comes back as own', () => {
  const { follower, seen } = followed()
  follower.loaded(2)
  follower.sending()
  follower.receive(ops(3))
  follower.receive(ops(4))
  assert.deepEqual(seen.ops, [])
  follower.answered(4)
  assert.deepEqual(seen.ops, [3])
  assert.deepEqual(seen.own, [4])
})
