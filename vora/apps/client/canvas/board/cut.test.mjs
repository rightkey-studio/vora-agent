import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createCut } from './cut.mjs'

const words = (kind, { name } = {}) => name ? name + ' ' + kind : kind
function setup({ free = null, fails = false } = {}) {
  const node = { id: 'p', type: 'media', data: { title: '猫', asset: { kind: 'upload', id: 'u' }, width: 400, height: 200 } }
  const placed = []
  const sent = []
  const begun = { cut: null }
  const cut = createCut({
    document: { node: id => id === 'p' ? node : undefined }, request: async () => ({ free }), sizing: () => 'uniform', words,
    actions: { placeCut: (id, nodes, size) => placed.push({ id, nodes, size }) },
    uploads: { begin(entries, put) { sent.push(...entries); put(entries.map(entry => entry.node)) } },
    async cut(_, boxes) { await begun.cut; if (fails) throw new Error('unreadable'); return { blobs: boxes.map(() => new Blob(['12345'], { type: 'image/png' })), ext: 'png' } },
  })
  return { cut, node, placed, sent, begun }
}

test('A crop becomes a file of its own beside its picture and remembers where it came from', async () => {
  const { cut, placed, sent } = setup()
  cut.start('p', 'crop')
  cut.setRatio('1:1')
  const id = await cut.finish()
  assert.deepEqual([sent.length, sent[0].file.name, sent[0].size], [1, '猫 croppedName.png', { width: 200, height: 200 }])
  assert.deepEqual([placed[0].id, placed[0].nodes[0].id, placed[0].nodes[0].data.origin], ['p', id, { node: 'p', op: 'crop', rect: [100, 0, 200, 200] }])
  assert.equal(cut.get().mode, null)
})

test('A split puts the cells that were kept into one group', async () => {
  const { cut, placed, sent } = setup()
  cut.start('p', 'split', { rows: 2, cols: 2 })
  cut.toggle(1)
  const id = await cut.finish()
  const [group, ...cells] = placed[0].nodes
  assert.deepEqual([group.id, group.type, group.data.origin], [id, 'group', { node: 'p', op: 'split' }])
  assert.deepEqual(cells.map(cell => [cell.parentId, cell.data.title, cell.data.origin.rect]), [[id, '猫 1', [0, 0, 200, 100]], [id, '猫 3', [0, 100, 200, 100]], [id, '猫 4', [200, 100, 200, 100]]])
  assert.equal(sent.length, 3)
})

test('Nothing is saved when all of it does not fit or the picture cannot be read, and the choice stays', async () => {
  for (const [options, issue] of [[{ free: 19 }, 'full'], [{ fails: true }, 'read']]) {
    const { cut, sent } = setup(options)
    cut.start('p', 'split', { rows: 2, cols: 2 })
    assert.equal(await cut.finish(), null)
    assert.deepEqual([sent.length, cut.get().issue, cut.get().busy, cut.get().mode.id], [0, issue, false, 'p'])
    cut.toggle(0)
    assert.equal(cut.get().issue, null)
  }
})

test('Confirming twice cuts once, and a cut given up or changed under the frame leaves nothing', async () => {
  const twice = setup()
  twice.cut.start('p', 'crop')
  await Promise.all([twice.cut.finish(), twice.cut.finish()])
  assert.equal(twice.sent.length, 1)
  const given = setup()
  given.cut.start('p', 'crop')
  const work = given.cut.finish()
  given.cut.stop()
  assert.equal(await work, null)
  const changed = setup()
  changed.cut.start('p', 'crop')
  changed.node.data.asset = { kind: 'upload', id: 'other' }
  assert.equal(await changed.cut.finish(), null)
  assert.deepEqual([given.sent.length, changed.sent.length, changed.cut.get().mode], [0, 0, null])
})

test('The ratio menu of a crop and the ratio tiles of a generation are styled apart', () => {
  const [board, generate] = ['board.css', 'generate/generate.css'].map(file => readFileSync(new URL(file, import.meta.url), 'utf8'))
  assert.match(generate, /\.board-ratios\b/)
  assert.doesNotMatch(board, /\.board-ratios\b/)
})
