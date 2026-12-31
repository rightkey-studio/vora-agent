import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SAVE_RETRIES, createNodeContent, generationKey, oversizedNodeIds, readView, retryDelay, saveFailureAction, writeView } from './state.mjs'
const gen = (data = {}) => ({ id: 'gen', type: 'generate', position: { x: 0, y: 0 }, data: { title: '生图', ...data } })

test('a change in any task list is what saves at once', () => {
  const key = generationKey([gen({ generation_ids: ['g1'] }), { id: 'm', type: 'media', position: { x: 0, y: 0 }, data: {} }])
  assert.equal(key, 'gen:g1')
  assert.notEqual(generationKey([gen({ generation_ids: ['g1', 'g2'] })]), key)
  assert.equal(generationKey([{ ...gen({ generation_ids: ['g1'] }), position: { x: 5, y: 5 } }]), key)
})

test('a failed save retries network and server failures, and points at what a refusal is about', () => {
  assert.equal(saveFailureAction({ code: 'offline' }, 0), 'retry')
  assert.equal(saveFailureAction({ code: 'vora-unavailable' }, SAVE_RETRIES - 1), 'retry')
  assert.equal(saveFailureAction({ code: 'vora-unavailable' }, SAVE_RETRIES), 'failed')
  assert.equal(saveFailureAction({ code: 'invalid-reference' }), 'invalid_reference')
  assert.equal(saveFailureAction({ code: 'group-running' }), 'locked')
  assert.equal(saveFailureAction({ code: 'too-large' }), 'too_large')
  assert.equal(saveFailureAction({ code: 'invalid-argument' }), 'failed')
  assert.deepEqual([0, 1, 2].map(retryDelay), [1000, 2000, 4000])
  const nodes = [{ id: 'b', data: { asset: { kind: 'upload', id: 'u' } } }, { id: 'c', data: { text: 'x'.repeat(20001) } }, { id: 'd', data: { generation_ids: Array.from({ length: 101 }, (_, i) => `g${i}`) } }]
  assert.deepEqual(oversizedNodeIds(nodes), ['c', 'd'])
})

// A pan or zoom is remembered per canvas in the browser and sends no save.
test('the last view of a canvas is kept per canvas in the browser, and a bad or missing entry reads as none', () => {
  const kept = new Map(), storage = { getItem: key => kept.has(key) ? kept.get(key) : null, setItem: (key, value) => kept.set(key, value) }
  assert.equal(readView('a', storage), null)
  writeView('a', { x: 12.5, y: -40, zoom: 0.28, extra: true }, storage)
  assert.deepEqual(readView('a', storage), { x: 12.5, y: -40, zoom: 0.28 })
  assert.equal(readView('b', storage), null)
  kept.set('vora-canvas-view:b', '{"x":1,"y":2,"zoom":0}')
  assert.equal(readView('b', storage), null)
  kept.set('vora-canvas-view:b', 'not json')
  assert.equal(readView('b', storage), null)
  const closed = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.equal(readView('a', closed), null)
  assert.doesNotThrow(() => writeView('a', { x: 0, y: 0, zoom: 1 }, closed))
})

test('position-only drags reuse derived content, while task, group, selection and order changes invalidate it', () => {
  const content = createNodeContent(), data = { generation_ids: ['a'] }
  const node = { id: 'a', type: 'generate', data, position: { x: 10, y: 20 } }
  const first = content([node])
  assert.equal(content([{ ...node, dragging: true, position: { x: 40, y: 90 } }]), first)
  assert.ok(!('position' in first[0]))
  for (const patch of [{ parentId: 'group' }, { selected: true }, { data: { generation_ids: ['a', 'b'] } }, { type: 'text' }]) {
    const last = content([node])
    assert.notEqual(content([{ ...node, ...patch }]), last)
  }
  const second = { ...node, id: 'b' }
  assert.notEqual(content([node, second]), content([second, node]))
})
