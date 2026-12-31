import assert from 'node:assert/strict'
import test from 'node:test'
import { carry, nodesOf } from './carry.mjs'
import { fileTile, pictureTile, subjectTile } from './library.mjs'

const none = () => assert.fail('nothing has to be read')
const bare = nodes => nodes.map(({ type, data }) => ({ type, data }))

test('A file becomes the node Vora keeps it as, whatever it is', async () => {
  const file = (type, asset, more) => fileTile({ kind: asset?.kind ?? 'upload', id: 'f', name: '海边', type, asset, ...more })
  assert.deepEqual(bare(await nodesOf(file('image', { kind: 'generation', id: 'g', file: 'f', video: false }, { width: 30, height: 40 }), none)),
    [{ type: 'media', data: { title: '海边', asset: { kind: 'generation', id: 'f', generation_id: 'g' }, width: 30, height: 40 } }])
  assert.deepEqual(bare(await nodesOf(file('video', { kind: 'upload', id: 'f', file: 'f', video: true }, { durationMs: 5000 }), none)),
    [{ type: 'media', data: { title: '海边', asset: { kind: 'upload', id: 'f' }, duration_ms: 5000, video: true } }])
  assert.deepEqual(bare(await nodesOf(file('audio', null), none)), [{ type: 'media', data: { title: '海边', asset: { kind: 'upload', id: 'f' }, audio: true } }])
  assert.deepEqual(bare(await nodesOf(fileTile({ kind: 'text', id: 't', name: '说明', type: 'text', asset: null }), async (operation, payload) => { assert.deepEqual([operation, payload], ['canvas/texts/read', { textId: 't' }]); return { text: '正文' } })),
    [{ type: 'text', data: { title: '说明', text: '正文', asset: { kind: 'text', id: 't' } } }])
})

test('A subject becomes the pictures in it that have a file, each by its library file', async () => {
  const pictures = [{ id: 'i', subjectId: 's', name: '正面', asset: { kind: 'character', id: 's', file: 'i', video: false }, stored: { kind: 'upload', id: 'u' }, width: 3, height: 4 },
    { id: 'j', subjectId: 's', name: '', asset: null, stored: null }]
  assert.deepEqual(bare(await nodesOf(subjectTile({ id: 's', name: '小满', type: 'character', cover: null }), async () => ({ pictures }))), [{ type: 'media', data: { title: '小满 正面', asset: { kind: 'upload', id: 'u' }, width: 3, height: 4 } }])
  assert.deepEqual((await nodesOf(pictureTile(pictures[0]), none))[0].data.asset, { kind: 'upload', id: 'u' })
})

test('Only the canvas on screen takes what is put on it', () => {
  const got = []
  const off = carry.onto(tile => got.push(['old', tile]))
  carry.onto(tile => got.push(['new', tile]))
  off()
  carry.put('x')
  assert.deepEqual(got, [['new', 'x']])
})
