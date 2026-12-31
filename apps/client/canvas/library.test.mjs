/** Paging and tiles of the 资产 panel against scripted answers. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assetOf, createFolderLists, createPages, fileTile, pictureTile, subjectTile } from './library.mjs'

const tiles = (...keys) => keys.map(key => ({ key, name: key, asset: null }))
const keys = pages => pages.getSnapshot().tiles?.map(tile => tile.key)

test('Pages follow each other once, and a failed one can be read again', async () => {
  const pages = createPages(), asked = []
  let broken = false
  await pages.show(async cursor => {
    asked.push(cursor)
    if (broken) throw Error('offline')
    return cursor ? { tiles: tiles('b', 'c'), cursor: null } : { tiles: tiles('a', 'b'), cursor: 'next' }
  })
  assert.deepEqual([keys(pages), pages.getSnapshot().more], [['a', 'b'], true])
  broken = true
  await pages.more()
  assert.deepEqual([keys(pages), pages.getSnapshot().failed], [['a', 'b'], 'more'])
  broken = false
  await Promise.all([pages.retry(), pages.more()])
  assert.deepEqual([keys(pages), pages.getSnapshot().more, pages.getSnapshot().failed], [['a', 'b', 'c'], false, null])
  await pages.more()
  assert.deepEqual(asked, [undefined, 'next', 'next'])
})

test('An answer for a list no longer shown is dropped, and a kept list stays until the new one is there', async () => {
  const pages = createPages()
  await pages.show(async () => ({ tiles: tiles('old'), cursor: null }))
  const slow = Promise.withResolvers()
  const first = pages.show(() => slow.promise, { keep: true })
  assert.deepEqual(keys(pages), ['old'])
  await pages.show(async () => ({ tiles: tiles('new'), cursor: null }), { keep: true })
  slow.resolve({ tiles: tiles('late'), cursor: null })
  await first
  assert.deepEqual(keys(pages), ['new'])
  await pages.show(async () => { throw Error('offline') })
  assert.deepEqual([keys(pages), pages.getSnapshot().failed], [undefined, 'first'])
})

test('Looking again takes in new files without cutting a list that was read further', async () => {
  const pages = createPages()
  let first = tiles('a', 'b')
  await pages.show(async cursor => cursor ? { tiles: tiles('c'), cursor: null } : { tiles: first, cursor: 'next' })
  first = tiles('new', 'a')
  await pages.refresh()
  assert.deepEqual(keys(pages), ['new', 'a'])
  await pages.more()
  first = tiles('newer', 'new')
  await pages.refresh()
  assert.deepEqual(keys(pages), ['newer', 'new', 'a', 'c'])
})

test('A tile says how a partner finds it, and what it says is enough to draw it again', () => {
  const made = fileTile({ kind: 'generation', id: 'f1', name: 'a', type: 'video', asset: { kind: 'generation', id: 'g1', file: 'f1', video: true }, width: 16, height: 9, durationMs: 8000 })
  assert.deepEqual(made.source, { kind: 'generation', id: 'f1', generation_id: 'g1', media_type: 'video' })
  assert.deepEqual(assetOf(made.source), made.asset)
  const sent = fileTile({ kind: 'upload', id: 'u1', name: 'b', type: 'image', asset: { kind: 'upload', id: 'u1', file: 'u1', video: false }, width: null, height: null, durationMs: null })
  assert.deepEqual([assetOf(sent.source), sent.ratio], [sent.asset, null])
  const inside = pictureTile({ id: 'i1', subjectId: 's1', name: '定妆照', asset: { kind: 'character', id: 's1', file: 'i1', video: false } })
  assert.deepEqual(assetOf(inside.source), inside.asset)
  assert.equal(assetOf(subjectTile({ id: 's1', name: 'c', type: 'character', cover: null }).source), null)
  assert.equal(assetOf({ kind: 'text', id: 't1' }), null)
})

test('A folder is read when it is first opened, and opening it again shows what was read', async () => {
  const asked = []
  const lists = createFolderLists(id => async () => { asked.push(id); return { tiles: tiles(id + '-file'), cursor: null } })
  const first = lists.of('f1')
  assert.equal(lists.of('f1'), first)
  lists.of('f2')
  await new Promise(setImmediate)
  assert.deepEqual([keys(first), keys(lists.of('f2')), asked], [['f1-file'], ['f2-file'], ['f1', 'f2']])
})
