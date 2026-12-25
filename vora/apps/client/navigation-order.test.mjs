import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DIVIDER, EMPTY_MORE, EMPTY_TOP, neighbour, place, readOrder, writeOrder } from './navigation-order.mjs'

const page = (id, placement, home = 'more') => ({ id, placement, home })
const pages = [page('content', 'top'), page('tasks', 'top', 'top'), page('schedules', 'more'), page('local', 'top'), page('map', 'hidden')]

test('the editor shows two regions, and a page hidden earlier waits in the second', () => {
  assert.deepEqual(readOrder(pages), ['content', 'tasks', 'local', DIVIDER, 'schedules', 'map'])
})

test('a page moves within a region, across the divider and into an empty region', () => {
  assert.deepEqual(place(['a', 'b', DIVIDER, 'c'], 'a', 'b'), ['b', 'a', DIVIDER, 'c'])
  assert.deepEqual(place(['a', 'b', DIVIDER, 'c'], 'b', DIVIDER), ['a', DIVIDER, 'b', 'c'])
  assert.deepEqual(place(['a', DIVIDER, 'b', 'c'], 'b', DIVIDER), ['a', 'b', DIVIDER, 'c'])
  assert.deepEqual(place(['a', DIVIDER, 'b', 'c'], 'c', 'a'), ['c', 'a', DIVIDER, 'b'])
  assert.deepEqual(place([DIVIDER, 'a', 'b'], 'b', EMPTY_TOP), ['b', DIVIDER, 'a'])
  assert.deepEqual(place(['a', 'b', DIVIDER], 'a', EMPTY_MORE), ['b', DIVIDER, 'a'])
})

test('the divider beside an empty region moves nothing', () => {
  for (const [items, active] of [[[DIVIDER, 'a', 'b'], 'a'], [['a', 'b', DIVIDER], 'b']]) assert.equal(place(items, active, DIVIDER), items)
})

test('the keyboard steps over the divider into an empty region at once', () => {
  assert.equal(neighbour(['a', 'b', DIVIDER], 'b', 1), EMPTY_MORE)
  assert.equal(neighbour([DIVIDER, 'a'], 'a', -1), EMPTY_TOP)
  assert.equal(neighbour(['a', DIVIDER, 'b'], 'a', 1), DIVIDER)
  assert.equal(neighbour(['a', DIVIDER], 'a', -1), undefined)
})

test('saving keeps only what the user changed and never drops a stopped plugin', () => {
  const saved = { order: ['stopped', 'content'], placement: { stopped: 'top', content: 'top', local: 'top', map: 'hidden' } }
  assert.deepEqual(writeOrder(saved, pages, readOrder(pages)), { order: saved.order, placement: { stopped: 'top', content: 'top', local: 'top' } })
  assert.deepEqual(writeOrder(saved, pages, ['local', DIVIDER, 'tasks', 'content', 'schedules', 'map']), {
    order: ['stopped', 'local', 'tasks', 'content', 'schedules', 'map'], placement: { stopped: 'top', local: 'top', tasks: 'more' },
  })
  assert.deepEqual(writeOrder(saved, pages, null), { order: ['stopped'], placement: { stopped: 'top' } })
})
